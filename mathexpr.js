/* "math formula" block. Click it to open the formula editor (buttons, suggestions while typing, a pretty preview,
   plain-word errors). Variables are used by name; any other name becomes a slot on the block for sensor, motor or
   variable blocks. The whole Python math library is available: functions the hub's umath has are called as
   math.name (the import becomes "import umath as math"), the others get small helpers math_name in the header,
   added only when used. Templates and a "try it" calculator are switched on in Settings. */
const MATH_BEGIN = '# ---- math helpers (added automatically by the math formula block) ----';
const MATH_END = '# ---- end of math helpers ----';

const MathExpr = (() => {
  // ---------- catalog: name | how to call it | what it does | group. * = less common (Settings: advanced) ----------
  const FN = {};
  [
    'round|round(x, digits)|Round to the nearest whole number, or to some decimal places|round',
    'floor|floor(x)|Round down|round', 'ceil|ceil(x)|Round up|round', 'trunc|trunc(x)|Drop the decimals|round',
    'int|int(x)|Whole-number part|round', 'abs|abs(x)|Size of a number without its sign (never negative)|round',
    'fabs*|fabs(x)|abs, always as a decimal|round', 'fmod*|fmod(x, y)|Remainder of x ÷ y (sign follows x)|round',
    'remainder*|remainder(x, y)|x minus the nearest multiple of y|round', 'copysign*|copysign(x, y)|x with the sign of y|round',
    'float*|float(x)|Turn into a decimal number|round',
    'sqrt|sqrt(x)|Square root|power', 'pow|pow(x, y)|x to the power y (same as x^y)|power', 'exp|exp(x)|e to the power x|power',
    'log|log(x, base)|Logarithm: natural, or to a base|power', 'log10|log10(x)|Logarithm base 10|power',
    'log2*|log2(x)|Logarithm base 2|power', 'cbrt*|cbrt(x)|Cube root|power', 'isqrt*|isqrt(n)|Whole-number square root|power',
    'exp2*|exp2(x)|2 to the power x|power', 'expm1*|expm1(x)|exp(x) − 1|power', 'log1p*|log1p(x)|log(1 + x)|power',
    'frexp*|frexp(x)|Split into [mantissa, exponent]|power', 'ldexp*|ldexp(m, e)|m × 2^e|power',
    'modf*|modf(x)|Split into [decimals, whole part]|power',
    'sin|sin(x)|Sine of an angle in radians|trig', 'cos|cos(x)|Cosine of an angle in radians|trig',
    'tan|tan(x)|Tangent of an angle in radians|trig', 'asin|asin(x)|Inverse sine, answer in radians|trig',
    'acos|acos(x)|Inverse cosine, answer in radians|trig', 'atan|atan(x)|Inverse tangent, answer in radians|trig',
    'atan2|atan2(y, x)|Angle from (0, 0) to the point (x, y), in radians|trig',
    'degrees|degrees(x)|Radians → degrees|trig', 'radians|radians(x)|Degrees → radians|trig',
    'hypot|hypot(x, y)|Length of the diagonal, √(x² + y²)|trig', 'dist*|dist(p, q)|Distance between points given as [x, y]|trig',
    'sinh*|sinh(x)|Hyperbolic sine|trig', 'cosh*|cosh(x)|Hyperbolic cosine|trig', 'tanh*|tanh(x)|Hyperbolic tangent|trig',
    'asinh*|asinh(x)|Inverse hyperbolic sine|trig', 'acosh*|acosh(x)|Inverse hyperbolic cosine|trig',
    'atanh*|atanh(x)|Inverse hyperbolic tangent|trig',
    'min|min(a, b)|Smallest value (any number of values, or a list)|compare',
    'max|max(a, b)|Largest value (any number of values, or a list)|compare', 'sum|sum(list)|Add up a list|compare',
    'isclose*|isclose(a, b)|True if a and b are nearly equal|compare', 'isfinite*|isfinite(x)|True if x is a normal number|compare',
    'isinf*|isinf(x)|True if x is infinite|compare', 'isnan*|isnan(x)|True if x is "not a number"|compare',
    'fsum*|fsum(list)|Add up a list of decimals|compare', 'prod*|prod(list)|Multiply a list together|compare',
    'sumprod*|sumprod(p, q)|Multiply two lists item by item and add up|compare',
    'factorial*|factorial(n)|n! = 1 × 2 × … × n|more', 'gcd*|gcd(a, b)|Greatest common divisor|more',
    'lcm*|lcm(a, b)|Least common multiple|more', 'comb*|comb(n, k)|Ways to choose k things from n|more',
    'perm*|perm(n, k)|Ordered ways to pick k things from n|more', 'erf*|erf(x)|Error function|more',
    'erfc*|erfc(x)|1 − erf(x)|more', 'gamma*|gamma(x)|Gamma function (factorial for decimals)|more',
    'lgamma*|lgamma(x)|log of abs(gamma(x))|more'
  ].forEach(s => { const [n, sig, desc, group] = s.split('|'); FN[n.replace('*', '')] = {name:n.replace('*', ''), sig, desc, group, adv:n.endsWith('*')}; });
  const CONSTS = {
    pi:{code:'math.pi', desc:'π ≈ 3.14159', group:'basic'}, e:{code:'math.e', desc:'e ≈ 2.71828', group:'basic'},
    tau:{code:'(2 * math.pi)', desc:'τ = 2π ≈ 6.28318', group:'more', adv:true}, inf:{code:'math.inf', desc:'Infinity', group:'more', adv:true},
    nan:{code:'math.nan', desc:'"Not a number"', group:'more', adv:true}
  };
  const NATIVE = new Set(('ceil floor trunc fmod fabs copysign exp pow sqrt cos sin tan acos asin atan atan2 degrees radians ' +
    'isfinite isinf isnan modf frexp ldexp').split(' '));
  const BUILTIN = new Set(['abs', 'round', 'min', 'max', 'int', 'float', 'sum']);
  const KEYWORDS = new Set(['and', 'or', 'not', 'if', 'else', 'in', 'is', 'True', 'False', 'None']);
  const UNSUPPORTED = new Set(['nextafter', 'ulp']);

  // ---------- helpers for functions the hub lacks ----------
  const DEPS = {lcm:['gcd'], erfc:['erf'], lgamma:['gamma']};
  const def = (head, body) => 'def math_' + head + ':\n' + body.map(l => '    ' + l).join('\n');
  const SHIMS = {
    log:def('log(x, base=None)', ['return math.log(x) if base is None else math.log(x) / math.log(base)']),
    log10:def('log10(x)', ['return math.log(x) / math.log(10)']),
    log2:def('log2(x)', ['return math.log(x) / math.log(2)']),
    log1p:def('log1p(x)', ['return math.log(1 + x)']),
    expm1:def('expm1(x)', ['return math.exp(x) - 1']),
    exp2:def('exp2(x)', ['return 2.0 ** x']),
    cbrt:def('cbrt(x)', ['return math.copysign(abs(x) ** (1 / 3), x)']),
    sinh:def('sinh(x)', ['return (math.exp(x) - math.exp(-x)) / 2']),
    cosh:def('cosh(x)', ['return (math.exp(x) + math.exp(-x)) / 2']),
    tanh:def('tanh(x)', ['if x > 20:', '    return 1.0', 'if x < -20:', '    return -1.0', 'e2 = math.exp(2 * x)', 'return (e2 - 1) / (e2 + 1)']),
    asinh:def('asinh(x)', ['return math.log(x + math.sqrt(x * x + 1))']),
    acosh:def('acosh(x)', ['return math.log(x + math.sqrt(x * x - 1))']),
    atanh:def('atanh(x)', ['return 0.5 * math.log((1 + x) / (1 - x))']),
    hypot:def('hypot(*a)', ['return math.sqrt(sum(v * v for v in a))']),
    dist:def('dist(p, q)', ['return math.sqrt(sum((a - b) ** 2 for a, b in zip(p, q)))']),
    remainder:def('remainder(x, y)', ['return x - y * round(x / y)']),
    factorial:def('factorial(n)', ['r = 1', 'for i in range(2, int(n) + 1):', '    r *= i', 'return r']),
    gcd:def('gcd(*a)', ['g = 0', 'for v in a:', '    v = abs(int(v))', '    while v:', '        g, v = v, g % v', 'return g']),
    lcm:def('lcm(*a)', ['r = 1', 'for v in a:', '    v = abs(int(v))', '    if v == 0:', '        return 0', '    r = r * v // math_gcd(r, v)', 'return r']),
    comb:def('comb(n, k)', ['n, k = int(n), int(k)', 'if k < 0 or k > n:', '    return 0', 'k = min(k, n - k)', 'r = 1',
      'for i in range(k):', '    r = r * (n - i) // (i + 1)', 'return r']),
    perm:def('perm(n, k=None)', ['n = int(n)', 'k = n if k is None else int(k)', 'if k < 0 or k > n:', '    return 0', 'r = 1',
      'for i in range(n - k + 1, n + 1):', '    r *= i', 'return r']),
    isqrt:def('isqrt(n)', ['r = int(math.sqrt(n))', 'while r * r > n:', '    r -= 1', 'while (r + 1) * (r + 1) <= n:', '    r += 1', 'return r']),
    isclose:def('isclose(a, b, rel_tol=1e-09, abs_tol=0.0)', ['return abs(a - b) <= max(rel_tol * max(abs(a), abs(b)), abs_tol)']),
    fsum:def('fsum(a)', ['return sum(a)']),
    prod:def('prod(a, start=1)', ['for v in a:', '    start *= v', 'return start']),
    sumprod:def('sumprod(p, q)', ['return sum(a * b for a, b in zip(p, q))']),
    erf:def('erf(x)', ['s = 1 if x >= 0 else -1', 'x = abs(x)', 't = 1 / (1 + 0.3275911 * x)',
      'y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * math.exp(-x * x)',
      'return s * y']),
    erfc:def('erfc(x)', ['return 1 - math_erf(x)']),
    gamma:def('gamma(x)', ['if x < 0.5:', '    return math.pi / (math.sin(math.pi * x) * math_gamma(1 - x))', 'x -= 1',
      'g = (0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,',
      '     12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7)',
      'a = g[0]', 't = x + 7.5', 'for i in range(1, 9):', '    a += g[i] / (x + i)',
      'return math.sqrt(2 * math.pi) * t ** (x + 0.5) * math.exp(-t) * a']),
    lgamma:def('lgamma(x)', ['return math.log(abs(math_gamma(x)))'])
  };
  G.addReservedWords('math,' + Object.keys(SHIMS).map(n => 'math_' + n).join(','));
  const addShim = (n, fns) => { fns.add(n); (DEPS[n] || []).forEach(d => addShim(d, fns)); };

  const TEMPLATES = [
    ['Distance between two points', 'sqrt((x2 - x1)^2 + (y2 - y1)^2)'],
    ['Angle to a point (degrees)', 'degrees(atan2(y2 - y1, x2 - x1))'],
    ['Degrees to radians', 'radians(angle)'], ['Radians to degrees', 'degrees(angle)'],
    ['Wheel rotations for a distance', 'distance / (pi * wheel_diameter)'],
    ['Distance from wheel rotations', 'rotations * pi * wheel_diameter'],
    ['Average of two values', '(a + b) / 2'], ['Keep between low and high', 'min(max(value, low), high)'],
    ['Map from one range to another', '(value - in_min) * (out_max - out_min) / (in_max - in_min) + out_min'],
    ['Percent', 'part / whole * 100'], ['Line follower steering (proportional)', 'kp * (target - reflection)'],
    ['Gear ratio: output speed', 'speed * driver_teeth / driven_teeth'], ['Wrap an angle to -180…180', '(angle + 180) % 360 - 180'],
    ['Circle area', 'pi * r^2', true], ['Arc length', 'radius * radians(angle)', true],
    ['Missing side of a right triangle', 'sqrt(c^2 - a^2)', true], ['Round to the nearest step', 'round(value / step) * step', true],
    ['Blend between two values', 'a + (b - a) * t', true], ['Sign (−1, 0 or 1)', '(x > 0) - (x < 0)', true],
    ['Combinations (n choose k)', 'comb(n, k)', true]
  ].map(([name, f, adv]) => ({name, f, adv:!!adv}));

  // ---------- reading the formula ----------
  // Also accepts the symbols on the buttons: × ÷ − π ² ³ ≤ ≥ ≠
  const normalize = (s) => String(s || '').replace(/×|·/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi')
    .replace(/τ/g, 'tau').replace(/²/g, '^2').replace(/³/g, '^3').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/≠/g, '!=');
  function tokenize(text) {
    const re = /\s*(?:(\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?)|([A-Za-z_]\w*)|(\*\*|\/\/|==|!=|<=|>=|[-+*\/%<>(),\[\]=.^])|(\S))/y;
    const toks = [];
    while (re.lastIndex < text.length) {
      const m = re.exec(text);
      if (!m) break;
      const v = m[1] || m[2] || m[3] || m[4], at = re.lastIndex - v.length;
      if (m[4]) return {err:'"' + m[4] + '" can\'t be used in a formula', at, len:1,
        hint:'Use numbers, names, + − × ÷ ^ ( ) [ ] , and comparisons like < > == !=.' + (m[4] === '√' ? ' For a square root use sqrt(x).' : '')};
      toks.push({t:m[1] ? 'num' : m[2] ? 'name' : 'op', v, at});
    }
    return {toks};
  }
  const lev = (a, b) => {
    const d = Array.from({length:a.length + 1}, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  };
  function closest(w) {
    let best = null, bd = 3;
    Object.keys(FN).forEach(n => { const d = lev(w.toLowerCase(), n); if (d < bd) { bd = d; best = n; } });
    return best;
  }
  function plainSyntax(m) {
    if (/ends too early|Missing expression/.test(m)) return {err:'The formula stops too early', hint:'Something is missing at the end, like a value after an operator.'};
    if (/Expected 'else'/.test(m)) return {err:'"if" without "else"', hint:'In a formula, "if" needs both answers: a if condition else b.'};
    if (/Expected '\)'|Expected '\]'/.test(m)) return {err:'A bracket is missing', hint:'Check that every ( has a ) and every [ has a ].'};
    const u = /Unexpected '(.*)'/.exec(m);
    if (u) return {err:'"' + u[1] + '" is out of place', hint:'Check for two operators in a row, or a missing × between two things.'};
    return {err:m, hint:''};
  }

  // ---------- structure checks: pinpoint the usual mistakes before Python sees the formula ----------
  const BINOPS = new Set(['+', '-', '*', '/', '//', '%', '**', '^', '<', '>', '<=', '>=', '==', '!=']);
  const WORDOPS = new Set(['and', 'or', 'not', 'if', 'else', 'in', 'is']);
  const VARIADIC = {min:[1, Infinity], max:[1, Infinity], hypot:[1, Infinity], gcd:[1, Infinity], lcm:[1, Infinity],
    perm:[1, 2], isclose:[2, 4], prod:[1, 2]};
  function argRange(fn) {
    if (VARIADIC[fn]) return VARIADIC[fn];
    const n = /\(([^)]*)\)/.exec(FN[fn].sig)[1].split(',').filter(s => s.trim()).length;
    return [n - (OPTIONAL[fn] || 0), n];
  }
  const inputsText = ([lo, hi]) => lo === hi ? lo + ' input' + (lo === 1 ? '' : 's') : hi === Infinity ? 'at least ' + lo + ' input' + (lo === 1 ? '' : 's') : lo + ' or ' + hi + ' inputs';
  function structure(toks) {
    const show = (t) => t.v === '**' ? '^' : t.v, stack = [];
    const isOpT = (t, ...v) => t && t.t === 'op' && v.includes(t.v);
    const valueEnd = (t) => t && (t.t === 'num' || (t.t === 'name' && !WORDOPS.has(t.v)) || isOpT(t, ')', ']'));
    const valueStart = (t) => t && (t.t === 'num' || (t.t === 'name' && !WORDOPS.has(t.v)) || isOpT(t, '(', '['));
    const bin = (t) => t && t.t === 'op' && BINOPS.has(t.v);
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i], p = toks[i - 1], n = toks[i + 1];
      if (stack.length && !isOpT(t, ')', ']')) stack[stack.length - 1].empty = false;
      // Two values side by side: 2x, x y, (a)(b), 2(3)
      const call = isOpT(t, '(') && p && p.t === 'name', index = isOpT(t, '[') && p && (p.t === 'name' || isOpT(p, ')', ']'));
      if (valueEnd(p) && valueStart(t) && !call && !index)
        return {err:'Missing an operator between "' + show(p) + '" and "' + show(t) + '"', at:t.at, len:t.v.length,
          hint:p.t === 'num' ? 'Python needs × to multiply: write  ' + p.v + ' * ' + t.v + '  instead of  ' + p.v + t.v + '.' :
            'Put an operator (+ − × ÷ ^) between them, or a comma if they are inputs of a function.'};
      if (bin(t)) {
        const unary = t.v === '-' || t.v === '+';
        if ((!p || isOpT(p, '(', '[', ',')) && !unary)
          return {err:'"' + show(t) + '" has nothing in front of it', at:t.at, len:t.v.length, hint:'Put a number, variable or slot before "' + show(t) + '", or remove it.'};
        if (bin(p) && !unary)
          return {err:'Two operators in a row: "' + show(p) + ' ' + show(t) + '"', at:p.at, len:t.at + t.v.length - p.at,
            hint:'Remove one of them, or put a value between them.' + (p.v === '*' && t.v === '*' ? ' For a power write ^ (or ** with no space).' : '')};
        if (!n || isOpT(n, ')', ']', ','))
          return {err:'"' + show(t) + '" has nothing after it', at:t.at, len:t.v.length, hint:'Add a number, variable or slot after "' + show(t) + '".'};
      }
      if (isOpT(t, '(', '[')) { stack.push({t, fn:isOpT(t, '(') && p && p.t === 'name' && FN[p.v] ? p : null, commas:0, empty:true}); continue; }
      if (isOpT(t, ',')) {
        if (!stack.length) return {err:'A comma outside brackets', at:t.at, len:1, hint:'Commas only separate the inputs of a function, like atan2(y, x), or the items of a list, like [1, 2].'};
        if (isOpT(p, '(', '[', ',')) return {err:'An empty input before this comma', at:t.at, len:1, hint:'Put a value before the comma, or remove the comma.'};
        stack[stack.length - 1].commas++;
      }
      if (isOpT(t, ')', ']')) {
        const f = stack.pop(), want = t.v === ')' ? '(' : '[';
        if (!f) return {err:'This "' + t.v + '" has no opening "' + want + '"', at:t.at, len:1, hint:'Remove it, or add "' + want + '" where the group starts.'};
        if (f.t.v !== want) return {err:'Brackets don\'t match: "' + f.t.v + '" is closed with "' + t.v + '"', at:t.at, len:1, hint:'Close it with "' + (f.t.v === '(' ? ')' : ']') + '" instead.'};
        if (isOpT(p, ',')) return {err:'A comma with nothing after it', at:p.at, len:1, hint:'Remove the last comma, or add the missing input.'};
        if (f.empty && !f.fn && t.v === ')') return {err:'Empty brackets', at:f.t.at, len:t.at + 1 - f.t.at, hint:'Put something inside the brackets, or remove them.'};
        if (f.fn && !f.empty) {
          const r = argRange(f.fn.v), got = f.commas + 1;
          if (got < r[0] || got > r[1])
            return {err:f.fn.v + ' needs ' + inputsText(r) + ', but it has ' + got, at:f.fn.at, len:f.fn.v.length,
              hint:'Write it like  ' + FN[f.fn.v].sig + '  (' + FN[f.fn.v].desc.toLowerCase() + ').'};
        }
      }
    }
    if (stack.length) { const f = stack[stack.length - 1]; return {err:'This "' + f.t.v + '" is never closed', at:f.t.at, len:1, hint:'Add "' + (f.t.v === '(' ? ')' : ']') + '" where the group should end.'}; }
    return null;
  }

  // Formula -> Python.
  // o.nameOf(variable): generated variable name. o.slots: Set of slot names, or Map name -> code to put in.
  // o.collect: unknown names become slots (returned in .slots) instead of errors.
  function translate(src, ws, o) {
    o = o || {};
    const text = normalize(src), tk = tokenize(text);
    if (tk.err) return tk;
    const toks = tk.toks, out = [], fns = new Set(), slots = [], used = [];
    if (!toks.length) return {err:'The formula is empty', hint:'Type a formula, for example  sqrt(x^2 + y^2), or use the buttons.', slots, used};
    const bad = structure(toks);
    if (bad) return Object.assign(bad, {slots, used});
    const isOp = (k, v) => k && k.t === 'op' && k.v === v;
    let depth = 0;
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i], nx = toks[i + 1], w = t.v, at = t.at;
      if (t.t === 'num') { out.push(w); continue; }
      if (t.t === 'op') {
        if (w === '.') return {err:'A dot in the wrong place', at, len:1, hint:'Dots only go inside numbers, like 2.5. Sensor and motor values go into slots, not after a dot.'};
        if (w === '=') return {err:'A single = can\'t be used in a formula', at, len:1, hint:'To check if two things are equal write ==, for example  x == 3.'};
        if (w === '(' || w === '[') depth++;
        if ((w === ')' || w === ']') && --depth < 0) return {err:'There is a "' + w + '" without a matching opening bracket', at, len:1, hint:'Remove it, or add the opening bracket.'};
        out.push(w === '^' ? '**' : w); continue;
      }
      if (w === 'math' && isOp(nx, '.')) { i++; continue; }                     // math.sqrt -> sqrt
      if (depth > 0 && isOp(nx, '=') && !isOp(toks[i + 2], '=')) { out.push(w, '='); i++; continue; }   // keyword argument
      if (KEYWORDS.has(w)) { out.push(w); continue; }
      if (CONSTS[w]) { out.push(CONSTS[w].code); continue; }
      if (FN[w]) {
        if (!isOp(nx, '(')) return {err:w + ' is a function, so it needs brackets', at, len:w.length, hint:'Write it like  ' + FN[w].sig + '  (' + FN[w].desc.toLowerCase() + ').'};
        if (NATIVE.has(w)) out.push('math.' + w);
        else if (SHIMS[w]) { addShim(w, fns); out.push('math_' + w); }
        else out.push(w);
        continue;
      }
      if (UNSUPPORTED.has(w)) return {err:w + ' is not available on the hub', at, len:w.length, hint:'The hub\'s maths library doesn\'t have it; there is no replacement.'};
      if (isOp(nx, '(')) {
        const c = closest(w);
        return {err:'"' + w + '" is not a math function', at, len:w.length,
          hint:c ? 'Did you mean  ' + FN[c].sig + '  (' + FN[c].desc.toLowerCase() + ')?' : 'Look through the buttons for the function you need. If ' + w + ' is a value, put × before the bracket: ' + w + ' * (…).'};
      }
      if (o.slots && o.slots.has(w)) {
        if (!slots.includes(w)) slots.push(w);
        out.push(o.slots instanceof Map ? '(' + o.slots.get(w) + ')' : w); continue;
      }
      const v = ws && (ws.getVariable(w, '') || ws.getVariable(w, 'List'));
      if (v) { if (!used.includes(w)) used.push(w); out.push(o.nameOf ? o.nameOf(v) : w); continue; }
      if (o.collect) { if (!slots.includes(w)) slots.push(w); out.push(w); continue; }
      return {err:'"' + w + '" is not a variable or a slot', at, len:w.length,
        hint:'Open the formula and press Done to turn it into a slot, or make a variable called ' + w + '. Check the spelling too.'};
    }
    if (depth) return {err:'A bracket is opened but never closed', at:text.length, hint:'Add the missing ) or ].', slots, used};
    const code = out.join(' ').replace(/([(\[]) /g, '$1').replace(/ ([)\],])/g, '$1').replace(/([\w)\]]) ([(\[])/g, '$1$2').replace(/ = /g, '=');
    if (typeof PyBlocks !== 'undefined') {
      try { PyBlocks.parseExpr(PyBlocks.tokenize(code, 1), 1); } catch (e) { return Object.assign(plainSyntax(e.message), {slots, used}); }
    }
    return {code, fns, slots, used};
  }

  // Formula -> syntax tree (pyparse's), for the pretty display and the try-it calculator
  function parse(src) {
    const tk = tokenize(normalize(src));
    if (tk.err || !tk.toks.length || typeof PyBlocks === 'undefined') return null;
    const parts = [];
    for (let i = 0; i < tk.toks.length; i++) {
      const t = tk.toks[i];
      if (t.v === 'math' && tk.toks[i + 1] && tk.toks[i + 1].v === '.') { i++; continue; }
      parts.push(t.v === '^' ? '**' : t.v);
    }
    try { return PyBlocks.parseExpr(PyBlocks.tokenize(parts.join(' '), 1), 1); } catch (e) { return null; }
  }

  // ---------- pretty display ----------
  const PREC = {'or':1, 'and':2, 'in':4, 'not in':4, 'is':4, '==':4, '!=':4, '<':4, '<=':4, '>':4, '>=':4, '+':5, '-':5, '*':6, '/':6, '//':6, '%':6, '**':8};
  const prec = (a) => a.t === 'bin' ? PREC[a.op] : a.t === 'un' ? (a.op === 'not' ? 3 : 7) : a.t === 'ifexp' ? 0 : (a.t === 'num' && a.v < 0) ? 7 : 9;
  const SUP = {'0':'⁰', '1':'¹', '2':'²', '3':'³', '4':'⁴', '5':'⁵', '6':'⁶', '7':'⁷', '8':'⁸', '9':'⁹'};
  const SYM = {'*':'·', '/':'÷', '-':'−', '<=':'≤', '>=':'≥', '!=':'≠', '==':'='};
  const NICE = {pi:'π', tau:'τ', inf:'∞'};
  function txt(a) {
    const st = (b, need) => prec(b) < need ? '(' + txt(b) + ')' : txt(b);
    switch (a.t) {
      case 'num': return String(a.v);
      case 'str': return JSON.stringify(a.v);
      case 'bool': return a.v ? 'True' : 'False';
      case 'none': return 'None';
      case 'name': return NICE[a.v] || a.v;
      case 'un': return a.op === 'not' ? 'not ' + st(a.e, 3) : '−' + st(a.e, 7);
      case 'bin': {
        const p = PREC[a.op];
        if (a.op === '**' && a.r.t === 'num' && Number.isInteger(a.r.v) && a.r.v >= 0 && a.r.v < 100) return st(a.l, 9) + String(a.r.v).split('').map(d => SUP[d]).join('');
        if (a.op === '**') return st(a.l, p + 1) + '^' + st(a.r, p);
        return st(a.l, p) + ' ' + (SYM[a.op] || a.op) + ' ' + st(a.r, p + 1);
      }
      case 'call': {
        const f = a.f.t === 'name' ? a.f.v : null, one = a.args.length === 1 && !Object.keys(a.kw).length;
        if (one && f === 'sqrt') return '√' + st(a.args[0], 9);
        if (one && f === 'cbrt') return '∛' + st(a.args[0], 9);
        if (one && f === 'abs') return '|' + txt(a.args[0]) + '|';
        if (one && f === 'floor') return '⌊' + txt(a.args[0]) + '⌋';
        if (one && f === 'ceil') return '⌈' + txt(a.args[0]) + '⌉';
        if (one && f === 'factorial') return st(a.args[0], 9) + '!';
        return st(a.f, 9) + '(' + a.args.map(txt).concat(Object.keys(a.kw).map(k => k + '=' + txt(a.kw[k]))).join(', ') + ')';
      }
      case 'idx': return st(a.o, 9) + '[' + (a.i.t === 'slice' ? ':' : txt(a.i)) + ']';
      case 'attr': return st(a.o, 9) + '.' + a.n;
      case 'list': return '[' + a.items.map(txt).join(', ') + ']';
      case 'tuple': return '(' + a.items.map(txt).join(', ') + ')';
      case 'ifexp': return st(a.body, 1) + ' if ' + st(a.test, 1) + ' else ' + txt(a.orelse);
    }
    return '?';
  }
  // Short text for the block
  function pretty(src, max) {
    const a = parse(src);
    let s = a ? txt(a) : normalize(src).trim();
    if (max && s.length > max) s = s.slice(0, max - 1) + '…';
    return s;
  }
  // Big preview in the editor: real fractions, root bars, superscripts; slots and variables marked
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function htmlOf(a, info) {
    const h = (b) => htmlOf(b, info), st = (b, need) => prec(b) < need ? '(' + h(b) + ')' : h(b);
    switch (a.t) {
      case 'num': return esc(a.v);
      case 'name':
        if (NICE[a.v] || a.v === 'e') return '<span class="fx-c">' + (NICE[a.v] || 'e') + '</span>';
        return '<span class="' + (info.slots.has(a.v) ? 'fx-slot' : info.vars.has(a.v) ? 'fx-var' : 'fx-name') + '">' + esc(a.v) + '</span>';
      case 'un': return a.op === 'not' ? 'not ' + st(a.e, 3) : '−' + st(a.e, 7);
      case 'bin': {
        const p = PREC[a.op];
        if (a.op === '/') return '<span class="fx-frac"><span>' + h(a.l) + '</span><span>' + h(a.r) + '</span></span>';
        if (a.op === '**') return st(a.l, 9) + '<sup>' + h(a.r) + '</sup>';
        return st(a.l, p) + ' ' + esc(SYM[a.op] || a.op) + ' ' + st(a.r, p + 1);
      }
      case 'call': {
        const f = a.f.t === 'name' ? a.f.v : null, one = a.args.length === 1 && !Object.keys(a.kw).length;
        if (one && (f === 'sqrt' || f === 'cbrt')) return '<span class="fx-root">' + (f === 'cbrt' ? '∛' : '√') + '<span class="fx-rad">' + h(a.args[0]) + '</span></span>';
        if (one && f === 'abs') return '|' + h(a.args[0]) + '|';
        if (one && f === 'floor') return '⌊' + h(a.args[0]) + '⌋';
        if (one && f === 'ceil') return '⌈' + h(a.args[0]) + '⌉';
        if (one && f === 'factorial') return st(a.args[0], 9) + '!';
        return '<span class="fx-fn">' + esc(f || txt(a.f)) + '</span>(' + a.args.map(h).concat(Object.keys(a.kw).map(k => esc(k) + '=' + h(a.kw[k]))).join(', ') + ')';
      }
      case 'list': return '[' + a.items.map(h).join(', ') + ']';
      case 'idx': return st(a.o, 9) + '[' + (a.i.t === 'slice' ? ':' : h(a.i)) + ']';
    }
    return esc(txt(a));
  }
  function prettyHTML(src, info) { const a = parse(src); return a ? htmlOf(a, info) : esc(normalize(src)); }

  // ---------- try-it calculator (JavaScript copy of the maths) ----------
  const fact = (n) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
  const gcd2 = (a, b) => { a = Math.abs(Math.trunc(a)); b = Math.abs(Math.trunc(b)); while (b) [a, b] = [b, a % b]; return a; };
  const pyRound = (x, n) => {
    if (n === undefined) return Math.abs(x % 1) === 0.5 ? 2 * Math.round(x / 2) : Math.round(x);
    const f = 10 ** n; return Math.round(x * f) / f;
  };
  const erf = (x) => { const s = x < 0 ? -1 : 1; x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x);
    return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); };
  const gamma = (x) => {
    if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
    x -= 1;
    const g = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
      12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    let a = g[0]; const t = x + 7.5;
    for (let i = 1; i < 9; i++) a += g[i] / (x + i);
    return Math.sqrt(2 * Math.PI) * t ** (x + 0.5) * Math.exp(-t) * a;
  };
  const many = (a) => (a.length === 1 && Array.isArray(a[0])) ? a[0] : a;
  const JS = {
    round:pyRound, floor:Math.floor, ceil:Math.ceil, trunc:Math.trunc, int:Math.trunc, abs:Math.abs, fabs:Math.abs, float:Number,
    fmod:(x, y) => x % y, remainder:(x, y) => x - y * pyRound(x / y), copysign:(x, y) => Math.abs(x) * (y < 0 || Object.is(y, -0) ? -1 : 1),
    sqrt:Math.sqrt, pow:Math.pow, exp:Math.exp, log:(x, b) => b === undefined ? Math.log(x) : Math.log(x) / Math.log(b),
    log10:Math.log10, log2:Math.log2, cbrt:Math.cbrt, isqrt:(n) => Math.floor(Math.sqrt(n)), exp2:(x) => 2 ** x, expm1:Math.expm1,
    log1p:Math.log1p, frexp:(x) => { if (!x) return [0, 0]; const e = Math.floor(Math.log2(Math.abs(x))) + 1; return [x / 2 ** e, e]; },
    ldexp:(m, e) => m * 2 ** e, modf:(x) => [x - Math.trunc(x), Math.trunc(x)],
    sin:Math.sin, cos:Math.cos, tan:Math.tan, asin:Math.asin, acos:Math.acos, atan:Math.atan, atan2:Math.atan2,
    degrees:(x) => x * 180 / Math.PI, radians:(x) => x * Math.PI / 180, hypot:Math.hypot, dist:(p, q) => Math.hypot(...p.map((v, i) => v - q[i])),
    sinh:Math.sinh, cosh:Math.cosh, tanh:Math.tanh, asinh:Math.asinh, acosh:Math.acosh, atanh:Math.atanh,
    min:(...a) => Math.min(...many(a)), max:(...a) => Math.max(...many(a)), sum:(a) => a.reduce((s, v) => s + v, 0),
    isclose:(a, b, rt = 1e-9, at = 0) => Math.abs(a - b) <= Math.max(rt * Math.max(Math.abs(a), Math.abs(b)), at),
    isfinite:Number.isFinite, isinf:(x) => Math.abs(x) === Infinity, isnan:Number.isNaN,
    fsum:(a) => a.reduce((s, v) => s + v, 0), prod:(a, s = 1) => a.reduce((p, v) => p * v, s), sumprod:(p, q) => p.reduce((s, v, i) => s + v * q[i], 0),
    factorial:fact, gcd:(...a) => a.reduce(gcd2, 0), lcm:(...a) => a.reduce((r, v) => (r && v) ? Math.abs(r * v) / gcd2(r, v) : 0, 1),
    comb:(n, k) => (k < 0 || k > n) ? 0 : Math.round(fact(n) / (fact(k) * fact(n - k))), perm:(n, k = n) => (k < 0 || k > n) ? 0 : Math.round(fact(n) / fact(n - k)),
    erf, erfc:(x) => 1 - erf(x), gamma, lgamma:(x) => Math.log(Math.abs(gamma(x)))
  };
  const KW = {round:['ndigits'], log:['base'], perm:['k'], prod:['start'], isclose:['rel_tol', 'abs_tol']};
  const CONSTV = {pi:Math.PI, e:Math.E, tau:2 * Math.PI, inf:Infinity, nan:NaN, True:true, False:false, None:null};
  function run(a, env) {
    const r = (b) => run(b, env);
    switch (a.t) {
      case 'num': return a.v;
      case 'bool': return a.v;
      case 'none': return null;
      case 'name':
        if (env.has(a.v)) return env.get(a.v);
        if (a.v in CONSTV) return CONSTV[a.v];
        throw new Error('give ' + a.v + ' a value');
      case 'un': return a.op === 'not' ? !r(a.e) : -r(a.e);
      case 'bin': {
        if (a.op === 'and') return r(a.l) && r(a.r);
        if (a.op === 'or') return r(a.l) || r(a.r);
        const x = r(a.l), y = r(a.r);
        switch (a.op) {
          case '+': return x + y; case '-': return x - y; case '*': return x * y; case '**': return x ** y;
          case '/': if (y === 0) throw new Error('division by zero'); return x / y;
          case '//': if (y === 0) throw new Error('division by zero'); return Math.floor(x / y);
          case '%': if (y === 0) throw new Error('division by zero'); return ((x % y) + y) % y;
          case '<': return x < y; case '>': return x > y; case '<=': return x <= y; case '>=': return x >= y;
          case '==': return x === y; case '!=': return x !== y; case 'in': return Array.isArray(y) && y.includes(x);
          case 'not in': return !(Array.isArray(y) && y.includes(x));
        }
        throw new Error(a.op + ' is not supported here');
      }
      case 'call': {
        const f = a.f.t === 'name' && JS[a.f.v];
        if (!f) throw new Error('unknown function');
        const args = a.args.map(r);
        (KW[a.f.v] || []).forEach((k, i) => { if (a.kw[k]) args[(a.f.v === 'isclose' ? 2 : 1) + i] = r(a.kw[k]); });
        return f(...args);
      }
      case 'list': case 'tuple': return a.items.map(r);
      case 'idx': { const o = r(a.o), i = r(a.i); return o[i < 0 ? o.length + i : i]; }
      case 'ifexp': return r(a.test) ? r(a.body) : r(a.orelse);
    }
    throw new Error('not supported in the calculator');
  }
  function evaluate(src, env) {
    const a = parse(src);
    if (!a) return {err:'fix the formula first'};
    try { return {value:run(a, env)}; } catch (e) { return {err:e.message}; }
  }

  // ---------- slots for a function's inputs ----------
  // Optional inputs that don't get a slot (round's digits, log's base)
  const OPTIONAL = {round:1, log:1};
  const namesIn = (text) => { const tk = tokenize(normalize(text)); return tk.err ? [] : tk.toks.filter(t => t.t === 'name').map(t => t.v); };
  // Inputs for fn as fresh slot names from its signature (x, y ...), skipping names already used.
  // first: text to use as the first input (the selection when a button is clicked).
  function slotArgs(fn, text, ws, first) {
    const f = FN[fn];
    if (!f) return first || '';
    let params = /\(([^)]*)\)/.exec(f.sig)[1].split(',').map(s => s.trim()).filter(Boolean);
    if (OPTIONAL[fn]) params = params.slice(0, params.length - OPTIONAL[fn]);
    const taken = new Set(namesIn(text));
    return params.map((p, i) => {
      if (i === 0 && first) return first;
      let n = p, k = 2;
      while (taken.has(n) || CONSTS[n] || FN[n] || KEYWORDS.has(n) || (ws && (ws.getVariable(n, '') || ws.getVariable(n, 'List')))) n = p + k++;
      taken.add(n);
      return n;
    }).join(', ');
  }
  // sqrt() -> sqrt(x): empty brackets of a function get slots
  function fillEmpty(text, ws) {
    for (let guard = 0; guard < 50; guard++) {
      const m = [...text.matchAll(/\b([A-Za-z_]\w*)\(\s*\)/g)].find(x => FN[x[1]]);
      if (!m) break;
      text = text.slice(0, m.index) + m[1] + '(' + slotArgs(m[1], text, ws) + ')' + text.slice(m.index + m[0].length);
    }
    return text;
  }
  const hasEmpty = (text) => [...String(text).matchAll(/\b([A-Za-z_]\w*)\(\s*\)/g)].some(x => FN[x[1]]);

  // ---------- suggestions while typing ----------
  function suggest(word, vars, adv) {
    const w = word.toLowerCase(), out = [];
    vars.forEach(v => { if (v.toLowerCase().startsWith(w) && v !== word) out.push({name:v, sig:v, desc:'variable', kind:'var'}); });
    Object.values(FN).forEach(f => { if (f.name.startsWith(w) && (adv || !f.adv || f.name === w)) out.push({name:f.name, sig:f.sig, desc:f.desc, kind:'fn'}); });
    Object.keys(CONSTS).forEach(k => { if (k.startsWith(w) && k !== word && (adv || !CONSTS[k].adv)) out.push({name:k, sig:k, desc:CONSTS[k].desc, kind:'const'}); });
    return out.sort((a, b) => a.name.length - b.name.length).slice(0, 8);
  }

  return {translate, parse, pretty, prettyHTML, evaluate, suggest, slotArgs, fillEmpty, hasEmpty, FN, CONSTS, TEMPLATES, SHIMS};
})();

