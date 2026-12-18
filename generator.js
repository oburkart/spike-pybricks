/* Blocks -> Pybricks (SPIKE Prime hub) */
const G = Blockly.Python;
G.addReservedWords('hub,wait,drive,timer,xbox,Port,Motor,Color,Icon,Button,Stop,Side,Axis,Direction,DriveBase,StopWatch,ColorSensor,UltrasonicSensor,ForceSensor,XboxController,PrimeHub,pixel_brightness,drive_speed,MM_PER_ROT,umath,pose,path_start,drive_to,robot,sonic,Robot,Path,StallError,PATHS,SEQUENCE,gc,sin,cos,tan,atan2,sqrt,pi,radians,degrees,ceil');

let S;
function resetState() {
  S = {motors:new Set(), sensors:{}, drive:false, left:'A', right:'B', cm:17.5,
       timer:false, pixel:false, xbox:false, xboxConnect:false, path:false, plan:null, warns:[], mathFns:new Set()};
}
resetState();

const NONE = 99, ATOM = 0;
const val = (b, n, d) => G.valueToCode(b, n, NONE) || (d === undefined ? '0' : d);
const port = (b, n) => b.getFieldValue(n || 'PORT');
function motor(b, n) { const p = port(b, n); S.motors.add(p); return 'motor_' + p; }
function sensor(b, kind) { const p = port(b); S.sensors[p] = kind; return 'sensor_' + p; }
const sgn = (dir) => (dir === 'CCW' || dir === 'B' || dir === 'L') ? '-' : '';
const fld = (b, n) => b.getFieldValue(n);

G.forBlock['program_start'] = () => '';
G.forBlock['wait_button'] = (b) =>
  'while Button.' + fld(b,'BTN') + ' not in hub.buttons.pressed():\n' + G.INDENT + 'wait(10)\n';

// Motors
G.forBlock['motor_run_for'] = (b) => { const m = motor(b);
  return m + '.run_angle(speed_' + port(b) + ', ' + sgn(fld(b,'DIR')) + '(' + val(b,'ROT') + ') * 360)\n'; };
G.forBlock['motor_go_to'] = (b) => { const m = motor(b);
  return m + '.run_target(speed_' + port(b) + ', ' + val(b,'POS') + ')\n'; };
G.forBlock['motor_start'] = (b) => { const m = motor(b);
  return m + '.run(' + sgn(fld(b,'DIR')) + 'speed_' + port(b) + ')\n'; };
G.forBlock['motor_stop'] = (b) => motor(b) + '.stop()\n';
G.forBlock['motor_set_speed'] = (b) => { motor(b);
  return 'speed_' + port(b) + ' = (' + val(b,'SPD') + ') * 10\n'; };
G.forBlock['motor_position'] = (b) => [motor(b) + '.angle()', ATOM];
G.forBlock['motor_speed'] = (b) => [motor(b) + '.speed()', ATOM];
G.forBlock['motor_dc'] = (b) => motor(b) + '.dc(' + val(b,'POW') + ')\n';
G.forBlock['motor_run_time'] = (b) => motor(b) + '.run_time((' + val(b,'SPD') + ') * 10, (' + val(b,'SEC') + ') * 1000)\n';
G.forBlock['motor_hold'] = (b) => motor(b) + '.hold()\n';
G.forBlock['motor_reset'] = (b) => motor(b) + '.reset_angle(' + val(b,'ANG') + ')\n';
G.forBlock['motor_run_stalled'] = (b) => { const m = motor(b); return m + '.run_until_stalled(speed_' + port(b) + ')\n'; };
G.forBlock['motor_stalled'] = (b) => [motor(b) + '.stalled()', ATOM];
G.forBlock['motor_load'] = (b) => [motor(b) + '.load()', ATOM];

// Movement
function useDrive() { S.drive = true; S.motors.add(S.left); S.motors.add(S.right); }
G.forBlock['move_set_motors'] = (b) => { S.left = port(b,'LEFT'); S.right = port(b,'RIGHT'); return ''; };
G.forBlock['move_set_cm'] = (b) => {
  const n = parseFloat(val(b,'CM')); if (!isNaN(n)) { S.cm = n; return ''; }
  return 'MM_PER_ROT = (' + val(b,'CM') + ') * 10\n'; };
G.forBlock['move_set_speed'] = (b) => { useDrive();
  return 'drive_speed = (' + val(b,'SPD') + ') * 8\ndrive.settings(straight_speed=drive_speed, turn_rate=drive_speed)\n'; };
