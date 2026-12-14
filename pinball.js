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
  const BUMPERS = [{x: 120, y: 190, r: 22, c: C.pink}, {x: 230, y: 190, r: 22, c: C.cyan}, {x: 175, y: 270, r: 22, c: C.violet}];
  const FL = [
    {px: 100, py: 500, len: 60, rest: 0.5, up: -0.45, dir: 1, a: 0.5, w: 0},
    {px: 232, py: 500, len: 60, rest: Math.PI - 0.5, up: Math.PI + 0.45, dir: -1, a: Math.PI - 0.5, w: 0}
  ];

  function newBall(){ return {x: 337, y: 500, vx: 0, vy: 0, lane: true}; }
  function reset(){
    st = {score: 0, balls: 3, ball: newBall(), over: false, flash: [0, 0, 0], msg: "Maintiens Espace (ou « Lancer ») puis relâche", power: 0};
    FL.forEach(f => { f.a = f.rest; f.w = 0; });
    hud();
  }
  function best(){ try{ return +localStorage.getItem("ski2027-flipper") || 0; }catch(e){ return 0; } }
  function saveBest(){ try{ if(st.score > best()) localStorage.setItem("ski2027-flipper", st.score); }catch(e){} }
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
        st.score += 100; st.flash[i] = 1; hud();
      }
    });
    // flippers
    FL.forEach(f => {
      const x2 = f.px + Math.cos(f.a) * f.len, y2 = f.py + Math.sin(f.a) * f.len;
      bounceSeg(b, f.px, f.py, x2, y2, R + 6, 0.35, f.px, f.py, f.w);
    });
    if(b.x < 322 && b.lane && b.y < 215) b.lane = false;
    // perdu
    if(b.y > H + 30){
      st.balls--; saveBest();
      if(st.balls <= 0){ st.over = true; st.msg = "Partie terminée : " + st.score + " pts. Appuie sur Entrée pour rejouer."; }
      else{ st.ball = newBall(); st.msg = "Il reste " + st.balls + " bille" + (st.balls > 1 ? "s" : "") + "."; }
      hud();
    }
  }

  function draw(){
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#151b3a"); g.addColorStop(1, "#0b1020");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    // contour
    ctx.strokeStyle = C.violet; ctx.lineWidth = 4; ctx.shadowColor = C.violet; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(180, 190, 170, Math.PI, 0); ctx.stroke();
    WALLS.forEach(w => { ctx.beginPath(); ctx.moveTo(w[0], w[1]); ctx.lineTo(w[2], w[3]); ctx.stroke(); });
    ctx.shadowBlur = 0;
    // bumpers
    BUMPERS.forEach((p, i) => {
      const f = st.flash[i]; st.flash[i] = Math.max(0, f - 0.06);
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + f * 4, 0, 7);
      ctx.fillStyle = p.c; ctx.globalAlpha = 0.25 + f * 0.6; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = p.c; ctx.lineWidth = 3; ctx.shadowColor = p.c; ctx.shadowBlur = 8 + f * 16; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.fillStyle = "#fff"; ctx.font = "700 12px Inter,system-ui,sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("100", p.x, p.y);
    });
    // flippers
    FL.forEach(f => {
      ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(f.px + Math.cos(f.a) * f.len, f.py + Math.sin(f.a) * f.len);
      ctx.strokeStyle = C.sun; ctx.lineWidth = 13; ctx.shadowColor = C.sun; ctx.shadowBlur = 8; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(f.px, f.py, 4, 0, 7); ctx.fillStyle = "#0b1020"; ctx.fill();
    });
    // piston du lanceur
    const pw = keys.charge ? st.power : 0;
    ctx.fillStyle = C.lime; ctx.fillRect(326, 512 + pw * 6, 22, 5);
    // bille
    const b = st.ball;
    ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, 7);
    const bg = ctx.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, R); bg.addColorStop(0, "#fff"); bg.addColorStop(1, "#9aa6c8");
    ctx.fillStyle = bg; ctx.fill();
    // jauge de puissance
    if(keys.charge){ ctx.fillStyle = "rgba(255,255,255,.15)"; ctx.fillRect(354, 300, 4, 200); ctx.fillStyle = C.lime; ctx.fillRect(354, 500 - 200 * st.power, 4, 200 * st.power); }
    // message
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
      <div class="pin-top"><h2 id="pin-title">Flipper 🎰</h2><button class="btn ghost" value="close" aria-label="Fermer le flipper">Fermer</button></div>
      <div class="pin-hud"><span>Score <b data-score>0</b></span><span data-balls aria-label="Billes restantes"></span><span>Record <b data-best>0</b></span></div>
      <canvas class="pin-cv" aria-label="Table de flipper" role="img"></canvas>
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
    dlg.addEventListener("close", () => { cancelAnimationFrame(raf); raf = 0; keys.L = keys.R = keys.charge = false; saveBest(); });
    dlg.addEventListener("click", e => { if(e.target === dlg) dlg.close(); });
  }

  window.openPinball = function(){
    if(!dlg) build();
    reset();
    dlg.showModal();
    last = 0; acc = 0;
    if(!raf) raf = requestAnimationFrame(frame);
  };
})();
