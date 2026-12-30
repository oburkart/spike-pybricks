/* Path actions: blocks that run at a point of a path plan, at its start or at its end position.
   Double-click a point, the Start or the End in the Path Plotter and a block canvas opens over the plan (edit()).
   The blocks are kept in the plan: point.blk, or the plotter's hidden actstart / actend inputs, as
   {state, n (blocks), mode 'drive' | 'wait', limit (s, '' = none), drives (uses Movement blocks)}.
   "Run in parallel": the blocks start as the robot gets there and run while it drives on (turns too).
   "Run and wait": the path goes on when they finish. Actions with Movement blocks always wait, after the actions
   still running are done. A time limit stops the blocks (and their motors) after that many seconds.
   On the hub every action is a generator: build() turns its blocks into Python where each wait, motor move and
   loop round yields, and the planner's own waits step the running actions along (PA_PY). Loaded after app.js. */
const PA_BEGIN = '# ---- path actions (added automatically, edit the blocks at the path plan points instead) ----';
const PA_END = '# ---- end of path actions ----';
const PA_OPEN = '# -- path actions of this plan --', PA_CLOSE = '# -- end of path actions of this plan --', PA_TAG = '  # path action';

// Hub side, once per program (after the planner's robot is made). The planner's wait() is swapped for one that
// also steps the actions, its drive base turns and drives straight without blocking while actions run, and its
// follow() starts the keep-driving actions of inner points as the robot passes them.
const PA_PY = [
  'import fll_paths as _fp',
  '_wait = wait',
  '_aclock = StopWatch()',
  '_acts = []',
  '_apts = {}',
  '_anow = []',
  '_pdrive_speed = 400',
  "_ar = getattr(robot, 'robot', robot)  # the planner's robot (inside the coordinate frame, if there is one)",
  '_pdrive = _ar.db',
  '',
  '',
  'def _sleep(ms):',
  '    end = _aclock.time() + ms',
  '    while _aclock.time() < end:',
  '        yield',
  '',
  '',
  '# Step versions of the blocks that would wait: a beep keeps sounding (negative duration) until it is stopped',
  'def _beep(f=500, ms=100):',
  '    hub.speaker.beep(f, -1)',
  '    yield from _sleep(ms)',
  '    hub.speaker.beep(f, 0)',
  '',
  '',
  "_NOTE = {'C': -9, 'D': -7, 'E': -5, 'F': -4, 'G': -2, 'A': 0, 'B': 2}",
  '',
  '',
  'def _notes(notes, tempo=120):',
  '    for n in notes:',
  "        a, d = n.strip().split('/')",
  "        ms = 240000 / tempo / int(d.rstrip('._'))",
  "        if '.' in d:",
  '            ms *= 1.5',
  "        if a[0] == 'R':",
  '            yield from _sleep(ms)',
  '            continue',
  "        k = _NOTE[a[0]] + (1 if '#' in a else -1 if 'b' in a[1:] else 0) + 12 * (int(a[-1]) - 4)",
  '        f = int(440 * 2 ** (k / 12))',
  '        hub.speaker.beep(f, -1)',
  "        yield from _sleep(ms if '_' in d else ms * 7 / 8)",
  "        if '_' not in d:",
  '            hub.speaker.beep(f, 0)',
  '            yield from _sleep(ms / 8)',
  '    hub.speaker.beep(500, 0)',
  '',
  '',
  'def _text(t):',
  '    for c in str(t):',
  '        try:',
  '            hub.display.char(c)',
  '        except Exception:',
  '            hub.display.off()',
  '        yield from _sleep(500)',
  '        hub.display.off()',
  '        yield from _sleep(50)',
  '',
  '',
  'class _Act:',
  '    # One action: fn makes its generator, limit is ms or None, motors are stopped at the limit',
  '    def __init__(self, fn, wait_here, limit, motors, name, drives):',
  '        self.fn = fn',
  '        self.wait_here = wait_here or drives',
  '        self.limit = limit',
  '        self.motors = motors',
  '        self.name = name',
  '        self.drives = drives',
  '        self.end = None',
  '        self.g = None',
  '        self.slow = False',
  '',
  '    def __call__(self):',
  '        if self.drives:',
  '            _act_join(False)  # it drives the robot: the actions still running finish first',
  '        self.g = self.fn()',
  '        self.end = None if self.limit is None else _aclock.time() + self.limit',
  '        _acts.append(self)',
  '        while self.wait_here and self in _acts:',
  '            _atick()',
  '            _wait(10)',
  '',
  '    def stop(self):',
  '        if self in _acts:',
  '            _acts.remove(self)',
  '        for m in self.motors:',
  '            m.stop()',
  "        print('Path action', self.name, 'reached its time limit and was stopped')",
  '',
  '',
  'def _atick():',
  '    t = _aclock.time()',
  '    for a in _acts[:]:',
  '        if a not in _acts:',
  '            continue',
  '        if a.end is not None and t >= a.end:',
  '            a.stop()',
  '            continue',
  '        t0 = _aclock.time()',
  '        try:',
  '            next(a.g)',
  '        except StopIteration:',
  '            if a in _acts:',
  '                _acts.remove(a)',
  '        # a block that waits inside one step holds up the driving (the robot keeps its last speed meanwhile)',
  '        if not a.wait_here and not a.slow and _aclock.time() - t0 > 150:',
  '            a.slow = True',
  "            print('Path action', a.name, 'held up the driving for', _aclock.time() - t0, 'ms: one of its blocks waits instead of running step by step')",
  '    # keep-driving actions of the path being driven: start when the robot is there or has passed closest',
  '    while _anow:',
  '        s = _anow[0]',
  '        d = ((_ar.x - s[0]) ** 2 + (_ar.y - s[1]) ** 2) ** 0.5',
  '        if d > 40 and not (d > s[3] + 10 and s[3] < 150):',
  '            s[3] = min(s[3], d)',
  '            break',
  '        _anow.pop(0)',
  '        s[2]()',
  '',
  '',
  'def _act_join(warn):',
  '    if warn and _acts:',
  "        print('Warning: the path plan finished while these actions were still running:', ', '.join([a.name for a in _acts]) + '. Waiting for them.')",
  '    while _acts:',
  '        _atick()',
  '        _wait(10)',
  '',
  '',
  'def _pwait(ms):',
  '    _atick()',
  '    _wait(ms)',
  '',
  '',
  'class _Db:',
  "    # The planner's drive base: while actions run, its turns and straight moves let them run too",
  '    def __init__(self, d):',
  '        self.d = d',
  '',
  '    def __getattr__(self, n):',
  '        return getattr(self.d, n)',
  '',
  '    def turn(self, angle, *a, **k):',
  '        if not _acts:',
  '            return self.d.turn(angle, *a, **k)',
  '        self.d.turn(angle, wait=False)',
  '        while not self.d.done():',
  '            _pwait(10)',
  '',
  '    def straight(self, distance, *a, **k):',
  '        if not _acts:',
  '            return self.d.straight(distance, *a, **k)',
  '        self.d.straight(distance, wait=False)',
  '        while not self.d.done():',
  '            _pwait(10)',
  '',
  '',
  '# spots: {path name: [(point index, action), ...]}, keep-driving actions at inner points (in planner coordinates)',
  'def _act_points(paths, spots):',
  '    _apts.clear()',
  '    for name in spots:',
  '        p = paths[name]',
  "        if hasattr(robot, '_path'):",
  '            p = robot._path(p)',
  '        _apts[id(p)] = [(p.points[i][0], p.points[i][1], a) for i, a in spots[name]]',
  '',
  '',
  '_afollow = _ar.follow',
  '',
  '',
  'def _follow(path, speed=None):',
  '    global _anow',
  '    _anow = [[s[0], s[1], s[2], 1e9] for s in _apts.get(id(path), ())]',
  '    try:',
  '        _afollow(path, speed)',
  '    finally:',
  '        left = _anow',
  '        _anow = []',
  '    for s in left:  # points the path went past without coming close',
  '        s[2]()',
  '',
  '',
  '_fp.wait = _pwait',
  '_ar.db = _Db(_ar.db)',
  '_ar.follow = _follow'
].join('\n');

