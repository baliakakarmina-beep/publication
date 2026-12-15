/* =====================================================================
   AGENDA INTELLIGENT : liaison avec Winter Arc + interface (vue semaine / jour)
   Chargé APRÈS le script principal : il accroche ses fonctions à celles de l'app
   (upcomingEvents, eventsOn, plannedType…). Sans agenda-ia.js ou sans routine importée,
   l'app se comporte exactement comme avant.
   ===================================================================== */
(function () {
  'use strict';
  if (!window.AgendaIA || typeof state === 'undefined' || typeof upcomingEvents !== 'function') return;
  const A = window.AgendaIA;

  /* ---------- données ---------- */
  const AG_DEF = () => ({ on: true, ics: '', icsName: '', ecoleIcs: '', ecoleUrl: '', okCours: null, refusedCours: [], imprevus: [], voyages: [], del: [], postponed: {}, moves: {},
    settings: { wake: '09:00', bedMax: '00:45', sleepH: 8, trajet: 45, prep: 30, sport: 'salle' } });
  function AG() {
    if (!state.agenda) state.agenda = AG_DEF();
    const d = AG_DEF(); for (const k of Object.keys(d)) if (state.agenda[k] === undefined) state.agenda[k] = d[k];
    state.agenda.settings = Object.assign({}, d.settings, state.agenda.settings);
    return state.agenda;
  }
  const aiaOn = () => !!(state.agenda && state.agenda.on && state.agenda.ics);
  const CAT = { sport: ['Sport', '#F2564A'], boulot: ['Boulot / école', '#2F7DF6'], finance: ['Finance', '#2FB45A'], live: ['Live / contenu', '#8E44D8'], maison: ['Maison', '#F29A16'], routine: ['Routine / sommeil', '#17A2B8'] };
  const PRIO = { fixe: 'Fixe', prioritaire: 'Prioritaire', flexible: 'Flexible', reportable: 'Reportable' };
  const KIND = { moved: ['⇄', 'décalé'], shortened: ['✂', 'raccourci'], deferred: ['➜', 'reporté'], dropped: ['✕', 'supprimé'], paused: ['⏸', 'en pause'] };
  const CAT_CLS = { sport: 'sport', boulot: 'ecole', finance: 'courses', live: 'live', maison: 'menage', routine: 'perso' };
  const EMO = /^(\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*)\s*/u;
  const splitEmoji = t => { const m = EMO.exec(t || ''); return m ? { icon: m[1], title: t.slice(m[0].length) } : { icon: '📌', title: t || '' }; };
  const absToDate = a => { const dn = Math.floor(a / 1440), d = parseYmd(A.dayStr(dn)); d.setHours(0, a - dn * 1440, 0, 0); return d; };
  const toAbs = d => A.dayNum(ymd(d)) * 1440 + d.getHours() * 60 + d.getMinutes();
  const salleType = t => /jambe/i.test(t) ? 'L' : (/dos|bras/i.test(t) && !/pecs/i.test(t)) ? 'B' : 'A';
  const fmtH = m => A.fmtDur(m);

  /* ---------- calcul du plan (mis en cache) ---------- */
  let evCache = { key: '', evs: [] }, ecoleCache = { key: '', evs: [] }, cache = { sig: '', val: null, t: 0 };
  const parsed = (c, text) => { const k = text.length + ':' + text.slice(0, 40) + text.slice(-40); if (c.key !== k) { c.key = k; try { c.evs = A.parseICS(text); } catch (e) { c.evs = []; console.warn('ICS illisible', e); } } return c.evs; };

  function extFixed(ag, from, to) {
    const out = [], refused = new Set(ag.refusedCours || []);
    for (const e of (typeof externalEvents !== 'undefined' ? externalEvents : [])) {
      if (!e || !e.at || e.agenda === 'Live' || e.agenda === 'Sport') continue;          // les lives et la salle viennent maintenant de ta routine
      if (refused.has(e.key)) continue;
      const s = toAbs(e.at), dur = e.end ? Math.max(5, Math.round((e.end - e.at) / 6e4)) : 60, cours = e.agenda === 'École';
      out.push({ id: e.key, title: `${typeof AGENDA_ICONS !== 'undefined' && AGENDA_ICONS[e.agenda] || '📅'} ${e.title}`, cat: cours ? 'boulot' : 'maison', kind: cours ? 'cours' : 'externe', s, e: s + dur });
    }
    if (ag.ecoleIcs) {
      for (const o of A.expand(parsed(ecoleCache, ag.ecoleIcs), A.dayNum(from), A.dayNum(to))) {
        const id = 'ecole:' + o.id; if (refused.has(id)) continue;
        out.push({ id, title: '🎓 ' + o.title, cat: 'boulot', kind: 'cours', s: o.s, e: Math.max(o.e, o.s + 30) });
      }
    }
    return out;
  }
  function ownFixed(ag) {
    return (ag.imprevus || []).map(x => {
      const s = A.absOf(x.day, x.start); let e = A.absOf(x.endDay || x.day, x.end || x.start);
      if (e <= s) e += 1440;
      return { id: 'imp:' + x.id, title: EMO.test(x.title) ? x.title : '📌 ' + x.title, cat: x.cat || 'maison', kind: 'imprevu', s, e };
    });
  }
  function range() {
    const ag = AG(), evs = parsed(evCache, ag.ics);
    let first = Infinity; for (const e of evs) first = Math.min(first, A.dayOfAbs(e.s));
    const today = A.dayNum(ymd(new Date())), mon = today - A.dowOf(today);
    const vy = Math.max(+ymd(new Date()).slice(0, 4), +U.day.slice(0, 4)), from = Math.max(isFinite(first) ? first : mon, mon - 28), to = Math.max(mon + 7 * 6 - 1, A.dayNum(vy + '-12-31'));
    return { from: A.dayStr(from), to: A.dayStr(to), start: isFinite(first) ? A.dayStr(first) : null, evs };
  }
  function run(ag, R, ext) {
    return A.plan({ from: R.from, to: R.to, base: A.expand(R.evs, A.dayNum(R.from), A.dayNum(R.to)).map(o => { const m = ag.moves && ag.moves[o.id]; return m ? Object.assign({}, o, { s: m.s, e: m.e }) : o; }), fixed: ext.concat(ownFixed(ag)), voyages: ag.voyages || [], settings: ag.settings, notBefore: ag.postponed || {} });
  }
  /** { plan, pending, R } : le plan affiché, et les nouveaux cours qui attendent ta validation */
  function aiaState() {
    if (!aiaOn()) return null;
    if (cache.val && cache.sig && Date.now() - cache.t < 1500) return cache.val;   // l'app appelle plannedType des centaines de fois
    const ag = AG(), R = range();
    const ext = extFixed(ag, R.from, R.to);
    if (ag.okCours === null) { ag.okCours = ext.map(x => x.id); save(true); }
    const ok = new Set(ag.okCours), fresh = ext.filter(x => !ok.has(x.id) && x.s >= A.dayNum(ymd(new Date())) * 1440);
    const sig = JSON.stringify([ymd(new Date()), R.from, ag.ics.length, ag.settings, ag.postponed, ag.moves, ag.imprevus, ag.voyages, ext.map(x => x.id + x.s + x.e), ag.okCours, ag.refusedCours, ag.ecoleIcs.length]);
    if (cache.sig === sig && cache.val) { cache.t = Date.now(); return cache.val; }
    let val;
    if (!fresh.length) val = { plan: run(ag, R, ext), pending: null, R };
    else {
      const freshIds = new Set(fresh.map(x => x.id)), pOk = run(ag, R, ext.filter(x => !freshIds.has(x.id) || x.s < A.dayNum(ymd(new Date())) * 1440)), pAll = run(ag, R, ext);
      const diff = A.compare(pOk, pAll).filter(c => c.day >= ymd(new Date()));
      if (!diff.some(c => c.needsValidation)) { ag.okCours = ag.okCours.concat(fresh.map(x => x.id)); save(true); val = { plan: pAll, pending: null, R }; cache.sig = ''; }
      else val = { plan: pOk, pending: { diff, fresh, all: pAll }, R };
    }
    cache = { sig, val, t: Date.now() }; return val;
  }
  const dayRes = k => { const S = aiaState(); return S && S.plan.days[k] || null; };

  /* ---------- plan → évènements de l'app ---------- */
  function toEvent(it, key) {
    const { icon, title } = splitEmoji(it.title), at = absToDate(it.s), end = absToDate(it.e);
    if (it.role === 'salle') { const t = salleType(it.title);
      return { kind: 'session', key: 's@' + key, date: key, type: t, at, end, title: SESSION_TYPES[t].name, icon: SESSION_TYPES[t].emoji, cls: 'sport', aia: it, done: state.status[key] === 'done', missed: state.status[key] === 'missed' }; }
    return { kind: 'ext', source: 'aia', key: it.id, date: key, at, end, title, fullTitle: it.title, icon, cls: CAT_CLS[it.cat] || 'perso', aia: it, done: !!state.taskDone[it.id] };
  }
  const _upcoming0 = upcomingEvents, _eventsOn0 = eventsOn, _planned0 = plannedType, _weekly0 = weeklyTarget, _actKey0 = actKey, _sync0 = syncExternalCalendars;
  upcomingEvents = function (nDays = 14) {
    const S = aiaState(); if (!S) return _upcoming0.apply(this, arguments);
    const now = new Date(), today = startOfDay(now), out = [];
    for (let i = 0; i < nDays; i++) {
      const k = ymd(addDays(today, i)), r = S.plan.days[k]; if (!r) continue;
      for (const it of r.items) {
        const e = toEvent(it, k);
        if (e.kind === 'session') { if (state.status[k]) continue; if (state.overrides[k] === '') continue; }
        else if (state.taskDone[e.key] || e.end <= now) continue;
        out.push(e);
      }
    }
    return out.sort((a, b) => a.at - b.at);
  };
  eventsOn = function (d) {
    const S = aiaState(), k = ymd(d), r = S && S.plan.days[k]; if (!r) return _eventsOn0.apply(this, arguments);
    return r.items.map(it => toEvent(it, k)).sort((a, b) => a.at - b.at);
  };
  plannedType = function (d) {
    const S = aiaState(); if (!S) return _planned0.apply(this, arguments);
    const k = ymd(d);
    if (k in state.overrides) return state.overrides[k] || null;
    if (k < state.settings.startDate) return null;
    if (S.R.start && k >= S.R.start && S.plan.days[k]) { const it = S.plan.days[k].items.find(i => i.role === 'salle'); return it ? salleType(it.title) : null; }
    return _planned0.apply(this, arguments);
  };
  weeklyTarget = function () {
    const S = aiaState(); if (!S) return _weekly0.apply(this, arguments);
    const mon = mondayOf(new Date()); let n = 0;
    for (let i = 0; i < 7; i++) { const r = S.plan.days[ymd(addDays(mon, i))]; if (r && r.items.some(x => x.role === 'salle')) n++; }
    return n || _weekly0.apply(this, arguments);
  };
  const _stime0 = sessionTimeOn;
  sessionTimeOn = function (k) { const r = aiaState() && dayRes(k), it = r && r.items.find(i => i.role === 'salle'); return it ? A.hm(it.s) : _stime0.apply(this, arguments); };
  actKey = function (e) { return e && e.cls ? e.cls : _actKey0.apply(this, arguments); };
  syncExternalCalendars = async function () {
    await _sync0.apply(this, arguments);
    try { await fetchEcoleUrl(true); await seedBase(); cache.sig = ''; const S = aiaState(); if (S && S.pending) notifyPending(S); if (U.open) render(); else refresh(); } catch (e) { console.warn('Agenda intelligent', e); }
  };
  let notified = '';
  function notifyPending(S) { const sig = S.pending.fresh.map(x => x.id).join('|'); if (sig !== notified) { notified = sig; toast('📚 Nouveaux cours : ouvre l’agenda intelligent pour valider'); } }

  /* ---------- routine de base (fichier du dossier) et flux école ---------- */
  let seeding = false;
  async function seedBase() {
    if (seeding || (state.agenda && state.agenda.ics) || !/^https?:$/.test(location.protocol)) return;
    seeding = true;
    try {
      const phone = typeof ON_PHONE !== 'undefined' && ON_PHONE;
      const r = await fetch(phone ? 'routine-marc.enc.json' : 'routine-marc.ics', { cache: 'no-store' }); if (!r.ok) return;
      const txt = phone ? (await unseal(await syncKey(), await r.json())).ics : await r.text();   // sur l'iPhone : fichier chiffré avec ta clé if (!A.parseICS(txt).length) return;
      const ag = AG(); ag.ics = txt; ag.icsName = 'Routine Marc.ics'; ag.on = true; ag.okCours = null; save(); cache.sig = '';
      renderApp(); renderWidget(true);
    } catch (e) { /* pas de routine dans ce dossier : rien */ } finally { seeding = false; }
  }
  async function fetchEcoleUrl(silent) {
    const ag = AG(); if (!ag.ecoleUrl) return;
    try {
      const r = await fetch(ag.ecoleUrl, { cache: 'no-store' }); if (!r.ok) throw new Error('réponse ' + r.status);
      const txt = await r.text(); if (!A.parseICS(txt).length) throw new Error('aucun cours trouvé dans ce flux');
      if (txt !== ag.ecoleIcs) { ag.ecoleIcs = txt; save(); cache.sig = ''; }
      if (!silent) toast('Cours de l’école importés ✔');
    } catch (e) { if (!silent) toast('Le navigateur ne peut pas lire ce flux (' + e.message + '). Importe plutôt le fichier .ics, ou laisse Koraki le lire.'); }
  }

  /* ---------- modifications avec validation avant / après ---------- */
  const todayKey = () => ymd(new Date());
  function applyChange(mut, label) {
    const before = aiaState(), snap = JSON.stringify(AG());
    mut(AG()); cache.sig = '';
    const after = aiaState();
    const diff = before && after ? A.compare(before.plan, after.plan).filter(c => c.day >= todayKey()) : [];
    if (diff.some(c => c.needsValidation)) { state.agenda = JSON.parse(snap); cache.sig = ''; U.confirm = { label, diff, redo: mut }; render(); return false; }
    save(); done(); return true;
  }
  const done = () => { cache.sig = ''; render(); try { renderApp(); renderWidget(true); } catch (e) { /* rien */ } };
  function confirmOk() {
    const c = U.confirm; if (!c) return; U.confirm = null;
    if (c.redo) c.redo(AG());
    if (c.accept) { const ag = AG(); ag.okCours = (ag.okCours || []).concat(c.accept); }
    save(); done();
  }

  /* =====================================================================
     INTERFACE
     ===================================================================== */
  const U = { open: false, mode: (() => { const m = lsGet('aia-mode'); return ['tasks', 'day', 'week', 'month', 'year'].includes(m) ? m : 'week'; })(), day: todayKey(), panel: null, confirm: null, pop: null };
  const PPM = .9;
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const P = ':is(#aia,.aia-inline,.aia-sw)';

  /* Le CSS passe par adoptedStyleSheets : le thème sombre de l'app désactive/convertit les <style>, pas celles-ci.
     Les couleurs de catégorie sont dans le CSS (jamais en hexadécimal dans le HTML) pour échapper au recolorage par onglet. */
  const css = `
#aia{position:fixed;inset:0;z-index:9000;display:none;flex-direction:column;background:var(--aia-bg)}
#aia.open{display:flex}
#aia.so{display:block;background:transparent;pointer-events:none}
#aia.so .sheet{pointer-events:auto}
${P}{--aia-bg:#F7F7FA;--aia-card:#fff;--aia-ink:#1C1C1E;--aia-mut:#6E6E73;--aia-line:#E4E5EA;--aia-acc:#2F7DF6;color:var(--aia-ink);font:500 14px/1.35 var(--font,system-ui,'Plus Jakarta Sans',sans-serif)}
body.dark ${P}{--aia-bg:#17181C;--aia-card:#222328;--aia-ink:#F2F2F5;--aia-mut:#A0A3AD;--aia-line:#34363D}
${P} *{box-sizing:border-box}
${P} button{font:inherit;color:inherit;cursor:pointer}
${P} .k-sport{--c:#F2564A}${P} .k-boulot{--c:#2F7DF6}${P} .k-finance{--c:#2FB45A}${P} .k-live{--c:#8E44D8}${P} .k-maison{--c:#F29A16}${P} .k-routine{--c:#17A2B8}${P} .k-none{--c:#888}
${P} .hd{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:14px 22px;border-bottom:1px solid var(--aia-line);background:var(--aia-card)}
${P} .hd h2{margin:0 12px 0 0;font-size:21px;font-weight:800;letter-spacing:-.01em}
${P} .seg{display:inline-flex;border:1px solid var(--aia-line);border-radius:12px;overflow:hidden}
${P} .seg button{border:0;background:none;padding:7px 14px;font-weight:700}
${P} .seg button.aon{background:var(--aia-acc);color:#fff}
${P} .b{border:1px solid var(--aia-line);background:var(--aia-card);border-radius:12px;padding:7px 13px;font-weight:700}
${P} .b:hover{border-color:var(--aia-acc)}
${P} .b.pri{background:var(--aia-acc);border-color:var(--aia-acc);color:#fff}
${P} .b.red{color:#E5484D}
${P} .fl{flex:1}
${P} .bd{flex:1;overflow:auto;padding:16px 22px 40px}
${P} .alert{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:11px 14px;border-radius:14px;margin-bottom:10px;background:#FFF4E0;color:#7A4A00;border:1px solid #F5D9A6}
body.dark ${P} .alert{background:#3A2F18;color:#F2D49A;border-color:#5A4720}
${P} .alert.red{background:#FDE8E6;color:#9B1C14;border-color:#F3B9B4}
body.dark ${P} .alert.red{background:#3B1F1D;color:#F7B0AA;border-color:#6B2B27}
${P} .leg{display:flex;flex-wrap:wrap;gap:6px 14px;margin:2px 0 12px;color:var(--aia-mut);font-size:13px}
${P} .leg i{display:inline-block;width:11px;height:11px;border-radius:4px;margin-right:6px;vertical-align:-1px;background:var(--c)}
${P} .leg .mvl{color:#B97500}
${P} .wk{display:grid;grid-template-columns:44px repeat(var(--n),minmax(118px,1fr));background:var(--aia-card);border:1px solid var(--aia-line);border-radius:18px;overflow:hidden}
${P} .wk .hc{padding:9px 6px 8px;text-align:center;border-bottom:1px solid var(--aia-line);border-left:1px solid var(--aia-line);background:var(--aia-card)}
${P} .wk .hc b{display:block;font-size:15px}
${P} .wk .hc small{display:block;color:var(--aia-mut);font-size:12px}
${P} .wk .hc.today b{color:var(--aia-acc)}
${P} .wk .hc.warn small.sl{color:#E5484D;font-weight:700}
${P} .wk .hc button{border:0;background:none;padding:0}
${P} .gut{position:relative}
${P} .gut span{position:absolute;right:6px;transform:translateY(-50%);font-size:11px;color:var(--aia-mut)}
${P} .col{position:relative;border-left:1px solid var(--aia-line)}
${P} .col .hl{position:absolute;left:0;right:0;border-top:1px solid var(--aia-line);opacity:.6}
${P} .col .nowl{position:absolute;left:0;right:0;border-top:2px solid #E5484D;z-index:2}
${P} .col .vy{position:absolute;inset:0;background:repeating-linear-gradient(45deg,transparent 0 10px,rgba(120,120,140,.12) 10px 20px);display:flex;align-items:flex-start;justify-content:center;padding-top:14px;font-weight:800;color:var(--aia-mut);text-align:center}
${P} .blk{position:absolute;left:3px;right:3px;border:0;border-left:4px solid var(--c);border-radius:8px;background:color-mix(in srgb,var(--c) 17%,var(--aia-card));padding:2px 6px;text-align:left;overflow:hidden;font-size:12px;line-height:1.2;z-index:1;color:var(--aia-ink)}
${P} .blk:not(.fx){cursor:grab}${P} .blk.aia-src,.aia-ph .it.aia-src{opacity:.35}
.aia-ghost{position:fixed;z-index:99999;pointer-events:none;opacity:.92;box-shadow:0 18px 40px -10px rgba(0,0,0,.5);transform:rotate(-1.5deg) scale(1.03);border-radius:10px;transition:none}
${P} .blk.aia-tgt,.aia-ph .it.aia-tgt{outline:3px dashed #8E44D8;outline-offset:1px;filter:brightness(1.08)}
${P} .col.aia-tgtc{background:rgba(142,68,216,.08)}
.aia-dropl{position:absolute;left:0;right:0;height:3px;border-radius:2px;background:#8E44D8;z-index:6;pointer-events:none}
.aia-ph .it:not(.fx) .tm{cursor:grab;touch-action:none}
${P} .blk:hover{z-index:4;filter:brightness(.97);box-shadow:0 6px 16px -8px rgba(0,0,0,.4)}
${P} .blk .t{font-weight:700;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${P} .blk .h{opacity:.7;font-size:11px;white-space:nowrap}
${P} .blk .why{display:block;font-size:10.5px;opacity:.85;margin-top:1px}
${P} .blk.fx{background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--c) 22%,var(--aia-card)) 0 8px,color-mix(in srgb,var(--c) 12%,var(--aia-card)) 8px 16px)}
${P} .blk.mv{box-shadow:0 0 0 2px #FFB020;border-left-color:#FFB020}
${P} .blk.mv::after{content:attr(data-badge);position:absolute;right:4px;top:2px;font-size:11px;font-weight:800;color:#B97500}
${P} .blk.dn{opacity:.45;text-decoration:line-through}
${P} .side{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:16px;align-items:start}
@media(max-width:1000px){${P} .side{grid-template-columns:1fr}}
${P} .ac{background:var(--aia-card);border:1px solid var(--aia-line);border-radius:18px;padding:14px 16px;margin-bottom:12px}
${P} .ac h3{margin:0 0 8px;font-size:15px}
${P} .chg{display:grid;grid-template-columns:26px 1fr;gap:2px 8px;padding:7px 0;border-top:1px solid var(--aia-line)}
${P} .chg:first-of-type{border-top:0}
${P} .chg .kx{grid-column:1;grid-row:1 / span 2;font-weight:800;color:#B97500;text-align:center}
${P} .chg .tt{grid-column:2;grid-row:1;font-weight:700;min-width:0}
${P} .chg .rs{grid-column:2;grid-row:2;color:var(--aia-mut);font-size:12.5px;min-width:0}
${P} .chg.val .kx{color:#E5484D}
${P} .muted{color:var(--aia-mut)}
/* mois */
${P} .mo{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));background:var(--aia-card);border:1px solid var(--aia-line);border-radius:18px;overflow:hidden}
${P} .mo .dw{padding:9px 8px;text-align:center;font-weight:700;color:var(--aia-mut);border-bottom:1px solid var(--aia-line);font-size:13px}
${P} .mo .dc{min-height:112px;border:0;border-top:1px solid var(--aia-line);border-left:1px solid var(--aia-line);background:none;padding:6px 6px 5px;text-align:left;display:flex;flex-direction:column;gap:3px;position:relative;overflow:hidden}
${P} .mo .dc:nth-child(7n+8){border-left:0}
${P} .mo .dc:hover{background:color-mix(in srgb,var(--aia-acc) 8%,var(--aia-card))}
${P} .mo .dc.out{opacity:.4}
${P} .mo .dc.today .n{background:var(--aia-acc);color:#fff}
${P} .mo .dc .n{align-self:flex-start;min-width:24px;height:24px;line-height:24px;text-align:center;border-radius:99px;font-weight:800;font-size:13px;padding:0 5px}
${P} .mo .dc .tg2{position:absolute;right:6px;top:6px;font-size:11px;font-weight:800;display:flex;gap:5px}
${P} .mo .dc .tg2 .m{color:#B97500}${P} .mo .dc .tg2 .w{color:#E5484D}
${P} .mo .ch{display:block;width:100%;font-size:11.5px;line-height:1.25;padding:1px 6px;border-radius:6px;border-left:3px solid var(--c);background:color-mix(in srgb,var(--c) 18%,var(--aia-card));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${P} .mo .more{font-size:11px;color:var(--aia-mut);padding-left:4px}
${P} .mo .vy2{font-size:11.5px;font-weight:800;color:var(--aia-mut);padding:2px 6px;border-radius:6px;background:repeating-linear-gradient(45deg,transparent 0 6px,rgba(120,120,140,.16) 6px 12px)}
/* année */
${P} .yr{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
@media(max-width:1100px){${P} .yr{grid-template-columns:repeat(3,minmax(0,1fr))}}
${P} .ym{background:var(--aia-card);border:1px solid var(--aia-line);border-radius:16px;padding:10px 12px 12px}
${P} .ym h4{margin:0 0 6px;font-size:14px}
${P} .ym h4 button{border:0;background:none;padding:0;font-weight:800;text-transform:capitalize}
${P} .ym .g{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}
${P} .ym .w7{font-size:10px;color:var(--aia-mut);text-align:center}
${P} .ym .yd{border:0;aspect-ratio:1;border-radius:6px;font-size:10.5px;padding:0;background:color-mix(in srgb,var(--aia-mut) 8%,var(--aia-card));color:var(--aia-ink);position:relative}
${P} .ym .yd.e{visibility:hidden}
${P} .ym .yd.r{background:color-mix(in srgb,var(--aia-mut) 18%,var(--aia-card))}
${P} .ym .yd.s{background:color-mix(in srgb,var(--c) 45%,var(--aia-card))}
${P} .ym .yd.l{background:color-mix(in srgb,var(--c) 45%,var(--aia-card))}
${P} .ym .yd.f{background:color-mix(in srgb,var(--c) 60%,var(--aia-card))}
${P} .ym .yd.v{background:repeating-linear-gradient(45deg,color-mix(in srgb,var(--aia-mut) 30%,var(--aia-card)) 0 4px,var(--aia-card) 4px 8px)}
${P} .ym .yd.t{outline:2px solid var(--aia-acc)}
${P} .ym .yd.m::after{content:'';position:absolute;right:2px;top:2px;width:5px;height:5px;border-radius:50%;background:#FFB020}
/* fenêtres */
${P} .sheet{position:fixed;inset:0;background:rgba(10,10,14,.5);display:flex;align-items:center;justify-content:center;z-index:9100;padding:20px}
${P} .sheet .box{background:var(--aia-card);border-radius:20px;padding:20px 22px;width:min(560px,100%);max-height:88vh;overflow:auto;box-shadow:0 30px 70px -20px rgba(0,0,0,.6);color:var(--aia-ink)}
${P} .box h3{margin:0 0 4px;font-size:18px}
${P} form .f{display:grid;gap:4px;margin:10px 0;font-weight:600;font-size:13px}
${P} form .f.r{grid-template-columns:1fr 1fr;gap:10px}
${P} form .f.r label{display:grid;gap:4px}
${P} input,${P} select,${P} textarea{font:inherit;border:1px solid var(--aia-line);border-radius:10px;padding:8px 10px;background:var(--aia-bg);color:var(--aia-ink);width:100%}
${P} .acts{display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap}
${P} .row{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 0;border-top:1px solid var(--aia-line)}
${P} .row:first-of-type{border-top:0}
${P} .tg{display:flex;align-items:center;gap:8px}
${P} .tg input{width:auto}
${P} .pill{display:inline-block;padding:1px 8px;border-radius:99px;font-size:11px;font-weight:700;background:color-mix(in srgb,var(--c,#888) 20%,transparent);color:var(--c,inherit)}
/* intégré dans l'onglet Calendrier */
#view .aia-inline{position:relative;pointer-events:auto;margin:70px 0 40px 298px;width:1216px}
#view .aia-inline .hd{border:1px solid var(--aia-line);border-radius:18px;margin-bottom:12px;padding:10px 14px}
#view .aia-inline .bd{overflow:visible;padding:0}
#view .aia-inline .hd h2{display:none}
.aia-card{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:16px 20px;border-radius:20px;background:linear-gradient(135deg,#2F7DF6,#69A6FF);color:#fff;box-shadow:0 18px 30px -20px #2F7DF6}
.aia-card b{font-size:18px}.aia-card span{opacity:.92}
.aia-card button{margin-left:auto;border:0;border-radius:12px;padding:10px 16px;font-weight:800;background:#fff;color:#1F5FCF;cursor:pointer}
#waZoom{position:fixed;right:84px;bottom:16px;z-index:8000;display:flex;align-items:center;gap:2px;padding:4px;border-radius:99px;background:var(--wz-bg,#fff);border:1px solid var(--wz-line,#E4E5EA);box-shadow:0 10px 24px -14px rgba(0,0,0,.45);font:700 13px system-ui,sans-serif;color:var(--wz-ink,#1C1C1E)}
body.dark #waZoom{--wz-bg:#2A2B31;--wz-line:#3C3E46;--wz-ink:#F2F2F5}
#waZoom button{border:0;background:none;color:inherit;width:30px;height:30px;border-radius:50%;font-size:18px;font-weight:800;cursor:pointer;line-height:1}
#waZoom button:hover{background:rgba(120,120,140,.18)}
#waZoom .pc{min-width:46px;text-align:center;cursor:pointer;font-size:12.5px}
body.widget-mode #waZoom,body.phone #waZoom{display:none}
/* PC : la barre du haut et le menu se prolongent jusqu'aux bords de la fenêtre (plus de bandes claires) */
.shtop::before,.shtop::after,.shside::before{content:'';position:absolute;top:0;bottom:0;width:4000px;background:inherit;box-shadow:inherit;pointer-events:none}
.shtop::before,.shside::before{right:100%}
.shtop::after{left:100%}
/* iPhone : calendrier Jour / Semaine / Mois */
.aia-ph{margin:0 0 4px}
.aia-ph .seg{display:flex;width:100%;margin:0 0 12px;background:var(--aia-card);border-radius:14px}
.aia-ph .seg button{flex:1;padding:10px 0;font-size:14px}
.aia-ph .nv{display:flex;align-items:center;gap:8px;margin-bottom:10px}
.aia-ph .nv .tt{flex:1;text-align:center;font-weight:800;font-size:17px;letter-spacing:-.01em}
.aia-ph .nv .b{width:44px;padding:8px 0;font-size:20px;border-radius:14px}
.aia-ph .ac2{display:flex;gap:8px;align-items:center;margin:0 0 12px;flex-wrap:wrap}
.aia-ph .ac2 .b{padding:9px 13px;font-size:14px;border-radius:12px}
.aia-ph .st{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-bottom:12px}
.aia-ph .st button{border:0;background:var(--aia-card);border-radius:14px;padding:8px 0 7px;display:flex;flex-direction:column;align-items:center;gap:3px;font-size:11px;color:var(--aia-mut);font-weight:700;min-width:0}
.aia-ph .st button b{font-size:16px;color:var(--aia-ink)}
.aia-ph .st button.on{background:var(--aia-acc);color:#fff}.aia-ph .st button.on b{color:#fff}
.aia-ph .st button.td:not(.on) b{color:var(--aia-acc)}
.aia-ph .dots{display:flex;gap:2px;height:6px;align-items:center;justify-content:center}
.aia-ph .dots i{width:5px;height:5px;border-radius:50%;background:var(--c)}
.aia-ph .st .on .dots i{background:#fff}
.aia-ph .sm{color:var(--aia-mut);font-size:13px;margin:0 2px 12px}
.aia-ph .it{display:grid;grid-template-columns:44px minmax(0,1fr) 38px;gap:8px;align-items:stretch;margin-bottom:8px}
.aia-ph .it .tm{display:flex;flex-direction:column;align-items:flex-end;font-size:12px;color:var(--aia-mut);padding-top:11px;font-weight:600}
.aia-ph .it .tm b{color:var(--aia-ink);font-size:14px;font-weight:800}
.aia-ph .it .bx{position:relative;left:auto;top:auto;width:100%;height:auto;text-align:left;border:0;border-left:5px solid var(--c);border-radius:14px;background:color-mix(in srgb,var(--c) 16%,var(--aia-card));padding:10px 12px;display:flex;flex-direction:column;gap:2px;min-width:0;color:var(--aia-ink)}
.aia-ph .it .bx .t{font-weight:800;font-size:15.5px;line-height:1.25}
.aia-ph .it .bx .w{font-size:12.5px;color:var(--aia-mut);line-height:1.3}
.aia-ph .it.fx .bx{background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--c) 22%,var(--aia-card)) 0 8px,color-mix(in srgb,var(--c) 12%,var(--aia-card)) 8px 16px)}
.aia-ph .it.mv .bx{box-shadow:inset 0 0 0 2px #FFB020}
.aia-ph .it.cur .bx{box-shadow:0 0 0 2px var(--c),0 10px 22px -12px var(--c)}
.aia-ph .it.past .bx{opacity:.62}
.aia-ph .it.dn .bx{opacity:.4}.aia-ph .it.dn .bx .t{text-decoration:line-through}
.aia-ph .ck{border:2px solid var(--aia-line);border-radius:50%;width:34px;height:34px;align-self:center;background:none;font-size:17px;font-weight:800;color:transparent;padding:0}
.aia-ph .it.dn .ck{background:#2FB45A;border-color:#2FB45A;color:#fff}
.aia-ph .nw{display:flex;align-items:center;gap:8px;margin:2px 0 10px;color:#E5484D;font-weight:800;font-size:12px}
.aia-ph .nw::after{content:'';flex:1;border-top:2px solid #E5484D}
.aia-ph .wd{display:flex;flex-wrap:wrap;gap:5px;width:100%;text-align:left;border:0;background:var(--aia-card);border-radius:16px;padding:12px 14px;margin-bottom:8px}
.aia-ph .wd.td{box-shadow:inset 0 0 0 2px var(--aia-acc)}
.aia-ph .wd .h{display:flex;justify-content:space-between;width:100%;font-size:15px}
.aia-ph .wd .ch{font-size:12px;padding:2px 8px;border-radius:8px;border-left:3px solid var(--c);background:color-mix(in srgb,var(--c) 18%,var(--aia-card));max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aia-ph .mo2{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.aia-ph .mo2 .dw{text-align:center;font-weight:700;color:var(--aia-mut);font-size:12px;padding:4px 0}
.aia-ph .mo2 .dc{border:0;background:var(--aia-card);border-radius:12px;aspect-ratio:1/1.05;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:0}
.aia-ph .mo2 .dc.out{opacity:.35}
.aia-ph .mo2 .dc .n{font-weight:800;font-size:15px}
.aia-ph .mo2 .dc.today{background:var(--aia-acc);color:#fff}.aia-ph .mo2 .dc.today .dots i{background:#fff}
.aia-ph .alert{margin-bottom:10px}
`;
  try { const sh = new CSSStyleSheet(); sh.replaceSync(css); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sh]; }
  catch (e) { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }
  const root = document.createElement('div'); root.id = 'aia'; root.setAttribute('aria-label', 'Agenda intelligent'); document.body.appendChild(root);

  const mondayKey = k => A.dayStr(A.dayNum(k) - A.dowOf(A.dayNum(k)));
  const addK = (k, n) => A.dayStr(A.dayNum(k) + n);
  const dLabel = k => { const d = parseYmd(k); return `${cap(DAYS_LONG[dowMon(d)])} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  const shortD = k => { const d = parseYmd(k); return `${DAYS_SHORT[dowMon(d)]} ${d.getDate()}`; };
  const clock = (a) => A.hm(a);
  const monthKey = k => k.slice(0, 7);
  const addMonths = (k, n) => { const d = parseYmd(k); d.setDate(1); d.setMonth(d.getMonth() + n); return ymd(d); };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* rien */ } };
  const onPlanning = () => typeof view !== 'undefined' && view === 'planning' && innerWidth > 900 && aiaOn() && !!aiaState();
  const inlineActive = () => onPlanning() && U.mode !== 'tasks';

  function gridBounds(keys, S) {
    let lo = 8 * 60, hi = 24 * 60;
    for (const k of keys) { const r = S.plan.days[k]; if (!r) continue; const D = A.dayNum(k) * 1440;
      for (const it of r.items) { lo = Math.min(lo, it.s - D); hi = Math.max(hi, Math.min(it.e - D, 27 * 60)); } }
    return { lo: Math.floor(lo / 60) * 60, hi: Math.ceil(hi / 60) * 60 };
  }
  function block(it, k, g) {
    const D = A.dayNum(k) * 1440, s = it.s - D, e = Math.min(it.e - D, g.hi), h = Math.max(17, (e - s) * PPM - 2), top = (s - g.lo) * PPM;
    const moved = !!it.change, done = (it.role === 'salle' ? state.status[k] === 'done' : !!state.taskDone[it.id]);
    if (done && it.role !== 'salle') return '';   // tâche faite : elle disparaît (même après rechargement)
    const badge = moved ? (KIND[it.change] || ['⇄'])[0] : '';
    const roomy = h > 44;
    const tip = `${it.title} · ${clock(it.s)}–${clock(it.e)}${it.change && it.o ? ` (prévu ${clock(it.o.s)}–${clock(it.o.e)})` : ''}${it.why ? ' · ' + it.why : ''}`;
    return `<button class="blk k-${CAT[it.cat] ? it.cat : 'none'} ${it.fixed ? 'fx' : ''} ${moved ? 'mv' : ''} ${done ? 'dn' : ''}" data-aia-pop="${esc(it.id)}" data-k="${k}" data-badge="${badge}" title="${esc(tip)}" style="top:${top}px;height:${h}px">
      <span class="t">${esc(it.title)}</span>${h > 30 ? `<span class="h">${clock(it.s)}–${clock(it.e)}${moved && it.o ? ` · avant ${clock(it.o.s)}` : ''}</span>` : ''}${roomy && it.why ? `<span class="why">${esc(it.why)}</span>` : ''}</button>`;
  }
  function gridHTML(keys, S) {
    const g = gridBounds(keys, S), H = (g.hi - g.lo) * PPM, now = new Date(), nk = ymd(now);
    let o = `<div class="wk" style="--n:${keys.length}"><div class="hc" style="border-left:0"></div>`;
    for (const k of keys) {
      const r = S.plan.days[k], sl = r && r.sleep, bad = r && r.warnings.some(w => w.type === 'sommeil');
      o += `<div class="hc ${k === nk ? 'today' : ''} ${bad ? 'warn' : ''}"><button data-aia-day="${k}"><b>${shortD(k)}</b></button>${r && r.voyage ? '<small>✈️ ' + esc(r.voyage) + '</small>' : sl ? `<small class="sl">😴 ${fmtH(sl.hours * 60)} · réveil ${clock(sl.wake)}</small>` : '<small>&nbsp;</small>'}</div>`;
    }
    let gut = ''; for (let m = g.lo; m <= g.hi; m += 60) gut += `<span style="top:${(m - g.lo) * PPM}px">${pad(Math.floor(m / 60) % 24)}:00</span>`;
    o += `<div class="gut" style="height:${H}px">${gut}</div>`;
    for (const k of keys) {
      const r = S.plan.days[k]; let hl = ''; for (let m = g.lo; m < g.hi; m += 60) hl += `<i class="hl" style="top:${(m - g.lo) * PPM}px"></i>`;
      const nowLine = k === nk ? `<i class="nowl" style="top:${((now.getHours() * 60 + now.getMinutes()) - g.lo) * PPM}px"></i>` : '';
      o += `<div class="col" data-k="${k}" data-lo="${g.lo}" style="height:${H}px">${hl}${nowLine}${r && r.voyage ? `<div class="vy">✈️ ${esc(r.voyage)}<br>routine en pause</div>` : ''}${r ? r.items.map(it => block(it, k, g)).join('') : ''}</div>`;
    }
    return o + '</div>';
  }
  const changesOfDay = (S, k) => { const r = S.plan.days[k]; return r ? r.items.filter(i => i.change && i.o) : []; };

  /* --- mois : une case par jour, les évènements importants seulement --- */
  function chipsOf(r) {
    const key = it => { const b = A.baseKey(it.uid || ''); return it.kind === 'imprevu' || it.kind === 'cours' ? 0 : it.kind === 'externe' ? 1 : b === 'live' ? 2 : it.role === 'salle' ? 3 : 9; };
    return r.items.filter(it => key(it) < 9 && !(it.role !== 'salle' && state.taskDone[it.id])).sort((a, b) => key(a) - key(b) || a.s - b.s);
  }
  function monthHTML(S) {
    const first = U.day.slice(0, 8) + '01', start = mondayKey(first), nk = ymd(new Date());
    const last = addK(addMonths(first, 1), -1), rows = Math.ceil((A.dayNum(last) - A.dayNum(start) + 1) / 7);
    let o = `<div class="mo">${DAYS_SHORT.map(d => `<div class="dw">${d}</div>`).join('')}`;
    for (let i = 0; i < rows * 7; i++) {
      const k = addK(start, i), r = S.plan.days[k], out = monthKey(k) !== monthKey(first);
      const ch = r ? chipsOf(r) : [], moved = r ? r.items.filter(x => x.change).length : 0, warn = r ? r.warnings.length : 0;
      o += `<button class="dc ${out ? 'out' : ''} ${k === nk ? 'today' : ''}" data-aia-day="${k}"><span class="n">${parseYmd(k).getDate()}</span>
        <span class="tg2">${moved ? `<span class="m" title="${moved} déplacé(s)">⇄${moved}</span>` : ''}${warn ? '<span class="w" title="Alerte">⚠</span>' : ''}</span>
        ${r && r.voyage ? `<span class="vy2">✈️ ${esc(r.voyage)}</span>` : ch.slice(0, 3).map(it => `<span class="ch k-${CAT[it.cat] ? it.cat : 'none'}">${it.kind === 'imprevu' || it.kind === 'cours' || it.role === 'salle' ? clock(it.s) + ' ' : ''}${esc(splitEmoji(it.title).title)}</span>`).join('')}
        ${!(r && r.voyage) && ch.length > 3 ? `<span class="more">+${ch.length - 3}</span>` : ''}</button>`;
    }
    return o + '</div>';
  }
  /* --- année : 12 mini-mois, chaque jour colorié selon ce qu'il contient --- */
  function yearHTML(S) {
    const y = +U.day.slice(0, 4), nk = ymd(new Date());
    let o = '<div class="yr">';
    for (let m = 0; m < 12; m++) {
      const first = `${y}-${pad(m + 1)}-01`, lead = A.dowOf(A.dayNum(first)), n = new Date(y, m + 1, 0).getDate();
      o += `<div class="ym"><h4><button data-aia-month="${first}">${MONTHS[m]}</button></h4><div class="g">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<span class="w7">${d}</span>`).join('')}`;
      for (let i = 0; i < lead; i++) o += '<span class="yd e"></span>';
      for (let d = 1; d <= n; d++) {
        const k = `${y}-${pad(m + 1)}-${pad(d)}`, r = S.plan.days[k];
        let cls = '', col = '';
        if (r) {
          if (r.voyage) cls = 'v';
          else if (r.items.some(it => it.kind === 'imprevu' || it.kind === 'cours' || it.kind === 'externe')) { cls = 'f'; col = 'k-boulot'; }
          else if (r.items.some(it => A.baseKey(it.uid || '') === 'live')) { cls = 'l'; col = 'k-live'; }
          else if (r.items.some(it => it.role === 'salle')) { cls = 's'; col = 'k-sport'; }
          else if (r.items.length) cls = 'r';
        }
        o += `<button class="yd ${cls} ${col} ${k === nk ? 't' : ''} ${r && r.items.some(x => x.change) ? 'm' : ''}" data-aia-day="${k}" title="${dLabel(k)}">${d}</button>`;
      }
      o += '</div></div>';
    }
    return o + '</div>';
  }

  function changeRows(list, validate) {
    return list.map(c => `<div class="chg ${validate && c.needsValidation ? 'val' : ''}"><span class="kx">${(KIND[c.kind] || ['•'])[0]}</span>
      <span class="tt">${esc(c.title)} <span class="muted" style="font-weight:500">· ${shortD(c.day)}</span></span>
      <span class="rs">${c.from && c.to ? `${clock(c.from.s)} → ${clock(c.to.s)}${c.to.e - c.to.s !== c.from.e - c.from.s ? ` (${fmtH(c.to.e - c.to.s)} au lieu de ${fmtH(c.from.e - c.from.s)})` : ''}` : (KIND[c.kind] || ['', c.kind])[1]}${c.reason ? ' · ' + esc(c.reason) : ''}</span></div>`).join('');
  }

  /* --- en-tête et corps (communs à l'onglet Calendrier et à la plein écran du téléphone) --- */
  const MODES = [['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois'], ['year', 'Année']];
  function titleOf() {
    if (U.mode === 'week') return `${shortD(mondayKey(U.day))} → ${shortD(addK(mondayKey(U.day), 6))}`;
    if (U.mode === 'month') return `${cap(MONTHS[+U.day.slice(5, 7) - 1])} ${U.day.slice(0, 4)}`;
    if (U.mode === 'year') return U.day.slice(0, 4);
    return dLabel(U.day);
  }
  function headerHTML(S, overlay) {
    let hd = `<div class="hd"><h2>🧠 Agenda intelligent</h2>`;
    if (S) hd += `<div class="seg">${(overlay ? MODES : [['tasks', 'Tâches']].concat(MODES)).map(([m, l]) => `<button data-aia-mode="${m}" class="${U.mode === m ? 'aon' : ''}">${l}</button>`).join('')}</div>
      <button class="b" data-aia-nav="-1" aria-label="Précédent">‹</button><button class="b" data-aia-nav="0">Aujourd’hui</button><button class="b" data-aia-nav="1" aria-label="Suivant">›</button>
      <strong>${titleOf()}</strong>`;
    hd += `<span class="fl"></span>`;
    if (S) hd += `<button class="b" data-aia-open="imprevu">＋ Imprévu</button><button class="b" data-aia-open="voyage">✈️ Voyage</button><button class="b" data-aia-export>⬇ .ics</button>`;
    hd += `<button class="b" data-aia-open="reglages">⚙️ Réglages</button>${overlay ? '<button class="b" data-aia-close aria-label="Fermer">✕</button>' : ''}</div>`;
    return hd;
  }
  function bodyHTML(S) {
    const ag = AG();
    if (!S) return `<div class="ac"><h3>Importer ta routine</h3><p class="muted">Choisis ton fichier <b>Routine Marc.ics</b> : l’app lit les récurrences (lundi décalé, 1er samedi du mois, lessive une semaine sur deux…) et la prend telle quelle.</p>
      <p><button class="b pri" data-aia-pick="ics">Importer un fichier .ics</button></p>${ag.ics && !ag.on ? '<p class="muted">L’agenda intelligent est désactivé (Réglages).</p>' : ''}</div>`;
    let bd = '';
    const keys = U.mode === 'week' ? Array.from({ length: 7 }, (_, i) => addK(mondayKey(U.day), i)) : [U.day];
    if (S.pending) bd += `<div class="alert red">📚 <b>${S.pending.fresh.length} nouveau${S.pending.fresh.length > 1 ? 'x' : ''} cours</b> à valider : ${S.pending.diff.filter(c => c.needsValidation).length} élément(s) seraient reportés, raccourcis ou supprimés.<span class="fl"></span><button class="b pri" data-aia-pending="show">Voir avant / après</button></div>`;
    if (U.mode === 'week' || U.mode === 'day') {
      const warns = []; for (const k of keys) { const r = S.plan.days[k]; if (r) for (const w of r.warnings) warns.push(`${shortD(k)} : ${w.text}`); }
      if (warns.length) bd += `<div class="alert">⚠️ <div>${[...new Set(warns)].map(esc).join('<br>')}</div></div>`;
    }
    bd += `<div class="leg">${Object.entries(CAT).map(([k, [l]]) => `<span class="k-${k}"><i></i>${l}</span>`).join('')}${U.mode === 'year' ? '<span>▨ voyage</span><span>● jour déplacé</span>' : '<span>▨ fixe</span><span class="mvl">▢ déplacé automatiquement</span>'}</div>`;
    if (U.mode === 'week') bd += gridHTML(keys, S);
    else if (U.mode === 'month') bd += monthHTML(S);
    else if (U.mode === 'year') bd += yearHTML(S);
    else {
      const k = U.day, r = S.plan.days[k], ch = changesOfDay(S, k), away = r ? r.deferredAway : [];
      bd += `<div class="side"><div>${gridHTML(keys, S)}</div><div>
        <div class="ac"><h3>${dLabel(k)}</h3>${r && r.sleep ? `<p class="muted">😴 Coucher ${clock(r.sleep.bed)} → réveil ${clock(r.sleep.wake)} : <b>${fmtH(r.sleep.hours * 60)}</b> de sommeil</p>` : ''}${r && r.voyage ? `<p>✈️ ${esc(r.voyage)} : routine en pause.</p>` : ''}${!r ? '<p class="muted">Ce jour est avant le début de ta routine.</p>' : ''}</div>
        <div class="ac"><h3>Déplacé automatiquement</h3>${ch.length ? ch.map(i => `<div class="chg"><span class="kx">${(KIND[i.change] || ['⇄'])[0]}</span><span class="tt">${esc(i.title)}</span><span class="rs">${clock(i.o.s)} → ${clock(i.s)}${i.why ? ' · ' + esc(i.why) : ''}</span></div>`).join('') : '<p class="muted">Rien n’a bougé : c’est ta routine telle quelle.</p>'}
        ${away.length ? `<h3 style="margin-top:12px">Reporté au lendemain</h3>${away.map(a => `<div class="chg"><span class="kx">➜</span><span class="tt">${esc(a.title)}</span><span class="rs">${esc(a.reason)}</span></div>`).join('')}` : ''}</div></div></div>`;
    }
    return bd;
  }
  /** HTML de l'onglet Calendrier (appelé par renderApp) */
  function inlineMarkup() { const S = aiaState(); return `<div class="aia-inline">${headerHTML(S, false)}<div class="bd">${bodyHTML(S)}</div></div>`; }

  function render() {
    const S = aiaState(), sh = sheet(S);
    if (U.open && U.mode === 'tasks') U.mode = 'week';
    if (U.open) { root.className = 'open'; root.innerHTML = headerHTML(S, true) + `<div class="bd">${bodyHTML(S)}</div>` + sh; return; }
    root.className = sh ? 'so' : ''; root.innerHTML = sh;
  }
  /** après un changement : l'onglet Calendrier se redessine en entier (sa hauteur dépend de la vue) */
  function refresh() { if (!U.open && onPlanning()) { try { renderApp(); } catch (e) { console.warn(e); } } render(); }

  /* ---------- fenêtres : validation, imprévu, voyage, réglages, détail ---------- */
  function sheet(S) {
    if (U.confirm) {
      const c = U.confirm, need = c.diff.filter(x => x.needsValidation), auto = c.diff.filter(x => !x.needsValidation);
      return `<div class="sheet"><div class="box"><h3>Valider les changements ?</h3><p class="muted">${esc(c.label || 'Cette modification')} fait déborder la journée. Voici l’avant / après :</p>
        ${need.length ? `<h3 style="font-size:14px;margin-top:10px">À valider (${need.length})</h3>${changeRows(need, true)}` : ''}
        ${auto.length ? `<h3 style="font-size:14px;margin-top:10px">Simples décalages (${auto.length})</h3>${changeRows(auto.slice(0, 12))}${auto.length > 12 ? `<p class="muted">… et ${auto.length - 12} autres</p>` : ''}` : ''}
        <div class="acts">${c.ignore ? '<button class="b red" data-aia-confirm="ignore">Ignorer ces cours</button>' : ''}<button class="b" data-aia-confirm="no">Annuler</button><button class="b pri" data-aia-confirm="ok">Valider</button></div></div></div>`;
    }
    if (U.pop) { const f = findItem(U.pop.id, U.pop.k); if (f) return popHTML(f.it, f.k); }
    if (U.panel === 'imprevu') return `<div class="sheet"><div class="box"><h3>＋ Imprévu</h3><p class="muted">Soirée, sortie, rendez-vous… Il est fixe : le reste se réorganise autour.</p>
      <form data-aia-form="imprevu"><div class="f"><label>Titre<input name="title" required maxlength="60" placeholder="Soirée chez Léo"></label></div>
      <div class="f r"><label>Début : jour<input type="date" name="day" value="${U.day}" required></label><label>heure<input type="time" name="start" value="21:00" required></label></div>
      <div class="f r"><label>Fin : jour<input type="date" name="endDay" value="${U.day}" required></label><label>heure<input type="time" name="end" value="23:30" required></label></div>
      <div class="f"><label>Catégorie<select name="cat">${Object.entries(CAT).map(([k, [l]]) => `<option value="${k}" ${k === 'maison' ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <div class="acts"><button type="button" class="b" data-aia-open="">Annuler</button><button class="b pri" type="submit">Ajouter</button></div></form></div></div>`;
    if (U.panel === 'voyage') return `<div class="sheet"><div class="box"><h3>✈️ Voyage</h3><p class="muted">Pendant le voyage, toute la routine est en pause (salle, lives, shakers, sommeil…).</p>
      <form data-aia-form="voyage"><div class="f"><label>Titre<input name="title" required maxlength="40" placeholder="Nouvel An"></label></div>
      <div class="f r"><label>Du<input type="date" name="from" value="${U.day}" required></label><label>Au (inclus)<input type="date" name="to" value="${addK(U.day, 3)}" required></label></div>
      <div class="acts"><button type="button" class="b" data-aia-open="">Annuler</button><button class="b pri" type="submit">Ajouter</button></div></form></div></div>`;
    if (U.panel === 'reglages') return settingsHTML();
    return '';
  }
  function findItem(id, k) { const r = dayRes(k); const it = r && r.items.find(x => x.id === id); return it ? { it, k } : null; }
  function popHTML(it, k) {
    const [cl, cc] = CAT[it.cat] || ['', '#888'], isImp = String(it.id).startsWith('imp:'), done = it.role === 'salle' ? state.status[k] === 'done' : !!state.taskDone[it.id];
    return `<div class="sheet" data-aia-popbg><div class="box"><h3>${esc(it.title)}</h3>
      <p><span class="pill" style="--c:${cc}">${cl}</span> <span class="pill" style="--c:#888">${it.kind === 'imprevu' ? 'Imprévu' : it.kind === 'cours' ? 'Cours' : it.kind === 'trajet' ? 'Trajet' : PRIO[it.prio] || ''}</span></p>
      <p><b>${dLabel(k)}</b><br>${clock(it.s)} – ${clock(it.e)} (${fmtH(it.e - it.s)})</p>
      ${it.change && it.o ? `<p>⇄ Prévu à ${clock(it.o.s)}–${clock(it.o.e)}${it.o.day !== A.dayNum(k) ? ' (' + shortD(A.dayStr(it.o.day)) + ')' : ''}.<br><span class="muted">${esc(it.why || it.deferReason || '')}</span></p>` : it.why ? `<p class="muted">${esc(it.why)}</p>` : ''}
      ${it.desc ? `<p class="muted">${esc(it.desc)}</p>` : ''}
      <div class="acts">${AG().moves && AG().moves[it.id] ? `<button class="b" data-aia-unmove="${esc(it.id)}">↺ Heure d’origine</button>` : ''}${isImp ? '<button class="b red" data-aia-delimp="' + esc(it.id.slice(4)) + '">Supprimer l’imprévu</button>' : ''}${!it.fixed || it.role === 'salle' ? `<button class="b" data-aia-done="${esc(it.id)}" data-k="${k}">${done ? '↩ Pas fait' : '✔ Fait'}</button>` : ''}<button class="b pri" data-aia-open="">Fermer</button></div></div></div>`;
  }
  function settingsHTML() {
    const ag = AG(), s = ag.settings, S = aiaState(), nCours = S ? extFixed(ag, S.R.from, S.R.to).filter(x => x.kind === 'cours').length : 0;
    const imp = ag.imprevus.slice().sort((a, b) => (a.day + a.start) < (b.day + b.start) ? -1 : 1).map(x => `<div class="row"><span>📌 ${esc(x.title)} <span class="muted">· ${shortD(x.day)} ${x.start} → ${x.endDay !== x.day ? shortD(x.endDay) + ' ' : ''}${x.end}</span></span><button class="b red" data-aia-delimp="${esc(x.id)}">✕</button></div>`).join('');
    const voy = ag.voyages.map(x => `<div class="row"><span>✈️ ${esc(x.title)} <span class="muted">· ${shortD(x.from)} → ${shortD(x.to)}</span></span><button class="b red" data-aia-delvoy="${esc(x.id)}">✕</button></div>`).join('');
    return `<div class="sheet"><div class="box" style="width:min(640px,100%)"><h3>⚙️ Réglages de l’agenda</h3>
      <div class="tg" style="margin:8px 0"><input type="checkbox" id="aiaOn" data-aia-on ${ag.on ? 'checked' : ''}><label for="aiaOn"><b>Agenda intelligent activé</b> <span class="muted">(sinon l’app reprend son ancien planning)</span></label></div>
      <form data-aia-form="reglages">
        <div class="f r"><label>Réveil habituel<input type="time" name="wake" value="${s.wake}" required></label><label>Au lit au plus tard<input type="time" name="bedMax" value="${s.bedMax}" required></label></div>
        <div class="f r"><label>Sommeil voulu (heures)<input type="number" name="sleepH" min="5" max="11" step="0.25" value="${s.sleepH}" required></label><label>Trajet école (min)<input type="number" name="trajet" min="0" max="180" step="5" value="${s.trajet}" required></label></div>
        <div class="f r"><label>Préparation avant de partir (min)<input type="number" name="prep" min="0" max="120" step="5" value="${s.prep}" required></label><label>Sport<select name="sport"><option value="salle" selected>Salle</option><option value="boxe" disabled>Boxe (bientôt)</option></select></label></div>
        <div class="acts"><button class="b pri" type="submit">Enregistrer</button></div></form>
      <h3 style="margin-top:14px">Routine de base</h3>
      <p class="muted">${ag.icsName ? '📄 ' + esc(ag.icsName) + ' (importée)' : 'Aucune'}</p><p><button class="b" data-aia-pick="ics">Importer un autre .ics</button></p>
      <h3 style="margin-top:14px">Cours à l’école</h3>
      <p class="muted">${nCours} cours à venir lus (agenda École de Koraki${ag.ecoleIcs ? ' + flux importé' : ''}).</p>
      <div class="f"><label>Lien iCal du flux école (facultatif)<input id="aiaUrl" type="url" value="${esc(ag.ecoleUrl)}" placeholder="https://…/calendrier.ics"></label></div>
      <p><button class="b" data-aia-url>Enregistrer et récupérer</button> <button class="b" data-aia-pick="ecole">Importer un fichier .ics</button> ${ag.ecoleIcs ? '<button class="b red" data-aia-clearecole>Retirer le flux importé</button>' : ''}</p>
      <h3 style="margin-top:14px">Imprévus (${ag.imprevus.length})</h3>${imp || '<p class="muted">Aucun.</p>'}
      <h3 style="margin-top:14px">Voyages (${ag.voyages.length})</h3>${voy || '<p class="muted">Aucun.</p>'}
      <div class="acts"><button class="b pri" data-aia-open="">Fermer</button></div></div></div>`;
  }

  /* ---------- actions ---------- */
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  function pickFile(kind) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.ics,text/calendar';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return; const txt = await f.text();
      let evs = []; try { evs = A.parseICS(txt); } catch (e) { /* rien */ }
      if (!evs.length) return toast('Aucun évènement lisible dans ce fichier.');
      if (kind === 'ics') { const ag = AG(); ag.ics = txt; ag.icsName = f.name; ag.on = true; ag.okCours = null; save(); cache.sig = ''; toast(`Routine importée : ${evs.length} évènements ✔`); done(); }
      else applyChange(ag => { ag.ecoleIcs = txt; }, 'Le flux de cours importé');
    };
    inp.click();
  }
  function exportWeek() {
    const S = aiaState(); if (!S) return;
    const mon = mondayKey(U.day), txt = A.exportICS(S.plan, { from: mon, to: addK(mon, 6), name: 'Routine Marc (réorganisée)' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/calendar;charset=utf-8' })); a.download = `Routine Marc ${mon}.ics`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); toast('Semaine exportée en .ics ✔');
  }
  document.addEventListener('click', e => {
    if (!e.target.closest('#aia,.aia-inline,.aia-sw')) return;
    const t = e.target, q = s => t.closest(s);
    let el;
    if (q('[data-aia-close]')) { U.open = false; U.panel = null; U.pop = null; U.confirm = null; return refresh(); }
    if ((el = q('[data-aia-mode]'))) {
      const m = el.dataset.aiaMode, wide = U.mode === 'year' || U.mode === 'month';
      if ((m === 'week' || m === 'day') && wide) { const t = todayKey(), n = U.mode === 'year' ? 4 : 7; if (U.day.slice(0, n) === t.slice(0, n)) U.day = t; }
      U.mode = m; lsSet('aia-mode', m); return refresh();
    }
    if ((el = q('[data-aia-nav]'))) { const n = +el.dataset.aiaNav; U.day = n === 0 ? todayKey() : U.mode === 'year' ? addMonths(U.day, 12 * n) : U.mode === 'month' ? addMonths(U.day, n) : addK(U.day, n * (U.mode === 'week' ? 7 : 1)); cache.sig = ''; return refresh(); }
    if ((el = q('[data-aia-month]'))) { U.day = el.dataset.aiaMonth; U.mode = 'month'; lsSet('aia-mode', 'month'); return refresh(); }
    if ((el = q('[data-aia-day]'))) { U.day = el.dataset.aiaDay; U.mode = 'day'; lsSet('aia-mode', 'day'); return refresh(); }
    if ((el = q('[data-aia-open]'))) { U.panel = el.dataset.aiaOpen || null; U.pop = null; return render(); }
    if (q('[data-aia-export]')) return exportWeek();
    if ((el = q('[data-aia-pick]'))) return pickFile(el.dataset.aiaPick);
    if ((el = q('[data-aia-pop]'))) { U.pop = { id: el.dataset.aiaPop, k: el.dataset.k }; return render(); }
    if (q('[data-aia-popbg]') && t.matches('[data-aia-popbg]')) { U.pop = null; return render(); }
    if (q('[data-aia-pending]')) { const S = aiaState(); if (S && S.pending) { U.confirm = { label: `${S.pending.fresh.length} nouveau(x) cours`, diff: S.pending.diff, accept: S.pending.fresh.map(x => x.id), ignore: true }; render(); } return; }
    if ((el = q('[data-aia-confirm]'))) {
      const v = el.dataset.aiaConfirm;
      if (v === 'ok') return confirmOk();
      if (v === 'ignore') { const c = U.confirm; U.confirm = null; const ag = AG(); ag.refusedCours = (ag.refusedCours || []).concat(c.accept || []); save(); return done(); }
      U.confirm = null; return render();
    }
    if ((el = q('[data-aia-delimp]'))) { const id = el.dataset.aiaDelimp; U.pop = null; return void applyChange(ag => { ag.imprevus = ag.imprevus.filter(x => x.id !== id); (ag.del = ag.del || []).push(id); }, 'La suppression de cet imprévu'); }
    if ((el = q('[data-aia-delvoy]'))) { const id = el.dataset.aiaDelvoy; return void applyChange(ag => { ag.voyages = ag.voyages.filter(x => x.id !== id); (ag.del = ag.del || []).push(id); }, 'La suppression de ce voyage'); }
    if ((el = q('[data-aia-unmove]'))) { const id = el.dataset.aiaUnmove; U.pop = null; return void applyChange(ag => { if (ag.moves) delete ag.moves[id]; }, 'Le retour à l’heure d’origine'); }
    if ((el = q('[data-aia-done]'))) {
      const id = el.dataset.aiaDone, k = el.dataset.k, f = findItem(id, k); U.pop = null;
      if (f && f.it.role === 'salle') { if (state.status[k] === 'done') delete state.status[k]; else if (k > todayKey()) toast('Ça se valide le jour J 😉'); else state.status[k] = 'done'; }
      else if (state.taskDone[id]) delete state.taskDone[id]; else state.taskDone[id] = 'done';
      save(); if (state.taskDone[id]) toast('Tâche faite ✅ elle disparaît'); return done();
    }
    if (q('[data-aia-url]')) { const ag = AG(); ag.ecoleUrl = (document.getElementById('aiaUrl').value || '').trim(); save(); return void fetchEcoleUrl(false).then(() => done()); }
    if (q('[data-aia-clearecole]')) return void applyChange(ag => { ag.ecoleIcs = ''; }, 'Le retrait du flux importé');
  });
  document.addEventListener('change', e => {
    if (!e.target.closest('#aia,.aia-inline')) return;
    if (e.target.matches('[data-aia-on]')) { const ag = AG(); ag.on = e.target.checked; save(); cache.sig = ''; done(); U.panel = 'reglages'; render(); }
  });
  document.addEventListener('submit', e => {
    const f = e.target.closest('#aia [data-aia-form], .aia-inline [data-aia-form]'); if (!f) return; e.preventDefault();
    const d = Object.fromEntries(new FormData(f).entries()), kind = f.dataset.aiaForm;
    if (kind === 'imprevu') { U.panel = null; applyChange(ag => { ag.imprevus.push({ id: uid(), title: d.title.trim(), day: d.day, start: d.start, endDay: d.endDay, end: d.end, cat: d.cat }); }, `L’imprévu « ${d.title.trim()} »`); }
    if (kind === 'voyage') { if (d.to < d.from) return toast('La fin du voyage est avant le début.'); U.panel = null; applyChange(ag => { ag.voyages.push({ id: uid(), title: d.title.trim(), from: d.from, to: d.to }); }, `Le voyage « ${d.title.trim()} »`); }
    if (kind === 'reglages') { U.panel = 'reglages'; applyChange(ag => { Object.assign(ag.settings, { wake: d.wake, bedMax: d.bedMax, sleepH: +d.sleepH, trajet: +d.trajet, prep: +d.prep, sport: 'salle' }); }, 'Ce réglage'); }
  });
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (U.confirm) U.confirm = null; else if (U.panel || U.pop) { U.panel = null; U.pop = null; } else if (U.open) U.open = false; else return; refresh(); });

  function open(day) { if (U.mode === 'tasks') U.mode = 'week'; U.open = true; U.day = day || todayKey(); U.panel = null; U.pop = null; U.confirm = null; render(); }
  document.addEventListener('click', e => { const b = e.target.closest('[data-aia-launch]'); if (b) { e.stopPropagation(); open(); } }, true);

  /* ---------- carte d'entrée dans l'onglet Calendrier ---------- */
  function entryCard() {
    const S = aiaState(), nCh = S ? Array.from({ length: 7 }, (_, i) => changesOfDay(S, ymd(addDays(mondayOf(new Date()), i))).length).reduce((a, b) => a + b, 0) : 0;
    const txt = !S ? 'Importe ta routine : l’agenda se réorganise tout seul (cours, imprévus, voyages).'
      : S.pending ? `📚 ${S.pending.fresh.length} nouveau(x) cours à valider.` : nCh ? `${nCh} créneau(x) déplacé(s) automatiquement cette semaine.` : 'Ta routine est à jour : rien n’a bougé cette semaine.';
    return `<div class="aia-card"><b>🧠 Agenda intelligent</b><span>${txt}</span><button data-aia-launch>${S ? 'Ouvrir' : 'Configurer'}</button></div>`;
  }
  const switchBar = () => `<div class="a aia-sw" style="left:735px;top:6px"><div class="seg">${[['tasks', 'Tâches']].concat(MODES).map(([m, l]) => `<button data-aia-mode="${m}" class="${U.mode === m ? 'aon' : ''}">${l}</button>`).join('')}</div></div>`;
  /* ---------- iPhone : l'onglet Calendrier devient l'agenda (Jour / Semaine / Mois / Tâches) ---------- */
  const phoneOn = () => innerWidth <= 900 && aiaOn() && !!aiaState();
  const PMODES = [['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois'], ['tasks', 'Tâches']];
  let pm = lsGet('aia-pm'); if (!PMODES.some(x => x[0] === pm)) pm = 'day';
  let needNow = true;
  const catC = it => (CAT[it.cat] ? it.cat : 'none');
  const absNow = () => { const n = new Date(); return A.dayNum(todayKey()) * 1440 + n.getHours() * 60 + n.getMinutes(); };
  function phDay(S) {
    const k = U.day, r = S.plan.days[k], nk = todayKey(), isT = k === nk, mon = mondayKey(k), now = absNow();
    let o = `<div class="nv"><button class="b" data-pnav="-1" aria-label="Jour précédent">‹</button><div class="tt">${dLabel(k)}</div><button class="b" data-pnav="1" aria-label="Jour suivant">›</button></div>`;
    o += `<div class="nv nvw"><button class="b" data-pweek="-1" aria-label="Semaine précédente">‹ Semaine</button><div class="tt">${shortD(mon)} → ${shortD(addK(mon, 6))}</div><button class="b" data-pweek="1" aria-label="Semaine suivante">Semaine ›</button></div>`;
    o += '<div class="st">' + Array.from({ length: 7 }, (_, i) => {
      const d = addK(mon, i), rr = S.plan.days[d], cats = rr ? [...new Set(chipsOf(rr).map(catC))].slice(0, 3) : [];
      return `<button data-pday="${d}" class="${d === k ? 'on' : ''} ${d === nk ? 'td' : ''}">${DAYS_SHORT[i]}<b>${parseYmd(d).getDate()}</b><span class="dots">${cats.map(c => `<i class="k-${c}"></i>`).join('')}</span></button>`;
    }).join('') + '</div>';
    o += `<div class="ac2"><button class="b" data-pnav="0">Aujourd’hui</button><span class="fl"></span><button class="b" data-aia-open="imprevu">＋ Imprévu</button><button class="b" data-aia-open="voyage">✈️ Voyage</button></div>`;
    if (!r) return o + '<div class="ac"><p class="muted">Ce jour est avant le début de ta routine.</p></div>';
    if (r.voyage) return o + `<div class="ac"><h3>✈️ ${esc(r.voyage)}</h3><p class="muted">Routine en pause pendant ce voyage.</p></div>`;
    const warns = [...new Set(r.warnings.map(w => w.text))], moved = r.items.filter(i => i.change).length, away = r.deferredAway || [];
    if (warns.length) o += `<div class="alert">⚠️ <div>${warns.map(esc).join('<br>')}</div></div>`;
    o += `<div class="sm">${r.sleep ? `😴 réveil ${clock(r.sleep.wake)} · ${fmtH(r.sleep.hours * 60)} de sommeil` : ''}${moved ? ` · ⇄ ${moved} déplacé${moved > 1 ? 's' : ''} auto` : ''}${away.length ? ` · ➜ ${away.length} reporté${away.length > 1 ? 's' : ''} à demain` : ''}</div>`;
    const D = A.dayNum(k) * 1440; let placed = !isT;
    o += '<div class="tl">';
    for (const it of r.items.slice().sort((a, b) => a.s - b.s)) {
      if (!placed && now < it.e) { placed = true; if (now < it.s) o += `<div class="nw" id="phNow">${pad(Math.floor((now - D) / 60))}:${pad((now - D) % 60)}</div>`; }
      const cur = isT && now >= it.s && now < it.e, mv = !!it.change, past = isT && now >= it.e;
      const dn = it.role === 'salle' ? state.status[k] === 'done' : !!state.taskDone[it.id], canDo = !it.fixed || it.role === 'salle'; if (dn && it.role !== 'salle') continue;
      const why = mv ? `⇄ ${it.o ? 'avant ' + clock(it.o.s) : ((KIND[it.change] || ['', 'déplacé'])[1])}${it.why ? ' · ' + it.why : ''}` : (it.why || '');
      o += `<div data-aia-it="${esc(it.id)}" data-k="${k}" class="it k-${catC(it)} ${it.fixed ? 'fx' : ''} ${mv ? 'mv' : ''} ${dn ? 'dn' : ''} ${past ? 'past' : ''} ${cur ? 'cur' : ''}" ${cur ? 'id="phCur"' : ''}>
        <div class="tm"><b>${clock(it.s)}</b><span>${clock(it.e)}</span></div>
        <button class="bx" data-aia-pop="${esc(it.id)}" data-k="${k}"><span class="t">${esc(it.title)}</span><span class="w">${fmtH(it.e - it.s)}${why ? ' · ' + esc(why) : ''}</span></button>
        ${canDo ? `<button class="ck" data-aia-done="${esc(it.id)}" data-k="${k}" aria-label="${dn ? 'Pas fait' : 'Fait'}">✓</button>` : '<span></span>'}</div>`;
    }
    if (isT && !placed) o += `<div class="nw" id="phNow">${pad(new Date().getHours())}:${pad(new Date().getMinutes())}</div>`;
    return o + '</div>' + (r.items.length ? '' : '<div class="ac"><p class="muted">Rien de prévu ce jour-là.</p></div>');
  }
  function phWeek(S) {
    const mon = mondayKey(U.day), nk = todayKey();
    let o = `<div class="nv"><button class="b" data-pnav="-1">‹</button><div class="tt">${shortD(mon)} → ${shortD(addK(mon, 6))}</div><button class="b" data-pnav="1">›</button></div><div class="ac2"><button class="b" data-pnav="0">Cette semaine</button><span class="fl"></span><button class="b" data-aia-open="imprevu">＋ Imprévu</button></div>`;
    for (let i = 0; i < 7; i++) {
      const k = addK(mon, i), r = S.plan.days[k]; let ch = r ? chipsOf(r) : []; if (r && !ch.length) ch = r.items.slice(0, 3);
      o += `<button class="wd ${k === nk ? 'td' : ''}" data-pday="${k}"><span class="h"><b>${shortD(k)}</b><span class="muted">${r ? (r.voyage ? '✈️ ' + esc(r.voyage) : r.items.length + ' étapes') : '—'}</span></span>${r && !r.voyage ? ch.slice(0, 5).map(it => `<span class="ch k-${catC(it)}">${clock(it.s)} ${esc(splitEmoji(it.title).title)}</span>`).join('') + (ch.length > 5 ? `<span class="muted">+${ch.length - 5}</span>` : '') : ''}</button>`;
    }
    return o;
  }
  function phMonth(S) {
    const first = U.day.slice(0, 8) + '01', start = mondayKey(first), nk = todayKey(), last = addK(addMonths(first, 1), -1), rows = Math.ceil((A.dayNum(last) - A.dayNum(start) + 1) / 7);
    let o = `<div class="nv"><button class="b" data-pnav="-1">‹</button><div class="tt">${cap(MONTHS[+U.day.slice(5, 7) - 1])} ${U.day.slice(0, 4)}</div><button class="b" data-pnav="1">›</button></div><div class="ac2"><button class="b" data-pnav="0">Ce mois-ci</button></div><div class="mo2">${DAYS_SHORT.map(d => `<div class="dw">${d.slice(0, 1)}</div>`).join('')}`;
    for (let i = 0; i < rows * 7; i++) {
      const k = addK(start, i), r = S.plan.days[k], out = monthKey(k) !== monthKey(first), cats = r ? [...new Set(chipsOf(r).map(catC))].slice(0, 4) : [];
      o += `<button class="dc ${out ? 'out' : ''} ${k === nk ? 'today' : ''}" data-pday="${k}"><span class="n">${parseYmd(k).getDate()}</span><span class="dots">${r && r.voyage ? '✈️' : cats.map(c => `<i class="k-${c}"></i>`).join('')}</span></button>`;
    }
    return o + '</div><div class="leg" style="margin-top:12px">' + Object.entries(CAT).map(([k, [l]]) => `<span class="k-${k}"><i></i>${l}</span>`).join('') + '</div>';
  }
  if (typeof PHONE_VIEWS !== 'undefined') {
    const phPlan0 = PHONE_VIEWS.planning;
    PHONE_VIEWS.planning = function () {
      if (!phoneOn()) return phPlan0.apply(this, arguments);
      const S = aiaState(), seg = `<div class="aia-sw aia-ph"><div class="seg">${PMODES.map(([m, l]) => `<button data-pm="${m}" class="${pm === m ? 'aon' : ''}">${l}</button>`).join('')}</div></div>`;
      if (pm === 'tasks') { const h = phPlan0.apply(this, arguments), i = h.indexOf('<div class="pc"'); return i < 0 ? seg + h : h.slice(0, i) + seg + h.slice(i); }
      let h = PH_HEAD('Calendrier', PH_BELL());
      if (S.pending) h += `<div class="aia-sw aia-ph"><div class="alert red">📚 ${S.pending.fresh.length} nouveau(x) cours à valider<span class="fl"></span><button class="b pri" data-aia-pending="show">Voir</button></div></div>`;
      h += `<div class="aia-sw aia-ph">` + seg.replace(/^<div class="aia-sw aia-ph">|<\/div>$/g, '') + (pm === 'week' ? phWeek(S) : pm === 'month' ? phMonth(S) : phDay(S)) + '</div>';
      if (needNow && pm === 'day') { needNow = false; setTimeout(() => { const n = document.getElementById('phCur') || document.getElementById('phNow'); if (n) n.scrollIntoView({ block: 'center' }); }, 60); }
      return h;
    };
  }
  document.addEventListener('click', e => {
    const w = e.target.closest('.aia-ph'); if (!w) return; let el;
    if ((el = e.target.closest('[data-pm]'))) { pm = el.dataset.pm; lsSet('aia-pm', pm); needNow = pm === 'day' && U.day === todayKey(); return void renderApp(); }
    if ((el = e.target.closest('[data-pnav]'))) { const n = +el.dataset.pnav; U.day = n === 0 ? todayKey() : pm === 'month' ? addMonths(U.day, n) : addK(U.day, n * (pm === 'week' ? 7 : 1)); needNow = U.day === todayKey(); window.scrollTo(0, 0); return void renderApp(); }
    if ((el = e.target.closest('[data-pweek]'))) { U.day = addK(U.day, +el.dataset.pweek * 7); needNow = U.day === todayKey(); window.scrollTo(0, 0); return void renderApp(); }
    if ((el = e.target.closest('[data-pday]'))) { U.day = el.dataset.pday; pm = 'day'; lsSet('aia-pm', 'day'); needNow = U.day === todayKey(); window.scrollTo(0, 0); return void renderApp(); }
  });
  EXTRAS.planning = () => {
    if (phoneOn()) return '';
    if (innerWidth <= 900 || !aiaOn() || !aiaState()) return entryCard();
    return U.mode === 'tasks' ? switchBar() : inlineMarkup();
  };
  /* dans l'onglet Calendrier, l'ancien dessin est remplacé par l'agenda (sauf en vue « Tâches ») */
  { const vp0 = viewPlanning; viewPlanning = function () { return inlineActive() ? '' : vp0.apply(this, arguments); }; }
  Object.defineProperty(VIEWS2.planning, 'H', { get() { return inlineActive() ? 0 : 1024; }, configurable: true });

  /* ---------- zoom de l'app (boutons − / + en bas à droite) ---------- */
  let Z = parseFloat(lsGet('wa-zoom')); if (!(Z >= .5 && Z <= 1.3)) Z = .85;
  applyZoom = function () { const v = document.getElementById('view'); if (!v) return; const W = +v.dataset.w || 1536; v.style.zoom = innerWidth > 900 ? String(innerWidth / W * Z) : '1'; };
  addEventListener('resize', () => applyZoom());
  function setZoom(z) { Z = Math.max(.5, Math.min(1.3, Math.round(z * 100) / 100)); lsSet('wa-zoom', String(Z)); applyZoom(); const p = document.querySelector('#waZoom .pc'); if (p) p.textContent = Math.round(Z * 100) + ' %'; }
  { const zb = document.createElement('div'); zb.id = 'waZoom'; zb.title = 'Taille de l’affichage';
    zb.innerHTML = '<button data-z="-" aria-label="Dézoomer">−</button><span class="pc" data-z="0" title="Remettre 100 %"></span><button data-z="+" aria-label="Zoomer">+</button>';
    zb.querySelector('.pc').textContent = Math.round(Z * 100) + ' %'; document.body.appendChild(zb);
    zb.addEventListener('click', e => { const b = e.target.closest('[data-z]'); if (!b) return; setZoom(b.dataset.z === '-' ? Z - .05 : b.dataset.z === '+' ? Z + .05 : 1); });
    addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); setZoom(Z + (e.deltaY < 0 ? .05 : -.05)); }, { passive: false });
    addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return; if (e.key === '-' || e.key === '=' || e.key === '+' || e.key === '0') { e.preventDefault(); setZoom(e.key === '-' ? Z - .05 : e.key === '0' ? 1 : Z + .05); } }); }

  /* ---------- glisser-déposer : on échange deux créneaux (ou on déplace un créneau sur une heure libre) ---------- */
  const movable = f => f && !f.it.fixed && f.it.role !== 'salle' && f.it.kind === 'routine';
  const r5 = v => Math.round(v / 5) * 5;
  function doMove(id, s, e, label) { applyChange(ag => { (ag.moves = ag.moves || {})[id] = { s: Math.round(s), e: Math.round(e) }; }, label); }
  function doSwap(a, b) {
    let X = a, Y = b; if (X.it.s > Y.it.s) { X = b; Y = a; }
    const dX = X.it.e - X.it.s, dY = Y.it.e - Y.it.s, same = A.dayOfAbs(X.it.s) === A.dayOfAbs(Y.it.s);
    const nY = same ? { s: X.it.s, e: X.it.s + dY } : { s: X.it.s, e: X.it.s + dY };
    const nX = same ? { s: Y.it.e - dX, e: Y.it.e } : { s: Y.it.s, e: Y.it.s + dX };
    applyChange(ag => { ag.moves = ag.moves || {}; ag.moves[X.it.id] = nX; ag.moves[Y.it.id] = nY; }, `L’échange « ${X.it.title.replace(/^\S+\s/, '')} » ⇄ « ${Y.it.title.replace(/^\S+\s/, '')} »`);
  }
  (function dragSlots() {
    let D = null, swallow = 0;
    const itemOf = el => { const id = el.dataset.aiaPop, k = el.dataset.k; return id ? findItem(id, k) : null; };
    const clean = () => { document.querySelectorAll('.aia-tgt,.aia-tgtc').forEach(e => e.classList.remove('aia-tgt', 'aia-tgtc')); document.querySelectorAll('.aia-dropl').forEach(e => e.remove()); };
    function end(commit, e) {
      const d = D; D = null; if (!d) return;
      document.removeEventListener('pointermove', onMove, true); document.removeEventListener('pointerup', onUp, true); document.removeEventListener('pointercancel', onCancel, true);
      if (d.ghost) d.ghost.remove(); d.el.classList.remove('aia-src'); clean();
      if (!d.on) return;
      swallow = Date.now() + 400;
      if (!commit) return;
      const g = d.ghost; if (g) g.style.display = 'none';
      const under = document.elementFromPoint(e.clientX, e.clientY); if (!under) return;
      const tEl = under.closest('.blk[data-aia-pop],.it[data-aia-it]'), col = under.closest('.col[data-k]');
      if (tEl && tEl !== d.el) {
        const tf = tEl.classList.contains('blk') ? itemOf(tEl) : findItem(tEl.dataset.aiaIt, tEl.dataset.k);
        if (!movable(tf)) return toast('Ce créneau est fixe : il ne peut pas bouger 🔒');
        return doSwap(d.f, tf);
      }
      if (col && d.el.classList.contains('blk')) {
        const rc = col.getBoundingClientRect(), z = rc.height / col.offsetHeight || 1, y = (e.clientY - rc.top) / z, lo = +col.dataset.lo;
        const startMin = r5(lo + y / PPM - d.offMin), D0 = A.dayNum(col.dataset.k) * 1440, dur = d.f.it.e - d.f.it.s, ns = D0 + Math.max(0, startMin);
        if (ns === d.f.it.s) return;
        return doMove(d.f.it.id, ns, ns + dur, `Le déplacement de « ${d.f.it.title.replace(/^\S+\s/, '')} »`);
      }
    }
    function onMove(e) {
      if (!D) return;
      if (!D.on) { if (Math.hypot(e.clientX - D.x0, e.clientY - D.y0) < 7) return; D.on = true; D.el.classList.add('aia-src');
        const r = D.el.getBoundingClientRect(), g = D.el.cloneNode(true); g.classList.add('aia-ghost'); g.style.cssText += `;width:${r.width}px;height:${r.height}px;left:${r.left}px;top:${r.top}px;position:fixed;margin:0`; document.body.appendChild(g); D.ghost = g; D.gx = r.left; D.gy = r.top; }
      e.preventDefault();
      D.ghost.style.left = (D.gx + e.clientX - D.x0) + 'px'; D.ghost.style.top = (D.gy + e.clientY - D.y0) + 'px';
      D.ghost.style.display = 'none'; const under = document.elementFromPoint(e.clientX, e.clientY); D.ghost.style.display = '';
      clean(); if (!under) return;
      const tEl = under.closest('.blk[data-aia-pop],.it[data-aia-it]'), col = under.closest('.col[data-k]');
      if (tEl && tEl !== D.el) { tEl.classList.add('aia-tgt'); return; }
      if (col && D.el.classList.contains('blk')) { col.classList.add('aia-tgtc');
        const rc = col.getBoundingClientRect(), z = rc.height / col.offsetHeight || 1, y = (e.clientY - rc.top) / z, lo = +col.dataset.lo, m = r5(lo + y / PPM - D.offMin);
        const line = document.createElement('i'); line.className = 'aia-dropl'; line.style.top = ((m - lo) * PPM) + 'px'; col.appendChild(line); }
    }
    const onUp = e => end(true, e), onCancel = e => end(false, e);
    document.addEventListener('pointerdown', e => {
      if (e.button > 0 || D) return;
      const blk = e.target.closest('.blk[data-aia-pop]'), tm = e.target.closest('.aia-ph .it .tm'); let el = blk, f;
      if (tm) { el = tm.closest('.it'); f = el && findItem(el.dataset.aiaIt, el.dataset.k); } else if (blk) f = itemOf(blk);
      if (!el || !movable(f)) return;
      const r = el.getBoundingClientRect(), z = el.offsetHeight ? r.height / el.offsetHeight : 1;
      D = { el, f, x0: e.clientX, y0: e.clientY, on: false, offMin: blk ? (e.clientY - r.top) / z / PPM : 0 };
      document.addEventListener('pointermove', onMove, true); document.addEventListener('pointerup', onUp, true); document.addEventListener('pointercancel', onCancel, true);
    }, true);
    document.addEventListener('click', e => { if (Date.now() < swallow) { e.stopPropagation(); e.preventDefault(); } }, true);
  })();

  /* ---------- boutons des notifications (« Fait » / « Pas fait ») : l'iPhone ouvre l'app avec #act=…&aid=…&ad=… ---------- */
  function handleAct() {
    const h = new URLSearchParams(location.hash.slice(1)), act = h.get('act'), id = h.get('aid'), k = h.get('ad');
    if (!act || !id) return;
    ['act', 'aid', 'ad'].forEach(x => h.delete(x)); try { history.replaceState(null, '', location.pathname + location.search + (h.toString() ? '#' + h.toString() : '')); } catch (e) { /* rien */ }
    const f = k && findItem(id, k), ag = AG();
    if (act === 'fait') {
      if (f && f.it.role === 'salle') state.status[k] = 'done'; else state.taskDone[id] = 'done';
      save(); done(); toast('✅ Fait : bien joué !');
    } else if (act === 'pasfait') {
      const now = new Date(), abs = A.dayNum(ymd(now)) * 1440 + now.getHours() * 60 + now.getMinutes();
      ag.postponed = ag.postponed || {}; ag.postponed[id] = Math.ceil((abs + 20) / 5) * 5;
      for (const [x, v] of Object.entries(ag.postponed)) if (v < abs - 1440) delete ag.postponed[x];
      cache.sig = ''; save(); done();
      const g = k && findItem(id, k), titre = (f && f.it.title) || '';
      toast(`❌ Pas fait : ${titre ? '« ' + splitEmoji(titre).title + ' » ' : ''}replanifié par l’agenda`);
    }
  }
  addEventListener('hashchange', handleAct); addEventListener('pageshow', handleAct);

  window.AIA = { open, state: aiaState, entryCard, ui: U };
  AG(); cache.sig = '';
  try { renderApp(); renderWidget(true); } catch (e) { console.warn(e); }
  seedBase(); setTimeout(handleAct, 600);
})();
