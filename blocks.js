/* Custom SPIKE-style blocks + Pybricks-only blocks */
const COL = {
  motors:'#0090F5', movement:'#F04FB5', light:'#9966FF', sound:'#C75CD9',
  events:'#FFBF00', control:'#FFAB19', sensors:'#2FC5F2', operators:'#2DB84B',
  variables:'#FF8C1A', lists:'#FF661A', myblocks:'#FF5470', pybricks:'#5B6EE1', xbox:'#3E9B3E'
};
// Port menus show the names from the robot setup (robot.js), with that kind of device first
const portF = (n, kind, rotate) => ({type:'field_dropdown', name:n || 'PORT', options:() => RobotPorts.options(kind || 'motor', rotate)});
const numIn = (n) => ({type:'input_value', name:n, check:'Number'});
const anyIn = (n) => ({type:'input_value', name:n});
const dd = (name, opts) => ({type:'field_dropdown', name, options:opts});

// Menus that leave out what LEGO firmware can't do (Firmware.menu), but still load and keep any saved value
class FieldFwDropdown extends Blockly.FieldDropdown {
  constructor(name, all) {
    const me = {};   // Blockly calls the menu generator without "this"
    super(() => Firmware.menu(name, all, me.f ? me.f.getValue() : null));
    me.f = this; this.all_ = all;
  }
  static fromJson(o) { return new FieldFwDropdown(o.name, o.options); }
  doClassValidation_(v) { return !this.all_ ? super.doClassValidation_(v) : this.all_.some(o => o[1] === v) ? v : null; }
  // the menu depends on the value, so it is rebuilt before the shown text is looked up
  doValueUpdate_(v) { this.value_ = v; this.getOptions(false); super.doValueUpdate_(v); }
}
Blockly.fieldRegistry.register('field_fw_dropdown', FieldFwDropdown);
const ddFw = (name, opts) => ({type:'field_fw_dropdown', name, options:opts});

// Clickable melody field: opens the melody editor instead of a text box
class FieldMelody extends Blockly.FieldTextInput {
  constructor(v) { super(v || ''); }
  static fromJson(o) { return new FieldMelody(o['text']); }
  showEditor_() {
    const blk = this.getSourceBlock();
    let tempo = 120;
    const t = blk && blk.getInputTargetBlock('TEMPO');
    if (t && t.getFieldValue('NUM')) tempo = Number(t.getFieldValue('NUM'));
    Dialogs.melody(this.getValue(), tempo).then((v) => { if (v !== null) this.setValue(v); });
  }
  getDisplayText_() {
    const n = (this.getValue() || '').split(/\s+/).filter(Boolean);
    if (!n.length) return '\u266A (empty)';
    return '\u266A ' + n.slice(0, 4).map((x) => x.split('/')[0]).join(' ') + (n.length > 4 ? ' +' + (n.length - 4) : '');
  }
}
Blockly.fieldRegistry.register('field_melody', FieldMelody);

