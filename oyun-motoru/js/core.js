/*
 * Oyun Tezgâhı — çekirdek
 *
 * Derleme adımı yoktur: dosyalar sıradan <script> ile yüklenir, bu yüzden
 * index.html çift tıklanınca da (file://) çalışır.
 *
 *   OM.engine(ad, fabrika)  → hem editörde hem dışa aktarılan oyunda bulunan modül
 *   OM.editor(ad, fabrika)  → yalnızca editörde bulunan modül
 *
 * Dışa aktarma, motor modüllerinin kaynak metnini fabrikaların toString()
 * çıktısından toplar. Kural: bir motor fabrikası yalnızca kendi içindekileri ve
 * OM üzerinden aldıklarını kullanmalı; dosyanın dışından bir şeye uzanmamalı.
 */
(function boot(root) {
  'use strict';

  const parts = [];
  const OM = {
    version: '1.0.0',
    engine(name, factory) {
      parts.push([name, factory]);
      OM[name] = factory(OM);
    },
    editor(name, factory) {
      OM[name] = factory(OM);
    },
    /** Tek dosyalık oyunun içine gömülecek motor kaynağı. */
    engineSource() {
      return `(${boot.toString()})(globalThis);\n` +
        parts.map(([name, f]) => `OM.engine(${JSON.stringify(name)}, ${f.toString()});`).join('\n');
    },
  };

  /* ---------- sayılar ---------- */
  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const approach = (v, to, step) => (v < to ? Math.min(v + step, to) : Math.max(v - step, to));
  /** Metin de gelebilir, boş da: her zaman sonlu bir sayı döner. */
  const num = (v, or = 0) => {
    const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : Number(v);
    return Number.isFinite(n) ? n : or;
  };

  /* Testler tekrarlanabilir olsun diye rastgelelik tek yerden geçer. */
  let rng = Math.random;
  const seed = (s) => {
    if (s == null) { rng = Math.random; return; }
    let a = s >>> 0;
    rng = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const random = () => rng();
  const rand = (a, b) => a + rng() * (b - a);
  const pick = (list) => list[Math.floor(rng() * list.length)];

  let counter = 0;
  const uid = (prefix = 'n') =>
    prefix + Date.now().toString(36).slice(-5) + (counter++).toString(36) + Math.floor(Math.random() * 1296).toString(36);

  const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));

  /* ---------- renkler (#rrggbb) ---------- */
  const parse = (hex) => {
    let h = String(hex || '#000000').replace('#', '');
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    const n = parseInt(h.slice(0, 6), 16);
    return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 0, 0];
  };
  const hex = (r, g, b) =>
    '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => {
    const p = parse(a), q = parse(b);
    return hex(lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t));
  };
  /** Artı değer açar; eksi değer griye değil lacivert-siyaha doğru koyultur, gölgeler canlı kalır. */
  const shade = (c, amt) => (amt >= 0 ? mix(c, '#ffffff', amt) : mix(c, '#0b1a2e', -amt));
  const alpha = (c, a) => { const p = parse(c); return `rgba(${p[0]},${p[1]},${p[2]},${a})`; };

  OM.util = {
    TAU, DEG, clamp, lerp, approach, num, seed, random, rand, pick, uid, clone, parse, hex, mix, shade, alpha,
  };

  root.OM = OM;
})(globalThis);
