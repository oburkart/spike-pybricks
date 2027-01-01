/* Robot setup: what is plugged into each hub port and what it is called ("Left wheel" instead of port A).
   Kept in this browser for all programs (setting robot.ports = {A:{type, name}, ...}). Blocks show the names in
   their port menus, the generated Python has them as comments, and the toolbox hides parts for devices that
   aren't set up (app.js). Autoconfigure runs a small program on the hub that reports the device id on each port.
   Before every ▶ run the program's first line imports _portcheck, which stops the run before anything moves when
   a port has another device than the setup says; it prints "@@P A48 B0 ..." and app.js asks what to do.
   LEGO hubs need no hub program for either: the same report comes from device notifications (spikelink.js). */
const RobotPorts = (() => {
  const KEY = 'robot.ports', LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
  // kind: which blocks can use it (motor blocks, color / distance / force sensor blocks)
  const TYPES = [
    {key:'medium', label:'SPIKE medium motor', kind:'motor', ids:[48]},
    {key:'large', label:'SPIKE large motor', kind:'motor', ids:[49]},
    {key:'small', label:'SPIKE small motor', kind:'motor', ids:[65]},
    {key:'tmedium', label:'Technic medium angular motor', kind:'motor', ids:[75]},
    {key:'tlarge', label:'Technic large angular motor', kind:'motor', ids:[76]},
    {key:'motor', label:'Other motor (Technic L / XL, BOOST)', kind:'motor', ids:[38, 46, 47]},
    {key:'color', label:'Color sensor', kind:'color', ids:[61]},
    {key:'distance', label:'Distance sensor', kind:'distance', ids:[62]},
    {key:'force', label:'Force sensor', kind:'force', ids:[63]},
    {key:'colordist', label:'BOOST color distance sensor', kind:'other', ids:[37]},
    {key:'other', label:'Other device', kind:'other', ids:[]}
  ];
  const TYPE = Object.fromEntries(TYPES.map(t => [t.key, t]));
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  let cfg = null;

  const get = () => cfg || (cfg = AppSettings.get(KEY, {}) || {});
  function set(c) { cfg = c; AppSettings.set(KEY, c); }
  const kindOf = (p) => { const e = get()[p]; return e && TYPE[e.type] ? TYPE[e.type].kind : ''; };
  const name = (p) => (get()[p] && get()[p].name) || '';
  const label = (p) => name(p) || p;
  // For messages: "“Left wheel” (port A)", or "Motor A" when it has no name
  const title = (p, what) => name(p) ? '“' + name(p) + '” (port ' + p + ')' : what + ' ' + p;
  const comment = (p) => name(p) ? '  # ' + name(p).replace(/[\r\n]/g, ' ') : '';
  // Kinds that are set up, or null when nothing is set up yet (then the toolbox shows everything)
  function kinds() { const c = get(), ps = Object.keys(c); return ps.length ? new Set(ps.map(kindOf)) : null; }
  const typeOfId = (id) => TYPES.find(t => t.ids.includes(id)) || (id ? TYPE.other : null);
  const deviceName = (id) => { const t = typeOfId(id); return !t ? 'nothing' : t.key === 'other' ? 'a device (id ' + id + ')' : t.label; };

  // Port menu of a block: its kind of device first, then free ports, then the rest. Every port stays in the
  // menu so saved blocks keep their port. rotate moves the first ones to the end (the right drive motor).
  function options(kind, rotate) {
    const mine = LETTERS.filter(p => kindOf(p) === kind), free = LETTERS.filter(p => !kindOf(p));
    const order = mine.concat(free, LETTERS.filter(p => !mine.includes(p) && !free.includes(p)));
    const r = Math.min(rotate || 0, Math.max(0, (mine.length || free.length) - 1));
    return order.slice(r).concat(order.slice(0, r)).map(p => [label(p), p]);
  }

  // ---------- hub side ----------
  // want: {A:[48], ...} ids each port may have; null = report every port (autoconfigure)
  function checkPy(want) {
    const ports = want ? Object.keys(want) : LETTERS;
    const tup = (ids) => '(' + ids.join(', ') + (ids.length === 1 ? ',' : '') + ')';
    return [
      '# Robot setup check (added by the app for this run only)',
      'try:', '    from pybricks.iodevices import PUPDevice', 'except ImportError:', '    PUPDevice = None',
      'from pybricks.parameters import Port', '',
      'if PUPDevice:',
      '    s = []', '    bad = ' + (want ? 'False' : 'True'),
      '    for n, p, ok in [' + ports.map(p => "('" + p + "', Port." + p + ', ' + tup(want ? want[p] : []) + ')').join(', ') + ']:',
      '        try:', "            i = PUPDevice(p).info()['id']", '        except OSError:', '            i = 0',
      '        s.append(n + str(i))', '        if i not in ok:', '            bad = True',
      '    if bad:', "        print('@@P ' + ' '.join(s))", '        raise SystemExit'
    ].join('\n');
  }
  // Source of the _portcheck module for the current setup, or '' when there is nothing to check
  function checkSource() {
    const c = get(), want = {};
    Object.keys(c).sort().forEach(p => { const t = TYPE[c[p].type]; if (t && t.ids.length) want[p] = t.ids; });
    return Object.keys(want).length ? checkPy(want) : '';
  }
  // Import it on the program's first line when that can be done without moving the other lines down
  const withCheck = (code) => (/^(from |import |#|\s*$)/.test(code.split('\n', 1)[0]) ? 'import _portcheck; ' : 'import _portcheck\n') + code;

  const parse = (l) => Object.fromEntries(l.slice(4).trim().split(/\s+/).filter(Boolean).map(w => [w[0], Number(w.slice(1))]));
  let report = null, waiter = null, state = 'off', mpy = null;   // state of the autoconfigure program: off / starting / on
  // A "@@P" line from the hub: the answer to autoconfigure, or a run that stopped at the check
  function line(l) { const r = parse(l); if (waiter) { const w = waiter; waiter = null; w(r); } else report = r; }
  function takeReport() { const r = report; report = null; return r; }
  // Hub running events of the autoconfigure program (app.js leaves them out of the console)
  function running(r) {
    if (r && state === 'starting') { state = 'on'; return true; }
    if (!r && state === 'on') { state = 'off'; return true; }
    return false;
  }
  function lost() { state = 'off'; if (waiter) { const w = waiter; waiter = null; w(null); } }

  // LEGO hubs: the report from the last device notification. They only list SPIKE motors and sensors, so a port
  // set up as another device (Technic L / XL, BOOST) is left out when it shows nothing, instead of called empty.
  const LEGO_IDS = [48, 49, 65, 75, 76, 61, 62, 63, 64];
  async function legoReport() {
    let s = hubLink.snap;
    for (let t = 0; t < 20 && !(s && Date.now() - s.t < 1000); t++) { await new Promise(r => setTimeout(r, 100)); s = hubLink.snap; }
    if (!s) throw new Error('The hub did not send what is on its ports. Try again.');
    const c = get(), r = {};
    LETTERS.forEach(p => {
      const d = s.ports[p], t = c[p] && TYPE[c[p].type];
      if (d) r[p] = d.id; else if (!t || t.ids.some(i => LEGO_IDS.includes(i))) r[p] = 0;
    });
    return r;
  }
  // The check before ▶ on LEGO: the report when a port differs from the setup, else null (also when it can't tell)
  async function legoCheck() {
    if (!checkSource()) return null;
    try { const r = await legoReport(); return differences(r).length ? r : null; } catch (e) { return null; }
  }

  // BOOSTR firmware: the ports from its telemetry (hub.js), so no program is uploaded; an upload would replace
  // the program in the hub's selected slot.
  async function boostrReport() {
    const h = hubLink, since = Date.now(), was = h._teleMs, fresh = () => h.tele && h.tele.portsT > since;
    await h.telemetry(100, 3);
    try {
      for (let t = 0; t < 20 && !fresh(); t++) await new Promise(r => setTimeout(r, 100));
      if (!fresh()) throw new Error('The hub did not send what is on its ports. Try again.');
      await new Promise(r => setTimeout(r, 300));   // the ports can come in more than one packet
    } finally { if (was !== 100) h.telemetry(was > 0 ? was : 0, 3).catch(() => {}); }
    const r = {};
    LETTERS.forEach(p => { const d = h.tele.ports[p]; r[p] = d ? d.id : 0; });
    return r;
  }

  // Before Deploy (nothing runs): the report when a port differs from the setup, else null. LEGO from device
  // notifications, BOOSTR from telemetry. Stock Pybricks can't tell without running a program, so null there
  // (the program's own check stops it when it starts instead).
  async function deployCheck() {
    if (!checkSource() || !hubLink.connected) return null;
    if (hubLink.kind === 'lego') return legoCheck();
    if (!hubLink.boostr) return null;
    try { const r = await boostrReport(); return differences(r).length ? r : null; } catch (e) { return null; }
  }

  async function detect() {
    if (!hubLink.connected) throw new Error('Connect the hub first.');
    if (hubLink.kind === 'lego') return legoReport();
    if (hubLink.boostr) return boostrReport();
    state = 'starting';
    try {
      if (!mpy) mpy = await compilePy(checkPy(null), 'detect.py');
      const got = new Promise((res) => { waiter = res; setTimeout(() => { if (waiter === res) { waiter = null; res(null); } }, 10000); });
      await hubLink.downloadAndRun(mpy);
      const r = await got;
      if (!r) throw new Error('The hub did not answer. Try again.');
      return r;
    } catch (e) { state = 'off'; throw e; }
  }

  // Ports whose device is not what the setup says: [{p, text}]
  function differences(rep) {
    const c = get();
    return Object.keys(c).sort().filter(p => {
      const t = TYPE[c[p].type];
      return t && t.ids.length && rep[p] !== undefined && !t.ids.includes(rep[p]);
    }).map(p => ({p, text:'Port ' + p + (name(p) ? ' “' + name(p) + '”' : '') + ': set up as ' + TYPE[c[p].type].label +
      ', the hub ' + (rep[p] ? 'has ' + deviceName(rep[p]) : 'has nothing plugged in')}));
  }
  // Change those ports to what the hub has (names are kept; a port with nothing in it is removed)
  function adopt(rep) {
    const c = JSON.parse(JSON.stringify(get()));
    differences(rep).forEach(({p}) => { const t = typeOfId(rep[p]); if (t) c[p].type = t.key; else delete c[p]; });
    set(c);
  }

  // ---------- the Robot setup dialog ----------
  function typeSelect(sel) {
    const opt = (t) => '<option value="' + t.key + '"' + (t.key === sel ? ' selected' : '') + '>' + esc(t.label) + '</option>';
    const group = (g, f) => '<optgroup label="' + g + '">' + TYPES.filter(f).map(opt).join('') + '</optgroup>';
    return '<select data-t><option value="">Nothing</option>' + group('Motors', t => t.kind === 'motor') +
      group('Sensors', t => t.kind !== 'motor' && t.key !== 'other') + opt(TYPE.other) + '</select>';
  }
  // opts.auto: run Autoconfigure straight away (setup.js, when the robot setup was never done)
  function dialog(opts) {
    return new Promise((resolve) => {
      const c0 = get();
      const rows = LETTERS.map(p => '<div class="rp-row" data-p="' + p + '"><b class="rp-port">' + p + '</b>' +
        typeSelect(c0[p] && c0[p].type) + '<input data-n maxlength="24" spellcheck="false" placeholder="name, e.g. ' +
        (p === 'A' ? 'Left wheel' : p === 'B' ? 'Right wheel' : 'Arm') + '" value="' + esc((c0[p] && c0[p].name) || '') + '">' +
        '<span class="rp-found"></span></div>').join('');
      const c = Dialogs.open('<div class="dlg-title">Robot setup</div><button class="dlg-x" data-act="x">✕</button>' +
        '<div class="dlg-body"><div class="dlg-msg">Tell the app what is plugged into each port and give it a name. Blocks show ' +
        'the name instead of the port letter, the toolbox hides the parts you have nothing for (Customize can show them again), ' +
        'and before each run the hub checks that the ports still have these devices.</div>' +
        '<div class="rp-auto"><button data-act="auto">↻ Autoconfigure from the hub</button><span class="rp-msg"></span></div>' +
        '<div class="rp-list">' + rows + '</div><div class="dlg-err"></div></div>' +
        '<div class="dlg-foot"><button data-act="cancel">CANCEL</button><span class="vsep"></span><button data-act="clear">CLEAR ALL</button>' +
        '<span class="vsep"></span><button data-act="save">SAVE</button></div>', true);
      const err = c.querySelector('.dlg-err'), msg = c.querySelector('.rp-msg'), row = (p) => c.querySelector('[data-p="' + p + '"]');
      const done = (v) => { Dialogs.close(); resolve(v); };
      async function auto() {
        if (!hubLink.connected) { msg.textContent = 'Connect the hub first (the button at the top right of the editor).'; return; }
        msg.textContent = 'Looking at the ports…' + (hubLink.kind === 'lego' ? '' : ' (this stops a program running on the hub)');
        try {
          const r = await detect();
          LETTERS.forEach(p => {
            // LEGO hubs don't report devices other than SPIKE ones: keep what is set up
            if (r[p] === undefined) { row(p).querySelector('.rp-found').textContent = 'hub: can’t tell'; return; }
            const t = typeOfId(r[p]);
            row(p).querySelector('[data-t]').value = t ? t.key : '';
            row(p).querySelector('.rp-found').textContent = 'hub: ' + deviceName(r[p]);
          });
          msg.textContent = 'Done. Check the types, add names, then save.';
        } catch (e) { msg.textContent = e.message; }
      }
      function save() {
        const out = {}, seen = {};
        for (const p of LETTERS) {
          const t = row(p).querySelector('[data-t]').value, n = row(p).querySelector('[data-n]').value.trim();
          if (!t) continue;
          const k = n.toLowerCase();
          if (n && (seen[k] || (LETTERS.includes(n.toUpperCase()) && n.toUpperCase() !== p))) {
            err.textContent = 'Port ' + p + ': the name “' + n + '” is already used. Give each port its own name.'; return;
          }
          if (n) seen[k] = true;
          out[p] = {type:t, name:n};
        }
        set(out); done(out);
      }
      c.addEventListener('click', (e) => {
        const a = e.target.dataset && e.target.dataset.act;
        if (a === 'x' || a === 'cancel') done(null);
        if (a === 'auto') auto();
        if (a === 'clear') c.querySelectorAll('[data-t]').forEach(s => { s.value = ''; });
        if (a === 'save') save();
      });
      if (opts && opts.auto && hubLink.connected) auto();
    });
  }

  return {TYPES, get, set, name, label, title, comment, kinds, options, checkSource, withCheck,
    line, takeReport, running, lost, detect, legoCheck, deployCheck, differences, adopt, dialog};
})();
