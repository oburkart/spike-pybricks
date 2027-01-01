/* App bootstrap: one continuous, always-open flyout + custom left rail */
const THEME = Blockly.Theme.defineTheme('spike', {
  base: Blockly.Themes.Classic,
  blockStyles: {
    math_blocks:{colourPrimary:COL.operators}, logic_blocks:{colourPrimary:COL.operators},
    text_blocks:{colourPrimary:COL.operators}, loop_blocks:{colourPrimary:COL.control},
    variable_blocks:{colourPrimary:COL.variables}, variable_dynamic_blocks:{colourPrimary:COL.variables},
    procedure_blocks:{colourPrimary:COL.myblocks}, list_blocks:{colourPrimary:COL.operators}
  },
  componentStyles:{workspaceBackgroundColour:'#fcfcfc', flyoutBackgroundColour:'#ffffff',
    flyoutOpacity:1, scrollbarColour:'#d9d9d9'},
  fontStyle:{family:'"Segoe UI", Arial, sans-serif', weight:'600', size:9}
});

const ws = Blockly.inject('blocklyDiv', {
  toolbox: {kind:'flyoutToolbox', contents:[{kind:'label', text:'Loading'}]},
  theme: THEME, renderer: 'zelos',
  grid: {spacing:24, length:2, colour:'#cfcfcf', snap:true},
  zoom: {controls:false, wheel:true, startScale:0.85, maxScale:2, minScale:0.4, scaleSpeed:1.2},
  move: {scrollbars:false, drag:true, wheel:true},
  trashcan: false
});

const $ = (id) => document.getElementById(id);

// Wheel scrolls the canvas, Ctrl/⌘ + wheel (or a trackpad pinch) zooms. Without scrollbars Blockly would zoom on
// every wheel turn, so plain wheel events are handled here before Blockly sees them. The toolbox scrolls as before.
$('blocklyDiv').addEventListener('wheel', (e) => {
  if (e.ctrlKey || e.metaKey || (e.target.closest && e.target.closest('.blocklyFlyout'))) return;
  e.preventDefault(); e.stopPropagation();
  const k = e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? 400 : 1;   // lines / pages -> pixels
  let dx = e.deltaX * k, dy = e.deltaY * k;
  if (e.shiftKey && !dx) { dx = dy; dy = 0; }
  ws.scroll(ws.scrollX - dx, ws.scrollY - dy);
}, {capture:true, passive:false});
// Zooming changes the canvas only: the toolbox blocks keep their size
ws.getFlyout().getFlyoutScale = () => 0.85;
const btn = (text, key) => ({kind:'button', text, callbackKey:key, callbackkey:key});
const xmlBlock = (el) => ({kind:'block', blockxml:Blockly.Xml.domToText(el)});
const lblk = (type, inputs, id) => ({kind:'block', type, inputs, fields:{LIST:{id}}});

let cur = null;          // open program
let loading = false;
let sig = '';

const importIds = () => [...new Set(ws.getBlocksByType('import_program', false)
  .map(b => b.getFieldValue('PROG')).filter(Boolean))];

function dynamicItems(kind) {
  const items = [];
  if (kind === 'VARIABLE') {
    items.push(btn('Make a Variable', 'MAKE_VARIABLE'));
    Blockly.Variables.flyoutCategoryBlocks(ws).forEach(el => items.push(xmlBlock(el)));
    items.push(btn('Make a List', 'MAKE_LIST'));
    const lists = ws.getVariablesOfType('List');
    lists.forEach(v => items.push({kind:'block', type:'list_var', fields:{LIST:{id:v.getId()}}}));
    if (lists.length) {
      const id = lists[0].getId();
      items.push(lblk('list_add', {ITEM:txt('thing')}, id), lblk('list_delete', {IDX:num(1)}, id),
        lblk('list_delete_all', null, id), lblk('list_insert', {ITEM:txt('thing'), IDX:num(1)}, id),
        lblk('list_replace', {IDX:num(1), ITEM:txt('thing')}, id), lblk('list_item', {IDX:num(1)}, id),
        lblk('list_length', null, id), lblk('list_contains', {ITEM:txt('thing')}, id));
    }
  } else {
    items.push(btn('Make a Block', 'MAKE_BLOCK'));
    items.push({kind:'block', type:'import_program'});
    Blockly.Procedures.flyoutCategory(ws).forEach(el => {
      if (el.tagName.toLowerCase() === 'block' && /^procedures_call/.test(el.getAttribute('type'))) {
        // give every input a typeable value pill
        const n = el.querySelectorAll('mutation > arg').length;
        for (let i = 0; i < n; i++) {
          const v = document.createElementNS(el.namespaceURI, 'value'); v.setAttribute('name', 'ARG' + i);
          const sh = document.createElementNS(el.namespaceURI, 'shadow'); sh.setAttribute('type', 'any_value');
          const f = document.createElementNS(el.namespaceURI, 'field'); f.setAttribute('name', 'VALUE'); f.textContent = '0';
          sh.appendChild(f); v.appendChild(sh); el.appendChild(v);
        }
        items.push(xmlBlock(el));
      }
    });
    importIds().forEach(id => {
      const ex = Projects.exportsOf(id);
      if (!ex) return;
      ex.procs.forEach(p => {
        const inputs = {};
        p.args.forEach((a, i) => { inputs['ARG' + i] = {shadow:{type:'any_value', fields:{VALUE:'0'}}}; });
        items.push({kind:'block', type:'lib_call', extraState:{name:p.name, args:p.args}, inputs});
      });
    });
  }
  return items;
}

// Toolbox customizing: hidden categories and blocks, kept in this browser for all programs
const TB_KEY = 'toolboxHidden';
const itemKey = (it) => it.type + (it.fields || it.extraState ? JSON.stringify([it.fields || null, it.extraState || null]) : '');
// Robot setup (robot.js): parts for devices that aren't set up are hidden too, unless Customize showed them again
const AUTO_BLOCKS = {color:['sensor_color', 'sensor_is_color', 'sensor_reflect'], distance:['sensor_distance'], force:['sensor_force', 'sensor_pressed']};
function autoHidden() {
  const out = {cats:new Set(), blocks:new Set()}, k = RobotPorts.kinds();
  if (!k) return out;   // nothing set up yet: show everything
  if (!k.has('motor')) { out.cats.add('motors'); out.cats.add('movement'); }
  const sensors = CATS.find(c => c.key === 'sensors').blocks;
  Object.keys(AUTO_BLOCKS).forEach(kind => { if (!k.has(kind)) sensors.filter(it => AUTO_BLOCKS[kind].includes(it.type)).forEach(it => out.blocks.add(itemKey(it))); });
  return out;
}
// LEGO firmware (firmware.js): blocks it can't run are hidden too, and Customize can't show them again
function fwHidden() {
  const f = Firmware.hiddenBlocks(), blocks = new Set();
  CATS.forEach(c => (c.blocks || []).forEach(it => { if (f.types.has(it.type)) blocks.add(itemKey(it)); }));
  return {cats:f.cats, blocks};
}
const tbSaved = () => { try { return JSON.parse(localStorage.getItem(TB_KEY)) || {}; } catch (e) { return {}; } };
function tbHidden() {
  const a = autoHidden(), f = fwHidden(), h = tbSaved();
  const shown = new Set(h.shown || []), auto = (s) => [...s].filter(k => !shown.has(k));
  return {cats:new Set((h.cats || []).concat(auto(a.cats), [...f.cats])), blocks:new Set((h.blocks || []).concat(auto(a.blocks), [...f.blocks]))};
}
// Hidden by the robot setup is not saved as hidden; checked again is saved as shown.
// Hidden by the firmware keeps whatever was saved before, so a Pybricks hub brings it back.
function setTbHidden(h) {
  const f = fwHidden(), was = tbSaved(), keep = (s, fs, saved) =>
    new Set([...s].filter(k => !fs.has(k)).concat([...fs].filter(k => (saved || []).includes(k))));
  h = {cats:keep(h.cats, f.cats, was.cats), blocks:keep(h.blocks, f.blocks, was.blocks)};
  const a = autoHidden(), shown = [...a.cats].filter(k => !h.cats.has(k)).concat([...a.blocks].filter(k => !h.blocks.has(k)));
  try { localStorage.setItem(TB_KEY, JSON.stringify({cats:[...h.cats].filter(k => !a.cats.has(k)), blocks:[...h.blocks].filter(k => !a.blocks.has(k)), shown})); } catch (e) {}
}
// A category with every block hidden counts as hidden
function visibleCats() {
  const h = tbHidden();
  return CATS.filter(c => !h.cats.has(c.key) && (c.dynamic || c.blocks.some(it => !h.blocks.has(itemKey(it)))));
}
// Readable text of a toolbox block, for the customize dialog
const labelCache = {};
function blockLabel(it) {
  const k = itemKey(it);
  if (labelCache[k]) return labelCache[k];
  const w = new Blockly.Workspace(), st = Object.assign({}, it);
  delete st.kind;
  let t = it.type;
  try { t = Blockly.serialization.blocks.append(st, w).toString().replace(/\s+/g, ' ').trim() || t; } catch (e) {}
  w.dispose();
  return (labelCache[k] = t);
}
// The toolbox entry a flyout block came from (same type, same preset fields and extra state)
function toolboxItemOf(b) {
  const st = Blockly.serialization.blocks.save(b, {addCoordinates:false, addInputBlocks:false}) || {};
  const same = CATS.filter(c => c.blocks).flatMap(c => c.blocks).filter(it => it.type === b.type &&
    Object.keys(it.fields || {}).every(k => String(b.getFieldValue(k)) === String(it.fields[k])));
  return same.find(it => JSON.stringify(it.extraState || null) === JSON.stringify(st.extraState || null)) || same[0] || null;
}
async function customizeToolbox() {
  const r = await Dialogs.toolboxDialog(CATS, tbHidden(), itemKey, blockLabel, fwHidden());
  if (!r) return;
  setTbHidden(r); buildRail(); refreshToolbox(false);
}
Blockly.ContextMenuRegistry.registry.register({
  id:'hideFromToolbox', scopeType:Blockly.ContextMenuRegistry.ScopeType.BLOCK, weight:200,
  displayText:() => 'Hide this block from the toolbox',
  preconditionFn:(s) => (s.block && s.block.isInFlyout && toolboxItemOf(s.block)) ? 'enabled' : 'hidden',
  callback:(s) => {
    const it = toolboxItemOf(s.block), h = tbHidden();
    if (!it) return;
    h.blocks.add(itemKey(it)); setTbHidden(h);
    setTimeout(() => { buildRail(); refreshToolbox(true); }, 0);
  }
});

