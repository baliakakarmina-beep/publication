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
  now: { c: C.rouge, msg: "Moins d'1 h. Lève-toi, prépare-toi." },
  soon: { c: C.orange, msg: "Ça arrive vite. Enchaîne." },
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
      tasks: st.tasks, rappels: st.settings ? st.settings.rappels !== false : true, overrides: st.overrides || {} };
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
  }
  const liste = etapes(jours), e = liste[0];
  await programmerRappels(liste);

  const NOIR = new Color("#1c1c1e"), GRIS = new Color("#8e8e93");
  const w = new ListWidget();
  w.backgroundColor = Color.white();
  // pas d'adresse ici : toucher le widget relance ce script, qui ouvre ton app en plein écran (voir tout en bas)
  const petit = config.widgetFamily === "small";
  w.setPadding(petit ? 14 : 16, petit ? 14 : 16, petit ? 14 : 16, petit ? 14 : 16);

  if (!e) {
    const t = w.addText("Rien de prévu 🎉"); t.font = Font.semiboldSystemFont(18); t.textColor = NOIR;
    w.refreshAfterDate = new Date(Date.now() + 30 * 6e4);
    return w;
  }
  const now = Date.now(), ms = e.at - now, enCours = ms <= 0 && now < e.end;
  // comme dans l'app : orange-jaune à 1 h ou moins, rouge à 30 min ou moins (pendant un événement : temps avant la fin)
  const reste = enCours ? e.end - now : ms;
  const urg = !enCours && ms <= 0 ? "late" : reste <= 18e5 ? "now" : reste <= 36e5 ? "soon" : "ok";
  const type = typeActivite(e), couleurType = new Color(type.c[0]);
  const p = enCours || ms <= 0 ? 1 : Math.max(0.03, 1 - ms / (24 * 36e5));   // se remplit sur les 24 h qui précèdent
  const etat = enCours ? "en cours" : ms > 0 ? "restant" : "de retard";

  // le cercle + le compte à rebours (en direct)
  const compteur = (parent, S, taille) => {
    const z = parent.addStack(); z.centerAlignContent();
    const col = z.addStack(); col.layoutVertically();
    const d = col.addDate(enCours ? e.end : e.at); d.applyTimerStyle();
    d.font = Font.semiboldSystemFont(taille); d.textColor = NOIR; d.lineLimit = 1; d.minimumScaleFactor = 0.7;
    const t = col.addText(enCours ? "avant la fin" : etat); t.font = Font.regularSystemFont(petit ? 11 : 13); t.textColor = GRIS;
  };

  if (petit) {
    const haut = w.addStack(); haut.topAlignContent();
    const im = haut.addImage(carre(e, type, p, urg)); im.imageSize = new Size(62, 62); im.cornerRadius = 12;
    haut.addSpacer();
    const s = haut.addImage(symbole(type.sf, 16)); s.tintColor = couleurType; s.imageSize = new Size(18, 18);
    w.addSpacer();
    const t = w.addText(e.title); t.font = Font.semiboldSystemFont(15); t.textColor = NOIR; t.lineLimit = 1; t.minimumScaleFactor = 0.75;
    w.addSpacer(4);
    compteur(w, 0, 17);
  } else {
    const ligne = w.addStack(); ligne.centerAlignContent();
    const im = ligne.addImage(carre(e, type, p, urg)); im.imageSize = new Size(126, 126); im.cornerRadius = 16;
    ligne.addSpacer(16);
    const col = ligne.addStack(); col.layoutVertically();
    const haut = col.addStack(); haut.centerAlignContent();
    const l = haut.addText(type.nom); l.font = Font.semiboldSystemFont(13); l.textColor = couleurType; l.lineLimit = 1;
    haut.addSpacer();
    const s = haut.addImage(symbole(type.sf, 18)); s.tintColor = couleurType; s.imageSize = new Size(22, 22);
    col.addSpacer(2);
    const t = col.addText(e.title); t.font = Font.semiboldSystemFont(19); t.textColor = NOIR; t.lineLimit = 2; t.minimumScaleFactor = 0.7;
    const q = col.addText(quand(e)); q.font = Font.regularSystemFont(15); q.textColor = GRIS; q.lineLimit = 1;
    col.addSpacer();
    compteur(col, 0, 24);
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

const widget = await construire();
const maj = (args.queryParameters || {}).maj;
if (config.runsInWidget) Script.setWidget(widget);
else if (maj) {
  // ↻ touché : on a rechargé l'agenda et la synchro ; on montre le widget à jour, iOS recharge celui de l'écran d'accueil
  await widget.presentMedium();
} else {
  // touché depuis l'écran d'accueil (ou lancé dans Scriptable) : on ouvre ton app en plein écran
  const app = new WebView();
  await app.loadURL(LIEN);
  await app.present(true);
}
Script.complete();
