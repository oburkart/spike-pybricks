/* LEGO SPIKE App 3 firmware link over Web Bluetooth, with the same interface as HubLink (hub.js).
   The protocol (COBS + XOR 3 framing, CRC32 padded to 4 bytes) is ported from tools/lego-probe.html,
   which was checked on a hub in Phase 0 (spike-firmware-build-plan.md, progress log). Loaded after hub.js. */
const LEGO = {
  SERVICE:'0000fd02-0000-1000-8000-00805f9b34fb',
  RX:'0000fd02-0001-1000-8000-00805f9b34fb',   // the app writes here (write without response only)
  TX:'0000fd02-0002-1000-8000-00805f9b34fb'    // the hub notifies here
};
// Message ids. Never send 0x52 (turns the hub off) or 0x0A / 0x14 (firmware update).
const LM = {INFO:0x00, INFO_R:0x01, UPLOAD:0x0C, UPLOAD_R:0x0D, CHUNK:0x10, CHUNK_R:0x11, SET_NAME:0x16, SET_NAME_R:0x17, NAME:0x18, NAME_R:0x19,
  FLOW:0x1E, FLOW_R:0x1F, FLOW_N:0x20, CONSOLE:0x21, NOTIFY:0x28, NOTIFY_R:0x29, DEVICE:0x3C, CLEAR:0x46, CLEAR_R:0x47};

