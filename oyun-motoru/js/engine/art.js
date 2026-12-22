/*
 * Çizim altyapısı: yerleşik görsellerin ortak fırçaları, kaydı ve bitmap önbelleği.
 *
 * Her görsel kendi tasarım kutusunda çizilir (sol üst 0,0). Işık hep sol üstten gelir:
 * solid() gövdeyi boyar, sağ alta gölge dilimi, sol üste ışık kenarı koyar. Dış çizgi
 * tek tek çizilmez; bitmap hazırlanırken görselin siluetinden üretilir.
 *
 * `stretch` görseller (zeminler) ölçeklenmez, istenen boyda yeniden çizilir; böylece
 * uzatılan bir platformun dokusu bozulmaz.
 */
OM.engine('art', function (OM) {
  'use strict';
  const { TAU, shade, clamp } = OM.util;
  const INK = '#1a2838';

  /* ---------- yol yardımcıları: ctx üstünde şekil izler, boyamaz ---------- */
  const rr = (c, x, y, w, h, r) => {
    r = Math.max(0, Math.min(r, w / 2, h / 2));         // tuval eksi yarıçapta hata fırlatır, çizim yarıda kalır
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
    c.closePath();
  };
  const ell = (c, x, y, rx, ry = rx, a = 0) => {
    rx = Math.max(0, rx); ry = Math.max(0, ry);
    c.moveTo(x + rx * Math.cos(a), y + rx * Math.sin(a));
    c.ellipse(x, y, rx, ry, a, 0, TAU);
    c.closePath();
  };
  const poly = (c, ...p) => {
    c.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.closePath();
  };
  /** Köşeleri yuvarlatılmış çokgen. */
  const rpoly = (c, r, ...p) => {
    const n = p.length / 2;
    c.moveTo((p[0] + p[2]) / 2, (p[1] + p[3]) / 2);
    for (let i = 1; i <= n; i++) {
      const a = (i % n) * 2, b = ((i + 1) % n) * 2;
      c.arcTo(p[a], p[a + 1], (p[a] + p[b]) / 2, (p[a + 1] + p[b + 1]) / 2, r);
    }
    c.closePath();
  };
  /** Verilen noktaların arasından geçen kapalı yumuşak eğri. */
  const blob = (c, ...p) => {
    const n = p.length / 2;
    const mx = (i) => (p[i * 2] + p[((i + 1) % n) * 2]) / 2, my = (i) => (p[i * 2 + 1] + p[((i + 1) % n) * 2 + 1]) / 2;
    c.moveTo(mx(n - 1), my(n - 1));
    for (let i = 0; i < n; i++) c.quadraticCurveTo(p[i * 2], p[i * 2 + 1], mx(i), my(i));
    c.closePath();
  };
  const star = (c, x, y, R, r, n = 5, turn = -TAU / 4) => {
    for (let i = 0; i < n * 2; i++) {
      const a = turn + (i * TAU) / (n * 2), d = i % 2 ? r : R;
      if (i) c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); else c.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    c.closePath();
  };

  /* ---------- boyama ---------- */
  const fill = (c, color, trace) => { c.beginPath(); trace(); c.fillStyle = color; c.fill(); };
  const line = (c, color, width, trace, cap = 'round') => {
    c.beginPath(); trace(); c.strokeStyle = color; c.lineWidth = width; c.lineCap = cap; c.lineJoin = 'round'; c.stroke();
  };
  /** Hacimli gövde. sh: gölge kayması [x,y] ya da 0; hi: ışık kenarı kalınlığı. */
  const solid = (c, color, trace, sh = [5, 6], hi = 2, dark = shade(color, -0.2), light = shade(color, 0.4)) => {
    fill(c, color, trace);
    c.save();
    c.clip();
    if (hi) {
      c.beginPath(); c.rect(-900, -900, 9000, 3000);
      c.translate(hi, hi); trace(); c.translate(-hi, -hi);
      c.fillStyle = light; c.fill('evenodd');
    }
    if (sh) {
      c.beginPath(); c.rect(-900, -900, 9000, 3000);
      c.translate(-sh[0], -sh[1]); trace(); c.translate(sh[0], sh[1]);
      c.fillStyle = dark; c.fill('evenodd');
    }
    c.restore();
  };
  const within = (c, trace, draw) => { c.save(); c.beginPath(); trace(); c.clip(); draw(); c.restore(); };
  const at = (c, x, y, a, draw) => { c.save(); c.translate(x, y); if (a) c.rotate(a); draw(); c.restore(); };

  const eye = (c, x, y, rx, ry, iris, shut, look = 1) => {
    if (shut) { line(c, INK, 2.6, () => { c.moveTo(x - rx, y); c.quadraticCurveTo(x, y + ry * 0.7, x + rx, y); }); return; }
    fill(c, '#ffffff', () => ell(c, x, y, rx, ry));
    if (iris) fill(c, iris, () => ell(c, x + look, y + 0.5, rx * 0.82, ry * 0.86));
    fill(c, INK, () => ell(c, x + look * 1.6, y + 0.6, rx * (iris ? 0.42 : 0.6), ry * (iris ? 0.62 : 0.62)));
    fill(c, '#ffffff', () => ell(c, x + look * 1.6 - rx * 0.28, y - ry * 0.32, rx * 0.26));
  };

  /** Aynı girdiye hep aynı sonucu veren serpme (taş, çatlak, susam yerleri). */
  const noise = (i, j = 0) => {
    const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };

  /* ---------- kayıt ---------- */
  const defs = {}, order = [];
  /**
   * box: tasarım kutusu, w/h: sahneye bırakıldığındaki boy, color: boyanabilir ana renk,
   * hit: çarpışma alanı (kutu birimiyle [x,y,g,y] ya da {r}), frames: durum → kare sayısı.
   */
  const add = (id, name, group, box, o) => {
    defs[id] = { id, name, group, box, w: box[0], h: box[1], frames: {}, heading: 0, edge: 1, ...o };
    order.push(id);
  };

  /* ---------- bitmap önbelleği ---------- */
  const cache = new Map();
  let used = 0, budget = 26e6;       // piksel
  const makeCanvas = (w, h) => {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil(w)); cv.height = Math.max(1, Math.ceil(h));
    return cv;
  };
  const remember = (key, make) => {
    let b = cache.get(key);
    if (b) { cache.delete(key); cache.set(key, b); return b; }
    b = make();
    cache.set(key, b);
    used += b.canvas.width * b.canvas.height;
    for (const [k, old] of cache) {
      if (used <= budget || k === key) break;
      cache.delete(k); used -= old.canvas.width * old.canvas.height;
      old.canvas.width = 0;
    }
    return b;
  };
  /** Ara ölçekleri az sayıda basamağa yuvarlar ki yakınlaştırırken önbellek işe yarasın. */
  const step = (s) => Math.pow(2, Math.ceil(Math.log2(clamp(s, 0.2, 6)) * 2 - 0.02) / 2);

  /** Siluetin çevresine düz renk kenar çizer (koyu çizgi ya da beyaz çıkartma payı). */
  const outline = (src, px, color) => {
    const pad = Math.ceil(px) + 1;
    const out = makeCanvas(src.width + pad * 2, src.height + pad * 2), o = out.getContext('2d');
    const n = px > 5 ? 28 : 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      o.drawImage(src, pad + Math.cos(a) * px, pad + Math.sin(a) * px);
    }
    o.globalCompositeOperation = 'source-in';
    o.fillStyle = color; o.fillRect(0, 0, out.width, out.height);
    o.globalCompositeOperation = 'source-over';
    o.drawImage(src, pad, pad);
    return { canvas: out, pad };
  };

  const palette = (color) => ({ base: color, dark: shade(color, -0.22), deep: shade(color, -0.42), light: shade(color, 0.4) });

  /** Tek kareyi boyar; c, görselin sol üst köşesine ötelenmiş ve ölçeklenmiş olmalı. */
  const paint = (c, def, w, h, color, state, f) => {
    const p = { state, f, w, h };
    if (!def.stretch) c.scale(w / def.box[0], h / def.box[1]);
    def.paint(c, palette(color || def.color || '#888888'), p);
  };

  const CHUNK = 512;
  /**
   * Görseli (0,0) merkezli çizer. scale: birim başına aygıt pikseli.
   * edge: 'none' | 'dark' | 'white'.
   */
  const draw = (ctx, id, w, h, o = {}) => {
    const def = defs[id] || defs.box;
    w = Math.max(Math.round(w), 2); h = Math.max(Math.round(h), 2);
    const s = step(o.scale || 1);
    const state = def.frames[o.state] ? o.state : def.frames.idle ? 'idle' : '';
    const n = def.frames[state] || 1, frame = n > 1 ? Math.floor((o.f || 0) * n) % n : 0;
    const color = o.color || '';
    let edge = def.edge ? o.edge || 'dark' : o.edge === 'white' ? 'white' : 'none';
    if (def.stretch && edge === 'dark') edge = 'none';
    const base = [id, w, h, color, state, frame, s, edge].join('|');

    if (def.stretch && edge === 'none' && w > CHUNK * 1.2) {
      for (let x = 0; x < w; x += CHUNK) {
        const cw = Math.min(CHUNK, w - x);
        const b = remember(base + '|' + x, () => {
          const canvas = makeCanvas(cw * s, (h + 24) * s), c = canvas.getContext('2d');
          c.scale(s, s); c.translate(-x, 12);
          paint(c, def, w, h, color, state, frame / n);
          return { canvas };
        });
        ctx.drawImage(b.canvas, -w / 2 + x, -h / 2 - 12, cw, h + 24);
      }
      return;
    }

    const bleed = def.bleed ?? 0.12;       // kutudan taşan kulak, kuyruk vb. için pay
    const bx = def.stretch ? 12 : w * bleed, by = def.stretch ? 12 : h * bleed;
    const b = remember(base, () => {
      const src = makeCanvas((w + bx * 2) * s, (h + by * 2) * s), c = src.getContext('2d');
      c.scale(s, s); c.translate(bx, by);
      c.save(); paint(c, def, w, h, color, state, frame / n); c.restore();
      const size = Math.min(w, h);
      const out = edge === 'none' ? { canvas: src, pad: 0 }
        : edge === 'white' ? outline(src, clamp(size * 0.07, 2.5, 7) * s, '#ffffff')
          : outline(src, clamp(size * 0.036, 1.1, 3.2) * s, INK);
      if (def.glow) {
        // Işıma siluete girmez: dış çizgi üretildikten sonra arkaya boyanır.
        const g = out.canvas.getContext('2d');
        g.setTransform(s * w / def.box[0], 0, 0, s * h / def.box[1], out.pad + bx * s, out.pad + by * s);
        g.globalCompositeOperation = 'destination-over';
        def.glow(g, palette(color || def.color), { state, f: frame / n });
      }
      return out;
    });
    const p = b.pad / s;
    ctx.drawImage(b.canvas, -w / 2 - bx - p, -h / 2 - by - p, b.canvas.width / s, b.canvas.height / s);
  };

  /** Kütüphane ve listeler için küçük resim. */
  const thumb = (id, size, o = {}) => {
    const def = defs[id] || defs.box;
    const dpr = o.dpr || 2, cv = makeCanvas(size * dpr, size * dpr), c = cv.getContext('2d');
    const room = size - (o.pad ?? 12);
    let w = o.w || def.w, h = o.h || def.h;
    if (def.stretch) { w = def.thumb ? def.thumb[0] : Math.min(w, 110); h = def.thumb ? def.thumb[1] : Math.min(h, 70); }
    const over = def.frames.run ? 1.1 : 1;       // koşarken şapka, kulak kutudan taşar
    const k = Math.min(room / (w * over), room / (h * over));
    c.scale(dpr, dpr); c.translate(size / 2, size / 2); c.scale(k, k);
    draw(c, id, w, h, { scale: k * dpr, color: o.color, edge: o.edge || 'white', state: o.state, f: o.f });
    cv.style.width = cv.style.height = size + 'px';
    return cv;
  };

  const clear = () => { cache.clear(); used = 0; };

  return {
    INK, defs, order, add, draw, thumb, clear, makeCanvas, remember, outline, step, noise,
    setBudget(px) { budget = px; },
    brush: { rr, ell, poly, rpoly, blob, star, fill, line, solid, within, at, eye, noise, INK },
  };
});
