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
  document.querySelectorAll(".whoami select").forEach(s => s.value = ME || "");
  document.querySelectorAll(".whoami").forEach(w => w.classList.toggle("unset", !ME));
  meListeners.forEach(f => f(ME));
}
function mountWhoAmI(){
  const nav = document.querySelector(".nav");
  if(!nav) return;
  const w = document.createElement("label");
  w.className = "whoami" + (ME ? "" : " unset");
  w.innerHTML = `<span>👤</span><select aria-label="Qui es-tu ?"><option value="">Qui es-tu ?</option>${PEOPLE.map(p => `<option>${p}</option>`).join("")}</select>`;
  nav.appendChild(w);
  const s = w.querySelector("select");
  s.value = ME || "";
  s.addEventListener("change", () => { setMe(s.value); if(ME) toast(`Salut ${ME} ! 👋`); });
}
function askWho(){
  toast("Choisis d'abord ton prénom en haut 👆");
  const w = document.querySelector(".whoami");
  if(w){ w.classList.remove("shake"); void w.offsetWidth; w.classList.add("shake"); w.querySelector("select").focus(); }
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
