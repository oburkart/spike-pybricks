/* Path blocks: draw a route on the field, the robot drives it point to point using the gyro.
   Field coordinates are mm from the top-left corner, x right, y down.
   Heading 0 faces +x (right) and grows clockwise, the same as Pybricks. */
COL.paths = '#E6732E';
const PATH_FIELD = {w:2362, h:1143};          // FLL mat
const PATH_START = {x:150, y:150, h:0};
const ROBOT = {l:160, w:130};

const parsePath = (s) => { try { const p = JSON.parse(s); return {pts:Array.isArray(p.pts) ? p.pts : [], rev:!!p.rev}; } catch (e) { return {pts:[], rev:false}; } };
const wrapDeg = (a) => ((a + 180) % 360 + 360) % 360 - 180;

function pathEnd(p, start) {
  if (!p.pts.length) return start;
  const a = p.pts.length > 1 ? p.pts[p.pts.length - 2] : [start.x, start.y], b = p.pts[p.pts.length - 1];
  if (a[0] === b[0] && a[1] === b[1]) return {x:b[0], y:b[1], h:start.h};
  return {x:b[0], y:b[1], h:wrapDeg(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI + (p.rev ? 180 : 0))};
}

// Robot pose when this block starts: walk up through earlier path blocks to the nearest "set position"
function poseBefore(block) {
  for (let b = block.getPreviousBlock(); b; b = b.getPreviousBlock()) {
    if (b.type === 'path_start') return {x:+b.getFieldValue('X'), y:+b.getFieldValue('Y'), h:+b.getFieldValue('H')};
    if (b.type === 'path_drive') { const p = parsePath(b.getFieldValue('PATH')); if (p.pts.length) return pathEnd(p, poseBefore(b)); }
  }
  return Object.assign({}, PATH_START);
}

const PathEditor = (() => {
  const W = 1000, K = W / PATH_FIELD.w, H = Math.round(PATH_FIELD.h * K);
  let bg = null;
  const setBg = (url) => { const im = new Image(); im.onload = () => { bg = im; if (redraw) redraw(); }; im.src = url; };
  let redraw = null;
  try { const u = localStorage.getItem('pathFieldImage'); if (u) setBg(u); } catch (e) {}

  function robot(ctx, x, y, h, col) {
    ctx.save(); ctx.translate(x * K, y * K); ctx.rotate(h * Math.PI / 180);
    ctx.strokeStyle = col; ctx.lineWidth = 2;
    ctx.strokeRect(-ROBOT.l / 2 * K, -ROBOT.w / 2 * K, ROBOT.l * K, ROBOT.w * K);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ROBOT.l / 2 * K + 8, 0); ctx.stroke();
    ctx.restore();
  }
  function line(ctx, pts, col, w) {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p[0] * K, p[1] * K) : ctx.moveTo(p[0] * K, p[1] * K)); ctx.stroke();
  }

  // others: [[x,y],...] polylines of the other path blocks, drawn faded for reference
  function open(path, start, others) {
    return new Promise((resolve) => {
      const pts = path.pts.map(p => p.slice());
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10000;display:flex;align-items:center;justify-content:center';
      ov.innerHTML = '<div style="background:#fff;color:#222;border-radius:10px;padding:12px;font:14px system-ui,sans-serif;max-width:96vw">' +
        '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><b>Draw path</b>' +
        '<span style="color:#666">Click to add a point, drag to move it, right-click to delete.</span>' +
        '<label><input type="checkbox" data-k="rev"> Drive backward</label>' +
        '<button data-k="undo">Undo point</button><button data-k="clear">Clear</button>' +
        '<label>Field image <input type="file" accept="image/*" data-k="img"></label>' +
        '<span style="flex:1"></span><button data-k="cancel">Cancel</button><button data-k="ok">Done</button></div>' +
        '<canvas width="' + W + '" height="' + H + '" style="display:block;max-width:100%;cursor:crosshair;border:1px solid #bbb"></canvas>' +
        '<div data-k="info" style="color:#444;margin-top:6px"></div></div>';
      document.body.appendChild(ov);
      const q = (k) => ov.querySelector('[data-k="' + k + '"]');
      const cv = ov.querySelector('canvas'), ctx = cv.getContext('2d');
      q('rev').checked = path.rev;
      let drag = -1;

      redraw = () => {
        ctx.clearRect(0, 0, W, H);
        if (bg) ctx.drawImage(bg, 0, 0, W, H);
        else {
          ctx.fillStyle = '#eef3ea'; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = '#d4ddd0'; ctx.lineWidth = 1;
          for (let x = 100; x < PATH_FIELD.w; x += 100) { ctx.beginPath(); ctx.moveTo(x * K, 0); ctx.lineTo(x * K, H); ctx.stroke(); }
          for (let y = 100; y < PATH_FIELD.h; y += 100) { ctx.beginPath(); ctx.moveTo(0, y * K); ctx.lineTo(W, y * K); ctx.stroke(); }
        }
        others.forEach(o => line(ctx, o, 'rgba(90,90,90,.5)', 2));
        const rev = q('rev').checked, all = [[start.x, start.y]].concat(pts);
        robot(ctx, start.x, start.y, start.h, '#2a7');
        line(ctx, all, '#E6732E', 3);
        ctx.font = '11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        pts.forEach((p, i) => {
          ctx.fillStyle = '#E6732E'; ctx.beginPath(); ctx.arc(p[0] * K, p[1] * K, 8, 0, 7); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.fillText(i + 1, p[0] * K, p[1] * K);
        });
        const end = pathEnd({pts, rev}, start);
        if (pts.length) robot(ctx, end.x, end.y, end.h, '#c33');
        let dist = 0;
        for (let i = 1; i < all.length; i++) dist += Math.hypot(all[i][0] - all[i - 1][0], all[i][1] - all[i - 1][1]);
        q('info').textContent = 'Start x ' + start.x + ' y ' + start.y + ' heading ' + start.h + '°  |  ' + pts.length + ' points, ' +
          Math.round(dist) + ' mm  |  End x ' + Math.round(end.x) + ' y ' + Math.round(end.y) + ' heading ' + Math.round(end.h) + '°';
      };

      const at = (e) => {
        const r = cv.getBoundingClientRect();
        const x = (e.clientX - r.left) * W / r.width / K, y = (e.clientY - r.top) * H / r.height / K;
        return [Math.max(0, Math.min(PATH_FIELD.w, Math.round(x / 5) * 5)), Math.max(0, Math.min(PATH_FIELD.h, Math.round(y / 5) * 5))];
      };
      const near = (p) => pts.findIndex(a => Math.hypot(a[0] - p[0], a[1] - p[1]) * K < 10);
      cv.onmousedown = (e) => {
        if (e.button !== 0) return;
        const p = at(e); drag = near(p);
        if (drag < 0) { pts.push(p); drag = pts.length - 1; }
        redraw();
      };
      cv.onmousemove = (e) => { if (drag >= 0) { pts[drag] = at(e); redraw(); } };
      const up = () => { drag = -1; };
      window.addEventListener('mouseup', up);
      cv.oncontextmenu = (e) => { e.preventDefault(); const i = near(at(e)); if (i >= 0) { pts.splice(i, 1); redraw(); } };
      q('rev').onchange = redraw;
      q('undo').onclick = () => { pts.pop(); redraw(); };
      q('clear').onclick = () => { pts.length = 0; redraw(); };
      q('img').onchange = () => {
        const f = q('img').files[0]; if (!f) return;
        const rd = new FileReader();
        rd.onload = () => { try { localStorage.setItem('pathFieldImage', rd.result); } catch (e) { /* too big to keep, use for this session */ } setBg(rd.result); };
        rd.readAsDataURL(f);
      };
      const close = (v) => { ov.remove(); document.removeEventListener('keydown', key); window.removeEventListener('mouseup', up); redraw = null; resolve(v); };
      const key = (e) => { if (e.key === 'Escape') close(null); };
      document.addEventListener('keydown', key);
      q('cancel').onclick = () => close(null);
      q('ok').onclick = () => close({pts, rev:q('rev').checked});
      redraw();
    });
  }
  return {open};
})();

