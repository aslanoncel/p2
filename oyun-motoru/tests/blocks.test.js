'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { OM, type, hero, ground, play, floor, run, hold, tap, one, count, B } = require('./helper.js');
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} beklenen ${b} ± ${tol}, bulunan ${a}`);
const V = (v) => B('var', { v });
/** Tek nesneli sahne; kurallar o nesneye takılır. */
const solo = (scripts, o = {}) => play([type('n', 'coin', o.role || 'diger', o.body || 'none', o.beh || {}, { scripts }), ...(o.types || [])], [['n', 200, 200], ...(o.items || [])], o);

test('başlayınca, sürekli ve her N saniyede bir', () => {
  const g = solo([
    B('start', {}, [B('set', { v: 'puan', n: 5 })]),
    B('every', { s: 0.5 }, [B('add', { v: 'puan', n: 1 })]),
    B('tick', {}, [B('move', { x: 1, y: 0 })]),
  ]);
  run(g, 2.05);
  assert.equal(g.vars.puan, 9); near(one(g, 'n').x, 200 + 123, 1.1);
});

test('bekle, tekrarla, eğer/değilse, iç içe değerler', () => {
  const g = solo([B('start', {}, [
    B('repeat', { n: 3 }, [B('add', { v: 'puan', n: B('math', { a: 2, op: '*', b: 5 }) }), B('wait', { s: 0.2 })]),
    B('ifelse', { c: B('cmp', { a: V('puan'), op: '=', b: 30 }) }, [B('add', { v: 'puan', n: 1 })], [B('set', { v: 'puan', n: -1 })]),
    B('if', { c: B('not', { a: B('cmp', { a: 1, op: '<', b: 2 }) }) }, [B('set', { v: 'puan', n: -99 })]),
  ])]);
  run(g, 0.1); assert.equal(g.vars.puan, 10); run(g, 0.2); assert.equal(g.vars.puan, 20); run(g, 0.7); assert.equal(g.vars.puan, 31);
});

test('tuş, dokunma, tıklama ve temas olayları', () => {
  const g = play([type('n', 'coin', 'diger', 'none', {}, { scripts: [B('key', { key: 'space' }, [B('add', { n: 1 })]), B('click', {}, [B('add', { n: 10 })]), B('tap', {}, [B('add', { n: 100 })])] }),
    type('m', 'apple', 'esya', 'sensor', {}, { scripts: [B('touch', { who: '@oyuncu' }, [B('add', { n: 1000 }), B('destroy', { o: '@ben' }), B('add', { n: 1000 })])] }), hero(), ground()],
  [floor(), ['n', 700, 100], ['m', 300, 470], ['kedi', 200, 468]]);
  run(g, 0.1); g.input.press('space'); run(g, 0.5); g.input.release('space'); assert.equal(g.vars.puan, 1, 'basılı tutmak tek basıştır');
  g.input.pointerDown(700, 100); run(g, 0.1); g.input.pointerUp(); run(g, 0.1); assert.equal(g.vars.puan, 111);
  g.input.pointerDown(50, 50); run(g, 0.1); g.input.pointerUp(); assert.equal(g.vars.puan, 211);
  hold(g, 'right', 0.5); assert.equal(count(g, 'm'), 0); assert.equal(g.vars.puan, 2211, '"yok et"ten sonraki iş de yapıldı');
});

test('değişken koşulu bir kez tetiklenir, "hiç kalmayınca" yalnızca bitince', () => {
  const g = solo([B('varis', { v: 'puan', op: '≥', n: 3 }, [B('add', { v: 'can', n: 1 })]), B('every', { s: 0.1 }, [B('add', { v: 'puan', n: 1 })]), B('none', { type: 'e' }, [B('win')])],
    { types: [type('e', 'apple', 'esya', 'sensor', { lifetime: { time: 1 } })], items: [['e', 500, 300]] });
  run(g, 0.9); assert.equal(g.vars.can, 4); assert.ok(!g.over); run(g, 0.3); assert.ok(g.over && g.over.win);
});

test('haber herkese ulaşır; kendine haber yollayan kural oyunu kilitlemez', () => {
  const g = play([type('a', 'coin', 'diger', 'none', {}, { scripts: [B('msg', { m: 'x' }, [B('add', { n: 1 }), B('send', { m: 'x' })])] }), type('b', 'gem', 'diger', 'none', {}, { scripts: [B('start', {}, [B('send', { m: 'x' })])] })], [['a', 100, 100], ['a', 200, 100], ['b', 300, 100]]);
  g.fuel = 0; run(g, 0.1); assert.ok(g.vars.puan >= 2);
  const t0 = Date.now(); run(g, 0.3); assert.ok(Date.now() - t0 < 4000);
});

test('oluştur, her biri için, sayı; sınırsız çoğalma tavanda durur', () => {
  const g = solo([B('start', {}, [B('repeat', { n: 5 }, [B('spawnAt', { type: 'e', x: B('rand', { a: 100, b: 800 }), y: 100 })])]), B('key', { key: 'x' }, [B('each', { type: 'e' }, [B('setprop', { o: '@oteki', p: 'y', n: 300 }), B('add', { n: B('count', { type: 'e' }) })])])],
    { types: [type('e', 'apple', 'esya', 'sensor')] });
  run(g, 0.3); assert.equal(count(g, 'e'), 5); tap(g, 'x'); run(g, 0.1);
  assert.equal(g.vars.puan, 25); assert.ok(g.things.filter((t) => t.type.id === 'e').every((t) => t.y === 300));
  const m = play([type('n', 'coin', 'diger', 'sensor', {}, { scripts: [B('start', {}, [B('spawn', { type: 'n', o: '@ben' }), B('spawn', { type: 'n', o: '@ben' })])] })], [['n', 200, 200]]);
  const t0 = Date.now(); run(m, 0.4); assert.equal(m.things.length, 800); assert.ok(Date.now() - t0 < 15000);
});

test('kay, ona doğru ilerle, hız, zıpla ve dön', () => {
  const g = solo([B('start', {}, [B('glide', { s: 0.5, x: 600, y: 300 }), B('turn', { d: 90 }), B('wait', { s: 0.2 }), B('toward', { o: '@imlec', v: 100 })])], { body: 'sensor' });
  g.input.pointerMove(600, 500);
  run(g, 0.55); near(one(g, 'n').x, 600, 1); near(one(g, 'n').y, 300, 1); near(one(g, 'n').angle, 90, 0.1); run(g, 1.2); near(one(g, 'n').y, 400, 6);
  const j = play([type('t', 'crate', 'diger', 'dynamic', {}, { scripts: [B('key', { key: 'x' }, [B('jump', { h: 120 })])] }), ground()], [floor(), ['t', 300, 472]]);
  run(j, 0.3); tap(j, 'x'); let top = 999; for (let i = 0; i < 50; i++) { j.step(); top = Math.min(top, one(j, 't').y); } near(472 - top, 120, 5);
});

test('metin içinde değişken; birleştir; nesneye özel değişken', () => {
  const g = solo([B('start', {}, [B('text', { t: 'Puan: {Puan}, {yok}' }), B('set', { v: 'ozel', n: 7 }), B('say', { t: B('join', { a: 'Canım ', b: V('can') }), s: 1 })])], { vars: [{ id: 'puan', name: 'Puan', value: 2.5 }, { id: 'can', name: 'Can', value: 3 }, { id: 'ozel', name: 'Özel', value: 1, own: true }], items: [['n', 400, 200]] });
  run(g, 0.1); const [a, b] = g.things;
  assert.equal(g.fill(a.text, a), 'Puan: 2,5, {yok}'); assert.equal(a.speech.text, 'Canım 3'); assert.equal(g.getVar('ozel', b), 7); assert.equal(g.getVar('ozel', g.stage), 0 + (g.stage.vars.ozel ?? 1));
  assert.equal(g.fill('{PUAN} {süre}', a), '2,5 0:00');
});

test('sahneye geç, baştan başlat, kalıcı değişken', () => {
  const kept = {}, store = { get: (k) => kept[k], set: (k, v) => { kept[k] = v; } };
  const n = type('n', 'coin', 'diger', 'none', {}, { scripts: [B('key', { key: 'x' }, [B('add', { n: 1 }), B('add', { v: 'rekor', n: 1 })]), B('key', { key: 'r' }, [B('scene', { s: '@bastan' })]), B('key', { key: 'n' }, [B('scene', { s: '@sonraki' })])] });
  const scenes = ['a', 'b'].map((id) => ({ id, name: id, items: [{ type: 'n', x: 100, y: 100 }] })), vars = [{ id: 'puan', name: 'Puan', value: 0 }, { id: 'rekor', name: 'Rekor', value: 0, keep: true }];
  const g = play([n], [], { scenes, vars, store });
  g.step(); tap(g, 'x'); run(g, 0.1); assert.equal(g.vars.puan, 1); tap(g, 'n'); run(g, 0.1); assert.equal(g.scene.id, 'b'); assert.equal(g.vars.puan, 1);
  tap(g, 'x'); run(g, 0.1); assert.equal(g.vars.puan, 2); tap(g, 'r'); run(g, 0.1); assert.equal(g.vars.puan, 1, 'sahneye girerkenki değer');
  assert.equal(kept.rekor, 2); const h = play([n], [], { scenes, vars, store }); assert.equal(h.vars.rekor, 2);
});

test('sahne kuralları da çalışır; kural yarıda bitirilebilir', () => {
  const g = play([ground()], [floor()], { scripts: [B('start', {}, [B('forever', {}, [B('add', { n: 1 }), B('if', { c: B('cmp', { a: V('puan'), op: '≥', b: 5 }) }, [B('stop')])])])] });
  run(g, 1); assert.equal(g.vars.puan, 5);
});

test('her blok, varsayılan değerleriyle hatasız çalışır', () => {
  const { defs, order, create } = OM.blocks;
  for (const op of order) {
    const d = defs[op], b = create(op);
    for (const k in b.a) { if (d.args[k][0] === 'type') b.a[k] = 'e'; if (d.args[k][0] === 'bool') b.a[k] = B('chance', { n: 50 }); }
    const inner = [B('move', { x: 1, y: 1 })];
    let rules;
    if (d.shape === 'hat') { b.b = inner; rules = [b]; } else if (d.shape === 'val') rules = [B('tick', {}, [B('set', { v: 'puan', n: b }), B('say', { t: b, s: 1 })])];
    else if (d.shape === 'bool') rules = [B('tick', {}, [B('if', { c: b }, inner)])];
    else { if (b.b) b.b = inner; if (b.e) b.e = inner; rules = [B('start', {}, [B('wait', { s: 0.05 }), b]), B('touch', { who: '@hepsi' }, [b]), B('key', { key: 'x' }, [b])]; }
    for (const body of ['dynamic', 'sensor', 'none']) {
      const g = play([type('n', 'coin', 'diger', body, { patrol: {}, health: {} }, { scripts: rules }), type('e', 'apple', 'dusman', 'sensor'), hero(), ground()], [floor(), ['n', 200, 440], ['e', 230, 440], ['kedi', 400, 460]], { scripts: rules });
      for (let i = 0; i < 90; i++) { if (i % 20 === 5) tap(g, 'x'); else g.step(); }
      for (const t of g.things) assert.ok(Number.isFinite(t.x + t.y + t.angle + t.vx + t.vy), op);
      if (d.shape === 'val') assert.ok(g.vars.puan !== undefined && !Number.isNaN(g.vars.puan), op);
    }
  }
});

test('bozuk ya da eksik projeler oyunu çökertmez', () => {
  const g = play([type('n', 'coin', 'diger', 'none', { yokboyle: {} }, { scripts: [B('yok'), B('start', {}, [B('olmayan'), B('spawn', { type: 'silinmis' }), B('gotoObj', { o: 'silinmis' }), B('add', { v: 'silinmis', n: 1 }), B('add', { n: 1 }), B('scene', { s: 'silinmis' })])] })], [['n', 1, 1], ['silinmis', 5, 5]]);
  run(g, 0.5); assert.equal(g.things.length, 1);
});
