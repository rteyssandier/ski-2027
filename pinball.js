/* Petit flipper jouable dans une dialog. Ouvert par window.openPinball(). */
(function(){
  const W = 360, H = 560, R = 8, G = 900, DT = 1 / 480;
  const C = {pink: "#ff4d8d", violet: "#8b5cf6", cyan: "#22d3ee", lime: "#a3e635", sun: "#ffd84d"};
  let dlg, cv, ctx, raf = 0, last = 0, acc = 0, st, keys = {L: false, R: false, charge: false};

  const WALLS = [
    [322, 215, 322, 520], [322, 520, 350, 520], [350, 190, 350, 520],      // couloir de lancement
    [10, 190, 10, 430], [10, 430, 100, 500],          // côté gauche + guide
    [322, 215, 322, 430], [322, 430, 232, 500]        // guide droit
  ];
  const BUMPERS = [{x: 112, y: 205, r: 22, c: "#34d399", pts: 150, kind: "pine"}, {x: 238, y: 205, r: 22, c: "#34d399", pts: 150, kind: "pine"}, {x: 175, y: 285, r: 26, c: "#ff8a3d", pts: 500, kind: "chalet"}, {x: 175, y: 150, r: 16, c: C.cyan, pts: 250, kind: "snow"}, {x: 112, y: 395, r: 15, c: "#e2e8f0", pts: 100, kind: "snowman"}, {x: 250, y: 380, r: 15, c: "#e2e8f0", pts: 100, kind: "snowman"}];
  const RAMPS = [
    {p0: {x: 50, y: 345}, p1: {x: 28, y: 190}, p2: {x: 125, y: 118}, rad: 15, pts: 1000, col: C.pink, dur: 1.0},
    {p0: {x: 297, y: 350}, p1: {x: 300, y: 200}, p2: {x: 232, y: 122}, rad: 15, pts: 750, col: C.sun, dur: 0.9}
  ];
  let puffs = [];
  const GATES = [{x: 110, y: 92}, {x: 175, y: 70}, {x: 240, y: 92}];
  const flakes = Array.from({length: 40}, () => ({x: Math.random() * W, y: Math.random() * H, s: 0.4 + Math.random() * 1.2, r: 0.8 + Math.random() * 1.6}));
  let scores = {}, tableMissing = false, poll = 0;
  const FL = [
    {px: 100, py: 500, len: 54, rest: 0.45, up: -0.5, dir: 1, a: 0.5, w: 0},
    {px: 232, py: 500, len: 54, rest: Math.PI - 0.45, up: Math.PI + 0.5, dir: -1, a: Math.PI - 0.5, w: 0}
  ];

  function newBall(){ return {x: 337, y: 500, vx: 0, vy: 0, lane: true, ride: null, cool: 0}; }
  function reset(){
    puffs = []; st = {still: 0, gates: [0, 0, 0], score: 0, balls: 3, ball: newBall(), over: false, flash: BUMPERS.map(() => 0), msg: "Maintiens Espace (ou « Lancer ») puis relâche ⛷️", power: 0};
    FL.forEach(f => { f.a = f.rest; f.w = 0; });
    hud();
  }
  function localBest(){ try{ return +localStorage.getItem("ski2027-flipper") || 0; }catch(e){ return 0; } }
  function best(){ return Math.max(localBest(), (typeof ME !== "undefined" && ME && scores[ME]) || 0); }
  function saveBest(){
    if(!st || !st.score) return;
    try{ if(st.score > localBest()) localStorage.setItem("ski2027-flipper", st.score); }catch(e){}
    if(typeof ME === "undefined" || !ME){ st.msg = (st.msg || "") + " Choisis « Qui suis-je ? » pour enregistrer ton score."; return; }
    if(st.score <= (scores[ME] || 0)) return;
    scores[ME] = st.score; board();
    sb("flipper?on_conflict=name", {method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: {name: ME, best: st.score, updated_at: new Date().toISOString()}})
      .catch(() => { tableMissing = true; board(); });
  }
  async function loadScores(){
    try{
      const rows = await sb("flipper?select=name,best");
      tableMissing = false;
      (rows || []).forEach(r => { scores[r.name] = Math.max(scores[r.name] || 0, r.best); });
    }catch(e){ tableMissing = true; }
    board();
  }
  function board(){
    const el = dlg.querySelector("[data-board]"); if(!el) return;
    const rows = PEOPLE.map(p => [p, scores[p] || 0]).sort((a, b) => b[1] - a[1]);
    const medal = ["🥇", "🥈", "🥉"];
    el.innerHTML = rows.map((r, i) => `<li class="${typeof ME !== "undefined" && r[0] === ME ? "me" : ""}"><span class="rk">${r[1] ? (medal[i] || i + 1) : "–"}</span>${avatar(r[0])}<span class="nm">${r[0]}</span><b>${r[1] || ""}</b></li>`).join("")
      + (tableMissing ? `<li class="warn">Classement partagé indisponible : table « flipper » manquante dans Supabase.</li>` : "");
  }
  function hud(){
    dlg.querySelector("[data-score]").textContent = st.score;
    dlg.querySelector("[data-balls]").textContent = "●".repeat(Math.max(st.balls, 0)) || "–";
    dlg.querySelector("[data-best]").textContent = Math.max(best(), st.score);
  }

  function bounceSeg(b, x1, y1, x2, y2, rad, e, sx, sy, sw){
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    let t = ((b.x - x1) * dx + (b.y - y1) * dy) / l2; t = Math.max(0, Math.min(1, t));
    const cx = x1 + t * dx, cy = y1 + t * dy;
    let nx = b.x - cx, ny = b.y - cy, d = Math.hypot(nx, ny);
    if(d >= rad || d === 0) return false;
    nx /= d; ny /= d;
    b.x += nx * (rad - d); b.y += ny * (rad - d);
    let vsx = 0, vsy = 0;
    if(sw){ const rx = cx - sx, ry = cy - sy; vsx = -sw * ry; vsy = sw * rx; }
    const vn = (b.vx - vsx) * nx + (b.vy - vsy) * ny;
    if(vn < 0){ b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; }
    return true;
  }

  function step(){
    const b = st.ball;
    // flippers
    FL.forEach((f, i) => {
      const on = i === 0 ? keys.L : keys.R, target = on ? f.up : f.rest, sp = 22 * DT;
      const diff = target - f.a;
      const move = Math.abs(diff) <= sp ? diff : Math.sign(diff) * sp;
      f.a += move; f.w = move / DT;
    });
    if(b.waiting) return;
    if(b.cool > 0) b.cool -= DT;
    if(b.ride){
      const r = b.ride; r.t = Math.min(1, r.t + DT / r.def.dur);
      const u = r.t * r.t * (3 - 2 * r.t), q = 1 - u, d = r.def;
      b.x = q * q * d.p0.x + 2 * q * u * d.p1.x + u * u * d.p2.x;
      b.y = q * q * d.p0.y + 2 * q * u * d.p1.y + u * u * d.p2.y;
      r.tx = 2 * q * (d.p1.x - d.p0.x) + 2 * u * (d.p2.x - d.p1.x);
      r.ty = 2 * q * (d.p1.y - d.p0.y) + 2 * u * (d.p2.y - d.p1.y);
      if(Math.random() < 0.5) puffs.push({x: b.x, y: b.y + 6, l: 1});
      if(r.t >= 1){
        const n = Math.hypot(r.tx, r.ty) || 1;
        b.vx = r.tx / n * 520; b.vy = r.ty / n * 520; b.ride = null; b.cool = 0.9;
        st.score += d.pts; st.msg = "⛷️ Saut ! +" + d.pts; hud();
      }
      return;
    }
    b.vy += G * DT;
    const sp = Math.hypot(b.vx, b.vy); if(sp > 1200){ b.vx *= 1200 / sp; b.vy *= 1200 / sp; }
    b.x += b.vx * DT; b.y += b.vy * DT;
    // arche du haut
    const cx = 180, cy = 190, ar = 170, dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
    if(b.y < cy && d > ar - R){
      const nx = -dx / d, ny = -dy / d;
      b.x = cx + dx / d * (ar - R); b.y = cy + dy / d * (ar - R);
      const vn = b.vx * nx + b.vy * ny;
      if(vn < 0){ b.vx -= 1.5 * vn * nx; b.vy -= 1.5 * vn * ny; }
    }
    // mur droit au-dessus du couloir (le cercle suffit) ; murs fixes
    WALLS.forEach(w => bounceSeg(b, w[0], w[1], w[2], w[3], R, 0.45));
    // murs latéraux simples sous l'arche (côté gauche déjà en WALLS), plafond de sécurité
    if(b.x < 10 + R && b.y >= cy){ b.x = 10 + R; b.vx = Math.abs(b.vx) * 0.5; }
    // bumpers
    BUMPERS.forEach((p, i) => {
      const ddx = b.x - p.x, ddy = b.y - p.y, dd = Math.hypot(ddx, ddy);
      if(dd < p.r + R && dd > 0){
        const nx = ddx / dd, ny = ddy / dd;
        b.x = p.x + nx * (p.r + R); b.y = p.y + ny * (p.r + R);
        const vn = b.vx * nx + b.vy * ny;
        if(vn < 0){ b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny; }
        const s = Math.hypot(b.vx, b.vy), tgt = Math.max(s, 480);
        b.vx = b.vx / s * tgt; b.vy = b.vy / s * tgt;
        st.score += p.pts; st.flash[i] = 1; hud();
      }
    });
    // portes de slalom
    GATES.forEach((g, i) => {
      if(!st.gates[i] && Math.hypot(b.x - g.x, b.y - g.y) < 13){
        st.gates[i] = 1; st.score += 300; st.msg = "Porte ! +300";
        if(st.gates.every(Boolean)){ st.score += 2000; st.gates = [0, 0, 0]; st.msg = "🏁 SLALOM COMPLET ! +2000"; }
        hud();
      }
    });
    // flippers
    FL.forEach(f => {
      const x2 = f.px + Math.cos(f.a) * f.len, y2 = f.py + Math.sin(f.a) * f.len;
      bounceSeg(b, f.px, f.py, x2, y2, R + 6, 0.35, f.px, f.py, f.w);
    });
    if(b.x < 322 && b.lane && b.y < 215) b.lane = false;
    // clapet à sens unique : une fois sortie, la bille est renvoyée vers la table (jamais dans le couloir)
    if(!b.lane) bounceSeg(b, 350, 198, 322, 214, R, 0.3);
    if(!b.ride && b.cool <= 0) RAMPS.forEach(d => {
      if(Math.hypot(b.x - d.p0.x, b.y - d.p0.y) < d.rad + R - 2){ b.ride = {def: d, t: 0, tx: 0, ty: -1}; b.vx = b.vy = 0; st.msg = "⛷️ Rampe !"; }
    });
    // anti-blocage : si la bille ne bouge plus hors du piston, coup de pouce
    if(Math.hypot(b.vx, b.vy) < 25 && !(b.x > 322 && b.y > 470)) st.still += DT; else st.still = 0;
    if(st.still > 1.2){ st.still = 0; b.vy = -320; b.vx = (b.x < 180 ? 1 : -1) * 140; st.msg = "Coup de pouce !"; }
    // perdu
    if(b.y > H + 30){
      st.balls--; saveBest();
      if(st.balls <= 0){ st.over = true; st.msg = "Partie terminée : " + st.score + " pts. Appuie sur Entrée pour rejouer."; }
      else{ st.ball = newBall(); st.msg = "Il reste " + st.balls + " bille" + (st.balls > 1 ? "s" : "") + "."; }
      hud();
    }
  }

  // skieur : (tx,ty) = direction ; ride=1 -> accroupi, en mouvement
  function skier(x, y, tx, ty, col, ride){
    let ex = 1, ey = 0, dx = 0, dy = 1;
    if(ride){ const n = Math.hypot(tx, ty) || 1; ex = tx / n; ey = ty / n; if(ex >= 0){ dx = -ey; dy = ex; } else { dx = ey; dy = -ex; } }
    ctx.save(); ctx.transform(ex, ey, dx, dy, x, y); ctx.scale(1.35, 1.35);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.2; ctx.lineCap = "round";
    const k = ride ? 0.65 : 1;
    ctx.beginPath(); ctx.moveTo(-10, 6); ctx.lineTo(11, 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(ride ? 2 : 0, 5 - 12 * k); ctx.stroke();
    ctx.beginPath(); ctx.arc(ride ? 4 : 0, 5 - 17 * k, 3.6, 0, 7); ctx.fill();
    ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(1, 5 - 9 * k); ctx.lineTo(ride ? -9 : 8, ride ? 3 : 4); ctx.moveTo(1, 5 - 9 * k); ctx.lineTo(ride ? 12 : -8, ride ? 0 : 4); ctx.stroke();
    ctx.restore();
  }
  function pine(x, y, r, c, f){
    ctx.fillStyle = c; ctx.globalAlpha = 0.35 + f * 0.6;
    for(let k = 0; k < 3; k++){
      const w = r * (1.5 - k * 0.35), top = y - r + k * r * 0.55;
      ctx.beginPath(); ctx.moveTo(x, top - r * 0.35); ctx.lineTo(x + w * 0.9, top + r * 0.75); ctx.lineTo(x - w * 0.9, top + r * 0.75); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1; ctx.fillStyle = "#e8f6ff";
    ctx.beginPath(); ctx.moveTo(x, y - r * 1.35); ctx.lineTo(x + r * 0.35, y - r * 0.75); ctx.lineTo(x - r * 0.35, y - r * 0.75); ctx.closePath(); ctx.fill();
  }
  function draw(){
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#0e1b3d"); g.addColorStop(0.6, "#1a2f5e"); g.addColorStop(1, "#0b1020");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // montagnes enneigées
    ctx.fillStyle = "rgba(160,200,255,.13)";
    ctx.beginPath(); ctx.moveTo(10, 400); ctx.lineTo(70, 330); ctx.lineTo(110, 370); ctx.lineTo(180, 300); ctx.lineTo(250, 380); ctx.lineTo(300, 340); ctx.lineTo(322, 400); ctx.lineTo(322, 440); ctx.lineTo(10, 440); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.2)";
    ctx.beginPath(); ctx.moveTo(180, 300); ctx.lineTo(158, 326); ctx.lineTo(172, 322); ctx.lineTo(182, 334); ctx.lineTo(196, 322); ctx.lineTo(205, 326); ctx.closePath(); ctx.fill();
    // neige qui tombe
    ctx.fillStyle = "rgba(255,255,255,.7)";
    flakes.forEach(f => { f.y += f.s; f.x += Math.sin(f.y / 30) * 0.3; if(f.y > H){ f.y = -4; f.x = Math.random() * W; } ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill(); });
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    // contour glacé
    ctx.strokeStyle = "#9fdcff"; ctx.lineWidth = 4; ctx.shadowColor = C.cyan; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(180, 190, 170, Math.PI, 0); ctx.stroke();
    WALLS.forEach(w => { ctx.beginPath(); ctx.moveTo(w[0], w[1]); ctx.lineTo(w[2], w[3]); ctx.stroke(); });
    ctx.globalAlpha = st.ball.lane ? 0.25 : 1; ctx.beginPath(); ctx.moveTo(350, 198); ctx.lineTo(322, 214); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    // rampes : piste + skieur qui attend
    const tm = performance.now() / 1000;
    RAMPS.forEach(d => {
      ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.lineWidth = 7; ctx.setLineDash([2, 9]);
      ctx.beginPath(); ctx.moveTo(d.p0.x, d.p0.y); ctx.quadraticCurveTo(d.p1.x, d.p1.y, d.p2.x, d.p2.y); ctx.stroke(); ctx.setLineDash([]);
      const riding = st.ball.ride && st.ball.ride.def === d;
      if(!riding) skier(d.p0.x, d.p0.y + 3 + Math.sin(tm * 3 + d.p0.x) * 1.5, 1, 0, d.col, 0);
      ctx.fillStyle = "#fff"; ctx.font = "800 10px Inter,system-ui,sans-serif"; ctx.textAlign = "center"; ctx.fillText(d.pts, d.p0.x, d.p0.y + 24);
    });
    // portes de slalom
    GATES.forEach((gt, i) => {
      const on = st.gates[i], col = i === 1 ? "#3b82f6" : C.pink;
      ctx.strokeStyle = on ? C.lime : col; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(gt.x - 9, gt.y + 9); ctx.lineTo(gt.x - 9, gt.y - 9); ctx.moveTo(gt.x + 9, gt.y + 9); ctx.lineTo(gt.x + 9, gt.y - 9); ctx.stroke();
      ctx.fillStyle = on ? C.lime : col; ctx.beginPath(); ctx.moveTo(gt.x - 9, gt.y - 9); ctx.lineTo(gt.x - 1, gt.y - 5); ctx.lineTo(gt.x - 9, gt.y - 1); ctx.fill();
      ctx.beginPath(); ctx.moveTo(gt.x + 9, gt.y - 9); ctx.lineTo(gt.x + 17, gt.y - 5); ctx.lineTo(gt.x + 9, gt.y - 1); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "700 9px Inter,system-ui,sans-serif"; ctx.textAlign = "center"; ctx.fillText("300", gt.x + 4, gt.y + 20);
    });
    // bumpers : sapins, chalet, boule de neige
    BUMPERS.forEach((p, i) => {
      const f = st.flash[i]; st.flash[i] = Math.max(0, f - 0.06);
      ctx.shadowColor = p.c; ctx.shadowBlur = 8 + f * 18;
      if(p.kind === "pine") pine(p.x, p.y + 4, p.r, p.c, f);
      else if(p.kind === "chalet"){
        ctx.globalAlpha = 0.4 + f * 0.6; ctx.fillStyle = p.c;
        ctx.fillRect(p.x - 18, p.y - 4, 36, 22);
        ctx.fillStyle = "#7c3f12"; ctx.beginPath(); ctx.moveTo(p.x - 24, p.y - 2); ctx.lineTo(p.x, p.y - 24); ctx.lineTo(p.x + 24, p.y - 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(p.x - 14, p.y - 10); ctx.lineTo(p.x, p.y - 24); ctx.lineTo(p.x + 14, p.y - 10); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }else if(p.kind === "snowman"){
        ctx.globalAlpha = 0.55 + f * 0.45; ctx.fillStyle = "#eef6ff";
        ctx.beginPath(); ctx.arc(p.x, p.y + 4, p.r * 0.8, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(p.x, p.y - 8, p.r * 0.5, 0, 7); ctx.fill();
        ctx.fillStyle = "#1f2937"; ctx.fillRect(p.x - 6, p.y - 19, 12, 5); ctx.fillRect(p.x - 4, p.y - 25, 8, 7);
        ctx.fillStyle = "#ff8a3d"; ctx.beginPath(); ctx.moveTo(p.x, p.y - 8); ctx.lineTo(p.x + 7, p.y - 7); ctx.lineTo(p.x, p.y - 6); ctx.fill();
        ctx.globalAlpha = 1;
      }else{
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + f * 4, 0, 7); ctx.fillStyle = "#eaf6ff"; ctx.globalAlpha = 0.45 + f * 0.5; ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = p.c; ctx.lineWidth = 3; ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#fff"; ctx.font = "800 12px Inter,system-ui,sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(p.pts, p.x, p.kind === "pine" ? p.y + 12 : p.kind === "chalet" ? p.y + 9 : p.kind === "snowman" ? p.y + 20 : p.y);
    });
    // skis (flippers)
    FL.forEach(f => {
      ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(f.px + Math.cos(f.a) * f.len, f.py + Math.sin(f.a) * f.len);
      ctx.strokeStyle = f.dir > 0 ? C.pink : C.sun; ctx.lineWidth = 12; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 8; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(f.px, f.py, 4, 0, 7); ctx.fillStyle = "#0b1020"; ctx.fill();
    });
    // lanceur
    const pw = keys.charge ? st.power : 0;
    ctx.fillStyle = C.lime; ctx.fillRect(326, 512 + pw * 6, 22, 5);
    // boule de neige
    const b = st.ball;
    puffs = puffs.filter(p => (p.l -= 0.04) > 0);
    puffs.forEach(p => { ctx.fillStyle = "rgba(255,255,255," + (p.l * 0.6) + ")"; ctx.beginPath(); ctx.arc(p.x, p.y, 2 + (1 - p.l) * 4, 0, 7); ctx.fill(); });
    if(b.ride){ skier(b.x, b.y, b.ride.tx, b.ride.ty, b.ride.def.col, 1); }
    else{
    ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, 7);
    const bg = ctx.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, R); bg.addColorStop(0, "#fff"); bg.addColorStop(1, "#b9d4ee");
    ctx.fillStyle = bg; ctx.fill();
    }
    if(keys.charge){ ctx.fillStyle = "rgba(255,255,255,.15)"; ctx.fillRect(354, 300, 4, 200); ctx.fillStyle = C.lime; ctx.fillRect(354, 500 - 200 * st.power, 4, 200 * st.power); }
    dlg.querySelector("[data-msg]").textContent = st.msg;
  }

  function frame(t){
    raf = requestAnimationFrame(frame);
    if(!last) last = t;
    acc += Math.min((t - last) / 1000, 0.05); last = t;
    if(keys.charge) st.power = Math.min(1, st.power + 0.012);
    while(acc >= DT){ if(!st.over) step(); acc -= DT; }
    draw();
  }

  function launch(){
    const b = st.ball;
    if(!keys.charge) return;
    keys.charge = false;
    if(b.lane && b.y > 480 && Math.abs(b.vy) < 60){ b.vy = -(900 + 260 * st.power); st.msg = ""; }
    st.power = 0;
  }
  function charge(){
    if(st.over){ reset(); return; }
    const b = st.ball;
    if(b.lane && b.y > 480){ keys.charge = true; st.power = 0; }
  }

  const KEY = {ArrowLeft: "L", KeyZ: "L", KeyQ: "L", ArrowRight: "R", KeyM: "R", KeyP: "R"};
  function onKey(e, down){
    if(!dlg.open) return;
    if(KEY[e.code]){ keys[KEY[e.code]] = down; e.preventDefault(); }
    else if(e.code === "Space" || e.code === "ArrowDown"){ e.preventDefault(); if(e.repeat) return; down ? charge() : launch(); }
    else if(e.code === "Enter" && down && st.over){ e.preventDefault(); reset(); }
  }

  function build(){
    dlg = document.createElement("dialog");
    dlg.className = "who-dialog pin-dialog"; dlg.setAttribute("aria-labelledby", "pin-title");
    dlg.innerHTML = `<form method="dialog">
      <div class="pin-top"><h2 id="pin-title">Flipper ⛷️</h2><button class="btn ghost" value="close" aria-label="Fermer le flipper">Fermer</button></div>
      <div class="pin-hud"><span>Score <b data-score>0</b></span><span data-balls aria-label="Billes restantes"></span><span>Record <b data-best>0</b></span></div>
      <div class="pin-wrap"><canvas class="pin-cv" aria-label="Table de flipper" role="img"></canvas><aside class="pin-board"><h3>🏆 Classement</h3><ol data-board></ol></aside></div>
      <p class="small pin-msg" data-msg role="status"></p>
      <div class="pin-ctl">
        <button type="button" class="btn" data-b="L" aria-label="Flipper gauche">◀</button>
        <button type="button" class="btn ghost" data-b="launch">Lancer</button>
        <button type="button" class="btn" data-b="R" aria-label="Flipper droit">▶</button>
      </div>
      <p class="small pin-help">Clavier : ← → (ou Z / M) pour les flippers, Espace pour lancer.</p>
    </form>`;
    document.body.appendChild(dlg);
    cv = dlg.querySelector("canvas");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = W * dpr; cv.height = H * dpr;
    ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
    dlg.querySelectorAll("[data-b]").forEach(b => {
      const k = b.dataset.b;
      const down = e => { e.preventDefault(); b.setPointerCapture && b.setPointerCapture(e.pointerId); k === "launch" ? charge() : (keys[k] = true); };
      const up = e => { e.preventDefault(); k === "launch" ? launch() : (keys[k] = false); };
      b.addEventListener("pointerdown", down); b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up);
      b.addEventListener("contextmenu", e => e.preventDefault());
    });
    document.addEventListener("keydown", e => onKey(e, true));
    document.addEventListener("keyup", e => onKey(e, false));
    dlg.addEventListener("close", () => { clearInterval(poll); cancelAnimationFrame(raf); raf = 0; keys.L = keys.R = keys.charge = false; saveBest(); });
    dlg.addEventListener("click", e => { if(e.target === dlg) dlg.close(); });
  }

  window.__pinball = () => st;
  window.openPinball = function(){
    if(!dlg) build();
    reset(); board(); loadScores(); clearInterval(poll); poll = setInterval(loadScores, 8000);
    dlg.showModal();
    last = 0; acc = 0;
    if(!raf) raf = requestAnimationFrame(frame);
  };
})();