// Clickable path field: opens the field editor instead of a text box
class FieldPath extends Blockly.FieldTextInput {
  constructor(v) { super(v || '{"pts":[]}'); }
  static fromJson(o) { return new FieldPath(o['text']); }
  showEditor_() {
    const blk = this.getSourceBlock();
    if (!blk || blk.isInFlyout) return;
    const others = blk.workspace.getBlocksByType('path_drive', false).filter(b => b !== blk).map(b => {
      const s = poseBefore(b); return [[s.x, s.y]].concat(parsePath(b.getFieldValue('PATH')).pts);
    });
    PathEditor.open(parsePath(this.getValue()), poseBefore(blk), others).then((v) => { if (v) this.setValue(JSON.stringify(v)); });
  }
  getDisplayText_() {
    const p = parsePath(this.getValue());
    return p.pts.length ? '✎ ' + p.pts.length + ' point' + (p.pts.length > 1 ? 's' : '') + (p.rev ? ' backward' : '') : '✎ click to draw';
  }
}
Blockly.fieldRegistry.register('field_path', FieldPath);

const posF = (n, v) => ({type:'field_number', name:n, value:v});
stmt('path_start', 'set robot position x %1 y %2 heading %3', [posF('X', PATH_START.x), posF('Y', PATH_START.y), posF('H', PATH_START.h)], 'paths');
stmt('path_drive', 'drive path %1', [{type:'field_path', name:'PATH', text:'{"pts":[]}'}], 'paths');

// Generator: blocks only emit calls, the helpers are added to the header by generatePybricks
function usePath() { useDrive(); S.path = true; }
G.forBlock['path_start'] = (b) => { usePath();
  return 'path_start(' + fld(b,'X') + ', ' + fld(b,'Y') + ', ' + fld(b,'H') + ')\n'; };
G.forBlock['path_drive'] = (b) => { usePath();
  const p = parsePath(fld(b,'PATH'));
  return p.pts.map(q => 'drive_to(' + q[0] + ', ' + q[1] + (p.rev ? ', True' : '') + ')\n').join(''); };

