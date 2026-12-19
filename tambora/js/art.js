/* TAMBORA – disegno procedurale (paesaggio paleolitico e personaggi).
   Coordinate dei personaggi: x orizzontale, y=0 è il suolo, valori negativi verso l'alto. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;

  function hash(i) {
    let x = Math.imul(i | 0, 374761393) ^ 0x9e3779b9;
    x = Math.imul(x ^ (x >>> 13), 1274126177);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }
  function ell(g, x, y, rx, ry, fill) { g.beginPath(); g.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, TAU); g.fillStyle = fill; g.fill(); }
  function circ(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, Math.abs(r), 0, TAU); g.fillStyle = fill; g.fill(); }
  function seg(g, x1, y1, x2, y2, w, col) {
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
    g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.stroke();
  }

  /* ================= PAESAGGIO ================= */
  const Scene = {
    sky(g, W, H, groundY, fever) {
      const gr = g.createLinearGradient(0, 0, 0, groundY);
      gr.addColorStop(0, fever ? '#3b1530' : '#24152b');
      gr.addColorStop(0.45, fever ? '#a5392a' : '#7b3a2f');
      gr.addColorStop(0.8, '#d77a3a');
      gr.addColorStop(1, '#efb05a');
      g.fillStyle = gr; g.fillRect(0, 0, W, groundY + 2);
      const sx = W * 0.72, sy = groundY * 0.55, r = Math.max(24, groundY * 0.11);
      const glow = g.createRadialGradient(sx, sy, r * 0.3, sx, sy, r * 3.2);
      glow.addColorStop(0, 'rgba(255,220,140,0.55)'); glow.addColorStop(1, 'rgba(255,200,120,0)');
      g.fillStyle = glow; g.fillRect(sx - r * 3.2, sy - r * 3.2, r * 6.4, r * 6.4);
      circ(g, sx, sy, r, '#ffd98e');
    },

    ridge(g, camX, factor, W, groundY, scale, baseH, amp, freq, seed, color) {
      g.fillStyle = color; g.beginPath(); g.moveTo(0, groundY + 2);
      for (let sx = 0; sx <= W + 10; sx += 10) {
        const wx = sx / scale + camX * factor;
        const h = baseH + amp * (0.5 * Math.sin(wx * freq + seed) + 0.3 * Math.sin(wx * freq * 2.3 + seed * 2) + 0.2 * Math.sin(wx * freq * 5.1 + seed * 3));
        g.lineTo(sx, groundY - h * scale);
      }
      g.lineTo(W + 10, groundY + 2); g.closePath(); g.fill();
    },

    volcano(g, camX, W, groundY, scale, t, pulse) {
      const x = (1100 - camX * 0.06) * scale, base = groundY - 40 * scale, h = 250 * scale, w = 230 * scale;
      if (x < -w * 2 || x > W + w * 2) return;
      // fumo
      for (let i = 0; i < 9; i++) {
        const k = ((t * 0.08 + i / 9) % 1);
        const px = x + Math.sin(i * 2.1 + t * 0.3) * 14 * scale + k * 60 * scale;
        const py = base - h - k * 170 * scale;
        g.globalAlpha = 0.35 * (1 - k);
        circ(g, px, py, (18 + k * 50) * scale, '#4a3a3f');
      }
      g.globalAlpha = 1;
      g.fillStyle = '#3a2228';
      g.beginPath(); g.moveTo(x - w, base); g.lineTo(x - w * 0.18, base - h); g.lineTo(x + w * 0.18, base - h); g.lineTo(x + w, base); g.closePath(); g.fill();
      // lava che pulsa col ritmo
      g.globalAlpha = 0.55 + 0.35 * pulse;
      g.fillStyle = '#ff6a2a';
      g.beginPath(); g.moveTo(x - w * 0.18, base - h); g.lineTo(x + w * 0.18, base - h);
      g.lineTo(x + w * 0.06, base - h + 14 * scale); g.lineTo(x - w * 0.02, base - h * 0.55); g.lineTo(x - w * 0.08, base - h + 12 * scale); g.closePath(); g.fill();
      g.globalAlpha = 1;
    },

    trees(g, camX, W, groundY, scale, t) {
      const f = 0.35, tile = 70, off = camX * f;
      const i0 = Math.floor(off / tile) - 2, i1 = Math.ceil((off + W / scale) / tile) + 2;
      for (let i = i0; i <= i1; i++) {
        if (hash(i) > 0.55) continue;
        const wx = i * tile + hash(i + 99) * 40;
        const sx = (wx - off) * scale, h = (60 + hash(i + 7) * 60) * scale, base = groundY - 18 * scale;
        const sway = Math.sin(t * 1.3 + i) * 2 * scale;
        g.fillStyle = '#2a1d1d';
        g.fillRect(sx - 2 * scale, base - h * 0.3, 4 * scale, h * 0.3);
        g.fillStyle = hash(i + 3) > 0.5 ? '#2f2622' : '#352a22';
        for (let k = 0; k < 3; k++) {
          const ty = base - h * (0.25 + k * 0.25), tw = (26 - k * 6) * scale;
          g.beginPath(); g.moveTo(sx - tw, ty); g.lineTo(sx + sway, ty - h * 0.42); g.lineTo(sx + tw, ty); g.closePath(); g.fill();
        }
      }
    },

    rocks(g, camX, W, groundY, scale, t) {
      const f = 0.62, tile = 380, off = camX * f;
      const i0 = Math.floor(off / tile) - 1, i1 = Math.ceil((off + W / scale) / tile) + 1;
      for (let i = i0; i <= i1; i++) {
        if (hash(i + 500) > 0.6) continue;
        const sx = (i * tile + hash(i + 31) * 120 - off) * scale, base = groundY - 4 * scale;
        const rw = (90 + hash(i + 4) * 60) * scale, rh = (60 + hash(i + 8) * 40) * scale;
        g.fillStyle = '#4b3328';
        g.beginPath(); g.moveTo(sx - rw * 0.5, base);
        g.quadraticCurveTo(sx - rw * 0.55, base - rh, sx - rw * 0.05, base - rh * 1.05);
        g.quadraticCurveTo(sx + rw * 0.5, base - rh * 0.95, sx + rw * 0.55, base);
        g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,220,170,0.07)';
        g.beginPath(); g.ellipse(sx - rw * 0.1, base - rh * 0.6, rw * 0.32, rh * 0.28, -0.3, 0, TAU); g.fill();
        // pittura rupestre
        const kind = Math.floor(hash(i + 77) * 3);
        g.save(); g.translate(sx - rw * 0.05, base - rh * 0.55); g.scale(scale, scale);
        g.globalAlpha = 0.75;
        if (kind === 0) Scene.paintBison(g); else if (kind === 1) Scene.paintHands(g); else Scene.paintHunt(g);
        g.restore();
      }
    },

    paintBison(g) {
      g.fillStyle = '#b5482a';
      g.beginPath(); g.ellipse(0, 0, 18, 9, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(-14, -4, 9, 8, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(-20, 1, 5, 4, 0, 0, TAU); g.fill();
      seg(g, -10, 6, -11, 15, 2.5, '#b5482a'); seg(g, -4, 7, -4, 15, 2.5, '#b5482a');
      seg(g, 8, 6, 9, 15, 2.5, '#b5482a'); seg(g, 14, 5, 16, 14, 2.5, '#b5482a');
      seg(g, -18, -10, -22, -15, 2, '#2a1a14');
      g.fillStyle = '#2a1a14'; g.beginPath(); g.ellipse(-2, -6, 10, 3, 0, 0, TAU); g.fill();
    },
    paintHands(g) {
      [[-12, 0, '#c45a2e'], [6, -4, '#e6d4b0'], [20, 4, '#c45a2e']].forEach(h => {
        g.save(); g.translate(h[0], h[1]); g.fillStyle = h[2];
        g.beginPath(); g.ellipse(0, 3, 5, 6, 0, 0, TAU); g.fill();
        for (let k = 0; k < 5; k++) { const a = -2.4 + k * 0.42; seg(g, 0, 0, Math.cos(a) * 10, Math.sin(a) * 10, 2.6, h[2]); }
        g.restore();
      });
    },
    paintHunt(g) {
      const c = '#a8452a';
      for (let k = 0; k < 3; k++) {
        const x = -24 + k * 11;
        circ(g, x, -10, 2.5, c); seg(g, x, -8, x, 0, 2, c);
        seg(g, x, 0, x - 3, 7, 2, c); seg(g, x, 0, x + 3, 7, 2, c);
        seg(g, x - 4, -5, x + 6, -9, 1.5, c);
      }
      g.fillStyle = c; g.beginPath(); g.ellipse(18, -2, 10, 5, 0, 0, TAU); g.fill();
      seg(g, 10, -4, 6, -10, 1.5, c); seg(g, 12, 2, 12, 8, 1.6, c); seg(g, 24, 2, 25, 8, 1.6, c);
    },

    /* suolo in coordinate di mondo (la trasformazione è già applicata) */
    ground(g, camX, viewW, depth) {
      const gr = g.createLinearGradient(0, 0, 0, depth);
      gr.addColorStop(0, '#6b4528'); gr.addColorStop(0.15, '#523420'); gr.addColorStop(1, '#2a1a10');
      g.fillStyle = gr; g.fillRect(camX - 20, 0, viewW + 40, depth);
      g.fillStyle = '#7d5a35'; g.fillRect(camX - 20, -2, viewW + 40, 4);
      const tile = 46, i0 = Math.floor(camX / tile) - 1, i1 = Math.ceil((camX + viewW) / tile) + 1;
      for (let i = i0; i <= i1; i++) {
        const x = i * tile + hash(i) * 30, r = hash(i + 13);
        if (r < 0.35) {           // ciuffi d'erba secca
          g.strokeStyle = '#a07a3c'; g.lineWidth = 1.5;
          for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + k * 2, 0); g.lineTo(x + k * 3.5, -7 - hash(i + k) * 6); g.stroke(); }
        } else if (r < 0.5) {     // sassi
          ell(g, x, 6 + hash(i + 2) * 10, 6 + hash(i + 5) * 6, 3.5, '#3d2a1d');
        } else if (r < 0.56) {    // ossa
          g.save(); g.translate(x, 10 + hash(i + 3) * 12); g.rotate(hash(i + 9) * 3);
          seg(g, -8, 0, 8, 0, 2.5, '#d9ccb0'); circ(g, -8, -1.5, 2, '#d9ccb0'); circ(g, -8, 1.5, 2, '#d9ccb0'); circ(g, 8, -1.5, 2, '#d9ccb0'); circ(g, 8, 1.5, 2, '#d9ccb0');
          g.restore();
        }
      }
    },

    bonfire(g, x, t) {
      // pietre, legna e fiamme
      for (let k = 0; k < 6; k++) ell(g, x - 20 + k * 8, -2, 5, 4, '#4a3b30');
      seg(g, x - 16, -4, x + 14, -10, 5, '#5a3a22'); seg(g, x + 16, -4, x - 12, -11, 5, '#4a2e1a');
      const glow = g.createRadialGradient(x, -20, 4, x, -20, 120);
      glow.addColorStop(0, 'rgba(255,170,60,0.35)'); glow.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = glow; g.fillRect(x - 120, -140, 240, 160);
      const fl = (k, col, s) => {
        const h = (26 + Math.sin(t * 9 + k) * 6) * s;
        g.fillStyle = col; g.beginPath();
        g.moveTo(x - 12 * s, -6); g.quadraticCurveTo(x - 10 * s, -h * 0.6, x + Math.sin(t * 7 + k) * 4, -h);
        g.quadraticCurveTo(x + 12 * s, -h * 0.5, x + 12 * s, -6); g.closePath(); g.fill();
      };
      fl(0, '#e2531f', 1.2); fl(2, '#f59a2c', 0.9); fl(4, '#ffe08a', 0.55);
    },

    tent(g, x) {
      g.fillStyle = '#8a6440';
      g.beginPath(); g.moveTo(x - 40, 0); g.lineTo(x, -62); g.lineTo(x + 40, 0); g.closePath(); g.fill();
      g.fillStyle = '#2a1a10'; g.beginPath(); g.moveTo(x - 9, 0); g.lineTo(x, -26); g.lineTo(x + 9, 0); g.closePath(); g.fill();
      seg(g, x - 6, -58, x - 14, -78, 3, '#5a3a22'); seg(g, x + 6, -58, x + 14, -78, 3, '#5a3a22');
      g.fillStyle = 'rgba(40,20,10,0.35)'; for (let k = 0; k < 5; k++) circ(g, x - 22 + k * 11, -14 - (k % 2) * 16, 3, 'rgba(40,20,10,0.35)');
    },

    totem(g, x, s, t) {
      s = s || 1;
      g.save(); g.translate(x, 0); g.scale(s, s);
      g.fillStyle = '#5a3a22'; g.fillRect(-14, -170, 28, 170);
      const faces = ['#b5482a', '#d8c7a2', '#3d2a1d'];
      for (let k = 0; k < 3; k++) {
        const y = -40 - k * 50;
        g.fillStyle = faces[k]; g.fillRect(-16, y - 22, 32, 40);
        circ(g, -6, y - 6, 4, '#1b120c'); circ(g, 6, y - 6, 4, '#1b120c');
        g.fillStyle = '#1b120c'; g.fillRect(-7, y + 6, 14, 4);
      }
      seg(g, -16, -150, -40, -175, 6, '#d8c7a2'); seg(g, 16, -150, 40, -175, 6, '#d8c7a2');
      g.restore();
    }
  };

  /* ================= PERSONAGGI ================= */
  /* Umano generico: o = {skin, dark, paint, face, s, pose{legA, legB, armF, armB, lean, squash},
     mouth, look, blink, weapon, spearA, mask, antlers, drumHit, shield, flash, crouch} */
  function human(g, x, y, o) {
    const p = o.pose || {};
    g.save();
    g.translate(x, y);
    if (o.rot) { g.translate(0, -10); g.rotate(o.rot); g.translate(0, 10); }
    g.scale((o.s || 1) * (o.face || 1) * (1 + (p.squash || 0) * 0.6), (o.s || 1) * (1 - (p.squash || 0)));
    const skin = o.skin, dark = o.dark;
    const hipY = -24 + (o.crouch || 0) * 6, shY = -45 + (o.crouch || 0) * 8, headY = -64 + (o.crouch || 0) * 9;
    g.rotate(p.lean || 0);

    // gamba posteriore
    const legB = p.legB || 0, legF = p.legA || 0;
    seg(g, -4, hipY, -4 + Math.sin(legB) * 11, -3, 6.5, dark);
    ell(g, -4 + Math.sin(legB) * 11 + 3, -2, 5, 3, dark);
    // braccio posteriore
    const aB = p.armB != null ? p.armB : 1.9;
    seg(g, -3, shY + 2, -3 + Math.cos(aB) * 15, shY + 2 + Math.sin(aB) * 15, 5.5, dark);
    // corpo
    ell(g, 0, (hipY + shY) / 2 + 1, 14, 16, skin);
    ell(g, 4, (hipY + shY) / 2 - 3, 6, 7, 'rgba(255,230,190,0.15)');
    // perizoma di pelle maculata
    g.fillStyle = o.hide || '#c9a46a';
    g.beginPath(); g.moveTo(-14, hipY - 5); g.lineTo(14, hipY - 5); g.lineTo(12, hipY + 7);
    g.lineTo(6, hipY + 3); g.lineTo(1, hipY + 9); g.lineTo(-5, hipY + 3); g.lineTo(-12, hipY + 8); g.closePath(); g.fill();
    circ(g, -6, hipY - 1, 1.8, '#6b4a2a'); circ(g, 5, hipY, 1.6, '#6b4a2a'); circ(g, 9, hipY - 3, 1.2, '#6b4a2a');
    // gamba anteriore
    seg(g, 5, hipY, 5 + Math.sin(legF) * 11, -3, 6.5, skin);
    ell(g, 5 + Math.sin(legF) * 11 + 3, -2, 5, 3, skin);
    // collana di denti
    for (let k = 0; k < 5; k++) {
      const a = 0.35 + k * 0.6, tx = Math.cos(a) * 9 + 1, ty = shY + 2 + Math.sin(a) * 4;
      g.fillStyle = '#efe4cc'; g.beginPath(); g.moveTo(tx - 1.6, ty); g.lineTo(tx + 1.6, ty); g.lineTo(tx, ty + 4); g.closePath(); g.fill();
    }
    // tamburo del capo
    if (o.weapon === 'drum') {
      g.fillStyle = '#7a4a2a'; g.fillRect(8, hipY - 16, 16, 16);
      ell(g, 16, hipY - 16, 8, 3, '#e3cf9f');
      seg(g, 9, hipY - 14, 23, hipY - 2, 1, '#3a2414'); seg(g, 23, hipY - 14, 9, hipY - 2, 1, '#3a2414');
    }
    // testa
    circ(g, 2, headY, 15, skin);
    ell(g, -9, headY + 1, 3, 4.5, dark);  // orecchio
    if (o.mask) {     // maschera di cranio (clan nemico)
      g.fillStyle = '#e8dfca';
      g.beginPath(); g.moveTo(-6, headY - 12); g.quadraticCurveTo(18, headY - 16, 17, headY + 2);
      g.lineTo(14, headY + 12); g.lineTo(2, headY + 12); g.quadraticCurveTo(-4, headY, -6, headY - 12); g.fill();
      ell(g, 10, headY - 3, 3.8, 4.2, '#1b0f0a'); ell(g, 2, headY - 3, 3, 4, '#1b0f0a');
      circ(g, 10.5, headY - 3, 1.5, '#ff4a2a'); circ(g, 2.5, headY - 3, 1.2, '#ff4a2a');
      for (let k = 0; k < 4; k++) g.fillRect(5 + k * 2.6, headY + 7, 1.6, 4);
      // corna
      seg(g, -2, headY - 12, -10, headY - 24, 3, '#d8c7a2'); seg(g, 8, headY - 13, 14, headY - 26, 3, '#d8c7a2');
    } else {
      // pittura del viso: strisce d'ocra e punti bianchi
      g.fillStyle = o.paint || '#b5482a';
      g.fillRect(4, headY + 1, 12, 2.4); g.fillRect(4, headY + 5, 10, 2);
      circ(g, 0, headY - 10, 1.4, '#f1e6cf'); circ(g, 5, headY - 11, 1.4, '#f1e6cf'); circ(g, 10, headY - 10, 1.4, '#f1e6cf');
      // occhi grandi ed espressivi
      const blink = o.blink ? 0.15 : 1, lx = o.look || 0;
      ell(g, 9, headY - 3, 4.2, 5.2 * blink, '#fbf6ea');
      ell(g, 1, headY - 3, 3.3, 4.6 * blink, '#fbf6ea');
      if (!o.blink) {
        circ(g, 9.8 + lx, headY - 2.5, 2.2, '#1a0f08');
        circ(g, 1.8 + lx, headY - 2.5, 1.8, '#1a0f08');
        circ(g, 10.4 + lx, headY - 3.4, 0.7, '#fff');
      }
      if (o.angry) { seg(g, 5, headY - 10, 13, headY - 8, 1.8, '#1a0f08'); }
      // bocca
      if (o.mouth > 0.05) { ell(g, 9, headY + 9, 3.2, 1.5 + o.mouth * 3.5, '#3a120c'); ell(g, 9, headY + 10 + o.mouth * 1.5, 1.8, o.mouth * 1.4, '#c0503a'); }
      else { g.beginPath(); g.arc(9, headY + 7, 3, 0.2, Math.PI - 0.2); g.lineWidth = 1.4; g.strokeStyle = '#3a1a10'; g.stroke(); }
      // capelli raccolti con un osso
      ell(g, -2, headY - 13, 10, 6, o.hair || '#2a1a12');
      ell(g, -4, headY - 20, 5, 5, o.hair || '#2a1a12');
      seg(g, -11, headY - 21, 3, headY - 19, 2.2, '#efe4cc');
    }
    if (o.antlers) {  // copricapo di corna di cervo del capo
      g.strokeStyle = '#d8c39a'; g.lineWidth = 3; g.lineCap = 'round';
      [[-4, -1], [6, 1]].forEach(a => {
        const bx = a[0], d = a[1];
        g.beginPath(); g.moveTo(bx, headY - 12); g.lineTo(bx + d * 6 - 2, headY - 34); g.lineTo(bx + d * 4 - 6, headY - 46); g.stroke();
        g.beginPath(); g.moveTo(bx + d * 3 - 1, headY - 22); g.lineTo(bx + d * 12, headY - 28); g.stroke();
        g.beginPath(); g.moveTo(bx + d * 5 - 2, headY - 32); g.lineTo(bx - d * 4 - 2, headY - 40); g.stroke();
      });
      seg(g, -10, headY - 10, 14, headY - 12, 3.5, '#b5482a');
    }
    // braccio anteriore + arma
    const aF = p.armF != null ? p.armF : 1.2;
    const hx = 6 + Math.cos(aF) * 16, hy = shY + 2 + Math.sin(aF) * 16;
    if (o.weapon === 'spear') {
      const a = o.spearA != null ? o.spearA : -1.1, cx = Math.cos(a), sy = Math.sin(a);
      seg(g, hx - cx * 30, hy - sy * 30, hx + cx * 34, hy + sy * 34, 3, '#8a5a30');
      const tx = hx + cx * 34, ty = hy + sy * 34;
      g.fillStyle = '#9aa0a2';
      g.beginPath(); g.moveTo(tx + cx * 12, ty + sy * 12); g.lineTo(tx - sy * 4.5, ty + cx * 4.5); g.lineTo(tx + sy * 4.5, ty - cx * 4.5); g.closePath(); g.fill();
      seg(g, tx - sy * 3, ty + cx * 3, tx + sy * 3, ty - cx * 3, 2, '#c9a46a');
    } else if (o.weapon === 'club') {
      const a = o.spearA != null ? o.spearA : -1.6, cx = Math.cos(a), sy = Math.sin(a);
      seg(g, hx - cx * 6, hy - sy * 6, hx + cx * 26, hy + sy * 26, 4.5, '#6b4424');
      circ(g, hx + cx * 28, hy + sy * 28, 7, '#7d7f80');
      seg(g, hx + cx * 20, hy + sy * 20, hx + cx * 24, hy + sy * 24, 5, '#c9a46a');
    } else if (o.weapon === 'sling') {
      seg(g, hx, hy, hx + Math.cos(o.slingA || 2) * 12, hy + Math.sin(o.slingA || 2) * 12, 1.4, '#c9a46a');
      if (o.stone !== false) circ(g, hx + Math.cos(o.slingA || 2) * 13, hy + Math.sin(o.slingA || 2) * 13, 3.4, '#8a8c8c');
    }
    seg(g, 6, shY + 2, hx, hy, 5.5, skin);
    circ(g, hx, hy, 3.4, skin);
    if (o.shield) {   // scudo di pelle su telaio di legno
      ell(g, 20, shY + 6, 10, 22, '#6b4424');
      ell(g, 20, shY + 6, 8, 19.5, '#c9a46a');
      g.strokeStyle = '#8a3a22'; g.lineWidth = 1.8; g.beginPath();
      for (let k = 0; k < 18; k++) { const a = k * 0.6, r = k * 0.5; g.lineTo(20 + Math.cos(a) * r * 0.6, shY + 6 + Math.sin(a) * r); }
      g.stroke();
    }
    if (o.flash > 0) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(255,255,255,' + Math.min(0.8, o.flash) + ')';
      g.fillRect(-40, -120, 80, 125);
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
  }

  /* Cinghiale delle steppe */
  function boar(g, x, y, o) {
    g.save(); g.translate(x, y); g.scale(-(o.s || 1), o.s || 1);  // guarda a sinistra
    const step = o.step || 0, sq = o.squash || 0;
    g.scale(1 + sq * 0.5, 1 - sq);
    const legs = [[-22, 0], [-12, Math.PI], [16, Math.PI * 0.5], [26, Math.PI * 1.5]];
    legs.forEach((l, i) => seg(g, l[0], -18, l[0] + Math.sin(step + l[1]) * 6, -2, 6, i % 2 ? '#3a2414' : '#4a2e1a'));
    ell(g, 0, -30, 34, 19, '#5b3a22');
    ell(g, 4, -38, 22, 8, 'rgba(255,220,170,0.08)');
    for (let k = 0; k < 9; k++) seg(g, -20 + k * 5, -46 + Math.abs(k - 4) * 1.2, -22 + k * 5, -54 + Math.abs(k - 4) * 1.5, 2.5, '#2e1c10');
    ell(g, 34, -28, 15, 13, '#5b3a22');
    ell(g, 47, -24, 6, 6, '#7a4e33');
    circ(g, 49, -25, 1.3, '#1b0f0a'); circ(g, 49, -22, 1.3, '#1b0f0a');
    circ(g, 37, -33, 2.4, o.angry ? '#ff5a2a' : '#1b0f0a');
    g.strokeStyle = '#f1e6cf'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(44, -19); g.quadraticCurveTo(54, -20, 52, -32); g.stroke();
    ell(g, 28, -42, 4, 6, '#4a2e1a');
    seg(g, -34, -32, -42, -26 + Math.sin(step * 2) * 3, 2, '#2e1c10');
    if (o.flash > 0) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,255,255,' + Math.min(0.8, o.flash) + ')'; g.fillRect(-60, -70, 130, 75); g.globalCompositeOperation = 'source-over'; }
    g.restore();
  }

  /* Zannagrigia: felino dai denti a sciabola, il boss della valle */
  function tiger(g, x, y, o) {
    g.save(); g.translate(x, y); g.scale(-(o.s || 1), o.s || 1);
    const step = o.step || 0, crouch = o.crouch || 0, sq = o.squash || 0;
    g.scale(1 + sq * 0.4, 1 - sq);
    g.translate(0, crouch * 10);
    const body = '#c08a3e', dark = '#8a5a26';
    // coda
    g.strokeStyle = body; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-50, -52); g.quadraticCurveTo(-80, -70 + Math.sin(step) * 8, -78, -95 + Math.sin(step * 0.7) * 6); g.stroke();
    const legs = [[-38, 0, dark], [28, Math.PI, dark], [-28, Math.PI, body], [38, 0, body]];
    legs.forEach(l => { seg(g, l[0], -40, l[0] + Math.sin(step + l[1]) * 8, -4, 11, l[2]); ell(g, l[0] + Math.sin(step + l[1]) * 8 + 4, -4, 8, 4, l[2]); });
    ell(g, 0, -55, 56, 27, body);
    ell(g, 0, -42, 44, 12, '#e3c48c');
    for (let k = 0; k < 6; k++) { g.fillStyle = '#5a3416'; g.beginPath(); g.moveTo(-36 + k * 13, -80); g.lineTo(-30 + k * 13, -80); g.lineTo(-34 + k * 13, -58); g.closePath(); g.fill(); }
    // testa
    g.save(); g.translate(56, -68); g.rotate(o.headA || 0);
    ell(g, 0, 0, 26, 22, body);
    ell(g, 16, 8, 14, 10, '#e3c48c');
    circ(g, 26, 2, 4, '#2a1408');
    ell(g, 6, -9, 5, 4, '#fff1c8'); circ(g, 7, -9, 2.6, o.angry ? '#ff3a1a' : '#2a1408');
    seg(g, 0, -15, 12, -12, 2.5, '#2a1408');
    g.fillStyle = body; g.beginPath(); g.moveTo(-14, -16); g.lineTo(-6, -30); g.lineTo(0, -16); g.fill();
    // zanne a sciabola
    const open = o.jaw || 0;
    g.fillStyle = '#f6eedb';
    g.beginPath(); g.moveTo(12, 14); g.quadraticCurveTo(14, 34 + open * 6, 9, 42 + open * 6); g.lineTo(8, 14); g.fill();
    g.beginPath(); g.moveTo(22, 14); g.quadraticCurveTo(24, 32 + open * 6, 19, 39 + open * 6); g.lineTo(18, 14); g.fill();
    if (open > 0.1) ell(g, 16, 18 + open * 4, 9, open * 7, '#4a140c');
    g.restore();
    if (o.flash > 0) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,255,255,' + Math.min(0.8, o.flash) + ')'; g.fillRect(-100, -130, 200, 135); g.globalCompositeOperation = 'source-over'; }
    g.restore();
  }

  /* Fantoccio d'allenamento: palo e sacco di pelle imbottito di paglia */
  function dummy(g, x, y, o) {
    g.save(); g.translate(x, y); g.rotate((o.wobble || 0) * 0.25);
    g.fillStyle = '#5a3a22'; g.fillRect(-4, -80, 8, 80);
    seg(g, -24, -62, 24, -66, 6, '#5a3a22');
    ell(g, 0, -60, 20, 26, '#b08a58');
    circ(g, 0, -96, 14, '#b08a58');
    circ(g, -4, -98, 2.5, '#3a2414'); circ(g, 5, -98, 2.5, '#3a2414');
    seg(g, -5, -90, 6, -90, 2, '#3a2414');
    for (let k = 0; k < 4; k++) seg(g, -14, -72 + k * 9, 14, -70 + k * 9, 1.2, '#7a5a34');
    if (o.flash > 0) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,255,255,' + Math.min(0.8, o.flash) + ')'; g.fillRect(-30, -115, 60, 115); g.globalCompositeOperation = 'source-over'; }
    g.restore();
  }

  root.TAMBORA = root.TAMBORA || {};
  root.TAMBORA.Art = { Scene: Scene, human: human, boar: boar, tiger: tiger, dummy: dummy, hash: hash, circ: circ, ell: ell, seg: seg };
})(window);
