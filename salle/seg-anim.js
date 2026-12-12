/* Sélecteurs « façon iPhone » de Koraki : verre sombre, curseur clair qui glisse avec un petit rebond.
   Appliqué à : Résumé/Recettes (Nutrition), Ingrédients/Préparation/Nutrition (fiche recette), modes du calendrier. */
(function () {
  'use strict';
  const SEL = '.nu .nseg, #nuR .ntabs, .aia-sw .seg';
  const css = new CSSStyleSheet();
  css.replaceSync(`
.kseg{position:relative;display:inline-grid;grid-auto-flow:column;grid-auto-columns:1fr;align-items:stretch;padding:4px !important;border-radius:14px !important;overflow:visible !important;
  background:rgba(40,36,70,.88) !important;border:1px solid rgba(255,255,255,.16) !important;
  box-shadow:inset 0 2px 6px rgba(0,0,0,.35),0 10px 26px rgba(10,5,40,.28) !important;-webkit-backdrop-filter:blur(24px) saturate(170%);backdrop-filter:blur(24px) saturate(170%)}
.kseg.kfull{display:grid;width:100%}
.kseg>button{position:relative;z-index:1;border:0 !important;background:none !important;box-shadow:none !important;color:rgba(240,240,250,.80) !important;
  font-family:inherit;font-size:14px;font-weight:700;padding:9px 18px !important;border-radius:10px !important;transition:color .25s;cursor:pointer;white-space:nowrap}
.kseg>button.on,.kseg>button.aon,.kseg>button.actif{color:#fff !important}
.kseg>.kcur{position:absolute;z-index:0;top:4px;bottom:4px;left:0;width:0;border-radius:10px;pointer-events:none;
  background:linear-gradient(180deg,rgba(255,255,255,.28),rgba(255,255,255,.12));
  box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 3px 10px rgba(10,5,40,.4);
  transition:transform .35s cubic-bezier(.3,1.3,.5,1),width .35s cubic-bezier(.3,1.3,.5,1)}
.kseg>.kcur.knoanim{transition:none}
`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, css];

  const memo = new Map();   // dernière position d'un sélecteur (clé = textes des boutons) : le curseur part de là et glisse
  const isOn = b => b.classList.contains('on') || b.classList.contains('aon') || b.classList.contains('actif');
  const place = (el, animate) => {
    const cur = el.querySelector(':scope>.kcur'), btns = [...el.querySelectorAll(':scope>button')], act = btns.find(isOn);
    if (!cur || !act || !act.offsetWidth) return false;
    const key = btns.map(b => b.textContent.trim()).join('|'), x = act.offsetLeft, w = act.offsetWidth, prev = memo.get(key);
    if (animate && prev && (prev.x !== x || prev.w !== w)) {
      cur.classList.add('knoanim'); cur.style.width = prev.w + 'px'; cur.style.transform = `translateX(${prev.x}px)`; void cur.offsetWidth;   // départ à l'ancienne place
      cur.classList.remove('knoanim');
    } else if (!animate || !prev) { cur.classList.add('knoanim'); }
    requestAnimationFrame(() => { cur.style.width = w + 'px'; cur.style.transform = `translateX(${x}px)`; if (!prev || !animate) requestAnimationFrame(() => cur.classList.remove('knoanim')); });
    memo.set(key, { x, w });
    return true;
  };
  const upgrade = el => {
    if (!el.classList.contains('kseg')) {
      el.classList.add('kseg'); if (getComputedStyle(el).display === 'flex' || el.style.width === '100%') el.classList.add('kfull');
      const c = document.createElement('span'); c.className = 'kcur knoanim'; el.prepend(c);
    }
    if (el.dataset.kdone !== '1' && place(el, true)) el.dataset.kdone = '1';
  };
  let pending = false;
  const scan = () => { pending = false; document.querySelectorAll(SEL).forEach(upgrade); };
  new MutationObserver(() => { if (!pending) { pending = true; requestAnimationFrame(scan); } }).observe(document.body, { childList: true, subtree: true });
  addEventListener('resize', () => document.querySelectorAll('.kseg').forEach(el => { const c = el.querySelector(':scope>.kcur'); if (c) c.classList.add('knoanim'); place(el, false); }));
  scan();
})();