G.forBlock['move_for'] = (b) => { useDrive();
  const dir = fld(b,'DIR'), u = fld(b,'UNIT'), v = val(b,'VAL');
  const turn = (dir === 'L' || dir === 'R');
  const s = (dir === 'B' || dir === 'L') ? '-' : '';
  if (u === 'seconds') {
    return turn ? 'drive.drive(0, ' + s + 'drive_speed)\nwait((' + v + ') * 1000)\ndrive.stop()\n'
                : 'drive.drive(' + s + 'drive_speed, 0)\nwait((' + v + ') * 1000)\ndrive.stop()\n';
  }
  if (turn) {
    const deg = u === 'rotations' ? '(' + v + ') * 360' : '(' + v + ')';
    return 'drive.turn(' + s + '(' + deg + '))\n';
  }
  const mm = u === 'rotations' ? '(' + v + ') * MM_PER_ROT'
           : u === 'cm' ? '(' + v + ') * 10'
           : '(' + v + ') / 360 * MM_PER_ROT';
  return 'drive.straight(' + s + '(' + mm + '))\n'; };
G.forBlock['move_start'] = (b) => { useDrive();
  const d = fld(b,'DIR'), s = (d === 'B' || d === 'L') ? '-' : '';
  return (d === 'L' || d === 'R') ? 'drive.drive(0, ' + s + 'drive_speed)\n' : 'drive.drive(' + s + 'drive_speed, 0)\n'; };
G.forBlock['move_steer_start'] = (b) => { useDrive();
  return 'drive.drive(drive_speed, (' + val(b,'STEER') + ') * 2)\n'; };
G.forBlock['move_steer_for'] = (b) => { useDrive();
  const v = val(b,'VAL'), t = fld(b,'UNIT') === 'seconds' ? '(' + v + ') * 1000'
    : '(' + v + ') * MM_PER_ROT / drive_speed * 1000';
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
G.forBlock['sensor_distance'] = (b) => [sensor(b,'UltrasonicSensor') + '.distance() / 10', 5];
G.forBlock['sensor_force'] = (b) => [sensor(b,'ForceSensor') + '.force()', ATOM];
G.forBlock['sensor_pressed'] = (b) => [sensor(b,'ForceSensor') + '.pressed()', ATOM];
G.forBlock['hub_button'] = (b) => ['(Button.' + fld(b,'BTN') + ' in hub.buttons.pressed())', ATOM];
G.forBlock['hub_angle'] = (b) => { const a = fld(b,'AXIS');
  return [a === 'YAW' ? 'hub.imu.heading()' : 'hub.imu.tilt()[' + (a === 'PITCH' ? 0 : 1) + ']', ATOM]; };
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
G.forBlock['pb_reset_heading'] = (b) => 'hub.imu.reset_heading(' + val(b,'ANG') + ')\n';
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

function generatePybricks(workspace) {
  resetState();
  const warns = [];
  const seen = new Set();
  let libs = '';
  workspace.getBlocksByType('import_program', false).forEach(b => { libs += libraryCode(b.getFieldValue('PROG'), seen, warns); });
  let body = G.workspaceToCode(workspace);
  body = mpyFix(fixLists(body, workspace));
  if (S.plan) planWarnings();
  S.warns.forEach(w => warns.push(w));
  window.__genWarnings = warns;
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
    h.push('motor_' + p + ' = Motor(Port.' + p + rev + ')');
    h.push('speed_' + p + ' = 750  # deg/s (75%)');
  });
  Object.keys(S.sensors).sort().forEach(p => h.push('sensor_' + p + ' = ' + S.sensors[p] + '(Port.' + p + ')'));
  if (S.drive) {
    h.push('MM_PER_ROT = ' + (S.cm * 10));
    h.push('drive = DriveBase(motor_' + S.left + ', motor_' + S.right + ', wheel_diameter=' + (S.cm * 10 / Math.PI).toFixed(1) + ', axle_track=112)');
    h.push('drive_speed = 400  # mm/s');
    h.push('drive.settings(straight_speed=drive_speed, turn_rate=drive_speed)');
    if (S.path) h.push('drive.use_gyro(True)', PATH_PY);
  }
  if (S.plan) h.push(...planHeader());
  if (S.xbox && !S.xboxConnect) h.push('xbox = XboxController()  # waits for the controller to connect');
  if (S.pixel) h.push('pixel_brightness = 100');
  if (S.timer) h.push('timer = StopWatch()');
  if (S.mathFns.size) h.push('', ...mathHeader());
  h.push('', '');
  return h.join('\n') + libs + body.replace(/^\s+/, '');
}

// Generate Python for a saved (not currently open) block program
function generateFromState(state) {
  const w = new Blockly.Workspace();
  try { Blockly.serialization.workspaces.load(state, w); return generatePybricks(w); }
  finally { w.dispose(); }
}
