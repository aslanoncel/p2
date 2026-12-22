/* Örnek oyunları botlar oynar: her biri gerçekten bitirilebiliyor mu? */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { OM } = require('./helper.js');
for (const f of ['project', 'library', 'templates']) require(`../js/editor/${f}.js`);

const start = (id, seed = 3) => {
  OM.util.seed(seed);
  const p = OM.templates.list.find((t) => t.id === id).make();
  return new OM.game.Game(OM.project.normalize(JSON.parse(JSON.stringify(p))), { strict: true });
};
const lib = (g, id) => g.things.filter((t) => t.type.lib === id && !t.gone);
const keys = (g) => { const on = new Set(); return (id, want) => { if (want && !on.has(id)) { on.add(id); g.input.press(id); } else if (!want && on.delete(id)) g.input.release(id); }; };
const hero = (g) => g.things.find((t) => t.role === 'oyuncu' && !t.gone);

test('her örnek doğrulamadan geçer ve kimlikleri tutarlıdır', () => {
  for (const t of OM.templates.list) {
    const p = t.make(), types = new Set(p.types.map((x) => x.id));
    assert.deepEqual(JSON.parse(JSON.stringify(OM.project.normalize(p))), JSON.parse(JSON.stringify(p)), t.id);
    for (const s of p.scenes) for (const i of s.items) assert.ok(types.has(i.type));
    const names = p.types.map((x) => x.name.toLocaleLowerCase('tr')); assert.equal(new Set(names).size, names.length, `${t.id}: ad tekrarı`);
    for (const x of p.types) for (const b of x.behaviors) for (const [key, , slot] of OM.behaviors.defs[b.id].params) if (slot === 'type' && b.p[key]) assert.ok(types.has(b.p[key]), `${t.id}/${x.name}/${b.id}`);
  }
});

/** Sağa koşan bot: boşluk, engel ve düşman görünce zıplar; geniş boşlukta platformu bekler. */
const runner = (g) => {
  const key = keys(g);
  let hold = 0;
  return (tx) => {
    const c = hero(g), W = g.world;
    if (!c || c.dead || c.frozen) { key('right', false); key('left', false); key('space', false); return; }
    const b = c.body, dir = Math.sign(tx - c.x) || 1, feet = b.maxY, floorAt = (dx) => W.dropDistance(c.x + dir * dx, feet - 20, 400, b);
    const lift = g.things.find((t) => t.has('oscillate') && t.role === 'zemin' && Math.abs(t.x - c.x) < 460);
    const riding = lift && b.ground === lift.body;
    let go = true, jump = false;
    const solidAhead = W.solidAt(c.x + dir * (c.halfW + 14), feet - 14, b);
    const foe = g.things.find((t) => t.has('hazard') && !t.gone && (t.x - c.x) * dir > -20 && (t.x - c.x) * dir < t.halfW + 105 && Math.abs(t.body.maxY - feet) < 60);
    if (b.ground) {
      if (foe || solidAhead) jump = true;
      if (floorAt(40) === Infinity && !riding) {
        let near = false; for (let d = 60; d <= 185; d += 12) if (floorAt(d) < 60) near = true;
        if (near) jump = floorAt(16) === Infinity || floorAt(28) === Infinity; else if (lift) go = false; else jump = floorAt(16) === Infinity;
      }
      if (riding) { let far = false; for (let d = lift.halfW * 0.6; d <= lift.halfW + 130; d += 14) if (W.solidAt(c.x + dir * d, feet + 30, lift.body)) far = true; go = far; jump = far && Math.abs(c.x + dir * 20 - (lift.x + dir * lift.halfW)) < 26; }
    }
    if (jump && hold <= 0) hold = 26;
    hold--;
    key('space', hold > 0); key('right', go && dir > 0); key('left', go && dir < 0);
  };
};

