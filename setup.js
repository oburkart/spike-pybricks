/* Setup screens (spike-firmware-build-plan.md §4): the first-time setup, and the screen shown when a hub with the
   other firmware connects. The differences come from Firmware.DIFFS / NOTES (firmware.js). Off with ?lego=0.
   Settings: setup.done, hub.expect ('pybricks' | 'lego' | 'auto'), hub.last (kind of the hub used last),
   hub.noAsk ({hub name: kind} for "don't ask again for this hub"). Uses app.js globals at run time (ws, cur, hubLink). */
const Setup = (() => {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const LINKS = {
    pybricks:'<a href="https://code.pybricks.com" target="_blank" rel="noopener">code.pybricks.com</a>',
    lego:'<a href="https://spike.legoeducation.com" target="_blank" rel="noopener">the SPIKE App 3</a>'
  };
  let busy = false;   // a setup screen is open: connecting from it doesn't open another one

  // One screen: title, HTML text, buttons [[value, label]]. Resolves {v, form} (form: the [data-f] inputs) or null.
  function page(title, html, buttons) {
    return new Promise((resolve) => {
      const c = Dialogs.open('<div class="dlg-title">' + esc(title) + '</div><button class="dlg-x" data-act="x">✕</button>' +
        '<div class="dlg-body"><div class="dlg-msg">' + html + '</div><div class="choice-list">' +
        buttons.map(([v, l]) => '<button data-v="' + esc(v) + '">' + esc(l) + '</button>').join('') + '</div></div>', true);
      const inp = c.querySelector('input[type=text]');
      if (inp) inp.focus();
      c.addEventListener('click', (e) => {
        const t = e.target;
        if (t.dataset && t.dataset.act === 'x') { Dialogs.close(); resolve(null); return; }
        const v = t.dataset && t.dataset.v;
        if (!v) return;
        const form = {};
        c.querySelectorAll('[data-f]').forEach(el => { form[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value; });
        Dialogs.close(); resolve({v, form});
      });
    });
  }
  const list = (items) => '<ul class="setup-list">' + items.map(t => '<li>' + t + '</li>').join('') + '</ul>';
  const stopTitles = () => Firmware.DIFFS.map(d => esc(d.title.toLowerCase()));

  // What's different on LEGO firmware: the "can't be done" rows first, then what works a bit differently
  function legoNotes() {
    return '<p><b>Not available, so these blocks won’t be in the toolbox:</b></p>' +
      list(Firmware.DIFFS.map(d => '<b>' + esc(d.title) + '</b>: ' + esc(d.text))) +
      '<p><b>Works, but a bit differently:</b></p>' + list(Firmware.NOTES.map(([t, x]) => '<b>' + esc(t) + '</b>: ' + esc(x))) +
      '<p><b>Slots:</b> choose a slot with the hub’s buttons or the slot picker next to the hub name, then press ▶.</p>';
  }
  function notesFor(kind) {
    if (kind === 'boostr') return '<p>BOOSTR is this app’s own version of Pybricks. Every block is available, plus:</p>' + list(BOOSTR_ADDS) +
      '<p>Install it from here: Settings ⚙ → <b>Install BOOSTR firmware…</b> (Chrome or Edge, with a USB cable).</p>';
    if (kind === 'pybricks') return '<p>Install Pybricks on the hub at ' + LINKS.pybricks + '. Every block is available.</p>' +
      '<p>Even better: the <b>BOOSTR firmware</b>, this app’s own Pybricks with 25 slots and live view. Settings ⚙ → <b>Install BOOSTR firmware…</b></p>';
    if (kind === 'lego') return '<p>Keep the hub up to date in ' + LINKS.lego + ' (it can’t be updated from here).</p>' + legoNotes();
    return '<p>BOOSTR is installed from this app (Settings ⚙ → <b>Install BOOSTR firmware…</b>). Pybricks is installed at ' + LINKS.pybricks + '. The LEGO firmware is updated in ' + LINKS.lego + '.</p>' +
      '<p>Until a hub connects, every block is shown. When it connects, the app shows what that hub can run.</p>';
  }
  async function connect() {
    if (hubLink.connected) return hubLink.kind;   // already connected: check that hub, don't open a second link
    try { await connectAny(hubEvents); } catch (e) { if (e.name !== 'NotFoundError') conLog('Connect failed: ' + e.message + '\n', 'err'); }
    return hubLink.connected ? hubLink.kind : null;
  }

  // ---------- 4a: first-time setup ----------
  async function run() {
    busy = true;
    try { await steps(); } finally { busy = false; AppSettings.set('setup.done', true); }
  }
  async function steps() {
    let r = await page('Welcome',
      '<p><b>BOOSTR Studio</b> programs LEGO SPIKE Prime hubs with blocks or Python, and runs the programs over Bluetooth.</p>' +
      '<p>You need Chrome or Edge, and a computer with Bluetooth.</p>', [['next', 'Next'], ['skip', 'Skip setup']]);
    if (!r || r.v === 'skip') return;

    r = await page('What’s on your SPIKE hubs?',
      '<p>Any of them is fine. Programs work on all of them. This sets which blocks and tutorials you see before a hub is connected.</p>',
      [['boostr', 'BOOSTR firmware (recommended)'], ['pybricks', 'Pybricks'], ['lego', 'LEGO (SPIKE App 3)'], ['auto', 'A mix / not sure'], ['check', 'Connect a hub and check']]);
    if (!r) return;
    let kind = r.v;
    if (kind === 'check') kind = (await connect()) || 'auto';
    if (kind === 'pybricks' && hubLink.connected && hubLink.boostr) kind = 'boostr';
    AppSettings.set('hub.expect', kind === 'boostr' ? 'pybricks' : kind);   // BOOSTR is Pybricks: same blocks
    if (hubLink.connected) AppSettings.set('hub.last', hubLink.kind);

    const titles = {lego:'LEGO firmware', pybricks:'Pybricks firmware', boostr:'BOOSTR firmware'};
    const next = [['next', 'Next']];
    if (kind === 'boostr' && !(hubLink.connected && hubLink.boostr)) next.push(['install', 'Install it now…']);
    r = await page(titles[kind] || 'All firmwares', notesFor(kind), next);
    if (!r) return;
    if (r.v === 'install') await installBoostr();   // then on with the rest of setup

    const named = hubLink.connected && (hubLink.kind === 'lego' || hubLink.boostr);   // hubs this app can rename
    if (named) {
      r = await page('Name the hub', '<p>Give the hub a name your team will recognize in the Connect list (it shows after the hub restarts).</p>' +
        '<input class="dlg-input" type="text" data-f="name" maxlength="' + (hubLink.boostr ? 15 : 30) + '" value="' + esc(hubLink.name) + '">', [['name', 'Rename'], ['next', 'Skip']]);
      if (!r) return;
      if (r.v === 'name' && r.form.name.trim() && r.form.name.trim() !== hubLink.name) {
        try { await renameHub(r.form.name); } catch (e) { conLog(e.message + '\n', 'err'); }
      }
    }

    r = await page('Your team', '<p>Team name (shown on the home page):</p>' +
      '<input class="dlg-input" type="text" data-f="team" maxlength="60" placeholder="e.g. Team 12345 Brick Wizards" value="' + esc(AppSettings.get('home.team', '')) + '">' +
      '<p>Programs are saved only in this browser. Press <b>Back up all programs</b> on the home page every week, or choose an autosave folder.</p>', [['next', 'Next']]);
    if (!r) return;
    if (r.form.team !== undefined) AppSettings.set('home.team', r.form.team.trim());

    const robot = RobotPorts.kinds() ? 'Check the robot setup' : 'Set up the robot (ports)' + (hubLink.connected ? ', with Autoconfigure' : '');
    r = await page('Ready', '<p>Next: tell the app which motors and sensors are on which port, or start with a tutorial.</p>',
      [['learn', 'Start learning'], ['robot', robot], ['done', 'Done']]);
    if (!r) return;
    if (r.v === 'robot') setTimeout(() => RobotPorts.dialog(), 0);
    if (r.v === 'learn') { if (typeof goHome === 'function' && cur) goHome(); setTimeout(() => $('learn').scrollIntoView({behavior:'smooth'}), 50); }
  }

  // Shown once per browser; people who already have programs get a short note instead
  async function first() {
    if (!Firmware.on || AppSettings.get('setup.done', false)) return;
    if (!Projects.list().length) return run();
    busy = true;
    const r = await page('New: LEGO firmware support',
      '<p>Nothing changes for Pybricks hubs. Hubs with the LEGO SPIKE App 3 firmware can now run your programs too.</p>',
      [['ok', 'OK'], ['setup', 'Run setup']]);
    busy = false;
    AppSettings.set('setup.done', true);
    if (r && r.v === 'setup') run();
  }

  // ---------- 4b: a hub with the other firmware connected ----------
  async function connected(h) {
    if (!Firmware.on || busy) return;
    const last = AppSettings.get('hub.last', null), exp = AppSettings.get('hub.expect', 'auto');
    const differs = last ? last !== h.kind : exp !== 'auto' && exp !== h.kind;
    if (!differs || (AppSettings.get('hub.noAsk', {})[h.name] === h.kind)) { AppSettings.set('hub.last', h.kind); return; }
    busy = true;
    try { await otherFirmware(h); } finally { busy = false; }
  }
  async function otherFirmware(h) {
    const lego = h.kind === 'lego', noAsk = '<label class="pick-row"><input type="checkbox" data-f="noAsk"><span>Don’t ask again for this hub</span></label>';
    if (!lego) {
      const r = await page('This hub runs Pybricks', '<p>“' + esc(h.name) + '” uses Pybricks. All blocks are available again.</p>' + noAsk,
        [['ok', 'OK, use this hub'], ['disc', 'Disconnect']]);
      return answer(h, r);
    }
    const found = cur && cur.kind === 'blocks' ? Firmware.issues(ws) : [];
    const nb = found.reduce((n, f) => n + f.blocks.length, 0);
    const prog = nb ? '<p><b>This program:</b> ' + nb + ' block' + (nb > 1 ? 's' : '') + ' can’t run here (' +
      found.map(f => esc(f.d.title)).join(', ') + ').</p>' : '';
    const t = stopTitles();
    const html = '<p>“' + esc(h.name) + '” uses the LEGO SPIKE firmware (' + esc(h.fw) + '). Your programs will run on it, with a few differences:</p>' +
      list(['The ' + t.slice(0, -1).join(', ') + ' and ' + t[t.length - 1] + ' blocks aren’t available, so they’re hidden from the toolbox',
        'The center button always stops the program', 'Driving uses the app’s own gyro control',
        '▶ puts the program in the slot shown in the slot picker (it follows the hub’s buttons)']) + prog + noAsk;
    const btns = [['ok', 'OK, use this hub']];
    if (nb) btns.push(['show', 'Show me']);
    btns.push(['notes', 'What’s different?'], ['robot', RobotPorts.kinds() ? 'Check the robot setup' : 'Set up the robot (Autoconfigure)'], ['disc', 'Disconnect']);
    const r = await page('This hub runs LEGO firmware', html, btns);
    answer(h, r);
    if (!r) return;
    if (r.v === 'show') { const b = found[0].blocks[0]; ws.centerOnBlock(b.id); b.select(); }
    if (r.v === 'notes') await page('What’s different on LEGO firmware', legoNotes(), [['ok', 'OK']]);
    if (r.v === 'robot') setTimeout(checkRobot, 0);
  }
  // Compare the robot setup with what the hub reports; never set up: open it with Autoconfigure running
  async function checkRobot() {
    if (!RobotPorts.kinds() || !hubLink.snap) { RobotPorts.dialog({auto:true}); return; }   // no report yet: Autoconfigure waits for it
    const rep = await RobotPorts.legoCheck();
    if (rep) portMismatch(rep, true);
    else await page('The robot setup matches', '<p>The ports on this hub have the devices your robot setup says.</p>',
      [['ok', 'OK'], ['robot', 'Open robot setup…']]).then(r => { if (r && r.v === 'robot') RobotPorts.dialog(); });
  }
  function answer(h, r) {
    if (r && r.v === 'disc') { hubLink.disconnect(); return; }
    AppSettings.set('hub.last', h.kind);   // closing the screen also means "use this hub"
    if (r && r.form.noAsk) AppSettings.set('hub.noAsk', Object.assign({}, AppSettings.get('hub.noAsk', {}), {[h.name]: h.kind}));
  }

  // ---------- BOOSTR firmware (spike-firmware-build-plan.md Phase 10) ----------
  // firmware/boostr.json: {version (the hub's firmware revision, ends in -boostr), file, date, hub}. The zip sits next to it.
  let bxInfo;
  // file is dropped when the zip isn't there, so nothing links to a missing download
  const boostrInfo = () => bxInfo || (bxInfo = fetch('firmware/boostr.json', {cache:'no-cache'})
    .then(r => r.ok ? r.json() : null)
    .then(async (i) => { if (i && i.file && !(await fetch('firmware/' + i.file, {method:'HEAD', cache:'no-cache'})).ok) i.file = ''; return i; })
    .catch(() => null));
  const BOOSTR_ADDS = ['25 program slots, with the program names kept on the hub', 'Live view of the hub, motors and sensors, even while a program runs',
    'Rename the hub, choose the stop button and calibrate the gyro from this app', 'Errors from runs started on the hub show in the console when you connect',
    'Saved settings for Python programs (kv_get / kv_set)'];
  // Installed right here over USB (flasher.js): what it adds and the hub name → update mode → choose the hub → write
  const GOING_BACK = '<p><b>Going back</b> to stock Pybricks: ' + LINKS.pybricks + ' → Settings → Install Pybricks Firmware. ' +
    'To LEGO firmware: ' + LINKS.lego + '. Your programs in this app stay either way.</p>';
  async function installBoostr() {
    const info = await boostrInfo(), zip = info && info.file ? 'firmware/' + info.file : null;
    if (!zip) { await page('Install the BOOSTR firmware', '<p><b>The firmware isn’t on this site yet.</b> Ask your coach.</p>', [['ok', 'OK']]); return; }
    if (!Flasher.usb()) { await page('Install the BOOSTR firmware', '<p>Installing needs USB access, which only <b>Chrome</b> and <b>Edge</b> on a computer have.</p>', [['ok', 'OK']]); return; }
    const ver = info.version ? ' (version ' + esc(info.version) + (info.date ? ', ' + esc(info.date) : '') + ')' : '';
    let r = await page('Install the BOOSTR firmware',
      '<p>BOOSTR firmware' + ver + ' is this app’s own version of Pybricks for the <b>' + esc(info.hub || 'SPIKE Prime hub') + '</b>. Every Pybricks block works, plus:</p>' +
      list(BOOSTR_ADDS) +
      '<p><b>Installing erases the programs and settings on the hub.</b> Your programs in this app are not touched.</p>' +
      '<p>Hub name (shows in the Connect list, at most 15 letters):</p><input class="dlg-input" type="text" data-f="name" maxlength="15" value="' +
      esc(hubLink.connected ? hubLink.name : AppSettings.get('boostr.lastName', '')) + '" placeholder="e.g. Rockets 1">' + GOING_BACK,
      [['next', 'Next'], ['cancel', 'Cancel']]);
    if (!r || r.v !== 'next') return;
    const name = (r.form.name || '').trim();
    if (new TextEncoder().encode(name).length > 15) { conLog('The hub name can be at most 15 characters long.\n', 'err'); return; }
    if (name) AppSettings.set('boostr.lastName', name);

    for (;;) {
      r = await page('Put the hub in update mode',
        '<ol class="setup-list"><li>Turn the hub off and unplug its USB cable.</li>' +
        '<li>Hold down the <b>Bluetooth button</b> (top right) and plug the USB cable into the computer.</li>' +
        '<li>Keep holding until the Bluetooth light flashes in different colors, then let go.</li>' +
        '<li>Click <b>Choose the hub</b> and pick <b>LEGO Technic Large Hub in DFU Mode</b> (or similar).</li></ol>' +
        '<p><b>Not in the list on Windows?</b> Windows needs the WinUSB driver for the hub’s update mode once: get <a href="https://zadig.akeo.ie" target="_blank" rel="noopener">Zadig</a>, ' +
        'choose the hub in update mode, pick <b>WinUSB</b> and click Install Driver. Then try again.</p>',
        [['pick', 'Choose the hub'], ['compare', 'Compare only (writes nothing)'], ['cancel', 'Cancel']]);
      if (!r || (r.v !== 'pick' && r.v !== 'compare')) return;
      let dev;
      try { dev = await Flasher.pick(); } catch (e) { if (e.name === 'NotFoundError') continue; conLog('USB: ' + e.message + '\n', 'err'); continue; }
      if (r.v === 'compare') { await compareBoostr(dev, zip, name); return; }
      if (await writeBoostr(dev, zip, name)) return;
    }
  }
  // Diagnosis: what is on the hub (say, after code.pybricks.com installed the same zip under the same name) against
  // what this installer would write. Every difference goes to the console.
  async function compareBoostr(dev, zip, name) {
    const c = Dialogs.open('<div class="dlg-title">Comparing</div><div class="dlg-body"><div class="dlg-msg">' +
      '<p class="fl-msg">Getting the firmware…</p><progress class="fl-bar" max="1" value="0" style="width:100%"></progress></div></div>', true);
    const say = (t, p) => { c.querySelector('.fl-msg').textContent = t; if (p != null) c.querySelector('.fl-bar').value = p; };
    const hex = (a) => a.map(x => x.toString(16).padStart(2, '0')).join(' ');
    try {
      const res = await fetch(zip, {cache:'no-cache'});
      if (!res.ok) throw new Error('Could not download the firmware (' + res.status + ').');
      const fw = await Flasher.loadFirmware(await res.arrayBuffer(), name);
      const diffs = await Flasher.compare(dev, fw, say);
      Dialogs.close();
      conLog('Compare, name “' + name + '”, image ' + fw.image.length + ' bytes from 0x' + fw.start.toString(16) + ': ' +
        (diffs.length ? diffs.length + (diffs.length >= 50 ? '+' : '') + ' difference(s)' : 'the hub has exactly this image (and 0xFF for 4 KB after it)') + '\n', 'sys');
      diffs.forEach(d => conLog('  0x' + d.addr.toString(16) + (d.addr - fw.start >= fw.image.length ? ' (after the image)' : '') +
        '\n    hub:  ' + hex(d.hub) + '\n    ours: ' + hex(d.ours) + '\n', 'sys'));
    } catch (e) { Dialogs.close(); conLog('Compare failed: ' + e.message + '\n', 'err'); }
  }
  // Progress screen while it writes. Returns true when done or given up, false to try update mode again.
  async function writeBoostr(dev, zip, name) {
    if (hubLink.connected) hubLink.disconnect();
    const c = Dialogs.open('<div class="dlg-title">Installing the BOOSTR firmware</div><div class="dlg-body"><div class="dlg-msg">' +
      '<p class="fl-msg">Getting the firmware…</p><progress class="fl-bar" max="1" value="0" style="width:100%"></progress>' +
      '<p>Keep the USB cable plugged in and don’t close this page.</p></div></div>', true);
    const say = (t, p) => { c.querySelector('.fl-msg').textContent = t; if (p != null) c.querySelector('.fl-bar').value = p; };
    try {
      const res = await fetch(zip, {cache:'no-cache'});
      if (!res.ok) throw new Error('Could not download the firmware (' + res.status + ').');
      const fw = await Flasher.loadFirmware(await res.arrayBuffer(), name);
      const res2 = await Flasher.flash(dev, fw, say);
      Dialogs.close();
      conLog('BOOSTR firmware ' + (fw.meta['firmware-version'] || '') + ' installed' + (name ? ' as “' + name + '”' : '') +
        (res2.verified ? ' and checked' : ' (this hub’s update mode can’t be read back, so it wasn’t checked)') + '\n', 'sys');
      await page('Done', '<p>The hub restarts with the BOOSTR firmware. If its light stays off, unplug the USB cable and press the center button. ' +
        'Then click <b>Connect</b> and choose <b>' + esc(name || 'the hub') + '</b>.</p>', [['ok', 'OK']]);
      return true;
    } catch (e) {
      Dialogs.close();
      conLog('Installing the firmware failed: ' + e.message + '\n', 'err');
      const r = await page('Installing didn’t work', '<p>' + esc(e.message) + '</p><p>The hub is fine: it can always go back into update mode. ' +
        'Unplug it, put it in update mode again and retry.</p>' + GOING_BACK, [['again', 'Try again'], ['cancel', 'Close']]);
      return !r || r.v !== 'again';
    }
  }
  // On connect: stock Pybricks → one note per hub that BOOSTR exists; BOOSTR → a note when the site has another version
  async function firmwareNote(h) {
    if (h.kind !== 'pybricks') return;
    const info = await boostrInfo();
    if (!h.boostr) {
      const told = AppSettings.get('boostr.told', {});
      if (told[h.name] || !(info && info.file)) return;
      AppSettings.set('boostr.told', Object.assign({}, told, {[h.name]: true}));
      conLog('Tip: the BOOSTR firmware adds 25 slots, live view while programs run and more to this hub. Settings ⚙ → Install BOOSTR firmware…\n', 'sys');
    } else if (info && info.version && h.fw && h.fw !== info.version) {
      conLog('This hub has BOOSTR firmware ' + h.fw + '; this site has ' + info.version + '. Settings ⚙ → Install BOOSTR firmware… to update.\n', 'sys');
    }
  }

  return {first, run, connected, installBoostr, firmwareNote, notes:() => page('What’s different on LEGO firmware', legoNotes(), [['ok', 'OK']])};
})();
