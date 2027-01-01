/* Blocks -> Pybricks (SPIKE Prime hub) */
const G = Blockly.Python;
G.addReservedWords('hub,wait,drive,timer,xbox,Port,Motor,Color,Icon,Button,Stop,Side,Axis,Direction,DriveBase,StopWatch,ColorSensor,UltrasonicSensor,ForceSensor,XboxController,PrimeHub,pixel_brightness,drive_speed,MM_PER_ROT,umath,pose,path_start,drive_to,robot,sonic,Robot,Path,StallError,PATHS,SEQUENCE,gc,sin,cos,tan,atan2,sqrt,pi,radians,degrees,ceil');

let S;
function resetState() {
  S = {motors:new Set(), sensors:{}, drive:false, mmRot:false, left:'A', right:'B', cm:17.5,
       timer:false, pixel:false, xbox:false, xboxConnect:false, path:false, plan:null, warns:[], mathFns:new Set(), log:null};
}
resetState();

const NONE = 99, ATOM = 0;
const val = (b, n, d) => G.valueToCode(b, n, NONE) || (d === undefined ? '0' : d);
const port = (b, n) => b.getFieldValue(n || 'PORT');
function motor(b, n) { const p = port(b, n); S.motors.add(p); return 'motor_' + p; }
function sensor(b, kind) { const p = port(b); S.sensors[p] = kind; return 'sensor_' + p; }
const sgn = (dir) => (dir === 'CCW' || dir === 'B' || dir === 'L') ? '-' : '';
const fld = (b, n) => b.getFieldValue(n);

// Unit conversions. cm and in on a motor go through the wheel: 1 rotation = MM_PER_ROT mm.
// pyparse.js reads these exact forms back, so change both together.
const RAD = 57.29578;                          // degrees per radian
const TURN_MM = (Math.PI * 112).toFixed(2);    // wheel travel for one spin in place (axle_track 112)
const distK = (u) => u === 'cm' ? 3600 : 9144; // mm per cm / in, times 360
// Value v in unit u -> motor degrees (degrees are returned as they are)
function toDeg(v, u) {
  if (u === 'rotations') return '(' + v + ') * 360';
  if (u === 'radians') return '(' + v + ') * ' + RAD;
  if (u === 'cm' || u === 'in') { S.mmRot = true; return '(' + v + ') * ' + distK(u) + ' / MM_PER_ROT'; }
  return v;
}
// Motor degrees reporter -> unit u
function fromDeg(e, u) {
  if (u === 'rotations') return [e + ' / 360', 5];
  if (u === 'radians') return [e + ' / ' + RAD, 5];
  if (u === 'cm' || u === 'in') { S.mmRot = true; return [e + ' * MM_PER_ROT / ' + distK(u), 5]; }
  return [e, ATOM];
}
// Value v in unit u -> mm driven by the robot
function toMM(v, u) {
  if (u === 'rotations') return '(' + v + ') * MM_PER_ROT';
  if (u === 'radians') return '(' + v + ') / 6.28319 * MM_PER_ROT';
  if (u === 'cm') return '(' + v + ') * 10';
  if (u === 'in') return '(' + v + ') * 25.4';
  return '(' + v + ') / 360 * MM_PER_ROT';
}

G.forBlock['program_start'] = () => '';
G.forBlock['wait_button'] = (b) =>
  'while Button.' + fld(b,'BTN') + ' not in hub.buttons.pressed():\n' + G.INDENT + 'wait(10)\n';

// Motors
G.forBlock['motor_run_for'] = (b) => { const m = motor(b), u = fld(b,'UNIT') || 'rotations', v = val(b,'ROT'), s = sgn(fld(b,'DIR'));
  if (u === 'seconds') return m + '.run_time(' + s + 'speed_' + port(b) + ', (' + v + ') * 1000)\n';
  return m + '.run_angle(speed_' + port(b) + ', ' + s + (u === 'degrees' ? '(' + v + ')' : toDeg(v, u)) + ')\n'; };
G.forBlock['motor_go_to'] = (b) => { const m = motor(b);
  return m + '.run_target(speed_' + port(b) + ', ' + toDeg(val(b,'POS'), fld(b,'UNIT')) + ')\n'; };
G.forBlock['motor_start'] = (b) => { const m = motor(b);
  return m + '.run(' + sgn(fld(b,'DIR')) + 'speed_' + port(b) + ')\n'; };
