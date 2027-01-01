/* Live hub diagnostics: a small program on the hub finds what is plugged into each port and prints its readings
   about 10 times a second as "@@D ..." lines (app.js passes them here instead of to the console). The popout shows
   them and sends commands back over stdin (nudge a motor, reset an angle or the heading, rescan the ports).
   Only one program runs on the hub at a time, so live view stops when you press ▶, and starting it stops a program.
   LEGO hubs send their readings in device notifications (spikelink.js) without a program, so the same cards are
   live straight away. Readings the notifications don't have show "—", and the stdin buttons are left out.
   The BOOSTR firmware (a Pybricks fork, hub.js) sends every reading itself, even while a program runs, and takes the
   buttons as commands, so no live view program is needed there either. */
const DIAG_PY = [
  'from pybricks.hubs import PrimeHub',
  'from pybricks.pupdevices import Motor, ColorSensor, UltrasonicSensor, ForceSensor, ColorDistanceSensor',
  'from pybricks.iodevices import PUPDevice',
  'from pybricks.parameters import Port',
  'from pybricks.tools import wait, StopWatch',
  'from usys import stdin',
  'from uselect import poll',
  '',
  'hub = PrimeHub()',
  "PORTS = (('A', Port.A), ('B', Port.B), ('C', Port.C), ('D', Port.D), ('E', Port.E), ('F', Port.F))",
  'MOTORS = (38, 46, 47, 48, 49, 65, 75, 76)',
  "KINDS = ((Motor, 'm'), (ColorSensor, 'c'), (UltrasonicSensor, 'u'), (ForceSensor, 'f'), (ColorDistanceSensor, 'd'))",
  'dev = {}',
  '',
  '# The device id says what it is; if making that kind fails, try each kind in turn',
  'def probe(n, p):',
  '    try:',
  "        i = PUPDevice(p).info()['id']",
  '    except OSError:',
  '        return',
  "    want = 'm' if i in MOTORS else {61: 'c', 62: 'u', 63: 'f', 37: 'd'}.get(i)",
  '    for cls, k in KINDS:',
  '        if want and k != want:',
  '            continue',
  '        try:',
  '            dev[n] = (i, cls(p), k)',
  '            return',
  '        except OSError:',
  '            pass',
  "    dev[n] = (i, None, '')",
  '',
  'def scan(all):',
  '    if all:',
  '        dev.clear()',
  '    for n, p in PORTS:',
  '        if n not in dev:',
  '            probe(n, p)',
  '',
  "cs = lambda c: str(c).replace(',', ' ')",
  '',
  'def read(n, e):',
  '    i, d, k = e',
  "    v = ''",
  "    if k == 'm':",
  '        try:',
  '            ld = d.load()',
  '        except Exception:',
  '            ld = 0',
  "        v = '%d,%d,%d,%d' % (d.angle(), d.speed(), d.stalled(), ld)",
  "    elif k == 'c':",
  '        h = d.hsv()',
  "        v = '%s,%d,%d,%d,%d,%d' % (cs(d.color()), d.reflection(), d.ambient(), h.h, h.s, h.v)",
  "    elif k == 'u':",
  "        v = '%d' % d.distance()",
  "    elif k == 'f':",
  "        v = '%.1f,%d,%.1f' % (d.force(), d.pressed(), d.distance())",
  "    elif k == 'd':",
  "        v = '%s,%d,%d,%d' % (cs(d.color()), d.distance(), d.reflection(), d.ambient())",
  "    return n + '~' + k + '~' + str(i) + '~' + v",
  '',
  'def battery():',
  "    s = '%d,%d' % (hub.battery.voltage(), hub.battery.current())",
  '    try:',
  "        s += ',%d,%d' % (hub.charger.connected(), hub.charger.status())",
  '    except Exception:',
  "        s += ',0,0'",
  '    return s',
  '',
  'def command(c):',
  '    a = c.split()',
  '    if not a:',
  '        return',
  "    m = dev.get(a[1]) if len(a) > 1 else None",
  "    m = m[1] if m and m[2] == 'm' else None",
  "    if a[0] == 'g' and m and len(a) > 2:",
  '        m.run_angle(300, int(a[2]), wait=False)',
  "    elif a[0] == 'z' and m:",
  '        m.reset_angle(0)',
  "    elif a[0] == 's' and m:",
  '        m.stop()',
  "    elif a[0] == 'h':",
  '        hub.imu.reset_heading(0)',
  "    elif a[0] == 'r':",
  '        scan(True)',
  '',
  'kb = poll()',
  'kb.register(stdin)',
  "buf = ''",
  'sw = StopWatch()',
  'scan(True)',
  'last = 0',
  'while True:',
  '    while kb.poll(0):',
  '        ch = stdin.read(1)',
  "        if ch == '\\n':",
  '            command(buf)',
  "            buf = ''",
  '        else:',
  '            buf += ch',
  '    if sw.time() - last > 2000:',
  '        last = sw.time()',
  '        scan(False)',
  '    ports = []',
  '    for n, p in PORTS:',
  '        if n in dev:',
  '            try:',
  '                ports.append(read(n, dev[n]))',
  '            except OSError:',
  '                del dev[n]',
  '    pitch, roll = hub.imu.tilt()',
  "    imu = '%d,%d,%d,%d,%s' % (hub.imu.heading(), pitch, roll, hub.imu.stationary(), cs(hub.imu.up()))",
  "    btn = ' '.join(cs(b) for b in hub.buttons.pressed())",
  "    print('@@D %d|%s|%s|%s|%s' % (sw.time(), battery(), imu, btn, ';'.join(ports)))",
  '    wait(100)'
].join('\n');

