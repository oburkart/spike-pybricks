/* Which firmware the hub runs, and what is different on LEGO firmware (spike-firmware-build-plan.md §3).
   One table (DIFFS) drives the toolbox hiding, the button menus, the warning icons on blocks, the ▶ check,
   PyAssist, the Learn list and the setup screens (setup.js). Loaded after storage.js and spikelink.js.
   LEGO support is on unless the link has ?lego=0 (LEGO_ON); then nothing here hides or warns. */
const Firmware = (() => {
  // Can't be done on LEGO firmware. stop: ▶ stops before uploading; warn: ▶ runs anyway and says what is skipped.
  // blocks: block types, hidden from the toolbox; values: dropdown values left out of the menus (on these blocks);
  // py: Python names PyAssist flags; pyRe: the same in a Python program, for the ▶ check.
  const DIFFS = [
    {id:'xbox', title:'Xbox controller', level:'stop', cat:'xbox',
      blocks:['xbox_connect', 'xbox_joystick', 'xbox_trigger', 'xbox_button', 'xbox_dpad', 'xbox_rumble'],
      py:['XboxController'], pyRe:/\bXboxController\b/,
      text:'The Xbox controller only works with Pybricks firmware.',
      hint:'Run this program on a hub with Pybricks firmware, or take the Xbox blocks out.'},
    {id:'stopbtn', title:'Set program stop button', level:'warn', blocks:['pb_stop_button'],
      py:['set_stop_button'], pyRe:/\.set_stop_button\s*\(/,
      text:'On LEGO firmware the center button always stops the program, so "set program stop button" is skipped.',
      hint:'Nothing to do: the program runs without it.'},
    {id:'buttons', title:'Center and Bluetooth buttons', level:'stop', field:'BTN', values:['CENTER', 'BLUETOOTH'],
      valueBlocks:['wait_button', 'hub_button'], pyRe:/\bButton\.(CENTER|BLUETOOTH)\b/,
      text:'Programs on LEGO firmware can only read the left and right buttons. The center button always stops the program.',
      hint:'Use the left or right button instead.'},
    {id:'battery', title:'Battery voltage', level:'stop', blocks:['pb_battery'], py:['voltage'], pyRe:/\.battery\.voltage\s*\(/,
      text:'The battery voltage block isn\'t available on LEGO firmware yet. The app shows the battery % next to the hub name.',
      hint:'Take the battery voltage block out, or run on a Pybricks hub.'},
    {id:'load', title:'Motor load', level:'stop', blocks:['motor_load'], py:['load'], pyRe:/\.load\s*\(\s*\)/,
      text:'LEGO firmware can\'t measure how much load holds a motor back.',
      hint:'Use "is stalled?" or the motor speed instead.'}
  ];
  // Works, but behaves a bit differently (for the setup screens and the "What's different" tutorial)
  const NOTES = [
    ['Driving straight and turning', 'The app holds the heading with the gyro itself. Turns may land a degree or two differently.'],
    ['Run until stalled / is stalled?', 'Worked out from the motor speed, so a stall takes a moment longer to notice.'],
    ['Hub light colors', 'LEGO has 11 colors: cyan and violet show as the nearest one. Blink and animate are copied by the app.'],
    ['Play notes', 'Played as beeps: same tune, slightly different sound.'],
    ['Program size', 'The hub compiles the program itself, so very large programs can run out of memory.'],
    ['Program slots', 'The hub keeps 20 programs. ▶ puts the program in the slot shown in the slot picker, which follows the hub\'s left and right buttons.']
  ];

  const on = typeof LEGO_ON !== 'undefined' && LEGO_ON;
  let connected = null;   // kind of the connected hub ('pybricks' | 'lego'), null when none
  let boostr = false;     // the connected hub has the BOOSTR firmware (kind 'pybricks', with slots)
  const listeners = [];

  // Connected hub, else the firmware this browser last used, else the one set up before (auto: nothing hidden)
  function current() {
    if (connected) return connected;
    if (!on) return null;
    const last = AppSettings.get('hub.last', null), exp = AppSettings.get('hub.expect', 'auto');
    return last || (exp === 'auto' ? null : exp);
  }
  const lego = () => on && current() === 'lego';
  // The hub keeps programs in slots: LEGO firmware, or a connected BOOSTR hub
  const slots = () => lego() || boostr;

  let was = current(), wasBx = boostr;
  function changed() {
    const now = current();
    if (now === was && boostr === wasBx) return;
    was = now; wasBx = boostr;
    listeners.forEach(f => f(now));
  }
  function setConnected(kind, bx) { connected = kind || null; boostr = !!(kind && bx); changed(); }
  // Choosing the firmware (Settings or setup) forgets the last hub's, so the choice shows until a hub connects
  if (typeof AppSettings !== 'undefined') AppSettings.onChange((k) => {
    if (k === 'hub.expect' && AppSettings.get('hub.last', null)) { AppSettings.set('hub.last', null); return; }
    if (k === 'hub.last' || k === 'hub.expect') changed();
  });

  // {cats:Set of category keys, types:Set of block types} that the toolbox leaves out
  function hiddenBlocks() {
    const out = {cats:new Set(), types:new Set()};
    if (!lego()) return out;
    DIFFS.forEach(d => { if (d.cat) out.cats.add(d.cat); (d.blocks || []).forEach(t => out.types.add(t)); });
    return out;
  }
  // A dropdown's options: on LEGO the values it can't do are left out, except the value the block already has
  function menu(field, options, value) {
    if (!lego()) return options;
    const no = new Set(DIFFS.filter(d => d.field === field).flatMap(d => d.values));
    const out = options.filter(o => !no.has(o[1]) || o[1] === value);
    return out.length ? out : options;
  }
  function blockIssue(b) {
    return DIFFS.find(d => (d.blocks && d.blocks.includes(b.type)) ||
      (d.valueBlocks && d.valueBlocks.includes(b.type) && d.values.includes(String(b.getFieldValue(d.field)))));
  }
  // What in this program can't run on LEGO firmware: [{d, blocks}] for blocks, or [{d, line}] for Python code
  function issues(w) {
    if (!lego()) return [];
    const by = new Map();
    w.getAllBlocks(false).forEach(b => {
      if (b.isInFlyout || !b.isEnabled() || !blockRuns(b)) return;   // loose stacks don't run, so they can't stop ▶
      const d = blockIssue(b);
      if (d) { if (!by.has(d)) by.set(d, []); by.get(d).push(b); }
    });
    return [...by].map(([d, blocks]) => ({d, blocks}));
  }
  function pyIssues(code) {
    if (!lego() || !/^\s*from\s+pybricks\b/m.test(code)) return [];   // LEGO-API Python: nothing to check
    const out = [], lines = code.split('\n');
    DIFFS.forEach(d => {
      const i = lines.findIndex(l => d.pyRe && d.pyRe.test(l.replace(/#.*/, '')));
      if (i >= 0) out.push({d, line:i + 1});
    });
    return out;
  }
  // Warning triangles on blocks that can't run on LEGO firmware (cleared again for Pybricks)
  function mark(w) {
    const l = lego();
    w.getAllBlocks(false).forEach(b => {
      const d = l && blockIssue(b);
      if (d || b.fwWarn_) { b.setWarningText(d ? d.text + '\nFix: ' + d.hint : null, 'firmware'); b.fwWarn_ = !!d; }
    });
  }
  const pyBlocked = (name) => lego() && DIFFS.some(d => d.py && d.py.includes(name));
  // Learn leaves out firmware:'pybricks' tutorials on LEGO, firmware:'lego' ones everywhere else,
  // firmware:'slots' ones unless the hub has slots (LEGO or BOOSTR),
  // and firmware:'both' ones (about the firmwares) while LEGO support is off
  const tutorialHidden = (t) => t.firmware === 'pybricks' ? lego() : t.firmware === 'lego' ? !lego() :
    t.firmware === 'slots' ? !slots() : t.firmware === 'both' && !on;

  return {DIFFS, NOTES, on, current, lego, slots, setConnected, onChange:(f) => listeners.push(f),
    hiddenBlocks, menu, issues, pyIssues, mark, pyBlocked, tutorialHidden};
})();
