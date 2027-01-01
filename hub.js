/* Pybricks BLE link over Web Bluetooth (Chrome / Edge on https or localhost) */
const PB = {
  SERVICE:'c5f50001-8280-46da-89f4-6d8051e4aeef',
  CMD:'c5f50002-8280-46da-89f4-6d8051e4aeef',
  CAPS:'c5f50003-8280-46da-89f4-6d8051e4aeef',
  DI:'0000180a-0000-1000-8000-00805f9b34fb',
  SWREV:'00002a28-0000-1000-8000-00805f9b34fb',
  FWREV:'00002a26-0000-1000-8000-00805f9b34fb'
};
const CMD = {STOP:0, START:1, META:3, RAM:4, STDIN:6};
const FLAG = {MPY6:2, MPY6_1:4, MPY6_3:32, BOOSTR:0x10000};
const STATUS_RUNNING = 1 << 6;
// BOOSTR firmware (Pybricks fork, FLAG.BOOSTR): extra commands and events on the same characteristic
const BX = {TELEMETRY:0x80, LIVE:0x81, SELECT:0x82, CLEAR_SLOT:0x83, SLOT_META:0x84, SLOT_LIST:0x85, NAME:0x86,
  CRASH:0x89, CRASH_CLEAR:0x8A, STOP_BUTTON:0x8B, IMU_CAL:0x8C};
const BX_EVT = {TELE_HUB:0x80, TELE_PORTS:0x81, SLOT:0x82, SLOT_LIST:0x83, CRASH:0x85};
// BOOSTR stop button choices (pbio button flags)
const BX_BTN = {LEFT:1 << 4, CENTER:1 << 5, RIGHT:1 << 6, BLUETOOTH:1 << 9};
const MOTOR_IDS = [38, 46, 47, 48, 49, 65, 75, 76];

const u32 = (n) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];

class HubLink {
  constructor(h) {
    this.h = h || {};
    this.kind = 'pybricks';
    this.device = null; this.cmd = null;
    this.connected = false; this.running = false;
    this.maxChar = 20; this.flags = 0; this.maxProg = 0;
    this.name = ''; this.fw = ''; this.proto = ''; this.status = 0;
    this.boostr = false; this.slots = 0; this.selected = 0; this.tele = null; this._teleMs = 0;
    this._dec = new TextDecoder(); this._rx = {};   // _rx: BOOSTR replies being collected, by event id (_gather)
  }

  async connect() {
    if (!navigator.bluetooth) throw new Error('Web Bluetooth is not available. Use Chrome or Edge on http://localhost or https.');
    const device = await navigator.bluetooth.requestDevice({
      filters:[{services:[PB.SERVICE]}], optionalServices:[PB.DI]
    });
    return this.attach(device);
  }

  // A device already chosen (connectAny in spikelink.js passes the GATT server it opened)
  async attach(device, server) {
    device.addEventListener('gattserverdisconnected', () => this._lost());
    server = server || await device.gatt.connect();
    const svc = await server.getPrimaryService(PB.SERVICE);
    this.cmd = await svc.getCharacteristic(PB.CMD);

    try {
      const caps = await svc.getCharacteristic(PB.CAPS);
      const v = await caps.readValue();
      this.maxChar = v.getUint16(0, true);
      this.flags = v.getUint32(2, true);
      this.maxProg = v.getUint32(6, true);
      this.boostr = !!(this.flags & FLAG.BOOSTR);
      if (v.byteLength >= 11) this.slots = v.getUint8(10);
    } catch (e) { this.maxChar = 20; }

    try {
      const di = await server.getPrimaryService(PB.DI);
      const rd = async (u) => this._dec.decode(await (await di.getCharacteristic(u)).readValue());
      this.proto = await rd(PB.SWREV);
      this.fw = await rd(PB.FWREV);
    } catch (e) {}

    this.cmd.addEventListener('characteristicvaluechanged', (e) => this._onEvent(e.target.value));
    await this.cmd.startNotifications();

    this.device = device; this.name = device.name || 'Hub'; this.connected = true;
    if (this.h.onState) this.h.onState(this);
  }

  disconnect() {
    if (this.device && this.device.gatt.connected) this.device.gatt.disconnect();
  }

  _lost() {
    this.connected = false; this.running = false; this.tele = null; this._teleMs = 0;   // the hub stops streaming on disconnect
    Object.values(this._rx).forEach(fn => fn(null));
    if (this.h.onState) this.h.onState(this);
  }

