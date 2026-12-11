/* =====================================================================
   AGENDA INTELLIGENT : moteur pur (aucun accès au DOM, aucun stockage)
   Navigateur : window.AgendaIA   ·   Node : require('./agenda-ia.js')
   Étapes : parseICS → expand (RRULE) → plan (réorganisation) → compare / exportICS
   Les temps sont des « minutes absolues » : (jour calendaire × 1440) + minutes depuis minuit.
   Les jours sont comptés en jours calendaires purs (pas de piège d'heure d'été).
   ===================================================================== */
(function (root) {
  'use strict';

  /* ---------- dates ---------- */
  const pad = n => String(n).padStart(2, '0');
  const dayNum = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
  const dayStr = n => { const d = new Date(n * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
  const dowOf = n => (new Date(n * 864e5).getUTCDay() + 6) % 7;          // 0 = lundi … 6 = dimanche
  const toMin = t => { const [h, m] = String(t).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const hm = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
  const dayOfAbs = a => Math.floor(a / 1440);
  const absOf = (day, hhmm) => dayNum(day) * 1440 + toMin(hhmm);
  const fmtDur = m => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? (r ? `${h} h ${pad(r)}` : `${h} h`) : `${r} min`; };

  /* ---------- fuseaux (Europe/Paris) ---------- */
  const dtfCache = {};
  function partsIn(ms, tz) {
    const f = dtfCache[tz] || (dtfCache[tz] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }));
    const o = {}; for (const p of f.formatToParts(new Date(ms))) o[p.type] = +p.value;
    return o;
  }
  const absFromParts = o => Math.round(Date.UTC(o.year, o.month - 1, o.day) / 864e5) * 1440 + o.hour * 60 + o.minute;
  const utcToParis = ms => absFromParts(partsIn(ms, 'Europe/Paris'));
  function zonedToParis(y, m, d, h, mi, tz) {
    const guess = Date.UTC(y, m - 1, d, h, mi);
    const off = ms => { const p = partsIn(ms, tz); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms; };
    let utc = guess - off(guess); utc = guess - off(utc);
    return utcToParis(utc);
  }

  /* ---------- lecture d'un fichier .ics ---------- */
  const unesc = v => String(v || '').replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
  function parseProp(line) {
    let i = -1, q = false;
    for (let k = 0; k < line.length; k++) { const c = line[k]; if (c === '"') q = !q; else if (c === ':' && !q) { i = k; break; } }
    if (i < 0) return null;
    const [name, ...ps] = line.slice(0, i).split(';'), params = {};
    ps.forEach(p => { const j = p.indexOf('='); if (j > 0) params[p.slice(0, j).toUpperCase()] = p.slice(j + 1).replace(/"/g, ''); });
    return { name: name.toUpperCase(), params, value: line.slice(i + 1) };
  }
  function parseDT(p) {
    const v = p.value.trim();
    let m = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
    if (m) return { abs: dayNum(`${m[1]}-${m[2]}-${m[3]}`) * 1440, allDay: true };
    m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(v);
    if (!m) return null;
    const [y, mo, d, h, mi] = [+m[1], +m[2], +m[3], +m[4], +m[5]];
    if (m[7]) return { abs: utcToParis(Date.UTC(y, mo - 1, d, h, mi)), allDay: false };
    const tz = p.params.TZID;
    if (tz && tz !== 'Europe/Paris') { try { return { abs: zonedToParis(y, mo, d, h, mi, tz), allDay: false }; } catch (e) { /* fuseau inconnu : on garde l'heure telle quelle */ } }
    return { abs: dayNum(`${m[1]}-${m[2]}-${m[3]}`) * 1440 + h * 60 + mi, allDay: false };
  }
  function parseDuration(v) {   // PT1H30M, P1D, -PT30M
    const m = /^(-)?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
    if (!m) return null;
    const t = (+m[2] || 0) * 10080 + (+m[3] || 0) * 1440 + (+m[4] || 0) * 60 + (+m[5] || 0);
    return m[1] ? -t : t;
  }
  function parseRRule(v) {
    const r = { freq: 'DAILY', interval: 1, byday: [], bymonthday: [], count: null, until: null };
    for (const part of v.split(';')) {
      const [k, val] = part.split('='); if (!val) continue;
      if (k === 'FREQ') r.freq = val;
      else if (k === 'INTERVAL') r.interval = Math.max(1, +val || 1);
      else if (k === 'COUNT') r.count = +val;
      else if (k === 'UNTIL') r.until = dayNum(`${val.slice(0, 4)}-${val.slice(4, 6)}-${val.slice(6, 8)}`);
      else if (k === 'BYMONTHDAY') r.bymonthday = val.split(',').map(Number);
      else if (k === 'BYDAY') r.byday = val.split(',').map(s => { const m = /^([+-]?\d+)?(MO|TU|WE|TH|FR|SA|SU)$/.exec(s.trim()); return m ? { n: m[1] ? +m[1] : 0, d: ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].indexOf(m[2]) } : null; }).filter(Boolean);
    }
    return r;
  }
  /** texte .ics → [{ uid, title, desc, s, e, allDay, rrule, exdays, alarm }] */
  function parseICS(text) {
    const lines = String(text).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    const events = []; let cur = null, inAlarm = false;
    for (const raw of lines) {
      const line = raw.trimEnd(); if (!line) continue;
      if (line === 'BEGIN:VEVENT') { cur = { alarms: [], exdays: [] }; continue; }
      if (line === 'END:VEVENT') {
        if (cur && cur.dtstart) {
          const e = cur.dtend ? cur.dtend.abs : cur.dur != null ? cur.dtstart.abs + cur.dur : cur.dtstart.abs + (cur.dtstart.allDay ? 1440 : 0);
          events.push({ uid: cur.uid || ('ev-' + events.length), title: cur.title || '(sans titre)', desc: cur.desc || '', s: cur.dtstart.abs, e: Math.max(e, cur.dtstart.abs),
            allDay: cur.dtstart.allDay, rrule: cur.rrule || null, exdays: cur.exdays, alarm: cur.alarms.length ? Math.max(...cur.alarms) : null });
        }
        cur = null; continue;
      }
      if (!cur) continue;
      if (line === 'BEGIN:VALARM') { inAlarm = true; continue; }
      if (line === 'END:VALARM') { inAlarm = false; continue; }
      const p = parseProp(line); if (!p) continue;
      if (inAlarm) { if (p.name === 'TRIGGER') { const d = parseDuration(p.value); if (d != null && d < 0) cur.alarms.push(-d); } continue; }
      switch (p.name) {
        case 'UID': cur.uid = p.value.trim(); break;
        case 'SUMMARY': cur.title = unesc(p.value); break;
        case 'DESCRIPTION': cur.desc = unesc(p.value); break;
        case 'DTSTART': cur.dtstart = parseDT(p); break;
        case 'DTEND': cur.dtend = parseDT(p); break;
        case 'DURATION': cur.dur = parseDuration(p.value); break;
        case 'RRULE': cur.rrule = parseRRule(p.value); break;
        case 'EXDATE': p.value.split(',').forEach(v => { const x = parseDT({ value: v, params: p.params }); if (x) cur.exdays.push(dayOfAbs(x.abs)); }); break;
        default:
      }
    }
    return events;
  }

  /* ---------- développement des récurrences (RRULE) ---------- */
  function ymdOf(n) { const d = new Date(n * 864e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() }; }
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  /** jours (nombres) de début d'occurrence entre fromDay et toDay (inclus) */
  function occurrenceDays(ev, fromDay, toDay) {
    const D0 = dayOfAbs(ev.s), out = [], r = ev.rrule;
    if (!r) { if (D0 >= fromDay && D0 <= toDay) out.push(D0); return out; }
    const ex = new Set(ev.exdays || []), mon = x => x - dowOf(x), startY = ymdOf(D0);
    const match = d => {
      switch (r.freq) {
        case 'DAILY': return (d - D0) % r.interval === 0;
        case 'WEEKLY': {
          if ((Math.floor((mon(d) - mon(D0)) / 7)) % r.interval !== 0) return false;
          return r.byday.length ? r.byday.some(b => b.d === dowOf(d)) : dowOf(d) === dowOf(D0);
        }
        case 'MONTHLY': {
          const c = ymdOf(d);
          if (((c.y * 12 + c.m) - (startY.y * 12 + startY.m)) % r.interval !== 0) return false;
          if (r.bymonthday.length) return r.bymonthday.some(x => x > 0 ? x === c.d : c.d === daysInMonth(c.y, c.m) + 1 + x);
          if (r.byday.length) return r.byday.some(b => {
            if (b.d !== dowOf(d)) return false;
            if (!b.n) return true;
            return b.n > 0 ? Math.floor((c.d - 1) / 7) + 1 === b.n : Math.floor((daysInMonth(c.y, c.m) - c.d) / 7) + 1 === -b.n;
          });
          return c.d === startY.d;
        }
        case 'YEARLY': { const c = ymdOf(d); return c.m === startY.m && c.d === startY.d; }
        default: return false;
      }
    };
    const begin = r.count ? D0 : Math.max(D0, fromDay);
    let n = 0;
    for (let d = begin, guard = 0; d <= toDay && guard < 6000; d++, guard++) {
      if (r.until != null && d > r.until) break;
      if (!match(d)) continue;
      n++; if (r.count && n > r.count) break;
      if (d >= fromDay && !ex.has(d)) out.push(d);
    }
    return out;
  }
  /** événements → occurrences datées { id, uid, title, desc, s, e, alarm } */
  function expand(events, fromDay, toDay) {
    const out = [];
    for (const ev of events) {
      if (ev.allDay) continue;
      const D0 = dayOfAbs(ev.s), tod = ev.s - D0 * 1440, dur = ev.e - ev.s;
      for (const d of occurrenceDays(ev, fromDay, toDay)) {
        const s = d * 1440 + tod;
        out.push({ id: `${ev.uid}@${dayStr(d)}`, uid: ev.uid, title: ev.title, desc: ev.desc, s, e: s + dur, alarm: ev.alarm });
      }
    }
    return out.sort((a, b) => a.s - b.s);
  }

  /* ---------- classes : catégorie + priorité de chaque tâche ---------- */
  /* prio : fixe (ne bouge jamais) · prioritaire (se décale, jamais supprimé) · flexible (décalable, raccourcissable, reportable) · reportable (jour suivant)
     grp : ordre à garder dans la journée — 1 salle → 2 douche + routine → 3 admin / candidatures */
  const CATS = { sport: 'Sport', boulot: 'Boulot', finance: 'Finance', live: 'Live', maison: 'Maison', routine: 'Routine / sommeil' };
  const CLASSES = [
    [/^shaker-matin/, { cat: 'routine', prio: 'prioritaire', role: 'lever' }],
    [/^shaker-soir/, { cat: 'routine', prio: 'prioritaire', role: 'shaker-soir' }],
    [/^salle-/, { cat: 'sport', prio: 'prioritaire', grp: 1, role: 'salle' }],
    [/^(routine|douche)/, { cat: 'routine', prio: 'prioritaire', grp: 2, role: 'routine' }],
    [/^mails/, { cat: 'boulot', prio: 'prioritaire', grp: 3, role: 'admin' }],
    [/^candidatures/, { cat: 'boulot', prio: 'prioritaire', grp: 3, role: 'candid' }],
    [/^finance/, { cat: 'finance', prio: 'flexible', minRatio: .5 }],
    [/^clips/, { cat: 'live', prio: 'flexible', minRatio: .5 }],
    [/^fruits/, { cat: 'maison', prio: 'flexible' }],
    [/^(prepa-live|live|vod)$/, { cat: 'live', prio: 'fixe' }],
    [/^lessive/, { cat: 'maison', prio: 'reportable', role: 'machine' }],
    [/^etendre/, { cat: 'maison', prio: 'reportable', role: 'etendre' }],
    [/^(menage|vaisselle|cuisine|courses)/, { cat: 'maison', prio: 'reportable' }],
  ];
  const baseKey = uid => String(uid).replace(/-v\d+@.*$/, '').replace(/@.*$/, '');
  function classify(o) {
    const k = baseKey(o.uid);
    for (const [re, c] of CLASSES) if (re.test(k)) return c;
    return { cat: 'maison', prio: 'flexible' };
  }

  /* ---------- réglages par défaut ---------- */
  const DEF = { wake: '09:00', bedMax: '00:45', sleepH: 8, trajet: 45, prep: 30, leverDur: 15, machineAfter: '22:00', choresUntil: '22:00', shiftMax: 180, deferMax: 3 };

  /* ---------- réorganisation ---------- */
  const d_of = dayNum;
  const pk = (a, b) => a < b ? a + '|' + b : b + '|' + a;
  const ceil5 = x => Math.ceil(x / 5) * 5;
  const blockEnd = c => c.bl != null ? c.s + c.bl : c.e;     // une machine ne bloque que son lancement
  const isOrig = c => c.o && c.s === c.o.s && c.e === c.o.e;

  function blocker(placed, s, e, it, tol) {
    for (const c of placed) {
      if (blockEnd(c) <= s || c.s >= e) continue;
      if (it && it.o && s === it.o.s && isOrig(c) && tol.has(pk(it.id, c.id))) continue;   // chevauchement déjà présent dans ta routine de base
      return c;
    }
    return null;
  }
  function findSlot(placed, it, dur, from, limit, tol) {
    let t = ceil5(from), first = null, guard = 0;
    while (t + dur <= limit && guard++ < 3000) {
      const c = blocker(placed, t, t + dur, it, tol);
      if (!c) return { s: t, first };
      if (!first) first = c;
      t = Math.max(t + 5, ceil5(blockEnd(c)));
    }
    return null;
  }

  /**
   * inp = { from:'AAAA-MM-JJ', to, base:[occurrences], fixed:[{id,title,cat,s,e,kind}], voyages:[{from,to,title}], settings }
   * → { days:{ 'AAAA-MM-JJ': { items, spill, lever, sleep, warnings, voyage, deferredAway } }, changes, dropped, warnings }
   */
  function plan(inp) {
    const S = Object.assign({}, DEF, inp.settings || {});
    const WAKE = toMin(S.wake), BED = toMin(S.bedMax) % 1440, TR = +S.trajet, PREP = +S.prep, SL = Math.round(+S.sleepH * 60), LD = +S.leverDur;
    const d0 = dayNum(inp.from), d1 = dayNum(inp.to);
    const voy = (inp.voyages || []).map(v => ({ a: dayNum(v.from), b: dayNum(v.to), title: v.title || 'Voyage' }));
    const inVoy = d => voy.find(v => d >= v.a && d <= v.b) || null;
    const occ = (inp.base || []).map(o => Object.assign({}, o, { cls: classify(o) }));
    const byDay = new Map();
    for (const o of occ) { const d = dayOfAbs(o.s); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(o); }
    // chevauchements déjà présents dans la routine de base : tolérés tant que rien ne bouge
    const tol = new Set();
    for (const l of byDay.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (l[i].s < l[j].e && l[j].s < l[i].e) tol.add(pk(l[i].id, l[j].id));
    // lessives par jour de base (pour étendre « le lendemain »)
    const machineIdsByBaseDay = new Map();
    for (const o of occ) if (o.cls.role === 'machine') { const d = dayOfAbs(o.s); (machineIdsByBaseDay.get(d) || machineIdsByBaseDay.set(d, []).get(d)).push(o.id); }
    const fixedAll = (inp.fixed || []).map(f => Object.assign({ cat: 'maison', kind: 'imprevu' }, f, { prio: 'fixe', fixed: true, o: null }));

    const out = { days: {}, changes: [], dropped: [], warnings: [], settings: S };
    const ran = {};            // id de lessive → jour où elle a tourné
    let carry = [], prevBed = d0 * 1440 + BED, prevItems = [];

    const mk = (o, extra) => {
      const role = o.cls.role, dur = o.e - o.s;
      return Object.assign({ id: o.id, uid: o.uid, title: o.title, desc: o.desc, cat: o.cls.cat, prio: o.cls.prio, grp: o.cls.grp || 0, role: role || null,
        alarm: o.alarm, s: o.s, e: o.e, dur, minRatio: o.cls.minRatio || 1, o: { s: o.s, e: o.e, day: dayOfAbs(o.s) }, bl: role === 'machine' ? Math.min(15, dur) : null, kind: 'routine' }, extra || {});
    };

    for (let d = d0; d <= d1; d++) {
      const D = d * 1440, V = inVoy(d), key = dayStr(d);
      const res = { items: [], spill: [], lever: null, sleep: null, warnings: [], voyage: V ? V.title : null, deferredAway: [] };
      out.days[key] = res;
      const placed = [];
      const put = (it, s, e, why) => { it.s = s; it.e = e; it.why = it.deferFrom ? ('Reporté de la veille' + (why && why !== 'Reporté de la veille' ? ' · ' + why : '')) : (why || null); placed.push(it); res.items.push(it); return it; };

      // 1. fixes qui touchent ce jour + débordements de la veille
      for (const f of fixedAll) {
        if (f.e <= D || f.s >= D + 1440) continue;
        if (f.s >= D) { const it = Object.assign({}, f); placed.push(it); res.items.push(it); }
        else { const it = Object.assign({}, f, { cont: true }); placed.push(it); res.spill.push(it); }
      }
      for (const p of prevItems) if (p.e > D && !p.fixed) { const it = Object.assign({}, p, { cont: true }); placed.push(it); res.spill.push(it); }

      if (V) {   // voyage : toute la routine est en pause
        prevItems = res.items; prevBed = D + 1440 + BED; carry = []; continue;
      }

      // 2. routine de base du jour : les fixes (live) ne bougent pas
      const todays = byDay.get(d) || [];
      for (const o of todays) if (o.cls.prio === 'fixe') { const it = mk(o, { fixed: true }); placed.push(it); res.items.push(it); }

      // 3. cours → trajets
      const cours = fixedAll.filter(f => f.kind === 'cours' && f.s >= D && f.s < D + 1440).sort((a, b) => a.s - b.s);
      if (cours.length && TR > 0) {
        const trips = [];
        let a = cours[0];
        for (let i = 1; i < cours.length; i++) {
          if (cours[i].s - cours[i - 1].e >= 180) { trips.push([a, cours[i - 1]]); a = cours[i]; }
        }
        trips.push([a, cours[cours.length - 1]]);
        trips.forEach(([first, last], k) => {
          const before = { id: `trajet-av-${k}@${key}`, title: '🚌 Trajet', cat: 'boulot', kind: 'trajet', prio: 'fixe', fixed: true, s: first.s - TR, e: first.s, o: null };
          const after = { id: `trajet-ap-${k}@${key}`, title: '🚌 Trajet retour', cat: 'boulot', kind: 'trajet', prio: 'fixe', fixed: true, s: last.e, e: last.e + TR, o: null };
          for (const t of [before, after]) { placed.push(t); res.items.push(t); }
        });
      }

      // 4. lever et sommeil
      const lv = todays.find(o => o.cls.role === 'lever');
      const leverBase = lv ? lv.s : D + 10 * 60;
      let wakeT = Math.max(D + WAKE, prevBed + SL), leverS = Math.max(leverBase, wakeT), leverWhy = null;
      const first = cours[0];
      if (first && first.s - TR - PREP < leverBase) {            // cours tôt : on avance le réveil
        wakeT = first.s - TR - PREP; leverS = wakeT;
        leverWhy = `Cours à ${hm(first.s)} : trajet ${TR} min, réveil avancé`;
      } else if (leverS > leverBase) leverWhy = `Coucher tardif la veille : lever décalé pour garder ${fmtDur(SL)} de sommeil`;
      const hours = (wakeT - prevBed) / 60;
      res.sleep = { bed: prevBed, wake: wakeT, hours };
      if (hours < SL / 60 - 0.01) res.warnings.push({ type: 'sommeil', text: `Sommeil court : ${fmtDur(hours * 60)} (objectif ${fmtDur(SL)}), coucher à ${hm(prevBed)}, réveil à ${hm(wakeT)}` });
      let dayStart = D + WAKE;
      if (lv) {
        const it = mk(lv); put(it, leverS, leverS + LD, leverWhy);
        // si un fixe occupe déjà ce créneau (rare), on décale le lever juste après
        dayStart = it.e; res.lever = it;
      } else dayStart = leverS;

      const limMov = (d + 1) * 1440 + BED - 15;                  // plus tard que ça : c'est l'heure de dormir
      const chainMin = it => { let m = 0; if (it.grp) for (const c of res.items) if (c.grp && c.grp < it.grp && !c.fixed) m = Math.max(m, c.e); return m; };
      const why = (it, r, from, src) => {
        if (r.s === it.o.s) return null;
        if (r.first) return `Chevauchait « ${r.first.title.replace(/^\S+\s/, '')} »`;
        return src || null;
      };

      // 5. prioritaires (salle → routine → admin/candidatures), jamais supprimés
      const pri = todays.filter(o => o.cls.prio === 'prioritaire' && o.cls.role !== 'lever').sort((a, b) => a.s - b.s);
      for (const o of pri) {
        const it = mk(o), cm = chainMin(it);
        let from = Math.max(it.o.s, dayStart, cm), src = from > it.o.s ? (cm >= dayStart && cm > it.o.s ? 'Après la séance / l’étape précédente (décalée)' : 'Lever décalé') : null;
        let r = findSlot(placed, it, it.dur, from, limMov, tol);
        if (!r && from > Math.max(dayStart, cm)) { from = Math.max(dayStart, cm); r = findSlot(placed, it, it.dur, from, limMov, tol); }
        if (r) put(it, r.s, r.s + it.dur, why(it, r, from, src));
        else { put(it, it.o.s, it.o.e, 'Plus de place : conflit à régler'); res.warnings.push({ type: 'conflit', text: `Plus de place pour « ${it.title} » : à régler à la main` }); }
      }

      // 6. flexibles puis reportables (leurs propres occurrences d'abord, puis celles reportées de la veille)
      const own = prio => todays.filter(o => o.cls.prio === prio).sort((a, b) => a.s - b.s).map(o => mk(o));
      const carried = prio => carry.filter(c => c.prio === prio);
      const nextCarry = [];
      const defer = (it, reason) => {
        it.deferCount = (it.deferCount || 0) + 1; it.deferReason = reason; it.deferFrom = it.deferFrom || key;
        if (it.deferCount > S.deferMax) { out.dropped.push({ id: it.id, title: it.title, cat: it.cat, day: it.o.day, reason: reason + ' (non rattrapé)' }); res.warnings.push({ type: 'abandon', text: `« ${it.title} » abandonné : ${reason}` }); return; }
        nextCarry.push(it); res.deferredAway.push({ id: it.id, title: it.title, reason });
      };
      const todOf = it => it.o.s - it.o.day * 1440;
      const waiting = it => {   // un étendage attend que la lessive de la veille ait tourné
        if (it.role !== 'etendre') return false;
        const ids = machineIdsByBaseDay.get(it.o.day - 1); if (!ids || !ids.length) return false;
        return !ids.every(id => ran[id] != null && ran[id] < d);
      };

      for (const it of [...own('flexible'), ...carried('flexible')]) {
        const isCar = !!it.deferFrom, from0 = Math.max(dayStart, isCar ? D + todOf(it) : it.o.s), minDur = it.minRatio < 1 ? Math.max(30, Math.ceil(it.dur * it.minRatio / 15) * 15) : it.dur;
        let r = findSlot(placed, it, it.dur, from0, limMov, tol);
        if (r && r.s - from0 <= S.shiftMax) { put(it, r.s, r.s + it.dur, why(it, r, from0) || (isCar ? 'Reporté de la veille' : null)); continue; }
        let done = false;
        for (let dd = it.dur - 15; dd >= minDur && !done; dd -= 15) {
          const r2 = findSlot(placed, it, dd, from0, limMov, tol);
          if (r2 && r2.s - from0 <= S.shiftMax) { put(it, r2.s, r2.s + dd, `Raccourci de ${fmtDur(it.dur)} à ${fmtDur(dd)} faute de place`); done = true; }
        }
        if (done) continue;
        const r3 = findSlot(placed, it, it.dur, dayStart, limMov, tol);
        if (r3 && r3.s < from0) { put(it, r3.s, r3.s + it.dur, 'Avancé : le créneau habituel était pris'); continue; }
        defer(it, 'Plus de place aujourd’hui, reporté au lendemain');
      }

      const choresLimit = D + toMin(S.choresUntil), machineMin = D + toMin(S.machineAfter);
      let machineTonight = placed.some(c => c.role === 'machine' && !c.cont);
      for (const it of [...own('reportable'), ...carried('reportable')]) {
        const isCar = !!it.deferFrom, from0 = Math.max(dayStart, isCar ? D + todOf(it) : it.o.s);
        if (it.role === 'etendre' && waiting(it)) { defer(it, 'La lessive n’a pas encore tourné : étendage le lendemain de la machine'); continue; }
        if (it.role === 'machine') {
          if (machineTonight) { defer(it, 'Jamais deux machines le même soir'); continue; }
          const r = findSlot(placed, it, it.bl, Math.max(from0, machineMin), limMov, tol);
          if (!r) { defer(it, 'Plus de place ce soir, reporté'); continue; }
          put(it, r.s, r.s + it.dur, r.s !== it.o.s ? (r.first ? `Chevauchait « ${r.first.title.replace(/^\S+\s/, '')} »` : 'Lessive toujours après 22 h') : (isCar ? 'Reporté de la veille' : null));
          machineTonight = true; ran[it.id] = d; continue;
        }
        const r = findSlot(placed, it, it.dur, from0, Math.min(limMov, choresLimit), tol);
        if (r) put(it, r.s, r.s + it.dur, why(it, r, from0) || (isCar ? 'Reporté de la veille' : null));
        else defer(it, 'Plus de place aujourd’hui, reporté au lendemain');
      }

      // 7. conflits entre éléments fixes
      const fx = res.items.filter(c => c.fixed && c.kind !== 'trajet');
      for (let i = 0; i < fx.length; i++) for (let j = i + 1; j < fx.length; j++)
        if (fx[i].s < fx[j].e && fx[j].s < fx[i].e) res.warnings.push({ type: 'fixes', text: `« ${fx[i].title} » et « ${fx[j].title} » se chevauchent` });

      // 8. coucher
      res.items.sort((a, b) => a.s - b.s || a.e - b.e);
      const lastEnd = res.items.reduce((m, c) => Math.max(m, blockEnd(c)), 0);
      prevBed = Math.max((d + 1) * 1440 + BED, lastEnd + 15);
      prevItems = res.items; carry = nextCarry;
      if (prevBed > (d + 1) * 1440 + BED) res.warnings.push({ type: 'coucher', text: `Coucher à ${hm(prevBed)} (après ${hm((d + 1) * 1440 + BED)})` });
    }
    // ce qui est encore reporté après le dernier jour
    for (const it of carry) out.dropped.push({ id: it.id, title: it.title, cat: it.cat, day: it.o.day, reason: 'Reporté au-delà de la période calculée', beyond: true });

    // changements par rapport à la routine de base
    for (const [key, res] of Object.entries(out.days)) {
      for (const it of res.items) {
        if (!it.o || it.fixed) continue;
        const sameDay = d_of(key) === it.o.day;
        let kind = null;
        if (!sameDay) kind = 'deferred';
        else if ((it.e - it.s) < (it.o.e - it.o.s) && it.role !== 'machine') kind = 'shortened';
        else if (it.s !== it.o.s) kind = 'moved';
        if (kind) it.change = kind;
        if (kind) out.changes.push({ id: it.id, title: it.title, cat: it.cat, kind, day: key, from: { s: it.o.s, e: it.o.e }, to: { s: it.s, e: it.e }, reason: it.why || it.deferReason || '', needsValidation: kind !== 'moved' });
      }
    }
    for (const x of out.dropped) out.changes.push({ id: x.id, title: x.title, cat: x.cat, kind: 'dropped', day: dayStr(x.day), from: null, to: null, reason: x.reason, needsValidation: true });
    out.changes.sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : ((a.to || a.from || { s: 0 }).s - (b.to || b.from || { s: 0 }).s));
    return out;
  }

  /** compare deux plans (avant / après une modification) : ce qui bouge pour les éléments qui existaient déjà */
  function compare(a, b) {
    const idx = p => { const m = new Map(); for (const [day, r] of Object.entries(p.days)) for (const it of r.items) if (it.o || it.kind === 'imprevu' || it.kind === 'cours') m.set(it.id, { it, day }); return m; };
    const A = idx(a), B = idx(b), out = [];
    for (const [id, x] of A) {
      if (x.it.fixed) continue;
      const y = B.get(id);
      if (!y) {
        const rb = b.days[x.day];
        if (!rb || rb.voyage) { out.push({ id, title: x.it.title, cat: x.it.cat, kind: 'paused', day: x.day, from: { s: x.it.s, e: x.it.e }, to: null, reason: 'Routine en pause (voyage)', needsValidation: false }); continue; }
        const dr = b.dropped.find(z => z.id === id);
        out.push({ id, title: x.it.title, cat: x.it.cat, kind: 'dropped', day: x.day, from: { s: x.it.s, e: x.it.e }, to: null, reason: dr ? dr.reason : 'Supprimé', needsValidation: true });
        continue;
      }
      const sameDay = x.day === y.day;
      let kind = null;
      if (!sameDay) kind = 'deferred';
      else if ((y.it.e - y.it.s) < (x.it.e - x.it.s) && y.it.role !== 'machine') kind = 'shortened';
      else if (y.it.s !== x.it.s) kind = 'moved';
      if (kind) out.push({ id, title: y.it.title, cat: y.it.cat, kind, day: y.day, from: { s: x.it.s, e: x.it.e }, to: { s: y.it.s, e: y.it.e }, reason: y.it.why || y.it.deferReason || '', needsValidation: kind !== 'moved' });
    }
    return out.sort((p, q) => (p.from || p.to).s - (q.from || q.to).s);
  }

  /* ---------- export .ics ---------- */
  const escT = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const icsDT = a => { const d = dayStr(dayOfAbs(a)).replace(/-/g, ''), m = ((a % 1440) + 1440) % 1440; return `${d}T${pad(Math.floor(m / 60))}${pad(m % 60)}00`; };
  const fold = l => { if (l.length <= 74) return l; const o = []; let i = 0; while (i < l.length) { o.push((i ? ' ' : '') + l.slice(i, i + (i ? 73 : 74))); i += i ? 73 : 74; } return o.join('\r\n'); };
  function exportICS(p, opt) {
    opt = opt || {};
    const from = opt.from ? dayNum(opt.from) : -1e9, to = opt.to ? dayNum(opt.to) : 1e9, stamp = (opt.now || new Date().toISOString()).replace(/[-:]/g, '').replace(/\.\d+/, '').slice(0, 15) + 'Z';
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Winter Arc//Agenda intelligent//FR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:' + escT(opt.name || 'Routine Marc (réorganisée)'), 'X-WR-TIMEZONE:Europe/Paris'];
    for (const [key, r] of Object.entries(p.days)) {
      const d = dayNum(key); if (d < from || d > to) continue;
      for (const it of r.items) {
        const desc = [it.desc, it.change ? `Déplacé automatiquement${it.o ? ` (prévu à ${hm(it.o.s)})` : ''} : ${it.why || it.deferReason || ''}` : ''].filter(Boolean).join('\n');
        L.push('BEGIN:VEVENT', `UID:${String(it.id).replace(/[^\w@.-]/g, '_')}-wa`, `DTSTAMP:${stamp}`, `DTSTART;TZID=Europe/Paris:${icsDT(it.s)}`, `DTEND;TZID=Europe/Paris:${icsDT(it.e)}`, fold('SUMMARY:' + escT(it.title)));
        if (desc) L.push(fold('DESCRIPTION:' + escT(desc)));
        if (it.alarm) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + escT(it.title), `TRIGGER:-PT${it.alarm}M`, 'END:VALARM');
        L.push('END:VEVENT');
      }
    }
    L.push('END:VCALENDAR');
    return L.join('\r\n') + '\r\n';
  }

  const api = { pad, dayNum, dayStr, dowOf, toMin, hm, dayOfAbs, absOf, fmtDur, parseICS, expand, occurrenceDays, classify, baseKey, plan, compare, exportICS, CATS, CLASSES, DEF, utcToParis };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AgendaIA = api;
})(typeof window !== 'undefined' ? window : globalThis);