const PATH_PY = [
  '# Path following: pose is x, y (mm) and the offset from gyro heading to field heading',
  'pose = [' + PATH_START.x + ', ' + PATH_START.y + ', ' + PATH_START.h + ' - hub.imu.heading()]',
  'def path_start(x, y, h):',
  '    pose[0] = x',
  '    pose[1] = y',
  '    pose[2] = h - hub.imu.heading()',
  'def drive_to(x, y, back=False):',
  '    dx = x - pose[0]',
  '    dy = y - pose[1]',
  '    d = umath.sqrt(dx * dx + dy * dy)',
  '    if d < 1:',
  '        return',
  '    a = umath.atan2(dy, dx) * 180 / umath.pi + (180 if back else 0)',
  '    t = (a - hub.imu.heading() - pose[2] + 180) % 360 - 180',
  '    if abs(t) > 0.5:',
  '        drive.turn(t)',
  '    drive.straight(-d if back else d)',
  '    pose[0] = x',
  '    pose[1] = y'
].join('\n');

/* Path plan block: opens the Path Plotter page (plotter/path_plotter.html) in a frame. The plotter does the
   editing and writes the code; the block keeps the plotter project, the generated code and the plotter's planner.
   The page is on the same site, so its own functions (loadProject, gen, PLANNER_SRC) are called directly. */
const PLOTTER_URL = 'plotter/path_plotter.html';
const PLAN_BEGIN = '# ---- path plotter planner (added automatically, edit the path plan block instead) ----';
const PLAN_SETUP = '# ---- path plotter robot setup ----';
const PLAN_END = '# ---- end of path plotter planner ----';
const PLAN_OPEN = '# ---- path plan: ', PLAN_CLOSE = '# ---- end of path plan ----';
const parsePlan = (s) => { try { const v = JSON.parse(s); if (v && typeof v === 'object') return v; } catch (e) {} return {}; };