G.forBlock['motor_stop'] = (b) => motor(b) + ({BRAKE:'.brake()', HOLD:'.hold()'}[fld(b,'STOP')] || '.stop()') + '\n';
G.forBlock['motor_set_speed'] = (b) => { motor(b);
  return 'speed_' + port(b) + ' = (' + val(b,'SPD') + ') * 10\n'; };
G.forBlock['motor_position'] = (b) => fromDeg(motor(b) + '.angle()', fld(b,'UNIT'));
G.forBlock['motor_speed'] = (b) => { const e = motor(b) + '.speed()', u = fld(b,'UNIT');
  return u === '%' ? [e + ' / 10', 5] : u === 'rpm' ? [e + ' / 6', 5] : [e, ATOM]; };
G.forBlock['motor_dc'] = (b) => motor(b) + '.dc(' + val(b,'POW') + ')\n';
G.forBlock['motor_run_time'] = (b) => motor(b) + '.run_time((' + val(b,'SPD') + ') * 10, (' + val(b,'SEC') + ') * 1000)\n';
G.forBlock['motor_hold'] = (b) => motor(b) + '.hold()\n';
G.forBlock['motor_reset'] = (b) => motor(b) + '.reset_angle(' + toDeg(val(b,'ANG'), fld(b,'UNIT')) + ')\n';
G.forBlock['motor_run_stalled'] = (b) => { const m = motor(b); return m + '.run_until_stalled(speed_' + port(b) + ')\n'; };
G.forBlock['motor_stalled'] = (b) => [motor(b) + '.stalled()', ATOM];
G.forBlock['motor_load'] = (b) => [motor(b) + '.load()', ATOM];

// Movement
// In a path action (pathactions.js, S.act) Movement blocks drive the path planner's drive base instead
function useDrive() { if (S.act) { S.act.drives = true; S.mmRot = true; return; } S.drive = true; S.motors.add(S.left); S.motors.add(S.right); }
G.forBlock['move_set_motors'] = (b) => { if (S.act) return ''; S.left = port(b,'LEFT'); S.right = port(b,'RIGHT'); return ''; };
G.forBlock['move_set_cm'] = (b) => {
  const k = fld(b,'UNIT') === 'in' ? 2.54 : 1;
  const n = parseFloat(val(b,'CM')); if (!isNaN(n)) { S.cm = n * k; return ''; }
  return 'MM_PER_ROT = (' + val(b,'CM') + ') * ' + (k * 10) + '\n'; };
G.forBlock['move_set_speed'] = (b) => { useDrive();
  return 'drive_speed = (' + val(b,'SPD') + ') * 8\ndrive.settings(straight_speed=drive_speed, turn_rate=drive_speed)\n'; };
G.forBlock['move_use_gyro'] = (b) => { useDrive();
  return 'drive.use_gyro(' + (fld(b,'ON') === 'OFF' ? 'False' : 'True') + ')\n'; };
G.forBlock['move_for'] = (b) => { useDrive();
  const dir = fld(b,'DIR'), u = fld(b,'UNIT'), v = val(b,'VAL');
  const turn = (dir === 'L' || dir === 'R');
  const s = (dir === 'B' || dir === 'L') ? '-' : '';
  if (u === 'seconds') {
    return turn ? 'drive.drive(0, ' + s + 'drive_speed)\nwait((' + v + ') * 1000)\ndrive.stop()\n'
                : 'drive.drive(' + s + 'drive_speed, 0)\nwait((' + v + ') * 1000)\ndrive.stop()\n';
  }
  if (turn) {
    // cm / in: how far each wheel travels while the robot spins in place
    const deg = u === 'cm' || u === 'in' ? '(' + v + ') * ' + distK(u) + ' / ' + TURN_MM
              : u === 'degrees' ? '(' + v + ')' : toDeg(v, u);
    return 'drive.turn(' + s + '(' + deg + '))\n';
  }
  return 'drive.straight(' + s + '(' + toMM(v, u) + '))\n'; };
G.forBlock['move_start'] = (b) => { useDrive();
  const d = fld(b,'DIR'), s = (d === 'B' || d === 'L') ? '-' : '';
  return (d === 'L' || d === 'R') ? 'drive.drive(0, ' + s + 'drive_speed)\n' : 'drive.drive(' + s + 'drive_speed, 0)\n'; };
