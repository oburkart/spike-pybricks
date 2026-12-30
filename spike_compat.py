# spike_compat: Pybricks names on top of the LEGO SPIKE (Hub OS) API, so the app's Pybricks Python runs on a hub
# with LEGO firmware. spiketarget.js sends this file into the slot next to program.py and rewrites
# "from pybricks.x import ..." to "from spike_compat import ...". Facts it relies on (build plan, progress log,
# Phase 0): LEGO yaw is positive counter-clockwise in decidegrees, awaitables run without await and
# runloop.run() blocks on them, umath/urandom don't exist, the console drops output beyond ~6 KB.
# DriveBase drives by the wheels, or with use_gyro(True) steers by the gyro. tools/test_shim.py tests this file in CPython
# with fake LEGO modules.
import builtins
import time
from math import pi as _PI
import hub as _hub
from hub import port, button, light, light_matrix, sound, motion_sensor
import motor
import runloop
import color_sensor
import distance_sensor
import force_sensor
try:
    import device as _device
except ImportError:
    _device = None
try:
    import orientation as _orientation
except ImportError:
    _orientation = None

ticks_ms = time.ticks_ms
ticks_diff = time.ticks_diff
ticks_add = time.ticks_add
sleep_ms = time.sleep_ms


# ---------- print, paced so the hub's console buffer never overflows ----------
# The hub drains about 9 KB/s and drops what doesn't fit in ~6 KB, so output is held to 6 bytes/ms with bursts
# of up to 4 KB (a token bucket). Long text goes out in pieces of 200, below the hub's per-line limit.
_bprint = builtins.print
_RATE = 6
_BURST = 4000
_tb = [0, None]


