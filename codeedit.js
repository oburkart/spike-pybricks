/* Python editor: line numbers, current line, syntax colours taken from the block categories, indent guides,
   indent/comment keys and a status bar. It wraps an existing <textarea>, so the rest of the app keeps using
   .value and its input events. Loaded after the blocks (for COL) and before app.js. */
const PyHighlight = (() => {
  // Block colours, darkened so they read as text on the canvas background
  const shade = (hex, f) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - f)).toString(16).padStart(2, '0')).join('');
  const DARK = {control:.35, myblocks:.15, pybricks:.1, operators:.3, motors:.15, movement:.15, paths:.15, sensors:.4,
    light:.1, sound:.15, xbox:.1, events:.45, variables:.3};
  const css = Object.keys(DARK).filter(k => COL[k]).map(k => '.ce-c-' + k + '{color:' + shade(COL[k], DARK[k]) + '}').join('');
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const KW = {};
  ['if','elif','else','while','for','break','continue','pass','raise','try','except','finally','with','global','nonlocal','del','yield','assert']
    .forEach(w => { KW[w] = 'control'; });
  ['def','return','class','lambda'].forEach(w => { KW[w] = 'myblocks'; });
  ['import','from','as'].forEach(w => { KW[w] = 'pybricks'; });
  ['and','or','not','in','is','True','False','None'].forEach(w => { KW[w] = 'operators'; });
  const NAMES = [
    [/^(motor_[A-F]|speed_[A-F]|Motor)$/, 'motors'],
    [/^(drive|drive_speed|MM_PER_ROT|DriveBase)$/, 'movement'],
    [/^(robot|Robot|Path|PATHS|SEQUENCE|path_start|drive_to|pose)$/, 'paths'],
    [/^(sensor_[A-F]|timer|sonic|StopWatch|ColorSensor|UltrasonicSensor|ForceSensor)$/, 'sensors'],
    [/^(xbox|XboxController)$/, 'xbox'],
    [/^(hub|PrimeHub|wait|umath|urandom|math|random|pybricks)$/, 'pybricks'],
    [/^(Port|Direction|Button|Color|Icon|Side|Axis|Stop)$/, 'events'],
    [/^(print|range|len|int|float|str|abs|round|min|max|list|dict|set|tuple|sorted|enumerate|isinstance|super|SystemExit|Exception)$/, 'builtin']
  ];
  const HUB = {display:'light', light:'light', speaker:'sound', imu:'sensors', buttons:'sensors', battery:'pybricks', system:'pybricks'};
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const sp = (cls, s) => '<span class="' + cls + '">' + esc(s) + '</span>';

  function html(src) {
    let out = '', i = 0, prev = '', prevName = '', lineStart = true;
    const n = src.length;
    while (i < n) {
      const ch = src[i];
      if (lineStart) {
        lineStart = false;
        let j = i; while (j < n && src[j] === ' ') j++;
        const g = Math.floor((j - i) / 4);
        out += '<span class="ce-ig">    </span>'.repeat(g) + ' '.repeat(j - i - g * 4);
        i = j; continue;
      }
      if (ch === '\n') { out += '\n'; i++; lineStart = true; continue; }
      if (ch === ' ' || ch === '\t' || ch === '\r') { out += ch; i++; continue; }
      if (ch === '#') { let j = src.indexOf('\n', i); if (j < 0) j = n; out += sp('ce-com', src.slice(i, j)); i = j; continue; }
      if (ch === '"' || ch === "'") {
        const q = src.substr(i, 3) === ch + ch + ch ? ch + ch + ch : ch;
        let j = i + q.length;
        while (j < n) {
          if (src[j] === '\\') { j += 2; continue; }
          if (src.startsWith(q, j)) { j += q.length; break; }
          if (q.length === 1 && src[j] === '\n') break;
          j++;
        }
        out += sp('ce-str', src.slice(i, j)); i = j; prev = 's'; continue;
      }
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || '') && !/\w/.test(prev))) {
        let j = i + 1; while (j < n && /[0-9a-fA-FxX._]/.test(src[j])) j++;
        if (/[eE]/.test(src[j - 1] || '') && /[-+]/.test(src[j] || '')) { j++; while (j < n && /[0-9]/.test(src[j])) j++; }
        out += sp('ce-c-operators', src.slice(i, j)); i = j; prev = '0'; continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        let j = i + 1; while (j < n && /\w/.test(src[j])) j++;
        const w = src.slice(i, j);
        let k = j; while (k < n && src[k] === ' ') k++;
        let cls = null;
        if (prev === '.') cls = prevName === 'hub' && HUB[w] ? 'ce-c-' + HUB[w] : (src[k] === '(' ? 'ce-fn' : 'ce-attr');
        else if (KW[w]) cls = 'ce-c-' + KW[w] + ' ce-kw';
        else if (prevName === 'def' || prevName === 'class') cls = 'ce-c-myblocks ce-def';
        else {
          const m = NAMES.find(r => r[0].test(w));
          if (m) cls = m[1] === 'builtin' ? 'ce-builtin' : 'ce-c-' + m[1];
          else if (src[k] === '(') cls = 'ce-fn';
        }
        out += cls ? sp(cls, w) : esc(w);
        i = j; prev = 'a'; prevName = w; continue;
      }
      out += esc(ch); i++; prev = ch;
    }
    return out;
  }
  return {html};
})();

