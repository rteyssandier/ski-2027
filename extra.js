/* Ski 2027 : pages supplémentaires (carte, comparateur, transport, budget, courses, planning),
   commentaires, météo et compte à rebours. Utilise sb(), ME, PEOPLE, avatar(), toast()… de supa.js
   et DATA, esc, eur, route() de index.html (appelés seulement après le chargement). */

const store = {comments: null, expenses: null, shopping: null, planning: null, trip: null, proposals: null};
const failed = {};
const asked = {};
const draft = {};
const COMPARE = [];
const TABLE_Q = {
  comments: "comments?select=*&order=created_at",
  expenses: "expenses?select=*&order=created_at.desc",
  shopping: "shopping?select=*&order=created_at",
  planning: "planning?select=*",
  trip: "trip?select=*",
  proposals: "proposals?select=*&order=created_at.desc"
};
const WEEK = Array.from({length: 8}, (_, i) => new Date(Date.UTC(2027, 2, 6 + i)).toISOString().slice(0, 10));
const dayLabel = iso => new Date(iso + "T12:00:00Z").toLocaleDateString("fr-FR", {weekday: "long", day: "numeric", month: "long", timeZone: "UTC"});
const eur2 = n => n.toLocaleString("fr-FR", {style: "currency", currency: "EUR"});
const when = iso => iso ? new Date(iso).toLocaleString("fr-FR", {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}) : "";
const needMe = () => { if(ME) return true; askWho(); return false; };
const typing = () => { const a = document.activeElement; return !!(a && a.matches && a.matches("main input[type=text], main textarea")); };
const sigs = {};
// Renvoie true seulement si les données ont changé (pour ne pas redessiner pour rien).
const loadT = async t => {
  try{
    const rows = await sb(TABLE_Q[t]), sig = JSON.stringify(rows);
    const changed = sig !== sigs[t] || failed[t]; sigs[t] = sig; store[t] = rows; failed[t] = false; return changed;
  }catch(e){ const was = failed[t]; failed[t] = true; return !was; }
};
const ensure = t => { if(!asked[t]){ asked[t] = true; loadT(t).then(() => route(true)); } };
const missing = t => `<div class="box"><h3>⚙️ Il manque la table « ${t} »</h3><p class="small">Le SQL de cette fonctionnalité n'a pas encore été lancé dans Supabase. Une fois fait, recharge la page.</p></div>`;
const tableHead = (emoji, title, sub) => `<h2 class="x-title">${emoji} ${title}</h2>${sub ? `<p class="small x-sub">${sub}</p>` : ""}`;

/* ---------------- Commentaires (page de détail) ---------------- */
function cmList(id){
  if(failed.comments) return '<p class="small">Commentaires indisponibles pour le moment (la table « comments » est-elle créée ?).</p>';
  if(!store.comments) return '<p class="small">Chargement…</p>';
  const rows = store.comments.filter(c => c.listing_id === id);
  if(!rows.length) return '<p class="small">Pas encore de commentaire. Lance la discussion ! 💬</p>';
  return rows.map(c => `<div class="cm-item">${avatar(c.author)}<div><b>${esc(c.author)}</b><small>${when(c.created_at)}</small><p>${esc(c.body)}</p></div>
    ${c.author === ME ? `<button type="button" class="x-del" data-cm-del="${c.id}" title="Supprimer" aria-label="Supprimer">✕</button>` : ""}</div>`).join("");
}
function commentsBox(id){
  const n = store.comments ? store.comments.filter(c => c.listing_id === id).length : 0;
  return `<div class="box cm" data-id="${id}"><h3>💬 Commentaires <small>${n}</small></h3>
    <div class="cm-list">${cmList(id)}</div>
    <form class="cm-form"><textarea rows="2" maxlength="500" aria-label="Ajouter un commentaire" placeholder="Ton avis sur ce logement…">${esc(draft[id] || "")}</textarea><button class="btn" type="submit">Envoyer</button></form></div>`;
}
function cmRefresh(id){
  const box = document.querySelector(`.cm[data-id="${id}"]`);
  if(!box) return;
  box.querySelector(".cm-list").innerHTML = cmList(id);
  box.querySelector("h3 small").textContent = store.comments ? store.comments.filter(c => c.listing_id === id).length : 0;
}
document.addEventListener("input", e => {
  const f = e.target.closest(".cm-form"); if(f) draft[f.closest(".cm").dataset.id] = e.target.value;
});
document.addEventListener("submit", async e => {
  const f = e.target.closest(".cm-form"); if(!f) return;
  e.preventDefault();
  if(!needMe()) return;
  const id = f.closest(".cm").dataset.id, ta = f.querySelector("textarea"), body = ta.value.trim();
  if(!body) return;
  ta.value = ""; draft[id] = "";
  const tmp = {id: -Date.now(), listing_id: id, author: ME, body, created_at: new Date().toISOString()};
  (store.comments = store.comments || []).push(tmp); cmRefresh(id);
  try{
    const r = await sb("comments", {method: "POST", prefer: "return=representation", body: {listing_id: id, author: ME, body}});
    if(r && r[0]) Object.assign(tmp, r[0]);
  }catch(err){ store.comments = store.comments.filter(c => c !== tmp); cmRefresh(id); ta.value = body; draft[id] = body; toast("Commentaire non envoyé, réessaie !"); }
});
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-cm-del]"); if(!b) return;
  if(!b.classList.contains("sure")){ b.classList.add("sure"); b.textContent = "Sûr ?"; setTimeout(() => { b.classList.remove("sure"); b.textContent = "✕"; }, 3000); return; }
  const id = +b.dataset.cmDel, c = (store.comments || []).find(x => x.id === id); if(!c) return;
  store.comments = store.comments.filter(x => x !== c); cmRefresh(c.listing_id);
  try{ await sb(`comments?id=eq.${id}`, {method: "DELETE"}); }catch(err){ store.comments.push(c); cmRefresh(c.listing_id); toast("Suppression impossible."); }
});