G.forBlock['move_steer_start'] = (b) => { useDrive();
  return 'drive.drive(drive_speed, (' + val(b,'STEER') + ') * 2)\n'; };
G.forBlock['move_steer_for'] = (b) => { useDrive();
  const v = val(b,'VAL'), u = fld(b,'UNIT'), t = u === 'seconds' ? '(' + v + ') * 1000'
    : '(' + toMM(v, u) + ') / drive_speed * 1000';
  return 'drive.drive(drive_speed, (' + val(b,'STEER') + ') * 2)\nwait(' + t + ')\ndrive.stop()\n'; };
G.forBlock['move_stop'] = () => { useDrive(); return 'drive.stop()\n'; };

// Light
G.forBlock['light_icon_for'] = (b) =>
  'hub.display.icon(Icon.' + fld(b,'ICON') + ')\nwait((' + val(b,'SEC') + ') * 1000)\nhub.display.off()\n';
G.forBlock['light_icon'] = (b) => 'hub.display.icon(Icon.' + fld(b,'ICON') + ')\n';
G.forBlock['light_write'] = (b) => 'hub.display.text(str(' + val(b,'TEXT', "''") + '))\n';
G.forBlock['light_off'] = () => 'hub.display.off()\n';
G.forBlock['light_brightness'] = (b) => { S.pixel = true; return 'pixel_brightness = ' + val(b,'B') + '\n'; };
G.forBlock['light_pixel'] = (b) => { S.pixel = true;
  return 'hub.display.pixel(int(' + val(b,'Y') + ') - 1, int(' + val(b,'X') + ') - 1, pixel_brightness)\n'; };
G.forBlock['light_number'] = (b) => 'hub.display.number(' + val(b,'N') + ')\n';
G.forBlock['light_orient'] = (b) => 'hub.display.orientation(up=Side.' + fld(b,'SIDE') + ')\n';
G.forBlock['light_hub'] = (b) => 'hub.light.on(Color.' + fld(b,'COLOR') + ')\n';
G.forBlock['light_hub_off'] = () => 'hub.light.off()\n';
G.forBlock['light_blink'] = (b) => 'hub.light.blink(Color.' + fld(b,'COLOR') + ', [' + val(b,'ON') + ', ' + val(b,'OFF') + '])\n';
G.forBlock['light_animate'] = (b) =>
  'hub.light.animate([Color.' + fld(b,'C1') + ', Color.' + fld(b,'C2') + ', Color.' + fld(b,'C3') + '], ' + val(b,'INT') + ')\n';

// Sound
G.forBlock['sound_note'] = (b) => 'hub.speaker.beep(' + fld(b,'NOTE') + ', (' + val(b,'SEC') + ') * 1000)\n';
G.forBlock['sound_beep'] = (b) => 'hub.speaker.beep(' + val(b,'FREQ') + ', (' + val(b,'SEC') + ') * 1000)\n';
G.forBlock['sound_volume'] = (b) => 'hub.speaker.volume(' + val(b,'VOL') + ')\n';
G.forBlock['sound_notes'] = (b) => 'hub.speaker.play_notes(' + G.quote_(fld(b,'NOTES')) + '.split(), ' + val(b,'TEMPO','120') + ')\n';

// Control
G.forBlock['ctl_wait'] = (b) => 'wait((' + val(b,'SEC') + ') * 1000)\n';
G.forBlock['ctl_wait_until'] = (b) => 'while not (' + val(b,'COND','False') + '):\n' + G.INDENT + 'wait(10)\n';
G.forBlock['ctl_stop'] = () => 'raise SystemExit\n';

// Sensors
G.forBlock['sensor_color'] = (b) => [sensor(b,'ColorSensor') + '.color()', ATOM];
G.forBlock['sensor_is_color'] = (b) => [sensor(b,'ColorSensor') + '.color() == Color.' + fld(b,'COLOR'), 8];
G.forBlock['sensor_reflect'] = (b) => [sensor(b,'ColorSensor') + '.reflection()', ATOM];
G.forBlock['sensor_distance'] = (b) => { const e = sensor(b,'UltrasonicSensor') + '.distance()', u = fld(b,'UNIT');
  return u === 'mm' ? [e, ATOM] : [e + (u === 'in' ? ' / 25.4' : ' / 10'), 5]; };
