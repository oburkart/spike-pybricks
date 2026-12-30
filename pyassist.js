/* Python editor help, attached to each code editor by codeedit.js:
   - suggestions while typing, with what each command takes and does, ranked by how well they match and how
     often they're used (loose matching: "rtg" finds run_target)
   - accepting a command adds () with the cursor inside; for / while / if / def … are short templates
   - accepting a Pybricks name that isn't imported adds the import at the top (and says so in the status bar)
   - in a call: its options (then=, wait=, units=…), values in quotes (units="cm"), and a tip that shows the
     argument being typed in bold; after "from x import" only what x has
   - knows the program's own variables, functions, parameters, imports, and what kind of thing each variable
     holds (motor = Motor(...), robot.db, pitch, roll = hub.imu.tilt(), ...)
   - closes brackets and quotes as you type them, steps over the closing one, and deletes empty pairs
   Knowledge: PY_API (pyapi.js) for Pybricks, the planner source for fll_paths (modules.js), and the hub's
   firmware version (setFirmware, from app.js) to flag names that need a newer or older Pybricks. */
const PyAssist = (() => {
  const API = typeof PY_API !== 'undefined' ? PY_API : {modules:{}, classes:{}};
  const MODS = Object.assign({}, API.modules), CLASSES = Object.assign({}, API.classes);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // ---------------- what the editor knows besides PY_API ----------------
  // Colours come from the block categories, so suggestions match the blocks and the syntax colours
  const CAT_CLASS = {PrimeHub:'pybricks', Motor:'motors', DCMotor:'motors', Control:'motors', Model:'motors', ColorSensor:'sensors',
    UltrasonicSensor:'sensors', ForceSensor:'sensors', IMU:'sensors', Keypad:'sensors', StopWatch:'sensors', DriveBase:'movement', Car:'movement',
    LightMatrix:'light', ColorLight:'light', LightArray3:'light', LightArray4:'light', Speaker:'sound', Battery:'pybricks', Charger:'pybricks',
    System:'pybricks', XboxController:'xbox'};
  const CAT_MOD = {'pybricks.hubs':'pybricks', 'pybricks.pupdevices':'sensors', 'pybricks.parameters':'events', 'pybricks.robotics':'movement',
    'pybricks.tools':'pybricks', 'pybricks.iodevices':'xbox', umath:'operators', urandom:'operators', fll_paths:'paths', planner:'paths'};
  const MOD_DOC = {'pybricks.hubs':'The hub: PrimeHub.', 'pybricks.pupdevices':'Motors and sensors: Motor, ColorSensor, UltrasonicSensor, ForceSensor.',
    'pybricks.parameters':'Settings: Port, Direction, Stop, Color, Icon, Button, Side, Axis.', 'pybricks.robotics':'Driving: DriveBase.',
    'pybricks.tools':'wait, StopWatch and more.', 'pybricks.iodevices':'XboxController.', umath:'Maths: sqrt, sin, cos, pi, radians, ...',
    urandom:'Random numbers: randint, choice, random, ...', fll_paths:'The Path Plotter\'s path planner: Robot, Path. Sent to the hub with your program.',
    planner:'The same as fll_paths, under the name the Path Plotter uses.'};
  const catOf = (type) => CAT_CLASS[type] || (CLASSES[type] && CLASSES[type].members ? 'events' : 'pybricks');
  const color = (cat) => cat === 'builtin' ? '#7a8494' : (typeof COL !== 'undefined' && COL[cat]) || '#9aa3b1';

  const BUILTINS = {
    print:['print(*values, sep=" ", end="\\n")', 'Shows the values in the Hub console.'],
    range:['range(stop) | range(start, stop, step=1)', 'Counts from start (0) up to, but not including, stop.'],
    len:['len(items) -> int', 'How many items a list, text or other collection has.'],
    int:['int(value) -> int', 'Makes a whole number, from text or by dropping the decimals.'],
    float:['float(value) -> float', 'Makes a decimal number.'], str:['str(value) -> str', 'Makes text, for example to join a number to other text.'],
    bool:['bool(value) -> bool', 'True or False.'], abs:['abs(x)', 'The number without its minus sign.'],
    round:['round(number, ndigits=None)', 'Rounds to a whole number, or to ndigits decimals.'],
    min:['min(a, b, *more)', 'The smallest value.'], max:['max(a, b, *more)', 'The largest value.'], sum:['sum(items)', 'Adds up all items.'],
    list:['list(items=())', 'A new list.'], tuple:['tuple(items=())', 'A new tuple (a list that can\'t change).'], dict:['dict()', 'A new dictionary.'],
    set:['set(items=())', 'A new set.'], sorted:['sorted(items, reverse=False) -> list', 'A sorted copy of the items.'],
    reversed:['reversed(items)', 'The items in reverse order.'], enumerate:['enumerate(items, start=0)', 'Pairs of (number, item), for counting in a for loop.'],
    zip:['zip(a, b)', 'Pairs up items from two lists.'], any:['any(items) -> bool', 'True when at least one item is true.'],
    all:['all(items) -> bool', 'True when every item is true.'], isinstance:['isinstance(value, kind) -> bool', 'Checks what kind of value something is.'],
    divmod:['divmod(a, b)', 'Whole division and remainder at once.'], pow:['pow(x, y)', 'x to the power of y.'],
    chr:['chr(code) -> str', 'The character for a code.'], ord:['ord(char) -> int', 'The code of a character.'],
    hex:['hex(number) -> str', 'The number in hexadecimal.'], bin:['bin(number) -> str', 'The number in binary.'], type:['type(value)', 'The kind of a value.']
  };
  // Exceptions are usually written without brackets: raise SystemExit
  const ERRORS = {SystemExit:'Stops the program: raise SystemExit.', Exception:'Any error.', ValueError:'A value of the wrong kind.',
    KeyboardInterrupt:'The stop button was pressed.', OSError:'A device problem, for example nothing plugged into a port.'};
  const KEYWORDS = {
    control:['break', 'continue', 'pass', 'return', 'raise', 'except', 'finally', 'with', 'global', 'nonlocal', 'del', 'assert', 'yield', 'async', 'await'],
    operators:['and', 'or', 'not', 'in', 'is', 'True', 'False', 'None'], pybricks:['import', 'from', 'as'], myblocks:['class', 'lambda']
  };
  const KW_DOC = {break:'Leaves the loop.', continue:'Skips to the next round of the loop.', pass:'Does nothing (a placeholder).',
    return:'Ends the function and gives back a value.', raise:'Raises an error, or stops the program with raise SystemExit.',
    and:'True when both sides are true.', or:'True when at least one side is true.', not:'Flips True and False.', in:'Is it one of these?',
    True:'Yes.', False:'No.', None:'Nothing / no value.', import:'Loads a module.', from:'from module import name', global:'Changes a variable from outside the function.'};
  // Templates: ⟨…⟩ is selected after inserting, so typing replaces it
  const SNIPPETS = [
    ['for', 'for i in range(⟨10⟩):\n    ', 'Repeat a number of times.'],
    ['for', 'for ⟨item⟩ in items:\n    ', 'Go through every item of a list.'],
    ['while', 'while ⟨True⟩:\n    ', 'Repeat while the question is true (True = forever).'],
    ['if', 'if ⟨condition⟩:\n    ', 'Run the indented lines only when the question is true.'],
    ['elif', 'elif ⟨condition⟩:\n    ', 'Otherwise, if this question is true.'],
    ['else', 'else:\n    ', 'When none of the questions above were true.'],
    ['def', 'def ⟨name⟩():\n    ', 'Make your own command (a function).'],
    ['try', 'try:\n    ⟨pass⟩\nexcept Exception as error:\n    print(error)', 'Catch an error instead of stopping.']
  ];
  // Values in quotes for options like units="cm"
  const VALUES = {units:['mm', 'cm', 'in', 'stud'], origin:['bottom-left', 'top-left'], mode:['spline', 'tank', 'arc'], axis:['x', 'y']};

  // ---------------- fll_paths, read from the planner source ----------------
  // Classes, their methods (with the comment under each def as the description) and attributes made in __init__
  // (self.db = DriveBase(...)); module functions like the Robot(...) factory that adds units and origin
  function plannerApi(src) {
    const L = src.split('\n'), mod = {}, classes = {};
    let cls = null, inInit = false;
    const depth = (s) => [...s].reduce((n, c) => n + (c === '(' ? 1 : c === ')' ? -1 : 0), 0);
    const header = (i) => { let h = L[i], j = i; while (j + 1 < L.length && depth(h) > 0) h += ' ' + L[++j].trim(); return [h, j]; };
    const params = (h) => h.slice(h.indexOf('(') + 1, h.lastIndexOf(')')).replace(/\s+/g, ' ').trim();
    const docAt = (j) => { const n = (L[j + 1] || '').trim(), m = /^#\s*(.*)$/.exec(n) || /^[rR]?"""(.*?)(""")?$/.exec(n); return m ? m[1].trim() : ''; };
    for (let i = 0; i < L.length; i++) {
      const line = L[i]; let m;
      if ((m = /^class\s+(\w+)/.exec(line))) { cls = m[1].startsWith('_') ? null : (classes[m[1]] = {attrs:{}, methods:{}, init:null}); inInit = false; continue; }
      if ((m = /^def\s+(\w+)\s*\(/.exec(line))) {
        cls = null; const [h, j] = header(i);
        if (!m[1].startsWith('_')) mod[m[1]] = {kind:'func', sig:m[1] + '(' + params(h) + ')', doc:docAt(j)};
        i = j; continue;
      }
      if (/^[^\s#@]/.test(line)) { cls = null; continue; }
      if (cls && (m = /^ {4}def\s+(\w+)\s*\(/.exec(line))) {
        const [h, j] = header(i), ps = params(h).replace(/^self\s*,?\s*/, '');
        inInit = m[1] === '__init__';
        if (inInit) cls.init = ps; else if (!m[1].startsWith('_')) cls.methods[m[1]] = {sig:m[1] + '(' + ps + ')', doc:docAt(j)};
        i = j; continue;
      }
      if (cls && inInit && (m = /^\s+self\.(\w+)\s*=\s*([A-Z]\w*)\(/.exec(line))) cls.attrs[m[1]] = m[2];
    }
    Object.keys(classes).forEach(n => {
      const f = mod[n];
      mod[n] = {kind:'class', type:n, sig:f ? f.sig : n + '(' + (classes[n].init || '') + ')', doc:f ? f.doc : ''};
    });
    return {mod, classes};
  }
  let plannerAsked = false;
  function loadPlanner() {
    if (plannerAsked || typeof HubModules === 'undefined') return;
    plannerAsked = true;
    HubModules.planner().then(src => {
      const p = plannerApi(src);
      HubModules.NAMES.forEach(n => { MODS[n] = p.mod; });
      Object.keys(p.classes).forEach(n => { if (!CLASSES[n]) { CLASSES[n] = p.classes[n]; CAT_CLASS[n] = CAT_CLASS[n] || 'paths'; } });
      cache.src = null;
    }).catch(() => { plannerAsked = false; });
  }

  // ---------------- signatures ----------------
  function splitTop(s, sep) {
    const out = []; let d = 0, q = null, cur = '';
    for (const c of s) {
      if (q) { if (c === q) q = null; cur += c; continue; }
      if (c === '"' || c === "'") q = c;
      else if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--;
      if (c === sep && !d) { out.push(cur); cur = ''; } else cur += c;
    }
    if (cur.trim()) out.push(cur);
    return out;
  }
  // "run_angle(speed, a, then=Stop.HOLD) -> int: deg | ..." -> [{name, params:[{name, def, star, text}], ret, rest}]
  // Forms are separated by " | " before another name( ; "int | str" inside a return type stays together.
  function variants(sig) {
    return String(sig || '').split(/\s\|\s(?=[A-Za-z_]\w*\s*\()/).map(s => s.trim()).filter(Boolean).map(text => {
      const o = text.indexOf('(');
      if (o < 0) return {name:text, params:[], ret:'', rest:'', text, plain:true};
      let d = 0, c = -1;
      for (let i = o; i < text.length; i++) { if (text[i] === '(') d++; else if (text[i] === ')' && !--d) { c = i; break; } }
      const inner = text.slice(o + 1, c < 0 ? text.length : c), rest = c < 0 ? '' : text.slice(c + 1);
      const params = inner.trim() ? splitTop(inner, ',').map(p => p.trim()).filter(p => p && p !== '/' && p !== '*').map(p => {
        const m = /^(\*{0,2})(\w+|\.\.\.)\s*(?::[^=]*)?(?:=\s*(.*))?$/.exec(p);
        return m ? {name:m[2], def:m[3], star:m[1], text:p} : {name:p, text:p};
      }) : [];
      const r = /->\s*([^:]+?)\s*(?::|$)/.exec(rest);
      return {name:text.slice(0, o).trim(), params, ret:r ? r[1].trim() : '', rest:rest.trim(), text};
    });
  }
  const hasArgs = (sig) => variants(sig).some(v => v.params.length);
  // What a call gives back, when it's something with members (a class in CLASSES)
  const retType = (sig) => { const v = variants(sig)[0], n = v && /^\w+/.exec(v.ret); return n && CLASSES[n[0]] && !CLASSES[n[0]].members ? {k:'inst', n:n[0]} : null; };
  // A class with its base classes: [class, base, base of base, ...]
  const chainOf = (n) => { const out = []; for (let c = CLASSES[n], k = 0; c && k < 8; c = CLASSES[c.base], k++) out.push(c); return out; };
  const methodOf = (n, m) => { for (const c of chainOf(n)) if (c.methods && c.methods[m]) return c.methods[m]; return null; };
  const attrOf = (n, a) => { for (const c of chainOf(n)) if (c.attrs && c.attrs[a]) return c.attrs[a]; return null; };

  // ---------------- scanning text ----------------
  // Everything before pos, with text in quotes and comments turned into spaces (same length), the brackets
  // still open at pos, and whether pos is inside text or a comment
  function scan(src, pos) {
    const out = [], stack = []; let str = null, comment = false;
    for (let i = 0; i < pos; i++) {
      const c = src[i];
      if (comment) { if (c === '\n') { comment = false; out.push(c); } else out.push(' '); continue; }
      if (str) {
        if (c === '\\' && i + 1 < pos) { out.push(' ', ' '); i++; continue; }
        if (src.startsWith(str.q, i)) { for (let k = 0; k < str.q.length; k++) out.push(c); i += str.q.length - 1; str = null; continue; }
        if (c === '\n' && str.q.length === 1) { str = null; out.push(c); continue; }
        out.push(c === '\n' ? c : ' '); continue;
      }
      if (c === '#') { comment = true; out.push(' '); continue; }
      if (c === '"' || c === "'") { const q = src.startsWith(c + c + c, i) ? c + c + c : c; str = {q, start:i}; for (let k = 0; k < q.length; k++) out.push(c); i += q.length - 1; continue; }
      if ('([{'.includes(c)) stack.push({ch:c, pos:i});
      else if (')]}'.includes(c)) stack.pop();
      out.push(c);
    }
    return {clean:out.join(''), stack, str, comment};
  }
  // Same length, for whole lines
  const blankLine = (line) => scan(line + '\n', line.length + 1).clean.slice(0, line.length);

  // "hub.imu.tilt()" -> {parts:[{name, call}], rest}
  function chain(text) {
    const parts = []; let i = 0;
    const id = () => { const m = /^[A-Za-z_]\w*/.exec(text.slice(i)); if (!m) return null; i += m[0].length; return m[0]; };
    let n = id();
    if (!n) return null;
    for (;;) {
      const p = {name:n, call:false};
      if (text[i] === '(') {
        let d = 0, c = -1;
        for (let k = i; k < text.length; k++) { if (text[k] === '(') d++; else if (text[k] === ')' && !--d) { c = k; break; } }
        // A call that goes on over the next lines: robot = Robot(hub, left=…,
        if (c < 0) { p.call = true; parts.push(p); return {parts, rest:'', open:true}; }
        p.call = true; i = c + 1;
      }
      parts.push(p);
      if (text[i] === '.') { i++; n = id(); if (!n) return null; continue; }
      return {parts, rest:text.slice(i)};
    }
  }
  // The name chain that ends right at the end of text ("x = hub.imu" -> "hub.imu")
  function chainBefore(text) {
    let i = text.length;
    while (i > 0) {
      const c = text[i - 1];
      if (/[\w.]/.test(c)) i--;
      else if (c === ')') { let d = 0, k = i - 1; for (; k >= 0; k--) { if (text[k] === ')') d++; else if (text[k] === '(' && !--d) break; } if (k < 0) break; i = k; }
      else break;
    }
    const s = text.slice(i);
    return /^[A-Za-z_]/.test(s) ? s : '';
  }

  // ---------------- reading the program ----------------
  // Imports, variables (with what they hold when it's known), functions and where they end, classes,
  // and how often each name is used
  let cache = {src:null, a:null};
  function analyze(src) {
    if (cache.src === src) return cache.a;
    const L = src.split('\n'), C = L.map(blankLine);
    const a = {imports:{}, mods:{}, vars:[], funcs:[], classes:[], importLines:[], lastImport:-1, used:{}, lines:L};
    let depth = 0;
    C.forEach((cl, i) => {
      (cl.match(/[A-Za-z_]\w*/g) || []).forEach(w => { a.used[w] = (a.used[w] || 0) + 1; });
      const cont = depth > 0;
      for (const c of cl) { if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) depth = Math.max(0, depth - 1); }
      const ind = cl.match(/^ */)[0].length, t = cl.trim(); let m;
      if (!t || cont) return;                                        // blank, or the inside of a call spread over lines
      if ((m = /^from\s+([\w.]+)\s+import\s+(.+)$/.exec(t))) {
        a.importLines.push({line:i, mod:m[1], paren:/[()]/.test(m[2])});
        m[2].replace(/[()]/g, '').split(',').forEach(p => { const q = /^\s*(\w+)(?:\s+as\s+(\w+))?\s*$/.exec(p); if (q) a.imports[q[2] || q[1]] = {mod:m[1], orig:q[1]}; });
        if (!ind) a.lastImport = i;
        return;
      }
      if ((m = /^import\s+(.+)$/.exec(t))) {
        m[1].split(',').forEach(p => { const q = /^\s*([\w.]+)(?:\s+as\s+(\w+))?\s*$/.exec(p); if (q) a.mods[q[2] || q[1]] = q[1]; });
        if (!ind) a.lastImport = i;
        return;
      }
      if ((m = /^(?:async\s+)?def\s+(\w+)\s*\((.*)\)\s*(?:->[^:]*)?:/.exec(t))) {
        const next = (L[i + 1] || '').trim(), d = /^#\s*(.*)$/.exec(next) || /^[rR]?("""|''')(.*?)(\1)?$/.exec(next);
        a.funcs.push({name:m[1], params:L[i].slice(L[i].indexOf('(') + 1, L[i].lastIndexOf(')')).trim(), ind, line:i, end:L.length, doc:d ? d[d.length > 2 ? 2 : 1].trim() : ''});
        return;
      }
      if ((m = /^class\s+(\w+)/.exec(t))) { a.classes.push({name:m[1], line:i}); return; }
      if ((m = /^for\s+(.+?)\s+in\s+(.+?):/.exec(t))) {
        m[1].replace(/[()]/g, '').split(',').forEach(n => addVar(a, n.trim(), null, i, ind + 1, 'loop variable: for … in ' + L[i].trim().replace(/^for\s+.+?\s+in\s+/, '').replace(/:\s*$/, '')));
        return;
      }
      if ((m = /^with\s+.+\s+as\s+(\w+)\s*:/.exec(t)) || (m = /^except\b.*\bas\s+(\w+)\s*:/.exec(t))) { addVar(a, m[1], null, i, ind + 1, ''); return; }
      if ((m = /^([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*([-+*/%]|\/\/|\*\*)?=(?!=)\s*(.*)$/.exec(t)) && !m[2]) {
        const names = m[1].split(',').map(s => s.trim()), val = L[i].slice(L[i].indexOf('=') + 1).trim();
        const type = names.length === 1 ? typeOf(m[3], a, i) : null;
        names.forEach(n => addVar(a, n, type, i, ind, (names.length > 1 ? m[1].replace(/\s+/g, '') + ' = ' : '= ') + val));
      }
    });
    // Where each def ends: the first line after it that isn't indented deeper
    a.funcs.forEach(f => {
      for (let j = f.line + 1; j < L.length; j++) if (C[j].trim() && C[j].match(/^ */)[0].length <= f.ind) { f.end = j; break; }
      splitTop(f.params, ',').forEach(p => { const n = /^\s*\**(\w+)/.exec(p); if (n && n[1] !== 'self') a.vars.push({name:n[1], type:null, line:f.line, ind:f.ind + 4, doc:'Input of ' + f.name + '()', param:true}); });
    });
    cache = {src, a};
    return a;
  }
  function addVar(a, name, type, line, ind, doc) {
    if (!/^[A-Za-z_]\w*$/.test(name)) return;
    a.vars.push({name, type, line, ind, doc:doc.length > 60 ? doc.slice(0, 58) + '…' : doc});
  }
  // The innermost def that a line is inside
  const defAt = (a, line) => a.funcs.filter(f => line > f.line && line < f.end).sort((x, y) => y.line - x.line)[0] || null;
  // Variables visible on a line: everything global, plus the ones of the def the line is in
  function visibleVars(a, line) {
    const here = defAt(a, line), seen = new Map();
    a.vars.forEach(v => {
      const owner = v.param ? a.funcs.find(f => f.line === v.line) : defAt(a, v.line);
      if (owner && owner !== here && !(here && owner.line < here.line && here.end <= owner.end)) return;
      const old = seen.get(v.name);
      // Keep the latest one before the line (or the first one, when they're all after it)
      if (!old || (v.line < line && (old.line > line || v.line > old.line))) seen.set(v.name, v);
    });
    return [...seen.values()];
  }
  // What a name chain is: {k:'inst', n:Class} | {k:'enum', n} | {k:'cls', n} | {k:'mod', n} | null
  function resolve(parts, a, line) {
    let t = null;
    parts.forEach((p, i) => {
      if (i === 0) {
        const v = visibleVars(a, line).find(x => x.name === p.name);
        if (v) { t = p.call ? null : v.type; return; }
        if (a.mods[p.name]) { t = {k:'mod', n:a.mods[p.name]}; return; }
        const e = entryFor(p.name, a);
        t = e ? typeOfEntry(e.e, p.call) : null;
        return;
      }
      if (!t) return;
      if (t.k === 'mod') { const e = (MODS[t.n] || {})[p.name]; t = e ? typeOfEntry(e, p.call) : null; }
      else if (t.k === 'inst') {
        const at = attrOf(t.n, p.name), m = methodOf(t.n, p.name);
        t = at && !p.call ? {k:'inst', n:at} : m && p.call ? retType(m.sig) : null;
      } else t = null;
    });
    return t;
  }
  function typeOfEntry(e, call) {
    if (e.kind === 'enum') return call ? null : {k:'enum', n:e.type};
    if (e.kind === 'class') return call ? {k:'inst', n:e.type} : {k:'cls', n:e.type};
    if (e.kind === 'func') return call ? retType(e.sig) : null;
    return null;
  }
  function typeOf(expr, a, line) {
    const c = chain(expr.trim());
    return c && !c.rest.trim() ? resolve(c.parts, a, line) : null;
  }
  // A name the program imported, or one from a Pybricks module ({mod, e, imported})
  function entryFor(name, a) {
    const im = a.imports[name];
    if (im) { const e = (MODS[im.mod] || {})[im.orig]; return e ? {mod:im.mod, e, imported:true} : null; }
    for (const mod of Object.keys(MODS)) if (mod !== 'planner' && MODS[mod][name]) return {mod, e:MODS[mod][name], imported:false};
    return null;
  }

  // ---------------- suggestion items ----------------
  // {name, label?, kind, cat, sig, doc, call (adds brackets), imp {mod, name}, since, until, src, after, snippet, insert}
  const KIND = {func:'ƒ', method:'ƒ', class:'C', enum:'E', value:'•', const:'π', var:'x', param:'x', attr:'→', module:'M', keyword:'k',
    snippet:'⌁', arg:'=', string:'"', word:'·', error:'!'};
  function apiItem(name, e, mod, imp) {
    const it = {name, kind:e.kind, cat:e.type ? catOf(e.type) : CAT_MOD[mod] || 'pybricks', sig:e.sig || name, doc:e.doc || '', since:e.since, until:e.until,
      src:imp ? 'new' : 'imp', where:mod};
    if (e.kind === 'class' || e.kind === 'func') it.call = true;
    if (imp) it.imp = {mod, name};
    return it;
  }
  function membersOf(t) {
    if (!t) return [];
    if (t.k === 'mod') return Object.keys(MODS[t.n] || {}).map(n => apiItem(n, MODS[t.n][n], t.n, false));
    const c = CLASSES[t.n];
    if (!c) return [];
    if (c.members) return c.members.map(n => ({name:n, kind:'value', cat:catOf(t.n), sig:t.n + '.' + n, doc:'', src:'imp'}));
    if (t.k !== 'inst') return [];
    const out = [], seen = new Set();
    chainOf(t.n).forEach(k => {
      Object.keys(k.attrs || {}).forEach(n => { if (seen.has(n)) return; seen.add(n); const ty = k.attrs[n];
        out.push({name:n, kind:'attr', cat:catOf(ty), sig:n + ': ' + ty, doc:describe(ty), src:'imp'}); });
      Object.keys(k.methods || {}).forEach(n => { if (seen.has(n)) return; seen.add(n); const m = k.methods[n];
        out.push({name:n, kind:'method', cat:catOf(t.n), sig:m.sig, doc:m.doc || '', call:true, since:m.since, until:m.until, src:'imp'}); });
    });
    return out;
  }
  const describe = (type) => { const m = Object.keys(CLASSES[type] && CLASSES[type].methods || {}); return m.length ? 'Has ' + m.slice(0, 4).join(', ') + (m.length > 4 ? ', …' : '') + '.' : ''; };
  function globalItems(a, line, word) {
    const out = [], have = new Set(), names = new Set();
    const add = (it) => { const k = it.name + '|' + (it.label || '') + '|' + (it.where || ''); if (!have.has(k)) { have.add(k); names.add(it.name); out.push(it); } };
    const defined = new Set();
    visibleVars(a, line).forEach(v => { defined.add(v.name);
      add({name:v.name, kind:v.param ? 'param' : 'var', cat:v.type ? catOf(v.type.n) : 'variables', sig:v.name + (v.type ? ': ' + v.type.n : ''), doc:v.doc, src:'prog'}); });
    a.funcs.forEach(f => { if (f.ind && !(line > f.line && line < f.end) && defAt(a, f.line)) return; defined.add(f.name);
      add({name:f.name, kind:'func', cat:'myblocks', sig:f.name + '(' + f.params + ')', doc:f.doc || 'Your own function (line ' + (f.line + 1) + ').', call:true, src:'prog'}); });
    a.classes.forEach(c => { defined.add(c.name); add({name:c.name, kind:'class', cat:'myblocks', sig:c.name + '()', doc:'Your own class (line ' + (c.line + 1) + ').', call:true, src:'prog'}); });
    Object.keys(a.imports).forEach(n => { defined.add(n); const im = a.imports[n], e = (MODS[im.mod] || {})[im.orig];
      add(e ? apiItem(n, e, im.mod, false) : {name:n, kind:'var', cat:CAT_MOD[im.mod] || 'pybricks', sig:'from ' + im.mod + ' import ' + im.orig, doc:'', src:'imp'}); });
    Object.keys(a.mods).forEach(n => { defined.add(n); add({name:n, kind:'module', cat:CAT_MOD[a.mods[n]] || 'pybricks', sig:'import ' + a.mods[n], doc:MOD_DOC[a.mods[n]] || '', src:'imp'}); });
    Object.keys(BUILTINS).forEach(n => { if (!defined.has(n)) add({name:n, kind:'func', cat:'builtin', sig:BUILTINS[n][0], doc:BUILTINS[n][1], call:true, src:'py'}); });
    Object.keys(ERRORS).forEach(n => add({name:n, kind:'error', cat:'control', sig:n, doc:ERRORS[n], src:'py'}));
    Object.keys(KEYWORDS).forEach(cat => KEYWORDS[cat].forEach(n => add({name:n, kind:'keyword', cat, sig:n, doc:KW_DOC[n] || '', src:'py'})));
    SNIPPETS.forEach(([n, tpl, doc]) => add({name:n, label:tpl.split('\n')[0].replace(/[⟨⟩]/g, ''), kind:'snippet', cat:n === 'def' ? 'myblocks' : 'control',
      sig:tpl.replace(/[⟨⟩]/g, ''), doc, snippet:tpl, src:'py'}));
    // Pybricks names that aren't imported yet: accepting one adds the import
    Object.keys(MODS).forEach(mod => { if (mod === 'planner') return; Object.keys(MODS[mod]).forEach(n => { if (!defined.has(n)) add(apiItem(n, MODS[mod][n], mod, true)); }); });
    // Other words in the program (attribute names, things in other functions, ...)
    Object.keys(a.used).forEach(n => { if (n.length > 2 && n !== word && !names.has(n)) add({name:n, kind:'word', cat:'builtin', sig:n, doc:'Used in this program.', src:'word'}); });
    return out;
  }

  // ---------------- the call the cursor is in ----------------
  function calleeInfo(parts, a, line) {
    const last = parts[parts.length - 1].name;
    if (parts.length === 1) {
      const f = a.funcs.find(x => x.name === last);
      if (f) return {sig:f.name + '(' + f.params + ')', doc:f.doc, label:last};
      const e = entryFor(last, a);
      if (e && (e.e.kind === 'class' || e.e.kind === 'func')) return {sig:e.e.sig, doc:e.e.doc, label:last};
      if (BUILTINS[last]) return {sig:BUILTINS[last][0], doc:BUILTINS[last][1], label:last};
      return null;
    }
    const base = resolve(parts.slice(0, -1), a, line);
    if (base && base.k === 'inst') { const m = methodOf(base.n, last); return m ? {sig:m.sig, doc:m.doc, label:last} : null; }
    if (base && base.k === 'mod') { const e = (MODS[base.n] || {})[last]; return e && e.sig ? {sig:e.sig, doc:e.doc, label:last} : null; }
    return null;
  }
  function callAt(sc, pos, a, line) {
    let open = null;
    for (let i = sc.stack.length - 1; i >= 0; i--) if (sc.stack[i].ch === '(') { open = sc.stack[i]; break; }
    if (!open) return null;
    const head = chainBefore(sc.clean.slice(0, open.pos)), c = head && chain(head);
    if (!c || c.rest.trim()) return null;
    const info = calleeInfo(c.parts, a, line);
    if (!info) return null;
    let idx = 0, d = 0, argStart = open.pos + 1;
    for (let i = open.pos + 1; i < pos; i++) {
      const ch = sc.clean[i];
      if ('([{'.includes(ch)) d++; else if (')]}'.includes(ch)) d--; else if (ch === ',' && !d) { idx++; argStart = i + 1; }
    }
    const inner = sc.clean.slice(open.pos + 1, pos), kw = /^\s*(\w+)\s*=(?!=)/.exec(sc.clean.slice(argStart, pos));
    const given = new Set([...inner.matchAll(/(\w+)\s*=(?!=)/g)].map(m => m[1]));
    return Object.assign(info, {idx, kw:kw && kw[1], given, open:open.pos, argStart, top:sc.stack[sc.stack.length - 1] === open});
  }

  // ---------------- what to suggest here ----------------
  function context(src, pos, manual) {
    const sc = scan(src, pos), lineStart = src.lastIndexOf('\n', pos - 1) + 1, cleanLine = sc.clean.slice(lineStart);
    if (sc.comment) return null;
    const a = analyze(src), line = (src.slice(0, pos).match(/\n/g) || []).length;
    let m;
    // In quotes: values for options like units="cm"
    if (sc.str) {
      const before = sc.clean.slice(0, sc.str.start), k = /(\w+)\s*=\s*$/.exec(before), word = src.slice(sc.str.start + sc.str.q.length, pos);
      const vals = k && VALUES[k[1]];
      if (!vals || !/^[\w-]*$/.test(word)) return null;
      return {word, from:pos - word.length, items:vals.map(v => ({name:v, kind:'string', cat:'operators', sig:k[1] + '="' + v + '"', doc:'', src:'val'})), member:true};
    }
    // from module import …
    if ((m = /^\s*from\s+([\w.]+)\s+import\s+(?:[\w\s,()]*,\s*|\(\s*)?(\w*)$/.exec(cleanLine))) {
      const mod = MODS[m[1]];
      if (!mod) return null;
      const here = new Set(cleanLine.replace(/^.*\bimport\b/, '').split(/[\s,()]+/));
      return {word:m[2], from:pos - m[2].length, items:Object.keys(mod).filter(n => !here.has(n) || n === m[2]).map(n => apiItem(n, mod[n], m[1], false)), noCall:true, member:true};
    }
    // from … / import …: module names (with dots)
    if ((m = /^\s*(from|import)\s+([\w.]*)$/.exec(cleanLine))) {
      return {word:m[2], from:pos - m[2].length, member:true, items:Object.keys(MODS).map(n => ({name:n, kind:'module', cat:CAT_MOD[n] || 'pybricks',
        sig:m[1] + ' ' + n + (m[1] === 'from' ? ' import …' : ''), doc:MOD_DOC[n] || '', src:'mod', after:m[1] === 'from' ? ' import ' : ''}))};
    }
    const wm = /[A-Za-z_]\w*$/.exec(cleanLine), word = wm ? wm[0] : '', from = pos - word.length, pre = sc.clean.slice(0, from);
    if (/^\s*(def|class)\s+\w*$/.test(cleanLine)) return null;                 // naming something new
    if (/\d$/.test(pre) && !/[A-Za-z_]\w*\d$/.test(pre)) return null;          // 1.5, 2e3
    // After a dot: what that thing has
    if (pre.endsWith('.')) {
      const c = chain(chainBefore(pre.slice(0, -1)));
      if (!c || c.rest.trim()) return null;
      return {word, from, items:membersOf(resolve(c.parts, a, line)), member:true};
    }
    if (!word && !manual) return null;
    const items = globalItems(a, line, word);
    // In a call, typing a new argument: its options (then=, wait=, units=, ...)
    const call = callAt(sc, pos, a, line);
    if (call && call.top && !sc.clean.slice(call.argStart, from).trim()) {
      const seen = new Set();
      variants(call.sig).forEach(v => v.params.forEach(p => {
        if (p.star || p.name === '...' || seen.has(p.name) || call.given.has(p.name)) return;
        seen.add(p.name);
        items.push({name:p.name, label:p.name + '=', kind:'arg', cat:'operators', sig:p.text, doc:'Option of ' + call.label + '()' + (p.def !== undefined ? ', normally ' + p.def : '') + '.', src:'arg', opt:p.def !== undefined});
      }));
    }
    return {word, from, items};
  }

  // ---------------- ranking ----------------
  // Loose matching: the letters in order, preferring the starts of words (run_target: r…t…); exact starts win
  function match(name, word) {
    if (!word) return {score:0, hits:[]};
    const n = name.toLowerCase(), w = word.toLowerCase(), all = [...Array(word.length).keys()];
    if (name.startsWith(word)) return {score:1000 - name.length, hits:all};
    if (n.startsWith(w)) return {score:900 - name.length, hits:all};
    if (n[0] !== w[0]) return null;
    let score = 500, j = 0;
    const hits = [];
    for (let i = 0; i < n.length && j < w.length; i++) {
      if (n[i] !== w[j]) continue;
      const start = i === 0 || name[i - 1] === '_' || (/[A-Z]/.test(name[i]) && /[a-z]/.test(name[i - 1] || ''));
      score += start ? 30 : hits.length && hits[hits.length - 1] === i - 1 ? 10 : -6;
      hits.push(i); j++;
    }
    return j === w.length ? {score:score - name.length, hits} : null;
  }
  const KIND_W = {var:40, param:45, func:20, method:5, attr:5, class:10, enum:10, value:0, const:0, module:10, keyword:0, snippet:12, arg:70,
    string:0, word:-70, error:-5};
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem('pyassist.recent')) || []; } catch (e) {}
  const recentBonus = (n) => { const i = recent.indexOf(n); return i < 0 ? 0 : 60 - i; };
  function remember(n) {
    recent = [n].concat(recent.filter(x => x !== n)).slice(0, 50);
    try { localStorage.setItem('pyassist.recent', JSON.stringify(recent)); } catch (e) {}
  }

  // ---------------- firmware ----------------
  let fw = null;
  try { fw = localStorage.getItem('pyassist.fw'); } catch (e) {}
  const vcmp = (x, y) => { const a = String(x).split('.').map(Number), b = String(y).split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); return 0; };
  function setFirmware(v) {
    const m = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(v || '');
    if (!m) return;
    fw = m[0];
    try { localStorage.setItem('pyassist.fw', fw); } catch (e) {}
  }
  function fwNote(it) {
    if (typeof Firmware !== 'undefined' && Firmware.pyBlocked(it.name)) return {warn:true, text:'Not available on LEGO firmware (your hub)'};
    if (it.until && fw && vcmp(fw, it.until) >= 0) return {warn:true, text:'Not in Pybricks ' + it.until + ' or newer (your hub has ' + fw + ')'};
    if (it.since && fw && vcmp(fw, it.since) < 0) return {warn:true, text:'Needs Pybricks ' + it.since + ' or newer (your hub has ' + fw + ')'};
    if (it.until) return {text:'Only before Pybricks ' + it.until};
    if (it.since) return {text:'Pybricks ' + it.since + ' or newer'};
    return null;
  }

  // ---------------- attaching to an editor ----------------
  // h: {insert(text), raw(), metric(cssProperty), measure (a 10-character span), note(text)}
  function attach(ta, h) {
    const ac = document.createElement('div'), tip = document.createElement('div');
    ac.className = 'ce-ac'; ac.hidden = true; tip.className = 'ce-sig'; tip.hidden = true;
    ac.innerHTML = '<div class="ce-ac-list"></div><div class="ce-ac-doc"></div>';
    document.body.appendChild(ac); document.body.appendChild(tip);
    const listEl = ac.querySelector('.ce-ac-list'), docEl = ac.querySelector('.ce-ac-doc');
    let items = [], sel = 0, ctx = null, busy = false;
    const raw = h.raw;
    const hide = () => { ac.hidden = true; };
    function pointAt(pos) {
      const v = raw(), before = v.slice(0, pos), line = before.split('\n').length - 1, col = pos - before.lastIndexOf('\n') - 1;
      const cw = h.measure.getBoundingClientRect().width / 10 || 8, lh = h.metric('lineHeight'), b = ta.getBoundingClientRect();
      return {x:b.left + h.metric('paddingLeft') + col * cw - ta.scrollLeft, y:b.top + h.metric('paddingTop') + line * lh - ta.scrollTop, lh};
    }

    function show(manual) {
      const v = raw(), s = ta.selectionStart;
      if (s !== ta.selectionEnd) return hide();
      loadPlanner();
      ctx = context(v, s, manual);
      if (!ctx) return hide();
      const a = analyze(v), w = ctx.word, out = [];
      let same = null;
      ctx.items.forEach(it => {
        // Typed in full and nothing to add (no brackets, no template): Enter should still start a new line
        if (it.name === w && !(it.call && !ctx.noCall) && !it.snippet && it.kind !== 'arg' && !it.after) { same = same || it; return; }
        const m = match(it.name, w);
        if (!m) return;
        const note = fwNote(it);
        it.hits = m.hits; it.note = note;
        it.score = (w ? m.score : 0) + (KIND_W[it.kind] || 0) + (it.src === 'new' ? -25 : 0) + (it.opt ? 5 : 0) +
          Math.min(a.used[it.name] || 0, 5) * 8 + recentBonus(it.name) + (note && note.warn ? -80 : 0);
        out.push(it);
      });
      // Already typed in full: keep it first, so Enter still starts a new line
      if (same) { same.same = true; same.hits = [...Array(w.length).keys()]; same.score = 1e6; out.push(same); }
      if (ctx.member && !w) out.forEach((it, i) => { it.score -= i / 1000; });      // keep the documented order
      out.sort((x, y) => y.score - x.score);
      items = out.slice(0, 40);
      if (!items.length || (items.length === 1 && items[0].same)) return hide();
      sel = 0;
      listEl.innerHTML = items.map((it, i) => {
        const shown = it.label || it.name, hits = new Set(it.label ? [] : it.hits);
        const nm = [...shown].map((ch, k) => hits.has(k) ? '<b>' + esc(ch) + '</b>' : esc(ch)).join('');
        const vs = it.kind === 'snippet' || it.kind === 'arg' ? '' : (variants(it.sig)[0] || {}).text || '';
        const args = vs && vs.indexOf('(') >= 0 ? vs.slice(vs.indexOf('(')) : it.kind === 'attr' || it.kind === 'var' ? it.sig.replace(/^[^:]*:?\s*/, '') : '';
        return '<div class="ce-ac-row' + (it.note && it.note.warn ? ' old' : '') + '" data-i="' + i + '"><i class="ce-ac-k" style="background:' + color(it.cat) + '">' +
          (KIND[it.kind] || '·') + '</i><span class="ce-ac-n">' + nm + '</span><span class="ce-ac-s">' + esc(args.length > 34 ? args.slice(0, 33) + '…' : args) + '</span>' +
          (it.imp ? '<span class="ce-ac-imp">+ import</span>' : '') + '</div>';
      }).join('');
      mark();
      const p = pointAt(ctx.from);
      ac.hidden = false;
      ac.style.left = Math.max(4, Math.min(p.x - 26, window.innerWidth - ac.offsetWidth - 8)) + 'px';
      const below = p.y + p.lh;
      ac.style.top = (below + ac.offsetHeight > window.innerHeight - 8 ? p.y - ac.offsetHeight - 2 : below + 2) + 'px';
    }
    function mark() {
      [...listEl.children].forEach((d, i) => d.classList.toggle('on', i === sel));
      if (listEl.children[sel]) listEl.children[sel].scrollIntoView({block:'nearest'});
      const it = items[sel];
      if (!it) { docEl.innerHTML = ''; return; }
      const sig = variants(it.sig).map(v => esc(v.text)).join('<br>');
      docEl.innerHTML = (it.kind === 'word' ? '' : '<div class="ce-ac-sig">' + (it.snippet ? esc(it.sig).replace(/\n/g, '<br>') : sig) + '</div>') +
        (it.doc ? '<div>' + esc(it.doc) + '</div>' : '') +
        (it.where && !it.imp && it.src !== 'mod' ? '<div class="ce-ac-from">from ' + esc(it.where) + '</div>' : '') +
        (it.imp ? '<div class="ce-ac-from">Adds <code>from ' + esc(it.imp.mod) + ' import ' + esc(it.imp.name) + '</code> at the top</div>' : '') +
        (it.note ? '<div class="ce-ac-fw' + (it.note.warn ? ' warn' : '') + '">' + esc(it.note.text) + '</div>' : '');
      docEl.hidden = !docEl.innerHTML;
    }

    function accept(it) {
      busy = true;
      const v = raw(), s = ta.selectionStart;
      let end = s;
      while (end < v.length && /\w/.test(v[end])) end++;                    // the rest of a word the cursor is inside
      let text = it.name, caret = null, selLen = 0;
      if (it.kind === 'arg') text = it.name + '=';
      else if (it.after) text = it.name + it.after;
      else if (it.snippet) {
        const lineStart = v.lastIndexOf('\n', ctx.from - 1) + 1, ind = v.slice(lineStart, ctx.from).match(/^ */)[0];
        text = it.snippet.replace(/\n/g, '\n' + ind);
        const o = text.indexOf('⟨'), c = text.indexOf('⟩');
        if (o >= 0) { selLen = c - o - 1; text = text.replace('⟨', '').replace('⟩', ''); caret = o; }
      } else if (it.call && !ctx.noCall && v[end] !== '(') { text = it.name + '()'; caret = hasArgs(it.sig) ? text.length - 1 : text.length; }
      ta.setSelectionRange(ctx.from, end);
      h.insert(text);
      if (caret !== null) ta.setSelectionRange(ctx.from + caret, ctx.from + caret + selLen);
      if (it.imp) addImport(it.imp.mod, it.imp.name);
      remember(it.name);
      busy = false;
      hide();
      if (it.after) show(false);
      update();
    }
    // Add "name" to an existing "from mod import …" line, or a new import line under the others
    function addImport(mod, name) {
      const v = raw(), a = analyze(v), L = v.split('\n'), off = (n) => L.slice(0, n).reduce((x, l) => x + l.length + 1, 0);
      const ex = a.importLines.find(l => l.mod === mod && !l.paren);
      let pos, text, msg;
      if (ex) {
        const ln = L[ex.line], cut = blankLine(ln).indexOf('#');
        pos = off(ex.line) + (cut >= 0 ? ln.slice(0, cut) : ln).trimEnd().length;
        text = ', ' + name; msg = 'Added ' + name + ' to "from ' + mod + ' import …" at the top';
      } else {
        let at = a.lastImport + 1;
        if (a.lastImport < 0) { at = 0; while (at < L.length && /^\s*#/.test(L[at])) at++; }
        pos = Math.min(off(at), v.length);
        text = (pos === v.length && v && !v.endsWith('\n') ? '\n' : '') + 'from ' + mod + ' import ' + name + '\n';
        msg = 'Added "from ' + mod + ' import ' + name + '" at the top';
      }
      const s = ta.selectionStart, e = ta.selectionEnd;
      ta.setSelectionRange(pos, pos); h.insert(text);
      const shift = pos <= s ? text.length : 0;
      ta.setSelectionRange(s + shift, e + shift);
      h.note(msg);
    }

    // The argument tip above the line, with the argument being typed in bold
    function update() {
      if (document.activeElement !== ta || ta.selectionStart !== ta.selectionEnd) { tip.hidden = true; return; }
      const v = raw(), s = ta.selectionStart, sc = scan(v, s);
      if (sc.comment) { tip.hidden = true; return; }
      const a = analyze(v), info = callAt(sc, s, a, (v.slice(0, s).match(/\n/g) || []).length);
      if (!info) { tip.hidden = true; return; }
      const vs = variants(info.sig);
      let vi = vs.findIndex(x => x.params.length > info.idx || x.params.some(p => p.star));
      if (info.kw) { const k = vs.findIndex(x => x.params.some(p => p.name === info.kw)); if (k >= 0) vi = k; }
      const vv = vs[vi < 0 ? 0 : vi];
      if (!vv) { tip.hidden = true; return; }
      let cur = info.kw ? vv.params.findIndex(p => p.name === info.kw) : info.idx;
      if (!info.kw) { const st = vv.params.findIndex(p => p.star === '*'); if (st >= 0 && cur >= st) cur = st; }
      tip.innerHTML = '<div class="ce-sig-l">' + esc(vv.name) + '(' + vv.params.map((p, i) => i === cur ? '<b>' + esc(p.text) + '</b>' : esc(p.text)).join(', ') + ')' +
        (vv.rest ? ' <span class="ce-sig-r">' + esc(vv.rest) + '</span>' : '') + (vs.length > 1 ? ' <span class="ce-sig-r">(' + vs.length + ' ways to call it)</span>' : '') + '</div>' +
        (info.doc ? '<div class="ce-sig-d">' + esc(info.doc) + '</div>' : '');
      const p = pointAt(info.open);
      tip.hidden = false;
      tip.style.left = Math.max(4, Math.min(p.x - 8, window.innerWidth - tip.offsetWidth - 8)) + 'px';
      tip.style.top = Math.max(4, p.y - tip.offsetHeight - 4) + 'px';
    }
    let upT = 0;
    const later = () => { cancelAnimationFrame(upT); upT = requestAnimationFrame(update); };

    // Closing brackets and quotes
    const OPEN = {'(':')', '[':']', '{':'}'}, CLOSE = {')':'(', ']':'[', '}':'{'};
    function autoClose(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      const k = e.key, v = raw(), s = ta.selectionStart, en = ta.selectionEnd, next = v[en] || '', prev = v[s - 1] || '';
      if (k === 'Backspace') {
        if (s !== en || !s || !['()', '[]', '{}', '""', "''"].includes(v.slice(s - 1, s + 1))) return false;
        if (prev === '"' || prev === "'") { const sc = scan(v, s - 1); if (sc.str || sc.comment) return false; }
        ta.setSelectionRange(s - 1, s + 1); h.insert(''); return true;
      }
      if (k.length !== 1 || !(OPEN[k] || CLOSE[k] || k === '"' || k === "'")) return false;
      const sc = scan(v, s);
      if (sc.comment) return false;
      if (OPEN[k]) {
        if (sc.str) return false;
        if (s !== en) { const t = v.slice(s, en); h.insert(k + t + OPEN[k]); ta.setSelectionRange(s + 1, s + 1 + t.length); return true; }
        if (next && !/[\s)\]},:;]/.test(next)) return false;
        h.insert(k + OPEN[k]); ta.setSelectionRange(s + 1, s + 1); return true;
      }
      if (CLOSE[k]) {
        if (s !== en || next !== k || sc.str) return false;
        // Step over it only when it isn't needed to close something (as many closing as opening on the line)
        const ls = v.lastIndexOf('\n', s - 1) + 1, le = v.indexOf('\n', s) < 0 ? v.length : v.indexOf('\n', s), cl = blankLine(v.slice(ls, le));
        const n = (ch) => cl.split(ch).length - 1;
        if (n(CLOSE[k]) > n(k)) return false;
        ta.setSelectionRange(s + 1, s + 1); return true;
      }
      // Quotes
      if (s !== en) { if (sc.str) return false; const t = v.slice(s, en); h.insert(k + t + k); ta.setSelectionRange(s + 1, s + 1 + t.length); return true; }
      if (sc.str) {
        if (sc.str.q === k && next === k) { ta.setSelectionRange(s + 1, s + 1); return true; }
        return false;
      }
      if (prev === k && v[s - 2] === k && v[s - 3] !== k) { h.insert(k + k + k + k); ta.setSelectionRange(s + 1, s + 1); return true; }   // """ block
      if (/\w/.test(next)) return false;
      if (/\w/.test(prev) && !/(^|[^\w])[fFrRbBuU]{1,2}$/.test(v.slice(Math.max(0, s - 3), s))) return false;
      h.insert(k + k); ta.setSelectionRange(s + 1, s + 1); return true;
    }

    listEl.addEventListener('mousedown', (e) => { e.preventDefault(); const d = e.target.closest('[data-i]'); if (d) { sel = +d.dataset.i; accept(items[sel]); } });
    listEl.addEventListener('mousemove', (e) => { const d = e.target.closest('[data-i]'); if (d && +d.dataset.i !== sel) { sel = +d.dataset.i; mark(); } });
    ta.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
      if ((e.ctrlKey || e.metaKey) && (e.key === ' ' || e.code === 'Space')) { stop(); show(true); return; }
      if (!ac.hidden) {
        const k = e.key, n = items.length;
        if (k === 'ArrowDown' || k === 'ArrowUp') { sel = (sel + (k === 'ArrowDown' ? 1 : -1) + n) % n; mark(); stop(); return; }
        if (k === 'PageDown' || k === 'PageUp') { sel = Math.max(0, Math.min(n - 1, sel + (k === 'PageDown' ? 8 : -8))); mark(); stop(); return; }
        if ((k === 'Enter' || k === 'Tab') && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const it = items[sel];
          if (it && !it.same) { stop(); accept(it); return; }
          hide();                                                     // typed in full: the key does its normal job
        } else if (k === 'Escape') { hide(); stop(); return; }
        else if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(k)) hide();
      } else if (e.key === 'Escape' && !tip.hidden) { tip.hidden = true; stop(); return; }
      if (autoClose(e)) stop();
    });
    ta.addEventListener('input', (e) => {
      if (busy) return;
      const d = e.data || '';
      if (e.inputType === 'insertText' && /[\w.\s"']$/.test(d)) show(false);
      else if (e.inputType === 'deleteContentBackward' && !ac.hidden) show(false);
      else hide();
      later();
    });
    document.addEventListener('selectionchange', () => { if (document.activeElement === ta) later(); });
    ta.addEventListener('focus', loadPlanner);
    ta.addEventListener('blur', () => { hide(); tip.hidden = true; });
    ta.addEventListener('scroll', () => { hide(); tip.hidden = true; });
    ta.addEventListener('mousedown', hide);
  }

  return {attach, setFirmware, analyze, variants, plannerApi};
})();
