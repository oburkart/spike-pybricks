/* Interactive tutorials (content in tutorials.js). The home page lists them by section; starting one opens
   a practice program and a coach card that checks the blocks while the student builds. */
const Tutorial = (() => {
  const DONE_KEY = 'tutorialsDone', OPEN_KEY = 'tutorialsOpen', HIDE_KEY = 'tutorialsHidden';
  const SECTIONS = TutorialData.SECTIONS;
  const ALL = SECTIONS.flatMap(s => s.tutorials.map(t => Object.assign(t, {section:s, color:s.color})));
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const done = () => load(DONE_KEY, []);
  const markDone = (id) => { const d = done(); if (!d.includes(id)) { d.push(id); save(DONE_KEY, d); } };
  const nextOf = (t) => ALL[ALL.indexOf(t) + 1] || null;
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
    c.querySelector('.mins').textContent = t.steps.length + ' steps · ' + t.minutes + ' min';
    c.onclick = () => start(t);
    return c;
  }

  function renderCards() {
    const box = $('learn'), d = done(), hidden = load(HIDE_KEY, false);
    const n = ALL.filter(t => d.includes(t.id)).length, next = ALL.find(t => !d.includes(t.id));
    box.innerHTML = '<div class="learn-head"><div class="learn-title"><b>🎓 Learn</b><span>Step-by-step tutorials that check your blocks as you go.</span></div>' +
      '<div class="learn-prog" title="Tutorials finished in this browser"><span></span><i><em></em></i></div>' +
      '<button class="pill" data-k="toggle"></button></div>';
    box.querySelector('.learn-prog span').textContent = n + ' of ' + ALL.length + ' done';
    box.querySelector('.learn-prog em').style.width = Math.round(n / ALL.length * 100) + '%';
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
    let open = load(OPEN_KEY, null);
    if (!open) open = [(SECTIONS.find(s => s.tutorials.some(t => !d.includes(t.id))) || SECTIONS[0]).key];
    const secs = document.createElement('div'); secs.className = 'learn-sections';
    SECTIONS.forEach(s => {
      const k = s.tutorials.filter(t => d.includes(t.id)).length;
      const det = document.createElement('details'); det.className = 'learn-sec'; det.open = open.includes(s.key);
      det.style.setProperty('--tc', s.color);
      det.innerHTML = '<summary><span class="sec-ico"></span><b></b><span class="sec-count"></span></summary><div class="learn-list"></div>';
      det.querySelector('.sec-ico').textContent = s.icon;
      det.querySelector('b').textContent = s.name;
      det.querySelector('.sec-count').textContent = k === s.tutorials.length ? '✓ all done' : k + ' / ' + s.tutorials.length;
      s.tutorials.forEach(t => det.querySelector('.learn-list').appendChild(card(t, d)));
      det.addEventListener('toggle', () => {
        const o = new Set(load(OPEN_KEY, open)); if (det.open) o.add(s.key); else o.delete(s.key); save(OPEN_KEY, [...o]);
      });
      secs.appendChild(det);
    });
    box.appendChild(secs);
  }

  // ---------------- coach card ----------------
  let st = null;   // {t, prog, i, passed:Set, clicked:Set}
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
    const p = Projects.create('Tutorial: ' + t.title, 'blocks', {workspace:t.start || START});
    openProject(p.id);
    st = {t, prog:p.id, i:0, passed:new Set(), clicked:new Set()};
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
    const s = st.t.steps[st.i], last = st.i === st.t.steps.length - 1, nt = nextOf(st.t);
    panel.style.setProperty('--tc', st.t.color);
    panel.querySelector('.tut-step').textContent = st.t.icon + ' ' + st.t.title + ' · step ' + (st.i + 1) + ' of ' + st.t.steps.length;
    panel.querySelector('h3').textContent = s.title;
    panel.querySelector('.tut-text').innerHTML = s.text;
    const more = panel.querySelector('.tut-more');
    more.hidden = !s.more; more.querySelector('div').innerHTML = s.more || '';
    panel.querySelector('.tut-dots').innerHTML = st.t.steps.map((x, k) => '<i class="' + (k < st.i ? 'past' : k === st.i ? 'now' : '') + '"></i>').join('');
    q('back').disabled = st.i === 0;
    q('next').textContent = last ? 'Finish' : 'Next';
    q('nextTut').hidden = !(last && nt);
    if (nt) q('nextTut').textContent = 'Next tutorial: ' + nt.icon + ' ' + nt.title + ' →';
    update();
  }

  // Run the step check and show or hide the card; called on every workspace change too
  function update() {
    if (!st) return;
    const here = typeof cur !== 'undefined' && cur && cur.id === st.prog && document.body.classList.contains('view-blocks');
    panel.hidden = !here;
    if (!here) { highlight(null); return; }
    place();
    const s = st.t.steps[st.i];
    let ok = !s.check;
    if (s.check) { try { ok = !!s.check(st); } catch (e) { ok = false; } }
    if (ok && s.check) st.passed.add(st.i);
    ok = ok || st.passed.has(st.i);
    const status = panel.querySelector('.tut-status');
    status.className = 'tut-status' + (s.check ? (ok ? ' ok' : ' wait') : '');
    status.innerHTML = !s.check ? '' : ok ? '✓ Nice work!' : (s.hint || 'Do the step above to unlock Next.');
    q('next').disabled = !ok;
    q('skip').hidden = !s.check || ok;
    highlight(ok && s.check ? null : s.target);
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
    if (st.i + d >= st.t.steps.length) { finish(); stop(); return; }
    st.i = Math.max(0, st.i + d); panel.querySelector('.tut-more').open = false; show();
  }
  q('next').onclick = () => go(1);
  q('back').onclick = () => go(-1);
  q('skip').onclick = () => { if (st) { st.passed.add(st.i); update(); } };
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
  ws.addChangeListener(update);
  // Hide the card on the home page or in other programs, bring it back when the tutorial program is open again
  new MutationObserver(update).observe(document.body, {attributes:true, attributeFilter:['class']});

  renderCards();
  return {SECTIONS, ALL, start, stop};
})();
