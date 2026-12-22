/*
 * Kütüphane: sahneye sürüklenen hazır parçalar. Her parça, bırakıldığı anda işe yarayan
 * davranışlarla gelir; sahnenin yerçekimi varsa kahraman koşup zıplar, yoksa dört yöne yürür.
 */
OM.editor('library', function (OM) {
  'use strict';
  const { uid } = OM.util;
  const { uniqueName } = OM.project;

  const solid = { kind: 'static' }, sensor = { kind: 'sensor' }, none = { kind: 'none' };
  const heart = { max: 3, var: 'can', end: 'kaybet' };
  const item = (collect, more) => () => ({ role: 'esya', body: sensor, beh: { ...(collect ? { collect } : {}), bob: {}, ...more } });
  const hero = (flat) => ({
    role: 'oyuncu', body: { kind: 'dynamic', friction: 0, ...(flat ? { gravity: 0 } : {}) },
    beh: { [flat ? 'topdown' : 'platformer']: {}, health: heart, camera: {} },
  });
  const B = (op, a = {}, b) => ({ op, a, ...(b ? { b } : {}) });

  /* Görsel kimliği → bırakılınca alacağı rol, fizik ve davranışlar. flat: sahnede yerçekimi yok. */
  const setup = {
    cat: hero, explorer: hero, robot: hero, astronaut: hero, ninja: hero,
    ship: () => ({ role: 'oyuncu', body: { kind: 'dynamic', gravity: 0, friction: 0 }, beh: { topdown: { speed: 330 }, shoot: { type: '#laser' }, health: heart } }),
    car: () => ({ role: 'oyuncu', body: { kind: 'dynamic', gravity: 0, friction: 0.2, bounce: 0.3 }, beh: { thruster: { speed: 420, grip: 75 }, camera: {} } }),
    plane: () => ({ role: 'oyuncu', body: { kind: 'dynamic' }, beh: { flap: {}, health: { max: 1, var: 'can', end: 'kaybet' } } }),

    slime: () => ({ role: 'dusman', body: { kind: 'dynamic' }, beh: { patrol: { speed: 70 }, hazard: { stomp: true } } }),
    hedgehog: () => ({ role: 'dusman', body: { kind: 'dynamic' }, beh: { patrol: { speed: 55 }, hazard: {} } }),
    bat: () => ({ role: 'dusman', body: sensor, beh: { patrol: { speed: 110, dist: 150 }, bob: {}, hazard: { stomp: true } } }),
    ghost: () => ({ role: 'dusman', body: sensor, beh: { chase: { speed: 95, range: 380 }, bob: {}, hazard: {} } }),
    bee: () => ({ role: 'dusman', body: sensor, beh: { oscillate: { dx: 0, dy: -120, time: 3 }, hazard: { stomp: true } } }),
    ufo: () => ({ role: 'dusman', body: sensor, beh: { patrol: { speed: 120 }, health: { max: 3, safe: 0, end: 'yok' }, hazard: {} } }),
    meteor: () => ({ role: 'dusman', body: sensor, beh: { velocity: { dir: 'asagi', speed: 160 }, spin: { speed: 70 }, bounds: { mode: 'yok' }, hazard: { once: true } } }),

    coin: item({}), simit: item({ n: 5 }), tea: item({ n: 2 }), gem: item({ n: 10 }), starItem: item({ n: 5 }), apple: item({}),
    heart: item({ var: 'can', sound: 'guc' }), key: item({ var: '' }),
    nazar: item(null, { power: { kind: 'kalkan', time: 6 } }), potion: item(null, { power: { kind: 'buyu', k: 1.6, time: 8 } }), bolt: item(null, { power: { kind: 'hiz', k: 1.6, time: 6 } }),
    bomb: () => ({ role: 'dusman', body: { kind: 'dynamic' }, beh: { hazard: { once: true } } }),

    flag: () => ({ role: 'diger', body: sensor, beh: { goal: {} } }),
    checkpoint: () => ({ role: 'diger', body: sensor, beh: { checkpoint: {} } }),
    door: () => ({ role: 'diger', body: solid, beh: { lock: { key: '#key' }, goal: {} } }),
    spring: () => ({ role: 'diger', body: solid, beh: { trampoline: {} } }),
    portal: () => ({ role: 'diger', body: sensor, beh: { teleport: {} } }),
    chest: () => ({
      role: 'diger', body: solid, beh: { lock: { key: '', use: false } },
      scripts: [B('start', {}, [B('waitfor', { c: B('touching', { who: '@oyuncu' }) }), B('add', { v: 'puan', n: 25 }), B('fx', { fx: 'pirilti' }), B('sound', { s: 'guc' })])],
    }),
    sign: () => ({ role: 'diger', body: none, beh: { talk: { text: 'Merhaba! Yazımı Özellikler panelinden değiştir.' } } }),
    crate: () => ({ role: 'diger', body: { kind: 'dynamic', rotates: true, friction: 0.6 }, beh: {} }),
    barrel: () => ({ role: 'diger', body: { kind: 'dynamic', rotates: true, friction: 0.5 }, beh: {} }),
    ball: (flat) => (flat
      ? { role: 'diger', body: { kind: 'dynamic', gravity: 0, bounce: 1, friction: 0 }, beh: { ball: { wait: true }, bounds: { mode: 'sek' } } }
      : { role: 'diger', body: { kind: 'dynamic', rotates: true, bounce: 0.7 }, beh: {} }),
    football: () => ({ role: 'diger', body: { kind: 'dynamic', rotates: true, bounce: 0.6 }, beh: {} }),
    balloon: () => ({
      role: 'esya', body: sensor, beh: { velocity: { dir: 'yukari', speed: 60 }, bob: { style: 'sallan' }, bounds: { mode: 'yok' } },
      scripts: [B('click', {}, [B('add', { v: 'puan', n: 1 }), B('fx', { fx: 'patlama' }), B('sound', { s: 'kirilma' }), B('destroy', { o: '@ben' })])],
    }),
    slingshot: () => ({ role: 'diger', body: none, beh: {} }),
    laser: () => ({ role: 'mermi', body: sensor, beh: { hazard: { who: '@dusman', once: true, walls: true }, lifetime: { time: 2, fade: false } } }),
    fireball: () => ({ role: 'mermi', body: sensor, beh: { hazard: { who: '@dusman', once: true, walls: true }, lifetime: { time: 2, fade: false } } }),

    spikes: () => ({ role: 'dusman', body: solid, beh: { hazard: {} } }),
    saw: () => ({ role: 'dusman', body: sensor, beh: { spin: { speed: 300 }, hazard: {} } }),
    lava: () => ({ role: 'dusman', body: sensor, beh: { hazard: { n: 99 } } }),
    water: () => ({ role: 'diger', body: sensor, beh: { liquid: {} } }),

    wood: () => ({ role: 'zemin', body: { kind: 'static', oneWay: true }, beh: {} }),
    cloudPlat: () => ({ role: 'zemin', body: { kind: 'static', oneWay: true }, beh: {} }),
    ladder: () => ({ role: 'diger', body: sensor, beh: { ladder: {} } }),
    brick: (flat) => ({ role: 'zemin', body: solid, beh: { breakable: flat ? {} : { by: '@oyuncu', from: 'alt' } } }),
    paddle: () => ({ role: 'oyuncu', body: { kind: 'static', gravity: 0 }, beh: { follow: {} } }),
    circle: () => ({ role: 'diger', body: { kind: 'dynamic', rotates: true, bounce: 0.4 }, beh: {} }),
    triangle: () => ({ role: 'zemin', body: solid, beh: {} }),
    box: () => ({ role: 'zemin', body: solid, beh: {} }),
    hexagon: () => ({ role: 'diger', body: { kind: 'dynamic', rotates: true }, beh: {} }),
    zone: () => ({ role: 'diger', body: sensor, beh: {} }),
  };

  /* Arayüz parçaları: hud olanlar ekrana yapışır, kamerayla kaymaz. */
  const ui = {
    text: { name: 'Yazı', kind: 'text', text: 'Merhaba!', h: 48, color: '#ffffff' },
    score: { name: 'Puan yazısı', kind: 'text', text: 'Puan: {Puan}', h: 40, color: '#ffffff', align: 'left', hud: true },
    clock: { name: 'Süre', kind: 'text', text: '{süre}', h: 40, color: '#ffffff', hud: true },
    hearts: { name: 'Kalpler', kind: 'hearts', sprite: 'heart', w: 126, h: 38, color: '#ee3d4a', max: 3, var: 'can', hud: true },
    bar: { name: 'Çubuk', kind: 'bar', w: 200, h: 24, color: '#22b06a', max: 3, var: 'can', hud: true },
    button: { name: 'Düğme', kind: 'text', text: 'Başla', h: 64, plate: '#ff4f2e', hud: true, beh: { button: {} } },
  };

  const EMOJI = ['🐱', '🐶', '🐰', '🦊', '🐻', '🐼', '🐸', '🐵', '🦁', '🐯', '🐮', '🐷', '🐔', '🐧', '🐦', '🦉', '🐝', '🦋', '🐞', '🐢', '🐍', '🐙', '🐠', '🐬', '🦈', '🐳', '🦖', '🐉', '🦄', '🐎', '👾', '🤖', '👻', '💀', '👽', '🎃', '🧙', '🧛', '🧟', '🦸', '👸', '🤴', '🧑‍🚀', '🥷', '🍎', '🍌', '🍉', '🍇', '🍓', '🍒', '🍋', '🥕', '🌽', '🍕', '🍔', '🍟', '🍩', '🍪', '🎂', '🍭', '☕', '🥐', '⚽', '🏀', '🎾', '🎯', '🎲', '🎈', '🎁', '🏆', '👑', '💎', '🔑', '💣', '🧨', '⚔️', '🛡️', '🏹', '🔥', '❄️', '⚡', '🌈', '☀️', '🌙', '⭐', '☁️', '🌵', '🌲', '🌸', '🌻', '🍄', '🪨', '🚗', '🚕', '🚌', '🚒', '🚜', '🏎️', '🚂', '🚀', '🛸', '✈️', '🚁', '⛵', '🚤', '🏠', '🏰', '🕌', '⛺', '🎡'];

  const tabs = [
    ['hero', 'Kahraman', ['cat', 'explorer', 'robot', 'astronaut', 'ninja', 'ship', 'car', 'plane', 'paddle']],
    ['ground', 'Zemin', ['grass', 'stone', 'sand', 'snow', 'wood', 'cloudPlat', 'ice', 'metal', 'wall', 'ladder', 'brick', 'water']],
    ['enemy', 'Düşman', ['slime', 'hedgehog', 'bat', 'ghost', 'bee', 'ufo', 'meteor', 'spikes', 'saw', 'lava', 'bomb']],
    ['item', 'Eşya', ['coin', 'simit', 'tea', 'gem', 'starItem', 'apple', 'heart', 'key', 'nazar', 'potion', 'bolt', 'balloon']],
    ['gear', 'Düzenek', ['flag', 'checkpoint', 'door', 'spring', 'portal', 'chest', 'sign', 'crate', 'barrel', 'ball', 'football', 'slingshot', 'laser', 'fireball', 'zone']],
    ['ui', 'Arayüz', ['@text', '@score', '@hearts', '@clock', '@bar', '@button']],
    ['decor', 'Süs', ['tree', 'pine', 'palm', 'bush', 'flower', 'mushroom', 'cactus', 'rock', 'cloud', 'fence', 'chimney', 'hotair', 'house', 'lamp', 'torch', 'sun', 'moon', 'planet', 'crystal']],
    ['shape', 'Şekil', ['box', 'circle', 'triangle', 'hexagon']],
    ['emoji', 'Emoji', EMOJI.map((e) => 'emoji:' + e)],
  ];

  const nameOf = (id) => (id.startsWith('@') ? ui[id.slice(1)].name : id.startsWith('emoji:') ? id.slice(6) : OM.art.defs[id].name);

  /**
   * Kütüphane parçasından tür üretir. ctx: { project, scene }.
   * also: birlikte gelmesi gereken türler (geminin lazeri, kapının anahtarı).
   */
  const create = (id, { project, scene }) => {
    const also = [];
    const flat = scene && scene.gravity === 0;
    const base = (o) => ({ id: uid('t'), lib: id, w: 40, h: 40, color: '', role: 'diger', hud: false, body: { kind: 'none' }, behaviors: [], scripts: [], ...o, name: uniqueName([...project.types, ...also], o.name) });
    const attach = (type, beh = {}) => {
      for (const b in beh) {
        const p = { ...beh[b] };
        for (const k in p) {
          if (typeof p[k] !== 'string' || p[k][0] !== '#') continue;
          const lib = p[k].slice(1), have = project.types.find((t) => t.lib === lib) || also.find((t) => t.lib === lib);
          if (have) p[k] = have.id; else { const made = create(lib, { project: { ...project, types: [...project.types, ...also, type] }, scene }); also.push(...made.also, made.type); p[k] = made.type.id; }
        }
        type.behaviors.push({ id: b, on: true, p });
      }
      return type;
    };
    if (id.startsWith('@')) {
      const { beh, ...o } = ui[id.slice(1)], t = base(o);
      if (!o.w) t.w = Math.round(OM.look.textWidth({ ...t, rows: 1 }, t.text.replace(/\{Puan\}/, '0').replace('{süre}', '0:00')));
      return { type: attach(t, beh), also };
    }
    if (id.startsWith('emoji:')) return { type: base({ name: id.slice(6), kind: 'emoji', emoji: id.slice(6), w: 56, h: 56, body: { kind: 'sensor' } }), also };
    const d = OM.art.defs[id], make = setup[id];
    const s = make ? make(flat) : d.group === 'terrain' ? { role: 'zemin', body: solid, beh: {} } : { role: 'diger', body: none, beh: {} };
    const t = base({ name: d.name, kind: 'sprite', sprite: id, w: d.w, h: d.h, color: d.color || '', role: s.role, body: { ...s.body }, scripts: JSON.parse(JSON.stringify(s.scripts || [])) });
    if (d.friction !== undefined) t.body.friction = d.friction;
    return { type: attach(t, s.beh), also };
  };

  return { tabs, ui, create, nameOf, EMOJI };
});
