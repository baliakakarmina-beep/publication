// Winter Arc · widget iPhone « Ta prochaine étape » (app Scriptable, gratuite)
// Ce code est copié par le bouton « Copier le code du widget » de l'app sur ton iPhone :
// ton lien et tes réglages sont déjà remplis ci-dessous. Ne partage pas ce script (il contient ta clé).
//
// Il lit la même copie chiffrée de ton agenda que l'app (gist de Koraki, AES-GCM),
// ajoute tes séances (lun, mer, ven, sam) et tes tâches, puis affiche la première chose à faire
// avec un compte à rebours. Toucher le widget ouvre l'app.
// Il lit aussi la synchro (ce que tu coches sur PC ou iPhone) et programme tes rappels de séance.

const LIEN = "__LIEN__";
const REGLAGES = __REGLAGES__;

// ---------- couleurs (thème clair « Apple sport ») ----------
const C = {
  fond1: new Color("#ffffff"), fond2: new Color("#f2f2f7"),
  texte: new Color("#1c1c1e"), gris: new Color("#3c3c43", 0.6),
  rouge: new Color("#ff3b30"), rose: new Color("#ff2d55"), orange: new Color("#ff9500"), bleu: new Color("#007aff"),
};
const URG = {
  late: { c: C.rouge, msg: "En retard. Maintenant, pas dans 5 min." },
  now: { c: C.rouge, msg: "🔥 Moins de 30 min. Lève-toi, prépare-toi." },
  soon: { c: C.orange, msg: "⚡ Moins d'1 h. Termine et enchaîne." },
  ok: { c: null, msg: "Tu as le temps, mais c'est la suivante." },
};
const ICONES = { "École": "🎓", "Sport": "🏋️", "Famille": "👨‍👩‍👦", "Perso": "📅", "Live": "🔴" };
const JOURS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];

// ---------- petits outils ----------
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const debutJour = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const ajouterJours = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dowLun = d => (d.getDay() + 6) % 7;
const aHeure = (d, hm) => { const [h, m] = String(hm || "00:00").split(":").map(Number); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m); };
const parseYmd = k => { const [a, m, j] = k.split("-").map(Number); return new Date(a, m - 1, j); };
function titreCourt(t) {
  t = String(t || "").replace(/\s*\([^()]*\)\s*$/, "").trim();
  if (t.includes(" - ")) {
    const p = t.split(" - ").map(s => s.trim()).find(s => s.length >= 4 && /[a-zà-ÿ]/.test(s));
    if (p) t = p;
  }
  return t.length > 40 ? t.slice(0, 38).trim() + "…" : t;
}
function quand(e) {
  const auj = debutJour(new Date()), j = Math.round((debutJour(e.at) - auj) / 864e5);
  const h = `${pad(e.at.getHours())}:${pad(e.at.getMinutes())}`;
  return (j === 0 ? "Aujourd'hui" : j === 1 ? "Demain" : `${JOURS[dowLun(e.at)]} ${e.at.getDate()}`) + " · " + h;
}

// ---------- déchiffrement AES-256-GCM en JavaScript pur (Scriptable n'a pas crypto) ----------
function b64(t) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  t = t.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const out = new Uint8Array(Math.floor(t.length * 3 / 4));
  let bits = 0, val = 0, i = 0;
  for (const ch of t) {
    val = (val << 6) | A.indexOf(ch); bits += 6;
    if (bits >= 8) { bits -= 8; out[i++] = (val >> bits) & 255; }
  }
  return out;
}
function utf8(o) {
  let s = "", i = 0;
  while (i < o.length) {
    const a = o[i++];
    let cp;
    if (a < 128) cp = a;
    else if (a < 224) cp = ((a & 31) << 6) | (o[i++] & 63);
    else if (a < 240) cp = ((a & 15) << 12) | ((o[i++] & 63) << 6) | (o[i++] & 63);
    else cp = ((a & 7) << 18) | ((o[i++] & 63) << 12) | ((o[i++] & 63) << 6) | (o[i++] & 63);
    s += String.fromCodePoint(cp);
  }
  return s;
}
const SBOX = (() => {
  const s = new Uint8Array(256);
  let p = 1, q = 1;
  do {
    p = p ^ ((p << 1) & 255) ^ (p & 128 ? 0x1b : 0);
    q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 0x09;
    const x = q ^ ((q << 1 | q >> 7) & 255) ^ ((q << 2 | q >> 6) & 255) ^ ((q << 3 | q >> 5) & 255) ^ ((q << 4 | q >> 4) & 255);
    s[p] = x ^ 0x63;
  } while (p !== 1);
  s[0] = 0x63;
  return s;
})();
const xt = a => ((a << 1) ^ (a & 128 ? 0x1b : 0)) & 255;
function cleEtendue(k) {            // AES-256 : 15 clés de tour
  const w = new Uint8Array(240); w.set(k);
  let rcon = 1;
  for (let i = 32; i < 240; i += 4) {
    let t = w.slice(i - 4, i);
    if (i % 32 === 0) { t = [SBOX[t[1]] ^ rcon, SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]]; rcon = xt(rcon); }
    else if (i % 32 === 16) t = t.map(b => SBOX[b]);
    for (let j = 0; j < 4; j++) w[i + j] = w[i - 32 + j] ^ t[j];
  }
  return w;
}
function chiffrerBloc(w, b) {
  const s = Uint8Array.from(b);
  for (let i = 0; i < 16; i++) s[i] ^= w[i];
  for (let r = 1; r <= 14; r++) {
    for (let i = 0; i < 16; i++) s[i] = SBOX[s[i]];
    const t = Uint8Array.from(s);                       // décalage des lignes
    for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) s[c * 4 + l] = t[((c + l) % 4) * 4 + l];
    if (r < 14) for (let c = 0; c < 4; c++) {           // mélange des colonnes
      const [a0, a1, a2, a3] = s.slice(c * 4, c * 4 + 4), x = a0 ^ a1 ^ a2 ^ a3;
      s[c * 4] ^= x ^ xt(a0 ^ a1); s[c * 4 + 1] ^= x ^ xt(a1 ^ a2); s[c * 4 + 2] ^= x ^ xt(a2 ^ a3); s[c * 4 + 3] ^= x ^ xt(a3 ^ a0);
    }
    for (let i = 0; i < 16; i++) s[i] ^= w[r * 16 + i];
  }
  return s;
}
function dechiffrerGCM(cle, iv, donnees) {   // GCM = AES en mode compteur (+ étiquette de 16 octets, ignorée ici)
  const w = cleEtendue(cle), n = donnees.length - 16, out = new Uint8Array(n), ctr = new Uint8Array(16);
  ctr.set(iv);
  for (let i = 0, bloc = 2; i < n; i += 16, bloc++) {
    ctr[12] = bloc >>> 24; ctr[13] = (bloc >>> 16) & 255; ctr[14] = (bloc >>> 8) & 255; ctr[15] = bloc & 255;
    const k = chiffrerBloc(w, ctr);
    for (let j = 0; j < 16 && i + j < n; j++) out[i + j] = donnees[i + j] ^ k[j];
  }
  return out;
}