def _pace(n):
    now = ticks_ms()
    if _tb[1] is not None:
        _tb[0] = max(0, _tb[0] - ticks_diff(now, _tb[1]) * _RATE)
    _tb[1] = now
    _tb[0] += n
    over = _tb[0] - _BURST
    if over > 0:
        sleep_ms(over // _RATE + 1)


def print(*args, sep=' ', end='\n', file=None):
    if file is not None:
        _bprint(*args, sep=sep, end=end, file=file)
        return
    s = sep.join([str(a) for a in args]) + end
    for i in range(0, len(s), 200):
        p = s[i:i + 200]
        _pace(len(p))
        _bprint(p, end='')


# ---------- background work: blinking light, heading tracking ----------
# There are no threads, so these run whenever the program waits or reads the shim (wait(), heading(), done()).
_bg = []


def _tick():
    if _bg:
        now = ticks_ms()
        for o in tuple(_bg):   # a copy: a finished gyro move takes itself off the list
            o.tick(now)


def _bg_add(o):
    if o not in _bg:
        _bg.append(o)


def _bg_remove(o):
    if o in _bg:
        _bg.remove(o)


def wait(ms):
    ms = int(ms)
    _tick()
    if ms <= 0:
        return
    end = ticks_add(ticks_ms(), ms)
    while True:
        left = ticks_diff(end, ticks_ms())
        if left <= 0:
            break
        sleep_ms(min(left, 10) if _bg else left)
        _tick()


class StopWatch:
    def __init__(self):
        self._t0 = ticks_ms()
        self._p = None

    def time(self):
        return ticks_diff(ticks_ms() if self._p is None else self._p, self._t0)

    def pause(self):
        if self._p is None:
            self._p = ticks_ms()

    def resume(self):
        if self._p is not None:
            self._t0 = ticks_add(self._t0, ticks_diff(ticks_ms(), self._p))
            self._p = None

    def reset(self):
        self._t0 = ticks_ms()
        if self._p is not None:
            self._p = self._t0


# ---------- parameters ----------
class Port:
    A = getattr(port, 'A', 0)
    B = getattr(port, 'B', 1)
    C = getattr(port, 'C', 2)
    D = getattr(port, 'D', 3)
    E = getattr(port, 'E', 4)
    F = getattr(port, 'F', 5)


class Direction:
    CLOCKWISE = 1
    COUNTERCLOCKWISE = -1


class Stop:
    COAST = 'COAST'
    BRAKE = 'BRAKE'
    HOLD = 'HOLD'
    COAST_SMART = 'SMART_COAST'
    BRAKE_SMART = 'SMART_BRAKE'
    NONE = 'CONTINUE'


_STOP_DEF = {'COAST': 0, 'BRAKE': 1, 'HOLD': 2, 'CONTINUE': 3, 'SMART_COAST': 4, 'SMART_BRAKE': 5}


def _stop(then):
    return getattr(motor, then, _STOP_DEF.get(then, 1))


class Button:
    LEFT = 'LEFT'
    RIGHT = 'RIGHT'
    CENTER = 'CENTER'
    BLUETOOTH = 'BLUETOOTH'
    UP = 'UP'
    DOWN = 'DOWN'
    A = 'A'
    B = 'B'
    X = 'X'
    Y = 'Y'


class Side:
    TOP = 'TOP'
    BOTTOM = 'BOTTOM'
    FRONT = 'FRONT'
    BACK = 'BACK'
    LEFT = 'LEFT'
    RIGHT = 'RIGHT'


class Axis:
    X = 0
    Y = 1
    Z = 2


class Color:
    def __init__(self, h, s=100, v=100):
        self.h = h
        self.s = s
        self.v = v
        self.name = None

    def __eq__(self, o):
        return isinstance(o, Color) and self.h == o.h and self.s == o.s and self.v == o.v

    def __ne__(self, o):
        return not self.__eq__(o)

    def __hash__(self):
        return hash((self.h, self.s, self.v))

    def __repr__(self):
        return 'Color.' + self.name if self.name else 'Color(h=%d, s=%d, v=%d)' % (self.h, self.s, self.v)

    __str__ = __repr__


def _c(name, h, s, v):
    c = Color(h, s, v)
    c.name = name
    setattr(Color, name, c)
    return c


_c('RED', 0, 100, 100)
_c('ORANGE', 30, 100, 100)
_c('BROWN', 30, 100, 50)
_c('YELLOW', 60, 100, 100)
_c('GREEN', 120, 100, 100)
_c('CYAN', 180, 100, 100)
_c('BLUE', 240, 100, 100)
_c('VIOLET', 270, 100, 100)
_c('MAGENTA', 300, 100, 100)
_c('WHITE', 0, 0, 100)
_c('GRAY', 0, 0, 50)
_c('BLACK', 0, 0, 10)
_c('NONE', 0, 0, 0)

# LEGO colour numbers (the color module): 0 black, 1 magenta, 2 purple, 3 blue, 4 azure, 5 turquoise, 6 green,
# 7 yellow, 8 orange, 9 red, 10 white, -1 unknown. Sensor readings -> Pybricks colours:
_FROM_LEGO = {-1: Color.NONE, 0: Color.BLACK, 1: Color.MAGENTA, 2: Color.VIOLET, 3: Color.BLUE, 4: Color.CYAN,
              5: Color.CYAN, 6: Color.GREEN, 7: Color.YELLOW, 8: Color.ORANGE, 9: Color.RED, 10: Color.WHITE}
# Pybricks colours -> the hub light (LEGO has 11 named colours, no HSV)
_TO_LEGO = {'RED': 9, 'ORANGE': 8, 'BROWN': 8, 'YELLOW': 7, 'GREEN': 6, 'CYAN': 4, 'BLUE': 3, 'VIOLET': 2,
            'MAGENTA': 1, 'WHITE': 10, 'GRAY': 10, 'BLACK': 0, 'NONE': 0}
_HUES = ((0, 9), (30, 8), (60, 7), (120, 6), (180, 4), (240, 3), (270, 2), (300, 1), (360, 9))


def _lego_color(c):
    if c is None:
        return 0
    if c.name in _TO_LEGO:
        return _TO_LEGO[c.name]
    if c.v < 15:
        return 0
    if c.s < 30:
        return 10
    h = c.h % 360
    best = _HUES[0]
    for e in _HUES:
        if abs(e[0] - h) < abs(best[0] - h):
            best = e
    return best[1]


# 5x5 pictures, row by row ('#' = on). Index = row * 5 + column, the order light_matrix.show() takes.
def _img(rows):
    return [100 if ch == '#' else 0 for ch in ''.join(rows.split())]


class Icon:
    HAPPY = _img('..... .#.#. ..... #...# .###.')
    SAD = _img('..... .#.#. ..... .###. #...#')
    HEART = _img('.#.#. ##### ##### .###. ..#..')
    PAUSE = _img('##.## ##.## ##.## ##.## ##.##')
    UP = _img('..#.. .###. #.#.# ..#.. ..#..')
    DOWN = _img('..#.. ..#.. #.#.# .###. ..#..')
    LEFT = _img('..#.. .#... ##### .#... ..#..')
    RIGHT = _img('..#.. ...#. ##### ...#. ..#..')
    TRUE = _img('..... ....# ...#. #.#.. .#...')
    FALSE = _img('#...# .#.#. ..#.. .#.#. #...#')
    FULL = _img('##### ##### ##### ##### #####')
    EMPTY = _img('..... ..... ..... ..... .....')


def _flat(m):
    out = []
    for v in m:
        if isinstance(v, (list, tuple)):
            out.extend([int(x) for x in v])
        else:
            out.append(int(v))
    return out


# Show number: a static font, like Pybricks (no scrolling). One digit: 3 wide, the same shapes the hub uses for
# its slot numbers. Two digits: 2 wide each, in columns 0-1 and 3-4. A minus is the middle pixel.
_D3 = ('111101101101111', '010010010010010', '111001111100111', '111001111001111', '101101111001001',
       '111100111001111', '111100111101111', '111001010100100', '111101111101111', '111101111001111')
_D2 = ('1111111111', '0111010101', '1101111011', '1101110111', '1010110101',
       '1110110111', '1010111111', '1101010101', '1111001111', '1111110101')


def _number_px(n):
    n = int(round(n))
    px = [0] * 25
    a = abs(n)
    if a < 10:
        x0 = 2 if n < 0 else 1
        for i in range(15):
            if _D3[a][i] == '1':
                px[(i // 3) * 5 + x0 + i % 3] = 100
        if n < 0:
            px[10] = 100
        return px
    for x0, d in ((0, a // 10), (3, a % 10)):
        for i in range(10):
            if _D2[d][i] == '1':
                px[(i // 2) * 5 + x0 + i % 2] = 100
    if n < 0:
        px[12] = 100
    return px


# ---------- devices ----------
# LEGO device ids: motors 48 medium, 49 large, 65 small, 75/76 Technic medium/large; sensors 61 color, 62 distance,
# 63 force. Pybricks raises OSError ENODEV when the port has nothing or another kind of device: so does this.
_MOTORS = (48, 49, 65, 75, 76)
_MAX = {48: 1110, 49: 1050, 65: 660, 75: 1110, 76: 1050}   # top speed (deg/s) by motor type


def _dev(p, ids):
    if _device is None:
        return None
    try:
        i = _device.id(p)
    except Exception:
        i = 0
    if i not in ids:
        raise OSError(19)
    return i


class Motor:
    def __init__(self, port, positive_direction=Direction.CLOCKWISE, gears=None, reset_angle=True, profile=None):
        i = _dev(port, _MOTORS)
        self.p = port
        self._s = -1 if positive_direction == Direction.COUNTERCLOCKWISE else 1
        g = 1
        if gears:
            trains = gears if isinstance(gears[0], (list, tuple)) else [gears]
            for t in trains:
                g = g * t[-1] / t[0]
        self._g = g
        self._k = self._s * g          # raw motor degrees per output degree, with the sign
        self._max = _MAX.get(i, 1050)
        self._end = None               # what the running command waits for: ('run',), ('t', end), ('pos', raw target)
        self._cmd = 0                  # raw commanded speed, for stalled()
        self._t0 = 0
        self._still = None
        self._slow = None
        if reset_angle:
            try:
                motor.reset_relative_position(port, motor.absolute_position(port))
            except Exception:
                pass

    def _v(self, speed):
        v = int(speed * self._k)
        return max(-self._max, min(self._max, v))

    def _start(self, end, cmd):
        self._end = end
        self._cmd = cmd
        self._t0 = ticks_ms()
        self._still = None
        self._slow = None

    def _go(self, aw, wait):
        if wait:
            if any(isinstance(o, DriveBase) for o in _bg):   # a gyro drive is running: keep steering it meanwhile
                while not self.done():
                    sleep_ms(5)
            else:
                runloop.run(aw)
            self._end = None
            self._cmd = 0

    def run_angle(self, speed, rotation_angle, then=Stop.HOLD, wait=True):
        d = int(rotation_angle * self._k)
        if speed < 0:
            d = -d
        v = abs(self._v(speed))
        if not d or not v:
            return
        self._start(('pos', motor.relative_position(self.p) + d), v if d > 0 else -v)
        self._go(motor.run_for_degrees(self.p, d, v, stop=_stop(then)), wait)

    def run_target(self, speed, target_angle, then=Stop.HOLD, wait=True):
        t = int(target_angle * self._k)
        v = abs(self._v(speed))
        if not v:
            return
        self._start(('pos', t), v if t >= motor.relative_position(self.p) else -v)
        self._go(motor.run_to_relative_position(self.p, t, v, stop=_stop(then)), wait)

    def run_time(self, speed, time, then=Stop.HOLD, wait=True):
        v = self._v(speed)
        ms = int(time)
        if ms <= 0:
            return
        self._start(('t', ticks_add(ticks_ms(), ms)), v)
        self._go(motor.run_for_time(self.p, ms, v, stop=_stop(then)), wait)

    def run(self, speed):
        v = self._v(speed)
        self._start(('run',), v)
        motor.run(self.p, v)

    def track_target(self, target_angle):
        self._start(None, 0)
        motor.run_to_relative_position(self.p, int(target_angle * self._k), self._max)

    def _halt(self, how):
        self._start(None, 0)
        motor.stop(self.p, stop=_stop(how))

    def stop(self):
        self._halt(Stop.COAST)

    def brake(self):
        self._halt(Stop.BRAKE)

    def hold(self):
        self._halt(Stop.HOLD)

    def dc(self, duty):
        self._start(None, 0)
        d = max(-100, min(100, duty))
        motor.set_duty_cycle(self.p, int(d * 100) * self._s)

    def angle(self):
        r = motor.relative_position(self.p) * self._s
        return r if self._g == 1 else int(r / self._g)

    def speed(self):
        v = motor.velocity(self.p) * self._s
        return v if self._g == 1 else int(v / self._g)

    def reset_angle(self, angle=None):
        raw = motor.absolute_position(self.p) if angle is None else int(angle * self._k)
        motor.reset_relative_position(self.p, raw)

    # Is the last command still under way (target not reached, time not up)?
    def _active(self):
        e = self._end
        if not e:
            return False
        if e[0] == 'run':
            return True
        if e[0] == 't':
            return ticks_diff(ticks_ms(), e[1]) < 0
        return abs(motor.relative_position(self.p) - e[1]) > 5

    # For wait=False moves. A move whose motor has stood still for 0.3 s also counts as done, because Hub OS
    # may give up on a stalled move where Pybricks keeps trying.
    def done(self):
        _tick()
        if not self._active():
            self._end = None
            return True
        if self._end[0] != 'pos':
            return False
        now = ticks_ms()
        if ticks_diff(now, self._t0) > 150 and abs(motor.velocity(self.p)) < 10:
            if self._still is None:
                self._still = now
            elif ticks_diff(now, self._still) >= 300:
                self._end = None
                return True
        else:
            self._still = None
        return False

    # Hub OS has no stall query: stalled = moving much slower than commanded for 0.1 s
    def stalled(self):
        c = self._cmd
        now = ticks_ms()
        if (not c or not self._active() or ticks_diff(now, self._t0) < 200 or
                abs(motor.velocity(self.p)) >= max(20, abs(c) // 5)):
            self._slow = None
            return False
        if self._slow is None:
            self._slow = now
        return ticks_diff(now, self._slow) >= 100

    def run_until_stalled(self, speed, then=Stop.COAST, duty_limit=None):
        v = self._v(speed)
        self._start(('run',), v)
        if duty_limit is not None:
            d = min(100, abs(duty_limit)) * 100
            motor.set_duty_cycle(self.p, int(d if v >= 0 else -d))
        else:
            motor.run(self.p, v)
        t0 = ticks_ms()
        slow = None
        lim = max(20, abs(v) // 5)
        while True:
            wait(10)
            now = ticks_ms()
            if ticks_diff(now, t0) < 200:
                continue
            if abs(motor.velocity(self.p)) < lim:
                if slow is None:
                    slow = now
                elif ticks_diff(now, slow) >= 100:
                    break
            else:
                slow = None
        if duty_limit is not None:
            motor.set_duty_cycle(self.p, 0)
        self._halt(then)
        return self.angle()


class ColorSensor:
    def __init__(self, port):
        _dev(port, (61,))
        self.p = port

    def color(self, surface=True):
        return _FROM_LEGO.get(color_sensor.color(self.p), Color.NONE)

    def reflection(self):
        return color_sensor.reflection(self.p)


class UltrasonicSensor:
    def __init__(self, port):
        _dev(port, (62,))
        self.p = port

    def distance(self):
        d = distance_sensor.distance(self.p)
        return 2000 if d < 0 else d   # Hub OS: -1 when nothing is seen; Pybricks: 2000


class ForceSensor:
    def __init__(self, port):
        _dev(port, (63,))
        self.p = port

    def force(self):
        return force_sensor.force(self.p) / 10   # decinewtons -> newtons

    def pressed(self, force=3):
        return self.force() >= force

    def touched(self):
        return force_sensor.pressed(self.p)


# ---------- DriveBase ----------
# Each wheel runs its own position move through its Motor, so Direction and gears count the Pybricks way (the
# generator makes the left motor COUNTERCLOCKWISE). motor_pair isn't used: it assumes a mirrored left motor and
# one shared degree count, which doesn't fit curves or other motor setups. Targets are absolute
# (run_to_relative_position), and a move after a HOLD or NONE move starts from the last target, like Pybricks,
# so small misses don't add up over a square.
# With use_gyro(True) the shim steers instead: a move follows a speed profile, and every tick (wait(), done(),
# heading()...) sets both wheel speeds from the distance error (wheels) and the heading error (gyro). drive()
# holds a heading that moves with turn_rate. angle() is then the gyro heading.
_WHEEL_ACC = 1000   # deg/s2 per wheel, the Hub OS default
_KD = 6             # 1/s: mm/s of correction per mm behind or ahead of the profile
_KH = 8             # 1/s: deg/s of correction per degree of heading error
_TOL_D = 3          # mm: a gyro move is done this close to the distance...
_TOL_H = 1          # deg: ...and this close to the heading, once the profile's time is up
_EMAX = 30          # deg: the most heading error drive() holds on to, so it doesn't wind up when blocked


def _acc(a):
    return abs(a[0] if isinstance(a, (list, tuple)) else a)


def _ramp(x, to, step):
    return min(to, x + step) if to > x else max(to, x - step)


# Where a move is at time t (s): (fraction done, fraction per second). pf = (top rate, ramp time, total time)
def _prof(pf, t):
    v, ta, T = pf
    if t >= T:
        return 1, 0
    a = v / ta
    if t < ta:
        return a * t * t / 2, a * t
    if t > T - ta:
        r = T - t
        return 1 - a * r * r / 2, a * r
    return v * (t - ta / 2), v


class DriveBase:
    def __init__(self, left_motor, right_motor, wheel_diameter, axle_track):
        self.l = left_motor
        self.r = right_motor
        self._mm = _PI * wheel_diameter / 360     # mm per wheel degree
        self._turn = _PI * axle_track / 360       # mm each wheel travels per degree the robot turns
        top = min(left_motor._max / abs(left_motor._k), right_motor._max / abs(right_motor._k))   # wheel deg/s
        self._ss = 0.4 * top * self._mm           # Pybricks: about 40% of the top speed
        self._tr = self._ss / self._turn
        self._sa = _WHEEL_ACC * self._mm
        self._ta = self._sa / self._turn
        self._gyro = False
        self._g0 = 0                  # gyro heading at angle() 0
        self._last = None
        self._glast = None            # (distance, heading) a gyro move after a HOLD or NONE gyro move starts from
        self._begin(None)
        self.reset()

    # mode: None, 'drive' (drive() until stopped), 'move', or 'gmove' (a gyro move, _gs).
    # tgt per wheel: (port, raw target, direction). _gd: a gyro drive() (see drive)
    def _begin(self, mode, tgt=(), cmd=(0, 0)):
        self._mode = mode
        self._tgt = tgt
        self._cmd = cmd               # raw commanded speeds, for stalled()
        self._gd = None
        self._t0 = ticks_ms()
        self._still = None
        self._slow = None
        for m in (self.l, self.r):
            m._start(None, 0)         # the wheels' own last command no longer counts for done()/stalled()

    def settings(self, straight_speed=None, straight_acceleration=None, turn_rate=None, turn_acceleration=None):
        if straight_speed is None and straight_acceleration is None and turn_rate is None and turn_acceleration is None:
            return (self._ss, self._sa, self._tr, self._ta)
        if straight_speed is not None:
            self._ss = abs(straight_speed)
        if straight_acceleration is not None:
            self._sa = _acc(straight_acceleration)
        if turn_rate is not None:
            self._tr = abs(turn_rate)
        if turn_acceleration is not None:
            self._ta = _acc(turn_acceleration)

    # angle() carries on from where it was when the gyro is switched on or off
    def use_gyro(self, use_gyro):
        on = bool(use_gyro)
        if on != self._gyro:
            a = self._head() - self._g0 if self._gyro else self._raw()[1] - self._a0
            self._gyro = on
            if on:
                self._g0 = self._head() - a
            else:
                self._a0 = self._raw()[1] - a

    def _head(self):
        return _hub_parts()[4].heading()

    # Both wheel speeds (wheel deg/s) slowed by the same factor if either is faster than its motor can go
    def _fit(self, vl, vr):
        k = 1
        for m, v in ((self.l, vl), (self.r, vr)):
            raw = abs(v * m._k)
            if raw > m._max:
                k = min(k, m._max / raw)
        return vl * k, vr * k

    def _raw(self):
        a, b = self.l.angle(), self.r.angle()
        return (a + b) / 2 * self._mm, (a - b) / 2 * self._mm / self._turn

    def distance(self):
        return int(round(self._raw()[0] - self._d0))

    def angle(self):
        if self._gyro:
            return int(round(self._head() - self._g0))
        return int(round(self._raw()[1] - self._a0))

    def state(self):
        vl, vr = self.l.speed(), self.r.speed()
        return (self.distance(), int(round((vl + vr) / 2 * self._mm)), self.angle(),
                int(round((vl - vr) / 2 * self._mm / self._turn)))

    def reset(self, distance=0, angle=0):
        self.stop()
        d, a = self._raw()
        self._d0 = d - distance
        self._a0 = a - angle
        if self._gyro:
            self._g0 = self._head() - angle

    # Wheel speeds for v mm/s while turning w deg/s (clockwise positive)
    def _wheels(self, v, w):
        t = w * self._turn
        vl, vr = self._fit((v + t) / self._mm, (v - t) / self._mm)
        self._cmd = (int(round(vl * self.l._k)), int(round(vr * self.r._k)))
        for m, c in zip((self.l, self.r), self._cmd):
            motor.run(m.p, c, acceleration=10000)   # the shim makes the ramps itself

    # Called by _tick() while a gyro move or drive() runs
    def tick(self, now):
        if self._mode == 'gmove':
            self._gstep(now)
        elif self._gd:
            self._dstep(now)

    # A gyro drive(): _gd = [speed, turn rate asked for, speed, turn rate now (ramped), heading held, last tick]
    def _dstep(self, now):
        g = self._gd
        dt = ticks_diff(now, g[5]) / 1000
        g[5] = now
        g[2] = _ramp(g[2], g[0], self._sa * dt)
        g[3] = _ramp(g[3], g[1], self._ta * dt)
        h = self._head()
        e = max(-_EMAX, min(_EMAX, g[4] + g[3] * dt - h))
        g[4] = h + e
        self._wheels(g[2], g[3] + _KH * e)

    def drive(self, speed, turn_rate):
        if self._gyro:
            now = ticks_ms()
            if self._gd is None:
                h = self._head()
                vl, vr = self.l.speed(), self.r.speed()
                self._begin('drive')
                self._last = self._glast = None
                self._gd = [0, 0, (vl + vr) / 2 * self._mm, (vl - vr) / 2 * self._mm / self._turn, h, now]
                _bg_add(self)
            self._gd[0], self._gd[1] = speed, turn_rate
            self._dstep(now)
            return
        t = turn_rate * self._turn
        vl, vr = self._fit((speed + t) / self._mm, (speed - t) / self._mm)
        a = self._sa / self._mm
        cmd = (int(round(vl * self.l._k)), int(round(vr * self.r._k)))
        self._begin('drive', (), cmd)
        self._last = None
        for m, c in zip((self.l, self.r), cmd):
            m._start(None, 0)
            motor.run(m.p, c, acceleration=int(round(min(10000, max(1, a * abs(m._k))))))

    # Drive dist mm while turning ang degrees (clockwise positive). Both parts take the same time, so the slower
    # one sets the pace, and the slower wheel ramps in proportion so a curve keeps its shape.
    def _move(self, dist, ang, then, wait):
        if self._gyro:
            return self._gmove(dist, ang, then, wait)
        t = ang * self._turn
        wl, wr = (dist + t) / self._mm, (dist - t) / self._mm      # wheel degrees
        T = max(abs(dist) / max(1, self._ss), abs(ang) / max(1, self._tr))
        if T <= 0:
            return
        vl, vr = self._fit(abs(wl) / T, abs(wr) / T)
        top = max(vl, vr)
        sa, ta = self._sa / self._mm, self._ta * self._turn / self._mm   # wheel deg/s2
        acc = ta if not dist else sa if not ang else min(sa, ta)
        last = self._last or ()
        go, tgt, cmd = [], [], []
        for m, w, v in ((self.l, wl, vl), (self.r, wr, vr)):
            m._start(None, 0)
            pos = motor.relative_position(m.p)
            base = pos
            for p, x in last:
                if p == m.p and abs(x - pos) <= 20:
                    base = x
            goal = base + int(round(w * m._k))
            rv = int(round(v * abs(m._k)))
            s = 1 if goal >= pos else -1
            tgt.append((m.p, goal, s))
            cmd.append(rv * s)
            go.append((m.p, goal, max(1, rv), int(round(min(10000, max(1, acc * abs(m._k) * v / top))))))
        self._begin('move', tgt, cmd)
        self._last = tuple((p, g) for p, g, _ in tgt) if then in (Stop.HOLD, Stop.NONE) else None
        for p, goal, rv, a in go:
            motor.run_to_relative_position(p, goal, rv, stop=_stop(then), acceleration=a, deceleration=a)
        if wait:
            self._finish()

    def _finish(self):
        while not self.done():
            wait(5)

    # One profile for the whole move (distance and turn together, so curves keep their shape), limited by the
    # settings and by the faster wheel, with 10% of the motor's top speed left over for the corrections
    def _gmove(self, dist, ang, then, wait):
        if not (dist or ang):
            return
        t = ang * self._turn
        v = a = 1e9
        if dist:
            v, a = min(v, max(1, self._ss) / abs(dist)), min(a, max(1, self._sa) / abs(dist))
        if ang:
            v, a = min(v, max(1, self._tr) / abs(ang)), min(a, max(1, self._ta) / abs(ang))
        for m, w in ((self.l, dist + t), (self.r, dist - t)):
            if w:
                v = min(v, 0.9 * m._max * self._mm / abs(m._k) / abs(w))
        ta = v / a
        if v * ta > 1:   # too short to reach full speed
            v = a ** 0.5
            ta = v / a
        d, h = self._raw()[0], self._head()
        g = self._glast
        if g and abs(g[0] - d) <= 10 and abs(g[1] - h) <= 5:
            d, h = g
        self._begin('gmove')
        self._last = self._glast = None
        self._gs = (d, h, dist, ang, then, self._t0, (v, ta, 1 / v + ta))
        _bg_add(self)
        self._gstep(self._t0)
        if wait:
            self._finish()

    def _gstep(self, now):
        d0, h0, dist, ang, then, t0, pf = self._gs
        t = ticks_diff(now, t0) / 1000
        p, pd = _prof(pf, t)
        ed = d0 + dist * p - self._raw()[0]
        eh = h0 + ang * p - self._head()
        if t >= pf[2] and (abs(ed) <= _TOL_D and abs(eh) <= _TOL_H or t > pf[2] + 1.5):
            return self._gend()
        # wheels that have stood still for 0.3 s: blocked, so the move ends (like the wheel-only moves)
        if ticks_diff(now, t0) > 150 and abs(motor.velocity(self.l.p)) < 10 and abs(motor.velocity(self.r.p)) < 10:
            if self._still is None:
                self._still = now
            elif ticks_diff(now, self._still) >= 300:
                return self._gend()
        else:
            self._still = None
        self._wheels(dist * pd + _KD * ed, ang * pd + _KH * eh)

    # Stop.NONE has no next profile to blend into here, so the wheels hold
    def _gend(self):
        d, h, dist, ang, then = self._gs[:5]
        self._halt(Stop.HOLD if then == Stop.NONE else then)
        if then in (Stop.HOLD, Stop.NONE):
            self._glast = (d + dist, h + ang)

    def straight(self, distance, then=Stop.HOLD, wait=True):
        self._move(distance, 0, then, wait)

    def turn(self, angle, then=Stop.HOLD, wait=True):
        self._move(0, angle, then, wait)

    # Pybricks up to 3.4: the angle sets the turn (clockwise positive), the radius sign forward or back
    def curve(self, radius, angle, then=Stop.HOLD, wait=True):
        self._move(radius * abs(angle) * _PI / 180, angle, then, wait)

    # Pybricks 3.5: positive radius = a circle to the right, positive angle or distance = forwards
    def arc(self, radius, angle=None, distance=None, then=Stop.HOLD, wait=True):
        if angle is None:
            angle = distance * 180 / (_PI * abs(radius)) if radius and distance else 0
        else:
            distance = abs(radius) * angle * _PI / 180
        self._move(distance, angle if radius >= 0 else -angle, then, wait)

    def _reached(self):
        for p, x, s in self._tgt:
            if (x - motor.relative_position(p)) * s > 5:
                return False
        return True

    # A move whose wheels have stood still for 0.3 s also counts as done (blocked, or Hub OS gave up)
    def done(self):
        _tick()
        if self._mode != 'move':
            return self._mode is None
        if self._reached():
            self._mode = None
            return True
        now = ticks_ms()
        if ticks_diff(now, self._t0) > 150 and all(abs(motor.velocity(p)) < 10 for p, _, _ in self._tgt):
            if self._still is None:
                self._still = now
            elif ticks_diff(now, self._still) >= 300:
                self._mode = None
                return True
        else:
            self._still = None
        return False

    # Stalled = a wheel moving much slower than commanded for 0.1 s
    def stalled(self):
        now = ticks_ms()
        if self._mode is None or (self._mode == 'move' and self._reached()) or ticks_diff(now, self._t0) < 200:
            self._slow = None
            return False
        slow = False
        for m, c in zip((self.l, self.r), self._cmd):
            if c and abs(motor.velocity(m.p)) < max(20, abs(c) // 5):
                slow = True
        if not slow:
            self._slow = None
            return False
        if self._slow is None:
            self._slow = now
        return ticks_diff(now, self._slow) >= 100

    def _halt(self, how):
        self._begin(None)
        self._last = self._glast = None
        _bg_remove(self)
        for m in (self.l, self.r):
            m._start(None, 0)
            motor.stop(m.p, stop=_stop(how))

    def stop(self):
        self._halt(Stop.COAST)

    def brake(self):
        self._halt(Stop.BRAKE)


class XboxController:
    def __init__(self, *args, **kwargs):
        raise RuntimeError('The Xbox controller only works with Pybricks firmware')


# ---------- the hub ----------
_POWER = getattr(light, 'POWER', 0)
_ORIENT = {'TOP': getattr(_orientation, 'UP', 0), 'RIGHT': getattr(_orientation, 'RIGHT', 1),
           'BOTTOM': getattr(_orientation, 'DOWN', 2), 'LEFT': getattr(_orientation, 'LEFT', 3)}
_FACES = {getattr(motion_sensor, 'TOP', 0): Side.TOP, getattr(motion_sensor, 'FRONT', 1): Side.FRONT,
          getattr(motion_sensor, 'RIGHT', 2): Side.RIGHT, getattr(motion_sensor, 'BOTTOM', 3): Side.BOTTOM,
          getattr(motion_sensor, 'BACK', 4): Side.BACK, getattr(motion_sensor, 'LEFT', 5): Side.LEFT}


class _Display:
    def orientation(self, up):
        light_matrix.set_orientation(_ORIENT.get(up, _ORIENT['TOP']))

    def off(self):
        light_matrix.clear()

    def pixel(self, row, column, brightness=100):
        light_matrix.set_pixel(int(column), int(row), int(brightness))

    def icon(self, icon):
        light_matrix.show(_flat(icon))

    image = icon

    def number(self, number):
        if abs(number) > 99:
            self.text(str(int(number)))
        else:
            light_matrix.show(_number_px(number))

    def char(self, char):
        light_matrix.write(str(char)[:1])

    def text(self, text, on=500, off=50):
        runloop.run(light_matrix.write(str(text), 100, int(on + off)))


class _Light:
    def __init__(self):
        self._seq = None

    def _set(self, c):
        light.color(_POWER, _lego_color(c))

    def on(self, color):
        self._seq = None
        _bg_remove(self)
        self._set(color)

    def off(self):
        self.on(Color.NONE)

    def blink(self, color, durations):
        self._run([(color if i % 2 == 0 else Color.NONE, d) for i, d in enumerate(durations)])

    def animate(self, colors, interval):
        self._run([(c, interval) for c in colors])

    def _run(self, seq):
        if not seq:
            return self.off()
        self._seq = seq
        self._i = 0
        self._t = ticks_ms()
        self._set(seq[0][0])
        _bg_add(self)

    def tick(self, now):
        s = self._seq
        if not s:
            return
        if ticks_diff(now, self._t) > 2000:   # far behind (a long busy stretch): restart the step from now
            self._t = now
        i = self._i
        while ticks_diff(now, self._t) >= max(1, int(s[i][1])):
            self._t = ticks_add(self._t, max(1, int(s[i][1])))
            i = (i + 1) % len(s)
        if i != self._i:
            self._i = i
            self._set(s[i][0])


# Pybricks note strings: "C4/4", "C#5/8.", "Eb4/2_", "R/4". 4/fraction beats, a dot adds half, "_" plays the
# note to the end (no gap). Returns (frequency or 0 for a rest, ms, gap ms).
_SEMI = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def _note(n, tempo):
    name, _, frac = str(n).partition('/')
    slur = frac.endswith('_')
    frac = frac.rstrip('_')
    dot = frac.endswith('.')
    ms = 240000 / tempo / int(frac.rstrip('.') or 4)
    if dot:
        ms = ms * 1.5
    ms = int(ms)
    if name[:1].upper() == 'R':
        return 0, ms, 0
    semi = _SEMI[name[0].upper()]
    rest = name[1:]
    if rest[:1] == '#':
        semi += 1
        rest = rest[1:]
    elif rest[:1] == 'b':
        semi -= 1
        rest = rest[1:]
    midi = 12 * (int(rest or 4) + 1) + semi
    gap = 0 if slur else ms // 8
    return 440 * 2 ** ((midi - 69) / 12), ms, gap


class _Speaker:
    def __init__(self):
        self._vol = 100

    def volume(self, volume=None):
        if volume is None:
            return self._vol
        self._vol = max(0, min(100, int(volume)))
        try:
            sound.volume(self._vol)
        except Exception:
            pass

    def beep(self, frequency=500, duration=100):
        if duration < 0:
            sound.beep(int(frequency), 60000, self._vol)   # Pybricks: plays until the next sound
            return
        if duration > 0:
            runloop.run(sound.beep(int(frequency), int(duration), self._vol))

    def play_notes(self, notes, tempo=120):
        for n in notes:
            f, ms, gap = _note(n, tempo)
            if f:
                self.beep(f, ms - gap)
                wait(gap)
            else:
                wait(ms)


class _Buttons:
    # Only left and right can be read: the center button always stops the program on LEGO firmware
    def pressed(self):
        s = set()
        if button.pressed(button.LEFT):
            s.add(Button.LEFT)
        if button.pressed(button.RIGHT):
            s.add(Button.RIGHT)
        return s


class _IMU:
    def __init__(self):
        self.reset_heading(0)

    # Hub OS yaw wraps at +-180 deg; Pybricks heading keeps counting, so the turns are added up here
    def tick(self, now=None):
        y = motion_sensor.tilt_angles()[0]
        d = y - self._last
        if d > 1800:
            d -= 3600
        elif d < -1800:
            d += 3600
        self._acc += d
        self._last = y

    def heading(self):
        _bg_add(self)
        self.tick()
        return self._h0 - self._acc / 10   # Pybricks: clockwise is positive; LEGO yaw: counter-clockwise

    def reset_heading(self, angle):
        motion_sensor.reset_yaw(0)
        self._last = 0
        self._acc = 0
        self._h0 = angle

    def tilt(self):
        a = motion_sensor.tilt_angles()
        return int(a[1] / 10), int(a[2] / 10)

    def acceleration(self, axis=None):
        v = [x * 9.80665 for x in motion_sensor.acceleration()]   # milli-g -> mm/s2
        return v[axis] if axis is not None else tuple(v)

    def angular_velocity(self, axis=None):
        v = [x / 10 for x in motion_sensor.angular_velocity()]    # decidegrees/s -> deg/s
        return v[axis] if axis is not None else tuple(v)

    def up(self):
        return _FACES.get(motion_sensor.up_face(), Side.TOP)

    def stationary(self):
        return motion_sensor.stable()

    def ready(self):
        return True


class _System:
    def set_stop_button(self, button):
        pass   # the center button always stops the program on LEGO firmware

    def shutdown(self):
        _hub.power_off()

    def name(self):
        try:
            with open('/flash/config/hubname', 'rb') as f:
                return f.read().decode()
        except Exception:
            return 'SPIKE Prime'


class _Battery:
    def voltage(self):
        return _hub.battery_voltage()

    def current(self):
        return _hub.battery_current()


_parts = None


def _hub_parts():
    global _parts
    if _parts is None:   # one set for every PrimeHub() and the gyro DriveBase, like the one hub it stands for
        _parts = (_Display(), _Light(), _Speaker(), _Buttons(), _IMU(), _System(), _Battery())
    return _parts


class PrimeHub:
    def __init__(self, *args, **kwargs):
        self.display, self.light, self.speaker, self.buttons, self.imu, self.system, self.battery = _hub_parts()


InventorHub = PrimeHub
