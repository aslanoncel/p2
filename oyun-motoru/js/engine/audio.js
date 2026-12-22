/*
 * Ses: efektler ve müzik dosyasızdır, WebAudio ile anında üretilir.
 * Tarayıcılar sesi ancak bir dokunuştan sonra açar; unlock() bunun için vardır.
 */
OM.engine('audio', function (OM) {
  'use strict';
  const { clamp } = OM.util;

  /* s: sentezleyici. tone(dalga, [başlangıç Hz, bitiş Hz], süre, ses, gecikme, {ek}); hiss(süre, [Hz, Hz], ses, gecikme) */
  const sounds = {
    ziplama: { name: 'Zıplama', play: (s) => s.tone('square', [260, 640], 0.17, 0.16) },
    altin: { name: 'Altın', play: (s) => { s.tone('square', [988], 0.07, 0.14); s.tone('square', [1319], 0.24, 0.14, 0.07); } },
    guc: { name: 'Güçlenme', play: (s) => [523, 659, 784, 1047].forEach((f, i) => s.tone('square', [f, f * 1.02], 0.12, 0.13, i * 0.07)) },
    vurus: { name: 'Vuruş', play: (s) => { s.hiss(0.14, [2400, 300], 0.34); s.tone('square', [230, 70], 0.16, 0.22); } },
    patlama: { name: 'Patlama', play: (s) => { s.hiss(0.62, [2200, 90], 0.6); s.tone('sine', [150, 34], 0.5, 0.5); } },
    lazer: { name: 'Lazer', play: (s) => s.tone('sawtooth', [1500, 190], 0.17, 0.13) },
    ates: { name: 'Ateş', play: (s) => { s.tone('square', [640, 170], 0.11, 0.13); s.hiss(0.06, [5000, 2000], 0.14); } },
    kirilma: { name: 'Kırılma', play: (s) => { s.hiss(0.09, [3200, 1400], 0.4); s.hiss(0.16, [1500, 260], 0.34, 0.05); s.tone('triangle', [310, 90], 0.12, 0.22); } },
    yay: { name: 'Yay', play: (s) => s.tone('sine', [170, 560], 0.36, 0.34, 0, { vib: [19, 60] }) },
    ezme: { name: 'Ezme', play: (s) => { s.tone('triangle', [520, 90], 0.15, 0.4); s.hiss(0.05, [900, 300], 0.2); } },
    isinlanma: { name: 'Işınlanma', play: (s) => { s.tone('sine', [240, 1500], 0.36, 0.24, 0, { vib: [28, 80] }); s.tone('triangle', [1500, 480], 0.26, 0.16, 0.2); } },
    kapi: { name: 'Kapı', play: (s) => { s.tone('triangle', [180, 240], 0.12, 0.34); s.hiss(0.2, [700, 1500], 0.15, 0.06); s.tone('square', [784], 0.12, 0.09, 0.2); } },
    su: { name: 'Su', play: (s) => { s.hiss(0.4, [900, 2600], 0.28); s.tone('sine', [420, 160], 0.2, 0.22); } },
    miyav: { name: 'Miyav', play: (s) => { s.tone('sawtooth', [520, 860], 0.15, 0.11, 0, { band: 1500 }); s.tone('sawtooth', [860, 430], 0.32, 0.12, 0.14, { band: 1200, vib: [9, 16] }); } },
    tik: { name: 'Tık', play: (s) => s.tone('square', [900, 700], 0.035, 0.1) },
    bip: { name: 'Bip', play: (s) => s.tone('sine', [880], 0.13, 0.26) },
    kazanma: { name: 'Kazanma', play: (s) => [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36], [784, 0.52], [1047, 0.62]].forEach(([f, t], i) => { s.tone('square', [f], i === 5 ? 0.55 : 0.13, 0.13, t); s.tone('triangle', [f / 2], i === 5 ? 0.55 : 0.13, 0.22, t); }) },
    kaybetme: { name: 'Kaybetme', play: (s) => [[494, 0], [440, 0.17], [392, 0.34], [294, 0.51]].forEach(([f, t], i) => { s.tone('triangle', [f, i === 3 ? f * 0.86 : f], i === 3 ? 0.62 : 0.17, 0.34, t); s.tone('square', [f / 2], 0.15, 0.06, t); }) },
  };

  /* Notalar: "D4" çalar, "-" öncekini uzatır, "." sus. Her satır bir ölçü grubu. */
  const songs = {
    anadolu: {
      name: 'Anadolu yolu', bpm: 236, bar: 9,                      // 9/8 aksak (2+2+2+3), Re Hicaz
      lead: ['square', 0.055, `D5 . Eb5 . F#5 . G5 - F#5  Eb5 . D5 . Eb5 . F#5 - -  G5 . F#5 . G5 . A5 - G5  F#5 . Eb5 . D5 - - . .
        A5 . Bb5 . A5 . G5 - F#5  G5 . F#5 . Eb5 . F#5 - -  Eb5 . F#5 . Eb5 . D5 - C5  D5 - - - . . D5 . .`],
      mid: ['triangle', 0.09, `D4 . A4 . D4 . A4 . F#4  D4 . A4 . D4 . A4 . F#4  G4 . D5 . G4 . D5 . Bb4  D4 . A4 . D4 . A4 . F#4
        D4 . A4 . D4 . A4 . F#4  C4 . G4 . C4 . G4 . Eb4  C4 . G4 . C4 . G4 . Eb4  D4 . A4 . D4 . A4 . F#4`],
      bass: ['triangle', 0.2, `D3 - . . A2 - D3 - .  D3 - . . A2 - D3 - .  G2 - . . D3 - G2 - .  D3 - . . A2 - D3 - .
        D3 - . . A2 - D3 - .  C3 - . . G2 - C3 - .  C3 - . . G2 - C3 - .  D3 - . . A2 - D3 - .`],
      kick: 'x...x.x..', snare: '..x...x.x', hat: 'x.x.x.x.x',
    },
    neseli: {
      name: 'Neşeli', bpm: 264, bar: 8,
      lead: ['square', 0.05, `E5 . G5 . C6 . G5 .  A5 . G5 . E5 - . .  D5 . F5 . A5 . F5 .  G5 - . . . . G5 A5
        E5 . G5 . C6 . D6 .  E6 . C6 . A5 - . .  F5 . A5 . G5 . B4 .  C5 - . . . . . .`],
      mid: ['triangle', 0.08, `C4 . E4 G4 . E4 G4 .  A3 . C4 E4 . C4 E4 .  D4 . F4 A4 . F4 A4 .  G3 . B3 D4 . B3 D4 .
        C4 . E4 G4 . E4 G4 .  A3 . C4 E4 . C4 E4 .  F3 . A3 C4 G3 . B3 D4  C4 . E4 G4 C4 . . .`],
      bass: ['triangle', 0.2, `C3 - . . G2 - . .  A2 - . . E2 - . .  D3 - . . A2 - . .  G2 - . . B2 - . .
        C3 - . . G2 - . .  A2 - . . E2 - . .  F2 - . . G2 - . .  C3 - . . C2 - . .`],
      kick: 'x...x...', snare: '..x...x.', hat: '.x.x.x.x',
    },
    macera: {
      name: 'Macera', bpm: 288, bar: 8,
      lead: ['square', 0.05, `A4 - - C5 - - E5 -  D5 - - C5 - - B4 -  C5 - - E5 - - A5 -  G5 - - E5 - - . .
        F5 - - E5 - - D5 -  E5 - - C5 - - A4 -  B4 - - C5 - - D5 -  A4 - - - . . . .`],
      mid: ['triangle', 0.08, `A3 C4 E4 C4 A3 C4 E4 C4  G3 B3 D4 B3 G3 B3 D4 B3  A3 C4 E4 C4 A3 C4 E4 C4  C4 E4 G4 E4 C4 E4 G4 E4
        F3 A3 C4 A3 F3 A3 C4 A3  A3 C4 E4 C4 A3 C4 E4 C4  E3 G#3 B3 G#3 E3 G#3 B3 G#3  A3 C4 E4 C4 A3 C4 E4 C4`],
      bass: ['triangle', 0.21, `A2 - . A2 . . A2 .  G2 - . G2 . . G2 .  A2 - . A2 . . A2 .  C3 - . C3 . . C3 .
        F2 - . F2 . . F2 .  A2 - . A2 . . A2 .  E2 - . E2 . . E2 .  A2 - . A2 . E2 A2 .`],
      kick: 'x..x..x.', snare: '....x...', hat: 'x.x.x.x.',
    },
    uzay: {
      name: 'Uzay', bpm: 300, bar: 16,
      lead: ['sawtooth', 0.026, `A4 - - - E5 - - - D5 - - - C5 - B4 -  C5 - - - - - G4 - - - - - . . . .  F4 - - - C5 - - - B4 - - - A4 - G4 -  E4 - - - - - - - - - . . . . . .`],
      mid: ['square', 0.03, `A3 E4 A4 C5 A4 E4 A3 E4 A4 C5 A4 E4 A3 E4 A4 C5  C4 G4 C5 E5 C5 G4 C4 G4 C5 E5 C5 G4 C4 G4 C5 E5  F3 C4 F4 A4 F4 C4 F3 C4 F4 A4 F4 C4 F3 C4 F4 A4  E3 B3 E4 G4 E4 B3 E3 B3 E4 G4 E4 B3 E3 B3 E4 G#4`],
      bass: ['sawtooth', 0.07, `A2 - - - - - . . A2 - . . A2 - . .  C3 - - - - - . . C3 - . . C3 - . .  F2 - - - - - . . F2 - . . F2 - . .  E2 - - - - - . . E2 - . . E2 - . .`],
      kick: 'x.......x.......', snare: '....x.......x...', hat: '..x...x...x...x.',
    },
    gergin: {
      name: 'Gergin', bpm: 276, bar: 8,
      lead: ['square', 0.04, `. . E5 - F5 - E5 -  . . . . D5 - E5 -  . . E5 - F5 - G5 -  F5 - E5 - . . . .  . . B5 - C6 - B5 -  . . A5 - G5 - F5 -  E5 - - - F5 - - -  E5 - - - . . . .`],
      mid: ['sawtooth', 0.024, `E3 . E3 F3 . E3 . E3  E3 . E3 F3 . E3 . D3  E3 . E3 F3 . E3 . E3  F3 . F3 G3 . F3 . E3  E3 . E3 F3 . E3 . E3  D3 . D3 E3 . D3 . D3  F3 . F3 G3 . F3 . F3  E3 . E3 F3 . E3 D3 .`],
      bass: ['triangle', 0.24, `E2 - . E2 . . E2 .  E2 - . E2 . . D2 .  E2 - . E2 . . E2 .  F2 - . F2 . . E2 .  E2 - . E2 . . E2 .  D2 - . D2 . . D2 .  F2 - . F2 . . F2 .  E2 - . E2 . E2 D2 .`],
      kick: 'x.x...x.', snare: '....x...', hat: 'xxxxxxxx',
    },
    sakin: {
      name: 'Sakin', bpm: 168, bar: 8,
      lead: ['triangle', 0.12, `E5 - - - G5 - A5 -  G5 - - - E5 - . .  D5 - - - E5 - G5 -  D5 - - - - - . .  C5 - - - D5 - E5 -  G5 - - - A5 - . .  G5 - E5 - D5 - C5 -  C5 - - - - - . .`],
      mid: ['sine', 0.11, `C4 . G4 . E4 . G4 .  C4 . G4 . E4 . G4 .  G3 . D4 . B3 . D4 .  G3 . D4 . B3 . D4 .  A3 . E4 . C4 . E4 .  F3 . C4 . A3 . C4 .  G3 . D4 . B3 . D4 .  C4 . G4 . E4 . G4 .`],
      bass: ['sine', 0.24, `C3 - - - - - . .  C3 - - - - - . .  G2 - - - - - . .  G2 - - - - - . .  A2 - - - - - . .  F2 - - - - - . .  G2 - - - - - . .  C3 - - - - - . .`],
      kick: '', snare: '', hat: '....x...',
    },
  };

  const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const freq = (note) => {
    const m = /^([A-G])(#|b)?(\d)$/.exec(note);
    if (!m) return 0;
    const n = STEPS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12;
    return 440 * Math.pow(2, (n - 9) / 12);
  };
  /** Nota metnini [adım, Hz, uzunluk] listesine çevirir. */
  const parse = (text) => {
    const out = [], tokens = text.trim().split(/\s+/);
    tokens.forEach((tok, i) => {
      if (tok === '-') { if (out.length) out[out.length - 1][2]++; }
      else if (tok !== '.') out.push([i, freq(tok), 1]);
    });
    return { notes: out, length: tokens.length };
  };

  class Audio {
    constructor() {
      this.ctx = null; this.muted = false; this.song = null; this.timer = 0;
      this.last = {}; this.buffers = {}; this.volume = 1;
    }

    /** Kullanıcı dokunuşu içinden çağrılmalı. */
    unlock() {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) {
        try { this.ctx = new AC(); } catch { return; }
        const c = this.ctx;
        this.out = c.createDynamicsCompressor(); this.out.connect(c.destination);
        this.fx = c.createGain(); this.fx.gain.value = 0.9; this.fx.connect(this.out);
        this.mu = c.createGain(); this.mu.gain.value = 0.62; this.mu.connect(this.out);
        this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        this.setMuted(this.muted);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      if (this.pending) { const [id, src] = this.pending; this.pending = null; this.music(id, src); }
    }

    setMuted(on) {
      this.muted = on;
      if (this.ctx) this.out.disconnect(), on || this.out.connect(this.ctx.destination);
    }

    tone(wave, f, dur, vol, delay = 0, o = {}) {
      const c = this.ctx, t = (o.at ?? c.currentTime) + delay, osc = c.createOscillator(), g = c.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(f[0], t);
      if (f[1]) osc.frequency.exponentialRampToValueAtTime(Math.max(f[1], 1), t + dur);
      if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg).connect(osc.frequency); l.start(t); l.stop(t + dur); }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.006);
      g.gain.setValueAtTime(vol, t + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      let tail = osc;
      if (o.band) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = o.band; b.Q.value = 1.4; tail = osc.connect(b); }
      tail.connect(g).connect(o.to || this.fx);
      osc.start(t); osc.stop(t + dur + 0.03);
    }

    hiss(dur, f, vol, delay = 0, o = {}) {
      const c = this.ctx, t = (o.at ?? c.currentTime) + delay, src = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
      src.buffer = this.noise; src.loop = true;
      b.type = o.type || 'lowpass';
      b.frequency.setValueAtTime(f[0], t); b.frequency.exponentialRampToValueAtTime(f[1] || f[0], t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      src.connect(b).connect(g).connect(o.to || this.fx);
      src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
    }

    /** id: yerleşik efekt ya da projeye eklenen sesin kimliği. */
    play(id, custom) {
      if (!this.ctx || this.muted || !id) return;
      const now = this.ctx.currentTime;
      if (now - (this.last[id] || -1) < 0.045) return;       // aynı anda on kez çalma
      this.last[id] = now;
      try {
        if (sounds[id]) sounds[id].play(this);
        else if (custom) this.sample(id, custom);
      } catch { /* ses çalınamadı diye oyun durmasın */ }
    }

    /** Eklenen ses dosyasını (data: adresi) bir kez çözüp saklar. */
    async buffer(id, src) {
      if (!this.buffers[id]) {
        const bin = atob(src.slice(src.indexOf(',') + 1)), bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        this.buffers[id] = await this.ctx.decodeAudioData(bytes.buffer);
      }
      return this.buffers[id];
    }
    async sample(id, src) {
      const s = this.ctx.createBufferSource();
      s.buffer = await this.buffer(id, src); s.connect(this.fx); s.start();
    }

    /** id: yerleşik şarkı ya da projeye eklenen ses (durmadan yinelenir). */
    music(id, custom) {
      this.stopMusic();
      if (!id || (!songs[id] && !custom)) return;
      if (!this.ctx) { this.pending = [id, custom]; return; }
      if (!songs[id]) {
        const bus = this.ctx.createGain(), me = this.song = { id, bus };
        bus.connect(this.mu);
        this.buffer(id, custom).then((buf) => {
          if (this.song !== me) return;
          const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(bus); s.start();
        }).catch(() => {});
        return;
      }
      const s = songs[id];
      if (!s.parsed) s.parsed = [s.lead, s.mid, s.bass].map(([wave, vol, text]) => ({ wave, vol, ...parse(text) }));
      const len = 60 / s.bpm, bus = this.ctx.createGain();
      bus.connect(this.mu);
      const me = { id, bus };
      this.song = me;
      let next = this.ctx.currentTime + 0.08, i = 0;
      const total = Math.max(...s.parsed.map((p) => p.length));
      const tick = () => {
        if (this.song !== me) return;
        if (next < this.ctx.currentTime - 0.5) next = this.ctx.currentTime + 0.05;   // sekme uykudan döndü
        while (next < this.ctx.currentTime + 0.22) {
          for (const tr of s.parsed) {
            const k = i % tr.length;
            for (const n of tr.notes) if (n[0] === k) this.tone(tr.wave, [n[1]], Math.max(len * n[2] * 0.94, 0.06), tr.vol, 0, { at: next, to: bus });
          }
          const b = i % s.bar;
          if (s.kick[b] === 'x') this.tone('sine', [140, 42], 0.13, 0.34, 0, { at: next, to: bus });
          if (s.snare[b] === 'x') this.hiss(0.1, [1800, 900], 0.1, 0, { at: next, to: bus, type: 'bandpass' });
          if (s.hat[b] === 'x') this.hiss(0.03, [8000, 7000], 0.04, 0, { at: next, to: bus, type: 'highpass' });
          next += len; i = (i + 1) % (total * s.bar);
        }
      };
      tick();
      this.timer = setInterval(tick, 60);
    }

    stopMusic() {
      clearInterval(this.timer); this.pending = null;
      if (this.song) {
        const g = this.song.bus.gain, t = this.ctx.currentTime;
        g.setValueAtTime(1, t); g.linearRampToValueAtTime(0, t + 0.12);
        const bus = this.song.bus; setTimeout(() => bus.disconnect(), 300);
        this.song = null;
      }
    }

    suspend() { if (this.ctx) this.ctx.suspend().catch(() => {}); }
    resume() { if (this.ctx) this.ctx.resume().catch(() => {}); }
    setVolume(v) { this.volume = clamp(v, 0, 1); if (this.ctx) this.fx.gain.value = 0.9 * this.volume; }
  }

  return { Audio, sounds, songs, parse };
});