  _onEvent(dv) {
    const type = dv.getUint8(0);
    if (type === 0) {
      const flags = dv.getUint32(1, true);
      const run = !!(flags & STATUS_RUNNING);
      // bit 0 battery low, bit 1 battery too low (shutting down), bit 2 battery current too high
      if (flags !== this.status) { this.status = flags; if (this.h.onStatus) this.h.onStatus(flags); }
      if (run !== this.running) { this.running = run; if (this.h.onRunning) this.h.onRunning(run); }
      // [0][flags u32][program id][selected slot]: the slot chosen with the hub's buttons
      if (this.boostr && dv.byteLength >= 7 && dv.getUint8(6) !== this.selected) {
        this.selected = dv.getUint8(6); if (this.h.onChange) this.h.onChange(this);
      }
    } else if (type === 1) {
      const bytes = new Uint8Array(dv.buffer, dv.byteOffset + 1, dv.byteLength - 1);
      if (this.h.onOutput) this.h.onOutput(this._dec.decode(bytes, {stream:true}));
    } else if (this.boostr && type === BX_EVT.TELE_HUB && dv.byteLength >= 38) {
      this._teleHub(dv); if (this.h.onTelemetry) this.h.onTelemetry(this);
    } else if (this.boostr && type === BX_EVT.TELE_PORTS && dv.byteLength >= 2) {
      this._telePorts(dv); if (this.h.onTelemetry) this.h.onTelemetry(this);
    } else if (this.boostr && type === BX_EVT.SLOT && dv.byteLength >= 2) {
      this.selected = dv.getUint8(1); if (this.h.onChange) this.h.onChange(this);
    } else if (this.boostr && this._rx[type]) {
      this._rx[type](dv);
    }
  }

  // BOOSTR: send cmd, then collect the event packets of type until done(dv) says it was the last one,
  // or nothing more came for a second. Resolves with the packets (DataViews).
  _gather(cmd, type, done) {
    if (!this.connected || !this.boostr) return Promise.reject(new Error('This needs a hub with the BOOSTR firmware.'));
    if (this._rx[type]) this._rx[type](null);   // an older request of the same kind ends here
    return new Promise((res, rej) => {
      const parts = [];
      let t;
      const end = () => { clearTimeout(t); delete this._rx[type]; res(parts); };
      const idle = () => { clearTimeout(t); t = setTimeout(end, 1000); };
      this._rx[type] = (dv) => { if (!dv) return end(); parts.push(dv); if (done(dv)) end(); else idle(); };
      idle();
      this._write(cmd).catch((e) => { clearTimeout(t); delete this._rx[type]; rej(e); });
    });
  }

  // BOOSTR telemetry, hub and IMU: angles in 0.1°, gyro in 0.1 °/s, accel in mm/s²
  _teleHub(dv) {
    const i16 = (o) => dv.getInt16(o, true);
    this.tele = this.tele || {hub:null, ports:{}};
    this.tele.hub = {t:dv.getUint32(1, true), mv:dv.getUint16(5, true), ma:i16(7), pct:dv.getUint8(9), charger:dv.getUint8(10),
      buttons:dv.getUint8(11), up:dv.getUint8(12), still:!!(dv.getUint8(13) & 1),
      heading:i16(14) / 10, pitch:i16(16) / 10, roll:i16(18) / 10,
      accel:[i16(20), i16(22), i16(24)], gyro:[i16(26) / 10, i16(28) / 10, i16(30) / 10],
      prog:dv.getUint8(32), slot:dv.getUint8(33), runMs:dv.getUint32(34, true)};
    this.selected = this.tele.hub.slot;
  }
  // BOOSTR telemetry, ports: [0x81][count] then 16-byte records (port, device id, mode, flags, 12 bytes by device)
  _telePorts(dv) {
    this.tele = this.tele || {hub:null, ports:{}};
    this.tele.portsT = Date.now();   // robot.js waits for a fresh one
    const n = dv.getUint8(1);
    for (let r = 0; r < n && 18 + r * 16 <= dv.byteLength; r++) {
      const o = 2 + r * 16, d = o + 4, id = dv.getUint8(o + 1);
      const u8 = (k) => dv.getUint8(d + k), u16 = (k) => dv.getUint16(d + k, true);
      const p = {id, k:'', mode:dv.getUint8(o + 2), flag:!!(dv.getUint8(o + 3) & 1)};   // flag: motor stalled / force pressed
      if (MOTOR_IDS.includes(id)) Object.assign(p, {k:'m', angle:dv.getInt32(d, true), speed:dv.getInt16(d + 4, true), load:dv.getInt16(d + 6, true)});
      else if (id === 61) Object.assign(p, {k:'c', color:u8(0), refl:u8(1), amb:u8(2), h:u16(4), s:u8(6), v:u8(7)});
      else if (id === 62) Object.assign(p, {k:'u', dist:u16(0)});
      else if (id === 63) Object.assign(p, {k:'f', force:u16(0) / 10, travel:u16(2) / 10});
      else if (id === 37) Object.assign(p, {k:'d', color:u8(0), dist:u8(1), refl:u8(2), amb:u8(3)});
      const port = 'ABCDEF'[dv.getUint8(o)];
      if (port) this.tele.ports[port] = id ? p : null;
    }
  }

