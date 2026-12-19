/* TAMBORA – battaglia: tribù, nemici, azioni, proiettili, particelle, disegno del mondo. */
(function (root) {
  'use strict';
  const T = root.TAMBORA, A = T.Art;

  const UNIT_DEF = {
    spear: { hp: 44, name: 'Lanciere' },
    sling: { hp: 30, name: 'Fromboliere' },
    chief: { hp: 70, name: 'Capo' }
  };
  const SLOTS = [0, -42, -84, -134, -174, -232];
  const ROSTER = ['spear', 'spear', 'spear', 'sling', 'sling', 'chief'];

  const ENEMY_DEF = {
    ash:      { hp: 40,  dmg: 7,  range: 52,  radius: 16, speed: 24, every: 4, aggro: 520, name: 'Guerriero della Cenere' },
    ashSling: { hp: 30,  dmg: 6,  range: 280, radius: 16, speed: 16, every: 5, aggro: 600, ranged: true, name: 'Fromboliere della Cenere' },
    boar:     { hp: 80,  dmg: 15, range: 250, radius: 34, speed: 0,  every: 6, aggro: 560, name: 'Cinghiale delle steppe' },
    tiger:    { hp: 230, dmg: 9,  range: 70,  radius: 50, speed: 26, every: 4, aggro: 640, boss: true, name: 'Zannagrigia' },
    dummy:    { hp: 1e9, dmg: 0,  range: 0,   radius: 22, speed: 0,  every: 99, aggro: 0, name: 'Fantoccio' }
  };

  const LEVELS = {
    campaign: {
      name: 'Valle del Fumo', goal: 'Attraversa la valle e sconfiggi Zannagrigia', length: 3000,
      enemies: [
        { type: 'ash', x: 640 }, { type: 'ash', x: 700 },
        { type: 'boar', x: 1300 },
        { type: 'ash', x: 1950 }, { type: 'ash', x: 2010 }, { type: 'ashSling', x: 2140 },
        { type: 'tiger', x: 2750 }
      ]
    },
    training: { name: "Radura dell'allenamento", goal: 'Prova i comandi sul fantoccio', length: 0, enemies: [{ type: 'dummy', x: 380 }] },
    menu: { name: '', goal: '', length: 0, enemies: [] }
  };

  const SPEAR_REACH = 150, SLING_RANGE = 430, G = 900;
  const COL = { skin: '#b0703f', dark: '#8a5530', ashSkin: '#8d8782', ashDark: '#6a6560' };

  class Battle {
    constructor(mode, audio, hooks) {
      this.mode = mode;
      this.audio = audio;
      this.hooks = hooks || {};
      this.level = LEVELS[mode];
      this.t = 0; this.beatNow = 0; this.pulse = 0; this.lastBeat = -1;
      this.tribeX = 0; this.targetX = 0;
      this.camX = mode === 'menu' ? -330 : -260;
      this.viewW = 800;
      this.units = ROSTER.map((role, i) => ({
        role, i, hp: UNIT_DEF[role].hp, max: UNIT_DEF[role].hp, off: SLOTS[i], targetOff: SLOTS[i],
        dead: false, deathT: 0, flash: 0, atkT: -1, walkT: 0, walkPhase: Math.random() * 6, dx: 0,
        mouth: 0, blinkT: 1 + Math.random() * 3, drumT: 0, stone: true
      }));
      this.enemies = this.level.enemies.map(e => this.makeEnemy(e));
      this.proj = []; this.parts = []; this.texts = [];
      this.action = null;
      this.defend = null;   // [inizio, fine] in battiti
      this.charge = null;
      this.fever = false;
      this.state = 'play'; this.endTimer = 0; this.result = null;
      this.stats = { dmgDealt: 0, dmgTaken: 0, kills: 0 };
    }

    makeEnemy(e) {
      const d = ENEMY_DEF[e.type];
      return { type: e.type, def: d, x: e.x, tx: e.x, home: e.x, hp: d.hp, max: d.hp, dead: false, deathT: 0,
               active: false, cd: d.every, windup: false, flash: 0, atkT: -1, dashT: -1, pendingHit: 0,
               step: 0, walkT: 0, atkCount: 0, wobble: 0, seed: Math.random() * 10 };
    }

    alive() { return this.units.filter(u => !u.dead); }
    aliveEnemies() { return this.enemies.filter(e => !e.dead); }
    unitX(u) { return this.tribeX + u.off + u.dx; }
    nearestEnemy() {
      let best = null;
      this.enemies.forEach(e => { if (!e.dead && (!best || e.x < best.x)) best = e; });
      return best;
    }
    defending() { return !!this.defend && this.beatNow >= this.defend[0] && this.beatNow < this.defend[1]; }
    charging() { return !!this.charge && this.beatNow >= this.charge[0] && this.beatNow < this.charge[1]; }
    responding() { return !!this.action && this.beatNow >= this.action.start - 0.5 && this.beatNow < this.action.start + 4; }

    /* massimo avanzamento: la tribù non attraversa i nemici vivi */
    advance(dx) {
      let limit = Infinity;
      const e = this.nearestEnemy();
      if (e) limit = e.x - e.def.radius - 30;
      if (this.level.length) limit = Math.min(limit, this.level.length + 200);
      this.targetX = Math.max(this.targetX, Math.min(this.targetX + dx, limit));
    }

    /* ----- comando riconosciuto dal motore ritmico ----- */
    command(h) {
      const id = h.command.id;
      const mult = (0.6 + 0.5 * h.quality) * (h.fever ? 1.35 : 1);
      this.action = { id, start: h.respStart, mult, fever: h.fever, seq: h.command.seq, quality: h.quality };
      this.fever = h.fever;
      // gli scudi restano alzati finché la tribù non riceve un altro comando (massimo 8 battiti)
      if (id === 'defend') this.defend = [h.respStart - 0.5, h.respStart + 8.4];
      else if (this.defend) this.defend[1] = Math.min(this.defend[1], h.respStart);
      if (id === 'charge') this.charge = [h.respStart, h.respStart + 4];
      // il ritmo dà forza: un comando suonato bene rinvigorisce la tribù
      if (h.quality >= 0.9 && this.mode !== 'menu') this.alive().forEach(u => { u.hp = Math.min(u.max, u.hp + 2); });
    }

    chiefDrum() { const c = this.units.find(u => u.role === 'chief'); if (c && !c.dead) c.drumT = 1; }

    /* ----- un battito è passato ----- */
    onBeat(b) {
      this.lastBeat = b;
      if (this.state !== 'play') return;
      const a = this.action;
      if (a && b >= a.start && b < a.start + 4) this.doAction(a, b - a.start);
      if (a && b >= a.start + 3) { if (b >= a.start + 4) this.action = null; }
      if (this.mode !== 'menu') this.enemyAI(b);
    }

    doAction(a, i) {
      const m = a.mult;
      const units = this.alive();
      units.forEach(u => { u.mouth = 1; });
      const e = this.nearestEnemy();
      switch (a.id) {
        case 'march':
          this.advance(36 * m);
          units.forEach(u => { u.walkT = 1; });
          this.dust(this.tribeX - 40, 6);
          if (this.audio) this.audio.sfx('step');
          break;
        case 'attack':
          if (i === 0 && e) {
            const gap = e.x - e.def.radius - this.tribeX;
            if (gap > SPEAR_REACH - 30 && gap < 480) { this.advance(Math.min(gap - SPEAR_REACH + 40, 80)); units.forEach(u => { u.walkT = 1; }); }
          }
          if (i === 1 || i === 3) this.spearStrike(m, 1);
          if (i === 0 || i === 2) this.slingVolley(m);
          break;
        case 'charge':
          if (i === 0) { this.advance(90 * m); units.forEach(u => { u.walkT = 1; }); this.dust(this.tribeX - 30, 14); }
          if (i === 1 || i === 3) this.spearStrike(m, 1.5);
          if (i === 2) this.slingVolley(m);
          break;
        case 'defend':
          if (i === 0) this.dust(this.tribeX - 30, 5);
          break;
      }
    }

    spearStrike(m, bonus) {
      this.alive().filter(u => u.role === 'spear').forEach((u, k) => {
        u.atkT = 0;
        const e = this.nearestEnemy();
        if (!e) return;
        const gap = e.x - e.def.radius - (this.tribeX + u.off);
        if (gap <= SPEAR_REACH) {
          const dmg = Math.round(10 * m * bonus * (0.9 + Math.random() * 0.2));
          setTimeout(() => this.damageEnemy(e, dmg, this.tribeX + u.off + 50), 90 + k * 25);
        }
      });
    }

    slingVolley(m) {
      this.alive().filter(u => u.role === 'sling').forEach((u, k) => {
        const e = this.nearestEnemy();
        if (!e || e.x - this.unitX(u) > SLING_RANGE) return;
        u.atkT = 0;
        const sx = this.unitX(u) + 14, sy = -62;
        const flight = 0.5;
        const tx = e.x - e.def.radius * 0.3 + (k * 8), ty = -30;
        this.proj.push({ x: sx, y: sy, vx: (tx - sx) / flight, vy: (ty - sy - 0.5 * G * flight * flight) / flight,
                         t: 0, T: flight, delay: k * 0.07, from: 'tribe', target: e, dmg: Math.round(6 * m * (0.9 + Math.random() * 0.2)) });
        if (this.audio) this.audio.sfx('throw');
      });
    }

    damageEnemy(e, dmg, hx) {
      if (e.dead || this.state === 'lost') return;
      if (e.type === 'dummy') {
        e.wobble = 1; e.flash = 1;
        this.text(e.x, -120, String(dmg), '#ffe08a');
        this.chips(e.x - 10, -60, 6);
        this.stats.dmgDealt += dmg;
        if (this.audio) this.audio.sfx('hit');
        return;
      }
      e.hp -= dmg; e.flash = 1;
      this.stats.dmgDealt += dmg;
      this.text(e.x, e.type === 'tiger' ? -150 : -100, String(dmg), '#ffe08a');
      this.chips(hx || e.x - e.def.radius, -40, 5);
      if (this.audio) { this.audio.sfx('hit'); this.audio.sfx('enemyHurt'); }
      if (e.hp <= 0) {
        e.dead = true; e.hp = 0; e.windup = false;
        this.stats.kills++;
        if (this.audio) this.audio.sfx('die');
        this.alive().forEach(u => { u.hp = Math.min(u.max, u.hp + 8); });
        this.chips(e.x, -40, 14);
        if (e.def.boss) {
          this.state = 'won'; this.endTimer = 2.6;
          if (this.hooks.banner) this.hooks.banner('ZANNAGRIGIA È CADUTA!', 'win');
          if (this.audio) this.audio.sfx('victory');
        }
      }
    }

    hitTribe(dmg, count, src) {
      if (this.state !== 'play') return;
      const targets = this.alive().sort((a, b) => b.off - a.off).slice(0, count);
      const def = this.defending(), chg = this.charging();
      targets.forEach(u => {
        const d = Math.max(1, Math.round(dmg * (def ? 0.25 : 1) * (chg ? 1.3 : 1)));
        u.hp -= d; u.flash = 1; u.dx = -8;
        this.stats.dmgTaken += d;
        this.text(this.unitX(u), -100, def ? 'PARATO' : '-' + d, def ? '#cfe3ff' : '#ff8a6a');
        if (this.audio) this.audio.sfx(def ? 'block' : 'hurt');
        if (def) this.sparks(this.unitX(u) + 20, -45);
        if (u.hp <= 0) {
          u.hp = 0; u.dead = true;
          if (this.audio) this.audio.sfx('die');
          this.reslot();
        }
      });
      if (!this.alive().length) {
        this.state = 'lost'; this.endTimer = 2.4;
        if (this.hooks.banner) this.hooks.banner('LA TRIBÙ È CADUTA', 'lose');
        if (this.audio) this.audio.sfx('defeat');
      }
    }

    reslot() { this.alive().sort((a, b) => a.i - b.i).forEach((u, k) => { u.targetOff = SLOTS[k]; }); }

    /* ----- intelligenza nemica, a ogni battito ----- */
    enemyAI(b) {
      const front = this.tribeX;
      this.enemies.forEach(e => {
        if (e.dead || e.type === 'dummy') return;
        const gap = e.x - e.def.radius - front;
        if (!e.active) {
          if (gap < e.def.aggro) {
            e.active = true; e.cd = e.def.every;
            if (e.def.boss) {
              if (this.hooks.banner) this.hooks.banner('ZANNAGRIGIA!', 'boss');
              if (this.audio) this.audio.sfx('roar');
              e.jaw = 1;
            } else if (e.type === 'boar' && this.audio) this.audio.sfx('squeal');
          } else return;
        }
        if (e.type === 'boar') return this.boarAI(e, gap);
        if (e.type === 'tiger') return this.tigerAI(e, gap);
        // guerrieri della cenere
        if (gap > e.def.range && !e.windup) {
          e.tx = Math.max(front + e.def.radius + e.def.range - 4, e.x - e.def.speed);
          e.walkT = 1; e.cd = Math.max(e.cd, 2);
          return;
        }
        e.cd--;
        if (e.cd === 1) e.windup = true;
        if (e.cd <= 0) {
          e.windup = false; e.atkT = 0; e.cd = e.def.every;
          if (e.def.ranged) this.enemyStone(e);
          else this.hitTribe(e.def.dmg, 1, e);
        }
      });
    }

    boarAI(e, gap) {
      if (gap > e.def.range) { e.cd = Math.max(e.cd, 3); return; }
      e.cd--;
      if (e.cd === 2) { e.windup = true; if (this.audio) this.audio.sfx('squeal'); }
      if (e.cd <= 0) { e.windup = false; e.dashT = 0; e.dashDist = Math.max(0, gap - 4); e.pendingHit = 1; e.cd = e.def.every; }
    }

    tigerAI(e, gap) {
      if (gap > e.def.range && !e.windup) {
        e.tx = Math.max(this.tribeX + e.def.radius + e.def.range - 4, e.x - e.def.speed);
        e.walkT = 1; e.cd = Math.max(e.cd, 2);
        return;
      }
      const pounce = e.atkCount % 3 === 2;
      e.cd--;
      if (pounce && e.cd === 2) { e.windup = true; e.big = true; if (this.audio) this.audio.sfx('roar'); }
      if (!pounce && e.cd === 1) e.windup = true;
      if (e.cd <= 0) {
        e.windup = false;
        if (pounce) { e.dashT = 0; e.dashDist = Math.max(0, gap); e.pendingHit = 2; e.big = false; }
        else { e.atkT = 0; this.hitTribe(e.def.dmg, 1, e); }
        e.atkCount++;
        e.cd = 4;
      }
    }

    enemyStone(e) {
      const u = this.alive().sort((a, b) => b.off - a.off)[0];
      if (!u) return;
      const sx = e.x - 14, sy = -62, tx = this.unitX(u), ty = -30, flight = 0.55;
      this.proj.push({ x: sx, y: sy, vx: (tx - sx) / flight, vy: (ty - sy - 0.5 * G * flight * flight) / flight,
                       t: 0, T: flight, delay: 0, from: 'enemy', dmg: e.def.dmg });
      if (this.audio) this.audio.sfx('throw');
    }

    /* ----- effetti ----- */
    text(x, y, txt, col) { this.texts.push({ x, y, txt, col, life: 1.1 }); }
    dust(x, n) { for (let k = 0; k < n; k++) this.parts.push({ x: x + Math.random() * 60, y: -2, vx: (Math.random() - 0.7) * 60, vy: -Math.random() * 50, life: 0.7, max: 0.7, r: 4 + Math.random() * 4, col: 'rgba(150,110,70,', g: 30 }); }
    chips(x, y, n) { for (let k = 0; k < n; k++) this.parts.push({ x, y, vx: (Math.random() - 0.3) * 220, vy: -80 - Math.random() * 180, life: 0.6, max: 0.6, r: 2 + Math.random() * 2.5, col: 'rgba(210,190,150,', g: 700 }); }
    sparks(x, y) { for (let k = 0; k < 8; k++) this.parts.push({ x, y, vx: (Math.random() - 0.2) * 260, vy: (Math.random() - 0.6) * 240, life: 0.35, max: 0.35, r: 2, col: 'rgba(255,220,120,', g: 300 }); }

    /* ----- aggiornamento continuo ----- */
    update(dt, beatPos) {
      this.t += dt;
      this.beatNow = beatPos;
      const frac = beatPos - Math.floor(beatPos);
      this.pulse = Math.exp(-frac * 5);
      const beatDur = this.hooks.beatDur || 0.5;

      this.tribeX += (this.targetX - this.tribeX) * Math.min(1, dt * 6);
      const responding = this.responding();

      this.units.forEach(u => {
        u.off += (u.targetOff - u.off) * Math.min(1, dt * 4);
        u.flash = Math.max(0, u.flash - dt * 4);
        u.dx *= Math.pow(0.02, dt);
        u.mouth = responding ? Math.max(0, u.mouth - dt * 3) : Math.max(0, u.mouth - dt * 6);
        u.drumT = Math.max(0, u.drumT - dt * 7);
        if (u.walkT > 0) { u.walkT = Math.max(0, u.walkT - dt / beatDur); u.walkPhase += dt * 11; }
        if (u.atkT >= 0) { u.atkT += dt / (beatDur * 0.9); if (u.atkT >= 1) u.atkT = -1; }
        u.blinkT -= dt; if (u.blinkT < -0.12) u.blinkT = 2 + Math.random() * 3;
        if (u.dead) u.deathT += dt;
        if (u.role === 'spear' && u.atkT >= 0) {
          const k = u.atkT;
          u.dx = k < 0.3 ? -6 * (k / 0.3) : k < 0.5 ? -6 + 40 * ((k - 0.3) / 0.2) : 34 * (1 - (k - 0.5) / 0.5);
        }
      });

      this.enemies.forEach(e => {
        e.flash = Math.max(0, e.flash - dt * 4);
        e.wobble *= Math.pow(0.05, dt);
        e.jaw = Math.max(0, (e.jaw || 0) - dt * 0.8);
        if (e.dead) { e.deathT += dt; return; }
        if (Math.abs(e.tx - e.x) > 0.5) { e.x += (e.tx - e.x) * Math.min(1, dt * 4); e.step += dt * 10; }
        if (e.walkT > 0) e.walkT = Math.max(0, e.walkT - dt / beatDur);
        if (e.atkT >= 0) { e.atkT += dt / (beatDur * 0.8); if (e.atkT >= 1) e.atkT = -1; }
        if (e.dashT >= 0) {
          e.dashT += dt / (beatDur * 0.9);
          e.step += dt * 18;
          if (e.pendingHit && e.dashT >= 0.5) {
            const n = e.pendingHit; e.pendingHit = 0;
            this.hitTribe(e.def.dmg * (n === 2 ? 2 : 1), n, e);
            if (!this.defending()) this.targetX -= 36;
            this.dust(this.tribeX, 10);
          }
          if (e.dashT >= 1) e.dashT = -1;
        }
      });

      this.proj = this.proj.filter(p => {
        if (p.delay > 0) { p.delay -= dt; return true; }
        p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += G * dt;
        if (p.t >= p.T) {
          if (p.from === 'tribe') {
            const e = p.target && !p.target.dead ? p.target : this.nearestEnemy();
            if (e && Math.abs(e.x - p.x) < e.def.radius + 60) this.damageEnemy(e, p.dmg, p.x);
            else this.chips(p.x, 0, 3);
          } else this.hitTribe(p.dmg, 1, null);
          if (this.audio) this.audio.sfx('thud');
          return false;
        }
        return true;
      });

      this.parts = this.parts.filter(p => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; return p.life > 0; });
      this.texts = this.texts.filter(t => { t.life -= dt; t.y -= dt * 40; return t.life > 0; });

      // telecamera
      let want = this.mode === 'menu' ? -330 : this.tribeX - Math.max(this.viewW * 0.32, 290);
      const boss = this.enemies.find(e => e.type === 'tiger' && e.active && !e.dead);
      if (boss) want = Math.min(Math.max(want, (this.tribeX + boss.x) / 2 - this.viewW * 0.5), this.tribeX - 290);
      this.camX += (want - this.camX) * Math.min(1, dt * 3);

      if (this.state === 'won' || this.state === 'lost') {
        this.endTimer -= dt;
        if (this.endTimer <= 0 && !this.result) {
          this.result = this.state;
          if (this.hooks.end) this.hooks.end(this.state, this.stats);
        }
      }
    }

    progress() {
      if (!this.level.length) return 0;
      return Math.max(0, Math.min(1, this.tribeX / (this.level.length - 250)));
    }
    boss() { return this.enemies.find(e => e.def.boss && e.active); }

    /* ================= DISEGNO ================= */
    render(g, v) {
      const { W, H, dpr, scale, groundY } = v;
      this.viewW = W / scale;
      const camX = this.camX;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      A.Scene.sky(g, W, H, groundY, this.fever);
      A.Scene.volcano(g, camX, W, groundY, scale, this.t, this.pulse);
      A.Scene.ridge(g, camX, 0.12, W, groundY, scale, 120, 60, 0.004, 1.3, '#4a2a34');
      A.Scene.ridge(g, camX, 0.22, W, groundY, scale, 70, 40, 0.007, 4.1, '#3b2329');
      A.Scene.trees(g, camX, W, groundY, scale, this.t);
      A.Scene.ridge(g, camX, 0.45, W, groundY, scale, 26, 16, 0.011, 2.2, '#3a2520');
      A.Scene.rocks(g, camX, W, groundY, scale, this.t);

      // mondo
      g.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (-camX * scale), dpr * groundY);
      A.Scene.ground(g, camX, this.viewW, (H - groundY) / scale + 4);
      if (camX < 100) { A.Scene.tent(g, -330); A.Scene.bonfire(g, -235, this.t); }
      if (this.level.length) A.Scene.totem(g, this.level.length + 260, 1, this.t);

      const vis = x => x > camX - 200 && x < camX + this.viewW + 200;
      // nemici (da destra a sinistra)
      this.enemies.slice().sort((a, b) => b.x - a.x).forEach(e => { if (vis(e.x)) this.drawEnemy(g, e); });
      // tribù (dal fondo al fronte)
      this.units.slice().sort((a, b) => a.off - b.off).forEach(u => this.drawUnit(g, u));
      // proiettili
      this.proj.forEach(p => { if (p.delay <= 0) { A.circ(g, p.x, p.y, 4, '#8f9192'); A.circ(g, p.x - 1, p.y - 1, 1.5, '#c9cbcb'); } });
      this.parts.forEach(p => { g.fillStyle = p.col + (p.life / p.max).toFixed(2) + ')'; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill(); });
      g.textAlign = 'center';
      this.texts.forEach(t => {
        g.globalAlpha = Math.min(1, t.life * 2);
        g.font = 'bold 18px Georgia, serif';
        g.lineWidth = 4; g.strokeStyle = 'rgba(20,10,5,0.8)'; g.strokeText(t.txt, t.x, t.y);
        g.fillStyle = t.col; g.fillText(t.txt, t.x, t.y);
      });
      g.globalAlpha = 1;

      // cornice che pulsa col battito (feedback visivo del tempo)
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (this.mode !== 'menu') {
        const a = 0.1 + this.pulse * (this.fever ? 0.35 : 0.22);
        const grd = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
        grd.addColorStop(0, 'rgba(0,0,0,0)');
        grd.addColorStop(1, this.fever ? 'rgba(255,90,30,' + a + ')' : 'rgba(255,190,90,' + a + ')');
        g.fillStyle = grd; g.fillRect(0, 0, W, H);
      }
    }

    drawUnit(g, u) {
      const x = this.unitX(u);
      let alpha = 1;
      if (u.dead) { alpha = Math.max(0, 1 - Math.max(0, u.deathT - 1.2)); if (alpha <= 0) return; }
      g.globalAlpha = alpha;
      const walking = u.walkT > 0;
      const legSwing = walking ? Math.sin(u.walkPhase) * 0.7 : 0;
      const bob = this.mode === 'menu' ? Math.exp(-((this.t * 2) % 1) * 5) : this.pulse;
      const defend = this.defending() && !u.dead;
      const o = {
        skin: COL.skin, dark: COL.dark, face: 1, s: u.role === 'chief' ? 1.2 : 1,
        pose: { legA: legSwing, legB: -legSwing, squash: u.dead ? 0 : bob * 0.06, armF: 1.0, armB: 2.0, lean: walking ? 0.08 : 0 },
        mouth: u.mouth, look: 1, blink: u.blinkT < 0, flash: u.flash,
        crouch: defend ? 0.7 : 0, shield: defend && u.role !== 'chief', angry: this.charging()
      };
      if (u.role === 'spear') {
        o.weapon = 'spear'; o.spearA = -1.05;
        if (u.atkT >= 0) {
          const k = u.atkT;
          o.spearA = k < 0.3 ? -0.5 : k < 0.65 ? 0.02 : -0.5;
          o.pose.armF = k < 0.3 ? 2.2 : k < 0.65 ? 0.05 : 0.8;
          o.pose.lean = k > 0.3 && k < 0.65 ? 0.25 : 0;
        } else if (defend) { o.spearA = -1.4; }
        if (this.charging()) o.spearA = -0.35;
      } else if (u.role === 'sling') {
        o.weapon = 'sling';
        if (u.atkT >= 0) {
          const k = u.atkT;
          o.pose.armF = k < 0.45 ? -1.6 : 0.2;
          o.slingA = k < 0.45 ? this.t * 30 : 0.4;
          o.stone = k < 0.45;
          o.pose.lean = k >= 0.45 && k < 0.7 ? 0.2 : 0;
        } else { o.pose.armF = 1.3; o.slingA = 1.6 + Math.sin(this.t * 3) * 0.2; }
        o.hide = '#a8814e'; o.paint = '#e8dcc0';
      } else {
        o.weapon = 'drum'; o.antlers = true; o.paint = '#e8dcc0'; o.hide = '#8a6440';
        o.pose.armF = 0.5 - u.drumT * 1.1;
        o.pose.armB = 1.2 - u.drumT * 0.5;
      }
      if (u.dead) { o.rot = -1.45 * Math.min(1, u.deathT * 2.5); o.blink = true; o.mouth = 0.3; o.pose.squash = 0; }
      A.human(g, x, 0, o);
      g.globalAlpha = 1;
      if (!u.dead && u.hp < u.max) {
        const w = 26;
        g.fillStyle = 'rgba(20,10,5,0.7)'; g.fillRect(x - w / 2, -98 * o.s, w, 4);
        g.fillStyle = u.hp / u.max > 0.4 ? '#9ccf5a' : '#e0563a'; g.fillRect(x - w / 2, -98 * o.s, w * u.hp / u.max, 4);
      }
    }

    drawEnemy(g, e) {
      let alpha = 1;
      if (e.dead) { alpha = Math.max(0, 1 - Math.max(0, e.deathT - 1.0)); if (alpha <= 0) return; }
      g.globalAlpha = alpha;
      let x = e.x;
      const pulse = this.pulse;
      if (e.type === 'dummy') {
        A.dummy(g, x, 0, { wobble: Math.sin(this.t * 18) * e.wobble, flash: e.flash });
        g.globalAlpha = 1; return;
      }
      if (e.type === 'boar') {
        let sq = 0, lift = 0;
        if (e.dashT >= 0) x -= Math.sin(Math.PI * Math.min(1, e.dashT)) * e.dashDist;
        if (e.windup) { sq = 0.08 * Math.abs(Math.sin(this.t * 20)); }
        if (e.dead) lift = 0;
        A.boar(g, x, lift, { step: e.dashT >= 0 ? e.step : (e.windup ? this.t * 14 : 0), squash: sq + pulse * 0.03, angry: e.windup || e.dashT >= 0, flash: e.flash, s: 1 });
      } else if (e.type === 'tiger') {
        let lift = 0;
        if (e.dashT >= 0) { const k = Math.min(1, e.dashT); x -= Math.sin(Math.PI * k) * e.dashDist; lift = -Math.sin(Math.PI * k) * 70; }
        A.tiger(g, x, lift, {
          step: e.step, crouch: e.windup ? 1 : 0, squash: e.dead ? 0 : pulse * 0.025,
          jaw: Math.max(e.jaw || 0, e.windup ? 0.8 : 0, e.atkT >= 0 ? 1 - e.atkT : 0),
          headA: e.atkT >= 0 ? 0.3 * Math.sin(Math.PI * e.atkT) : (e.dead ? 0.6 : 0),
          angry: e.active, flash: e.flash, s: 1
        });
      } else {
        const walking = e.walkT > 0;
        const sw = walking ? Math.sin(e.step) * 0.6 : 0;
        const o = {
          skin: COL.ashSkin, dark: COL.ashDark, face: -1, s: 1, mask: true, hide: '#4a3a30',
          pose: { legA: sw, legB: -sw, squash: e.dead ? 0 : pulse * 0.05, armF: 1.1, armB: 2.0 },
          flash: e.flash
        };
        if (e.def.ranged) {
          o.weapon = 'sling';
          o.pose.armF = e.windup ? -1.6 : (e.atkT >= 0 && e.atkT < 0.4 ? 0.2 : 1.3);
          o.slingA = e.windup ? this.t * 25 : 1.6; o.stone = !(e.atkT >= 0);
        } else {
          o.weapon = 'club';
          if (e.windup) { o.pose.armF = -1.5; o.spearA = -2.2; }
          else if (e.atkT >= 0) { o.pose.armF = 0.3; o.spearA = 0.4; o.pose.lean = 0.2; }
          else o.spearA = -1.3;
        }
        if (e.dead) { o.rot = -1.45 * Math.min(1, e.deathT * 2.5); o.pose.squash = 0; }
        A.human(g, x, 0, o);
      }
      g.globalAlpha = 1;
      if (e.dead) return;
      const top = e.type === 'tiger' ? -150 : e.type === 'boar' ? -78 : -100;
      if (e.windup) {   // segnale d'allarme: il nemico sta per colpire
        const s = 1 + 0.15 * Math.sin(this.t * 20);
        g.save(); g.translate(x, top - 22); g.scale(s, s);
        A.circ(g, 0, 0, 13, e.big ? '#ff4a1a' : '#ffb02a');
        g.fillStyle = '#2a0f05'; g.font = 'bold 18px Georgia, serif'; g.textAlign = 'center'; g.fillText('!', 0, 6);
        g.restore();
      }
      if (e.hp < e.max && !e.def.boss) {
        const w = 34;
        g.fillStyle = 'rgba(20,10,5,0.7)'; g.fillRect(x - w / 2, top - 6, w, 4);
        g.fillStyle = '#e0563a'; g.fillRect(x - w / 2, top - 6, w * e.hp / e.max, 4);
      }
    }
  }

  T.Battle = Battle;
  T.LEVELS = LEVELS;
})(window);