// ---------- l'agenda (en ligne, sinon la dernière copie gardée sur le téléphone) ----------
const fm = FileManager.local(), CACHE = fm.joinPath(fm.documentsDirectory(), "objectif-salle-agenda.json");
async function agenda() {
  const g = (LIEN.match(/[#&]g=([^&]+)/) || [])[1], k = (LIEN.match(/[#&]k=([^&]+)/) || [])[1];
  try {
    if (!g || !k) throw new Error("lien incomplet");
    const rep = await new Request("https://api.github.com/gists/" + g).loadJSON();
    const paquet = JSON.parse(rep.files["jarvis.json"].content);
    const d = JSON.parse(utf8(dechiffrerGCM(b64(decodeURIComponent(k)), b64(paquet.iv), b64(paquet.donnees))));
    const jours = d.agenda14 || d.semaine || {};
    fm.writeString(CACHE, JSON.stringify(jours));
    return jours;
  } catch (e) {
    console.log("Agenda hors ligne : " + e);
    return fm.fileExists(CACHE) ? JSON.parse(fm.readString(CACHE)) : {};
  }
}

// ---------- la synchro (gist secret, même clé) : ce que tu as coché, sur PC ou iPhone ----------
const CACHE_SYNC = fm.joinPath(fm.documentsDirectory(), "objectif-salle-fait.json");
async function faitSynchro() {
  const k = (LIEN.match(/[#&]k=([^&]+)/) || [])[1];
  try {
    if (!REGLAGES.sync || !k) throw new Error("pas de synchro");
    const rep = await new Request("https://api.github.com/gists/" + REGLAGES.sync).loadJSON();
    const paquet = JSON.parse(rep.files["objectif-salle.json"].content);
    const st = JSON.parse(utf8(dechiffrerGCM(b64(decodeURIComponent(k)), b64(paquet.iv), b64(paquet.donnees))));
    const fait = [
      ...Object.entries(st.status || {}).filter(([, v]) => v === "done" || v === "moved").map(([d]) => "s@" + d),
      ...Object.keys(st.taskDone || {}),
    ];
    const plus = { fait, schedule: st.settings && st.settings.schedule, time: st.settings && st.settings.time,
      tasks: st.tasks, rappels: st.settings ? st.settings.rappels !== false : true, overrides: st.overrides || {}, agenda: st.agenda || null };
    fm.writeString(CACHE_SYNC, JSON.stringify(plus));
    return plus;
  } catch (e) {
    return fm.fileExists(CACHE_SYNC) ? JSON.parse(fm.readString(CACHE_SYNC)) : null;
  }
}

// ---------- même logique que l'app : la première chose pas finie ----------
function etapes(jours) {
  const now = new Date(), auj = debutJour(now), out = [];
  const ext = [];
  for (const [jour, liste] of Object.entries(jours)) for (const e of liste) {
    if (e.journee) continue;
    const at = aHeure(parseYmd(jour), e.debut);
    ext.push({ kind: "ext", key: `g@${jour}@${e.debut}@${String(e.titre).slice(0, 40)}`, date: jour, agenda: e.agenda, at, end: new Date(at.getTime() + (e.fin_min - e.debut_min) * 6e4),
      title: titreCourt(e.titre), icon: ICONES[e.agenda] || "📅" });
  }
  const pris = new Set();
  for (let i = 0; i < 8; i++) {
    const d = ajouterJours(auj, i), k = ymd(d);
    const t = k in (REGLAGES.overrides || {}) ? REGLAGES.overrides[k] : k >= REGLAGES.startDate ? REGLAGES.schedule[dowLun(d)] : null;
    if (t && !(REGLAGES.fait || []).includes("s@" + k)) {
      const sport = ext.find(x => x.date === k && x.agenda === "Sport" && !pris.has(x));
      if (sport) pris.add(sport);
      const at = sport ? sport.at : aHeure(d, REGLAGES.time);
      const typ = REGLAGES.types[t] || { name: "Séance", emoji: "🏋️" };
      out.push({ kind: "session", key: "s@" + k, at, end: sport ? sport.end : new Date(at.getTime() + 90 * 6e4), title: typ.name, icon: typ.emoji });
    }
    for (const tk of REGLAGES.tasks) {
      const ok = tk.kind === "once" ? tk.date === k : tk.kind === "daily" ? (!tk.from || k >= tk.from) : (dowLun(d) === Number(tk.day) && (!tk.from || k >= tk.from));
      if (!ok || (REGLAGES.fait || []).includes(tk.id + "@" + k)) continue;
      const at = aHeure(d, tk.time);
      out.push({ kind: "task", key: tk.id + "@" + k, at, end: new Date(at.getTime() + 60 * 6e4), title: tk.title, icon: tk.icon || "📌" });
    }
  }
  for (const e of ext) if (!pris.has(e)) out.push(e);
  const fait = new Set(REGLAGES.fait || []);
  return out.filter(e => e.end > now && !fait.has(e.key)).sort((a, b) => a.at - b.at);
}

// ---------- rappels : notifications iPhone programmées à l'avance ----------
async function programmerRappels(liste) {
  try {
    const avant = await Notification.allPending();
    const miens = avant.filter(n => n.threadIdentifier === "objectif-salle").map(n => n.identifier);
    if (miens.length) Notification.removePending(miens);
    if (REGLAGES.rappels === false) return;
    const now = Date.now();
    for (const e of liste.slice(0, 12)) {
      if (e.kind === "ext" && e.agenda !== "Sport") continue;
      const pas = e.kind === "task"
        ? [[0, `${e.icon} ${e.title}`, "C'est l'heure, 10 minutes et c'est fait."]]
        : [[60, `Dans 1 h : ${e.icon} ${e.title}`, "Prépare ton sac et ta gourde 💧"],
           [0, `C'est l'heure : ${e.icon} ${e.title}`, "Go, la séance ne se fera pas toute seule 🔥"],
           [-20, `En retard : ${e.icon} ${e.title}`, "Pas de séance manquée aujourd'hui. Vas-y maintenant."]];
      for (const [min, titre, texte] of pas) {
        const quandN = new Date(e.at.getTime() - min * 6e4);
        if (quandN.getTime() <= now) continue;
        const n = new Notification();
        n.identifier = `salle-${e.key}-${min}`; n.threadIdentifier = "objectif-salle";
        n.title = titre; n.body = texte; n.openURL = LIEN; n.sound = "default";
        n.setTriggerDate(quandN);
        await n.schedule();
      }
    }
  } catch (err) { console.log("Rappels : " + err); }
}

// ---------- agenda intelligent : même moteur que l'app (agenda-ia.js, téléchargé et gardé sur le téléphone) ----------
async function moteurAgenda() {
  const base = LIEN.split("#")[0].replace(/[^/]*$/, "");
  const CODE = fm.joinPath(fm.documentsDirectory(), "objectif-salle-agenda-ia.js");
  let code = null;
  try { const r = new Request(base + "agenda-ia.js?v=" + Date.now()); r.timeoutInterval = 15; code = await r.loadString(); if (code.includes("function plan")) fm.writeString(CODE, code); else code = null; } catch (e) { /* hors ligne */ }
  if (!code && fm.fileExists(CODE)) code = fm.readString(CODE);
  if (!code) return null;
  try { const mod = { exports: {} }; new Function("module", "window", code)(mod); if (mod.exports.plan) return mod.exports; } catch (e) { /* on essaie en module */ }
  const M = fm.joinPath(fm.documentsDirectory(), "objectif-salle-agenda-ia-module.js"); fm.writeString(M, code);
  return importModule(M);
}
async function routineChiffree() {
  const CR = fm.joinPath(fm.documentsDirectory(), "objectif-salle-routine.ics");
  try {
    const k = (LIEN.match(/[#&]k=([^&]+)/) || [])[1], base = LIEN.split("#")[0].replace(/[^/]*$/, "");
    const p = await new Request(base + "routine-marc.enc.json?v=" + Date.now()).loadJSON();
    const ics = JSON.parse(utf8(dechiffrerGCM(b64(decodeURIComponent(k)), b64(p.iv), b64(p.donnees)))).ics;
    if (ics) fm.writeString(CR, ics);
    return ics;
  } catch (e) { return fm.fileExists(CR) ? fm.readString(CR) : null; }
}
/** { A, plan, liste } : le planning réorganisé + les étapes à venir au format du widget */
async function listeAgenda(jours) {
  try {
    const ag = REGLAGES.agenda; if (!ag || ag.on === false) return null;
    const A = await moteurAgenda(); if (!A) return null;
    const ics = ag.ics || await routineChiffree(); if (!ics) return null;
    const now = new Date(), today = A.dayNum(ymd(now)), mon = today - A.dowOf(today);
    const fixed = [];
    for (const [jour, liste] of Object.entries(jours)) for (const e of liste) {
      if (e.journee || e.agenda === "Live" || e.agenda === "Sport") continue;
      const s = A.absOf(jour, e.debut), cours = e.agenda === "École";
      fixed.push({ id: `g@${jour}@${e.debut}@${String(e.titre).slice(0, 40)}`, title: (ICONES[e.agenda] || "📅") + " " + titreCourt(e.titre), cat: cours ? "boulot" : "maison", kind: cours ? "cours" : "externe", s, e: s + Math.max(5, e.fin_min - e.debut_min) });
    }
    for (const x of ag.imprevus || []) {
      const s = A.absOf(x.day, x.start); let e = A.absOf(x.endDay || x.day, x.end || x.start); if (e <= s) e += 1440;
      fixed.push({ id: "imp:" + x.id, title: /^\p{Extended_Pictographic}/u.test(x.title) ? x.title : "📌 " + x.title, cat: x.cat || "maison", kind: "imprevu", s, e });
    }
    const plan = A.plan({ from: A.dayStr(mon - 7), to: A.dayStr(today + 3), base: A.expand(A.parseICS(ics), mon - 7, today + 3), fixed, voyages: ag.voyages || [], settings: ag.settings, notBefore: ag.postponed || {} });
    const fait = new Set(REGLAGES.fait || []), nowAbs = today * 1440 + now.getHours() * 60 + now.getMinutes(), liste = [];
    const enDate = abs => { const dj = A.dayOfAbs(abs), [a, m, j] = A.dayStr(dj).split("-").map(Number); return new Date(a, m - 1, j, 0, abs - dj * 1440); };
    for (const [jour, r] of Object.entries(plan.days)) for (const it of r.items) {
      if (it.cont || it.kind === "trajet" || it.e <= nowAbs || fait.has(it.id) || (it.role === "salle" && fait.has("s@" + jour))) continue;
      const ic = (it.title.match(/^\p{Extended_Pictographic}\uFE0F?/u) || ["📌"])[0], titre = it.title.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, "");
      liste.push({ kind: it.role === "salle" ? "session" : "task", key: it.id, jour, it, date: jour, at: enDate(it.s), end: enDate(it.e), title: titre, icon: ic });
    }
    liste.sort((a, b) => a.at - b.at);
    return { A, plan, liste };
  } catch (err) { console.log("Agenda intelligent : " + err); return null; }
}
/** une notification par étape, avec « Fait » / « Pas fait » (les boutons ouvrent l'app, qui enregistre la réponse) */
async function rappelsAgenda(pl) {
  try {
    const avant = await Notification.allPending();
    const miens = avant.filter(n => n.threadIdentifier === "objectif-salle").map(n => n.identifier);
    if (miens.length) Notification.removePending(miens);
    if (REGLAGES.rappels === false) return;
    const lien = LIEN.includes("#") ? LIEN : LIEN + "#", now = Date.now(), A = pl.A;
    // 7 jours d'avance : si iOS ne relance pas le widget pendant un moment, les rappels déjà programmés arrivent quand même (limite iOS : 64)
    for (const e of pl.liste.filter(x => x.at.getTime() > now && x.at.getTime() < now + 7 * 864e5 && !["cours", "externe", "trajet"].includes(x.it.kind)).slice(0, 60)) {
      const n = new Notification();
      n.identifier = `salle-ia-${e.key}`; n.threadIdentifier = "objectif-salle";
      n.title = `${e.icon} ${e.title}`;
      n.body = `${A.hm(e.it.s)} – ${A.hm(e.it.e)}${e.it.why ? " · " + e.it.why : ""}`;
      n.openURL = LIEN; n.sound = "default";
      if (!e.it.fixed || e.it.role === "salle") {
        const q = `&aid=${encodeURIComponent(e.key)}&ad=${e.jour}`;
        n.addAction("✅ Fait", lien + "&act=fait" + q, false);
        n.addAction("❌ Pas fait", lien + "&act=pasfait" + q, true);
      }
      n.setTriggerDate(e.at);
      await n.schedule();
    }
  } catch (err) { console.log("Rappels agenda : " + err); }
}

// ---------- le type d'activité : il donne la couleur du carré ----------
const TYPES = {
  sport:   { nom: "SPORT",   c: ["#ff2d55", "#ff6a3d"], sf: "figure.strengthtraining.traditional" },
  ecole:   { nom: "ÉCOLE",   c: ["#0a84ff", "#5ac8fa"], sf: "graduationcap.fill" },
  courses: { nom: "COURSES", c: ["#30b94d", "#7ed957"], sf: "cart.fill" },
  menage:  { nom: "MAISON",  c: ["#5e5ce6", "#a78bfa"], sf: "house.fill" },
  live:    { nom: "LIVE",    c: ["#9b51e0", "#e056fd"], sf: "dot.radiowaves.left.and.right" },
  famille: { nom: "FAMILLE", c: ["#ff9500", "#ffcc00"], sf: "heart.fill" },
  perso:   { nom: "PERSO",   c: ["#636366", "#aeaeb2"], sf: "calendar" },
};
function typeActivite(e) {
  const t = String(e.title || "").toLowerCase();
  if (e.kind === "session" || e.agenda === "Sport") return TYPES.sport;
  if (e.agenda === "École") return TYPES.ecole;
  if (e.agenda === "Live" || /stream|live/.test(t)) return TYPES.live;
  if (e.agenda === "Famille") return TYPES.famille;
  if (/course|meal prep|marché/.test(t)) return TYPES.courses;
  if (/vaisselle|lessive|ranger|ménage|menage|linge|poubelle|aspirateur/.test(t)) return TYPES.menage;
  return TYPES.perso;
}

// ---------- le code couleur de l'urgence : il ne colore QUE le cercle ----------
const CERCLE = {
  ok:   ["#5b3fd1", "#2bd0ff"],   // tu as le temps : violet → cyan
  soon: ["#ff9500", "#ffcc00"],   // 1 h ou moins : orange-jaune
  now:  ["#ff2d55", "#ff3b30"],   // 30 min ou moins : rouge
  late: ["#d70015", "#ff3b30"],   // en retard : rouge foncé
};
function melange(c1, c2, t) {
  const h = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const [a, b] = [h(c1), h(c2)];
  return new Color("#" + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join(""));
}
/** Cercle de progression : piste gris clair, arc épais à bouts ronds, dégradé le long de l'arc */
function cercle(p, urg, S, piste = new Color("#e3e2ee")) {
  const dc = new DrawContext();
  dc.size = new Size(S, S); dc.opaque = false; dc.respectScreenScale = false;
  const ep = S * 0.13, r = (S - ep) / 2 - 2, cx = S / 2, cy = S / 2;
  const pt = deg => new Point(cx + r * Math.cos((deg - 90) * Math.PI / 180), cy + r * Math.sin((deg - 90) * Math.PI / 180));
  const rond = (deg, col) => { const q = pt(deg); dc.setFillColor(col); dc.fillEllipse(new Rect(q.x - ep / 2, q.y - ep / 2, ep, ep)); };
  const chemin = new Path(); for (let i = 0; i <= 120; i++) i ? chemin.addLine(pt(i * 3)) : chemin.move(pt(0));
  dc.addPath(chemin); dc.setStrokeColor(piste); dc.setLineWidth(ep); dc.strokePath();
  const fin = 360 * Math.min(1, Math.max(0.03, p)), [c1, c2] = CERCLE[urg], pas = Math.max(8, Math.round(fin / 2));
  for (let i = 0; i < pas; i++) {               // l'arc, morceau par morceau, en changeant de couleur
    const seg = new Path(); seg.move(pt(fin * i / pas)); seg.addLine(pt(fin * (i + 1) / pas + 0.6));
    dc.addPath(seg); dc.setStrokeColor(melange(c1, c2, i / pas)); dc.setLineWidth(ep); dc.strokePath();
  }
  rond(0, melange(c1, c2, 0)); rond(fin, melange(c1, c2, 1));   // bouts arrondis
  return dc.getImage();
}
/** Le carré (façon pochette) : dégradé du type d'activité, et au centre le cercle d'urgence autour de l'emoji */
function carre(e, type, p, urg) {
  const S = 360, dc = new DrawContext();
  dc.size = new Size(S, S); dc.opaque = true; dc.respectScreenScale = false;
  const [c1, c2] = type.c;
  for (let i = 0; i < 90; i++) {
    dc.setFillColor(melange(c1, c2, i / 89));
    const path = new Path(), x = (i / 90) * 2 * S, w = (2 * S) / 90 + 2;
    path.addLines([new Point(x, 0), new Point(x + w, 0), new Point(x + w - S, S), new Point(x - S, S)]);
    path.closeSubpath(); dc.addPath(path); dc.fillPath();
  }
  dc.setFillColor(new Color("#ffffff", 0.12)); dc.fillEllipse(new Rect(-S * 0.35, -S * 0.45, S * 1.1, S * 0.95));
  // le cercle d'urgence autour de l'emoji, posé directement sur le carré (piste blanche transparente)
  const D = S * 0.74, x0 = (S - D) / 2;
  dc.drawImageInRect(cercle(p, urg, 300, new Color("#ffffff", 0.30)), new Rect(x0, x0, D, D));
  dc.setFont(Font.systemFont(112)); dc.setTextAlignedCenter(); dc.setTextColor(Color.white());
  dc.drawTextInRect(e.icon, new Rect(0, S / 2 - 76, S, 150));
  return dc.getImage();
}

// ---------- le paysage de la carte « Prochaine action » de l'app (mêmes couleurs, mêmes montagnes) ----------
const SCN = {
  sport: { sky: ["#FBD6CB", "#FFF4EE"], sun: "#FFB08A", far: "#F2B2A3", mid: "#E27C6E", near: "#C5584C", rock: "#8E3B33" },
  alimentation: { sky: ["#E4F4D6", "#FFF8E6"], sun: "#FFD66B", far: "#BFE2A6", mid: "#86C878", near: "#4FA15C", rock: "#2F7A45" },
  etude: { sky: ["#1B2A60", "#4D66B2"], sun: "#F3F6FF", far: "#5B70B8", mid: "#3B4F95", near: "#26356E", rock: "#E9F2FF" },
  maison: { sky: ["#382A60", "#C47A92"], sun: "#FFB27A", far: "#8C6AA8", mid: "#5E4A8A", near: "#3C2F66", rock: "#2A2046" },
  live: { sky: ["#1F0F3C", "#6A3CA6"], sun: "#F2E6FF", far: "#7A52B5", mid: "#553286", near: "#3A2160", rock: "#21103F" },
  perso: { sky: ["#D9EAFB", "#F6FAFF"], sun: "#FFF2C8", far: "#B9D3EA", mid: "#8FB7DB", near: "#6A9CC8", rock: "#5C88B8" },
};
const SCENE_DE = { sport: "sport", ecole: "etude", courses: "alimentation", menage: "maison", live: "live", famille: "perso", perso: "perso" };
const FOND_CARTE = { sport: "#FCEBE9", alimentation: "#E6F6EC", etude: "#E6EEFB", maison: "#EEEDFB", live: "#F1E9FB", perso: "#EEF0F3" };
/** Dessine le paysage (viewBox 577×412, calé à droite comme dans l'app), avec un fondu clair pour lire le texte */
function paysage(k, W, H, fondu) {
  const S = SCN[k] || SCN.perso, dc = new DrawContext();
  dc.size = new Size(W, H); dc.opaque = true; dc.respectScreenScale = false;
  const sc = Math.max(W / 577, H / 412), ox = W - 577 * sc, oy = (H - 412 * sc) / 2;
  const P = (x, y) => new Point(ox + x * sc, oy + y * sc);
  const poly = (pts, col, a = 1) => { const p = new Path(); p.addLines(pts.map(([x, y]) => P(x, y))); p.closeSubpath(); dc.addPath(p); dc.setFillColor(new Color(col, a)); dc.fillPath(); };
  const rond = (x, y, r, col, a = 1) => { dc.setFillColor(new Color(col, a)); dc.fillEllipse(new Rect(ox + (x - r) * sc, oy + (y - r) * sc, 2 * r * sc, 2 * r * sc)); };
  for (let i = 0; i < 60; i++) { dc.setFillColor(melange(S.sky[0], S.sky[1], i / 59)); dc.fillRect(new Rect(0, H * i / 60, W, H / 60 + 1)); }   // ciel en dégradé
  if (k === "sport") { rond(436, 168, 96, S.sun, .16); rond(436, 168, 60, S.sun, .92); }
  if (k === "alimentation") { rond(470, 120, 92, S.sun, .16); rond(470, 120, 56, S.sun, .9); }
  if (k === "etude" || k === "live") { rond(478, 90, k === "etude" ? 26 : 34, S.sun); [[330, 60], [400, 40], [520, 60], [300, 110], [560, 120], [360, 130], [470, 30], [250, 70]].forEach(([x, y], i) => rond(x, y, i % 2 ? 1.3 : 2, "#ffffff")); }
  if (k === "etude") rond(490, 82, 24, S.sky[0]);
  if (k === "maison") rond(420, 262, 50, S.sun, .92);
  if (k === "perso") rond(470, 110, 30, S.sun, .92);
  poly([[270, 300], [335, 205], [378, 250], [432, 168], [492, 236], [530, 196], [577, 252], [577, 412], [270, 412]], S.far);
  if (k === "etude") { poly([[432, 168], [456, 202], [444, 198], [434, 210], [420, 194]], "#ffffff", .95); poly([[530, 196], [552, 228], [540, 224], [530, 234], [517, 222]], "#ffffff", .95); }
  poly([[300, 330], [360, 268], [404, 300], [458, 232], [518, 300], [577, 276], [577, 412], [300, 412]], S.mid);
  const pres = () => { const p = new Path(); p.move(P(330, 384)); p.addQuadCurve(P(520, 372), P(420, 334)); p.addQuadCurve(P(577, 360), P(620, 410)); p.addLines([P(577, 412), P(330, 412)]); p.closeSubpath(); dc.addPath(p); dc.setFillColor(new Color(S.near)); dc.fillPath(); };
  const sapins = (xs, base, h, c) => xs.forEach(x => poly([[x, base - h], [x + h * .28, base], [x - h * .28, base]], c));
  if (k === "sport") { pres(); poly([[360, 412], [402, 330], [430, 340], [470, 276], [520, 344], [560, 320], [577, 340], [577, 412]], S.rock, .85); }
  else if (k === "alimentation") { pres(); sapins([352, 374, 396, 540, 562], 372, 44, S.rock); }
  else if (k === "maison") { pres(); sapins([326, 350, 372, 500, 548, 572], 372, 60, S.rock); poly([[440, 350], [440, 312], [470, 286], [500, 312], [500, 350]], "#2A2046"); }
  else if (k === "etude" || k === "live") pres();
  else poly([[0, 344], [577, 344], [577, 412], [0, 412]], S.near, .78);
  // fondu : la carte claire à gauche (ou en bas), le paysage à droite
  const fond = FOND_CARTE[k] || "#FFFFFF", N = 160;
  for (let i = 0; i < N; i++) {
    const t = (i + .5) / N, a = fondu === "bas" ? Math.max(0, Math.min(1, (t - .38) / .4)) * .96 : Math.max(0, Math.min(1, 1 - (t - .46) / .32)) * .96;
    dc.setFillColor(new Color(fond, a));
    const a0 = Math.round((fondu === "bas" ? H : W) * i / N), a1 = Math.round((fondu === "bas" ? H : W) * (i + 1) / N);   // bandes jointives, sans chevauchement
    if (fondu === "bas") dc.fillRect(new Rect(0, a0, W, a1 - a0)); else dc.fillRect(new Rect(a0, 0, a1 - a0, H));
  }
  return dc.getImage();
}
function symbole(nom, taille) {
  const sf = SFSymbol.named(nom) || SFSymbol.named("calendar");
  sf.applyFont(Font.semiboldSystemFont(taille));
  return sf.image;
}

// ---------- le widget : fond blanc, carré = type, cercle = urgence ----------
async function construire() {
  const [jours, sync] = await Promise.all([agenda(), faitSynchro()]);
  if (sync) {   // la synchro est plus fraîche que les réglages copiés dans ce script
    REGLAGES.fait = [...new Set([...(REGLAGES.fait || []), ...sync.fait])];
    if (sync.schedule) REGLAGES.schedule = sync.schedule;
    if (sync.time) REGLAGES.time = sync.time;
    if (sync.tasks) REGLAGES.tasks = sync.tasks;
    REGLAGES.overrides = sync.overrides; REGLAGES.rappels = sync.rappels;
    if (sync.agenda) REGLAGES.agenda = sync.agenda;
  }
  const planne = await listeAgenda(jours);          // le nouvel agenda intelligent (null si indisponible : on garde l'ancienne logique)
  const liste = planne ? planne.liste : etapes(jours), e = liste[0];
  if (planne) await rappelsAgenda(planne); else await programmerRappels(liste);

  const NOIR = new Color("#1c1c1e"), GRIS = new Color("#5c5c61"), ROUGE = new Color("#e9473d");
  const w = new ListWidget();
  w.backgroundColor = Color.white();
  // pas d'adresse ici : toucher le widget relance ce script, qui ouvre ton app en plein écran (voir tout en bas)
  const petit = config.widgetFamily === "small";
  w.setPadding(petit ? 12 : 14, petit ? 14 : 16, petit ? 10 : 12, petit ? 12 : 14);

  if (!e) {
    w.backgroundImage = paysage("perso", petit ? 340 : 720, 340, petit ? "bas" : "gauche");
    const t = w.addText("Rien de prévu 🎉"); t.font = Font.semiboldSystemFont(18); t.textColor = NOIR;
    w.refreshAfterDate = new Date(Date.now() + 30 * 6e4);
    return w;
  }
  const now = Date.now(), ms = e.at - now, enCours = ms <= 0 && now < e.end;
  // comme dans l'app : orange-jaune à 1 h ou moins, rouge à 30 min ou moins (pendant un événement : temps avant la fin)
  const reste = enCours ? e.end - now : ms;
  const urg = !enCours && ms <= 0 ? "late" : reste <= 18e5 ? "now" : reste <= 36e5 ? "soon" : "ok";
  const type = typeActivite(e), cle = Object.keys(TYPES).find(k => TYPES[k] === type) || "perso", scene = SCENE_DE[cle] || "perso";
  const p = enCours || ms <= 0 ? 1 : Math.max(0.03, 1 - ms / (24 * 36e5));   // se remplit sur les 24 h qui précèdent
  const etat = enCours ? "avant la fin" : ms > 0 ? "restant" : "de retard";
  const sombre = scene === "etude" || scene === "live" || scene === "maison";
  w.backgroundImage = paysage(scene, petit ? 340 : 720, 340, petit ? "bas" : "gauche");

  // le cercle sur le paysage, le compte à rebours dedans (en direct)
  const anneau = (parent, D, taille) => {
    const r = parent.addStack(); r.size = new Size(D, D); r.backgroundImage = cercle(p, urg, 300, new Color("#ffffff", 0.35));
    r.layoutVertically(); r.centerAlignContent();
    const l1 = r.addStack(); l1.addSpacer();
    const d = l1.addDate(enCours ? e.end : e.at); d.applyTimerStyle(); d.centerAlignText();
    d.font = Font.heavySystemFont(taille); d.textColor = sombre ? Color.white() : NOIR; d.lineLimit = 1; d.minimumScaleFactor = 0.5;
    l1.addSpacer();
    return r;
  };

  if (petit) {
    const haut = w.addStack(); haut.addSpacer(); anneau(haut, 76, 15);
    w.addSpacer();
    const t = w.addText(e.title); t.font = Font.boldSystemFont(15); t.textColor = NOIR; t.lineLimit = 2; t.minimumScaleFactor = 0.75;
    const q = w.addText(quand(e)); q.font = Font.mediumSystemFont(11); q.textColor = GRIS; q.lineLimit = 1;
  } else {
    const ligne = w.addStack(); ligne.centerAlignContent();
    const col = ligne.addStack(); col.layoutVertically();
    const l = col.addText("PROCHAINE ACTION"); l.font = Font.boldSystemFont(11); l.textColor = GRIS;
    col.addSpacer(3);
    const t = col.addText(e.title); t.font = Font.heavySystemFont(19); t.textColor = NOIR; t.lineLimit = 2; t.minimumScaleFactor = 0.7;
    col.addSpacer(3);
    const q = col.addText(quand(e)); q.font = Font.mediumSystemFont(13); q.textColor = NOIR; q.lineLimit = 1;
    const rs = col.addStack(); rs.centerAlignContent();
    const d = rs.addDate(enCours ? e.end : e.at); d.applyTimerStyle(); d.font = Font.boldSystemFont(14); d.textColor = ROUGE; d.lineLimit = 1;
    const et = rs.addText(" " + etat); et.font = Font.boldSystemFont(14); et.textColor = ROUGE;
    col.addSpacer(4);
    const m = col.addText(URG[urg].msg); m.font = Font.semiboldSystemFont(11); m.textColor = GRIS; m.lineLimit = 1; m.minimumScaleFactor = 0.8;
    ligne.addSpacer();
    anneau(ligne, 112, 20);
  }
  // ↻ : touche-le pour actualiser (relance le script avec ?maj=1), et l'heure de la dernière mise à jour
  w.addSpacer(petit ? 2 : 4);
  const pied = w.addStack(); pied.addSpacer();
  const mj = pied.addText(`↻ ${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`); mj.font = Font.semiboldSystemFont(petit ? 10 : 11); mj.textColor = GRIS;
  pied.url = `scriptable:///run/${encodeURIComponent(Script.name())}?maj=1`;
  // iOS rafraîchit le widget à peu près quand on lui demande (le compte à rebours, lui, tourne en direct) : toutes les 5 min max
  const bientot = new Date(now + 5 * 6e4);
  w.refreshAfterDate = enCours ? new Date(Math.min(e.end.getTime(), bientot.getTime())) : ms > 0 ? new Date(Math.min(e.at.getTime(), bientot.getTime())) : bientot;
  return w;
}

// Ouverture : toucher le widget ouvre l'app tout de suite ; l'agenda et les rappels se préparent pendant ce temps
const essai = (args.queryParameters || {}).test;
const maj = (args.queryParameters || {}).maj;
// « rafraichir » (raccourci Heure de la journée → Exécuter le script Salle, paramètre rafraichir) : silencieux, sans ouvrir l'app
const silencieux = args.shortcutParameter === "rafraichir" || (args.queryParameters || {}).rafraichir === "1";
const ouvrirApp = !config.runsInWidget && !essai && !maj && !silencieux;
const pret = construire().then(w => ({ w }), e => ({ e }));
if (ouvrirApp) { const app = new WebView(); await app.loadURL(LIEN); await app.present(true); }
const { w: widget, e: erreur } = await pret;
if (erreur && !ouvrirApp && !essai) throw erreur;
if (essai) {
  // « Tester les rappels » : une notification 60 s plus tard (Scriptable doit être fermé, sinon iOS ne l'affiche pas)
  try {
    const nb = (await Notification.allPending()).filter(x => x.threadIdentifier === "objectif-salle").length;
    const n = new Notification();
    n.identifier = "salle-essai"; n.threadIdentifier = "objectif-salle-essai"; n.sound = "default";
    n.title = erreur ? "⚠️ Rappels : problème" : "🔔 Rappels OK";
    n.body = erreur ? "L'agenda n'a pas pu se charger : " + String(erreur).slice(0, 120) : nb + " rappel(s) de séance programmé(s) sur ce téléphone.";
    n.setTriggerDate(new Date(Date.now() + 60e3));
    await n.schedule();
    const alerte = new Alert();
    alerte.title = "Test programmé";
    alerte.message = "La notification arrive dans 1 minute. Appuie sur l'accueil de l'iPhone tout de suite, sans rester dans Scriptable.\n\n" + nb + " rappel(s) de séance programmé(s) sur ce téléphone.";
    alerte.addCancelAction("OK");
    await alerte.present();
  } catch (err) {
    const alerte = new Alert();
    alerte.title = "Rappels";
    alerte.message = "Impossible de programmer la notification : " + err + "\n\nRéglages iPhone > Notifications > Scriptable : autorise-les.";
    alerte.addCancelAction("OK");
    await alerte.present();
  }
}
if (config.runsInWidget) Script.setWidget(widget);
else if (maj) {
  // ↻ touché : on a rechargé l'agenda et la synchro ; on montre le widget à jour
  await widget.presentMedium();
}
Script.complete();
