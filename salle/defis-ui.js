/* Idées de défi live : une vraie fenêtre (au lieu de la boîte du navigateur) : ajouter plusieurs défis, idées toutes prêtes, supprimer, tirage au sort. */
(function () {
  'use strict';
  if (typeof state === 'undefined' || typeof openModal !== 'function') return;
  const SUGG = ['No heal', 'No backhand', '10 pompes par sub', 'Mort = 20 squats', 'Sans minimap', 'Un seul essai', 'Le chat choisit l’arme', 'Pistolet uniquement', 'Sans viser', 'Défi du chat (vote)', 'Speedrun', 'Zéro dégât'];
  const css = new CSSStyleSheet();
  css.replaceSync(`
.dfm{color:inherit;font-family:inherit}
.dfm h2{margin:0 0 4px;font-size:22px}
.dfm .dsub{margin:0 0 12px;color:#6E6E73;font-size:14px}body.dark .dfm .dsub{color:#A0A3AD}
.dfm .drow{display:flex;gap:8px;margin-bottom:10px}
.dfm input{flex:1;min-width:0;border:1.5px solid #D9D3EE;border-radius:12px;padding:12px 14px;font:600 16px inherit;font-family:inherit;background:transparent;color:inherit;outline:0}
.dfm input:focus{border-color:#8E44D8}body.dark .dfm input{border-color:#3b3550}
.dfm button{font-family:inherit;cursor:pointer}
.dfm .dadd{border:0;border-radius:12px;background:linear-gradient(180deg,#A862E8,#8E44D8);color:#fff;font-weight:700;font-size:16px;padding:0 18px}
.dfm h4{margin:14px 0 6px;font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#6E6E73}body.dark .dfm h4{color:#A0A3AD}
.dfm .dchips{display:flex;flex-wrap:wrap;gap:6px}
.dfm .dchip{border:1.5px dashed #C9B8EC;border-radius:999px;background:transparent;color:inherit;font-weight:600;font-size:14px;padding:6px 12px}
.dfm .dchip:hover{background:rgba(142,68,216,.12)}
.dfm .dlist{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;max-height:240px;overflow:auto;padding:4px}
.dfm .dn{position:relative;border-radius:6px;padding:12px 28px 12px 12px;min-height:62px;font:600 16px/1.2 "Segoe Print","Bradley Hand","Comic Sans MS",cursive;color:#222;box-shadow:0 5px 10px rgba(0,0,0,.2);transform:rotate(var(--r,-1deg))}
.dfm .dn button{position:absolute;right:4px;top:4px;border:0;background:rgba(0,0,0,.12);color:#222;border-radius:50%;width:22px;height:22px;font-size:13px;line-height:1}
.dfm .dn[data-c="0"]{background:#F7A8D0}.dfm .dn[data-c="1"]{background:#F2E27A}.dfm .dn[data-c="2"]{background:#8FD0EA}.dfm .dn[data-c="3"]{background:#A8E3A0}.dfm .dn[data-c="4"]{background:#F6B98A}.dfm .dn[data-c="5"]{background:#C9B5F0}
.dfm .dnone{color:#6E6E73;padding:10px 2px}
.dfm .dact{display:flex;gap:8px;margin-top:14px}
.dfm .dact button{flex:1;border:0;border-radius:12px;padding:12px;font-weight:700;font-size:15px;background:#EFEAF8;color:#5B2E91}body.dark .dfm .dact button{background:#2d2840;color:#d9c6f5}
.dfm .dpick{margin-top:10px;padding:14px;border-radius:14px;background:rgba(142,68,216,.14);text-align:center;font-weight:800;font-size:20px}
`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, css];
    const esc2 = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let pick = '';
  const D = () => (state.defis = state.defis || []);
  function add(t) { t = String(t || '').trim().slice(0, 40); if (!t) return false; if (D().some(x => x.toLowerCase() === t.toLowerCase())) { try { toast('Déjà dans ta liste 😉'); } catch (e) { /* rien */ } return false; } D().push(t); save(); try { renderApp(); } catch (e) { /* rien */ } return true; }
  function fill() {
    const root = document.getElementById('dfm'); if (!root) return;
    const keep = root.querySelector('input'), val = keep ? keep.value : '', list = D(), sug = SUGG.filter(s => !list.some(x => x.toLowerCase() === s.toLowerCase()));
    root.innerHTML = `<h2>⚡ Idées de défi live</h2><p class="dsub">Note tes défis, ils s’affichent en post-it. ${list.length} idée${list.length > 1 ? 's' : ''} pour l’instant.</p>
      <form class="drow" data-dfm-form><input name="t" placeholder="Ex. No heal" maxlength="40" autocomplete="off" value="${esc2(val)}"><button class="dadd" type="submit">Ajouter</button></form>
      ${sug.length ? `<h4>Idées toutes prêtes</h4><div class="dchips">${sug.slice(0, 8).map(s => `<button type="button" class="dchip" data-dfm-sug="${esc2(s)}">＋ ${esc2(s)}</button>`).join('')}</div>` : ''}
      <h4>Mes défis</h4>${list.length ? `<div class="dlist">${list.map((t, i) => `<div class="dn" style="--r:${(i % 3) - 1}deg" data-c="${i % 6}">${esc2(t)}<button type="button" data-dfm-del="${i}" aria-label="Supprimer">✕</button></div>`).join('')}</div>` : '<p class="dnone">Aucun défi pour l’instant.</p>'}
      ${pick ? `<div class="dpick">🎲 ${esc2(pick)}</div>` : ''}
      <div class="dact"><button type="button" data-dfm-rand ${list.length ? '' : 'disabled'}>🎲 Tirer au sort</button><button type="button" class="mclose">Fermer</button></div>`;
    const inp = root.querySelector('input'); if (inp && document.activeElement !== inp) inp.focus();
  }
  function open() { pick = ''; queueModal(() => { openModal('<div class="dfm" id="dfm"></div>'); fill(); setTimeout(() => { const i = document.querySelector('#dfm input'); i && i.focus(); }, 80); }); }
  document.addEventListener('click', e => {
    if (e.target.closest('[data-action="add-defi"]')) { e.stopPropagation(); e.preventDefault(); return open(); }
    const t = e.target, q = s => t.closest && t.closest(s); let el;
    if (!q('#dfm')) return;
    if ((el = q('[data-dfm-sug]'))) { add(el.dataset.dfmSug); return fill(); }
    if ((el = q('[data-dfm-del]'))) { D().splice(+el.dataset.dfmDel, 1); pick = ''; save(); try { renderApp(); } catch (x) { /* rien */ } return fill(); }
    if (q('[data-dfm-rand]')) { const l = D(); if (l.length) { pick = l[Math.floor(Math.random() * l.length)]; fill(); } }
  }, true);
  document.addEventListener('submit', e => {
    const f = e.target.closest && e.target.closest('[data-dfm-form]'); if (!f) return; e.preventDefault(); e.stopPropagation();
    const inp = f.querySelector('input'); if (add(inp.value)) { inp.value = ''; pick = ''; } fill();
  }, true);
})();
