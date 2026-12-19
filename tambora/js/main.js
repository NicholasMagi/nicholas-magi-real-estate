/* TAMBORA – avvio, schermate, input (tocco, mouse, tastiera), ciclo di gioco e HUD. */
(function () {
  'use strict';
  const T = window.TAMBORA;
  const $ = id => document.getElementById(id);

  const audio = new T.AudioEngine();
  const rhythm = new T.RhythmEngine({ bpm: 120, onEvent: onRhythmEvent });
  const canvas = $('view');
  const g = canvas.getContext('2d');
  const view = { W: 0, H: 0, dpr: 1, scale: 1, groundY: 0 };

  let scene = 'title';           // title | mode | help | battle | paused | end
  let battle = new T.Battle('menu', null, {});
  let mode = null;
  let useAudioClock = false;     // true: il tempo è quello dell'audio (preciso); false: orologio di riserva
  let nextHalf = 0;              // prossimo mezzo battito da programmare
  let pausedPos = 0;
  let lastFrame = performance.now();
  let userOffset = 0;            // calibrazione manuale (Fase 2)
  const train = { n: 0, sum: 0, last: null };

  /* ---------- tempo ---------- */
  function clock() { return useAudioClock ? audio.time : performance.now() / 1000; }
  function latencyComp() { return (useAudioClock ? audio.latency() : 0) + userOffset; }
  function songTime() { return clock() - latencyComp(); }   // istante percepito dal giocatore
  function beatPos() { return rhythm.beatPos(songTime()); }

  function syncClock() {        // passa all'orologio audio appena è disponibile, senza perdere il battito
    if (useAudioClock || !audio.running) return;
    const pos = beatPos();
    useAudioClock = true;
    rhythm.origin = songTime() - pos * rhythm.beat;
    nextHalf = Math.ceil(pos * 2) + 1;
  }

  /* ---------- base musicale: programmata in anticipo sull'orologio audio ---------- */
  function schedule() {
    if (scene !== 'battle' || !useAudioClock || !audio.running) return;
    const half = rhythm.beat / 2, horizon = audio.time + 0.15;
    while (rhythm.origin + nextHalf * half < horizon) {
      const t = rhythm.origin + nextHalf * half;
      if (t >= audio.time - 0.02) audio.musicStep(nextHalf, t, { combo: rhythm.combo, fever: rhythm.fever });
      nextHalf++;
    }
  }
  setInterval(schedule, 25);

  /* ---------- dimensioni e adattamento allo schermo ---------- */
  function padHeight() {
    const pad = $('pad');
    if (!pad.hidden) return pad.getBoundingClientRect().height;
    return 0;
  }
  function resize() {
    const W = window.innerWidth, H = window.innerHeight;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * view.dpr);
    canvas.height = Math.round(H * view.dpr);
    view.W = W; view.H = H;
    const padH = padHeight();
    if (padH > 0) {
      const playH = H - padH;
      view.scale = Math.max(0.45, Math.min(playH / 320, W / 560, 2.1));
      view.groundY = H - padH - 6;
    } else {
      view.scale = Math.max(0.5, Math.min(H / 380, W / 600, 2.1));
      view.groundY = H * 0.86;
    }
    const portrait = H > W && matchMedia('(pointer: coarse)').matches;
    if (scene === 'battle' && portrait && !resize.hinted) { $('rotateHint').hidden = false; resize.hinted = true; }
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));

  /* ---------- schermate ---------- */
  const SCREENS = ['screenTitle', 'screenMode', 'screenHelp', 'screenPause', 'screenEnd'];
  function showScreen(id) { SCREENS.forEach(s => { $(s).hidden = s !== id; }); }
  function setPlaying(on) {
    $('hud').hidden = !on;
    $('pad').hidden = !on;
    resize();
  }

  $('btnStart').addEventListener('click', () => {
    audio.init();               // gesto dell'utente: qui l'audio dei telefoni si sblocca
    audio.sfx('click');
    scene = 'mode';
    showScreen('screenMode');
  });
  document.querySelectorAll('.mode[data-mode]').forEach(b => b.addEventListener('click', () => {
    audio.init();
    startBattle(b.dataset.mode);
  }));
  $('btnHelp').addEventListener('click', () => { audio.sfx('click'); scene = 'help'; showScreen('screenHelp'); });
  document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => {
    audio.sfx('click');
    if (scene === 'help') { scene = 'mode'; showScreen('screenMode'); }
    else { scene = 'title'; showScreen('screenTitle'); }
  }));
  $('btnPause').addEventListener('click', () => pause());
  $('btnResume').addEventListener('click', () => resume());
  $('btnRestart').addEventListener('click', () => startBattle(mode));
  $('btnToMenu').addEventListener('click', toMenu);
  $('btnAgain').addEventListener('click', () => startBattle(mode));
  $('btnEndMenu').addEventListener('click', toMenu);

  function toMenu() {
    scene = 'mode';
    battle = new T.Battle('menu', null, {});
    setPlaying(false);
    showScreen('screenMode');
  }

  function startBattle(m) {
    mode = m;
    battle = new T.Battle(m, audio, { banner: banner, end: onEnd, beatDur: rhythm.beat });
    showScreen(null);
    scene = 'battle';
    setPlaying(true);
    useAudioClock = audio.running;
    rhythm.reset(songTime() + 1.0);
    nextHalf = 0;
    train.n = 0; train.sum = 0; train.last = null;
    $('trainInfo').hidden = m !== 'training';
    $('progress').hidden = m !== 'campaign';
    $('bossBar').hidden = true;
    buildStatus();
    updateSlots(true);
    updateLegend();
    banner(battle.level.name, 'small');
    setTimeout(() => { if (scene === 'battle') banner(m === 'training' ? 'Suona a tempo!' : 'Ascolta… e suona!', 'small'); }, 1500);
  }

  function pause() {
    if (scene !== 'battle') return;
    pausedPos = beatPos();
    scene = 'paused';
    showScreen('screenPause');
  }
  function resume() {
    if (scene !== 'paused') return;
    audio.unlock();
    useAudioClock = audio.running;
    const b0 = Math.ceil(pausedPos);
    rhythm.origin = songTime() + 0.9 - b0 * rhythm.beat;
    rhythm.seq = [];
    nextHalf = b0 * 2;
    scene = 'battle';
    showScreen(null);
    updateSlots(true);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pause(); audio.suspend(); }
  });

  function onEnd(result, stats) {
    scene = 'end';
    const s = rhythm.stats;
    const acc = s.hits ? Math.round(100 * (s.perfect + s.good * 0.75 + s.ok * 0.45) / s.hits) : 0;
    $('endTitle').textContent = result === 'won' ? 'VITTORIA!' : 'LA TRIBÙ È CADUTA';
    $('endText').textContent = result === 'won'
      ? 'Zannagrigia è stata sconfitta. La Valle del Fumo è sicura per la tribù.'
      : 'I tamburi tacciono… Riprova: ascolta il battito e usa DIFESA quando vedi il segnale «!».';
    $('endStats').innerHTML =
      stat(acc + '%', 'Precisione') + stat(s.commands, 'Comandi') + stat(s.maxCombo, 'Catena max') +
      stat(s.perfect, 'Colpi perfetti') + stat(stats.kills, 'Nemici sconfitti') + stat(stats.dmgTaken, 'Danni subiti');
    showScreen('screenEnd');
  }
  function stat(v, l) { return '<div><b>' + v + '</b><span>' + l + '</span></div>'; }

  /* ---------- input ---------- */
  const KEYMAP = {
    KeyA: 'TA', KeyJ: 'TA', ArrowLeft: 'TA',
    KeyS: 'TUM', KeyK: 'TUM', ArrowDown: 'TUM',
    KeyD: 'KA', KeyL: 'KA', ArrowRight: 'KA',
    KeyF: 'PON', Semicolon: 'PON', ArrowUp: 'PON'
  };
  const drumBtns = {};
  document.querySelectorAll('.drum').forEach(btn => {
    const d = btn.dataset.drum;
    drumBtns[d] = btn;
    const fire = e => { if (e.cancelable) e.preventDefault(); playDrum(d); };
    if (window.PointerEvent) btn.addEventListener('pointerdown', fire);
    else { btn.addEventListener('touchstart', fire, { passive: false }); btn.addEventListener('mousedown', fire); }
    btn.addEventListener('contextmenu', e => e.preventDefault());
  });
  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (scene === 'battle') pause(); else if (scene === 'paused') resume();
      return;
    }
    const d = KEYMAP[e.code];
    if (d && scene === 'battle') { e.preventDefault(); playDrum(d); }
  });
  // iOS: niente zoom con doppio tocco o pizzico durante il gioco
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('dblclick', e => e.preventDefault());
  // qualunque gesto riprova a sbloccare l'audio se il sistema l'ha sospeso
  ['pointerdown', 'touchend', 'keydown'].forEach(ev => window.addEventListener(ev, () => {
    if (audio.ctx && !audio.running) audio.unlock();
  }, { passive: true }));

  function playDrum(d) {
    if (scene !== 'battle') return;
    if (!audio.running) { audio.unlock(); }
    syncClock();
    const res = battle.state === 'play' ? rhythm.hit(d, songTime()) : null;
    const bad = res && (res.type === 'miss' || res.type === 'interrupt' || res.type === 'double');
    audio.drum(d, 0, bad);
    battle.chiefDrum();
    const btn = drumBtns[d];
    btn.classList.remove('hit', 'miss'); void btn.offsetWidth;
    btn.classList.add('hit'); if (bad) btn.classList.add('miss');
    clearTimeout(btn._t); btn._t = setTimeout(() => btn.classList.remove('hit', 'miss'), 110);
    if (res) feedback(res);
  }

  const GRADE_TXT = { perfect: ['PERFETTO!', '#ffe08a'], good: ['BUONO', '#b6e07a'], ok: ['INCERTO', '#f0b060'] };
  function feedback(h) {
    let txt, col;
    switch (h.type) {
      case 'miss': txt = 'FUORI TEMPO'; col = '#ff7a5a'; break;
      case 'interrupt': txt = 'ASCOLTA LA TRIBÙ!'; col = '#ff9a6a'; break;
      case 'double': txt = 'TROPPO VELOCE'; col = '#ff7a5a'; break;
      case 'wrong': txt = 'SEQUENZA ERRATA'; col = '#ff9a6a'; break;
      case 'restart': txt = 'SEQUENZA ERRATA'; col = '#ff9a6a'; break;
      default: txt = GRADE_TXT[h.grade][0]; col = GRADE_TXT[h.grade][1];
    }
    rating(txt, col);
    if (mode === 'training' && h.type !== 'interrupt') {
      const ms = Math.round(h.err * 1000);
      train.n++; train.sum += Math.abs(ms); train.last = ms;
      $('trainInfo').innerHTML = 'Ultimo colpo: <b>' + (ms > 0 ? '+' : '') + ms + ' ms</b> ' +
        (Math.abs(ms) < 25 ? '(centrato)' : ms > 0 ? '(in ritardo)' : '(in anticipo)') +
        '<br>Scarto medio: ' + Math.round(train.sum / train.n) + ' ms';
    }
    if (h.type === 'command') {
      battle.command(h);
      const start = h.respStart;
      for (let i = 0; i < 4; i++) audio.chant(h.command.seq[i], rhythm.origin + (start + i) * rhythm.beat, h.fever);
      banner(h.command.name + '!', '');
      if (h.fever && !feedback.fever) { setTimeout(() => banner('FURORE!', 'boss'), 450); audio.sfx('fever'); }
      feedback.fever = h.fever;
      updateSlots(true, h.hits);
    } else updateSlots(true);
    updateLegend();
  }

  function onRhythmEvent(type, data) {
    if (type === 'break') {
      if (data.combo >= 2 && scene === 'battle') { rating('CATENA SPEZZATA', '#ff9a6a'); audio.sfx('break'); }
      feedback.fever = false;
      battle.fever = false;
    }
    if (type === 'lost') { updateSlots(true); updateLegend(); }
  }

  /* ---------- HUD ---------- */
  function banner(text, cls) {
    const b = $('banner');
    b.className = ''; void b.offsetWidth;
    b.textContent = text;
    b.className = 'show ' + (cls || '');
  }
  function rating(text, col) {
    const r = $('rating');
    r.className = ''; void r.offsetWidth;
    r.textContent = text; r.style.color = col;
    r.className = 'show';
  }

  const ICON = { spear: '🗡', sling: '🪨', chief: '🥁' };
  function buildStatus() {
    $('tribeStatus').innerHTML = battle.units.map(u => '<div class="u" title="' + u.role + '">' + (ICON[u.role] || '•') + '<i><b></b></i></div>').join('');
  }
  function updateStatus() {
    const els = $('tribeStatus').children;
    battle.units.forEach((u, i) => {
      const el = els[i]; if (!el) return;
      el.classList.toggle('dead', u.dead);
      el.querySelector('b').style.width = Math.round(100 * u.hp / u.max) + '%';
    });
  }

  const slotEls = Array.prototype.slice.call(document.querySelectorAll('#slots span'));
  let slotsResp = false, lastRespBeat = null;
  function updateSlots(force, hits) {
    const seq = hits || rhythm.seq;
    slotsResp = false;
    $('slots').classList.remove('resp');
    slotEls.forEach((el, i) => {
      const h = seq[i];
      el.className = h ? ('on ' + h.drum + (h.grade === 'perfect' ? ' perfect' : '')) : '';
      el.textContent = h ? h.drum : '';
    });
  }
  function hudFrame(pos) {
    // durante la risposta della tribù gli slot mostrano i battiti da ascoltare
    const r = rhythm.resp;
    const b = Math.floor(pos + 0.0);
    if (r && b >= r.start && b < r.end) {
      if (!slotsResp || lastRespBeat !== b) {
        slotsResp = true; lastRespBeat = b;
        $('slots').classList.add('resp');
        const cmd = T.COMMANDS.find(c => c.id === r.cmd);
        slotEls.forEach((el, i) => { el.className = i === b - r.start ? 'beat' : ''; el.textContent = cmd.seq[i]; });
      }
    } else if (slotsResp) { updateSlots(true); }

    const lbl = $('comboLabel');
    const txt = rhythm.fever ? 'FURORE! ×' + rhythm.combo : rhythm.combo > 1 ? 'Catena ×' + rhythm.combo : '';
    if (lbl.textContent !== txt) { lbl.textContent = txt; lbl.className = rhythm.fever ? 'fever' : ''; }
    updateStatus();
    if (mode === 'campaign') {
      $('progressFill').style.width = Math.round(battle.progress() * 100) + '%';
      const boss = battle.boss();
      $('bossBar').hidden = !boss || boss.dead;
      if (boss) $('bossFill').style.width = Math.max(0, 100 * boss.hp / boss.max) + '%';
    }
  }

  function legendHtml(compact) {
    return T.COMMANDS.map(c => '<div class="' + (compact ? 'lg' : 'cmd-row') + '" data-id="' + c.id + '"><strong>' + c.name + '</strong>' +
      c.seq.map(d => '<span class="chip ' + d + '">' + d + '</span>').join('') + (compact ? '' : '<em>' + c.desc + '</em>') + '</div>').join('');
  }
  $('legend').innerHTML = legendHtml(true);
  $('helpCommands').innerHTML = legendHtml(false);
  function updateLegend() {
    const seq = rhythm.seq;
    document.querySelectorAll('#legend .lg').forEach(el => {
      const c = T.COMMANDS.find(x => x.id === el.dataset.id);
      const cand = seq.length > 0 && seq.every((h, i) => c.seq[i] === h.drum);
      el.classList.toggle('cand', cand);
      el.classList.toggle('dim', seq.length > 0 && !cand);
      el.querySelectorAll('.chip').forEach((ch, i) => ch.classList.toggle('done', cand && i < seq.length));
    });
  }

  /* ---------- ciclo principale ---------- */
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    try {
      if (scene === 'battle') {
        const st = songTime();
        rhythm.update(st);
        const pos = rhythm.beatPos(st);
        const cur = Math.floor(pos);
        while (battle.lastBeat < cur) battle.onBeat(battle.lastBeat + 1);
        battle.update(dt, pos);
        hudFrame(pos);
        schedule();
      } else if (scene === 'end') {
        battle.update(dt, battle.beatNow + dt / rhythm.beat);
      } else if (scene !== 'paused') {
        battle.update(dt, (battle.t + dt) * 2);
      }
      battle.render(g, view);
    } catch (err) {
      const b = $('errorBox'); b.hidden = false; b.textContent = 'Errore: ' + err.message;
      throw err;
    }
  }

  resize();
  requestAnimationFrame(frame);

  /* Accesso per i test automatici: suona una sequenza a tempo passando dalla tastiera vera. */
  window.__tambora = {
    get scene() { return scene; }, get battle() { return battle; }, rhythm: rhythm, audio: audio,
    get usingAudioClock() { return useAudioClock; },
    playSeq(seq, offsetMs) {
      const pos = beatPos();
      let start = rhythm.expectedStart !== null && rhythm.expectedStart > pos + 0.15 ? rhythm.expectedStart : Math.ceil(pos + 0.4);
      const codes = { TA: 'KeyA', TUM: 'KeyS', KA: 'KeyD', PON: 'KeyF' };
      return new Promise(res => {
        seq.forEach((d, i) => {
          const due = (rhythm.origin + (start + i) * rhythm.beat - songTime()) * 1000 + (typeof offsetMs === 'function' ? offsetMs(i) : (offsetMs || 0));
          setTimeout(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: codes[d], key: d, bubbles: true }));
            if (i === seq.length - 1) setTimeout(res, 30);
          }, Math.max(0, due));
        });
      });
    }
  };
})();
