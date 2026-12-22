/* Testlerin ortak yardımcıları: motoru Node'a yükler, küçük projeler kurar. */
'use strict';
const path = require('node:path');

const ENGINE = ['physics', 'art', 'sprites-chars', 'sprites-world', 'backgrounds', 'particles', 'audio', 'fonts', 'input', 'look', 'behaviors', 'blocks', 'game'];
require(path.join(__dirname, '../js/core.js'));
for (const f of ENGINE) require(path.join(__dirname, '../js/engine', f + '.js'));
const OM = globalThis.OM;

/** Yerleşik görselden tür kurar. beh: { davranış: ayarlar } */
const type = (id, sprite, role, body, beh = {}, extra = {}) => {
  const d = OM.art.defs[sprite];
  return {
    id, name: extra.name || id, kind: 'sprite', sprite, w: d.w, h: d.h, role,
    body: typeof body === 'string' ? { kind: body } : body,
    behaviors: Object.entries(beh).map(([b, p]) => ({ id: b, p })), scripts: [], ...extra,
  };
};
const hero = (beh = {}, extra) => type('kedi', 'cat', 'oyuncu', { kind: 'dynamic', friction: 0 }, { platformer: {}, ...beh }, extra);
const ground = (extra) => type('zemin', 'grass', 'zemin', 'static', {}, extra);

/** things: [tür, x, y, ek]… Zemin y=500'de başlar. */
const play = (types, items, o = {}) => {
  OM.util.seed(o.seed ?? 7);
  const scenes = o.scenes || [{ id: 's1', name: 'Bir', world: o.world || { w: 960, h: 540 }, gravity: o.gravity ?? 1, scripts: o.scripts || [], items: items.map(([t, x, y, e]) => ({ type: t, x, y, ...e })) }];
  const g = new OM.game.Game({ types, scenes, vars: o.vars || [{ id: 'puan', name: 'Puan', value: 0 }, { id: 'can', name: 'Can', value: 3 }], screen: { w: 960, h: 540 } }, { strict: true, store: o.store });
  g.log = [];
  g.audio = { play: (id) => g.log.push(id), music() {} };
  return g;
};
const floor = (w = 960) => ['zemin', w / 2, 530, { w, h: 60 }];
const run = (g, sec) => { for (let i = Math.round(sec * 60); i > 0; i--) g.step(); };
const hold = (g, key, sec) => { g.input.press(key); run(g, sec); g.input.release(key); g.step(); };
const tap = (g, key) => { g.input.press(key); g.step(); g.input.release(key); };
const one = (g, id) => g.things.find((t) => t.type.id === id);
const count = (g, id) => g.things.filter((t) => t.type.id === id).length;
/** Blok kısaltması: B('wait', { s: 1 }, [iç], [değilse]) */
const B = (op, a = {}, b, e) => ({ op, a, ...(b ? { b } : {}), ...(e ? { e } : {}) });

module.exports = { OM, type, hero, ground, play, floor, run, hold, tap, one, count, B, ENGINE };
