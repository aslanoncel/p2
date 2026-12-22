/*
 * Girdi: klavye, dokunmatik düğmeler, oyun kolu ve imleç tek yerde toplanır.
 * Tarayıcı olayları kuyruğa girer; begin() her fizik adımında kuyruğu işler. Böylece
 * iki adım arasında basılıp bırakılan bir tuş bile kaçmaz, bir basış da iki kez sayılmaz.
 */
OM.engine('input', function (OM) {
  'use strict';

  const keys = [
    ['space', 'Boşluk'], ['left', 'Sol ok'], ['right', 'Sağ ok'], ['up', 'Yukarı ok'], ['down', 'Aşağı ok'],
    ['enter', 'Enter'], ['shift', 'Shift'], ['any', 'Herhangi bir tuş'],
    ...'abcdefghijklmnopqrstuvwxyz0123456789'.split('').map((k) => [k, k.toUpperCase()]),
  ];
  const names = Object.fromEntries(keys);
  names.i = 'İ';
  const special = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', ' ': 'space', Spacebar: 'space', Enter: 'enter', Shift: 'shift' };

  /**
   * Bir klavye olayının tuş kimlikleri. Harf, klavyede yazan harftir; "pos:" kimliği ise tuşun
   * yeridir, WASD Türkçe F klavyede de aynı yerde kalsın diye.
   */
  const idsOf = (e) => {
    const out = [];
    if (special[e.key]) out.push(special[e.key]);
    else if (/^[a-z0-9]$/i.test(e.key)) out.push(e.key.toLowerCase());
    else if (/^Key[A-Z]$/.test(e.code)) out.push(e.code[3].toLowerCase());
    if (/^Key[WASD]$/.test(e.code)) out.push('pos:' + e.code[3].toLowerCase());
    return out;
  };

  /* Yön kümeleri: davranışlar "Tuşlar" ayarıyla birini seçer; iki kişilik oyun böyle kurulur. */
  const schemes = {
    hepsi: { left: ['left', 'pos:a'], right: ['right', 'pos:d'], up: ['up', 'pos:w'], down: ['down', 'pos:s'], jump: ['space', 'up', 'pos:w'] },
    oklar: { left: ['left'], right: ['right'], up: ['up'], down: ['down'], jump: ['up', 'space'] },
    wasd: { left: ['pos:a'], right: ['pos:d'], up: ['pos:w'], down: ['pos:s'], jump: ['pos:w'] },
  };

  class Input {
    constructor() {
      this.held = new Set(); this.pressed = new Set(); this.released = new Set();
      this.queue = [];
      this.pointer = { x: 0, y: 0, sx: 0, sy: 0, down: false, pressed: false, released: false, used: false, stamp: 0 };
      this.stamp = 0;               // en son hangi aygıt kullanıldı: raket imleci mi tuşları mı izlesin?
      this.keyStamp = 0;
    }

    press(id) { this.queue.push([id, true]); }
    release(id) { this.queue.push([id, false]); }
    /** Pencere odağı kaybolunca tuşlar basılı kalmasın. */
    releaseAll() {
      for (const id of this.held) this.queue.push([id, false]);
      if (this.pointer.down) this.queue.push(['#up']);
    }
    pointerMove(sx, sy) { this.queue.push(['#move', sx, sy]); }
    pointerDown(sx, sy) { this.queue.push(['#down', sx, sy]); }
    pointerUp() { this.queue.push(['#up']); }

    begin() {
      const p = this.pointer;
      this.pressed.clear(); this.released.clear();
      p.pressed = p.released = false;
      const later = [];
      for (const ev of this.queue) {
        const [id, a, b] = ev;
        if (id === '#move' || id === '#down') { p.sx = a; p.sy = b; p.used = true; p.stamp = ++this.stamp; }
        if (id === '#move') continue;
        if (id === '#down') { p.down = p.pressed = true; continue; }
        if (id === '#up') {
          if (p.pressed) { later.push(ev); continue; }        // aynı adımda basılıp bırakıldı: bırakışı sonraki adıma sakla
          if (p.down) { p.down = false; p.released = true; }
          continue;
        }
        if (a) {
          if (!this.held.has(id)) { this.pressed.add(id); this.pressed.add('any'); }
          this.held.add(id); this.keyStamp = ++this.stamp;
        } else if (this.pressed.has(id)) later.push(ev);
        else if (this.held.delete(id)) { this.released.add(id); this.released.add('any'); }
      }
      this.queue = later;
    }

    /** ids: tek kimlik ya da kimlik listesi. */
    isDown(ids) { return this.some(this.held, ids); }
    wasPressed(ids) { return this.some(this.pressed, ids); }
    wasReleased(ids) { return this.some(this.released, ids); }
    some(set, ids) {
      if (ids === 'any') return set === this.held ? set.size > 0 : set.has('any');
      if (typeof ids === 'string') return set.has(ids);
      for (const id of ids) if (set.has(id)) return true;
      return false;
    }
  }

  return { Input, keys, names, idsOf, schemes };
});
