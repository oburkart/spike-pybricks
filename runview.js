/* Run view: while a block program runs with the block log on, the block the robot is running is highlighted on the
   canvas, and blocks where something went wrong get a "?" icon that explains it (a motor stalled, or the gyro and
   the wheels disagree on how far the robot turned, which means it was knocked or slipped).
   The same issue on the same block in more runs of an unchanged program goes from "might" to "likely" to
   "very likely". Counts are kept per program and start again when its code changes. */
const RunView = (() => {
  const KEY = 'runIssues';
  let run = null, pend = null, lit = null, raf = 0;

  // ---------- "?" icon on a flagged block ----------
  const ISSUE = new Blockly.icons.IconType('run_issue');
  class IssueIcon extends Blockly.icons.Icon {
    constructor(block) { super(block); this.items = []; this.dot = null; }
    getType() { return ISSUE; }
    getSize() { return new Blockly.utils.Size(18, 18); }
    getWeight() { return 5; }
    isShownWhenCollapsed() { return true; }
    initView(pointerdown) {
      if (this.svgRoot) return;
      super.initView(pointerdown);
      const svg = Blockly.utils.dom.createSvgElement, S = Blockly.utils.Svg;
      this.dot = svg(S.CIRCLE, {class:'run-issue', r:'8.5', cx:'9', cy:'9'}, this.svgRoot);
      svg(S.TEXT, {class:'run-issue-q', x:'9', y:'13', 'text-anchor':'middle'}, this.svgRoot).appendChild(document.createTextNode('?'));
      this.paint();
    }
    setItems(items) { this.items = items; this.paint(); }
    // Colour by stage: might (yellow), likely (orange), very likely (red); an error is purple
    paint() { if (this.dot) this.dot.setAttribute('class', 'run-issue ' + stage(this.items)); }
    onClick() { show(this.items, this.svgRoot); }
  }

  // ---------- history of issues per program ----------
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const store = (all) => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {} };
  function saveCounts() { const all = load(); all[run.pid] = {sig:run.sig, counts:run.counts}; store(all); }

  // ---------- wording ----------
  const cause = (n) => n >= 3 ? 'very likely caused' : n === 2 ? 'likely caused' : 'might have caused';
  const was = (n) => n >= 3 ? 'was very likely' : n === 2 ? 'was likely' : 'might have been';
  function explain(k, code, n) {
    if (k === 'e') return 'This block stopped the program with an error: ' + code;
    if (k === 'd') return 'The drive base stalled, which ' + cause(n) + ' the drive path to be off.';
    if (k === 'h') return 'The gyro and the wheels disagree by ' + Math.abs(parseInt(code.slice(1), 10)) + '° on how far the robot turned, ' +
      'so the robot ' + was(n) + ' knocked or its wheels slipped, which puts it off its path.';
    const p = k.slice(1);
    return run.drive.includes(p)
      ? RobotPorts.title(p, 'Motor') + ' (a drive wheel) stalled, which ' + cause(n) + ' the drive path to be off.'
      : RobotPorts.title(p, 'Motor') + ' stalled, which ' + cause(n) + ' the arm or attachment on port ' + p + ' to not finish its move.';
  }
  function stage(items) {
    if (items.some(i => i.k === 'e')) return 'err';
    const n = Math.max(0, ...items.map(i => i.n));
    return n >= 3 ? 'lv3' : n === 2 ? 'lv2' : 'lv1';
  }
  const TITLE = {err:'This block stopped the program', lv3:'Very likely cause', lv2:'Likely cause', lv1:'Possible cause'};
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  // A small box next to the "?" (the rest of the editor stays usable); click elsewhere or Esc closes it
  function hide() { const p = document.getElementById('runPop'); if (p) p.remove(); document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', key); }
  const outside = (e) => { if (!e.target.closest('#runPop')) hide(); };
  const key = (e) => { if (e.key === 'Escape') hide(); };
  function show(items, anchor) {
    hide();
    const st = stage(items), p = document.createElement('div');
    p.id = 'runPop'; p.className = 'run-pop ' + st;
    p.innerHTML = '<div class="run-pop-head"><b>' + TITLE[st] + '</b><button class="icon-btn" data-x>&times;</button></div>' +
      items.map(i => '<div class="run-pop-item"><div>' + esc(i.msg) + '</div><div class="run-pop-sub">Block: ' + esc(i.text) +
        (i.info ? ' (' + esc(i.info) + ')' : '') + '</div>' + (i.k === 'e' ? '' : '<div class="run-pop-sub">Seen in ' + i.n + ' run' +
        (i.n === 1 ? '' : 's') + ' since the program last changed.</div>') + '</div>').join('');
    document.body.appendChild(p);
    p.querySelector('[data-x]').onclick = hide;
    const r = anchor.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight;
    let x = r.right + 8, y = r.top - 6;
    if (x + w > window.innerWidth - 8) x = Math.max(8, r.left - w - 8);
    y = Math.max(8, Math.min(y, window.innerHeight - h - 8));
    p.style.left = x + 'px'; p.style.top = y + 'px';
    setTimeout(() => { document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', key); });
  }

  // ---------- canvas ----------
  const here = () => run && typeof cur !== 'undefined' && cur && cur.id === run.pid && document.body.classList.contains('view-blocks');
  // Lines that arrive together (one Bluetooth packet) are drawn once per frame, newest wins, so the
  // highlight jumps to where the robot is instead of flashing through blocks it already finished
  function apply() {
    raf = 0;
    if (!here() || pend === lit) return;
    if (pend && !ws.getBlockById(pend)) return;   // a block of an imported program
    outline(pend); lit = pend;
  }
  function highlight(id) { pend = id; if (!raf) raf = requestAnimationFrame(apply); }
  // A yellow outline (style.css .runLit) instead of Blockly's embossed highlight
  function outline(id) {
    [lit, id].forEach((x, i) => { const b = x && ws.getBlockById(x), r = b && b.getSvgRoot(); if (r) Blockly.utils.dom[i ? 'addClass' : 'removeClass'](r, 'runLit'); });
  }
  function clearFlags() { ws.getAllBlocks(false).forEach(b => { if (b.getIcon(ISSUE)) b.removeIcon(ISSUE); }); }
  function flag(x, b) {
    const items = run.flagged.get(b.id) || [];
    const kinds = x.lv === 'e' ? ['e'] : x.codes.map(c => c[0] === 'h' ? 'h' : c);
    kinds.forEach((k, i) => {
      const key = b.id + '|' + k;
      if (k !== 'e' && !run.seen.has(key)) { run.seen.add(key); run.counts[key] = (run.counts[key] || 0) + 1; saveCounts(); }
      const it = {k, n:run.counts[key] || 1, msg:explain(k, x.lv === 'e' ? x.info : x.codes[i], run.counts[key] || 1), text:b.t, info:x.info};
      const j = items.findIndex(o => o.k === k);
      if (j >= 0) items[j] = it; else items.push(it);
      // "the drive base stalled" is replaced once the stalled motor is known
      if (k[0] === 's') { const d = items.findIndex(o => o.k === 'd'); if (d >= 0) items.splice(d, 1); }
    });
    run.flagged.set(b.id, items);
    const blk = here() && ws.getBlockById(b.id);
    if (!blk) return;
    let ic = blk.getIcon(ISSUE);
    if (!ic) { ic = new IssueIcon(blk); blk.addIcon(ic); }
    ic.setItems(items);
  }

  // ▶ pressed on a block program with the block log: code is what was sent, map comes from the generator
  function start(pid, code, map, drivePorts) {
    hide(); clearFlags(); outline(null); lit = pend = null;
    const all = load(), sig = hash(code);
    if (!all[pid] || all[pid].sig !== sig) { all[pid] = {sig, counts:{}}; store(all); }
    run = {pid, sig, map, drive:drivePorts || [], counts:all[pid].counts, seen:new Set(), flagged:new Map()};
  }
  function event(x, b) {
    if (!run || !b || !b.id) return;
    if (x.lv === 'g') highlight(b.id);
    if ((x.lv === 'w' && x.codes.length) || x.lv === 'e') flag(x, b);
  }
  function finish() { if (raf) cancelAnimationFrame(raf); raf = 0; pend = null; if (lit) { outline(null); lit = null; } }
  function stop() { finish(); run = null; }

  return {start, event, finish, stop};
})();