let blockStarts = {};
function buildToolbox() {
  const contents = [], h = tbHidden();
  let n = 0;
  blockStarts = {};
  visibleCats().forEach(c => {
    contents.push({kind:'label', text:c.name});
    blockStarts[c.key] = n;
    const items = c.dynamic ? dynamicItems(c.dynamic) : c.blocks.filter(it => !h.blocks.has(itemKey(it)));
    items.forEach(it => { contents.push(it); if (it.kind === 'block') n++; });
  });
  return {kind:'flyoutToolbox', contents};
}

function layoutOverlays() {
  const f = ws.getFlyout();
  if (f) $('stage').style.setProperty('--fly', f.getWidth() + 'px');
}

function refreshToolbox(keepScroll) {
  const fw = ws.getFlyout().getWorkspace();
  const y = fw.scrollY;
  ws.updateToolbox(buildToolbox());
  if (keepScroll) fw.scroll(fw.scrollX, y);
  layoutOverlays();
}

function scrollToCategory(key) {
  const fw = ws.getFlyout().getWorkspace();
  const blocks = fw.getTopBlocks(true);
  if (!blocks.length) return;
  const idx = blockStarts[key];
  const b = blocks[Math.min(idx, blocks.length - 1)];
  let y = b.getRelativeToSurfaceXY().y;
  if (idx >= blocks.length) y += b.getHeightWidth().height + 60;
  const off = (CATS.find(c => c.key === key).dynamic) ? 120 : 60;
  fw.scroll(fw.scrollX, off - (y * fw.scale));
}

// Left rail: the visible categories, then the Customize button
const rail = $('rail');
function buildRail() {
  rail.innerHTML = '';
  const cats = visibleCats();
  cats.forEach((c, i) => {
    if (i && CATS.indexOf(c) >= CATS.findIndex(x => x.key === 'pybricks') && CATS.indexOf(cats[i - 1]) < CATS.findIndex(x => x.key === 'pybricks')) {
      const s = document.createElement('div'); s.className = 'rail-sep'; rail.appendChild(s);
    }
    const b = document.createElement('button');
    b.className = 'rail-item'; b.dataset.key = c.key;
    b.innerHTML = '<span class="dot" style="background:' + COL[c.key] + '"></span><span class="lbl">' + c.name + '</span>';
    b.onclick = () => {
      rail.querySelectorAll('.rail-item').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); scrollToCategory(c.key);
    };
    rail.appendChild(b);
  });
  const s = document.createElement('div'); s.className = 'rail-sep'; rail.appendChild(s);
  const g = document.createElement('button');
  g.className = 'rail-item'; g.title = 'Choose which categories and blocks the toolbox shows';
  g.innerHTML = '<span class="dot gear">⚙</span><span class="lbl">Customize</span>';
  g.onclick = customizeToolbox;
  rail.appendChild(g);
}
buildRail();


refreshToolbox(false);
setTimeout(layoutOverlays, 200);
window.addEventListener('resize', () => setTimeout(layoutOverlays, 100));

// ---------------- public / private bookkeeping ----------------
const addExport = (key) => { if (cur && !cur.exports.includes(key)) cur.exports.push(key); };
function pruneExports() {
  if (!cur || cur.kind !== 'blocks') return;
  const have = new Set(ws.getAllVariables().map(v => (v.type === 'List' ? 'list:' : 'var:') + v.name));
  ws.getBlocksByType('procedures_defnoreturn', false).forEach(b => have.add('proc:' + b.getFieldValue('NAME')));
  cur.exports = (cur.exports || []).filter(k => have.has(k));
}

// Imported programs: create their public variables / lists here so blocks can use them
function syncImports() {
  if (!cur || cur.kind !== 'blocks') return;
  const made = new Set(cur.importedVars || []);
  importIds().forEach(id => {
    const ex = Projects.exportsOf(id);
    if (!ex) return;
    ex.vars.forEach(n => { if (!ws.getVariable(n, '') && !ws.getVariable(n, 'List')) { ws.createVariable(n, ''); made.add('var:' + n); } });
    ex.lists.forEach(n => { if (!ws.getVariable(n, '') && !ws.getVariable(n, 'List')) { ws.createVariable(n, 'List'); made.add('list:' + n); } });
  });
  cur.importedVars = [...made];
}

const nameTaken = (n) => !!(ws.getVariable(n, '') || ws.getVariable(n, 'List'));
ws.registerButtonCallback('MAKE_VARIABLE', async () => {
  const r = await Dialogs.askName('Make a variable', 'variable name', (v) => nameTaken(v) ? 'That name is already used.' : '', {publicCheck:true});
  if (r) { ws.createVariable(r.name, ''); if (r.pub) addExport('var:' + r.name); sig = ''; refreshToolbox(true); scheduleSave(); }
});
ws.registerButtonCallback('MAKE_LIST', async () => {
  const r = await Dialogs.askName('Make a list', 'list name', (v) => nameTaken(v) ? 'That name is already used.' : '', {publicCheck:true});
  if (r) { ws.createVariable(r.name, 'List'); if (r.pub) addExport('list:' + r.name); sig = ''; refreshToolbox(true); scheduleSave(); }
});
ws.registerButtonCallback('MAKE_BLOCK', async () => {
  const r = await Dialogs.makeBlock();
  if (!r) return;
  const vm = ws.getMetricsManager().getViewMetrics(true);
  const blk = Blockly.serialization.blocks.append({
    type:'procedures_defnoreturn', x:Math.round(vm.left + 60), y:Math.round(vm.top + 140),
    fields:{NAME:r.name},
    extraState:{params:r.args.map(n => ({name:n, id:Blockly.utils.idGenerator.genUid()}))}
  }, ws);
  if (r.pub && blk) addExport('proc:' + blk.getFieldValue('NAME'));
  sig = ''; setTimeout(() => refreshToolbox(true), 200); scheduleSave();
});

$('exportsBtn').onclick = async () => {
  if (!cur || cur.kind !== 'blocks') return;
  const hidden = new Set(cur.importedVars || []);
  const items = [];
  ws.getAllVariables().forEach(v => {
    const key = (v.type === 'List' ? 'list:' : 'var:') + v.name;
    if (!hidden.has(key)) items.push({key, label:(v.type === 'List' ? 'List: ' : 'Variable: ') + v.name});
  });
  ws.getBlocksByType('procedures_defnoreturn', false).forEach(b => {
    const n = b.getFieldValue('NAME'); items.push({key:'proc:' + n, label:'My block: ' + n});
  });
  const res = await Dialogs.exportsDialog(items, new Set(cur.exports || []));
  if (res) { cur.exports = [...res]; scheduleSave(); }
};

// ---------------- change tracking / autosave ----------------
function signature() {
  const vars = ws.getAllVariables().map(v => v.name + ':' + v.type).join(',');
  let procs = '';
  try { procs = JSON.stringify(Blockly.Procedures.allProcedures(ws)); } catch (e) {}
  const imps = importIds().map(id => id + '=' + JSON.stringify(Projects.exportsOf(id))).join(';');
  return vars + '|' + procs + '|' + imps;
}
let sigTimer = null, saveT = null;
ws.addChangeListener((e) => {
  if (e.isUiEvent || loading) return;
  scheduleSave();
  if (typeof Panel !== 'undefined') Panel.schedule();
  clearTimeout(sigTimer);
  sigTimer = setTimeout(() => {
    syncImports();
    const s = signature();
    if (s !== sig) { sig = s; refreshToolbox(true); }
    Firmware.mark(ws);   // warning triangles on blocks this hub's firmware can't run
  }, 150);
});
// Another firmware (a hub connected, or the setting changed): toolbox, block warnings and Learn list follow it
Firmware.onChange(() => {
  buildRail(); refreshToolbox(true); Firmware.mark(ws);
  if (typeof Tutorial !== 'undefined') Tutorial.render();
});

function saveNow() {
  clearTimeout(saveT);
  if (!cur) return;
  if (cur.kind === 'blocks') { pruneExports(); cur.workspace = Blockly.serialization.workspaces.save(ws); }
  else cur.code = $('pyText').value;
  cur.modified = Date.now();
  if (!Projects.put(cur)) conLog('Could not save (browser storage full?)\n', 'err');
}
function scheduleSave() {
  if (loading || !cur) return;
  clearTimeout(saveT); saveT = setTimeout(saveNow, 500);
}
window.addEventListener('beforeunload', saveNow);

