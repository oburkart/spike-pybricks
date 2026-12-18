/* Category + block lists. app.js flattens these into one scrolling flyout. */
const num = (n) => ({shadow:{type:'math_number', fields:{NUM:n}}});
const txt = (t) => ({shadow:{type:'text', fields:{TEXT:t}}});
const blk = (type, inputs, extra) => Object.assign({kind:'block', type}, inputs ? {inputs} : {}, extra || {});

const CATS = [
  {key:'motors', name:'Motors', blocks:[
    blk('motor_run_for',{ROT:num(1)}), blk('motor_go_to',{POS:num(0)}), blk('motor_start'), blk('motor_stop'),
    blk('motor_set_speed',{SPD:num(75)}), blk('motor_position'), blk('motor_speed'),
    blk('motor_dc',{POW:num(50)}), blk('motor_run_time',{SPD:num(75),SEC:num(1)}), blk('motor_hold'),
    blk('motor_reset',{ANG:num(0)}), blk('motor_run_stalled'), blk('motor_stalled'), blk('motor_load')]},
  {key:'movement', name:'Movement', blocks:[
    blk('move_for',{VAL:num(10)}), blk('move_start'),
    blk('move_steer_for',{STEER:num(30),VAL:num(10)}), blk('move_steer_start',{STEER:num(30)}),
    blk('move_stop'), blk('move_set_speed',{SPD:num(50)}), blk('move_set_motors'), blk('move_set_cm',{CM:num(17.5)})]},
  {key:'paths', name:'Paths', blocks:[blk('path_plan')]},
  {key:'light', name:'Light', blocks:[
    blk('light_icon_for',{SEC:num(2)}), blk('light_icon'), blk('light_write',{TEXT:txt('Hello')}),
    blk('light_off'), blk('light_brightness',{B:num(75)}), blk('light_pixel',{X:num(1),Y:num(1)}),
    blk('light_number',{N:num(42)}), blk('light_orient'),
    blk('light_hub'), blk('light_hub_off'), blk('light_blink',{ON:num(500),OFF:num(500)}),
    blk('light_animate',{INT:num(500)})]},
  {key:'sound', name:'Sound', blocks:[
    blk('sound_note',{SEC:num(0.25)},{fields:{NOTE:'261.63'}}), blk('sound_beep',{FREQ:num(440),SEC:num(0.5)}),
    blk('sound_volume',{VOL:num(100)}), blk('sound_notes',{TEMPO:num(120)})]},
  {key:'events', name:'Events', blocks:[blk('program_start'), blk('wait_button')]},
  {key:'control', name:'Control', blocks:[
    blk('ctl_wait',{SEC:num(1)}),
    blk('controls_repeat_ext',{TIMES:num(10)}),
    blk('controls_whileUntil',null,{fields:{MODE:'WHILE'}}),
    blk('controls_whileUntil',null,{fields:{MODE:'UNTIL'}}),
    blk('controls_if'),
    blk('controls_if',null,{extraState:{hasElse:true}}),
    blk('ctl_wait_until'), blk('controls_flow_statements'), blk('ctl_stop')]},
  {key:'sensors', name:'Sensors', blocks:[
    blk('sensor_color'), blk('sensor_is_color'), blk('sensor_reflect'), blk('sensor_distance'),
    blk('sensor_force'), blk('sensor_pressed'), blk('hub_button'), blk('hub_angle'),
    blk('sensor_timer'), blk('sensor_reset_timer'), blk('color_value')]},
  {key:'operators', name:'Operators', blocks:[
    blk('math_arithmetic',{A:num(1),B:num(1)}),
    blk('math_random_int',{FROM:num(1),TO:num(10)}),
    blk('logic_compare',{A:num(0),B:num(0)}),
    blk('logic_operation'), blk('logic_negate'), blk('logic_boolean'),
    blk('math_modulo',{DIVIDEND:num(10),DIVISOR:num(3)}),
    blk('math_round',{NUM:num(3.5)}), blk('math_single',{NUM:num(9)}),
    blk('text_join'), blk('text_length',{VALUE:txt('Hello')}), blk('math_expr')]},
  {key:'variables', name:'Variables', dynamic:'VARIABLE'},
  {key:'myblocks', name:'My Blocks', dynamic:'PROCEDURE'},
  {key:'pybricks', name:'Pybricks', blocks:[
    blk('pb_stop_button'), blk('pb_print',{TEXT:txt('Hello')}), blk('pb_wait_ms',{MS:num(100)}),
    blk('pb_shutdown'), blk('pb_reset_heading',{ANG:num(0)}), blk('pb_battery'), blk('pb_is_up'),
    blk('pb_stationary'), blk('pb_accel'), blk('pb_angvel')]},
  {key:'xbox', name:'Xbox', blocks:[
    blk('xbox_connect'), blk('xbox_joystick'), blk('xbox_trigger'), blk('xbox_button'),
    blk('xbox_dpad'), blk('xbox_rumble',{POW:num(100),MS:num(200)})]}
];

const EXAMPLE_XBOX = {blocks:{languageVersion:0, blocks:[{
  type:'program_start', x:40, y:100, next:{block:{
  type:'xbox_connect', next:{block:{
  type:'pb_stop_button', fields:{BTN:'BLUETOOTH'}, next:{block:{
  type:'controls_whileUntil', fields:{MODE:'WHILE'},
  inputs:{
    BOOL:{block:{type:'logic_boolean', fields:{BOOL:'TRUE'}}},
    DO:{block:{type:'motor_dc', fields:{PORT:'A'},
      inputs:{POW:{block:{type:'xbox_joystick', fields:{SIDE:'left', AXIS:'1'}}}},
      next:{block:{type:'motor_dc', fields:{PORT:'B'},
        inputs:{POW:{block:{type:'xbox_joystick', fields:{SIDE:'right', AXIS:'1'}}}}}}}}
  }}}}}}}}]}};
