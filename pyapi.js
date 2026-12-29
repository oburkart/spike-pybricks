/* Pybricks API for the Python editor's suggestions (pyassist.js): modules, what they export, and each class's
   attributes and methods, with the call form and first sentence of the official documentation.
   Regenerate from the official API: node tools/build-pyapi.mjs <pybricks-api clone>. The script also fills in
   since / until (the first and last Pybricks release with each name) by reading the API at each release tag.
   This copy was made by hand from pybricks-api (master, December 2026) and has no since / until yet. */
const PY_API = {
  source:'hand-made from pybricks-api master (December 2026)',
  modules:{
    'pybricks.hubs':{
      PrimeHub:{kind:'class', type:'PrimeHub', sig:'PrimeHub(top_side=Axis.Z, front_side=Axis.X)', doc:'LEGO® SPIKE Prime Hub.'}
    },
    'pybricks.pupdevices':{
      Motor:{kind:'class', type:'Motor', sig:'Motor(port, positive_direction=Direction.CLOCKWISE, gears=None, reset_angle=True, profile=None)', doc:'LEGO® Powered Up motor with rotation sensors.'},
      DCMotor:{kind:'class', type:'DCMotor', sig:'DCMotor(port, positive_direction=Direction.CLOCKWISE)', doc:'LEGO® Powered Up motor without rotation sensors.'},
      ColorSensor:{kind:'class', type:'ColorSensor', sig:'ColorSensor(port)', doc:'LEGO® SPIKE Color Sensor.'},
      UltrasonicSensor:{kind:'class', type:'UltrasonicSensor', sig:'UltrasonicSensor(port)', doc:'LEGO® SPIKE Ultrasonic Sensor.'},
      ForceSensor:{kind:'class', type:'ForceSensor', sig:'ForceSensor(port)', doc:'LEGO® SPIKE Force Sensor.'}
    },
    'pybricks.parameters':{
      Axis:{kind:'enum', type:'Axis', doc:'Unit axes of a coordinate system.'},
      Button:{kind:'enum', type:'Button', doc:'Buttons on a hub or remote.'},
      Color:{kind:'enum', type:'Color', doc:'Light or surface color.'},
      Direction:{kind:'enum', type:'Direction', doc:'Rotational direction for positive speed or angle values.'},
      Icon:{kind:'enum', type:'Icon', doc:'Icons to display on a light matrix.'},
      Port:{kind:'enum', type:'Port', doc:'Port on the programmable brick or hub.'},
      Side:{kind:'enum', type:'Side', doc:'Side of a hub or a sensor.'},
      Stop:{kind:'enum', type:'Stop', doc:'Action after the motor stops or reaches its target.'}
    },
    'pybricks.robotics':{
      DriveBase:{kind:'class', type:'DriveBase', sig:'DriveBase(left_motor, right_motor, wheel_diameter, axle_track)', doc:'A robotic vehicle with two powered wheels and an optional support wheel or caster.'},
      Car:{kind:'class', type:'Car', sig:'Car(steer_motor, drive_motors, torque_limit=100)', doc:'A vehicle with one steering motor, and one or more motors for driving.'}
    },
    'pybricks.tools':{
      wait:{kind:'func', sig:'wait(time)', doc:'Pauses the user program for a specified amount of time (in ms).'},
      StopWatch:{kind:'class', type:'StopWatch', sig:'StopWatch()', doc:'A stopwatch to measure time intervals.'},
      hub_menu:{kind:'func', sig:'hub_menu(*symbols) -> int | str', doc:'Shows a menu on the hub display and waits for the user to select an item.'},
      read_input_byte:{kind:'func', sig:'read_input_byte(last=False, chr=False) -> int | str | None', doc:'Reads one byte from standard input without blocking and removes it from the input buffer.'},
      multitask:{kind:'func', sig:'multitask(*coroutines, race=False)', doc:'Runs multiple coroutines concurrently.'},
      run_task:{kind:'func', sig:'run_task(coroutine=None)', doc:'Runs a coroutine from start to finish while blocking the rest of the program.'},
      vector:{kind:'func', sig:'vector(x, y) -> Matrix | vector(x, y, z) -> Matrix', doc:'Convenience function to create a Matrix with the shape (2, 1) or (3, 1).'},
      cross:{kind:'func', sig:'cross(a, b) -> Matrix', doc:'Gets the cross product a × b of two vectors.'}
    },
    'pybricks.iodevices':{
      XboxController:{kind:'class', type:'XboxController', sig:'XboxController(joystick_deadzone=10, name=None, timeout=10000, connect=True)', doc:'Use the Microsoft® Xbox® controller as a remote control.'}
    },
    umath:{
      e:{kind:'const', sig:'e = 2.718282', doc:'The mathematical constant e.'},
      pi:{kind:'const', sig:'pi = 3.141593', doc:'The ratio of a circle\'s circumference to its diameter.'},
      sin:{kind:'func', sig:'sin(x) -> float', doc:'Gets the sine of an angle (in radians).'},
      asin:{kind:'func', sig:'asin(x) -> float', doc:'Applies the inverse sine operation.'},
      cos:{kind:'func', sig:'cos(x) -> float', doc:'Gets the cosine of an angle (in radians).'},
      acos:{kind:'func', sig:'acos(x) -> float', doc:'Applies the inverse cosine operation.'},
      tan:{kind:'func', sig:'tan(x) -> float', doc:'Gets the tangent of an angle (in radians).'},
      atan:{kind:'func', sig:'atan(x) -> float', doc:'Applies the inverse tangent operation.'},
      atan2:{kind:'func', sig:'atan2(b, a) -> float', doc:'Applies the inverse tangent operation on b / a, and accounts for the signs of b and a to produce the expected angle.'},
      degrees:{kind:'func', sig:'degrees(x) -> float', doc:'Converts an angle from radians to degrees.'},
      radians:{kind:'func', sig:'radians(x) -> float', doc:'Converts an angle from degrees to radians.'},
      pow:{kind:'func', sig:'pow(x, y) -> float', doc:'Gets x raised to the power of y.'},
      exp:{kind:'func', sig:'exp(x) -> float', doc:'Gets e raised to the power of x.'},
      log:{kind:'func', sig:'log(x) -> float', doc:'Gets the natural logarithm.'},
      sqrt:{kind:'func', sig:'sqrt(x) -> float', doc:'Gets the square root.'},
      ceil:{kind:'func', sig:'ceil(x) -> int', doc:'Rounds up.'},
      floor:{kind:'func', sig:'floor(x) -> int', doc:'Rounds down.'},
      trunc:{kind:'func', sig:'trunc(x) -> int', doc:'Truncates decimals to get the integer part of a value.'},
      fmod:{kind:'func', sig:'fmod(x, y) -> float', doc:'Gets the remainder of x / y.'},
      fabs:{kind:'func', sig:'fabs(x) -> float', doc:'Gets the absolute value.'},
      copysign:{kind:'func', sig:'copysign(x, y) -> float', doc:'Gets x with the sign of y.'},
      isfinite:{kind:'func', sig:'isfinite(x) -> bool', doc:'Checks if a value is finite.'},
      isnan:{kind:'func', sig:'isnan(x) -> bool', doc:'Checks if a value is not-a-number.'}
    },
    urandom:{
      seed:{kind:'func', sig:'seed(value=None)', doc:'Initializes the random number generator.'},
      randrange:{kind:'func', sig:'randrange(stop) -> int | randrange(start, stop) -> int | randrange(start, stop, step) -> int', doc:'Returns a randomly selected element from range(start, stop, step).'},
      randint:{kind:'func', sig:'randint(a, b) -> int', doc:'Gets a random integer N satisfying a ≤ N ≤ b.'},
      getrandbits:{kind:'func', sig:'getrandbits(k) -> int', doc:'Gets a random integer N satisfying 0 ≤ N < 2**k.'},
      choice:{kind:'func', sig:'choice(sequence)', doc:'Gets a random element from a sequence such as a tuple or list.'},
      random:{kind:'func', sig:'random() -> float', doc:'Gets a random value x satisfying 0 ≤ x < 1.'},
      uniform:{kind:'func', sig:'uniform(a, b) -> float', doc:'Gets a random floating point value x satisfying a ≤ x ≤ b.'}
    }
  },
  classes:{
    PrimeHub:{attrs:{battery:'Battery', buttons:'Keypad', charger:'Charger', light:'ColorLight', display:'LightMatrix', speaker:'Speaker', imu:'IMU', system:'System'}, methods:{}},
    DCMotor:{attrs:{}, methods:{
      dc:{sig:'dc(duty)', doc:'Rotates the motor at a given duty cycle (also known as "power").'},
      stop:{sig:'stop()', doc:'Stops the motor and lets it spin freely.'},
      brake:{sig:'brake()', doc:'Passively brakes the motor.'},
      settings:{sig:'settings(max_voltage) | settings() -> tuple[int]', doc:'Configures motor settings.'}}},
    Motor:{base:'DCMotor', attrs:{control:'Control', model:'Model'}, methods:{
      angle:{sig:'angle() -> int: deg', doc:'Gets the rotation angle of the motor.'},
      speed:{sig:'speed(window=100) -> int: deg/s', doc:'Gets the speed of the motor.'},
      stalled:{sig:'stalled() -> bool', doc:'Checks if the motor is currently stalled.'},
      load:{sig:'load() -> int: mNm', doc:'Estimates the load that holds back the motor when it tries to move.'},
      reset_angle:{sig:'reset_angle(angle=None)', doc:'Sets the accumulated rotation angle of the motor to a desired value.'},
      hold:{sig:'hold()', doc:'Stops the motor and actively holds it at its current angle.'},
      run:{sig:'run(speed)', doc:'Runs the motor at a constant speed.'},
      run_time:{sig:'run_time(speed, time, then=Stop.HOLD, wait=True)', doc:'Runs the motor at a constant speed for a given amount of time.'},
      run_angle:{sig:'run_angle(speed, rotation_angle, then=Stop.HOLD, wait=True)', doc:'Runs the motor at a constant speed by a given angle.'},
      run_target:{sig:'run_target(speed, target_angle, then=Stop.HOLD, wait=True)', doc:'Runs the motor at a constant speed towards a given target angle.'},
      run_until_stalled:{sig:'run_until_stalled(speed, then=Stop.COAST, duty_limit=None) -> int: deg', doc:'Runs the motor at a constant speed until it stalls.'},
      done:{sig:'done() -> bool', doc:'Checks if an ongoing command or maneuver is done.'},
      track_target:{sig:'track_target(target_angle)', doc:'Tracks a target angle.'},
      close:{sig:'close()', doc:'Closes the motor object so you can call Motor again to initialize a new object.'}}},
    Control:{attrs:{}, methods:{
      limits:{sig:'limits(speed, acceleration, torque) | limits() -> tuple[int, int, int]', doc:'Configures the maximum speed, acceleration, and torque.'},
      pid:{sig:'pid(kp, ki, kd, integral_deadzone, integral_rate) | pid() -> tuple[int, int, int, int, int]', doc:'Gets or sets the PID values for position and speed control.'},
      target_tolerances:{sig:'target_tolerances(speed, position) | target_tolerances() -> tuple[int, int]', doc:'Gets or sets the tolerances that say when a maneuver is done.'},
      stall_tolerances:{sig:'stall_tolerances(speed, time) | stall_tolerances() -> tuple[int, int]', doc:'Gets or sets stalling tolerances.'}}},
    Model:{attrs:{}, methods:{
      state:{sig:'state() -> tuple[float, float, float, bool]', doc:'Gets the estimated angle, speed, current, and stall state of the motor.'},
      settings:{sig:'settings(values) | settings() -> tuple', doc:'Gets or sets model settings as a tuple of integers.'}}},
    System:{attrs:{}, methods:{
      set_stop_button:{sig:'set_stop_button(button)', doc:'Sets the button or button combination that stops a running script.'},
      shutdown:{sig:'shutdown()', doc:'Stops your program and shuts the hub down.'},
      storage:{sig:'storage(offset, read=) | storage(offset, write=) -> bytes', doc:'Reads or writes binary data to persistent storage.'},
      reset_storage:{sig:'reset_storage()', doc:'Resets all user settings to default values and erases user programs.'},
      info:{sig:'info() -> dict', doc:'Gets information about the hub as a dictionary.'}}},
    Speaker:{attrs:{}, methods:{
      volume:{sig:'volume(volume) | volume() -> int: %', doc:'Gets or sets the speaker volume.'},
      beep:{sig:'beep(frequency=500, duration=100)', doc:'Play a beep/tone.'},
      play_notes:{sig:'play_notes(notes, tempo=120)', doc:'Plays a sequence of musical notes.'}}},
    ColorLight:{attrs:{}, methods:{
      on:{sig:'on(color)', doc:'Turns on the light at the specified color.'},
      off:{sig:'off()', doc:'Turns off the light.'},
      blink:{sig:'blink(color, durations)', doc:'Blinks the light at a given color by turning it on and off for given durations.'},
      animate:{sig:'animate(colors, interval)', doc:'Animates the light with a sequence of colors, shown one by one for the given interval.'}}},
    LightArray3:{attrs:{}, methods:{
      on:{sig:'on(brightness)', doc:'Turns on the lights at the specified brightness.'},
      off:{sig:'off()', doc:'Turns off all the lights.'}}},
    LightArray4:{base:'LightArray3', attrs:{}, methods:{}},
    LightMatrix:{attrs:{}, methods:{
      orientation:{sig:'orientation(up)', doc:'Sets the orientation of the light matrix display.'},
      icon:{sig:'icon(icon)', doc:'Displays an icon, represented by a matrix of brightness values.'},
      animate:{sig:'animate(matrices, interval)', doc:'Displays an animation made using a list of images.'},
      pixel:{sig:'pixel(row, column, brightness=100)', doc:'Turns on one pixel at the specified brightness.'},
      off:{sig:'off()', doc:'Turns off all the pixels.'},
      number:{sig:'number(number)', doc:'Displays a number in the range -99 to 99.'},
      char:{sig:'char(char)', doc:'Displays a character or symbol on the light grid.'},
      text:{sig:'text(text, on=500, off=50)', doc:'Displays a text string, one character at a time.'}}},
    Keypad:{attrs:{}, methods:{
      pressed:{sig:'pressed() -> set[Button]', doc:'Checks which buttons are currently pressed.'}}},
    Battery:{attrs:{}, methods:{
      voltage:{sig:'voltage() -> int: mV', doc:'Gets the voltage of the battery.'},
      current:{sig:'current() -> int: mA', doc:'Gets the current supplied by the battery.'}}},
    Charger:{attrs:{}, methods:{
      connected:{sig:'connected() -> bool', doc:'Checks whether a charger is connected via USB.'},
      status:{sig:'status() -> int', doc:'Gets the status of the battery charger.'},
      current:{sig:'current() -> int: mA', doc:'Gets the charging current.'}}},
    IMU:{attrs:{}, methods:{
      up:{sig:'up(calibrated=True) -> Side', doc:'Checks which side of the hub currently faces upward.'},
      tilt:{sig:'tilt(calibrated=True) -> tuple[int, int]', doc:'Gets the pitch and roll angles.'},
      acceleration:{sig:'acceleration(axis, calibrated=True) -> float: mm/s² | acceleration(calibrated=True) -> vector: mm/s²', doc:'Gets the acceleration of the device along a given axis.'},
      ready:{sig:'ready() -> bool', doc:'Checks if the device is calibrated and ready for use.'},
      stationary:{sig:'stationary() -> bool', doc:'Checks if the device is currently stationary (not moving).'},
      settings:{sig:'settings(...) | settings() -> tuple', doc:'Configures the IMU settings.'},
      heading:{sig:'heading() -> float: deg', doc:'Gets the heading angle of your robot. A positive value means a clockwise turn.'},
      reset_heading:{sig:'reset_heading(angle)', doc:'Resets the accumulated heading angle of the robot.'},
      angular_velocity:{sig:'angular_velocity(axis, calibrated=True) -> float: deg/s | angular_velocity(calibrated=True) -> vector: deg/s', doc:'Gets the angular velocity of the device.'},
      rotation:{sig:'rotation(axis, calibrated=True) -> float: deg', doc:'Gets the rotation of the device along a given axis.'},
      orientation:{sig:'orientation() -> Matrix', doc:'Gets the three-dimensional orientation of the robot.'}}},
    ColorSensor:{attrs:{lights:'LightArray3'}, methods:{
      color:{sig:'color(surface=True) -> Color', doc:'Scans the color of a surface or an external light source.'},
      hsv:{sig:'hsv(surface=True) -> Color', doc:'Scans the color of a surface or an external light source.'},
      ambient:{sig:'ambient() -> int: %', doc:'Measures the ambient light intensity.'},
      reflection:{sig:'reflection() -> int: %', doc:'Measures how much a surface reflects the light emitted by the sensor.'},
      detectable_colors:{sig:'detectable_colors(colors) | detectable_colors() -> Collection[Color]', doc:'Configures which colors the color() method should detect.'}}},
    UltrasonicSensor:{attrs:{lights:'LightArray4'}, methods:{
      distance:{sig:'distance() -> int: mm', doc:'Measures the distance between the sensor and an object using ultrasonic sound waves.'},
      presence:{sig:'presence() -> bool', doc:'Checks for the presence of other ultrasonic sensors by detecting ultrasonic sounds.'}}},
    ForceSensor:{attrs:{}, methods:{
      force:{sig:'force() -> float: N', doc:'Measures the force exerted on the sensor.'},
      distance:{sig:'distance() -> float: mm', doc:'Measures by how much the sensor button has moved.'},
      pressed:{sig:'pressed(force=3) -> bool', doc:'Checks if the sensor button is pressed.'},
      touched:{sig:'touched() -> bool', doc:'Checks if the sensor is touched.'}}},
    DriveBase:{attrs:{distance_control:'Control', heading_control:'Control'}, methods:{
      drive:{sig:'drive(speed, turn_rate)', doc:'Starts driving at the specified speed (mm/s) and turn rate (deg/s).'},
      stop:{sig:'stop()', doc:'Stops the robot by letting the motors spin freely.'},
      brake:{sig:'brake()', doc:'Stops the robot by passively braking the motors.'},
      hold:{sig:'hold()', doc:'Stops the robot and actively holds it in place.'},
      distance:{sig:'distance() -> int: mm', doc:'Gets the estimated driven distance.'},
      angle:{sig:'angle() -> float: deg', doc:'Gets the estimated rotation angle of the drive base.'},
      state:{sig:'state() -> tuple[int, int, int, int]', doc:'Gets the state of the robot.'},
      reset:{sig:'reset(distance=0, angle=0)', doc:'Resets the estimated driven distance and heading angle.'},
      settings:{sig:'settings(straight_speed, straight_acceleration, turn_rate, turn_acceleration) | settings() -> tuple[int, int, int, int]', doc:'Configures the drive base speed and acceleration.'},
      straight:{sig:'straight(distance, then=Stop.HOLD, wait=True)', doc:'Drives straight for a given distance (mm) and then stops.'},
      turn:{sig:'turn(angle, then=Stop.HOLD, wait=True, absolute=False)', doc:'Turns in place by a given angle (deg) and then stops.'},
      arc:{sig:'arc(radius, angle=None, distance=None, then=Stop.HOLD, wait=True)', doc:'Drives an arc (a partial circle) with a given radius.'},
      curve:{sig:'curve(radius, angle, then=Stop.HOLD, wait=True)', doc:'Drives an arc along a circle of a given radius. Older Pybricks versions; newer ones use arc().'},
      move_by:{sig:'move_by(dx, dy, then=Stop.HOLD)', doc:'Moves the robot by an amount given as X-and-Y coordinates.'},
      done:{sig:'done() -> bool', doc:'Checks if an ongoing command or maneuver is done.'},
      stalled:{sig:'stalled() -> bool', doc:'Checks if the drive base is currently stalled.'},
      use_gyro:{sig:'use_gyro(use_gyro)', doc:'Choose True to use the gyro sensor for turning and driving straight.'}}},
    Car:{attrs:{}, methods:{
      steer:{sig:'steer(percentage)', doc:'Steers the front wheels by a given amount.'},
      drive_power:{sig:'drive_power(power)', doc:'Drives the car at a given power level.'},
      drive_speed:{sig:'drive_speed(speed)', doc:'Drives the car at a given motor speed.'}}},
    StopWatch:{attrs:{}, methods:{
      time:{sig:'time() -> int: ms', doc:'Gets the current time of the stopwatch.'},
      pause:{sig:'pause()', doc:'Pauses the stopwatch.'},
      resume:{sig:'resume()', doc:'Resumes the stopwatch.'},
      reset:{sig:'reset()', doc:'Resets the stopwatch time to 0.'}}},
    XboxController:{attrs:{buttons:'Keypad'}, methods:{
      connect:{sig:'connect()', doc:'Connects to the Xbox controller.'},
      disconnect:{sig:'disconnect()', doc:'Disconnects the Xbox controller.'},
      name:{sig:'name() -> str', doc:'Gets the Bluetooth name of the connected controller.'},
      state:{sig:'state() -> tuple', doc:'Gets all raw controller input values as a single tuple.'},
      joystick_left:{sig:'joystick_left() -> tuple[int, int]: %', doc:'Gets the left joystick position as percentages between -100% and 100%.'},
      joystick_right:{sig:'joystick_right() -> tuple[int, int]: %', doc:'Gets the right joystick position as percentages between -100% and 100%.'},
      triggers:{sig:'triggers() -> tuple[int, int]: %', doc:'Gets the left and right trigger positions as percentages between 0% and 100%.'},
      dpad:{sig:'dpad() -> int', doc:'Gets the direction-pad value.'},
      profile:{sig:'profile() -> int', doc:'Gets the current profile of the controller.'},
      rumble:{sig:'rumble(power=100, duration=200, count=1, delay=100)', doc:'Makes the builtin actuators rumble, creating force feedback.'}}},
    Axis:{members:['X', 'Y', 'Z']},
    Button:{members:['LEFT', 'RIGHT', 'CENTER', 'BLUETOOTH', 'UP', 'DOWN', 'A', 'B', 'X', 'Y', 'LB', 'RB', 'LJ', 'RJ', 'GUIDE', 'MENU', 'VIEW', 'UPLOAD',
      'P1', 'P2', 'P3', 'P4', 'LEFT_UP', 'LEFT_DOWN', 'RIGHT_UP', 'RIGHT_DOWN', 'LEFT_PLUS', 'LEFT_MINUS', 'RIGHT_PLUS', 'RIGHT_MINUS', 'BEACON']},
    Color:{members:['NONE', 'BLACK', 'GRAY', 'WHITE', 'RED', 'ORANGE', 'BROWN', 'YELLOW', 'GREEN', 'CYAN', 'BLUE', 'VIOLET', 'MAGENTA']},
    Direction:{members:['CLOCKWISE', 'COUNTERCLOCKWISE']},
    Icon:{members:['HAPPY', 'SAD', 'HEART', 'EMPTY', 'FULL', 'SQUARE', 'CIRCLE', 'PAUSE', 'TRUE', 'FALSE', 'CLOCKWISE', 'COUNTERCLOCKWISE',
      'UP', 'DOWN', 'LEFT', 'RIGHT', 'ARROW_UP', 'ARROW_DOWN', 'ARROW_LEFT', 'ARROW_RIGHT', 'ARROW_RIGHT_UP', 'ARROW_RIGHT_DOWN', 'ARROW_LEFT_UP', 'ARROW_LEFT_DOWN',
      'TRIANGLE_UP', 'TRIANGLE_DOWN', 'TRIANGLE_LEFT', 'TRIANGLE_RIGHT', 'EYE_LEFT', 'EYE_RIGHT', 'EYE_LEFT_BLINK', 'EYE_RIGHT_BLINK',
      'EYE_LEFT_BROW', 'EYE_RIGHT_BROW', 'EYE_LEFT_BROW_UP', 'EYE_RIGHT_BROW_UP']},
    Port:{members:['A', 'B', 'C', 'D', 'E', 'F']},
    Side:{members:['TOP', 'BOTTOM', 'FRONT', 'BACK', 'LEFT', 'RIGHT']},
    Stop:{members:['COAST', 'COAST_SMART', 'BRAKE', 'HOLD', 'NONE']}
  }
};