// ---------- the block ----------
class FieldFormula extends Blockly.FieldTextInput {
  constructor(v) { super(v || ''); }
  static fromJson(o) { return new FieldFormula(o['text']); }
  showEditor_() {
    const b = this.getSourceBlock();
    if (!b || b.isInFlyout) return;
    FormulaEditor.open(this.getValue(), b).then((v) => {
      if (v === null) return;
      Blockly.Events.setGroup(true);
      try { this.setValue(v); b.updateSlots_(); } finally { Blockly.Events.setGroup(false); }
    });
  }
  getDisplayText_() { const v = this.getValue() || ''; return v.trim() ? MathExpr.pretty(v, 44) : '✎ type a formula'; }
}
Blockly.fieldRegistry.register('field_formula', FieldFormula);

Blockly.Blocks['math_expr'] = {
  init() {
    this.setColour(COL.operators);
    this.setOutput(true);
    this.setInputsInline(true);
    this.appendDummyInput('F').appendField('ƒ').appendField(new FieldFormula('sqrt(3^2 + 4^2)'), 'EXPR');
    this.slots_ = [];
    this.setTooltip('Click the formula to edit it. Variables are used by name, other names become slots for blocks. ' +
      'Everything from Python\'s math library works; angles are in radians.');
    // Warning triangle while the formula has a mistake
    this.setOnChange(function (e) {
      if (this.isInFlyout || !this.workspace || e.isUiEvent) return;
      const r = MathExpr.translate(this.getFieldValue('EXPR'), this.workspace, {slots:new Set(this.slots_)});
      this.setWarningText(r.err ? r.err + (r.hint ? '\nFix: ' + r.hint : '') : null);
    });
  },
  saveExtraState() { return this.slots_.length ? {slots:this.slots_.slice()} : null; },
  loadExtraState(s) { this.setSlots_((s && s.slots) || []); },
  // One input per slot, in the order they appear in the formula; plugged blocks stay when a slot remains
  setSlots_(names) {
    this.slots_.forEach(n => { if (!names.includes(n) && this.getInput('S_' + n)) this.removeInput('S_' + n); });
    names.forEach(n => { if (!this.getInput('S_' + n)) this.appendValueInput('S_' + n).appendField(n + ' ='); this.moveInputBefore('S_' + n, null); });
    this.slots_ = names.slice();
  },
  updateSlots_() {
    const r = MathExpr.translate(this.getFieldValue('EXPR'), this.workspace, {collect:true, slots:new Set(this.slots_)});
    const names = r.slots || this.slots_, before = JSON.stringify(this.saveExtraState());
    this.setSlots_(names);
    const after = JSON.stringify(this.saveExtraState());
    if (before !== after) Blockly.Events.fire(new (Blockly.Events.get(Blockly.Events.BLOCK_CHANGE))(this, 'mutation', null, before, after));
  }
};
G.forBlock['math_expr'] = (b) => {
  const src = b.getFieldValue('EXPR'), slots = new Map();
  (b.slots_ || []).forEach(n => {
    if (!b.getInputTargetBlock('S_' + n)) S.warns.push('Math formula "' + src + '": slot ' + n + ' is empty, so 0 is used.');
    slots.set(n, G.valueToCode(b, 'S_' + n, NONE) || '0');
  });
  const r = MathExpr.translate(src, b.workspace, {slots,
    nameOf:(v) => G.getVariableName ? G.getVariableName(v.getId()) : G.nameDB_.getName(v.getId(), 'VARIABLE')});
  if (r.err) { S.warns.push('Math formula "' + src + '": ' + r.err + (r.hint ? '. Fix: ' + r.hint : '') + ' (0 is used instead)'); return ['0', ATOM]; }
  G.definitions_['import_math'] = 'import math';
  r.fns.forEach(f => S.mathFns.add(f));
  return ['(' + r.code + ')', ATOM];
};
function mathHeader() { return [MATH_BEGIN].concat([...S.mathFns].sort().map(n => MathExpr.SHIMS[n]), [MATH_END]); }

