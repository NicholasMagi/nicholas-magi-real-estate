/* TAMBORA – motore ritmico.
   Logica pura (nessun DOM, nessun audio): riceve i colpi con il loro istante
   e li confronta con la griglia dei battiti. Testabile anche in Node. */
(function (root) {
  'use strict';

  const DRUMS = ['TA', 'TUM', 'KA', 'PON'];

  // Ogni tamburo apre un solo comando: chi impara il primo colpo sa già cosa sta chiamando.
  const COMMANDS = [
    { id: 'march',  name: 'MARCIA',  seq: ['TA', 'TA', 'TUM', 'TA'],   desc: 'La tribù avanza' },
    { id: 'attack', name: 'ATTACCO', seq: ['KA', 'TA', 'KA', 'PON'],   desc: 'Lance e pietre sul nemico' },
    { id: 'defend', name: 'DIFESA',  seq: ['TUM', 'KA', 'TUM', 'TUM'], desc: 'Scudi di pelle alzati' },
    { id: 'charge', name: 'CARICA',  seq: ['PON', 'KA', 'PON', 'KA'],  desc: 'Assalto furioso, meno difesa' }
  ];

  // Finestre di tolleranza (secondi, distanza dal battito più vicino).
  const WINDOWS = { perfect: 0.07, good: 0.12, ok: 0.18 };
  const GRADE_SCORE = { perfect: 1, good: 0.75, ok: 0.45 };

  class RhythmEngine {
    constructor(opts) {
      opts = opts || {};
      this.listener = opts.onEvent || null;
      this.setBpm(opts.bpm || 120);
      this.reset(0);
    }

    setBpm(bpm) { this.bpm = bpm; this.beat = 60 / bpm; }

    reset(origin) {
      this.origin = origin;          // istante (s) del battito 0
      this.seq = [];                 // colpi della sequenza in corso
      this.resp = null;              // {start,end,cmd}: battiti in cui la tribù risponde
      this.expectedStart = null;     // battito in cui deve iniziare il comando successivo per la catena
      this.combo = 0;
      this.fever = false;
      this.stats = { hits: 0, perfect: 0, good: 0, ok: 0, miss: 0, commands: 0, maxCombo: 0, breaks: 0 };
    }

    emit(type, data) { if (this.listener) this.listener(type, data || {}); }
    beatPos(t) { return (t - this.origin) / this.beat; }
    inResponse(b) { return !!this.resp && b >= this.resp.start && b < this.resp.end; }
    matching(seq) { return COMMANDS.filter(c => seq.every((h, i) => c.seq[i] === h.drum)); }

    breakCombo(reason) {
      if (this.combo > 0 || this.fever) {
        this.stats.breaks++;
        this.emit('break', { reason: reason, combo: this.combo });
      }
      this.combo = 0;
      this.fever = false;
      this.expectedStart = null;
    }

    /* Registra un colpo. t = istante già corretto per la latenza audio. */
    hit(drum, t) {
      const pos = this.beatPos(t);
      const beat = Math.round(pos);
      const err = (pos - beat) * this.beat;
      const a = Math.abs(err);
      const grade = a <= WINDOWS.perfect ? 'perfect' : a <= WINDOWS.good ? 'good' : a <= WINDOWS.ok ? 'ok' : 'miss';
      const h = { drum: drum, beat: beat, err: err, grade: grade, t: t };
      this.stats.hits++;
      this.stats[grade]++;

      if (this.inResponse(beat)) {           // la tribù sta eseguendo: il capo deve ascoltare
        h.type = 'interrupt';
        this.seq = [];
        this.breakCombo('interrupt');
        return h;
      }
      if (grade === 'miss') {
        h.type = 'miss';
        this.seq = [];
        this.breakCombo('miss');
        return h;
      }
      const last = this.seq[this.seq.length - 1];
      if (last && beat === last.beat) {      // due colpi sullo stesso battito
        h.type = 'double';
        this.seq = [];
        this.breakCombo('double');
        return h;
      }
      if (last && beat !== last.beat + 1) { this.seq = []; this.breakCombo('gap'); }

      this.seq.push(h);
      let m = this.matching(this.seq);
      if (!m.length) {                       // tamburo sbagliato: si ricomincia da questo colpo
        h.wrong = true;
        this.breakCombo('wrong');
        this.seq = [h];
        m = this.matching(this.seq);
        if (!m.length) { this.seq = []; h.type = 'wrong'; return h; }
      }
      if (this.seq.length === 1 && this.expectedStart !== null && beat !== this.expectedStart) {
        this.breakCombo('late');
      }

      if (this.seq.length === 4) {
        const cmd = m[0];
        const hits = this.seq;
        const q = hits.reduce((s, x) => s + GRADE_SCORE[x.grade], 0) / hits.length;
        const chained = this.expectedStart !== null && hits[0].beat === this.expectedStart;
        this.combo = chained ? this.combo + 1 : 1;
        if (this.combo >= 5 || (this.combo >= 3 && q >= 0.9)) this.fever = true;
        this.stats.commands++;
        this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
        this.resp = { start: beat + 1, end: beat + 5, cmd: cmd.id };
        this.expectedStart = beat + 5;
        this.seq = [];
        h.type = 'command';
        h.command = cmd;
        h.quality = q;
        h.combo = this.combo;
        h.fever = this.fever;
        h.respStart = beat + 1;
        h.hits = hits;
        this.emit('command', h);
        return h;
      }
      h.type = h.wrong ? 'restart' : 'step';
      h.progress = this.seq.length;
      h.candidates = m.map(c => c.id);
      return h;
    }

    /* Da chiamare a ogni fotogramma: chiude le sequenze lasciate a metà e le catene interrotte. */
    update(t) {
      const pos = this.beatPos(t);
      const tol = WINDOWS.ok / this.beat;
      const last = this.seq[this.seq.length - 1];
      if (last && pos > last.beat + 1 + tol) {
        this.seq = [];
        this.emit('lost', {});
        this.breakCombo('lost');
      }
      if (this.expectedStart !== null && !this.seq.length && pos > this.expectedStart + tol) {
        this.breakCombo('late');
      }
    }
  }

  const api = { DRUMS: DRUMS, COMMANDS: COMMANDS, WINDOWS: WINDOWS, RhythmEngine: RhythmEngine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.TAMBORA = root.TAMBORA || {}; Object.assign(root.TAMBORA, api); }
})(typeof window !== 'undefined' ? window : globalThis);