G.forBlock['sensor_force'] = (b) => [sensor(b,'ForceSensor') + '.force()', ATOM];
G.forBlock['sensor_pressed'] = (b) => [sensor(b,'ForceSensor') + '.pressed()', ATOM];
G.forBlock['hub_button'] = (b) => ['(Button.' + fld(b,'BTN') + ' in hub.buttons.pressed())', ATOM];
G.forBlock['hub_angle'] = (b) => { const a = fld(b,'AXIS');
  const e = a === 'YAW' ? 'hub.imu.heading()' : 'hub.imu.tilt()[' + (a === 'PITCH' ? 0 : 1) + ']';
  return fld(b,'UNIT') === 'radians' ? [e + ' / ' + RAD, 5] : [e, ATOM]; };
G.forBlock['sensor_timer'] = () => { S.timer = true; return ['timer.time() / 1000', 5]; };
G.forBlock['sensor_reset_timer'] = () => { S.timer = true; return 'timer.reset()\n'; };
G.forBlock['color_value'] = (b) => ['Color.' + fld(b,'COLOR'), ATOM];

// Pybricks-only
G.forBlock['pb_stop_button'] = (b) => {
  const v = fld(b,'BTN');
  if (v === 'NONE') return 'hub.system.set_stop_button(None)  # hold center 3 s to power off the hub\n';
  if (v === 'COMBO') return 'hub.system.set_stop_button((Button.CENTER, Button.BLUETOOTH))\n';
  return 'hub.system.set_stop_button(Button.' + v + ')\n'; };
G.forBlock['pb_print'] = (b) => 'print(' + val(b,'TEXT', "''") + ')\n';
G.forBlock['pb_wait_ms'] = (b) => 'wait(' + val(b,'MS') + ')\n';
G.forBlock['pb_shutdown'] = () => 'hub.system.shutdown()\n';
G.forBlock['pb_reset_heading'] = (b) => 'hub.imu.reset_heading(' + toDeg(val(b,'ANG'), fld(b,'UNIT')) + ')\n';
G.forBlock['pb_battery'] = () => ['hub.battery.voltage()', ATOM];
G.forBlock['pb_is_up'] = (b) => ['hub.imu.up() == Side.' + fld(b,'SIDE'), 8];
G.forBlock['pb_stationary'] = () => ['hub.imu.stationary()', ATOM];
G.forBlock['pb_accel'] = (b) => ['hub.imu.acceleration(Axis.' + fld(b,'AXIS') + ')', ATOM];
G.forBlock['pb_angvel'] = (b) => ['hub.imu.angular_velocity(Axis.' + fld(b,'AXIS') + ')', ATOM];

// Xbox
G.forBlock['xbox_connect'] = () => { S.xbox = true; S.xboxConnect = true; return 'xbox = XboxController()\n'; };
G.forBlock['xbox_joystick'] = (b) => { S.xbox = true; return ['xbox.joystick_' + fld(b,'SIDE') + '()[' + fld(b,'AXIS') + ']', ATOM]; };
G.forBlock['xbox_trigger'] = (b) => { S.xbox = true; return ['xbox.triggers()[' + fld(b,'SIDE') + ']', ATOM]; };
G.forBlock['xbox_button'] = (b) => { S.xbox = true; return ['(Button.' + fld(b,'BTN') + ' in xbox.buttons.pressed())', ATOM]; };
G.forBlock['xbox_dpad'] = () => { S.xbox = true; return ['xbox.dpad()', ATOM]; };
G.forBlock['xbox_rumble'] = (b) => { S.xbox = true; return 'xbox.rumble(' + val(b,'POW','100') + ', ' + val(b,'MS','200') + ')\n'; };

