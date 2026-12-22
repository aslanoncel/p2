'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/core.js');
require('../js/engine/physics.js');

const { World, Body, shapes, STATIC, KINEMATIC, DYNAMIC } = globalThis.OM.physics;
const DT = 1 / 60;
const run = (w, seconds, each) => { for (let i = 0; i < seconds * 60; i++) { each && each(i); w.step(DT); } };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} beklenen ${b}±${tol}, gelen ${a}`);

const ground = (w, x, y, width, h = 40, o = {}) =>
  w.add(new Body({ x, y, type: STATIC, shape: shapes.box(width, h), friction: 0.6, ...o }));
const crate = (w, x, y, s = 40, o = {}) =>
  w.add(new Body({ x, y, type: DYNAMIC, rotates: true, shape: shapes.box(s, s), friction: 0.6, ...o }));
const hero = (w, x, y, o = {}) =>
  w.add(new Body({ x, y, type: DYNAMIC, shape: shapes.chamfer(36, 56, 7), friction: 0, actor: true, ...o }));

test('kutu zemine düşer ve titremeden durur', () => {
  const w = new World();
  ground(w, 0, 200, 600);
  const b = crate(w, 0, 0);
  run(w, 2);
  near(b.y, 160, 0.6, 'durma yüksekliği');
  const y = b.y, x = b.x;
  run(w, 3);
  near(b.y, y, 0.05, 'titreme (y)');
  near(b.x, x, 0.05, 'kayma (x)');
  near(b.a, 0, 0.01, 'dönme');
});

test('sekiz kutuluk kule ayakta kalır', () => {
  const w = new World();
  ground(w, 0, 420, 600);
  const boxes = [];
  for (let i = 0; i < 8; i++) boxes.push(crate(w, 0, 380 - i * 41));
  run(w, 6);
  boxes.forEach((b, i) => {
    near(b.x, 0, 1.5, `kutu ${i} x`);
    near(b.y, 380 - i * 40, 1.5, `kutu ${i} y`);
    near(b.a, 0, 0.03, `kutu ${i} açı`);
  });
});

test('hızlı düşen cisim ince platformu delip geçmez', () => {
  for (const speed of [600, 1500, 3000, 3900]) {
    const w = new World();
    ground(w, 0, 300, 400, 10);
    const b = crate(w, 0, 0, 24, { vy: speed });
    run(w, 1.5);
    assert.ok(b.y < 300, `${speed} px/sn: y=${b.y}`);
    near(b.y, 283, 1.5, `${speed} px/sn`);
  }
});

test('karakter bitişik zeminlerin birleşim yerinde takılmaz', () => {
  for (const speed of [4, 20, 60, 260, 600]) {
    const w = new World();
    for (let i = 0; i < 40; i++) ground(w, i * 40, 200, 40, i % 2 ? 40 : 80, { y: i % 2 ? 200 : 220 });
    const h = hero(w, 20, 150);
    run(w, 0.5);
    const x0 = h.x, y0 = h.y;
    const seconds = Math.min(1400 / speed, 4);
    let worst = 0;
    run(w, seconds, () => { h.vx = speed; worst = Math.max(worst, Math.abs(h.y - y0)); });
    near(h.x - x0, speed * seconds, speed * 0.05 + 1, `hız ${speed}`);
    assert.ok(worst < 1, `hız ${speed}: yolda zıpladı (${worst})`);
  }
});

test('kaydırılan kutu ve yuvarlanan top da birleşim yerinde takılmaz', () => {
  const w = new World();
  for (let i = 0; i < 40; i++) ground(w, i * 40, 200, 40, 40, { friction: 0 });
  const c = crate(w, 40, 160, 40, { friction: 0 });
  const t = w.add(new Body({ x: 240, y: 160, type: DYNAMIC, rotates: true, shape: shapes.circle(20), friction: 0.6 }));
  run(w, 0.3);
  c.vx = 200; t.vx = 300;
  const cx = c.x;
  run(w, 2);
  near(c.x - cx, 400, 12, 'kutu yolu');
  near(c.a, 0, 0.02, 'kutu devrilmedi');
  near(c.y, 160, 0.8, 'kutu yüksekliği');
  near(t.y, 160, 0.8, 'top yüksekliği');
  assert.ok(t.x > 600, `top ilerledi: ${t.x}`);
});

test('duvara koşan karakter durur, duvara yapışmadan düşer', () => {
  const w = new World();
  ground(w, 300, 200, 40, 1000);
  const h = hero(w, 200, 0);
  run(w, 0.8, () => { h.vx = 300; });
  near(h.x, 300 - 20 - 18, 0.8, 'duvarın önünde durdu');
  assert.equal(h.wall, 1);
  assert.ok(h.vy > 900, `serbest düşüyor: ${h.vy}`);
});

test('tek yönlü platform alttan geçirir, üstten durdurur, istenince bırakır', () => {
  const w = new World();
  ground(w, 0, 400, 600);
  ground(w, 0, 260, 200, 16, { oneWay: true });
  const h = hero(w, 0, 350);
  run(w, 0.4);
  near(h.y, 352, 0.8, 'yerde');
  h.vy = -900;
  let top = Infinity;
  run(w, 0.5, () => { top = Math.min(top, h.y); });
  assert.ok(top < 210, `platformun içinden yukarı çıktı: ${top}`);
  run(w, 1.2);
  near(h.y, 252 - 28, 0.8, 'platformun üstünde');
  assert.ok(h.ground && h.ground.oneWay);
  h.drop = 0.2;
  run(w, 1);
  near(h.y, 352, 0.8, 'aşağı bırakıldı');
});

test('tek yönlü platformun tepesine yetişemeyen zıplayış geri düşer', () => {
  const w = new World();
  ground(w, 0, 400, 600);
  ground(w, 0, 260, 200, 16, { oneWay: true });
  const h = hero(w, 0, 352);
  run(w, 0.2);
  h.vy = -590;             // ayakları platform üstünün biraz altına kadar gelir
  run(w, 1.5);
  near(h.y, 352, 0.8);
});

test('hareketli platform üstündekini taşır', () => {
  const w = new World();
  const p = w.add(new Body({ x: 0, y: 200, type: KINEMATIC, shape: shapes.box(160, 20), friction: 0.8 }));
  const c = crate(w, 0, 160, 40, { friction: 0.8 });
  run(w, 0.5);
  p.vx = 80; p.vy = -40;
  run(w, 1);
  near(p.x, 80, 0.5, 'platform');
  near(c.x, 80, 5, 'kutu yatay');
  near(c.y - p.y, -30, 1, 'kutu platformun üstünde');
});

test('eğik zemin: sürtünen kutu durur, sürtünmesiz kutu kayar, top yuvarlanır', () => {
  const make = (friction, circle) => {
    const w = new World();
    w.add(new Body({ x: 0, y: 200, a: 20 * Math.PI / 180, type: STATIC, shape: shapes.box(900, 40), friction }));
    const b = circle
      ? w.add(new Body({ x: 0, y: 150, type: DYNAMIC, rotates: true, shape: shapes.circle(20), friction }))
      : crate(w, 0, 150, 40, { friction });
    run(w, 1.5);
    return b;
  };
  const stuck = make(0.8), slide = make(0), roll = make(0.8, true);
  assert.ok(Math.abs(stuck.vx) < 3, `duran kutu: ${stuck.vx}`);
  assert.ok(slide.x > 200, `kayan kutu: ${slide.x}`);
  assert.ok(roll.x > 120 && roll.va > 3, `yuvarlanan top: ${roll.x}, ${roll.va}`);
});

test('tam esnek top yüksekliğini korur, sönük top hemen durur', () => {
  const drop = (bounce) => {
    const w = new World();
    ground(w, 0, 400, 600);
    const b = w.add(new Body({ x: 0, y: 100, type: DYNAMIC, shape: shapes.circle(20), bounce }));
    let peak = Infinity, landed = false;
    run(w, 2, () => { if (b.vy < -5) landed = true; if (landed) peak = Math.min(peak, b.y); });
    return { b, peak };
  };
  near(drop(1).peak, 100, 25, 'esnek topun tepe noktası');
  near(drop(0).b.y, 360, 0.8, 'sönük top');
});

test('algılayıcı değer ama itmez; temas başlangıcı ve bitişi bildirilir', () => {
  const w = new World();
  w.gravity = 0;
  const s = w.add(new Body({ x: 100, y: 0, type: STATIC, sensor: true, shape: shapes.circle(15) }));
  const h = hero(w, 0, 0);
  const log = [];
  run(w, 1, () => { h.vx = 200; w.events.forEach((e) => log.push(e.on)); });
  w.events.forEach((e) => log.push(e.on));
  assert.deepEqual(log, [true, false]);
  near(h.x, 200, 0.5, 'yavaşlamadan geçti');
  assert.ok(s);
});

test('yumuşak cisim (düşman) zemine basar ama oyuncunun içinden geçer', () => {
  const w = new World();
  ground(w, 0, 200, 800);
  const enemy = w.add(new Body({ x: 60, y: 150, type: DYNAMIC, soft: true, shape: shapes.box(40, 40) }));
  const h = hero(w, 0, 150);
  run(w, 0.5);
  near(enemy.y, 160, 0.8, 'düşman yerde');
  run(w, 0.5, () => { h.vx = 260; });
  assert.ok(h.x > 120, 'oyuncu engellenmedi');
  near(enemy.x, 60, 0.5, 'düşman itilmedi');
});

test('150 cisimlik sahne bir karede gerçek zamanın çok altında çözülür', () => {
  const w = new World();
  ground(w, 0, 600, 3000);
  for (let i = 0; i < 150; i++) crate(w, (i % 15) * 60 - 420, 540 - Math.floor(i / 15) * 45, 40);
  run(w, 0.5);
  const t = process.hrtime.bigint();
  run(w, 2);
  const ms = Number(process.hrtime.bigint() - t) / 1e6 / 120;
  assert.ok(ms < 8, `adım başına ${ms.toFixed(2)} ms`);
});
