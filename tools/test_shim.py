# Unit tests for spike_compat.py (the LEGO firmware shim) in CPython, with fake Hub OS modules.
# Run from spike-pybricks/:  python tools/test_shim.py
import os
import sys
import time as real_time
import types
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))


class Clock:
    now = 0
    sim = None


def mod(name, **attrs):
    m = types.ModuleType(name)
    for k, v in attrs.items():
        setattr(m, k, v)
    sys.modules[name] = m
    return m


calls = []      # (module, function, args, kwargs) of every fake call that changes something
state = {'pos': {}, 'vel': {}, 'abs': {}, 'ids': {}, 'yaw': 0, 'buttons': set(), 'color': {}, 'dist': {}, 'force': {}}


def rec(m, f):
    def call(*a, **k):
        calls.append((m, f, a, k))
        return 'awaitable'
    return call


def sleep_ms(ms):
    Clock.now += ms
    if Clock.sim:
        Clock.sim(ms)


# A robot on ports A (left, counter-clockwise) and B: the wheels follow the last motor.run speed, and the hub
# turns by slip x what the wheels say, plus drift deg/s (clockwise). 56 mm wheels on a 112 mm axle.
class Sim:
    def __init__(self, slip=1.0, drift=0.0):
        self.slip, self.drift, self.seen, self.v = slip, drift, 0, {0: 0, 1: 0}

    def __call__(self, ms):
        if self.seen > len(calls):
            self.seen = 0
        for c in calls[self.seen:]:
            if c[0] == 'motor' and c[1] in ('run', 'stop'):
                self.v[c[2][0]] = c[2][1] if c[1] == 'run' else 0
        self.seen = len(calls)
        dt = ms / 1000
        for p in (0, 1):
            state['pos'][p] = state['pos'].get(p, 0) + self.v[p] * dt
            state['vel'][p] = self.v[p]
        cw = (-self.v[0] - self.v[1]) * dt / 2 * 0.5 * self.slip + self.drift * dt
        state['yaw'] -= cw * 10


mod('time', ticks_ms=lambda: Clock.now, ticks_diff=lambda a, b: a - b, ticks_add=lambda a, b: a + b, sleep_ms=sleep_ms)
port = types.SimpleNamespace(A=0, B=1, C=2, D=3, E=4, F=5)
button = types.SimpleNamespace(LEFT=1, RIGHT=2, pressed=lambda b: 50 if b in state['buttons'] else 0)
light = types.SimpleNamespace(POWER=0, color=rec('light', 'color'))
light_matrix = types.SimpleNamespace(show=rec('light_matrix', 'show'), clear=rec('light_matrix', 'clear'),
                                     set_pixel=rec('light_matrix', 'set_pixel'), write=rec('light_matrix', 'write'),
                                     set_orientation=rec('light_matrix', 'set_orientation'))
sound = types.SimpleNamespace(beep=rec('sound', 'beep'), volume=rec('sound', 'volume'))


def reset_yaw(a):
    state['yaw'] = a


motion_sensor = types.SimpleNamespace(TOP=0, FRONT=1, RIGHT=2, BOTTOM=3, BACK=4, LEFT=5, reset_yaw=reset_yaw,
                                      tilt_angles=lambda: (state['yaw'], 123, -45), up_face=lambda: 3,
                                      acceleration=lambda: (0, 0, 1000), angular_velocity=lambda: (0, 0, 900),
                                      stable=lambda: True)
mod('hub', port=port, button=button, light=light, light_matrix=light_matrix, sound=sound, motion_sensor=motion_sensor,
    battery_voltage=lambda: 8000, battery_current=lambda: 100, power_off=rec('hub', 'power_off'))


def reset_rel(p, v):
    state['pos'][p] = v


mod('motor', COAST=0, BRAKE=1, HOLD=2, CONTINUE=3, SMART_COAST=4, SMART_BRAKE=5,
    run=rec('motor', 'run'), stop=rec('motor', 'stop'), run_for_degrees=rec('motor', 'run_for_degrees'),
    run_for_time=rec('motor', 'run_for_time'), run_to_relative_position=rec('motor', 'run_to_relative_position'),
    set_duty_cycle=rec('motor', 'set_duty_cycle'), reset_relative_position=reset_rel,
    relative_position=lambda p: state['pos'].get(p, 0), absolute_position=lambda p: state['abs'].get(p, 0),
    velocity=lambda p: state['vel'].get(p, 0))
