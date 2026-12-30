/* Python -> blocks: turns the Python this app generates (plus simple hand-written code) back into blocks */
const PyBlocks = (() => {
  class PyErr extends Error { constructor(msg, line) { super(msg); this.line = line; } }

  // ---------------- tokenizer ----------------
  function tokenize(src, line) {
    const toks = []; let i = 0; const n = src.length;
    while (i < n) {
      const c = src[i];
      if (c === ' ' || c === '\t') { i++; continue; }
      if (c === '#') break;
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        let j = i; while (j < n && /[0-9._]/.test(src[j])) j++;
        if ((src[j] === 'e' || src[j] === 'E') && /[-+0-9]/.test(src[j + 1] || '')) { j += 2; while (j < n && /[0-9]/.test(src[j])) j++; }
        toks.push({t:'num', v:parseFloat(src.slice(i, j).replace(/_/g, ''))}); i = j; continue;
      }
      if (/[A-Za-z_]/.test(c)) { let j = i; while (j < n && /\w/.test(src[j])) j++; toks.push({t:'name', v:src.slice(i, j)}); i = j; continue; }
      if (c === '"' || c === "'") {
        let j = i + 1, s = '';
        while (j < n && src[j] !== c) {
          if (src[j] === '\\' && j + 1 < n) { const e = src[j + 1]; s += e === 'n' ? '\n' : e === 't' ? '\t' : e; j += 2; } else s += src[j++];
        }
        if (j >= n) throw new PyErr('Unclosed string', line);
        toks.push({t:'str', v:s}); i = j + 1; continue;
      }
      const two = src.slice(i, i + 2);
      if (['**', '//', '==', '!=', '<=', '>='].includes(two)) { toks.push({t:'op', v:two}); i += 2; continue; }
      if ('+-*/%<>=()[],:.'.includes(c)) { toks.push({t:'op', v:c}); i++; continue; }
      throw new PyErr("Unexpected character '" + c + "'", line);
    }
    return toks;
  }

  // ---------------- expression parser ----------------
  function parseTokens(toks, line) {
    let p = 0;
    const peek = () => toks[p], next = () => toks[p++];
    const isOp = (v) => peek() && peek().t === 'op' && peek().v === v;
    const isKw = (v) => peek() && peek().t === 'name' && peek().v === v;
    const expect = (v) => { if (!isOp(v)) throw new PyErr("Expected '" + v + "'", line); p++; };
    function ternary() {
      const e = orExpr();
      if (isKw('if')) { p++; const test = orExpr(); if (!isKw('else')) throw new PyErr("Expected 'else'", line); p++; return {t:'ifexp', body:e, test, orelse:ternary()}; }
      return e;
    }
    function orExpr() { let l = andExpr(); while (isKw('or')) { p++; l = {t:'bin', op:'or', l, r:andExpr()}; } return l; }
    function andExpr() { let l = notExpr(); while (isKw('and')) { p++; l = {t:'bin', op:'and', l, r:notExpr()}; } return l; }
    function notExpr() { if (isKw('not')) { p++; return {t:'un', op:'not', e:notExpr()}; } return cmp(); }
    function cmp() {
      let l = add();
      for (;;) {
        let op = null; const t = peek();
        if (t && t.t === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(t.v)) { op = t.v; p++; }
        else if (isKw('in')) { op = 'in'; p++; }
        else if (isKw('not') && toks[p + 1] && toks[p + 1].t === 'name' && toks[p + 1].v === 'in') { op = 'not in'; p += 2; }
        else break;
        l = {t:'bin', op, l, r:add()};
      }
      return l;
    }
    function add() { let l = mul(); while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) { const op = next().v; l = {t:'bin', op, l, r:mul()}; } return l; }
    function mul() { let l = unary(); while (peek() && peek().t === 'op' && ['*', '/', '//', '%'].includes(peek().v)) { const op = next().v; l = {t:'bin', op, l, r:unary()}; } return l; }
    function unary() {
      if (isOp('-')) { p++; const e = unary(); return e.t === 'num' ? {t:'num', v:-e.v} : {t:'un', op:'-', e}; }
      if (isOp('+')) { p++; return unary(); }
      return power();
    }
    function power() { const b = postfix(); if (isOp('**')) { p++; return {t:'bin', op:'**', l:b, r:unary()}; } return b; }
    function postfix() {
      let e = atom();
      for (;;) {
        if (isOp('(')) {
          p++; const args = [], kw = {};
          while (!isOp(')')) {
            if (peek() && peek().t === 'name' && toks[p + 1] && toks[p + 1].t === 'op' && toks[p + 1].v === '=') { const k = next().v; p++; kw[k] = ternary(); }
            else args.push(ternary());
            if (isOp(',')) p++; else break;
          }
          expect(')'); e = {t:'call', f:e, args, kw};
        } else if (isOp('[')) {
          p++; let idx;
          if (isOp(':')) { p++; idx = {t:'slice'}; } else idx = ternary();
          expect(']'); e = {t:'idx', o:e, i:idx};
        } else if (isOp('.')) {
          p++; const nm = next(); if (!nm || nm.t !== 'name') throw new PyErr('Expected a name after "."', line);
          e = {t:'attr', o:e, n:nm.v};
        } else break;
      }
      return e;
    }
    function atom() {
      const t = next(); if (!t) throw new PyErr('The line ends too early', line);
      if (t.t === 'num') return {t:'num', v:t.v};
      if (t.t === 'str') return {t:'str', v:t.v};
      if (t.t === 'name') {
        if (t.v === 'True' || t.v === 'False') return {t:'bool', v:t.v === 'True'};
        if (t.v === 'None') return {t:'none'};
        return {t:'name', v:t.v};
      }
      if (t.t === 'op' && t.v === '(') {
        if (isOp(')')) { p++; return {t:'tuple', items:[]}; }
        const e = ternary();
        if (isOp(',')) { const items = [e]; while (isOp(',')) { p++; if (isOp(')')) break; items.push(ternary()); } expect(')'); return {t:'tuple', items}; }
        expect(')'); return e;
      }
      if (t.t === 'op' && t.v === '[') {
        const items = []; while (!isOp(']')) { items.push(ternary()); if (isOp(',')) p++; else break; }
        expect(']'); return {t:'list', items};
      }
      throw new PyErr("Unexpected '" + t.v + "'", line);
    }
    const ast = ternary();
    return {ast, rest:toks.slice(p)};
  }
  function parseExpr(toks, line) {
    if (!toks.length) throw new PyErr('Missing expression', line);
    const r = parseTokens(toks, line);
    if (r.rest.length) throw new PyErr("Unexpected '" + r.rest[0].v + "'", line);
    return r.ast;
  }

  // ---------------- line tree ----------------
  function buildTree(text) {
    const items = [];
    text.split(/\r?\n/).forEach((raw, i) => {
      const line = i + 1, toks = tokenize(raw, line);
      if (!toks.length) return;
      const indent = raw.replace(/\t/g, '    ').match(/^ */)[0].length;
      items.push({indent, toks, line});
    });
    let pos = 0;
    const endsColon = (L) => { const t = L.toks[L.toks.length - 1]; return t.t === 'op' && t.v === ':'; };
    const first = (L) => (L.toks[0].t === 'name' ? L.toks[0].v : '');
    function body(parentIndent, line) {
      if (pos >= items.length || items[pos].indent <= parentIndent) throw new PyErr('Expected an indented block', line);
      return block(items[pos].indent);
    }
    function block(indent) {
      const out = [];
      while (pos < items.length && items[pos].indent === indent) {
        const L = items[pos], kw = first(L);
        if (['if', 'while', 'for', 'def'].includes(kw)) {
          if (!endsColon(L)) throw new PyErr("A '" + kw + "' line must end with ':'", L.line);
          pos++;
          const head = L.toks.slice(1, -1);
          if (kw === 'if') {
            const node = {k:'if', line:L.line, branches:[{cond:head, body:body(indent, L.line)}], els:null};
            while (pos < items.length && items[pos].indent === indent && ['elif', 'else'].includes(first(items[pos]))) {
              const E = items[pos]; if (!endsColon(E)) throw new PyErr("Missing ':'", E.line); pos++;
              if (first(E) === 'elif') node.branches.push({cond:E.toks.slice(1, -1), body:body(indent, E.line)});
              else { node.els = body(indent, E.line); break; }
            }
            out.push(node);
          } else out.push({k:kw, line:L.line, head, body:body(indent, L.line)});
        } else if (kw === 'elif' || kw === 'else') throw new PyErr("'" + kw + "' without a matching 'if'", L.line);
        else { out.push({k:'simple', line:L.line, toks:L.toks}); pos++; }
      }
      if (pos < items.length && items[pos].indent > indent) throw new PyErr('Unexpected indentation', items[pos].line);
      return out;
    }
    const tree = block(items.length ? items[0].indent : 0);
    if (pos < items.length) throw new PyErr('Unexpected indentation', items[pos].line);
    return tree;
  }

  // ---------------- block helpers ----------------
  const uid = () => 'v' + Math.random().toString(36).slice(2, 10);
  const B = (type, fields, inputs, extra) => {
    const b = {type};
    if (fields) b.fields = fields;
    if (inputs) { b.inputs = {}; for (const k in inputs) b.inputs[k] = {block:inputs[k]}; }
    if (extra) Object.assign(b, extra);
    return b;
  };
  const N = (v) => B('math_number', {NUM:Math.round(v * 1e6) / 1e6});
  const T = (s) => B('text', {TEXT:s});
  const chain = (arr) => { for (let i = 0; i + 1 < arr.length; i++) arr[i].next = {block:arr[i + 1]}; return arr[0] || null; };
  const numNode = (v) => ({t:'num', v});
  const binNode = (op, l, r) => ({t:'bin', op, l, r});
  const dotted = (a) => a.t === 'name' ? a.v : (a.t === 'attr' ? (dotted(a.o) ? dotted(a.o) + '.' + a.n : null) : null);
  const isNum = (a, v) => a.t === 'num' && (v === undefined || a.v === v);
  const isName = (a, v) => a.t === 'name' && (v === undefined || a.v === v);
  const isBin = (a, op) => a.t === 'bin' && a.op === op;
  const RAD = 57.29578, TURN_MM = 351.86;        // same numbers as generator.js
  const splitSign = (a) => a.t === 'num' && a.v < 0 ? {neg:true, e:numNode(-a.v)} : a.t === 'un' && a.op === '-' ? {neg:true, e:a.e} : {neg:false, e:a};
  const stripCast = (a) => (a.t === 'call' && a.f.t === 'name' && ['int', 'str', 'float'].includes(a.f.v) && a.args.length === 1) ? stripCast(a.args[0]) : a;
  const scaleDown = (a, k) => a.t === 'num' ? numNode(a.v / k) : (a.t === 'bin' && a.op === '*' && isNum(a.r, k) ? a.l : binNode('/', a, numNode(k)));
  const userIndex = (a) => {           // python index (0-based expression) -> block index (1-based)
    if (a.t === 'num') return numNode(a.v + 1);
    if (a.t === 'bin' && a.op === '-' && isNum(a.r, 1)) return stripCast(a.l);
    return binNode('+', a, numNode(1));
  };
  const fail = (c, what) => { throw new PyErr("Can't turn this into a block yet: " + (what || c.text), c.line); };
  const COLOR_NAMES = ['RED','ORANGE','YELLOW','GREEN','CYAN','BLUE','VIOLET','MAGENTA','WHITE','BLACK','NONE'];
  const attrOf = (a, obj) => (a.t === 'attr' && isName(a.o, obj)) ? a.n : null;

  // ---------------- expressions -> reporter blocks ----------------
  // Anything using the math library becomes one "math formula" block, written back as a formula
  const shimOf = (n) => { const m = /^math_([a-z0-9]+)$/.exec(n); return m && typeof MathExpr !== 'undefined' && MathExpr.SHIMS[m[1]] ? m[1] : null; };
  function hasMath(a) {
    if (!a || typeof a !== 'object') return false;
    if (a.t === 'attr' && isName(a.o, 'math')) return true;
    if (a.t === 'name' && shimOf(a.v)) return true;
    return ['l', 'r', 'e', 'f', 'o', 'i', 'body', 'test', 'orelse'].some(k => hasMath(a[k])) ||
      (a.args || a.items || []).some(hasMath) || Object.values(a.kw || {}).some(hasMath);
  }
  const PREC = {'or':1, 'and':2, 'in':4, 'not in':4, '==':4, '!=':4, '<':4, '<=':4, '>':4, '>=':4, '+':5, '-':5, '*':6, '/':6, '//':6, '%':6, '**':8};
  const prec = (a) => a.t === 'bin' ? PREC[a.op] : a.t === 'un' ? (a.op === 'not' ? 3 : 7) : a.t === 'ifexp' ? 0 : 9;
  const sub = (a, need) => prec(a) < need ? '(' + unparse(a) + ')' : unparse(a);
  function unparse(a) {
    switch (a.t) {
      case 'num': return String(a.v);
      case 'str': return JSON.stringify(a.v);
      case 'bool': return a.v ? 'True' : 'False';
      case 'none': return 'None';
      case 'name': return shimOf(a.v) || a.v;
      case 'attr': return isName(a.o, 'math') ? a.n : sub(a.o, 9) + '.' + a.n;
      case 'un': return a.op === 'not' ? 'not ' + sub(a.e, 3) : '-' + sub(a.e, 7);
      case 'bin': { const p = PREC[a.op]; return sub(a.l, a.op === '**' ? p + 1 : p) + ' ' + a.op + ' ' + sub(a.r, a.op === '**' ? p : p + 1); }
      case 'call': return sub(a.f, 9) + '(' + a.args.map(unparse).concat(Object.keys(a.kw).map(k => k + '=' + unparse(a.kw[k]))).join(', ') + ')';
      case 'idx': return sub(a.o, 9) + '[' + (a.i.t === 'slice' ? ':' : unparse(a.i)) + ']';
      case 'list': return '[' + a.items.map(unparse).join(', ') + ']';
      case 'tuple': return '(' + a.items.map(unparse).join(', ') + (a.items.length === 1 ? ',' : '') + ')';
      case 'ifexp': return sub(a.body, 1) + ' if ' + sub(a.test, 1) + ' else ' + unparse(a.orelse);
    }
    return '';
  }
  // Math formula block: variables stay names (created with the program), other non-math parts become slots
  const MATH_CALLS = new Set(['abs', 'round', 'min', 'max', 'int', 'float', 'sum']);
  function mathBlock(a, c) {
    const names = new Set(), slots = [], inputs = {};
    (function walk(x) { if (x && typeof x === 'object') { if (x.t === 'name') names.add(x.v); Object.values(x).forEach(v => Array.isArray(v) ? v.forEach(walk) : walk(v)); } })(a);
    const slot = (node) => {
      let n = 'a';
      for (let i = 0; names.has(n) || slots.includes(n); i++) n = i < 25 ? String.fromCharCode(98 + i) : 's' + i;
      slots.push(n); inputs['S_' + n] = exprBlock(node, c);
      return {t:'name', v:n};
    };
    const conv = (x) => {
      switch (x.t) {
        case 'num': case 'bool': case 'none': return x;
        case 'name': if (!shimOf(x.v) && c.mathVars) c.mathVars.add(x.v); return x;
        case 'attr': return isName(x.o, 'math') ? x : slot(x);
        case 'call': {
          const f = x.f;
          if (!((f.t === 'attr' && isName(f.o, 'math')) || (f.t === 'name' && (shimOf(f.v) || MATH_CALLS.has(f.v))))) return slot(x);
          const kw = {};
          Object.keys(x.kw).forEach(k => { kw[k] = conv(x.kw[k]); });
          return Object.assign({}, x, {args:x.args.map(conv), kw});
        }
        case 'un': return Object.assign({}, x, {e:conv(x.e)});
        case 'bin': return Object.assign({}, x, {l:conv(x.l), r:conv(x.r)});
        case 'ifexp': return Object.assign({}, x, {body:conv(x.body), test:conv(x.test), orelse:conv(x.orelse)});
        case 'list': case 'tuple': return Object.assign({}, x, {items:x.items.map(conv)});
        case 'idx': return x.o.t === 'name' ? Object.assign({}, x, {o:conv(x.o), i:x.i.t === 'slice' ? x.i : conv(x.i)}) : slot(x);
      }
      return slot(x);
    };
    const text = unparse(conv(a));
    return B('math_expr', {EXPR:text}, slots.length ? inputs : null, slots.length ? {extraState:{slots}} : null);
  }
  function exprBlock(a, c) {
    if (a.t !== 'name' && hasMath(a)) return mathBlock(a, c);
    switch (a.t) {
      case 'num': return N(a.v);
      case 'str': return T(a.v);
      case 'bool': return B('logic_boolean', {BOOL:a.v ? 'TRUE' : 'FALSE'});
      case 'name': return c.lists.has(a.v) ? B('list_var', {LIST:{name:a.v, type:'List'}}) : B('variables_get', {VAR:{name:a.v, type:''}});
      case 'un': return a.op === 'not' ? B('logic_negate', null, {BOOL:exprBlock(a.e, c)}) : B('math_single', {OP:'NEG'}, {NUM:exprBlock(a.e, c)});
      case 'bin': return binBlock(a, c);
      case 'call': return callExpr(a, c);
      case 'idx': return idxExpr(a, c);
      case 'attr': { const col = attrOf(a, 'Color'); if (col && COLOR_NAMES.includes(col)) return B('color_value', {COLOR:col}); break; }
    }
    return fail(c);
  }
  const callD = (a) => (a.t === 'call' ? dotted(a.f) : null);
  function binBlock(a, c) {
    const {op, l, r} = a;
    let m;
    const ld = callD(l) || '';
    if (op === '/' && (isNum(r, 10) || isNum(r, 25.4)) && (m = /^sensor_([A-F])\.distance$/.exec(ld))) return B('sensor_distance', {PORT:m[1], UNIT:isNum(r, 10) ? 'cm' : 'in'});
    if (op === '/' && (isNum(r, 360) || isNum(r, RAD)) && (m = /^motor_([A-F])\.angle$/.exec(ld))) return B('motor_position', {PORT:m[1], UNIT:isNum(r, 360) ? 'rotations' : 'radians'});
    if (op === '/' && (isNum(r, 3600) || isNum(r, 9144)) && isBin(l, '*') && isName(l.r, 'MM_PER_ROT') && (m = /^motor_([A-F])\.angle$/.exec(callD(l.l) || '')))
      return B('motor_position', {PORT:m[1], UNIT:isNum(r, 3600) ? 'cm' : 'in'});
    if (op === '/' && (isNum(r, 10) || isNum(r, 6)) && (m = /^motor_([A-F])\.speed$/.exec(ld))) return B('motor_speed', {PORT:m[1], UNIT:isNum(r, 10) ? '%' : 'rpm'});
    if (op === '/' && isNum(r, RAD) && (ld === 'hub.imu.heading' || (l.t === 'idx' && callD(l.o) === 'hub.imu.tilt'))) {
      const blk = exprBlock(l, c); blk.fields.UNIT = 'radians'; return blk;
    }
    if (op === '/' && isNum(r, 1000) && callD(l) === 'timer.time') return B('sensor_timer');
    if (op === '==' && (m = /^sensor_([A-F])\.color$/.exec(callD(l) || '')) && attrOf(r, 'Color')) return B('sensor_is_color', {PORT:m[1], COLOR:attrOf(r, 'Color')});
    if (op === '==' && callD(l) === 'hub.imu.up' && attrOf(r, 'Side')) return B('pb_is_up', {SIDE:attrOf(r, 'Side')});
    if (op === 'in' || op === 'not in') {
      let blk = null;
      const rd = callD(r);
      if (rd === 'hub.buttons.pressed' && attrOf(l, 'Button')) blk = B('hub_button', {BTN:attrOf(l, 'Button')});
      else if (rd === 'xbox.buttons.pressed' && attrOf(l, 'Button')) blk = B('xbox_button', {BTN:attrOf(l, 'Button')});
      else if (r.t === 'name') { c.lists.add(r.v); blk = B('list_contains', {LIST:{name:r.v, type:'List'}}, {ITEM:exprBlock(l, c)}); }
      if (!blk) return fail(c);
      return op === 'not in' ? B('logic_negate', null, {BOOL:blk}) : blk;
    }
    const AR = {'+':'ADD', '-':'MINUS', '*':'MULTIPLY', '/':'DIVIDE', '**':'POWER'};
    if (AR[op]) return B('math_arithmetic', {OP:AR[op]}, {A:exprBlock(l, c), B:exprBlock(r, c)});
    if (op === '%') return B('math_modulo', null, {DIVIDEND:exprBlock(l, c), DIVISOR:exprBlock(r, c)});
    const CM = {'==':'EQ', '!=':'NEQ', '<':'LT', '<=':'LTE', '>':'GT', '>=':'GTE'};
    if (CM[op]) return B('logic_compare', {OP:CM[op]}, {A:exprBlock(l, c), B:exprBlock(r, c)});
    if (op === 'and' || op === 'or') return B('logic_operation', {OP:op.toUpperCase()}, {A:exprBlock(l, c), B:exprBlock(r, c)});
    return fail(c);
  }
  function callExpr(a, c) {
    const d = dotted(a.f) || '', ar = a.args; let m;
    if ((m = /^motor_([A-F])\.(angle|speed|stalled|load)$/.exec(d)))
      return B({angle:'motor_position', speed:'motor_speed', stalled:'motor_stalled', load:'motor_load'}[m[2]], {PORT:m[1]});
    if ((m = /^sensor_([A-F])\.distance$/.exec(d))) return B('sensor_distance', {PORT:m[1], UNIT:'mm'});
    if ((m = /^sensor_([A-F])\.(reflection|force|pressed|color)$/.exec(d)))
      return B({reflection:'sensor_reflect', force:'sensor_force', pressed:'sensor_pressed', color:'sensor_color'}[m[2]], {PORT:m[1]});
    if (d === 'hub.battery.voltage') return B('pb_battery');
    if (d === 'hub.imu.stationary') return B('pb_stationary');
    if (d === 'hub.imu.heading') return B('hub_angle', {AXIS:'YAW'});
    if (d === 'hub.imu.acceleration' && ar[0] && attrOf(ar[0], 'Axis')) return B('pb_accel', {AXIS:attrOf(ar[0], 'Axis')});
    if (d === 'hub.imu.angular_velocity' && ar[0] && attrOf(ar[0], 'Axis')) return B('pb_angvel', {AXIS:attrOf(ar[0], 'Axis')});
    if (d === 'xbox.dpad') return B('xbox_dpad');
    if ((d === 'random.randint' || d === 'randint') && ar.length === 2) return B('math_random_int', null, {FROM:exprBlock(ar[0], c), TO:exprBlock(ar[1], c)});
    if (d === 'len' && ar.length === 1 && ar[0].t === 'name') { c.lists.add(ar[0].v); return B('list_length', {LIST:{name:ar[0].v, type:'List'}}); }
    if (d === 'round' && ar.length === 1) return B('math_round', {OP:'ROUND'}, {NUM:exprBlock(ar[0], c)});
    if (d === 'abs' && ar.length === 1) return B('math_single', {OP:'ABS'}, {NUM:exprBlock(ar[0], c)});
    if (['int', 'str', 'float'].includes(d) && ar.length === 1) return exprBlock(ar[0], c);
    return fail(c);
  }
  function idxExpr(a, c) {
    const o = a.o, i = a.i;
    if (i.t === 'num' && o.t === 'call') {
      const d = callD(o);
      if (d === 'hub.imu.tilt' && (i.v === 0 || i.v === 1)) return B('hub_angle', {AXIS:i.v === 0 ? 'PITCH' : 'ROLL'});
      if ((d === 'xbox.joystick_left' || d === 'xbox.joystick_right') && (i.v === 0 || i.v === 1))
        return B('xbox_joystick', {SIDE:d.endsWith('left') ? 'left' : 'right', AXIS:String(i.v)});
      if (d === 'xbox.triggers' && (i.v === 0 || i.v === 1)) return B('xbox_trigger', {SIDE:String(i.v)});
    }
    if (o.t === 'name' && i.t !== 'slice') { c.lists.add(o.v); return B('list_item', {LIST:{name:o.v, type:'List'}}, {IDX:exprBlock(userIndex(i), c)}); }
    return fail(c);
  }

  // ---------------- statements -> blocks ----------------
  function speedPre(P, a, c) {
    if (isName(a, 'speed_' + P)) return [];
    return [B('motor_set_speed', {PORT:P}, {SPD:exprBlock(scaleDown(a, 10), c)})];
  }
  // Motor degrees as generator.js writes them -> {neg, unit, v}
  function angleFrom(a) {
    const top = splitSign(a); let neg = top.neg, e = top.e, unit = 'degrees', v = e;
    if (isBin(e, '/') && isName(e.r, 'MM_PER_ROT') && isBin(e.l, '*') && (isNum(e.l.r, 3600) || isNum(e.l.r, 9144))) { unit = isNum(e.l.r, 3600) ? 'cm' : 'in'; v = e.l.l; }
    else if (isBin(e, '*') && isNum(e.r, 360)) { unit = 'rotations'; v = e.l; }
    else if (isBin(e, '*') && isNum(e.r, RAD)) { unit = 'radians'; v = e.l; }
    if (v !== e) { const s = splitSign(v); if (s.neg) { neg = !neg; v = s.e; } }
    return {neg, unit, v};
  }
  const signed = (r) => !r.neg ? r.v : r.v.t === 'num' ? numNode(-r.v.v) : {t:'un', op:'-', e:r.v};
  const secondsFrom = (a) => (a.t === 'bin' && a.op === '*' && isNum(a.r, 1000)) ? a.l : scaleDown(a, 1000);
  function moveBlock(dir, ast, c) {
    const turn = dir === 'L' || dir === 'R';
    let unit, val;
    const e = ast;
    if (e.t === 'bin' && e.op === '*' && isName(e.r, 'MM_PER_ROT')) {
      if (isBin(e.l, '/') && isNum(e.l.r, 360)) { unit = 'degrees'; val = e.l.l; }
      else if (isBin(e.l, '/') && isNum(e.l.r, 6.28319)) { unit = 'radians'; val = e.l.l; }
      else { unit = 'rotations'; val = e.l; }
    } else if (e.t === 'bin' && e.op === '*' && isNum(e.r, 10)) { unit = 'cm'; val = e.l; }
    else if (e.t === 'bin' && e.op === '*' && isNum(e.r, 25.4)) { unit = 'in'; val = e.l; }
    else if (e.t === 'num') { unit = 'cm'; val = numNode(e.v / 10); }
    else { unit = 'cm'; val = binNode('/', e, numNode(10)); }
    return B('move_for', {DIR:dir, UNIT:unit}, {VAL:exprBlock(val, c)});
  }

  function callStmt(a, c) {
    const d = dotted(a.f) || '', ar = a.args, kw = a.kw; let m;
    if ((m = /^motor_([A-F])\.(\w+)$/.exec(d))) {
      const P = m[1];
      switch (m[2]) {
        case 'run_angle': { const r = angleFrom(ar[1]); return [...speedPre(P, ar[0], c), B('motor_run_for', {PORT:P, DIR:r.neg ? 'CCW' : 'CW', UNIT:r.unit}, {ROT:exprBlock(r.v, c)})]; }
        case 'run_target': { const r = angleFrom(ar[1]); return [...speedPre(P, ar[0], c), B('motor_go_to', {PORT:P, PATH:'SHORT', UNIT:r.unit}, {POS:exprBlock(signed(r), c)})]; }
        case 'run': { const s = splitSign(ar[0]); return [...speedPre(P, s.e, c), B('motor_start', {PORT:P, DIR:s.neg ? 'CCW' : 'CW'})]; }
        case 'stop': return [B('motor_stop', {PORT:P})];
        case 'brake': return [B('motor_stop', {PORT:P, STOP:'BRAKE'})];
        case 'hold': return [B('motor_hold', {PORT:P})];
        case 'dc': return [B('motor_dc', {PORT:P}, {POW:exprBlock(ar[0], c)})];
        case 'run_time': {
          const s = splitSign(ar[0]);
          if (isName(s.e, 'speed_' + P)) return [B('motor_run_for', {PORT:P, DIR:s.neg ? 'CCW' : 'CW', UNIT:'seconds'}, {ROT:exprBlock(secondsFrom(ar[1]), c)})];
          return [B('motor_run_time', {PORT:P}, {SPD:exprBlock(scaleDown(ar[0], 10), c), SEC:exprBlock(secondsFrom(ar[1]), c)})];
        }
        case 'reset_angle': { const r = angleFrom(ar[0]); return [B('motor_reset', {PORT:P, UNIT:r.unit}, {ANG:exprBlock(signed(r), c)})]; }
        case 'run_until_stalled': return [...speedPre(P, ar[0], c), B('motor_run_stalled', {PORT:P})];
      }
    }
    switch (d) {
      case '__path_plan__': { const p = ar[0] && plans[ar[0].v]; if (p) return [B('path_plan', {PLAN:JSON.stringify(p)})]; break; }
      case 'path_start':
        if (ar.length === 3 && ar.every(a => isNum(a))) return [B('path_start', {X:ar[0].v, Y:ar[1].v, H:ar[2].v})];
        break;
      case 'drive_to':
        if (isNum(ar[0]) && isNum(ar[1]))
          return [B('path_drive', {PATH:JSON.stringify({pts:[[ar[0].v, ar[1].v]], rev:!!(ar[2] && ar[2].t === 'bool' && ar[2].v)})})];
        break;
      case 'drive.straight': { const s = splitSign(ar[0]); return [moveBlock(s.neg ? 'B' : 'F', s.e, c)]; }
      case 'drive.turn': {
        const s = splitSign(ar[0]); const e = s.e;
        if (e.t === 'bin' && e.op === '*' && isNum(e.r, 360)) return [B('move_for', {DIR:s.neg ? 'L' : 'R', UNIT:'rotations'}, {VAL:exprBlock(e.l, c)})];
        if (isBin(e, '*') && isNum(e.r, RAD)) return [B('move_for', {DIR:s.neg ? 'L' : 'R', UNIT:'radians'}, {VAL:exprBlock(e.l, c)})];
        if (isBin(e, '/') && isNum(e.r, TURN_MM) && isBin(e.l, '*') && (isNum(e.l.r, 3600) || isNum(e.l.r, 9144)))
          return [B('move_for', {DIR:s.neg ? 'L' : 'R', UNIT:isNum(e.l.r, 3600) ? 'cm' : 'in'}, {VAL:exprBlock(e.l.l, c)})];
        return [B('move_for', {DIR:s.neg ? 'L' : 'R', UNIT:'degrees'}, {VAL:exprBlock(e, c)})];
      }
      case 'drive.drive': {
        const [x, y] = ar;
        if (isName(x, 'drive_speed') && isNum(y, 0)) return [B('move_start', {DIR:'F'})];
        if (x.t === 'un' && isName(x.e, 'drive_speed') && isNum(y, 0)) return [B('move_start', {DIR:'B'})];
        if (isNum(x, 0) && isName(y, 'drive_speed')) return [B('move_start', {DIR:'R'})];
        if (isNum(x, 0) && y.t === 'un' && isName(y.e, 'drive_speed')) return [B('move_start', {DIR:'L'})];
        if (isName(x, 'drive_speed') && y.t === 'bin' && y.op === '*' && isNum(y.r, 2)) return [B('move_steer_start', null, {STEER:exprBlock(y.l, c)})];
        if (x.t === 'num' && isNum(y, 0)) { const s = splitSign(x); return [B('move_set_speed', null, {SPD:N(Math.abs(s.e.v) / 8)}), B('move_start', {DIR:s.neg ? 'B' : 'F'})]; }
        return fail(c);
      }
      case 'drive.stop': return [B('move_stop')];
      case 'drive.settings': return [];
      case 'drive.use_gyro':
        if (ar[0] && ar[0].t === 'bool') return [B('move_use_gyro', {ON:ar[0].v ? 'ON' : 'OFF'})];
        return fail(c);
      case 'hub.display.icon': { const i = attrOf(ar[0], 'Icon'); if (i) return [B('light_icon', {ICON:i})]; return fail(c); }
      case 'hub.display.text': return [B('light_write', null, {TEXT:exprBlock(stripCast(ar[0]), c)})];
      case 'hub.display.off': return [B('light_off')];
      case 'hub.display.number': return [B('light_number', null, {N:exprBlock(ar[0], c)})];
      case 'hub.display.pixel': {
        const pre = ar[2] && ar[2].t === 'num' ? [B('light_brightness', null, {B:N(ar[2].v)})] : [];
        return [...pre, B('light_pixel', null, {X:exprBlock(userIndex(ar[1]), c), Y:exprBlock(userIndex(ar[0]), c)})];
      }
      case 'hub.display.orientation': { const s = kw.up && attrOf(kw.up, 'Side'); if (s && ['TOP','RIGHT','BOTTOM','LEFT'].includes(s)) return [B('light_orient', {SIDE:s})]; return fail(c); }
      case 'hub.light.on': { const col = attrOf(ar[0], 'Color'); if (col) return [B('light_hub', {COLOR:col})]; return fail(c); }
      case 'hub.light.off': return [B('light_hub_off')];
      case 'hub.light.blink': {
        const col = attrOf(ar[0], 'Color'), l = ar[1];
        if (col && l && l.t === 'list' && l.items.length === 2) return [B('light_blink', {COLOR:col}, {ON:exprBlock(l.items[0], c), OFF:exprBlock(l.items[1], c)})];
        return fail(c);
      }
      case 'hub.light.animate': {
        const l = ar[0];
        if (l && l.t === 'list') {
          const cols = l.items.map(x => attrOf(x, 'Color') || 'NONE'); while (cols.length < 3) cols.push('NONE');
          return [B('light_animate', {C1:cols[0], C2:cols[1], C3:cols[2]}, {INT:exprBlock(ar[1], c)})];
        }
        return fail(c);
      }
      case 'hub.speaker.beep': {
        const f = ar[0] || numNode(500), sec = ar[1] ? secondsFrom(ar[1]) : numNode(0.1);
        if (f.t === 'num' && typeof NOTES !== 'undefined') {
          const hit = NOTES.find(n => n[1] === f.v.toFixed(2));
          if (hit) return [B('sound_note', {NOTE:hit[1]}, {SEC:exprBlock(sec, c)})];
        }
        return [B('sound_beep', null, {FREQ:exprBlock(f, c), SEC:exprBlock(sec, c)})];
      }
      case 'hub.speaker.volume': return [B('sound_volume', null, {VOL:exprBlock(ar[0], c)})];
      case 'hub.speaker.play_notes': {
        let s = ar[0], text = null;
        if (s && s.t === 'list' && s.items.every(x => x.t === 'str')) text = s.items.map(x => x.v).join(' ');
        else if (s && s.t === 'call' && s.f.t === 'attr' && s.f.n === 'split' && s.f.o.t === 'str') text = s.f.o.v;
        if (text === null) return fail(c);
        return [B('sound_notes', {NOTES:text}, {TEMPO:exprBlock(ar[1] || numNode(120), c)})];
      }
      case 'hub.system.set_stop_button': {
        const x = ar[0]; let v = null;
        if (x.t === 'none') v = 'NONE';
        else if (x.t === 'tuple' && x.items.length === 2) v = 'COMBO';
        else if (attrOf(x, 'Button') && ['CENTER','BLUETOOTH','LEFT','RIGHT'].includes(attrOf(x, 'Button'))) v = attrOf(x, 'Button');
        if (!v) return fail(c);
        return [B('pb_stop_button', {BTN:v})];
      }
      case 'hub.system.shutdown': return [B('pb_shutdown')];
      case 'hub.imu.reset_heading': {
        const x = ar[0], rad = isBin(x, '*') && isNum(x.r, RAD);
        return [B('pb_reset_heading', {UNIT:rad ? 'radians' : 'degrees'}, {ANG:exprBlock(rad ? x.l : x, c)})];
      }
      case 'timer.reset': return [B('sensor_reset_timer')];
      case 'xbox.rumble': return [B('xbox_rumble', null, {POW:exprBlock(ar[0] || numNode(100), c), MS:exprBlock(ar[1] || numNode(200), c)})];
      case 'print': return [B('pb_print', null, {TEXT:exprBlock(ar[0] || T(''), c)})];
      case 'wait': {
        const x = ar[0];
        if (x.t === 'bin' && x.op === '*' && isNum(x.r, 1000)) return [B('ctl_wait', null, {SEC:exprBlock(x.l, c)})];
        if (x.t === 'num') return [B('ctl_wait', null, {SEC:N(x.v / 1000)})];
        return [B('pb_wait_ms', null, {MS:exprBlock(x, c)})];
      }
    }
    if ((m = /^(\w+)\.(append|insert|clear)$/.exec(d)) && a.f.t === 'attr' && a.f.o.t === 'name') {
      const L = a.f.o.v; c.lists.add(L); const lf = {LIST:{name:L, type:'List'}};
      if (m[2] === 'append') return [B('list_add', lf, {ITEM:exprBlock(ar[0], c)})];
      if (m[2] === 'insert') return [B('list_insert', lf, {IDX:exprBlock(userIndex(ar[0]), c), ITEM:exprBlock(ar[1], c)})];
      return [B('list_delete_all', lf)];
    }
    if (a.f.t === 'name' && c.procs.has(a.f.v)) {
      const params = c.procs.get(a.f.v), inputs = {};
      ar.forEach((x, i) => { inputs['ARG' + i] = exprBlock(x, c); });
      return [B('procedures_callnoreturn', null, inputs, {extraState:{name:a.f.v, params}})];
    }
    return fail(c);
  }

  function assignStmt(target, value, c) {
    if (target.t === 'name') {
      const n = target.v; let m;
      if (n === 'drive_speed') return [B('move_set_speed', null, {SPD:exprBlock(value.t === 'bin' && value.op === '*' && isNum(value.r, 8) ? value.l : scaleDown(value, 8), c)})];
      if (n === 'pixel_brightness') return [B('light_brightness', null, {B:exprBlock(value, c)})];
      if (n === 'MM_PER_ROT' && isBin(value, '*') && isNum(value.r, 25.4)) return [B('move_set_cm', {UNIT:'in'}, {CM:exprBlock(value.l, c)})];
      if (n === 'MM_PER_ROT') return [B('move_set_cm', null, {CM:exprBlock(value.t === 'bin' && value.op === '*' && isNum(value.r, 10) ? value.l : scaleDown(value, 10), c)})];
      if ((m = /^speed_([A-F])$/.exec(n))) return [B('motor_set_speed', {PORT:m[1]}, {SPD:exprBlock(scaleDown(value, 10), c)})];
      if (n === 'xbox' && value.t === 'call' && dotted(value.f) === 'XboxController') return [B('xbox_connect')];
      if (value.t === 'list' && !value.items.length) { c.lists.add(n); return [B('list_delete_all', {LIST:{name:n, type:'List'}})]; }
      if (value.t === 'bin' && value.op === '+' && value.l.t === 'ifexp' && isName(value.l.body, n))
        return [B('math_change', {VAR:{name:n, type:''}}, {DELTA:exprBlock(value.r, c)})];
      if (value.t === 'none') fail(c, 'x = None');
      return [B('variables_set', {VAR:{name:n, type:c.lists.has(n) ? 'List' : ''}}, {VALUE:exprBlock(value, c)})];
    }
    if (target.t === 'idx' && target.o.t === 'name' && target.i.t !== 'slice') {
      c.lists.add(target.o.v);
      return [B('list_replace', {LIST:{name:target.o.v, type:'List'}}, {IDX:exprBlock(userIndex(target.i), c), ITEM:exprBlock(value, c)})];
    }
    return fail(c);
  }

  function simpleStmt(node, c, snippet) {
    const toks = node.toks, line = node.line;
    c.line = line; c.text = toks.map(t => t.t === 'str' ? JSON.stringify(t.v) : String(t.v)).join(' ');
    const f = toks[0];
    if (f.t === 'name') {
      switch (f.v) {
        case 'pass': case 'global': case 'import': case 'from': return {stmts:[]};
        case 'break': return {stmts:[B('controls_flow_statements', {FLOW:'BREAK'})]};
        case 'continue': return {stmts:[B('controls_flow_statements', {FLOW:'CONTINUE'})]};
        case 'raise': if (toks[1] && toks[1].v === 'SystemExit') return {stmts:[B('ctl_stop')]}; return fail(c);
        case 'return': return fail(c, 'return (use "My Blocks" without a return value)');
        case 'del': {
          const e = parseExpr(toks.slice(1), line);
          if (e.t === 'idx' && e.o.t === 'name') {
            c.lists.add(e.o.v); const lf = {LIST:{name:e.o.v, type:'List'}};
            if (e.i.t === 'slice') return {stmts:[B('list_delete_all', lf)]};
            return {stmts:[B('list_delete', lf, {IDX:exprBlock(userIndex(e.i), c)})]};
          }
          return fail(c);
        }
      }
    }
    let depth = 0, eq = -1, aug = null;
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.t !== 'op') continue;
      if (t.v === '(' || t.v === '[') depth++;
      else if (t.v === ')' || t.v === ']') depth--;
      else if (depth === 0 && t.v === '=') { eq = i; break; }
      else if (depth === 0 && '+-*/'.includes(t.v) && toks[i + 1] && toks[i + 1].t === 'op' && toks[i + 1].v === '=') { aug = {i, op:t.v}; break; }
    }
    if (aug) {
      const target = parseExpr(toks.slice(0, aug.i), line), v = parseExpr(toks.slice(aug.i + 2), line);
      if (target.t === 'name' && (aug.op === '+' || aug.op === '-'))
        return {stmts:[B('math_change', {VAR:{name:target.v, type:''}}, {DELTA:exprBlock(aug.op === '-' ? {t:'un', op:'-', e:v} : v, c)})]};
      return fail(c);
    }
    if (eq > 0) return {stmts:assignStmt(parseExpr(toks.slice(0, eq), line), parseExpr(toks.slice(eq + 1), line), c)};
    const e = parseExpr(toks, line);
    if (e.t === 'call') {
      try { return {stmts:callStmt(e, c)}; }
      catch (err) { if (!(err instanceof PyErr)) throw err; try { return {reporter:exprBlock(e, c)}; } catch (e2) { throw err; } }
    }
    return {reporter:exprBlock(e, c)};
  }

  const countBlocks = (o) => {
    let n = 0;
    (function walk(x) {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === 'object') {
        if (typeof x.type === 'string' && x.type && !('name' in x && Object.keys(x).length <= 2)) n++;
        Object.keys(x).forEach(k => walk(x[k]));
      }
    })(o);
    return n;
  };

  // header lines written by this app's generator (hardware setup)
  function headerLine(node, c) {
    const t = node.toks;
    if (t[0].t === 'name' && (t[0].v === 'from' || t[0].v === 'import')) return [];
    let m;
    const src = t.map(x => x.v).join(' ');
    if (/^hub = PrimeHub \( \)$/.test(src)) return [];
    if (/^motor_[A-F] = Motor \(/.test(src)) return [];
    if (/^sensor_[A-F] = (ColorSensor|UltrasonicSensor|ForceSensor) \(/.test(src)) return [];
    if (/^timer = StopWatch \( \)$/.test(src)) return [];
    if (/^xbox = XboxController \( \)$/.test(src)) return [];
    if (/^drive \. settings \(/.test(src)) return [];
    if (/^\w+ = (None|\[ \])$/.test(src)) return [];
    if ((m = /^speed_([A-F]) = ([\d.]+)$/.exec(src))) return Number(m[2]) === 750 ? [] : [B('motor_set_speed', {PORT:m[1]}, {SPD:N(Number(m[2]) / 10)})];
    if ((m = /^drive_speed = ([\d.]+)$/.exec(src))) return Number(m[1]) === 400 ? [] : [B('move_set_speed', null, {SPD:N(Number(m[1]) / 8)})];
    if ((m = /^pixel_brightness = ([\d.]+)$/.exec(src))) return Number(m[1]) === 100 ? [] : [B('light_brightness', null, {B:N(Number(m[1]))})];
    if (/^MM_PER_ROT = [\d.]+$/.test(src)) return [];
    if (/^drive = DriveBase \(/.test(src)) {
      const pre = [];
      const e = parseExpr(t.slice(2), node.line);
      const L = e.args[0] && e.args[0].t === 'name' && /^motor_([A-F])$/.exec(e.args[0].v), R = e.args[1] && e.args[1].t === 'name' && /^motor_([A-F])$/.exec(e.args[1].v);
      if (L && R && (L[1] !== 'A' || R[1] !== 'B')) pre.push(B('move_set_motors', {LEFT:L[1], RIGHT:R[1]}));
      const dia = (e.kw.wheel_diameter && e.kw.wheel_diameter.t === 'num') ? e.kw.wheel_diameter.v : (e.args[2] && e.args[2].t === 'num' ? e.args[2].v : null);
      if (dia && Math.abs(dia * Math.PI / 10 - 17.5) > 0.05) pre.push(B('move_set_cm', null, {CM:N(Math.round(dia * Math.PI) / 10)}));
      return pre;
    }
    return null;
  }

  // ---------------- compound statements ----------------
  function compileNodes(nodes, c, st) {
    const out = [];
    nodes.forEach(n => {
      if (n.k === 'simple') {
        if (st && st.zone) { const h = headerLine(n, c); if (h) { st.pre.push(...h); return; } st.zone = false; }
        else { const f = n.toks[0]; if (f.t === 'name' && (f.v === 'import' || f.v === 'from')) return; }
        const r = simpleStmt(n, c);
        if (r.reporter) throw new PyErr('This is a value, not a statement. Put it inside a block.', n.line);
        out.push(...r.stmts);
      } else {
        if (st) st.zone = false;
        out.push(compileCompound(n, c));
      }
    });
    return out;
  }
  const exprOf = (toks, line, c) => { c.line = line; c.text = toks.map(t => String(t.v)).join(' '); return parseExpr(toks, line); };

  function compileCompound(n, c) {
    const bodyBlocks = (nodes) => chain(compileNodes(nodes, c, null));
    if (n.k === 'if') {
      const inputs = {}, extra = {extraState:{}};
      n.branches.forEach((br, i) => {
        inputs['IF' + i] = exprBlock(exprOf(br.cond, n.line, c), c);
        const b = bodyBlocks(br.body); if (b) inputs['DO' + i] = b;
      });
      if (n.branches.length > 1) extra.extraState.elseIfCount = n.branches.length - 1;
      if (n.els) { extra.extraState.hasElse = true; const b = bodyBlocks(n.els); if (b) inputs.ELSE = b; }
      return B('controls_if', null, inputs, Object.keys(extra.extraState).length ? extra : null);
    }
    if (n.k === 'while') {
      const cond = exprOf(n.head, n.line, c), only = n.body.length === 1 && n.body[0].k === 'simple' ? n.body[0].toks : null;
      const isWait10 = only && only.length === 4 && only[0].v === 'wait' && only[2].v === 10;
      if (isWait10 && cond.t === 'bin' && cond.op === 'not in' && callD(cond.r) === 'hub.buttons.pressed' && attrOf(cond.l, 'Button'))
        return B('wait_button', {BTN:attrOf(cond.l, 'Button')});
      if (isWait10 && cond.t === 'un' && cond.op === 'not') return B('ctl_wait_until', null, {COND:exprBlock(cond.e, c)});
      const inputs = {BOOL:exprBlock(cond, c)}; const b = bodyBlocks(n.body); if (b) inputs.DO = b;
      return B('controls_whileUntil', {MODE:'WHILE'}, inputs);
    }
    if (n.k === 'for') {
      const h = n.head, inIdx = h.findIndex(t => t.t === 'name' && t.v === 'in');
      if (inIdx !== 1) throw new PyErr('Only "for x in range(n):" loops can become blocks', n.line);
      const e = exprOf(h.slice(2), n.line, c);
      if (!(e.t === 'call' && dotted(e.f) === 'range' && e.args.length === 1)) throw new PyErr('Only "for x in range(n):" loops can become blocks', n.line);
      const inputs = {TIMES:exprBlock(stripCast(e.args[0]), c)}; const b = bodyBlocks(n.body); if (b) inputs.DO = b;
      return B('controls_repeat_ext', null, inputs);
    }
    throw new PyErr('This kind of statement is not supported', n.line);
  }

  function compileDef(n, c) {
    const h = n.head;                                   // name ( a , b )
    const name = h[0].v, params = c.procs.get(name) || [];
    const b = chain(compileNodes(n.body, c, null));
    const extra = {extraState:{params:params.map(p => ({name:p, id:uid()}))}};
    return B('procedures_defnoreturn', {NAME:name}, b ? {STACK:b} : null, extra);
  }

  function prepass(text, c) {
    let m; const re = /^\s*def\s+(\w+)\s*\(([^)]*)\)\s*:/gm;
    while ((m = re.exec(text))) c.procs.set(m[1], m[2].split(',').map(s => s.trim()).filter(Boolean));
    [/\b([A-Za-z_]\w*)\s*=\s*\[\s*\]/g, /\b([A-Za-z_]\w*)\.(?:append|insert)\(/g, /\bdel\s+([A-Za-z_]\w*)\[/g, /\blen\(\s*([A-Za-z_]\w*)\s*\)/g, /\b([A-Za-z_]\w*)\[\s*int\(/g]
      .forEach(rx => { while ((m = rx.exec(text))) c.lists.add(m[1]); });
  }

  const wrap = (fn) => { try { return fn(); } catch (e) { if (e instanceof PyErr) return {ok:false, error:e.message, line:e.line}; throw e; } };
  // Path plotter code (see path.js): the header region is blanked out, each "path plan" region becomes
  // __path_plan__(n), which callStmt turns back into the block. Line numbers stay the same.
  let plans = [];
  function stripPlans(text) {
    const L = text.split('\n'), blank = (a, b) => { for (let m = a; m <= b && m < L.length; m++) L[m] = ''; };
    let head = {planner:'', header:''};
    plans = [];
    for (let i = 0; i < L.length; i++) {
      const t = L[i].trim();
      if (t === MATH_BEGIN || t === PA_BEGIN) {   // math formula helpers, path action runtime: generated, skip them
        const end = t === MATH_BEGIN ? MATH_END : PA_END;
        let j = i; while (j < L.length && L[j].trim() !== end) j++;
        blank(i, j); i = j;
      } else if (t === PLAN_BEGIN) {
        let j = i; while (j < L.length && L[j].trim() !== PLAN_END) j++;
        const s = L.slice(i + 1, j);
        let k = s.findIndex(l => l.trim() === PLAN_SETUP); if (k < 0) k = s.length;
        head = {planner:s.slice(0, k).join('\n'), header:s.slice(k + 1).join('\n')};
        blank(i, j); i = j;
      } else if (t.startsWith(PLAN_OPEN)) {
        const ind = L[i].match(/^\s*/)[0];
        let j = i; while (j < L.length && L[j].trim() !== PLAN_CLOSE) j++;
        let state = null;
        try { state = JSON.parse(t.slice(PLAN_OPEN.length, t.lastIndexOf(' ----'))); } catch (e) {}
        plans.push({state, body:L.slice(i + 1, j).map(l => l.startsWith(ind) ? l.slice(ind.length) : l).join('\n').trim()});
        blank(i, j); L[i] = ind + '__path_plan__(' + (plans.length - 1) + ')'; i = j;
      }
    }
    plans.forEach(p => Object.assign(p, head));
    return L.join('\n');
  }

  // Whole program -> workspace state
  function fromProgram(text) {
    text = stripPlans(text);
    return wrap(() => {
      const c = {lists:new Set(), procs:new Map(), line:0, text:'', mathVars:new Set()};
      const tree = buildTree(text); prepass(text, c);
      const st = {zone:true, pre:[]}, stack = [], defs = [];
      tree.forEach(n => {
        if (n.k === 'def') {
          const h = n.head; if (!h.length || h[0].t !== 'name') throw new PyErr('Bad function definition', n.line);
          st.zone = st.zone; defs.push(compileDef(n, c));
        } else stack.push(...compileNodes([n], c, st));
      });
      const hat = B('program_start', null, null, {x:60, y:100});
      const main = chain([...st.pre, ...stack]);
      if (main) hat.next = {block:main};
      const top = [hat];
      defs.forEach((d, i) => { d.x = 60; d.y = 360 + i * 200; top.push(d); });
      const state = {blocks:{languageVersion:0, blocks:top}};
      // Variables only named inside math formulas still have to exist
      if (c.mathVars.size) state.variables = [...c.mathVars].map(n => ({name:n, id:uid(), type:c.lists.has(n) ? 'List' : ''}));
      return {ok:true, state, count:countBlocks(top) - 1};
    });
  }

  // Small piece of Python -> a stack of blocks (or one reporter / procedure definition)
  function snippet(text) {
    text = stripPlans(text);
    return wrap(() => {
      const c = {lists:new Set(), procs:new Map(), line:0, text:'', mathVars:new Set()};
      const tree = buildTree(text); prepass(text, c);
      const stack = [], defs = []; let reporter = null;
      tree.forEach(n => {
        if (n.k === 'def') defs.push(compileDef(n, c));
        else if (n.k === 'simple') {
          const r = simpleStmt(n, c);
          if (r.reporter) { if (tree.length !== 1) throw new PyErr('A value must be typed on its own', n.line); reporter = r.reporter; }
          else stack.push(...r.stmts);
        } else stack.push(...compileNodes([n], c, null));
      });
      if (!stack.length && !defs.length && !reporter) return {ok:false, error:'Nothing to add yet', line:1, empty:true};
      const top = chain(stack);
      return {ok:true, stack:top, defs, reporter, count:countBlocks([top, defs, reporter])};
    });
  }

  return {fromProgram, snippet, parseExpr, tokenize};
})();