const CodeEditor = (() => {
  const desc = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');

  function attach(ta) {
    const box = document.createElement('div');
    box.className = 'ce';
    box.innerHTML = '<div class="ce-body"><div class="ce-gutter"><div class="ce-nums"></div></div>' +
      '<div class="ce-main"><div class="ce-line"></div><pre class="ce-hl" aria-hidden="true"></pre><div class="ce-sq"></div>' +
      '<span class="ce-measure" aria-hidden="true">MMMMMMMMMM</span></div></div><div class="ce-probs" hidden></div>' +
      '<div class="ce-status"><span class="ce-pos"></span><span class="ce-count"></span><span class="ce-msg"></span><span class="ce-note" hidden></span><span>Python · Spaces: 4</span></div>';
    ta.parentNode.insertBefore(box, ta);
    box.querySelector('.ce-main').appendChild(ta);
    ta.spellcheck = false; ta.setAttribute('wrap', 'off');
    const q = (c) => box.querySelector(c), nums = q('.ce-nums'), hl = q('.ce-hl'), band = q('.ce-line'), pos = q('.ce-pos'), msg = q('.ce-msg');
    const sq = q('.ce-sq'), probsEl = q('.ce-probs'), countEl = q('.ce-count'), measure = q('.ce-measure'), noteEl = q('.ce-note');
    let count = -1, curLine = -1, ext = null, problems = [], lintT = null;
    const raw = () => desc.get.call(ta);
    const metric = (p) => parseFloat(getComputedStyle(ta)[p]) || 0;
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

    // Problems: the Python checker (diagnose.js) plus one from outside (mark(), e.g. "can't become blocks")
    const all = () => ext ? problems.concat([ext]) : problems;
    function gutter() {
      const worst = {};
      all().forEach(p => { if (worst[p.line] !== 'err') worst[p.line] = p.sev === 'error' ? 'err' : 'warn'; });
      let h = '';
      for (let i = 1; i <= count; i++) h += '<div' + (worst[i] ? ' class="' + worst[i] + '"' : '') + '>' + i + '</div>';
      nums.innerHTML = h; curLine = -1;
    }
    // Wavy underlines (monospace: column × character width)
    function squiggles() {
      const cw = measure.getBoundingClientRect().width / 10 || 8, lh = metric('lineHeight'), pt = metric('paddingTop'), pl = metric('paddingLeft');
      sq.innerHTML = all().filter(p => !p.ext).map(p => '<div class="ce-squig ' + (p.sev === 'error' ? 'err' : 'warn') + '" style="left:' +
        (pl + p.col * cw) + 'px;top:' + (pt + p.line * lh - 4) + 'px;width:' + Math.max(cw, p.len * cw) + 'px"></div>').join('');
    }
    // Clickable list under the editor; jumps to the problem
    function list() {
      const L = all();
      probsEl.hidden = !L.length;
      probsEl.innerHTML = L.map((p, i) => '<div data-i="' + i + '" class="' + (p.sev === 'error' ? 'err' : 'warn') + '"><span class="ce-pi">' +
        (p.sev === 'error' ? '⛔' : '⚠') + '</span><b>Ln ' + p.line + (p.ext ? '' : ', Col ' + (p.col + 1)) + '</b> ' + esc(p.msg) +
        (p.hint ? '<span class="ce-fix">Fix: ' + esc(p.hint) + '</span>' : '') + '</div>').join('');
      probsEl.querySelectorAll('[data-i]').forEach(d => { d.onclick = () => jump(L[+d.dataset.i]); });
      const e = L.filter(p => p.sev === 'error').length, w = L.length - e;
      countEl.textContent = L.length ? (e ? '⛔ ' + e : '') + (e && w ? '  ' : '') + (w ? '⚠ ' + w : '') : '✓ No problems';
      countEl.className = 'ce-count' + (e ? ' err' : w ? ' warn' : '');
    }
    function jump(p) {
      const lines = raw().split('\n'), start = lines.slice(0, p.line - 1).reduce((s, l) => s + l.length + 1, 0) + (p.col || 0);
      ta.focus(); ta.setSelectionRange(start, start + (p.ext ? 0 : p.len));
      ta.scrollTop = Math.max(0, (p.line - 3) * metric('lineHeight'));
    }
    function lint() {
      problems = typeof Diagnose !== 'undefined' ? Diagnose.python(raw()) : [];
      gutter(); squiggles(); list(); caret();
    }
    function sync() {
      hl.style.transform = sq.style.transform = 'translate(' + (-ta.scrollLeft) + 'px,' + (-ta.scrollTop) + 'px)';
      nums.style.transform = 'translateY(' + (-ta.scrollTop) + 'px)';
      if (curLine >= 0) band.style.top = (metric('paddingTop') + curLine * metric('lineHeight') - ta.scrollTop) + 'px';
    }
    function caret() {
      const v = raw(), s = ta.selectionStart, before = v.slice(0, s), line = before.split('\n').length - 1;
      pos.textContent = 'Ln ' + (line + 1) + ', Col ' + (s - before.lastIndexOf('\n'));
      if (line !== curLine) {
        if (nums.children[curLine]) nums.children[curLine].classList.remove('cur');
        curLine = line;
        if (nums.children[line]) nums.children[line].classList.add('cur');
      }
      // The status bar explains the problem on the cursor's line
      const here = all().find(p => p.line === line + 1);
      msg.textContent = here ? here.msg + (here.hint ? ' — ' + here.hint : '') : '';
      band.style.height = metric('lineHeight') + 'px';
      band.style.display = ta.selectionStart === ta.selectionEnd ? '' : 'none';
      sync();
    }
    function paint() {
      const v = raw();
      hl.innerHTML = PyHighlight.html(v) + '\n ';
      const n = v.split('\n').length;
      if (n !== count) { count = n; gutter(); }
      caret();
      clearTimeout(lintT); lintT = setTimeout(lint, 250);
    }
    // Programmatic .value changes repaint too
    Object.defineProperty(ta, 'value', {configurable:true, get() { return raw(); }, set(v) { desc.set.call(this, v); paint(); }});

    // Edits go through insertText so the browser's undo keeps working
    function insert(text) {
      ta.focus();
      const ok = text ? document.execCommand('insertText', false, text) : document.execCommand('delete');
      if (!ok) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input', {bubbles:true})); }
    }
    // Apply fn to every line touched by the selection, then select those lines
    function editLines(fn) {
      const v = raw(), s = ta.selectionStart, e = ta.selectionEnd;
      const a = v.lastIndexOf('\n', s - 1) + 1;
      let b = v.indexOf('\n', (e > s && v[e - 1] === '\n') ? e - 1 : e); if (b < 0) b = v.length;
      const lines = v.slice(a, b).split('\n'), neu = fn(lines).join('\n');
      ta.setSelectionRange(a, b); insert(neu);
      ta.setSelectionRange(a, a + neu.length);
    }
    // Suggestions, the argument tip, automatic imports and closing brackets and quotes (pyassist.js).
    // Its keydown runs before the editor keys below, so it can take Enter and Tab while its list is open.
    let noteT = null;
    const note = (text) => { noteEl.textContent = text; noteEl.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { noteEl.hidden = true; }, 5000); };
    if (typeof PyAssist !== 'undefined') PyAssist.attach(ta, {insert, raw, metric, measure, note});

    ta.addEventListener('keydown', (e) => {
      const v = raw(), s = ta.selectionStart, en = ta.selectionEnd, ls = v.lastIndexOf('\n', s - 1) + 1;
      const multi = v.slice(s, en).includes('\n');
      if (e.key === 'Tab') {
        e.preventDefault();
        if (e.shiftKey) editLines(L => L.map(l => l.replace(/^ {1,4}/, '')));
        else if (multi) editLines(L => L.map(l => l ? '    ' + l : l));
        else insert('    '.slice((s - ls) % 4));
      } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        const line = v.slice(ls, s), ind = line.match(/^ */)[0];
        insert('\n' + ind + (line.replace(/#.*$/, '').trimEnd().endsWith(':') ? '    ' : ''));
      } else if (e.key === 'Backspace' && s === en && s > ls && /^ +$/.test(v.slice(ls, s))) {
        e.preventDefault();
        ta.setSelectionRange(s - (((s - ls) % 4) || 4), s); insert('');
      } else if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        editLines(L => {
          const off = L.filter(l => l.trim()).every(l => /^\s*#/.test(l));
          const ind = Math.min(...L.filter(l => l.trim()).map(l => l.match(/^ */)[0].length), 1e9);
          return L.map(l => !l.trim() ? l : off ? l.replace(/^(\s*)# ?/, '$1') : l.slice(0, ind) + '# ' + l.slice(ind));
        });
      }
    });
    ta.addEventListener('input', paint);
    ta.addEventListener('scroll', sync);
    document.addEventListener('selectionchange', () => { if (document.activeElement === ta) caret(); });
    paint();

    const api = {
      // An extra problem from outside the checker (null clears it), e.g. a line that can't become blocks
      mark(line, text, hint) {
        ext = line ? {line, col:0, len:0, sev:'error', msg:text || 'Problem on this line', hint:hint || '', ext:true} : null;
        gutter(); squiggles(); list(); caret();
      },
      problems:() => all(),
      refresh: paint
    };
    ta.editor = api;
    return api;
  }
  return {attach};
})();

['pyText', 'spCode'].forEach(id => { const t = document.getElementById(id); if (t) CodeEditor.attach(t); });