function iconURI(kind, c) {
  const W = "<circle cx='12' cy='12' r='11.5' fill='white'/>";
  let g = '';
  if (kind === 'motors' || kind === 'movement') {
    g = "<circle cx='12' cy='12' r='2.6' fill='" + c + "'/>" +
        [[12,5],[19,12],[12,19],[5,12]].map(p => "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='2.2' fill='" + c + "'/>").join('');
  } else if (kind === 'light') {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
      g += "<rect x='" + (6 + i * 4.5) + "' y='" + (6 + j * 4.5) + "' width='3' height='3' fill='" + c + "'/>";
  } else if (kind === 'sound') {
    g = "<path d='M6 10h3l4-3v10l-4-3H6z' fill='" + c + "'/><path d='M15.5 9.5q2 2.5 0 5' stroke='" + c + "' fill='none' stroke-width='1.6'/>";
  } else if (kind === 'sensors') {
    g = "<ellipse cx='12' cy='12' rx='7' ry='4.5' fill='none' stroke='" + c + "' stroke-width='1.8'/><circle cx='12' cy='12' r='2.2' fill='" + c + "'/>";
  } else if (kind === 'xbox') {
    g = "<path d='M6 7l12 10M18 7L6 17' stroke='" + c + "' stroke-width='2.4'/>";
  } else if (kind === 'pybricks') {
    g = "<path d='M8 17V7h5a3 3 0 010 6H8' stroke='" + c + "' stroke-width='2.2' fill='none'/>";
  }
  const svg = "<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24'>" + W + g + "</svg>";
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
const ICON_KINDS = ['motors','movement','light','sound','sensors','xbox','pybricks'];

function mk(type, msg, args, key, extra) {
  const colour = COL[key];
  Blockly.Blocks[type] = { init() {
    this.jsonInit(Object.assign({type, message0:msg, args0:args||[], colour, inputsInline:true}, extra));
    if (ICON_KINDS.includes(key) && this.inputList.length)
      this.inputList[0].insertFieldAt(0, new Blockly.FieldImage(iconURI(key, colour), 20, 20, ''));
  } };
}
const stmt = (t, m, a, k) => mk(t, m, a, k, {previousStatement:null, nextStatement:null});
const expr = (t, m, a, k, o) => mk(t, m, a, k, {output:o || null});

const DIRS = [['\u21BB','CW'],['\u21BA','CCW']];
const ARROWS = [['\u2191','F'],['\u2193','B'],['\u2190','L'],['\u2192','R']];
const unitOpts = (...a) => a.map(x => [x, x]);
// The first unit is the default (and what older saved blocks without a unit used)
const UNITS = unitOpts('rotations','degrees','radians','cm','in','seconds');
const ANGLE_UNITS = unitOpts('degrees','rotations','radians','cm','in');
const SPEED_UNITS = unitOpts('deg/s','%','rpm');
const TURN_UNITS = unitOpts('degrees','radians');
const COLORS = [['red','RED'],['orange','ORANGE'],['yellow','YELLOW'],['green','GREEN'],['cyan','CYAN'],
  ['blue','BLUE'],['violet','VIOLET'],['magenta','MAGENTA'],['white','WHITE'],['black','BLACK'],['none','NONE']];
const ICONS = [['happy','HAPPY'],['sad','SAD'],['heart','HEART'],['pause','PAUSE'],['up','UP'],['down','DOWN'],
  ['left','LEFT'],['right','RIGHT'],['true','TRUE'],['false','FALSE'],['full','FULL'],['empty','EMPTY']];
const BUTTONS = [['left','LEFT'],['right','RIGHT'],['center','CENTER'],['bluetooth','BLUETOOTH']];
const NOTES = (() => {
  const nm = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'], out = [];
  for (let o = 2; o <= 7; o++) for (let i = 0; i < 12; i++) {
    const midi = 12 * (o + 1) + i;
    out.push([nm[i] + o, (440 * Math.pow(2, (midi - 69) / 12)).toFixed(2)]);
  }
  return out;
})();
const SIDES = [['top','TOP'],['bottom','BOTTOM'],['front','FRONT'],['back','BACK'],['left','LEFT'],['right','RIGHT']];
const AXES = [['x','X'],['y','Y'],['z','Z']];
const XBTN = [['A','A'],['B','B'],['X','X'],['Y','Y'],['up','UP'],['down','DOWN'],['left','LEFT'],['right','RIGHT'],
  ['LB','LB'],['RB','RB'],['left stick','LJ'],['right stick','RJ']];

// Events
Blockly.Blocks['program_start'] = { init() { this.jsonInit({type:'program_start',
  message0:'when program starts', colour:COL.events, nextStatement:null, hat:'cap'}); } };
stmt('wait_button', 'wait until button %1 pressed', [ddFw('BTN', BUTTONS)], 'events');

// Motors
stmt('motor_run_for', '%1 run %2 for %3 %4', [portF(), dd('DIR',DIRS), numIn('ROT'), dd('UNIT',UNITS)], 'motors');
stmt('motor_go_to', '%1 go %2 to position %3 %4', [portF(), dd('PATH',[['shortest path','SHORT'],['clockwise','CW'],['counterclockwise','CCW']]), numIn('POS'), dd('UNIT',ANGLE_UNITS)], 'motors');
stmt('motor_start', '%1 start motor %2', [portF(), dd('DIR',DIRS)], 'motors');
stmt('motor_stop', '%1 stop motor and %2', [portF(), dd('STOP',[['coast','COAST'],['brake','BRAKE'],['hold','HOLD']])], 'motors');
stmt('motor_set_speed', '%1 set speed to %2 %', [portF(), numIn('SPD')], 'motors');
expr('motor_position', '%1 position in %2', [portF(), dd('UNIT',ANGLE_UNITS)], 'motors', 'Number');
expr('motor_speed', '%1 speed in %2', [portF(), dd('UNIT',SPEED_UNITS)], 'motors', 'Number');
// Motors (Pybricks extras)
stmt('motor_dc', '%1 start motor at power %2 %', [portF(), numIn('POW')], 'motors');
stmt('motor_run_time', '%1 run at %2 % speed for %3 seconds', [portF(), numIn('SPD'), numIn('SEC')], 'motors');
stmt('motor_hold', '%1 hold position', [portF()], 'motors');
stmt('motor_reset', '%1 reset angle to %2 %3', [portF(), numIn('ANG'), dd('UNIT',ANGLE_UNITS)], 'motors');
stmt('motor_run_stalled', '%1 run until stalled', [portF()], 'motors');
expr('motor_stalled', '%1 stalled?', [portF()], 'motors', 'Boolean');
expr('motor_load', '%1 load %', [portF()], 'motors', 'Number');

// Movement
stmt('move_for', 'move %1 for %2 %3', [dd('DIR',ARROWS), numIn('VAL'), dd('UNIT',UNITS)], 'movement');
stmt('move_start', 'start moving %1', [dd('DIR',ARROWS)], 'movement');
stmt('move_steer_for', 'move steering %1 for %2 %3', [numIn('STEER'), numIn('VAL'), dd('UNIT',UNITS)], 'movement');
stmt('move_steer_start', 'start moving steering %1', [numIn('STEER')], 'movement');
stmt('move_stop', 'stop moving', [], 'movement');
stmt('move_set_speed', 'set movement speed to %1 %', [numIn('SPD')], 'movement');
stmt('move_use_gyro', 'use gyro for movement %1', [dd('ON',[['on','ON'],['off','OFF']])], 'movement');
stmt('move_set_motors', 'set movement motors to %1 + %2', [portF('LEFT'), portF('RIGHT', 'motor', 1)], 'movement');
stmt('move_set_cm', 'set 1 motor rotation to %1 %2', [numIn('CM'), dd('UNIT',unitOpts('cm','in'))], 'movement');

// Light
stmt('light_icon_for', 'turn on %1 for %2 seconds', [dd('ICON',ICONS), numIn('SEC')], 'light');
stmt('light_icon', 'turn on %1', [dd('ICON',ICONS)], 'light');
stmt('light_write', 'write %1', [anyIn('TEXT')], 'light');
stmt('light_off', 'turn off pixels', [], 'light');
stmt('light_brightness', 'set pixel brightness to %1 %', [numIn('B')], 'light');
stmt('light_pixel', 'set pixel at x %1 y %2 on', [numIn('X'), numIn('Y')], 'light');
stmt('light_number', 'show number %1', [numIn('N')], 'light');
stmt('light_orient', 'set display top to %1', [dd('SIDE',SIDES.slice(0,1).concat([['right','RIGHT'],['bottom','BOTTOM'],['left','LEFT']]))], 'light');
stmt('light_hub', 'set hub light to %1', [dd('COLOR',COLORS)], 'light');
stmt('light_hub_off', 'turn off hub light', [], 'light');
stmt('light_blink', 'blink hub light %1 on %2 ms off %3 ms', [dd('COLOR',COLORS), numIn('ON'), numIn('OFF')], 'light');
stmt('light_animate', 'animate hub light %1 %2 %3 every %4 ms', [dd('C1',COLORS), dd('C2',COLORS), dd('C3',COLORS), numIn('INT')], 'light');

// Sound
stmt('sound_note', 'play note %1 for %2 seconds', [dd('NOTE',NOTES), numIn('SEC')], 'sound');
stmt('sound_beep', 'play beep %1 Hz for %2 seconds', [numIn('FREQ'), numIn('SEC')], 'sound');
stmt('sound_volume', 'set volume to %1 %', [numIn('VOL')], 'sound');
stmt('sound_notes', 'play melody %1 tempo %2', [{type:'field_melody', name:'NOTES', text:'C4/4 E4/4 G4/2'}, numIn('TEMPO')], 'sound');

// Control
stmt('ctl_wait', 'wait %1 seconds', [numIn('SEC')], 'control');
stmt('ctl_wait_until', 'wait until %1', [{type:'input_value', name:'COND', check:'Boolean'}], 'control');
stmt('ctl_stop', 'stop program', [], 'control');

// Sensors
expr('sensor_color', '%1 color', [portF(null, 'color')], 'sensors', null);
expr('sensor_is_color', '%1 color is %2', [portF(null, 'color'), dd('COLOR',COLORS)], 'sensors', 'Boolean');
expr('sensor_reflect', '%1 reflected light', [portF(null, 'color')], 'sensors', 'Number');
expr('sensor_distance', '%1 distance in %2', [portF(null, 'distance'), dd('UNIT',unitOpts('cm','mm','in'))], 'sensors', 'Number');
expr('sensor_force', '%1 force in N', [portF(null, 'force')], 'sensors', 'Number');
expr('sensor_pressed', '%1 pressed?', [portF(null, 'force')], 'sensors', 'Boolean');
expr('hub_button', '%1 button pressed?', [ddFw('BTN',BUTTONS)], 'sensors', 'Boolean');
expr('hub_angle', '%1 angle in %2', [dd('AXIS',[['pitch','PITCH'],['roll','ROLL'],['yaw','YAW']]), dd('UNIT',TURN_UNITS)], 'sensors', 'Number');
expr('sensor_timer', 'timer', [], 'sensors', 'Number');
stmt('sensor_reset_timer', 'reset timer', [], 'sensors');
expr('color_value', 'color %1', [dd('COLOR',COLORS)], 'sensors', null);

// Pybricks-only hub features
stmt('pb_stop_button', 'set program stop button to %1', [dd('BTN',[
  ['none (disabled)','NONE'],['center','CENTER'],['bluetooth','BLUETOOTH'],['left','LEFT'],['right','RIGHT'],
  ['center + bluetooth','COMBO']])], 'pybricks');
stmt('pb_print', 'print %1', [anyIn('TEXT')], 'pybricks');
stmt('pb_wait_ms', 'wait %1 ms', [numIn('MS')], 'pybricks');
stmt('pb_shutdown', 'shut down hub', [], 'pybricks');
stmt('pb_reset_heading', 'reset heading to %1 %2', [numIn('ANG'), dd('UNIT',TURN_UNITS)], 'pybricks');
expr('pb_battery', 'battery voltage (mV)', [], 'pybricks', 'Number');
expr('pb_is_up', 'hub %1 side is up?', [dd('SIDE',SIDES)], 'pybricks', 'Boolean');
expr('pb_stationary', 'hub is stationary?', [], 'pybricks', 'Boolean');
expr('pb_accel', 'acceleration %1 (mm/s\u00B2)', [dd('AXIS',AXES)], 'pybricks', 'Number');
expr('pb_angvel', 'angular velocity %1 (deg/s)', [dd('AXIS',AXES)], 'pybricks', 'Number');

// Xbox controller
stmt('xbox_connect', 'connect Xbox controller', [], 'xbox');
expr('xbox_joystick', '%1 joystick %2', [dd('SIDE',[['left','left'],['right','right']]), dd('AXIS',[['horizontal','0'],['vertical','1']])], 'xbox', 'Number');
expr('xbox_trigger', '%1 trigger %', [dd('SIDE',[['left','0'],['right','1']])], 'xbox', 'Number');
expr('xbox_button', 'Xbox button %1 pressed?', [dd('BTN',XBTN)], 'xbox', 'Boolean');
expr('xbox_dpad', 'Xbox d-pad direction (0-8)', [], 'xbox', 'Number');
stmt('xbox_rumble', 'rumble Xbox controller at %1 % for %2 ms', [numIn('POW'), numIn('MS')], 'xbox');

// Lists (variables of type "List")
const listF = {type:'field_variable', name:'LIST', variable:'my list', variableTypes:['List'], defaultType:'List'};
expr('list_var', '%1', [listF], 'lists', null);
stmt('list_add', 'add %1 to %2', [anyIn('ITEM'), listF], 'lists');
stmt('list_delete', 'delete item %1 of %2', [numIn('IDX'), listF], 'lists');
stmt('list_delete_all', 'delete all of %1', [listF], 'lists');
stmt('list_insert', 'insert %1 at %2 of %3', [anyIn('ITEM'), numIn('IDX'), listF], 'lists');
stmt('list_replace', 'replace item %1 of %2 with %3', [numIn('IDX'), listF, anyIn('ITEM')], 'lists');
expr('list_item', 'item %1 of %2', [numIn('IDX'), listF], 'lists', null);
expr('list_length', 'length of %1', [listF], 'lists', 'Number');
expr('list_contains', '%1 contains %2', [listF, anyIn('ITEM')], 'lists', 'Boolean');

// Import another program's public blocks / variables / lists
class FieldProgram extends Blockly.FieldTextInput {
  constructor(v) { super(v || ''); }
  static fromJson(o) { return new FieldProgram(o['text']); }
  showEditor_() {
    const others = Projects.list().filter(p => p.id !== Projects.currentId);
    Dialogs.pickProgram(others, this.getValue()).then((id) => { if (id) this.setValue(id); });
  }
  getDisplayText_() {
    const id = this.getValue();
    if (!id) return '\uD83D\uDCC1 choose program';
    const p = Projects.list().find(x => x.id === id);
    return '\uD83D\uDCC1 ' + (p ? p.name : '(missing program)');
  }
}
Blockly.fieldRegistry.register('field_program', FieldProgram);
stmt('import_program', 'import %1', [{type:'field_program', name:'PROG', text:''}], 'myblocks');

// Call to a block that lives in an imported program
Blockly.Blocks['lib_call'] = {
  init() {
    this.setColour(COL.myblocks);
    this.setPreviousStatement(true); this.setNextStatement(true);
    this.setInputsInline(true);
    this.libName_ = 'block'; this.libArgs_ = [];
    this.rebuild_();
  },
  rebuild_() {
    while (this.inputList.length) this.removeInput(this.inputList[0].name);
    this.appendDummyInput('HEAD').appendField(this.libName_);
    this.libArgs_.forEach((a, i) => this.appendValueInput('ARG' + i).appendField(a));
  },
  saveExtraState() { return {name:this.libName_, args:this.libArgs_, py:!!this.libPy_}; },
  loadExtraState(s) { this.libName_ = s.name; this.libArgs_ = s.args || []; this.libPy_ = !!s.py; this.rebuild_(); }
};

// Typed-in value for custom block inputs ("number or text"): a pill you can click and type into
Blockly.Blocks['any_value'] = {
  init() {
    this.jsonInit({type:'any_value', message0:'%1',
      args0:[{type:'field_input', name:'VALUE', text:'0'}],
      output:null, colour:COL.myblocks});
  }
};