/* ---------------- Comparateur ---------------- */
function cmpSync(){
  document.querySelectorAll(".cmp-btn").forEach(b => b.setAttribute("aria-pressed", COMPARE.includes(b.dataset.cmp)));
  let bar = document.getElementById("cmp-bar");
  if(!bar){ bar = document.createElement("div"); bar.id = "cmp-bar"; document.body.appendChild(bar); }
  bar.hidden = !COMPARE.length;
  bar.innerHTML = `<span>⚖️ ${COMPARE.length} logement${COMPARE.length > 1 ? "s" : ""} sélectionné${COMPARE.length > 1 ? "s" : ""}</span>
    <a class="btn" href="#comparer/${COMPARE.join(",")}" ${COMPARE.length < 2 ? 'aria-disabled="true" tabindex="-1"' : ""}>Comparer</a><button type="button" class="btn ghost" data-cmp-clear>Vider</button>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest(".cmp-btn");
  if(b){
    e.preventDefault(); e.stopPropagation();
    const id = b.dataset.cmp, i = COMPARE.indexOf(id);
    if(i >= 0) COMPARE.splice(i, 1);
    else if(COMPARE.length < 3) COMPARE.push(id); else toast("3 logements maximum à comparer.");
    cmpSync(); return;
  }
  if(e.target.closest("[data-cmp-clear]")){ COMPARE.length = 0; cmpSync(); }
  const dis = e.target.closest("#cmp-bar .btn[aria-disabled]"); if(dis){ e.preventDefault(); toast("Choisis au moins 2 logements."); }
});
function viewComparer(el, arg){
  const ids = (arg ? arg.split(",") : COMPARE).filter(id => DATA.some(d => d.id === id)).slice(0, 3);
  const rows = ids.map(id => DATA.find(d => d.id === id));
  if(rows.length < 2){
    el.innerHTML = `<section class="panel">${tableHead("⚖️", "Comparateur", "")}<p>Sélectionne 2 ou 3 logements avec le bouton ⚖️ sur les photos, dans la liste.</p><a class="btn" href="#">← Aller à la liste</a></section>`; return;
  }
  const best = (f, max) => { const v = rows.map(f).filter(x => x != null && x !== 0); return v.length ? (max ? Math.max(...v) : Math.min(...v)) : null; };
  const bp = best(d => d.price, false), bs = best(d => d.size, true), br = best(d => d.rooms, true), bb = best(d => d.baths, true);
  const cell = (d, v, hit) => `<td${hit ? ' class="best"' : ""}>${v}</td>`;
  const line = (label, fn) => `<tr><th>${label}</th>${rows.map(fn).join("")}</tr>`;
  el.innerHTML = `<section class="panel">
    <a class="back" href="#">← Tous les logements</a>
    ${tableHead("⚖️", "Comparateur", "La meilleure valeur de chaque ligne est surlignée.")}
    <div class="cmp-wrap"><table class="cmp">
      <tr><th><span class="sr">Critère</span></th>${rows.map(d => `<td class="cmp-head"><a href="#${d.id}">${imgOf(d) ? `<img src="${imgOf(d)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<b>${esc(d.name)}</b></a><small>${esc(d.station)}</small></td>`).join("")}</tr>
      ${line("💸 Prix total", d => cell(d, eur(d.price), d.price === bp))}
      ${line("👤 Par personne", d => cell(d, eur(Math.round(d.price / 6)), d.price === bp))}
      ${line("🌙 Par pers. et par nuit", d => cell(d, eur2(d.price / 6 / 7), d.price === bp))}
      ${line("📐 Surface", d => cell(d, d.size ? d.size + " m²" : "—", d.size && d.size === bs))}
      ${line("🛏️ Chambres", d => cell(d, d.rooms, d.rooms === br))}
      ${line("🛁 Salles de bain", d => cell(d, d.baths || "—", d.baths && d.baths === bb))}
      ${line("🧖 Bien-être", d => cell(d, d.spa ? esc(d.spa) : "Aucun", !!d.priv))}
      ${line("⛷️ Pistes", d => cell(d, d.dist ? esc(d.dist) : "—", false))}
      ${line("🗳️ Votes", d => { const v = VOTES[d.id] || {up: 0, down: 0}; return cell(d, `👍 ${v.up} · 👎 ${v.down}`, false); })}
      ${line("🔗 Annonce", d => cell(d, `<a href="${esc(d.url)}" target="_blank" rel="noopener">Ouvrir ↗</a>`, false))}
    </table></div></section>`;
}

/* ---------------- Carte ---------------- */
// Positions approximatives (village / station), pas l'adresse exacte de l'annonce.
const GEO = {
  "51905418": [45.3772, 6.5040], "50495734": [45.3700, 6.5110], "50495998": [45.3238, 6.5352],
  "68677637": [45.3745, 6.5000], "50482083": [45.3226, 6.5392], "71274147": [45.2985, 6.5795],
  "14808217": [45.3265, 6.5330], "50497383": [45.3248, 6.5340], "61608422": [45.2972, 6.5812],
  "56815832": [45.4025, 6.5668], "720953095159107740": [45.3960, 6.5660], "579537342532779424": [45.4060, 6.5610], "6838750": [45.3640, 6.5200], "1624489855658640408": [45.3290, 6.5300], "1317430360018150530": [45.3980, 6.5700], "19956687": [45.3215, 6.5350], "1515933897061972545": [45.3242, 6.5375], "50543937": [45.4072, 6.5605]
};
function loadLeaflet(){
  if(window.L) return Promise.resolve();
  return new Promise((res, rej) => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"; document.head.appendChild(l);
    const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"; s.onload = res; s.onerror = rej; document.head.appendChild(s);
  });
}
function viewCarte(el, arg, quiet){
  if(quiet && el.querySelector("#map")) return;
  el.innerHTML = `<section class="panel">${tableHead("🗺️", "Carte des logements", "Positions approximatives (village ou station), pas l'adresse exacte. Active « Pistes » en haut à droite de la carte pour voir les pistes de ski.")}
    <div id="map" class="map"><p class="small" style="padding:20px">Chargement de la carte…</p></div></section>`;
  loadLeaflet().then(() => {
    const m = L.map("map", {scrollWheelZoom: false});
    const base = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {maxZoom: 18, attribution: "© OpenStreetMap"}).addTo(m);
    const pistes = L.tileLayer("https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png", {maxZoom: 18, attribution: "pistes © OpenSnowMap.org"}).addTo(m);
    L.control.layers(null, {"⛷️ Pistes": pistes}, {collapsed: false}).addTo(m);
    const pts = [];
    DATA.forEach(d => {
      const g = GEO[d.id]; if(!g) return; pts.push(g);
      const icon = L.divIcon({className: "pin" + (d.set === "over" ? " over" : ""), html: `<b>${eur(d.price)}</b>`, iconSize: [64, 26], iconAnchor: [32, 26]});
      L.marker(g, {icon}).addTo(m).bindPopup(`<b>${esc(d.name)}</b><br>${esc(d.station)} · ${eur(d.price)} (${eur(Math.round(d.price / 6))}/pers.)<br>${d.dist ? "⛷️ " + esc(d.dist) + "<br>" : ""}<a href="#${d.id}">Voir le détail →</a>`);
    });
    m.fitBounds(pts, {padding: [40, 40]});
    m.on("click", () => m.scrollWheelZoom.enable());
  }).catch(() => { document.getElementById("map").innerHTML = '<p class="small" style="padding:20px">Impossible de charger la carte pour le moment.</p>'; });
}

/* ---------------- Transport ---------------- */
function carCalc(){
  const n = x => parseFloat(String(document.getElementById(x)?.value || "0").replace(",", ".")) || 0;
  const cars = n("car-n"), run = n("car-run"), park = n("car-park"), days = n("car-days");
  const tot = cars * (run + park * days), per = tot / 6;
  const o = document.getElementById("car-out"); if(o) o.innerHTML = `<b>${eur2(per)}</b> par personne <small>(${eur2(tot)} pour le groupe, hors location)</small>`;
}
document.addEventListener("input", e => { if(e.target.closest("#car-calc")) carCalc(); });
function viewTransport(el){
  const opt = (i, emo, title, tag, body) => `<div class="step" style="--i:${i}"><span class="n">${emo}</span><div><h3>${title}${tag ? ` <span class="tag spa">${tag}</span>` : ""}</h3>${body}</div></div>`;
  const lines = [
    ["Les Menuires", "S63", "≈ 45 min", "Saint-Martin-de-Belleville ≈ 30 min"],
    ["Val Thorens", "S63", "≈ 1 h 15", "même ligne, terminus place des Arolles"],
    ["Méribel", "S64", "≈ 30 à 45 min", "Méribel-Village puis centre ; Mottaret ≈ 1 h 10"]
  ];
  el.innerHTML = `<section class="panel">${tableHead("🚆", "Comment y aller", "Plusieurs façons de rejoindre les 3 Vallées. Durées et prix indicatifs au départ de Paris : adapte selon ta ville.")}
    <div class="cmp-wrap"><table class="cmp tr-table">
      <tr><th>Option</th><th>Durée environ</th><th>Sans voiture ?</th><th>Bon pour</th></tr>
      <tr><td>🚆 Train + bus</td><td>≈ 4 h 30 de TGV + 45 min à 1 h 15 de bus</td><td>Oui</td><td>Le plus simple pour le groupe</td></tr>
      <tr><td>🚗 Voiture</td><td>≈ 6 h 30 à 7 h + 1 h depuis Moûtiers</td><td>Non</td><td>Souplesse, gros bagages et skis</td></tr>
      <tr><td>✈️ Avion + navette</td><td>vol + 2 h 30 de transfert (Genève ou Lyon)</td><td>Oui</td><td>Ceux qui partent de loin</td></tr>
      <tr><td>🚌 Car longue distance</td><td>≈ 8 à 10 h</td><td>Oui</td><td>Petit budget</td></tr>
      <tr><td>🚕 Taxi depuis Moûtiers</td><td>35 min à 1 h</td><td>Oui</td><td>Dernier kilomètre, avec les bagages</td></tr>
    </table></div>
    <div class="steps" style="margin-top:16px">
      ${opt(0, "🚆", "Train + bus", "Sans voiture", `<p>Gare de <b>Moûtiers-Salins-Brides-les-Bains</b>, desservie en hiver par des TGV directs (4 h 23 sans changement depuis Paris selon SNCF Connect). Les billets pour les voyages du 7 janvier au 2 juillet 2027 sont <b>en vente depuis le 12 novembre 2026</b> : le 6 mars est un samedi chargé, réserve tôt.</p>
        <p>Puis bus Altibus depuis la gare routière, juste à côté de la gare SNCF :</p>
        <div class="lines">${lines.map(l => `<div><b>${l[0]}</b><span class="tag">Ligne ${l[1]}</span><span>${l[2]}</span><small>${l[3]}</small></div>`).join("")}</div>
        <div class="row"><a class="btn" href="https://www.sncf-connect.com/" target="_blank" rel="noopener">Billets de train ↗</a><a class="btn ghost" href="https://www.altibus.com/en/arriving-by-train/moutiers/" target="_blank" rel="noopener">Horaires bus Altibus ↗</a></div>`)}
      ${opt(1, "🚗", "En voiture", "", `<p>Paris → Val Thorens : environ 630 km, compter 6 h 30 à 7 h sans bouchons, dont 1 h de route de montagne depuis Moûtiers. Pour 6 adultes avec skis et bagages, prévois <b>2 voitures</b> (ou un minibus de location).</p>
        <ul><li><b>Équipement obligatoire</b> du 1er novembre au 31 mars : pneus hiver ou 4 saisons marqués 3PMSF, ou chaînes. Si tu loues, demande-le au loueur.</li>
        <li><b>Parking</b> : obligatoire et payant en station (souvent 15 à 20 € par jour, selon les stations), vérifie si le logement a une place.</li>
        <li><b>Samedi</b> : jour de grands départs, la route est très chargée. Partir tôt ou la veille aide beaucoup.</li></ul>
        <div class="box" id="car-calc"><h3>🧮 Estimer le coût par personne</h3>
          <div class="calc"><label>Voitures (nombre)<input type="text" id="car-n" inputmode="numeric" value="2"></label>
          <label>Carburant + péages A/R (€)<input type="text" id="car-run" inputmode="decimal" value="270"></label>
          <label>Parking par jour (€)<input type="text" id="car-park" inputmode="decimal" value="17"></label>
          <label>Jours de parking<input type="text" id="car-days" inputmode="numeric" value="7"></label></div>
          <p id="car-out" class="car-out"></p><p class="small">Valeurs de départ approximatives, à ajuster. Ne comprend pas la location d'une voiture.</p></div>
        <div class="row"><a class="btn ghost" href="https://www.les3vallees.com/en/access-map/carpooling" target="_blank" rel="noopener">Accès en voiture, 3 Vallées ↗</a><a class="btn ghost" href="https://www.google.com/maps/dir/Paris/Val+Thorens" target="_blank" rel="noopener">Itinéraire Google Maps ↗</a></div>`)}
      ${opt(2, "✈️", "Avion + navette", "", `<p>Utile si une partie du groupe part de loin. Depuis l'aéroport de <b>Genève</b> ou de <b>Lyon Saint-Exupéry</b>, des navettes Altibus rejoignent Moûtiers ou directement la station : environ 2 h 30 de transfert. La navette Lyon LYS'Express circule les vendredis, samedis et dimanches de la saison (du 11 décembre 2026 au 3 avril 2027), à partir de 49 €.</p>
        <div class="row"><a class="btn ghost" href="https://www.altibus.com/en/arriving-by-plane/geneva-airport" target="_blank" rel="noopener">Navettes depuis Genève ↗</a><a class="btn ghost" href="https://www.altibus.com/en/arriving-by-plane/lyon-saint-exupery-airport/" target="_blank" rel="noopener">Navettes depuis Lyon ↗</a></div>`)}
      ${opt(3, "🚌", "Car longue distance", "Petit budget", `<p>Des cars (FlixBus, Ben's Bus depuis Lyon) desservent Val Thorens et les stations voisines, mais le trajet est long, environ 8 à 10 h depuis Paris. Vérifie les arrêts, certains terminent à Moûtiers.</p>
        <div class="row"><a class="btn ghost" href="https://www.flixbus.fr/voyages-car/paris-val-thorens" target="_blank" rel="noopener">FlixBus Paris–Val Thorens ↗</a></div>`)}
      ${opt(4, "🚕", "Taxi depuis Moûtiers", "", `<p>Tarifs indicatifs affichés par les 3 Vallées pour 1 à 4 personnes (donc 2 taxis pour 6) : <b>Méribel centre 65 €</b>, <b>Les Menuires 85 €</b>, <b>Val Thorens 110 €</b>. Réservation : Taxis de Moûtiers, +33 4 79 24 22 74.</p>`)}
    </div>
    <p class="small">Sources : SNCF Connect et SNCF Voyageurs, Altibus, les3vallees.com, guide-ski.fr, FlixBus. Vérifie les horaires et tarifs avant de réserver.</p></section>`;
  carCalc();
}

/* ---------------- Estimation du budget du séjour ---------------- */
// Valeurs de départ approximatives, modifiables : chacun les ajuste selon son cas (enregistré sur cet appareil).
const EST_KEY = "ski2027-est";
const EST_DEFAULT = {listing: "auto", transport: "train", pass: "3v", rental: true,
  vals: {train: 160, car: 130, plane: 250, coach: 90, rental: 150, food: 175, fun: 100}};
let est = JSON.parse(JSON.stringify(EST_DEFAULT));
try{ const o = JSON.parse(localStorage.getItem(EST_KEY) || "null"); if(o) est = {...est, ...o, vals: {...est.vals, ...(o.vals || {})}}; }catch(e){}
const saveEst = () => { try{ localStorage.setItem(EST_KEY, JSON.stringify(est)); }catch(e){} };
const TRANSPORT = {train: "🚆 Train + bus", car: "🚗 Voiture", plane: "✈️ Avion + navette", coach: "🚌 Car", none: "Aucun"};
function estListing(){
  if(est.listing !== "auto"){ const d = DATA.find(x => x.id === est.listing); if(d) return d; }
  const ch = DATA.find(x => x.id === chosenId()); if(ch) return ch;
  const top = [...topIds()][0];
  return DATA.find(d => d.id === top) || DATA.filter(d => d.set === "budget").sort((a, b) => a.price - b.price)[0];
}
function estRows(){
  const d = estListing(), v = est.vals;
  const pass = est.pass === "none" ? 0 : (est.pass === "vt" && d.station === "Val Thorens") ? PASS_VT : PASS_3V;
  return [
    {k: "home", label: "🏠 Logement", amt: d.price / 6, c: "#a3e635"},
    {k: "pass", label: "🎟️ Forfait", amt: pass, c: "#22d3ee"},
    {k: "tr", label: "🚆 Transport", amt: est.transport === "none" ? 0 : v[est.transport], c: "#8b5cf6", edit: est.transport === "none" ? null : est.transport},
    {k: "rental", label: "🎿 Matériel loué", amt: est.rental ? v.rental : 0, c: "#ff4d8d", edit: est.rental ? "rental" : null},
    {k: "food", label: "🛒 Courses et repas", amt: v.food, c: "#ffd84d", edit: "food"},
    {k: "fun", label: "🍷 Sorties et extras", amt: v.fun, c: "#ff8a3d", edit: "fun"}
  ];
}
function estTotals(spent){
  const rows = estRows(), tot = rows.reduce((s, r) => s + r.amt, 0);
  const box = document.getElementById("est-tot"); if(!box) return;
  const sp = typeof spent === "number" ? spent : +box.dataset.spent || 0;
  box.dataset.spent = sp;
  box.innerHTML = `<div class="est-bar">${rows.filter(r => r.amt > 0).map(r => `<i style="flex:${r.amt};background:${r.c}" title="${r.label}"></i>`).join("")}</div>
    <div class="est-lines">${rows.map(r => `<div><span><b style="background:${r.c}"></b>${r.label}</span>${r.edit ? `<label class="est-in"><input type="text" inputmode="decimal" aria-label="Montant : ${r.label}" data-est-val="${r.edit}" value="${Math.round(r.amt)}"> €</label>` : `<b>${eur2(r.amt)}</b>`}</div>`).join("")}</div>
    <div class="est-total"><div><small>Estimation par personne</small><b>${eur2(tot)}</b></div><div><small>Pour les 6</small><b>${eur2(tot * 6)}</b></div><div><small>Déjà noté dans les dépenses</small><b>${eur2(sp)}</b></div></div>`;
}
function estHTML(spent){
  const d = estListing(), homes = DATA.filter(x => x.set === "budget");
  return `<div class="box est" id="est"><h3>🧮 Estimation du séjour <small>par personne, évolue avec tes choix</small></h3>
    <p class="small lbl">Logement</p>
    <div class="pills"><button type="button" data-est-home="auto" aria-pressed="${est.listing === "auto"}">⭐ Le logement choisi ou favori</button>${homes.map(h => `<button type="button" data-est-home="${h.id}" aria-pressed="${est.listing === h.id}">${esc(h.name.replace(/\s*\(.*\)$/, "").slice(0, 28))}</button>`).join("")}</div>
    <p class="small">Choisi : <b>${esc(d.name)}</b> (${esc(d.station)}), ${eur(d.price)} pour 7 nuits.</p>
    <p class="small lbl">Transport</p>
    <div class="pills">${Object.entries(TRANSPORT).map(([k, l]) => `<button type="button" data-est-tr="${k}" aria-pressed="${est.transport === k}">${l}</button>`).join("")}</div>
    <p class="small lbl">Forfait de ski</p>
    <div class="pills"><button type="button" data-est-pass="3v" aria-pressed="${est.pass === "3v"}">3 Vallées · ${eur(PASS_3V)}</button>
      ${d.station === "Val Thorens" ? `<button type="button" data-est-pass="vt" aria-pressed="${est.pass === "vt"}">Val Thorens–Orelle · ${eur2(PASS_VT)}</button>` : ""}
      <button type="button" data-est-pass="none" aria-pressed="${est.pass === "none"}">Pas de forfait</button>
      <button type="button" data-est-rental aria-pressed="${est.rental}">🎿 Je loue le matériel</button></div>
    <div id="est-tot" data-spent="${spent || 0}"></div>
    ${chosenId() ? `<button type="button" class="btn ghost" data-add-home>➕ Ajouter le logement choisi aux dépenses</button>` : ""}
    <p class="small">Logement et forfait viennent des tarifs relevés. Le reste (transport, matériel, courses, extras) sont des valeurs de départ approximatives : modifie les montants directement, ils sont mémorisés sur cet appareil.</p></div>`;
}
document.addEventListener("click", e => {
  const t = e.target; let b;
  const redo = () => { saveEst(); const old = document.getElementById("est"); if(!old) return; const sp = +document.getElementById("est-tot")?.dataset.spent || 0; old.outerHTML = estHTML(sp); estTotals(sp); };
  if((b = t.closest("[data-est-home]"))){ est.listing = b.dataset.estHome; redo(); }
  else if((b = t.closest("[data-est-tr]"))){ est.transport = b.dataset.estTr; redo(); }
  else if((b = t.closest("[data-est-pass]"))){ est.pass = b.dataset.estPass; redo(); }
  else if(t.closest("[data-est-rental]")){ est.rental = !est.rental; redo(); }
});
document.addEventListener("input", e => {
  const i = e.target.closest("[data-est-val]"); if(!i) return;
  const n = parseFloat(i.value.replace(",", ".")); est.vals[i.dataset.estVal] = n >= 0 ? n : 0; saveEst();
  // met à jour seulement les totaux, sans toucher au champ en cours de saisie
  const rows = estRows(), tot = rows.reduce((s, r) => s + r.amt, 0), box = document.getElementById("est-tot"); if(!box) return;
  const tv = box.querySelectorAll(".est-total b"); if(tv.length >= 2){ tv[0].textContent = eur2(tot); tv[1].textContent = eur2(tot * 6); }
  const bar = box.querySelector(".est-bar"); if(bar) bar.innerHTML = rows.filter(r => r.amt > 0).map(r => `<i style="flex:${r.amt};background:${r.c}" title="${r.label}"></i>`).join("");
});

/* ---------------- Budget ---------------- */
const bf = {payer: null, split: new Set(PEOPLE)};
function settle(ex){
  const bal = Object.fromEntries(PEOPLE.map(p => [p, 0])), paid = {...bal}, share = {...bal};
  let total = 0;
  ex.forEach(e => {
    const who = String(e.split).split(",").filter(p => PEOPLE.includes(p)), a = +e.amount;
    if(!who.length || !(a > 0)) return;
    total += a;
    if(e.paid_by in bal){ bal[e.paid_by] += a; paid[e.paid_by] += a; }
    who.forEach(p => { bal[p] -= a / who.length; share[p] += a / who.length; });
  });
  const cred = [], debt = [];
  PEOPLE.forEach(p => { const v = Math.round(bal[p] * 100) / 100; if(v > 0.004) cred.push([p, v]); else if(v < -0.004) debt.push([p, -v]); });
  cred.sort((a, b) => b[1] - a[1]); debt.sort((a, b) => b[1] - a[1]);
  const tr = [];
  while(cred.length && debt.length){
    const a = Math.min(cred[0][1], debt[0][1]);
    tr.push([debt[0][0], cred[0][0], a]);
    cred[0][1] -= a; debt[0][1] -= a;
    if(cred[0][1] < 0.005) cred.shift();
    if(debt[0][1] < 0.005) debt.shift();
  }
  return {total, bal, paid, share, tr};
}
function viewBudget(el){
  ensure("expenses");
  if(failed.expenses){ el.innerHTML = `<section class="panel">${tableHead("💶", "Budget partagé", "")}${missing("expenses")}</section>`; return; }
  if(!bf.payer) bf.payer = ME || PEOPLE[0];
  const ex = store.expenses || [], s = settle(ex);
  const chips = ["🏠 Logement", "🚆 Train", "🚌 Bus", "🎟️ Forfaits", "🎿 Matériel", "🛒 Courses", "🍽️ Restau", "🍷 Apéro"];
  el.innerHTML = `<section class="panel">${tableHead("💶", "Budget partagé", "Note qui a payé quoi et pour qui : le site calcule qui doit combien à qui, façon Tricount.")}
    ${exportBtns("budget")}
    <div class="bud-top">
      <div class="stat"><small>Total dépensé</small><b>${eur2(s.total)}</b></div>
      <div class="stat"><small>Par personne</small><b>${eur2(s.total / PEOPLE.length)}</b></div>
      <div class="stat"><small>Dépenses</small><b>${ex.length}</b></div>
    </div>
    ${estHTML(s.total)}
    <div class="grid2">
      <div class="box" id="exp-form"><h3>➕ Ajouter une dépense</h3>
        <form id="bf" autocomplete="off">
          <div class="x-chips">${chips.map(c => `<button type="button" class="x-chip" data-fill="${esc(c)}">${c}</button>`).join("")}</div>
          <input type="text" id="bf-label" aria-label="Pour quoi" placeholder="Pour quoi ? (ex. Forfaits 6 jours)" maxlength="80" required>
          <input type="text" id="bf-amount" aria-label="Montant en euros" inputmode="decimal" placeholder="Montant en € (ex. 124,50)" required>
          <p class="small lbl">Payé par</p>
          <div class="pills">${PEOPLE.map(p => `<button type="button" data-payer="${p}" aria-pressed="${bf.payer === p}">${p}</button>`).join("")}</div>
          <p class="small lbl">Partagé entre <button type="button" class="linkish" data-split-all>tout le monde</button></p>
          <div class="pills">${PEOPLE.map(p => `<button type="button" data-split="${p}" aria-pressed="${bf.split.has(p)}">${p}</button>`).join("")}</div>
          <button class="btn" type="submit">Ajouter la dépense</button>
        </form></div>
      <div class="box"><h3>🤝 Qui doit quoi</h3>
        ${couplesUnits().some(u => u.length > 1) ? `<div class="pills" style="margin-bottom:8px"><button type="button" data-bmode="person" aria-pressed="${bmode === "person"}">Par personne</button><button type="button" data-bmode="couple" aria-pressed="${bmode === "couple"}">Par couple</button></div>` : ""}
        ${bmode === "couple" ? unitTransfers(s) : s.tr.length ? s.tr.map(t => `<div class="tr">${avatar(t[0])}<b>${t[0]}</b> doit <b class="amt">${eur2(t[2])}</b> à ${avatar(t[1])}<b>${t[1]}</b></div>`).join("") : `<p class="small">${ex.length ? "Tout le monde est à jour ✅" : "Aucune dépense pour l'instant."}</p>`}
        <details class="bal"><summary>Détail par personne</summary>
          ${PEOPLE.map(p => `<div class="bal-row">${avatar(p)}<span>${p}</span><small>a payé ${eur2(s.paid[p])} · part ${eur2(s.share[p])}</small><b class="${s.bal[p] >= 0.005 ? "pos" : s.bal[p] <= -0.005 ? "neg" : ""}">${s.bal[p] > 0 ? "+" : ""}${eur2(s.bal[p])}</b></div>`).join("")}
        </details></div>
    </div>
    ${couplesBox()}
    <h3 style="margin:22px 0 10px">🧾 Dépenses</h3>
    <div class="exp-list">${ex.length ? ex.map(e => { const who = String(e.split).split(",").filter(p => PEOPLE.includes(p));
      return `<div class="exp"><div><b>${esc(e.label)}</b><small>${esc(e.paid_by)} a payé · ${who.length === PEOPLE.length ? "pour tous" : "pour " + esc(who.join(", "))} · ${when(e.created_at)}</small></div><b class="amt">${eur2(+e.amount)}</b>
        <button type="button" class="x-del" data-ex-del="${e.id}" title="Supprimer" aria-label="Supprimer">✕</button></div>`; }).join("") : '<p class="small">Rien pour l\'instant.</p>'}</div>
  </section>`;
  estTotals(s.total);
}
document.addEventListener("click", async e => {
  const t = e.target;
  let b;
  if((b = t.closest("[data-fill]"))){ const i = document.getElementById("bf-label"); i.value = b.dataset.fill.replace(/^\S+\s/, ""); i.focus(); return; }
  if((b = t.closest("[data-payer]"))){ bf.payer = b.dataset.payer; document.querySelectorAll("[data-payer]").forEach(x => x.setAttribute("aria-pressed", x === b)); return; }
  if((b = t.closest("[data-split-all]"))){ bf.split = new Set(PEOPLE); document.querySelectorAll("[data-split]").forEach(x => x.setAttribute("aria-pressed", true)); return; }
  if((b = t.closest("[data-split]"))){
    const p = b.dataset.split; bf.split.has(p) ? bf.split.delete(p) : bf.split.add(p);
    b.setAttribute("aria-pressed", bf.split.has(p)); return;
  }
  if((b = t.closest("[data-ex-del]"))){
    if(!needMe()) return;
    if(!b.classList.contains("sure")){ b.classList.add("sure"); b.textContent = "Sûr ?"; setTimeout(() => { b.classList.remove("sure"); b.textContent = "✕"; }, 3000); return; }
    const id = +b.dataset.exDel, x = store.expenses.find(r => r.id === id); if(!x) return;
    store.expenses = store.expenses.filter(r => r !== x); route(true);
    try{ await sb(`expenses?id=eq.${id}`, {method: "DELETE"}); }catch(err){ store.expenses.push(x); route(true); toast("Suppression impossible."); }
  }
});
document.addEventListener("submit", async e => {
  if(e.target.id !== "bf") return;
  e.preventDefault();
  if(!needMe()) return;
  const label = document.getElementById("bf-label").value.trim();
  const amount = parseFloat(document.getElementById("bf-amount").value.replace(/\s/g, "").replace(",", "."));
  if(!label || !(amount > 0)){ toast("Indique un libellé et un montant."); return; }
  if(!bf.split.size){ toast("Choisis au moins une personne."); return; }
  const row = {label, amount: Math.round(amount * 100) / 100, paid_by: bf.payer, split: PEOPLE.filter(p => bf.split.has(p)).join(",")};
  const tmp = {...row, id: -Date.now(), created_at: new Date().toISOString()};
  (store.expenses = store.expenses || []).unshift(tmp); route(true);
  try{ const r = await sb("expenses", {method: "POST", prefer: "return=representation", body: row}); if(r && r[0]){ Object.assign(tmp, r[0]); } toast("Dépense ajoutée 💶"); }
  catch(err){ store.expenses = store.expenses.filter(x => x !== tmp); route(true); toast("Dépense non enregistrée, réessaie !"); }
});

/* ---------------- Courses ---------------- */
const CATS = ["🥖 Courses", "🍷 Boissons", "🧀 Apéro", "🧴 Divers"];
const sf = {cat: CATS[0]};
function viewCourses(el){
  ensure("shopping");
  if(failed.shopping){ el.innerHTML = `<section class="panel">${tableHead("🛒", "Liste de courses", "")}${missing("shopping")}</section>`; return; }
  const items = store.shopping || [], done = items.filter(i => i.done).length;
  el.innerHTML = `<section class="panel">${tableHead("🛒", "Liste de courses", "Une liste pour tout le groupe : ajoute, coche quand c'est dans le caddie.")}
    ${exportBtns("courses")}
    <form id="sf" class="sf" autocomplete="off">
      <input type="text" id="sf-item" aria-label="Article à ajouter" placeholder="Ajouter un article (ex. Raclette 1 kg)" maxlength="80" required>
      <button class="btn" type="submit">Ajouter</button>
    </form>
    <div class="pills" style="margin:10px 0 4px">${CATS.map(c => `<button type="button" data-scat="${c}" aria-pressed="${sf.cat === c}">${c}</button>`).join("")}</div>
    <p class="small">${items.length ? `${done} sur ${items.length} dans le caddie` : "La liste est vide."}${done ? ' · <button type="button" class="linkish" data-sclear>Vider les articles cochés</button>' : ""}</p>
    ${CATS.map(c => { const g = items.filter(i => (i.category || CATS[0]) === c); if(!g.length) return "";
      return `<div class="section"><h3>${c} <small>${g.filter(i => i.done).length}/${g.length}</small></h3><div class="people">${g.map(i => `
        <div class="person sh${i.done ? " done" : ""}"><button type="button" class="sh-tog" data-sh="${i.id}" aria-pressed="${!!i.done}"><div class="box-ic">${i.done ? "✓" : ""}</div></button>
          <span><b>${esc(i.item)}</b><small>${i.done && i.done_by ? "Pris par " + esc(i.done_by) : i.added_by ? "Ajouté par " + esc(i.added_by) : ""}</small></span>
          <button type="button" class="x-del" data-sh-del="${i.id}" aria-label="Supprimer">✕</button></div>`).join("")}</div></div>`; }).join("")}
  </section>`;
}
document.addEventListener("click", async e => {
  let b;
  if((b = e.target.closest("[data-scat]"))){ sf.cat = b.dataset.scat; document.querySelectorAll("[data-scat]").forEach(x => x.setAttribute("aria-pressed", x === b)); return; }
  if((b = e.target.closest("[data-sh]"))){
    if(!needMe()) return;
    const it = store.shopping.find(r => r.id === +b.dataset.sh); if(!it || it.id < 0) return;
    const prev = {done: it.done, done_by: it.done_by};
    it.done = !it.done; it.done_by = it.done ? ME : null; route(true);
    try{ await sb(`shopping?id=eq.${it.id}`, {method: "PATCH", prefer: "return=minimal", body: {done: it.done, done_by: it.done_by}}); }
    catch(err){ Object.assign(it, prev); route(true); toast("Oups, pas enregistré."); }
    return;
  }
  if((b = e.target.closest("[data-sh-del]"))){
    if(!needMe()) return;
    const it = store.shopping.find(r => r.id === +b.dataset.shDel); if(!it) return;
    store.shopping = store.shopping.filter(r => r !== it); route(true);
    try{ await sb(`shopping?id=eq.${it.id}`, {method: "DELETE"}); }catch(err){ store.shopping.push(it); route(true); toast("Suppression impossible."); }
    return;
  }
  if((b = e.target.closest("[data-sclear]"))){
    if(!needMe()) return;
    const gone = store.shopping.filter(r => r.done); store.shopping = store.shopping.filter(r => !r.done); route(true);
    try{ await sb("shopping?done=eq.true", {method: "DELETE"}); }catch(err){ store.shopping.push(...gone); route(true); toast("Suppression impossible."); }
  }
});
document.addEventListener("submit", async e => {
  if(e.target.id !== "sf") return;
  e.preventDefault();
  if(!needMe()) return;
  const inp = document.getElementById("sf-item"), item = inp.value.trim(); if(!item) return;
  const row = {item, category: sf.cat, added_by: ME, done: false};
  const tmp = {...row, id: -Date.now(), created_at: new Date().toISOString()};
  (store.shopping = store.shopping || []).push(tmp); route(true);
  document.getElementById("sf-item")?.focus();
  try{ const r = await sb("shopping", {method: "POST", prefer: "return=representation", body: row}); if(r && r[0]) Object.assign(tmp, r[0]); }
  catch(err){ store.shopping = store.shopping.filter(x => x !== tmp); route(true); toast("Article non enregistré."); }
});

/* ---------------- Planning ---------------- */
const SLOTS = [["matin", "🎿 Journée", "Ski, activité…"], ["midi", "🍽️ Déjeuner", "Qui cuisine, où ?"], ["soir", "🌙 Dîner", "Menu, qui cuisine ?"]];
const HINT = {"2027-03-06": "Arrivée : train + bus, check-in", "2027-03-13": "Départ : rangement, trains"};
function viewPlanning(el){
  ensure("planning");
  if(failed.planning){ el.innerHTML = `<section class="panel">${tableHead("📅", "Planning de la semaine", "")}${missing("planning")}</section>`; return; }
  const rows = store.planning || [], get = (d, s) => rows.find(r => r.day === d && r.slot === s);
  el.innerHTML = `<section class="panel">${tableHead("📅", "Planning de la semaine", "Écris ce qui est prévu : l'enregistrement se fait quand tu quittes la case ou que tu appuies sur Entrée.")}
    ${exportBtns("planning")}
    <div class="plan">${WEEK.map((d, i) => `<div class="day" style="--i:${i}"><h3>${dayLabel(d)}</h3>${HINT[d] ? `<p class="small">${HINT[d]}${i === 0 && chosenId() ? " · " + esc(DATA.find(x => x.id === chosenId())?.name || "") : ""}</p>` : ""}
      ${SLOTS.map(s => { const r = get(d, s[0]); return `<label><span>${s[1]}</span><input type="text" data-day="${d}" data-slot="${s[0]}" maxlength="120" placeholder="${s[2]}" value="${r ? esc(r.content) : ""}">${r && r.updated_by ? `<small>${esc(r.updated_by)}</small>` : ""}</label>`; }).join("")}
    </div>`).join("")}</div></section>`;
}
document.addEventListener("click", e => { if(e.target.closest("[data-pinball]") && window.openPinball) window.openPinball(); });
document.addEventListener("change", async e => {
  const i = e.target.closest("[data-day]"); if(!i) return;
  if(!needMe()){ route(true); return; }
  const day = i.dataset.day, slot = i.dataset.slot, content = i.value.trim();
  store.planning = store.planning || [];
  const ex = store.planning.find(r => r.day === day && r.slot === slot);
  try{
    if(!content){
      if(ex){ store.planning = store.planning.filter(r => r !== ex); await sb(`planning?day=eq.${day}&slot=eq.${slot}`, {method: "DELETE"}); }
    }else{
      if(ex){ ex.content = content; ex.updated_by = ME; } else store.planning.push({day, slot, content, updated_by: ME});
      await sb("planning?on_conflict=day,slot", {method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: {day, slot, content, updated_by: ME, updated_at: new Date().toISOString()}});
    }
    toast("Planning enregistré ✅");
  }catch(err){ toast("Pas enregistré, réessaie !"); }
});

/* ---------------- Météo + compte à rebours (page des logements) ---------------- */
const WX = c => c === 0 ? "☀️" : c <= 2 ? "🌤️" : c === 3 ? "☁️" : c <= 48 ? "🌫️" : c <= 57 ? "🌦️" : c <= 67 ? "🌧️" : c <= 77 ? "🌨️" : c <= 82 ? "🌦️" : c <= 86 ? "🌨️" : "⛈️";
async function mountWeather(){
  const list = document.getElementById("list-view"); if(!list) return;
  const sec = document.createElement("section"); sec.className = "panel wx"; sec.id = "weather";
  list.insertBefore(sec, (document.getElementById("news-banner") || list.firstElementChild).nextSibling);
  const now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((Date.UTC(2027, 2, 6) - today) / 864e5);
  const cd = days > 0 ? `<b>J-${days}</b><span>avant le départ, samedi 6 mars 2027</span>` : days > -8 ? `<b>🎿</b><span>On y est !</span>` : "";
  sec.innerHTML = `<div class="cd">${cd}</div><div class="wx-body"><p class="small">Météo à Val Thorens…</p></div>`;
  try{
    const trip = days <= 15 && days > -8;
    const url = "https://api.open-meteo.com/v1/forecast?latitude=45.298&longitude=6.58&elevation=2300&current=temperature_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum&timezone=Europe%2FParis"
      + (trip && days > 0 ? "&start_date=2027-03-06&end_date=2027-03-13" : "&forecast_days=7");
    const j = await (await fetch(url)).json();
    const d = j.daily, c = j.current;
    sec.querySelector(".wx-body").innerHTML = `<div class="wx-now"><span class="wx-ic">${WX(c.weather_code)}</span><div><b>${Math.round(c.temperature_2m)} °C</b><small>Val Thorens maintenant · vent ${Math.round(c.wind_speed_10m)} km/h</small></div></div>
      <div class="wx-days">${d.time.map((t, i) => `<div><small>${new Date(t + "T12:00:00").toLocaleDateString("fr-FR", {weekday: "short", day: "numeric"})}</small><span>${WX(d.weather_code[i])}</span><b>${Math.round(d.temperature_2m_max[i])}°</b><small>${Math.round(d.temperature_2m_min[i])}°</small>${d.snowfall_sum[i] > 0 ? `<em>❄️ ${Math.round(d.snowfall_sum[i])} cm</em>` : ""}</div>`).join("")}</div>
      <p class="small">${trip && days > 0 ? "Prévisions pour votre séjour" : "Prévisions des 7 prochains jours, à environ 2 300 m"} · Open-Meteo</p>`;
  }catch(e){ sec.querySelector(".wx-body").innerHTML = '<p class="small">Météo indisponible pour le moment.</p>'; }
}

/* ---------------- Logement choisi (vote final) ---------------- */
const trip = k => (store.trip || []).find(r => r.key === k);
const chosenId = () => (trip("chosen") || {}).value || null;
async function setTrip(key, value){
  const now = new Date().toISOString(), rows = store.trip = store.trip || [], ex = rows.find(r => r.key === key);
  const prev = ex ? {...ex} : null;
  if(ex){ ex.value = value; ex.updated_by = ME; ex.updated_at = now; } else rows.push({key, value, updated_by: ME, updated_at: now});
  try{ await sb("trip?on_conflict=key", {method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: {key, value, updated_by: ME, updated_at: now}}); }
  catch(err){ if(prev) Object.assign(ex, prev); else store.trip = rows.filter(r => r.key !== key); throw err; }
}
function chosenButton(d){
  if(failed.trip) return "";
  const c = chosenId();
  if(c === d.id){ const by = (trip("chosen") || {}).updated_by; return `<div class="choose done"><b>✅ Logement choisi</b>${by ? ` <small>par ${esc(by)}</small>` : ""}<br><button class="btn ghost" type="button" data-choose="" style="margin-top:8px">Annuler ce choix</button></div>`; }
  return `<div class="choose"><button class="btn" type="button" data-choose="${d.id}">${c ? "Choisir celui-ci à la place" : "✅ On prend celui-là"}</button></div>`;
}
function chosenBanner(){
  const box = document.getElementById("chosen-banner"); if(!box) return;
  const d = DATA.find(x => x.id === chosenId());
  box.innerHTML = d ? `<div class="banner ok"><span class="grow">✅ <b>Logement choisi :</b> ${esc(d.name)} · ${esc(d.station)} · ${eur(d.price)} (${eur(Math.round(d.price / 6))} / pers.)</span><a class="btn" href="#${d.id}">Voir</a></div>` : "";
}
async function syncChosenChecklist(done){
  const task = "🏠 Logement", person = "Logement choisi (vote)", at = new Date().toISOString();
  const body = {done, validated_by: done ? ME : null, validated_at: done ? at : null};
  try{
    await sb(`checklist?task=eq.${encodeURIComponent(task)}&person=eq.${encodeURIComponent(person)}`, {method: "PATCH", prefer: "return=minimal", body});
    if(typeof CL_ROWS !== "undefined" && CL_ROWS){ const r = CL_ROWS.find(x => x.task === task && x.person === person); if(r) Object.assign(r, body); }
  }catch(err){ toast("Choix enregistré, mais la checklist n'a pas pu être mise à jour."); }
}
document.addEventListener("click", async e => {
  let b = e.target.closest("[data-choose]");
  if(b){
    if(!needMe()) return;
    if(!b.dataset.sure){ b.dataset.sure = "1"; b.dataset.label = b.textContent; b.textContent = "Confirmer ?"; setTimeout(() => { if(b.isConnected){ delete b.dataset.sure; b.textContent = b.dataset.label; } }, 3000); return; }
    const id = b.dataset.choose;
    try{ await setTrip("chosen", id); }catch(err){ toast("Choix non enregistré, la table « trip » existe-t-elle ?"); return; }
    await syncChosenChecklist(!!id);
    toast(id ? "Logement choisi ✅ (checklist et budget mis à jour)" : "Choix annulé");
    route(true); return;
  }
  if(e.target.closest("[data-add-home]")){
    const d = DATA.find(x => x.id === chosenId()); if(!d) return;
    const l = document.getElementById("bf-label"), a = document.getElementById("bf-amount");
    if(l && a){ l.value = "Logement : " + d.name; a.value = String(d.price); document.getElementById("exp-form")?.scrollIntoView({behavior: "smooth", block: "center"}); a.focus(); }
  }
});

/* ---------------- Couples (budget) ---------------- */
let bmode = "person", cpPick = null;
const couplesList = () => { try{ const v = JSON.parse((trip("couples") || {}).value || "[]"); return Array.isArray(v) ? v.filter(p => Array.isArray(p) && p.length === 2 && PEOPLE.includes(p[0]) && PEOPLE.includes(p[1])) : []; }catch(e){ return []; } };
function couplesUnits(){
  const cp = couplesList(), used = new Set(cp.flat());
  return [...cp, ...PEOPLE.filter(p => !used.has(p)).map(p => [p])];
}
function unitTransfers(s){
  const units = couplesUnits().map(u => ({u, v: Math.round(u.reduce((a, p) => a + s.bal[p], 0) * 100) / 100}));
  const cred = units.filter(x => x.v > 0.004).sort((a, b) => b.v - a.v), debt = units.filter(x => x.v < -0.004).map(x => ({u: x.u, v: -x.v})).sort((a, b) => b.v - a.v);
  const tr = [];
  while(cred.length && debt.length){ const a = Math.min(cred[0].v, debt[0].v); tr.push([debt[0].u, cred[0].u, a]); cred[0].v -= a; debt[0].v -= a; if(cred[0].v < 0.005) cred.shift(); if(debt[0].v < 0.005) debt.shift(); }
  const lab = u => `${u.map(p => avatar(p)).join("")}<b>${u.join(" + ")}</b>`;
  return tr.length ? tr.map(t => `<div class="tr">${lab(t[0])} doit <b class="amt">${eur2(t[2])}</b> à ${lab(t[1])}</div>`).join("") : '<p class="small">Tout le monde est à jour ✅</p>';
}
function couplesBox(){
  if(failed.trip) return `<div class="box" style="margin-top:14px"><h3>👫 Couples</h3><p class="small">La table « trip » n'existe pas encore : lance le SQL fourni, puis recharge la page.</p></div>`;
  const cp = couplesList(), used = new Set(cp.flat());
  return `<div class="box" style="margin-top:14px"><h3>👫 Couples <small class="small">pour régler à trois plutôt qu'à six</small></h3>
    <div class="couples">${cp.length ? cp.map((c, i) => `<span class="couple-chip">${avatar(c[0])}${avatar(c[1])} ${c[0]} + ${c[1]}<button type="button" class="x-del" data-cp-del="${i}" aria-label="Séparer ${c[0]} et ${c[1]}">✕</button></span>`).join("") : '<span class="small">Aucun couple défini.</span>'}</div>
    <p class="small">${cpPick ? `Choisis maintenant la moitié de <b>${cpPick}</b>.` : "Clique sur une personne, puis sur sa moitié."}</p>
    <div class="pills">${PEOPLE.map(p => `<button type="button" data-cp-person="${p}" aria-pressed="${cpPick === p}">${p}${used.has(p) ? " ✓" : ""}</button>`).join("")}</div></div>`;
}
document.addEventListener("click", async e => {
  let b = e.target.closest("[data-bmode]");
  if(b){ bmode = b.dataset.bmode; route(true); return; }
  b = e.target.closest("[data-cp-person]");
  if(b){
    if(!needMe()) return;
    const p = b.dataset.cpPerson;
    if(!cpPick){ cpPick = p; route(true); return; }
    if(cpPick === p){ cpPick = null; route(true); return; }
    const next = couplesList().filter(c => !c.includes(p) && !c.includes(cpPick)); next.push([cpPick, p]); cpPick = null;
    try{ await setTrip("couples", JSON.stringify(next)); }catch(err){ toast("Couple non enregistré."); }
    route(true); return;
  }
  b = e.target.closest("[data-cp-del]");
  if(b){
    if(!needMe()) return;
    const next = couplesList().filter((c, i) => i !== +b.dataset.cpDel);
    try{ await setTrip("couples", JSON.stringify(next)); }catch(err){ toast("Suppression impossible."); }
    if(!next.length) bmode = "person";
    route(true);
  }
});

/* ---------------- Export : copier, partager, PDF ---------------- */
const exportBtns = kind => `<div class="export no-print"><button type="button" class="btn ghost" data-exp="copy" data-kind="${kind}">📋 Copier</button><button type="button" class="btn ghost" data-exp="share" data-kind="${kind}">📤 Partager</button><button type="button" class="btn ghost" data-exp="print">🖨️ PDF / imprimer</button></div>`;
function exportText(kind){
  if(kind === "planning"){
    const rows = store.planning || [];
    return "📅 Planning du séjour ski, 6 au 13 mars 2027\n\n" + WEEK.map(d => {
      const l = SLOTS.map(s => { const r = rows.find(x => x.day === d && x.slot === s[0]); return r && r.content ? `  ${s[1]} : ${r.content}` : ""; }).filter(Boolean);
      return `${dayLabel(d)}${l.length ? "\n" + l.join("\n") : ""}`;
    }).join("\n\n");
  }
  if(kind === "courses"){
    const items = store.shopping || [];
    return "🛒 Liste de courses\n\n" + CATS.map(c => { const g = items.filter(i => (i.category || CATS[0]) === c); return g.length ? c + "\n" + g.map(i => `${i.done ? "☑" : "☐"} ${i.item}`).join("\n") : ""; }).filter(Boolean).join("\n\n");
  }
  const ex = store.expenses || [], s = settle(ex);
  const tr = bmode === "couple" ? "" : s.tr.map(t => `${t[0]} doit ${eur2(t[2])} à ${t[1]}`).join("\n");
  return `💶 Budget du séjour ski\nTotal dépensé : ${eur2(s.total)} (${eur2(s.total / PEOPLE.length)} par personne)\n\n${tr || "Voir le site pour le détail par couple."}\n\nDépenses :\n` + ex.map(x => `- ${x.label} : ${eur2(+x.amount)} (payé par ${x.paid_by})`).join("\n");
}
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-exp]"); if(!b) return;
  if(b.dataset.exp === "print"){ window.print(); return; }
  const text = exportText(b.dataset.kind);
  if(b.dataset.exp === "share" && navigator.share){ try{ await navigator.share({title: "Ski 2027", text}); }catch(err){} return; }
  try{ await navigator.clipboard.writeText(text); toast("Copié, prêt à coller dans un message ✅"); }
  catch(err){ const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); try{ document.execCommand("copy"); toast("Copié ✅"); }catch(x){ toast("Copie impossible sur cet appareil."); } t.remove(); }
});

