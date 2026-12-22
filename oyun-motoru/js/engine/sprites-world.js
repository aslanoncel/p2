/*
 * Dünya parçaları: toplanan eşyalar, zeminler (uzatılabilir), tehlikeler, süsler, şekiller.
 */
OM.engine('spritesWorld', function (OM) {
  'use strict';
  const { TAU, shade, alpha, mix } = OM.util;
  const { add, INK } = OM.art;
  const { rr, ell, poly, rpoly, blob, star, fill, line, solid, within, at, eye, noise } = OM.art.brush;
  const sin = Math.sin, cos = Math.cos, PI = Math.PI;

  /* ================= eşyalar ================= */
  const spin = (c, x, y, f, draw) => {
    const s = cos(f * TAU), k = Math.max(Math.abs(s), 0.16);
    c.save(); c.translate(x, y); c.scale(k, 1); draw(s < 0); c.restore();
  };

  add('coin', 'Altın', 'item', [100, 100], {
    w: 38, h: 38, color: '#ffc62e', hit: { r: 44 }, frames: { idle: 10 }, bleed: 0.06,
    paint(c, k, p) {
      spin(c, 50, 50, p.f, () => {
        solid(c, k.base, () => ell(c, 0, 0, 46), [7, 8], 4);
        fill(c, k.dark, () => ell(c, 0, 0, 35));
        solid(c, shade(k.base, 0.12), () => ell(c, 1.5, 1.5, 33), 0, 0);
        solid(c, k.base, () => star(c, 0, 1, 23, 10.5), [3, 3], 0, shade(k.base, -0.32));
      });
    },
  });

  add('simit', 'Simit', 'item', [100, 100], {
    w: 42, h: 42, color: '#c9762b', hit: { r: 45 }, bleed: 0.04,
    paint(c, k) {
      solid(c, k.base, () => { ell(c, 50, 50, 47); c.moveTo(66, 50); c.arc(50, 50, 16, 0, TAU, true); }, [6, 7], 4);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        line(c, k.dark, 3, () => { c.moveTo(50 + cos(a) * 19, 50 + sin(a) * 19); c.quadraticCurveTo(50 + cos(a + 0.3) * 32, 50 + sin(a + 0.3) * 32, 50 + cos(a + 0.42) * 44, 50 + sin(a + 0.42) * 44); });
      }
      for (let i = 0; i < 34; i++) {
        const a = i * 2.4 + noise(i) * 0.5, r = 22 + noise(i, 3) * 20;
        at(c, 50 + cos(a) * r, 50 + sin(a) * r, noise(i, 7) * 6, () => fill(c, i % 4 ? '#ffe9b8' : '#e9c17c', () => ell(c, 0, 0, 3.1, 1.9)));
      }
    },
  });

  add('tea', 'Çay', 'item', [80, 100], {
    w: 36, h: 45, color: '#b8341a', hit: [16, 6, 48, 92], bleed: 0.08,
    paint(c, k) {
      solid(c, '#f4f1ea', () => ell(c, 40, 89, 38, 9), [0, 4], 2);
      fill(c, '#e2412f', () => ell(c, 40, 87, 26, 4.6));
      const glass = () => { c.moveTo(19, 6); c.bezierCurveTo(18, 26, 30, 38, 27, 54); c.bezierCurveTo(24, 66, 20, 82, 30, 88); c.lineTo(50, 88); c.bezierCurveTo(60, 82, 56, 66, 53, 54); c.bezierCurveTo(50, 38, 62, 26, 61, 6); c.closePath(); };
      fill(c, '#dff0f4', glass);
      within(c, glass, () => {
        fill(c, k.base, () => rr(c, 10, 17, 60, 70, 2));
        fill(c, shade(k.base, 0.22), () => rr(c, 10, 17, 60, 6, 2));
        fill(c, k.dark, () => blob(c, 46, 20, 64, 20, 58, 90, 44, 90, 50, 56));
        fill(c, 'rgba(255,255,255,.7)', () => blob(c, 23, 8, 27, 8, 34, 38, 31, 52, 27, 40));
        fill(c, 'rgba(255,255,255,.45)', () => ell(c, 30, 72, 3, 8, 0.1));
      });
    },
  });

  add('nazar', 'Nazar boncuğu', 'item', [100, 100], {
    w: 40, h: 40, color: '#1d49c6', hit: { r: 45 }, bleed: 0.05,
    paint(c, k) {
      solid(c, k.base, () => ell(c, 50, 50, 47), [7, 8], 4);
      fill(c, '#ffffff', () => ell(c, 50, 51, 30));
      fill(c, '#58b7f2', () => ell(c, 50, 51, 20));
      fill(c, '#10203a', () => ell(c, 50, 51, 9.6));
      fill(c, 'rgba(255,255,255,.75)', () => ell(c, 28, 26, 10, 6, -0.7));
    },
  });

  add('gem', 'Elmas', 'item', [100, 86], {
    w: 42, h: 36, color: '#22b8cf', hit: [14, 6, 72, 74], bleed: 0.05,
    paint(c, k) {
      fill(c, k.base, () => poly(c, 24, 2, 76, 2, 98, 30, 50, 85, 2, 30));
      fill(c, k.light, () => poly(c, 24, 2, 50, 2, 34, 30, 2, 30));
      fill(c, shade(k.base, 0.68), () => poly(c, 50, 2, 66, 30, 34, 30));
      fill(c, shade(k.base, 0.16), () => poly(c, 50, 2, 76, 2, 98, 30, 66, 30));
      fill(c, k.base, () => poly(c, 34, 30, 66, 30, 50, 85));
      fill(c, shade(k.base, 0.22), () => poly(c, 2, 30, 34, 30, 50, 85));
      fill(c, k.dark, () => poly(c, 66, 30, 98, 30, 50, 85));
    },
  });

  add('starItem', 'Yıldız', 'item', [100, 100], {
    w: 42, h: 42, color: '#ffd23f', hit: { r: 38 }, bleed: 0.05,
    paint(c, k) {
      solid(c, k.base, () => {
        const p = [];
        for (let i = 0; i < 10; i++) { const a = -PI / 2 + (i * PI) / 5, d = i % 2 ? 26 : 50; p.push(50 + cos(a) * d, 53 + sin(a) * d); }
        rpoly(c, 5, ...p);
      }, [7, 7], 4);
      fill(c, INK, () => { ell(c, 41, 51, 3.6, 5.6); ell(c, 59, 51, 3.6, 5.6); });
    },
  });

  const heartPath = (c, x, y, s) => {
    c.moveTo(x, y + 40 * s);
    c.bezierCurveTo(x - 62 * s, y - 2 * s, x - 36 * s, y - 50 * s, x, y - 20 * s);
    c.bezierCurveTo(x + 36 * s, y - 50 * s, x + 62 * s, y - 2 * s, x, y + 40 * s);
    c.closePath();
  };
  add('heart', 'Kalp', 'item', [100, 90], {
    w: 40, h: 36, color: '#ee3d4a', hit: [14, 8, 72, 72], bleed: 0.05,
    paint(c, k) {
      solid(c, k.base, () => heartPath(c, 50, 46, 1.05), [7, 7], 4);
      fill(c, 'rgba(255,255,255,.75)', () => ell(c, 27, 27, 9, 6, -0.7));
    },
  });

  add('key', 'Anahtar', 'item', [110, 60], {
    w: 50, h: 28, color: '#ffc62e', hit: [6, 6, 98, 48], bleed: 0.08,
    paint(c, k) {
      solid(c, k.base, () => { rr(c, 44, 24, 62, 12, 4); rr(c, 78, 30, 9, 20, 2); rr(c, 94, 30, 9, 16, 2); }, [0, 4], 2);
      solid(c, k.base, () => { ell(c, 28, 30, 27); c.moveTo(39, 30); c.arc(28, 30, 11, 0, TAU, true); }, [5, 6], 3);
    },
  });

  add('apple', 'Elma', 'item', [90, 96], {
    w: 38, h: 41, color: '#e23b36', hit: { r: 38 }, bleed: 0.06,
    paint(c, k) {
      line(c, '#6b4527', 6, () => { c.moveTo(45, 28); c.quadraticCurveTo(44, 12, 52, 3); });
      solid(c, '#58bb3f', () => blob(c, 50, 18, 62, 2, 86, 4, 76, 20, 58, 24), [3, 4]);
      solid(c, k.base, () => blob(c, 8, 26, 30, 18, 45, 28, 60, 18, 84, 26, 90, 60, 66, 98, 45, 90, 24, 98, 0, 60), [8, 8], 4);
      fill(c, 'rgba(255,255,255,.65)', () => ell(c, 22, 44, 6, 11, 0.4));
    },
  });

  add('potion', 'İksir', 'item', [80, 100], {
    w: 36, h: 45, color: '#a64bd8', hit: [12, 6, 56, 90], bleed: 0.05,
    paint(c, k) {
      fill(c, '#a8703c', () => rr(c, 29, 0, 22, 14, 4));
      const flask = () => { c.moveTo(31, 12); c.lineTo(31, 34); c.bezierCurveTo(-8, 52, -2, 98, 40, 98); c.bezierCurveTo(82, 98, 88, 52, 49, 34); c.lineTo(49, 12); c.closePath(); };
      fill(c, '#dcf0f5', flask);
      within(c, flask, () => {
        solid(c, k.base, () => rr(c, -10, 52, 100, 60, 3), 0, 0);
        fill(c, k.light, () => ell(c, 40, 52, 36, 5));
        fill(c, k.dark, () => blob(c, 62, 54, 90, 54, 80, 104, 30, 104, 62, 84));
        fill(c, 'rgba(255,255,255,.65)', () => { ell(c, 28, 74, 4); ell(c, 40, 64, 3); ell(c, 36, 85, 2.6); });
        fill(c, 'rgba(255,255,255,.7)', () => ell(c, 14, 64, 4, 11, 0.4));
      });
      solid(c, '#c7dbe2', () => rr(c, 26, 10, 28, 7, 3), 0, 0);
    },
  });

  add('bolt', 'Şimşek', 'item', [70, 100], {
    w: 31, h: 44, color: '#ffd23f', hit: [10, 4, 50, 92], bleed: 0.06,
    paint(c, k) { solid(c, k.base, () => rpoly(c, 3, 40, 1, 6, 56, 30, 56, 22, 99, 65, 40, 40, 40, 56, 1), [4, 5], 3); },
  });

  add('bomb', 'Bomba', 'item', [90, 100], {
    w: 42, h: 46, color: '#33405a', hit: { r: 38 }, frames: { idle: 2 }, bleed: 0.06,
    paint(c, k, p) {
      line(c, '#c79a62', 5, () => { c.moveTo(56, 26); c.quadraticCurveTo(62, 8, 76, 13); });
      fill(c, '#ff8a2b', () => star(c, 78, 13, p.f > 0.4 ? 13 : 10, 5, 7));
      fill(c, '#ffe07a', () => ell(c, 78, 13, 4));
      solid(c, k.dark, () => rr(c, 42, 19, 20, 14, 3), 0, 0);
      solid(c, k.base, () => ell(c, 43, 61, 37), [8, 9], 4);
      fill(c, 'rgba(255,255,255,.6)', () => ell(c, 26, 46, 9, 6, -0.7));
    },
  });

  /* ---------- hedefler ve düzenekler ---------- */
  add('flag', 'Bitiş bayrağı', 'gear', [90, 120], {
    w: 66, h: 88, color: '#ffffff', hit: [14, 6, 64, 114], frames: { idle: 6 }, bleed: 0.06,
    paint(c, k, p) {
      solid(c, '#7b8a9c', () => rr(c, 2, 110, 30, 10, 4), [2, 3], 0);
      solid(c, '#d8e0e8', () => rr(c, 13, 6, 7, 108, 3), [3, 0], 0);
      solid(c, '#ffc62e', () => ell(c, 16.5, 5, 6), [2, 2], 1);
      const wave = (x) => sin((x / 66) * 4.4 - p.f * TAU) * 4.4 * (x / 66 + 0.15);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
        const x0 = 20 + i * 11, x1 = x0 + 11.3, y = 12 + j * 11;
        fill(c, (i + j) % 2 ? k.base : INK, () => poly(c, x0, y + wave(x0 - 20), x1, y + wave(x1 - 20), x1, y + 11.3 + wave(x1 - 20), x0, y + 11.3 + wave(x0 - 20)));
      }
    },
  });

  add('checkpoint', 'Kontrol noktası', 'gear', [70, 100], {
    w: 46, h: 66, color: '#22b06a', hit: [8, 6, 54, 94], frames: { idle: 1, on: 6 }, bleed: 0.06,
    paint(c, k, p) {
      const on = p.state === 'on', w = (x) => (on ? sin(x * 0.09 - p.f * TAU) * 3.4 : 0), y = on ? 8 : 52;
      solid(c, '#7b8a9c', () => rr(c, 2, 91, 28, 9, 4), [2, 3], 0);
      solid(c, '#d8e0e8', () => rr(c, 13, 4, 6.5, 90, 3), [3, 0], 0);
      solid(c, on ? k.base : '#9aa7b6', () => {
        c.moveTo(19, y); for (let x = 0; x <= 46; x += 4) c.lineTo(19 + x, y + x * 0.34 + w(x));
        for (let x = 46; x >= 0; x -= 4) c.lineTo(19 + x, y + 34 - x * 0.36 + w(x)); c.closePath();
      }, [0, 5], 0);
    },
  });

  add('door', 'Kapı', 'gear', [80, 112], {
    w: 60, h: 84, color: '#a8683a', hit: [4, 4, 72, 108], frames: { idle: 1, open: 1 }, bleed: 0.03,
    paint(c, k, p) {
      const arch = (m) => { c.moveTo(m, 112); c.lineTo(m, 42); c.bezierCurveTo(m, 14, 20, m, 40, m); c.bezierCurveTo(60, m, 80 - m, 14, 80 - m, 42); c.lineTo(80 - m, 112); c.closePath(); };
      solid(c, '#8b97a9', () => arch(1), [4, 4], 3);
      fill(c, '#1b2434', () => arch(10));
      if (p.state === 'open') { solid(c, k.base, () => poly(c, 10, 112, 10, 40, 22, 30, 22, 108), [3, 0], 0); return; }
      solid(c, k.base, () => arch(10), [5, 0], 3);
      within(c, () => arch(10), () => {
        for (const x of [25, 40, 55]) line(c, k.dark, 2.4, () => { c.moveTo(x, 0); c.lineTo(x, 112); });
        fill(c, '#4a5568', () => { rr(c, 6, 42, 68, 7, 1); rr(c, 6, 88, 68, 7, 1); });
      });
      solid(c, '#ffc62e', () => rr(c, 50, 62, 14, 17, 4), [3, 3], 2);
      fill(c, INK, () => { ell(c, 57, 68.5, 2.7); rr(c, 55.8, 69, 2.4, 6, 1); });
    },
  });

  add('spring', 'Trambolin', 'gear', [100, 56], {
    w: 70, h: 38, color: '#e2412f', hit: [6, 8, 88, 48], frames: { idle: 1, press: 1, up: 1 }, bleed: 0.12,
    paint(c, k, p) {
      const y = p.state === 'press' ? 26 : p.state === 'up' ? -8 : 6;
      line(c, '#6e7d90', 5, () => { c.moveTo(24, 48); const n = 5; for (let i = 0; i <= n; i++) c.lineTo(i % 2 ? 76 : 24, 48 - ((48 - y - 8) * i) / n); });
      solid(c, '#4a586c', () => rr(c, 8, 46, 84, 10, 4), [0, 4], 2);
      solid(c, k.base, () => rr(c, 4, y, 92, 14, 7), [0, 5], 3);
      fill(c, '#ffffff', () => { rr(c, 24, y + 4, 12, 5, 2.5); rr(c, 44, y + 4, 12, 5, 2.5); rr(c, 64, y + 4, 12, 5, 2.5); });
    },
  });

  add('portal', 'Işınlanma kapısı', 'gear', [80, 110], {
    w: 56, h: 78, color: '#8a5cf0', hit: [14, 8, 52, 94], frames: { idle: 8 }, bleed: 0.05,
    paint(c, k, p) {
      solid(c, k.base, () => ell(c, 40, 55, 38, 53), [4, 5], 4);
      fill(c, k.deep, () => ell(c, 40, 55, 29, 43));
      for (let i = 0; i < 4; i++) {
        const a = p.f * TAU + (i * TAU) / 4;
        line(c, i % 2 ? k.light : k.base, 5, () => { for (let j = 0; j <= 14; j++) { const u = j / 14, b = a + u * 2.6; c[j ? 'lineTo' : 'moveTo'](40 + cos(b) * 24 * u, 55 + sin(b) * 37 * u); } });
      }
      fill(c, '#ffffff', () => ell(c, 40, 55, 4.6, 6.4));
    },
  });

  add('chest', 'Hazine sandığı', 'gear', [100, 84], {
    w: 62, h: 52, color: '#b3672f', hit: [4, 6, 92, 78], frames: { idle: 1, open: 1 }, bleed: 0.12,
    paint(c, k, p) {
      if (p.state === 'open') {
        solid(c, k.dark, () => rr(c, 6, -8, 88, 26, 9), [0, 6], 2);
        fill(c, '#1b2434', () => rr(c, 8, 16, 84, 26, 3));
        for (let i = 0; i < 7; i++) solid(c, '#ffc62e', () => ell(c, 17 + i * 11, 34 - (i % 3) * 6, 9), [2, 3], 2);
      } else solid(c, k.base, () => { c.moveTo(4, 42); c.lineTo(4, 26); c.bezierCurveTo(4, 8, 16, 2, 30, 2); c.lineTo(70, 2); c.bezierCurveTo(84, 2, 96, 8, 96, 26); c.lineTo(96, 42); c.closePath(); }, [6, 0], 4);
      solid(c, k.base, () => rr(c, 4, 40, 92, 43, 5), [6, 7], 0);
      fill(c, '#ffc62e', () => { rr(c, 14, 40, 10, 43, 1); rr(c, 76, 40, 10, 43, 1); if (p.state !== 'open') { rr(c, 14, 4, 10, 38, 1); rr(c, 76, 4, 10, 38, 1); } });
      fill(c, k.deep, () => rr(c, 4, 38, 92, 5, 1));
      solid(c, '#ffd968', () => rr(c, 40, 32, 20, 24, 4), [4, 4], 2);
      fill(c, INK, () => { ell(c, 50, 42, 3.4); rr(c, 48.6, 43, 2.8, 8, 1); });
    },
  });

  add('sign', 'Tabela', 'gear', [100, 96], {
    w: 62, h: 60, color: '#c98b4a', hit: [6, 4, 88, 92], bleed: 0.03,
    paint(c, k) {
      solid(c, k.dark, () => rr(c, 43, 44, 14, 52, 3), [4, 0], 0);
      solid(c, k.base, () => rpoly(c, 5, 4, 6, 76, 6, 98, 30, 76, 54, 4, 54), [4, 7], 3);
      line(c, k.dark, 2, () => { c.moveTo(12, 22); c.lineTo(34, 22); c.moveTo(48, 40); c.lineTo(72, 40); });
      line(c, INK, 6, () => { c.moveTo(24, 30); c.lineTo(66, 30); c.moveTo(54, 19); c.lineTo(66, 30); c.lineTo(54, 41); });
    },
  });

  add('crate', 'Sandık', 'gear', [100, 100], {
    w: 56, h: 56, color: '#c98b4a', hit: [0, 0, 100, 100], bleed: 0.03,
    paint(c, k) {
      solid(c, k.dark, () => rr(c, 1, 1, 98, 98, 7), [5, 5], 0);
      solid(c, k.base, () => rr(c, 14, 14, 72, 72, 2), 0, 0, k.dark);
      for (const y of [32, 50, 68]) line(c, k.dark, 2.4, () => { c.moveTo(14, y); c.lineTo(86, y); });
      c.save(); c.beginPath(); c.rect(12, 12, 76, 76); c.clip();
      line(c, k.deep, 17, () => { c.moveTo(10, 90); c.lineTo(90, 10); }, 'butt'); line(c, shade(k.base, 0.08), 13, () => { c.moveTo(10, 90); c.lineTo(90, 10); }, 'butt');
      c.restore();
      const plank = shade(k.base, 0.1);
      solid(c, plank, () => rr(c, 1, 1, 98, 15, 5), [0, 3], 2.4); solid(c, plank, () => rr(c, 1, 84, 98, 15, 5), [0, 4], 0);
      solid(c, plank, () => rr(c, 1, 14, 15, 72, 2), [3, 0], 0); solid(c, plank, () => rr(c, 84, 14, 15, 72, 2), [3, 0], 0);
      fill(c, k.deep, () => { for (const x of [8.5, 91.5]) for (const y of [8.5, 91.5]) ell(c, x, y, 2.6); });
    },
  });

  add('barrel', 'Fıçı', 'gear', [84, 100], {
    w: 48, h: 57, color: '#b3672f', hit: [2, 2, 80, 96], bleed: 0.03,
    paint(c, k) {
      const body = () => { c.moveTo(12, 2); c.lineTo(72, 2); c.quadraticCurveTo(92, 50, 72, 98); c.lineTo(12, 98); c.quadraticCurveTo(-8, 50, 12, 2); c.closePath(); };
      solid(c, k.base, body, [9, 0], 4);
      within(c, body, () => {
        for (const x of [26, 42, 58]) line(c, k.dark, 2.2, () => { c.moveTo(x, 0); c.quadraticCurveTo(x + (x - 42) * 0.5, 50, x, 100); });
        for (const y of [14, 74]) { fill(c, '#5b6a7f', () => rr(c, -4, y, 92, 11, 1)); fill(c, '#8b9bb1', () => rr(c, -4, y, 60, 3, 1)); }
      });
    },
  });

  add('ball', 'Top', 'gear', [100, 100], {
    w: 44, h: 44, color: '#ff6a3d', hit: { r: 49 }, bleed: 0.03,
    paint(c, k) {
      const o = () => ell(c, 50, 50, 49);
      solid(c, k.base, o, 0, 0);
      within(c, o, () => {
        fill(c, '#ffffff', () => { c.moveTo(-5, 36); c.quadraticCurveTo(50, 60, 105, 36); c.lineTo(105, 58); c.quadraticCurveTo(50, 84, -5, 58); c.closePath(); });
        fill(c, k.dark, () => star(c, 50, 24, 13, 5.6));
      });
      line(c, shade(k.base, -0.3), 4, () => ell(c, 50, 50, 46.5));
      fill(c, 'rgba(255,255,255,.6)', () => ell(c, 27, 25, 9, 6, -0.7));
    },
  });

  add('football', 'Futbol topu', 'gear', [100, 100], {
    w: 42, h: 42, color: '#ffffff', hit: { r: 49 }, bleed: 0.03,
    paint(c, k) {
      const o = () => ell(c, 50, 50, 49), pent = (x, y, r, a) => { for (let i = 0; i < 5; i++) c[i ? 'lineTo' : 'moveTo'](x + cos(a + (i * TAU) / 5) * r, y + sin(a + (i * TAU) / 5) * r); c.closePath(); };
      solid(c, k.base, o, [8, 9], 0);
      within(c, o, () => {
        fill(c, INK, () => pent(50, 50, 17, -PI / 2));
        for (let i = 0; i < 5; i++) {
          const a = -PI / 2 + (i * TAU) / 5;
          line(c, INK, 3, () => { c.moveTo(50 + cos(a) * 17, 50 + sin(a) * 17); c.lineTo(50 + cos(a) * 34, 50 + sin(a) * 34); });
          fill(c, INK, () => pent(50 + cos(a) * 47, 50 + sin(a) * 47, 15, a));
        }
      });
    },
  });

  add('balloon', 'Balon', 'gear', [72, 110], {
    w: 40, h: 61, color: '#ee3d4a', hit: [4, 2, 64, 76], bleed: 0.04,
    paint(c, k) {
      line(c, '#7b8a9c', 2.4, () => { c.moveTo(36, 80); c.bezierCurveTo(28, 90, 46, 98, 36, 109); });
      fill(c, k.dark, () => poly(c, 36, 74, 43, 84, 29, 84));
      solid(c, k.base, () => blob(c, 4, 6, 36, -4, 68, 6, 76, 44, 48, 80, 24, 80, -4, 44), [6, 7], 4);
      fill(c, 'rgba(255,255,255,.65)', () => ell(c, 18, 24, 5, 11, 0.4));
    },
  });

  add('slingshot', 'Sapan', 'gear', [70, 110], {
    w: 58, h: 92, color: '#9a6238', hit: [20, 40, 30, 70], bleed: 0.04,
    paint(c, k) {
      line(c, k.dark, 15, () => { c.moveTo(35, 104); c.lineTo(35, 58); c.moveTo(35, 62); c.quadraticCurveTo(57, 50, 58, 12); });
      line(c, k.base, 15, () => { c.moveTo(35, 62); c.quadraticCurveTo(13, 50, 12, 12); });
      line(c, k.base, 9, () => { c.moveTo(32, 104); c.lineTo(32, 58); });
      line(c, '#e2412f', 9, () => { c.moveTo(6, 20); c.lineTo(18, 20); c.moveTo(52, 20); c.lineTo(64, 20); }, 'butt');
    },
  });

  add('laser', 'Lazer', 'gear', [30, 90], {
    w: 11, h: 34, color: '#ff4d6d', hit: [4, 2, 22, 86], heading: -90, edge: 0, bleed: 0.4,
    paint(c, k) {
      fill(c, alpha(k.base, 0.28), () => rr(c, -5, -5, 40, 100, 20));
      fill(c, k.base, () => rr(c, 3, 2, 24, 86, 12));
      fill(c, '#ffffff', () => rr(c, 10, 8, 10, 74, 5));
    },
  });

  add('fireball', 'Ateş topu', 'gear', [110, 60], {
    w: 46, h: 25, color: '#ff7a1f', hit: [40, 4, 66, 52], frames: { idle: 3 }, edge: 0, bleed: 0.2,
    paint(c, k, p) {
      const j = [0, 8, 4][Math.floor(p.f * 3 + 0.01)];
      fill(c, alpha(k.base, 0.3), () => blob(c, -8 - j, 30, 40, -4, 100, -4, 116, 30, 100, 64, 40, 64));
      fill(c, k.base, () => { c.moveTo(108, 30); c.bezierCurveTo(108, 2, 70, 0, 52, 8); c.lineTo(20 - j, 4); c.lineTo(34, 18); c.lineTo(0 - j, 30); c.lineTo(34, 42); c.lineTo(20 - j, 56); c.lineTo(52, 52); c.bezierCurveTo(70, 60, 108, 58, 108, 30); c.closePath(); });
      fill(c, '#ffd23f', () => blob(c, 40, 30, 66, 10, 100, 14, 102, 30, 100, 46, 66, 50));
      fill(c, '#fff6cf', () => ell(c, 84, 30, 13, 11));
    },
  });

  /* ================= tehlikeler ================= */
  add('spikes', 'Dikenler', 'danger', [120, 34], {
    w: 120, h: 32, color: '#a9b6c6', stretch: true, hit: 'spikes', thumb: [96, 36],
    paint(c, k, p) {
      const { w, h } = p, n = Math.max(1, Math.round(w / 24)), s = w / n;
      fill(c, '#5b6a7f', () => rr(c, 0, h - 9, w, 9, 3));
      for (let i = 0; i < n; i++) {
        const x = i * s;
        fill(c, INK, () => poly(c, x + 0.4, h - 5, x + s / 2, 0, x + s - 0.4, h - 5));
        fill(c, k.light, () => poly(c, x + 3.4, h - 6.5, x + s / 2, 5.5, x + s / 2, h - 6.5));
        fill(c, k.dark, () => poly(c, x + s / 2, 5.5, x + s - 3.4, h - 6.5, x + s / 2, h - 6.5));
      }
    },
  });

  add('saw', 'Testere', 'danger', [100, 100], {
    w: 72, h: 72, color: '#b6c2d0', hit: { r: 44 }, bleed: 0.03,
    paint(c, k) {
      solid(c, k.base, () => { for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; c[i ? 'lineTo' : 'moveTo'](50 + cos(a) * 38, 50 + sin(a) * 38); c.lineTo(50 + cos(a + 0.34) * 50, 50 + sin(a + 0.34) * 50); } c.closePath(); }, 0, 2);
      fill(c, k.dark, () => ell(c, 50, 50, 31)); fill(c, shade(k.base, 0.15), () => ell(c, 50, 50, 28));
      for (let i = 0; i < 4; i++) at(c, 50, 50, (i * PI) / 2 + 0.4, () => fill(c, k.dark, () => ell(c, 17, 0, 5, 3)));
      fill(c, '#e2412f', () => ell(c, 50, 50, 9)); fill(c, INK, () => ell(c, 50, 50, 4));
    },
  });

  add('lava', 'Lav', 'danger', [200, 50], {
    w: 200, h: 50, color: '#ff6426', stretch: true, frames: { idle: 8 }, thumb: [110, 60],
    paint(c, k, p) {
      const { w, h } = p, top = (d, amp, ph) => { c.moveTo(0, h); c.lineTo(0, d); for (let x = 0; x <= w; x += 8) c.lineTo(x, d + sin(x * TAU / 80 + ph) * amp); c.lineTo(w, d); c.lineTo(w, h); c.closePath(); };
      fill(c, '#ffd23f', () => top(4, 2.4, p.f * TAU));
      fill(c, k.base, () => top(9, 3, p.f * TAU + 0.5));
      fill(c, k.dark, () => top(Math.min(26, h * 0.6), 4, -p.f * TAU));
      for (let x = 18; x < w - 10; x += 46) { const n = noise(x), y = h - ((p.f + n) % 1) * (h - 14); fill(c, '#ffb02e', () => ell(c, x + n * 22, y, 2 + n * 3)); }
    },
  });

  add('water', 'Su', 'danger', [200, 60], {
    w: 200, h: 60, color: '#2b9be0', stretch: true, frames: { idle: 8 }, thumb: [110, 60],
    paint(c, k, p) {
      const { w, h } = p, top = (d, amp, ph) => { c.moveTo(0, h); c.lineTo(0, d); for (let x = 0; x <= w; x += 8) c.lineTo(x, d + sin(x * TAU / 96 + ph) * amp); c.lineTo(w, d); c.lineTo(w, h); c.closePath(); };
      fill(c, alpha(k.light, 0.95), () => top(3, 2, p.f * TAU));
      fill(c, alpha(k.base, 0.82), () => top(7, 2.4, p.f * TAU + 0.4));
      if (h > 34) fill(c, alpha(k.dark, 0.5), () => top(h * 0.55, 4, -p.f * TAU));
    },
  });

  /* ================= zeminler ================= */
  const pebbles = (c, w, h, top, color, seed = 0) => {
    for (let y = top; y < h - 6; y += 25) for (let x = 8; x < w - 12; x += 42) {
      const n = noise(x + seed, y), m = noise(y, x);
      if (n < 0.3) continue;
      fill(c, n > 0.66 ? shade(color, 0.15) : shade(color, -0.14), () => rr(c, x + n * 18, y + m * 11, 8 + n * 11, 5 + m * 5, 3.4));
    }
  };
  /** Zeminin üstünden sarkan örtü (çim, kar, krema). */
  const cap = (c, w, d, s0, deep) => {
    const n = Math.max(1, Math.round(w / s0)), s = w / n;
    c.moveTo(0, -1); c.lineTo(w, -1); c.lineTo(w, d);
    for (let i = n - 1; i >= 0; i--) c.quadraticCurveTo((i + 0.5) * s, d + deep * (0.6 + noise(i, 5)), i * s, d);
    c.closePath();
  };

  add('grass', 'Çimen zemin', 'terrain', [240, 60], {
    w: 240, h: 60, color: '#62bd3d', stretch: true, thumb: [104, 62],
    paint(c, k, p) {
      const { w, h } = p, soil = '#a06a3e', body = () => rr(c, 0, 0, w, h, 7), d = Math.min(13, h * 0.4);
      solid(c, soil, body, [0, 5], 0);
      within(c, body, () => {
        pebbles(c, w, h, d + 14, soil);
        fill(c, shade(soil, -0.3), () => cap(c, w, d + 4, 22, 13));
        fill(c, k.base, () => cap(c, w, d, 22, 13));
        fill(c, k.light, () => c.rect(0, 0, w, 4));
      });
    },
  });
  add('stone', 'Taş zemin', 'terrain', [240, 60], {
    w: 240, h: 60, color: '#93a1b5', stretch: true, thumb: [104, 62],
    paint(c, k, p) {
      const { w, h } = p, body = () => rr(c, 0, 0, w, h, 6);
      fill(c, k.deep, body);
      within(c, body, () => {
        const rows = Math.max(1, Math.round(h / 30)), rh = h / rows;
        for (let r = 0; r < rows; r++) {
          let x = r % 2 ? -26 : 0, i = 0;
          while (x < w) {
            const bw = 46 + Math.round(noise(i, r) * 26), tone = shade(k.base, (noise(r, i + 3) - 0.5) * 0.16);
            solid(c, tone, () => rr(c, x + 1.2, r * rh + 1.2, bw - 2.4, rh - 2.4, 5), [2, 4], 2.4);
            x += bw; i++;
          }
        }
      });
    },
  });
  add('sand', 'Kum zemin', 'terrain', [240, 60], {
    w: 240, h: 60, color: '#efc878', stretch: true, thumb: [104, 62],
    paint(c, k, p) {
      const { w, h } = p, body = () => rr(c, 0, 0, w, h, 7);
      solid(c, k.dark, body, [0, 5], 0);
      within(c, body, () => {
        pebbles(c, w, h, 28, k.dark, 40);
        for (let y = 34; y < h - 4; y += 30) line(c, shade(k.base, -0.32), 2, () => { c.moveTo(0, y); for (let x = 0; x <= w; x += 30) c.quadraticCurveTo(x + 15, y + (x % 60 ? 6 : -6), x + 30, y); });
        fill(c, k.base, () => cap(c, w, Math.min(12, h * 0.4), 60, 9));
        fill(c, k.light, () => c.rect(0, 0, w, 4));
      });
    },
  });
  add('snow', 'Karlı zemin', 'terrain', [240, 60], {
    w: 240, h: 60, color: '#ffffff', stretch: true, thumb: [104, 62],
    paint(c, k, p) {
      const { w, h } = p, rock = '#6f86a6', body = () => rr(c, 0, 0, w, h, 7), d = Math.min(14, h * 0.42);
      solid(c, rock, body, [0, 5], 0);
      within(c, body, () => {
        pebbles(c, w, h, d + 14, rock, 9);
        fill(c, shade(rock, -0.26), () => cap(c, w, d + 4, 30, 16));
        fill(c, k.base, () => cap(c, w, d, 30, 16));
        fill(c, mix(k.base, '#9fc6ea', 0.45), () => { cap(c, w, d, 30, 16); c.rect(0, -1, w, d - 3); });
        fill(c, k.base, () => c.rect(0, 0, w, d - 3));
      });
    },
  });
  add('wood', 'Tahta platform', 'terrain', [180, 20], {
    w: 180, h: 20, color: '#c98b4a', stretch: true, thumb: [110, 24], oneWay: true,
    paint(c, k, p) {
      const { w, h } = p, n = Math.max(1, Math.round(w / 60)), s = w / n;
      for (let i = 0; i < n; i++) {
        solid(c, shade(k.base, (noise(i) - 0.5) * 0.14), () => rr(c, i * s + 0.6, 0, s - 1.2, h, 4), [0, Math.min(5, h * 0.25)], 2.4);
        line(c, k.dark, 1.4, () => { c.moveTo(i * s + 10, h * 0.44); c.lineTo(i * s + s * 0.55, h * 0.44); c.moveTo(i * s + s * 0.5, h * 0.66); c.lineTo(i * s + s - 12, h * 0.66); });
        fill(c, k.deep, () => { ell(c, i * s + 6, h / 2, 1.8); ell(c, i * s + s - 6, h / 2, 1.8); });
      }
    },
  });
  add('ice', 'Buz zemin', 'terrain', [240, 60], {
    w: 240, h: 60, color: '#9bdcf5', stretch: true, thumb: [104, 62], friction: 0.02,
    paint(c, k, p) {
      const { w, h } = p, body = () => rr(c, 0, 0, w, h, 7);
      solid(c, k.base, body, [0, 7], 0);
      within(c, body, () => {
        for (let x = -h; x < w; x += 74) { fill(c, 'rgba(255,255,255,.4)', () => poly(c, x + h, 0, x + h + 20, 0, x + 20, h, x, h)); fill(c, 'rgba(255,255,255,.28)', () => poly(c, x + h + 28, 0, x + h + 34, 0, x + 34, h, x + 28, h)); }
        fill(c, '#ffffff', () => c.rect(0, 0, w, 5));
      });
    },
  });
  add('metal', 'Metal platform', 'terrain', [180, 26], {
    w: 180, h: 26, color: '#7f8fa6', stretch: true, thumb: [110, 28],
    paint(c, k, p) {
      const { w, h } = p, body = () => rr(c, 0, 0, w, h, 5);
      solid(c, k.base, body, [0, Math.min(6, h * 0.26)], 3);
      within(c, body, () => {
        for (let x = 60; x < w - 20; x += 60) line(c, k.dark, 2, () => { c.moveTo(x, 0); c.lineTo(x, h); });
        for (let x = 9; x < w; x += 60) for (const d of [0, 42]) if (x + d < w - 4) { fill(c, k.deep, () => ell(c, x + d, h / 2, 2.8)); fill(c, k.light, () => ell(c, x + d - 0.8, h / 2 - 0.8, 1.2)); }
      });
    },
  });
  add('wall', 'Tuğla duvar', 'terrain', [160, 80], {
    w: 60, h: 180, color: '#cf6242', stretch: true, thumb: [92, 70],
    paint(c, k, p) {
      const { w, h } = p, body = () => rr(c, 0, 0, w, h, 4), rows = Math.max(1, Math.round(h / 18)), rh = h / rows;
      fill(c, shade(k.base, -0.46), body);
      within(c, body, () => {
        for (let r = 0; r < rows; r++) for (let x = r % 2 ? -20 : 0, i = 0; x < w; x += 40, i++) solid(c, shade(k.base, (noise(i, r) - 0.5) * 0.2), () => rr(c, x + 1, r * rh + 1, 38, rh - 2, 2.4), [2, 3], 1.6);
      });
    },
  });
  add('cloudPlat', 'Bulut platform', 'terrain', [160, 44], {
    w: 160, h: 40, color: '#ffffff', stretch: true, thumb: [110, 40], oneWay: true,
    paint(c, k, p) {
      const { w, h } = p, n = Math.max(2, Math.round(w / 38)), s = w / n;
      const puff = (dy) => { for (let i = 0; i < n; i++) ell(c, (i + 0.5) * s, h * 0.5 + dy, s * 0.66, h * 0.5 - 1 + (i % 2 ? 0 : 2)); rr(c, 5, h * 0.42 + dy, w - 10, h * 0.5, h * 0.25); };
      fill(c, mix(k.base, '#7fb2df', 0.5), () => puff(3));
      fill(c, k.base, () => { for (let i = 0; i < n; i++) ell(c, (i + 0.5) * s, h * 0.42, s * 0.6, h * 0.4); rr(c, 6, h * 0.3, w - 12, h * 0.36, h * 0.18); });
    },
  });
  add('ladder', 'Merdiven', 'terrain', [50, 160], {
    w: 46, h: 160, color: '#c98b4a', stretch: true, thumb: [40, 90],
    paint(c, k, p) {
      const { w, h } = p, n = Math.max(1, Math.round(h / 24)), s = h / n;
      for (let i = 0; i < n; i++) solid(c, k.dark, () => rr(c, 4, i * s + s / 2 - 4, w - 8, 8, 3), [0, 3], 0);
      for (const x of [0, w - 9]) solid(c, k.base, () => rr(c, x, 0, 9, h, 3), [3, 0], 2);
    },
  });
  add('brick', 'Kırılır tuğla', 'terrain', [80, 30], {
    w: 76, h: 28, color: '#e2412f', stretch: true, thumb: [92, 34],
    paint(c, k, p) {
      const { w, h } = p;
      fill(c, k.deep, () => rr(c, 0, 0, w, h, 6));
      solid(c, k.base, () => rr(c, 1.6, 1.6, w - 3.2, h - 4.6, 5), [0, Math.min(6, h * 0.2)], 3);
      fill(c, 'rgba(255,255,255,.4)', () => rr(c, 8, 6, Math.min(18, w * 0.3), 4, 2));
    },
  });
  add('paddle', 'Raket', 'terrain', [130, 24], {
    w: 130, h: 22, color: '#2f7de1', stretch: true, thumb: [104, 22],
    paint(c, k, p) {
      const { w, h } = p, r = h / 2;
      fill(c, INK, () => rr(c, 0, 0, w, h, r));
      solid(c, k.base, () => rr(c, 2, 2, w - 4, h - 4, r), [0, Math.min(6, h * 0.24)], 3);
      fill(c, '#ffffff', () => { rr(c, 20, 2, 9, h - 4, 1); rr(c, w - 29, 2, 9, h - 4, 1); });
    },
  });

  /* ================= süsler ================= */
  add('tree', 'Ağaç', 'decor', [110, 130], {
    w: 120, h: 142, color: '#4fae4a', bleed: 0.04,
    paint(c, k) {
      solid(c, '#8d5a34', () => blob(c, 47, 70, 63, 70, 62, 118, 72, 130, 38, 130, 48, 118), [5, 0], 0);
      solid(c, k.dark, () => blob(c, 14, 66, 8, 40, 30, 28, 80, 28, 104, 44, 96, 72, 72, 88, 34, 86), 0, 0);
      solid(c, k.base, () => blob(c, 8, 54, 10, 26, 34, 18, 48, -4, 76, 6, 84, 24, 104, 32, 98, 58, 74, 70, 50, 64, 28, 72), [6, 8], 4);
      fill(c, k.light, () => { ell(c, 36, 34, 7, 4, -0.5); ell(c, 58, 18, 8, 4, -0.4); ell(c, 74, 42, 6, 3.4, -0.5); });
    },
  });
  add('pine', 'Çam', 'decor', [90, 130], {
    w: 96, h: 138, color: '#2f8a5b', bleed: 0.03,
    paint(c, k) {
      solid(c, '#7a4c2e', () => rr(c, 38, 104, 14, 26, 3), [4, 0], 0);
      solid(c, k.dark, () => rpoly(c, 5, 45, 44, 88, 110, 2, 110), [5, 6], 2.4);
      solid(c, k.base, () => rpoly(c, 5, 45, 22, 80, 80, 10, 80), [6, 6], 2.4);
      solid(c, shade(k.base, 0.12), () => rpoly(c, 5, 45, 0, 72, 50, 18, 50), [6, 6], 3);
    },
  });
  add('palm', 'Palmiye', 'decor', [120, 130], {
    w: 128, h: 138, color: '#43b05c', bleed: 0.06,
    paint(c, k) {
      solid(c, '#b98048', () => { c.moveTo(48, 130); c.quadraticCurveTo(46, 74, 64, 36); c.lineTo(74, 40); c.quadraticCurveTo(62, 80, 68, 130); c.closePath(); }, [4, 0], 2);
      for (const y of [58, 78, 98, 116]) line(c, '#8d5a34', 2.6, () => { c.moveTo(50 + (120 - y) * 0.1, y); c.lineTo(62 + (110 - y) * 0.09, y + 3); });
      const leaf = (a, l, col) => at(c, 69, 38, a, () => solid(c, col, () => { c.moveTo(0, 0); c.quadraticCurveTo(l * 0.5, -24, l, 6); c.quadraticCurveTo(l * 0.5, -6, 0, 6); c.closePath(); }, [0, 4], 2));
      leaf(-2.5, 60, k.dark); leaf(-0.6, 56, k.dark); leaf(2.75, 58, k.base); leaf(0.35, 54, k.base); leaf(-1.65, 46, k.base);
      solid(c, '#7a4c2e', () => { ell(c, 63, 43, 6); ell(c, 75, 45, 6); }, [2, 2], 1);
    },
  });
  add('bush', 'Çalı', 'decor', [110, 60], {
    w: 96, h: 52, color: '#4fae4a', bleed: 0.04,
    paint(c, k) {
      solid(c, k.base, () => blob(c, 2, 66, 0, 34, 20, 24, 34, 4, 60, 4, 72, 18, 94, 16, 110, 40, 108, 66, 55, 62), [6, 7], 4);
      fill(c, '#ee3d4a', () => { ell(c, 30, 34, 4); ell(c, 56, 24, 4); ell(c, 80, 38, 4); ell(c, 48, 46, 4); });
    },
  });
  add('flower', 'Çiçek', 'decor', [50, 80], {
    w: 30, h: 48, color: '#ff7aa8', bleed: 0.06,
    paint(c, k) {
      line(c, '#3f9a47', 5, () => { c.moveTo(25, 80); c.quadraticCurveTo(22, 58, 25, 34); });
      solid(c, '#58bb3f', () => blob(c, 24, 66, 34, 50, 48, 50, 42, 66, 28, 72), [2, 3], 0);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; solid(c, k.base, () => ell(c, 25 + cos(a) * 13, 23 + sin(a) * 13, 8.6), [2, 3], 1); }
      solid(c, '#ffd23f', () => ell(c, 25, 23, 8), [2, 2], 1);
    },
  });
  add('mushroom', 'Mantar', 'decor', [80, 74], {
    w: 46, h: 42, color: '#e2412f', bleed: 0.04,
    paint(c, k) {
      solid(c, '#fbeed6', () => blob(c, 28, 34, 52, 34, 56, 74, 40, 76, 24, 74), [5, 0], 0);
      solid(c, k.base, () => { c.moveTo(2, 44); c.bezierCurveTo(2, 0, 28, 1, 40, 1); c.bezierCurveTo(52, 1, 78, 0, 78, 44); c.quadraticCurveTo(40, 54, 2, 44); c.closePath(); }, [6, 7], 4);
      fill(c, '#ffffff', () => { ell(c, 26, 22, 8, 7); ell(c, 54, 16, 6, 5); ell(c, 62, 35, 6, 5); ell(c, 40, 38, 5, 4); });
    },
  });
  add('cactus', 'Kaktüs', 'decor', [80, 110], {
    w: 62, h: 85, color: '#3f9a5f', bleed: 0.04,
    paint(c, k) {
      const arm = (pts) => { line(c, k.dark, 17, () => { c.moveTo(pts[0], pts[1]); c.lineTo(pts[2], pts[3]); c.lineTo(pts[4], pts[5]); }); line(c, k.base, 12, () => { c.moveTo(pts[0], pts[1] - 1.5); c.lineTo(pts[2], pts[3] - 1.5); c.lineTo(pts[4] - 1.5, pts[5]); }); };
      arm([40, 72, 13, 68, 13, 42]); arm([40, 58, 67, 54, 67, 28]);
      solid(c, k.base, () => rr(c, 27, 4, 26, 106, 13), [6, 0], 3);
      for (let y = 20; y < 104; y += 16) line(c, '#eafbe0', 2, () => { c.moveTo(34, y); c.lineTo(37, y + 4); c.moveTo(45, y + 7); c.lineTo(42, y + 11); });
      solid(c, '#ff7aa8', () => star(c, 40, 4, 9, 5, 6), 0, 0);
    },
  });
  add('rock', 'Kaya', 'decor', [100, 70], {
    w: 80, h: 56, color: '#8b97a9', bleed: 0.03,
    paint(c, k) {
      solid(c, k.base, () => rpoly(c, 9, 4, 70, 10, 34, 32, 6, 64, 2, 90, 26, 98, 70), [9, 7], 4);
      line(c, k.dark, 2.6, () => { c.moveTo(36, 14); c.lineTo(44, 34); c.lineTo(34, 46); });
    },
  });
  add('cloud', 'Bulut', 'decor', [130, 70], {
    w: 130, h: 70, color: '#ffffff', edge: 0, bleed: 0.02,
    paint(c, k) {
      const sh = mix(k.base, '#7fb2df', 0.42);
      solid(c, k.base, () => blob(c, 2, 58, 4, 34, 26, 34, 34, 6, 70, 2, 84, 24, 116, 22, 130, 52, 116, 72, 14, 72), [4, 11], 0, sh);
    },
  });
  add('fence', 'Çit', 'decor', [120, 46], {
    w: 130, h: 46, color: '#e6c79a', stretch: true, thumb: [104, 46],
    paint(c, k, p) {
      const { w, h } = p, n = Math.max(2, Math.round(w / 24)), s = w / n;
      solid(c, k.dark, () => { rr(c, 0, h * 0.34, w, h * 0.13, 2); rr(c, 0, h * 0.68, w, h * 0.13, 2); }, 0, 0);
      for (let i = 0; i < n; i++) { const x = i * s + s * 0.2, b = s * 0.6; solid(c, k.base, () => poly(c, x, h, x, 8, x + b / 2, 0, x + b, 8, x + b, h), [2.4, 0], 2); }
    },
  });
  add('chimney', 'Peri bacası', 'decor', [90, 150], {
    w: 100, h: 166, color: '#e9bd8f', bleed: 0.03,
    paint(c, k) {
      solid(c, k.base, () => { c.moveTo(2, 150); c.bezierCurveTo(18, 110, 24, 70, 32, 34); c.lineTo(60, 34); c.bezierCurveTo(66, 72, 74, 112, 88, 150); c.closePath(); }, [12, 0], 5);
      line(c, k.dark, 2.6, () => { c.moveTo(24, 86); c.quadraticCurveTo(44, 92, 58, 86); c.moveTo(18, 112); c.quadraticCurveTo(40, 120, 66, 112); });
      fill(c, shade(k.base, -0.55), () => { rr(c, 34, 62, 9, 13, 4); rr(c, 46, 98, 10, 15, 5); rr(c, 27, 128, 13, 22, 6); });
      solid(c, '#a8744c', () => blob(c, 14, 34, 20, 14, 44, -4, 70, 12, 78, 34, 60, 42, 32, 42), [7, 7], 4);
    },
  });
  add('hotair', 'Sıcak hava balonu', 'decor', [100, 140], {
    w: 92, h: 129, color: '#e2412f', bleed: 0.03,
    paint(c, k) {
      const b = () => { c.moveTo(38, 102); c.bezierCurveTo(24, 86, 1, 70, 1, 46); c.bezierCurveTo(1, 18, 24, 1, 50, 1); c.bezierCurveTo(76, 1, 99, 18, 99, 46); c.bezierCurveTo(99, 70, 76, 86, 62, 102); c.closePath(); };
      line(c, '#6b4527', 2.4, () => { c.moveTo(40, 100); c.lineTo(42, 118); c.moveTo(60, 100); c.lineTo(58, 118); });
      solid(c, k.base, b, 0, 0);
      within(c, b, () => {
        fill(c, '#ffe2a6', () => { c.moveTo(50, 0); c.bezierCurveTo(22, 20, 20, 70, 42, 104); c.lineTo(58, 104); c.bezierCurveTo(80, 70, 78, 20, 50, 0); c.closePath(); });
        fill(c, k.base, () => { c.moveTo(50, 0); c.bezierCurveTo(40, 20, 38, 70, 47, 104); c.lineTo(53, 104); c.bezierCurveTo(62, 70, 60, 20, 50, 0); c.closePath(); });
      });
      c.save(); c.beginPath(); b(); c.clip(); c.beginPath(); c.rect(-50, -50, 300, 300); c.translate(-11, -6); b(); c.fillStyle = 'rgba(60,20,40,.22)'; c.fill('evenodd'); c.restore();
      solid(c, '#a8703c', () => rr(c, 38, 116, 24, 22, 4), [4, 5], 2);
    },
  });
  add('house', 'Ev', 'decor', [130, 120], {
    w: 170, h: 157, color: '#e2694a', bleed: 0.03,
    paint(c, k) {
      solid(c, '#c4925d', () => rr(c, 88, 8, 16, 34, 2), [4, 0], 0);
      solid(c, '#fff3dc', () => rr(c, 14, 50, 102, 70, 3), [8, 0], 0);
      solid(c, k.base, () => rpoly(c, 4, 65, 2, 129, 58, 1, 58), [5, 8], 4);
      solid(c, '#7a4c2e', () => rr(c, 54, 78, 24, 42, 3), [4, 0], 2); fill(c, '#ffc62e', () => ell(c, 72, 101, 2.4));
      const win = (x) => { fill(c, '#fff', () => rr(c, x, 72, 22, 22, 3)); fill(c, '#8fd4ee', () => { rr(c, x + 2.4, 74.4, 7.6, 7.6, 1); rr(c, x + 12, 74.4, 7.6, 7.6, 1); rr(c, x + 2.4, 84, 7.6, 7.6, 1); rr(c, x + 12, 84, 7.6, 7.6, 1); }); };
      win(24); win(86);
    },
  });
  add('lamp', 'Sokak lambası', 'decor', [60, 130], {
    w: 50, h: 108, color: '#3d4f69', bleed: 0.12,
    glow(c) { fill(c, 'rgba(255,224,122,.26)', () => ell(c, 30, 26, 34)); fill(c, 'rgba(255,224,122,.3)', () => ell(c, 30, 26, 23)); },
    paint(c, k) {
      solid(c, k.base, () => { rr(c, 26, 40, 8, 84, 2); rr(c, 14, 120, 32, 10, 3); }, [3, 0], 0);
      solid(c, '#ffe07a', () => rpoly(c, 2, 18, 14, 42, 14, 38, 42, 22, 42), 0, 0);
      solid(c, k.base, () => { rpoly(c, 2, 30, 0, 46, 14, 14, 14); }, [3, 0], 0); fill(c, k.base, () => rr(c, 20, 40, 20, 5, 2));
    },
  });
  add('torch', 'Meşale', 'decor', [44, 90], {
    w: 30, h: 61, color: '#ff8a2b', frames: { idle: 4 }, bleed: 0.3,
    glow(c, k, p) { fill(c, alpha(k.base, 0.24), () => ell(c, 22, 26, 31 + sin(p.f * TAU) * 2)); },
    paint(c, k, p) {
      const j = sin(p.f * TAU) * 4;
      solid(c, '#8d5a34', () => poly(c, 14, 46, 30, 46, 25, 90, 19, 90), [3, 0], 0);
      fill(c, k.base, () => blob(c, 6, 40, 8, 20, 22 + j, -6, 36, 20, 38, 40, 22, 52));
      fill(c, '#ffe07a', () => blob(c, 14, 40, 15, 28, 22 + j * 0.6, 12, 30, 28, 30, 40, 22, 48));
      solid(c, '#5b6a7f', () => rr(c, 10, 42, 24, 9, 3), [0, 3], 1);
    },
  });
  add('sun', 'Güneş', 'decor', [120, 120], {
    w: 96, h: 96, color: '#ffd23f', edge: 0, bleed: 0.02,
    paint(c, k) { fill(c, alpha(k.base, 0.5), () => star(c, 60, 60, 60, 42, 12)); fill(c, k.base, () => ell(c, 60, 60, 38)); fill(c, k.light, () => ell(c, 50, 48, 18, 14, -0.6)); },
  });
  add('moon', 'Ay', 'decor', [100, 100], {
    w: 80, h: 80, color: '#f7efc9', edge: 0, bleed: 0.02,
    paint(c, k) { solid(c, k.base, () => ell(c, 50, 50, 47), [9, 9], 0); fill(c, k.dark, () => { ell(c, 36, 34, 9, 8); ell(c, 62, 58, 12, 10); ell(c, 34, 66, 6, 5); }); },
  });
  add('planet', 'Gezegen', 'decor', [150, 100], {
    w: 150, h: 100, color: '#e58a5c', edge: 0, bleed: 0.02,
    paint(c, k) {
      const ring = (a, b) => line(c, '#f4d9a8', 7, () => c.ellipse(75, 52, 68, 16, -0.22, a, b));
      ring(PI, TAU);
      const o = () => ell(c, 75, 50, 40); solid(c, k.base, o, [9, 9], 0);
      within(c, o, () => { for (const [y, h] of [[24, 9], [44, 7], [66, 10]]) fill(c, alpha(k.dark, 0.7), () => at(c, 75, y, -0.2, () => rr(c, -50, 0, 100, h, 4))); });
      ring(0, PI);
    },
  });
  add('crystal', 'Kristal', 'decor', [90, 90], {
    w: 60, h: 60, color: '#a77bf3', bleed: 0.03,
    paint(c, k) {
      const shard = (x, y, w, h, a) => at(c, x, y, a, () => { fill(c, k.base, () => poly(c, -w / 2, 0, -w / 2, -h * 0.72, 0, -h, w / 2, -h * 0.72, w / 2, 0)); fill(c, k.light, () => poly(c, -w / 2, 0, -w / 2, -h * 0.72, 0, -h, -w * 0.08, 0)); fill(c, k.dark, () => poly(c, w * 0.2, 0, w * 0.2, -h * 0.78, w / 2, -h * 0.72, w / 2, 0)); });
      shard(24, 88, 20, 50, -0.4); shard(68, 88, 20, 56, 0.36); shard(45, 90, 28, 88, 0);
    },
  });

  /* ================= şekiller ================= */
  add('box', 'Dikdörtgen', 'shape', [100, 100], {
    w: 100, h: 60, color: '#ff7a59', stretch: true, thumb: [84, 56],
    paint(c, k, p) { fill(c, k.base, () => rr(c, 0, 0, p.w, p.h, Math.min(6, p.w * 0.2, p.h * 0.2))); },
  });
  add('circle', 'Daire', 'shape', [100, 100], {
    w: 60, h: 60, color: '#3aa0f3', hit: { r: 50 }, edge: 0, bleed: 0.02,
    paint(c, k) { fill(c, k.base, () => ell(c, 50, 50, 50)); },
  });
  add('triangle', 'Üçgen', 'shape', [100, 100], {
    w: 70, h: 64, color: '#58bb3f', hit: 'triangle', edge: 0, bleed: 0.02,
    paint(c, k) { fill(c, k.base, () => poly(c, 50, 0, 100, 100, 0, 100)); },
  });
  add('hexagon', 'Altıgen', 'shape', [100, 88], {
    w: 70, h: 62, color: '#ffc62e', hit: { r: 44 }, edge: 0, bleed: 0.02,
    paint(c, k) { fill(c, k.base, () => poly(c, 25, 0, 75, 0, 100, 44, 75, 88, 25, 88, 0, 44)); },
  });

  /** Motorun kendi kullandığı işaret: oyunda görünmeyen üretici/bölge nesneleri için. */
  add('zone', 'Görünmez bölge', 'shape', [100, 100], {
    w: 120, h: 60, color: '#8a5cf0', stretch: true, thumb: [84, 56], ghost: true,
    paint(c, k, p) {
      fill(c, alpha(k.base, 0.16), () => rr(c, 1, 1, p.w - 2, p.h - 2, 6));
      c.save(); c.setLineDash([8, 6]); line(c, k.base, 2, () => rr(c, 1, 1, p.w - 2, p.h - 2, 6), 'butt'); c.restore();
    },
  });

  return { heartPath };
});