const SpikeProto = (() => {
  // COBS variant: port of LEGO examples/python/cobs.py
  const DELIM = 0x02, NO_DELIM = 0xFF, OFFSET = 2, MAX_BLOCK = 84, XOR = 3;
  function encode(data) {
    const out = []; let ci = 0, block = 0;
    const begin = () => { ci = out.length; out.push(NO_DELIM); block = 1; };
    begin();
    for (const b of data) {
      if (b > DELIM) { out.push(b); block++; }
      if (b <= DELIM || block > MAX_BLOCK) {
        if (b <= DELIM) out[ci] = b * MAX_BLOCK + block + OFFSET;
        begin();
      }
    }
    out[ci] = block + OFFSET;
    return out;
  }
  function decode(d) {
    const out = [];
    const un = (c) => {
      if (c === 0xFF) return [null, MAX_BLOCK + 1];
      let v = Math.floor((c - OFFSET) / MAX_BLOCK), bl = (c - OFFSET) % MAX_BLOCK;
      if (bl === 0) { bl = MAX_BLOCK; v--; }
      return [v, bl];
    };
    let [v, bl] = un(d[0]);
    for (let i = 1; i < d.length; i++) {
      bl--;
      if (bl > 0) { out.push(d[i]); continue; }
      if (v !== null) out.push(v);
      [v, bl] = un(d[i]);
    }
    return new Uint8Array(out);
  }
  const pack = (data) => { const e = encode(data).map((x) => x ^ XOR); e.push(DELIM); return Uint8Array.from(e); };
  // a frame may start with 0x01 (high priority, unused)
  const unpack = (fr) => decode(fr.slice(fr[0] === 0x01 ? 1 : 0, fr.length - 1).map((x) => x ^ XOR));

  // CRC32 (zlib) with the data zero-padded to 4 bytes: port of crc.py
  const T = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  function crc32(bytes, seed) {
    const pad = (4 - bytes.length % 4) % 4;
    if (pad) { const p = new Uint8Array(bytes.length + pad); p.set(bytes); bytes = p; }
    let c = ((seed || 0) ^ 0xFFFFFFFF) >>> 0;
    for (const b of bytes) c = T[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  return {DELIM, pack, unpack, crc32};
})();

// The 5x5 display on the hub's slot screen, slots 0-19 ('#' lit, '.' off, row by row; Phase 0 part 10)
const SLOT_PATTERNS = [
  '.###. .#.#. .#.#. .#.#. .###.', '..#.. ..#.. ..#.. ..#.. ..#..', '.###. ...#. .###. .#... .###.',
  '.###. ...#. .###. ...#. .###.', '.#.#. .#.#. .###. ...#. ...#.', '.###. .#... .###. ...#. .###.',
  '.###. .#... .###. .#.#. .###.', '.###. ...#. ..#.. .#... .#...', '.###. .#.#. .###. .#.#. .###.',
  '.###. .#.#. .###. ...#. .###.', '#.### #.#.# #.#.# #.#.# #.###', '#..#. #..#. #..#. #..#. #..#.',
  '#.### #...# #.### #.#.. #.###', '#.### #...# #.### #...# #.###', '#.#.# #.#.# #.### #...# #...#',
  '#.### #.#.. #.### #...# #.###', '#.### #.#.. #.### #.#.# #.###', '#.### #...# #..#. #.#.. #.#..',
  '#.### #.#.# #.### #.#.# #.###', '#.### #.#.# #.### #...# #.###'
].map(s => s.replace(/ /g, ''));
// Bytes per device message after its type byte (battery, IMU, 5x5, motor, force, color, distance, 3x3)
const DEV_LEN = {0x00:1, 0x01:20, 0x02:25, 0x0A:11, 0x0B:3, 0x0C:8, 0x0D:3, 0x0E:10};
const SLOTS = 20, PORT_LETTERS = 'ABCDEF';

class SpikeLink {
  constructor(h) {
    this.h = h || {};
    this.kind = 'lego';
    this.device = null; this.rx = null;
    this.connected = false; this.running = false;
    this.name = ''; this.fw = ''; this.proto = ''; this.info = null;
    this.battery = null;     // percent, from device notifications
    this.snap = null;        // the last device notification, decoded (_onDevice): robot setup and live view read it
    this.slot = null;        // the slot picker: null until the hub's display or the user sets it
    this.runSlot = null;     // slot of the program started last, for stop()
    this._buf = new Uint8Array(0); this._pending = new Map(); this._q = Promise.resolve();
    this._matrix = ''; this._dec = new TextDecoder();
  }

  async connect() {
    if (!navigator.bluetooth) throw new Error('Web Bluetooth is not available. Use Chrome or Edge on http://localhost or https.');
    const device = await navigator.bluetooth.requestDevice({filters:[{services:[LEGO.SERVICE]}]});
    return this.attach(device);
  }

  async attach(device, server) {
    device.addEventListener('gattserverdisconnected', () => this._lost());
    server = server || await device.gatt.connect();
    const svc = await server.getPrimaryService(LEGO.SERVICE);
    this.rx = await svc.getCharacteristic(LEGO.RX);
    const tx = await svc.getCharacteristic(LEGO.TX);
    tx.addEventListener('characteristicvaluechanged', (e) => this._onNotify(e.target.value));
    await tx.startNotifications();
    this.device = device;

    // Phase 0: with the SPIKE App open somewhere, the hub connects (solid blue ring) but never answers
    let r = null;
    for (let i = 0; i < 2 && !r; i++) { try { r = await this._request([LM.INFO], LM.INFO_R, 2000); } catch (e) {} }
    if (!r || r.length < 17) {
      device.gatt.disconnect();
      throw new Error('The hub did not answer. Close the SPIKE App on every device, restart the hub, then connect again.');
    }
    const v = new DataView(r.buffer, r.byteOffset, r.byteLength);
    this.proto = r[1] + '.' + r[2] + '.' + v.getUint16(3, true);
    this.fw = r[5] + '.' + r[6] + '.' + v.getUint16(7, true);
    this.info = {maxPacket:v.getUint16(9, true), maxMessage:v.getUint16(11, true), maxChunk:v.getUint16(13, true)};

    this.name = device.name || 'Hub';
    try {
      const n = await this._request([LM.NAME], LM.NAME_R);
      let e = n.indexOf(0, 1); if (e < 0) e = n.length;
      this.name = this._dec.decode(n.subarray(1, e)) || this.name;
    } catch (e) {}
    // Battery, the 5x5 display (which slot the hub is on) and the ports come in device notifications
    try { await this.subscribe(250); } catch (e) {}

    this.connected = true;
    if (this.h.onState) this.h.onState(this);
  }

  disconnect() {
    if (this.device && this.device.gatt.connected) this.device.gatt.disconnect();
  }

  _lost() {
    const was = this.connected;
    this.connected = false; this.running = false; this.snap = null;
    for (const fn of this._pending.values()) fn(null);
    this._pending.clear();
    if (was && this.h.onState) this.h.onState(this);
  }

  // The slot ▶ uses: the picker's value, else the given fallback (the slot this program was last sent to), else 0
  selectedSlot(fallback) { return this.slot != null ? this.slot : fallback != null ? fallback : 0; }
  setSlot(n) {
    this.slot = ((n % SLOTS) + SLOTS) % SLOTS;
    if (this.h.onChange) this.h.onChange(this);
  }

  _onNotify(dv) {
    const v = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
    const b = new Uint8Array(this._buf.length + v.length); b.set(this._buf); b.set(v, this._buf.length); this._buf = b;
    let i;
    while ((i = this._buf.indexOf(SpikeProto.DELIM)) >= 0) {
      const fr = this._buf.slice(0, i + 1); this._buf = this._buf.slice(i + 1);
      if (fr.length < 2) continue;
      try { this._onMessage(SpikeProto.unpack(fr)); } catch (e) {}
    }
  }

  _onMessage(m) {
    const id = m[0];
    if (id === LM.DEVICE) return this._onDevice(m);
    if (id === LM.CONSOLE) {
      let end = m.length; while (end > 1 && m[end - 1] === 0) end--;
      if (this.h.onOutput) this.h.onOutput(this._dec.decode(m.subarray(1, end), {stream:true}));
      return;
    }
    if (id === LM.FLOW_N) {
      const run = m[1] === 0;   // 0 started, 1 stopped
      if (run !== this.running) { this.running = run; if (this.h.onRunning) this.h.onRunning(run); }
      return;
    }
    const fn = this._pending.get(id);
    if (fn) { this._pending.delete(id); fn(m); }
  }

  // Device notifications every ms milliseconds (the hub sends them with or without a program running)
  subscribe(ms) { return this._request([LM.NOTIFY, ms & 255, ms >> 8], LM.NOTIFY_R); }

  // Each notification lists the hub and every device plugged in, so the snapshot is rebuilt from each one:
  // {t, battery, imu:{up, yawFace, yaw, pitch, roll, acc, gyro}, ports:{A:{k, id, ...}}}. k is the kind diag.js
  // uses (m motor, f force, c color, u distance, x 3x3 light), id the LPF2 device id robot.js uses.
  _onDevice(m) {
    const dv = new DataView(m.buffer, m.byteOffset, m.byteLength);
    const end = Math.min(m.length, 3 + dv.getUint16(1, true));
    const snap = {t:Date.now(), battery:this.battery, imu:null, ports:{}};
    let changed = false;
    for (let o = 3; o < end && DEV_LEN[m[o]] !== undefined; o += 1 + DEV_LEN[m[o]]) {
      const t = m[o], p = PORT_LETTERS[m[o + 1]], i16 = (k) => dv.getInt16(o + k, true), u16 = (k) => dv.getUint16(o + k, true);
      if (t === 0x00) {
        if (m[o + 1] !== this.battery) { this.battery = m[o + 1]; changed = true; }
        snap.battery = this.battery;
      } else if (t === 0x01) {
        snap.imu = {up:m[o + 1], yawFace:m[o + 2], yaw:i16(3), pitch:i16(5), roll:i16(7), acc:[i16(9), i16(11), i16(13)], gyro:[i16(15), i16(17), i16(19)]};
      } else if (t === 0x02) {
        const key = Array.from(m.subarray(o + 1, o + 26), (x) => x ? '#' : '.').join('');
        if (key === this._matrix) continue;
        this._matrix = key;
        // Only the idle slot screen counts: while a program runs, or the display shows anything else, keep the last slot
        const s = this.running ? -1 : SLOT_PATTERNS.indexOf(key);
        if (s >= 0 && s !== this.slot) { this.slot = s; changed = true; }
      } else if (!p) continue;
      // motor: type (48 medium, 49 large, 65 small), angle -180..179, power -10000..10000, speed -100..100, position
      else if (t === 0x0A) snap.ports[p] = {k:'m', id:m[o + 2], abs:i16(3), power:i16(5), speed:dv.getInt8(o + 7), pos:dv.getInt32(o + 8, true)};
      else if (t === 0x0B) snap.ports[p] = {k:'f', id:63, force:m[o + 2], pressed:!!m[o + 3]};
      else if (t === 0x0C) snap.ports[p] = {k:'c', id:61, color:dv.getInt8(o + 2), rgb:[u16(3), u16(5), u16(7)]};
      else if (t === 0x0D) snap.ports[p] = {k:'u', id:62, dist:i16(2)};   // -1 = nothing in range
      else if (t === 0x0E) snap.ports[p] = {k:'x', id:64, px:Array.from(m.subarray(o + 2, o + 11))};
    }
    this.snap = snap;
    if (changed && this.h.onChange) this.h.onChange(this);
    if (this.h.onDevices) this.h.onDevices(this);
  }

  // Packets are sent one request at a time, so a stop during an upload doesn't interleave with it
  _send(bytes) {
    const f = SpikeProto.pack(bytes), n = (this.info && this.info.maxPacket) || 20;
    const go = async () => { for (let i = 0; i < f.length; i += n) await this.rx.writeValueWithoutResponse(f.subarray(i, i + n)); };
    return (this._q = this._q.then(go, go));
  }
  _request(bytes, id, ms) {
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this._pending.delete(id); rej(new Error('The hub did not answer (message 0x' + bytes[0].toString(16) + ').')); }, ms || 5000);
      this._pending.set(id, (m) => { clearTimeout(t); if (m) res(m); else rej(new Error('Hub disconnected.')); });
      this._send(bytes).catch((e) => { clearTimeout(t); this._pending.delete(id); rej(e); });
    });
  }
  async _ok(bytes, id, what) {
    const m = await this._request(bytes, id);
    if (m[1] !== 0) throw new Error(what + ' failed (hub status ' + m[1] + ').');
    return m;
  }

  // The running CRC is chained per chunk and ends on the CRC of the whole (padded) file
  async _upload(slot, name, data) {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data, nb = new TextEncoder().encode(name);
    if (nb.length > 31) throw new Error('File name too long for the hub: ' + name);
    await this._ok([LM.UPLOAD, ...nb, 0, slot, ...u32(SpikeProto.crc32(bytes))], LM.UPLOAD_R, 'Uploading ' + name);
    let cs = Math.min(this.info.maxChunk, this.info.maxMessage - 8);
    cs -= cs % 4;
    let crc = 0;
    for (let i = 0; i < bytes.length; i += cs) {
      const ch = bytes.subarray(i, i + cs);
      crc = SpikeProto.crc32(ch, crc);
      await this._ok([LM.CHUNK, ...u32(crc), ch.length & 255, ch.length >> 8, ...ch], LM.CHUNK_R, 'Uploading ' + name);
    }
  }

  async stop() {
    if (!this.connected) return;
    await this._request([LM.FLOW, 1, this.runSlot != null ? this.runSlot : this.selectedSlot()], LM.FLOW_R);
  }

  // LEGO firmware has no stdin for programs
  async writeStdin() {}

  // SetHubNameRequest: the name shows in the Connect list after the hub restarts
  async rename(name) {
    const b = new TextEncoder().encode(String(name).trim());
    if (!b.length || b.length > 30) throw new Error('The hub name must be 1 to 30 characters long.');
    await this._ok([LM.SET_NAME, ...b, 0], LM.SET_NAME_R, 'Renaming the hub');
    this.name = String(name).trim();
    if (this.h.onChange) this.h.onChange(this);
  }

  // Same call as HubLink, but LEGO hubs take source text: program is the program.py text, and
  // modules go into the same slot as their own files, so the program can import them: {name, text} as name.py,
  // or {name, mpy} (compiled in the browser, so the hub doesn't compile it on every start) as name.mpy.
  async downloadAndRun(program, onProgress, modules, slot) {
    slot = slot != null ? slot : this.selectedSlot();
    await this.download(program, onProgress, modules, slot);
    await this.startSlot(slot);
  }
  // Only send it (Deploy, mission plan): the slot keeps it, and the hub's buttons start it
  async download(program, onProgress, modules, slot) {
    if (!this.connected) throw new Error('Hub is not connected.');
    if (typeof program !== 'string') throw new Error('This only works on a hub with Pybricks firmware for now.');
    slot = slot != null ? slot : this.selectedSlot();
    const files = (modules || []).map(m => m.mpy ? {name:m.name + '.mpy', text:m.mpy} : {name:m.name + '.py', text:m.text})
      .concat([{name:'program.py', text:program}]);

    if (this.running) await this._stopAndWait();
    await this.clearSlot(slot);
    for (let i = 0; i < files.length; i++) {
      await this._upload(slot, files[i].name, files[i].text);
      if (onProgress) onProgress((i + 1) / files.length);
    }
  }

  // Run the program that is already in a slot (Hub programs list)
  async startSlot(slot) {
    if (!this.connected) throw new Error('Hub is not connected.');
    if (this.running) await this._stopAndWait();
    this.runSlot = slot;
    await this._ok([LM.FLOW, 0, slot], LM.FLOW_R, 'Starting slot ' + slot);
  }

  // ClearSlot removes every file in the slot. A non-zero status can just mean the slot was empty.
  async clearSlot(slot) {
    if (!this.connected) throw new Error('Hub is not connected.');
    if (this.running && this.runSlot === slot) await this._stopAndWait();
    await this._request([LM.CLEAR, slot], LM.CLEAR_R);
  }

  async _stopAndWait() {
    await this.stop();
    for (let t = 0; this.running && t < 20; t++) await new Promise(r => setTimeout(r, 100));
  }
}

