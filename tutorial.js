/* Interactive tutorials (content in tutorials.js). The home page lists them by section; starting one opens
   a practice program and a coach card that checks the blocks while the student builds. */
const Tutorial = (() => {
  const DONE_KEY = 'tutorialsDone', OPEN_KEY = 'tutorialsOpen', HIDE_KEY = 'tutorialsHidden', TRACK_KEY = 'tutorialsTrack';
  const SECTIONS = TutorialData.SECTIONS, PY_SECTIONS = TutorialData.PY_SECTIONS, P = TutorialData.P;
  // Two tracks: block tutorials and Python tutorials (t.py). Each track has its own progress and "next".
  const ALL = SECTIONS.map(s => [s, false]).concat(PY_SECTIONS.map(s => [s, true]))
    .flatMap(([s, py]) => s.tutorials.map(t => Object.assign(t, {section:s, color:s.color, py})));
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const done = () => load(DONE_KEY, []);
  const markDone = (id) => { const d = done(); if (!d.includes(id)) { d.push(id); save(DONE_KEY, d); } };
  // Tutorials for blocks the hub's firmware can't run are left out (firmware.js); their progress is kept
  const shown = (t) => !(typeof Firmware !== 'undefined' && Firmware.tutorialHidden(t));
  const trackOf = (py) => ALL.filter(t => t.py === py && shown(t));
  const nextOf = (t) => { const L = trackOf(t.py); return L[L.indexOf(t) + 1] || null; };
  // On LEGO firmware, steps marked firmware:'pybricks' are skipped, a step's lego text is added under its text,
  // and legoCheck / legoTarget / legoHint take the place of check / target / hint. Steps marked firmware:'lego' only show there.
  // Steps marked firmware:'slots' show on hubs with slots (LEGO or BOOSTR), and then firmware:'pybricks' ones don't.
  const lego = () => typeof Firmware !== 'undefined' && Firmware.lego();
  const slots = () => typeof Firmware !== 'undefined' && Firmware.slots();
  const stepsOf = (t) => t.steps.filter(s => !s.firmware || (s.firmware === 'slots' ? slots() :
    s.firmware === 'pybricks' && t.steps.some(x => x.firmware === 'slots') ? !slots() : (s.firmware === 'lego') === lego()));
  const alt = (s, k) => (lego() && s['lego' + k[0].toUpperCase() + k.slice(1)]) || s[k];
  const LEVEL = {Beginner:'lv-b', Intermediate:'lv-i', Advanced:'lv-a'};

  // ---------------- home page ----------------
  function card(t, d, big) {
    const c = document.createElement('button');
    c.className = 'learn-card' + (big ? ' big' : '') + (d.includes(t.id) ? ' done' : '');
    c.style.setProperty('--tc', t.color);
    c.innerHTML = '<span class="learn-ico"></span><span class="learn-body"><b></b><span class="learn-sum"></span>' +
      '<span class="learn-meta"><span class="lv ' + LEVEL[t.level] + '">' + t.level + '</span><span class="mins"></span></span></span>' +
      (d.includes(t.id) ? '<span class="learn-done" title="Done">✓</span>' : '');
    c.querySelector('.learn-ico').textContent = t.icon;
    c.querySelector('b').textContent = (big ? t.section.name + ': ' : '') + t.title;
    c.querySelector('.learn-sum').textContent = t.summary;
    c.querySelector('.mins').textContent = stepsOf(t).length + ' steps · ' + t.minutes + ' min';
    c.onclick = () => start(t);
    return c;
  }

  function renderCards() {
    const box = $('learn'), d = done(), hidden = load(HIDE_KEY, false), py = load(TRACK_KEY, 'blocks') === 'py';
    const secs0 = py ? PY_SECTIONS : SECTIONS, list = trackOf(py), openKey = py ? OPEN_KEY + 'Py' : OPEN_KEY;
    const n = list.filter(t => d.includes(t.id)).length, next = list.find(t => !d.includes(t.id));
    box.innerHTML = '<div class="learn-head"><div class="learn-title"><b>🎓 Learn</b><span></span></div>' +
      '<div class="learn-track" title="Learn with blocks, or by typing Python"><button data-t="blocks">🧱 Blocks</button><button data-t="py">🐍 Python</button></div>' +
      '<div class="learn-prog" title="Tutorials finished in this browser"><span></span><i><em></em></i></div>' +
      '<button class="pill" data-k="toggle"></button></div>';
    box.querySelector('.learn-title span').textContent = py ? 'Step-by-step tutorials that check your Python as you type.' : 'Step-by-step tutorials that check your blocks as you go.';
    box.querySelectorAll('.learn-track button').forEach(b => {
      b.classList.toggle('on', b.dataset.t === (py ? 'py' : 'blocks'));
      b.onclick = () => { save(TRACK_KEY, b.dataset.t); renderCards(); };
    });
    box.querySelector('.learn-prog span').textContent = n + ' of ' + list.length + ' done';
    box.querySelector('.learn-prog em').style.width = Math.round(n / list.length * 100) + '%';
    const tg = box.querySelector('[data-k="toggle"]');
    tg.textContent = hidden ? 'Show tutorials' : 'Hide';
    tg.onclick = () => { save(HIDE_KEY, !hidden); renderCards(); };
    if (hidden) return;
    if (next) {
      const row = document.createElement('div'); row.className = 'learn-next';
      row.innerHTML = '<span class="learn-next-lbl">' + (n ? 'Up next' : 'Start here') + '</span>';
      row.appendChild(card(next, d, true));
      box.appendChild(row);
    }
    let open = load(openKey, null);
    if (!open) open = [(secs0.find(s => s.tutorials.some(t => !d.includes(t.id))) || secs0[0]).key];
    const secs = document.createElement('div'); secs.className = 'learn-sections';
    secs0.forEach(s0 => {
      const s = Object.assign({}, s0, {tutorials:s0.tutorials.filter(shown)});
      if (!s.tutorials.length) return;
      const k = s.tutorials.filter(t => d.includes(t.id)).length;
      const det = document.createElement('details'); det.className = 'learn-sec'; det.open = open.includes(s.key);
      det.style.setProperty('--tc', s.color);
      det.innerHTML = '<summary><span class="sec-ico"></span><b></b><span class="sec-count"></span></summary><div class="learn-list"></div>';
      det.querySelector('.sec-ico').textContent = s.icon;
      det.querySelector('b').textContent = s.name;
      det.querySelector('.sec-count').textContent = k === s.tutorials.length ? '✓ all done' : k + ' / ' + s.tutorials.length;
      s.tutorials.forEach(t => det.querySelector('.learn-list').appendChild(card(t, d)));
      det.addEventListener('toggle', () => {
        const o = new Set(load(openKey, open)); if (det.open) o.add(s.key); else o.delete(s.key); save(openKey, [...o]);
      });
      secs.appendChild(det);
    });
    box.appendChild(secs);
  }

  // ---------------- coach card ----------------
  let st = null;   // {t, steps, prog, i, passed:Set (of steps), clicked:Set}
  const panel = document.createElement('div');
  panel.id = 'tutPanel'; panel.hidden = true;
  panel.innerHTML = '<div class="tut-head" title="Drag to move, double-click to put it back"><span class="tut-step"></span><span class="grow"></span><button class="icon-btn" data-k="x" title="Stop the tutorial">&times;</button></div>' +
    '<h3></h3><div class="tut-text"></div><div class="tut-status"></div>' +
    '<details class="tut-more"><summary>🔍 More detail</summary><div></div></details>' +
    '<div class="tut-foot"><div class="tut-dots"></div><button class="tut-skip" data-k="skip">skip step</button>' +
    '<button class="pill" data-k="back">Back</button><button class="pill primary" data-k="next">Next</button></div>' +
    '<button class="tut-nexttut" data-k="nextTut"></button>';
  document.body.appendChild(panel);
  const q = (k) => panel.querySelector('[data-k="' + k + '"]');

  function start(t) {
    const p = t.py ? Projects.create('Tutorial: ' + t.title + ' (Python)', 'py', {code:t.start || TutorialData.PY_START})
      : Projects.create('Tutorial: ' + t.title, 'blocks', {workspace:t.start || START});
    openProject(p.id);
    st = {t, steps:stepsOf(t), prog:p.id, i:0, passed:new Set(), clicked:new Set()};
    panel.querySelector('.tut-more').open = false;
    show();
  }
  function stop() { st = null; highlight(null); panel.hidden = true; }

  function highlight(sel) {
    document.querySelectorAll('.tut-hl').forEach(e => e.classList.remove('tut-hl'));
    if (typeof sel === 'function') sel = sel();
    const e = sel && document.querySelector(sel);
    if (e) e.classList.add('tut-hl');
  }

  // Redraw the card for the current step
  function show() {
    if (!st) return;
    const s = st.steps[st.i], last = st.i === st.steps.length - 1, nt = nextOf(st.t);
    panel.style.setProperty('--tc', st.t.color);
    panel.querySelector('.tut-step').textContent = st.t.icon + ' ' + st.t.title + ' · step ' + (st.i + 1) + ' of ' + st.steps.length;
    panel.querySelector('h3').textContent = s.title;
    panel.querySelector('.tut-text').innerHTML = s.text + (lego() && s.lego ? '<div class="tut-lego">🟨 <b>LEGO firmware:</b> ' + s.lego + '</div>' : '');
    const more = panel.querySelector('.tut-more');
    more.hidden = !s.more; more.querySelector('div').innerHTML = s.more || '';
    panel.querySelector('.tut-dots').innerHTML = st.steps.map((x, k) => '<i class="' + (k < st.i ? 'past' : k === st.i ? 'now' : '') + '"></i>').join('');
    q('back').disabled = st.i === 0;
    q('next').textContent = last ? 'Finish' : 'Next';
    q('nextTut').hidden = !(last && nt);
    if (nt) q('nextTut').textContent = 'Next tutorial: ' + nt.icon + ' ' + nt.title + ' →';
    update();
  }

  // Run the step check and show or hide the card; called on every workspace change too
  function update() {
    if (!st) return;
    const here = typeof cur !== 'undefined' && cur && cur.id === st.prog && document.body.classList.contains(st.t.py ? 'view-py' : 'view-blocks');
    panel.hidden = !here;
    if (!here) { highlight(null); return; }
    place();
    const s = st.steps[st.i], check = alt(s, 'check');
    let ok = !check, fix = false;
    if (check) { try { ok = !!check(st); } catch (e) { ok = false; } }
    // Python steps also wait for the ⛔ problems to be fixed, so the program still runs
    if (ok && check && st.t.py && P.broken()) { ok = false; fix = true; }
    if (ok && check) st.passed.add(s);
    ok = ok || st.passed.has(s);
    const status = panel.querySelector('.tut-status');
    status.className = 'tut-status' + (check ? (ok ? ' ok' : ' wait') : '');
    status.innerHTML = !check ? '' : ok ? '✓ Nice work!' : fix ? 'Almost! Fix the ⛔ problem under the editor first.' : (alt(s, 'hint') || 'Do the step above to unlock Next.');
    q('next').disabled = !ok;
    q('skip').hidden = !check || ok;
    highlight(ok && check ? null : alt(s, 'target'));
  }

  // Keep the card left of the Python panel, unless the student has dragged it somewhere
  let dragged = false;
  function place() {
    if (dragged) return;
    const sp = $('sidePanel'), open = document.body.classList.contains('panel-open') && sp.offsetWidth;
    panel.style.left = ''; panel.style.top = '';
    panel.style.right = (open ? window.innerWidth - sp.getBoundingClientRect().left + 16 : 24) + 'px';
  }
  window.addEventListener('resize', place);
  panel.querySelector('.tut-head').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const r = panel.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = (ev) => {
      dragged = true; panel.style.right = '';
      panel.style.left = Math.max(0, Math.min(window.innerWidth - r.width, ev.clientX - dx)) + 'px';
      panel.style.top = Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - dy)) + 'px';
    };
    const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
    e.preventDefault();
  });
  // Double-click the top bar to put the card back in its normal place
  panel.querySelector('.tut-head').addEventListener('dblclick', () => { dragged = false; place(); });

  function finish() { if (st) { markDone(st.t.id); renderCards(); } }
  function go(d) {
    if (!st) return;
    if (st.i + d >= st.steps.length) { finish(); stop(); return; }
    st.i = Math.max(0, st.i + d); panel.querySelector('.tut-more').open = false; show();
  }
  q('next').onclick = () => go(1);
  q('back').onclick = () => go(-1);
  q('skip').onclick = () => { if (st) { st.passed.add(st.steps[st.i]); update(); } };
  q('nextTut').onclick = () => { const nt = st && nextOf(st.t); finish(); if (nt) start(nt); };
  q('x').onclick = stop;

  // Clicks that some steps wait for (capture phase: the buttons' own handlers may open dialogs)
  document.addEventListener('click', (e) => {
    if (!st) return;
    const r = e.target.closest('.rail-item[data-key]');
    if (r) st.clicked.add('cat:' + r.dataset.key);
    if (e.target.closest('#codeBtn')) st.clicked.add('code');
    update();
  }, true);
  // A tap on a plan's segment step (path.js) counts as a click too
  ws.addChangeListener((e) => {
    if (st && e.type === Blockly.Events.CLICK) { const b = ws.getBlockById(e.blockId); if (b && b.type === 'path_seg') st.clicked.add('seg'); }
    update();
  });
  $('pyText').addEventListener('input', update);
  // Hide the card on the home page or in other programs, bring it back when the tutorial program is open again
  new MutationObserver(update).observe(document.body, {attributes:true, attributeFilter:['class']});

  // Another firmware: the Learn list and the open tutorial's steps follow it (staying on the same step if it's still there)
  function render() {
    renderCards();
    if (!st) return;
    const s = st.steps[st.i], k = (st.steps = stepsOf(st.t)).indexOf(s);
    st.i = Math.min(k >= 0 ? k : st.i, st.steps.length - 1);
    show();
  }

  renderCards();
  return {SECTIONS, ALL, start, stop, render, update};
})();
