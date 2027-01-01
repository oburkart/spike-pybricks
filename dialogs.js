/* Dialogs: name prompts, "Make a block" and the melody editor */
const Dialogs = (() => {
  const root = () => document.getElementById('dlg');
  const PUBROW = '<label class="pub-row"><input type="checkbox" id="pubChk"> Make public (other programs can import it)</label>';
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  function open(html, wide) {
    root().innerHTML = '<div class="dlg-card' + (wide ? ' wide' : '') + '">' + html + '</div>';
    root().hidden = false;
    return root().firstChild;
  }
  function close() { root().hidden = true; root().innerHTML = ''; }

  // ---------- simple name prompt (variables, lists) ----------
  function askName(title, placeholder, validate, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const c = open('<div class="dlg-title">' + esc(title) + '</div><button class="dlg-x" data-act="x">\u2715</button>' +
        '<div class="dlg-body"><input class="dlg-input" placeholder="' + esc(placeholder) + '" maxlength="60" value="' + esc(opts.initial || '') + '">' +
        '<div class="dlg-err"></div>' + (opts.publicCheck ? PUBROW : '') + '</div>' +
        '<div class="dlg-foot"><button data-act="cancel">CANCEL</button><span class="vsep"></span><button data-act="save">SAVE</button></div>');
      const inp = c.querySelector('input'), err = c.querySelector('.dlg-err');
      inp.focus(); inp.select();
      const done = (v) => { close(); resolve(v); };
      const save = () => {
        const v = inp.value.trim();
        if (!v) { err.textContent = 'Please enter a name.'; return; }
        const m = validate ? validate(v) : '';
        if (m) { err.textContent = m; return; }
        done(opts.publicCheck ? {name:v, pub:c.querySelector('#pubChk').checked} : v);
      };
      c.addEventListener('click', (e) => {
        const a = e.target.dataset && e.target.dataset.act;
        if (a === 'x' || a === 'cancel') done(null);
        if (a === 'save') save();
      });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') done(null); });
    });
  }

  // ---------- Make a block ----------
  function makeBlock() {
    return new Promise((resolve) => {
      let items = [{kind:'label', text:'block name'}];
      let sel = 0, first = true;
      const c = open('<div class="dlg-title">Make a block</div><button class="dlg-x" data-act="x">\u2715</button>' +
        '<div class="dlg-body mb">' +
          '<div class="mb-stage"><button class="mb-trash" data-act="trash" title="Delete selected">\uD83D\uDDD1</button><div class="mb-block" id="mbBlock"></div></div>' +
          '<div class="mb-bar"></div><div class="dlg-err" id="mbErr"></div>' +
          '<div class="mb-adds">' +
            '<button class="mb-add" data-act="num"><span class="tile"><span class="shape oval"></span></span><b>Add an input</b><small>number or text</small></button>' +
            '<button class="mb-add" data-act="bool"><span class="tile"><span class="shape hex"></span></span><b>Add an input</b><small>boolean</small></button>' +
            '<button class="mb-add" data-act="label"><span class="tile"><span class="txt">text</span></span><b>Add a label</b><small>&nbsp;</small></button>' +
          '</div>' + PUBROW + '</div>' +
        '<div class="dlg-foot"><button data-act="cancel">CANCEL</button><span class="vsep"></span><button data-act="save">SAVE</button></div>');
      const blockEl = c.querySelector('#mbBlock'), err = c.querySelector('#mbErr');

      function render() {
        blockEl.innerHTML = '';
        items.forEach((it, i) => {
          const s = document.createElement('span');
          s.className = 'mb-item ' + it.kind + (i === sel ? ' sel' : '');
          const inp = document.createElement('input');
          inp.value = it.text; inp.size = Math.max(4, it.text.length + 1);
          inp.addEventListener('focus', () => { sel = i; blockEl.querySelectorAll('.mb-item').forEach((x, j) => x.classList.toggle('sel', j === i)); });
          inp.addEventListener('input', () => { it.text = inp.value; inp.size = Math.max(4, inp.value.length + 1); });
          s.appendChild(inp); blockEl.appendChild(s);
        });
        const target = blockEl.querySelectorAll('input')[sel];
        if (target) { target.focus(); if (first) { target.select(); first = false; } }
      }
      const done = (v) => { close(); resolve(v); };
      function save() {
        const labels = items.filter(i => i.kind === 'label').map(i => i.text.trim()).filter(Boolean);
        if (!labels.length) { err.textContent = 'A block needs at least one label.'; return; }
        const seen = new Set(), args = [];
        items.filter(i => i.kind !== 'label').forEach((i, n) => {
          let nm = (i.text.trim() || 'input' + (n + 1)).replace(/\s+/g, '_');
          while (seen.has(nm)) nm += '_';
          seen.add(nm); args.push(nm);
        });
        done({name: labels.join(' '), args, pub: c.querySelector('#pubChk').checked});
      }
      c.addEventListener('click', (e) => {
        const t = e.target.closest('[data-act]'); if (!t) return;
        const a = t.dataset.act; err.textContent = '';
        if (a === 'x' || a === 'cancel') return done(null);
        if (a === 'save') return save();
        if (a === 'trash') {
          const labelCount = items.filter(i => i.kind === 'label').length;
          if (items.length > 1 && !(items[sel].kind === 'label' && labelCount === 1)) { items.splice(sel, 1); sel = Math.max(0, sel - 1); render(); }
          else err.textContent = 'A block needs at least one label.';
          return;
        }
        if (a === 'num') items.push({kind:'num', text:'number or text'});
        if (a === 'bool') items.push({kind:'bool', text:'boolean'});
        if (a === 'label') items.push({kind:'label', text:'text'});
        sel = items.length - 1; first = true; render();
      });
      render();
    });
  }

  // ---------- Melody editor ----------
  const SEMI = {C:0, D:2, E:4, F:5, G:7, A:9, B:11};
  function noteFreq(n) {
    const m = /^([A-G])(#|b)?(\d)/.exec(n); if (!m) return 0;
    let semi = SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return 440 * Math.pow(2, ((12 * (Number(m[3]) + 1) + semi) - 69) / 12);
  }
  let actx = null;
  function tone(freq, secs, when) {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = (when !== undefined ? when : actx.currentTime);
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.05, secs));
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + secs + 0.05);
  }
  const DURS = [['1','\uD834\uDD5D whole'],['2','\u00BD half'],['4','\u00BC quarter'],['8','\u215B eighth'],['16','1/16']];
  const pretty = (n) => { const [nm, d] = n.split('/'); return nm + ' ' + ({'1':'1','2':'\u00BD','4':'\u00BC','8':'\u215B','16':'1/16'}[d.replace('.', '')] || d) + (d.endsWith('.') ? '.' : ''); };

  function melody(value, tempo) {
    return new Promise((resolve) => {
      let notes = (value || '').split(/\s+/).filter(Boolean);
      let oct = 4, dur = '4', dotted = false, sel = -1;
      tempo = Number(tempo) || 120;
      const c = open('<div class="dlg-title">Melody editor</div><button class="dlg-x" data-act="x">\u2715</button>' +
        '<div class="dlg-body"><div class="mel-seq" id="melSeq"></div>' +
        '<div class="mel-tools">' +
          '<span id="melDur"></span>' +
          '<label class="mel-dot"><input type="checkbox" id="melDot"> dotted</label>' +
          '<button data-act="rest">Rest</button><button data-act="del">\u232B Delete</button><button data-act="clear">Clear</button>' +
          '<span class="grow"></span><button data-act="octdn">\u25C0</button><span id="melOct"></span><button data-act="octup">\u25B6</button>' +
        '</div><div class="mel-piano" id="melPiano"></div>' +
        '<div class="mel-tools"><button class="mel-play" data-act="play">\u25B6 Preview</button><span class="mel-tempo">Tempo ' + tempo + ' bpm (set on the block)</span></div>' +
        '</div><div class="dlg-foot"><button data-act="cancel">CANCEL</button><span class="vsep"></span><button data-act="save">SAVE</button></div>', true);
      const seq = c.querySelector('#melSeq'), piano = c.querySelector('#melPiano');

      const suffix = () => '/' + dur + (dotted ? '.' : '');
      function drawSeq() {
        seq.innerHTML = notes.length ? '' : '<span class="mel-empty">Tap piano keys to add notes</span>';
        notes.forEach((n, i) => {
          const b = document.createElement('button');
          b.className = 'chip' + (i === sel ? ' sel' : '') + (n[0] === 'R' ? ' rest' : '');
          b.textContent = pretty(n); b.onclick = () => { sel = (sel === i ? -1 : i); drawSeq(); };
          seq.appendChild(b);
        });
        seq.scrollLeft = seq.scrollWidth;
      }
      function drawDur() {
        c.querySelector('#melDur').innerHTML = DURS.map(([v, l]) => '<button data-dur="' + v + '" class="' + (v === dur ? 'on' : '') + '">' + l + '</button>').join('');
        c.querySelector('#melOct').textContent = 'C' + oct + ' \u2013 B' + (oct + 1);
      }
      function drawPiano() {
        const W = 40, names = ['C','D','E','F','G','A','B'];
        let html = '';
        for (let i = 0; i < 14; i++) {
          const nm = names[i % 7] + (oct + Math.floor(i / 7));
          html += '<button class="wk" style="left:' + (i * W) + 'px" data-note="' + nm + '">' + (i % 7 === 0 ? nm : '') + '</button>';
        }
        for (let i = 0; i < 14; i++) {
          const k = i % 7; if (k === 2 || k === 6) continue;
          const nm = names[k] + '#' + (oct + Math.floor(i / 7));
          html += '<button class="bk" style="left:' + ((i + 1) * W - 12) + 'px" data-note="' + nm + '"></button>';
        }
        piano.style.width = (14 * W) + 'px'; piano.innerHTML = html;
      }
      const add = (n) => {
        if (sel >= 0) { notes.splice(sel + 1, 0, n); sel = sel + 1; } else notes.push(n);
        drawSeq();
      };
      const secs = (n) => { const [, d] = n.split('/'); const base = 4 / parseInt(d, 10); return base * (60 / tempo) * (d.endsWith('.') ? 1.5 : 1); };
      const done = (v) => { close(); resolve(v); };

      c.addEventListener('change', (e) => { if (e.target.id === 'melDot') dotted = e.target.checked; });
      c.addEventListener('click', (e) => {
        const nb = e.target.closest('[data-note]');
        if (nb) { const n = nb.dataset.note + suffix(); tone(noteFreq(n), Math.min(0.4, secs(n))); add(n); return; }
        const db = e.target.closest('[data-dur]');
        if (db) { dur = db.dataset.dur; drawDur(); return; }
        const t = e.target.closest('[data-act]'); if (!t) return;
        switch (t.dataset.act) {
          case 'x': case 'cancel': return done(null);
          case 'save': return done(notes.join(' '));
          case 'rest': return add('R' + suffix());
          case 'del': if (sel >= 0) { notes.splice(sel, 1); sel = Math.min(sel, notes.length - 1); } else notes.pop(); return drawSeq();
          case 'clear': notes = []; sel = -1; return drawSeq();
          case 'octdn': if (oct > 2) { oct--; drawDur(); drawPiano(); } return;
          case 'octup': if (oct < 7) { oct++; drawDur(); drawPiano(); } return;
          case 'play': { let t0 = (actx || (actx = new (window.AudioContext || window.webkitAudioContext)())).currentTime + 0.05;
            notes.forEach((n) => { const s = secs(n); if (n[0] !== 'R') tone(noteFreq(n), s * 0.92, t0); t0 += s; }); return; }
        }
      });
      drawSeq(); drawDur(); drawPiano();
    });
  }

  // ---------- confirm ----------
  function confirmBox(message, okLabel) {
    return new Promise((resolve) => {
      const c = open('<div class="dlg-title">Confirm</div><button class="dlg-x" data-act="x">\u2715</button>' +
        '<div class="dlg-body"><div class="dlg-msg">' + esc(message).replace(/\n/g, '<br>') + '</div></div>' +
        '<div class="dlg-foot"><button data-act="cancel">CANCEL</button><span class="vsep"></span><button data-act="ok">' + esc(okLabel || 'OK') + '</button></div>');
      c.addEventListener('click', (e) => {
        const a = e.target.dataset && e.target.dataset.act;
        if (a === 'x' || a === 'cancel') { close(); resolve(false); }
        if (a === 'ok') { close(); resolve(true); }
      });
    });
  }

  // ---------- pick a program (import block) ----------
  function pickProgram(list, selected) {
    return new Promise((resolve) => {
      let pick = selected || '';
      const rows = list.length ? list.map(p => '<label class="pick-row"><input type="radio" name="pp" value="' + esc(p.id) + '"' +
        (p.id === pick ? ' checked' : '') + '><span>' + esc(p.name) + '</span></label>').join('')
        : '<div class="mel-empty">No other block programs yet. Create one and mark things public.</div>';
      const c = open('<div class="dlg-title">Import a program</div><button class="dlg-x" data-act="x">\u2715</button>' +
        '<div class="dlg-body"><div class="pick-list">' + rows + '</div></div>' +
        '<div class="dlg-foot"><button data-act="cancel">CANCEL</button><span class="vsep"></span><button data-act="save">SELECT</button></div>');
      c.addEventListener('change', (e) => { if (e.target.name === 'pp') pick = e.target.value; });
      c.addEventListener('click', (e) => {
        const a = e.target.dataset && e.target.dataset.act;
        if (a === 'x' || a === 'cancel') { close(); resolve(null); }
        if (a === 'save') { close(); resolve(pick || null); }
      });
    });
  }

  // ---------- public / private manager ----------
  function exportsDialog(items, current) {
    return new Promise((resolve) => {
      const rows = items.length ? items.map((it, i) => '<label class="pick-row"><input type="checkbox" data-i="' + i + '"' +
        (current.has(it.key) ? ' checked' : '') + '><span>' + esc(it.label) + '</span></label>').join('')
        : '<div class="mel-empty">Nothing to share yet. Make a variable, list or block first.</div>';
      const c = open('<div class="dlg-title">Public items (importable by other programs)</div><button class="dlg-x" data-act="x">\u2715</button>' +
        '<div class="dlg-body"><div class="pick-list">' + rows + '</div></div>' +
        '<div class="dlg-foot"><button data-act="cancel">CANCEL</button><span class="vsep"></span><button data-act="save">SAVE</button></div>');
      c.addEventListener('click', (e) => {
        const a = e.target.dataset && e.target.dataset.act;
        if (a === 'x' || a === 'cancel') { close(); resolve(null); }
        if (a === 'save') {
          const out = new Set();
          c.querySelectorAll('input[type=checkbox]').forEach(cb => { if (cb.checked) out.add(items[Number(cb.dataset.i)].key); });
          close(); resolve(out);
        }
      });
    });
  }

  // ---------- customize the toolbox: hide categories or single blocks ----------
  // hidden: {cats:Set of category keys, blocks:Set of block keys}; keyOf(item) and label(item) come from app.js
  // locked: the same shape, for what the hub's firmware can't run: shown grayed out and can't be checked
  function toolboxDialog(cats, hidden, keyOf, label, locked) {
    locked = locked || {cats:new Set(), blocks:new Set()};
    const NA = ' <i class="tb-na">not available on LEGO firmware</i>';
    const box = (isLocked, isHidden, data) => '<input type="checkbox" ' + data + (isLocked ? ' disabled' : isHidden ? '' : ' checked') + '>';
    return new Promise((resolve) => {
      const rows = cats.map((c, i) => {
        const lc = locked.cats.has(c.key);
        return '<div class="tb-cat"><label class="pick-row' + (lc ? ' tb-locked' : '') + '">' + box(lc, hidden.cats.has(c.key), 'data-c="' + i + '"') +
          '<b>' + esc(c.name) + '</b>' + (lc ? NA : '') + '</label>' +
          (c.blocks ? '<details><summary>' + c.blocks.length + ' blocks</summary>' + c.blocks.map((it, j) => {
            const lb = lc || locked.blocks.has(keyOf(it));
            return '<label class="pick-row tb-blk' + (lb ? ' tb-locked' : '') + '">' + box(lb, hidden.blocks.has(keyOf(it)), 'data-c="' + i + '" data-b="' + j + '"') +
              '<span>' + esc(label(it)) + '</span>' + (lb && !lc ? NA : '') + '</label>';
          }).join('') + '</details>' : '') +
          '</div>';
      }).join('');
      const c = open('<div class="dlg-title">Customize the toolbox</div><button class="dlg-x" data-act="x">✕</button>' +
        '<div class="dlg-body"><div class="dlg-msg">Uncheck what you don\'t use. Blocks already in your programs keep working. ' +
        'You can also right-click a block in the toolbox to hide it.</div><div class="pick-list tb-list">' + rows + '</div></div>' +
        '<div class="dlg-foot"><button data-act="cancel">CANCEL</button><span class="vsep"></span><button data-act="all">SHOW ALL</button>' +
        '<span class="vsep"></span><button data-act="save">SAVE</button></div>');
      c.addEventListener('click', (e) => {
        const a = e.target.dataset && e.target.dataset.act;
        if (a === 'x' || a === 'cancel') { close(); resolve(null); }
        if (a === 'all') c.querySelectorAll('input[type=checkbox]:not(:disabled)').forEach(cb => { cb.checked = true; });
        if (a === 'save') {
          const out = {cats:new Set(), blocks:new Set()};
          c.querySelectorAll('input[type=checkbox]').forEach(cb => {
            if (cb.checked || cb.disabled) return;
            const cat = cats[Number(cb.dataset.c)];
            if (cb.dataset.b === undefined) out.cats.add(cat.key); else out.blocks.add(keyOf(cat.blocks[Number(cb.dataset.b)]));
          });
          close(); resolve(out);
        }
      });
    });
  }

  // ---------- settings menu: switches apply at once (AppSettings); actions close it and return their value ----------
  // Items: [key, label, default] = switch (default off), {key, label, options:[[value, label]], def} = dropdown,
  // {key, label, text:true, def, placeholder} = text box
  function settingRow(it) {
    const o = Array.isArray(it) ? {key:it[0], label:it[1], def:!!it[2]} : it, k = esc(o.key), v = AppSettings.get(o.key, o.def);
    if (o.options) return '<label class="pick-row set-row"><span>' + esc(o.label) + '</span><select data-s="' + k + '">' +
      o.options.map(([ov, ol]) => '<option value="' + esc(ov) + '"' + (String(v) === String(ov) ? ' selected' : '') + '>' + esc(ol) + '</option>').join('') + '</select></label>';
    if (o.text) return '<label class="pick-row set-row"><span>' + esc(o.label) + '</span><input type="text" data-s="' + k + '" value="' +
      esc(v || '') + '" placeholder="' + esc(o.placeholder || '') + '" spellcheck="false"></label>';
    return '<label class="pick-row"><input type="checkbox" data-s="' + k + '"' + (v ? ' checked' : '') + '><span>' + esc(o.label) + '</span></label>';
  }
  function settingsDialog(groups, actions) {
    return new Promise((resolve) => {
      const c = open('<div class="dlg-title">Settings</div><button class="dlg-x" data-act="x">✕</button><div class="dlg-body set-body">' +
        groups.map(g => '<div class="set-title">' + esc(g.title) + '</div><div class="pick-list">' + g.items.map(settingRow).join('') + '</div>').join('') +
        (actions.length ? '<div class="set-title">More</div><div class="choice-list">' + actions.map(a => '<button data-v="' + esc(a.value) + '">' + esc(a.label) + '</button>').join('') + '</div>' : '') +
        '</div><div class="dlg-foot"><button data-act="x">CLOSE</button></div>');
      const save = (e) => { const t = e.target, k = t.dataset && t.dataset.s; if (k) AppSettings.set(k, t.type === 'checkbox' ? t.checked : t.value); };
      c.addEventListener('change', save);
      c.addEventListener('input', (e) => { if (e.target.type === 'text') save(e); });
      c.addEventListener('click', (e) => {
        if (e.target.dataset && e.target.dataset.act === 'x') { close(); resolve(null); return; }
        const v = e.target.closest && e.target.closest('[data-v]');
        if (v) { close(); resolve(v.dataset.v); }
      });
    });
  }

  // ---------- choose one of several actions ----------
  function choice(title, message, options) {
    return new Promise((resolve) => {
      const c = open('<div class="dlg-title">' + esc(title) + '</div><button class="dlg-x" data-act="x">\u2715</button>' +
        '<div class="dlg-body"><div class="dlg-msg">' + esc(message).replace(/\n/g, '<br>') + '</div><div class="choice-list">' +
        options.map(o => '<button data-v="' + esc(o.value) + '">' + esc(o.label) + '</button>').join('') + '</div></div>');
      c.addEventListener('click', (e) => {
        if (e.target.dataset && e.target.dataset.act === 'x') { close(); resolve(null); return; }
        const v = e.target.dataset && e.target.dataset.v;
        if (v) { close(); resolve(v); }
      });
    });
  }

  // ---------- Hub programs (LEGO): what ▶ put in each slot ----------
  // rows [{slot, name, state, sent, here}]. Resolves {act:'pick'|'run'|'clear', slot}, {act:'rename'|'wipe'} or null.
  // note: replaces the LEGO explanation (BOOSTR hubs list every slot themselves)
  function hubPrograms(hubName, rows, note) {
    return new Promise((resolve) => {
      const btn = (a, s, l, t) => '<button class="sp-btn" data-a="' + a + '" data-slot="' + s + '"' + (t ? ' title="' + esc(t) + '"' : '') + '>' + l + '</button>';
      const list = rows.length ? rows.map(r => '<div class="pick-row hp-row' + (r.here ? ' hp-here' : '') + '"><b class="hp-slot">' + r.slot + '</b>' +
        '<span class="hp-name">' + esc(r.name) + '<i>' + esc(r.state) + ' · sent ' + esc(r.sent) + '</i></span>' +
        btn('pick', r.slot, 'use slot', 'Choose this slot in the slot picker') + btn('run', r.slot, 'run') + btn('clear', r.slot, 'clear', 'Remove it from the hub') + '</div>').join('')
        : '<div class="hp-empty">Nothing yet. Choose a slot with the hub’s buttons or the slot picker, then press ▶.</div>';
      const c = open('<div class="dlg-title">Programs on ' + esc(hubName) + '</div><button class="dlg-x" data-act="x">✕</button>' +
        '<div class="dlg-body"><div class="dlg-msg">' + (note ? esc(note) : 'What ▶ put in each slot of this hub from this browser. Slots that aren’t listed are empty, ' +
        'or hold programs from somewhere else (the SPIKE App, another computer).') + '</div><div class="pick-list">' + list + '</div></div>' +
        '<div class="dlg-foot"><button data-a="rename">RENAME HUB…</button><button data-a="wipe" title="Remove the programs from every slot of this hub">WIPE ALL…</button>' +
        '<span class="vsep"></span><button data-act="x">CLOSE</button></div>');
      c.addEventListener('click', (e) => {
        const t = e.target.dataset || {};
        if (t.act === 'x') { close(); resolve(null); return; }
        if (t.a) { close(); resolve({act:t.a, slot:Number(t.slot)}); }
      });
    });
  }

  return {open, askName, makeBlock, melody, close, confirmBox, pickProgram, exportsDialog, toolboxDialog, settingsDialog, choice, hubPrograms};
})();
