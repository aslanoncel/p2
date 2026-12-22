/* Parçacık efektleri: patlama, pırıltı, toz, konfeti... Dünya koordinatlarında yaşarlar. */
OM.engine('particles', function (OM) {
  'use strict';
  const { rand, pick, TAU, shade } = OM.util;
  const { star, fill } = OM.art.brush;

  const CONFETTI = ['#e2412f', '#ffc62e', '#22b06a', '#2f7de1', '#ff7aa8', '#8a5cf0'];
  /* Her tür, tek parçacık üreten işlevlerin listesidir: [adet, işlev(renk)]. */
  const kinds = {
    patlama: { name: 'Patlama', make: [
      [1, () => ({ shape: 'ring', size: 12, grow: 420, life: 0.32, color: '#ffffff' })],
      [10, () => ({ shape: 'puff', a: rand(0, TAU), v: rand(40, 190), drag: 3.4, size: rand(12, 26), grow: 26, life: rand(0.3, 0.62), color: pick(['#ff8a2b', '#ffd23f', '#e2412f', '#5b6a7f']) })],
      [14, () => ({ shape: 'square', a: rand(0, TAU), v: rand(170, 430), g: 620, drag: 1.2, size: rand(3, 7), life: rand(0.35, 0.8), vr: rand(-12, 12), color: pick(['#ffd23f', '#ff8a2b', '#33405a']) })],
    ] },
    pirilti: { name: 'Pırıltı', make: [
      [9, (c) => ({ shape: 'star', a: rand(0, TAU), v: rand(50, 170), drag: 2.4, size: rand(5, 11), life: rand(0.35, 0.7), vr: rand(-6, 6), color: c || pick(['#ffd23f', '#fff3b8', '#ffffff']) })],
      [1, (c) => ({ shape: 'ring', size: 6, grow: 150, life: 0.3, color: c || '#fff3b8' })],
    ] },
    toz: { name: 'Toz', make: [[7, (c) => ({ shape: 'puff', x: rand(-14, 14), vx: rand(-90, 90), vy: rand(-46, -6), drag: 4, size: rand(5, 10), grow: 14, life: rand(0.22, 0.45), alpha: 0.75, color: c || '#f3ead9' })]] },
    konfeti: { name: 'Konfeti', make: [[46, () => ({ shape: 'square', a: rand(-2.6, -0.54), v: rand(240, 620), g: 640, drag: 1.5, size: rand(5, 10), life: rand(1, 2.1), vr: rand(-14, 14), color: pick(CONFETTI) })]] },
    duman: { name: 'Duman', make: [[8, (c) => ({ shape: 'puff', x: rand(-10, 10), vx: rand(-26, 26), vy: rand(-96, -34), drag: 1, size: rand(10, 18), grow: 24, life: rand(0.6, 1.2), alpha: 0.6, color: c || '#8b97a9' })]] },
    kalp: { name: 'Kalpler', make: [[7, (c) => ({ shape: 'heart', x: rand(-18, 18), vx: rand(-46, 46), vy: rand(-170, -70), drag: 1.2, size: rand(8, 15), life: rand(0.7, 1.2), color: c || '#ee3d4a' })]] },
    kivilcim: { name: 'Kıvılcım', make: [[9, (c) => ({ shape: 'dot', a: rand(0, TAU), v: rand(120, 330), drag: 3, size: rand(2, 4), life: rand(0.16, 0.36), color: c || pick(['#ffd23f', '#ffffff', '#ff8a2b']) })]] },
    parca: { name: 'Kırıntı', make: [[12, (c) => ({ shape: 'square', x: rand(-20, 20), y: rand(-10, 10), a: rand(0, TAU), v: rand(60, 260), g: 900, size: rand(5, 12), life: rand(0.4, 0.8), vr: rand(-12, 12), color: shade(c || '#c98b4a', rand(-0.25, 0.2)) })]] },
    su: { name: 'Su sıçraması', make: [[16, (c) => ({ shape: 'dot', x: rand(-16, 16), a: rand(-2.4, -0.7), v: rand(140, 400), g: 1000, size: rand(3, 6), life: rand(0.4, 0.75), color: c || pick(['#8fd4f5', '#2b9be0', '#ffffff']) })]] },
  };

  const heart = (c, r) => { c.moveTo(0, r * 0.9); c.bezierCurveTo(-r * 1.4, 0, -r * 0.8, -r, 0, -r * 0.4); c.bezierCurveTo(r * 0.8, -r, r * 1.4, 0, 0, r * 0.9); c.closePath(); };

  class Particles {
    constructor() { this.list = []; }

    emit(kind, x, y, color, scale = 1) {
      const k = kinds[kind];
      if (!k) return;
      for (const [n, make] of k.make) {
        for (let i = 0; i < n && this.list.length < 700; i++) {
          const p = make(color);
          if (p.a !== undefined) { p.vx = Math.cos(p.a) * p.v; p.vy = Math.sin(p.a) * p.v; }
          this.list.push({
            shape: p.shape, x: x + (p.x || 0) * scale, y: y + (p.y || 0) * scale,
            vx: (p.vx || 0) * scale, vy: (p.vy || 0) * scale, g: p.g || 0, drag: p.drag || 0,
            size: p.size * scale, grow: (p.grow || 0) * scale, life: p.life, t: 0,
            r: rand(0, TAU), vr: p.vr || 0, color: p.color, alpha: p.alpha || 1,
          });
        }
      }
    }

    step(dt) {
      const list = this.list;
      let n = 0;
      for (const p of list) {
        p.t += dt;
        if (p.t >= p.life) continue;
        const f = 1 / (1 + p.drag * dt);
        p.vx *= f; p.vy = p.vy * f + p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.size += p.grow * dt;
        list[n++] = p;
      }
      list.length = n;
    }

    draw(c) {
      for (const p of this.list) {
        const u = 1 - p.t / p.life;
        c.globalAlpha = Math.min(1, u * 1.6) * p.alpha;
        if (p.shape === 'dot' || p.shape === 'puff') { fill(c, p.color, () => c.arc(p.x, p.y, Math.max(p.size * (p.shape === 'puff' ? 1 : u), 0.2), 0, TAU)); continue; }
        if (p.shape === 'ring') { c.beginPath(); c.arc(p.x, p.y, p.size, 0, TAU); c.strokeStyle = p.color; c.lineWidth = 7 * u; c.stroke(); continue; }
        c.save(); c.translate(p.x, p.y);
        if (p.shape === 'heart') fill(c, p.color, () => heart(c, p.size * (0.5 + u * 0.5)));
        else {
          c.rotate(p.r);
          if (p.shape === 'star') fill(c, p.color, () => star(c, 0, 0, p.size * u, p.size * u * 0.36, 4));
          else { const s = p.size; fill(c, p.color, () => c.rect(-s / 2, -s / 3, s, s * 0.66)); }
        }
        c.restore();
      }
      c.globalAlpha = 1;
    }
  }

  return { Particles, kinds };
});