// The hat on a routine's canvas: where the routine runs (set by edit()) and its name. Only the blocks under it run.
Blockly.Blocks['pa_when'] = { init() {
  this.jsonInit({type:'pa_when', message0:'%1', args0:[{type:'field_label', name:'WHEN', text:'when the robot reaches this point'}],
    message1:'routine name %1', args1:[{type:'field_input', name:'NAME', text:''}], colour:COL.paths, nextStatement:null, hat:'cap'});
  this.setDeletable(false);
  this.setTooltip('The blocks under this run as one routine. The name shows in the path plan steps and in the hub messages.');
} };
G.forBlock['pa_when'] = () => '';

const PathActions = (() => {
  const py = (s) => String(s).replace(/[^\w]/g, '_');
  const has = (b) => !!(b && b.n > 0);
  const waits = (b) => has(b) && (b.mode === 'wait' || !!b.drives);
  const parse = (s) => { try { return s ? (typeof s === 'string' ? JSON.parse(s) : s) : null; } catch (e) { return null; } };
  const varName = (id) => G.getVariableName ? G.getVariableName(id) : G.nameDB_.getName(id, 'VARIABLE');

  // The actions of a plan: [{name, blk, label, path, idx, inner}]
  function spotsOf(st) {
    const out = [], c = st.cfg || {};
    const s = parse(c.actstart);
    if (has(s)) out.push({name:'_pa_start', blk:s, label:'start'});
    (st.paths || []).forEach(p => {
      const n = (p.pts || []).length;
      (p.pts || []).forEach((q, k) => {
        if (has(q.blk)) out.push({name:'_pa_' + py(p.name) + '_' + (k + 1), blk:q.blk, label:p.name + ' point ' + (k + 1), path:py(p.name), idx:k + 1, inner:k < n - 1});
      });
    });
    const e = parse(c.actend);
    if (c.eon && has(e)) out.push({name:'_pa_end', blk:e, label:'end'});
    return out;
  }

  // ---------- blocks -> cooperative Python ----------
  // Every wait, motor move and loop round yields, so the action runs a step at a time next to the driving
  function coop(code, procs) {
    const L = code.split('\n'), out = [];
    L.forEach((l, i) => {
      const ind = /^\s*/.exec(l)[0], s = l.slice(ind.length);
      let m;
      if ((m = /^((motor_[A-F]|_pdrive)\.(run_angle|run_target|run_time|straight|turn))\((.*)\)$/.exec(s))) {
        out.push(ind + m[1] + '(' + m[4] + ', wait=False)', ind + 'while not ' + m[2] + '.done():', ind + '    yield');
      } else if ((m = /^(motor_[A-F])\.run_until_stalled\((.*)\)$/.exec(s))) {
        out.push(ind + m[1] + '.run(' + m[2] + ')', ind + 'yield from _sleep(200)', ind + 'while not ' + m[1] + '.stalled():', ind + '    yield', ind + m[1] + '.stop()');
      } else if ((m = /^wait\((.*)\)$/.exec(s))) {
        out.push(ind + 'yield from _sleep(' + m[1] + ')');
      } else if ((m = /^hub\.(speaker\.beep|speaker\.play_notes|display\.text)\((.*)\)$/.exec(s))) {
        // sounds and scrolling text would hold up the driving: step versions (PA_PY)
        out.push(ind + 'yield from ' + {'speaker.beep':'_beep', 'speaker.play_notes':'_notes', 'display.text':'_text'}[m[1]] + '(' + m[2] + ')');
      } else if ((m = /^(\w+)\((.*)\)$/.exec(s)) && procs.has(m[1])) {
        out.push(ind + 'yield from _g_' + m[1] + '(' + m[2] + ')');
      } else {
        out.push(l);
        if (/^(while|for) .*:$/.test(s)) {
          const ni = /^\s*/.exec(L[i + 1] || '')[0];
          out.push((ni.length > ind.length ? ni : ind + '    ') + 'yield');
        }
      }
    });
    return out.join('\n');
  }
  const drivePy = (c) => c.replace(/\bdrive_speed\b/g, '_pdrive_speed').replace(/\bdrive\b(?=\.)/g, '_pdrive');
  // Names the code assigns at any depth: globals of the action (variables, speed_A, pixel_brightness, ...)
  const assigned = (c) => [...new Set([...c.matchAll(/^\s*([A-Za-z_]\w*)\s*[-+*/]?= /gm)].map(m => m[1]))];

  // One action in a scratch workspace that has the program's My Blocks definitions and variables
  function actionPy(main, mainState, a) {
    const w = new Blockly.Workspace(), saved = {motors:S.motors, log:S.log};
    let body = '', procs = {}, extra = [], vars = [], used = new Set(), drives = false, missing = [];
    Blockly.Events.disable();
    try {
      Blockly.serialization.workspaces.load(mainState, w);
      w.getTopBlocks(false).forEach(b => { if (!/^procedures_def/.test(b.type)) b.dispose(false); });
      const st = a.blk.state || {};
      (st.variables || []).forEach(v => {
        if (!w.getVariableById(v.id) && !w.getVariable(v.name, v.type || '')) w.createVariable(v.name, v.type || '', v.id);
        if (!main.getVariableById(v.id) && !main.getVariable(v.name, v.type || '')) missing.push(v);
      });
      const tops = [];
      ((st.blocks && st.blocks.blocks) || []).forEach(b => {
        try { tops.push(Blockly.serialization.blocks.append(b, w)); }
        catch (e) { S.warns.push('Path action at ' + a.label + ': a block could not be read (' + e.message + ').'); }
      });
      S.act = {drives:false}; S.motors = new Set(); S.log = null;
      G.init(w);
      // Routines saved before the hat existed run all their stacks
      const hat = tops.find(b => b && b.type === 'pa_when');
      (hat ? [hat] : tops).forEach(b => { if (b && !b.outputConnection && !/^procedures_def/.test(b.type)) { const c = G.blockToCode(b); if (typeof c === 'string') body += c; } });
      w.getTopBlocks(false).filter(b => /^procedures_def/.test(b.type)).forEach(b => G.blockToCode(b));
      Object.keys(G.definitions_ || {}).forEach(k => {
        if (k[0] === '%') procs[k.slice(1)] = G.definitions_[k];
        else if (k !== 'variables') extra.push([k, G.definitions_[k]]);
      });
      vars = w.getAllVariables().map(v => varName(v.getId()));
      missing = missing.map(v => varName(v.id) + (v.type === 'List' ? ' = []' : ' = None'));
      used = S.motors; drives = S.act.drives;
    } finally {
      S.motors = new Set([...saved.motors, ...used]); S.log = saved.log; S.act = null;
      w.dispose(); Blockly.Events.enable();
    }
    const names = new Set(Object.keys(procs));
    // Generator versions of the My Blocks (_g_name), shared by all actions of the program
    Object.keys(procs).forEach(n => {
      if (S.pa.procs.has(n)) return;
      const L = drivePy(procs[n]).replace(/\n+$/, '').split('\n'), ind = /^\s*/.exec(L[1] || '  ')[0] || '  ';
      S.pa.procs.set(n, L[0].replace(/^def (\w+)\(/, 'def _g_$1(') + '\n' + ind + 'yield\n' + coop(L.slice(1).join('\n'), names));
    });
    extra.forEach(([k, d]) => S.pa.extra.set(k, d));
    body = coop(drivePy(body), names);
    const gl = [...new Set(vars.concat(assigned(body)))];
    const motors = [...used].sort().map(p => 'motor_' + p).concat(drives ? ['_pdrive'] : []);
    const lim = parseFloat(a.blk.limit) > 0 ? String(Math.round(parseFloat(a.blk.limit) * 1000)) : 'None';
    const L = missing.concat(['def ' + a.name + '_g():']);
    if (gl.length) L.push('    global ' + gl.join(', '));
    L.push('    yield');
    body.split('\n').filter(l => l.trim()).forEach(l => L.push('    ' + l));
    L.push('', '', a.name + ' = _Act(' + a.name + '_g, ' + (a.blk.mode === 'wait' ? 'True' : 'False') + ', ' + lim + ', (' +
      motors.join(', ') + (motors.length === 1 ? ',' : '') + '), ' + G.quote_(a.blk.name || a.label) + ', ' + (drives ? 'True' : 'False') + ')');
    return {code:L.join('\n'), drives};
  }

  // Before the main code is made: the Python of every plan's actions (S.pa), so path_plan only puts it in place
  function build(main) {
    S.pa = {plans:new Map(), procs:new Map(), extra:new Map(), used:false};
    let mainState = null;
    main.getBlocksByType('path_plan', false).forEach(b => {
      if (!blockRuns(b)) return;   // a plan in a loose stack doesn't run (generator.js)
      const st = parsePlan(b.getFieldValue('PLAN')).state;
      const spots = st ? spotsOf(st) : [];
      if (!spots.length) return;
      if (!mainState) { Blockly.Events.disable(); try { mainState = Blockly.serialization.workspaces.save(main); } finally { Blockly.Events.enable(); } }
      const plan = {defs:[], points:{}, start:false, end:false};
      spots.forEach(a => {
        const r = actionPy(main, mainState, a);
        plan.defs.push(r.code);
        if (a.name === '_pa_start') plan.start = true;
        else if (a.name === '_pa_end') plan.end = true;
        else if (a.inner && !waits(a.blk) && !r.drives) (plan.points[a.path] = plan.points[a.path] || []).push('(' + a.idx + ', ' + a.name + ')');
        if (r.drives && !waits(a.blk)) S.warns.push('Path action at ' + a.label + ' uses Movement blocks, so the robot waits there while it runs.');
      });
      S.pa.plans.set(b.id, plan);
    });
  }

  // A plan's code (from the plotter) with its actions put in: definitions before PATHS, the start action and the
  // keep-driving points before the run, the end action and the wait for running actions after it
  function body(id, text) {
    text = text.replace(/^def _pa_\w+\(\):\n {4}pass\n\n?/gm, '')
      .replace(new RegExp('^' + PA_OPEN + '\\n[\\s\\S]*?^' + PA_CLOSE + '\\n?', 'gm'), '')
      .split('\n').filter(l => !l.endsWith(PA_TAG)).join('\n');
    const a = S.pa && S.pa.plans.get(id);
    if (!a) return text;
    S.pa.used = true;
    const L = text.split('\n');
    let i = L.findIndex(l => l.startsWith('PATHS = {'));
    if (i < 0) i = 0;
    L.splice(i, 0, PA_OPEN, ...a.defs.join('\n\n\n').split('\n'), PA_CLOSE, '');
    const pre = [], spots = Object.keys(a.points);
    if (spots.length) pre.push('_act_points(PATHS, {' + spots.map(p => '"' + p + '": [' + a.points[p].join(', ') + ']').join(', ') + '})' + PA_TAG);
    if (a.start) pre.push('_pa_start()' + PA_TAG);
    const post = (a.end ? ['_pa_end()' + PA_TAG] : []).concat(['_act_join(True)' + PA_TAG]);
    const r = L.findIndex(l => /^if robot\.(run_sequence|select_with_buttons)\(/.test(l));
    if (r < 0) return L.concat(pre, post).join('\n');
    let e = r + 1;
    while (e < L.length && /^\s+\S/.test(L[e])) e++;
    L.splice(e, 0, ...post);
    L.splice(r, 0, ...pre);
    return L.join('\n');
  }

  function header() {
    const imports = [...S.pa.extra.values()].map(d => mpyFix(d.trim()));
    return [PA_BEGIN, ...imports, PA_PY, ...[...S.pa.procs.values()].map(c => '\n\n' + c), PA_END];
  }

  // ---------- the action canvas ----------
  // Toolbox: the main toolbox (same Customize choices) without Paths and the start hat; My Blocks are calls to
  // the program's own blocks and the imported ones
  function toolbox() {
    const contents = [], h = tbHidden();
    visibleCats().forEach(c => {
      if (c.key === 'paths') return;
      let items;
      if (c.key === 'variables') items = dynamicItems('VARIABLE');
      else if (c.key === 'myblocks') {
        items = ws.getBlocksByType('procedures_defnoreturn', false).map(d => {
          const args = d.getVars ? d.getVars() : [], inputs = {};
          args.forEach((x, i) => { inputs['ARG' + i] = {shadow:{type:'any_value', fields:{VALUE:'0'}}}; });
          return {kind:'block', type:'lib_call', extraState:{name:d.getFieldValue('NAME'), args}, inputs};
        }).concat(dynamicItems('PROCEDURE').filter(it => it.type === 'lib_call'));
      } else items = c.blocks.filter(it => !h.blocks.has(itemKey(it)) && it.type !== 'program_start');
      if (items.length) contents.push({kind:'label', text:c.name}, ...items);
    });
    return {kind:'flyoutToolbox', contents};
  }

  const HINT = {pt:'when the robot reaches this point', start:'when the plan starts', end:'when the robot reaches the end position'};
  function edit(win, h) {
    const at = parse(win.actionAt(h));
    if (!at) return;
    const b0 = at.blk || {mode:'drive', limit:''};
    const ov = document.createElement('div');
    ov.className = 'pa-ov';
    ov.innerHTML = '<div class="pa-card"><div class="pa-head"><b class="pa-title"></b>' +
      '<select data-k="mode"><option value="drive">Run in parallel (robot keeps driving)</option><option value="wait">Run and wait (robot stops until it finishes)</option></select>' +
      '<label>Time limit <input data-k="limit" type="number" min="0" step="0.5" placeholder="none"> s</label>' +
      '<span class="pa-grow"></span><button data-k="clear">Clear</button><button data-k="cancel">Cancel</button><button data-k="ok"><b>Done</b></button></div>' +
      '<div class="pa-hint"></div><div class="pa-ws"></div></div>';
    document.body.appendChild(ov);
    document.body.classList.add('pa-open');
    const q = (k) => ov.querySelector('[data-k="' + k + '"]'), hint = ov.querySelector('.pa-hint');
    ov.querySelector('.pa-title').textContent = 'Blocks at ' + at.label;
    q('mode').value = b0.mode === 'wait' ? 'wait' : 'drive';
    q('limit').value = b0.limit || '';

    const mw = Blockly.inject(ov.querySelector('.pa-ws'), {
      toolbox:toolbox(), theme:THEME, renderer:'zelos',
      grid:{spacing:24, length:2, colour:'#cfcfcf', snap:AppSettings.get('ed.snap', true)},
      zoom:{controls:true, wheel:false, startScale:Number(AppSettings.get('ed.zoom', '0.85')) || 0.85, maxScale:2, minScale:0.4, scaleSpeed:1.2},
      move:{scrollbars:true, drag:true, wheel:true}, trashcan:false
    });
    mw.getFlyout().getFlyoutScale = () => 0.85;
    // The program's variables (same ids), then the saved blocks
    if (b0.state) { try { Blockly.serialization.workspaces.load(b0.state, mw); } catch (e) { hint.textContent = 'Some blocks could not be loaded: ' + e.message; } }
    ws.getAllVariables().forEach(v => { if (!mw.getVariableById(v.getId()) && !mw.getVariable(v.name, v.type)) mw.createVariable(v.name, v.type, v.getId()); });
    // The hat: older routines get one on top of their first stack
    let hat = mw.getBlocksByType('pa_when', false)[0];
    if (!hat) {
      const top = mw.getTopBlocks(true).find(b => b.previousConnection && !b.outputConnection), xy = top ? top.getRelativeToSurfaceXY() : null;
      hat = mw.newBlock('pa_when'); hat.initSvg(); hat.render();
      hat.moveBy(xy ? xy.x : 40, xy ? Math.max(0, xy.y - 60) : 40);
      if (top) hat.nextConnection.connect(top.previousConnection);
    }
    hat.setFieldValue(HINT[at.spot], 'WHEN');
    hat.setFieldValue(b0.name || '', 'NAME');
    mw.clearUndo();
    const start = JSON.stringify(Blockly.serialization.workspaces.save(mw));
    const make = (title, type) => async () => {
      const r = await Dialogs.askName(title, type ? 'list name' : 'variable name', (v) => nameTaken(v) ? 'That name is already used.' : '');
      if (!r) return;
      const v = ws.createVariable(r, type);
      mw.createVariable(r, type, v.getId());
      mw.updateToolbox(toolbox());
    };
    mw.registerButtonCallback('MAKE_VARIABLE', make('Make a variable', ''));
    mw.registerButtonCallback('MAKE_LIST', make('Make a list', 'List'));
    mw.registerButtonCallback('MAKE_BLOCK', () => { hint.textContent = 'Make new My Blocks on the main canvas; they show up here after that.'; });

    const drives = () => mw.getAllBlocks(false).some(b => /^move_/.test(b.type));
    const info = () => {
      hint.textContent = 'The blocks under the hat start ' + HINT[at.spot] + '. ' + (drives()
        ? 'They use Movement blocks, so the robot waits here while they run (after the actions still running finish).'
        : q('mode').value === 'wait' ? 'The robot waits here until they finish.' : 'The robot keeps driving (and turning) while they run.') +
        ' Time limit: they are stopped after that many seconds; empty = as long as the blocks take.';
    };
    mw.addChangeListener((e) => { if (!e.isUiEvent) info(); });
    q('mode').onchange = info;
    info();
    setTimeout(() => Blockly.svgResize(mw), 30);

    const close = () => {
      document.removeEventListener('keydown', key, true);
      mw.dispose(); ov.remove(); document.body.classList.remove('pa-open');
      Blockly.common.setMainWorkspace(ws);
    };
    const save = () => {
      const n = mw.getAllBlocks(false).filter(b => !b.isShadow() && b.type !== 'pa_when').length;
      mw.getAllVariables().forEach(v => { if (!ws.getVariableById(v.getId()) && !ws.getVariable(v.name, v.type)) ws.createVariable(v.name, v.type, v.getId()); });
      const limit = parseFloat(q('limit').value) > 0 ? String(parseFloat(q('limit').value)) : '';
      const name = String(hat.getFieldValue('NAME') || '').trim();
      win.actionPut(h, n ? JSON.stringify({state:Blockly.serialization.workspaces.save(mw), n, mode:q('mode').value, limit, drives:drives(), name}) : '');
      close();
    };
    const changed = () => JSON.stringify(Blockly.serialization.workspaces.save(mw)) !== start || q('mode').value !== (b0.mode === 'wait' ? 'wait' : 'drive') || q('limit').value !== String(b0.limit || '');
    const cancel = () => { if (!changed() || confirm('Discard the changes to these blocks?')) close(); };
    const key = (e) => { if (e.key === 'Escape' && document.getElementById('dlg').hidden && !document.querySelector('.fx-ov')) { e.stopPropagation(); cancel(); } };
    document.addEventListener('keydown', key, true);
    q('ok').onclick = save;
    q('cancel').onclick = cancel;
    // Clear keeps the hat (and its name), as one undo step
    q('clear').onclick = () => {
      if (!confirm('Remove all blocks at ' + at.label + '?')) return;
      Blockly.Events.setGroup(true);
      try { mw.getTopBlocks(false).forEach(b => { if (b !== hat) b.dispose(false); }); if (hat.getNextBlock()) hat.getNextBlock().dispose(false); }
      finally { Blockly.Events.setGroup(false); }
    };
  }

  return {build, body, header, edit};
})();