// Lists
function listName(b, n) {
  const id = b.getFieldValue(n || 'LIST');
  return G.getVariableName ? G.getVariableName(id) : G.nameDB_.getName(id, 'VARIABLE');
}
const idx = (b) => 'int(' + val(b,'IDX','1') + ') - 1';
G.forBlock['list_var'] = (b) => [listName(b), ATOM];
G.forBlock['list_add'] = (b) => listName(b) + '.append(' + val(b,'ITEM',"''") + ')\n';
G.forBlock['list_delete'] = (b) => 'del ' + listName(b) + '[' + idx(b) + ']\n';
G.forBlock['list_delete_all'] = (b) => 'del ' + listName(b) + '[:]\n';
G.forBlock['list_insert'] = (b) => listName(b) + '.insert(' + idx(b) + ', ' + val(b,'ITEM',"''") + ')\n';
G.forBlock['list_replace'] = (b) => listName(b) + '[' + idx(b) + '] = ' + val(b,'ITEM',"''") + '\n';
G.forBlock['list_item'] = (b) => [listName(b) + '[' + idx(b) + ']', ATOM];
G.forBlock['list_length'] = (b) => ['len(' + listName(b) + ')', ATOM];
G.forBlock['list_contains'] = (b) => ['(' + val(b,'ITEM',"''") + ' in ' + listName(b) + ')', ATOM];

G.forBlock['any_value'] = (b) => {
  const t = String(b.getFieldValue('VALUE')).trim();
  if (/^-?\d+(\.\d+)?$/.test(t)) return [t, ATOM];
  if (t === 'True' || t === 'False') return [t, ATOM];
  return [G.quote_(b.getFieldValue('VALUE')), ATOM];
};
G.forBlock['import_program'] = () => '';
G.forBlock['lib_call'] = (b) => {
  const nm = b.libPy_ ? b.libName_ : (G.getProcedureName ? G.getProcedureName(b.libName_) : G.nameDB_.getName(b.libName_, 'PROCEDURE'));
  const args = b.libArgs_.map((a, i) => val(b, 'ARG' + i));
  return nm + '(' + args.join(', ') + ')\n';
};

function fixLists(code, w) {
  w.getAllVariables().filter(v => v.type === 'List').forEach(v => {
    const nm = G.getVariableName ? G.getVariableName(v.getId()) : G.nameDB_.getName(v.getId(), 'VARIABLE');
    code = code.replace(new RegExp('^' + nm + ' = None$', 'gm'), nm + ' = []');
  });
  return code;
}
const mpyFix = (c) => c.replace(/^import random$/gm, 'import urandom as random').replace(/^import math$/gm, 'import umath as math');

// What runs: the stacks under "when program starts", plus the My Block definitions they can call. Stacks left
// loose on the canvas don't run, so they aren't in the code at all (and don't add motors, sensors or modules).
const blockRuns = (b) => /^(program_start|procedures_def)/.test(b.getRootBlock().type);
// G.workspaceToCode, for the top blocks that run only
function mainCode(w) {
  G.init(w);
  const code = [];
  w.getTopBlocks(true).filter(blockRuns).forEach(b => {
    let line = G.blockToCode(b);
    if (Array.isArray(line)) line = line[0];
    if (line) code.push(line);
  });
  return G.finish(code.join('\n')).replace(/^\s+\n/, '').replace(/\n\s+$/, '\n').replace(/[ \t]+\n/g, '\n');
}

// Definitions (procedures + variables) from an imported program, without its main code
function libraryCode(id, seen, warns) {
  if (!id || seen.has(id)) return '';
  seen.add(id);
  const p = Projects.get(id);
  if (p && p.kind === 'py') return '# ---- imported Python program: ' + p.name.replace(/\s+/g, ' ') + ' ----\n' + Projects.stripMain(p.code).trim() + '\n\n';
  if (!p || p.kind !== 'blocks' || !p.workspace) { warns.push('Imported program not found or empty.'); return ''; }
  const w = new Blockly.Workspace();
  let out = '';
  try {
    Blockly.serialization.workspaces.load(p.workspace, w);
    w.getBlocksByType('import_program', false).forEach(b => { out += libraryCode(b.getFieldValue('PROG'), seen, warns); });
    w.getTopBlocks(false).forEach(b => { if (!/^procedures_def/.test(b.type)) b.dispose(false); });
    let code = G.workspaceToCode(w);
    out += mpyFix(fixLists(code, w)).replace(/^\s+/, '') + '\n\n';
  } finally { w.dispose(); }
  return out;
}