// ---------------- views: home / blocks / python ----------------
function setView(v) {
  document.body.classList.remove('view-home', 'view-blocks', 'view-py');
  document.body.classList.add('view-' + v);
  if (v === 'blocks') setTimeout(() => { Blockly.svgResize(ws); layoutOverlays(); }, 30);
  if (typeof Panel !== 'undefined') Panel.onView(v);
}
const START = {blocks:{languageVersion:0, blocks:[{type:'program_start', x:60, y:100}]}};
const title = () => { $('canvasTitle').textContent = $('projectName').value; };

function openProject(id) {
  saveNow();
  const p = Projects.get(id);
  if (!p) return;
  cur = p; Projects.currentId = id;
  p.exports = p.exports || []; p.importedVars = p.importedVars || [];
  $('projectName').value = p.name; title();
  if (p.kind === 'py') { $('pyText').value = p.code || ''; setView('py'); return; }
  loading = true;
  ws.clear();
  Blockly.serialization.workspaces.load(p.workspace || START, ws);
  ws.clearUndo();
  loading = false;
  syncImports();
  sig = signature();
  refreshToolbox(false);
  Firmware.mark(ws);
  ws.setScale(Number(AppSettings.get('ed.zoom', '0.85')) || 0.85);
  setView('blocks');
  if (AppSettings.get('ed.panel', false) && typeof Panel !== 'undefined') Panel.setOpen(true);
}

function goHome() {
  saveNow();
  cur = null; Projects.currentId = null;
  renderHome(); setView('home');
}

async function newProgram() {
  const n = await Dialogs.askName('New program', 'program name', null, {initial:'My program'});
  if (!n) return;
  const p = Projects.create(n, 'blocks', {workspace:START});
  openProject(p.id);
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], {type:type || 'text/plain'}));
  a.download = name; a.click();
}
const safeName = (n) => (n.trim().replace(/[^\w-]+/g, '_') || 'program');

function fmtDate(t) { try { return new Date(t).toLocaleString([], {dateStyle:'medium', timeStyle:'short'}); } catch (e) { return ''; } }

function ago(t) {
  const s = (Date.now() - t) / 1000, rtf = new Intl.RelativeTimeFormat([], {numeric:'auto'});
  if (s < 60) return 'just now';
  const [n, u] = s < 3600 ? [s / 60, 'minute'] : s < 86400 ? [s / 3600, 'hour'] : s < 86400 * 30 ? [s / 86400, 'day'] : [0, ''];
  return u ? rtf.format(-Math.round(n), u) : fmtDate(t);
}

// Category of a block type, for the colored program previews
const typeCat = {};
CATS.forEach(c => (c.blocks || []).forEach(it => { typeCat[it.type] = c.key; }));
function catOf(t) {
  if (typeCat[t]) return typeCat[t];
  if (/^list_/.test(t)) return 'lists';
  if (/^variables_/.test(t)) return 'variables';
  if (/^(procedures_|lib_call|import_program)/.test(t)) return 'myblocks';
  if (/^controls_/.test(t)) return 'control';
  if (/^(math_|logic_|text)/.test(t)) return 'operators';
  return null;
}
// Preview of a program: its main stack as colored bars, or its first lines of Python. Cached until it is edited.
const infoCache = new Map();
function programInfo(m) {
  const hit = infoCache.get(m.id);
  if (hit && hit.modified === m.modified) return hit;
  const p = Projects.get(m.id), info = {modified:m.modified, rows:[], lines:[], count:0, cats:[]};
  if (p && p.kind === 'py') {
    const code = p.code || '';
    info.lines = code.split('\n').filter(l => l.trim()).slice(0, 9);
    info.count = code.split('\n').length;
  } else if (p && p.workspace) {
    const w = new Blockly.Workspace();
    Blockly.Events.disable();
    try {
      Blockly.serialization.workspaces.load(p.workspace, w);
      // A path plan's steps (path.js) only show the plan, so they don't count as blocks
      const all = w.getAllBlocks(false).filter(b => !b.isShadow() && !PATH_STEP_TYPES.includes(b.type)), used = new Set(all.map(b => catOf(b.type)));
      info.count = all.length;
      info.cats = Object.keys(COL).filter(k => used.has(k));
      const tops = w.getTopBlocks(true), main = tops.find(b => b.type === 'program_start') || tops[0];
      if (main) main.getDescendants(true).forEach(b => {
        if (info.rows.length >= 9 || b.isShadow() || b.outputConnection) return;
        let d = 0;
        for (let q = b.getSurroundParent(); q; q = q.getSurroundParent()) d++;
        info.rows.push({col:COL[catOf(b.type)] || '#b9b9b9', d:Math.min(d, 4), len:b.toString().length, hat:!b.previousConnection});
      });
    } catch (e) {}
    Blockly.Events.enable();
    w.dispose();
  }
  infoCache.set(m.id, info);
  return info;
}

function renderHome() {
  const box = $('homeList'), q = $('homeSearch').value.trim().toLowerCase(), team = String(AppSettings.get('home.team', '')).trim();
  $('homeTitle').textContent = team || 'My programs';
  box.className = AppSettings.get('home.layout', 'cards');
  box.innerHTML = '';
  const all = Projects.list(), nb = all.filter(m => m.kind === 'blocks').length;
  backupUI(all);
  $('homeStats').textContent = all.length ? all.length + (all.length === 1 ? ' program' : ' programs') +
    ' · ' + nb + ' blocks · ' + (all.length - nb) + ' Python' : '';
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, {numeric:true});
  const list = all.filter(m => !q || m.name.toLowerCase().includes(q))
    .sort(AppSettings.get('home.sort', 'recent') === 'name' ? byName : (a, b) => b.modified - a.modified);
  if (!list.length) {
    const e = document.createElement('div'); e.className = 'home-empty';
    e.innerHTML = '<div class="empty-art"><i></i><i></i><i></i></div><b></b><span></span>';
    e.querySelector('b').textContent = all.length ? 'Nothing matches “' + q + '”' : 'No programs yet';
    e.querySelector('span').textContent = all.length ? 'Try another name.' : 'Make one with “+ New program”, or import a .py file or a backup.';
    box.appendChild(e);
    return;
  }
  const previews = AppSettings.get('home.thumbs', true);
  list.forEach(m => {
    const info = programInfo(m), py = m.kind === 'py';
    const row = document.createElement('div'); row.className = 'prog-row';
    row.innerHTML = '<div class="prog-thumb"></div><div class="prog-body"><div class="prog-ico ' + m.kind + '">' + (py ? 'PY' : '\u25A6') + '</div>' +
      '<div class="prog-main"><div class="prog-name"></div><div class="prog-meta"></div><div class="prog-cats"></div></div>' +
      '<button class="prog-menu-btn" title="More">\u22EE</button></div>';
    const th = row.querySelector('.prog-thumb');
    if (!previews) th.remove();
    else if (py) { const pre = document.createElement('pre'); pre.innerHTML = PyHighlight.html(info.lines.join('\n') || '# empty'); th.appendChild(pre); }
    else info.rows.forEach(r => {
      const s = document.createElement('i'); if (r.hat) s.className = 'hat';
      s.style.cssText = 'background:' + r.col + ';margin-left:' + (r.d * 12) + 'px;width:' + Math.min(80, 24 + r.len * 1.4) + '%';
      th.appendChild(s);
    });
    row.querySelector('.prog-name').textContent = m.name;
    const meta = row.querySelector('.prog-meta');
    meta.textContent = (py ? 'Python' : 'Blocks') + (info.count ? ' · ' + info.count + (py ? ' lines' : ' blocks') : '') + ' \u00B7 edited ' + ago(m.modified);
    meta.title = fmtDate(m.modified);
    info.cats.forEach(k => { const d = document.createElement('span'); d.style.background = COL[k]; d.title = k; row.querySelector('.prog-cats').appendChild(d); });
    row.onclick = () => openProject(m.id);
    row.querySelector('.prog-menu-btn').onclick = (e) => { e.stopPropagation(); showMenu(row, m); };
    box.appendChild(row);
  });
}
$('homeSearch').addEventListener('input', renderHome);

