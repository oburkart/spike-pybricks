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
const FLAG = {MPY6:2, MPY6_1:4, MPY6_3:32};
const STATUS_RUNNING = 1 << 6;

const u32 = (n) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];

class HubLink {
  constructor(h) {
    this.h = h || {};
    this.kind = 'pybricks';
    this.device = null; this.cmd = null;
    this.connected = false; this.running = false;
    this.maxChar = 20; this.flags = 0; this.maxProg = 0;
    this.name = ''; this.fw = ''; this.proto = ''; this.status = 0;
    this._dec = new TextDecoder();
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
    this.connected = false; this.running = false;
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
    } else if (type === 1) {
      const bytes = new Uint8Array(dv.buffer, dv.byteOffset + 1, dv.byteLength - 1);
      if (this.h.onOutput) this.h.onOutput(this._dec.decode(bytes, {stream:true}));
    }
  }

  async _write(arr) {
    const data = new Uint8Array(arr);
    if (this.cmd.writeValueWithResponse) await this.cmd.writeValueWithResponse(data);
    else await this.cmd.writeValue(data);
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

  // Text to the running program's stdin (Pybricks protocol 1.2 and newer)
  async writeStdin(text) {
    if (!this.connected) return;
    const b = new TextEncoder().encode(text), n = Math.max(1, this.maxChar - 1);
    for (let i = 0; i < b.length; i += n) await this._write([CMD.STDIN, ...b.subarray(i, i + n)]);
  }

  // modules: [{name, mpy}] sent after __main__, so the program can import them
  async downloadAndRun(mpy, onProgress, modules) {
    if (!this.connected) throw new Error('Hub is not connected.');
    if (this.flags && !(this.flags & (FLAG.MPY6 | FLAG.MPY6_1)) && (this.flags & FLAG.MPY6_3))
      throw new Error('This firmware wants MicroPython ABI v6.3 programs, but this page only compiles ABI v6.');
    const parts = [HubLink.pack(mpy)].concat((modules || []).map(m => HubLink.pack(m.mpy, m.name)));
    const blob = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    parts.reduce((off, p) => { blob.set(p, off); return off + p.length; }, 0);
    if (this.maxProg && blob.length > this.maxProg) throw new Error('Program is too big for this hub (' + blob.length + ' > ' + this.maxProg + ' bytes).');

    if (this.running) { await this.stop(); await new Promise(r => setTimeout(r, 400)); }

    await this._write([CMD.META, ...u32(0)]);
    const chunk = Math.max(1, this.maxChar - 5);
    for (let off = 0; off < blob.length; off += chunk) {
      const part = blob.subarray(off, off + chunk);
      await this._write([CMD.RAM, ...u32(off), ...part]);
      if (onProgress) onProgress(Math.min(1, (off + part.length) / blob.length));
    }
    await this._write([CMD.META, ...u32(blob.length)]);
    await this._write([CMD.START]);
  }
}