// Plotter main.py -> robot setup (header) and the part that runs the paths (body)
function splitPlotterCode(code) {
  const L = code.split('\n'), i = L.findIndex(l => l.startsWith('robot.set_pose('));
  if (i < 0) return {header:'', body:'', warns:['The path plotter did not produce a program.']};
  return {
    header:L.slice(0, i).filter(l => l.trim() && !/^(from |import |#)/.test(l) && l !== 'hub = PrimeHub()').join('\n'),
    body:L.slice(i).join('\n').trim(),
    warns:L.filter(l => l.startsWith('# WARNING')).map(l => l.slice(2))
  };
}

// The next three functions run inside the plotter frame: their text is evaluated there, so draw, ctx, tx, ty,
// norm, curveFor, paths, sel, commit, ui and $ are the plotter's own.
// Other plans are drawn faded on top of the field. They are only drawn, never added to this plan's paths.
function plotterShowOthers() {
  const refs = window.__refs.map(r => {
    const c = r.state.cfg || {};
    let s = [parseFloat(c.sx) || 0, parseFloat(c.sy) || 0];
    return {label:r.label, lines:(r.state.paths || []).map(p => {
      p = norm(JSON.parse(JSON.stringify(p)));
      const pp = [s].concat(p.pts.map(q => [q.x, q.y]));
      if (p.pts.length) s = pp[pp.length - 1];
      return pp.length > 1 ? curveFor(p, pp, 10) : [];
    })};
  });
  const base = draw;
  draw = function () {
    base();
    if (!window.__refsOn) return;
    ctx.save(); ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5; ctx.strokeStyle = ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.font = '11px sans-serif';
    refs.forEach(r => {
      let first = null;
      r.lines.forEach(cu => {
        if (cu.length < 2) return;
        if (!first) first = cu[0];
        ctx.beginPath(); cu.forEach((q, k) => k ? ctx.lineTo(tx(q[0]), ty(q[1])) : ctx.moveTo(tx(q[0]), ty(q[1]))); ctx.stroke();
      });
      if (first) ctx.fillText(r.label, tx(first[0]) + 6, ty(first[1]) - 6);
    });
    ctx.restore();
  };
  draw();
}
// Copy paths from another plan. Copying all paths into an empty plan also takes that plan's start pose.
function plotterCopy() {
  const c = window.__copy, empty = !paths.some(p => p.pts.length);
  const add = c.paths.map(p => { const n = norm(JSON.parse(JSON.stringify(p))); n.name += '_copy'; return n; });
  if (empty) { paths = []; if (c.start) ['sx', 'sy', 'sh'].forEach(k => { if (c.start[k] !== undefined) $(k).value = c.start[k]; }); }
  paths.push(...add); sel = paths.length - add.length; selPt = null; commit(); ui(); draw();
}
// The plan read as a program, in the same wording as the blocks: a "Program" list under the path list, segment
// numbers and node badges (∥ parallel, ■ waits) on the field. planSteps and stepText (pathsteps.js) are evaluated
// in the frame first; __stepCol and __withReturn come from PlotterFrame. The list follows every draw, so adding
// or removing an action, undo and loading all show straight away.
function plotterProgram() {
  const d = document, pl = d.getElementById('plist').closest('details'), sec = d.createElement('details');
  sec.className = 'sec'; sec.dataset.tab = pl.dataset.tab; sec.open = true; sec.style.display = pl.style.display;
  sec.innerHTML = '<summary>Program (click a step to see it)</summary><div id="prog"></div>';
  pl.after(sec);
  const box = d.getElementById('prog'), col = window.__stepCol;
  const colOf = (s) => s.kind === 'seg' ? col.seg : s.sync ? col.sync : col.async;
  const where = (sp) => sp.t === 's' ? startPose() : sp.t === 'e' ? {x:num('ex'), y:num('ey')} : (paths[sp.i] && paths[sp.i].pts[sp.k]);
  let shown = null;
  const list = (st) => {
    const on = hlStep ? JSON.stringify(hlStep) : '', sig = JSON.stringify(st) + on;
    if (sig === shown) return;
    shown = sig;
    box.innerHTML = st.length ? '' : '<div class="hint">Add points to a path to see its steps.</div>';
    st.forEach(s => {
      const t = stepText(s), r = d.createElement('div');
      r.className = 'path' + (JSON.stringify(s) === on ? ' sel' : '');
      r.style.borderLeft = '4px solid ' + colOf(s);
      if (s.kind === 'node') r.style.marginLeft = '12px';
      r.textContent = t.text + (t.detail ? ' (' + t.detail + ')' : '');
      r.title = t.tip;
      r.onclick = () => focusStep(s);
      box.appendChild(r);
    });
  };
  const base = draw;
  draw = function () {
    base();
    const st = planSteps({cfg:cfgGet(), paths}, {withReturn:window.__withReturn});
    list(st);
    ctx.save(); ctx.setLineDash([]); ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    st.forEach(s => {
      if (s.kind !== 'seg') return;
      const g = segPart(s), q = g && g.cu[Math.floor(g.cu.length / 2)];
      if (!q) return;
      ctx.fillStyle = col.seg; ctx.beginPath(); ctx.arc(tx(q[0]), ty(q[1]), 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(String(s.n), tx(q[0]), ty(q[1]));
    });
    // Badges below and left of the point, one per node there (checkpoint, routine, stop), so they miss the labels
    const at = {};
    st.forEach(s => { if (s.kind === 'node') { const k = JSON.stringify(s.spot); (at[k] = at[k] || []).push(s); } });
    Object.values(at).forEach(ns => {
      const q = where(ns[0].spot);
      if (!q) return;
      ns.forEach((s, j) => {
        const x = tx(q.x) - 12 - j * 14, y = ty(q.y) + 14;
        ctx.fillStyle = colOf(s); ctx.fillRect(x - 6, y - 6, 12, 12);
        ctx.fillStyle = '#fff'; ctx.fillText(s.sync ? '■' : '∥', x, y);
      });
    });
    ctx.restore();
  };
  draw();
}

// Plotter sidebar sections the user chose to hide (shared by all plans). Hidden sections keep their settings.
const PlotterSections = (() => {
  const KEY = 'plotterHiddenSections';
  // "Simple" hides the tuning and file sections
  const SIMPLE = ['Precision and steering', 'Snapping', 'Hardware profiles', 'Calibration helper', 'Transform project',
    'Help: mouse and keys', 'Robot code', 'Project file and auto-save', 'Deploy with command line'];
  const get = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } };
  const set = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} };
  const title = (s) => s.querySelector('summary').textContent.trim();
  const keyOf = (s) => s.dataset.tab + '/' + title(s);
  const sections = (win) => [...win.document.querySelectorAll('details.sec')];
  // A class with !important, because the plotter's own tab switching sets style.display
  function apply(win) {
    const d = win.document, hidden = new Set(get()), secs = sections(win);
    if (!d.getElementById('ppHideCss')) {
      const st = d.createElement('style'); st.id = 'ppHideCss'; st.textContent = '.pp-hidden{display:none!important}'; d.head.appendChild(st);
    }
    secs.forEach(s => s.classList.toggle('pp-hidden', hidden.has(keyOf(s))));
    d.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('pp-hidden', secs.filter(s => s.dataset.tab === b.dataset.t).every(s => hidden.has(keyOf(s)))));
    const on = d.querySelector('#tabs button.on');
    if (on && on.classList.contains('pp-hidden')) { const b = d.querySelector('#tabs button:not(.pp-hidden)'); if (b) b.click(); }
  }
  // Checklist panel, grouped by tab
  function panel(win, host) {
    const tabs = [...win.document.querySelectorAll('#tabs button')], secs = sections(win);
    const render = () => {
      const hidden = new Set(get()), esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      host.innerHTML = '<div style="display:flex;gap:6px;margin-bottom:6px"><b style="flex:1">Show sections</b>' +
        '<button data-s="all">Show all</button><button data-s="simple">Simple</button><button data-s="close">Close</button></div>' +
        '<div style="color:#666;font-size:12px;margin-bottom:6px">Hidden sections keep their settings and still apply.</div>' +
        tabs.map(t => '<div style="margin-top:6px"><b>' + esc(t.textContent) + '</b></div>' + secs.filter(s => s.dataset.tab === t.dataset.t)
          .map(s => '<label style="display:block"><input type="checkbox" data-sec="' + esc(keyOf(s)).replace(/"/g, '&quot;') + '"' +
            (hidden.has(keyOf(s)) ? '' : ' checked') + '> ' + esc(title(s)) + '</label>').join('')).join('');
      host.querySelectorAll('[data-sec]').forEach(c => { c.onchange = () => {
        const h = new Set(get()); if (c.checked) h.delete(c.dataset.sec); else h.add(c.dataset.sec);
        set([...h]); apply(win);
      }; });
      host.querySelector('[data-s="all"]').onclick = () => { set([]); apply(win); render(); };
      host.querySelector('[data-s="simple"]').onclick = () => {
        set(secs.filter(s => SIMPLE.some(t => title(s).startsWith(t))).map(keyOf)); apply(win); render();
      };
      host.querySelector('[data-s="close"]').onclick = () => { host.style.display = 'none'; };
    };
    host.style.display = host.style.display === 'none' ? '' : 'none';
    if (host.style.display === '') render();
  }
  return {apply, panel};
})();