// ---------- block log (only for ▶ runs: show code, downloads and the folder get the plain program) ----------
// Every statement block is wrapped: _lg.go(n) before it and _lg.end(n, ...) after it, which prints one short line
// "@@L n t ms level skipped info" (hublog.js reads it). Blocks are numbered top to bottom of the workspace, and
// window.__genLogMap gives each number its text, category and nesting depth, so the hub doesn't send them.
// Motor and drive moves that would wait are started with wait=False and watched, so a stall shows while it happens.
const LOG_CAT = Object.fromEntries(Object.entries(COL).map(([k, v]) => [v.toLowerCase(), k]));
const LOG_WATCH = /^(motor_run_for|motor_go_to|motor_run_time)$/;
const LOG_DRIVE = /^(move_for|move_steer_for|move_start|move_steer_start|move_stop|path_drive)$/;
function blockCat(b) {
  const t = b.type;
  if (/^(ctl_wait|ctl_wait_until|pb_wait_ms|wait_button)$/.test(t)) return 'wait';
  if (t === 'pb_print' || t === 'text_print') return 'print';
  if (/^path_/.test(t)) return 'paths';
  if (/^(procedures_call|lib_call)/.test(t)) return 'myblocks';
  if (/^controls_/.test(t)) return 'control';
  if (/^(variables_|math_change)/.test(t)) return 'variables';
  return LOG_CAT[String(b.getColour()).toLowerCase()] || 'other';
}
// What the block says, with its inputs filled in: "A run clockwise for 1 rotations"
function blockText(b) {
  const out = [];
  b.inputList.forEach(inp => {
    inp.fieldRow.forEach(f => { const t = f.getText && f.getText(); if (t && t.trim()) out.push(t.trim()); });
    const c = inp.connection && inp.connection.type === Blockly.ConnectionType.INPUT_VALUE && inp.connection.targetBlock();
    if (c) out.push(c.toString(40));
  });
  const s = out.join(' ').replace(/\s+/g, ' ').trim();
  return s.length > 90 ? s.slice(0, 88) + '\u2026' : s;
}
const hasStatements = (b) => b.inputList.some(i => i.connection && i.connection.type === Blockly.ConnectionType.NEXT_STATEMENT);
const logInfo = (b, d) => ({t:blockText(b), c:blockCat(b), d, box:hasStatements(b), id:b.id});
function logNumber(ws) {
  const ids = new Map(), map = [null];
  const walk = (b, d) => {
    for (; b; b = b.getNextBlock()) {
      const top = /^(program_start|procedures_def)/.test(b.type);
      if (!top && !b.outputConnection) { ids.set(b.id, map.length); map.push(logInfo(b, d)); }
      b.inputList.forEach(i => { if (i.connection && i.connection.type === Blockly.ConnectionType.NEXT_STATEMENT) walk(i.connection.targetBlock(), d + 1); });
    }
  };
  ws.getTopBlocks(true).filter(blockRuns).forEach(b => walk(b, 0));
  return {ids, map};
}
function logWrap(b, code) {
  let n = S.log.ids.get(b.id);
  if (n === undefined) {   // a block of an imported program
    let d = 0; for (let p = b.getSurroundParent(); p; p = p.getSurroundParent()) d++;
    n = S.log.map.length; S.log.ids.set(b.id, n); S.log.map.push(logInfo(b, d));
  }
  const t = '_t' + n, ty = b.type;
  let pre = t + ' = _lg.go(' + n + ')\n', what = "''", post = '';
  if (/^motor_/.test(ty) && b.getField('PORT')) {
    const P = port(b), m = 'motor_' + P, p = '_p' + n, ms = "(('" + P + "', " + m + '),)';
    pre += p + ' = ' + m + '.angle()\n';
    if (LOG_WATCH.test(ty) && /^[^\n]*\)\n$/.test(code)) code = code.replace(/\)\n$/, ', wait=False)\n') + '_lg.watch(' + m + ', ' + n + ', ' + ms + ')\n';
    what = ty === 'motor_run_stalled' ? "'stopped at %d deg (stalled, as it should)' % " + m + '.angle()'
      : '_lg.mot(' + m + ", '" + P + "', 'moved %d deg, now at %d deg' % (" + m + '.angle() - ' + p + ', ' + m + '.angle()))';
  } else if (LOG_DRIVE.test(ty) && S.drive) {
    const p = '_p' + n, a = '_a' + n, h = '_h' + n;
    const ms = "(('" + S.left + "', motor_" + S.left + "), ('" + S.right + "', motor_" + S.right + '))';
    pre += p + ' = drive.distance()\n' + a + ' = drive.angle()\n' + h + ' = hub.imu.heading()\n';
    if (ty === 'move_for' && /^drive\.(straight|turn)\([^\n]*\)\n$/.test(code)) code = code.replace(/\)\n$/, ', wait=False)\n') + '_lg.watch(drive, ' + n + ', ' + ms + ')\n';
    // Moves: did the gyro turn as much as the wheels say? A difference means a knock or slipping wheels
    if (/^(move_for|move_steer_for|path_drive)$/.test(ty)) post = '_lg.hd(drive.angle() - ' + a + ', hub.imu.heading() - ' + h + ')\n';
    what = "'drove %d mm, turned %d deg, heading %d deg' % (drive.distance() - " + p + ', drive.angle() - ' + a + ', hub.imu.heading())';
  }
  return pre + code + post + '_lg.end(' + n + ', ' + t + ', ' + what + ')\n';
}
const scrubBase = G.scrub_;
G.scrub_ = function (block, code, thisOnly) {
  if (S.log && typeof code === 'string' && code && !block.outputConnection) code = logWrap(block, code);
  return scrubBase.call(this, block, code, thisOnly);
};
// The hub side. Line: "@@L n t ms level skipped codes info". Level g = block starts (printed before it runs, so the
// editor can highlight it as the robot moves), o = done, w = done with an issue, e = error, b = program start.
// Codes: sA = motor A stalled, d = drive base stalled, h12 = gyro turned 12 deg more than the wheels, - = none.
// Lines of a block that repeats quickly are thinned to one per 100 ms (issues always print); the next printed
// line says how many were left out, so a fast loop doesn't flood the Bluetooth link.
const logPy = (n) => [
  '# ---- block log (added for this run only) ----',
  'class _Log:',
  '    def __init__(self, n):',
  '        self.sw = StopWatch()',
  '        self.n = 0',
  '        self.st = 0',
  '        self.bad = []',
  '        self.ho = 0',
  '        self.last = [-1000] * (n + 1)',
  '        self.lastg = [-1000] * (n + 1)',
  '        self.skip = [0] * (n + 1)',
  "        print('@@L 0 0 0 b 0 - battery %d mV' % hub.battery.voltage())",
  '    def go(self, n):',
  '        self.n = n',
  '        t = self.sw.time()',
  '        if t - self.lastg[n] >= 100:',
  "            print('@@L', n, t, 0, 'g', 0, '-', '')",
  '            self.lastg[n] = t',
  '        return self.sw.time()',
  '    def codes(self, st, bad, ho):',
  "        c = ['s' + p for p in bad]",
  '        if st and not bad:',
  "            c.append('d')",
  '        if ho:',
  "            c.append('h%d' % ho)",
  "        return ','.join(c) if c else '-'",
  '    def watch(self, d, n, ms):',
  '        t0 = self.sw.time()',
  '        st = 0',
  '        told = False',
  '        bad = []',
  "        stalled = getattr(d, 'stalled', None)  # older firmware: no stalled() on the drive base",
  '        while not d.done():',
  '            wait(5)',
  '            if stalled and stalled():',
  '                st += 5',
  '                for p, m in ms:',
  '                    if p not in bad and m.stalled():',
  '                        bad.append(p)',
  '                if st >= 300 and not told:',
  '                    told = True',
  '                    t = self.sw.time()',
  "                    print('@@L', n, t, t - t0, 'w', 0, self.codes(st, bad, 0), 'stalled, still trying')",
  '        self.st = st',
  '        self.bad = bad',
  '    def mot(self, m, p, info):',
  '        if not self.st and m.stalled():',
  '            self.st = 1',
  '            self.bad = [p]',
  '        return info',
  '    def hd(self, wheels, gyro):',
  '        off = (gyro - wheels + 180) % 360 - 180',
  '        if abs(off) > 4 + abs(wheels) / 20:',
  '            self.ho = int(off)',
  "    def end(self, n, t0, info=''):",
  '        t = self.sw.time()',
  '        c = self.codes(self.st, self.bad, self.ho)',
  '        if self.st:',
  "            info += ', stalled %.1f s' % (self.st / 1000) if self.st > 1 else ', stalled at the end'",
  '        if self.ho:',
  "            info += ', gyro and wheels differ by %d deg' % self.ho",
  '        self.st = 0',
  '        self.bad = []',
  '        self.ho = 0',
  "        lv = 'o' if c == '-' else 'w'",
  "        if lv == 'o' and t - self.last[n] < 100:",
  '            self.skip[n] += 1',
  '            return',
  "        print('@@L', n, t, t - t0, lv, self.skip[n], c, info)",
  '        self.last[n] = t',
  '        self.skip[n] = 0',
  '    def fail(self, e):',
  "        print('@@L', self.n, self.sw.time(), 0, 'e', 0, '-', repr(e))",
  '_lg = _Log(' + n + ')'
].join('\n');