/* ---------------- Nouveautés depuis la dernière visite ---------------- */
const SEEN_KEY = "ski2027-seen";
async function mountNews(){
  const box = document.getElementById("news-banner"); if(!box) return;
  let since = null; try{ since = localStorage.getItem(SEEN_KEY); }catch(e){}
  if(!since){ try{ localStorage.setItem(SEEN_KEY, new Date().toISOString()); }catch(e){} return; }
  const iso = encodeURIComponent(since), q = (t, f, c) => sb(`${t}?select=${f}&${c}=gt.${iso}`).catch(() => []);
  const [votes, cl, cm, ex, sh, pl] = await Promise.all([q("votes", "voter", "updated_at"), q("checklist", "validated_by", "validated_at"), q("comments", "author", "created_at"), q("expenses", "paid_by", "created_at"), q("shopping", "added_by", "created_at"), q("planning", "updated_by", "updated_at")]);
  const other = (a, k) => a.filter(r => r[k] !== ME).length;
  const items = [[other(votes, "voter"), "vote", "votes", "#"], [other(cl, "validated_by"), "case cochée", "cases cochées", "#checklist"], [other(cm, "author"), "commentaire", "commentaires", "#"], [other(ex, "paid_by"), "dépense", "dépenses", "#budget"], [other(sh, "added_by"), "article", "articles", "#courses"], [other(pl, "updated_by"), "ligne de planning", "lignes de planning", "#planning"]].filter(x => x[0] > 0);
  box.innerHTML = items.length ? `<div class="banner"><span class="grow">🆕 Depuis ta dernière visite : ${items.map(x => `<a href="${x[3]}"><b>${x[0]} ${x[0] > 1 ? x[2] : x[1]}</b></a>`).join(", ")}.</span><button type="button" class="btn ghost" data-news-ok>Marquer comme lu</button></div>` : "";
}
document.addEventListener("click", e => {
  if(!e.target.closest("[data-news-ok]")) return;
  try{ localStorage.setItem(SEEN_KEY, new Date().toISOString()); }catch(err){}
  document.getElementById("news-banner").innerHTML = "";
});

