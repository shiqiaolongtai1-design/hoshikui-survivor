'use strict';
/* 音はすべてその場で合成する（音声ファイルなし = オフラインでも鳴る） */
const Snd = {
  ac: null, on: true, last: {}, step: 0, next: 0, boss: false,
  init() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ac = new AC();
    this.out = this.ac.createGain(); this.out.gain.value = this.on ? .5 : 0; this.out.connect(this.ac.destination);
    this.next = this.ac.currentTime + .1;
    setInterval(() => this.music(), 60);
  },
  set(on) { this.on = on; if (this.out) this.out.gain.value = on ? .5 : 0; },
  tone(f, f2, len, type, vol, at) {
    const ac = this.ac; if (!ac || !this.on) return;
    const t = at || ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2 !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + len + .02);
  },
  play(id) {
    if (!this.ac || !this.on) return;
    const now = this.ac.currentTime, gap = { kill: .06, shot: .09, gem: .05, cut: .07, hurt: .2 }[id] || 0;
    if (now - (this.last[id] || -9) < gap) return;
    this.last[id] = now;
    const T = (...a) => this.tone(...a);
    switch (id) {
      case 'shot': T(720, 260, .07, 'square', .035); break;
      case 'kill': T(260, 70, .11, 'square', .06); break;
      case 'gem': T(980, 1500, .06, 'triangle', .07); break;
      case 'cut': T(1900, 900, .06, 'triangle', .07); break;
      case 'hurt': T(190, 50, .25, 'sawtooth', .2); break;
      case 'boom': T(130, 28, .45, 'sawtooth', .22); break;
      case 'ui': T(520, 780, .07, 'square', .08); break;
      case 'item': [523, 659, 784, 1047].forEach((f, i) => T(f, f, .16, 'square', .1, now + i * .07)); break;
      case 'warn': [0, .28, .56].forEach(d => T(330, 220, .22, 'sawtooth', .16, now + d)); break;
      case 'win': [392, 523, 659, 784, 1047, 1319].forEach((f, i) => T(f, f, .28, 'square', .12, now + i * .1)); break;
      case 'spin': T(200, 1400, .9, 'sawtooth', .07); break;
      case 'rare': [784, 988, 1175, 1568, 1976].forEach((f, i) => T(f, f, .3, 'triangle', .18, now + i * .06)); break;
    }
  },
  music() {
    const ac = this.ac; if (!ac) return;
    if (this.next < ac.currentTime - .5) this.next = ac.currentTime + .05;
    const spb = this.boss ? .115 : .14;
    const roots = this.boss ? [82, 82, 98, 73] : [110, 87, 131, 98];
    const arp = [1, 1.5, 2, 2.4, 2, 1.5, 3, 2];
    while (this.next < ac.currentTime + .2) {
      if (this.on && typeof G !== 'undefined' && G.mode === 'play') {
        const s = this.step, r = roots[(s >> 4) & 3];
        if (s % 2 === 0) this.tone(r, r, spb * 1.6, 'triangle', .17, this.next);
        this.tone(r * 2 * arp[s & 7], r * 2 * arp[s & 7], spb * .9, 'square', .022, this.next);
        if (s % 4 === 0) this.tone(150, 38, .1, 'sine', .3, this.next);
      }
      this.step++; this.next += spb;
    }
  },
};