test('Kapadokya Koşusu iki bölümüyle baştan sona bitirilebiliyor', () => {
  const g = start('platform');
  let bot = runner(g), t = 0;
  const first = g.scene.id;
  while (g.scene.id === first && t < 60 * 90 && !g.over) { bot(3470); g.step(); t++; }
  assert.ok(!g.over, `ilk bölümde öldü: x ${hero(g) && hero(g).x}`);
  assert.notEqual(g.scene.id, first, `ilk bölüm bitmedi: x ${hero(g) && hero(g).x}`);
  assert.ok(g.vars.puan > 5);

  const key = keys(g); bot = runner(g);
  const until = (sec, done, act) => { for (let i = 0; i < sec * 60; i++) { if (done()) return true; act(); g.step(); if (g.over) return done(); } return done(); };
  const c = () => hero(g);
  const release = () => { for (const k of ['left', 'right', 'space', 'up']) g.input.release(k); bot = runner(g); };
  assert.ok(until(25, () => c() && Math.abs(c().x - 1012) < 8, () => bot(1012)), `merdivene varamadı x ${c() && c().x}`);
  release(); g.step();
  assert.ok(until(5, () => c().body.maxY < 380, () => key('up', true)), `tırmanamadı y ${c().body.maxY}`); key('up', false);
  assert.ok(until(20, () => lib(g, 'key').length === 0, () => bot(1500)), `anahtarı alamadı x ${c() && c().x}`);
  assert.ok(until(60, () => g.over, () => bot(2420)), `kapıya varamadı x ${c() && c().x}`);
  assert.equal(g.over.win, true);
});

test('Yıldız Avcısı: nişan alan bot puan toplar, UFO da çıkar', () => {
  const g = start('space'), key = keys(g); let ufo = false;
  for (let i = 0; i < 60 * 40 && !g.over; i++) {
    const c = hero(g), foes = g.things.filter((t) => t.role === 'dusman' && t.y > 0 && t.y < 420);
    ufo = ufo || lib(g, 'ufo').length > 0;
    key('space', true);
    if (c && foes.length) { const danger = foes.find((t) => Math.abs(t.x - c.x) < 60 && t.y > 280), aim = foes.sort((a, b) => b.y - a.y)[0]; const dx = danger ? (danger.x > c.x ? -1 : 1) : aim.x - c.x; key('right', dx > 8 || (danger && dx > 0)); key('left', dx < -8 || (danger && dx < 0)); }
    g.step();
  }
  assert.ok(g.vars.puan >= 100, `puan ${g.vars.puan}`); assert.equal(g.vars.rekor, g.vars.puan); assert.ok(ufo, 'UFO çıkmadı');
});

test('Tuğla Kır: duvar temizlenince kazanılır, top kaçınca can gider', () => {
  const g = start('bricks');
  const seen = lib(g, 'brick').length; assert.equal(seen, 50);
  for (let i = 0; i < 60 * 240 && !g.over; i++) {
    const b = lib(g, 'ball')[0], pad = hero(g);
    if (b && pad) g.input.pointerMove(b.x + Math.sin(i * 0.013) * 44, 400);
    if (i % 50 === 0) { g.input.press('space'); g.input.release('space'); }
    g.step();
  }
  assert.ok(g.over && g.over.win, `kalan tuğla ${lib(g, 'brick').length}`); assert.ok(g.vars.puan >= 460);
  const h = start('bricks');
  for (let i = 0; i < 60 * 40 && !h.over; i++) { h.input.pointerMove(60, 400); if (i % 30 === 0) { h.input.press('space'); h.input.release('space'); } h.step(); assert.ok(lib(h, 'ball').length <= 1, 'tek top olmalı'); }
  assert.ok(h.over && !h.over.win && h.vars.can === 0, 'kaybedilmeli');
});