// ---------------- back up / restore every program ----------------
// One file with all programs. Restoring keeps program ids (so imports between programs keep working) and never
// replaces a program that is newer in this browser.
const BACKUP_DAYS = 7;
function backupAll() {
  saveNow();
  const programs = Projects.list().map(m => Projects.get(m.id)).filter(Boolean).map(p => Projects.toFile(p));
  const d = new Date(), pad = (n) => String(n).padStart(2, '0');
  const team = String(AppSettings.get('home.team', '')).trim();
  download(safeName(team || 'programs') + '-backup-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '.json',
    JSON.stringify({format:'spike-pybricks-backup', version:1, created:Date.now(), programs}), 'application/json');
  AppSettings.set('backup.last', Date.now());
  renderHome();
}
async function restoreAll(j) {
  let added = 0, updated = 0, kept = 0;
  (j.programs || []).forEach(p => {
    if (!p || !p.id || !(p.workspace || p.code !== undefined)) return;
    const local = Projects.get(p.id);
    if (local && (local.modified || 0) >= (p.modified || 0)) { kept++; return; }
    Projects.put({id:p.id, name:p.name || 'Untitled', kind:p.kind === 'py' ? 'py' : 'blocks', modified:p.modified || Date.now(),
      workspace:p.workspace, code:p.code, exports:p.exports || [], importedVars:p.importedVars || []});
    if (local) updated++; else added++;
  });
  renderHome();
  await Dialogs.choice('Backup restored', added + ' new, ' + updated + ' updated' +
    (kept ? ', ' + kept + ' kept as they are (the copy in this browser is the same or newer)' : '') + '.', [{value:'ok', label:'OK'}]);
}
// Reminder text when a backup is due, else ''
function backupDue(all) {
  if (!all.length || !AppSettings.get('home.backupReminder', true) || FolderSync.state === 'ready') return '';
  if (Date.now() < AppSettings.get('backup.snooze', 0)) return '';
  const last = AppSettings.get('backup.last', 0);
  if (!all.some(m => m.modified > last)) return '';
  if (!last) return 'These programs have never been backed up.';
  const days = Math.floor((Date.now() - last) / 86400000);
  return days >= BACKUP_DAYS ? 'Last backup: ' + days + ' days ago.' : '';
}
function backupUI(all) {
  const due = backupDue(all), last = AppSettings.get('backup.last', 0);
  $('backupNote').hidden = !due;
  $('backupNoteText').textContent = due;
  $('backupBtn').title = 'Download one file with every program' + (last ? ' (last backup ' + ago(last) + ')' : '');
}
$('backupBtn').onclick = $('backupNow').onclick = backupAll;
$('backupLater').onclick = () => { AppSettings.set('backup.snooze', Date.now() + 3 * 86400000); renderHome(); };
$('appVersion').textContent = 'BOOSTR Studio · Made for FLL team 39846, the ROCKETS 🚀 · Version ' + (typeof APP_BUILD !== 'undefined' ? APP_BUILD : 'dev');
// What's new: shown until dismissed (home.newsSeen holds the id of the last note closed)
const NEWS = 'boostr';
$('newsNote').hidden = AppSettings.get('home.newsSeen', '') === NEWS;
$('newsHide').onclick = () => { AppSettings.set('home.newsSeen', NEWS); $('newsNote').hidden = true; };
$('newsInstall').onclick = (e) => { e.preventDefault(); Setup.installBoostr(); };

function showMenu(row, m) {
  document.querySelectorAll('.prog-menu').forEach(x => x.remove());
  const menu = document.createElement('div'); menu.className = 'prog-menu';
  const add = (label, fn, cls) => {
    const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls;
    b.onclick = (e) => { e.stopPropagation(); menu.remove(); fn(); }; menu.appendChild(b);
  };
  add('Rename', async () => {
    const n = await Dialogs.askName('Rename program', 'program name', null, {initial:m.name});
    if (n) { const p = Projects.get(m.id); p.name = n; Projects.put(p); renderHome(); }
  });
  add('Duplicate', () => { Projects.duplicate(m.id); renderHome(); });
  if (m.kind === 'blocks') {
    add('Export as .py', () => {
      try { download(safeName(m.name) + '.py', generateFromState(Projects.get(m.id).workspace), 'text/x-python'); }
      catch (e) { conLog('Export failed: ' + e.message + '\n', 'err'); }
    });
    add('Convert to Python program', () => {
      try { const code = generateFromState(Projects.get(m.id).workspace);
        Projects.create(m.name + ' (python)', 'py', {code}); renderHome(); }
      catch (e) { conLog('Convert failed: ' + e.message + '\n', 'err'); }
    });
    add('Backup (.json)', () => {
      const p = Projects.get(m.id);
      download(safeName(m.name) + '.json', JSON.stringify(Projects.toFile(p), null, 1), 'application/json');
    });
  } else {
    add('Download .py', () => download(safeName(m.name) + '.py', Projects.get(m.id).code || '', 'text/x-python'));
  }
  if (Firmware.on) add('Download for SPIKE App', () => {
    try {
      const p = Projects.get(m.id), code = m.kind === 'blocks' ? generateFromState(p.workspace) : p.code || '';
      downloadForSpike(m.name, code, m.kind === 'blocks' ? window.__genModules : {});
    } catch (e) { conLog('Download for SPIKE App failed: ' + e.message + '\n', 'err'); }
  });
  add('Delete', async () => {
    const users = Projects.usedBy(m.id);
    const msg = 'Delete "' + m.name + '"? This cannot be undone.' +
      (users.length ? '\nThese programs import it: ' + users.map(u => u.name).join(', ') : '');
    if (await Dialogs.confirmBox(msg, 'DELETE')) { Projects.remove(m.id); renderHome(); }
  }, 'danger');
  row.appendChild(menu);
}
document.addEventListener('click', () => document.querySelectorAll('.prog-menu').forEach(x => x.remove()));

$('homeNew').onclick = newProgram;
$('newBtn').onclick = newProgram;
$('homeBtn').onclick = goHome;
$('homeImport').onclick = () => $('importFile').click();
$('importFile').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const text = await f.text();
  const base = f.name.replace(/\.[^.]+$/, '');
  try {
    if (/\.py$/i.test(f.name)) {
      const p = Projects.create(base, 'py', {code:text}); renderHome(); openProject(p.id);
    } else {
      const j = JSON.parse(text);
      if (j.format === 'spike-pybricks-backup') { await restoreAll(j); return; }
      if (j.format !== 'spike-pybricks-project' || !(j.workspace || j.code !== undefined)) throw new Error('Not a program backup file.');
      const p = Projects.create(j.name || base, j.kind === 'py' ? 'py' : 'blocks',
        j.kind === 'py' ? {code:j.code || ''} : {workspace:j.workspace, exports:j.exports || [], importedVars:j.importedVars || []});
      renderHome(); openProject(p.id);
    }
  } catch (err) { conLog('Import failed: ' + err.message + '\n', 'err'); }
};

$('projectName').addEventListener('input', () => {
  title(); if (cur) { cur.name = $('projectName').value || 'Untitled'; scheduleSave(); }
});
$('pyText').addEventListener('input', scheduleSave);   // Tab, indent and comment keys: codeedit.js

const SETTINGS = [
  {title:'Home page', items:[
    {key:'home.team', label:'Team name (the home page title)', text:true, def:'', placeholder:'e.g. Team 12345 Brick Wizards'},
    {key:'home.layout', label:'Show programs as', def:'cards', options:[['cards', 'Cards'], ['list', 'List']]},
    {key:'home.sort', label:'Sort programs by', def:'recent', options:[['recent', 'Last edited'], ['name', 'Name']]},
    ['home.thumbs', 'Show a preview of each program', true],
    ['home.openLast', 'Open the last edited program when the app starts'],
    ['home.backupReminder', 'Remind me to back up (weekly, unless an autosave folder is set)', true]]},
  {title:'Block editor', items:[
    ['ed.grid', 'Show the grid', true],
    ['ed.snap', 'Snap blocks to the grid', true],
    {key:'ed.zoom', label:'Zoom when a program opens', def:'0.85',
      options:[['0.6', '60%'], ['0.7', '70%'], ['0.85', '85%'], ['1', '100%'], ['1.2', '120%'], ['1.4', '140%']]},
    ['ed.panel', 'Open the Python panel with every program']]},
  {title:'Hub', items:[['run.clear', 'Clear the console each time a program runs'],
    ['run.blockLog', 'Log every block in the console (what it did, how long, stalls)', true]].concat(!Firmware.on ? [] : [
    {key:'hub.expect', label:'Firmware before a hub connects', def:'auto', options:[['pybricks', 'Pybricks'], ['lego', 'LEGO'], ['auto', 'Automatic']]},
    ['hub.askReplace', 'Ask before replacing another program in a slot', true],
    ['hub.legoMpy', 'LEGO hubs: send the helper and modules compiled (programs start faster)', true]])},
  {title:'Math formula block', items:FormulaEditor.SET}
];
function applyEditorSettings() {
  document.body.classList.toggle('no-grid', !AppSettings.get('ed.grid', true));
  const g = ws.getGrid();
  if (g) g.setSnapToGrid(AppSettings.get('ed.snap', true));
}
applyEditorSettings();
AppSettings.onChange((k) => {
  if (/^ed\./.test(k)) applyEditorSettings();
  if (/^home\./.test(k)) renderHome();
  if (k === 'robot.ports') robotChanged();
});

// Robot setup changed: new port names on the blocks, and the toolbox shows what the robot has
function robotChanged() {
  Object.keys(labelCache).forEach(k => delete labelCache[k]);
  ws.getAllBlocks(false).forEach(b => b.inputList.forEach(i => i.fieldRow.forEach(f => {
    if (!(f instanceof Blockly.FieldDropdown) || !/^(PORT|LEFT|RIGHT)$/.test(f.name) || !f.isOptionListDynamic()) return;
    f.getOptions(false); f.doValueUpdate_(f.getValue()); f.forceRerender();
  })));
  buildRail(); refreshToolbox(true);
  if (typeof Panel !== 'undefined') Panel.schedule();   // the Python has the names as comments
}
$('robotBtn').onclick = () => RobotPorts.dialog();
$('missionsBtn').onclick = () => { saveNow(); Missions.dialog(); };   // saved first, so the open program deploys as edited

$('settingsBtn').onclick = async () => {
  const v = await Dialogs.settingsDialog(SETTINGS,
    [{label:'Robot setup (ports and names)…', value:'robot'}, {label:'Customize the toolbox…', value:'toolbox'}].concat(!Firmware.on ? [] : [
      {label:'Run setup again…', value:'setup'}, {label:'Show the “different firmware” message again', value:'fwask'}]).concat(!canWipe() ? [] : [
      {label:'Wipe all programs on ' + hubLink.name + '…', value:'wipe'}]).concat(!(hubLink.connected && hubLink.boostr) ? [] : [
      {label:'Rename ' + hubLink.name + '…', value:'rename'}, {label:'Stop button on ' + hubLink.name + '…', value:'stopbtn'}]).concat([
      {label:'Install BOOSTR firmware…', value:'boostr'}]));
  if (v === 'boostr') Setup.installBoostr();
  if (v === 'wipe') wipeHub();
  if (v === 'rename') renameHub().catch(e => conLog(e.message + '\n', 'err'));
  if (v === 'stopbtn') chooseStopButton();
  if (v === 'toolbox') customizeToolbox();
  if (v === 'robot') RobotPorts.dialog();
  if (v === 'setup') Setup.run();
  if (v === 'fwask') AppSettings.set('hub.noAsk', {});
};