// Connect whichever hub the user picks, with the matching link class. LEGO support is on by default
// (build plan, Phase 9); ?lego=0 turns it off, so the app is Pybricks-only exactly as before.
const LEGO_ON = !/[?&]lego=0(&|$)/.test(location.search);
async function connectAny(h) {
  if (!LEGO_ON) { const link = new HubLink(h); await link.connect(); return link; }
  if (!navigator.bluetooth) throw new Error('Web Bluetooth is not available. Use Chrome or Edge on http://localhost or https.');
  const device = await navigator.bluetooth.requestDevice({
    filters:[{services:[PB.SERVICE]}, {services:[LEGO.SERVICE]}], optionalServices:[PB.DI]
  });
  // LEGO hubs sometimes drop the link right after connecting (Phase 0, lego-probe.html): wait, check, try again
  let server = null;
  for (let i = 0; i < 3 && !server; i++) {
    try {
      server = await device.gatt.connect();
      await new Promise(r => setTimeout(r, 300));
      if (!device.gatt.connected) server = null;
    } catch (e) { server = null; }
  }
  if (!server) throw new Error('The hub dropped the Bluetooth connection. Restart the hub and connect again.');
  const lego = await server.getPrimaryService(LEGO.SERVICE).then(() => true, () => false);
  // A failed check on a link that dropped would look like a Pybricks hub
  if (!device.gatt.connected) throw new Error('The hub dropped the Bluetooth connection. Restart the hub and connect again.');
  const link = lego ? new SpikeLink(h) : new HubLink(h);
  await link.attach(device, server);
  return link;
}