  // One write at a time, like SpikeLink._send: Web Bluetooth refuses a write while another is still going
  // ("GATT operation already in progress"), e.g. a telemetry change that isn't awaited during a deploy's wipe.
  _write(arr) {
    const data = new Uint8Array(arr);
    const go = () => this.cmd.writeValueWithResponse ? this.cmd.writeValueWithResponse(data) : this.cmd.writeValue(data);
    const p = (this._wq || Promise.resolve()).then(go, go);
    this._wq = p.catch(() => {});   // a failed write doesn't block the next one
    return p;
  }

  // Pybricks stores a run of modules: u32 LE size, zero-terminated name, mpy bytes (no padding)
  static pack(mpy, name) {
    const nm = new TextEncoder().encode(name || '__main__');
    const out = new Uint8Array(4 + nm.length + 1 + mpy.length);
    out.set(u32(mpy.length), 0);
    out.set(nm, 4);
    out[4 + nm.length] = 0;
    out.set(mpy, 5 + nm.length);
    return out;
  }

  async stop() { if (this.connected) await this._write([CMD.STOP]); }

  // BOOSTR firmware: send readings every ms milliseconds (0 = off); groups bit 0 hub and IMU, bit 1 ports
  async telemetry(ms, groups) {
    if (!this.connected || !this.boostr || this._teleMs === ms) return;
    this._teleMs = ms;
    try { await this._write([BX.TELEMETRY, ms & 255, (ms >> 8) & 255, groups === undefined ? 3 : groups]); }
    catch (e) { this._teleMs = -1; throw e; }
  }
  // BOOSTR firmware: 1 turn a motor by arg°, 2 motor angle = 0, 3 stop a motor, 4 heading = 0, 5 rescan ports.
  // port 0-5 = A-F. The hub refuses these while a program runs.
  liveControl(action, port, arg) { return this._write([BX.LIVE, action, port || 0, ...u32(arg || 0)]); }
  // BOOSTR firmware: empty a slot (0 to slots - 1). The hub refuses this while a program runs, so stop it first.
  async clearSlot(slot) {
    if (!this.connected) throw new Error('Hub is not connected.');
    if (!this.boostr) throw new Error('Clearing slots needs the BOOSTR firmware.');
    if (this.running) { await this.stop(); for (let t = 0; this.running && t < 20; t++) await new Promise(r => setTimeout(r, 100)); }
    await this._write([BX.CLEAR_SLOT, slot]);
  }

