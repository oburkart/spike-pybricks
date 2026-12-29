/* Multi-select for blocks: Shift+click adds / removes a block, Shift+drag on empty canvas draws a selection box,
   a plain click anywhere clears it. Right-click actions (and the Delete key) act on the whole selection when the
   clicked block is part of it. "Separate from stack" pulls blocks out without the blocks below them or inside them
   (those close the gap); Ctrl+drag (Option+drag on Mac, Alt+drag anywhere) does the same while dragging.
   Loaded after app.js. */
const MultiSelect = (() => {
  const MAC = Blockly.utils.userAgent.MAC, KEY = MAC ? 'Option' : 'Ctrl';
  const svg = ws.getParentSvg(), XY = (x, y) => new Blockly.utils.Coordinate(x, y);
  const sel = new Set();          // block ids
  let down = {shift:false, before:null}, redispatch = false;

  // ----- the selection -----
  const mark = (b, on) => { const r = b.getSvgRoot(); if (r) Blockly.utils.dom[on ? 'addClass' : 'removeClass'](r, 'msSelected'); };
  function add(b) { sel.add(b.id); mark(b, true); }
  function drop(id) { sel.delete(id); const b = ws.getBlockById(id); if (b) mark(b, false); }
  function clear() { [...sel].forEach(drop); }
  // A path plan's locked steps (path.js) are never selected on their own: Shift+click on one picks its plan
  const usable = (b) => b instanceof Blockly.BlockSvg && !b.isDeadOrDying() && !b.isShadow() && !b.isInFlyout && b.workspace === ws &&
    !PATH_STEP_TYPES.includes(b.type);
  const planOf = (b) => { while (b && PATH_STEP_TYPES.includes(b.type)) b = b.getSurroundParent(); return b; };
  const blocks = () => [...sel].map(id => ws.getBlockById(id)).filter(usable);
  // What an action on block b works on: the selection when b is part of it, else b alone
  const targets = (b) => (sel.has(b.id) && sel.size > 1) ? blocks() : [b];
  // Shift+click / Shift+box add to the block that was selected the ordinary way
  const promote = (b, not) => { if (!sel.size && usable(b) && b !== not) add(b); };
  // Leave out blocks inside another target: deleting or copying the outer one covers them
  function outer(list) {
    const s = new Set(list);
    return list.filter(b => { for (let p = b.getSurroundParent(); p; p = p.getSurroundParent()) if (s.has(p)) return false; return true; });
  }
  function grouped(fn) { Blockly.Events.setGroup(true); try { return fn(); } finally { Blockly.Events.setGroup(false); } }

  // ----- separate from stack -----
  const bodyInputs = (b) => b.inputList.filter(i => i.connection && i.connection.type === Blockly.ConnectionType.NEXT_STATEMENT);
  const attached = (b) => !!(b.getParent() || b.getNextBlock() || bodyInputs(b).some(i => i.connection.targetBlock()));
  const movable = (b) => usable(b) && b.isMovable();

  // Take b out on its own (value inputs stay with it); what was inside and below it moves up into its place
  function extract(b) {
    if (b.outputConnection) { b.unplug(false); return; }
    const at = b.getRelativeToSurfaceXY(), pieces = [];
    let conn = b.previousConnection && b.previousConnection.targetConnection;
    bodyInputs(b).forEach(i => { const c = i.connection.targetBlock(); if (c) { c.unplug(false); pieces.push(c); } });
    const next = b.getNextBlock();
    if (next) { next.unplug(false); pieces.push(next); }
    if (conn) b.unplug(false);
    let y = at.y;
    pieces.forEach(p => {
      if (conn && !conn.isConnected()) conn.connect(p.previousConnection);
      if (!p.getParent()) { p.moveTo(XY(at.x, y)); y += 24; }
      conn = p.lastConnectionInStack(true);
    });
  }

  // Pulled-out blocks of one stack become a new stack (in their old order) to the right of it, or, when
  // dragging, where the grabbed block was. Returns the stack holding the grabbed block.
  function separate(list, grab) {
    list = list.filter(attached);
    const set = new Set(list), groups = [];
    list.forEach(b => {
      const root = b.getRootBlock();
      if (groups.some(g => g.root === root)) return;
      const bl = root.getDescendants(true).filter(d => set.has(d));
      const at = bl.includes(grab) ? grab.getRelativeToSurfaceXY()
        : XY(root.getBoundingRectangle().right + 48, bl[0].getRelativeToSurfaceXY().y);
      groups.push({root, bl, at});
    });
    groups.forEach(g => {
      g.bl.forEach(extract);
      Blockly.renderManagement.triggerQueuedRenders();
      let prev = null, y = g.at.y;
      g.bl.forEach(b => {
        if (prev && prev.nextConnection && b.previousConnection) prev.nextConnection.connect(b.previousConnection);
        if (!prev || b.getParent() !== prev) {
          if (prev) {
            Blockly.renderManagement.triggerQueuedRenders();
            const r = prev.getRootBlock();
            y = r.getRelativeToSurfaceXY().y + r.getHeightWidth().height + 24;
          }
          b.moveTo(XY(g.at.x, y));
        }
        prev = b;
      });
    });
    return grab ? grab.getRootBlock() : null;
  }

  // ----- pointer: shift box, modifier drag -----
  function blockAt(el) {
    for (; el && el !== svg; el = el.parentNode) {
      const id = el.getAttribute && el.getAttribute('data-id');
      let b = id && ws.getBlockById(id);
      if (b) { while (b.isShadow() && b.getParent()) b = b.getParent(); return planOf(b); }
    }
    return null;
  }
  function track(move, end) {
    const stop = () => {
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', up, true);
    };
    const up = (e) => { stop(); if (end) end(e); };
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    return stop;
  }

  function boxSelect(e) {
    e.preventDefault(); e.stopPropagation();
    const host = ws.getInjectionDiv(), o = host.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
    const box = document.createElement('div'); box.className = 'msBox'; host.appendChild(box);
    let r = {left:x0, top:y0, right:x0, bottom:y0};
    track((m) => {
      r = {left:Math.min(x0, m.clientX), top:Math.min(y0, m.clientY), right:Math.max(x0, m.clientX), bottom:Math.max(y0, m.clientY)};
      Object.assign(box.style, {left:(r.left - o.left) + 'px', top:(r.top - o.top) + 'px',
        width:(r.right - r.left) + 'px', height:(r.bottom - r.top) + 'px'});
    }, () => {
      box.remove();
      const hit = ws.getAllBlocks(false).filter(b => {
        if (!usable(b)) return false;
        const q = b.pathObject.svgPath.getBoundingClientRect();
        return q.width && q.left >= r.left && q.right <= r.right && q.top >= r.top && q.bottom <= r.bottom;
      });
      if (hit.length) { promote(down.before); hit.forEach(add); }
    });
  }

  // Ctrl/Option+drag: once the pointer moves, separate, then hand the drag to Blockly on the new stack
  function separateDrag(e) {
    const b = blockAt(e.target);
    if (!movable(b) || !attached(b) || Blockly.Gesture.inProgress()) return;
    const list = targets(b).filter(movable);
    e.preventDefault(); e.stopPropagation();
    const init = {bubbles:true, cancelable:true, clientX:e.clientX, clientY:e.clientY, screenX:e.screenX, screenY:e.screenY,
      pointerId:e.pointerId, pointerType:e.pointerType, isPrimary:true, button:0, buttons:1};
    const stop = track((m) => {
      if (Math.hypot(m.clientX - init.clientX, m.clientY - init.clientY) < 4) return;
      stop();
      const head = grouped(() => separate(list, b));
      Blockly.renderManagement.triggerQueuedRenders();
      redispatch = true;
      try { head.pathObject.svgPath.dispatchEvent(new PointerEvent('pointerdown', init)); } finally { redispatch = false; }
    });
  }

  svg.addEventListener('pointerdown', (e) => {
    if (redispatch) return;
    down = {shift:e.shiftKey, before:Blockly.common.getSelected()};
    if (e.button !== 0) return;
    if (e.shiftKey && e.target.classList && e.target.classList.contains('blocklyMainBackground')) boxSelect(e);
    else if (e.altKey || (!MAC && e.ctrlKey)) separateDrag(e);
  }, true);

  ws.addChangeListener((e) => {
    if (e.type === Blockly.Events.BLOCK_DELETE) { (e.ids || []).forEach(id => sel.delete(id)); return; }
    if (e.type !== Blockly.Events.CLICK) return;
    if (e.targetType === 'workspace') { clear(); return; }
    let b = e.targetType === 'block' && ws.getBlockById(e.blockId);
    while (b && b.isShadow()) b = b.getParent();
    b = planOf(b);
    if (!usable(b)) return;
    if (!down.shift) { clear(); return; }
    promote(down.before, b);
    if (sel.has(b.id)) { drop(b.id); b.unselect(); } else add(b);
  });

  // ----- right-click menu -----
  const R = Blockly.ContextMenuRegistry.registry;
  const MULTI = {
    blockDuplicate: (c, list) => outer(list).forEach(b => { const d = b.toCopyData(); if (d) Blockly.clipboard.paste(d, ws); }),
    blockComment: (c, list) => {
      const on = c.getCommentText() === null;
      list.forEach(b => { if (!b.isEditable()) return; if (!on) b.setCommentText(null); else if (b.getCommentText() === null) b.setCommentText(''); });
    },
    blockInline: (c, list) => { const v = !c.getInputsInline(); list.forEach(b => b.setInputsInline(v)); },
    blockCollapseExpand: (c, list) => { const v = !c.isCollapsed(); list.forEach(b => b.setCollapsed(v)); },
    blockDisable: (c, list) => { const v = !c.isEnabled(); list.forEach(b => { if (b.isEditable()) b.setEnabled(v); }); },
    blockDelete: (c, list) => outer(list).forEach(b => { if (!b.isDeadOrDying() && b.isDeletable()) b.dispose(!b.outputConnection, true); })
  };
  Object.keys(MULTI).forEach(id => {
    const it = R.getItem(id);
    if (!it) return;
    const text = it.displayText, run = it.callback;
    it.displayText = (s) => {
      const t = typeof text === 'function' ? text(s) : text, n = s.block ? targets(s.block).length : 1;
      return n < 2 ? t : id === 'blockDelete' ? 'Delete ' + n + ' selected blocks' : t + ' (' + n + ' selected)';
    };
    it.callback = (s) => {
      const list = targets(s.block);
      if (list.length < 2) return run(s);
      grouped(() => MULTI[id](s.block, list));
    };
  });
  R.register({
    id:'separateFromStack', scopeType:Blockly.ContextMenuRegistry.ScopeType.BLOCK, weight:1.5,
    displayText:(s) => {
      const n = targets(s.block).length;
      return 'Separate from stack' + (n > 1 ? ' (' + n + ' selected)' : '') + '  – ' + KEY + '+drag';
    },
    preconditionFn:(s) => (s.block.isInFlyout || !s.block.isMovable()) ? 'hidden'
      : targets(s.block).some(b => movable(b) && attached(b)) ? 'enabled' : 'disabled',
    callback:(s) => { const list = targets(s.block).filter(movable); grouped(() => separate(list)); }
  });

  // Delete / Backspace delete the whole selection
  const SR = Blockly.ShortcutRegistry.registry, del = SR.getRegistry()[Blockly.ShortcutItems.names.DELETE];
  if (del) SR.register(Object.assign({}, del, {keyCodes:undefined, callback:(w, e, sc) => {
    const b = Blockly.common.getSelected();
    if (!usable(b) || targets(b).length < 2 || Blockly.Gesture.inProgress()) return del.callback(w, e, sc);
    e.preventDefault(); w.hideChaff();
    grouped(() => MULTI.blockDelete(b, targets(b)));
    return true;
  }}), true);

  return {clear, blocks};
})();
