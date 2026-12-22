'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { OM, type, hero, ground, play, floor, run, hold, tap, one, count } = require('./helper.js');
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} beklenen ${b} ± ${tol}, bulunan ${a}`);
const REST = 500 - 32;                       // kedinin zeminde durduğu yükseklik (yarı boyu 32)

test('platform: koşar, durur ve istenen yüksekliğe zıplar', () => {
  const g = play([hero(), ground()], [floor(3000), ['kedi', 200, REST]], { world: { w: 3000, h: 540 } });
  run(g, 0.3);
  const c = one(g, 'kedi');
  assert.ok(c.body.ground, 'yerde');
  hold(g, 'right', 1);
  near(c.x, 200 + 260 * 0.95, 14, 'koşu yolu');
  run(g, 0.3); near(c.vx, 0, 1, 'durdu');
  const y = c.y; let top = y;
  g.input.press('space'); for (let i = 0; i < 40; i++) { g.step(); top = Math.min(top, c.y); }
  near(y - top, 140, 6, 'zıplama');
  g.input.release('space'); run(g, 0.6);
  near(c.y, y, 0.6, 'indi');
});

test('platform: tuşu erken bırakınca alçak zıplar', () => {
  const g = play([hero(), ground()], [floor(), ['kedi', 200, REST]]);
  run(g, 0.3);
  const c = one(g, 'kedi'), y = c.y; let top = y;
  g.input.press('space'); run(g, 0.05); g.input.release('space');
  for (let i = 0; i < 40; i++) { g.step(); top = Math.min(top, c.y); }
  assert.ok(y - top > 25 && y - top < 90, `kısa zıplama ${y - top}`);
});

test('platform: kenardan çıktıktan hemen sonra ve inmeden hemen önce basılan zıplama sayılır', () => {
  const g = play([hero(), ground()], [['zemin', 200, 300, { w: 400, h: 40 }], floor(2000), ['kedi', 340, 248]], { world: { w: 2000, h: 540 } });
  run(g, 0.2);
  const c = one(g, 'kedi');
  g.input.press('right');
  while (c.body.ground || c.x < 380) g.step();
  g.step(); g.step();
  tap(g, 'space'); g.step();
  assert.ok(c.vy < -300, 'kenardan sonra zıpladı');
  run(g, 0.2);
  while (c.body.maxY < 478) g.step();          // yere ~20 px kala bas
  g.input.press('space'); run(g, 0.12);
  assert.ok(c.vy < -200, 'erken basış unutulmadı');
});

test('platform: ek zıplama ve duvardan zıplama', () => {
  const g = play([hero({ platformer: { extra: 1 } }), ground()], [floor(), ['kedi', 200, REST]]);
  run(g, 0.2);
  const c = one(g, 'kedi');
  g.input.press('space'); run(g, 0.3); g.input.release('space'); g.step();
  g.input.press('space'); run(g, 0.05); assert.ok(c.vy < -450, 'ikinci zıplama'); g.input.release('space');
  run(g, 0.2); g.input.press('space'); run(g, 0.05); assert.ok(c.vy > -200, 'üçüncüsü yok'); g.input.release('space');
  const w = play([hero({ platformer: { wall: true } }), ground()], [floor(), ['zemin', 480, 300, { w: 60, h: 500 }], ['kedi', 420, REST]]);
  run(w, 0.2);
  const d = one(w, 'kedi');
  w.input.press('right'); w.input.press('space'); run(w, 0.35); w.input.release('space'); w.step();
  assert.equal(d.body.wall, 1, 'duvara yaslı');
  w.input.press('space'); run(w, 0.05);
  assert.ok(d.vy < -300 && d.vx < -100, `duvardan sıçradı vx ${d.vx} vy ${d.vy}`);
});

test('platform: yokuşta kaymadan durur, hareketli platformla taşınır', () => {
  const g = play([hero(), ground()], [['zemin', 480, 450, { w: 900, h: 60, rot: 24 }], ['kedi', 420, 300]]);
  run(g, 0.8);
  const c = one(g, 'kedi'), x = c.x;
  run(g, 1.5); near(c.x, x, 0.5, 'yokuşta sabit');
  const p = play([hero(), type('asansor', 'metal', 'zemin', 'static', { oscillate: { dx: 200, dy: -100, time: 4 } }), ground()], [floor(), ['asansor', 300, 400], ['kedi', 300, 350]]);
  run(p, 2);
  const k = one(p, 'kedi'), a = one(p, 'asansor');
  near(a.x, 500, 3, 'platform karşıda'); near(k.x - a.x, 0, 6, 'kedi üstünde'); assert.ok(k.body.ground, 'ayağı basıyor');
});

test('platform: tek yönlü tahtadan aşağı iner, merdiven tırmanır, suda yüzer', () => {
  const g = play([hero(), ground(), type('tahta', 'wood', 'zemin', { kind: 'static', oneWay: true }), type('merdiven', 'ladder', 'diger', 'sensor', { ladder: {} })],
    [floor(), ['tahta', 300, 380], ['merdiven', 600, 420, { w: 46, h: 200 }], ['kedi', 300, 320]]);
  run(g, 0.4);
  const c = one(g, 'kedi'); near(c.body.maxY, 370, 1, 'tahtanın üstünde');
  tap(g, 'down'); run(g, 0.6); near(c.body.maxY, 500, 1, 'aşağı indi');
  c.moveTo(600, REST); run(g, 0.1);
  hold(g, 'up', 1.6); near(c.body.maxY, 320, 4, 'merdivenin tepesinde'); run(g, 0.5); near(c.body.maxY, 320, 4, 'tepede bekliyor');
  hold(g, 'down', 2); near(c.body.maxY, 500, 2, 'indi');
  const w = play([hero(), type('su', 'water', 'diger', 'sensor', { liquid: {} }), ground()], [floor(), ['su', 480, 400, { w: 960, h: 260 }], ['kedi', 300, 300]]);
  run(w, 1); const s = one(w, 'kedi');
  tap(w, 'space'); w.step(); assert.ok(s.vy < -100, 'suda kulaç attı');
});

test('dört yön: çapraz hız da aynı, duvardan geçmez', () => {
  const g = play([type('ninja', 'ninja', 'oyuncu', { kind: 'dynamic', friction: 0 }, { topdown: { speed: 200 } }), ground()], [['ninja', 300, 270], ['zemin', 700, 270, { w: 60, h: 540 }]], { gravity: 0 });
  const c = one(g, 'ninja');
  g.input.press('right'); g.input.press('down'); run(g, 0.5);
  near(Math.hypot(c.vx, c.vy), 200, 1); g.input.release('down');
  run(g, 3); assert.ok(c.body.maxX <= 671, 'duvarda durdu');
});

test('gemi: gaz burnunun yönüne iter; kanat çırpma havalandırır', () => {
  const g = play([type('gemi', 'ship', 'oyuncu', { kind: 'dynamic', gravity: 0 }, { thruster: {} })], [['gemi', 480, 400]], { gravity: 0 });
  const c = one(g, 'gemi');
  hold(g, 'up', 0.6); assert.ok(c.vy < -120 && Math.abs(c.vx) < 1, 'yukarı');
  hold(g, 'right', 0.5); near(c.angle, 190 * 0.5, 4, 'döndü');
  const f = play([type('kus', 'bee', 'oyuncu', { kind: 'dynamic' }, { flap: { jump: 72 } })], [['kus', 300, 300]]);
  const b = one(f, 'kus'), y = b.y; tap(f, 'space'); let top = y; for (let i = 0; i < 30; i++) { f.step(); top = Math.min(top, b.y); }
  near(y - top, 72, 6, 'çırpma yüksekliği');
});

test('raket imleci de tuşları da izler, sahneden çıkmaz', () => {
  const g = play([type('raket', 'paddle', 'oyuncu', 'static', { follow: { axis: 'x' } })], [['raket', 480, 500]]);
  const c = one(g, 'raket');
  g.input.pointerMove(700, 100); run(g, 1); near(c.x, 700, 1); near(c.y, 500, 0.01);
  hold(g, 'left', 0.3); assert.ok(c.x < 620, 'tuşla sola');
  g.input.pointerMove(-500, 100); run(g, 2); assert.ok(c.x > 20 && c.x < 60, `kenarda durdu ${c.x}`);
});

test('devriye duvarda, uçurumda ve menzilde döner', () => {
  const slime = (p) => type('balcik', 'slime', 'dusman', 'dynamic', { patrol: { speed: 120, ...p } });
  const g = play([slime(), ground()], [['zemin', 480, 530, { w: 500, h: 60 }], ['balcik', 480, 470]]);
  let lo = 999, hi = 0; for (let i = 0; i < 60 * 12; i++) { g.step(); const c = one(g, 'balcik'); lo = Math.min(lo, c.x); hi = Math.max(hi, c.x); }
  assert.ok(lo < 290 && hi > 670, 'boydan boya gezdi'); assert.ok(one(g, 'balcik').y < 500, 'düşmedi');
  const w = play([slime(), ground()], [floor(), ['zemin', 300, 440, { w: 40, h: 120 }], ['zemin', 660, 440, { w: 40, h: 120 }], ['balcik', 480, 470]]);
  for (let i = 0; i < 60 * 8; i++) { w.step(); const c = one(w, 'balcik'); assert.ok(c.x > 330 && c.x < 630, 'duvarı aşmadı'); }
  const f = play([type('yarasa', 'bat', 'dusman', 'sensor', { patrol: { speed: 150, dist: 100 } })], [['yarasa', 480, 200]]);
  for (let i = 0; i < 60 * 6; i++) { f.step(); near(one(f, 'yarasa').x, 480, 108); }
});

test('kovalayan yaklaşır, kaçan uzaklaşır', () => {
  for (const [mode, sign] of [['kovala', -1], ['kac', 1]]) {
    const g = play([hero(), type('hayalet', 'ghost', 'dusman', 'sensor', { chase: { mode, speed: 100 } }), ground()], [floor(), ['kedi', 300, REST], ['hayalet', 500, 400]]);
    const d0 = one(g, 'hayalet').x; run(g, 0.8);
    assert.equal(Math.sign(one(g, 'hayalet').x - d0), sign, mode);
  }
});

test('seken top hızını korur, beklerken raketin üstünde durur', () => {
  const g = play([type('raket', 'paddle', 'oyuncu', 'static', { follow: {} }), type('top', 'ball', 'diger', { kind: 'dynamic', gravity: 0, bounce: 1, friction: 0 }, { ball: { speed: 400, wait: true }, bounds: { mode: 'sek' } })],
    [['raket', 480, 500], ['top', 100, 100]], { gravity: 0 });
  run(g, 0.5); const c = one(g, 'top'); near(c.x, 480, 1); assert.ok(c.y < 490 && c.y > 440, 'raketin üstünde');
  tap(g, 'space');
  for (let i = 0; i < 60 * 20; i++) { g.step(); if (c.y > 470) c.moveTo(c.x, 300); near(Math.hypot(c.vx, c.vy), 400, 1.5); assert.ok(c.x > 0 && c.x < 960); }
});

test('toplama değişkeni artırır, ses çıkarır, istenirse geri gelir', () => {
  const g = play([hero(), ground(), type('altin', 'coin', 'esya', 'sensor', { collect: { n: 5 } }), type('elma', 'apple', 'esya', 'sensor', { collect: { n: 1, back: 1 } })], [floor(), ['altin', 260, 470], ['elma', 330, 470], ['kedi', 180, REST]]);
  hold(g, 'right', 1);
  assert.equal(g.vars.puan, 6); assert.equal(count(g, 'altin'), 0); assert.ok(g.log.includes('altin'));
  assert.equal(one(g, 'elma').visible, false); run(g, 1.1); assert.equal(one(g, 'elma').visible, true);
});

test('zarar, korunma süresi, ezme ve kaybetme', () => {
  const spikes = type('diken', 'spikes', 'dusman', 'static', { hazard: {} });
  const g = play([hero({ health: { max: 2, var: 'can', safe: 1, end: 'kaybet' } }), ground(), spikes], [floor(), ['diken', 480, 486, { w: 300 }], ['kedi', 480, 400]]);
  run(g, 0.5); assert.equal(g.vars.can, 1, 'bir can gitti'); assert.ok(!g.over);
  one(g, 'kedi') && one(g, 'kedi').moveTo(480, 440); run(g, 1.5);
  assert.equal(g.vars.can, 0); run(g, 1.2); assert.ok(g.over && !g.over.win, 'kaybetti');
  const s = play([hero({ health: { max: 3, var: 'can' } }), ground(), type('balcik', 'slime', 'dusman', 'dynamic', { hazard: { stomp: true } })], [floor(), ['balcik', 300, 478], ['kedi', 300, 300]]);
  let bounced = false; for (let i = 0; i < 60; i++) { s.step(); if (one(s, 'kedi').vy < -200) bounced = true; }
  assert.equal(count(s, 'balcik'), 0, 'ezildi'); assert.ok(bounced, 'sekti'); assert.equal(s.vars.can, 3, 'zarar görmedi');
  const y = play([hero({ health: { max: 3, var: 'can' } }), ground(), type('balcik', 'slime', 'dusman', 'dynamic', { hazard: { stomp: true } })], [floor(), ['balcik', 300, 478], ['kedi', 200, REST]]);
  hold(y, 'right', 0.5); assert.equal(count(y, 'balcik'), 1, 'yandan değince ezilmez'); assert.equal(y.vars.can, 2);
});

test('çukura düşen can kaybeder ve kontrol noktasından başlar', () => {
  const g = play([hero({ health: { max: 3, var: 'can' } }), ground(), type('nokta', 'checkpoint', 'diger', 'sensor', { checkpoint: {} })], [['zemin', 250, 530, { w: 500, h: 60 }], ['nokta', 380, 467], ['kedi', 100, REST]]);
  hold(g, 'right', 1.2); assert.equal(one(g, 'nokta').state, 'on');
  hold(g, 'right', 0.8); run(g, 0.8);
  assert.equal(g.vars.can, 2); near(one(g, 'kedi').x, 380, 3, 'kontrol noktası'); near(one(g, 'kedi').body.maxY, 500, 1);
});

test('bitiş: önce hepsi toplanmalı; sonraki sahne, sonra kazanma', () => {
  const types = [hero(), ground(), type('altin', 'coin', 'esya', 'sensor', { collect: {} }), type('bayrak', 'flag', 'diger', 'sensor', { goal: { need: 'altin' } })];
  const items = (extra) => [{ type: 'zemin', x: 480, y: 530, w: 960, h: 60 }, { type: 'kedi', x: 200, y: REST }, { type: 'bayrak', x: 320, y: 456 }, ...extra];
  const g = play(types, [], { scenes: [{ id: 'a', name: 'A', items: items([{ type: 'altin', x: 500, y: 470 }]) }, { id: 'b', name: 'B', items: items([]) }] });
  hold(g, 'right', 0.5); assert.ok(one(g, 'bayrak').speech, 'eksik uyarısı'); assert.equal(g.scene.id, 'a');
  hold(g, 'right', 0.9); assert.equal(count(g, 'altin'), 0); hold(g, 'left', 1.1); run(g, 1.2);
  assert.equal(g.scene.id, 'b', 'ikinci sahne'); assert.equal(g.vars.puan, 1, 'puan taşındı');
  hold(g, 'right', 0.5); run(g, 1.3); assert.ok(g.over && g.over.win, 'kazandı');
});

test('kilitli kapı anahtarla açılır', () => {
  const g = play([hero(), ground(), type('anahtar', 'key', 'esya', 'sensor', { collect: { var: '' } }), type('kapi', 'door', 'diger', 'static', { lock: { key: 'anahtar' }, goal: { to: '@kazan' } })],
    [floor(), ['anahtar', 100, 470], ['kapi', 500, 458], ['kedi', 300, REST]]);
  hold(g, 'right', 1.2); assert.ok(one(g, 'kedi').x < 470, 'kapı kapalı'); assert.ok(one(g, 'kapi').speech);
  hold(g, 'left', 1.8); assert.equal(g.bag.anahtar, 1);
  hold(g, 'right', 1.9); assert.equal(one(g, 'kapi').state, 'open'); run(g, 1.5); assert.ok(g.over && g.over.win);
});

test('ışınlanma, trambolin, çöken platform', () => {
  const g = play([hero(), ground(), type('gecit', 'portal', 'diger', 'sensor', { teleport: {} })], [floor(), ['gecit', 300, 461], ['gecit', 800, 461], ['kedi', 200, REST]]);
  hold(g, 'right', 0.5); assert.ok(one(g, 'kedi').x > 700, 'ışınlandı'); run(g, 1); assert.ok(one(g, 'kedi').x > 700, 'geri dönmedi');
  const t = play([hero(), ground(), type('yay', 'spring', 'diger', 'static', { trampoline: { jump: 300 } })], [floor(), ['yay', 300, 481], ['kedi', 300, 380]]);
  let top = 999; for (let i = 0; i < 80; i++) { t.step(); top = Math.min(top, one(t, 'kedi').y); }
  near(top, 481 - 19 - 32 - 300, 26, 'fırlatma yüksekliği');
  const c = play([hero(), ground(), type('tas', 'stone', 'zemin', 'static', { crumble: { wait: 0.3, back: 1 } })], [floor(), ['tas', 300, 300, { w: 120, h: 30 }], ['kedi', 300, 250]]);
  run(c, 0.3); near(one(c, 'kedi').body.maxY, 285, 2); run(c, 1); near(one(c, 'kedi').body.maxY, 500, 2, 'düştü'); run(c, 1); assert.equal(one(c, 'tas').body.sensor, false, 'geri geldi');
});

test('kırılabilir: vuruş sayısı, en az hız, yalnızca alttan', () => {
  const g = play([type('top', 'ball', 'diger', { kind: 'dynamic', bounce: 0.6 }), type('kutu', 'crate', 'diger', 'static', { breakable: { by: 'top', force: 500, n: 7 } }), ground()], [floor(), ['kutu', 300, 472], ['top', 300, 420]]);
  run(g, 1.5); assert.equal(count(g, 'kutu'), 1, 'yavaş çarpma kırmaz');
  one(g, 'top').moveTo(300, 60); run(g, 1.2); assert.equal(count(g, 'kutu'), 0); assert.equal(g.vars.puan, 7);
  const h = play([hero(), type('tugla', 'brick', 'zemin', 'static', { breakable: { by: '@oyuncu', from: 'alt', hits: 2 } }), ground()], [floor(), ['tugla', 300, 370], ['kedi', 300, REST]]);
  run(h, 0.2); hold(h, 'space', 0.6); assert.equal(count(h, 'tugla'), 1); hold(h, 'space', 0.6); assert.equal(count(h, 'tugla'), 0, 'iki kafada kırıldı');
});

test('ateş: mermi düşmanı vurur, duvarda söner; üretici sınırı aşmaz', () => {
  const laser = type('lazer', 'laser', 'mermi', 'sensor', { hazard: { who: '@dusman', once: true, walls: true }, lifetime: { time: 2 } });
  const ufo = type('ufo', 'ufo', 'dusman', 'sensor', { health: { max: 2, safe: 0 } });
  const g = play([type('gemi', 'ship', 'oyuncu', { kind: 'dynamic', gravity: 0 }, { topdown: {}, shoot: { type: 'lazer', every: 0.2 } }), laser, ufo, ground()], [['gemi', 480, 480], ['ufo', 480, 200]], { gravity: 0 });
  g.input.press('space'); run(g, 0.47); assert.equal(one(g, 'ufo').hp, 1, 'iki canı vardı'); run(g, 0.4); assert.equal(count(g, 'ufo'), 0, 'vuruldu');
  const w = play([type('gemi', 'ship', 'oyuncu', { kind: 'dynamic', gravity: 0 }, { shoot: { type: 'lazer', every: 0.2 } }), laser, ground()], [['gemi', 480, 480], ['zemin', 480, 300, { w: 300, h: 40 }]], { gravity: 0 });
  w.input.press('space'); for (let i = 0; i < 120; i++) { w.step(); for (const t of w.things) if (t.type.id === 'lazer') assert.ok(t.y > 300, 'duvarı geçmedi'); }
  const u = play([type('bolge', 'zone', 'diger', 'none', { spawner: { type: 'tas', every: 0.1, max: 6 } }), type('tas', 'meteor', 'dusman', 'sensor', { velocity: { dir: 'asagi', speed: 20 } })], [['bolge', 480, 50, { w: 600, h: 20 }]], { gravity: 0 });
  run(u, 3); assert.equal(count(u, 'tas'), 6); const xs = u.things.filter((t) => t.type.id === 'tas').map((t) => t.x); assert.ok(Math.max(...xs) - Math.min(...xs) > 100, 'alana dağıldı');
});

test('sınır: karşıdan çıkma, sekme, ekrandan çıkınca yok olma', () => {
  const t = (mode, dir) => type('x', 'meteor', 'dusman', 'sensor', { velocity: { dir, speed: 400 }, bounds: { mode } });
  const a = play([t('karsi', 'sag')], [['x', 900, 200]], { gravity: 0 }); run(a, 0.6); assert.ok(one(a, 'x').x < 200, 'karşıdan çıktı');
  const b = play([t('sek', 'sag')], [['x', 900, 200]], { gravity: 0 }); run(b, 1); assert.ok(one(b, 'x').x < 800, 'sekti');
  const c = play([t('yok', 'sag')], [['x', 900, 200]], { gravity: 0 }); run(c, 1); assert.equal(count(c, 'x'), 0, 'yok oldu');
});

test('tutup sürükleme ve sapan', () => {
  const g = play([type('elma', 'apple', 'diger', 'sensor', { drag: {} })], [['elma', 200, 200]]);
  g.input.pointerDown(205, 200); run(g, 0.05); g.input.pointerMove(500, 300); run(g, 0.4); near(one(g, 'elma').x, 495, 2); near(one(g, 'elma').y, 300, 2);
  g.input.pointerUp(); run(g, 0.1); g.input.pointerMove(100, 100); run(g, 0.3); near(one(g, 'elma').x, 495, 3, 'bırakıldı');
  const s = play([type('top', 'ball', 'oyuncu', { kind: 'dynamic', rotates: true }, { sling: { power: 9, var: 'atis' } }), ground()], [floor(2000), ['top', 200, 400]], { world: { w: 2000, h: 540 }, vars: [{ id: 'atis', name: 'Atış', value: 2 }] });
  run(s, 1); near(one(s, 'top').y, 400, 0.5, 'bırakılmadan düşmez');
  s.input.pointerDown(200, 400); s.step(); s.input.pointerMove(100, 440); run(s, 0.3); s.input.pointerUp(); run(s, 0.5);
  assert.ok(one(s, 'top').x > 450, `fırladı ${one(s, 'top').x}`); assert.equal(s.vars.atis, 1);
  run(s, 8); near(one(s, 'top').x, 200, 1, 'yerine döndü');
});

test('güçler, konuşma, derinlik, kamera ve düğme', () => {
  const g = play([hero({ camera: {} }), ground(), type('iksir', 'potion', 'esya', 'sensor', { power: { kind: 'buyu', k: 2, time: 1 } }), type('tabela', 'sign', 'diger', 'none', { talk: { text: 'Selam {Puan}' } })],
    [floor(3000), ['iksir', 260, 470], ['tabela', 200, 470], ['kedi', 200, REST]], { world: { w: 3000, h: 540 } });
  run(g, 0.1); assert.equal(one(g, 'tabela').speech.text, 'Selam 0');
  hold(g, 'right', 0.4); near(one(g, 'kedi').h, 128, 0.1, 'büyüdü'); run(g, 1.2); near(one(g, 'kedi').h, 64, 0.1, 'eski boyu'); near(one(g, 'kedi').body.maxY, 500, 1.5);
  hold(g, 'right', 4); assert.ok(g.cam.x > 900, 'kamera izledi');
  const b = play([type('dugme', 'box', 'diger', 'none', { button: { to: '@kazan' } }, { hud: true })], [['dugme', 480, 300]]);
  b.input.pointerDown(100, 100); run(b, 0.1); b.input.pointerUp(); run(b, 0.3); assert.ok(!b.over);
  b.input.pointerDown(480, 300); run(b, 0.4); assert.ok(b.over && b.over.win);
});

test('her davranış, her fizik türüyle rastgele girdide çökmez', () => {
  const ids = OM.behaviors.order, keys = ['left', 'right', 'up', 'down', 'space', 'x', 'pos:a', 'pos:d'];
  for (const id of ids) {
    for (const kind of ['static', 'dynamic', 'sensor', 'none']) {
      for (const gravity of [1, 0]) {
        const t = type('deney', 'cat', 'diger', { kind });
        const d = OM.behaviors.defs[id], p = {};
        if (d.setup && kind !== 'none') d.setup(t, p);
        t.behaviors = [{ id, p: { ...p, type: 'mermi' } }];
        const g = play([t, hero(), ground(), type('mermi', 'laser', 'mermi', 'sensor', { lifetime: { time: 0.5 } })], [floor(), ['deney', 400, 300], ['deney', 500, 440], ['kedi', 300, REST], ['mermi', 420, 300]], { gravity });
        for (let i = 0; i < 150; i++) {
          if (i % 9 === 0) { const k = keys[Math.floor(OM.util.random() * keys.length)]; if (OM.util.random() > 0.4) g.input.press(k); else g.input.release(k); }
          if (i % 25 === 0) g.input.pointerDown(OM.util.rand(200, 600), OM.util.rand(200, 500));
          if (i % 25 === 12) { g.input.pointerMove(OM.util.rand(0, 960), OM.util.rand(0, 540)); g.input.pointerUp(); }
          g.step();
          for (const o of g.things) assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.angle), `${id}/${kind}: sayı bozuldu`);
        }
      }
    }
  }
});
