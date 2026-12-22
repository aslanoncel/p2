/*
 * Arka planlar: gökyüzü + farklı hızda kayan katmanlar (paralaks).
 *
 * Katmanlar yatayda dikişsiz yinelenen şeritlerdir; bir kez boyanır, sonra yalnızca
 * kaydırılır. Hareketli küçük şeyler (balon, vapur, kar) her karede çizilir.
 */
OM.engine('backgrounds', function (OM) {
  'use strict';
  const { TAU, shade, mix, alpha } = OM.util;
  const { remember, makeCanvas, draw: sprite } = OM.art;
  const { rr, ell, poly, rpoly, blob, fill, line, noise } = OM.art.brush;
  const sin = Math.sin;

  const defs = {}, order = [];
  const add = (id, name, o) => { defs[id] = { id, name, ...o }; order.push(id); };

  const sky = (c, W, H, ...stops) => {
    const g = c.createLinearGradient(0, 0, 0, H);
    stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[1], s[0]) : g.addColorStop(i / (stops.length - 1), s)));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  };
  /** Dikişsiz tepe hattı: yalnızca tam sayı frekanslar. */
  const ridge = (c, W, H, y, amp, seed, color, freq = 1) => {
    c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W; x += 6) {
      const u = (x / W) * TAU;
      c.lineTo(x, y + amp * (sin(u * 2 * freq + seed) * 0.5 + sin(u * 3 * freq + seed * 2.3) * 0.32 + sin(u * 7 * freq + seed * 4.1) * 0.18));
    }
    c.lineTo(W, H); c.closePath(); c.fillStyle = color; c.fill();
  };
  /** Kenara denk gelen parçayı öbür kenara da çizer. */
  const wrap = (W, x, r, draw) => { draw(x); if (x - r < 0) draw(x + W); if (x + r > W) draw(x - W); };

  /** Kayan şerit. f: kameraya göre hız (0 sabit, 1 dünyayla aynı). Düz çizimde (wide) hepsi dünyayla akar. */
  const strip = (e, name, tile, f, paint, drift = 0, y = 0) => {
    const { c, W, H, s } = e, w = Math.round(W * tile);
    if (e.wide !== undefined) f = 1;
    const b = remember(['bg', e.id, name, W, H, s, e.color].join('|'), () => {
      const canvas = makeCanvas(w * s, H * s), g = canvas.getContext('2d');
      g.scale(s, s); paint(g, w, H);
      return { canvas };
    });
    let x = -(((e.x * f + drift) % w) + w) % w;
    for (; x < W; x += w) c.drawImage(b.canvas, x, y, w, H);
  };

  const puffs = (n, color, y0, y1, k) => (c, w) => {
    for (let i = 0; i < n; i++) {
      const s = k * (0.7 + noise(i, 2) * 0.7), y = y0 + noise(i, 4) * (y1 - y0);
      wrap(w, (i + 0.5 + (noise(i, 1) - 0.5) * 0.5) * (w / n), 90 * s, (x) => {
        c.save(); c.translate(x, y); c.scale(s, s);
        fill(c, mix(color, '#8fbfe6', 0.3), () => blob(c, -62, 24, -58, 0, -38, 0, -30, -28, 4, -32, 18, -10, 48, -12, 62, 18, 48, 38, -50, 38));
        fill(c, color, () => blob(c, -62, 18, -58, -4, -38, -4, -30, -30, 4, -34, 18, -13, 48, -15, 62, 12, 46, 24, -50, 24));
        c.restore();
      });
    }
  };

  /* ---------- Kapadokya ---------- */
  const cone = (c, x, base, h, w, body, top) => {
    fill(c, body, () => { c.moveTo(x - w, base); c.bezierCurveTo(x - w * 0.5, base - h * 0.35, x - w * 0.42, base - h * 0.7, x - w * 0.26, base - h); c.lineTo(x + w * 0.26, base - h); c.bezierCurveTo(x + w * 0.42, base - h * 0.7, x + w * 0.5, base - h * 0.35, x + w, base); c.closePath(); });
    fill(c, shade(body, -0.1), () => { c.moveTo(x + w * 0.12, base - h); c.lineTo(x + w * 0.26, base - h); c.bezierCurveTo(x + w * 0.42, base - h * 0.7, x + w * 0.5, base - h * 0.35, x + w, base); c.lineTo(x + w * 0.3, base); c.closePath(); });
    if (top) fill(c, top, () => blob(c, x - w * 0.56, base - h * 0.98, x - w * 0.4, base - h * 1.16, x, base - h * 1.3, x + w * 0.4, base - h * 1.16, x + w * 0.56, base - h * 0.98, x, base - h * 0.93));
  };
  add('kapadokya', 'Kapadokya', {
    paint(e) {
      const { c, W, H, t } = e;
      sky(c, W, H, '#5f93cf', ['#a9c3e2', 0.3], ['#ffcf9f', 0.62], '#ffe7bf');
      if (!e.wide) { fill(c, 'rgba(255,246,214,.55)', () => ell(c, W * 0.74, H * 0.56, 74)); fill(c, '#fff6dc', () => ell(c, W * 0.74, H * 0.56, 46)); }
      strip(e, 'uzak', 1.5, 0.08, (g, w) => { ridge(g, w, H, H * 0.66, 34, 1.2, '#e9bfae'); });
      const fly = (i, col, k, y, f, v) => {
        if (e.wide) return;
        const span = W + 260, x = (((i * 337 - e.x * f + t * v) % span) + span) % span - 130;
        c.save(); c.translate(x, H * y + sin(t * 0.5 + i) * 7); c.globalAlpha = k < 0.5 ? 0.8 : 1;
        sprite(c, 'hotair', 92 * k, 129 * k, { color: col, scale: e.s, edge: 'none' }); c.restore();
      };
      fly(1, '#d98a86', 0.34, 0.24, 0.07, 2.4); fly(2.2, '#8fa9cf', 0.3, 0.4, 0.07, 2); fly(3.1, '#e8b45f', 0.4, 0.15, 0.09, 3);
      strip(e, 'orta', 1.7, 0.18, (g, w) => {
        const col = '#e2a588';
        ridge(g, w, H, H * 0.76, 22, 3.1, col);
        for (let i = 0; i < 13; i++) { const h = 70 + noise(i, 8) * 80; wrap(w, (i + noise(i, 9) * 0.7) * (w / 13), 40, (x) => cone(g, x, H * 0.82, h, 22 + noise(i) * 14, mix(col, '#f6cfae', noise(i, 3) * 0.5), i % 3 ? '#bb7e68' : null)); }
        g.fillStyle = col; g.fillRect(0, H * 0.815, w, H);
      });
      fly(4.4, '#e2412f', 0.72, 0.2, 0.2, 5); fly(6.1, '#2f8fb8', 0.6, 0.36, 0.17, 4);
      strip(e, 'yakin', 1.9, 0.34, (g, w) => {
        const col = '#cf8a68';
        for (let i = 0; i < 8; i++) { const h = 90 + noise(i, 18) * 110; wrap(w, (i + 0.2 + noise(i, 29) * 0.6) * (w / 8), 64, (x) => { cone(g, x, H, h + 40, 34 + noise(i, 5) * 18, mix(col, '#e9b08a', noise(i, 13) * 0.6), i % 2 ? '#99593f' : '#a8694c'); fill(g, 'rgba(80,38,30,.55)', () => { rr(g, x - 6, H - h * 0.62, 9, 13, 4); if (i % 2) rr(g, x + 3, H - h * 0.4, 8, 12, 4); }); }); }
        ridge(g, w, H, H * 0.93, 12, 5.2, '#b97457');
      });
    },
  });

  /* ---------- İstanbul ---------- */
  const minaret = (c, x, base, h) => { c.rect(x - 2.4, base - h, 4.8, h); c.rect(x - 4.6, base - h * 0.62, 9.2, 4); c.rect(x - 4.2, base - h * 0.84, 8.4, 3.4); poly(c, x - 3.4, base - h, x, base - h - 24, x + 3.4, base - h); };
  const mosque = (c, x, base, k, color) => fill(c, color, () => {
    c.rect(x - 84 * k, base - 34 * k, 168 * k, 34 * k); c.rect(x - 48 * k, base - 54 * k, 96 * k, 30 * k);
    const dome = (dx, y, r) => { c.moveTo(x + dx * k + r * k, base - y * k); c.arc(x + dx * k, base - y * k, r * k, 0, Math.PI, true); c.closePath(); };
    dome(0, 54, 42); dome(-54, 34, 22); dome(54, 34, 22); dome(-82, 26, 10); dome(82, 26, 10);
    c.rect(x - 1.2, base - 110 * k, 2.4, 16 * k);
    minaret(c, x - 98 * k, base, 118 * k); minaret(c, x + 98 * k, base, 118 * k); minaret(c, x - 62 * k, base, 134 * k); minaret(c, x + 62 * k, base, 134 * k);
  });
  const galata = (c, x, base, k, color) => { fill(c, color, () => { c.rect(x - 15 * k, base - 84 * k, 30 * k, 84 * k); c.rect(x - 18 * k, base - 92 * k, 36 * k, 9 * k); c.rect(x - 14 * k, base - 104 * k, 28 * k, 13 * k); poly(c, x - 17 * k, base - 104 * k, x, base - 146 * k, x + 17 * k, base - 104 * k); }); };
  const roofs = (c, w, base, color, seed, lit) => {
    let x = 0, i = 0;
    while (x < w) {
      const b = Math.min(20 + noise(i, seed) * 22, w - x), h = 14 + noise(i, seed + 1) * 26;
      fill(c, color, () => { c.rect(x, base - h, b + 0.6, h + 60); if (i % 2) poly(c, x - 1, base - h, x + b / 2, base - h - 9, x + b + 1, base - h); });
      if (lit) for (let q = 0; q < 3; q++) if (noise(i, q + 40) > 0.45 && b > 16) fill(c, '#ffd98a', () => c.rect(x + 5 + q * 8, base - h + 7 + (q % 2) * 9, 3.4, 5));
      x += b; i++;
    }
  };
  add('istanbul', 'İstanbul', {
    paint(e) {
      const { c, W, H, t } = e, sea = H * 0.78;
      sky(c, W, sea, '#4a5f9e', ['#a7729f', 0.38], ['#f59a78', 0.72], '#ffd38a');
      if (!e.wide) { fill(c, 'rgba(255,240,190,.5)', () => ell(c, W * 0.3, sea - 46, 78)); fill(c, '#fff2c4', () => ell(c, W * 0.3, sea - 46, 48)); }
      strip(e, 'tepe', 1.6, 0.06, (g, w) => { ridge(g, w, H, sea - 44, 16, 2.2, '#b07795'); mosque(g, w * 0.62, sea - 50, 0.6, '#a56c8e'); roofs(g, w, sea - 24, '#a0688c', 7); });
      for (let i = 0; i < 5; i++) {
        const x = ((i * 223 + t * 16 - e.x * 0.1) % (W + 80) + W + 80) % (W + 80) - 40, y = H * (0.16 + noise(i, 6) * 0.24) + sin(t * 1.2 + i * 2) * 7, f = 5 + sin(t * 6 + i) * 4;
        line(c, '#fff6ec', 2.4, () => { c.moveTo(x - 11, y - f); c.quadraticCurveTo(x - 5, y - 3, x, y); c.quadraticCurveTo(x + 5, y - 3, x + 11, y - f); });
      }
      strip(e, 'sehir', 2, 0.14, (g, w) => { const col = '#6d4a78'; mosque(g, w * 0.24, sea - 14, 1, col); galata(g, w * 0.55, sea - 8, 1.15, col); mosque(g, w * 0.83, sea - 12, 0.76, col); roofs(g, w, sea + 2, col, 3, true); });
      const g = c.createLinearGradient(0, sea, 0, H); g.addColorStop(0, '#e58d7c'); g.addColorStop(0.35, '#7d6296'); g.addColorStop(1, '#39406f');
      c.fillStyle = g; c.fillRect(0, sea, W, H - sea);
      if (!e.wide) for (let i = 0; i < 10; i++) fill(c, alpha('#ffe9b0', 0.62 - i * 0.05), () => { const w = 84 - i * 4 + sin(t * 1.6 + i) * 14; rr(c, W * 0.3 - w / 2, sea + 4 + i * 9, w, 3, 1.5); });
      // vapur
      const fx = ((W * 0.9 - t * 12 - e.x * 0.24) % (W + 300) + W + 300) % (W + 300) - 150, fy = sea + 22 + sin(t * 1.1) * 1.6;
      c.save(); c.translate(fx, fy); c.scale(-1, 1);
      fill(c, '#2a2f55', () => poly(c, -64, 0, 70, 0, 56, 16, -56, 16)); fill(c, '#fff4e4', () => { rr(c, -56, -14, 108, 14, 2); rr(c, -40, -26, 74, 13, 2); });
      fill(c, '#5d6f9e', () => { for (let i = 0; i < 9; i++) c.rect(-50 + i * 11, -10, 6, 5); for (let i = 0; i < 6; i++) c.rect(-34 + i * 11, -22, 6, 5); });
      fill(c, '#ffc62e', () => rr(c, -6, -44, 13, 19, 2)); fill(c, '#2a2f55', () => rr(c, -6, -44, 13, 6, 2)); fill(c, '#e2412f', () => c.rect(-64, 0, 134, 3)); c.restore();
      for (let i = 0; i < 26; i++) fill(c, 'rgba(255,255,255,.14)', () => rr(c, ((noise(i) * W * 1.3 - e.x * 0.3 + t * 5) % (W + 60) + W + 60) % (W + 60) - 30, sea + 10 + noise(i, 2) * (H - sea - 14), 22 + noise(i, 3) * 24, 2, 1));
    },
  });

  /* ---------- gündüz, orman, kar ---------- */
  add('gunduz', 'Güneşli tepeler', {
    paint(e) {
      const { c, W, H, t } = e;
      sky(c, W, H, '#58b5ee', '#a5ddf7', '#e6f8fb');
      if (!e.wide) { fill(c, 'rgba(255,244,190,.5)', () => ell(c, W * 0.84, H * 0.18, 62)); fill(c, '#fff0a8', () => ell(c, W * 0.84, H * 0.18, 40)); }
      strip(e, 'bulut1', 1.7, 0.05, puffs(6, '#ffffff', H * 0.12, H * 0.36, 0.6), -t * 3);
      strip(e, 'uzak', 1.5, 0.12, (g, w) => ridge(g, w, H, H * 0.62, 46, 0.6, '#a9dcc6'));
      strip(e, 'bulut2', 1.9, 0.1, puffs(5, '#ffffff', H * 0.2, H * 0.44, 1), -t * 7);
      strip(e, 'orta', 1.7, 0.22, (g, w) => {
        ridge(g, w, H, H * 0.75, 36, 2.6, '#7ecb8f');
        for (let i = 0; i < 16; i++) wrap(w, (i + noise(i, 3)) * (w / 16), 20, (x) => { const y = H * 0.78 + noise(i, 5) * 26, r = 11 + noise(i) * 9; fill(g, '#5cae78', () => ell(g, x, y, r, r * 1.2)); fill(g, '#6cbf86', () => ell(g, x - r * 0.24, y - r * 0.26, r * 0.7, r * 0.8)); });
      });
      strip(e, 'yakin', 1.9, 0.36, (g, w) => { ridge(g, w, H, H * 0.88, 24, 4.4, '#58b46b'); ridge(g, w, H, H * 0.95, 14, 1.4, '#489f5e', 2); });
    },
  });
  add('orman', 'Orman', {
    paint(e) {
      const { c, W, H, t } = e;
      sky(c, W, H, '#bfe8c4', '#8fd0a4', '#5cab82');
      const trunks = (n, col, w0, leaf) => (g, w) => {
        for (let i = 0; i < n; i++) wrap(w, (i + noise(i, 4) * 0.7) * (w / n), 40, (x) => { const b = w0 * (0.7 + noise(i, 6) * 0.7); fill(g, col, () => poly(g, x - b, -10, x + b, -10, x + b * 1.5, H, x - b * 1.5, H)); if (i % 2) line(g, col, b * 0.7, () => { g.moveTo(x, H * 0.44); g.quadraticCurveTo(x + b * 3, H * 0.4, x + b * 5, H * 0.3); }); });
        for (let i = 0; i < n * 2; i++) wrap(w, i * (w / (n * 2)), 90, (x) => fill(g, leaf, () => ell(g, x, -8 + noise(i, 9) * 20, 74, 46 + noise(i, 2) * 40)));
      };
      strip(e, 'uzak', 1.5, 0.1, trunks(12, '#79bd95', 9, '#86c79e'));
      for (let i = 0; i < 4; i++) fill(c, `rgba(255,255,214,${0.13 + sin(t * 0.7 + i * 2) * 0.05})`, () => { const x = W * (0.1 + i * 0.27); poly(c, x, 0, x + 56, 0, x - 60, H, x - 170, H); });
      strip(e, 'orta', 1.7, 0.22, trunks(9, '#4b9070', 14, '#579f79'));
      strip(e, 'yakin', 1.9, 0.4, (g, w) => { trunks(6, '#2f6d57', 20, '#377a5e')(g, w); ridge(g, w, H, H * 0.88, 20, 1.8, '#2b6650', 2); });
    },
  });
  add('kar', 'Karlı dağlar', {
    paint(e) {
      const { c, W, H, t } = e;
      sky(c, W, H, '#7fb2dd', '#bfdcf0', '#eef6fb');
      const peak = (g, x, y, h, w, col) => { fill(g, col, () => poly(g, x - w, y, x, y - h, x + w, y)); fill(g, shade(col, -0.12), () => poly(g, x, y - h, x + w, y, x + w * 0.16, y)); fill(g, '#ffffff', () => poly(g, x, y - h, x + w * 0.34, y - h * 0.66, x + w * 0.16, y - h * 0.7, x + w * 0.04, y - h * 0.56, x - w * 0.12, y - h * 0.68, x - w * 0.32, y - h * 0.62)); };
      strip(e, 'dag', 1.6, 0.08, (g, w) => { for (let i = 0; i < 7; i++) wrap(w, (i + noise(i, 7) * 0.5) * (w / 7), 190, (x) => peak(g, x, H * 0.84, 170 + noise(i, 3) * 150, 130 + noise(i, 4) * 50, '#8fa9cb')); ridge(g, w, H, H * 0.8, 20, 1.1, '#dbe9f5'); });
      strip(e, 'cam', 1.8, 0.2, (g, w) => { for (let i = 0; i < 18; i++) wrap(w, (i + noise(i, 2) * 0.7) * (w / 18), 34, (x) => { const h = 60 + noise(i, 5) * 60, y = H * 0.92; for (let k = 0; k < 3; k++) { const u = k / 3; fill(g, k === 2 ? '#6f9aa6' : '#5b8796', () => poly(g, x, y - h * (0.5 + u * 0.5), x + h * (0.3 - u * 0.12), y - h * u * 0.62, x - h * (0.3 - u * 0.12), y - h * u * 0.62)); } }); ridge(g, w, H, H * 0.88, 16, 3.3, '#f7fbff'); });
      for (let i = 0; i < 60; i++) { const d = 0.4 + noise(i) * 0.6, x = ((noise(i, 2) * W * 1.2 + sin(t * d + i) * 18 - e.x * 0.4 * d) % (W + 20) + W + 20) % (W + 20) - 10, y = (noise(i, 3) * H + t * 46 * d) % (H + 10); fill(c, alpha('#ffffff', 0.5 + d * 0.5), () => ell(c, x, y, 1 + d * 2.4)); }
    },
  });

  /* ---------- gece, uzay, deniz, mağara ---------- */
  const stars = (n, r, seed) => (g, w, H) => { for (let i = 0; i < n; i++) fill(g, alpha(i % 5 ? '#ffffff' : '#ffe2a8', 0.35 + noise(i, seed) * 0.65), () => ell(g, noise(i, seed + 1) * w, noise(i, seed + 2) * H, r * (0.5 + noise(i, seed + 3) * 0.8))); };
  add('gece', 'Yıldızlı gece', {
    paint(e) {
      const { c, W, H, t } = e;
      sky(c, W, H, '#16244d', '#2c447c', '#5a6fa8');
      strip(e, 'yildiz', 1.4, 0.03, stars(130, 1.6, 11));
      for (let i = 0; i < 8; i++) fill(c, alpha('#ffffff', 0.3 + 0.7 * Math.abs(sin(t * 1.3 + i * 1.9))), () => { const x = noise(i, 61) * W, y = noise(i, 62) * H * 0.5; poly(c, x, y - 6, x + 1.4, y - 1.4, x + 6, y, x + 1.4, y + 1.4, x, y + 6, x - 1.4, y + 1.4, x - 6, y, x - 1.4, y - 1.4); });
      if (!e.wide) { fill(c, 'rgba(255,248,214,.14)', () => ell(c, W * 0.8, H * 0.22, 82)); fill(c, '#fdf4d0', () => ell(c, W * 0.8, H * 0.22, 46)); fill(c, '#e9dcab', () => { ell(c, W * 0.8 - 14, H * 0.22 - 10, 9, 8); ell(c, W * 0.8 + 13, H * 0.22 + 12, 12, 10); }); }
      strip(e, 'uzak', 1.5, 0.1, (g, w) => ridge(g, w, H, H * 0.68, 40, 0.9, '#3f5590'));
      strip(e, 'orta', 1.7, 0.2, (g, w) => { ridge(g, w, H, H * 0.8, 26, 2.9, '#2d4078'); roofs(g, w, H * 0.86, '#253567', 5, true); });
      strip(e, 'yakin', 1.9, 0.36, (g, w) => ridge(g, w, H, H * 0.92, 20, 4.8, '#1b2950', 2));
    },
  });
  add('uzay', 'Uzay', {
    paint(e) {
      const { c, W, H, t } = e;
      sky(c, W, H, '#0d1233', '#1a1a4a', '#2a1f57');
      strip(e, 'bulutsu', 1.5, 0.04, (g, w) => {
        for (let i = 0; i < 9; i++) { const x = noise(i, 1) * w, y = noise(i, 2) * H, r = 130 + noise(i, 3) * 150; for (const dx of [-w, 0, w]) { const q = g.createRadialGradient(x + dx, y, 0, x + dx, y, r); const col = ['#7a3fd0', '#2f6fd8', '#d0468f'][i % 3]; q.addColorStop(0, alpha(col, 0.34)); q.addColorStop(1, alpha(col, 0)); g.fillStyle = q; g.fillRect(x + dx - r, y - r, r * 2, r * 2); } }
      });
      const fall = (name, n, r, seed, f, v) => { const y = (t * v + e.y * -f) % H; strip(e, name, 1.3, f, stars(n, r, seed), 0, ((y % H) + H) % H); strip(e, name, 1.3, f, stars(n, r, seed), 0, ((y % H) + H) % H - H); };
      fall('y1', 110, 1.1, 21, 0.06, 9); fall('y2', 60, 1.8, 31, 0.14, 24); fall('y3', 22, 2.8, 41, 0.26, 58);
    },
  });
  add('deniz', 'Deniz altı', {
    paint(e) {
      const { c, W, H, t } = e;
      sky(c, W, H, '#59c9dd', '#2490bd', '#125b8f');
      for (let i = 0; i < 6; i++) fill(c, `rgba(255,255,255,${0.07 + sin(t * 0.6 + i * 1.7) * 0.03})`, () => { const x = W * (i * 0.2) + sin(t * 0.25 + i) * 26; poly(c, x, 0, x + 44, 0, x + 130, H, x + 10, H); });
      strip(e, 'uzak', 1.5, 0.1, (g, w) => { ridge(g, w, H, H * 0.76, 34, 0.4, '#1b7eab'); });
      const weed = (g, x, h, col) => line(g, col, 11, () => { g.moveTo(x, H); g.bezierCurveTo(x + 18, H - h * 0.33, x - 18, H - h * 0.66, x + 6, H - h); });
      strip(e, 'orta', 1.7, 0.22, (g, w) => { for (let i = 0; i < 16; i++) wrap(w, (i + noise(i, 6)) * (w / 16), 30, (x) => weed(g, x, 80 + noise(i, 7) * 110, '#17709b')); ridge(g, w, H, H * 0.88, 22, 2.4, '#176d98'); });
      strip(e, 'yakin', 1.9, 0.38, (g, w) => { for (let i = 0; i < 11; i++) wrap(w, (i + noise(i, 16)) * (w / 11), 40, (x) => { if (i % 3) weed(g, x, 60 + noise(i, 17) * 80, '#0f7f86'); else for (let k = 0; k < 5; k++) line(g, '#d8658a', 9, () => { g.moveTo(x, H); g.quadraticCurveTo(x + (k - 2) * 10, H - 50, x + (k - 2) * 22, H - 66 - noise(i, k) * 30); }); }); ridge(g, w, H, H * 0.95, 10, 1.4, '#0f5480'); });
      for (let i = 0; i < 22; i++) { const s = noise(i, 3), x = ((noise(i, 1) * W * 1.2 - e.x * 0.3 + sin(t * 1.4 + i) * 9) % W + W) % W, y = H - ((noise(i, 2) * H + t * (24 + s * 34)) % (H + 20)); line(c, 'rgba(255,255,255,.55)', 1.6, () => ell(c, x, y, 2.4 + s * 5)); }
    },
  });
  add('magara', 'Mağara', {
    paint(e) {
      const { c, W, H, t } = e;
      sky(c, W, H, '#2a2440', '#443658', '#5a4266');
      const teeth = (n, col, seed, k) => (g, w) => {
        for (let i = 0; i < n; i++) { const b = (w / n) * 0.62, x = (i + 0.5) * (w / n), a = (50 + noise(i, seed) * 130) * k, d = (30 + noise(i, seed + 1) * 90) * k; wrap(w, x, b, (q) => { fill(g, col, () => { g.moveTo(q - b, -2); g.quadraticCurveTo(q - b * 0.2, a * 0.4, q, a); g.quadraticCurveTo(q + b * 0.2, a * 0.4, q + b, -2); g.closePath(); }); fill(g, col, () => { g.moveTo(q - b, H + 2); g.quadraticCurveTo(q - b * 0.2, H - d * 0.4, q, H - d); g.quadraticCurveTo(q + b * 0.2, H - d * 0.4, q + b, H + 2); g.closePath(); }); }); }
      };
      strip(e, 'uzak', 1.4, 0.08, teeth(9, '#54446c', 3, 1.5));
      for (let i = 0; i < 9; i++) { const x = ((noise(i, 51) * W * 1.4 - e.x * 0.14) % (W + 40) + W + 40) % (W + 40) - 20, y = H * (0.3 + noise(i, 52) * 0.5), a = 0.3 + 0.3 * Math.abs(sin(t * 0.8 + i)), col = i % 2 ? '#7df3e6' : '#c79bff'; fill(c, alpha(col, a * 0.35), () => ell(c, x, y, 17)); fill(c, alpha(col, a + 0.35), () => rpoly(c, 1, x, y - 9, x + 4.6, y, x, y + 9, x - 4.6, y)); }
      strip(e, 'orta', 1.6, 0.2, teeth(8, '#3d3152', 13, 1.2));
      strip(e, 'yakin', 1.9, 0.38, teeth(7, '#2b2340', 23, 0.9));
    },
  });

  /* ---------- tepeden bakış zeminleri (dünyayla birlikte kayar) ---------- */
  const floor = (e, size, paint) => {
    const { c, W, H, s } = e;
    const b = remember(['zemin', e.id, s, e.color].join('|'), () => { const canvas = makeCanvas(size * s, size * s), g = canvas.getContext('2d'); g.scale(s, s); paint(g, size); return { canvas }; });
    const ox = -(((e.x % size) + size) % size), oy = -(((e.y % size) + size) % size);
    for (let y = oy; y < H; y += size) for (let x = ox; x < W; x += size) c.drawImage(b.canvas, x, y, size, size);
  };
  add('cimenlik', 'Çimenlik (tepeden)', {
    color: '#7cc65a',
    paint(e) {
      floor(e, 240, (g, n) => {
        g.fillStyle = e.color; g.fillRect(0, 0, n, n);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { g.fillStyle = shade(e.color, 0.07); g.fillRect(i * 60, j * 60, 60, 60); }
        for (let i = 0; i < 26; i++) { const x = 8 + noise(i, 1) * (n - 18), y = 10 + noise(i, 2) * (n - 16); line(g, shade(e.color, -0.16), 2, () => { g.moveTo(x, y); g.lineTo(x - 2, y - 7); g.moveTo(x + 4, y); g.lineTo(x + 5, y - 9); g.moveTo(x + 8, y); g.lineTo(x + 11, y - 6); }); }
        for (let i = 0; i < 5; i++) { const x = 14 + noise(i, 8) * (n - 30), y = 14 + noise(i, 9) * (n - 30); fill(g, i % 2 ? '#ffffff' : '#ffe07a', () => { for (let k = 0; k < 5; k++) ell(g, x + Math.cos(k * 1.257) * 3.4, y + sin(k * 1.257) * 3.4, 2.4); }); fill(g, '#ffb02e', () => ell(g, x, y, 1.9)); }
      });
    },
  });
  add('dosemeler', 'Taş döşeme (tepeden)', {
    color: '#c3ccd8',
    paint(e) {
      floor(e, 240, (g, n) => {
        g.fillStyle = shade(e.color, -0.2); g.fillRect(0, 0, n, n);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const col = shade(e.color, (noise(i, j + 5) - 0.5) * 0.12); fill(g, shade(col, 0.4), () => rr(g, i * 60 + 1.5, j * 60 + 1.5, 57, 57, 6)); fill(g, col, () => rr(g, i * 60 + 3, j * 60 + 3, 55.5, 55.5, 5)); if (noise(j, i) > 0.72) line(g, shade(col, -0.14), 1.8, () => { g.moveTo(i * 60 + 12, j * 60 + 20); g.lineTo(i * 60 + 26, j * 60 + 30); g.lineTo(i * 60 + 24, j * 60 + 44); }); }
      });
    },
  });
  add('kareli', 'Kareli defter', {
    color: '#fbfbf4',
    paint(e) {
      floor(e, 120, (g, n) => {
        g.fillStyle = e.color; g.fillRect(0, 0, n, n);
        for (let i = 0; i <= n; i += 20) line(g, 'rgba(70,130,200,.24)', 1, () => { g.moveTo(i + 0.5, 0); g.lineTo(i + 0.5, n); g.moveTo(0, i + 0.5); g.lineTo(n, i + 0.5); }, 'butt');
      });
    },
  });
  add('duz', 'Düz renk', { color: '#9fd8e8', paint(e) { e.c.fillStyle = e.color; e.c.fillRect(0, 0, e.W, e.H); } });

  /** spec: { id, color }. cam: kameranın sol üst köşesi (dünya birimi). */
  const draw = (c, spec, W, H, camX, camY, t, scale) => {
    const d = defs[spec && spec.id] || defs.duz;
    c.save();
    c.beginPath(); c.rect(0, 0, W, H); c.clip();
    d.paint({ c, W, H, x: camX, y: camY, t, s: OM.art.step(Math.min(scale, 2.8)), id: d.id, color: (spec && spec.color) || d.color || '' });
    c.restore();
  };

  /**
   * Editör için: bütün dünyayı kaplayan tek resim. Ekran genişliğinde dilimler yan yana
   * boyanır; katmanlar dünyayla aynı hızda aktığı için dilimler dikişsiz birleşir.
   * İlk dilim, oyunun açılıştaki görüntüsüyle aynıdır.
   */
  const wide = (spec, W, worldW, worldH, scale) => {
    const d = defs[spec && spec.id] || defs.duz, s = scale, canvas = makeCanvas(worldW * s, worldH * s), c = canvas.getContext('2d');
    c.scale(s, s);
    for (let i = 0; i * W < worldW; i++) {
      c.save(); c.translate(i * W, 0); c.beginPath(); c.rect(0, 0, W + 0.5, worldH); c.clip();
      d.paint({ c, W, H: worldH, x: i * W, y: 0, t: 0, s, wide: i, id: d.id, color: (spec && spec.color) || d.color || '' });
      c.restore();
    }
    return canvas;
  };

  return { defs, order, draw, wide };
});
