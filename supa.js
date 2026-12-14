// Connexion Supabase (clé publique : elle peut être dans le code du site)
const SB_URL = "https://ektsivmclnimuvrzdlgj.supabase.co/rest/v1/";
const SB_KEY = "sb_publishable_NTjD_5wjy4O9vwnrHiGBsQ_RE3bwJjG";
const PEOPLE = ["Ambre", "Valentin", "Romane", "Matthieu", "Yen-ly", "Raphael"];

async function sb(path, {method = "GET", body, prefer} = {}){
  const headers = {apikey: SB_KEY, "Content-Type": "application/json"};
  if(prefer) headers.Prefer = prefer;
  const r = await fetch(SB_URL + path, {method, headers, body: body ? JSON.stringify(body) : undefined, cache: "no-store"});
  if(!r.ok) throw new Error(r.status + " " + await r.text());
  return r.status === 204 ? null : r.json().catch(() => null);
}

// Qui suis-je ? (mémorisé dans ce navigateur)
const ME_KEY = "ski2027-me";
let ME = null;
try{ ME = localStorage.getItem(ME_KEY); }catch(e){}
if(!PEOPLE.includes(ME)) ME = null;
const meListeners = [];
function setMe(name){
  ME = PEOPLE.includes(name) ? name : null;
  try{ ME ? localStorage.setItem(ME_KEY, ME) : localStorage.removeItem(ME_KEY); }catch(e){}
  meListeners.forEach(f => f(ME));
}
const COLORS = {Ambre:"#ff4d8d", Valentin:"#8b5cf6", Romane:"#22d3ee", Matthieu:"#a3e635", "Yen-ly":"#ffd84d", Raphael:"#ff8a3d"};
const avatar = (p, cls = "") => `<span class="av ${cls}" style="--c:${COLORS[p] || "#888"}" title="${p}">${p[0]}</span>`;

function mountWhoAmI(){
  const nav = document.querySelector(".nav");
  if(!nav) return;
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "whoami";
  nav.appendChild(btn);
  const dlg = document.createElement("dialog");
  dlg.className = "who-dialog"; dlg.setAttribute("aria-labelledby", "who-title");
  dlg.innerHTML = `<form method="dialog">
    <h2 id="who-title">Qui es-tu ? 👀</h2>
    <p class="small">Choisis ton prénom avant de commencer : il sert à enregistrer tes votes et à signer ce que tu valides dans la checklist. Il est mémorisé sur cet appareil.</p>
    <div class="who-grid">${PEOPLE.map((p, i) => `<button type="button" class="who-pick" data-p="${p}" style="--i:${i}">${avatar(p, "xl")}<span>${p}</span></button>`).join("")}</div>
    <div class="who-foot"><button type="button" class="btn ghost" data-logout>Se déconnecter</button><button class="btn ghost" value="close">Fermer</button></div>
  </form>`;
  document.body.appendChild(dlg);
  const paint = () => {
    btn.classList.toggle("unset", !ME);
    btn.innerHTML = ME ? `${avatar(ME)}<span>${ME}</span>` : `<span>👤 Qui suis-je ?</span>`;
    dlg.querySelectorAll(".who-pick").forEach(b => b.classList.toggle("on", b.dataset.p === ME));
    dlg.querySelector("[data-logout]").hidden = !ME;
  };
  paint(); meListeners.push(paint);
  btn.addEventListener("click", () => dlg.showModal());
  // Impossible de fermer la fenêtre sans avoir choisi son prénom
  dlg.addEventListener("cancel", e => { if(!ME) e.preventDefault(); });
  const syncClose = () => { dlg.querySelector('[value="close"]').hidden = !ME; };
  syncClose(); meListeners.push(syncClose);
  if(!ME) setTimeout(() => dlg.showModal(), 500);
  dlg.addEventListener("click", e => {
    const pick = e.target.closest(".who-pick");
    if(pick){ setMe(pick.dataset.p); dlg.close(); toast(`Salut ${ME} ! 👋`); burst(e.clientX, e.clientY, "✨"); return; }
    if(e.target.closest("[data-logout]")){ setMe(null); dlg.close(); toast("Déconnecté"); return; }
    if(e.target === dlg && ME) dlg.close(); // clic hors de la fenêtre
  });
}
function askWho(){
  toast("Dis-nous d'abord qui tu es 👀");
  const d = document.querySelector(".who-dialog");
  if(d && !d.open) d.showModal();
}

// Petits messages
function toast(msg){
  let t = document.getElementById("toast");
  if(!t){ t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg; t.classList.remove("show"); void t.offsetWidth; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2600);
}

// Explosion d'emojis
function burst(x, y, emoji){
  if(matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for(let i = 0; i < 12; i++){
    const s = document.createElement("span");
    s.className = "particle"; s.textContent = emoji;
    const a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 70;
    s.style.left = x + "px"; s.style.top = y + "px";
    s.style.setProperty("--dx", Math.cos(a) * d + "px");
    s.style.setProperty("--dy", Math.sin(a) * d - 40 + "px");
    s.style.setProperty("--r", (Math.random() * 120 - 60) + "deg");
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 900);
  }
}

mountWhoAmI();
