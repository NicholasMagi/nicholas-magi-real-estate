/* TAMBORA – motore audio.
   Tutti i suoni sono sintetizzati in tempo reale con Web Audio: nessun file,
   nessun campione preso da altri giochi. */
(function (root) {
  'use strict';

  const NOTE = { G2: 98, A2: 110, C3: 130.81, D3: 146.83, E3: 164.81, G3: 196, A3: 220,
                 A4: 440, C5: 523.25, D5: 587.33, E5: 659.26, G5: 783.99, A5: 880 };
  const BASS = [NOTE.A2, 0, NOTE.E3, 0, NOTE.D3, NOTE.C3, NOTE.A2, NOTE.G2];
  const FLUTE = ['E5', 0, 'G5', 'E5', 'D5', 0, 'C5', 'D5', 'E5', 0, 0, 0, 'A4', 0, 'C5', 0,
                 'D5', 0, 'E5', 'G5', 'A5', 0, 'G5', 'E5', 'D5', 0, 'C5', 0, 'A4', 0, 0, 0];
  // Vocali del coro della tribù: [F1, F2] e altezza della voce per ogni tamburo.
  const CHANT = {
    TA:  { f: 220, v: [800, 1200], c: 'hi' },
    TUM: { f: 160, v: [350, 700],  c: 'lo' },
    KA:  { f: 250, v: [500, 1750], c: 'hi' },
    PON: { f: 190, v: [450, 850],  c: 'lo' }
  };

  class AudioEngine {
    constructor() { this.ctx = null; this.volume = 0.9; }

    /* Va chiamata dentro un gesto dell'utente (click/tocco): i browser mobili
       tengono l'audio sospeso finché non succede. */
    init() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return false;
      if (!this.ctx) {
        // iOS 17+: suona anche con l'interruttore silenzioso, come un lettore musicale.
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* non supportato */ }
        try { this.ctx = new AC({ latencyHint: 'interactive' }); }
        catch (e) { try { this.ctx = new AC(); } catch (e2) { return false; } }
        const c = this.ctx;
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = -12; comp.knee.value = 10; comp.ratio.value = 4;
        comp.attack.value = 0.003; comp.release.value = 0.2;
        comp.connect(c.destination);
        this.master = c.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(comp);
        this.bus = {};
        const levels = { drum: 1.0, music: 0.55, voice: 0.45, sfx: 0.7 };
        Object.keys(levels).forEach(k => {
          const g = c.createGain(); g.gain.value = levels[k]; g.connect(this.master); this.bus[k] = g;
        });
        const len = c.sampleRate;
        this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      this.unlock();
      return true;
    }

    unlock() {
      const c = this.ctx;
      if (!c) return;
      if (c.state !== 'running') {
        try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignora */ }
      }
      try {  // buffer muto: sblocca l'uscita sui vecchi Safari
        const b = c.createBuffer(1, 1, 22050);
        const s = c.createBufferSource();
        s.buffer = b; s.connect(c.destination); s.start(0);
      } catch (e) { /* ignora */ }
    }

    suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
    get running() { return !!this.ctx && this.ctx.state === 'running'; }
    get time() { return this.ctx ? this.ctx.currentTime : 0; }
    latency() {
      if (!this.ctx) return 0;
      const l = this.ctx.outputLatency || this.ctx.baseLatency || 0;
      return Math.min(Math.max(l, 0), 0.25);
    }

    /* ---------- primitive ---------- */
    _t(t) { return Math.max(t == null ? 0 : t, this.ctx.currentTime); }

    _env(param, t, a, peak, d) {
      param.setValueAtTime(0.0001, t);
      param.linearRampToValueAtTime(peak, t + a);
      param.exponentialRampToValueAtTime(0.0001, t + a + d);
    }

    tone(o) {
      const c = this.ctx, t = this._t(o.t);
      const osc = c.createOscillator();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f0, t);
      if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + (o.glide || o.d));
      const g = c.createGain();
      this._env(g.gain, t, o.a || 0.002, o.peak || 0.5, o.d);
      osc.connect(g);
      let out = g;
      if (o.filter) {
        const f = c.createBiquadFilter();
        f.type = o.filter; f.frequency.value = o.ff || 1000; f.Q.value = o.q || 1;
        g.connect(f); out = f;
      }
      out.connect(o.dest || this.bus.sfx);
      osc.start(t);
      osc.stop(t + (o.a || 0.002) + o.d + 0.05);
      return osc;
    }

    noise(o) {
      const c = this.ctx, t = this._t(o.t);
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = c.createBiquadFilter();
      f.type = o.type || 'bandpass';
      f.frequency.setValueAtTime(o.freq || 1000, t);
      if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.d);
      f.Q.value = o.q || 1;
      const g = c.createGain();
      this._env(g.gain, t, o.a || 0.001, o.peak || 0.5, o.d);
      src.connect(f); f.connect(g); g.connect(o.dest || this.bus.sfx);
      src.start(t, Math.random() * 0.5);
      src.stop(t + (o.a || 0.001) + o.d + 0.05);
    }

    /* ---------- i quattro tamburi ---------- */
    drum(name, t, muted) {
      if (!this.ctx) return;
      t = this._t(t);
      let dest = this.bus.drum;
      if (muted) {  // colpo fuori tempo: suono spento e sordo
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 380;
        const g = this.ctx.createGain(); g.gain.value = 0.6;
        f.connect(g); g.connect(this.bus.drum); dest = f;
      }
      switch (name) {
        case 'TA':   // tamburo a mano di pelle, medio e asciutto
          this.tone({ t, f0: 270, f1: 175, glide: 0.07, d: 0.2, peak: 0.85, dest });
          this.tone({ t, type: 'triangle', f0: 540, f1: 400, d: 0.06, peak: 0.25, dest });
          this.noise({ t, freq: 3200, q: 1.2, d: 0.035, peak: 0.45, dest });
          break;
        case 'TUM':  // grande tamburo di tronco cavo, profondo
          this.tone({ t, f0: 100, f1: 46, glide: 0.25, d: 0.55, peak: 1.1, dest });
          this.tone({ t, f0: 200, f1: 90, d: 0.12, peak: 0.25, dest });
          this.noise({ t, type: 'lowpass', freq: 500, d: 0.09, peak: 0.5, dest });
          break;
        case 'KA':   // bacchette d'osso e legno, secco e brillante (doppio scatto)
          this.noise({ t, freq: 2300, q: 7, d: 0.05, peak: 1.3, dest });
          this.tone({ t, type: 'square', f0: 1180, d: 0.035, peak: 0.12, dest, filter: 'bandpass', ff: 1800, q: 4 });
          this.noise({ t: t + 0.014, freq: 1900, q: 7, d: 0.04, peak: 0.7, dest });
          break;
        case 'PON':  // tamburo a cornice risonante, con un'armonica che canta
          this.tone({ t, type: 'triangle', f0: 155, f1: 118, glide: 0.3, d: 0.6, peak: 0.95, dest });
          this.tone({ t, f0: 312, f1: 238, glide: 0.3, d: 0.38, peak: 0.3, dest });
          this.noise({ t, freq: 900, q: 2, d: 0.05, peak: 0.35, dest });
          break;
      }
    }

    /* ---------- base musicale ---------- */
    /* k = indice di mezzo battito, t = istante, st = {combo, fever} */
    musicStep(k, t, st) {
      if (!this.ctx) return;
      const m = this.bus.music;
      const onBeat = k % 2 === 0;
      const b = k >> 1;
      if (onBeat) {  // battito-cuore della terra: il riferimento costante del tempo
        this.tone({ t, f0: 78, f1: 44, glide: 0.15, d: 0.2, peak: 0.55, dest: m });
        this.noise({ t, type: 'lowpass', freq: 300, d: 0.05, peak: 0.25, dest: m });
      } else {      // sonaglio di semi
        this.noise({ t, type: 'highpass', freq: 6500, d: 0.045, peak: 0.16, dest: m });
      }
      if (st.combo >= 1 && onBeat) {
        const n = BASS[((b % 8) + 8) % 8];
        if (n) this.tone({ t, type: 'triangle', f0: n, d: 0.3, peak: 0.35, dest: m, filter: 'lowpass', ff: 600 });
      }
      if (st.combo >= 3 && !onBeat && (k % 4 === 3)) {
        this.tone({ t, type: 'triangle', f0: 210, f1: 150, d: 0.12, peak: 0.25, dest: m });
      }
      if (st.fever) {
        const name = FLUTE[((k % 32) + 32) % 32];
        if (name) this.flute(NOTE[name], t, 0.42);
        if (onBeat && b % 2 === 1) this.noise({ t, freq: 2400, q: 6, d: 0.04, peak: 0.25, dest: m });
      }
    }

    flute(f, t, dur) {  // flauto d'osso: seno con vibrato e soffio
      const c = this.ctx; t = this._t(t);
      const osc = c.createOscillator(); osc.type = 'sine'; osc.frequency.value = f;
      const lfo = c.createOscillator(); lfo.frequency.value = 5.5;
      const lg = c.createGain(); lg.gain.value = f * 0.012;
      lfo.connect(lg); lg.connect(osc.frequency);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.04);
      g.gain.setValueAtTime(0.13, t + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(this.bus.music);
      osc.start(t); lfo.start(t); osc.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
      this.noise({ t, freq: f * 2, q: 3, d: dur * 0.5, peak: 0.04, dest: this.bus.music });
    }

    /* ---------- coro della tribù: risponde al comando ---------- */
    chant(drum, t, fever) {
      if (!this.ctx) return;
      const c = this.ctx; t = this._t(t);
      const p = CHANT[drum] || CHANT.TA;
      const out = c.createGain(); out.gain.value = fever ? 1.25 : 1;
      out.connect(this.bus.voice);
      const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = p.v[0]; f1.Q.value = 6;
      const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = p.v[1]; f2.Q.value = 8;
      const g2 = c.createGain(); g2.gain.value = 0.6;
      f1.connect(out); f2.connect(g2); g2.connect(out);
      const voices = fever ? 4 : 3;
      for (let i = 0; i < voices; i++) {
        const o = c.createOscillator(); o.type = 'sawtooth';
        const f = p.f * (1 + (i - 1) * 0.018) * (i === 3 ? 0.5 : 1);
        o.frequency.setValueAtTime(f * 1.12, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
        o.frequency.exponentialRampToValueAtTime(f * 0.9, t + 0.26);
        const g = c.createGain();
        this._env(g.gain, t + 0.012, 0.02, 0.22, 0.24);
        o.connect(g); g.connect(f1); g.connect(f2);
        o.start(t); o.stop(t + 0.35);
      }
      this.noise({ t, type: 'highpass', freq: p.c === 'hi' ? 3500 : 1500, d: 0.03, peak: 0.25, dest: this.bus.voice });
    }

    /* ---------- effetti ---------- */
    sfx(name, t) {
      if (!this.ctx) return;
      t = this._t(t);
      const s = this.bus.sfx;
      switch (name) {
        case 'hit':      // lancia che colpisce
          this.noise({ t, freq: 1300, q: 1.5, d: 0.08, peak: 0.8 });
          this.tone({ t, f0: 190, f1: 60, d: 0.1, peak: 0.5 });
          break;
        case 'throw':
          this.noise({ t, freq: 700, f1: 2500, q: 3, d: 0.18, peak: 0.25 });
          break;
        case 'thud':     // pietra che arriva
          this.noise({ t, type: 'lowpass', freq: 900, d: 0.09, peak: 0.7 });
          this.tone({ t, f0: 130, f1: 70, d: 0.08, peak: 0.4 });
          break;
        case 'hurt':     // un membro della tribù viene colpito
          this.tone({ t, type: 'sawtooth', f0: 230, f1: 150, d: 0.16, peak: 0.25, filter: 'bandpass', ff: 700, q: 3 });
          this.noise({ t, freq: 900, d: 0.06, peak: 0.4 });
          break;
        case 'enemyHurt':
          this.tone({ t, type: 'sawtooth', f0: 150, f1: 95, d: 0.15, peak: 0.25, filter: 'bandpass', ff: 500, q: 3 });
          break;
        case 'block':    // colpo parato dallo scudo
          this.noise({ t, freq: 1600, q: 4, d: 0.07, peak: 0.6 });
          this.tone({ t, type: 'triangle', f0: 420, f1: 300, d: 0.1, peak: 0.3 });
          break;
        case 'roar':
          this.tone({ t, type: 'sawtooth', f0: 95, f1: 55, d: 1.1, peak: 0.45, filter: 'lowpass', ff: 700 });
          this.tone({ t, type: 'sawtooth', f0: 142, f1: 80, d: 0.9, peak: 0.25, filter: 'lowpass', ff: 900 });
          this.noise({ t, type: 'lowpass', freq: 1200, f1: 400, d: 1.0, peak: 0.5 });
          break;
        case 'squeal':
          this.tone({ t, type: 'sawtooth', f0: 520, f1: 880, glide: 0.12, d: 0.28, peak: 0.2, filter: 'bandpass', ff: 1200, q: 2 });
          break;
        case 'die':
          this.tone({ t, type: 'sawtooth', f0: 260, f1: 70, d: 0.6, peak: 0.25, filter: 'lowpass', ff: 900 });
          break;
        case 'step':
          this.noise({ t, type: 'lowpass', freq: 420, d: 0.06, peak: 0.25 });
          break;
        case 'shout':    // "HEY!" quando il comando è riconosciuto
          this.chant('TA', t, false);
          break;
        case 'fever':
          for (let i = 0; i < 4; i++) this.tone({ t: t + i * 0.06, type: 'triangle', f0: [440, 523, 659, 880][i], d: 0.25, peak: 0.2 });
          break;
        case 'break':
          this.tone({ t, type: 'triangle', f0: 300, f1: 140, d: 0.3, peak: 0.25 });
          break;
        case 'click':
          this.noise({ t, freq: 2600, q: 5, d: 0.03, peak: 0.4 });
          break;
        case 'victory':  // corno di conchiglia e rullo di tamburi
          this.horn(196, t, 0.9); this.horn(294, t + 0.7, 0.9); this.horn(392, t + 1.4, 1.4);
          for (let i = 0; i < 12; i++) this.drum(i % 3 ? 'TA' : 'TUM', t + i * 0.12);
          break;
        case 'defeat':
          this.horn(220, t, 1.0); this.horn(165, t + 0.9, 1.6);
          break;
      }
      return s;
    }

    horn(f, t, dur) {
      const c = this.ctx; t = this._t(t);
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.94, t);
      o.frequency.linearRampToValueAtTime(f, t + 0.15);
      const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(300, t);
      fl.frequency.linearRampToValueAtTime(1300, t + dur * 0.4);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.3, t + 0.12);
      g.gain.setValueAtTime(0.26, t + dur * 0.75);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(fl); fl.connect(g); g.connect(this.bus.sfx);
      o.start(t); o.stop(t + dur + 0.05);
    }
  }

  root.TAMBORA = root.TAMBORA || {};
  root.TAMBORA.AudioEngine = AudioEngine;
})(window);
