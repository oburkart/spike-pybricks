/* Competition plan: the mission programs a team runs at a match, in order. Kept in this browser for all programs
   (setting missions.plan = [program id, ...]), like the robot setup. Drag programs from the list on the right into
   the run order on the left, and drag them up and down (or use + add, ▲ ▼ and ✕). Deploy wipes every slot of the hub,
   then sends mission 1 to slot 0, mission 2 to slot 1, ... without starting them (app.js sendProgram), and selects
   slot 0, so at the table the hub's buttons step through the missions in order. Needs a hub with slots (BOOSTR or
   LEGO firmware). The robot setup is checked once first (app.js deployPortCheck), and Pybricks missions carry the
   start-up check too. Uses app.js globals at run time (hubLink, hasSlots, wipeSlots, sendProgram, deployPortCheck, hubLabel). */
const Missions = (() => {
  const KEY = 'missions.plan';
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  // Deleted programs drop out of the plan
  function get() {
    const have = new Set(Projects.list().map(m => m.id));
    return (AppSettings.get(KEY, []) || []).filter(id => have.has(id));
  }
  const set = (ids) => AppSettings.set(KEY, ids);
  const slotCount = () => hubLink.kind === 'lego' ? SLOTS : hubLink.slots || 25;

  // Why the plan can't be deployed now, or ''
  function cantDeploy(plan) {
    if (!plan.length) return 'Add at least one mission first.';
    if (!hubLink.connected) return 'Connect the hub first (the Connect button in the editor).';
    if (!hasSlots(hubLink)) return 'This hub keeps only one program (stock Pybricks). A plan needs slots: install the BOOSTR firmware (Settings ⚙) or use a LEGO hub.';
    if (plan.length > slotCount()) return 'The plan has ' + plan.length + ' missions, but ' + hubLink.name + ' has ' + slotCount() + ' slots.';
    return '';
  }

  function dialog() {
    let plan = get(), drag = null;   // drag: id of the program being dragged
    const c = Dialogs.open('<div class="dlg-title">Competition plan</div><button class="dlg-x" data-act="x">✕</button>' +
      '<div class="dlg-body"><div class="dlg-msg">Drag the missions you run at the competition into the order you run them. ' +
      '<b>Deploy</b> wipes the hub and puts mission 1 in slot 0, mission 2 in slot 1, and so on, without running them. ' +
      'At the table, the hub’s left and right buttons pick the mission and the center button starts it.</div>' +
      '<div class="mp-cols"><div class="mp-col"><b>Run order</b><div class="mp-list" data-list="plan"></div></div>' +
      '<div class="mp-col"><b>Programs</b><div class="mp-list" data-list="all"></div></div></div><div class="dlg-err"></div></div>' +
      '<div class="dlg-foot"><button data-act="clear">CLEAR</button><span class="vsep"></span>' +
      '<button data-act="deploy">DEPLOY TO HUB</button><span class="vsep"></span><button data-act="x">CLOSE</button></div>', true);
    const L = (n) => c.querySelector('[data-list="' + n + '"]'), err = c.querySelector('.dlg-err');
    const row = (m, i) => '<div class="mp-row" draggable="true" data-id="' + esc(m.id) + '">' +
      (i != null ? '<b class="mp-slot">' + (i + 1) + '</b>' : '') +
      '<span class="mp-name">' + esc(m.name) + '<i>' + (i != null ? 'slot ' + i + ' · ' : '') + (m.kind === 'py' ? 'Python' : 'blocks') + '</i></span>' +
      (i != null ? '<button class="sp-btn" data-act="up" title="Earlier">▲</button><button class="sp-btn" data-act="down" title="Later">▼</button>' +
        '<button class="sp-btn" data-act="remove" title="Take it out of the plan">✕</button>'
        : '<button class="sp-btn" data-act="add" title="Add it at the end of the run order">+ add</button>') + '</div>';
    function render() {
      const list = Projects.list(), byId = Object.fromEntries(list.map(m => [m.id, m]));
      L('plan').innerHTML = plan.map((id, i) => row(byId[id], i)).join('') || '<div class="mp-empty">Drag programs here</div>';
      L('all').innerHTML = list.filter(m => !plan.includes(m.id)).sort((a, b) => a.name.localeCompare(b.name)).map(m => row(m, null)).join('') ||
        '<div class="mp-empty">Every program is in the plan</div>';
      set(plan);
      err.textContent = hubLink.connected && hasSlots(hubLink) && plan.length > slotCount() ? cantDeploy(plan) : '';
    }
    // Where a drop into the run order goes: before the first row whose middle is below the pointer
    function dropIndex(e) {
      const rows = [...L('plan').querySelectorAll('.mp-row')];
      const i = rows.findIndex(r => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
      return i < 0 ? rows.length : i;
    }
    function mark(i) {
      const rows = L('plan').querySelectorAll('.mp-row');
      rows.forEach((r, k) => r.classList.toggle('mp-before', k === i));
      L('plan').classList.toggle('mp-at-end', i != null && i === rows.length && rows.length > 0);
    }
    c.addEventListener('dragstart', (e) => {
      const r = e.target.closest && e.target.closest('.mp-row');
      if (!r) return;
      drag = r.dataset.id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', drag);
      r.classList.add('mp-drag');
    });
    c.addEventListener('dragend', () => { drag = null; mark(null); c.querySelectorAll('.mp-drag').forEach(r => r.classList.remove('mp-drag')); });
    c.addEventListener('dragover', (e) => {
      const list = drag && e.target.closest && e.target.closest('.mp-list');
      if (!list) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      mark(list.dataset.list === 'plan' ? dropIndex(e) : null);
    });
    // Into the run order: at the marked place. Back onto Programs: out of the plan.
    c.addEventListener('drop', (e) => {
      const list = drag && e.target.closest && e.target.closest('.mp-list');
      if (!list) return;
      e.preventDefault();
      const from = plan.indexOf(drag);
      if (list.dataset.list === 'plan') {
        let to = dropIndex(e);
        if (from >= 0) { plan.splice(from, 1); if (from < to) to--; }
        plan.splice(to, 0, drag);
      } else if (from >= 0) plan.splice(from, 1);
      drag = null;
      render();
    });
    c.addEventListener('dblclick', (e) => {
      const r = e.target.closest && e.target.closest('[data-list="all"] .mp-row');
      if (r) { plan.push(r.dataset.id); render(); }
    });
    c.addEventListener('click', (e) => {
      const a = e.target.dataset && e.target.dataset.act;
      if (!a) return;
      const r = e.target.closest('.mp-row'), i = r ? plan.indexOf(r.dataset.id) : -1;
      if (a === 'x') { Dialogs.close(); return; }
      if (a === 'deploy') {
        const why = cantDeploy(plan);
        if (why) { err.textContent = why; return; }
        Dialogs.close(); deploy(plan); return;
      }
      if (a === 'add') plan.push(r.dataset.id);
      if (a === 'remove') plan.splice(i, 1);
      if (a === 'up' && i > 0) plan.splice(i - 1, 0, plan.splice(i, 1)[0]);
      if (a === 'down' && i >= 0 && i < plan.length - 1) plan.splice(i + 1, 0, plan.splice(i, 1)[0]);
      if (a === 'clear') plan = [];
      render();
    });
    render();
  }

  // Wipe, then each mission into its slot, not started. Stops at the first program that can't go.
  async function deploy(plan) {
    const n = slotCount(), k = plan.length, where = k > 1 ? 'slots 0–' + (k - 1) : 'slot 0';
    if (!await Dialogs.confirmBox('Wipe all ' + n + ' slots of ' + hubLink.name + ' and deploy ' + k + ' mission' + (k > 1 ? 's' : '') + ' to ' + where + '?\n' +
      'Programs from other computers or the SPIKE App are removed too. Nothing is started.', 'DEPLOY')) return;
    const opts = {};   // one robot for every mission: the ports are checked once, before anything is wiped
    if (!await deployPortCheck(opts)) return;
    $('missionsBtn').disabled = true;
    try {
      await wipeSlots();
      for (let i = 0; i < k; i++) {
        const p = Projects.get(plan[i]);
        conLog('Mission ' + (i + 1) + ': “' + p.name + '” → slot ' + i + '\n', 'sys');
        await sendProgram(p, i, opts);
      }
      await hubLink.setSlot(0);
      conLog('Deployed ' + k + ' mission' + (k > 1 ? 's' : '') + ' to ' + hubLink.name + ' (not started). Slot 0 is selected: ' +
        'the hub’s right button goes to the next mission, the center button starts it.\n', 'sys');
    } catch (e) { conLog('Deploy stopped: ' + e.message + '\n', 'err'); }
    $('missionsBtn').disabled = false;
    hubLabel(hubLink);
  }

  return {get, dialog};
})();