/* ---------------- Branchement ---------------- */
const EXTRA = {
  views: {carte: viewCarte, comparer: viewComparer, transport: viewTransport, budget: viewBudget, courses: viewCourses, planning: viewPlanning},
  needs: {budget: ["expenses"], courses: ["shopping"], planning: ["planning"]}
};
mountWeather();
cmpSync();
loadT("trip").then(() => route(true));
mountNews();
meListeners.push(() => mountNews());
loadT("comments").then(() => { const h = decodeURIComponent(location.hash.slice(1)); if(DATA.some(d => d.id === h)) cmRefresh(h); });
setInterval(async () => {
  if(await loadT("trip")) route(true);
  const h = decodeURIComponent(location.hash.slice(1)), base = h.split("/")[0];
  if(EXTRA.needs[base]){ const ch = await Promise.all(EXTRA.needs[base].map(loadT)); if(ch.some(Boolean)) route(true); }
  else if(DATA.some(d => d.id === h)){ if(await loadT("comments") && !typing()) cmRefresh(h); }
}, 25000);

/* ---------------- Forfaits de ski ---------------- */
// Tarifs adultes 2026-2027, 6 jours, haute saison, hors promotions (les3vallees.com ; guide-ski.fr pour Val Thorens-Orelle).
const PASS_3V = 421, PASS_VT = 330.5;
function passBox(d){
  const t = PASS_3V, loc = d.station === "Val Thorens";
  return `<div class="box pass"><h3>🎟️ Forfait de ski (6 adultes)</h3>
    <div class="pass-grid">
      <div><small>Forfait 3 Vallées · 6 jours</small><b>${eur(t)} / pers.</b><span>${eur(t * 6)} pour le groupe</span></div>
      ${loc ? `<div><small>Val Thorens–Orelle seul · 6 jours</small><b>${eur2(PASS_VT)} / pers.</b><span>${eur2(PASS_VT * 6)} pour le groupe</span></div>` : ""}
      <div class="tot"><small>Logement + forfait 3 Vallées</small><b>${eur(Math.round(d.price / 6 + t))} / pers.</b><span>${eur(d.price + t * 6)} pour le groupe</span></div>
    </div>
    <p class="small">Tarif adulte 18-74 ans, haute saison 2026-2027, hors promotions. Vérifie le prix à ta date et les offres sur le site officiel avant d'acheter.</p></div>`;
}