$('zoomIn').onclick = () => ws.zoomCenter(1);
$('zoomOut').onclick = () => ws.zoomCenter(-1);
$('fitBtn').onclick = () => ws.scrollCenter();
// Line the stacks up in a column (one undo step)
$('tidyBtn').onclick = () => { Blockly.Events.setGroup(true); try { ws.cleanUp(); } finally { Blockly.Events.setGroup(false); } ws.scrollCenter(); };
$('undoBtn').onclick = () => ws.undo(false);
$('redoBtn').onclick = () => ws.undo(true);

let lastCode = '';
function showCode() {
  if (!cur || cur.kind !== 'blocks') return;
  lastCode = generatePybricks(ws);
  (window.__genWarnings || []).forEach(w => conLog('Warning: ' + w + '\n', 'err'));
  $('codeOut').innerHTML = PyHighlight.html(lastCode);
  $('modal').hidden = false;
}
const closeModal = () => $('modal').hidden = true;
$('codeBtn').onclick = showCode;
$('modalClose').onclick = closeModal;

// Hub console (hublog.js). Hub output is split into lines here so block log lines arrive whole;
// a line still waiting for its newline is shown after a short pause (unless it looks like a block log line).
function conLog(text, cls) { HubLog.add(text, cls); }
HubLog.init();
HubLog.onEvent = (x, b) => RunView.event(x, b);   // highlight and flag blocks as the robot runs them
let hubPend = '', hubPendT = null;
function hubText(t) {
  hubPend += t;
  const lines = hubPend.split('\n');
  hubPend = lines.pop();
  lines.forEach(l => hubLine(l.replace(/\r$/, '')));
  clearTimeout(hubPendT);
  if (hubPend && !hubPend.startsWith('@@') && !'@@'.startsWith(hubPend)) hubPendT = setTimeout(hubFlush, 300);
}
// "@@D" lines are live diagnostics (diag.js), "@@P" what is on the ports (robot.js), everything else goes to the console
const hubOut = (l) => { if (l.startsWith('@@D ')) Diag.data(l); else if (l.startsWith('@@P ')) RobotPorts.line(l); else HubLog.hubLine(l); };
// LEGO firmware ends a program by raising SystemExit (center button, stop block, ■) and prints that as a traceback,
// which Pybricks doesn't. A traceback is held until its last (unindented) line, and dropped if that is SystemExit.
let tbHeld = null;
function hubLine(l) {
  if (tbHeld) {
    tbHeld.push(l);
    if (/^\s/.test(l)) return;
    const held = tbHeld; tbHeld = null;
    if (!/^SystemExit\b/.test(l)) held.forEach(hubOut);
    return;
  }
  if (l === 'Traceback (most recent call last):') { tbHeld = [l]; return; }
  hubOut(l);
}
function hubFlush() {
  clearTimeout(hubPendT); if (hubPend) hubLine(hubPend.replace(/\r$/, '')); hubPend = '';
  if (tbHeld) { const held = tbHeld; tbHeld = null; held.forEach(hubOut); }   // the program ended mid-traceback
}

// Explain errors the hub prints while running (OSError ENODEV, ZeroDivisionError, ...) with the line of code
let lastRunCode = '', lastRunPy = false, lastRunKey = null;   // lastRunKey: the program ▶ sent last (progKey)
const markPy = (d) => { if (lastRunPy && d.line && $('pyText').editor) $('pyText').editor.mark(d.line, d.msg, d.hint); };
const hubWatch = Diagnose.watcher(() => lastRunCode, (d, src) => { conLog(Diagnose.format(d, src), 'err'); markPy(d); });

// What ▶ put in each slot of each LEGO hub, in this browser: hub.programs = {hub name: {slot: {id, name, v, t}}}.
// v is a hash of the program as uploaded, so the Hub programs list can tell when it was changed since.
const progKey = () => cur ? cur.id : 'program';
const hubRecord = (h) => AppSettings.get('hub.programs', {})[h.name] || {};
function setHubRecord(h, rec) { const all = AppSettings.get('hub.programs', {}); all[h.name] = rec; AppSettings.set('hub.programs', all); }
// src: a Python program's code, or a block program's saved workspace
function progVersion(src) {
  const s = typeof src === 'string' ? src : JSON.stringify(src || null);
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return (x >>> 0).toString(36);
}
const savedVersion = (p) => progVersion(p.kind === 'py' ? p.code || '' : p.workspace);
// The slot this program was last sent to on this LEGO hub: the slot picker's value until the hub's display shows one
function lastSlot(h) {
  const rec = hubRecord(h); let best;
  Object.keys(rec).forEach(s => { if (rec[s].id === progKey() && (best === undefined || rec[s].t > rec[best].t)) best = s; });
  return best === undefined ? undefined : Number(best);
}
// Returns the record's v (the program's hash, base36), which BOOSTR hubs also keep with the slot.
// p: a saved program sent from elsewhere (Deploy, mission plan); default the open one
function rememberSlot(h, slot, p) {
  const v = p ? savedVersion(p) : !cur ? '' : progVersion(cur.kind === 'py' ? $('pyText').value : Blockly.serialization.workspaces.save(ws));
  const id = p ? p.id : progKey(), name = p ? p.name : cur ? cur.name : 'program';
  setHubRecord(h, Object.assign({}, hubRecord(h), {[slot]: {id, name, v, t:Date.now()}}));
  return v;
}
// Hubs with slots: LEGO firmware, and Pybricks with the BOOSTR firmware (hub.js)
const hasSlots = (h) => h.connected && (h.kind === 'lego' || !!h.boostr);
// Connection label. LEGO: "connected · LEGO 1.8.149 · slot ◀ 3 ▶ · 🔋 82%"
function hubLabel(h) {
  const lego = h.connected && h.kind === 'lego', slots = hasSlots(h);
  $('conState').textContent = !h.connected ? '' : lego ? ' connected · LEGO ' + h.fw + ' ·' : ' connected' + (h.fw ? ' · fw ' + h.fw : '') + (slots ? ' ·' : '');
  $('slotPick').hidden = $('hubProgs').hidden = !slots;
  if (slots) $('slotNum').textContent = h.selectedSlot(lastSlot(h));
  $('conBatt').textContent = lego && h.battery != null ? '· 🔋 ' + h.battery + '%' : '';
}
const stepSlot = (d) => Promise.resolve(hubLink.setSlot(hubLink.selectedSlot(lastSlot(hubLink)) + d)).catch(e => conLog(e.message + '\n', 'err'));
$('slotPrev').onclick = () => stepSlot(-1);
$('slotNext').onclick = () => stepSlot(1);

// Hub programs (LEGO): which app program is in each slot of this hub, from this browser's record. Missions can then
// be run from the hub's own buttons. The hub can't list its slots, so slots filled elsewhere don't show.
// BOOSTR hubs list their own slots, with the name and hash ▶ sent along, so programs from other computers show too.
const progState = (p, v) => !p ? 'not in this browser' : savedVersion(p) === v ? 'up to date' : 'changed since, press ▶ to update';
async function boostrRows(here) {
  const rec = hubRecord(hubLink);
  return (await hubLink.slotList()).map(s => {
    const v = s.hash.toString(36), r = rec[s.slot];
    // The program this browser sent there, else one with the same name
    const p = (r && r.v === v && Projects.get(r.id)) || (s.name && Projects.get((Projects.list().find(m => m.name === s.name) || {}).id));
    return {slot:s.slot, name:s.name || (p ? p.name : 'slot ' + s.slot), here:s.slot === here, sent:s.time ? ago(s.time) : 'from somewhere else',
      state:s.name ? progState(p, v) : 'no name (not sent by this app)'};
  });
}
async function hubPrograms() {
  for (;;) {
    if (!hasSlots(hubLink)) return;
    const rec = hubRecord(hubLink), here = hubLink.selectedSlot(lastSlot(hubLink)), bx = hubLink.kind !== 'lego';
    let rows;
    try {
      rows = bx ? await boostrRows(here) : Object.keys(rec).map(Number).sort((a, b) => a - b).map(slot => {
        const r = rec[slot], p = Projects.get(r.id);
        return {slot, name:p ? p.name : r.name, here:slot === here, sent:ago(r.t), state:!p ? 'not in this browser any more' : progState(p, r.v)};
      });
    } catch (e) { conLog('Could not read the hub’s slots: ' + e.message + '\n', 'err'); return; }
    const a = await Dialogs.hubPrograms(hubLink.name, rows, bx ? 'Every slot on this hub that holds a program.' : null);
    if (!a) return;
    const name = (rows.find(x => x.slot === a.slot) || {}).name;
    try {
      if (a.act === 'rename') await renameHub();
      else if (a.act === 'wipe') await wipeHub();
      else if (a.act === 'pick') { await hubLink.setSlot(a.slot); return; }
      else if (a.act === 'run') {
        HubLog.startRun(name, []); RunView.stop(); lastRunCode = ''; lastRunPy = false; lastRunKey = null;
        conLog('Running slot ' + a.slot + ' (“' + name + '”)\n', 'sys');
        await hubLink.startSlot(a.slot);
        return;
      } else if (a.act === 'clear' && await Dialogs.confirmBox('Remove “' + name + '” from slot ' + a.slot + ' of ' + hubLink.name + '?\nThe program stays in this app.', 'REMOVE')) {
        await hubLink.clearSlot(a.slot);
        const next = hubRecord(hubLink); delete next[a.slot]; setHubRecord(hubLink, next);
        conLog('Slot ' + a.slot + ' cleared\n', 'sys');
      }
    } catch (e) { conLog(e.message + '\n', 'err'); return; }
  }
}
$('hubProgs').onclick = hubPrograms;

