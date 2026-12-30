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
    if (kind === 'pybricks') return '<p>Install Pybricks on the hub at ' + LINKS.pybricks + '. Every block is available.</p>';
    if (kind === 'lego') return '<p>Keep the hub up to date in ' + LINKS.lego + ' (it can’t be updated from here).</p>' + legoNotes();
    return '<p>Pybricks is installed at ' + LINKS.pybricks + '. The LEGO firmware is updated in ' + LINKS.lego + '.</p>' +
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
      '<p>Either is fine. Programs work on both. This sets which blocks and tutorials you see before a hub is connected.</p>',
      [['pybricks', 'Pybricks'], ['lego', 'LEGO (SPIKE App 3)'], ['auto', 'A mix / not sure'], ['check', 'Connect a hub and check']]);
    if (!r) return;
    let kind = r.v;
    if (kind === 'check') kind = (await connect()) || 'auto';
    AppSettings.set('hub.expect', kind);
    if (hubLink.connected) AppSettings.set('hub.last', hubLink.kind);

    r = await page(kind === 'lego' ? 'LEGO firmware' : kind === 'pybricks' ? 'Pybricks firmware' : 'Both firmwares', notesFor(kind), [['next', 'Next']]);
    if (!r) return;

    if (kind === 'lego' && hubLink.connected && hubLink.kind === 'lego') {
      r = await page('Name the hub', '<p>Give the hub a name your team will recognize in the Connect list (it shows after the hub restarts).</p>' +
        '<input class="dlg-input" type="text" data-f="name" maxlength="30" value="' + esc(hubLink.name) + '">', [['name', 'Rename'], ['next', 'Skip']]);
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

  return {first, run, connected, notes:() => page('What’s different on LEGO firmware', legoNotes(), [['ok', 'OK']])};
})();
