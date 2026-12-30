/* Hub console: colour-coded rows with timestamps, filters and sorting, plus the saved log of the last run.
   Rows come from the app (sys / err messages), from what the program prints, and from the block log: with block
   logging on, the program prints "@@L n t ms level skipped info" after every block (generator.js), and the
   block's text, category and depth come from the map made together with the program. */
const HubLog = (() => {
  const $ = (id) => document.getElementById(id);
  const SHOW = 3000;          // rows on screen
  const KEEP = 50000;         // rows kept for sorting and filtering
  const LOG_MAX = 2000000;    // characters in the saved run log (browser storage holds about 5 MB)
  const KEY = 'lastRunLog';
  const CAT_COL = Object.assign({}, COL, {paths:COL.paths || '#E6732E', wait:'#E0A800', print:'#8C9EFF', sys:'#7bb8ff', error:'#ff6b6b', other:'#999'});
  const CAT_NAME = {motors:'motor', movement:'move', paths:'path', sensors:'sensor', light:'light', sound:'sound', control:'control',
    events:'event', variables:'variable', lists:'list', myblocks:'my block', pybricks:'pybricks', xbox:'xbox', operators:'operator',
    wait:'wait', print:'print', sys:'app', error:'error', other:'other'};
  const LV = {o:'', w:'⚠ ', e:'✖ ', s:'▶ ', b:'', i:''};
  const LVW = {o:'ok', w:'WARN', e:'ERROR', s:'start', b:'', i:''};

  let rows = [], map = [], base = null, run = null, cats = new Set(), saveT = null, renderT = null, raf = 0, follow = true;
  let hidden = new Set(AppSettings.get('con.hidden', [])), sortBy = AppSettings.get('con.sort', 'run'),
      timeMode = AppSettings.get('con.time', 'both'), issues = AppSettings.get('con.issues', false);

  // ---------- text ----------
  const pad = (n, w) => String(n).padStart(w, '0');
  const clock = (w) => { const d = new Date(w); return pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2) + ':' + pad(d.getSeconds(), 2) + '.' + pad(d.getMilliseconds(), 3); };
  const rel = (r) => r === null || r === undefined ? '' : '+' + (r / 1000).toFixed(3) + ' s';
  const secs = (ms) => ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(2) + ' s';
  function stamp(x) {
    if (timeMode === 'none') return '';
    if (timeMode === 'rel') return rel(x.r);
    if (timeMode === 'clock') return clock(x.w);
    return (rel(x.r) ? rel(x.r) + '  ' : '') + clock(x.w);
  }
  function label(x) {
    if (x.n === undefined) return x.text;
    if (x.lv === 'b') return 'program started' + (x.info ? '  · ' + x.info : '');
    if (x.lv === 's') return '#' + x.n + ' ' + x.text;
    if (x.lv === 'e') return '#' + x.n + ' ' + x.text + '  · failed: ' + x.info;
    return '#' + x.n + ' ' + x.text + '  · ' + secs(x.d) + (x.info ? '  · ' + x.info : '') +
      (x.k ? '  (' + x.k + ' quicker repeat' + (x.k > 1 ? 's' : '') + ' not shown)' : '');
  }

  // ---------- rows ----------
  const visible = (x) => !hidden.has(x.cat) && (!issues || x.lv === 'w' || x.lv === 'e');
  function el(x) {
    const d = document.createElement('div');
    d.className = 'lg lv-' + x.lv;
    d.style.borderLeftColor = CAT_COL[x.cat] || CAT_COL.other;
    if (x.depth && sortBy !== 'slow') d.style.paddingLeft = (6 + x.depth * 14) + 'px';
    const s = stamp(x);
    if (s) { const t = document.createElement('span'); t.className = 'lg-t'; t.textContent = s; d.appendChild(t); }
    const c = document.createElement('span');
    c.className = 'lg-c'; c.textContent = CAT_NAME[x.cat] || x.cat; c.style.color = CAT_COL[x.cat] || CAT_COL.other;
    d.appendChild(c);
    d.appendChild(document.createTextNode(LV[x.lv] + label(x)));
    return d;
  }
  function ordered() {
    const v = rows.filter(visible);
    if (sortBy === 'stack') return v.filter(x => x.n).sort((a, b) => a.n - b.n).slice(0, SHOW);   // sort is stable: run order within a block
    if (sortBy === 'slow') return v.filter(x => x.n && (x.lv === 'o' || x.lv === 'w')).sort((a, b) => b.d - a.d).slice(0, SHOW);
    return v.slice(-SHOW);
  }
  function render() {
    clearTimeout(renderT); renderT = null;
    const o = $('conOut'), f = document.createDocumentFragment();
    ordered().forEach(x => f.appendChild(el(x)));
    o.textContent = ''; o.appendChild(f);
    if (sortBy === 'run') { follow = true; o.scrollTop = o.scrollHeight; } else o.scrollTop = 0;
  }
  function push(x) {
    $('console').hidden = false;
    rows.push(x);
    if (rows.length > KEEP) rows.splice(0, rows.length - KEEP);
    if (run && !run.cut) {
      const z = (x.text || '').length + (x.info || '').length + 60;
      if (run.size + z > LOG_MAX) run.cut = true; else { run.rows.push(x); run.size += z; }
      if (!saveT) saveT = setTimeout(save, 1000);
    }
    if (!cats.has(x.cat)) { cats.add(x.cat); chips(); }
    if (sortBy !== 'run') { if (!renderT) renderT = setTimeout(render, 300); return; }
    if (!visible(x)) return;
    const o = $('conOut');
    o.appendChild(el(x));
    while (o.childElementCount > SHOW) o.firstChild.remove();
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (follow) o.scrollTop = o.scrollHeight; });
  }
  const now = () => Date.now();
  const mk = (cat, lv, text) => ({w:now(), r:base === null ? null : now() - base, cat, lv, text});

  // Messages from the app: cls 'sys' (blue), 'err' (red); generator warnings are amber
  function add(text, cls) {
    String(text).replace(/\n$/, '').split('\n').forEach(l => {
      if (cls === 'err') push(mk('error', /^Warning/.test(l) ? 'w' : 'e', l));
      else push(mk(cls === 'sys' ? 'sys' : 'print', 'i', l));
    });
  }
  // One full line printed by the program
  // "@@L n t ms level skipped codes info" (generator.js). Start lines (g) only make a row for loops and ifs,
  // but every line goes to onEvent (runview.js highlights and flags the blocks).
  let onEvent = null;
  function hubLine(l) {
    const m = /^@@L (\d+) (-?\d+) (-?\d+) ([gobswe]) (\d+) (\S+) ?(.*)$/.exec(l);
    if (!m) { push(mk('print', 'i', l)); return; }
    const n = +m[1], t = +m[2];
    let lv = m[4];
    if (base === null || now() - t < base) base = now() - t;   // the hub's clock starts with the program
    const b = map[n] || {t:'block ' + n, c:'other', d:0};
    const x = {w:base + t, r:t, n, d:+m[3], lv, k:+m[5], info:m[7], cat:lv === 'b' ? 'sys' : b.c, depth:b.d, text:b.t,
      codes:m[6] === '-' ? [] : m[6].split(',')};
    if (onEvent) onEvent(x, b);
    if (lv === 'g') { if (!b.box) return; x.lv = 's'; }
    push(x);
  }

  // ---------- filters, sorting, timestamps ----------
  function chips() {
    const h = $('conChips');
    h.textContent = '';
    [...cats].sort((a, b) => (CAT_NAME[a] || a).localeCompare(CAT_NAME[b] || b)).forEach(c => {
      const s = document.createElement('span');
      s.className = 'con-chip' + (hidden.has(c) ? ' off' : '');
      s.textContent = '● ' + (CAT_NAME[c] || c);
      s.style.color = CAT_COL[c] || CAT_COL.other;
      s.title = 'Show or hide ' + (CAT_NAME[c] || c) + ' rows';
      s.onclick = () => { if (hidden.has(c)) hidden.delete(c); else hidden.add(c); AppSettings.set('con.hidden', [...hidden]); chips(); render(); };
      h.appendChild(s);
    });
  }

  // ---------- run log ----------
  function save() {
    clearTimeout(saveT); saveT = null;
    if (!run) return;
    try { localStorage.setItem(KEY, JSON.stringify(run)); } catch (e) {}
  }
  // (a log saved by the earlier console has no rows and is ignored)
  function stored() {
    if (run) return run;
    try { const r = JSON.parse(localStorage.getItem(KEY)); return r && Array.isArray(r.rows) ? r : null; } catch (e) { return null; }
  }
  function text(r) {
    let s = 'Program: ' + r.name + '\nStarted: ' + new Date(r.started).toLocaleString() + '\n\n';
    r.rows.forEach(x => {
      s += rel(x.r).padStart(12) + '  ' + clock(x.w) + '  ' + LVW[x.lv].padEnd(6) + (CAT_NAME[x.cat] || x.cat).padEnd(9) + ' ' +
        '  '.repeat(x.depth || 0) + label(x) + '\n';
    });
    return s + (r.cut ? '\n[log stopped here: it reached the size limit]\n' : '');
  }

  function clear() { rows = []; cats = new Set(); chips(); $('conOut').textContent = ''; follow = true; }
  // ▶ pressed: a new run log; logMap describes the numbered blocks (empty when block logging is off)
  let armed = false;   // startRun was called for the next start (▶ or Hub programs → run)
  function startRun(name, logMap) { map = logMap || []; base = null; run = {name, started:now(), size:0, cut:false, rows:[]}; armed = true; save(); }
  // The program started. Started on the hub itself (its buttons): a new run log, so the hub's clock isn't read
  // against the last run's. keepMap: it's the program ▶ sent last, so its block names still apply.
  function started(name, keepMap) {
    if (!armed) startRun(name || (run ? run.name : 'program'), keepMap ? map : []);
    armed = false;
    if (base === null) base = now();
  }
  function finished() {
    armed = false;
    if (!run) return;
    const r = run.rows, blocks = r.filter(x => x.n && (x.lv === 'o' || x.lv === 'w')).length,
          warn = r.filter(x => x.lv === 'w').length, err = r.filter(x => x.lv === 'e').length;
    add('Finished after ' + (base === null ? '?' : secs(now() - base)) + (map.length > 1 ? ' · ' + blocks + ' block steps logged' : '') +
      ' · ' + warn + ' warning' + (warn === 1 ? '' : 's') + ' · ' + err + ' error' + (err === 1 ? '' : 's') + '\n', 'sys');
    save();
  }

  function init() {
    $('conOut').addEventListener('scroll', () => { const o = $('conOut'); if (sortBy === 'run') follow = o.scrollHeight - o.scrollTop - o.clientHeight < 30; });
    $('conClear').onclick = clear;
    $('conClose').onclick = () => { $('console').hidden = true; };
    const big = (on) => { $('console').classList.toggle('big', on); $('conBig').title = on ? 'Shrink the console' : 'Expand the console'; };
    big(AppSettings.get('con.big', false));
    $('conBig').onclick = () => { const on = !$('console').classList.contains('big'); AppSettings.set('con.big', on); big(on); };
    $('conSort').value = sortBy; $('conTime').value = timeMode; $('conIssues').checked = issues;
    $('conSort').onchange = () => { sortBy = $('conSort').value; AppSettings.set('con.sort', sortBy); render(); };
    $('conTime').onchange = () => { timeMode = $('conTime').value; AppSettings.set('con.time', timeMode); render(); };
    $('conIssues').onchange = () => { issues = $('conIssues').checked; AppSettings.set('con.issues', issues); render(); };
    $('conLast').onclick = () => {
      const r = stored();
      if (!r) { add('No program has been run yet.\n', 'sys'); return; }
      rows = r.rows.slice(); cats = new Set(rows.map(x => x.cat)); chips(); render();
      $('console').hidden = false;
    };
    $('conSave').onclick = () => {
      const r = stored();
      if (!r) { add('No program has been run yet.\n', 'sys'); return; }
      download(safeName(r.name) + '-log.txt', text(r));
    };
    window.addEventListener('beforeunload', save);
  }

  return {init, add, hubLine, clear, startRun, started, finished, set onEvent(f) { onEvent = f; }, get armed() { return armed; },
    // hub time (ms since the program started) -> this computer's clock, from the fastest line so far
    hubToWall:(t) => base === null ? null : base + t};
})();
