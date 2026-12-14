// Neige qui tombe
(() => {
  const cv = document.getElementById("snow"), ctx = cv.getContext("2d");
  if(matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let W, H, flakes = [];
  const resize = () => { W = cv.width = innerWidth; H = cv.height = innerHeight;
    flakes = Array.from({length: Math.round(W * H / 14000)}, () => ({x: Math.random()*W, y: Math.random()*H, r: Math.random()*2.2 + .6, s: Math.random()*.6 + .3, d: Math.random()*Math.PI*2})); };
  resize(); addEventListener("resize", resize);
  (function tick(t){
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = "rgba(255,255,255,.75)";
    for(const f of flakes){
      f.y += f.s; f.x += Math.sin(t/1600 + f.d) * .35;
      if(f.y > H + 5){ f.y = -5; f.x = Math.random()*W; }
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill();
    }
    requestAnimationFrame(tick);
  })(0);
})();
