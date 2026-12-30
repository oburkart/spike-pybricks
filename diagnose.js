/* Detailed errors in plain words, each with a line/column and a fix:
   - python(src): checks Python as you type (brackets, strings, colons, indentation, habits from other languages)
   - explainCompile(message, src): the compiler's error when uploading
   - explainRuntime(lines, src): a traceback the hub printed while running
   - watcher(getCode, report): feeds hub output and reports explained tracebacks
   Problems look like {line, col, len, sev:'error'|'warning', msg, hint}; line is 1-based, col 0-based. */
const Diagnose = (() => {
  const HEADERS = ['if', 'elif', 'else', 'while', 'for', 'def', 'class', 'try', 'except', 'finally', 'with'];
  const CLOSE = {'(':')', '[':']', '{':'}'}, OPEN = {')':'(', ']':'[', '}':'{'};
  const ODD_CHARS = {'×':'*', '÷':'/', '−':'-', '–':'-', '—':'-', '≤':'<=', '≥':'>=', '≠':'!=', '²':'**2', '³':'**3', '√':'sqrt(…)', 'π':'pi'};

  function python(src) {
    const out = [], lines = String(src).split('\n');
    const add = (line, col, len, sev, msg, hint) => out.push({line, col, len:Math.max(1, len || 1), sev, msg, hint});
    const stack = [], indents = [0];
    let triple = null, header = null, stmt = null;   // header: the line ending in ":" that needs an indented block

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i].replace(/\r$/, ''), ln = i + 1, cont = !!(stack.length || triple || (stmt && stmt.backslash));
      let code = '', j = 0;
      if (triple) {
        const k = raw.indexOf(triple.q);
        if (k < 0) continue;
        j = k + 3; code = ' '.repeat(j); triple = null;
      }
      // Characters: strings and comments are blanked in "code" so the checks below only see real code
      while (j < raw.length) {
        const ch = raw[j];
        if (ch === '#') { code += ' '.repeat(raw.length - j); break; }
        if (ch === '"' || ch === "'") {
          if (raw.substr(j, 3) === ch + ch + ch) {
            const k = raw.indexOf(ch + ch + ch, j + 3);
            if (k < 0) { triple = {q:ch + ch + ch, line:ln, col:j}; code += '0' + ' '.repeat(raw.length - j - 1); j = raw.length; break; }
            code += '0' + ' '.repeat(k + 2 - j); j = k + 3; continue;
          }
          let k = j + 1;
          while (k < raw.length && raw[k] !== ch) k += raw[k] === '\\' ? 2 : 1;
          if (k >= raw.length) {
            add(ln, j, raw.length - j, 'error', 'This text is never closed', 'Text (a string) must start and end with the same quote. Add ' + ch + ' at the end.');
            code += '0' + ' '.repeat(raw.length - j - 1); j = raw.length; break;
          }
          code += '0' + ' '.repeat(k - j); j = k + 1; continue;
        }
        if ('“”‘’'.includes(ch)) {
          add(ln, j, 1, 'error', 'Curly quote ' + ch + ' can\'t be used in code', 'Type straight quotes " or \' instead. Curly quotes come from copying out of a document or chat.');
          code += '0'; j++; continue;
        }
        if (ODD_CHARS[ch]) { add(ln, j, 1, 'error', '"' + ch + '" is not a Python symbol', 'Write ' + ODD_CHARS[ch] + ' instead.'); code += ' '; j++; continue; }
        if (ch === '\t') { code += '    '; j++; continue; }
        if (/[^\x00-\x7F]/.test(ch) || '$?`'.includes(ch)) { add(ln, j, 1, 'error', '"' + ch + '" can\'t be used here', 'Only letters, digits, _ and Python symbols are allowed outside text in quotes.'); code += ' '; j++; continue; }
        if (CLOSE[ch]) stack.push({ch, line:ln, col:j});
        else if (OPEN[ch]) {
          const o = stack.pop();
          if (!o) add(ln, j, 1, 'error', 'This "' + ch + '" has no opening "' + OPEN[ch] + '"', 'Remove it, or add "' + OPEN[ch] + '" where the group starts.');
          else if (o.ch !== OPEN[ch]) add(ln, j, 1, 'error', 'Brackets don\'t match: "' + o.ch + '" from line ' + o.line + ' is closed with "' + ch + '"', 'Close it with "' + CLOSE[o.ch] + '" instead.');
        }
        code += ch; j++;
      }

      // Indentation, checked where a statement starts
      if (!cont) {
        if (!code.trim()) continue;                                   // blank or comment-only line
        const lead = raw.match(/^[ \t]*/)[0], width = lead.replace(/\t/g, '    ').length;
        if (lead.includes('\t') && lead.includes(' ')) add(ln, 0, lead.length, 'warning', 'This line mixes tabs and spaces', 'Use only spaces (4 per level). Mixed indentation often breaks on the hub.');
        const top = indents[indents.length - 1];
        if (header) {
          if (width > top) indents.push(width);
          else add(ln, 0, Math.max(1, width), 'error', 'Expected an indented block after line ' + header.line,
            'The line after "' + header.kw + ' …:" must be indented 4 more spaces. If nothing should happen there, write  pass.');
          header = null;
        } else if (width > top) add(ln, 0, width, 'error', 'Unexpected indent', 'This line is indented more than the line above. Remove the extra spaces so it lines up.');
        else if (width < top) {
          while (indents.length > 1 && indents[indents.length - 1] > width) indents.pop();
          if (indents[indents.length - 1] !== width) add(ln, 0, Math.max(1, width), 'error', 'The indentation doesn\'t line up with any line above',
            'Indent it to the same level as the block it belongs to (a multiple of 4 spaces).');
        }
        stmt = {line:ln, col:width, text:code, backslash:false};
      } else if (stmt) stmt.text += '\n' + code;
      if (stmt) stmt.backslash = /\\\s*$/.test(code);

      // A whole statement (brackets closed): check it
      if (stmt && !stack.length && !triple && !stmt.backslash) { header = checkStatement(stmt, add) || null; stmt = null; }
    }
    stack.forEach(o => add(o.line, o.col, 1, 'error', 'This "' + o.ch + '" is never closed', 'Add "' + CLOSE[o.ch] + '" where the group should end. Everything after it is read as part of the bracket.'));
    if (triple) add(triple.line, triple.col, 3, 'error', 'This long text (""" or \'\'\') is never closed', 'Add ' + triple.q + ' where the text ends.');
    if (header) add(header.line, header.col, header.kw.length, 'error', 'Nothing is indented under this "' + header.kw + '"', 'Add the lines that belong to it, indented 4 more spaces, or write  pass.');
    return out.sort((a, b) => a.line - b.line || a.col - b.col);
  }

  // One statement; returns {line, col, kw} when it opens a block (ends in ":")
  function checkStatement(st, add) {
    const text = st.text, flat = text.replace(/\n/g, ' '), t = flat.trim(), ln = st.line;
    const at = (re) => { const m = re.exec(text.split('\n')[0]); return m ? m.index : st.col; };
    const kw = (/^([A-Za-z_]\w*)/.exec(t) || [])[1];
    let m;
    if ((m = /^else\s+if\b/.exec(t))) add(ln, st.col, m[0].length, 'error', '"else if" is written "elif" in Python', 'Change  else if  to  elif.');
    else if (/^(elseif|elsif)\b/.test(t)) add(ln, st.col, kw.length, 'error', '"' + kw + '" is written "elif" in Python', 'Change it to  elif.');
    if (/^(function|var|let|const)\b/.test(t)) add(ln, st.col, kw.length, 'error', '"' + kw + '" is JavaScript, not Python',
      kw === 'function' ? 'Define functions with  def name():' : 'Just write  name = value  to make a variable.');
    // Operators from other languages
    [[/&&/, '&&', 'and'], [/\|\|/, '||', 'or'], [/===/, '===', '=='], [/!==/, '!==', '!='], [/!(?!=)/, '!', 'not '],
     [/\w\s*\+\+|\+\+\s*\w/, '++', '+= 1'], [/\w\s*--(?!\s*\d)|--\s*[A-Za-z_]/, '--', '-= 1']].forEach(([re, s, py]) => {
      const i = text.search(re);
      if (i >= 0) { const l = text.slice(0, i).split('\n').length - 1, c = i - text.slice(0, i).lastIndexOf('\n') - 1;
        add(ln + l, c, s.length, 'error', '"' + s + '" doesn\'t exist in Python', 'Write  ' + py.trim() + '  instead.'); }
    });
    const lit = /\b(true|false|null|none|undefined)\b/.exec(flat);
    if (lit) add(ln, at(new RegExp('\\b' + lit[1] + '\\b')), lit[1].length, 'warning', '"' + lit[1] + '" is not a Python value',
      'Python writes ' + ({true:'True', false:'False', null:'None', none:'None', undefined:'None'}[lit[1]]) + ' with a capital letter (unless ' + lit[1] + ' is your own variable).');
    if (/^print\s+[^\s(=]/.test(t)) add(ln, st.col, 5, 'error', 'print needs brackets', 'Write  print(…)  around what you want to show.');
    if (/^\d[\w.]*\s*=[^=]/.test(t)) add(ln, st.col, t.indexOf('='), 'error', 'A value can\'t be stored into a number', 'The name goes on the left of =, for example  x = 5.');
    if (/[+\-*/%<>=,]\s*$/.test(t)) add(ln, flat.trimEnd().length - 1, 1, 'error', 'The line ends with "' + t.slice(-1) + '"', 'Something is missing after it, or remove it.');
    if (/;\s*$/.test(t)) add(ln, flat.trimEnd().length - 1, 1, 'warning', 'Python lines don\'t need ";"', 'Remove the semicolon.');
    if (!HEADERS.includes(kw)) {
      if (/\{\s*$/.test(t) && !/=\s*\{\s*$/.test(t)) add(ln, st.col, t.length, 'warning', 'Python doesn\'t use { } for blocks', 'End the line with ":" and indent the lines inside instead.');
      return null;
    }
    // Block openers: if / while / for / def ... The ":" is the first one outside brackets; "if x: y = 1" is a one-line block.
    let colonAt = -1;
    for (let i = 0, d = 0; i < flat.length; i++) {
      const ch = flat[i];
      if ('([{'.includes(ch)) d++; else if (')]}'.includes(ch)) d--; else if (ch === ':' && !d) { colonAt = i; break; }
    }
    const colon = colonAt >= 0, opens = colon && !flat.slice(colonAt + 1).trim();
    if (!colon) {
      const brace = /\{\s*$/.test(t);
      add(ln, flat.trimEnd().length - 1, 1, 'error', 'Missing ":" at the end of the "' + kw + '" line',
        brace ? 'Python uses ":" and indentation instead of {. Replace { with :.' : 'Lines starting with ' + kw + ' end with a colon, for example  ' +
          ({if:'if x > 3:', elif:'elif x > 3:', else:'else:', while:'while True:', for:'for i in range(10):', def:'def name():', class:'class Name:',
            try:'try:', except:'except:', finally:'finally:', with:'with x:'}[kw]));
    }
    if (['if', 'elif', 'while'].includes(kw)) {
      // a single = in a condition (outside brackets)
      let depth = 0;
      const body = colon ? flat.slice(0, colonAt) : flat;
      for (let i = st.col + kw.length; i < body.length; i++) {
        const ch = body[i];
        if ('([{'.includes(ch)) depth++; else if (')]}'.includes(ch)) depth--;
        else if (ch === '=' && !depth && !'=!<>'.includes(body[i - 1]) && body[i + 1] !== '=') {
          add(ln, i, 1, 'error', 'A single = in a condition',
            '= stores a value. To compare, write ==, for example  if x == 3:');
          break;
        }
      }
      if (/^(if|elif|while)\s*:?\s*$/.test(t)) add(ln, st.col, kw.length, 'error', '"' + kw + '" needs a condition', 'For example  ' + kw + ' x > 3:');
    }
    if (kw === 'for' && !/^for\s+.+\s+in\s+.+/.test(t)) add(ln, st.col, 3, 'error', 'A for loop needs "in"', 'For example  for i in range(10):');
    if (kw === 'def' && !/^def\s+[A-Za-z_]\w*\s*\(.*\)\s*(->.*)?:?\s*$/.test(t))
      add(ln, st.col, t.length, 'error', 'def needs a name and brackets', 'For example  def drive_square():  or  def turn(angle):');
    return opens ? {line:ln, col:st.col, kw} : null;
  }

  // ---------- compiler errors (uploading) ----------
  const COMPILE = [
    [/invalid syntax/i, 'Python could not read this line', 'Look for a missing bracket, quote, ":" or operator on this line or the one above.'],
    [/unexpected indent/i, 'This line is indented too far', 'Line it up with the line above, or indent the line above it with ":" first.'],
    [/unindent (doesn't|does not) match/i, 'The indentation doesn\'t line up', 'Use exactly 4 spaces per level so the line matches the block it belongs to.'],
    [/expected an indented block/i, 'Something must be indented here', 'The line after a ":" must be indented 4 more spaces. Write  pass  if nothing should happen.'],
    [/'return' outside function/i, '"return" can only be used inside def', 'Remove it, or move it into a function.'],
    [/'break' outside loop|'continue' outside loop/i, '"break" and "continue" only work inside a loop', 'Move it inside a while or for loop.'],
    [/can't assign to (literal|expression|function call)/i, 'Something on the left of = can\'t hold a value', 'Only a name (or list item) can go on the left of =. To compare, use ==.'],
    [/positional arg after keyword arg|non-keyword arg after keyword arg/i, 'Inputs are in the wrong order', 'Put plain inputs first, then name=value inputs.'],
    [/name reused for argument|duplicate argument/i, 'Two inputs of a function have the same name', 'Give each input of the def its own name.'],
    [/invalid micropython decorator/i, 'This @decorator doesn\'t work on the hub', 'Remove the line starting with @.'],
    [/identifier redefined as (global|nonlocal)/i, 'A name is used before "global"', 'Put the global line at the top of the function.']
  ];
  function explainCompile(message, src) {
    const text = String(message), m = /line (\d+)/.exec(text), line = m ? +m[1] : null;
    const last = text.trim().split('\n').pop().replace(/^\s*(Compile error:\s*)?/, '');
    const hit = COMPILE.find(c => c[0].test(text));
    // Our own checker usually knows more about the line
    const p = line ? python(src).find(x => x.sev === 'error' && Math.abs(x.line - line) <= 1) : null;
    if (p) return {line:p.line, col:p.col, msg:p.msg, hint:p.hint, raw:last};
    return {line, msg:hit ? hit[1] : last, hint:hit ? hit[2] : 'Check this line for a typo.', raw:last};
  }

  // ---------- errors while running on the hub ----------
  const RUNTIME = [
    [/OSError:.*(ENODEV|\[Errno 19\])/, 'A motor or sensor is not connected', 'Nothing is plugged into a port the program uses, or it is a different kind of device. Check the ports on the hub.'],
    [/OSError:.*(ETIMEDOUT|\[Errno 110\])/, 'A device stopped answering', 'Check the cable of the motor or sensor, and that the hub battery is charged.'],
    [/OSError:.*(EIO|\[Errno 5\])/, 'A device could not be read', 'Unplug and re-plug the motor or sensor, then try again.'],
    [/OSError:.*(EBUSY|\[Errno 16\])/, 'A port is already in use', 'The same port is set up twice (for example by the path plan and by a motor block). Use it in one place.'],
    [/ZeroDivisionError/, 'Division by zero', 'Something is divided by 0. Check the value you divide by (a sensor or variable can be 0).'],
    [/ValueError: math domain error/, 'Impossible maths', 'For example sqrt of a negative number, log of 0 or less, or asin/acos of something outside −1…1.'],
    [/ValueError:.*(invalid syntax for (integer|number)|could not convert)/, 'Text can\'t be turned into a number', 'int() and float() only work on text that looks like a number, like "42".'],
    [/NameError: name '(\w+)'/, 'Unknown name "$1"', '$1 is used before it gets a value, or it is misspelled. Set it first (for example a "set $1 to" block).'],
    [/TypeError: unsupported types for __(add|sub|mul|truediv)__: '(\w+)', '(\w+)'/, 'Can\'t combine $2 and $3', 'Text and numbers can\'t be mixed in maths. Use str(x) to make text or int(x) / float(x) to make a number.'],
    [/TypeError: can't convert (\w+) to (\w+)/, 'Can\'t turn $1 into $2', 'Use str(x) when joining a number to text.'],
    [/TypeError: function takes (\d+) positional arguments but (\d+) were given/, 'Wrong number of inputs', 'The function expects $1 inputs but got $2. Check the brackets of this call.'],
    [/TypeError: '(\w+)' object (isn't|is not) callable/, 'A $1 is used like a function', 'Remove the ( ) after it, or check that a variable doesn\'t have the same name as a function.'],
    [/TypeError: '(\w+)' object (isn't|is not) subscriptable/, 'A $1 is used like a list', 'Only lists can be followed by [ ].'],
    [/TypeError/, 'A value of the wrong kind', 'A function got text where it needed a number (or the other way round).'],
    [/AttributeError: '(\w+)' object has no attribute '(\w+)'/, '$1 has no "$2"', 'Check the spelling after the dot, and that the right device is used.'],
    [/IndexError/, 'A list item that doesn\'t exist', 'The list is shorter than the position asked for. Positions in blocks start at 1.'],
    [/KeyError/, 'A key that doesn\'t exist', 'Check the spelling of the name in [ ].'],
    [/MemoryError/, 'The hub ran out of memory', 'The program is too big. Use fewer or shorter paths, or split it into smaller programs.'],
    [/ImportError|no module named/i, 'A module is not on the hub', 'Pybricks only has its own modules (pybricks, umath, urandom, ...), plus fll_paths, which this app sends along. Check the spelling of the import.'],
    [/StallError/, 'The robot got stuck', 'Stall detection stopped the path. Check for obstacles or lower the speed.'],
    [/RecursionError|maximum recursion depth/, 'A function calls itself too often', 'Check that a My Block doesn\'t call itself without an end.'],
    [/RuntimeError/, 'The program stopped with an error', 'Read the last line above for the reason.']
  ];
  // LEGO firmware, checked first: spike_compat.py stands in for Pybricks, and the hub compiles the program itself
  const RUNTIME_LEGO = [
    [/RuntimeError: The Xbox controller/, 'The Xbox controller only works with Pybricks firmware', 'Run this program on a hub with Pybricks firmware, or take the Xbox blocks out.'],
    [/incompatible \.mpy|no module named '?spike_compat/, 'The hub can\'t load the compiled helper', 'Switch off "LEGO hubs: send the helper and modules compiled" in Settings → Hub, then press ▶ again.'],
    [/ImportError: can't import name (\w+)/, '"$1" isn\'t available on LEGO firmware', 'The app\'s LEGO helper doesn\'t have $1. Do it another way, or run the program on a Pybricks hub.'],
    [/ImportError|no module named/i, 'A module is not on the hub', 'Programs can use the pybricks modules (the app\'s LEGO helper stands in for them), umath, urandom and fll_paths. Check the spelling of the import.'],
    [/AttributeError: '(\w+)' object has no attribute '(\w+)'/, '$1 has no "$2" here', 'Check the spelling after the dot. If it works on a Pybricks hub, the app\'s LEGO helper doesn\'t have $2: do it another way.'],
    [/MemoryError/, 'The hub ran out of memory', 'The LEGO hub compiles the program itself, which needs more memory. Switch off the block log (Settings → Hub), use fewer or shorter paths, or split the program.']
  ];
  function explainRuntime(lines, src) {
    const last = lines[lines.length - 1].trim();
    if (/^(SystemExit|KeyboardInterrupt)/.test(last)) return null;
    let line = null;
    // LEGO firmware: File "/flash/program/3/program.py" (the shim's and modules' own frames are skipped)
    lines.forEach(l => { const m = /File "(?:main\.py|__main__|(?:[^"]*\/)?program\.py)", line (\d+)/.exec(l); if (m) line = +m[1]; });
    // LEGO firmware compiles on the hub, so syntax errors arrive here: explain them like compile errors
    if (/^(SyntaxError|IndentationError)\b/.test(last)) {
      const hit = COMPILE.find(c => c[0].test(last));
      return {line, msg:hit ? hit[1] : 'Python could not read this line', hint:hit ? hit[2] : 'Look for a missing bracket, quote, ":" or wrong indentation on this line or the one above.', raw:last};
    }
    const lego = typeof Firmware !== 'undefined' && Firmware.lego();
    for (const [re, msg, hint] of (lego ? RUNTIME_LEGO.concat(RUNTIME) : RUNTIME)) {
      const m = re.exec(last);
      if (m) { const f = (s) => s.replace(/\$(\d)/g, (_, i) => m[i] || ''); return {line, msg:f(msg), hint:f(hint), raw:last}; }
    }
    return {line, msg:'The program stopped with an error', hint:'The last line of the message above says what went wrong.', raw:last};
  }

  // Text for the hub console: what, where (with the line of code), and how to fix it
  function format(d, src) {
    if (!d) return '';
    const code = d.line && src ? String(src).split('\n')[d.line - 1] : null;
    return '⚠ ' + d.msg + (d.line ? ' (line ' + d.line + ')' : '') + '\n' +
      (code !== null && code !== undefined ? '    ' + code.trim() + '\n' : '') +
      '  Fix: ' + d.hint + '\n';
  }

  // Watch hub output for a traceback; report(explanation, line) when its last line arrives
  function watcher(getCode, report) {
    let buf = '', tb = null;
    return (text) => {
      buf += text;
      const parts = buf.split('\n');
      buf = parts.pop();
      parts.forEach(l => {
        if (/^Traceback \(most recent call last\)/.test(l)) { tb = [l]; return; }
        if (!tb) return;
        tb.push(l);
        if (l && !/^\s/.test(l)) { const src = getCode(), d = explainRuntime(tb, src); tb = null; if (d) report(d, src); }
      });
    };
  }

  return {python, explainCompile, explainRuntime, format, watcher};
})();