function generatePybricks(workspace, opts) {
  resetState();
  if (opts && opts.log) S.log = logNumber(workspace);
  const warns = [];
  const seen = new Set();
  let libs = '';
  workspace.getBlocksByType('import_program', false).forEach(b => { libs += libraryCode(b.getFieldValue('PROG'), seen, warns); });
  if (typeof PathActions !== 'undefined') PathActions.build(workspace);   // blocks at path plan points, before the main code
  let body = mainCode(workspace);
  body = mpyFix(fixLists(body, workspace));
  // Logged runs: an error is reported with the block that was running, then raised as before
  if (S.log) body = 'try:\n' + (body.replace(/^\s+/, '').replace(/^(?=.)/gm, '    ') || '    pass\n') +
    '\nexcept Exception as _e:\n    _lg.fail(_e)\n    raise\n';
  window.__genLogMap = S.log ? S.log.map : [];
  window.__genDrivePorts = S.drive ? [S.left, S.right] : [];   // so a stall can be told apart: wheel or attachment
  if (S.plan) planWarnings();
  S.warns.forEach(w => warns.push(w));
  window.__genWarnings = warns;
  window.__genModules = planModules();   // hub modules to send with this program (path.js)
  const h = [];
  h.push('from pybricks.hubs import PrimeHub');
  h.push('from pybricks.pupdevices import Motor, ColorSensor, UltrasonicSensor, ForceSensor');
  h.push('from pybricks.iodevices import XboxController');
  h.push('from pybricks.parameters import Axis, Button, Color, Direction, Icon, Port, Side, Stop');
  h.push('from pybricks.robotics import DriveBase');
  h.push('from pybricks.tools import wait, StopWatch');
  if (S.path) h.push('import umath');
  h.push('', 'hub = PrimeHub()');
  [...S.motors].sort().forEach(p => {
    const rev = (S.drive && p === S.left) ? ', Direction.COUNTERCLOCKWISE' : '';
    h.push('motor_' + p + ' = Motor(Port.' + p + rev + ')' + RobotPorts.comment(p));
    h.push('speed_' + p + ' = 750  # deg/s (75%)');
  });
  Object.keys(S.sensors).sort().forEach(p => h.push('sensor_' + p + ' = ' + S.sensors[p] + '(Port.' + p + ')' + RobotPorts.comment(p)));
  if (S.drive || S.mmRot) h.push('MM_PER_ROT = ' + Number((S.cm * 10).toFixed(2)));
  if (S.drive) {
    h.push('drive = DriveBase(motor_' + S.left + ', motor_' + S.right + ', wheel_diameter=' + (S.cm * 10 / Math.PI).toFixed(1) + ', axle_track=112)');
    h.push('drive_speed = 400  # mm/s');
    h.push('drive.settings(straight_speed=drive_speed, turn_rate=drive_speed)');
    if (S.path) h.push('drive.use_gyro(True)', PATH_PY);
  }
  if (S.plan) h.push(...planHeader());
  if (S.plan && S.pa && S.pa.used) h.push(...PathActions.header());
  if (S.plan && S.log && S.planSteps) h.push(PLAN_STEPS_PY);   // which plan step is running (path.js)
  if (S.xbox && !S.xboxConnect) h.push('xbox = XboxController()  # waits for the controller to connect');
  if (S.pixel) h.push('pixel_brightness = 100');
  if (S.timer) h.push('timer = StopWatch()');
  if (S.mathFns.size) h.push('', ...mathHeader());
  if (S.log) h.push('', logPy(S.log.map.length - 1));
  h.push('', '');
  return h.join('\n') + libs + body.replace(/^\s+/, '');
}

// Generate Python for a saved (not currently open) block program
function generateFromState(state, opts) {
  const w = new Blockly.Workspace();
  try { Blockly.serialization.workspaces.load(state, w); return generatePybricks(w, opts); }
  finally { w.dispose(); }
}
