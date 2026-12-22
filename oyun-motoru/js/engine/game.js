/*
 * Oyun: projeyi çalıştırır. Çizim yapmadan da (Node'da, testlerde) çalışabilir.
 *
 * Her adım 1/60 saniyedir ve sırası sabittir:
 *   girdi → olaylar ve kurallar → davranışlar → fizik → temaslar → kamera → temizlik
 * Adım içinde doğan nesneler ve gönderilen haberler bir sonraki adımda işlenir; böylece
 * kendini çoğaltan ya da kendine haber yollayan bir kural oyunu kilitleyemez.
 */
OM.engine('game', function (OM) {
  'use strict';
  const { DEG, TAU, clamp, lerp, approach, num, rand } = OM.util;
  const { World, Body, shapes, STATIC, KINEMATIC, DYNAMIC } = OM.physics;
  const { defs: BLOCKS, exec, readAll } = OM.blocks;
  const DT = 1 / 60;
  const GRAVITY = 1800;
  const LIMIT = 800;              // sahnede en çok nesne

  /* Kendi kendine dönen kare animasyonlarının hızı (tur/sn). */
  const RATE = { coin: 0.9, bat: 2.6, bee: 6, ghost: 0.8, slime: 0.9, ufo: 1.4, ship: 5, plane: 9, bomb: 2, flag: 0.9, checkpoint: 1, portal: 0.7, fireball: 5, lava: 0.35, water: 0.35, torch: 1.7 };
  const ROLES = [['oyuncu', 'Oyuncu'], ['dusman', 'Düşman'], ['esya', 'Eşya'], ['mermi', 'Mermi'], ['zemin', 'Zemin, duvar'], ['diger', 'Diğer']];

  /** Çarpışma şekli: görselin kendi alanı ya da kullanıcının seçtiği. */
  const shapeOf = (type, look, w, h, flip) => {
    const b = type.body, want = b.shape || 'auto', def = look.kind === 'sprite' ? OM.art.defs[look.sprite] : null, hit = def && def.hit;
    if (want === 'circle') return shapes.circle(Math.min(w, h) / 2);
    if (want === 'box') return shapes.box(w, h);
    if (look.kind === 'emoji') return b.rotates ? shapes.circle(Math.min(w, h) * 0.45) : shapes.chamfer(w * 0.8, h * 0.88, w * 0.12, 0, h * 0.03);
    if (!hit) return shapes.box(w, h);
    if (hit === 'triangle') return shapes.triangle(w, h);
    if (hit === 'spikes') return shapes.box(Math.max(w - 14, w * 0.6), h * 0.7, 0, h * 0.15);   // ucuna değen hemen ölmesin
    const kx = w / def.box[0], ky = h / def.box[1];
    if (hit.r) return shapes.circle(hit.r * Math.min(kx, ky));
    const bw = hit[2] * kx, bh = hit[3] * ky, ox = (hit[0] + hit[2] / 2 - def.box[0] / 2) * kx * (flip ? -1 : 1), oy = (hit[1] + hit[3] / 2 - def.box[1] / 2) * ky;
    return b.kind === 'dynamic' && !b.rotates ? shapes.chamfer(bw, bh, Math.min(bw, bh) * 0.16, ox, oy) : shapes.box(bw, bh, ox, oy);
  };

  class Thing {
    constructor(g, type, item = {}) {
      this.g = g; this.type = type; this.item = item; this.id = ++g.serial;
      const L = this.look = OM.look.of(type, item);
      this.baseW = this.w = L.w; this.baseH = this.h = L.h;
      this.color = L.color; this.text = L.text;
      this.flip = !!item.flip; this.alpha = item.alpha ?? 1; this.visible = !item.hidden;
      this.role = type.role || 'diger'; this.hud = !!type.hud;
      this.state = 'idle'; this.phase = 0; this.rate = null;
      this.ox = this.oy = this.sway = this.squash = this.shakeT = this.blink = 0; this.pulse = 1; this.depth = 1;
      this.air = this.warp = 0; this.frozen = this.dead = this.gone = false;
      this.boost = { speed: 1, jump: 1 }; this.buffs = []; this.shield = false; this.own = 1; this.grown = 1;
      this.vars = {}; this.touching = new Set(); this.speech = null;

      const b = type.body || { kind: 'none' }, def = this.sprite;
      this.physical = !this.hud && b.kind !== 'none';
      this.body = new Body({
        x: item.x || 0, y: item.y || 0, a: (item.rot || 0) * DEG, data: this,
        type: this.physical && b.kind === 'dynamic' ? DYNAMIC : STATIC,
        sensor: b.kind === 'sensor', oneWay: !!b.oneWay, rotates: !!b.rotates,
        actor: this.role === 'oyuncu', soft: this.role === 'dusman' || this.role === 'esya' || this.role === 'mermi',
        bounce: num(b.bounce), friction: b.friction ?? (def && def.friction) ?? 0.5, gravity: b.gravity ?? 1, density: b.density || 1,
        shape: shapeOf(type, L, this.w, this.h, this.flip),
      });
      if (this.physical) g.world.add(this.body);
      this.home = { x: this.x, y: this.y };
      this.behaviors = (type.behaviors || []).filter((x) => OM.behaviors.defs[x.id]).map((x) => ({ id: x.id, def: OM.behaviors.defs[x.id], p: OM.behaviors.resolve(x, item), s: {}, on: x.on !== false }));
      this.hats = (type.scripts || []).filter((h) => BLOCKS[h.op] && BLOCKS[h.op].shape === 'hat' && h.off !== true);
      this.hatState = this.hats.map(() => ({ thread: null }));
      this.control = this.behaviors.some((x) => x.def.control);
    }

    get sprite() { return this.look.kind === 'sprite' ? OM.art.defs[this.look.sprite] : null; }
    /** Görselin burnunun baktığı açı (yukarı bakan gemi için -90). */
    get heading() { return this.sprite ? this.sprite.heading : 0; }
    get solid() { return this.physical && !this.body.sensor; }
    get x() { return this.body.x; }
    get y() { return this.body.y; }
    get vx() { return this.body.vx; }
    get vy() { return this.body.vy; }
    set vx(v) { this.wake(v); this.body.vx = v; }
    set vy(v) { this.wake(v); this.body.vy = v; }
    get halfW() { return this.w / 2; }
    get halfH() { return this.h / 2; }
    get angle() { return this.body.a / DEG; }
    set angle(d) { if (Math.abs(d * DEG - this.body.a) < 1e-9) return; this.wake(1); this.body.a = d * DEG; if (!this.physical) this.body.updateGeometry(); }
    /** Sabit duran bir nesneye hız ya da dönüş verildiğinde "taşınan" cisme çevirir. */
    wake(v) { if (v && this.physical && this.body.type === STATIC) this.body.setType(KINEMATIC); }

    has(...ids) { return this.behaviors.some((b) => ids.includes(b.id)); }
    get(id) { return this.behaviors.find((b) => b.id === id) || null; }
    /** Verilen davranışı taşıyan ve şu an dokunulan nesne. */
    inside(id) { for (const o of this.touching) if (o.has(id)) return o; return null; }

    is(sel) {
      switch (sel) {
        case '@hepsi': return true;
        case '@oyuncu': return this.role === 'oyuncu';
        case '@dusman': return this.role === 'dusman';
        case '@esya': return this.role === 'esya';
        case '@mermi': return this.role === 'mermi';
        case '@zemin': return this.role === 'zemin';
        default: return this.type.id === sel;
      }
    }

    /** smooth: küçük kaydırma; verilmezse ışınlanma sayılır ve ara kare çizilmez. */
    moveTo(x, y, smooth) {
      const b = this.body;
      b.moveTo(num(x, b.x), num(y, b.y));
      if (!smooth) { b.px = b.x; b.py = b.y; }
    }
    launch(vy) { this.air = 0.09; this.body.ground = null; this.vy = vy; }
    turnTo(deg, step) {
      const to = deg - this.heading, d = ((((to - this.angle) % 360) + 540) % 360) - 180;
      this.angle += clamp(d, -step, step);
    }
    animate(state, rate) { this.state = state; this.rate = rate; }
    say(text, time) { this.speech = { text: this.g.fill(String(text), this), t: Math.max(num(time), 0) }; }
    hit(x, y, pad = 0) {
      const c = Math.cos(-this.body.a), s = Math.sin(-this.body.a), dx = x - this.x, dy = y - this.y;
      return Math.abs(dx * c - dy * s) <= this.halfW + pad && Math.abs(dx * s + dy * c) <= this.halfH + pad;
    }

    /** Yerçekiminden etkilenme katı. Koşup zıplayan nesnede gövdenin değeri her adımda oynar, aslı davranıştadır. */
    get weight() { const p = this.get('platformer') || this.get('sling'); return p && p.s.g0 !== undefined ? p.s.g0 : this.body.gravity; }
    setWeight(k) { this.body.gravity = k; const p = this.get('platformer') || this.get('sling'); if (p) p.s.g0 = k; }
    /** Verilen yüksekliğe çıkaran ilk hız. */
    leap(height) { return Math.sqrt(2 * Math.max(this.g.world.gravity * Math.max(this.weight, 0.2), 1) * Math.max(height, 0)); }
    setSprite(ref) {
      const L = this.look;
      if (this.g.project.images[ref]) { L.kind = 'image'; L.image = ref; } else if (OM.art.defs[ref]) { L.kind = 'sprite'; L.sprite = ref; this.color = ''; } else return;
      this.reshape();
    }
    setSize(k) { this.own = clamp(k, 0.05, 20); this.resize(); }
    resize() {
      const k = this.own * this.grown, h = this.h;
      this.w = this.baseW * k; this.h = this.baseH * k;
      this.reshape();
      if (this.body.type === DYNAMIC && this.g.world.gravity > 0) this.moveTo(this.x, this.y - (this.h - h) / 2);   // ayakları yerde kalsın
    }
    reshape() { this.body.setShape(shapeOf(this.type, this.look, this.w, this.h, this.flip)); }

    get hp() { const h = this.get('health'); return h ? h.s.hp : 1; }
    getProp(p) {
      switch (p) {
        case 'x': return this.x; case 'y': return this.y; case 'vx': return this.vx; case 'vy': return this.vy;
        case 'hiz': return Math.hypot(this.vx, this.vy); case 'aci': return this.angle; case 'w': return this.w; case 'h': return this.h;
        case 'can': return this.hp; default: return 0;
      }
    }
    setProp(p, v) {
      const h = this.get('health');
      switch (p) {
        case 'x': this.moveTo(v, this.y); break; case 'y': this.moveTo(this.x, v); break;
        case 'vx': this.vx = v; break; case 'vy': if (v < 0) this.launch(v); else this.vy = v; break;
        case 'hiz': { const s = Math.hypot(this.vx, this.vy) || 1; this.vx = (this.vx / s) * v; this.vy = (this.vy / s) * v; break; }
        case 'aci': this.angle = v; break;
        case 'w': this.baseW = Math.max(v, 1); this.resize(); break; case 'h': this.baseH = Math.max(v, 1); this.resize(); break;
        case 'can': if (h) { h.s.hp = v; if (h.p.var) this.g.setVar(h.p.var, v); if (v <= 0) this.die(null); } break;
      }
    }

    /** Can azaltır; zarar işlendiyse true döner. */
    hurt(n, from) {
      const g = this.g, h = this.get('health');
      if (this.dead || this.gone || this.shield || g.over || n <= 0 || this.frozen) return false;
      if (h && h.s.safe > 0) return false;
      if (h) {
        h.s.hp -= n; h.s.safe = h.p.safe;
        if (h.p.var) g.setVar(h.p.var, Math.max(h.s.hp, 0));
      }
      g.fire(this, 'hurt', { other: from });
      if (!h || h.s.hp <= 0) { this.die(from); return true; }
      g.sound('vurus'); g.effect('kivilcim', this.x, this.y);
      this.squash = 0.25;
      if (this.role === 'oyuncu') {
        this.blink = h.p.safe; g.cam.shake = Math.max(g.cam.shake, 7);
        if (from && this.body.type === DYNAMIC && !this.has('follow', 'thruster')) {
          const side = this.x < from.x ? -1 : 1;
          this.vx = side * 260;
          if (g.world.gravity * this.body.gravity > 0 || this.has('platformer')) this.launch(-330);
          const p = this.get('platformer'); if (p) p.s.lock = 0.2;
        }
      } else this.blink = Math.min(h.p.safe, 0.3) || 0.12;
      return true;
    }

    die(from) {
      if (this.dead || this.gone) return;
      const g = this.g, h = this.get('health'), player = this.role === 'oyuncu', end = h ? h.p.end : player ? 'kaybet' : 'yok';
      this.dead = true;
      g.fire(this, 'dead', { other: from });
      const after = () => { if (end === 'kaybet') g.finish(false); else if (end === 'bastan') g.goTo('@bastan'); else if (end === 'kazan') g.finish(true); };
      if (player) {
        g.sound('vurus'); g.cam.shake = Math.max(g.cam.shake, 10);
        if (g.cam.target === this) g.cam.target = null;
        if (g.world.gravity > 0 && this.body.type === DYNAMIC && !this.has('follow', 'thruster', 'topdown')) {
          this.body.sensor = true; this.body.gravity = 1; this.vx = 0; this.launch(-560); this.animate('fall', 1);
          this.spinning = 260;
        } else { g.effect('patlama', this.x, this.y); g.sound('patlama'); this.visible = false; this.vx = this.vy = 0; }
        g.after(0.95, () => { this.destroy(); after(); });
      } else {
        if (this.squash > 0.3) g.effect('toz', this.x, this.y, this.color || (this.sprite && this.sprite.color), 1.2);
        else { g.effect('patlama', this.x, this.y, '', clamp(this.w / 60, 0.5, 2)); g.sound('patlama'); }
        this.destroy(); after();
      }
    }

    destroy() {
      if (this.gone) return;
      this.gone = true;
      for (const o of this.touching) o.touching.delete(this);
      this.touching.clear();
      if (this.physical) this.g.world.remove(this.body);
      if (this.g.grabbed === this) this.g.grabbed = null;
      this.g.changed = true;
    }

    /** Fizikten önce, her adımda bir kez. */
    update(dt) {
      if (this.air > 0) this.air -= dt;
      if (this.warp > 0) this.warp -= dt;
      if (this.shakeT > 0) this.shakeT -= dt;
      if (this.blink > 0) this.blink -= dt;
      this.squash = approach(this.squash, 0, dt * 1.6);
      if (this.speech && (this.speech.t -= dt) <= 0) this.speech = null;
      if (this.buffs.length || this.shield || this.grown !== 1 || this.boost.speed !== 1 || this.boost.jump !== 1) this.applyBuffs(dt);
      if (this.dead) { if (this.spinning) this.body.va = this.spinning * DEG; return; }
      const stop = this.frozen || this.g.over;
      for (const b of this.behaviors) {
        if (!b.on || !b.def.update) continue;
        if (stop && b.def.control) { this.vx = approach(this.vx, 0, 1400 * dt); if (this.g.world.gravity === 0) this.vy = approach(this.vy, 0, 1400 * dt); else if (b.s.g0) this.body.gravity = b.s.g0; this.animate('idle', 0.7); continue; }
        b.def.update(this, b.p, b.s, dt, this.g);
        if (this.gone || this.dead) return;
      }
    }

    applyBuffs(dt) {
      let speed = 1, jump = 1, grown = 1, shield = false;
      this.buffs = this.buffs.filter((b) => (b.t -= dt) > 0);
      for (const b of this.buffs) {
        if (b.kind === 'hiz') speed *= b.k; else if (b.kind === 'zipla') jump *= b.k; else if (b.kind === 'kalkan') shield = true; else grown *= b.k;
      }
      this.boost.speed = speed; this.boost.jump = jump; this.shield = shield;
      if (grown !== this.grown) { this.grown = grown; this.resize(); }
    }
  }

  class Game {
    /** o: { audio, store, strict, onError } */
    constructor(project, o = {}) {
      this.project = { images: {}, sounds: {}, vars: [], types: [], scenes: [], screen: { w: 960, h: 540 }, ...project };
      this.audio = o.audio || null; this.store = o.store || null; this.strict = !!o.strict; this.onError = o.onError || null;
      this.types = Object.fromEntries(this.project.types.map((t) => [t.id, t]));
      this.varDefs = Object.fromEntries(this.project.vars.map((v) => [v.id, v]));
      this.varNames = Object.fromEntries(this.project.vars.map((v) => [v.name.toLocaleLowerCase('tr'), v.id]));
      this.dt = DT; this.serial = 0; this.input = new OM.input.Input(); this.pointer = this.input.pointer;
      this.W = this.project.screen.w; this.H = this.project.screen.h;
      this.songOverride = null;
      this.reset();
    }

    /** Değişkenleri ilk değerlerine alıp ilk sahneyi (ya da verileni) açar. */
    reset(sceneId) {
      this.vars = {};
      for (const v of this.project.vars) {
        const kept = v.keep && this.store ? this.store.get(v.id) : null;
        this.vars[v.id] = kept ?? v.value ?? 0;
      }
      this.load(sceneId || this.project.start || (this.project.scenes[0] || {}).id);
    }

    load(sceneId) {
      const scene = this.project.scenes.find((s) => s.id === sceneId) || this.project.scenes[0];
      const world = { w: Math.max((scene.world || {}).w || 0, this.W), h: Math.max((scene.world || {}).h || 0, this.H) };
      this.scene = { ...scene, world };
      this.entry = { ...this.vars };              // sahne baştan başlarsa dönülecek değerler
      this.world = new World(); this.world.gravity = (scene.gravity ?? 1) * GRAVITY;
      this.things = []; this.fresh = []; this.threads = []; this.queue = []; this.timers = []; this.popups = [];
      this.particles = new OM.particles.Particles();
      this.bag = {}; this.time = 0; this.speed = 1; this.acc = 0; this.over = null; this.pending = null; this.grabbed = null; this.found = new Map(); this.changed = false;
      this.fuel = 60000; this.fade = 0.28; this.bg = scene.bg || { id: 'duz' };
      this.cam = { x: this.W / 2, y: this.H / 2, px: this.W / 2, py: this.H / 2, target: null, smooth: 40, ahead: 60, lead: 0, shake: 0 };
      this.stage = new Thing(this, { id: '@sahne', name: scene.name, kind: 'none', role: 'diger', body: { kind: 'none' }, scripts: scene.scripts || [] }, { x: this.W / 2, y: this.H / 2 });
      this.things = (scene.items || []).filter((i) => this.types[i.type]).map((i) => new Thing(this, this.types[i.type], i));
      for (const t of this.things) this.begin(t);
      this.fire(this.stage, 'start');
      this.follow(1);
      this.cam.px = this.cam.x; this.cam.py = this.cam.y;
      this.music(this.songOverride ?? scene.music ?? '');
    }

    begin(t) {
      for (const b of t.behaviors) if (b.def.init) this.guard(() => b.def.init(t, b.p, b.s, this));
      this.fire(t, 'start');
    }

    guard(fn) {
      try { fn(); } catch (e) {
        if (this.strict) throw e;
        if (this.onError) this.onError(e); else console.error(e);
      }
    }

    /* ---------- davranışların ve blokların kullandığı işler ---------- */

    find(sel) {
      if (this.changed) { this.found.clear(); this.changed = false; }
      let list = this.found.get(sel);
      if (!list) { list = this.things.filter((t) => !t.gone && !t.dead && !t.hud && t.is(sel)); this.found.set(sel, list); }
      return list;
    }
    nearest(self, sel) {
      let best = null, d = Infinity;
      for (const t of this.find(sel)) {
        if (t === self || t.gone) continue;
        const q = (t.x - self.x) ** 2 + (t.y - self.y) ** 2;
        if (q < d) { d = q; best = t; }
      }
      return best;
    }
    /** Bloklardaki nesne göndermesi: kendim, temas edilen, imleç ya da en yakın ... */
    refer(c, ref) {
      if (ref === '@ben') return c.self;
      if (ref === '@oteki') return c.other || null;
      if (ref === '@imlec') return this.pointer;
      return c.self.is(ref) && c.self !== this.stage && ref === '@oyuncu' ? c.self : this.nearest(c.self, ref);
    }
    direction(self, dir) {
      const toward = (o) => Math.atan2(o.y - self.y, o.x - self.x) / DEG;
      switch (dir) {
        case 'sag': return 0; case 'sol': return 180; case 'yukari': return -90; case 'asagi': return 90;
        case 'imlec': return toward(this.pointer);
        case 'oyuncu': { const o = this.nearest(self, '@oyuncu'); if (o) return toward(o); }
        // eslint-disable-next-line no-fallthrough
        default: return self.angle + (self.heading || (self.flip ? 180 : 0));
      }
    }
    onScreen(t, pad = 0) {
      if (t.hud || t === this.stage) return true;
      return Math.abs(t.x - this.cam.x) <= this.W / 2 + t.halfW + pad && Math.abs(t.y - this.cam.y) <= this.H / 2 + t.halfH + pad;
    }
    pointerFor(t) { return t.hud ? [this.pointer.sx, this.pointer.sy] : [this.pointer.x, this.pointer.y]; }

    spawn(typeId, x, y) {
      const type = this.types[typeId];
      if (!type || this.things.length + this.fresh.length >= LIMIT) return null;
      const t = new Thing(this, type, { type: typeId, x, y });
      this.fresh.push(t);
      return t;
    }

    getVar(id, self) { const d = this.varDefs[id]; return d && d.own && self ? self.vars[id] ?? d.value ?? 0 : this.vars[id] ?? 0; }
    setVar(id, v, self) {
      const d = this.varDefs[id];
      if (!d) return;
      if (d.own && self) self.vars[id] = v;
      else { this.vars[id] = v; if (d.keep && this.store) this.store.set(id, v); }
    }
    addVar(id, n, self) { this.setVar(id, num(this.getVar(id, self)) + n, self); }

    /** Sayıyı oyuncuya gösterilecek biçime çevirir. */
    show(v) { return typeof v === 'number' ? String(Math.round(v * 10) / 10).replace('.', ',') : String(v ?? ''); }
    /** "Puan: {Puan}" → "Puan: 12" */
    fill(text, self) {
      return text.includes('{') ? text.replace(/\{([^{}]+)\}/g, (all, name) => {
        const key = name.trim().toLocaleLowerCase('tr');
        if (this.varNames[key]) return this.show(this.getVar(this.varNames[key], self));
        if (key === 'süre') { const s = Math.floor(this.time); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
        if (key === 'sahne') return this.scene.name;
        return all;
      }) : text;
    }
    typeName(id) { return this.types[id] ? this.types[id].name : ''; }

    sound(id) { if (id && this.audio) this.audio.play(id, (this.project.sounds[id] || {}).src); }
    music(id) { if (this.song === id) return; this.song = id; if (this.audio) this.audio.music(id, (this.project.sounds[id] || {}).src); }
    effect(kind, x, y, color, scale) { this.particles.emit(kind, x, y, color || '', scale); }
    popup(x, y, text) { this.popups.push({ x, y, text, t: 0 }); }
    after(sec, fn) { this.timers.push({ t: sec, fn }); }
    broadcast(msg) { this.queue.push([null, 'msg', { msg }]); }
    fire(thing, op, extra) { this.queue.push([thing, op, extra]); }

    finish(win) {
      if (this.over) return;
      this.over = { win, t: 0 };
      this.music('');
      this.sound(win ? 'kazanma' : 'kaybetme');
      if (win) for (let i = 0; i < 3; i++) this.after(i * 0.3, () => this.effect('konfeti', this.cam.x + rand(-0.35, 0.35) * this.W, this.cam.y - this.H * 0.1));
    }
    /** @sonraki, @bastan, @ilk, @kazan, @kaybet ya da sahne kimliği. Adımın sonunda uygulanır. */
    goTo(to) { if (!this.over) this.pending = to || '@sonraki'; }
    applyGoTo() {
      const to = this.pending, scenes = this.project.scenes;
      this.pending = null;
      if (to === '@kazan') return this.finish(true);
      if (to === '@kaybet') return this.finish(false);
      if (to === '@bastan') return this.retry();
      if (to === '@ilk') return this.reset();
      if (to === '@sonraki') {
        const next = scenes[scenes.findIndex((s) => s.id === this.scene.id) + 1];
        return next ? this.load(next.id) : this.finish(true);
      }
      return this.load(to);
    }
    /** Sahneyi, girildiği andaki değişkenlerle baştan başlatır. */
    retry() { this.vars = { ...this.entry }; this.load(this.scene.id); }

    /* ---------- kurallar ---------- */

    start(thing, i, c) {
      const hat = thing.hats[i], st = thing.hatState[i], mode = BLOCKS[hat.op].mode;
      if (st.thread && !st.thread.done) {
        if (mode === 'skip') return;
        if (mode === 'restart') st.thread.done = true;
      }
      if (this.threads.length > 1500) return;
      const th = { gen: exec(c, hat.b), thing, c, done: false };
      st.thread = th;
      if (this.resume(th)) this.threads.push(th);
    }
    /** Kural beklemeye geçtiyse true. */
    resume(th) {
      if (th.done || (th.ran && th.thing.gone)) return false;
      let r = { done: true };
      this.guard(() => { r = th.gen.next(); });
      th.ran = true;
      th.done = r.done;
      return !r.done;
    }
    poll(t, dt) {
      for (let i = 0; i < t.hats.length; i++) {
        const hat = t.hats[i], d = BLOCKS[hat.op];
        if (!d.poll || t.gone || t.dead) continue;
        const c = { self: t, other: null, g: this, done: false };
        if (d.poll(c, readAll(c, d, hat), t.hatState[i], dt)) this.start(t, i, c);
      }
    }
    dispatch() {
      const queue = this.queue; this.queue = [];
      for (const [thing, op, extra] of queue) {
        const targets = thing ? [thing] : [this.stage, ...this.things];
        for (const t of targets) {
          for (let i = 0; i < t.hats.length; i++) {
            if (t.hats[i].op !== op) continue;
            const d = BLOCKS[op], c = { self: t, other: null, g: this, done: false, ...extra };
            if (!d.match || d.match(c, readAll(c, d, t.hats[i]))) this.start(t, i, c);
          }
        }
      }
    }

    /* ---------- bir adım ---------- */

    step() {
      const dt = DT, p = this.pointer;
      this.input.begin();
      p.x = p.sx + this.cam.x - this.W / 2; p.y = p.sy + this.cam.y - this.H / 2;
      this.time += this.over ? 0 : dt; this.fuel = 60000;
      if (this.over) this.over.t += dt;
      if (this.fade > 0) this.fade -= dt;
      for (const t of this.timers.splice(0)) { if ((t.t -= dt) <= 0) this.guard(t.fn); else this.timers.push(t); }

      const old = this.threads; this.threads = [];
      if (!this.over) {
        this.poll(this.stage, dt);
        for (const t of this.things) if (t.hats.length) this.poll(t, dt);
      }
      this.dispatch();
      for (const th of old) if (this.resume(th)) this.threads.push(th);

      if (p.pressed && !this.over) {
        for (let i = this.things.length - 1; i >= 0; i--) {
          const t = this.things[i], b = t.visible && !t.gone && t.behaviors.find((x) => x.on && x.def.click);
          if (b && t.hit(...this.pointerFor(t), 4)) { this.guard(() => b.def.click(t, b.p, b.s, this)); break; }
        }
      }
      for (const t of this.things) if (!t.gone) this.guard(() => t.update(dt));

      this.world.step(dt);
      for (const t of this.things) {
        if (t.gone) continue;
        const b = t.body;
        if (!t.physical) { b.px = b.x; b.py = b.y; b.pa = b.a; if (b.vx || b.vy) b.moveTo(b.x + b.vx * dt, b.y + b.vy * dt); }
        for (const x of t.behaviors) if (x.on && x.def.late && !t.gone) this.guard(() => x.def.late(t, x.p, x.s, dt, this));
        t.phase = (t.phase + dt * (t.rate ?? (RATE[t.look.sprite] || 0.8))) % 1000;
      }
      this.contacts();
      this.edges();
      this.follow(dt);
      this.particles.step(dt);
      for (const q of this.popups) q.t += dt;
      this.popups = this.popups.filter((q) => q.t < 0.9);

      if (this.things.some((t) => t.gone)) { this.things = this.things.filter((t) => !t.gone); this.changed = true; }
      if (this.fresh.length) {
        const born = this.fresh.filter((t) => !t.gone); this.fresh = [];
        this.things.push(...born); this.changed = true;
        for (const t of born) { t.home = { x: t.x, y: t.y }; t.body.px = t.x; t.body.py = t.y; t.body.pa = t.body.a; this.begin(t); }
      }
      if (this.pending) this.applyGoTo();
    }

    contacts() {
      for (const e of this.world.events.slice()) {
        const a = e.a.data, b = e.b.data;
        if (!a || !b || a.gone || b.gone) continue;
        if (!e.on) {
          if (!a.touching.delete(b)) continue;
          b.touching.delete(a);
          this.fire(a, 'leave', { other: b }); this.fire(b, 'leave', { other: a });
          continue;
        }
        a.touching.add(b); b.touching.add(a);
        // Normal, dokunan nesneye göre çevrilir: ny > 0 → öteki altta.
        for (const [t, o, s] of [[a, b, 1], [b, a, -1]]) {
          const info = { nx: e.nx * s, ny: e.ny * s, impact: e.impact, solid: e.solid };
          for (const x of t.behaviors) if (x.on && x.def.touch && !t.gone && !o.gone) this.guard(() => x.def.touch(t, x.p, x.s, o, this, info));
          this.fire(t, 'touch', { other: o });
        }
      }
    }

    /** Dünyanın kenarları: oyuncu yandan çıkamaz, çukura düşen can kaybeder. */
    edges() {
      const { w, h } = this.scene.world;
      for (const t of this.things) {
        if (t.gone || t.hud || !t.physical) continue;
        if (t.role === 'oyuncu') {
          if (t.dead || t.has('bounds', 'sling')) continue;
          const x = clamp(t.x, Math.min(t.halfW * 0.6, w / 2), Math.max(w - t.halfW * 0.6, w / 2));
          if (x !== t.x) { t.moveTo(x, t.y, true); t.vx = 0; }
          if (this.world.gravity === 0) {
            const y = clamp(t.y, t.halfH * 0.7, h - t.halfH * 0.7);
            if (y !== t.y) { t.moveTo(t.x, y, true); t.vy = 0; }
          } else if (t.y - t.halfH > h + 60) this.fell(t);
          else if (t.has('flap') && t.y < t.halfH) { t.moveTo(t.x, t.halfH, true); t.vy = Math.max(t.vy, 0); }
        } else if (t.body.type !== STATIC && (t.y > h + 600 || t.y < -2500 || t.x < -2500 || t.x > w + 2500) && !t.has('sling', 'oscillate', 'patrol', 'wander')) t.destroy();
      }
    }
    fell(t) {
      const h = t.get('health');
      if (this.over) return;
      if (h && h.s.hp > 1) {
        h.s.hp--; if (h.p.var) this.setVar(h.p.var, h.s.hp);
        this.fire(t, 'hurt', {});
        this.sound('vurus'); h.s.safe = t.blink = Math.max(h.p.safe, 1);
        t.vx = t.vy = 0; t.moveTo(t.home.x, t.home.y); this.effect('pirilti', t.x, t.y);
      } else {
        if (h) { h.s.hp = 0; if (h.p.var) this.setVar(h.p.var, 0); }
        t.dead = true; t.visible = false; this.fire(t, 'dead', {});
        const end = h ? h.p.end : 'kaybet';
        this.after(0.3, () => { t.destroy(); if (end === 'kaybet') this.finish(false); else if (end === 'bastan') this.goTo('@bastan'); else if (end === 'kazan') this.finish(true); });
      }
    }

    follow(dt) {
      const c = this.cam, { w, h } = this.scene.world, t = c.target;
      c.px = c.x; c.py = c.y;
      if (t && !t.gone) {
        const snap = dt >= 1, rate = lerp(26, 1.6, clamp(c.smooth, 0, 100) / 100);
        c.lead = snap ? 0 : approach(c.lead, Math.abs(t.vx) > 30 ? Math.sign(t.vx) * c.ahead : c.lead, c.ahead * 1.6 * dt);
        const k = snap ? 1 : 1 - Math.exp(-dt * rate), far = Math.abs(t.y - c.y) > this.H * 0.24;
        c.x = lerp(c.x, t.x + c.lead, k);
        c.y = lerp(c.y, t.y - this.H * 0.06, far ? Math.min(k * 2, 1) : t.body.ground || snap || this.world.gravity === 0 ? k : k * 0.3);
      }
      c.x = clamp(c.x, this.W / 2, w - this.W / 2); c.y = clamp(c.y, this.H / 2, h - this.H / 2);
      c.shake = Math.max(0, c.shake - dt * 28);
    }

    /** Gerçek süreyi sabit adımlara böler; çizim için ara değeri döndürür. */
    advance(seconds) {
      this.acc = Math.min(this.acc + seconds * this.speed, DT * 6);
      while (this.acc >= DT) { this.acc -= DT; this.step(); }
      return this.acc / DT;
    }

    /** Dokunmatik ekran düğmeleri: sahnedeki davranışların ve kuralların istediği tuşlar. */
    pads() {
      const want = new Set(), scan = (v) => {
        if (Array.isArray(v)) v.forEach(scan);
        else if (v && typeof v === 'object') { if (v.op === 'key' || v.op === 'down' || v.op === 'keyup') want.add((v.a || {}).key ?? 'space'); Object.values(v).forEach(scan); }
      };
      const used = new Set(this.things.map((t) => t.type));
      for (const t of this.things) for (const b of t.behaviors) if (b.def.pad) b.def.pad(b.p).forEach((x) => want.add(x));
      for (const t of used) scan(t.scripts);
      scan(this.scene.scripts);
      if (this.things.some((t) => t.has('platformer')) && this.things.some((t) => t.has('ladder'))) { want.add('up'); want.add('down'); }
      return want;
    }

    /** Oyunun kendiliğinden çıkan "nasıl oynanır" satırları. touch: klavyesi olmayan aygıt. */
    hints(touch) {
      const out = new Set();
      for (const t of this.things) {
        for (const b of t.behaviors) {
          const h = b.def.help && b.def.help(b.p);
          if (h) out.add(touch && b.def.pad && !/dokun|parmak/i.test(h) ? 'Ekrandaki düğmelerle oyna' : h);
        }
      }
      return [...out];
    }

    /* ---------- çizim ---------- */

    /** Oyunu ctx'in (0,0)-(W,H) alanına çizer; s: birim başına aygıt pikseli. */
    draw(c, s, alpha = 1, o = {}) {
      const { W, H, cam } = this;
      let cx = lerp(cam.px, cam.x, alpha) - W / 2, cy = lerp(cam.py, cam.y, alpha) - H / 2;
      if (cam.shake > 0) { cx += Math.sin(this.time * 71) * cam.shake * 0.7; cy += Math.cos(this.time * 83) * cam.shake * 0.7; }
      c.save();
      c.beginPath(); c.rect(0, 0, W, H); c.clip();
      OM.backgrounds.draw(c, this.bg, W, H, cx, cy, this.time, s);
      c.save(); c.translate(-cx, -cy);
      for (const t of this.things) for (const b of t.behaviors) if (b.def.under && b.on) b.def.under(c, t, b.p, b.s, this);
      for (const t of this.things) if (!t.hud) this.drawThing(c, t, s, alpha, cx + W / 2, cy + H / 2);
      this.particles.draw(c);
      for (const q of this.popups) this.drawPopup(c, q);
      if (o.shapes) this.drawShapes(c);
      for (const t of this.things) if (t.speech && !t.hud && t.visible) OM.look.bubble(c, lerp(t.body.px, t.x, alpha), lerp(t.body.py, t.y, alpha) - t.halfH - 4, t.speech.text, cx, cx + W, cy);
      c.restore();
      for (const t of this.things) if (t.hud) this.drawThing(c, t, s, 1, 0, 0);
      if (this.stage.speech) OM.look.bubble(c, W / 2, H * 0.3, this.stage.speech.text, 0, W, 0);
      if (this.fade > 0) { c.fillStyle = `rgba(16,28,42,${clamp(this.fade / 0.28, 0, 1)})`; c.fillRect(0, 0, W, H); }
      c.restore();
    }

    drawThing(c, t, s, alpha, camX, camY) {
      if (!t.visible || t.alpha <= 0 || t.look.kind === 'none' || (t.blink > 0 && Math.floor(t.blink * 16) % 2)) return;
      if (t.sprite && t.sprite.ghost) return;
      const b = t.body;
      let x = lerp(b.px, b.x, alpha), y = lerp(b.py, b.y, alpha);
      if (t.depth !== 1) { x += (camX - x) * (1 - t.depth); y += (camY - y) * (1 - t.depth); }
      if (!t.hud && (Math.abs(x - camX) > this.W / 2 + t.w + t.h || Math.abs(y - camY) > this.H / 2 + t.w + t.h)) return;
      const L = t.look; L.w = t.w; L.h = t.h; L.color = t.color;
      c.save();
      c.translate(x + t.ox + (t.shakeT > 0 ? Math.sin(this.time * 90) * 2.5 : 0), y + t.oy);
      const a = lerp(b.pa, b.a, alpha) + t.sway * DEG;
      if (a) c.rotate(a);
      if (t.flip) c.scale(-1, 1);
      if (t.squash > 0) { c.translate(0, t.halfH * t.squash); c.scale(1 + t.squash * 0.7, 1 - t.squash); }
      if (t.pulse !== 1) c.scale(t.pulse, t.pulse);
      if (t.alpha < 1) c.globalAlpha *= t.alpha;
      if (t.shield) { const g = 0.35 + Math.sin(this.time * 12) * 0.15; c.save(); c.globalAlpha *= g; c.fillStyle = '#ffe066'; c.beginPath(); c.ellipse(0, 0, t.w * 0.75, t.h * 0.72, 0, 0, TAU); c.fill(); c.restore(); }
      const type = t.type;
      OM.look.draw(c, L, {
        scale: s, state: t.state, f: t.phase % 1, images: this.project.images,
        text: L.kind === 'text' ? this.fill(String(t.text), t) : '', value: type.var ? num(this.getVar(type.var, t)) : undefined,
      });
      c.restore();
    }

    drawPopup(c, q) {
      const u = q.t / 0.9;
      c.save(); c.globalAlpha = clamp((1 - u) * 2, 0, 1);
      c.font = OM.look.fontOf(20, 'rubik'); c.textAlign = 'center'; c.lineJoin = 'round';
      c.strokeStyle = OM.art.INK; c.lineWidth = 5; c.strokeText(q.text, q.x, q.y - 8 - u * 34);
      c.fillStyle = '#ffe066'; c.fillText(q.text, q.x, q.y - 8 - u * 34);
      c.restore();
    }

    /** "Çarpışma alanlarını göster" */
    drawShapes(c) {
      for (const t of this.things) {
        if (!t.physical || t.gone) continue;
        const b = t.body;
        c.beginPath();
        if (b.r) c.arc(b.wx[0], b.wy[0], b.r, 0, TAU);
        else { for (let i = 0; i < b.n; i++) c.lineTo(b.wx[i], b.wy[i]); c.closePath(); }
        c.lineWidth = 2; c.strokeStyle = b.sensor ? '#8a5cf0' : b.type === DYNAMIC ? '#ff4f2e' : '#0f9bd7'; c.stroke();
        c.globalAlpha = 0.12; c.fillStyle = c.strokeStyle; c.fill(); c.globalAlpha = 1;
      }
    }
  }

  return { Game, Thing, ROLES, DT, shapeOf };
});
