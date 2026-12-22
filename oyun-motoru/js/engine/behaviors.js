/*
 * Davranışlar: nesnenin üstüne sürüklenip bırakılan hazır yetenekler.
 *
 *   params : [anahtar, etiket, tür, varsayılan, { min, max, step, unit, options, own, when }]
 *            own → değer kopyaya özeldir (tabelanın yazısı, kapının gideceği yer).
 *            when(p) → ayar yalnızca bu koşulda gösterilir.
 *   setup  : editörde eklenince nesnenin rolünü ve fiziğini uygun hale getirir.
 *   pad    : dokunmatik ekranda hangi düğmelerin gerektiği.
 *   init / update / touch / leave / launch / under / over : oyun sırasında çağrılır;
 *            p ayarlar, s o kopyanın durumu, g oyun.
 */
OM.engine('behaviors', function (OM) {
  'use strict';
  const { DEG, TAU, clamp, approach, rand, pick, lerp } = OM.util;
  const { schemes } = OM.input;
  const defs = {}, order = [];

  const groups = [
    ['kontrol', 'Oyuncu kontrolü'], ['hareket', 'Kendi kendine hareket'], ['etki', 'Temas ve etki'],
    ['uretim', 'Ateş ve üretim'], ['dunya', 'Dünya ve görünüm'],
  ];
  const add = (id, group, name, icon, hint, params, o = {}) => {
    defs[id] = { id, group, name, icon, hint, params, ...o };
    order.push(id);
  };
  /** Varsayılanlar < nesnenin ayarı < kopyaya özel ayar. */
  const resolve = (beh, item) => {
    const out = {}, own = item && item.p && item.p[beh.id];
    for (const [key, , , def] of defs[beh.id].params) out[key] = (own && own[key]) ?? (beh.p && beh.p[key]) ?? def;
    return out;
  };

  const KEYS = ['keys', 'Tuşlar', 'choice', 'hepsi', { options: [['hepsi', 'Oklar ve WASD'], ['oklar', 'Yalnızca oklar'], ['wasd', 'Yalnızca WASD']] }];
  const HOW = { hepsi: 'Oklar ya da WASD', oklar: 'Ok tuşları', wasd: 'WASD' };
  const speedOf = (def, extra) => ['speed', 'Hız', 'num', def, { min: 0, max: 2000, step: 10, unit: 'px/sn', ...extra }];
  const axis = (inp, neg, pos) => (inp.isDown(pos) ? 1 : 0) - (inp.isDown(neg) ? 1 : 0);
  const moving = (self, v) => self.animate(Math.abs(v) > 16 ? 'run' : 'idle', Math.abs(v) > 16 ? clamp(Math.abs(v) / (self.w * 1.9), 0.7, 4) : 0.7);
  const asPlayer = (type, body) => { type.role = 'oyuncu'; Object.assign(type.body, { kind: 'dynamic', rotates: false }, body); };
  const mover = (type) => { if (type.body.kind === 'none') type.body.kind = 'sensor'; };

  /* ================= Oyuncu kontrolü ================= */

  add('platformer', 'kontrol', 'Koş ve zıpla', 'run', 'Oklar ya da WASD ile koşar, boşlukla zıplar. Merdivene tırmanır, suda yüzer.', [
    speedOf(260),
    ['jump', 'Zıplama yüksekliği', 'num', 140, { min: 0, max: 800, step: 10, unit: 'px' }],
    ['extra', 'Havada ek zıplama', 'num', 0, { min: 0, max: 9, step: 1, unit: 'kez' }],
    ['wall', 'Duvardan zıplayabilsin', 'bool', false],
    ['auto', 'Durmadan kendisi koşsun', 'bool', false],
    KEYS,
  ], {
    control: true,
    setup: (type) => asPlayer(type, { friction: 0, bounce: 0 }),
    pad: (p) => (p.auto ? ['jump'] : ['left', 'right', 'jump']),
    help: (p) => (p.auto ? '' : `${HOW[p.keys]}: koş, `) + `${p.keys === 'wasd' ? 'W' : p.keys === 'oklar' ? 'Yukarı ok' : 'Boşluk'}: zıpla`,
    init(self, p, s) { Object.assign(s, { coyote: 0, buffer: 0, extra: 0, wallT: 0, wallDir: 0, lock: 0, airT: 0, g0: self.body.gravity, climb: false, rising: false }); },
    update(self, p, s, dt, g) {
      const b = self.body, inp = g.input, k = schemes[p.keys] || schemes.hepsi;
      const G = g.world.gravity * s.g0, speed = p.speed * self.boost.speed;
      const J = Math.sqrt(2 * Math.max(G, 0) * p.jump * self.boost.jump);
      let dir = p.auto ? 1 : axis(inp, k.left, k.right);
      const up = inp.isDown(k.up), down = inp.isDown(k.down);
      const wet = self.inside('liquid'), rung = self.inside('ladder');
      if (inp.wasPressed(k.jump) || (p.auto && g.pointer.pressed)) s.buffer = 0.12; else s.buffer -= dt;
      if (s.lock > 0) { s.lock -= dt; dir = 0; }
      if (dir) self.flip = dir < 0;

      if (rung && !s.climb && ((up && b.maxY > rung.body.minY + 6) || (down && !b.ground && b.maxY < rung.body.maxY - 6) || (inp.wasPressed(k.down) && b.maxY < rung.body.minY + 24))) s.climb = true;
      if (s.climb && (!rung || inp.wasPressed('space'))) { s.climb = false; b.gravity = s.g0; s.coyote = rung ? 0.1 : 0; }
      if (s.climb) {
        let v = ((down ? 1 : 0) - (up ? 1 : 0)) * speed * 0.62;
        if (v < 0 && b.maxY + v * dt < rung.body.minY + 1) v = 0;     // merdivenin tepesinde dur
        b.gravity = 0; b.vy = v; b.vx = dir * speed * 0.55; b.drop = 0.1; s.buffer = 0;
        if (b.ground && down && b.maxY > rung.body.minY + 24) s.climb = false;
        moving(self, Math.hypot(b.vx, b.vy));
        return;
      }

      const on = b.ground && self.air <= 0 ? b.ground : null;
      if (on) { s.coyote = 0.09; s.extra = p.extra; s.rising = false; } else s.coyote -= dt;
      if (p.wall && !on && b.wall && b.wall === dir) { s.wallT = 0.12; s.wallDir = b.wall; if (b.vy > 130) b.vy = 130; } else s.wallT -= dt;

      let v = b.vx;
      if (on && !wet) {
        // Hızı yüzey boyunca ver ve zemine hafifçe bastır: yokuşta kaymaz, tepede uçmaz.
        const tx = -b.gny, ty = b.gnx, slick = on.friction < 0.1;
        v = (b.vx - on.vx) * tx + (b.vy - on.vy) * ty;
        v = approach(v, dir * speed, (slick ? 380 : dir ? 2600 : 3200) * dt);
        b.vx = on.vx + tx * v - b.gnx * 40; b.vy = on.vy + ty * v - b.gny * 40;
        b.gravity = 0;
        if (s.airT > 0.22) { self.squash = 0.2; g.effect('toz', self.x, b.maxY, '', 0.8); }
        s.airT = 0;
        if (on.oneWay && inp.wasPressed(k.down)) { b.drop = 0.25; b.gravity = s.g0; }
      } else {
        b.vx = v = approach(b.vx, dir * speed * (wet ? 0.7 : 1), (dir ? 1900 : s.lock > 0 ? 0 : 900) * dt);
        b.gravity = wet ? s.g0 * 0.28 : s.g0 * (b.vy > 0 ? 1.25 : 1);
        b.vy = Math.min(b.vy, wet ? 150 : 900);
        s.airT += dt;
      }

      if (s.buffer > 0 && J > 0) {
        let vy = 0;
        if (wet) vy = J * 0.62;
        else if (s.coyote > 0) vy = J - Math.min(on ? on.vy : 0, 0);
        else if (s.wallT > 0) { vy = J * 0.95; b.vx = -s.wallDir * speed * 1.05; self.flip = s.wallDir > 0; s.lock = 0.15; s.wallT = 0; }
        else if (s.extra > 0) { vy = J * 0.92; s.extra--; }
        if (vy) {
          s.buffer = s.coyote = 0; s.rising = true;
          b.gravity = s.g0; self.launch(-vy);
          g.sound('ziplama'); if (!wet) g.effect('toz', self.x, b.maxY, '', 0.6);
        }
      }
      if (s.rising && b.vy < -60 && !inp.isDown(k.jump) && !(p.auto && g.pointer.down)) { b.vy *= 0.5; s.rising = false; }

      if (s.airT > 0.07) self.animate(b.vy < 0 ? 'jump' : 'fall', 1); else moving(self, v);
    },
  });

  add('topdown', 'kontrol', 'Dört yöne yürü', 'move', 'Tepeden görünen oyunlar için: dört yöne ve çapraz yürür.', [
    speedOf(210),
    ['turn', 'Gittiği yöne dönsün', 'bool', false],
    KEYS,
  ], {
    control: true,
    setup: (type) => asPlayer(type, { gravity: 0, friction: 0, bounce: 0 }),
    pad: () => ['left', 'right', 'up', 'down'],
    help: (p) => `${HOW[p.keys]}: yürü`,
    update(self, p, s, dt, g) {
      const b = self.body, k = schemes[p.keys] || schemes.hepsi;
      const ix = axis(g.input, k.left, k.right), iy = axis(g.input, k.up, k.down), l = Math.hypot(ix, iy) || 1;
      const v = p.speed * self.boost.speed;
      b.gravity = 0;
      b.vx = approach(b.vx, (ix / l) * v, 2400 * dt); b.vy = approach(b.vy, (iy / l) * v, 2400 * dt);
      if (p.turn) { if (ix || iy) self.turnTo(Math.atan2(iy, ix) / DEG, 720 * dt); } else if (ix) self.flip = ix < 0;
      moving(self, Math.hypot(b.vx, b.vy));
    },
  });

  add('thruster', 'kontrol', 'Gaz ver ve dön', 'rocket', 'Uzay gemisi ya da araba: yan tuşlar döndürür, yukarı gaz verir.', [
    ['speed', 'En yüksek hız', 'num', 380, { min: 20, max: 2000, step: 10, unit: 'px/sn' }],
    ['turn', 'Dönüş', 'num', 190, { min: 20, max: 720, step: 10, unit: '°/sn' }],
    ['grip', 'Yol tutuşu (araba için artır)', 'num', 0, { min: 0, max: 100, step: 5, unit: '%' }],
    KEYS,
  ], {
    control: true,
    setup: (type) => asPlayer(type, { gravity: 0, friction: 0.2, bounce: 0.3 }),
    pad: () => ['left', 'right', 'up', 'down'],
    help: (p) => `${HOW[p.keys]}: dön ve gaz ver`,
    update(self, p, s, dt, g) {
      const b = self.body, k = schemes[p.keys] || schemes.hepsi, max = p.speed * self.boost.speed;
      const head = () => (self.angle + self.heading) * DEG;
      let c = Math.cos(head()), n = Math.sin(head());
      const along = b.vx * c + b.vy * n, turn = axis(g.input, k.left, k.right), gas = axis(g.input, k.down, k.up);
      self.angle += turn * p.turn * dt * (p.grip > 0 ? clamp(along / 110, -1, 1) : 1);
      c = Math.cos(head()); n = Math.sin(head());
      const power = max * 1.5 * (gas < 0 ? 0.6 : 1);
      b.vx += c * gas * power * dt; b.vy += n * gas * power * dt;
      const slow = 1 / (1 + dt * (gas ? 1.5 : p.grip > 0 ? 1.6 : 0.5));
      b.vx *= slow; b.vy *= slow;
      if (p.grip > 0) {
        const side = (-b.vx * n + b.vy * c) * Math.min((p.grip / 100) * 12 * dt, 1);
        b.vx += n * side; b.vy -= c * side;
      }
      self.animate('idle', gas > 0 ? 6 : 2);
      if (gas > 0 && self.type.sprite === 'ship' && (s.t = (s.t || 0) + dt) > 0.05) { s.t = 0; g.effect('duman', self.x - c * self.h * 0.55, self.y - n * self.h * 0.55, '#ffb347', 0.28); }
    },
  });

  add('follow', 'kontrol', 'İmleci izle', 'pointer', 'Fareyi ya da parmağı izler, istersen oklarla da gider. Raket için birebir.', [
    ['axis', 'Yön', 'choice', 'x', { options: [['x', 'Yalnızca sağa sola'], ['y', 'Yalnızca yukarı aşağı'], ['xy', 'Her yöne']] }],
    ['speed', 'En yüksek hız', 'num', 900, { min: 20, max: 4000, step: 20, unit: 'px/sn' }],
    KEYS,
  ], {
    control: true,
    setup: (type) => { type.role = 'oyuncu'; if (type.body.kind === 'none') type.body.kind = 'static'; type.body.gravity = 0; },
    pad: (p) => (p.axis === 'x' ? ['left', 'right'] : p.axis === 'y' ? ['up', 'down'] : []),
    help: () => 'Fareyi ya da parmağını oynat',
    update(self, p, s, dt, g) {
      const inp = g.input, k = schemes[p.keys] || schemes.hepsi, ptr = g.pointer, byPointer = ptr.used && ptr.stamp > inp.keyStamp, max = p.speed * self.boost.speed;
      const go = (on, neg, pos, at, to) => (!on ? 0 : byPointer ? clamp((to - at) / dt, -max, max) : axis(inp, neg, pos) * max * 0.62);
      self.vx = go(p.axis !== 'y', k.left, k.right, self.x, ptr.x);
      self.vy = go(p.axis !== 'x', k.up, k.down, self.y, ptr.y);
    },
  });

  add('flap', 'kontrol', 'Kanat çırp', 'wing', 'Boşluk, tık ya da dokunuşla havalanır; bırakınca düşer.', [
    ['jump', 'Çırpma gücü', 'num', 72, { min: 10, max: 400, step: 2, unit: 'px' }],
    ['speed', 'İleri hız', 'num', 0, { min: 0, max: 1000, step: 10, unit: 'px/sn' }],
    ['tilt', 'Burnunu eğsin', 'bool', true],
  ], {
    control: true,
    setup: (type) => asPlayer(type, {}),
    pad: () => ['jump'],
    help: () => 'Boşluk ya da dokunuş: kanat çırp',
    update(self, p, s, dt, g) {
      const b = self.body;
      if (p.speed) b.vx = p.speed * self.boost.speed;
      if (g.input.wasPressed(schemes.hepsi.jump) || g.pointer.pressed) {
        b.vy = -self.leap(p.jump);
        g.sound('ziplama'); s.flapT = 0.25;
      }
      s.flapT = (s.flapT || 0) - dt;
      if (p.tilt) self.angle = lerp(self.angle, clamp(b.vy * 0.07, -24, 70), Math.min(dt * 9, 1));
      self.animate(self.sprite && self.sprite.frames.jump ? (s.flapT > 0 ? 'jump' : 'fall') : 'idle', s.flapT > 0 ? 5 : 1.6);
    },
  });

  add('drag', 'kontrol', 'Tutup sürükle', 'hand', 'Oyuncu bunu fareyle ya da parmakla tutup taşıyabilir, fırlatabilir.', [
    ['axis', 'Yön', 'choice', 'xy', { options: [['xy', 'Her yöne'], ['x', 'Yalnızca sağa sola'], ['y', 'Yalnızca yukarı aşağı']] }],
    ['back', 'Bırakınca yerine dönsün', 'bool', false],
  ], {
    setup: mover,
    init(self, p, s) { s.x = self.x; s.y = self.y; },
    update(self, p, s, dt, g) {
      const ptr = g.pointer, dyn = self.body.type === 2;
      if (ptr.pressed && !g.grabbed && self.hit(ptr.x, ptr.y, 8)) { s.on = true; g.grabbed = self; s.dx = self.x - ptr.x; s.dy = self.y - ptr.y; }
      if (s.on && !ptr.down) { s.on = false; g.grabbed = null; if (!dyn) self.vx = self.vy = 0; }
      if (s.on) {
        const k = dyn ? 14 : 1 / dt;
        self.vx = p.axis === 'y' ? 0 : clamp((ptr.x + s.dx - self.x) * k, -2400, 2400);
        self.vy = p.axis === 'x' ? 0 : clamp((ptr.y + s.dy - self.y) * k, -2400, 2400);
      } else if (p.back) { self.vx = (s.x - self.x) * 8; self.vy = (s.y - self.y) * 8; }
    },
  });

  add('sling', 'kontrol', 'Çek ve fırlat', 'sling', 'Sapan: geriye çekip bırakınca fırlar.', [
    ['power', 'Güç', 'num', 9, { min: 1, max: 30, step: 0.5 }],
    ['max', 'En uzun çekiş', 'num', 120, { min: 20, max: 400, step: 10, unit: 'px' }],
    ['again', 'Durunca yerine dönsün', 'bool', true],
    ['var', 'Her atışta azalacak değişken', 'var', ''],
  ], {
    control: true,
    setup: (type) => { type.role = 'oyuncu'; Object.assign(type.body, { kind: 'dynamic', rotates: true }); },
    help: () => 'Tut, geriye çek, bırak',
    init(self, p, s) { Object.assign(s, { mode: 'wait', x: self.x, y: self.y, g0: self.body.gravity, t: 0, still: 0 }); },
    update(self, p, s, dt, g) {
      const b = self.body, ptr = g.pointer;
      if (s.mode === 'fly') {
        s.t += dt; b.gravity = s.g0;
        s.still = Math.hypot(b.vx, b.vy) < 26 ? s.still + dt : 0;
        const lost = self.x < -80 || self.x > g.scene.world.w + 80 || self.y > g.scene.world.h + 80;
        if (p.again && (s.still > 0.7 || s.t > 7 || lost)) {
          g.effect('pirilti', self.x, self.y);
          self.moveTo(s.x, s.y); self.angle = 0; b.va = 0; s.mode = 'wait'; s.t = s.still = 0;
        }
        if (s.mode === 'fly') return;
      }
      b.gravity = 0; b.va = 0;
      const empty = p.var && g.getVar(p.var) <= 0;
      if (s.mode === 'wait' && ptr.pressed && !empty && self.hit(ptr.x, ptr.y, 26)) s.mode = 'pull';
      let tx = s.x, ty = s.y;
      if (s.mode === 'pull') {
        const dx = ptr.x - s.x, dy = ptr.y - s.y, d = Math.hypot(dx, dy) || 1, r = Math.min(d, p.max);
        tx += (dx / d) * r; ty += (dy / d) * r;
        if (!ptr.down) {
          if (r > 14) {
            s.mode = 'fly'; s.t = 0; b.gravity = s.g0;
            self.air = 0.1; b.vx = (s.x - self.x) * p.power; b.vy = (s.y - self.y) * p.power;
            if (p.var) g.addVar(p.var, -1);
            g.sound('yay'); return;
          }
          s.mode = 'wait';
        }
      }
      b.vx = clamp((tx - self.x) / dt, -1800, 1800); b.vy = clamp((ty - self.y) / dt, -1800, 1800);
    },
    under(c, self, p, s, g) {
      if (s.mode !== 'pull') return;
      c.lineCap = 'round'; c.strokeStyle = '#5a3520'; c.lineWidth = 7;
      c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(self.x, self.y); c.stroke();
      const vx = (s.x - self.x) * p.power, vy = (s.y - self.y) * p.power, G = g.world.gravity * s.g0;
      for (let i = 1; i <= 14; i++) {
        const t = i * 0.055;
        c.beginPath(); c.arc(self.x + vx * t, self.y + vy * t + (G * t * t) / 2, 5.5 - i * 0.26, 0, TAU);
        c.fillStyle = 'rgba(255,255,255,.92)'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = 'rgba(26,40,56,.7)'; c.stroke();
      }
    },
  });

  /* ================= Kendi kendine hareket ================= */

  add('patrol', 'hareket', 'Devriye gez', 'patrol', 'Sağa sola yürür; duvara ya da uçuruma gelince döner.', [
    speedOf(80),
    ['dist', 'En çok uzaklaşsın', 'num', 0, { min: 0, max: 3000, step: 10, unit: 'px (0: sınırsız)' }],
    ['edge', 'Uçurumda dönsün', 'bool', true],
  ], {
    setup: mover,
    init(self, p, s) { s.dir = self.flip ? -1 : 1; s.x = self.x; s.wait = 0; },
    update(self, p, s, dt, g) {
      const b = self.body, ahead = self.x + s.dir * (self.halfW + 4), falls = b.type === 2 && g.world.gravity * b.gravity > 0;
      s.wait -= dt;
      const wall = b.wall === s.dir || (b.type !== 2 && g.world.solidAt(ahead, self.y, b));
      const edge = p.edge && falls && b.ground && g.world.dropDistance(ahead, b.maxY - 6, 34, b) === Infinity;
      const far = p.dist > 0 && (self.x - s.x) * s.dir > p.dist;
      const out = (self.x - self.halfW <= 0 && s.dir < 0) || (self.x + self.halfW >= g.scene.world.w && s.dir > 0);
      if (s.wait <= 0 && (wall || edge || far || out)) { s.dir = -s.dir; s.wait = 0.12; }
      self.flip = s.dir < 0;
      self.vx = s.dir * p.speed;
      moving(self, p.speed);
    },
  });

  add('chase', 'hareket', 'Kovala', 'chase', 'Yaklaşanı kovalar. "Kaç" seçilirse ondan uzaklaşır.', [
    ['who', 'Kimi', 'who', '@oyuncu'],
    speedOf(130),
    ['range', 'Fark etme mesafesi', 'num', 340, { min: 0, max: 4000, step: 20, unit: 'px' }],
    ['mode', 'Ne yapsın', 'choice', 'kovala', { options: [['kovala', 'Kovalasın'], ['kac', 'Kaçsın']] }],
    ['turn', 'Hedefe dönsün', 'bool', false],
  ], {
    setup: mover,
    update(self, p, s, dt, g) {
      const o = g.nearest(self, p.who), b = self.body, walks = b.type === 2 && g.world.gravity * b.gravity > 0;
      const d = o ? Math.hypot(o.x - self.x, o.y - self.y) : Infinity, on = o && !o.dead && d < p.range;
      s.on = on;
      let vx = 0, vy = 0;
      if (on && d > 4) { const k = (p.mode === 'kac' ? -p.speed : p.speed) / d; vx = (o.x - self.x) * k; vy = (o.y - self.y) * k; }
      if (walks) { vx = Math.abs(vx) > p.speed * 0.12 ? Math.sign(vx) * p.speed : 0; b.vx = approach(b.vx, vx, 900 * dt); }
      else if (on || !self.has('patrol', 'oscillate', 'velocity', 'wander')) { self.vx = approach(self.vx, vx, 700 * dt); self.vy = approach(self.vy, vy, 700 * dt); }
      if (on && p.turn) self.turnTo(Math.atan2(vy, vx) / DEG, 420 * dt); else if (Math.abs(vx) > 8) self.flip = vx < 0;
      moving(self, vx || vy);
    },
  });

  add('oscillate', 'hareket', 'Git gel', 'oscillate', 'İki nokta arasında gidip gelir. Hareketli platform ve uçan düşman için.', [
    ['dx', 'Yatay yol', 'num', 160, { min: -4000, max: 4000, step: 10, unit: 'px', own: true }],
    ['dy', 'Dikey yol', 'num', 0, { min: -4000, max: 4000, step: 10, unit: 'px', own: true }],
    ['time', 'Gidiş dönüş süresi', 'num', 4, { min: 0.2, max: 60, step: 0.1, unit: 'sn' }],
  ], {
    setup: mover,
    init(self, p, s) { s.x = self.x; s.y = self.y; s.t = 0; },
    update(self, p, s, dt) {
      s.t += dt;
      const u = (1 - Math.cos((s.t * TAU) / Math.max(p.time, 0.1))) / 2;
      self.vx = (s.x + p.dx * u - self.x) / dt; self.vy = (s.y + p.dy * u - self.y) / dt;
      if (self.role === 'dusman' && Math.abs(self.vx) > 12) self.flip = self.vx < 0;
    },
    guide: (p) => [p.dx, p.dy],
  });

  add('velocity', 'hareket', 'Düz git', 'arrow', 'Hep aynı yönde, aynı hızla ilerler.', [
    ['dir', 'Yön', 'choice', 'sol', { options: [['sol', 'Sola'], ['sag', 'Sağa'], ['yukari', 'Yukarı'], ['asagi', 'Aşağı'], ['bakis', 'Baktığı yöne'], ['oyuncu', 'Oyuncuya doğru'], ['rastgele', 'Rastgele']] }],
    speedOf(180),
  ], {
    setup: mover,
    init(self, p, s, g) {
      const a = p.dir === 'rastgele' ? rand(0, 360) : g.direction(self, p.dir);
      s.vx = Math.cos(a * DEG) * p.speed; s.vy = Math.sin(a * DEG) * p.speed;
    },
    update(self, p, s) { self.vx = s.vx; if (self.body.type !== 2 || self.body.gravity === 0 || s.vy) self.vy = s.vy; },
  });

  add('ball', 'hareket', 'Seken top', 'ball', 'Hızını hiç yitirmeden her şeyden seker.', [
    speedOf(420),
    ['angle', 'Çıkış açısı', 'num', -60, { min: -180, max: 180, step: 5, unit: '°' }],
    ['rise', 'Her sekişte hızlansın', 'num', 0, { min: 0, max: 50, step: 1, unit: '%' }],
    ['wait', 'Dokununca yola çıksın', 'bool', false],
  ], {
    setup: (type) => Object.assign(type.body, { kind: 'dynamic', gravity: 0, bounce: 1, friction: 0, rotates: false }),
    init(self, p, s) { s.v = p.speed; s.on = !p.wait; const a = p.angle * DEG; s.vx = Math.cos(a); s.vy = Math.sin(a); if (s.on) { self.vx = s.vx * s.v; self.vy = s.vy * s.v; } },
    update(self, p, s, dt, g) {
      const b = self.body;
      if (!s.on) {
        const pad = g.nearest(self, '@oyuncu');
        if (pad && pad !== self) self.moveTo(pad.x, pad.y - pad.halfH - self.halfH - 3);
        b.vx = b.vy = 0;
        if (g.input.wasPressed('space') || g.input.wasPressed('up') || g.pointer.pressed) { s.on = true; b.vx = s.vx * s.v; b.vy = s.vy * s.v; g.sound('bip'); }
        return;
      }
      let l = Math.hypot(b.vx, b.vy);
      if (l < 1) { b.vx = s.vx; b.vy = s.vy; l = Math.hypot(b.vx, b.vy) || 1; }
      let ux = b.vx / l, uy = b.vy / l;
      if (Math.abs(uy) < 0.2) uy = uy < 0 ? -0.2 : 0.2;       // sonsuza dek yatay gidip gelmesin
      l = Math.hypot(ux, uy);
      b.vx = (ux / l) * s.v; b.vy = (uy / l) * s.v;
    },
    touch(self, p, s, o, g, info) {
      if (!info.solid || !s.on) return;
      s.v = Math.min(s.v * (1 + p.rise / 100), 1600);
      if (o.control && info.ny > 0.5) {
        // Raketin neresine çarptıysa o yana açılır: oyuncu topu yönlendirebilsin.
        const t = clamp((self.x - o.x) / Math.max(o.halfW, 1), -1, 1) * 62 * DEG;
        self.vx = Math.sin(t) * s.v; self.vy = -Math.cos(t) * s.v;
      }
      if (!o.has('breakable')) g.sound('bip');
    },
  });

  add('wander', 'hareket', 'Rastgele dolaş', 'wander', 'Çevresinde aklına estiği gibi gezinir.', [
    speedOf(70),
    ['r', 'En çok uzaklaşsın', 'num', 180, { min: 10, max: 3000, step: 10, unit: 'px' }],
  ], {
    setup: mover,
    init(self, p, s) { s.x = self.x; s.y = self.y; s.t = 0; s.vx = s.vy = 0; },
    update(self, p, s, dt, g) {
      s.t -= dt;
      const far = Math.hypot(self.x - s.x, self.y - s.y) > p.r, walks = self.body.type === 2 && g.world.gravity * self.body.gravity > 0;
      if (s.t <= 0 || (far && !s.home)) {
        s.home = far;
        const a = far ? Math.atan2(s.y - self.y, s.x - self.x) : rand(0, TAU), v = far || rand(0, 1) > 0.25 ? p.speed : 0;
        s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v; s.t = rand(0.7, 1.9);
      }
      if (!far) s.home = false;
      self.vx = approach(self.vx, walks ? Math.sign(s.vx) * p.speed * (s.vx ? 1 : 0) : s.vx, 500 * dt);
      if (!walks) self.vy = approach(self.vy, s.vy, 500 * dt);
      if (Math.abs(s.vx) > 8) self.flip = s.vx < 0;
      moving(self, Math.hypot(s.vx, s.vy));
    },
  });

  add('spin', 'hareket', 'Dön', 'spin', 'Kendi çevresinde durmadan döner.', [
    ['speed', 'Dönüş', 'num', 180, { min: -1440, max: 1440, step: 10, unit: '°/sn' }],
  ], { update(self, p, s, dt) { self.angle += p.speed * dt; } });

  /* ================= Temas ve etki ================= */

  add('collect', 'etki', 'Toplanabilir', 'collect', 'Oyuncu değince toplanır, puan (ya da seçtiğin değişken) artar.', [
    ['var', 'Artacak değişken', 'var', 'puan'],
    ['n', 'Ne kadar', 'num', 1, { min: -1000, max: 100000, step: 1 }],
    ['sound', 'Ses', 'sound', 'altin'],
    ['back', 'Yeniden belirsin', 'num', 0, { min: 0, max: 600, step: 1, unit: 'sn sonra (0: hayır)' }],
  ], {
    setup: (type) => { type.role = 'esya'; if (type.body.kind === 'none' || type.body.kind === 'static') type.body.kind = 'sensor'; },
    touch(self, p, s, o, g) {
      if (o.role !== 'oyuncu' || o.dead || s.gone > 0) return;
      g.bag[self.type.id] = (g.bag[self.type.id] || 0) + 1;
      if (p.var) { g.addVar(p.var, p.n); g.popup(self.x, self.y - self.halfH, (p.n > 0 ? '+' : '') + p.n); }
      g.sound(p.sound); g.effect('pirilti', self.x, self.y);
      if (p.back > 0) { s.gone = p.back; self.visible = false; } else self.destroy();
    },
    update(self, p, s, dt) { if (s.gone > 0 && (s.gone -= dt) <= 0) self.visible = true; },
  });

  add('hazard', 'etki', 'Zarar verir', 'hazard', 'Değdiği hedefin canını azaltır. Canı olmayan hedef ilk vuruşta yok olur.', [
    ['who', 'Kime', 'who', '@oyuncu'],
    ['n', 'Kaç can', 'num', 1, { min: 0, max: 1000, step: 1 }],
    ['stomp', 'Üstüne basılınca ezilsin', 'bool', false],
    ['once', 'Vurunca kendisi yok olsun', 'bool', false],
    ['walls', 'Zemine çarpınca yok olsun', 'bool', false],
  ], {
    setup: (type) => { if (type.body.kind === 'none') type.body.kind = 'sensor'; if (type.role === 'diger') type.role = 'dusman'; },
    touch(self, p, s, o, g, info) {
      if (self.dead) return;
      if (p.walls && o.role === 'zemin' && o.solid) { g.effect('kivilcim', self.x, self.y, self.color); self.destroy(); return; }
      if (!o.is(p.who) || o.dead) return;
      const b = self.body, q = o.body;
      if (p.stomp && q.vy > b.vy + 30 && q.maxY < b.minY + Math.max(self.h * 0.55, 18)) {
        o.launch(-o.leap(g.input.isDown(schemes.hepsi.jump) ? 130 : 62));
        s.safe = o; s.safeT = 0.3;
        g.sound('ezme'); self.squash = 0.45;
        self.hurt(1, o);
        return;
      }
      this.strike(self, p, s, o, g);
    },
    strike(self, p, s, o, g) {
      if (o === s.safe && s.safeT > 0) return;
      if (o.hurt(p.n, self) && p.once) { g.effect('kivilcim', self.x, self.y, self.color); self.destroy(); }
    },
    update(self, p, s, dt, g) {
      if (s.safeT > 0) s.safeT -= dt;
      for (const o of self.touching) if (!self.dead && !o.dead && o.is(p.who)) this.strike(self, p, s, o, g);
    },
  });

  add('health', 'etki', 'Canı var', 'health', 'Kaç vuruşa dayanacağını ve canı bitince ne olacağını belirler.', [
    ['max', 'Can sayısı', 'num', 3, { min: 1, max: 1000, step: 1 }],
    ['var', 'Göstergedeki değişken', 'var', ''],
    ['safe', 'Vurulunca korunma süresi', 'num', 1, { min: 0, max: 10, step: 0.1, unit: 'sn' }],
    ['end', 'Canı bitince', 'choice', 'yok', { options: [['yok', 'Yok olsun'], ['kaybet', 'Oyun kaybedilsin'], ['bastan', 'Sahne baştan başlasın'], ['kazan', 'Oyun kazanılsın']] }],
  ], {
    setup: (type, p) => { if (type.role === 'oyuncu') { p.var = 'can'; p.end = 'kaybet'; } },
    init(self, p, s, g) { s.hp = p.max; s.safe = 0; if (p.var) g.setVar(p.var, p.max); },
    update(self, p, s, dt, g) {
      if (s.safe > 0) s.safe -= dt;
      if (p.var) {                                        // can kalbi toplandıysa ya da bir kural değiştirdiyse
        const v = g.getVar(p.var);
        if (v > p.max) g.setVar(p.var, p.max);
        s.hp = Math.min(v, p.max);
        if (s.hp <= 0 && !self.dead) self.die(null);
      }
    },
  });

  add('breakable', 'etki', 'Kırılabilir', 'break', 'Vurulunca kırılır, istersen puan verir.', [
    ['by', 'Ne kırsın', 'who', '@hepsi'],
    ['hits', 'Kaç vuruşta', 'num', 1, { min: 1, max: 100, step: 1 }],
    ['force', 'En az çarpma hızı', 'num', 0, { min: 0, max: 3000, step: 20, unit: 'px/sn' }],
    ['from', 'Nereden', 'choice', 'her', { options: [['her', 'Her yönden'], ['alt', 'Yalnızca alttan']] }],
    ['var', 'Artacak değişken', 'var', 'puan'],
    ['n', 'Ne kadar', 'num', 10, { min: -1000, max: 100000, step: 1 }],
  ], {
    setup: (type) => { if (type.body.kind === 'none') type.body.kind = 'static'; },
    touch(self, p, s, o, g, info) {
      if (self.dead || !o.is(p.by) || info.impact < p.force) return;
      if (p.from === 'alt' && !(o.y > self.y && Math.abs(info.ny) > 0.5)) return;
      s.n = (s.n || 0) + 1;
      if (s.n < p.hits) { self.shakeT = 0.18; self.alpha = 1 - (s.n / p.hits) * 0.45; g.sound('tik'); return; }
      if (p.var) { g.addVar(p.var, p.n); g.popup(self.x, self.y, (p.n > 0 ? '+' : '') + p.n); }
      g.effect('parca', self.x, self.y, self.color || (self.sprite && self.sprite.color)); g.sound('kirilma');
      self.destroy();
    },
  });

  add('trampoline', 'etki', 'Zıplatır', 'spring', 'Üstüne geleni havaya fırlatır.', [
    ['jump', 'Yükseklik', 'num', 300, { min: 20, max: 2000, step: 10, unit: 'px' }],
  ], {
    setup: (type) => { if (type.body.kind === 'none' || type.body.kind === 'sensor') type.body.kind = 'static'; },
    touch(self, p, s, o, g) {
      if (o.body.type !== 2 || o.body.maxY > self.y + 4 || o.vy < -20) return;
      o.launch(-o.leap(p.jump));
      s.t = 0.32; self.animate('press', 0); g.sound('yay');
    },
    update(self, p, s, dt) { if (s.t > 0) { s.t -= dt; self.animate(s.t > 0.24 ? 'press' : s.t > 0 ? 'up' : 'idle', 0); } },
  });

  add('goal', 'etki', 'Bitiş', 'goal', 'Oyuncu değince sonraki sahneye geçer ya da oyunu kazandırır.', [
    ['to', 'Ne olsun', 'scene', '@sonraki', { own: true }],
    ['need', 'Önce hepsi toplansın', 'type', '', { none: 'Gerekmez' }],
  ], {
    setup: mover,
    touch(self, p, s, o, g) { this.reach(self, p, s, o, g); },
    update(self, p, s, dt, g) { if (s.wait) { s.wait -= dt; if (s.wait <= 0) { s.wait = 0; for (const o of self.touching) this.reach(self, p, s, o, g); } } },
    reach(self, p, s, o, g) {
      if (s.done || o.role !== 'oyuncu' || o.dead || g.over) return;
      const lock = self.get('lock');
      if (lock && !lock.s.open) return;
      const left = p.need ? g.find(p.need).length : 0;
      if (left) { self.say(`Önce hepsini topla: ${left} ${g.typeName(p.need)} kaldı`, 1.6); s.wait = 0.4; return; }
      s.done = true; o.frozen = true;
      g.sound('kazanma'); g.effect('konfeti', self.x, self.y - self.halfH);
      g.after(1.1, () => g.goTo(p.to));
    },
  });

  add('checkpoint', 'etki', 'Kontrol noktası', 'flag', 'Oyuncu düşerse buradan devam eder.', [], {
    setup: mover,
    touch(self, p, s, o, g) {
      if (o.role !== 'oyuncu' || s.on) return;
      for (const t of g.things) { const c = t.get('checkpoint'); if (c && c.s.on) { c.s.on = false; t.animate('idle', 0); } }
      s.on = true; o.home = { x: self.x, y: self.body.maxY - o.halfH - 2 };
      self.animate('on', 1); g.sound('guc'); g.effect('pirilti', self.x, self.y - self.halfH * 0.5);
    },
  });

  add('lock', 'etki', 'Kilitli', 'lock', 'Kapalıyken geçit vermez; anahtarı toplayan oyuncuya açılır.', [
    ['key', 'Anahtar', 'type', '', { none: 'Anahtarsız açılır', make: 'key' }],
    ['use', 'Anahtar harcansın', 'bool', true],
  ], {
    setup: (type) => { type.body.kind = 'static'; },
    touch(self, p, s, o, g) {
      if (o.role !== 'oyuncu' || s.open) return;
      if (p.key && !(g.bag[p.key] > 0)) { self.say(`Kilitli. ${g.typeName(p.key)} gerekiyor`, 1.5); g.sound('tik'); return; }
      if (p.key && p.use) g.bag[p.key]--;
      s.open = true; self.body.sensor = true; self.animate('open', 0); g.sound('kapi');
      for (const b of self.behaviors) if (b.id === 'goal') b.s.wait = 0.3;
    },
  });

  add('teleport', 'etki', 'Işınlar', 'portal', 'Gireni eşine ya da seçtiğin nesnenin yanına ışınlar.', [
    ['to', 'Nereye', 'type', '', { none: 'Öteki kopyasına', own: true }],
  ], {
    setup: mover,
    touch(self, p, s, o, g) {
      if (o.body.type === 0 || o.warp > 0 || o.role === 'zemin') return;
      const all = g.find(p.to || self.type.id), i = all.indexOf(self), to = all[(i + 1) % all.length];
      if (!to || to === self) return;
      g.effect('pirilti', o.x, o.y, self.color);
      o.warp = 0.8; o.moveTo(to.x, to.y + to.halfH - o.halfH);
      g.effect('pirilti', o.x, o.y, self.color); g.sound('isinlanma');
    },
  });

  add('talk', 'etki', 'Konuşur', 'talk', 'Oyuncu yaklaşınca konuşma balonu açar.', [
    ['text', 'Ne desin', 'text', 'Merhaba!', { own: true }],
    ['r', 'Yakınlık', 'num', 110, { min: 10, max: 2000, step: 10, unit: 'px' }],
  ], {
    update(self, p, s, dt, g) {
      const o = g.nearest(self, '@oyuncu');
      if (o && Math.hypot(o.x - self.x, o.y - self.y) < p.r) self.say(p.text, 0.12);
    },
  });

  add('power', 'etki', 'Güç verir', 'power', 'Alan oyuncuyu bir süre güçlendirir.', [
    ['kind', 'Güç', 'choice', 'hiz', { options: [['hiz', 'Hızlı koşma'], ['zipla', 'Yüksek zıplama'], ['kalkan', 'Zarar görmeme'], ['buyu', 'Büyüme'], ['kucul', 'Küçülme']] }],
    ['k', 'Kaç kat', 'num', 1.6, { min: 0.1, max: 10, step: 0.1, when: (p) => p.kind !== 'kalkan' }],
    ['time', 'Süre', 'num', 6, { min: 0.5, max: 600, step: 0.5, unit: 'sn' }],
  ], {
    setup: (type) => { type.role = 'esya'; if (type.body.kind === 'none' || type.body.kind === 'static') type.body.kind = 'sensor'; },
    touch(self, p, s, o, g) {
      if (o.role !== 'oyuncu' || o.dead) return;
      o.buffs = o.buffs.filter((b) => b.kind !== p.kind);
      o.buffs.push({ kind: p.kind, k: p.kind === 'kucul' ? 1 / Math.max(p.k, 0.1) : p.k, t: p.time });
      g.sound('guc'); g.effect('pirilti', o.x, o.y, self.color); self.destroy();
    },
  });

  add('crumble', 'etki', 'Basınca düşer', 'crumble', 'Üstüne basılınca titrer, sonra çöker.', [
    ['wait', 'Kaç saniye dayansın', 'num', 0.5, { min: 0, max: 30, step: 0.1, unit: 'sn' }],
    ['back', 'Geri gelsin', 'num', 3, { min: 0, max: 600, step: 0.5, unit: 'sn sonra (0: hayır)' }],
  ], {
    setup: (type) => { type.body.kind = 'static'; },
    init(self, p, s) { s.mode = 0; s.t = 0; },
    touch(self, p, s, o) { if (o.role === 'oyuncu' && s.mode === 0 && o.body.maxY < self.y + 4) { s.mode = 1; s.t = p.wait; } },
    update(self, p, s, dt, g) {
      if (!s.mode) return;
      s.t -= dt;
      if (s.mode === 1) {
        self.shakeT = 0.1;
        if (s.t <= 0) { s.mode = 2; s.t = p.back || Infinity; self.body.sensor = true; g.sound('kirilma'); g.effect('toz', self.x, self.y, '', 1.4); }
      } else {
        self.oy += 420 * dt; self.alpha = Math.max(0, self.alpha - dt * 2.6);
        if (s.t <= 0 && ![...self.touching].some((o) => o.role === 'oyuncu')) { s.mode = 0; self.oy = 0; self.alpha = 1; self.body.sensor = false; }
      }
    },
  });

  /* ================= Ateş ve üretim ================= */

  const DIRS = [['bakis', 'Baktığı yöne'], ['yukari', 'Yukarı'], ['asagi', 'Aşağı'], ['sag', 'Sağa'], ['sol', 'Sola'], ['imlec', 'İmlece doğru'], ['oyuncu', 'Oyuncuya doğru']];
  add('shoot', 'uretim', 'Ateş et', 'shoot', 'Tuşa basınca ya da kendiliğinden mermi atar.', [
    ['type', 'Mermi', 'type', '', { make: 'laser' }],
    ['key', 'Ne zaman', 'choice', 'space', { options: [['space', 'Boşluk tuşu'], ['x', 'X tuşu'], ['click', 'Tık ya da dokunuş'], ['auto', 'Kendiliğinden']] }],
    ['every', 'Ateş aralığı', 'num', 0.28, { min: 0.03, max: 60, step: 0.05, unit: 'sn' }],
    ['speed', 'Mermi hızı', 'num', 620, { min: 20, max: 3000, step: 20, unit: 'px/sn' }],
    ['dir', 'Yön', 'choice', 'bakis', { options: DIRS }],
    ['sound', 'Ses', 'sound', 'lazer'],
  ], {
    setup: (type, p) => { if (type.behaviors.some((b) => b.id === 'platformer' || b.id === 'flap')) p.key = 'x'; },
    pad: (p) => (p.key === 'space' ? ['space'] : p.key === 'x' ? ['x'] : []),
    help: (p) => (p.key === 'auto' ? '' : `${p.key === 'space' ? 'Boşluk' : p.key === 'x' ? 'X' : 'Tık ya da dokunuş'}: ateş et`),
    init(self, p, s) { s.t = p.key === 'auto' ? p.every * rand(0.4, 1) : 0; },
    update(self, p, s, dt, g) {
      s.t -= dt;
      const want = p.key === 'auto' ? true : p.key === 'click' ? g.pointer.down : g.input.isDown(p.key);
      if (!want || s.t > 0 || !p.type) return;
      if (p.key === 'auto' && p.dir === 'oyuncu') { const o = g.nearest(self, '@oyuncu'); if (!o || !g.onScreen(self, 60)) return; }
      s.t = p.every;
      const a = g.direction(self, p.dir), c = Math.cos(a * DEG), n = Math.sin(a * DEG);
      const out = Math.min(self.halfW / Math.max(Math.abs(c), 1e-3), self.halfH / Math.max(Math.abs(n), 1e-3));
      const m = g.spawn(p.type, self.x + c * out * 0.9, self.y + n * out * 0.9);
      if (!m) return;
      m.angle = a - m.heading; m.vx = c * p.speed; m.vy = n * p.speed; m.owner = self;
      if (!m.heading && Math.abs(c) > 0.9) { m.flip = c < 0; m.angle = c < 0 ? a - 180 : a; }
      g.sound(p.sound);
    },
  });

  add('spawner', 'uretim', 'Üretici', 'spawner', 'Kendi alanı içinde belli aralıklarla yeni nesne çıkarır.', [
    ['type', 'Ne üretsin', 'type', '', {}],
    ['every', 'Kaç saniyede bir', 'num', 1.2, { min: 0.05, max: 600, step: 0.1, unit: 'sn' }],
    ['max', 'Aynı anda en çok', 'num', 12, { min: 1, max: 300, step: 1, unit: 'tane' }],
    ['rise', 'Dakikada hızlansın', 'num', 0, { min: 0, max: 500, step: 5, unit: '%' }],
  ], {
    init(self, p, s) { s.t = Math.min(p.every, 0.6); s.age = 0; },
    update(self, p, s, dt, g) {
      s.age += dt; s.t -= dt * (1 + ((p.rise / 100) * s.age) / 60);
      if (s.t > 0 || !p.type) return;
      s.t = p.every;
      if (g.find(p.type).length >= p.max) return;
      const wide = self.halfW > 30 || self.halfH > 30;
      g.spawn(p.type, self.x + (wide ? rand(-1, 1) * self.halfW : 0), self.y + (wide ? rand(-1, 1) * self.halfH : 0));
    },
  });

  add('lifetime', 'uretim', 'Süreli', 'timer', 'Belli bir süre sonra kaybolur.', [
    ['time', 'Ömrü', 'num', 3, { min: 0.05, max: 600, step: 0.1, unit: 'sn' }],
    ['fade', 'Solarak gitsin', 'bool', true],
  ], {
    init(self, p, s) { s.t = p.time; },
    update(self, p, s, dt) { s.t -= dt; if (p.fade && s.t < 0.35) self.alpha = Math.max(s.t / 0.35, 0); if (s.t <= 0) self.destroy(); },
  });

  /* ================= Dünya ve görünüm ================= */

  add('camera', 'dunya', 'Kamera izlesin', 'camera', 'Kamera bu nesneyi izler; ekrandan geniş bölümler için.', [
    ['smooth', 'Yumuşaklık', 'num', 40, { min: 0, max: 100, step: 5, unit: '%' }],
    ['ahead', 'Gittiği yönü göstersin', 'num', 60, { min: 0, max: 400, step: 10, unit: 'px' }],
  ], {
    init(self, p, s, g) { if (!g.cam.target) { g.cam.target = self; g.cam.smooth = p.smooth; g.cam.ahead = p.ahead; } },
  });

  add('bounds', 'dunya', 'Sınırda', 'bounds', 'Sahnenin kenarına gelince ne olacağını belirler.', [
    ['mode', 'Ne olsun', 'choice', 'dur', { options: [['dur', 'Dursun'], ['karsi', 'Karşı taraftan çıksın'], ['sek', 'Seksin'], ['yok', 'Ekrandan çıkınca yok olsun']] }],
  ], {
    late(self, p, s, dt, g) {
      const W = g.scene.world.w, H = g.scene.world.h, hw = self.halfW, hh = self.halfH;
      if (p.mode === 'yok') { s.t = (s.t || 0) + dt; if (g.onScreen(self, 0)) s.seen = true; if ((s.seen || s.t > 6) && !g.onScreen(self, 40)) self.destroy(); return; }
      let { x, y, vx, vy } = self;
      if (p.mode === 'karsi') {
        if (x < -hw) x = W + hw - 1; else if (x > W + hw) x = 1 - hw;
        if (y < -hh) y = H + hh - 1; else if (y > H + hh) y = 1 - hh;
      } else {
        const k = p.mode === 'sek' ? -1 : 0;
        if (x < hw && vx < 0) { x = hw; vx *= k; } else if (x > W - hw && vx > 0) { x = W - hw; vx *= k; }
        if (y < hh && vy < 0) { y = hh; vy *= k; } else if (y > H - hh && vy > 0) { y = H - hh; vy *= k; }
        const v = self.get('velocity');
        if (v && k) { if (vx !== self.vx) v.s.vx *= -1; if (vy !== self.vy) v.s.vy *= -1; }
      }
      if (x !== self.x || y !== self.y) { self.moveTo(x, y, true); self.vx = vx; self.vy = vy; }
    },
  });

  add('liquid', 'dunya', 'Su', 'water', 'İçine giren yavaşlar, yüzer; hafif şeyler su üstünde kalır.', [], {
    setup: (type) => { type.body.kind = 'sensor'; },
    touch(self, p, s, o, g) { if (o.body.type === 2 && Math.abs(o.vy) > 120) { g.effect('su', o.x, self.body.minY, self.color); g.sound('su'); } },
    update(self, p, s, dt, g) {
      for (const o of self.touching) {
        const b = o.body;
        if (b.type !== 2 || o.has('platformer') || !b.gravity) continue;
        const under = clamp((b.maxY - self.body.minY) / Math.max(o.h, 1), 0, 1);
        b.vy -= g.world.gravity * b.gravity * 1.7 * under * dt;
        const f = 1 / (1 + 2.6 * under * dt); b.vx *= f; b.vy *= f; b.va *= f;
      }
    },
  });

  add('ladder', 'dunya', 'Tırmanılır', 'ladder', 'Koşup zıplayan oyuncu yukarı ve aşağı tuşlarıyla tırmanır.', [], {
    setup: (type) => { type.body.kind = 'sensor'; },
  });

  add('bob', 'dunya', 'Canlan', 'bob', 'Yerinde süzülür, nabız gibi atar ya da sallanır. Yalnızca görünüş.', [
    ['style', 'Nasıl', 'choice', 'suzul', { options: [['suzul', 'Süzülsün'], ['nabiz', 'Nabız gibi atsın'], ['sallan', 'Sallansın']] }],
    ['n', 'Ne kadar', 'num', 100, { min: 0, max: 500, step: 10, unit: '%' }],
    ['speed', 'Hız', 'num', 100, { min: 10, max: 1000, step: 10, unit: '%' }],
  ], {
    init(self, p, s) { s.t = self.x * 0.006 + self.y * 0.004; },
    update(self, p, s, dt) {
      s.t += dt * (p.speed / 100);
      const w = Math.sin(s.t * 3), k = p.n / 100;
      if (p.style === 'suzul') self.oy = w * 4.5 * k; else if (p.style === 'nabiz') self.pulse = 1 + w * 0.07 * k; else self.sway = w * 9 * k;
    },
  });

  add('parallax', 'dunya', 'Derinlik', 'depth', 'Kamera kayarken geriden gelir; uzaktaymış gibi görünür.', [
    ['k', 'Yakınlık', 'num', 50, { min: 0, max: 200, step: 5, unit: '%' }],
  ], {
    setup: (type) => { type.body.kind = 'none'; },
    init(self, p) { self.depth = p.k / 100; },
  });

  add('button', 'dunya', 'Düğme', 'button', 'Tıklanınca sahne değiştirir ya da oyunu yeniden başlatır.', [
    ['to', 'Ne yapsın', 'scene', '@sonraki', { own: true }],
  ], {
    click(self, p, s, g) { if (s.done) return; s.done = true; self.squash = 0.25; g.sound('bip'); g.after(0.16, () => { s.done = false; g.goTo(p.to); }); },
  });

  return { defs, order, groups, resolve };
});
