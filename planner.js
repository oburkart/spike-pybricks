/* Path planner that runs on the hub. generatePybricks adds it to the program when path blocks are used.
   Ported from Path Plotter FLL/planner.py (plus the steering options of the plotter's simulator), changed to
   the block editor's field: x right, y down, heading 0 = +x and clockwise positive, the same sign as
   DriveBase.turn(). Robot wraps the program's existing DriveBase so movement blocks keep working. */
const PLANNER_BEGIN = '# ---- path planner (added automatically, change the path blocks instead) ----';
const PLANNER_END = '# ---- end of path planner ----';
const PLANNER_PY = PLANNER_BEGIN + `
try:
    import gc as _gc
except ImportError:
    _gc = None


def _collect():
    if _gc:
        _gc.collect()


def _wrap(a):
    while a > 180:
        a -= 360
    while a <= -180:
        a += 360
    return a


class StallError(Exception):
    pass


class Checkpoint:
    # Drive until stalled against a wall (or until the sensor reads distance_mm), then reset one coordinate
    def __init__(self, axis, value, face=None, heading=None, speed=-100, timeout=1500, sensor=None, distance_mm=100):
        self.axis = axis
        self.value = value
        self.face = face
        self.heading = heading
        self.speed = speed
        self.timeout = timeout
        self.sensor = sensor
        self.distance_mm = distance_mm


class Path:
    # points come after the start: the robot starts from where it is. Point 1 is the first point.
    # speeds, actions, checkpoints: lists of (point number, value). A speed applies from that point to the next.
    def __init__(self, points, mode="spline", speed=None, smoothing=0.5, radius=100, reverse=False,
                 end_heading=None, speeds=None, stops=None, actions=None, checkpoints=None, step=15):
        self.points = points
        self.mode = mode
        self.speed = speed
        self.smoothing = smoothing
        self.radius = radius
        self.reverse = reverse
        self.end_heading = end_heading
        self.speeds = dict(speeds or [])
        self.stops = stops or []
        self.actions = dict(actions or [])
        self.checkpoints = dict(checkpoints or [])
        self.step = step


class Robot:
    def __init__(self, hub, db, max_speed=300, max_accel=600, max_turn_rate=150, use_gyro=True, odometry=True,
                 stall_detect=False, tolerance=4, align_tol=3, arc_tol=1, settle=True, lookahead=100,
                 look_gain=0.8, steer_smooth=1, steer_deadband=0, min_speed=60, size=None, start=(150, 150, 0)):
        self.hub = hub
        self.db = db
        self.gyro = use_gyro
        db.use_gyro(use_gyro)
        self.max_speed = max_speed
        self.max_accel = max_accel
        self.max_turn_rate = max_turn_rate
        self.odometry = odometry
        self.stall_detect = stall_detect
        self.tol = tolerance
        self.align_tol = align_tol
        self.arc_tol = arc_tol
        self.settle = settle
        self.lookahead = lookahead
        self.look_gain = look_gain
        self.steer_smooth = steer_smooth
        self.deadband = umath.radians(steer_deadband)
        self.min_speed = min_speed
        self.x = 0.0
        self.y = 0.0
        self.theta = 0.0
        self._d = 0
        self._h0 = 0
        self._v = min_speed
        self.set_pose(start[0], start[1], start[2])

    def set_pose(self, x, y, heading):
        self.x, self.y, self.theta = x, y, heading
        self._d = self.db.distance()
        self._h0 = heading - self.db.angle()

    def pose(self):
        self._sync()
        return self.x, self.y, _wrap(self.theta)

    def _sync(self):
        d = self.db.distance()
        th = self._h0 + self.db.angle()
        dd = d - self._d
        mid = umath.radians((self.theta + th) / 2)
        self.x += dd * umath.cos(mid)
        self.y += dd * umath.sin(mid)
        self.theta = th
        self._d = d

    def _check(self):
        if self.stall_detect and self.db.stalled():
            raise StallError()

    def turn_to(self, heading):
        self._sync()
        old = self.db.settings()
        self.db.settings(turn_rate=self.max_turn_rate)
        self.db.turn(_wrap(heading - self.theta))
        self.db.settings(*old)
        self._sync()

    def calibrate(self):
        # Drive 500 mm, wait 8 s, then spin once. Measure both and enter them in the path robot options.
        self.db.use_gyro(False)
        self.db.straight(500)
        self.hub.speaker.beep()
        wait(8000)
        self.db.turn(360)
        self.hub.speaker.beep()
        self.db.use_gyro(self.gyro)
        self._sync()

    def follow(self, path):
        try:
            self._follow(path)
        except StallError:
            self.db.stop()
            self.hub.display.icon(Icon.FALSE)
            self.hub.speaker.beep(220, 300)
            raise SystemExit

    def _follow(self, path):
        self._sync()
        pts = [(self.x, self.y)] + list(path.points)
        n = len(pts)
        br = set(path.stops)
        for k in path.actions:
            br.add(k)
        for k in path.checkpoints:
            br.add(k)
        br = sorted([k for k in br if 0 < k < n - 1])
        vdef = path.speed or self.max_speed
        a = 0
        for b in br + [n - 1]:
            self._sync()
            if not self.odometry:
                self.x, self.y = pts[a]
            sub = [(self.x, self.y)] + pts[a + 1:b + 1]
            sp = {}
            for k in path.speeds:
                if a <= k < b:
                    sp[k - a] = path.speeds[k]
            if path.mode == "spline":
                self._spline(sub, sp, vdef, path.reverse, path.smoothing, path.step)
            else:
                self._ops(sub, sp, vdef, path.reverse, path.mode == "tank", path.radius)
            if b == n - 1 and path.end_heading is not None:
                self.turn_to(path.end_heading)
            if b in path.checkpoints:
                self._checkpoint(path.checkpoints[b])
            if b < n - 1 and b in path.actions:
                path.actions[b]()
            a = b

    def _spline(self, p, sp, vdef, rev, s, step):
        _collect()
        n = len(p)
        tans = []
        for i in range(n):
            j0, j1 = max(i - 1, 0), min(i + 1, n - 1)
            k = s if 0 < i < n - 1 else 2 * s
            tans.append(((p[j1][0] - p[j0][0]) * k, (p[j1][1] - p[j0][1]) * k))
        cx = [p[0][0]]
        cy = [p[0][1]]
        cum = [0.0]
        kn = [0]
        for i in range(n - 1):
            a, b, m0, m1 = p[i], p[i + 1], tans[i], tans[i + 1]
            m = max(2, int(umath.ceil(umath.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) / step)))
            for j in range(1, m + 1):
                t = j / m
                t2 = t * t
                t3 = t2 * t
                h00, h10, h01, h11 = 2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, -2 * t3 + 3 * t2, t3 - t2
                x = h00 * a[0] + h10 * m0[0] + h01 * b[0] + h11 * m1[0]
                y = h00 * a[1] + h10 * m0[1] + h01 * b[1] + h11 * m1[1]
                cum.append(cum[-1] + umath.sqrt((x - cx[-1]) ** 2 + (y - cy[-1]) ** 2))
                cx.append(x)
                cy.append(y)
            kn.append(len(cx) - 1)
        n = len(cx)
        if cum[-1] < 1:
            return
        sgn = -1 if rev else 1
        self._sync()
        k = min(3, n - 1)
        bearing = umath.degrees(umath.atan2(cy[k] - cy[0], cx[k] - cx[0])) + (180 if rev else 0)
        if abs(_wrap(bearing - self.theta)) > self.align_tol:
            self.turn_to(bearing)
        idx = 0
        seg = 0
        v = self.min_speed
        om = 0
        low = 1e9
        clock = StopWatch()
        last = clock.time()
        while True:
            self._sync()
            self._check()
            best, bd = idx, 1e9
            for i in range(idx, min(idx + 15, n)):
                d = umath.sqrt((cx[i] - self.x) ** 2 + (cy[i] - self.y) ** 2)
                if d < bd:
                    bd, best = d, i
            idx = best
            while seg + 1 < len(kn) - 1 and idx >= kn[seg + 1]:
                seg += 1
            vmax = sp.get(seg, vdef)
            rem = cum[-1] - cum[idx] + bd
            if rem < self.tol:
                break
            if idx >= n - 2:
                if rem < low:
                    low = rem
                elif rem > low + 8:
                    break
            look = max(self.lookahead, self.look_gain * v)
            j = idx
            while j < n - 1 and cum[j] - cum[idx] < look:
                j += 1
            dx, dy = cx[j] - self.x, cy[j] - self.y
            al = umath.atan2(dy, dx) - umath.radians(self.theta) - (umath.pi if rev else 0)
            al = umath.atan2(umath.sin(al), umath.cos(al))
            kap = 0 if abs(al) < self.deadband else 2 * umath.sin(al) / max(30, umath.sqrt(dx * dx + dy * dy))
            now = clock.time()
            dt = max(0.005, (now - last) / 1000)
            last = now
            v = min(v + self.max_accel * dt, vmax, max(self.min_speed, umath.sqrt(2 * self.max_accel * rem)))
            if abs(kap) > 1e-6:
                v = min(v, max(self.min_speed, umath.radians(self.max_turn_rate) / abs(kap)))
            w = max(-self.max_turn_rate, min(self.max_turn_rate, umath.degrees(v * kap)))
            om += self.steer_smooth * (w - om)
            self.db.drive(sgn * v, om)
            wait(10)
        self.db.stop()
        self._settle(cx[-1], cy[-1])

    def _ops(self, p, sp, vdef, rev, tank, radius):
        n = len(p)
        ops = []
        if tank:
            for i in range(1, n):
                ops.append((0, p[i][0], p[i][1], i - 1))
        else:
            for i in range(1, n - 1):
                ax, ay = p[i - 1]
                px, py = p[i]
                bx, by = p[i + 1]
                l1 = umath.sqrt((px - ax) ** 2 + (py - ay) ** 2)
                l2 = umath.sqrt((bx - px) ** 2 + (by - py) ** 2)
                if l1 < 1 or l2 < 1:
                    continue
                ux, uy = (px - ax) / l1, (py - ay) / l1
                wx, wy = (bx - px) / l2, (by - py) / l2
                phi = umath.atan2(ux * wy - uy * wx, ux * wx + uy * wy)
                if abs(phi) < 0.02:
                    continue
                t = min(radius * umath.tan(abs(phi) / 2), 0.5 * min(l1, l2))
                ops.append((0, px - ux * t, py - uy * t, i - 1))
                ops.append((1, t / umath.tan(abs(phi) / 2), umath.degrees(phi), i - 1))
            ops.append((0, p[-1][0], p[-1][1], n - 2))
        sgn = -1 if rev else 1
        self._v = self.min_speed
        for k in range(len(ops)):
            op = ops[k]
            vmax = sp.get(op[3], vdef)
            if op[0] == 1:
                self._arc(op[1], op[2], vmax, sgn)
                continue
            self._sync()
            dx, dy = op[1] - self.x, op[2] - self.y
            dist = umath.sqrt(dx * dx + dy * dy)
            if dist < 2:
                continue
            b = umath.degrees(umath.atan2(dy, dx)) + (180 if rev else 0)
            err = abs(_wrap(b - self.theta))
            if (tank and err > 1) or err > self.align_tol:
                self.db.stop()
                self.turn_to(b)
                self._v = self.min_speed
            self._line(dist, vmax, sgn, tank or k == len(ops) - 1)
        self._settle(p[-1][0], p[-1][1])

    def _line(self, dist, vmax, sgn, stop):
        d0 = self.db.distance()
        clock = StopWatch()
        last = clock.time()
        v = self._v
        while True:
            self._check()
            rem = dist - abs(self.db.distance() - d0)
            if rem <= (3 if stop else 0):
                break
            now = clock.time()
            dt = max(0.005, (now - last) / 1000)
            last = now
            v = min(v + self.max_accel * dt, vmax)
            if stop:
                v = min(v, max(self.min_speed, umath.sqrt(2 * self.max_accel * rem)))
            self.db.drive(sgn * v, 0)
            wait(10)
        self._v = v
        if stop:
            self.db.stop()
            self._v = self.min_speed
        self._sync()

    def _arc(self, r, phi, vmax, sgn):
        self._sync()
        if r < 20:
            self.db.stop()
            self.turn_to(self.theta + phi)
            self._v = self.min_speed
            return
        v = max(40, min(vmax, umath.radians(self.max_turn_rate) * r))
        s = 1 if phi > 0 else -1
        target = self.theta + phi
        self.db.drive(sgn * v, s * umath.degrees(v / r))
        while True:
            self._check()
            self._sync()
            if (target - self.theta) * s <= self.arc_tol:
                break
            wait(10)
        self._v = v

    def _settle(self, x, y):
        # Drive the leftover distance along the heading after stopping
        self._sync()
        if not self.settle:
            return
        h = umath.radians(self.theta)
        d = (x - self.x) * umath.cos(h) + (y - self.y) * umath.sin(h)
        if 2 < abs(d) < 60:
            self.db.straight(d)
            self._sync()

    def _checkpoint(self, c):
        if c.face is not None:
            self.turn_to(c.face)
        clock = StopWatch()
        self.db.drive(c.speed, 0)
        while clock.time() < c.timeout:
            if c.sensor is not None:
                if c.sensor.distance() <= c.distance_mm:
                    break
            elif clock.time() > 300 and self.db.stalled():
                break
            wait(10)
        self.db.stop()
        self._sync()
        if c.axis == "x":
            self.x = c.value
        else:
            self.y = c.value
        if c.heading is not None:
            self.set_pose(self.x, self.y, c.heading)
` + PLANNER_END;