// Empty every slot on the hub (LEGO: 20 slots, BOOSTR firmware: hubLink.slots). Stock Pybricks can't clear slots.
const canWipe = () => hasSlots(hubLink);
async function wipeHub() {
  if (!canWipe()) return;
  const n = hubLink.kind === 'lego' ? SLOTS : hubLink.slots || 25;
  if (!await Dialogs.confirmBox('Remove all programs from all ' + n + ' slots of ' + hubLink.name + '?\n' +
    'Programs from other computers or the SPIKE App are removed too. The programs in this app stay.', 'WIPE ALL')) return;
  try { await wipeSlots(); } catch (e) { conLog('Wiping stopped: ' + e.message + '\n', 'err'); }
}
// No question asked (wipeHub, the mission plan's deploy). Throws when a slot can't be cleared.
async function wipeSlots() {
  const n = hubLink.kind === 'lego' ? SLOTS : hubLink.slots || 25;
  conLog('Wiping all slots of ' + hubLink.name + '…\n', 'sys');
  for (let s = 0; s < n; s++) await hubLink.clearSlot(s);
  setHubRecord(hubLink, {});
  conLog('All ' + n + ' slots cleared\n', 'sys');
}

// BOOSTR: which hub button stops a program (the hub remembers it, and can't tell the app what it is)
async function chooseStopButton() {
  const v = await Dialogs.choice('Stop button on ' + hubLink.name,
    'Which button on the hub stops a running program. The hub remembers it, even without this app.', [
      {value:BX_BTN.CENTER, label:'Center button (normal)'}, {value:BX_BTN.LEFT, label:'Left button'},
      {value:BX_BTN.RIGHT, label:'Right button'}, {value:BX_BTN.BLUETOOTH, label:'Bluetooth button'},
      {value:0, label:'None (only the app can stop it)'}]);
  if (v == null || !hubLink.connected) return;
  try { await hubLink.setStopButton(Number(v)); conLog('Stop button set\n', 'sys'); }
  catch (e) { conLog('Could not set the stop button: ' + e.message + '\n', 'err'); }
}

// Rename the hub (LEGO: SetHubNameRequest, up to 30 characters; BOOSTR: up to 15). Its Hub programs record and
// "don't ask again" move to the new name.
async function renameHub(name) {
  const old = hubLink.name, bytes = (v) => new TextEncoder().encode(v).length, max = hubLink.kind === 'lego' ? 30 : 15;
  if (name == null) name = await Dialogs.askName('Rename hub', 'hub name', (v) => bytes(v) > max ? 'The hub name can be at most ' + max + ' characters long.' : '', {initial:old});
  if (!name || name.trim() === old) return;
  await hubLink.rename(name);
  ['hub.programs', 'hub.noAsk'].forEach(k => {
    const all = AppSettings.get(k, {});
    if (all[old] === undefined) return;
    all[hubLink.name] = all[old]; delete all[old]; AppSettings.set(k, all);
  });
  conLog('Hub renamed to ' + hubLink.name + ' (the Connect list shows the new name after the hub restarts)\n', 'sys');
}

// A program started. From the hub's own buttons (no ▶ just before): a new run log. On LEGO the slot on the hub's
// display (BOOSTR: the selected slot) says which program it is; if it isn't the one ▶ sent last, its block names
// and error lines are unknown.
let runByApp = false;   // the current run was started by ▶ or Hub programs → run, not by the hub's buttons
function hubStarted() {
  runByApp = HubLog.armed;
  if (HubLog.armed) { HubLog.started(); return; }
  let name, same = lastRunKey !== null;
  if (hasSlots(hubLink)) {
    const slot = hubLink.selectedSlot(lastSlot(hubLink)), rec = hubRecord(hubLink)[slot];
    same = !!rec && rec.id === lastRunKey;
    name = rec ? rec.name : 'slot ' + slot;
  }
  if (!same) { lastRunCode = ''; lastRunPy = false; RunView.stop(); }
  HubLog.started(name, same);
}

// BOOSTR: a run started from the hub's buttons (at a match, no computer) that ended with an error is kept on the hub.
// Shown in the console on connect, then cleared on the hub.
async function checkCrash(h) {
  try {
    const c = await h.crashReport();
    if (!c || h !== hubLink) return;
    const rec = hubRecord(h)[c.slot];
    conLog('While not connected, the program in slot ' + c.slot + (rec ? ' (“' + rec.name + '”)' : '') + ' stopped with an error' +
      (c.exit ? ' (exit code ' + c.exit + ')' : '') + ':\n' + (c.text || '(no message)').replace(/\n?$/, '\n'), 'err');
    await h.clearCrashReport();
  } catch (e) { conLog('Could not read the hub’s crash report: ' + e.message + '\n', 'err'); }
}

// hubLink is whichever link connected last (HubLink for Pybricks, SpikeLink for LEGO, spikelink.js)
const hubEvents = {
  onState: (h) => {
    if (h.connected) hubLink = h; else if (h !== hubLink) return;   // a link that was replaced already
    $('connectBtn').classList.toggle('on', h.connected);
    $('playBtn').disabled = $('deployBtn').disabled = !h.connected;
    $('stopBtn').disabled = !h.connected;
    $('connectLabel').textContent = h.connected ? h.name : 'Connect';
    if (h.connected && h.fw && h.kind !== 'lego' && typeof PyAssist !== 'undefined') PyAssist.setFirmware(h.fw);   // flags names this firmware doesn't have
    $('conState').textContent = h.connected ? ' connected' + (h.fw ? ' \u00B7 fw ' + h.fw : '') : '';
    hubLabel(h);
    conLog(h.connected ? 'Connected to ' + h.name + (h.fw ? ' (' + (h.kind === 'lego' ? 'LEGO ' : '') + 'firmware ' + h.fw + ')' : '') + '\n' : 'Disconnected\n', 'sys');
    if (!h.connected) { Diag.lost(); RobotPorts.lost(); RunView.finish(); } else Diag.ui();
    Firmware.setConnected(h.connected ? h.kind : null, h.boostr);   // toolbox, warnings and Learn follow the hub
    if (h.connected) Setup.connected(h);                    // "this hub runs other firmware" (setup.js)
    if (h.connected && h.boostr) checkCrash(h);             // an error from a run started on the hub
    if (h.connected) Setup.firmwareNote(h);                 // BOOSTR firmware tip or update note
    if (typeof Tutorial !== 'undefined') Tutorial.update(); // steps that wait for a connected hub
  },
  onChange: (h) => {   // LEGO: battery, the slot on the hub's display or picker, or a new hub name
    if (h !== hubLink) return;
    hubLabel(h);
    $('connectLabel').textContent = h.connected ? h.name : 'Connect';
  },
  onDevices: (h) => Diag.devices(h),   // LEGO device notifications (live view)
  onTelemetry: (h) => Diag.telemetry(h),   // BOOSTR firmware readings (live view)
  onStatus: (f) => Diag.status(f),
  onOutput: (t) => { hubText(t); hubWatch(t); },
  onRunning: (r) => {
    if (Diag.running(r) || RobotPorts.running(r)) return;   // live view or autoconfigure, not a program run
    if (r) { hubStarted(); conLog('[program started]\n', 'sys'); }
    else {
      hubFlush(); conLog('[program finished]\n', 'sys'); HubLog.finished(); RunView.finish();
      const rep = RobotPorts.takeReport();   // the port check stopped the run
      // Started from the hub (a deployed mission): only offer to fix the setup, since ▶ would run the open program
      if (rep && !runByApp) conLog('The program started on the hub stopped before anything moved: the ports don’t match the robot setup.\n', 'err');
      if (rep) portMismatch(rep, !runByApp);
    }
  }
};
let hubLink = new HubLink(hubEvents);   // not connected yet; onState swaps in the link that connects

Diag.init();

$('connectBtn').onclick = async () => {
  if (hubLink.connected) { hubLink.disconnect(); return; }
  try { await connectAny(hubEvents); }
  catch (e) { if (e.name !== 'NotFoundError') conLog('Connect failed: ' + e.message + '\n', 'err'); }
};

// Hub modules the program imports (the path planner), compiled once per source and sent along with it.
// Their errors don't start with "Compile error", so they aren't pinned to a line of the program.
const moduleMpy = new Map();
async function extraModules(code, given) {
  const src = await HubModules.forCode(code, given), out = [];
  for (const name of Object.keys(src)) {
    if (!moduleMpy.has(src[name])) {
      conLog('Compiling module ' + name + '...\n', 'sys');
      try { moduleMpy.set(src[name], await compilePy(src[name], name + '.py')); }
      catch (e) { throw new Error('The ' + name + ' module could not be compiled:\n' + e.message.replace(/^Compile error:\n/, '')); }
    }
    out.push({name, mpy:moduleMpy.get(src[name])});
  }
  return out;
}