test('Hayaletli Köşk: yol bulan bot elmasları, anahtarı ve bayrağı bulur', () => {
  const g = start('maze'), key = keys(g), U = 60, W = g.scene.world.w / U, H = g.scene.world.h / U;
  const open = (x, y) => { const s = g.world.solidAt((x + 0.5) * U, (y + 0.5) * U, hero(g).body); return !s; };
  const scary = (x, y) => lib(g, 'ghost').some((h) => Math.hypot(h.x - (x + 0.5) * U, h.y - (y + 0.5) * U) < 120);
  const path = (from, to, brave) => {
    const prev = new Map([[from.join(), null]]), q = [from];
    while (q.length) { const [x, y] = q.shift(); if (x === to[0] && y === to[1]) { const out = []; let k = [x, y].join(); while (k) { out.unshift(k.split(',').map(Number)); k = prev.get(k); } return out; } for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [x + dx, y + dy], k = n.join(); if (n[0] >= 0 && n[1] >= 0 && n[0] < W && n[1] < H && !prev.has(k) && (brave || !scary(...n)) && (open(...n) || (n[0] === to[0] && n[1] === to[1]))) { prev.set(k, [x, y].join()); q.push(n); } } }
    return null;
  };
  let t = 0;
  while (!g.over && t < 60 * 150) {
    const c = hero(g); if (!c) break;
    const cell = [Math.floor(c.x / U), Math.floor(c.y / U)];
    const goals = [...lib(g, 'key'), ...lib(g, 'gem'), ...lib(g, 'door').filter((d) => d.solid && !lib(g, 'key').length), ...(lib(g, 'gem').length ? [] : lib(g, 'flag'))];
    let best = null;
    for (const brave of [false, true]) if (!best) for (const o of goals) { const p = path(cell, [Math.floor(o.x / U), Math.floor((o.y + (o.type.lib === 'flag' ? 12 : 0)) / U)], brave); if (p && (!best || p.length < best.length)) best = p; }
    assert.ok(best, 'gidilecek yer yok');
    const next = best[Math.min(1, best.length - 1)], tx = (next[0] + 0.5) * U, ty = (next[1] + 0.5) * U;
    const slack = 7; key('right', tx - c.x > slack); key('left', c.x - tx > slack); key('down', ty - c.y > slack); key('up', c.y - ty > slack);
    g.step(); t++;
  }
  assert.ok(g.over && g.over.win, `bitmedi: ${(t / 60).toFixed(0)} sn, can ${g.vars.can}, elmas ${lib(g, 'gem').length}`);
});

test('Balon Turu: geçitlerden geçilebiliyor, dokunmayınca kaybediliyor', () => {
  const g = start('balloon', 11);
  for (let i = 0; i < 60 * 45 && !g.over; i++) {
    const c = hero(g), next = lib(g, 'chimney').filter((s) => s.x > c.x - 95).sort((a, b) => a.x - b.x)[0], aim = next && next.x - c.x < 430 ? next.y - 250 : 250;
    if (c.y > aim + 12 && c.vy > -20) { g.input.press('space'); g.input.release('space'); }
    g.step();
  }
  assert.ok(g.vars.puan >= 15, `puan ${g.vars.puan}`);
  const h = start('balloon'); for (let i = 0; i < 60 * 6; i++) h.step(); assert.ok(h.over && !h.over.win);
});

test('Sapan Ustası: kaleler kendiliğinden yıkılmaz, gelişigüzel atışlarla bile kazanılabilir', () => {
  const N = 12;
  for (const sc of [0, 1]) {
    let wins = 0;
    for (let seed = 1; seed <= N; seed++) {
      const g = start('sling', seed), id = g.project.scenes[sc].id; g.load(id);
      const all = lib(g, 'slime').length, over = () => !!g.over || g.scene.id !== id;
      const wait = (sec, until = () => false) => { for (let i = 0; i < sec * 60 && !over() && !until(); i++) g.step(); };
      wait(1); assert.equal(lib(g, 'slime').length, all, 'dokunulmadan yıkılmamalı');
      for (let shot = 0; shot < 5 && !over(); shot++) {
        wait(9, () => { const b = hero(g); return b && b.get('sling').s.mode === 'wait'; });
        if (over()) break;
        const b = hero(g), a = OM.util.rand(3, 48) * OM.util.DEG;
        g.input.pointerDown(b.x, b.y); g.step(); g.input.pointerMove(b.x - Math.cos(a) * 125, b.y + Math.sin(a) * 125); wait(0.2); g.input.pointerUp(); wait(3);
      }
      wait(4); if (over() && !(g.over && !g.over.win)) wins++;
    }
    assert.ok(wins >= 3 && wins < N, `${sc + 1}. kale: ${N} denemede ${wins} galibiyet`);
  }
});
