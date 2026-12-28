/* Path plan steps: a plan read like a program, segments of driving between nodes (routines, square-ups, stops),
   in the order the robot runs them. Used by the blocks under "run path plan" and by the plotter's list.
   planSteps(state, {withReturn}) -> [
     {kind:'seg', n, path, pathName, from, to, label}       from/to: point index, -1 = where the path starts;
                                                            path -1 = the plotter's automatic return route
     {kind:'node', type, spot, label, name, sync, drives}   type 'blocks' | 'typed' | 'checkpoint' | 'stop';
                                                            spot {t:'s'|'e'|'p', i, k} as PathActions.edit uses it
   ]
   It uses nothing outside itself, so path.js can also run its text inside the plotter frame (fn.toString()). */
function planSteps(state, opts) {
  const st = state || {}, c = st.cfg || {}, out = [], withReturn = !opts || opts.withReturn !== false;
  const parse = (s) => { try { return s ? (typeof s === 'string' ? JSON.parse(s) : s) : null; } catch (e) { return null; } };
  const has = (b) => !!(b && b.n > 0), on = (v) => v === true || v === 'true';
  let n = 0;
  const seg = (o) => out.push(Object.assign({kind:'seg', n:++n}, o));
  const node = (o) => out.push(Object.assign({kind:'node', drives:false}, o));
  // Blocks made in the block editor run in parallel unless they wait or drive; a typed action name always waits
  const routine = (spot, label, b, typed) => {
    if (has(b)) node({type:'blocks', spot, label, name:b.name || 'routine at ' + label, sync:b.mode === 'wait' || !!b.drives, drives:!!b.drives});
    else if (typed) node({type:'typed', spot, label, name:typed, sync:true});
  };
  const ptName = (pts, k) => k < 0 ? 'start' : k === pts.length - 1 ? 'end' : 'point ' + (k + 1);

  routine({t:'s'}, 'start', parse(c.actstart));
  const paths = st.paths || [];
  let driven = false;
  paths.forEach((p, i) => {
    const pts = p.pts || [], last = pts.length - 1;
    if (!pts.length) return;
    driven = true;
    let from = -1;
    pts.forEach((q, k) => {
      const end = k === last, blk = has(q.blk), typed = blk ? '' : end ? p.action : q.act, stop = !end && !!q.stop;
      // Inner points without anything on them are just part of the segment
      if (!end && !q.cp && !blk && !typed && !stop) return;
      seg({path:i, pathName:p.name, from, to:k, label:p.name + ', ' + ptName(pts, from) + ' → ' + ptName(pts, k)});
      from = k;
      const spot = {t:'p', i, k}, label = p.name + ' point ' + (k + 1);
      if (q.cp) node({type:'checkpoint', spot, label, name:q.cp.type === 'sensor' ? 'sensor' : 'wall', sync:true, drives:true});
      routine(spot, label, q.blk, typed);
      // "Stop here" only shows when nothing else at the point stops the robot already
      if (stop && !q.cp && !(blk && out[out.length - 1].sync) && !typed) node({type:'stop', spot, label, name:'stop', sync:true});
    });
  });
  // The plotter adds a route to the end position, or back to the start, after the last path
  const eon = on(c.eon);
  if (withReturn && driven && (eon || on(c.rton))) {
    const nm = eon ? 'go_to_end' : 'return_to_start';
    seg({path:-1, pathName:nm, from:-1, to:-1, label:eon ? 'to the end position' : 'back to the start'});
  }
  if (eon) routine({t:'e'}, 'end', parse(c.actend));
  return out;
}

// The wording of one step, the same under the block and in the plotter's Program list: {text, detail, tip}
function stepText(s) {
  let text, detail = s.label, tip;
  if (s.kind === 'seg') {
    text = 'follow segment ' + s.n;
    tip = 'The robot drives this part of the plan. Click to see it in the Path Plotter.';
  } else {
    // An unnamed block routine is called "routine at <label>" by planSteps
    if (s.type === 'checkpoint') text = 'square up on ' + s.name;
    else if (s.type === 'stop') text = 'pause';
    else if (s.name === 'routine at ' + s.label) { text = (s.sync ? 'run' : 'start') + ' routine at ' + s.label; detail = ''; }
    else text = (s.sync ? 'run' : 'start') + ' routine ' + s.name;
    tip = s.sync ? 'Runs and waits: the robot stops here until this finishes, then drives on.'
      : 'Runs in parallel: this starts here and the robot keeps driving the next segment while it runs.';
  }
  return {text, detail, tip};
}