// LEGO firmware (firmware.js): explain what this program uses that the hub can't do, and select it.
// Returns false when ▶ has to stop; warn-only items are just reported.
function firmwareCheck(py, code) {
  const found = py ? Firmware.pyIssues(code) : Firmware.issues(ws);
  found.filter(f => f.d.level !== 'stop').forEach(f => conLog('Warning: ' + f.d.text + '\n', 'err'));
  const stop = found.filter(f => f.d.level === 'stop');
  if (!stop.length) return true;
  const n = (f) => f.blocks ? ' (' + f.blocks.length + ' block' + (f.blocks.length > 1 ? 's' : '') + ')' : '';
  conLog('This program can’t run on LEGO firmware:\n' +
    stop.map(f => Diagnose.format({msg:f.d.text + n(f), hint:f.d.hint, line:f.line}, code)).join(''), 'err');
  const b = stop[0].blocks && stop[0].blocks[0];
  if (b) { ws.centerOnBlock(b.id); b.select(); }
  if (py && $('pyText').editor) $('pyText').editor.mark(stop[0].line, stop[0].d.text, stop[0].d.hint);
  return false;
}

// opts.noCheck: run without the robot setup check (chosen after it found other devices)
async function runProgram(opts) {
  opts = opts || {};
  if (!hubLink.connected) return;
  $('playBtn').disabled = true;
  let code = '', given = {};
  if (AppSettings.get('run.clear', false)) HubLog.clear();
  hubPend = '';
  try {
    const py = !!(cur && cur.kind === 'py');
    // Block programs log every block (setting "Log every block"); only this run's code has the log in it
    if (py) code = $('pyText').value;
    else { code = generatePybricks(ws, {log:AppSettings.get('run.blockLog', true)}); given = window.__genModules || {}; }
    // A new run log starts here, so the warnings and compile messages are in it too
    HubLog.startRun(cur ? cur.name : 'program', py ? [] : window.__genLogMap);
    lastRunKey = progKey();
    if (!py && cur && window.__genLogMap.length > 1) RunView.start(cur.id, code, window.__genLogMap, window.__genDrivePorts);
    else RunView.stop();
    if (!py) (window.__genWarnings || []).forEach(w => conLog('Warning: ' + w + '\n', 'err'));
    if (hubLink.kind === 'lego' && !firmwareCheck(py, code)) { RunView.stop(); $('playBtn').disabled = false; return; }
    // Robot setup check (robot.js): the first line imports _portcheck, which stops before anything moves if a port has another device.
    // LEGO hubs are checked here from device notifications instead, before anything is uploaded.
    const lego = hubLink.kind === 'lego';
    const legoRep = lego && !opts.noCheck ? await RobotPorts.legoCheck() : null;
    if (legoRep) { RunView.stop(); $('playBtn').disabled = false; portMismatch(legoRep); return; }
    const check = opts.noCheck || lego ? '' : RobotPorts.checkSource();
    if (check) code = RobotPorts.withCheck(code);
    lastRunCode = code; lastRunPy = py;
    conLog('Compiling...\n', 'sys');
    const mpy = await compilePy(code);   // LEGO too, so compile errors are explained the same way
    const mods = await extraModules(code, given);
    if (lego) { if (!await runOnLego(code, given)) RunView.stop(); }
    else {
      if (check) {
        if (!moduleMpy.has(check)) moduleMpy.set(check, await compilePy(check, '_portcheck.py'));
        mods.push({name:'_portcheck', mpy:moduleMpy.get(check)});
      }
      // BOOSTR: into the selected slot, then the slot gets the program's name and hash (Hub programs list)
      const slot = hubLink.boostr ? hubLink.selectedSlot() : null;
      if (slot != null && !await askReplace(slot)) { RunView.stop(); $('playBtn').disabled = false; return; }
      conLog('Uploading ' + mods.reduce((n, m) => n + m.mpy.length, mpy.length) + ' bytes' +
        (mods.length ? ' (with ' + mods.map(m => m.name).join(', ') + ')' : '') + (slot != null ? ' → slot ' + slot : '') + '...\n', 'sys');
      await hubLink.downloadAndRun(mpy, null, mods, slot);
      if (slot != null) {
        const v = rememberSlot(hubLink, slot);
        hubLink.setSlotMeta(slot, parseInt(v, 36) || 0, Date.now(), cur ? cur.name : 'program')
          .catch(e => conLog('Could not name slot ' + slot + ': ' + e.message + '\n', 'err'));
        hubLabel(hubLink);
      }
    }
  } catch (e) {
    // Compiler errors: what, where (with the line of code) and how to fix it, plus the compiler's own words
    if (/^Compile error/.test(e.message)) {
      const d = Diagnose.explainCompile(e.message, code);
      conLog('The program could not be compiled.\n' + Diagnose.format(d, code), 'err');
      if (d.raw) conLog('  (compiler: ' + d.raw + ')\n', 'sys');
      markPy(d);
    } else conLog(e.message + '\n', 'err');
  }
  $('playBtn').disabled = !hubLink.connected;
}
$('playBtn').onclick = () => runProgram();

// Another app program that ▶ put in this slot (this browser's record): ask before replacing it. False = don't run.
async function askReplace(slot) {
  const had = hubRecord(hubLink)[slot];
  if (!had || had.id === progKey() || !AppSettings.get('hub.askReplace', true)) return true;
  const p = Projects.get(had.id), was = p ? p.name : had.name;
  const v = await Dialogs.choice('Replace “' + was + '” in slot ' + slot + '?',
    'Slot ' + slot + ' on ' + hubLink.name + ' has “' + was + '” in it (sent ' + ago(had.t) + ').\n' +
    'To keep it, choose another slot with the slot picker or the hub’s buttons, then press ▶ again.', [
      {value:'yes', label:'Replace it with “' + (cur ? cur.name : 'this program') + '”'},
      {value:'always', label:'Replace it, and don’t ask again'},
      {value:'no', label:'Cancel'}]);
  if (v === 'always') AppSettings.set('hub.askReplace', false);
  if (v !== 'yes' && v !== 'always') { conLog('Not run: slot ' + slot + ' still has “' + was + '”.\n', 'sys'); return false; }
  return true;
}

// LEGO hubs get program.py, the shim and each module as its own file (spiketarget.js),
// in the slot picker's slot. Line numbers stay the editor's, so tracebacks need no offset.
// Returns false when the user chose not to replace another app program in that slot.
async function runOnLego(code, given) {
  const slot = hubLink.selectedSlot(lastSlot(hubLink));
  if (!await askReplace(slot)) return false;
  await legoUpload(code, given, slot, true);
  rememberSlot(hubLink, slot);
  hubLabel(hubLink);
  if (typeof Tutorial !== 'undefined') Tutorial.update();   // steps that wait for a program in a slot (H.slots)
  return true;
}
// The files for one slot of a LEGO hub; run: start it too (▶), else only send it (Deploy, mission plan)
async function legoUpload(code, given, slot, run) {
  const {files} = await SpikeTarget.build(code, await HubModules.forCode(code, given));
  const prog = files.pop(), mods = files.map(f => ({name:f.name.replace(/\.py$/, ''), text:f.text}));
  const size = (t) => new TextEncoder().encode(t).length;
  // The hub compiles every .py file on each start (about 1 s for the helper and fll_paths), so the modules go
  // compiled. program.py stays source: it runs as __main__ and its error lines and messages stay the same.
  if (AppSettings.get('hub.legoMpy', true)) for (const m of mods) {
    if (!moduleMpy.has(m.text)) {
      try { moduleMpy.set(m.text, await compilePy(m.text, m.name + '.py')); }
      catch (e) { continue; }   // sent as source: the hub reports the error with its line
    }
    m.mpy = moduleMpy.get(m.text);
  }
  conLog('Uploading ' + mods.reduce((n, m) => n + (m.mpy ? m.mpy.length : size(m.text)), size(prog.text)) + ' bytes' +
    (mods.length ? ' (with ' + mods.map(m => m.name).join(', ') + ')' : '') + ' → slot ' + slot + '...\n', 'sys');
  if (run) await hubLink.downloadAndRun(prog.text, null, mods, slot);
  else await hubLink.download(prog.text, null, mods, slot);
}

// Put a saved program into a slot without starting it (Deploy, mission plan). slot null: stock Pybricks (one program).
// Throws with the reason when it can't go (compile error, a block LEGO firmware can't run).
// Pybricks hubs get the robot setup check as with ▶ (it stops the run when it starts), unless opts.noCheck.
async function sendProgram(p, slot, opts) {
  const py = p.kind === 'py';
  let code = py ? p.code || '' : generateFromState(p.workspace, {log:AppSettings.get('run.blockLog', true)});
  const given = py ? {} : window.__genModules || {};
  if (hubLink.kind === 'lego') {
    const stop = Firmware.pyIssues(code).filter(f => f.d.level === 'stop');
    if (stop.length) throw new Error('“' + p.name + '” can’t run on LEGO firmware: ' + stop.map(f => f.d.title).join(', ') + '.');
  }
  const check = hubLink.kind === 'lego' || (opts && opts.noCheck) ? '' : RobotPorts.checkSource();
  if (check) code = RobotPorts.withCheck(code);
  let mpy;
  try { mpy = await compilePy(code); }
  catch (e) { throw new Error('“' + p.name + '” could not be compiled. Open it and press ▶ to see why.'); }
  if (hubLink.kind === 'lego') await legoUpload(code, given, slot, false);
  else {
    const mods = await extraModules(code, given);
    if (check) {
      if (!moduleMpy.has(check)) moduleMpy.set(check, await compilePy(check, '_portcheck.py'));
      mods.push({name:'_portcheck', mpy:moduleMpy.get(check)});
    }
    conLog('Uploading ' + mods.reduce((n, m) => n + m.mpy.length, mpy.length) + ' bytes' + (slot != null ? ' → slot ' + slot : '') + '...\n', 'sys');
    await hubLink.download(mpy, null, mods, slot);
  }
  lastRunKey = null;   // a run started from the hub now isn't the one ▶ sent last (hubStarted)
  if (slot == null) return;
  const v = rememberSlot(hubLink, slot, p);
  if (hubLink.boostr) await hubLink.setSlotMeta(slot, parseInt(v, 36) || 0, Date.now(), p.name)
    .catch(e => conLog('Could not name slot ' + slot + ': ' + e.message + '\n', 'err'));
}

