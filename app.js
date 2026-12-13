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

let blockStarts = {};
function buildToolbox() {
  const contents = [];
  let n = 0;
  blockStarts = {};
  CATS.forEach(c => {
    contents.push({kind:'label', text:c.name});
    blockStarts[c.key] = n;
    const items = c.dynamic ? dynamicItems(c.dynamic) : c.blocks;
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

// Left rail
const rail = $('rail');
CATS.forEach((c, i) => {
  if (c.key === 'pybricks') { const s = document.createElement('div'); s.className = 'rail-sep'; rail.appendChild(s); }
  const b = document.createElement('button');
  b.className = 'rail-item'; b.dataset.key = c.key;
  b.innerHTML = '<span class="dot" style="background:' + COL[c.key] + '"></span><span class="lbl">' + c.name + '</span>';
  b.onclick = () => {
    rail.querySelectorAll('.rail-item').forEach(x => x.classList.remove('active'));
    b.classList.add('active'); scrollToCategory(c.key);
  };
  rail.appendChild(b);
});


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
  }, 150);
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
  setView('blocks');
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

function renderHome() {
  const box = $('homeList');
  box.innerHTML = '';
  const list = Projects.list().sort((a, b) => b.modified - a.modified);
  if (!list.length) { box.innerHTML = '<div class="home-empty">No programs yet. Create one or import a .py file.</div>'; return; }
  list.forEach(m => {
    const row = document.createElement('div'); row.className = 'prog-row';
    row.innerHTML = '<div class="prog-ico ' + m.kind + '">' + (m.kind === 'py' ? 'PY' : '\u25A6') + '</div>' +
      '<div class="prog-main"><div class="prog-name"></div><div class="prog-meta"></div></div>' +
      '<button class="prog-menu-btn" title="More">\u22EE</button>';
    row.querySelector('.prog-name').textContent = m.name;
    row.querySelector('.prog-meta').textContent = (m.kind === 'py' ? 'Python' : 'Blocks') + ' \u00B7 edited ' + fmtDate(m.modified);
    row.onclick = () => openProject(m.id);
    row.querySelector('.prog-menu-btn').onclick = (e) => { e.stopPropagation(); showMenu(row, m); };
    box.appendChild(row);
  });
}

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
$('pyText').addEventListener('input', scheduleSave);
$('pyText').addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    e.preventDefault();
    const t = e.target, s = t.selectionStart;
    t.value = t.value.slice(0, s) + '    ' + t.value.slice(t.selectionEnd);
    t.selectionStart = t.selectionEnd = s + 4;
    scheduleSave();
  }
});

$('zoomIn').onclick = () => ws.zoomCenter(1);
$('zoomOut').onclick = () => ws.zoomCenter(-1);
$('fitBtn').onclick = () => ws.scrollCenter();
$('undoBtn').onclick = () => ws.undo(false);
$('redoBtn').onclick = () => ws.undo(true);
$('exampleBtn').onclick = async () => {
  if (!cur || cur.kind !== 'blocks') return;
  if (await Dialogs.confirmBox('Replace this program with the Xbox tank-drive example?', 'REPLACE')) {
    ws.clear(); Blockly.serialization.workspaces.load(EXAMPLE_XBOX, ws);
  }
};

let lastCode = '';
function showCode() {
  if (!cur || cur.kind !== 'blocks') return;
  lastCode = generatePybricks(ws);
  (window.__genWarnings || []).forEach(w => conLog('Warning: ' + w + '\n', 'err'));
  $('codeOut').textContent = lastCode;
  $('modal').hidden = false;
}
const closeModal = () => $('modal').hidden = true;
$('codeBtn').onclick = showCode;
$('modalClose').onclick = closeModal;

// Hub console
function conLog(text, cls) {
  $('console').hidden = false;
  const s = document.createElement('span');
  if (cls) s.className = cls;
  s.textContent = text;
  $('conOut').appendChild(s);
  $('conOut').scrollTop = $('conOut').scrollHeight;
}
$('conClear').onclick = () => { $('conOut').textContent = ''; };
$('conClose').onclick = () => { $('console').hidden = true; };

const hubLink = new HubLink({
  onState: (h) => {
    $('connectBtn').classList.toggle('on', h.connected);
    $('playBtn').disabled = !h.connected;
    $('stopBtn').disabled = !h.connected;
    $('connectLabel').textContent = h.connected ? h.name : 'Connect';
    $('conState').textContent = h.connected ? ' connected' + (h.fw ? ' \u00B7 fw ' + h.fw : '') : '';
    conLog(h.connected ? 'Connected to ' + h.name + (h.fw ? ' (firmware ' + h.fw + ')' : '') + '\n' : 'Disconnected\n', 'sys');
  },
  onOutput: (t) => conLog(t),
  onRunning: (r) => conLog(r ? '[program started]\n' : '[program finished]\n', 'sys')
});

$('connectBtn').onclick = async () => {
  if (hubLink.connected) { hubLink.disconnect(); return; }
  try { await hubLink.connect(); }
  catch (e) { if (e.name !== 'NotFoundError') conLog('Connect failed: ' + e.message + '\n', 'err'); }
};

$('playBtn').onclick = async () => {
  if (!hubLink.connected) return;
  $('playBtn').disabled = true;
  try {
    let code;
    if (cur && cur.kind === 'py') code = $('pyText').value;
    else { code = generatePybricks(ws); (window.__genWarnings || []).forEach(w => conLog('Warning: ' + w + '\n', 'err')); }
    conLog('Compiling...\n', 'sys');
    const mpy = await compilePy(code);
    conLog('Uploading ' + mpy.length + ' bytes...\n', 'sys');
    await hubLink.downloadAndRun(mpy);
  } catch (e) { conLog(e.message + '\n', 'err'); }
  $('playBtn').disabled = !hubLink.connected;
};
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
};


// ---------------- start: main menu ----------------
renderHome();
setView('home');

// ---------------- autosave folder ----------------
function folderUI(f) {
  const b = $('folderBtn');
  if (!f.supported) { b.textContent = 'Folder autosave (Chrome / Edge only)'; b.disabled = true; return; }
  b.disabled = false;
  b.textContent = f.state === 'ready' ? '\u2713 Autosaving to \u201C' + f.name + '\u201D'
    : f.state === 'needs' ? 'Reconnect folder \u201C' + f.name + '\u201D' : 'Choose autosave folder\u2026';
  b.classList.toggle('on', f.state === 'ready');
  if (f.state !== 'ready') $('fsState').textContent = '';
}
FolderSync.onState = folderUI;
FolderSync.onSaved = (t) => { $('fsState').textContent = '\u2713 saved to folder ' + t.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}); };
FolderSync.onError = (m) => conLog('Folder autosave: ' + m + '\n', 'err');
Projects.onPut = (p) => FolderSync.save(p);
Projects.onRemove = (id) => FolderSync.remove(id);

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
