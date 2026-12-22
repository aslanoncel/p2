/*
 * Fizik: dışbükey çokgen + daire çarpışması, dönebilen katı cisimler.
 *
 * Çözücü, küçük alt adımlar ve yumuşak temaslarla çalışır (Box2D v3'ün "TGS Soft"
 * yaklaşımı): önce yaylı çözüm, sonra konum, ardından yayın eklediği hızı geri alan
 * bir gevşetme. Böylece kutular titremeden üst üste durur, sert düşüşler sekmez.
 *
 * Eksenler ekranla aynıdır: x sağa, y aşağı. Açı radyan, saat yönünde artar.
 * Çokgen köşeleri ekranda saat yönünde sıralanır; kutunun 0. kenarı üst kenarıdır.
 */
OM.engine('physics', function (OM) {
  'use strict';
  const { clamp } = OM.util;

  const STATIC = 0, KINEMATIC = 1, DYNAMIC = 2;
  const CELL = 128;            // geniş tarama ızgarası
  const SUBSTEPS = 4;
  const TOUCH = 0.75;          // bu kadar yakınsa "değiyor" sayılır
  const PUSH_MAX = 420;        // iç içe geçmeyi açarken en yüksek hız (px/sn)
  const BOUNCE_MIN = 70;       // bunun altındaki çarpmalar sekmez
  const SPEED_MAX = 4000;
  const KEY = 2097152;         // 2^21: çift anahtarı = a.id * KEY + b.id

  let nextId = 1;

  /* ---------- şekiller ---------- */
  const shapes = {
    circle: (r, ox = 0, oy = 0) => ({ r, ox, oy }),
    box(w, h, ox = 0, oy = 0) {
      const a = w / 2, b = h / 2;
      return { pts: [ox - a, oy - b, ox + a, oy - b, ox + a, oy + b, ox - a, oy + b] };
    },
    /** Köşeleri kesik kutu: karakterler küçük çıkıntılara takılmasın diye. */
    chamfer(w, h, c, ox = 0, oy = 0) {
      const a = w / 2, b = h / 2;
      c = Math.min(c, a * 0.9, b * 0.9);
      return {
        pts: [
          ox - a + c, oy - b, ox + a - c, oy - b, ox + a, oy - b + c, ox + a, oy + b - c,
          ox + a - c, oy + b, ox - a + c, oy + b, ox - a, oy + b - c, ox - a, oy - b + c,
        ],
      };
    },
    triangle: (w, h) => ({ pts: [0, -h / 2, w / 2, h / 2, -w / 2, h / 2] }),
  };

  class Body {
    constructor(o = {}) {
      this.id = nextId++;
      this.x = o.x || 0; this.y = o.y || 0; this.a = o.a || 0;
      this.px = this.x; this.py = this.y; this.pa = this.a;   // önceki adım (çizimde ara değer için)
      this.vx = o.vx || 0; this.vy = o.vy || 0; this.va = 0;
      this.type = o.type ?? STATIC;
      this.sensor = !!o.sensor;      // değer ama itmez
      this.oneWay = !!o.oneWay;      // yalnızca üstünden durdurur
      this.rotates = !!o.rotates;
      this.actor = !!o.actor;        // oyuncu gibi canlılar
      this.soft = !!o.soft;          // canlıların içinden geçer (düşman, eşya)
      this.listen = o.listen !== false;
      this.bounce = o.bounce || 0;
      this.friction = o.friction ?? 0.5;
      this.gravity = o.gravity ?? 1;
      this.drag = o.drag || 0;       // havada yavaşlama
      this.density = o.density || 1;
      this.data = o.data || null;
      this.drop = 0;                 // > 0 iken tek yönlü platformdan aşağı geçer (sn)
      this.ground = null; this.gnx = 0; this.gny = -1;
      this.wall = 0; this.ceil = false;
      this.world = null;
      this.minX = this.minY = this.maxX = this.maxY = 0;
      this.dx = this.dy = 0; this.c = 1; this.s = 0;
      this.setShape(o.shape || shapes.box(40, 40));
    }

    setShape(shape) {
      this.shape = shape;
      const pts = shape.pts;
      this.n = pts ? pts.length / 2 : 0;
      this.r = pts ? 0 : shape.r;
      this.wx = new Float64Array(this.n || 1);
      this.wy = new Float64Array(this.n || 1);
      this.nx = new Float64Array(this.n || 1);
      this.ny = new Float64Array(this.n || 1);
      this.updateMass();
      this.updateGeometry();
      if (this.world) this.world.touchStatic(this);
    }

    updateMass() {
      let area = 0, inertia = 0;
      if (this.r) {
        area = Math.PI * this.r * this.r;
        inertia = area * this.r * this.r / 2;
      } else {
        const p = this.shape.pts;
        for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
          const cr = p[j] * p[i + 1] - p[i] * p[j + 1];
          area += cr / 2;
          inertia += cr * (p[j] * p[j] + p[j] * p[i] + p[i] * p[i] + p[j + 1] * p[j + 1] + p[j + 1] * p[i + 1] + p[i + 1] * p[i + 1]) / 12;
        }
        area = Math.abs(area); inertia = Math.abs(inertia);
      }
      this.mass = Math.max(area * this.density * 0.001, 0.001);
      const dyn = this.type === DYNAMIC;
      this.im = dyn ? 1 / this.mass : 0;
      this.ii = dyn && this.rotates ? 1 / Math.max(inertia * this.density * 0.001, 0.001) : 0;
    }

    /** Dünya koordinatlarındaki köşeler, kenar normalleri ve sınır kutusu. */
    updateGeometry() {
      const c = Math.cos(this.a), s = Math.sin(this.a);
      if (this.r) {
        const ox = this.shape.ox, oy = this.shape.oy;
        const x = this.x + ox * c - oy * s, y = this.y + ox * s + oy * c;
        this.wx[0] = x; this.wy[0] = y;
        this.minX = x - this.r; this.maxX = x + this.r;
        this.minY = y - this.r; this.maxY = y + this.r;
        return;
      }
      const p = this.shape.pts, n = this.n, wx = this.wx, wy = this.wy;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < n; i++) {
        const lx = p[i * 2], ly = p[i * 2 + 1];
        const x = this.x + lx * c - ly * s, y = this.y + lx * s + ly * c;
        wx[i] = x; wy[i] = y;
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      for (let i = 0; i < n; i++) {
        const k = i + 1 === n ? 0 : i + 1;
        const ex = wx[k] - wx[i], ey = wy[k] - wy[i], l = Math.hypot(ex, ey) || 1;
        this.nx[i] = ey / l; this.ny[i] = -ex / l;
      }
      this.minX = x0; this.minY = y0; this.maxX = x1; this.maxY = y1;
    }

    moveTo(x, y, a) {
      this.x = x; this.y = y;
      if (a !== undefined) this.a = a;
      this.updateGeometry();
      if (this.world) this.world.touchStatic(this);
    }

    setType(type) {
      if (this.type === type) return;
      this.type = type;
      this.updateMass();
      if (this.world) this.world.staticDirty = true;
    }

    contains(x, y, pad = 0) {
      if (this.r) return Math.hypot(x - this.wx[0], y - this.wy[0]) <= this.r + pad;
      for (let i = 0; i < this.n; i++) {
        if (this.nx[i] * (x - this.wx[i]) + this.ny[i] * (y - this.wy[i]) > pad) return false;
      }
      return true;
    }
  }

  /* ---------- dar tarama: iki şekil arasındaki temas noktaları ---------- */
  const M = { n: 0, nx: 0, ny: 0, x: [0, 0], y: [0, 0], s: [0, 0], id: [0, 0] };
  const sa = new Float64Array(16), sb = new Float64Array(16);

  /** A'nın her kenar normali için B'nin o kenara uzaklığı; en büyüğünü döndürür. */
  function separations(A, B, out) {
    let best = -Infinity;
    for (let i = 0; i < A.n; i++) {
      const nx = A.nx[i], ny = A.ny[i], off = nx * A.wx[i] + ny * A.wy[i];
      let min = Infinity;
      for (let j = 0; j < B.n; j++) {
        const d = nx * B.wx[j] + ny * B.wy[j] - off;
        if (d < min) min = d;
      }
      out[i] = min;
      if (min > best) best = min;
    }
    return best;
  }

  function argmax(arr, n) {
    let k = 0;
    for (let i = 1; i < n; i++) if (arr[i] > arr[k]) k = i;
    return k;
  }

  /**
   * Yan yana duran iki sabit zeminin ortak kenarı dışarıya kapalıdır; oradan gelen
   * temas gerçek değildir (karakter düz yolda "görünmez duvara" takılırdı).
   */
  function hiddenFace(world, ref, inc, e) {
    let owner = ref, other = inc, f = e;
    if (ref.type !== STATIC) {
      if (inc.type !== STATIC) return false;
      owner = inc; other = ref; f = -1;
      for (let i = 0; i < inc.n; i++) {
        if (inc.nx[i] * ref.nx[e] + inc.ny[i] * ref.ny[e] < -0.98) { f = i; break; }
      }
      if (f < 0) {
        // Kenar değil köşe teması: köşenin bir yanı kapalıysa çapraz itiş de sahtedir.
        let v = 0, min = Infinity;
        for (let i = 0; i < inc.n; i++) {
          const d = ref.nx[e] * inc.wx[i] + ref.ny[e] * inc.wy[i];
          if (d < min) { min = d; v = i; }
        }
        const prev = v === 0 ? inc.n - 1 : v - 1;
        return hiddenCorner(world, inc, v, prev) || hiddenCorner(world, inc, v, v);
      }
    }
    const nx = owner.nx[f], ny = owner.ny[f], tx = -ny, ty = nx;
    const k = f + 1 === owner.n ? 0 : f + 1;
    const b0 = tx * owner.wx[f] + ty * owner.wy[f], b1 = tx * owner.wx[k] + ty * owner.wy[k];
    let h0 = Infinity, h1 = -Infinity;
    for (let j = 0; j < other.n; j++) {
      const d = tx * other.wx[j] + ty * other.wy[j];
      if (d < h0) h0 = d; if (d > h1) h1 = d;
    }
    const lo = Math.max(Math.min(b0, b1), h0), hi = Math.min(Math.max(b0, b1), h1);
    if (hi < lo) return false;
    const m = (lo + hi) / 2 - b0;
    return world.covered(owner.wx[f] + tx * m + nx, owner.wy[f] + ty * m + ny, owner);
  }

  /** P'nin v köşesine komşu f kenarı, köşenin dibinde başka bir sabit katıya mı yaslı? */
  function hiddenCorner(world, P, v, f) {
    const g = f === v ? (v === 0 ? P.n - 1 : v - 1) : v;    // köşedeki öteki kenar
    return world.covered(P.wx[v] + P.nx[f] - P.nx[g], P.wy[v] + P.ny[f] - P.ny[g], P);
  }

  /** ref'in e kenarına göre öteki çokgenin en yakın kenarını kırpar. */
  function clip(ref, inc, e, flip, margin) {
    const nx = ref.nx[e], ny = ref.ny[e], tx = -ny, ty = nx;
    const e2 = e + 1 === ref.n ? 0 : e + 1;
    let k = 0, min = Infinity;
    for (let i = 0; i < inc.n; i++) {
      const d = nx * inc.nx[i] + ny * inc.ny[i];
      if (d < min) { min = d; k = i; }
    }
    const k2 = k + 1 === inc.n ? 0 : k + 1;
    let ax = inc.wx[k], ay = inc.wy[k], bx = inc.wx[k2], by = inc.wy[k2];
    const lo = tx * ref.wx[e] + ty * ref.wy[e], hi = tx * ref.wx[e2] + ty * ref.wy[e2];
    const t0 = Math.min(lo, hi), t1 = Math.max(lo, hi);
    let da = tx * ax + ty * ay, db = tx * bx + ty * by;
    if ((da < t0 && db < t0) || (da > t1 && db > t1)) return 0;
    const cut = (limit, sign) => {
      const oa = (da - limit) * sign, ob = (db - limit) * sign;   // artı → dışarıda
      if (oa > 0 && ob <= 0) { const u = oa / (oa - ob); ax += (bx - ax) * u; ay += (by - ay) * u; da = limit; }
      else if (ob > 0 && oa <= 0) { const u = ob / (ob - oa); bx += (ax - bx) * u; by += (ay - by) * u; db = limit; }
    };
    cut(t0, -1); cut(t1, 1);
    const off = nx * ref.wx[e] + ny * ref.wy[e];
    const base = (flip ? 4096 : 0) | (e << 7) | (k << 2);
    let n = 0;
    for (let i = 0; i < 2; i++) {
      const x = i ? bx : ax, y = i ? by : ay, s = nx * x + ny * y - off;
      if (s > margin) continue;
      M.x[n] = x - nx * s / 2; M.y[n] = y - ny * s / 2; M.s[n] = s; M.id[n] = base | i;
      n++;
    }
    M.nx = flip ? -nx : nx; M.ny = flip ? -ny : ny;
    return n;
  }

  function polyPoly(A, B, margin, world) {
    if (separations(A, B, sa) > margin) return 0;
    if (separations(B, A, sb) > margin) return 0;
    for (let guard = 0; guard < 8; guard++) {
      const i = argmax(sa, A.n), j = argmax(sb, B.n);
      const useB = sb[j] > sa[i] + 0.05;
      const ref = useB ? B : A, inc = useB ? A : B, e = useB ? j : i;
      if ((useB ? sb[j] : sa[i]) === -Infinity) return 0;
      if (hiddenFace(world, ref, inc, e)) { if (useB) sb[j] = -Infinity; else sa[i] = -Infinity; continue; }
      return clip(ref, inc, e, useB, margin);
    }
    return 0;
  }

  /** Normal çokgenden daireye bakar. */
  function polyCircle(P, C, margin, world, onlyTop) {
    const cx = C.wx[0], cy = C.wy[0], r = C.r;
    const far = (i) => P.nx[i] * (cx - P.wx[i]) + P.ny[i] * (cy - P.wy[i]);
    let e = 0, best = -Infinity;
    if (onlyTop) best = far(0);
    else {
      for (let i = 0; i < P.n; i++) {
        const s = far(i);
        if (s > best) { best = s; e = i; }
      }
    }
    if (best > r + margin) return 0;
    const k = e + 1 === P.n ? 0 : e + 1;
    const ax = P.wx[e], ay = P.wy[e], bx = P.wx[k], by = P.wy[k];
    const ex = bx - ax, ey = by - ay, len2 = ex * ex + ey * ey;
    const u = ((cx - ax) * ex + (cy - ay) * ey) / len2;
    let nx = P.nx[e], ny = P.ny[e], s = best - r;
    if (u < 0 || u > 1) {
      if (onlyTop) return 0;
      if (best > 0.001) {
        const v = u < 0 ? e : k, side = u < 0 ? (e === 0 ? P.n - 1 : e - 1) : k;
        const dx = cx - P.wx[v], dy = cy - P.wy[v], d = Math.hypot(dx, dy);
        if (d > r + margin) return 0;
        // Bitişik zeminin köşesi: top yuvarlanırken takılmasın, açık kenarın normali kullanılsın.
        const shut = P.type === STATIC, he = shut && hiddenCorner(world, P, v, e), hs = shut && hiddenCorner(world, P, v, side);
        if (he && hs) return 0;
        if (he) { nx = P.nx[side]; ny = P.ny[side]; s = far(side) - r; if (s > margin) return 0; }
        else if (!hs && d > 1e-6) { nx = dx / d; ny = dy / d; s = d - r; }
      }
    }
    M.nx = nx; M.ny = ny;
    M.x[0] = cx - nx * (r + s / 2); M.y[0] = cy - ny * (r + s / 2); M.s[0] = s; M.id[0] = e;
    return 1;
  }

  function circleCircle(A, B, margin) {
    const dx = B.wx[0] - A.wx[0], dy = B.wy[0] - A.wy[0], d = Math.hypot(dx, dy);
    const s = d - A.r - B.r;
    if (s > margin) return 0;
    const nx = d > 1e-6 ? dx / d : 0, ny = d > 1e-6 ? dy / d : -1;
    M.nx = nx; M.ny = ny;
    M.x[0] = A.wx[0] + nx * (A.r + s / 2); M.y[0] = A.wy[0] + ny * (A.r + s / 2); M.s[0] = s; M.id[0] = 0;
    return 1;
  }

  /** Normal her zaman A'dan B'ye bakar. */
  function collide(A, B, margin, world) {
    if (A.r && B.r) return circleCircle(A, B, margin);
    if (B.r) return polyCircle(A, B, margin, world);
    if (A.r) {
      const n = polyCircle(B, A, margin, world);
      M.nx = -M.nx; M.ny = -M.ny;
      return n;
    }
    return polyPoly(A, B, margin, world);
  }

  function softness(hertz, zeta, h) {
    const w = 2 * Math.PI * hertz, a1 = 2 * zeta + h * w, a2 = h * w * a1, a3 = 1 / (1 + a2);
    return { bias: w / a1, mass: a2 * a3, impulse: a3 };
  }

  /* ---------- dünya ---------- */
  class World {
    constructor() {
      this.bodies = [];
      this.gravity = 1800;
      this.pairs = new Map();
      this.stamp = 0;
      this.grid = new Map();       // yalnızca sabit cisimler
      this.staticDirty = true;
      this.events = [];
      this.contacts = [];
    }

    add(body) {
      body.world = this;
      this.bodies.push(body);
      if (body.type === STATIC) this.staticDirty = true;
      return body;
    }

    remove(body) {
      const i = this.bodies.indexOf(body);
      if (i < 0) return;
      this.bodies.splice(i, 1);
      body.world = null;
      body.gone = true;
      if (body.type === STATIC) this.staticDirty = true;
      for (const [key, p] of this.pairs) {
        if (p.a === body || p.b === body) this.pairs.delete(key);
      }
    }

    touchStatic(body) { if (body.type === STATIC) this.staticDirty = true; }

    rebuildStatic() {
      this.grid.clear();
      for (const b of this.bodies) if (b.type === STATIC) this.insert(this.grid, b, 0);
      this.staticDirty = false;
    }

    insert(grid, b, pad) {
      const x0 = Math.floor((b.minX - pad) / CELL), x1 = Math.floor((b.maxX + pad) / CELL);
      const y0 = Math.floor((b.minY - pad) / CELL), y1 = Math.floor((b.maxY + pad) / CELL);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const k = x * 65536 + y;
          const cell = grid.get(k);
          if (cell) cell.push(b); else grid.set(k, [b]);
        }
      }
    }

    cellAt(x, y) {
      if (this.staticDirty) this.rebuildStatic();
      return this.grid.get(Math.floor(x / CELL) * 65536 + Math.floor(y / CELL));
    }

    /** Nokta başka bir sabit katının içinde mi? */
    covered(x, y, except) {
      const cell = this.cellAt(x, y);
      if (!cell) return false;
      for (const b of cell) if (b !== except && !b.sensor && !b.oneWay && b.contains(x, y, 0.01)) return true;
      return false;
    }

    /** Noktadaki katı cisim (sabit ya da hareketli). */
    solidAt(x, y, except) {
      const cell = this.cellAt(x, y);
      if (cell) for (const b of cell) if (b !== except && !b.sensor && b.contains(x, y)) return b;
      for (const b of this.bodies) {
        if (b.type !== STATIC && b !== except && !b.sensor && !b.soft && !b.actor &&
          x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY && b.contains(x, y)) return b;
      }
      return null;
    }

    /** (x,y)'den aşağı doğru ilk katıya uzaklık; yoksa Infinity. */
    dropDistance(x, y, max, except) {
      let best = Infinity;
      const test = (b) => {
        if (b === except || b.sensor || b.soft || b.actor || x < b.minX || x > b.maxX || b.maxY < y || b.minY > y + max) return;
        let t;
        if (b.r) {
          const dx = x - b.wx[0];
          t = b.wy[0] - Math.sqrt(Math.max(b.r * b.r - dx * dx, 0)) - y;
        } else {
          t = -Infinity;
          for (let i = 0; i < b.n; i++) {
            if (b.ny[i] >= -1e-6) continue;    // yalnızca yukarı bakan kenarlar
            const d = -(b.nx[i] * (x - b.wx[i]) + b.ny[i] * (y - b.wy[i])) / b.ny[i];
            if (d > t) t = d;
          }
        }
        if (t >= -2 && t <= max && t < best) best = t;
      };
      const cx = Math.floor(x / CELL);
      if (this.staticDirty) this.rebuildStatic();
      for (let cy = Math.floor(y / CELL); cy <= Math.floor((y + max) / CELL); cy++) {
        const cell = this.grid.get(cx * 65536 + cy);
        if (cell) cell.forEach(test);
      }
      for (const b of this.bodies) if (b.type !== STATIC) test(b);
      return best;
    }

    step(dt) {
      this.stamp++;
      this.events.length = 0;
      if (this.staticDirty) this.rebuildStatic();
      const movers = [];
      for (const b of this.bodies) {
        b.px = b.x; b.py = b.y; b.pa = b.a;
        if (b.type === STATIC) continue;
        if (b.drop > 0) b.drop -= dt;
        b.ground = null; b.wall = 0; b.ceil = false;
        b.dx = b.dy = 0; b.c = 1; b.s = 0;
        movers.push(b);
      }
      this.findPairs(movers, dt);
      this.solve(movers, dt);
      for (const b of movers) b.updateGeometry();
      this.finish();
    }

    findPairs(movers, dt) {
      const fresh = new Map();
      this.contacts.length = 0;
      for (const b of movers) {
        // Hızına göre genişlet: hızlı düşen cisim zemine girmeden temas bulunur.
        const g = b.type === DYNAMIC ? Math.abs(this.gravity * b.gravity) * dt * dt : 0;
        b.pad = Math.min(Math.hypot(b.vx, b.vy) * dt + g, 90) + 2;
        const x0 = Math.floor((b.minX - b.pad) / CELL), x1 = Math.floor((b.maxX + b.pad) / CELL);
        const y0 = Math.floor((b.minY - b.pad) / CELL), y1 = Math.floor((b.maxY + b.pad) / CELL);
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const cell = this.grid.get(x * 65536 + y);
            if (cell) for (const o of cell) this.pair(b, o, b.pad);
          }
        }
        this.insert(fresh, b, b.pad);
      }
      for (const cell of fresh.values()) {
        for (let i = 0; i < cell.length; i++) {
          for (let j = i + 1; j < cell.length; j++) this.pair(cell[i], cell[j], cell[i].pad + cell[j].pad);
        }
      }
    }

    pair(p, q, margin) {
      if (p.maxX + margin < q.minX || q.maxX + margin < p.minX || p.maxY + margin < q.minY || q.maxY + margin < p.minY) return;
      const a = p.id < q.id ? p : q, b = a === p ? q : p;
      const ghost = a.sensor || b.sensor || (a.im === 0 && b.im === 0) ||
        (a.soft && (b.actor || b.soft)) || (b.soft && a.actor);
      if (ghost && !a.listen && !b.listen) return;
      const key = a.id * KEY + b.id;
      let c = this.pairs.get(key);
      if (c && c.stamp === this.stamp) return;
      const seen = !!c;
      if (!c) c = { a, b, key, n: 0, nx: 0, ny: 0, pts: [{}, {}], touching: false, solid: false, way: false, stamp: 0, impact: 0 };
      let n;
      if (!ghost && a.oneWay !== b.oneWay) n = this.oneWay(c, a, b, margin);
      else n = collide(a, b, ghost ? 0 : margin, this);
      if (!n && !seen) return;
      c.stamp = this.stamp;
      c.solid = !ghost && n > 0;
      c.hit = n > 0;
      if (!seen) this.pairs.set(key, c);
      if (!n) { c.n = 0; return; }
      // Önceki adımın itkilerini taşı: çözüm sıcak başlar, yığınlar titremez.
      const old0 = c.n > 0 ? c.pts[0] : null, old1 = c.n > 1 ? c.pts[1] : null;
      const id0 = old0 && old0.id, jn0 = old0 && old0.jn, jt0 = old0 && old0.jt;
      const id1 = old1 && old1.id, jn1 = old1 && old1.jn, jt1 = old1 && old1.jt;
      c.n = n; c.nx = M.nx; c.ny = M.ny;
      for (let i = 0; i < n; i++) {
        const t = c.pts[i];
        t.id = M.id[i]; t.x = M.x[i]; t.y = M.y[i]; t.s = M.s[i]; t.jn = 0; t.jt = 0; t.top = 0;
        if (old0 && id0 === t.id) { t.jn = jn0; t.jt = jt0; } else if (old1 && id1 === t.id) { t.jn = jn1; t.jt = jt1; }
      }
      if (c.solid) this.contacts.push(c);
    }

    /** Tek yönlü platform: yalnızca üstünden gelen durur. */
    oneWay(c, a, b, margin) {
      const P = a.oneWay ? a : b, C = P === a ? b : a;
      const nx = P.nx[0], ny = P.ny[0], off = nx * P.wx[0] + ny * P.wy[0];
      let low;
      if (C.r) low = nx * C.wx[0] + ny * C.wy[0] - off - C.r;
      else {
        low = Infinity;
        for (let i = 0; i < C.n; i++) low = Math.min(low, nx * C.wx[i] + ny * C.wy[i] - off);
      }
      if (C.drop > 0) c.way = false;
      else if (low >= -1) c.way = true;
      else if (low < -12) c.way = false;
      if (!c.way || low > margin) return 0;
      let n;
      if (C.r) n = polyCircle(P, C, margin, this, true);
      else {
        if (separations(C, P, sa) > margin) return 0;
        n = clip(P, C, 0, false, margin);
      }
      if (P === b) { M.nx = -M.nx; M.ny = -M.ny; }
      return n;
    }

    solve(movers, dt) {
      const h = dt / SUBSTEPS, inv = 1 / h;
      const soft = softness(60, 10, h), hard = softness(120, 10, h);
      const list = this.contacts;

      for (const c of list) {
        const { a, b, nx, ny } = c, tx = ny, ty = -nx, im = a.im + b.im;
        c.soft = a.im === 0 || b.im === 0 ? hard : soft;
        c.mu = Math.sqrt(a.friction * b.friction);
        c.e = Math.max(a.bounce, b.bounce);
        c.impact = 0;
        for (let i = 0; i < c.n; i++) {
          const p = c.pts[i];
          p.ax = p.x - a.x; p.ay = p.y - a.y; p.bx = p.x - b.x; p.by = p.y - b.y;
          p.s0 = p.s - ((p.bx - p.ax) * nx + (p.by - p.ay) * ny);
          const na = p.ax * ny - p.ay * nx, nb = p.bx * ny - p.by * nx;
          const ta = p.ax * ty - p.ay * tx, tb = p.bx * ty - p.by * tx;
          p.mn = 1 / (im + a.ii * na * na + b.ii * nb * nb);
          p.mt = 1 / (im + a.ii * ta * ta + b.ii * tb * tb);
          p.vr = (b.vx - b.va * p.by - a.vx + a.va * p.ay) * nx + (b.vy + b.va * p.bx - a.vy - a.va * p.ax) * ny;
          if (-p.vr > c.impact) c.impact = -p.vr;
        }
      }

      const push = (c, p, jx, jy) => {
        const a = c.a, b = c.b;
        a.vx -= jx * a.im; a.vy -= jy * a.im; a.va -= a.ii * (p.ax * jy - p.ay * jx);
        b.vx += jx * b.im; b.vy += jy * b.im; b.va += b.ii * (p.bx * jy - p.by * jx);
      };

      // İki noktalı temasta sıra her geçişte döner; hep aynı köşeden başlamak kuleyi yana yatırır.
      let turn = 0;
      const relax = (useBias) => {
        turn ^= 1;
        for (const c of list) {
          const { a, b, nx, ny } = c, tx = ny, ty = -nx;
          for (let q = 0; q < c.n; q++) {
            const p = c.pts[c.n === 2 ? q ^ turn : 0];
            // Temas kollarını bu adımdaki dönmeyle birlikte çevir, güncel aralığı bul.
            const rx = b.dx + b.c * p.bx - b.s * p.by - a.dx - a.c * p.ax + a.s * p.ay;
            const ry = b.dy + b.s * p.bx + b.c * p.by - a.dy - a.s * p.ax - a.c * p.ay;
            const s = rx * nx + ry * ny + p.s0;
            let bias = 0, ms = 1, is = 0;
            if (s > 0) bias = s * inv;
            else if (useBias) { bias = Math.max(c.soft.bias * s, -PUSH_MAX); ms = c.soft.mass; is = c.soft.impulse; }
            const vn = (b.vx - b.va * p.by - a.vx + a.va * p.ay) * nx + (b.vy + b.va * p.bx - a.vy - a.va * p.ax) * ny;
            const jn = Math.max(p.jn - p.mn * ms * (vn + bias) - is * p.jn, 0), d = jn - p.jn;
            p.jn = jn;
            if (jn > p.top) p.top = jn;
            push(c, p, d * nx, d * ny);
          }
          if (c.mu > 0) {
            for (let i = 0; i < c.n; i++) {
              const p = c.pts[i];
              const vt = (b.vx - b.va * p.by - a.vx + a.va * p.ay) * tx + (b.vy + b.va * p.bx - a.vy - a.va * p.ax) * ty;
              const lim = c.mu * p.jn, jt = clamp(p.jt - p.mt * vt, -lim, lim), d = jt - p.jt;
              p.jt = jt;
              push(c, p, d * tx, d * ty);
            }
          }
        }
      };

      for (let k = 0; k < SUBSTEPS; k++) {
        for (const b of movers) {
          if (b.im === 0) continue;
          b.vy += this.gravity * b.gravity * h;
          if (b.drag) { const f = 1 / (1 + h * b.drag); b.vx *= f; b.vy *= f; }
          // Yuvarlanan top sonsuza dek gitmesin.
          b.va *= 1 / (1 + h * (b.r ? 0.9 : 0.3));
          const v = Math.hypot(b.vx, b.vy);
          if (v > SPEED_MAX) { b.vx *= SPEED_MAX / v; b.vy *= SPEED_MAX / v; }
        }
        for (const c of list) {
          for (let i = 0; i < c.n; i++) {
            const p = c.pts[i];
            if (p.jn || p.jt) push(c, p, p.jn * c.nx + p.jt * c.ny, p.jn * c.ny - p.jt * c.nx);
          }
        }
        relax(true);
        for (const b of movers) {
          b.dx += b.vx * h; b.dy += b.vy * h; b.x += b.vx * h; b.y += b.vy * h;
          if (b.va) {
            b.a += b.va * h;
            const t = b.a - b.pa; b.c = Math.cos(t); b.s = Math.sin(t);
          }
        }
        relax(false);
      }

      for (const c of list) {
        if (!c.e) continue;
        const { a, b, nx, ny } = c;
        for (let i = 0; i < c.n; i++) {
          const p = c.pts[i];
          if (p.vr > -BOUNCE_MIN || p.top === 0) continue;
          const vn = (b.vx - b.va * p.by - a.vx + a.va * p.ay) * nx + (b.vy + b.va * p.bx - a.vy - a.va * p.ax) * ny;
          const jn = Math.max(p.jn - p.mn * (vn + c.e * p.vr), 0), d = jn - p.jn;
          p.jn = jn;
          push(c, p, d * nx, d * ny);
        }
      }
    }

    /** Zemin/duvar bilgisini yazar, başlayan ve biten temasları sıraya koyar. */
    finish() {
      for (const [key, c] of this.pairs) {
        let on = false;
        if (c.stamp === this.stamp && c.hit) {
          if (!c.solid) on = true;
          else {
            const { a, b, nx, ny } = c;
            for (let i = 0; i < c.n; i++) {
              const p = c.pts[i];
              const s = (b.dx - a.dx) * nx + (b.dy - a.dy) * ny + p.s;
              if (p.top > 0 || s < TOUCH) { on = true; break; }
            }
            if (on) { this.stand(b, a, nx, ny); this.stand(a, b, -nx, -ny); }
          }
        }
        if (on !== c.touching) {
          c.touching = on;
          this.events.push({ on, a: c.a, b: c.b, nx: c.nx, ny: c.ny, impact: c.impact, solid: c.solid });
        }
        if (c.stamp !== this.stamp) this.pairs.delete(key);
      }
    }

    stand(body, other, nx, ny) {
      if (body.im === 0) return;
      if (ny < -0.55) {
        // Zıplayıp ayrılan cisim, temas kaydı bitmemiş olsa da yerde sayılmaz.
        const v = (body.vx - other.vx) * nx + (body.vy - other.vy) * ny;
        if (v < 40 && (!body.ground || ny < body.gny)) { body.ground = other; body.gnx = nx; body.gny = ny; }
      } else if (ny > 0.55) body.ceil = true;
      else body.wall = nx > 0 ? -1 : 1;
    }
  }

  return { World, Body, shapes, STATIC, KINEMATIC, DYNAMIC };
});