// Robot setup check before Deploy, where the hub can tell without running anything (LEGO, BOOSTR). True: go on.
// "Keep my setup" sets opts.noCheck, so the programs' own check doesn't stop every run on this robot.
async function deployPortCheck(opts) {
  const rep = await RobotPorts.deployCheck();
  if (!rep) return true;
  const diff = RobotPorts.differences(rep), one = diff.length === 1, which = one ? 'port ' + diff[0].p : 'these ports';
  conLog('Not sent yet, the ports don’t match the robot setup:\n' + diff.map(d => '  ' + d.text + '\n').join(''), 'err');
  const v = await Dialogs.choice('Check the ports',
    'It appears that ' + (one ? 'a port is' : 'some ports are') + ' not what you configured, so nothing was sent yet.\n\n' +
    diff.map(d => '• ' + d.text).join('\n') + '\n\nDo you want to change ' + which + ' to what the hub detects?', [
      {value:'fix', label:'Yes, change ' + which + ' to what the hub detects and deploy'},
      {value:'keep', label:'No, keep my setup and deploy anyway'},
      {value:'setup', label:'Open robot setup…'},
      {value:'no', label:'Cancel'}]);
  if (v === 'fix') { RobotPorts.adopt(rep); return true; }
  if (v === 'keep') { opts.noCheck = true; return true; }
  if (v === 'setup') RobotPorts.dialog();
  return false;
}

// Deploy (next to live): the open program goes into the slot picker's slot (stock Pybricks: the hub's one program), not started
async function deployProgram() {
  if (!hubLink.connected || !cur) return;
  saveNow();
  const slot = hasSlots(hubLink) ? hubLink.selectedSlot(lastSlot(hubLink)) : null, opts = {};
  if (slot != null && !await askReplace(slot)) return;
  if (!await deployPortCheck(opts)) return;
  $('deployBtn').disabled = true;
  try {
    await sendProgram(Projects.get(cur.id), slot, opts);
    conLog('Deployed “' + cur.name + '”' + (slot != null ? ' to slot ' + slot : '') + ' (not started). Start it with the hub’s buttons.\n', 'sys');
    hubLabel(hubLink);
    if (typeof Tutorial !== 'undefined') Tutorial.update();
  } catch (e) { conLog(e.message + '\n', 'err'); }
  $('deployBtn').disabled = !hubLink.connected;
}
$('deployBtn').onclick = deployProgram;

// The hub has other devices than the robot setup says: offer to change the setup to them.
// onlyCheck: asked from setup.js "Check the robot setup", with no program run
async function portMismatch(rep, onlyCheck) {
  const diff = RobotPorts.differences(rep);
  if (!diff.length) return;
  const one = diff.length === 1, which = one ? 'port ' + diff[0].p : 'these ports';
  if (onlyCheck) {
    const v = await Dialogs.choice('Check the ports',
      'It appears that ' + (one ? 'a port is' : 'some ports are') + ' not what you configured.\n\n' +
      diff.map(d => '• ' + d.text).join('\n') + '\n\nDo you want to change ' + which + ' to what the hub detects?', [
        {value:'fix', label:'Yes, change ' + which + ' to what the hub detects'},
        {value:'keep', label:'No, keep my setup'},
        {value:'setup', label:'Open robot setup…'}]);
    if (v === 'fix') RobotPorts.adopt(rep);
    else if (v === 'setup') RobotPorts.dialog();
    return;
  }
  conLog('Stopped before the program started, the ports don’t match the robot setup:\n' + diff.map(d => '  ' + d.text + '\n').join(''), 'err');
  const v = await Dialogs.choice('Check the ports',
    'It appears that ' + (one ? 'a port is' : 'some ports are') + ' not what you configured, so the program was stopped before anything moved.\n\n' +
    diff.map(d => '• ' + d.text).join('\n') + '\n\nDo you want to change ' + which + ' to what the hub detects?', [
      {value:'fix', label:'Yes, change ' + which + ' to what the hub detects and run'},
      {value:'run', label:'No, keep my setup and run anyway'},
      {value:'setup', label:'Open robot setup…'}]);
  if (v === 'fix') { RobotPorts.adopt(rep); runProgram(); }
  else if (v === 'run') runProgram({noCheck:true});
  else if (v === 'setup') RobotPorts.dialog();
}
$('stopBtn').onclick = async () => {
  if (!hubLink.connected) return;
  try { await hubLink.stop(); } catch (e) { conLog(e.message + '\n', 'err'); }
};
$('copyBtn').onclick = () => navigator.clipboard.writeText(lastCode);
$('downloadBtn').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lastCode], {type:'text/x-python'}));
  a.download = safeName($('projectName').value) + '.py';
  a.click();
  downloadModules(lastCode, window.__genModules);
};
// A .py that imports a hub module only runs elsewhere (Pybricks Code) with that module next to it
function downloadModules(code, given) {
  HubModules.forCode(code, given).then(m => Object.keys(m).forEach((n, i) =>
    setTimeout(() => download(n + '.py', m[n], 'text/x-python'), 400 * (i + 1))))
    .catch(e => conLog(e.message + '\n', 'err'));
}
// LEGO firmware: one .py with the shim and modules in it, for the SPIKE App (spiketarget.js)
async function downloadForSpike(name, code, given) {
  try { download(safeName(name) + '-spike.py', await SpikeTarget.bundle(code, await HubModules.forCode(code, given), name), 'text/x-python'); }
  catch (e) { conLog('Download for SPIKE App failed: ' + e.message + '\n', 'err'); }
}
$('spikeDlBtn').hidden = !Firmware.on;
$('spikeDlBtn').onclick = () => downloadForSpike($('projectName').value, lastCode, window.__genModules);


// ---------------- start: main menu ----------------
renderHome();
setView('home');
if (AppSettings.get('home.openLast', false)) {
  const last = Projects.list().sort((a, b) => b.modified - a.modified)[0];
  if (last) openProject(last.id);
}
// index.html#install-boostr (the README's install link) opens the BOOSTR installer; otherwise the first-visit setup
if (location.hash === '#install-boostr') Setup.installBoostr();
else Setup.first();   // first visit in this browser (only with LEGO support on, setup.js)

// ---------------- autosave folder ----------------
function folderUI(f) {
  const b = $('folderBtn');
  if (!f.supported) { b.textContent = 'Folder autosave (Chrome / Edge only)'; b.disabled = true; return; }
  b.disabled = false;
  b.textContent = f.state === 'ready' ? '\u2713 Autosaving to \u201C' + f.name + '\u201D'
    : f.state === 'needs' ? 'Reconnect folder \u201C' + f.name + '\u201D' : 'Choose autosave folder\u2026';
  b.classList.toggle('on', f.state === 'ready');
  if (f.state !== 'ready') $('fsState').textContent = '';
  renderHome();   // the backup reminder depends on the folder
}
FolderSync.onState = folderUI;
FolderSync.onSaved = (t) => { $('fsState').textContent = '\u2713 saved to folder ' + t.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}); };
FolderSync.onError = (m) => conLog('Folder autosave: ' + m + '\n', 'err');
Projects.onPut = (p) => FolderSync.save(p);
Projects.onRemove = (id) => FolderSync.remove(id);
// Programs loaded from the folder: reopen the one being edited so its old copy in the editor isn't saved over the new one
FolderSync.onImported = (ids) => {
  if (cur && ids.includes(cur.id)) { const id = cur.id; cur = null; openProject(id); }
  renderHome();
};

$('folderBtn').onclick = async () => {
  try {
    if (FolderSync.state === 'none') await FolderSync.choose();
    else if (FolderSync.state === 'needs') { await FolderSync.reconnect(); if (FolderSync.state !== 'ready') await FolderSync.choose(); }
    else {
      const v = await Dialogs.choice('Autosave folder', 'Every program is saved to \u201C' + FolderSync.name + '\u201D as a .json file (for this app) and a .py file (generated Python).', [
        {value:'import', label:'Load programs from this folder'},
        {value:'change', label:'Choose a different folder\u2026'},
        {value:'stop', label:'Stop autosaving to a folder'}]);
      if (v === 'change') await FolderSync.choose();
      else if (v === 'stop') await FolderSync.disconnect();
      else if (v === 'import') {
        const r = await FolderSync.importAll();
        conLog('Folder import: ' + r.added + ' new, ' + r.updated + ' updated\n', 'sys'); renderHome();
      }
    }
  } catch (e) { if (e.name !== 'AbortError') conLog('Folder: ' + e.message + '\n', 'err'); }
};
FolderSync.init();
// Browsers require a click before they re-grant folder access: do it on the first click anywhere
document.addEventListener('pointerdown', (e) => {
  if (FolderSync.state === 'needs' && !e.target.closest('#folderBtn')) FolderSync.reconnect().catch(() => {});
}, {once:true});
// TODO (later): live code preview via ws.addChangeListener