const PlotterFrame = (() => {
  const IMG = 'pathPlotterImage';
  // others: [{label, state}] of the other path plan blocks; focus: a step (pathsteps.js) to highlight, or nothing;
  // withReturn: false when the return route won't run (not the last plan), so the Program list matches the blocks
  function open(plan, label, others, focus, withReturn) {
    return new Promise((resolve) => {
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;background:#1b1d22';
      ov.innerHTML = '<div style="display:flex;gap:8px;align-items:center;padding:6px 10px;background:' + COL.paths + ';color:#fff;font:14px system-ui,sans-serif">' +
        '<b>' + label + '</b><span data-k="others"><label><input type="checkbox" data-k="refs" checked> Show other plans</label> ' +
        '<select data-k="pick"></select> <button data-k="copy">Copy into this plan</button></span>' +
        '<span data-k="msg" style="flex:1"></span><button data-k="edrt" style="display:none">Edit routine</button><button data-k="secs">Sections ▾</button><button data-k="cancel">Cancel</button><button data-k="ok"><b>Done</b></button></div>' +
        '<iframe src="' + PLOTTER_URL + '" style="flex:1;border:0;width:100%"></iframe>' +
        '<div data-k="secpanel" style="display:none;position:absolute;top:40px;right:10px;width:300px;max-height:80vh;overflow:auto;background:#fff;color:#222;' +
        'border-radius:8px;padding:10px;font:13px system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.4)"></div>';
      document.body.appendChild(ov);
      const q = (k) => ov.querySelector('[data-k="' + k + '"]'), fr = ov.querySelector('iframe');
      let win = null;
      const picks = [];
      others.forEach(o => {
        const ps = (o.state.paths || []).filter(p => p.pts && p.pts.length), c = o.state.cfg || {};
        if (!ps.length) return;
        picks.push({text:o.label + ': all paths and start', paths:ps, start:{sx:c.sx, sy:c.sy, sh:c.sh}});
        ps.forEach(p => picks.push({text:o.label + ': ' + p.name + ' (' + p.pts.length + ' points)', paths:[p]}));
      });
      q('pick').innerHTML = picks.map((p, i) => '<option value="' + i + '">' + p.text.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</option>').join('');
      q('others').style.display = picks.length ? '' : 'none';
      fr.onload = () => {
        try {
          win = fr.contentWindow;
          if (typeof win.loadProject !== 'function') throw new Error('no plotter');
        } catch (e) {
          win = null;
          q('msg').textContent = 'Could not open ' + PLOTTER_URL + '. Copy path_plotter.html into the plotter folder next to index.html.';
          return;
        }
        const d = plan.state ? Object.assign({}, plan.state) : {cfg:{}, paths:[], obstacles:win.eval('obs')};
        try { d.image = localStorage.getItem(IMG); } catch (e) {}
        win.loadProject(d);
        // Uploading is done by the block editor, so hide the plotter's own deploy sections
        ['hconn', 'dlboth'].forEach(id => { const e = win.document.getElementById(id), s = e && e.closest('details'); if (s) s.remove(); });
        win.editAction = (h) => PathActions.edit(win, h);   // double-click a point, the start or the end (pathactions.js)
        win.__refs = others; win.__refsOn = true;
        win.eval('(' + plotterShowOthers.toString() + ')()');
        win.__stepCol = STEP_COL; win.__withReturn = withReturn;
        win.eval(planSteps.toString()); win.eval(stepText.toString());
        win.eval('(' + plotterProgram.toString() + ')()');
        PlotterSections.apply(win);
        if (focus && typeof win.focusStep === 'function') win.focusStep(focus);
        // Opened from a routine step: the same as double-clicking its point
        if (focus && focus.kind === 'node' && focus.spot) q('edrt').style.display = '';
        start = win.eval('stateJSON()');
      };
      q('edrt').onclick = () => { if (win && focus && focus.spot) PathActions.edit(win, focus.spot); };
      let start = null;
      q('secs').onclick = () => { if (win) PlotterSections.panel(win, q('secpanel')); };
      q('refs').onchange = () => { if (win) { win.__refsOn = q('refs').checked; win.eval('draw()'); } };
      q('copy').onclick = () => {
        const p = picks[+q('pick').value];
        if (!win || !p) return;
        win.__copy = p;
        win.eval('(' + plotterCopy.toString() + ')()');
        q('msg').textContent = 'Copied ' + p.paths.length + ' path' + (p.paths.length === 1 ? '' : 's') + '. Edit or delete them like any other path.';
      };
      const close = (v) => { ov.remove(); resolve(v); };
      q('cancel').onclick = () => {
        if (win && start !== null && win.eval('stateJSON()') !== start && !confirm('Discard the changes to this path plan?')) return;
        close(null);
      };
      q('ok').onclick = () => {
        if (!win) return close(null);
        win.gen();
        const state = JSON.parse(win.eval('JSON.stringify({cfg:cfgGet(), paths:paths, obstacles:obs, imgBox:imgBox})'));
        const img = win.eval('imgData');
        try { if (img) localStorage.setItem(IMG, img); else localStorage.removeItem(IMG); } catch (e) { /* too big to keep */ }
        const v = Object.assign(splitPlotterCode(win.document.getElementById('out').value), {state, planner:win.eval('PLANNER_SRC')});
        HubModules.remember(v.planner);
        // Keep the plotter's own checks (leaves the field, near an obstacle) so they show when the program is run
        win.eval('check()');
        win.document.getElementById('warn').innerHTML.split('<br>').map(t => t.trim()).filter(Boolean).forEach(t => v.warns.push(label + ': ' + t));
        close(v);
      };
    });
  }
  return {open};
})();

class FieldPlan extends Blockly.FieldTextInput {
  constructor(v) { super(v || '{}'); }
  static fromJson(o) { return new FieldPlan(o['text']); }
  showEditor_() { openPlan(this.getSourceBlock()); }
  getDisplayText_() {
    const s = parsePlan(this.getValue()).state;
    if (!s || !s.paths) return '✎ click to plan';
    const names = s.paths.filter(p => p.pts && p.pts.length).map(p => p.name);
    if (!names.length) return '✎ no paths yet';
    const list = names.join(', ');
    return '✎ ' + (list.length > 40 ? list.slice(0, 38) + '…' : list);
  }
}
Blockly.fieldRegistry.register('field_plan', FieldPlan);
// Open a plan block in the plotter: from its pencil, or from a tapped step (focus) to highlight that step
function openPlan(blk, focus) {
  if (!blk || blk.isInFlyout) return;
  // Number the plan blocks in workspace order so the labels match what you see
  const all = blk.workspace.getAllBlocks(true).filter(b => b.type === 'path_plan' && !b.isInFlyout);
  const others = all.map((b, i) => ({b, label:'Plan ' + (i + 1), state:parsePlan(b.getFieldValue('PLAN')).state}))
    .filter(o => o.b !== blk && o.state).map(o => ({label:o.label, state:o.state}));
  PlotterFrame.open(parsePlan(blk.getFieldValue('PLAN')), 'Path plan ' + (all.indexOf(blk) + 1), others, focus, !laterPlan(blk))
    .then((v) => { if (v && !blk.isDeadOrDying()) blk.setFieldValue(JSON.stringify(v), 'PLAN'); });
}
stmt('path_plan', 'run path plan %1', [{type:'field_plan', name:'PLAN', text:'{}'}], 'paths');
const planInit = Blockly.Blocks['path_plan'].init;
Blockly.Blocks['path_plan'].init = function () {
  planInit.call(this);
  this.setTooltip('Click the pencil to plan paths in the Path Plotter. The robot drives them in order when this block runs. ' +
    'An automatic return to start only runs in the last path plan of the program.');
  this.appendStatementInput('STEPS').setCheck('path_step');
  this.setOnChange(function (e) { if (!e.isUiEvent) this.syncSteps_(e); });
};
// The steps under the block are a view of PLAN (planSteps, pathsteps.js). They are rebuilt with events off:
// undoing a plan change brings the old steps back through PLAN, and the steps never become their own undo step.
Blockly.Blocks['path_plan'].syncSteps_ = function (e) {
  const inp = this.getInput('STEPS');
  if (!inp || this.isInFlyout || this.isInsertionMarker() || !this.workspace || this.workspace.isDragging()) return;
  const chain = () => { const a = []; for (let c = inp.connection.targetBlock(); c; c = c.getNextBlock()) a.push(c); return a; };
  // Other blocks dropped among the steps go back out next to the plan, as part of the same drop
  const stray = chain().filter(c => !PATH_STEP_TYPES.includes(c.type));
  if (stray.length) {
    const g = Blockly.Events.getGroup(), xy = this.getRelativeToSurfaceXY(), x = xy.x + this.getHeightWidth().width + 30;
    Blockly.Events.setGroup((e && e.group) || true);
    try { stray.forEach((c, i) => { c.unplug(true); c.moveTo(new Blockly.utils.Coordinate(x, xy.y + i * 40)); }); }
    finally { Blockly.Events.setGroup(g); }
  }
  // The return route only runs in the last plan (see the generator), so the steps follow the same rule
  const v = this.getFieldValue('PLAN'), later = laterPlan(this);
  if (v !== this.stepsPlan_ || later !== this.stepsLater_) {
    this.stepsPlan_ = v; this.stepsLater_ = later;
    this.steps_ = JSON.stringify(planSteps(parsePlan(v).state, {withReturn:!later}));
  }
  if (JSON.stringify(chain().map(c => c.step_)) === this.steps_) return;
  const steps = JSON.parse(this.steps_), col = this.isCollapsed();
  const json = steps.reduceRight((next, s) => Object.assign({type:s.kind === 'seg' ? 'path_seg' : 'path_node', extraState:s,
    movable:false, deletable:false, editable:false}, next ? {next:{block:next}} : {}), null);
  Blockly.Events.disable();
  try {
    if (col) this.setCollapsed(false);
    const old = inp.connection.targetBlock();
    if (old) old.dispose(false);
    if (json) inp.connection.connect(Blockly.serialization.blocks.append(json, this.workspace).previousConnection);
    if (col) this.setCollapsed(true);
  } finally { Blockly.Events.enable(); }
};

// Locked step blocks: what the plan does, in order. They come from the plotter, so they can't be edited here.
const PATH_STEP_TYPES = ['path_seg', 'path_node'];
const STEP_COL = {seg:COL.paths, async:'#F2A65A', sync:'#A3440F'};
// Was a modifier key held for the last press? Then the click belongs to multiselect, not to opening the plan.
let stepModKey = false;
document.addEventListener('pointerdown', (e) => { stepModKey = e.shiftKey || e.altKey || e.ctrlKey || e.metaKey; }, true);
const stepBlock = {
  init() {
    this.setPreviousStatement(true, 'path_step');
    this.setNextStatement(true, 'path_step');
    this.appendDummyInput().appendField('', 'TEXT').appendField('', 'DETAIL');
    this.setColour(STEP_COL.seg);
    this.contextMenu = false;
    this.step_ = null;
    // Tap a step: its plan opens in the plotter with the step highlighted (not when Shift-selecting, see multiselect.js)
    this.setOnChange(function (e) {
      if (e.type !== Blockly.Events.CLICK || e.blockId !== this.id || stepModKey || this.isInFlyout) return;
      const plan = this.getSurroundParent();
      if (plan && plan.type === 'path_plan' && this.step_) openPlan(plan, this.step_);
    });
  },
  saveExtraState() { return this.step_; },
  loadExtraState(s) {
    this.step_ = s;
    if (!s) return;
    const {text, detail, tip} = stepText(s);
    if (s.kind === 'node') this.setColour(s.sync ? STEP_COL.sync : STEP_COL.async);
    this.setFieldValue(text, 'TEXT');
    this.setFieldValue(detail ? '(' + detail + ')' : '', 'DETAIL');
    this.setTooltip(tip);
  }
};
PATH_STEP_TYPES.forEach(t => { Blockly.Blocks[t] = Object.assign({}, stepBlock); });
// The plan block makes all the code; the steps only show it
G.forBlock['path_seg'] = G.forBlock['path_node'] = () => '';

// The robot setup and planner go in the header once (from the first plan); each block runs its own PATHS
G.forBlock['path_plan'] = (b) => {
  const v = parsePlan(fld(b,'PLAN'));
  if (!v.body || !(v.state && (v.state.paths || []).some(p => p.pts && p.pts.length))) { S.warns.push('A "run path plan" block has no paths yet, so it does nothing.'); return ''; }
  if (!S.plan) S.plan = v;
  else if (v.header !== S.plan.header) S.warns.push('Path plans have different robot setups (ports, wheels or limits). The first plan\'s setup is used.');
  (v.warns || []).forEach(w => S.warns.push(w));
  // A My Block with the same name as a plotter action replaces the empty stub
  // (compared by Python name too, so the My Block "grab arm" matches the plotter action grab_arm)
  const pyNames = new Set(b.workspace.getTopBlocks(false).filter(x => /^procedures_def/.test(x.type)).map(x => {
    const nm = x.getFieldValue('NAME');
    return G.getProcedureName ? G.getProcedureName(nm) : G.nameDB_.getName(nm, 'PROCEDURE');
  }));
  let body = v.body.replace(/^def (\w+)\(\):\n    pass\n?/gm, (m, n) => pyNames.has(n) || Blockly.Procedures.getDefinition(n, b.workspace) ? '' : m);
  // The plotter's automatic return route only runs for the last plan: with path, action, path the robot
  // must not drive home before the blocks after this plan run
  if (laterPlan(b)) body = body.replace(/^ {4}\("(return_to_start|go_to_end)", [^\n]*\),\n/gm, '');
  if (typeof PathActions !== 'undefined') body = PathActions.body(b.id, body);   // blocks at the plan's points
  if (S.log) body = planStepsLog(b, body);
  return PLAN_OPEN + JSON.stringify(v.state) + ' ----\n' + body.trim() + '\n' + PLAN_CLOSE + '\n';
};
// Block log (▶ runs only): the steps under the plan have log numbers like other blocks (logNumber walks STEPS), so
// the hub prints a start line for each step as the robot gets there and runview.js highlights it. Per path: the
// number of its first segment and its marks, the points where segments end, each with the nodes there and the next
// segment of the same path. Start nodes go before the run; end nodes go with the last mark.
const PLAN_STEPS_TAG = '  # block log';
function planStepsLog(b, body) {
  const inp = b.getInput('STEPS'), spec = {}, first = [];
  let cur = null, mark = null;
  for (let c = inp && inp.connection.targetBlock(); c; c = c.getNextBlock()) {
    const s = c.step_, n = S.log.ids.get(c.id);
    if (!s || n === undefined) continue;
    if (s.kind === 'seg') {
      const name = String(s.pathName).replace(/[^\w]/g, '_');
      if (!cur || cur.name !== name) cur = spec[name] = {name, n, marks:[]};
      else if (mark) mark.next = n;
      // Path points count the path's start as 0, so plotter point k is k + 1; -1 = the last one (return route)
      mark = {i:s.to < 0 ? -1 : s.to + 1, nodes:[], next:0};
      cur.marks.push(mark);
    } else if (s.spot && s.spot.t === 's') first.push(n);
    else if (mark) mark.nodes.push(n);
  }
  const tup = (a) => '(' + a.join(', ') + (a.length === 1 ? ',' : '') + ')';
  const names = Object.keys(spec);
  const L = body.split('\n'), r = L.findIndex(l => /^(_act_points\(|_pa_start\(\)|if robot\.(run_sequence|select_with_buttons)\()/.test(l));
  if ((!names.length && !first.length) || r < 0) return body;
  S.planSteps = true;
  L.splice(r, 0, '_plan_steps(PATHS, {' + names.map(k => '"' + k + '": (' + spec[k].n + ', [' +
    spec[k].marks.map(m => '(' + m.i + ', ' + tup(m.nodes) + ', ' + m.next + ')').join(', ') + '])').join(', ') + '}, ' + tup(first) + ')' + PLAN_STEPS_TAG);
  return L.join('\n');
}
// Hub side of the above, once per logged program (after the path actions, so it wraps their follow and wait).
// A mark counts as reached like a keep-driving action: within 40 mm, or past its closest point. The next segment
// starts when the robot is 40 mm away again, so a stop or a routine that waits stays lit while it runs.
const PLAN_STEPS_PY = [
  '# ---- path plan steps for the block log (added for this run only) ----',
  'import fll_paths as _sfp',
  "_sr = getattr(robot, 'robot', robot)",
  '_sspec = {}',
  '_snow = []',
  '_snext = None',
  '',
  '',
  '# spec: {path name: (first segment, [(point index, (node, ...), next segment or 0), ...])}, first: the start nodes',
  'def _plan_steps(paths, spec, first):',
  '    _sspec.clear()',
  '    for name in spec:',
  '        if name not in paths:',
  '            continue',
  '        p = paths[name]',
  "        if hasattr(robot, '_path'):",
  '            p = robot._path(p)',
  '        n, marks = spec[name]',
  '        _sspec[id(p)] = (n, [(p.points[i][0], p.points[i][1], ns, nx) for i, ns, nx in marks])',
  '    for n in first:',
  '        _lg.go(n)',
  '',
  '',
  'def _sreach(m, now):',
  '    global _snext',
  '    for n in m[2]:',
  '        _lg.go(n)',
  '    if m[3] and now:',
  '        _lg.go(m[3])',
  '    elif m[3]:',
  '        _snext = (m[0], m[1], m[3])',
  '',
  '',
  'def _stick():',
  '    global _snext',
  '    if _snext and ((_sr.x - _snext[0]) ** 2 + (_sr.y - _snext[1]) ** 2) ** 0.5 > 40:',
  '        _lg.go(_snext[2])',
  '        _snext = None',
  '    while _snow and not _snext:',
  '        m = _snow[0]',
  '        d = ((_sr.x - m[0]) ** 2 + (_sr.y - m[1]) ** 2) ** 0.5',
  '        if d > 40 and not (d > m[4] + 10 and m[4] < 150):',
  '            m[4] = min(m[4], d)',
  '            break',
  '        _snow.pop(0)',
  '        _sreach(m, False)',
  '',
  '',
  '_swait0 = _sfp.wait',
  '',
  '',
  'def _swait(ms):',
  '    _stick()',
  '    _swait0(ms)',
  '',
  '',
  '_sfollow0 = _sr.follow',
  '',
  '',
  'def _sfollow(path, speed=None):',
  '    global _snow, _snext',
  '    s = _sspec.get(id(path))',
  '    if s:',
  '        _lg.go(s[0])',
  '    _snow = [[m[0], m[1], m[2], m[3], 1e9] for m in s[1]] if s else []',
  '    try:',
  '        _sfollow0(path, speed)',
  '    finally:',
  '        left = _snow',
  '        _snow = []',
  '        if _snext:',
  '            _lg.go(_snext[2])',
  '        _snext = None',
  '    for m in left:  # marks the path went past without coming close, and its end',
  '        _sreach(m, True)',
  '',
  '',
  '_sfp.wait = _swait',
  '_sr.follow = _sfollow',
  '# ---- end of path plan steps ----'
].join('\n');
// Is there another path plan with paths after this block (in the blocks that follow it, or inside them)?
function laterPlan(b) {
  const after = (n) => { for (; n; n = n.getNextBlock()) if (n.getDescendants(false).some(isPlan)) return true; return false; };
  if (after(b.getNextBlock())) return true;
  for (let p = b.getSurroundParent(); p; p = p.getSurroundParent()) if (after(p.getNextBlock())) return true;
  return false;
}
const isPlan = (x) => {
  if (x.type !== 'path_plan' || !x.isEnabled()) return false;
  const s = parsePlan(x.getFieldValue('PLAN')).state;
  return !!(s && (s.paths || []).some(p => p.pts && p.pts.length));
};
function planWarnings() {
  const ports = (S.plan.header.match(/Port\.[A-F]/g) || []).map(x => x.slice(5));
  ports.filter(p => S.motors.has(p) || S.sensors[p]).forEach(p =>
    S.warns.push(RobotPorts.title(p, 'Port') + ' is used by the path plan and by other blocks. Let the path plan be the only user of that port.'));
}
// The planner goes to the hub as the module fll_paths (modules.js), so the program only imports it.
// The plotter's code only uses Robot and Path from it.
const PLAN_IMPORT = 'from fll_paths import Robot, Path  # the path planner, sent to the hub with this program';
function planHeader() { return [PLAN_BEGIN, PLAN_IMPORT, PLAN_SETUP, S.plan.header, PLAN_END]; }
// The planner the first plan was made with, for HubModules ({} = the plotter's current one).
// Programs converted back from Python only kept the import line, so that doesn't count.
function planModules() {
  const p = S.plan && S.plan.planner;
  return p && /^class Robot\b/m.test(p) ? {fll_paths:p} : {};
}