  // Same calls as SpikeLink. BOOSTR: the hub's own selected slot (its buttons, or setSlot). Stock Pybricks: 0.
  selectedSlot() { return this.boostr ? this.selected : 0; }
  setSlot(n) {
    if (!this.connected || !this.boostr || !this.slots) return Promise.resolve();
    this.selected = ((n % this.slots) + this.slots) % this.slots;
    if (this.h.onChange) this.h.onChange(this);
    return this._write([BX.SELECT, this.selected]);
  }
  // Run the program that is already in a slot
  async startSlot(slot) {
    if (!this.connected) throw new Error('Hub is not connected.');
    if (this.running) { await this.stop(); await new Promise(r => setTimeout(r, 400)); }
    await this._write([CMD.START, slot]);
  }
  // Name (at most 31 bytes), hash (u32) and time (ms) of what was just uploaded, shown in the slot list
  setSlotMeta(slot, hash, time, name) {
    const b = new TextEncoder().encode(name || '').subarray(0, 31);
    return this._write([BX.SLOT_META, slot, ...u32(hash >>> 0), ...u32(Math.floor(time / 1000)), b.length, ...b]);
  }
  // [{slot, size, hash, time (ms), name}] for the slots that hold a program.
  // Each packet: [0x83][total][start][count] then per slot: slot, size u32, hash u32, time u32, name_len, name
  async slotList() {
    const parts = await this._gather([BX.SLOT_LIST], BX_EVT.SLOT_LIST, (dv) => dv.byteLength < 4 || dv.getUint8(2) + dv.getUint8(3) >= dv.getUint8(1));
    const out = {};
    parts.forEach(dv => {
      for (let o = 4, r = 0; r < dv.getUint8(3) && o + 14 <= dv.byteLength; r++) {
        const n = dv.getUint8(o + 13), name = this._dec.decode(new Uint8Array(dv.buffer, dv.byteOffset + o + 14, Math.min(n, dv.byteLength - o - 14)));
        const s = {slot:dv.getUint8(o), size:dv.getUint32(o + 1, true), hash:dv.getUint32(o + 5, true), time:dv.getUint32(o + 9, true) * 1000, name};
        if (s.size) out[s.slot] = s;
        o += 14 + n;
      }
    });
    return Object.values(out).sort((a, b) => a.slot - b.slot);
  }
  // BOOSTR name: 1 to 15 bytes. Reads see it now, the Connect list after the hub restarts.
  async rename(name) {
    const b = new TextEncoder().encode(String(name).trim());
    if (!this.boostr) throw new Error('Renaming needs the BOOSTR firmware.');
    if (!b.length || b.length > 15) throw new Error('The hub name must be 1 to 15 characters long.');
    await this._write([BX.NAME, b.length, ...b]);
    this.name = String(name).trim();
    if (this.h.onChange) this.h.onChange(this);
  }
  // The last run started from the hub's buttons that ended with an error: {slot, exit, text}, or null.
  // Each packet: [0x85][has_crash][slot][exit_code][chunk][total_chunks][traceback text]
  async crashReport() {
    const parts = await this._gather([BX.CRASH], BX_EVT.CRASH, (dv) => dv.byteLength < 6 || !dv.getUint8(1) || dv.getUint8(4) + 1 >= dv.getUint8(5));
    const first = parts[0];
    if (!first || first.byteLength < 6 || !first.getUint8(1)) return null;
    const text = parts.sort((a, b) => a.getUint8(4) - b.getUint8(4))
      .map(dv => this._dec.decode(new Uint8Array(dv.buffer, dv.byteOffset + 6, dv.byteLength - 6))).join('');
    return {slot:first.getUint8(2), exit:first.getUint8(3), text};
  }
  clearCrashReport() { return this._write([BX.CRASH_CLEAR]); }
  // mask: BX_BTN values or'ed together, 0 = no stop button. The hub remembers it.
  setStopButton(mask) { return this._write([BX.STOP_BUTTON, mask & 255, (mask >> 8) & 255]); }
  // The hub has to be still, with no program running
  calibrateImu() { return this._write([BX.IMU_CAL]); }

  // Text to the running program's stdin (Pybricks protocol 1.2 and newer)
  async writeStdin(text) {
    if (!this.connected) return;
    const b = new TextEncoder().encode(text), n = Math.max(1, this.maxChar - 1);
    for (let i = 0; i < b.length; i += n) await this._write([CMD.STDIN, ...b.subarray(i, i + n)]);
  }

  // modules: [{name, mpy}] sent after __main__, so the program can import them.
  // BOOSTR: slot is where it goes (uploads go to the selected slot, so it is selected first).
  async downloadAndRun(mpy, onProgress, modules, slot) {
    await this.download(mpy, onProgress, modules, slot);
    await this._write(this.boostr && slot != null ? [CMD.START, slot] : [CMD.START]);
  }
  // Only send it (Deploy, mission plan): the hub keeps it, and its buttons start it
  async download(mpy, onProgress, modules, slot) {
    if (!this.connected) throw new Error('Hub is not connected.');
    if (this.flags && !(this.flags & (FLAG.MPY6 | FLAG.MPY6_1)) && (this.flags & FLAG.MPY6_3))
      throw new Error('This firmware wants MicroPython ABI v6.3 programs, but this page only compiles ABI v6.');
    const parts = [HubLink.pack(mpy)].concat((modules || []).map(m => HubLink.pack(m.mpy, m.name)));
    const blob = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    parts.reduce((off, p) => { blob.set(p, off); return off + p.length; }, 0);
    if (this.maxProg && blob.length > this.maxProg) throw new Error('Program is too big for this hub (' + blob.length + ' > ' + this.maxProg + ' bytes).');

    if (this.running) { await this.stop(); await new Promise(r => setTimeout(r, 400)); }
    const bx = this.boostr && slot != null;
    if (bx && slot !== this.selected) await this.setSlot(slot);

    await this._write([CMD.META, ...u32(0)]);
    const chunk = Math.max(1, this.maxChar - 5);
    for (let off = 0; off < blob.length; off += chunk) {
      const part = blob.subarray(off, off + chunk);
      await this._write([CMD.RAM, ...u32(off), ...part]);
      if (onProgress) onProgress(Math.min(1, (off + part.length) / blob.length));
    }
    await this._write([CMD.META, ...u32(blob.length)]);
  }
}