mod('runloop', run=rec('runloop', 'run'))
mod('color_sensor', color=lambda p: state['color'].get(p, -1), reflection=lambda p: 42)
mod('distance_sensor', distance=lambda p: state['dist'].get(p, -1))
mod('force_sensor', force=lambda p: state['force'].get(p, 0), pressed=lambda p: state['force'].get(p, 0) > 0)


def dev_id(p):
    if p not in state['ids']:
        raise OSError('nothing on the port')
    return state['ids'][p]


mod('device', id=dev_id)
mod('orientation', UP=0, RIGHT=1, DOWN=2, LEFT=3)

sys.path.insert(0, os.path.dirname(HERE))
import spike_compat as S   # noqa: E402
sys.modules['time'] = real_time   # the shim keeps the fake clock; the test runner gets the real one back


def last(m, f):
    for c in reversed(calls):
        if c[0] == m and c[1] == f:
            return c
    return None


class ShimTest(unittest.TestCase):
    def setUp(self):
        calls.clear()
        Clock.now = 1000
        state['ids'] = {0: 48, 1: 48, 2: 65, 3: 61, 4: 62, 5: 63}
        state['pos'].clear()
        state['vel'].clear()
        state['abs'].clear()
        S._bg[:] = []
        Clock.sim = None

    # ---- print pacing ----
    def test_print_pieces_and_pacing(self):
        out = []
        S._bprint = lambda s, end='\n': out.append(s)
        S._tb[0], S._tb[1] = 0, None
        t0 = Clock.now
        for _ in range(100):
            S.print('x' * 99)            # 100 lines of 100 bytes = 10 KB at once
        self.assertTrue(all(len(p) <= 200 for p in out))
        self.assertEqual(''.join(out), ('x' * 99 + '\n') * 100)
        took = Clock.now - t0             # the first 4 KB go at once, the other 6 KB at 6 bytes/ms
        self.assertTrue(900 <= took <= 1100, took)
        out.clear()
        S.print('y' * 450)
        self.assertEqual([len(p) for p in out], [200, 200, 51])
        S.print('a', 1, sep='-', end='!')
        self.assertEqual(out[-1], 'a-1!')

    # ---- motors ----
    def test_motor_direction_and_units(self):
        m = S.Motor(S.Port.A, S.Direction.COUNTERCLOCKWISE)
        m.run_angle(500, 90)
        self.assertEqual(last('motor', 'run_for_degrees')[2], (0, -90, 500))
        self.assertTrue(last('runloop', 'run'))            # wait=True blocks through runloop.run
        m.run_angle(-500, 90)
        self.assertEqual(last('motor', 'run_for_degrees')[2], (0, 90, 500))
        m.run_target(300, 45)
        self.assertEqual(last('motor', 'run_to_relative_position')[2], (0, -45, 300))
        m.run_time(200, 1500.0)
        self.assertEqual(last('motor', 'run_for_time')[2], (0, 1500, -200))
        m.run(100)
        self.assertEqual(last('motor', 'run')[2], (0, -100))
        m.dc(50)
        self.assertEqual(last('motor', 'set_duty_cycle')[2], (0, -5000))
        state['pos'][0] = -360
        self.assertEqual(m.angle(), 360)
        m.reset_angle(10)
        self.assertEqual(state['pos'][0], -10)
        m.brake()
        self.assertEqual(last('motor', 'stop')[3], {'stop': 1})
        m.hold()
        self.assertEqual(last('motor', 'stop')[3], {'stop': 2})

    def test_speed_clamped_by_motor_type(self):
        small = S.Motor(S.Port.C)
        small.run(1000)
        self.assertEqual(last('motor', 'run')[2], (2, 660))
        S.Motor(S.Port.B).run(-2000)
        self.assertEqual(last('motor', 'run')[2], (1, -1110))

    def test_missing_or_wrong_device(self):
        with self.assertRaises(OSError) as e:
            S.Motor(S.Port.D)                # a color sensor
        self.assertEqual(e.exception.args[0], 19)
        del state['ids'][0]
        self.assertRaises(OSError, S.Motor, S.Port.A)
        self.assertRaises(OSError, S.ColorSensor, S.Port.A)

    def test_done_and_stalled(self):
        m = S.Motor(S.Port.A)
        m.run_angle(500, 360, wait=False)
        self.assertIsNone(last('runloop', 'run'))           # not waited for
        state['vel'][0] = 500
        self.assertFalse(m.done())
        state['pos'][0] = 358
        self.assertTrue(m.done())
        # a stall: no movement although 500 deg/s is asked for
        m.run(500)
        state['vel'][0] = 0
        Clock.now += 250
        self.assertFalse(m.stalled())                       # first slow reading
        Clock.now += 120
        self.assertTrue(m.stalled())
        state['vel'][0] = 480
        self.assertFalse(m.stalled())
        # a wait=False move that gave up: done after standing still 0.3 s
        state['pos'][0] = 0
        m.run_angle(500, 360, wait=False)
        state['vel'][0] = 0
        Clock.now += 200
        self.assertFalse(m.done())
        Clock.now += 310
        self.assertTrue(m.done())

    def test_run_until_stalled(self):
        m = S.Motor(S.Port.A)
        state['vel'][0] = 0
        state['pos'][0] = 77
        t0 = Clock.now
        self.assertEqual(m.run_until_stalled(300), 77)
        self.assertTrue(300 <= Clock.now - t0 <= 400)
        self.assertEqual(last('motor', 'stop')[3], {'stop': 0})

    # ---- sensors and colours ----
    def test_sensors(self):
        c = S.ColorSensor(S.Port.D)
        state['color'][3] = 9
        self.assertEqual(c.color(), S.Color.RED)
        self.assertTrue(c.color() == S.Color.RED and c.color() != S.Color.BLUE)
        state['color'][3] = -1
        self.assertEqual(c.color(), S.Color.NONE)
        self.assertEqual(repr(S.Color.NONE), 'Color.NONE')
        self.assertEqual(c.reflection(), 42)
        d = S.UltrasonicSensor(S.Port.E)
        self.assertEqual(d.distance(), 2000)
        state['dist'][4] = 155
        self.assertEqual(d.distance(), 155)
        f = S.ForceSensor(S.Port.F)
        state['force'][5] = 25
        self.assertEqual(f.force(), 2.5)
        self.assertFalse(f.pressed())
        self.assertTrue(f.pressed(2) and f.touched())

    def test_light_colors(self):
        h = S.PrimeHub()
        for col, n in ((S.Color.CYAN, 4), (S.Color.VIOLET, 2), (S.Color.NONE, 0), (S.Color.RED, 9),
                       (S.Color(200, 100, 100), 4), (S.Color(0, 0, 80), 10)):
            h.light.on(col)
            self.assertEqual(last('light', 'color')[2], (0, n), col)

    def test_blink_runs_during_wait(self):
        h = S.PrimeHub()
        h.light.blink(S.Color.GREEN, [200, 100])
        seen = []
        for _ in range(6):
            S.wait(50)
            seen.append(last('light', 'color')[2][1])
        self.assertEqual(seen, [6, 6, 6, 0, 0, 6])
        h.light.on(S.Color.BLUE)
        self.assertEqual(S._bg, [])

    # ---- hub ----
    def test_heading_sign_and_unwrap(self):
        h = S.PrimeHub()
        h.imu.reset_heading(0)
        state['yaw'] = 900                         # LEGO: 90 deg counter-clockwise
        self.assertEqual(h.imu.heading(), -90)
        state['yaw'] = 1700
        h.imu.heading()
        state['yaw'] = -1700                       # wrapped past 180
        self.assertEqual(h.imu.heading(), -190)
        h.imu.reset_heading(30)
        self.assertEqual(h.imu.heading(), 30)
        self.assertEqual(h.imu.tilt(), (12, -4))
        self.assertEqual(h.imu.up(), S.Side.BOTTOM)
        self.assertAlmostEqual(h.imu.acceleration(S.Axis.Z), 9806.65)
        self.assertEqual(h.imu.angular_velocity(S.Axis.Z), 90)

    def test_buttons(self):
        h = S.PrimeHub()
        state['buttons'] = {1}
        self.assertEqual(h.buttons.pressed(), {S.Button.LEFT})
        self.assertNotIn(S.Button.CENTER, h.buttons.pressed())
        state['buttons'] = set()

    def test_notes(self):
        f, ms, gap = S._note('C4/4', 120)
        self.assertAlmostEqual(f, 261.63, 2)
        self.assertEqual((ms, gap), (500, 62))
        f, ms, gap = S._note('A4/8.', 120)
        self.assertAlmostEqual(f, 440)
        self.assertEqual(ms, 375)
        self.assertEqual(S._note('R/4', 60), (0, 1000, 0))
        f, ms, gap = S._note('C#4/4_', 120)
        self.assertAlmostEqual(f, 277.18, 2)
        self.assertEqual(gap, 0)
        f, _, _ = S._note('Eb5/2', 120)
        self.assertAlmostEqual(f, 622.25, 2)
        h = S.PrimeHub()
        h.speaker.play_notes('C4/4 R/4'.split(), 120)
        self.assertEqual(last('sound', 'beep')[2], (261, 438, 100))

    def test_display(self):
        h = S.PrimeHub()
        h.display.number(7)                        # the same picture the hub shows for slot 7
        rows = '.###. ...#. ..#.. .#... .#...'.split()
        self.assertEqual(last('light_matrix', 'show')[2][0], [100 if ch == '#' else 0 for ch in ''.join(rows)])
        h.display.number(-5)
        px = last('light_matrix', 'show')[2][0]
        self.assertEqual(px[10], 100)
        self.assertEqual(px[1], 0)
        h.display.number(42)
        px = last('light_matrix', 'show')[2][0]
        self.assertEqual([px[0], px[1], px[2]], [100, 0, 0])   # 4: left column only; column 2 stays dark
        h.display.number(123)
        self.assertEqual(last('light_matrix', 'write')[2][0], '123')
        h.display.pixel(1, 3, 50)
        self.assertEqual(last('light_matrix', 'set_pixel')[2], (3, 1, 50))
        h.display.icon(S.Icon.FULL)
        self.assertEqual(last('light_matrix', 'show')[2][0], [100] * 25)
        h.display.orientation(S.Side.BOTTOM)
        self.assertEqual(last('light_matrix', 'set_orientation')[2], (2,))

    def test_stopwatch_and_wait(self):
        sw = S.StopWatch()
        S.wait(250.0)
        self.assertEqual(sw.time(), 250)
        sw.pause()
        S.wait(100)
        self.assertEqual(sw.time(), 250)
        sw.resume()
        S.wait(50)
        self.assertEqual(sw.time(), 300)

    def test_not_on_lego(self):
        self.assertRaises(RuntimeError, S.XboxController)

    # ---- drive base (the generator's setup: left motor counter-clockwise, 56 mm wheels, 112 mm axle) ----
    def base(self, left=None, right=None):
        db = S.DriveBase(S.Motor(S.Port.A, left or S.Direction.COUNTERCLOCKWISE), S.Motor(S.Port.B, right or S.Direction.CLOCKWISE),
                         wheel_diameter=56, axle_track=112)
        db.settings(straight_speed=400, turn_rate=400)
        return db

    def moves(self):
        return [(c[2][0], c[2][1], c[2][2]) for c in calls if c[1] == 'run_to_relative_position']

    def runs(self):
        return [c[2] for c in calls if c[0] == 'motor' and c[1] == 'run']

    def test_drivebase_straight_and_turn(self):
        db = self.base()
        t0 = Clock.now
        db.straight(200)                       # 200 mm = 409 wheel degrees at 400 mm/s = 819 deg/s
        self.assertEqual(self.moves(), [(0, -409, 819), (1, 409, 819)])
        self.assertEqual(last('motor', 'run_to_relative_position')[3], {'stop': 2, 'acceleration': 1000, 'deceleration': 1000})
        self.assertTrue(Clock.now - t0 >= 450)  # the fake wheels never move: done after standing still
        # the next move starts from the last target, not from where the wheels stopped
        state['pos'][0], state['pos'][1] = -405, 405
        calls.clear()
        db.turn(90, wait=False)                 # right turn: left forward, right back, 180 wheel degrees each
        self.assertEqual(self.moves(), [(0, -589, 800), (1, 229, 800)])
        self.assertFalse(db.done())
        state['pos'][0], state['pos'][1] = -587, 231
        self.assertTrue(db.done())
        # after COAST it counts from where the wheels are
        db.straight(-100, then=S.Stop.COAST, wait=False)
        db.stop()
        state['pos'][0], state['pos'][1] = -500, 300
        calls.clear()
        db.straight(100, wait=False)
        self.assertEqual(self.moves(), [(0, -705, 819), (1, 505, 819)])

    def test_drivebase_follows_motor_directions(self):
        db = self.base(S.Direction.CLOCKWISE, S.Direction.COUNTERCLOCKWISE)
        db.straight(200, wait=False)
        self.assertEqual(self.moves(), [(0, 409, 819), (1, -409, 819)])

    def test_drivebase_drive(self):
        db = self.base()
        db.drive(400, 0)
        self.assertEqual(self.runs(), [(0, -819), (1, 819)])
        calls.clear()
        db.drive(0, 90)                         # spin right at 90 deg/s
        self.assertEqual(self.runs(), [(0, -180), (1, -180)])
        calls.clear()
        db.drive(1000, 0)                       # too fast for a medium motor: both wheels capped together
        self.assertEqual(self.runs(), [(0, -1110), (1, 1110)])
        self.assertFalse(db.done())
        db.stop()
        self.assertEqual(last('motor', 'stop')[3], {'stop': 0})
        self.assertTrue(db.done())

    def test_drivebase_arcs(self):
        db = self.base()
        for call, goals in ((lambda: db.arc(150, 180, wait=False), (-1324, 604)),    # forward, circle to the right
                            (lambda: db.arc(-150, 180, wait=False), (-604, 1324)),   # forward, to the left
                            (lambda: db.arc(150, -180, wait=False), (1324, -604)),   # backward along the right circle
                            (lambda: db.curve(150, 180, wait=False), (-1324, 604)),
                            (lambda: db.curve(-150, 180, wait=False), (604, -1324))):
            calls.clear()
            db.stop()
            call()
            m = self.moves()
            self.assertEqual((m[0][1], m[1][1]), goals)
            fast, slow = sorted((m[0][2], m[1][2]), reverse=True)
            self.assertEqual(fast, 1110)        # capped, and the slow wheel slowed by the same factor
            self.assertTrue(500 <= slow <= 510, slow)

    def test_drivebase_distance_angle_stalled(self):
        db = self.base()
        state['pos'][0], state['pos'][1] = -360, 360
        self.assertEqual((db.distance(), db.angle()), (176, 0))
        state['pos'][0], state['pos'][1] = -180, -180
        self.assertEqual((db.distance(), db.angle()), (0, 90))
        db.reset(0, 30)
        self.assertEqual(db.angle(), 30)
        self.assertEqual(db.settings()[0::2], (400, 400))
        db.drive(200, 0)
        state['vel'][0] = state['vel'][1] = 0
        Clock.now += 250
        self.assertFalse(db.stalled())
        Clock.now += 120
        self.assertTrue(db.stalled())
        state['vel'][0], state['vel'][1] = -400, 400
        self.assertFalse(db.stalled())

    # ---- gyro drive base (Phase 7), on the simulated robot ----
    def gyro_base(self, sim):
        S._parts = None
        state['yaw'] = 0
        db = self.base()
        db.use_gyro(True)
        Clock.sim = sim
        return db

    def test_use_gyro_keeps_the_angle(self):
        S._parts = None
        state['yaw'] = 0
        db = self.base()
        state['pos'][0], state['pos'][1] = -180, -180     # the wheels say 90 deg to the right
        db.use_gyro(True)
        self.assertEqual(db.angle(), 90)
        state['yaw'] = -100                                # the gyro turns 10 deg more
        self.assertEqual(db.angle(), 100)
        db.use_gyro(False)
        self.assertEqual(db.angle(), 100)

    def test_gyro_turn_uses_the_heading(self):
        db = self.gyro_base(Sim(slip=0.9))                 # by the wheels alone it would turn 81 deg
        db.turn(90)
        self.assertLessEqual(abs(S._hub_parts()[4].heading() - 90), 1)
        self.assertLessEqual(abs(db.angle() - 90), 1)
        self.assertNotIn(db, S._bg)
        db.turn(-90)                                       # counts from the last target, so back to 0
        self.assertLessEqual(abs(db.angle()), 1)

    def test_gyro_straight_holds_the_heading(self):
        db = self.gyro_base(Sim(drift=5))                  # the robot pulls 5 deg/s to the right
        t0 = Clock.now
        db.straight(300)
        self.assertLessEqual(abs(db.distance() - 300), 3)
        self.assertLessEqual(abs(db.angle()), 1)
        self.assertLess(Clock.now - t0, 2500)
        self.assertEqual(last('motor', 'stop')[3], {'stop': 2})

    def test_gyro_drive_holds_and_follows_the_heading(self):
        db = self.gyro_base(Sim(drift=5))
        db.drive(200, 0)
        S.wait(2000)
        self.assertLessEqual(abs(db.angle()), 1)
        self.assertTrue(340 <= db.distance() <= 380, db.distance())   # ramps up at the straight acceleration
        db.drive(200, 45)
        S.wait(1000)
        self.assertTrue(40 <= db.angle() <= 46, db.angle())
        self.assertFalse(db.done())
        db.stop()
        self.assertTrue(db.done())
        self.assertNotIn(db, S._bg)

    def test_motor_wait_keeps_a_gyro_drive_going(self):
        db = self.gyro_base(Sim(drift=5))
        arm = S.Motor(S.Port.C)
        db.drive(200, 0)
        arm.run_time(500, 1000)                            # blocks for 1 s, while the drive base keeps steering
        self.assertIsNone(last('runloop', 'run'))
        self.assertLessEqual(abs(db.angle()), 1)
        db.stop()


if __name__ == '__main__':
    unittest.main()
