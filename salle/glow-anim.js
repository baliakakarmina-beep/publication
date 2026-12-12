/* Halo de couleur derrière la souris : sur tout ce qui n'est pas une « boîte » (boutons, pastilles, onglets, lignes cliquables).
   Les boîtes/cartes, elles, se soulèvent (voir cardHover dans index.html). */
(function () {
  'use strict';
  try { if (localStorage.getItem('wa-fx') === 'off') return; } catch (e) { /* rien */ }
  if (matchMedia('(hover: none)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const SEL = '#view button, #view .navi, #view .chip, #view .pill, #view .nchip, #nuR button, .modal button, .modal-wrap button, #tabbar button, .shside .navi';
  const SKIP = '.cb, .ck, .check, .themebtn, .kseg > button, .nseg button, .ntabs button, .nmopen, .bx, .del, .ripple, [data-nu-btab], .nstep2 button';
  const css = new CSSStyleSheet();
  css.replaceSync(`
.kglow::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;transition:opacity .25s;z-index:0;
  background:radial-gradient(120px circle at var(--gx,50%) var(--gy,50%),color-mix(in srgb,var(--c1,var(--nu-acc,#F2564A)) 34%,transparent),transparent 70%)}
.kglow.kon::before{opacity:1}
`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, css];
  let cur = null;
  const off = () => { if (cur) { cur.classList.remove('kon'); cur = null; } };
  document.addEventListener('pointermove', e => {
    const el = e.target.closest && e.target.closest(SEL);
    if (!el || el.matches(SKIP) || el.disabled) return off();
    if (el !== cur) {
      off(); cur = el;
      if (!el.classList.contains('kglow')) { if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.classList.add('kglow'); }
      el.classList.add('kon');
    }
    const r = el.getBoundingClientRect(), z = r.width / (el.offsetWidth || r.width) || 1;
    el.style.setProperty('--gx', ((e.clientX - r.left) / z) + 'px'); el.style.setProperty('--gy', ((e.clientY - r.top) / z) + 'px');
  }, { passive: true });
  document.addEventListener('pointerleave', off);
  document.addEventListener('pointerdown', () => setTimeout(off, 300), true);
})();
