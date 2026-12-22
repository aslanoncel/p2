/*
 * Karakterler, düşmanlar ve araçlar. Hepsi sağa bakar; sola dönüşü çizici aynalar.
 * p.state: idle | run | jump | fall, p.f: 0..1 animasyon evresi.
 */
OM.engine('spritesChars', function (OM) {
  'use strict';
  const { TAU, shade, alpha } = OM.util;
  const { add, INK } = OM.art;
  const { rr, ell, poly, rpoly, blob, star, fill, line, solid, within, at, eye } = OM.art.brush;
  const sin = Math.sin, cos = Math.cos, PI = Math.PI;

  /* Dört bacaklının ve iki bacaklının adım açıları (radyan, artı = geriye). */
  const legs4 = (p) => {
    const t = p.f * TAU;
    if (p.state === 'run') return [sin(t) * 0.75, sin(t + PI) * 0.75, sin(t + PI + 0.6) * 0.75, sin(t + 0.6) * 0.75];
    if (p.state === 'jump') return [-1.05, -0.75, 0.95, 1.2];
    if (p.state === 'fall') return [-0.55, -0.15, 0.3, 0.6];
    return [0, 0, 0, 0];
  };
  const legs2 = (p) => {
    const t = p.f * TAU;
    if (p.state === 'run') return [sin(t) * 0.8, -sin(t) * 0.8];
    if (p.state === 'jump') return [-0.5, 0.75];
    if (p.state === 'fall') return [-0.35, 0.35];
    return [0, 0];
  };
  const HERO = { idle: 2, run: 8, jump: 1, fall: 1 };
  const bobOf = (p, k) => (p.state === 'run' ? -Math.abs(sin(p.f * TAU)) * k : 0);
  const shutOf = (p) => (p.state === '' || p.state === 'idle') && p.f > 0.4;

  /* ---------- kahramanlar ---------- */
  add('cat', 'Van kedisi', 'hero', [100, 92], {
    w: 70, h: 64, color: '#ea8a2c', hit: [24, 20, 52, 72], frames: HERO, bleed: 0.16,
    paint(c, k, p) {
      const fur = '#fff9f0', L = legs4(p), bob = bobOf(p, 3), t = p.f * TAU;
      const leg = (x, a, col) => at(c, x, 68 + bob * 0.5, a, () => solid(c, col, () => rr(c, -6, -6, 12, 29 - bob * 0.5, 6), [3, 2], 0));
      const wag = p.state === 'run' ? sin(t) * 5 : p.state === 'jump' ? 12 : p.state === 'fall' ? -8 : 0;
      const tail = () => { c.moveTo(24, 66); c.bezierCurveTo(4, 68, -2, 48 + wag, 9, 34 + wag); c.bezierCurveTo(13, 28 + wag, 10, 22 + wag, 6, 19 + wag); };
      line(c, k.base, 12, tail);
      c.save(); c.setLineDash([5, 9]); c.lineDashOffset = -16; line(c, k.dark, 12, tail, 'butt'); c.restore();
      leg(62, L[1], shade(fur, -0.2)); leg(33, L[3], shade(fur, -0.2));
      solid(c, fur, () => blob(c, 18, 52 + bob, 46, 45 + bob, 76, 52 + bob, 78, 74 + bob, 48, 84 + bob, 16, 78 + bob), [3, 6]);
      leg(68, L[0], fur); leg(27, L[2], fur);
      // atkı
      const fly = p.state === 'run' ? sin(t * 2) * 3 : p.state === 'fall' ? -9 : 0;
      solid(c, '#e2412f', () => blob(c, 52, 55 + bob, 42, 56 + bob + fly * 0.4, 32, 53 + bob + fly, 33, 63 + bob + fly, 46, 65 + bob, 54, 63 + bob), [2, 3], 0);
      solid(c, '#e2412f', () => rr(c, 46, 53 + bob, 36, 11, 5.5), [2, 4], 1);
      at(c, 0, bob, 0, () => {
        const ear = p.state === 'fall' ? 3 : 0;
        solid(c, k.base, () => rpoly(c, 5, 42, 28, 41 - ear, -1 + ear, 64, 14), [3, 3]);
        solid(c, k.base, () => rpoly(c, 5, 74, 13, 93 + ear, -2 + ear, 95, 28), [3, 3]);
        fill(c, '#f7b4a3', () => rpoly(c, 2, 47, 20, 46 - ear * 0.6, 7 + ear, 57, 15));
        fill(c, '#f7b4a3', () => rpoly(c, 2, 81, 14, 89 + ear * 0.6, 6 + ear, 90, 20));
        const head = () => blob(c, 40, 12, 69, 8, 97, 12, 101, 40, 90, 60, 68, 62, 46, 60, 36, 38);
        solid(c, fur, head, [4, 5]);
        within(c, head, () => {
          fill(c, k.base, () => ell(c, 53, 14, 15, 13, 0.5));
          fill(c, k.base, () => ell(c, 86, 13, 15, 13, -0.5));
        });
        eye(c, 58, 36, 7.6, 9, '#f2a51e', shutOf(p));
        eye(c, 82, 36, 7.6, 9, '#2c9cf0', shutOf(p));
        fill(c, alpha('#f0705c', 0.35), () => { ell(c, 49, 47, 5, 3.4); ell(c, 91, 47, 5, 3.4); });
        fill(c, '#e2705f', () => rpoly(c, 1.5, 67, 45, 74, 45, 70.5, 49.5));
        line(c, INK, 1.8, () => { c.moveTo(70.5, 49.5); c.quadraticCurveTo(70, 54, 65, 53); c.moveTo(70.5, 49.5); c.quadraticCurveTo(71, 54, 76, 53); });
      });
    },
  });

  add('explorer', 'Kâşif', 'hero', [84, 100], {
    w: 58, h: 70, color: '#2f9e77', hit: [22, 12, 40, 88], frames: HERO, bleed: 0.14,
    paint(c, k, p) {
      const L = legs2(p), bob = bobOf(p, 3), skin = '#f0b98d';
      const leg = (x, a, far) => at(c, x, 72 + bob * 0.4, a, () => {
        solid(c, far ? '#2c4360' : '#365377', () => rr(c, -6, -5, 12, 24, 5), [3, 0], 0);
        solid(c, far ? '#5f3b24' : '#7a4c2e', () => rr(c, -6, 15, 17, 12, 5), [2, 4], 0);
      });
      leg(47, L[1], true);
      solid(c, '#a8703c', () => rr(c, 14, 44 + bob, 20, 30, 7), [3, 4]);           // sırt çantası
      fill(c, '#7f5128', () => rr(c, 14, 52 + bob, 20, 5, 2));
      const arm = (x, a, col) => at(c, x, 51 + bob, a, () => { solid(c, col, () => rr(c, -5, -4, 10, 21, 5), [2, 2], 0); fill(c, skin, () => ell(c, 0, 18, 5)); });
      arm(56, -L[1] * 0.9 - (p.state === 'jump' ? 1.6 : 0), k.dark);
      solid(c, k.base, () => rr(c, 26, 42 + bob, 32, 36, 10), [5, 5]);
      fill(c, '#e8d9a9', () => poly(c, 46, 42 + bob, 58, 44 + bob, 55, 54 + bob));
      fill(c, '#6b4527', () => rr(c, 26, 67 + bob, 32, 6, 1));
      fill(c, '#f3c84b', () => rr(c, 45, 66 + bob, 8, 8, 2));
      leg(36, L[0], false);
      arm(36, L[1] * 0.9 + (p.state === 'jump' ? -0.6 : 0), k.base);
      at(c, 0, bob, 0, () => {
        fill(c, '#4a2f22', () => ell(c, 40, 29, 21, 18));
        solid(c, skin, () => blob(c, 24, 18, 44, 14, 66, 18, 67, 36, 56, 47, 38, 47, 25, 40), [4, 5]);
        fill(c, '#4a2f22', () => blob(c, 21, 14, 34, 14, 34, 30, 27, 42, 20, 32));
        fill(c, alpha('#e0604c', 0.32), () => { ell(c, 41, 38, 4.4, 3); ell(c, 62, 38, 4.4, 3); });
        eye(c, 46, 30, 4.6, 6, null, shutOf(p)); eye(c, 60, 30, 4.6, 6, null, shutOf(p));
        line(c, '#8f4632', 2, () => { c.moveTo(49, 40); c.quadraticCurveTo(54, 43.5, 58, 39.5); });
        // şapka
        solid(c, '#d9a24a', () => blob(c, 24, 18, 26, 0, 42, -5, 60, 0, 64, 18, 44, 23), [5, 3]);
        fill(c, '#8f4a2a', () => blob(c, 22, 12, 44, 15, 66, 12, 66, 20, 44, 23, 22, 20));
        solid(c, '#d9a24a', () => blob(c, 2, 20, 20, 13, 44, 18, 68, 12, 86, 18, 66, 26, 44, 27, 20, 26), [2, 4]);
      });
    },
  });

  add('robot', 'Robot', 'hero', [88, 100], {
    w: 60, h: 68, color: '#26a5b8', hit: [20, 14, 48, 86], frames: HERO, bleed: 0.14,
    paint(c, k, p) {
      const L = legs2(p), bob = bobOf(p, 2.5), steel = '#c9d5dd';
      const leg = (x, a, far) => at(c, x, 74 + bob * 0.4, a, () => {
        fill(c, far ? '#6e8290' : '#8ea2b0', () => rr(c, -4, -4, 8, 20, 3));
        solid(c, far ? k.dark : k.base, () => rr(c, -8, 14, 19, 12, 5), [2, 4], 0);
      });
      const arm = (x, a, far) => at(c, x, 58 + bob, a, () => {
        fill(c, far ? '#6e8290' : '#8ea2b0', () => rr(c, -4, -3, 8, 18, 4));
        solid(c, far ? k.dark : k.base, () => ell(c, 0, 17, 6.5), [2, 2], 0);
      });
      arm(66, -L[1] - (p.state === 'jump' ? 1.4 : 0), true); leg(54, L[1], true);
      solid(c, steel, () => rr(c, 24, 50 + bob, 42, 28, 9), [5, 5]);
      fill(c, '#24394a', () => rr(c, 36, 56 + bob, 22, 13, 4));
      fill(c, '#ffd24a', () => ell(c, 42, 62.5 + bob, 3)); fill(c, '#ff6a4d', () => ell(c, 51, 62.5 + bob, 3));
      leg(35, L[0], false); arm(25, L[1], false);
      at(c, 0, bob, 0, () => {
        line(c, '#8ea2b0', 3.4, () => { c.moveTo(45, 12); c.lineTo(45 - (p.state === 'run' ? 4 : 0), 1); });
        solid(c, shutOf(p) ? '#ffd24a' : '#ff6a4d', () => ell(c, 45 - (p.state === 'run' ? 4 : 0), -1, 5.4), [2, 2], 1);
        solid(c, k.dark, () => rr(c, 9, 24, 10, 16, 4), 0, 0); solid(c, k.dark, () => rr(c, 71, 24, 10, 16, 4), 0, 0);
        solid(c, k.base, () => rr(c, 13, 10, 64, 42, 13), [6, 6], 2.4);
        solid(c, '#132a3a', () => rr(c, 24, 18, 50, 26, 9), 0, 0);
        const eyeH = shutOf(p) ? 2.6 : 11;
        fill(c, '#7df3e6', () => { rr(c, 37, 31 - eyeH / 2, 8, eyeH, 3.5); rr(c, 57, 31 - eyeH / 2, 8, eyeH, 3.5); });
        fill(c, 'rgba(255,255,255,.16)', () => poly(c, 28, 18, 44, 18, 32, 44, 24, 44));
      });
    },
  });

  add('astronaut', 'Astronot', 'hero', [84, 100], {
    w: 58, h: 68, color: '#f0672f', hit: [20, 14, 44, 86], frames: HERO, bleed: 0.14,
    paint(c, k, p) {
      const L = legs2(p), bob = bobOf(p, 3), suit = '#f3f6fa', far = '#c3ccd9';
      const leg = (x, a, col) => at(c, x, 74 + bob * 0.4, a, () => {
        solid(c, col, () => rr(c, -7.5, -6, 15, 26, 7), [3, 2], 0);
        solid(c, col === suit ? k.base : k.dark, () => rr(c, -7.5, 15, 18, 11, 5), [2, 4], 0);
      });
      const arm = (x, a, col) => at(c, x, 56 + bob, a, () => {
        solid(c, col, () => rr(c, -6, -5, 12, 22, 6), [3, 2], 0);
        solid(c, col === suit ? k.base : k.dark, () => ell(c, 0, 18, 6), [2, 2], 0);
      });
      arm(60, -L[1] - (p.state === 'jump' ? 1.7 : 0), far); leg(50, L[1], far);
      solid(c, '#9aa8ba', () => rr(c, 8, 44 + bob, 20, 32, 7), [3, 5]);
      solid(c, suit, () => rr(c, 20, 46 + bob, 42, 34, 13), [6, 6]);
      fill(c, k.base, () => rr(c, 20, 66 + bob, 42, 5, 1));
      solid(c, '#dbe3ee', () => rr(c, 40, 53 + bob, 17, 10, 3), 0, 0);
      fill(c, '#ff5a4d', () => ell(c, 45, 58 + bob, 2.2)); fill(c, '#35c274', () => ell(c, 52, 58 + bob, 2.2));
      leg(34, L[0], suit); arm(23, L[1], suit);
      at(c, 0, bob, 0, () => {
        solid(c, suit, () => ell(c, 44, 28, 32, 29), [6, 7], 2.6);
        solid(c, k.base, () => rr(c, 8, 20, 9, 17, 4), 0, 0);
        const visor = () => blob(c, 28, 12, 52, 10, 78, 16, 78, 38, 54, 46, 30, 42, 24, 28);
        solid(c, '#15304f', visor, [4, 5], 0);
        within(c, visor, () => {
          fill(c, '#2f6aa5', () => ell(c, 44, 46, 34, 20));
          fill(c, 'rgba(255,255,255,.85)', () => blob(c, 60, 14, 72, 16, 75, 26, 69, 24, 62, 19));
          fill(c, 'rgba(255,255,255,.5)', () => ell(c, 73, 31, 2.4));
        });
      });
    },
  });

  add('ninja', 'Ninja', 'hero', [84, 94], {
    w: 58, h: 64, color: '#38455c', hit: [22, 10, 40, 84], frames: HERO, bleed: 0.16,
    paint(c, k, p) {
      const L = legs2(p), bob = bobOf(p, 3), t = p.f * TAU, red = '#e2412f';
      const wave = p.state === 'run' ? sin(t * 2) * 5 : p.state === 'fall' ? -12 : p.state === 'jump' ? 8 : 0;
      solid(c, red, () => blob(c, 24, 20 + bob, 8, 18 + wave + bob, -4, 26 + wave + bob, 2, 32 + wave + bob, 14, 28 + bob, 26, 28 + bob), [2, 3], 0);
      const leg = (x, a, col) => at(c, x, 68 + bob * 0.4, a, () => { solid(c, col, () => rr(c, -6.5, -5, 13, 24, 6), [3, 2], 0); solid(c, col, () => rr(c, -6.5, 14, 17, 11, 5), [2, 3], 0); });
      const arm = (x, a, col) => at(c, x, 50 + bob, a, () => { solid(c, col, () => rr(c, -5, -4, 10, 22, 5), [2, 2], 0); fill(c, '#f0b98d', () => ell(c, 0, 17, 4.6)); });
      arm(56, -L[1] - (p.state === 'jump' ? 1.4 : 0), k.dark); leg(49, L[1], k.dark);
      at(c, 22, 60 + bob, -0.7, () => { fill(c, '#c9d5dd', () => rr(c, -3, -36, 6, 40, 2)); fill(c, '#d9a24a', () => rr(c, -7, -2, 14, 4, 2)); fill(c, '#5a3a28', () => rr(c, -2.6, 0, 5.2, 14, 2)); });
      solid(c, k.base, () => rr(c, 25, 42 + bob, 32, 32, 10), [5, 5]);
      fill(c, red, () => rr(c, 25, 62 + bob, 32, 6, 1));
      leg(35, L[0], k.base); arm(28, L[1], k.base);
      at(c, 0, bob, 0, () => {
        const head = () => ell(c, 44, 25, 27, 24);
        solid(c, k.base, head, [6, 6], 2);
        solid(c, '#f0b98d', () => rr(c, 30, 20, 40, 16, 8), [3, 4], 0);
        within(c, head, () => fill(c, red, () => blob(c, 12, 8, 44, 12, 76, 8, 76, 17, 44, 20, 12, 18)));
        eye(c, 46, 28, 5.4, 6.6, null, shutOf(p)); eye(c, 62, 28, 5.4, 6.6, null, shutOf(p));
      });
    },
  });

  /* ---------- düşmanlar ---------- */
  add('slime', 'Balçık', 'enemy', [90, 66], {
    w: 60, h: 44, color: '#58bb3f', hit: [12, 14, 66, 52], frames: { idle: 4, run: 6 }, bleed: 0.14,
    paint(c, k, p) {
      const q = p.state === 'run' ? sin(p.f * TAU) * 7 : sin(p.f * TAU) * 2.4;
      const top = 8 + q, wide = q * 0.8;
      solid(c, k.base, () => {
        c.moveTo(4 - wide, 66);
        c.bezierCurveTo(-4 - wide, 34 + q, 16, top, 45, top);
        c.bezierCurveTo(74, top, 94 + wide, 34 + q, 86 + wide, 66);
        c.closePath();
      }, [8, 5], 3);
      fill(c, alpha('#ffffff', 0.55), () => ell(c, 24, top + 14, 9, 5, -0.6));
      fill(c, alpha('#ffffff', 0.4), () => ell(c, 14, top + 25, 3.4));
      eye(c, 48, 36 + q * 0.8, 8.4, 10, null, false, 2); eye(c, 70, 36 + q * 0.8, 8.4, 10, null, false, 2);
      line(c, k.deep, 3, () => { c.moveTo(52, 54 + q * 0.5); c.quadraticCurveTo(60, 59 + q * 0.5, 68, 53 + q * 0.5); });
    },
  });

  add('hedgehog', 'Kirpi', 'enemy', [100, 68], {
    w: 66, h: 46, color: '#7d5a44', hit: [14, 14, 72, 54], frames: { idle: 1, run: 4 }, bleed: 0.12,
    paint(c, k, p) {
      const t = p.f * TAU, skin = '#f1cf9f';
      const foot = (x, d) => solid(c, '#c4925d', () => ell(c, x + (p.state === 'run' ? sin(t + d) * 5 : 0), 63 - (p.state === 'run' ? Math.max(0, cos(t + d)) * 4 : 0), 8, 5), [1, 2], 0);
      foot(32, PI); foot(66, 0);
      fill(c, k.dark, () => {                                      // dikenler
        c.moveTo(4, 60);
        for (let i = 0; i <= 9; i++) {
          const a = PI + (i / 9) * PI * 0.92, b = a + 0.14;
          c.lineTo(46 + cos(a) * 34, 58 + sin(a) * 42); c.lineTo(46 + cos(b) * 49, 58 + sin(b) * 57);
        }
        c.lineTo(76, 60); c.closePath();
      });
      solid(c, k.base, () => {
        c.moveTo(10, 60);
        for (let i = 0; i <= 7; i++) {
          const a = PI + (i / 7) * PI * 0.9, b = a + 0.2;
          c.lineTo(46 + cos(a) * 26, 60 + sin(a) * 33); c.lineTo(46 + cos(b) * 38, 60 + sin(b) * 45);
        }
        c.lineTo(76, 62); c.closePath();
      }, [6, 4], 0);
      solid(c, skin, () => blob(c, 44, 34, 66, 28, 82, 38, 100, 50, 96, 60, 72, 65, 40, 64), [4, 5]);
      solid(c, skin, () => ell(c, 58, 32, 6.5), [2, 2], 0);
      fill(c, INK, () => ell(c, 97, 50, 4.6, 4));
      eye(c, 74, 44, 5.6, 7, null, false, 1.4);
      line(c, INK, 3, () => { c.moveTo(67, 34); c.lineTo(79, 38); });
    },
  });

  add('bat', 'Yarasa', 'enemy', [110, 66], {
    w: 70, h: 42, color: '#6b4fa3', hit: [36, 8, 38, 50], frames: { idle: 6 }, bleed: 0.2,
    paint(c, k, p) {
      const a = sin(p.f * TAU) * 0.62;
      for (const side of [-1, 1]) {
        c.save(); c.translate(55 + side * 12, 30); c.scale(side, 1); c.rotate(a);
        solid(c, k.dark, () => { c.moveTo(0, -4); c.quadraticCurveTo(20, -26, 44, -14); c.quadraticCurveTo(38, -4, 40, 8); c.quadraticCurveTo(31, 0, 27, 14); c.quadraticCurveTo(18, 4, 12, 16); c.quadraticCurveTo(6, 10, 0, 12); c.closePath(); }, [0, 4], 2);
        c.restore();
      }
      solid(c, k.base, () => rpoly(c, 3, 40, 18, 39, 0, 53, 12), 0); solid(c, k.base, () => rpoly(c, 3, 57, 12, 71, 0, 70, 18), 0);
      solid(c, k.base, () => ell(c, 55, 33, 19, 22), [5, 6], 2.4);
      eye(c, 48, 29, 5.4, 6.6, '#ffd24a', false, 0.8); eye(c, 63, 29, 5.4, 6.6, '#ffd24a', false, 0.8);
      fill(c, '#3a2660', () => blob(c, 45, 40, 55, 43, 66, 40, 60, 50, 50, 50));
      fill(c, '#ffffff', () => { poly(c, 49, 41, 53.5, 42, 51, 47); poly(c, 57.5, 42, 62, 41, 60, 47); });
    },
  });

  add('ghost', 'Hayalet', 'enemy', [80, 92], {
    w: 52, h: 60, color: '#e9edf9', hit: { r: 34 }, frames: { idle: 6 }, bleed: 0.1,
    paint(c, k, p) {
      const t = p.f * TAU;
      solid(c, k.base, () => {
        c.moveTo(6, 82);
        c.bezierCurveTo(2, 20, 16, 3, 40, 3); c.bezierCurveTo(64, 3, 78, 20, 74, 82);
        const w = 68 / 6;
        for (let i = 0; i < 6; i++) {
          const x = 74 - i * w, y = 82 + (i % 2 ? -6 : 6) + sin(t + i) * 3;
          c.quadraticCurveTo(x - w / 2, y + 4, x - w, i === 5 ? 82 : 82 + sin(t + i + 1) * 2);
        }
        c.closePath();
      }, [9, 0], 3, shade(k.base, -0.16));
      fill(c, INK, () => { ell(c, 34, 36, 6, 9); ell(c, 57, 36, 6, 9); });
      fill(c, '#ffffff', () => { ell(c, 32.4, 32, 2.2); ell(c, 55.4, 32, 2.2); });
      fill(c, INK, () => ell(c, 46, 56, 5, 7));
      fill(c, alpha('#ff7a8a', 0.4), () => { ell(c, 25, 49, 5, 3.4); ell(c, 66, 49, 5, 3.4); });
    },
  });

  add('bee', 'Eşek arısı', 'enemy', [96, 72], {
    w: 58, h: 44, color: '#ffc52e', hit: [18, 20, 60, 44], frames: { idle: 4 }, bleed: 0.14,
    paint(c, k, p) {
      const a = sin(p.f * TAU) * 0.5;
      fill(c, INK, () => poly(c, 12, 38, -2, 46, 12, 52));
      for (const d of [0.35, -0.1]) at(c, 46, 26, d + a - 0.4, () => solid(c, '#dff2fb', () => ell(c, -4, -16, 10, 18, -0.2), [3, 3], 2));
      const body = () => ell(c, 44, 46, 34, 23);
      solid(c, k.base, body, [5, 7], 2.4);
      within(c, body, () => fill(c, INK, () => { rr(c, 18, 18, 10, 60, 1); rr(c, 38, 18, 10, 60, 1); }));
      line(c, INK, 3, () => { c.moveTo(68, 26); c.quadraticCurveTo(74, 12, 84, 12); c.moveTo(74, 29); c.quadraticCurveTo(84, 18, 92, 21); });
      eye(c, 66, 41, 7.4, 9, null, false, 1.6);
      line(c, INK, 3, () => { c.moveTo(57, 29); c.lineTo(72, 34); });
      line(c, INK, 2.4, () => { c.moveTo(62, 57); c.quadraticCurveTo(67, 53, 73, 56); });
    },
  });

  add('ufo', 'UFO', 'enemy', [120, 74], {
    w: 84, h: 52, color: '#8c9bb5', hit: [14, 14, 92, 50], frames: { idle: 3 }, bleed: 0.06,
    paint(c, k, p) {
      const dome = () => { c.moveTo(34, 40); c.bezierCurveTo(34, -6, 86, -6, 86, 40); c.closePath(); };
      solid(c, '#9fe3ef', dome, [6, 0], 3);
      within(c, dome, () => {
        solid(c, '#58bb3f', () => blob(c, 46, 18, 60, 10, 74, 18, 72, 40, 60, 48, 48, 40), [3, 3]);
        fill(c, INK, () => { ell(c, 54, 26, 4, 6, 0.3); ell(c, 66, 26, 4, 6, -0.3); });
        fill(c, 'rgba(255,255,255,.55)', () => ell(c, 44, 18, 4, 9, 0.5));
      });
      solid(c, k.base, () => ell(c, 60, 48, 58, 19), [0, 7], 3);
      solid(c, k.dark, () => ell(c, 60, 58, 28, 9), [0, 4], 0);
      for (let i = 0; i < 5; i++) {
        const on = i % 3 === Math.floor(p.f * 3 + 0.01);
        fill(c, on ? '#fff1a8' : '#ffb02e', () => ell(c, 18 + i * 21, 46 + (i === 0 || i === 4 ? 0 : i === 2 ? 7 : 5), on ? 5 : 4));
      }
    },
  });

  add('meteor', 'Göktaşı', 'enemy', [100, 100], {
    w: 62, h: 62, color: '#8d7566', hit: { r: 43 }, bleed: 0.05,
    paint(c, k) {
      solid(c, k.base, () => rpoly(c, 10, 30, 4, 66, 3, 94, 26, 97, 60, 74, 95, 40, 97, 8, 78, 3, 42), [10, 11], 4);
      const crater = (x, y, r) => { fill(c, k.dark, () => ell(c, x, y, r, r * 0.86)); fill(c, k.deep, () => ell(c, x - r * 0.12, y - r * 0.16, r * 0.76, r * 0.6)); };
      crater(36, 34, 13); crater(66, 58, 16); crater(33, 70, 8); crater(70, 25, 7);
    },
  });

  /* ---------- araçlar (burnu yukarı bakar) ---------- */
  add('ship', 'Uzay gemisi', 'vehicle', [90, 100], {
    w: 58, h: 64, color: '#e2412f', hit: [22, 12, 46, 78], heading: -90, frames: { idle: 3 }, bleed: 0.14,
    paint(c, k, p) {
      const j = [0, 7, 3][Math.floor(p.f * 3 + 0.01)];
      fill(c, '#ff8a2b', () => { poly(c, 28, 86, 40, 86, 34, 100 + j); poly(c, 50, 86, 62, 86, 56, 100 + j); });
      fill(c, '#ffe07a', () => { poly(c, 31, 86, 37, 86, 34, 94 + j * 0.6); poly(c, 53, 86, 59, 86, 56, 94 + j * 0.6); });
      solid(c, k.base, () => rpoly(c, 4, 28, 42, 28, 82, 2, 90, 4, 72), [3, 5]);
      solid(c, k.base, () => rpoly(c, 4, 62, 42, 86, 72, 88, 90, 62, 82), [3, 5]);
      solid(c, '#55657d', () => { rr(c, 27, 72, 14, 16, 3); rr(c, 49, 72, 14, 16, 3); }, [3, 0], 0);
      solid(c, '#eef2f7', () => { c.moveTo(45, 0); c.bezierCurveTo(62, 18, 67, 48, 62, 82); c.lineTo(28, 82); c.bezierCurveTo(23, 48, 28, 18, 45, 0); c.closePath(); }, [8, 3], 2.4);
      fill(c, k.base, () => { c.moveTo(45, 0); c.bezierCurveTo(52, 8, 56, 16, 58.6, 23); c.lineTo(31.4, 23); c.bezierCurveTo(34, 16, 38, 8, 45, 0); c.closePath(); });
      solid(c, '#2f8fd6', () => ell(c, 45, 42, 9.5, 13), [3, 4], 3);
      fill(c, k.base, () => rr(c, 41.5, 62, 7, 20, 3));
    },
  });

  add('car', 'Araba', 'vehicle', [64, 100], {
    w: 42, h: 66, color: '#2f7de1', hit: [8, 4, 48, 92], heading: -90, bleed: 0.05,
    paint(c, k) {
      fill(c, '#1c2735', () => { rr(c, 1, 14, 12, 22, 4); rr(c, 51, 14, 12, 22, 4); rr(c, 1, 64, 12, 22, 4); rr(c, 51, 64, 12, 22, 4); });
      solid(c, k.base, () => rr(c, 7, 2, 50, 96, 15), [6, 6], 2.6);
      solid(c, '#1f3347', () => rpoly(c, 4, 14, 30, 50, 30, 46, 46, 18, 46), 0, 0);
      fill(c, 'rgba(255,255,255,.35)', () => poly(c, 20, 31, 30, 31, 24, 45, 19, 45));
      solid(c, k.light, () => rr(c, 16, 46, 32, 24, 5), [4, 4], 0);
      solid(c, '#1f3347', () => rpoly(c, 4, 18, 71, 46, 71, 49, 82, 15, 82), 0, 0);
      fill(c, '#fff3b8', () => { ell(c, 16, 7, 5, 3.4); ell(c, 48, 7, 5, 3.4); });
      fill(c, '#ff5a4d', () => { rr(c, 12, 92, 11, 5, 2); rr(c, 41, 92, 11, 5, 2); });
    },
  });

  add('plane', 'Uçak', 'vehicle', [120, 70], {
    w: 80, h: 46, color: '#ffb02e', hit: [10, 14, 98, 44], frames: { idle: 3 }, bleed: 0.12,
    paint(c, k, p) {
      const j = Math.floor(p.f * 3 + 0.01);
      solid(c, k.dark, () => rpoly(c, 3, 4, 6, 20, 6, 32, 34, 10, 36), [3, 3]);
      solid(c, k.base, () => blob(c, 0, 30, 34, 18, 82, 18, 110, 28, 108, 50, 78, 60, 34, 54), [4, 8], 2.6);
      solid(c, '#9fe3ef', () => blob(c, 56, 24, 62, 6, 82, 6, 92, 24, 74, 30), [4, 3], 2);
      solid(c, k.dark, () => rpoly(c, 5, 40, 38, 74, 38, 58, 56, 24, 56), [3, 4]);
      fill(c, '#55657d', () => rr(c, 107, 32, 7, 13, 3));
      const h = [30, 12, 24][j];
      fill(c, 'rgba(60,75,95,.85)', () => ell(c, 114, 38, 3, h));
    },
  });

  return true;
});