/* ---------------- Proposer un logement ---------------- */
const STATIONS = ["Val Thorens", "Les Menuires", "Méribel", "Méribel-Mottaret", "Saint-Martin-de-Belleville", "Courchevel", "Orelle", "Autre"];
function propBox(){
  const box = document.getElementById("prop-box"); if(!box) return;
  const rows = store.proposals || [];
  const list = failed.proposals
    ? `<p class="small">⚙️ Les propositions sont indisponibles : table « proposals » manquante dans Supabase (SQL à lancer, puis recharge la page).</p>`
    : rows.map(p => `<div class="prop">
        <div class="prop-main"><b>${esc(p.name)}</b>
          <small>${esc(p.station || "")}${p.rooms ? " · " + p.rooms + " ch." : ""}${p.price ? " · " + eur(p.price) + " (" + eur(Math.round(p.price / 6)) + " / pers.)" : ""}</small>
          ${p.note ? `<p>${esc(p.note)}</p>` : ""}
          <small class="by">${avatar(p.proposed_by || "?")} ${esc(p.proposed_by || "")} · ${when(p.created_at)}</small></div>
        <div class="prop-act"><a class="btn ghost" href="${esc(p.url)}" target="_blank" rel="noopener">Voir l'annonce ↗</a>
          ${p.proposed_by === ME ? `<button type="button" class="x-del" data-prop-del="${p.id}" title="Supprimer ma proposition" aria-label="Supprimer ma proposition">✕</button>` : ""}</div></div>`).join("");
  box.innerHTML = `<section class="panel prop-panel"><div class="prop-head"><h2>💡 Propositions du groupe${rows.length ? ` <small>${rows.length}</small>` : ""}</h2><button type="button" class="btn" data-prop-open>＋ Proposer un logement</button></div>
    ${list || '<p class="small">Tu as repéré un logement ? Propose-le au groupe : il apparaîtra ici pour tout le monde.</p>'}</section>`;
}
let propDlg;
function propDialog(){
  if(propDlg) return propDlg;
  propDlg = document.createElement("dialog");
  propDlg.className = "who-dialog prop-dialog"; propDlg.setAttribute("aria-labelledby", "prop-title");
  propDlg.innerHTML = `<form method="dialog" class="prop-form" novalidate>
    <h2 id="prop-title">Proposer un logement 💡</h2>
    <p class="small">Il sera visible par tout le monde sur la page d'accueil, avec ton prénom.</p>
    <label>Nom du logement *<input name="name" type="text" maxlength="90" required placeholder="Ex. Chalet les Cimes, 4 chambres"></label>
    <label>Lien de l'annonce *<input name="url" type="url" inputmode="url" required placeholder="https://…"></label>
    <div class="prop-row">
      <label>Station<select name="station">${STATIONS.map(s => `<option>${s}</option>`).join("")}</select></label>
      <label>Chambres<input name="rooms" type="number" min="1" max="10" inputmode="numeric" placeholder="3"></label>
      <label>Prix total, 7 nuits (€)<input name="price" type="number" min="0" step="10" inputmode="numeric" placeholder="2500"></label>
    </div>
    <label>Pourquoi celui-là ?<textarea name="note" rows="2" maxlength="300" placeholder="Spa, ski aux pieds, super vue…"></textarea></label>
    <p class="small prop-err" role="alert" hidden></p>
    <div class="who-foot"><button type="button" class="btn ghost" data-prop-cancel>Annuler</button><button type="submit" class="btn">Proposer</button></div>
  </form>`;
  document.body.appendChild(propDlg);
  const f = propDlg.querySelector("form"), err = propDlg.querySelector(".prop-err");
  const fail = m => { err.textContent = m; err.hidden = false; };
  propDlg.querySelector("[data-prop-cancel]").addEventListener("click", () => propDlg.close());
  propDlg.addEventListener("click", e => { if(e.target === propDlg) propDlg.close(); });
  f.addEventListener("submit", async e => {
    e.preventDefault(); err.hidden = true;
    if(!needMe()){ fail("Choisis d'abord qui tu es (« Qui suis-je ? »)."); return; }
    const v = Object.fromEntries(new FormData(f)), name = (v.name || "").trim(), url = (v.url || "").trim();
    if(!name){ fail("Donne un nom au logement."); return; }
    if(!/^https?:\/\/[^\s]+\.[^\s]+/i.test(url)){ fail("Colle le lien complet de l'annonce (https://…)."); return; }
    const row = {name, url, station: v.station, rooms: v.rooms ? +v.rooms : null, price: v.price ? Math.round(+v.price) : null, note: (v.note || "").trim() || null, proposed_by: ME};
    const btn = f.querySelector("[type=submit]"); btn.disabled = true;
    try{
      const r = await sb("proposals", {method: "POST", prefer: "return=representation", body: row});
      store.proposals = [r && r[0] ? r[0] : {...row, id: Date.now(), created_at: new Date().toISOString()}, ...(store.proposals || [])];
      failed.proposals = false; propBox(); f.reset(); propDlg.close(); toast("Proposition ajoutée ✅"); burst(innerWidth / 2, innerHeight / 2, "💡");
    }catch(er){ fail("Pas enregistré. La table « proposals » existe-t-elle dans Supabase ?"); }
    btn.disabled = false;
  });
  return propDlg;
}
document.addEventListener("click", async e => {
  if(e.target.closest("[data-prop-open]")){ if(!needMe()) return; const d = propDialog(); d.querySelector(".prop-err").hidden = true; d.showModal(); return; }
  const del = e.target.closest("[data-prop-del]"); if(!del) return;
  if(!del.dataset.sure){ del.dataset.sure = 1; del.textContent = "Sûr ?"; setTimeout(() => { if(del.isConnected){ delete del.dataset.sure; del.textContent = "✕"; } }, 3000); return; }
  const id = del.dataset.propDel, old = store.proposals;
  store.proposals = old.filter(p => String(p.id) !== String(id)); propBox();
  try{ await sb(`proposals?id=eq.${id}`, {method: "DELETE"}); }catch(er){ store.proposals = old; propBox(); toast("Suppression impossible."); }
});
loadT("proposals").then(propBox);
meListeners.push(propBox);
setInterval(async () => { if(document.getElementById("prop-box") && document.getElementById("prop-box").offsetParent && !propDlg?.open && await loadT("proposals")) propBox(); }, 25000);
