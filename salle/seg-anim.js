/* Sélecteurs « façon iPhone » de Koraki : verre sombre, curseur clair qui glisse avec un petit rebond.
   Appliqué à : Résumé/Recettes (Nutrition), Ingrédients/Préparation/Nutrition (fiche recette), modes du calendrier. */
(function () {
  'use strict';
  const SEL = '.nu .nseg, #nuR .ntabs, .aia-sw .seg';
  const css = new CSSStyleSheet();
  css.replaceSync(`
.kseg{--ka:var(--nu-acc,var(--aia-acc,#2FB45A));--km:var(--nu-mut,var(--aia-mut,#6E6E73));position:relative;display:inline-grid;grid-auto-flow:column;grid-auto-columns:1fr;align-items:stretch;padding:5px !important;border-radius:16px !important;overflow:visible !important;
  background:color-mix(in srgb,var(--ka) 13%,transparent) !important;border:1.5px solid color-mix(in srgb,var(--ka) 32%,transparent) !important;
  box-shadow:inset 0 2px 5px color-mix(in srgb,var(--ka) 14%,transparent) !important}
.kseg.kfull{display:grid;width:100%}
.kseg>button{position:relative;z-index:1;border:0 !important;background:none !important;box-shadow:none !important;color:var(--km) !important;
  font-family:inherit;font-size:17px;font-weight:800;line-height:1.2;padding:12px 30px !important;border-radius:12px !important;transition:color .25s;cursor:pointer;white-space:nowrap}
.kseg>button.on,.kseg>button.aon,.kseg>button.actif{color:#fff !important}
.kseg>.kcur{position:absolute;z-index:0;top:5px;bottom:5px;left:0;width:0;border-radius:12px;pointer-events:none;
  background:linear-gradient(180deg,color-mix(in srgb,var(--ka) 88%,#fff),var(--ka) 55%,color-mix(in srgb,var(--ka) 82%,#000));
  box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 4px 12px color-mix(in srgb,var(--ka) 45%,transparent);
  transition:transform .35s cubic-bezier(.3,1.3,.5,1),width .35s cubic-bezier(.3,1.3,.5,1)}
.kseg>.kcur.knoanim{transition:none}
@media(max-width:900px){.kseg>button{font-size:15px;padding:10px 0 !important}}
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
