/* Right-hand Python panel: live preview of the blocks, editable text that can be applied back
   to blocks, and a "type Python, get a block" box. Loaded after app.js. */
const Panel = (() => {
  const el = $('sidePanel'), code = $('spCode'), add = $('spAdd'), st = $('spStatus'), addMsg = $('spAddMsg');
  const applyBtn = $('spApply'), revertBtn = $('spRevert'), autoChk = $('spAuto');
  let open = false, dirty = false, parsed = null, addParsed = null, tPrev = null, tVal = null, tAdd = null, tAuto = null;

  const visible = () => open && document.body.classList.contains('view-blocks');
  const fit = () => setTimeout(() => { Blockly.svgResize(ws); layoutOverlays(); }, 40);
  function status(msg, cls) { st.textContent = msg; st.className = cls || ''; }
  function syncButtons() {
    applyBtn.hidden = revertBtn.hidden = $('spSavePy').hidden = !dirty;
    applyBtn.disabled = !(parsed && parsed.ok);
  }

  function setOpen(v) {
    open = v;
    document.body.classList.toggle('panel-open', v);
    if (v) refresh(true);
    fit();
  }

  function refresh(force) {
    if (!visible() || (dirty && !force)) return;
    try { code.value = generatePybricks(ws); } catch (e) { code.value = '# Could not generate code: ' + e.message; }
    dirty = false; parsed = null;
    if (code.editor) code.editor.mark(null);
    status('Live preview \u2013 updates as you build. Edit the text to change your blocks.', 'ok');
    syncButtons();
  }
  function schedule() { if (!visible() || dirty) return; clearTimeout(tPrev); tPrev = setTimeout(refresh, 200); }

  // ----- edit the whole program as text -----
  code.addEventListener('input', () => {
    dirty = true; parsed = null; status('Checking\u2026', ''); syncButtons();
    clearTimeout(tVal);
    tVal = setTimeout(() => {
      parsed = PyBlocks.fromProgram(code.value);
      // A Python mistake explains more than "can't become blocks", so it goes first (and blocks Apply)
      const syn = Diagnose.python(code.value).find(p => p.sev === 'error');
      if (syn) parsed = {ok:false, line:syn.line, error:syn.msg + '. Fix: ' + syn.hint};
      if (parsed.ok) status('\u2713 Valid \u2013 ' + parsed.count + ' blocks. Press Apply to rebuild the blocks from this text.', 'ok');
      else status('\u2717 Line ' + parsed.line + ': ' + parsed.error + '  (you can still save it as a Python program)', 'err');
      // Python mistakes are already in the editor's Problems list; mark only the "no block matches" case
      if (code.editor) code.editor.mark(syn || parsed.ok ? null : parsed.line, 'Can\'t become blocks: ' + parsed.error,
        'This is valid Python, but no block matches it. Change it to code like the blocks make, or save it as a Python program.');
      syncButtons();
    }, 350);
  });
  async function apply() {
    if (!parsed || !parsed.ok) return;
    const hasImports = importIds().length > 0;
    const msg = 'Rebuild the blocks from this text? Your current blocks will be replaced.' +
      (hasImports ? '\nImported programs become part of this text, so the import blocks are removed.' : '');
    if (!(await Dialogs.confirmBox(msg, 'APPLY'))) return;
    loading = true;
    ws.clear();
    Blockly.serialization.workspaces.load(parsed.state, ws);
    ws.clearUndo();
    loading = false;
    dirty = false; parsed = null;
    sig = ''; refreshToolbox(true); scheduleSave();
    refresh(true);
  }
  applyBtn.onclick = apply;
  revertBtn.onclick = () => { dirty = false; refresh(true); };
  $('spSavePy').onclick = () => {
    const p = Projects.create((cur ? cur.name : 'Program') + ' (python)', 'py', {code:code.value});
    openProject(p.id);
  };
  $('spCopy').onclick = () => navigator.clipboard.writeText(code.value);
  $('spDownload').onclick = () => { download(safeName($('projectName').value) + '.py', code.value, 'text/x-python'); downloadModules(code.value, window.__genModules); };
  $('spClose').onclick = () => setOpen(false);

  // ----- type Python, get a block -----
  function selectedBlock() {
    const s = (Blockly.common && Blockly.common.getSelected) ? Blockly.common.getSelected() : (Blockly.getSelected ? Blockly.getSelected() : null);
    return (s && s.workspace === ws && s.type) ? s : null;
  }
  function insert(res) {
    const vm = ws.getMetricsManager().getViewMetrics(true);
    let x = Math.round(vm.left + 60), y = Math.round(vm.top + 120), joined = false;
    res.defs.forEach(dd => { dd.x = x; dd.y = y; Blockly.serialization.blocks.append(dd, ws); y += 160; });
    if (res.stack) {
      res.stack.x = x; res.stack.y = y;
      const nb = Blockly.serialization.blocks.append(res.stack, ws);
      let target = null, anchor = selectedBlock();
      if (anchor && /^procedures_def/.test(anchor.type) && anchor.getInput('STACK')) target = anchor.getInput('STACK').connection;
      else if (anchor && anchor.nextConnection) target = anchor.nextConnection;
      if (!target) {
        let b = ws.getBlocksByType('program_start', false)[0];
        if (b) { while (b.getNextBlock()) b = b.getNextBlock(); if (b.nextConnection) target = b.nextConnection; }
      }
      if (target && nb.previousConnection) { target.connect(nb.previousConnection); joined = true; }
      nb.select();
    }
    if (res.reporter) { res.reporter.x = x + 280; res.reporter.y = Math.round(vm.top + 120); Blockly.serialization.blocks.append(res.reporter, ws).select(); }
    return joined;
  }
  function validateAdd() {
    clearTimeout(tAuto);
    const t = add.value.trim();
    if (!t) { addParsed = null; addMsg.textContent = ''; addMsg.className = ''; return; }
    addParsed = PyBlocks.snippet(add.value);
    if (addParsed.ok) {
      const what = addParsed.reporter ? 'a loose value block' : addParsed.defs.length && !addParsed.stack ? 'a new My Block' : 'the stack';
      addMsg.textContent = '\u2713 Valid \u2013 ' + addParsed.count + ' block' + (addParsed.count === 1 ? '' : 's') + ' \u2192 ' + what + (autoChk.checked ? ' (adding\u2026)' : ' \u2013 press Enter');
      addMsg.className = 'ok';
      if (autoChk.checked) tAuto = setTimeout(() => { if (add.value.trim() === t) commitAdd(); }, 700);
    } else {
      addMsg.textContent = '\u2717 ' + addParsed.error; addMsg.className = 'err';
    }
  }
  function commitAdd() {
    if (!addParsed || !addParsed.ok || !cur || cur.kind !== 'blocks') return;
    insert(addParsed);
    add.value = ''; addParsed = null; addMsg.textContent = '\u2713 Added'; addMsg.className = 'ok';
  }
  add.addEventListener('input', () => { clearTimeout(tAdd); tAdd = setTimeout(validateAdd, 150); });
  add.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); validateAdd(); clearTimeout(tAuto); commitAdd(); }
  });

  // ----- view switching -----
  function onView(v) { if (v === 'blocks' && open) { dirty = false; refresh(true); } fit(); }
  $('codeBtn').onclick = () => setOpen(!open);

  // Convert a Python program to blocks
  $('toBlocksBtn').onclick = async () => {
    if (!cur || cur.kind !== 'py') return;
    saveNow();
    const src = $('pyText').value, syn = Diagnose.python(src).find(p => p.sev === 'error');
    if (syn) {
      await Dialogs.confirmBox('Line ' + syn.line + ': ' + syn.msg + '\n' + (src.split('\n')[syn.line - 1] || '').trim() + '\n\nFix: ' + syn.hint, 'OK');
      if ($('pyText').editor) $('pyText').editor.refresh();
      return;
    }
    const r = PyBlocks.fromProgram(src);
    if ($('pyText').editor) $('pyText').editor.mark(r.ok ? null : r.line, 'Can\'t become blocks: ' + (r.error || ''),
      'This is valid Python, but no block matches it. Only code like the blocks make can be converted.');
    if (!r.ok) { await Dialogs.confirmBox('Line ' + r.line + ': ' + r.error + '\n' + (src.split('\n')[r.line - 1] || '').trim() +
      '\n\nThis is valid Python, but no block matches it. Only code like the blocks make can be converted.', 'OK'); return; }
    const p = Projects.create(cur.name + ' (blocks)', 'blocks', {workspace:r.state});
    openProject(p.id);
  };

  return {schedule, onView, refresh, setOpen};
})();