// ---------- the formula editor ----------
const FormulaEditor = (() => {
  const SET = [['math.advanced', 'Show advanced functions and formulas'], ['math.templates', 'Show templates'], ['math.tryit', 'Show the "try it" calculator']];
  const OPS = {
    basic:[['+', ' + ', 'Add'], ['−', ' - ', 'Subtract'], ['×', ' * ', 'Multiply'], ['÷', ' / ', 'Divide'], ['x²', '^2', 'Squared'],
      ['^', '^', 'Power: 2^3 = 8'], ['(', '(', ''], [')', ')', ''], ['//', ' // ', 'Divide and round down'], ['%', ' % ', 'Remainder after dividing']],
    compare:[['<', ' < ', 'Less than'], ['>', ' > ', 'Greater than'], ['≤', ' <= ', 'Less than or equal'], ['≥', ' >= ', 'Greater than or equal'],
      ['=', ' == ', 'Equal to'], ['≠', ' != ', 'Not equal to'], ['and', ' and ', 'Both true'], ['or', ' or ', 'Either true'], ['not', 'not ', 'Opposite'],
      ['if … else', ' if  else ', 'a if condition else b'], ['[ ]', '[]', 'A list'], [',', ', ', 'Separate values']]
  };
  const TABS = [['basic', 'Basic'], ['round', 'Rounding'], ['power', 'Powers & roots'], ['trig', 'Trig'], ['compare', 'Compare & lists'],
    ['more', 'Advanced', 'math.advanced'], ['tpl', 'Templates', 'math.templates']];
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

  function open(value, block) {
    return new Promise((resolve) => {
      const ws = block.workspace, vars = ws.getAllVariables().map(v => v.name).sort((a, b) => a.localeCompare(b));
      const keep = new Set(block.slots_ || []), tryVals = {};
      let tab = 'basic', acItems = [], acSel = 0;
      const ov = document.createElement('div');
      ov.className = 'fx-ov';
      ov.innerHTML = '<div class="fx-card"><div class="fx-head"><b>Math formula</b><span class="grow"></span>' +
        '<button data-k="set" title="Settings">⚙</button><button data-k="cancel">Cancel</button><button data-k="ok" class="primary">Done</button></div>' +
        '<div class="fx-setpop" data-k="setpop" hidden></div>' +
        '<div class="fx-inwrap"><input data-k="in" spellcheck="false" autocomplete="off" placeholder="for example  sqrt(x^2 + y^2)"><div class="fx-ac" data-k="ac" hidden></div></div>' +
        '<div class="fx-prev" data-k="prev"></div><div class="fx-msg" data-k="msg"></div>' +
        '<div class="fx-vars" data-k="vars"></div><div class="fx-tabs" data-k="tabs"></div><div class="fx-pad" data-k="pad"></div>' +
        '<div class="fx-try" data-k="try"></div></div>';
      document.body.appendChild(ov);
      const q = (k) => ov.querySelector('[data-k="' + k + '"]'), inp = q('in');
      inp.value = value || '';

      // Edits go through insertText so Ctrl+Z works in the box
      function put(text, from, to, caret) {
        inp.focus(); inp.setSelectionRange(from, to);
        if (!document.execCommand('insertText', false, text)) { inp.setRangeText(text, from, to, 'end'); update(); }
        if (caret !== undefined) inp.setSelectionRange(caret, caret);
      }
      function insert(s, fn) {
        const a = inp.selectionStart, b = inp.selectionEnd, sel = inp.value.slice(a, b);
        // A function gets slots for its inputs (the selection becomes the first one) to fill with blocks on the canvas
        if (fn) put(s + '(' + MathExpr.slotArgs(s, inp.value, ws, sel) + ')', a, b);
        else put(s, a, b);
      }

      function update() {
        const text = inp.value, r = MathExpr.translate(text, ws, {collect:true, slots:keep});
        const slots = r.slots || [];
        // On a mistake, show the typed text with the bad part underlined (positions are in the typed text)
        if (r.err && r.at !== undefined) {
          const len = r.len || (/^\w+|^[\s\S]/.exec(text.slice(r.at)) || [' '])[0].length;
          q('prev').innerHTML = '<span class="fx-raw">' + esc(text.slice(0, r.at)) + '<span class="fx-bad">' + (esc(text.slice(r.at, r.at + len)) || '&nbsp;') + '</span>' + esc(text.slice(r.at + len)) + '</span>';
        } else q('prev').innerHTML = text.trim() ? MathExpr.prettyHTML(text, {slots:new Set(slots), vars:new Set(vars)}) : '<span class="fx-hint">Your formula appears here</span>';
        q('msg').className = 'fx-msg' + (r.err ? ' err' : '');
        if (r.err) q('msg').innerHTML = '<b>⚠ ' + esc(r.err) + '</b>' + (r.hint ? '<div class="fx-fix">Fix: ' + esc(r.hint) + '</div>' : '');
        else q('msg').textContent = (slots.length ? 'Slots on the block: ' + slots.join(', ') + '. Drag sensor, motor or variable blocks into them on the canvas.' : '✓ Looks good') +
          (MathExpr.hasEmpty(text) ? ' Empty brackets become slots when you press Done.' : '');
        renderTry(r);
      }
      function renderTry(r) {
        const el = q('try');
        if (!AppSettings.get('math.tryit', false)) { el.innerHTML = ''; return; }
        const names = (r.used || []).concat(r.slots || []);
        el.innerHTML = '<b>Try it</b> ' + names.map(n => '<label>' + esc(n) + ' <input type="number" data-n="' + esc(n) + '" value="' + esc(tryVals[n] === undefined ? 1 : tryVals[n]) + '"></label>').join(' ') +
          ' <span class="fx-res"></span>';
        const calc = () => {
          const env = new Map(names.map(n => [n, tryVals[n] === undefined ? 1 : +tryVals[n]]));
          const res = r.err ? {err:'fix the formula first'} : MathExpr.evaluate(inp.value, env), out = el.querySelector('.fx-res');
          out.textContent = res.err ? '(' + res.err + ')' : '= ' + (typeof res.value === 'number' ? +res.value.toPrecision(10) : JSON.stringify(res.value));
        };
        el.querySelectorAll('input').forEach(i => { i.oninput = () => { tryVals[i.dataset.n] = i.value; calc(); }; });
        calc();
      }
      function renderVars() {
        q('vars').innerHTML = '<b>Variables</b> ' + (vars.length ? vars.map(v => '<button class="fx-chip" data-v="' + esc(v) + '">' + esc(v) + '</button>').join('') :
          '<span class="fx-hint">none yet</span>') + '<span class="fx-hint"> · any other name becomes a slot for a block</span>';
        q('vars').querySelectorAll('[data-v]').forEach(b => { b.onclick = () => insert(b.dataset.v); });
      }
      function renderPad() {
        const adv = AppSettings.get('math.advanced', false), tabs = TABS.filter(t => !t[2] || AppSettings.get(t[2], false));
        if (!tabs.some(t => t[0] === tab)) tab = 'basic';
        q('tabs').innerHTML = tabs.map(t => '<button data-t="' + t[0] + '"' + (t[0] === tab ? ' class="on"' : '') + '>' + t[1] + '</button>').join('');
        q('tabs').querySelectorAll('[data-t]').forEach(b => { b.onclick = () => { tab = b.dataset.t; renderPad(); }; });
        let html = '';
        if (tab === 'tpl') {
          html = MathExpr.TEMPLATES.filter(t => adv || !t.adv).map((t, i) => '<button class="fx-tpl" data-i="' + MathExpr.TEMPLATES.indexOf(t) + '"><b>' + esc(t.name) +
            '</b><span>' + esc(MathExpr.pretty(t.f)) + '</span></button>').join('');
        } else {
          html = (OPS[tab] || []).map(o => '<button class="fx-op" data-ins="' + esc(o[1]) + '" title="' + esc(o[2]) + '">' + esc(o[0]) + '</button>').join('') +
            Object.keys(MathExpr.CONSTS).filter(k => MathExpr.CONSTS[k].group === tab && (adv || !MathExpr.CONSTS[k].adv))
              .map(k => '<button class="fx-op" data-ins="' + k + '" title="' + esc(MathExpr.CONSTS[k].desc) + '">' + esc(MathExpr.pretty(k)) + '</button>').join('') +
            Object.values(MathExpr.FN).filter(f => f.group === tab && (adv || !f.adv))
              .map(f => '<button class="fx-fnb" data-fn="' + f.name + '" title="' + esc(f.sig + ' — ' + f.desc) + '">' + f.name + '<small>' + esc(f.desc) + '</small></button>').join('');
        }
        q('pad').innerHTML = html;
        q('pad').querySelectorAll('[data-ins]').forEach(b => { b.onclick = () => insert(b.dataset.ins); });
        q('pad').querySelectorAll('[data-fn]').forEach(b => { b.onclick = () => insert(b.dataset.fn, true); });
        q('pad').querySelectorAll('[data-i]').forEach(b => { b.onclick = () => put(MathExpr.TEMPLATES[+b.dataset.i].f, 0, inp.value.length); });
      }
      function renderSettings() {
        q('setpop').innerHTML = '<b>Settings</b>' + SET.map(s => '<label><input type="checkbox" data-s="' + s[0] + '"' + (AppSettings.get(s[0], false) ? ' checked' : '') + '> ' + s[1] + '</label>').join('') +
          '<div class="fx-hint">Also in ⚙ Settings at the top of the page. Hidden functions still work when typed.</div>';
        q('setpop').querySelectorAll('[data-s]').forEach(c => { c.onchange = () => { AppSettings.set(c.dataset.s, c.checked); renderPad(); update(); }; });
      }

      // suggestions while typing
      const wordAt = () => { const p = inp.selectionStart, m = /[A-Za-z_]\w*$/.exec(inp.value.slice(0, p)); return m ? {from:p - m[0].length, to:p, word:m[0]} : null; };
      function showAc() {
        const w = wordAt();
        acItems = w ? MathExpr.suggest(w.word, vars, AppSettings.get('math.advanced', false)) : [];
        acSel = 0;
        q('ac').hidden = !acItems.length;
        q('ac').innerHTML = acItems.map((it, i) => '<div data-a="' + i + '"' + (i === acSel ? ' class="on"' : '') + '><b>' + esc(it.sig) + '</b><span>' + esc(it.desc) + '</span></div>').join('');
        q('ac').querySelectorAll('[data-a]').forEach(d => { d.onmousedown = (e) => { e.preventDefault(); accept(+d.dataset.a); }; });
      }
      function accept(i) {
        const it = acItems[i], w = wordAt();
        if (!it || !w) return;
        q('ac').hidden = true; acItems = [];
        if (it.kind !== 'fn') { put(it.name, w.from, w.to); return; }
        // Slots for the inputs, selected: type over them, or leave them to drag blocks in later
        const args = MathExpr.slotArgs(it.name, inp.value, ws), start = w.from + it.name.length + 1;
        put(it.name + '(' + args + ')', w.from, w.to);
        inp.setSelectionRange(start, start + args.length);
      }
      inp.addEventListener('input', () => { update(); showAc(); });
      inp.addEventListener('blur', () => { setTimeout(() => { q('ac').hidden = true; }, 150); });
      inp.addEventListener('keydown', (e) => {
        if (!q('ac').hidden && acItems.length) {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault(); acSel = (acSel + (e.key === 'ArrowDown' ? 1 : acItems.length - 1)) % acItems.length;
            q('ac').querySelectorAll('[data-a]').forEach((d, i) => d.classList.toggle('on', i === acSel)); return;
          }
          if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); accept(acSel); return; }
          if (e.key === 'Escape') { e.preventDefault(); q('ac').hidden = true; return; }
        }
        if (e.key === 'Enter') { e.preventDefault(); done(); }
        if (e.key === 'Escape') { e.preventDefault(); close(null); }
      });

      const close = (v) => { ov.remove(); resolve(v); };
      // Empty brackets like sqrt() get slots, so blocks can be dragged in on the canvas
      const done = () => close(MathExpr.fillEmpty(inp.value.trim(), ws));
      q('cancel').onclick = () => close(null);
      q('ok').onclick = done;
      q('set').onclick = () => { q('setpop').hidden = !q('setpop').hidden; };
      renderSettings(); renderVars(); renderPad(); update();
      inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
    });
  }
  return {open, SET};
})();