const Diag = (() => {
  const $ = (id) => document.getElementById(id);
  const NAMES = {38:'BOOST interactive motor', 46:'Technic L motor', 47:'Technic XL motor', 48:'SPIKE medium motor', 49:'SPIKE large motor',
    65:'SPIKE small motor', 75:'Technic medium angular motor', 76:'Technic large angular motor', 61:'SPIKE color sensor',
    62:'SPIKE ultrasonic sensor', 63:'SPIKE force sensor', 64:'SPIKE 3x3 light matrix', 37:'BOOST color distance sensor', 8:'Powered Up light'};
  const CHG = ['not charging', 'charging', 'charged', 'charger problem'];
  let mpy = null, state = 'off', last = 0;   // off / starting / on
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const short = (s) => String(s).replace(/^(Color|Side|Button)\./, '').toLowerCase();
  // Rough charge from the voltage of the 2-cell SPIKE battery (about 6.8 V empty, 8.3 V full)
  const pct = (mv) => Math.max(0, Math.min(100, Math.round((mv - 6800) / 15)));

  const lego = () => hubLink.connected && hubLink.kind === 'lego';
  const boostr = () => hubLink.connected && !!hubLink.boostr;

  function msg(t) { $('diagMsg').textContent = t; }
  function ui() {
    const lg = lego(), bx = boostr();
    $('diagRun').hidden = lg || bx;
    ['diagHeading', 'diagScan'].forEach(id => { $(id).hidden = lg; });
    $('diagCal').hidden = !bx;
    $('diagRun').textContent = state === 'off' ? 'Start live view' : 'Stop live view';
    $('diagRun').disabled = !hubLink.connected;
    $('diagBody').classList.toggle('stale', lg ? !hubLink.snap : bx ? !hubLink.tele : state !== 'on');
    if (!hubLink.connected) msg('Connect the hub first.');
    else if (lg) msg('Live. LEGO hubs send these without a program, so nothing on the hub is stopped.');
    else if (bx) msg('Live from the BOOSTR firmware: no program needed, and it keeps going while a program runs.');
    else if (state === 'off') msg('Starting live view stops the program on the hub.');
    if (bx) rate();
  }
  // How often the hub sends readings. LEGO: 100 ms while the popout is open, else 250 ms (for the slot and battery).
  // BOOSTR firmware: 100 ms while it is open, else off.
  function rate() {
    const open = !$('diag').hidden;
    if (lego()) hubLink.subscribe(open ? 100 : 250).catch(() => {});
    else if (boostr()) hubLink.telemetry(open ? 100 : 0, 3).catch(() => {});
  }

  async function start() {
    if (!hubLink.connected || lego()) return;
    state = 'starting'; ui(); msg('Starting...');
    try {
      if (!mpy) mpy = await compilePy(DIAG_PY, 'diag.py');
      await hubLink.downloadAndRun(mpy);
    } catch (e) { state = 'off'; ui(); msg('Could not start: ' + e.message); }
  }
  async function stop() { try { await hubLink.stop(); } catch (e) {} }
  // c: "g A 90" turn, "z A" angle = 0, "s A" stop, "h" heading = 0, "r" rescan. BOOSTR firmware takes them as commands.
  function send(c) {
    if (boostr()) {
      const [a, n, x] = c.split(' ');
      hubLink.liveControl({g:1, z:2, s:3, h:4, r:5}[a], Math.max(0, 'ABCDEF'.indexOf(n)), +x || 0)
        .catch(e => msg(hubLink.running ? 'Stop the program on the hub to use these buttons.' : 'Command failed: ' + e.message));
      return;
    }
    if (state === 'on') hubLink.writeStdin(c + '\n').catch(e => msg('Command failed: ' + e.message));
  }

  // Called by app.js for the hub's running events. Returns true when the event belongs to live view.
  function running(r) {
    if (r && state === 'starting') { state = 'on'; ui(); msg('Live.'); return true; }
    // while starting, a "stopped" event is the program that was running before
    if (!r && state === 'on') { state = 'off'; ui(); msg('Live view stopped.'); return true; }
    return false;
  }
  function lost() { state = 'off'; ui(); }
  function status(flags) {
    const w = [];
    if (flags & 1) w.push('battery low');
    if (flags & 2) w.push('battery too low, hub shutting down');
    if (flags & 4) w.push('battery current too high');
    $('diagFlags').textContent = w.length ? '⚠ ' + w.join(', ') : '';
  }

  // ---------- readings ----------
  const row = (k, v, cls) => '<div class="dg-row' + (cls ? ' ' + cls : '') + '"><span>' + k + '</span><b>' + v + '</b></div>';
  function portCard(n, k, id, v) {
    const name = NAMES[id] || (k ? 'device' : 'unknown device') + ' (id ' + id + ')';
    let h = '', bad = false;
    if (k === 'm') {
      const [ang, spd, st, ld] = v.map(Number); bad = !!st;
      h = row('angle', ang + '°') + row('speed', spd + ' °/s (' + Math.round(spd / 6) + ' rpm)') + row('load', ld + ' mNm') +
        row('stalled', st ? 'STALLED' : 'no', st ? 'dg-bad' : '') +
        '<div class="dg-acts"><button data-c="g ' + n + ' -90">−90°</button><button data-c="g ' + n + ' 90">+90°</button>' +
        '<button data-c="z ' + n + '">angle = 0</button><button data-c="s ' + n + '">stop</button></div>';
    } else if (k === 'c') {
      h = row('color', esc(short(v[0]))) + row('reflection', v[1] + ' %') + row('ambient', v[2] + ' %') + row('hsv', v[3] + ', ' + v[4] + ', ' + v[5]);
    } else if (k === 'u') {
      const d = +v[0]; h = row('distance', d >= 2000 ? 'nothing in range' : d + ' mm');
    } else if (k === 'f') {
      h = row('force', v[0] + ' N') + row('pressed', v[1] === '1' ? 'yes' : 'no') + row('travel', v[2] + ' mm');
    } else if (k === 'd') {
      h = row('color', esc(short(v[0]))) + row('distance', v[1] + ' %') + row('reflection', v[2] + ' %') + row('ambient', v[3] + ' %');
    } else h = row('readings', 'not supported here');
    return card(n, name, h, bad);
  }
  const card = (n, name, h, bad) => '<div class="dg-card' + (bad ? ' dg-alarm' : '') + '"><div class="dg-port">' + n + '</div><div class="dg-name">' +
    (RobotPorts.name(n) ? '<b>' + esc(RobotPorts.name(n)) + '</b> · ' : '') + esc(name) + '</div>' + h + '</div>';
  const emptyCard = (n) => '<div class="dg-card dg-empty"><div class="dg-port">' + n + '</div><div class="dg-name">nothing plugged in</div></div>';

  // LEGO cards (device notification layouts in spikelink.js _onDevice). Units to check on a hub: force 0-100 is
  // taken as decinewtons like the shim's ForceSensor, motor speed as % of top speed, IMU angles as degrees.
  const NA = '—', FACES = ['top', 'front', 'right', 'bottom', 'back', 'left'];
  const LCOL = ['black', 'magenta', 'violet', 'blue', 'cyan', 'cyan', 'green', 'yellow', 'orange', 'red', 'white'];
  function legoCard(n, d) {
    let h;
    if (d.k === 'm') {
      h = row('angle', d.pos + '°') + row('speed', d.speed + ' % of top speed') + row('power', Math.round(d.power / 100) + ' %') +
        row('load', NA) + row('stalled', NA);
    } else if (d.k === 'c') {
      h = row('color', LCOL[d.color] || 'none') + row('reflection', NA) + row('ambient', NA) + row('hsv', NA) + row('rgb', d.rgb.join(', '));
    } else if (d.k === 'u') {
      h = row('distance', d.dist < 0 ? 'nothing in range' : d.dist + ' mm');
    } else if (d.k === 'f') {
      h = row('force', (d.force / 10).toFixed(1) + ' N') + row('pressed', d.pressed ? 'yes' : 'no') + row('travel', NA);
    } else h = row('readings', 'not supported here');
    return card(n, NAMES[d.id] || 'device (id ' + d.id + ')', h, false);
  }
  // Called by app.js for every device notification; draws only while the popout is open
  function devices(h) {
    if (h !== hubLink || $('diag').hidden || !h.snap) return;
    const now = Date.now();
    if (now - last < 90) return;
    last = now;
    const s = h.snap, i = s.imu;
    $('diagBody').classList.remove('stale');
    $('diagHub').innerHTML =
      row('battery', s.battery != null ? '≈' + s.battery + ' %' : NA, s.battery != null && s.battery < 15 ? 'dg-bad' : '') +
      row('current', NA) + row('charger', NA) +
      row('heading', i ? -i.yaw + '°' : NA) + row('tilt', i ? 'pitch ' + i.pitch + '°, roll ' + i.roll + '°' : NA) +
      row('moving', NA) + row('top side', i ? FACES[i.up] || NA : NA) + row('buttons', NA) + row('running for', NA);
    $('diagPorts').innerHTML = 'ABCDEF'.split('').map(n => s.ports[n] ? legoCard(n, s.ports[n]) : emptyCard(n)).join('');
  }
  // BOOSTR firmware readings (hub.js _teleHub / _telePorts). Hub and port packets arrive apart, so draw once after both.
  const SIDES = ['top', 'bottom', 'left', 'right', 'front', 'back'], BTNS = ['left', 'center', 'right', 'bluetooth'];
  let teleT = null;
  function telemetry(h) {
    if (h !== hubLink || $('diag').hidden || teleT) return;
    teleT = setTimeout(() => { teleT = null; drawTele(h); }, 40);
  }
  // The same values the live view program prints, so portCard draws both.
  // BOOSTR color ids (not the same as LEGO's LCOL from 5 on); 0xFF is none.
  const BCOL = ['black', 'magenta', 'violet', 'blue', 'cyan', 'spring green', 'green', 'yellow', 'orange', 'red', 'white', 'gray', 'brown'];
  function teleValues(p) {
    const col = (c) => BCOL[c] || 'none';
    if (p.k === 'm') return [p.angle, p.speed, p.flag ? 1 : 0, p.load];
    if (p.k === 'c') return [col(p.color), p.refl, p.amb, p.h, p.s, p.v];
    if (p.k === 'u') return [p.dist];
    if (p.k === 'f') return [p.force.toFixed(1), p.flag ? '1' : '0', p.travel.toFixed(1)];
    if (p.k === 'd') return [col(p.color), p.dist, p.refl, p.amb];
    return [];
  }
  function drawTele(h) {
    const s = h.tele;
    if (!s || h !== hubLink || $('diag').hidden) return;
    $('diagBody').classList.remove('stale');
    const b = s.hub;
    if (b) {
      const btn = BTNS.filter((_, i) => b.buttons & (1 << i)), one = (x) => x.toFixed(1);
      $('diagHub').innerHTML =
        row('battery', (b.mv / 1000).toFixed(2) + ' V · ' + b.pct + ' %', b.mv < 7000 ? 'dg-bad' : '') +
        row('current', b.ma + ' mA') + row('charger', b.charger & 0x80 ? CHG[b.charger & 0x7f] || 'connected' : 'not connected') +
        row('heading', one(b.heading) + '°') + row('tilt', 'pitch ' + one(b.pitch) + '°, roll ' + one(b.roll) + '°') +
        row('acceleration', b.accel.join(', ') + ' mm/s²') + row('rotation', b.gyro.map(one).join(', ') + ' °/s') +
        row('moving', b.still ? 'no (still)' : 'yes') + row('top side', SIDES[b.up] || NA) +
        row('buttons', btn.length ? btn.join(', ') : 'none') +
        row('program', b.prog === 0xFF ? 'none running · slot ' + b.slot + ' selected' : 'slot ' + b.prog + ' · ' + (b.runMs / 1000).toFixed(1) + ' s');
    }
    $('diagPorts').innerHTML = 'ABCDEF'.split('').map(n => s.ports[n] ? portCard(n, s.ports[n].k, s.ports[n].id, teleValues(s.ports[n])) : emptyCard(n)).join('');
  }

  function data(line) {
    if (state !== 'on') return;
    const now = Date.now();
    if (now - last < 90) return;   // the screen doesn't need more than about 10 updates a second
    last = now;
    const [t, bat, imu, btn, ports] = line.slice(4).split('|');
    if (ports === undefined) return;
    const [mv, ma, chOn, chSt] = bat.split(',').map(Number), [hd, pitch, roll, still, up] = imu.split(',');
    $('diagHub').innerHTML =
      row('battery', (mv / 1000).toFixed(2) + ' V · ≈' + pct(mv) + ' %', mv < 7000 ? 'dg-bad' : '') +
      row('current', ma + ' mA') + row('charger', chOn ? CHG[chSt] || 'connected' : 'not connected') +
      row('heading', hd + '°') + row('tilt', 'pitch ' + pitch + '°, roll ' + roll + '°') +
      row('moving', still === '1' ? 'no (still)' : 'yes') + row('top side', esc(short(up))) +
      row('buttons', btn ? esc(btn.split(' ').map(short).join(', ')) : 'none') + row('running for', (t / 1000).toFixed(1) + ' s');
    const seen = {};
    (ports ? ports.split(';') : []).forEach(p => { const [n, k, id, v] = p.split('~'); seen[n] = portCard(n, k, +id, (v || '').split(',')); });
    $('diagPorts').innerHTML = 'ABCDEF'.split('').map(n => seen[n] || emptyCard(n)).join('');
  }

  // ---------- popout ----------
  function init() {
    $('diagBtn').onclick = () => { $('diag').hidden = !$('diag').hidden; ui(); rate(); last = 0; if (lego()) devices(hubLink); if (boostr()) drawTele(hubLink); };
    $('diagClose').onclick = () => { $('diag').hidden = true; rate(); };
    $('diagRun').onclick = () => state === 'off' ? start() : stop();
    $('diagHeading').onclick = () => send('h');
    $('diagScan').onclick = () => send('r');
    $('diagCal').onclick = () => {
      if (hubLink.running) { msg('Stop the program on the hub to calibrate the gyro.'); return; }
      hubLink.calibrateImu().then(() => msg('Calibrating the gyro: keep the hub still on the table for a few seconds.'))
        .catch(e => msg('Calibrating failed: ' + e.message + ' (the hub has to be still)'));
    };
    $('diagPorts').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) send(b.dataset.c); };
    // Drag by the title bar; the place is remembered
    const box = $('diag'), head = box.querySelector('.dg-head'), pos = AppSettings.get('diag.pos', null);
    if (pos) { box.style.left = pos[0] + 'px'; box.style.top = pos[1] + 'px'; box.style.right = 'auto'; }
    head.onpointerdown = (e) => {
      if (e.target.closest('button')) return;
      const r = box.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      const mv = (ev) => {
        const x = Math.max(0, Math.min(window.innerWidth - 80, ev.clientX - dx)), y = Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - dy));
        box.style.left = x + 'px'; box.style.top = y + 'px'; box.style.right = 'auto';
      };
      const upF = () => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', upF);
        AppSettings.set('diag.pos', [parseInt(box.style.left) || 0, parseInt(box.style.top) || 0]);
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', upF);
    };
    ui();
  }

  return {init, data, devices, telemetry, running, lost, status, ui, get active() { return state !== 'off'; }};
})();
