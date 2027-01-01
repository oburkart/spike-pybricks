/* Installs a Pybricks firmware zip (the BOOSTR firmware) on a SPIKE Prime hub over USB, the way code.pybricks.com
   does it: the hub in update mode (DFU bootloader, LEGO 0x0694:0x0008), firmware-base.bin with the hub name written in
   at hub-name-offset, written in 1024-byte blocks after erasing those flash sectors. Only the original hub (STM32F413)
   is accepted: the H5 hub has the same USB id, and its flash layout (read from the bootloader) tells them apart.
   Chrome / Edge only (WebUSB). spike-firmware-build-plan.md Phase 10.
   Flash layout (prime_hub_f4 platform.ld, metadata 3.x): 0x08000000 LEGO's bootloader (32 KB, never touched),
   0x08008000 Pybricks' second update loader "mboot" (32 KB, put there by code.pybricks.com, never touched here),
   0x08010000 the firmware. Older zips (metadata 1.x/2.x, no second loader) start the firmware at 0x08008000. */
const Flasher = (() => {
  const USB = {vendorId:0x0694, productId:0x0008};
  const START_OLD = 0x08008000, START_F4 = 0x08010000, MBOOT = 0x08008000, BLOCK = 1024;
  const DFU = {DNLOAD:1, UPLOAD:2, GETSTATUS:3, CLRSTATUS:4, ABORT:6};
  const ST = {IDLE:2, DNLOAD_SYNC:3, DNBUSY:4, DNLOAD_IDLE:5, MANIFEST:7, ERROR:10};
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  // ---------- zip (stored or deflate, the two that zip tools write) ----------
  async function unzip(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf), files = {};
    let e = buf.byteLength - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('The firmware file is not a zip.');
    let o = dv.getUint32(e + 16, true);
    for (let n = dv.getUint16(e + 10, true); n > 0; n--) {
      if (dv.getUint32(o, true) !== 0x02014b50) throw new Error('The firmware zip is damaged.');
      const method = dv.getUint16(o + 10, true), size = dv.getUint32(o + 20, true), nl = dv.getUint16(o + 28, true);
      const name = new TextDecoder().decode(u8.subarray(o + 46, o + 46 + nl)), loc = dv.getUint32(o + 42, true);
      const data = u8.subarray(loc + 30 + dv.getUint16(loc + 26, true) + dv.getUint16(loc + 28, true)).subarray(0, size);
      if (method === 0) files[name] = data;
      else if (method === 8) files[name] = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      o += 46 + nl + dv.getUint16(o + 30, true) + dv.getUint16(o + 32, true);
    }
    return files;
  }

  // The image to write: firmware-base.bin with the hub name (zero-terminated, at most hub-name-size - 1 bytes).
  // name '' keeps the name the firmware was built with.
  // Metadata 1.x/2.x has platform, checksum-type and hub-name-* at the top; 3.x has them in variants[] (one per platform).
  async function loadFirmware(zipBuf, name) {
    const files = await unzip(zipBuf), meta = files['firmware.metadata.json'];
    if (!meta) throw new Error('This zip has no firmware.metadata.json. Use the build’s firmware.zip.');
    const m = JSON.parse(new TextDecoder().decode(meta));
    if (m['device-id'] !== 0x81) throw new Error('This firmware is not for a SPIKE Prime hub.');
    const v = Array.isArray(m.variants) ? m.variants.find(x => x.platform === 'prime_hub_f4') : m;
    if (!v) throw new Error('This firmware has no version for the original SPIKE Prime hub (prime_hub_f4): ' + m.variants.map(x => x.platform).join(', ') + '.');
    if (v.platform && v.platform !== 'prime_hub_f4') throw new Error('This firmware is for ' + v.platform + ', not the original SPIKE Prime hub (prime_hub_f4).');
    if (v['checksum-type'] && v['checksum-type'] !== 'none') throw new Error('This firmware needs a ' + v['checksum-type'] + ' checksum, which this installer doesn’t add.');
    const base = files[v.firmware || 'firmware-base.bin'];
    if (!base) throw new Error('This zip has no ' + (v.firmware || 'firmware-base.bin') + '. Use the build’s firmware.zip.');
    const img = new Uint8Array(base);
    if (name) {
      const b = new TextEncoder().encode(name), size = v['hub-name-size'], off = v['hub-name-offset'];
      if (!size || off == null) throw new Error('This firmware has no place for a hub name.');
      if (b.length > size - 1) throw new Error('The hub name can be at most ' + (size - 1) + ' bytes long.');
      img.fill(0, off, off + size); img.set(b, off);
    }
    // start: where the image goes. mboot: it needs Pybricks' second loader at 0x08008000 to start.
    const v3 = Array.isArray(m.variants);
    return {image:img, meta:m, start:v3 ? START_F4 : START_OLD, mboot:v3};
  }

  // ---------- USB DFU (DfuSe, ST's variant) ----------
  class Dfu {
    constructor(dev) { this.dev = dev; this.intf = 0; }
    out(request, value, data) {
      return this.dev.controlTransferOut({requestType:'class', recipient:'interface', request, value, index:this.intf}, data || new ArrayBuffer(0));
    }
    async status() {
      const r = await this.dev.controlTransferIn({requestType:'class', recipient:'interface', request:DFU.GETSTATUS, value:0, index:this.intf}, 6);
      const d = r.data;
      return {status:d.getUint8(0), poll:d.getUint8(1) | (d.getUint8(2) << 8) | (d.getUint8(3) << 16), state:d.getUint8(4)};
    }
    // After a download request: wait while the hub works on it, then it must be idle again
    async settle(what) {
      let s = await this.status();
      while (s.state === ST.DNLOAD_SYNC || s.state === ST.DNBUSY) { await sleep(s.poll); s = await this.status(); }
      if (s.status !== 0 || s.state !== ST.DNLOAD_IDLE) throw new Error(what + ' failed (DFU status ' + s.status + ', state ' + s.state + ').');
    }
    async command(cmd, addr, what) {
      await this.out(DFU.DNLOAD, 0, new Uint8Array([cmd, addr & 255, (addr >>> 8) & 255, (addr >>> 16) & 255, (addr >>> 24) & 255]));
      await this.settle(what);
    }
    async toIdle() {
      let s = await this.status();
      if (s.state === ST.ERROR) { await this.out(DFU.CLRSTATUS, 0); s = await this.status(); }
      if (s.state !== ST.IDLE) { await this.out(DFU.ABORT, 0); s = await this.status(); }
      if (s.state !== ST.IDLE) throw new Error('The hub’s update mode is busy (state ' + s.state + '). Unplug it and try again.');
    }
  }

  // The bootloader's interface name describes the flash, e.g. "@Internal Flash  /0x08000000/04*016Kg,01*064Kg,11*128Kg".
  // Read from the descriptors, since the browser doesn't always fill in interfaceName.
  async function flashLayout(dev) {
    const alt = dev.configuration.interfaces[0].alternates.find(a => a.alternateSetting === 0);
    let name = alt && alt.interfaceName;
    if (!name) {
      const cfg = (await dev.controlTransferIn({requestType:'standard', recipient:'device', request:6, value:0x0200, index:0}, 255)).data;
      let idx = 0;
      for (let o = 0; o + 1 < cfg.byteLength && cfg.getUint8(o); o += cfg.getUint8(o)) {
        if (cfg.getUint8(o + 1) === 4 && cfg.getUint8(o + 2) === 0 && cfg.getUint8(o + 3) === 0) { idx = cfg.getUint8(o + 8); break; }
      }
      if (idx) {
        const s = (await dev.controlTransferIn({requestType:'standard', recipient:'device', request:6, value:0x0300 | idx, index:0x0409}, 255)).data;
        name = new TextDecoder('utf-16le').decode(new Uint8Array(s.buffer, s.byteOffset + 2, s.getUint8(0) - 2));
      }
    }
    const m = /\/0x([0-9a-f]+)\/([^/]+)/i.exec(name || '');
    if (!m) return null;
    const sectors = [];
    let addr = parseInt(m[1], 16);
    m[2].split(',').forEach(part => {
      const p = /(\d+)\*(\d+)\s*([KM ]?)/i.exec(part);
      if (!p) return;
      const size = Number(p[2]) * ({K:1024, M:1048576}[p[3].toUpperCase()] || 1);
      for (let i = 0; i < Number(p[1]); i++) { sectors.push({addr, size}); addr += size; }
    });
    return {name, sectors};
  }

  // The hub in update mode, chosen by the user (the browser's USB list)
  async function pick() {
    if (!navigator.usb) throw new Error('This browser can’t reach USB devices. Use Chrome or Edge.');
    return navigator.usb.requestDevice({filters:[USB]});
  }

  // Opens the hub in update mode and checks it is the original SPIKE Prime hub. The caller closes dev.
  async function openDfu(dev) {
    if (dev.deviceVersionMajor !== 1) throw new Error('This hub’s update mode is a version this installer doesn’t know.');
    await dev.open();
    try {
      if (dev.configuration === null) await dev.selectConfiguration(1);
      await dev.claimInterface(0);
      await dev.selectAlternateInterface(0, 0);
      const lay = await flashLayout(dev);
      // STM32F413: 4 × 16 KB, 1 × 64 KB, then 128 KB sectors. The H5 hub's flash looks different.
      if (!lay || lay.sectors.length < 6 || lay.sectors[0].addr !== 0x08000000 || lay.sectors[0].size !== 16384 || lay.sectors[4].size !== 65536)
        throw new Error('This hub’s flash isn’t the original SPIKE Prime’s (' + (lay ? lay.name : 'unknown') + '). The BOOSTR firmware is only built for that hub so far.');
      const dfu = new Dfu(dev);
      await dfu.toIdle();
      return {dfu, lay};
    } catch (e) { try { await dev.close(); } catch (x) {} throw e; }
  }
  // len bytes of flash at addr (at most BLOCK)
  async function readBlock(dfu, addr, len) {
    await dfu.command(0x21, addr, 'Setting the address');
    await dfu.out(DFU.ABORT, 0);
    const d = (await dfu.dev.controlTransferIn({requestType:'class', recipient:'interface', request:DFU.UPLOAD, value:2, index:dfu.intf}, len)).data;
    return new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
  }

  // Is a program's vector table at addr: stack pointer in RAM, reset handler (Thumb, odd) inside [addr, addr + size)?
  async function hasProgram(dfu, addr, size) {
    const v = await readBlock(dfu, addr, 8), w = (o) => (v[o] | (v[o + 1] << 8) | (v[o + 2] << 16) | (v[o + 3] << 24)) >>> 0;
    return v.length === 8 && w(0) >= 0x20000000 && w(0) <= 0x20050000 && (w(4) & 1) === 1 && w(4) >= addr && w(4) < addr + size;
  }

  // Reads the hub's flash (nothing is written) and lists where it differs from fw.image at fw.start, plus extra
  // bytes after its end that aren't 0xFF. To see what another installer wrote. Resolves [{addr, hub:[bytes], ours:[bytes]}].
  async function compare(dev, fw, onProgress, extra) {
    const say = onProgress || (() => {}), diffs = [], image = fw.image, START = fw.start;
    const {dfu} = await openDfu(dev);
    try {
      const total = image.length + (extra || 4096), n = Math.ceil(total / BLOCK);
      for (let b = 0; b < n; b++) {
        const addr = START + b * BLOCK, len = Math.min(BLOCK, total - b * BLOCK);
        const hub = await readBlock(dfu, addr, len);
        for (let i = 0; i < hub.length; i++) {
          const k = b * BLOCK + i, ours = k < image.length ? image[k] : 0xFF;
          if (hub[i] === ours) continue;
          let j = i; while (j < hub.length && j - i < 32 && hub[j] !== (b * BLOCK + j < image.length ? image[b * BLOCK + j] : 0xFF)) j++;
          diffs.push({addr:addr + i, hub:Array.from(hub.subarray(i, j)), ours:Array.from({length:j - i}, (_, q) => k + q < image.length ? image[k + q] : 0xFF)});
          i = j;
          if (diffs.length >= 50) return diffs;
        }
        if (b % 8 === 0 || b === n - 1) say('Reading… ' + Math.round(100 * (b + 1) / n) + ' %', (b + 1) / n);
      }
      await dfu.toIdle();
      return diffs;
    } finally { try { await dev.close(); } catch (e) {} }
  }

  // Writes fw.image at fw.start (loadFirmware). onProgress(text, 0..1)
  async function flash(dev, fw, onProgress) {
    const say = onProgress || (() => {}), image = fw.image, START = fw.start;
    const {dfu, lay} = await openDfu(dev);
    try {
      const end = START + image.length, last = lay.sectors[lay.sectors.length - 1];
      if (end > last.addr + last.size) throw new Error('The firmware is too big for this hub.');
      // The firmware starts through Pybricks' second loader, which only code.pybricks.com installs (not in the zip)
      if (fw.mboot && !(await hasProgram(dfu, MBOOT, START_F4 - MBOOT))) {
        throw new Error('This hub doesn’t have Pybricks’ update loader yet (hubs that had LEGO firmware, or an older Pybricks). ' +
          'Install stock Pybricks once from code.pybricks.com, then install the BOOSTR firmware here. Nothing was changed on the hub.');
      }

      const erase = lay.sectors.filter(s => s.addr + s.size > START && s.addr < end);
      for (let i = 0; i < erase.length; i++) {
        say('Erasing (' + (i + 1) + ' of ' + erase.length + ')…', 0.1 * i / erase.length);
        await dfu.command(0x41, erase[i].addr, 'Erasing');
      }
      // The bootloader places block n at address + (n - 2) × its own transfer size, which need not be BLOCK.
      // So every block gets its own address and goes as block 2 (what the dfu library code.pybricks.com uses does).
      const n = Math.ceil(image.length / BLOCK);
      for (let b = 0; b < n; b++) {
        await dfu.command(0x21, START + b * BLOCK, 'Setting the address');
        await dfu.out(DFU.DNLOAD, 2, image.subarray(b * BLOCK, (b + 1) * BLOCK));
        await dfu.settle('Writing');
        if (b % 8 === 0 || b === n - 1) say('Writing… ' + Math.round(100 * (b + 1) / n) + ' %', 0.1 + 0.9 * (b + 1) / n);
      }
      // Read it back, so a bad write is an error and not a hub that won't start. Bootloaders that refuse
      // uploads skip this (verified: false).
      let verified = true;
      try {
        for (let b = 0; b < n; b++) {
          const want = image.subarray(b * BLOCK, (b + 1) * BLOCK), got = await readBlock(dfu, START + b * BLOCK, want.length);
          if (got.length !== want.length || got.some((x, i) => x !== want[i])) throw new Error('mismatch at 0x' + (START + b * BLOCK).toString(16));
          if (b % 8 === 0 || b === n - 1) say('Checking… ' + Math.round(100 * (b + 1) / n) + ' %', (b + 1) / n);
        }
      } catch (e) {
        if (/^mismatch/.test(e.message)) throw new Error('The firmware on the hub doesn’t match what was sent (' + e.message + ').');
        verified = false;
      }
      await dfu.toIdle();
      // Leave update mode: point at what LEGO's bootloader starts (0x08008000: the second loader, or old firmware),
      // then an empty download. The hub restarts with the new firmware.
      say('Starting the new firmware…', 1);
      await dfu.command(0x21, START_OLD, 'Setting the address');
      await dfu.out(DFU.DNLOAD, 0);
      try { await dfu.status(); } catch (e) {}   // the hub may already be restarting
      return {verified};
    } finally {
      try { await dev.close(); } catch (e) {}
    }
  }

  return {loadFirmware, pick, flash, compare, usb:() => !!navigator.usb};
})();
