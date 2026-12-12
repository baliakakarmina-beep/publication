/* Nutrition : deux onglets, « Résumé » (calories du jour, plan, écarts, eau) et « Recettes » (riz + poulet d'abord).
   Chargé après index.html. Les données du journal vivent dans state.journal (synchronisées avec le reste). */
(function () {
  'use strict';
  if (typeof state === 'undefined' || typeof nutritionPlan !== 'function') return;
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* rien */ } };
  let tab = lsGet('nu-tab') === 'recettes' ? 'recettes' : 'resume';
  const RF = { cat: 'all', kcal: '', fav: false };
  let sel = lsGet('nu-sel') || 'bowl';   // recette affichée en haut de l'onglet Recettes
  const today = () => ymd(new Date());
  const J = () => (state.journal = state.journal || {});
  const FAV = () => (state.favs = state.favs || {});
  const MEALS = [['pdj', 'Petit déjeuner', '☕', .25], ['dej', 'Déjeuner', '🍝', .37], ['din', 'Dîner', '🥗', .28], ['enc', 'En-cas', '🍎', .10]];

  /* ---------- aliments courants (par portion) ---------- */
  const FOODS = [
    ['Riz basmati cuit', '150 g', 195, 4, 42, .5], ['Poulet grillé', '120 g', 198, 37, 0, 4], ['Blanc de poulet cru', '150 g', 165, 35, 0, 2], ['Œuf', '1 entier', 78, 6.5, .5, 5.3],
    ['Shaker protéiné', '1 dose (30 g) + eau', 120, 24, 3, 1.5], ['Shaker avec lait', '1 dose + 250 ml', 240, 32, 15, 5], ['Yaourt grec 0 %', '150 g', 90, 15, 6, .5], ['Skyr nature', '150 g', 95, 16, 6, .3],
    ['Fromage blanc 0 %', '150 g', 80, 12, 6, .3], ['Flocons d’avoine', '50 g', 185, 6.5, 30, 3.5], ['Banane', '1 moyenne', 105, 1.3, 27, .4], ['Pomme', '1 fruit', 95, .5, 25, .3],
    ['Pain complet', '2 tranches', 160, 6, 29, 2], ['Beurre de cacahuète', '15 g', 90, 3.5, 2.5, 7.5], ['Amandes', '20 g', 120, 4, 4, 10], ['Thon au naturel', '1 boîte (110 g)', 120, 26, 0, 1],
    ['Pâtes cuites', '200 g', 280, 10, 55, 2], ['Brocoli cuit', '150 g', 50, 4, 6, .5], ['Haricots verts', '150 g', 45, 3, 8, .3], ['Lait demi-écrémé', '250 ml', 120, 8.5, 12, 4],
    ['Huile d’olive', '1 c. à soupe', 90, 0, 0, 10], ['Café', '1 tasse', 2, 0, 0, 0], ['Miel', '1 c. à soupe', 64, 0, 17, 0], ['Compote sans sucre', '1 pot', 60, .4, 14, .2]
  ].map(([name, por, kcal, p, c, f]) => ({ name, por, kcal, p, c, f }));

  /* ---------- recettes : le riz et le poulet d'abord ---------- */
  /* ing : [quantité par portion, unité, nom, emoji] ; étapes : [texte, [numéros d'ingrédients]] */
  /* icônes d'ingrédients : Microsoft Fluent Emoji 3D (MIT), dans img/ing ; photos des plats dans img/rec (voir img/rec/CREDITS.txt) */
  const ICO = { '🍗': 'poulet', '🍚': 'riz', '🥥': 'coco', '🟡': 'curry', '🧅': 'oignon', '🧄': 'ail', '⚫': 'soja', '🍯': 'miel', '🫚': 'gingembre', '🟤': 'sesame', '🥚': 'oeuf', '🟢': 'pois', '🥕': 'carotte', '🍋': 'citron', '🫒': 'olive', '🫛': 'haricotvert', '🫘': 'haricot', '🌽': 'mais', '🫑': 'poivron', '🌶️': 'piment', '🥛': 'yaourt', '🥦': 'brocoli', '🍅': 'tomate', '🥒': 'concombre', '🌾': 'avoine', '🍌': 'banane', '🍞': 'pain', '🧂': 'sel', '🍓': 'fraise', '🌰': 'amande', '🍲': 'bouillon', '🥣': 'bol', '🦐': 'crevette', '🧈': 'beurre', '💧': 'eau', '🥓': 'lard', '🌿': 'herbe', '🫙': 'soja' };
  const ico = (e, cls) => ICO[e] ? `<img class="${cls || 'nico'}" src="img/ing/${ICO[e]}.png" alt="" loading="lazy" onerror="this.replaceWith(document.createTextNode('${e}'))">` : e;
  const myPhoto = id => { try { return localStorage.getItem('nu-img-' + id) || ''; } catch (e) { return ''; } };
  const photo0 = r => r.id === 'bowl' ? 'img/plat.jpg' : `img/rec/${r.id === 'skyrflocons' ? 'skyr' : r.id}.jpg`;
  const photo = r => myPhoto(r.id) || photo0(r);
  const R = (id, e, name, min, kcal, p, c, f, tags, ing, steps, keep) => ({ id, e, name, min, kcal, p, c, f, tags, ing, steps, keep });
  const KEEP_RP = ['Frigo : 3 à 4 jours en boîte hermétique (4 °C max). Refroidis vite le riz, il ne doit pas rester à température ambiante.', 'Congélation : poulet et sauce jusqu’à 3 mois, en portions. Laisse refroidir complètement, ne recongèle pas après décongélation.'];
  const X = (o, r) => Object.assign(r, o);
  const KEEP_G = ['Frigo : 3 à 4 jours en gamelles bien fermées. Refroidis vite le riz, il ne doit pas rester à température ambiante.', 'Congélation : possible jusqu’à 3 mois en portions. Laisse refroidir complètement et ne recongèle pas après décongélation.'];
  const RECIPES = [
    R('bowl', '🍗', 'Bowl poulet, riz & légumes rôtis', 40, 0, 0, 0, 0, ['rizpoulet', 'prot', 'prep'], [], [], KEEP_RP),
    X({ base: 6, est: true }, R('cantonais', '🍳', 'Riz cantonais poulet & crevettes (Cookeo)', 25, 405, 21, 52, 12, ['rizpoulet', 'prot', 'prep'],
      [[360, 'g', 'Riz thaï', '🍚'], [3, '', 'Œufs', '🥚'], [3, 'c. à s.', 'Petits pois surgelés', '🟢'], [3, 'c. à s.', 'Maïs', '🌽'], [3, '', 'Oignons nouveaux', '🧅'], [150, 'g', 'Blanc de poulet coupé en petits dés', '🍗'], [150, 'g', 'Crevettes cuites décortiquées', '🦐'], [3, 'c. à s.', 'Lardons', '🥓'], [1, 'c. à s.', 'Sauce soja sucrée', '⚫'], [3, 'c. à s.', 'Huile de sésame', '🫒'], [50, 'cl', 'Eau', '💧'], [1, 'pincée', 'Sel', '🧂']],
      [['Préparer tous les ingrédients.', []], ['Battre les œufs dans un bol.', [1]], ['Verser l’huile de sésame dans la cuve du Cookeo puis lancer le mode dorer.', [9]], ['Faire cuire les œufs en brouillade.', [1]], ['Les retirer puis les couper grossièrement.', []], ['Faire revenir les lardons, le blanc des oignons nouveaux et les dés de poulet pendant quelques minutes.', [7, 4, 5]], ['Ajouter les petits pois, le maïs, les crevettes, le riz, l’eau et la sauce soja.', [2, 3, 6, 0, 10, 8]], ['Saler très légèrement puis mélanger.', [11]], ['Fermer le couvercle puis lancer la cuisson sous pression pendant 7 minutes.', []], ['Ajouter les œufs brouillés ainsi que le vert des oignons nouveaux.', [1, 4]], ['Mélanger délicatement puis servir bien chaud.', []]], KEEP_G)),
    R('burrito', '🌯', 'Burrito bowl poulet & haricots noirs', 30, 778, 39, 94, 24, ['rizpoulet', 'prot'],
      [[85, 'g', 'Riz long grain', '🍚'], [0.5, 'pièce', 'Poivron pointu rouge', '🫑'], [0.5, 'pièce', 'Oignon rouge', '🧅'], [1, 'c. à c.', 'Épices mexicaines', '🌶️'], [100, 'g', 'Dés de filet de poulet', '🍗'], [0.5, 'pièce', 'Haricots noirs', '🫘'], [0.25, 'pièce', 'Citron vert', '🍋'], [5, 'g', 'Coriandre', '🌿'], [0.5, 'pièce', 'Maïs en conserve', '🌽'], [25, 'g', 'Crème aigre', '🥛'], [1, 'c. à s.', 'Huile d’olive', '🫒'], [1, 'pincée', 'Poivre et sel', '🧂']],
      [['Dans une casserole, porter une grande quantité d’eau à ébullition pour le riz. Le faire cuire 12 à 15 minutes à couvert. Couper le poivron rouge en deux, l’épépiner et le tailler en fines demi-rondelles. Tailler l’oignon rouge en demi-rondelles.', [0, 1, 2]], ['Faire chauffer la moitié de l’huile d’olive dans la poêle à feu moyen-vif. Ajouter la moitié des épices mexicaines et les faire cuire 1 minute. Ajouter le poulet et l’oignon, puis poursuivre la cuisson 6 à 8 minutes, jusqu’à ce que la viande soit cuite. Égoutter les haricots noirs dans la passoire.', [10, 3, 4, 2, 5]], ['Faire chauffer le reste de l’huile d’olive à feu moyen-vif dans l’autre poêle. Faire cuire le reste des épices 1 minute, puis ajouter les haricots noirs égouttés. Les faire cuire 3 à 4 minutes. Saler et poivrer. Tailler le citron vert en quartiers et ciseler la coriandre. Égoutter le maïs dans la passoire.', [3, 5, 11, 6, 7, 8]], ['Mélanger le riz, la moitié de la coriandre et le jus d’un quartier de citron vert. Saler et poivrer. Servir le riz dans des bols ou des assiettes creuses. Disposer le poulet, les haricots, le poivron et le maïs par-dessus. Garnir avec le reste de la coriandre, la crème aigre et le reste des quartiers de citron vert.', [0, 7, 6, 9]]], KEEP_RP),
    X({ base: 4, est: true }, R('mielail', '🍯', 'Bol poulet miel-ail & riz basmati', 35, 545, 40, 72, 9, ['rizpoulet', 'prot', 'prep'],
      [[600, 'g', 'Filet de blanc de poulet', '🍗'], [250, 'g', 'Riz basmati', '🍚'], [1, '', 'Poivron rouge', '🫑'], [1, '', 'Petit concombre', '🥒'], [2, '', 'Oignons nouveaux', '🧅'], [1, '', 'Carotte', '🥕'], [1, 'c. à s.', 'Sésame', '🟤'], [1, 'c. à s.', 'Huile végétale neutre', '🫒'], [1, 'pincée', 'Sel et poivre', '🧂'],
       [4, 'c. à s.', 'Miel', '🍯'], [4, 'c. à s.', 'Sauce soja', '⚫'], [3, 'gousses', 'Ail', '🧄'], [1, 'c. à s.', 'Vinaigre de riz', '🫙'], [1, 'c. à c.', 'Huile de sésame', '🫒'], [1, 'c. à c.', 'Gingembre frais râpé', '🫚'], [1, 'c. à c.', 'Fécule de maïs', '🌾'], [2, 'c. à s.', 'Eau', '💧']],
      [['Cuire le riz basmati selon les instructions figurant sur l’emballage, puis le laisser reposer quelques instants.', [1]], ['Couper le filet de poulet en morceaux de la taille d’une bouchée et l’assaisonner avec un peu de sel et de poivre.', [0, 8]], ['Couper le poivron et le concombre en lamelles. Éplucher la carotte et la couper en fines lamelles. Couper les oignons nouveaux en rondelles.', [2, 3, 5, 4]], ['Faire chauffer un peu d’huile végétale dans une poêle. Y faire revenir le poulet de tous les côtés jusqu’à ce qu’il soit doré et cuit à cœur. Le retirer ensuite brièvement de la poêle.', [7, 0]], ['Mélanger le miel, la sauce soja, le vinaigre de riz, l’huile de sésame, l’ail pressé et le gingembre. Délayer la fécule de maïs dans un peu d’eau jusqu’à obtenir un mélange homogène, puis l’incorporer à la sauce.', [9, 10, 12, 13, 11, 14, 15, 16]], ['Verser la sauce dans la poêle encore chaude et porter brièvement à ébullition. Laisser épaissir en remuant.', []], ['Remettre le poulet rôti dans la poêle et bien l’enrober de sauce au miel et à l’ail. Laisser napper à feu moyen pendant environ 2 à 3 minutes, jusqu’à ce que la viande soit bien brillante et enrobée de sauce.', [0]], ['Répartir le riz dans quatre bols. Disposer dessus le poulet, les poivrons, le concombre et la carotte. Parsemer d’oignons nouveaux et de sésame. Ajouter un peu de coriandre fraîche selon les goûts et servir immédiatement.', [1, 2, 3, 5, 4, 6]]], KEEP_G)),
    X({ est: true }, R('citron', '🍋', 'Poulet beurre-citron, riz & haricots verts', 30, 710, 41, 66, 28, ['rizpoulet', 'prot'],
      [[1, '', 'Escalope de poulet', '🍗'], [2, 'c. à s.', 'Farine de blé', '🌾'], [2, 'c. à s.', 'Beurre', '🧈'], [0.25, '', 'Citron jaune', '🍋'], [0.25, 'tasse', 'Bouillon de volaille (liquide)', '🍲'], [0.33, 'tasse', 'Riz', '🍚'], [1, 'poignée', 'Haricots verts (surgelés)', '🫛'], [1, 'c. à s.', 'Huile d’olive', '🫒']],
      [['Verser le riz dans un grand volume d’eau bouillante et suivre le temps de cuisson recommandé sur l’emballage.', [5]], ['En attendant, assaisonner le poulet de sel et de poivre des deux côtés. Ajouter la farine dans une assiette creuse et y tremper le poulet.', [0, 1]], ['Dans une poêle chaude, ajouter un filet d’huile d’olive et faire revenir le poulet 4 à 5 minutes sur chaque face, à feu moyen, jusqu’à ce qu’il soit bien doré. Réserver le poulet.', [7, 0]], ['Dans la même poêle, déglacer avec le bouillon de volaille (compter environ 50 ml d’eau par personne). Ajouter le citron et les zestes.', [4, 3, 2]], ['Ajouter le poulet dans la poêle et prolonger la cuisson environ 5 minutes à couvert. À mi-cuisson, l’arroser avec la sauce.', [0]], ['Pendant ce temps, faire chauffer une casserole d’eau bouillante salée. Ajouter les haricots verts et les faire cuire environ 3 minutes. Égoutter les haricots verts.', [6]], ['Vérifier la cuisson du poulet. Dresser le poulet avec le riz et les haricots verts. Servir immédiatement avec le beurre au citron. C’est prêt !', [0, 5, 6]]], KEEP_RP))
  ];
  const CATS = [['all', 'Tous'], ['rizpoulet', '🍗🍚 Riz + poulet'], ['prot', 'Riche en protéines'], ['prep', 'Meal prep']];
  const KC = [['', 'Toutes'], ['0-400', '< 400'], ['400-500', '400-500'], ['500-600', '500-600'], ['600-9999', '600 +']];
  function recipeFull(r) {   // le bowl suit le plan (kcal, macros, quantités)
    if (r.id !== 'bowl') return r;
    const n = nutritionPlan(), m = n.macro;
    return { ...r, kcal: Math.round(m.kcal), p: Math.round(m.p), c: Math.round(m.c), f: Math.round(m.f),
      ing: [[n.meat, 'g', n.protein.name, '🍗'], [n.rice, 'g', 'Riz basmati (cru)', '🍚'], [130, 'g', 'Brocoli', '🥦'], [70, 'g', 'Carottes', '🥕'], [25, 'g', 'Oignon', '🧅'], [8, 'ml', 'Huile d’olive', '🫒'], ...(n.eggs ? [[n.eggs, '', 'Œufs', '🥚']] : []), [1, 'c. à s.', 'Sauce yaourt citron-ail ou soja-miel', '🥣']],
      steps: [['Cuire le riz selon les indications du paquet.', [1]], ['Faire revenir le poulet dans une poêle avec l’huile d’olive, puis assaisonner.', [0, 5]], ['Rôtir les légumes au four à 200 °C pendant 20 à 25 min.', [2, 3, 4]], ['Remplir les boîtes : viande, riz et légumes. Ajouter la sauce au moment de manger.', [n.eggs ? 7 : 6]]] };
  }
  /* portions adaptées au quota : on multiplie les quantités pour qu'une portion fasse ≈ le repas du plan (midi/soir) */
  let adaptOn = lsGet('nu-adapt') !== '0';
  const mealKcal = () => recipeFull(RECIPES[0]).kcal;
  function adaptR(r) {
    if (r.id === 'bowl' || !adaptOn || !r.kcal) return r;
    const k = Math.min(2.5, Math.max(.5, Math.round(mealKcal() / r.kcal * 20) / 20)), rnd = i => (['', 'pièce', 'gousses'].includes(i[1]) ? Math.max(.5, Math.round(i[0] * k * 2) / 2) : i[0] * k);
    return { ...r, k, kcal: Math.round(r.kcal * k), p: Math.round(r.p * k), c: Math.round(r.c * k), f: Math.round(r.f * k), ing: r.ing.map(i => [rnd(i), ...i.slice(1)]) };
  }
  const recipes = () => RECIPES.map(recipeFull).map(adaptR);
  const kTxt = r => (r.k ? `×${String(r.k).replace('.', ',')}` : '');

  /* ---------- journal ---------- */
  const targets = () => { const n = nutritionPlan(), kcal = n.kcal, p = n.prot, f = Math.round(kcal * .27 / 9), c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4)); return { kcal, p, c, f, n }; };
  const items = k => J()[k] || [];
  const sums = k => items(k).reduce((a, x) => ({ kcal: a.kcal + x.kcal, p: a.p + (x.p || 0), c: a.c + (x.c || 0), f: a.f + (x.f || 0) }), { kcal: 0, p: 0, c: 0, f: 0 });
  const ecartsOn = k => Object.values(state.ecarts || {}).filter(e => e.d === k).reduce((t, e) => t + (e.kcal || 0), 0);
  const burned = () => { const h = state.habits[today()] || {}; return (state.status[today()] === 'done' ? 350 : 0) + Math.round((h.pas || 0) * .04); };
  const r0 = x => Math.round(x);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  let lastView = null;
  function refresh() { const y = window.scrollY; renderApp(); if (view === lastView) window.scrollTo(0, y); }
  function logItem(meal, o) { const k = today(); (J()[k] = J()[k] || []).push({ id: uid(), meal, name: o.name, kcal: r0(o.kcal), p: o.p || 0, c: o.c || 0, f: o.f || 0, at: Date.now() }); save(); refresh(); toast('Ajouté : ' + o.name + ' ✔'); }
  function delItem(id) { const k = today(); J()[k] = items(k).filter(x => x.id !== id); (state.journalDel = state.journalDel || {})[id] = Date.now(); save(); refresh(); }

  /* ---------- styles (adoptedStyleSheets : le thème sombre ne les touche pas) ---------- */
  const css = `
.nu{--nu-bg:#fff;--nu-ink:#1C1C1E;--nu-mut:#6E6E73;--nu-line:#E6E7EC;--nu-acc:#2FB45A;--nu-acc2:#1E8E44;--nu-soft:#EAF7EE;--nu-warn:#E5484D;color:var(--nu-ink);font:500 15px/1.35 var(--font,system-ui,'Plus Jakarta Sans',sans-serif)}
body.dark .nu{--nu-bg:#222328;--nu-ink:#F2F2F5;--nu-mut:#A0A3AD;--nu-line:#34363D;--nu-soft:#1D3326}
.nu *{box-sizing:border-box}
.nu button{font:inherit;color:inherit;cursor:pointer}
.nu .nseg{display:inline-flex;border:1px solid var(--nu-line);border-radius:14px;overflow:hidden;background:var(--nu-bg)}
.nu .nseg button{border:0;background:none;padding:10px 22px;font-weight:700;font-size:16px}
.nu .nseg button.on{background:var(--nu-acc);color:#fff}
.nu-top{display:flex;align-items:center;gap:14px;margin-bottom:16px}
.nu-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:16px;align-items:start}
.nu .ncd{background:var(--nu-bg);border:1px solid var(--nu-line);border-radius:20px;padding:16px 18px;margin-bottom:16px}
.nu .ncd h3{margin:0 0 10px;font-size:19px;font-weight:800;display:flex;align-items:center;justify-content:space-between;gap:8px}
.nu .ncd h3 small{font-size:13px;font-weight:600;color:var(--nu-mut)}
.nu .nrg{display:grid;grid-template-columns:1fr minmax(150px,200px) 1fr;align-items:center;text-align:center}
.nu .nrg b{font-size:26px;display:block}.nu .nrg span{color:var(--nu-mut);font-size:14px}
.nu .nring{position:relative}.nu .nring svg{width:100%;height:auto;display:block}
.nu .nring .nmid{position:absolute;left:0;right:0;top:34%;text-align:center}
.nu .nring .nmid b{font-size:34px;letter-spacing:-.02em;line-height:1}.nu .nring .nmid span{display:block;color:var(--nu-mut);font-size:14px;margin-top:4px}
.nu .nring.over .nmid b{color:var(--nu-warn)}
.nu .nmac{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:6px;text-align:center}
.nu .nmac .nlb{color:var(--nu-mut);font-size:14px}
.nu .nbar{height:9px;border-radius:99px;background:color-mix(in srgb,var(--nu-mut) 25%,var(--nu-bg));margin:6px 0 5px;overflow:hidden}
.nu .nbar i{display:block;height:100%;border-radius:99px;background:var(--nu-acc)}
.nu .nbar.over i{background:var(--nu-warn)}
.nu .nmac b{font-size:14px}
.nu .nml{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:12px;align-items:center;padding:11px 0;border-top:1px solid var(--nu-line)}
.nu .nml:first-of-type{border-top:0}
.nu .nml .nic{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--nu-soft);font-size:22px}
.nu .nml b{font-size:16px;display:block}.nu .nml small{color:var(--nu-mut);font-size:13px}
.nu .nadd{width:38px;height:38px;border-radius:50%;border:0;background:var(--nu-acc);color:#fff;font-size:24px;font-weight:700;line-height:1;padding:0}
.nu .nlg{grid-column:1/-1;margin:-2px 0 4px 56px;font-size:13.5px;color:var(--nu-mut)}
.nu .nlg div{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 0}
.nu .nlg button{flex:none;width:34px;height:34px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--nu-warn) 45%,transparent);background:color-mix(in srgb,var(--nu-warn) 10%,transparent);color:var(--nu-warn);font-size:15px;line-height:1;display:grid;place-items:center}
.nu .nplan{background:var(--nu-soft);border-radius:14px;padding:12px 14px;margin-bottom:10px}
.nu .nbtn{border:1px solid var(--nu-line);background:var(--nu-bg);border-radius:12px;padding:10px 14px;font-weight:700}
.nu .nbtn.npri{background:var(--nu-acc);border-color:var(--nu-acc);color:#fff}
.nu .ngl{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.nu .ngl button{flex:1;min-width:64px;border:0;background:none;padding:6px 0;text-align:center}
.nu .ngl button .ncup{display:block;opacity:.3;filter:grayscale(1);transition:opacity .25s,filter .25s,transform .25s}.nu .ngl button .ncup img{height:54px;width:auto;display:block;margin:0 auto}.nu .ngl button.on .ncup{opacity:1;filter:none}.nu .ngl button.half .ncup{opacity:1;filter:none;-webkit-mask-image:linear-gradient(to top,#000 50%,rgba(0,0,0,.3) 50%);mask-image:linear-gradient(to top,#000 50%,rgba(0,0,0,.3) 50%)}@media(hover:hover){.nu .ngl button:hover .ncup{transform:translateY(-3px) scale(1.06)}}
.nu .nwk7{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;align-items:end;height:92px;margin-top:6px}
.nu .nwk7 div{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:3px;height:100%;font-size:11px;color:var(--nu-mut)}
.nu .nwk7 i{display:block;width:100%;max-width:26px;border-radius:6px 6px 3px 3px;background:var(--nu-acc);min-height:3px}
.nu .nwk7 .t i{outline:2px solid var(--nu-ink)}
.nu .nwk7 .ov i{background:var(--nu-warn)}
.nu .nmuted{color:var(--nu-mut)}
.nu .nchips{display:flex;gap:8px;overflow-x:auto;padding:2px 0 8px;scrollbar-width:none}
.nu .nchips::-webkit-scrollbar{display:none}
.nu .nchip{flex:none;border:1.5px solid var(--nu-line);background:var(--nu-bg);border-radius:14px;padding:9px 14px;font-weight:700;font-size:14px;white-space:nowrap}
.nu .nchip.on{background:var(--nu-soft);border-color:var(--nu-acc);color:var(--nu-acc2)}
body.dark .nu .nchip.on{color:#7ED36A}
.nu h4{margin:14px 0 8px;font-size:17px;font-weight:800}
.nu .nrgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.nu .nrc{text-align:left;border:1px solid var(--nu-line);background:var(--nu-bg);border-radius:18px;padding:0;overflow:hidden;display:block;width:100%}
.nu .nrc .nim img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.nu .nrc .nim{height:120px;display:grid;place-items:center;font-size:46px;background:linear-gradient(135deg,color-mix(in srgb,var(--nu-acc) 22%,var(--nu-bg)),color-mix(in srgb,#FFB020 22%,var(--nu-bg)));position:relative}
.nu .nrc .nfv{position:absolute;right:10px;top:8px;font-size:20px}
.nu .nrc .nbd{padding:10px 12px 12px}.nu .nrc .nbd b{display:block;font-size:15px;line-height:1.25;margin-bottom:4px}
.nu .nrc .nbd span{color:var(--nu-mut);font-size:13px}
.nu .nhero{display:grid;grid-template-columns:1fr;gap:0}.nu .nhero .nrc{display:grid;grid-template-columns:minmax(0,42%) 1fr}.nu .nhero .nrc .nim{height:170px}.nu .nhero .nrc .nbd{align-self:center;padding:16px 22px}.nu .nhero .nrc .nbd b{font-size:20px}
.nu .nmod h2{margin:0 0 6px}
.nu .nin{width:100%;border:1.5px solid var(--nu-line);border-radius:12px;padding:11px 12px;font:inherit;font-size:16px;background:var(--nu-bg);color:var(--nu-ink)}
.nu .nfd{display:flex;justify-content:space-between;gap:10px;align-items:center;width:100%;text-align:left;border:0;border-bottom:1px solid var(--nu-line);background:none;padding:11px 2px}
.nu .nfd small{display:block;color:var(--nu-mut);font-size:12.5px}
.nu .nmrow{display:flex;gap:10px;flex-wrap:wrap}
.nu .nmrow>*{flex:1}
@media(max-width:900px){.nu-grid{grid-template-columns:1fr}.nu .nseg{display:flex;width:100%}.nu .nseg button{flex:1}.nu-top{margin-top:0}}
#modalRoot .nu{max-width:100%}
.nu .ndish{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding:8px 10px;border-radius:12px;background:color-mix(in srgb,var(--nu-acc) 12%,transparent);font-size:13px}
.nu .ndish .nbtn{padding:7px 12px;font-size:13px;white-space:nowrap}
.nu .ndish0{width:100%;border:1.5px dashed var(--nu-acc);color:var(--nu-acc);background:none;font-weight:700;justify-content:center}
.nu .ndishbox{display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:14px;background:color-mix(in srgb,var(--nu-acc) 12%,transparent);margin-bottom:10px}
.nu .ndishbox>div{flex:1}.nu .ndishbox small{display:block;color:var(--nu-mut)}
.nu,#nuR,#nuR *,.nu .nlg span,.nu .nbd b,.nu .nml b,.nu .nfd span{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}
.nu button,#nuR button{-webkit-user-select:none;user-select:none}
#nuR .nttl,#nuR .ning,#nuR .ntx{-webkit-user-select:text;user-select:text}
.nu .nwctl{margin-top:8px;gap:8px;align-items:stretch}.nu .nwctl .nbtn{flex:1;white-space:nowrap}.nu .nwctl .nin{flex:2}
#nuR{display:none}
#nuR .nphw{position:relative;margin:2px auto 14px;max-width:540px}#nuR .nphoto{display:block;width:100%;height:auto;border-radius:20px}#nuR .nphb{position:absolute;right:10px;bottom:10px;background:rgba(0,0,0,.62);color:#fff;border:0;border-radius:99px;padding:8px 13px;font-size:13px;font-weight:700;cursor:pointer}#nuR .nphr{right:auto;left:10px}
.nico{width:100%;height:100%;object-fit:contain}
#nuR .nic2 .nico{width:26px;height:26px}

#nuR.open{display:block;position:fixed;inset:0;z-index:9050;background:var(--nu-bg)}
@keyframes nupop{from{opacity:0;transform:translateY(14px) scale(.96)}to{opacity:1;transform:none}}
@media(min-width:901px){
#nuR.open{display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(8,8,12,.55);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
#nuR.open .nrv{width:100%;max-width:700px;height:min(88vh,880px);margin:0;background:var(--nu-bg);border-radius:28px;box-shadow:0 30px 80px rgba(0,0,0,.45);border:1px solid var(--nu-line);overflow:hidden;animation:nupop .28s cubic-bezier(.3,1.2,.5,1)}
#nuR .nrvh{padding-top:14px}
#nuR .nphw{max-width:400px}
#nuR .nsheet{border-radius:28px;align-items:center}#nuR .nbox{border-radius:22px;max-width:420px}
}
#nuR .nrv{max-width:760px;margin:0 auto;height:100%;display:flex;flex-direction:column;position:relative}
#nuR .nrvh{display:flex;align-items:center;gap:6px;padding:calc(env(safe-area-inset-top) + 10px) 12px 10px}
#nuR .nttl{flex:1;font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 6px}
#nuR .nib{border:0;background:none;width:42px;height:42px;font-size:26px;border-radius:50%;line-height:1;color:var(--nu-ink)}
#nuR .nrvb{flex:1;overflow:auto;padding:4px 16px 60px;-webkit-overflow-scrolling:touch}
#nuR .nrow2{display:flex;gap:10px;align-items:center;margin:4px 0 14px}
#nuR .nstep2{flex:1;display:flex;align-items:center;justify-content:space-between;background:color-mix(in srgb,var(--nu-mut) 14%,var(--nu-bg));border-radius:99px;padding:4px}
#nuR .nstep2 button{border:0;background:none;width:40px;height:40px;font-size:24px;border-radius:50%;color:var(--nu-ink)}
#nuR .nstep2 span{font-weight:700}
#nuR .nblack{background:var(--nu-ink);color:var(--nu-bg);border-color:var(--nu-ink);border-radius:99px;padding:13px 18px;white-space:nowrap}
#nuR .ntabs{display:flex;background:color-mix(in srgb,var(--nu-mut) 14%,var(--nu-bg));border-radius:16px;padding:5px;margin-bottom:16px}
#nuR .ntabs button{flex:1;border:0;background:none;padding:11px 0;border-radius:12px;font-weight:700;color:var(--nu-mut)}
#nuR .ntabs button.on{background:var(--nu-bg);color:var(--nu-ink);box-shadow:0 1px 4px rgba(0,0,0,.18)}
#nuR .nlist .ning{display:flex;align-items:center;gap:14px;padding:10px 0}
#nuR .nem{width:44px;height:44px;display:grid;place-items:center;font-size:30px;flex:none}
#nuR .ncard{width:100%;border:1.5px solid var(--nu-line);background:var(--nu-bg);border-radius:18px;padding:16px 18px;text-align:left;margin-bottom:10px;color:var(--nu-ink)}
#nuR .nrow{display:flex;align-items:center;justify-content:space-between;gap:10px}
#nuR .narrow{width:46px;height:46px;border-radius:50%;background:var(--nu-ink);color:var(--nu-bg);display:grid;place-items:center;font-size:22px;flex:none}
#nuR .nsh{font-size:19px;font-weight:800;margin:18px 0 6px;padding-bottom:8px;border-bottom:1px solid var(--nu-line)}
#nuR .ntx{font-size:17px;line-height:1.5;margin:8px 0 10px}
#nuR .nchipsrow{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px}
#nuR .nic2{display:inline-flex;align-items:center;gap:8px;border:1.5px solid var(--nu-line);border-radius:14px;padding:8px 12px;font-size:15px;background:var(--nu-bg)}
#nuR .nkeep{display:flex;gap:12px;overflow-x:auto;margin:20px 0 8px;padding-bottom:6px}
#nuR .nkc{flex:none;width:min(300px,80%);border-radius:20px;padding:16px 18px;background:color-mix(in srgb,#4C7DFF 12%,var(--nu-bg));border:1.5px solid color-mix(in srgb,#4C7DFF 25%,var(--nu-bg))}
#nuR .nkc:nth-child(2){background:color-mix(in srgb,#FFB020 14%,var(--nu-bg));border-color:color-mix(in srgb,#FFB020 30%,var(--nu-bg))}
#nuR .nkc p{margin:6px 0 0;font-size:15px;line-height:1.45}
#nuR .ntile{flex:1;border:1.5px solid var(--nu-line);border-radius:16px;text-align:center;padding:12px 6px}
#nuR .ntile span{display:block;color:var(--nu-mut);font-size:14px}#nuR .ntile b{font-size:22px}
#nuR .ntab{border:1.5px solid var(--nu-line);border-radius:16px;overflow:hidden;margin-top:12px}
#nuR .ntab div{display:flex;justify-content:space-between;padding:14px 16px}
#nuR .ntab div:nth-child(even){background:color-mix(in srgb,var(--nu-mut) 8%,var(--nu-bg))}
#nuR .ncook{flex:1;padding:24px 22px;display:flex;flex-direction:column;justify-content:center;gap:10px;overflow:auto}
#nuR .ncook p{font-size:26px;line-height:1.4;margin:4px 0 14px;font-weight:600}
#nuR .nstep{font-size:15px;font-weight:800;color:var(--nu-acc);text-transform:uppercase;letter-spacing:.06em}
#nuR .ncookb{display:flex;gap:12px;padding:12px 16px calc(env(safe-area-inset-bottom) + 18px)}
#nuR .ncookb .nbtn{flex:1;padding:16px;font-size:17px}
#nuR .ncookb .nbtn:disabled{opacity:.35}
#nuR .nsheet{position:absolute;inset:0;background:rgba(10,10,14,.5);display:flex;align-items:flex-end;justify-content:center}
#nuR .nbox{background:var(--nu-bg);width:100%;max-width:760px;border-radius:22px 22px 0 0;padding:20px 18px calc(env(safe-area-inset-bottom) + 20px)}

`;
  try { const sh = new CSSStyleSheet(); sh.replaceSync(css); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sh]; }
  catch (e) { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }

  /* ---------- Résumé ---------- */
  const seg = () => `<div class="nseg"><button data-nu-tab="resume" class="${tab === 'resume' ? 'on' : ''}">Résumé</button><button data-nu-tab="recettes" class="${tab === 'recettes' ? 'on' : ''}">Recettes</button></div>`;
  function gauge(eaten, goal) {
    const C = 2 * Math.PI * 80, A = C * .75, pct = Math.max(0, Math.min(1, eaten / goal)), left = goal - eaten, over = left < 0;
    return `<div class="nring ${over ? 'over' : ''}"><svg viewBox="0 0 200 170" aria-hidden="true"><circle cx="100" cy="100" r="80" fill="none" stroke="currentColor" stroke-opacity=".12" stroke-width="14" stroke-linecap="round" stroke-dasharray="${A} ${C}" transform="rotate(135 100 100)"/>
      <circle cx="100" cy="100" r="80" fill="none" stroke="${over ? '#E5484D' : '#2FB45A'}" stroke-width="14" stroke-linecap="round" stroke-dasharray="${(A * pct).toFixed(1)} ${C}" transform="rotate(135 100 100)" ${pct === 0 ? 'opacity="0"' : ''}/></svg>
      <div class="nmid"><b>${over ? '−' : ''}${Math.abs(r0(left))}</b><span>${over ? 'en trop' : 'Restantes'}</span></div></div>`;
  }
  const macBar = (l, v, g) => `<div><div class="nlb">${l}</div><div class="nbar ${v > g * 1.1 ? 'over' : ''}"><i style="width:${Math.min(100, g ? v / g * 100 : 0)}%"></i></div><b>${r0(v)} / ${g} g</b></div>`;
  function weekBars(T) {
    let o = '', tot = 0, nd = 0; const max = Math.max(T.kcal * 1.15, ...[...Array(7)].map((_, i) => { const k = ymd(addDays(new Date(), i - 6)); return sums(k).kcal + ecartsOn(k); }));
    for (let i = 0; i < 7; i++) { const d = addDays(new Date(), i - 6), k = ymd(d), v = sums(k).kcal + ecartsOn(k); if (v) { tot += v; nd++; }
      o += `<div class="${i === 6 ? 't' : ''} ${v > T.kcal * 1.1 ? 'ov' : ''}"><i style="height:${Math.max(3, v / max * 76)}px"></i>${['D', 'L', 'M', 'M', 'J', 'V', 'S'][d.getDay()]}</div>`; }
    return { html: `<div class="nwk7">${o}</div>`, avg: nd ? r0(tot / nd) : 0, nd };
  }
  const DISH = () => (state.settings.dishes = state.settings.dishes || {});
  const dishOf = meal => { const id = DISH()[meal], r = id && recipes().find(x => x.id === id); return r || null; };
  const dishLog = (meal, r) => { const k = today(); (J()[k] = J()[k] || []).push({ id: uid(), meal, name: r.name, kcal: r.kcal, p: r.p, c: r.c, f: r.f, src: r.id === 'bowl' ? 'bowl' : undefined, at: Date.now() }); save(); };
  function resumeHTML() {
    const T = targets(), k = today(), S = sums(k), ec = ecartsOn(k), eaten = S.kcal + ec, left = T.kcal - eaten, b = burned(), n = T.n, st = ecartStats();
    const bowl = recipeFull(RECIPES[0]), bowlDone = items(k).some(x => x.src === 'bowl');
    const planLeft = Math.max(0, T.kcal - eaten - (bowlDone ? 0 : bowl.kcal));
    const wk = weekBars(T);
    const meals = MEALS.map(([id, label, ico, share]) => { const its = items(k).filter(x => x.meal === id), v = its.reduce((t, x) => t + x.kcal, 0);
      return `<div class="nml"><div class="nic">${ico}</div><div><b>${label}</b><small>${v} / ${r0(T.kcal * share)} kcal</small></div><button class="nadd" data-nu-add="${id}" aria-label="Ajouter à ${label}">+</button>
        ${(() => { const d = dishOf(id); return d ? `<div class="ndish"><span>🍱 Ma gamelle : <b>${esc(d.name)}</b> · ${d.kcal} kcal</span><span style="display:flex;gap:6px"><button class="nbtn npri" data-nu-dishlog="${id}">Mangé ✓</button><button class="nbtn" data-nu-dishset="${id}|" aria-label="Retirer le plat de gamelles">✕</button></span></div>` : id === 'din' ? `<button class="ndish ndish0" data-nu-dishpick="din">🍱 Choisir mon plat de gamelles</button>` : ''; })()}
        ${its.length ? `<div class="nlg">${its.map(x => `<div><span>${esc(x.name)} · ${x.kcal} kcal</span><button data-nu-del="${x.id}" aria-label="Supprimer">✕</button></div>`).join('')}</div>` : ''}</div>`; }).join('');
    const glasses = Math.max(state.settings.eauObj || 8, 1), cur = (state.habits[k] || {}).eau || 0;
    const water = `<div class="ncd"><h3>💧 Eau <small>Objectif ${fmtNum(glasses * .25, 2)} L</small></h3><div style="text-align:center"><b style="font-size:30px">${fmtNum(cur * .25, 2)} L</b> <span class="nmuted">· ${fmtNum(cur * .25 / .5, 1)} / ${fmtNum(glasses * .25 / .5, 1)} gourdes de 50 cl</span></div>
      <div class="nmrow nwctl"><button class="nbtn" data-nu-wd="-1" aria-label="Retirer 25 cl">− 25 cl</button><button class="nbtn npri" data-nu-wd="1" aria-label="Ajouter 25 cl">+ 25 cl</button></div>
      <div class="nmrow nwctl"><input class="nin" id="nuWml" inputmode="numeric" placeholder="quantité en ml (ex. 150)" style="flex:1;min-width:0"><button class="nbtn" data-nu-wml="-1">Retirer</button><button class="nbtn" data-nu-wml="1">Ajouter</button></div>
      <div class="ngl">${Array.from({ length: Math.ceil(glasses / 2) }, (_, i) => `<button data-nu-water="${2 * (i + 1)}" class="${cur >= 2 * i + 2 ? 'on' : cur >= 2 * i + 1 ? 'half' : ''}" aria-label="Gourde ${i + 1} (50 cl)"><span class="ncup"><img src="img/ic/gourde.png" alt=""></span></button>`).join('')}</div></div>`;
    const ecartBox = `<div class="ncd"><h3>🍕 Écarts <small>cette semaine : +${st.week} kcal</small></h3>
      <div class="nbar ${st.week > ECART_TOL ? 'over' : ''}"><i style="width:${clamp(st.week / (ECART_TOL * 2) * 100, 2, 100)}%"></i></div>
      <p class="nmuted" style="margin:6px 0 10px;font-size:14px">${ec ? `Aujourd’hui : +${ec} kcal d’écarts, déjà comptés. ` : ''}Tolérance ${ECART_TOL} kcal par semaine${st.count7 ? '' : ' : aucun écart pour l’instant, bravo 💪'}.</p>
      <button class="nbtn npri" data-action="ecart-open" style="width:100%">＋ J’ai fait un écart</button></div>`;
    return `<div class="nu-grid">
      <div>
        <div class="ncd"><h3>Résumé <small>aujourd’hui</small></h3>
          <div class="nrg"><div><b>${r0(eaten)}</b><span>Mangées</span></div>${gauge(eaten, T.kcal)}<div><b>${b}</b><span>Brûlées*</span></div></div>
          <div class="nmac">${macBar('Glucides', S.c, T.c)}${macBar('Protéines', S.p, T.p)}${macBar('Lipides', S.f, T.f)}</div>
          <p class="nmuted" style="font-size:12.5px;margin:10px 0 0">Objectif du jour : ${T.kcal} kcal (calculé pour ton objectif, séances et pas comprises). *Brûlées : séance faite + pas, déjà comptées dans l’objectif.</p></div>
        <div class="ncd"><h3>Alimentation</h3>${meals}</div>
      </div>
      <div>
        <div class="ncd"><h3>🎯 Mon plan <small>riz + poulet</small></h3>
          <div class="nplan"><b>${bowlDone ? '✓ Portion de bowl poulet-riz mangée' : `Bowl poulet-riz du jour : ${bowl.kcal} kcal`}</b><div class="nmuted" style="font-size:14px;margin-top:3px">${bowlDone ? `Il te reste ${r0(Math.max(0, left))} kcal pour le reste de la journée.` : `En le mangeant, il te restera <b>${r0(planLeft)} kcal</b> pour le reste de la journée. ${bowl.p} g de protéines dans la portion.`}</div></div>
          ${bowlDone ? '' : `<button class="nbtn npri" data-nu-bowl style="width:100%">✓ J’ai mangé ma portion (déjeuner)</button>`}
          <p class="nmuted" style="font-size:13px;margin:10px 0 0">Ta semaine : un repas riz + poulet par jour. Autres idées dans l’onglet Recettes.</p></div>
        ${ecartBox}
        <div class="ncd"><h3>Cette semaine <small>${wk.nd ? `moyenne ${wk.avg} kcal · objectif ${T.kcal}` : 'rien noté pour l’instant'}</small></h3>${wk.html}</div>
        ${water}
      </div></div>`;
  }

  /* ---------- Recettes ---------- */
  function recipeCard(r) { const fv = FAV()[r.id] > 0;
    return `<button class="nrc${r.id === sel ? ' nsel' : ''}" data-nu-pick="${r.id}"><div class="nim"><img src="${photo(r)}" alt="" loading="lazy" onerror="this.remove()"><span class="nfv">${fv ? '⭐' : ''}</span></div><div class="nbd"><b>${esc(r.name)}</b><span>${r.kcal} kcal · ${r.min} min · ${r.p} g prot.</span></div></button>`; }
  function recettesHTML() {
    let list = recipes();
    if (RF.cat !== 'all') list = list.filter(r => r.tags.includes(RF.cat));
    if (RF.kcal) { const [a, b] = RF.kcal.split('-').map(Number); list = list.filter(r => r.kcal >= a && r.kcal < b); }
    if (RF.fav) list = list.filter(r => FAV()[r.id] > 0);
    const rp = recipes().filter(r => r.tags.includes('rizpoulet')), day = rp[Math.floor(Date.now() / 864e5) % rp.length];
    return `<label class="nadapt"><input type="checkbox" data-nu-adapt ${adaptOn ? 'checked' : ''}><span>🎯 <b>Adapter les portions à mon quota</b><small>Une portion ≈ ${mealKcal()} kcal (ton repas du plan). Les grammes sont recalculés.</small></span></label>
      <div class="nseg" style="margin-bottom:12px"><button data-nu-rf="fav:0" class="${RF.fav ? '' : 'on'}">Découverte</button><button data-nu-rf="fav:1" class="${RF.fav ? 'on' : ''}">Mes favoris</button></div>
      <div class="nchips">${CATS.map(([k, l]) => `<button class="nchip ${RF.cat === k ? 'on' : ''}" data-nu-rf="cat:${k}">${l}</button>`).join('')}</div>
      <div class="nchips">${KC.map(([k, l]) => `<button class="nchip ${RF.kcal === k ? 'on' : ''}" data-nu-rf="kcal:${k}">${l === 'Toutes' ? 'Toutes les kcal' : l + ' kcal'}</button>`).join('')}</div>
      ${!RF.fav && RF.cat === 'all' && !RF.kcal ? `<h4>⭐ Recette du jour</h4><div class="nhero">${recipeCard(day)}</div><h4>Toutes les recettes</h4>` : ''}
      ${list.length ? `<div class="nrgrid">${list.map(recipeCard).join('')}</div>` : `<p class="nmuted" style="padding:14px 2px">${RF.fav ? 'Pas encore de favori : ouvre une recette et touche l’étoile.' : 'Aucune recette avec ces filtres.'}</p>`}`;
  }
  /* ---------- fiche recette plein écran : portions, ingrédients, préparation (mode cuisine), nutrition ---------- */
  const RV = { id: null, n: 1, base: 1, tab: 'ing', cook: null, pick: false };
  let rvRoot = null, wake = null;
  const rvR = () => { if (!rvRoot) { rvRoot = document.createElement('div'); rvRoot.id = 'nuR'; rvRoot.className = 'nu'; document.body.appendChild(rvRoot); rvRoot.addEventListener('click', rvClick); } return rvRoot; };
  const qty = (q, n) => { const v = q * n, w = Math.floor(v + 1e-6), fr = v - w, F = [[.25, '¼'], [.33, '⅓'], [.34, '⅓'], [.5, '½'], [.66, '⅔'], [.67, '⅔'], [.75, '¾']], hit = F.find(x => Math.abs(fr - x[0]) < .02); if (hit) return (w ? w : '') + hit[1]; return String(Math.round(v * 10) / 10).replace('.', ','); };
  const ingLine = (i, n) => `${qty(i[0], n / RV.base)}${i[1] ? ' ' + i[1] : ''}`;
  function chips(r, idx) { return idx.length ? `<div class="nchipsrow">${idx.map(k => { const i = r.ing[k]; return i ? `<span class="nic2">${ico(i[3])}<b>${ingLine(i, RV.n)}</b> ${esc(i[2])}</span>` : ''; }).join('')}</div>` : ''; }
  function rvHTML() {
    const r = recipes().find(x => x.id === RV.id); if (!r) return '';
    const fv = FAV()[r.id] > 0, n = RV.n;
    if (RV.cook !== null) { const st = r.steps[RV.cook]; return `<div class="nrv"><div class="nrvh"><button class="nib" data-rv="cookend" aria-label="Quitter le mode cuisine">✕</button><b class="nttl">Mode cuisine</b><span class="nmuted" style="padding-right:12px">${RV.cook + 1} / ${r.steps.length}</span></div>
      <div class="ncook"><div class="nstep">Étape ${RV.cook + 1}</div><p>${esc(st[0])}</p>${chips(r, st[1])}</div>
      <div class="ncookb"><button class="nbtn" data-rv="prev" ${RV.cook === 0 ? 'disabled' : ''}>← Précédent</button>${RV.cook < r.steps.length - 1 ? '<button class="nbtn npri" data-rv="next">Suivant →</button>' : '<button class="nbtn npri" data-rv="cookend">Terminé ✓</button>'}</div></div>`; }
    let body = '';
    if (RV.tab === 'ing') body = `<div class="nlist">${r.ing.map(i => `<div class="ning"><span class="nem">${ico(i[3])}</span><span><b>${ingLine(i, n)}</b> ${esc(i[2])}</span></div>`).join('')}</div>`;
    else if (RV.tab === 'prep') body = `<button class="ncard nrow" data-rv="cook"><span><b>Mode cuisine</b><br><span class="nmuted">Cuisine sans que l’écran se mette en veille</span></span><span class="narrow">→</span></button>
      ${r.steps.map((s, k) => `<h4 class="nsh">Étape ${k + 1}</h4><p class="ntx">${esc(s[0])}</p>${chips(r, s[1])}`).join('')}
      ${r.keep ? `<div class="nkeep">${r.keep.map(t => `<div class="nkc"><b>${/^Congélation|congeler/i.test(t) ? '❄️ Congélation' : /^Frigo/.test(t) ? '🧊 Conservation' : '📦 Conseil'}</b><p>${esc(t.replace(/^(Frigo|Congélation)\s*:\s*/, ''))}</p></div>`).join('')}</div>` : ''}`;
    else { const T = targets(); body = `<p class="nmuted" style="margin:6px 0 10px">Valeurs nutritionnelles par portion${r.est ? ' (estimation)' : ''} :</p><div class="nmrow"><div class="ntile"><span>Calories</span><b>${r.kcal} kcal</b></div><div class="ntile"><span>Protéines</span><b>${r.p} g</b></div></div>
      <div class="ntab">${[['Lipides', r.f + ' g'], ['Glucides', r.c + ' g'], ['Part de ton objectif du jour', Math.round(r.kcal / T.kcal * 100) + ' %'], ['Temps de préparation', r.min + ' min']].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>`; }
    return `<div class="nrv"><div class="nrvh"><button class="nib" data-rv="close" aria-label="Retour">‹</button><b class="nttl">${esc(r.name)}</b><button class="nib" data-rv="copy" aria-label="Copier le nom">⧉</button><button class="nib" data-rv="share" aria-label="Partager">⤴</button><button class="nib" data-rv="fav" aria-label="Favori">${fv ? '★' : '☆'}</button></div>
      <div class="nrvb"><div class="nphw"><img class="nphoto" src="${photo(r)}" alt="" onerror="this.remove()"><label class="nphb">📷 Changer la photo<input type="file" accept="image/*" data-rv-file hidden></label>${myPhoto(r.id) ? '<button class="nphb nphr" data-rv="phreset">↺</button>' : ''}</div><div class="nrow2"><div class="nstep2"><button data-rv="minus" aria-label="Moins">−</button><span>${n} portion${n > 1 ? 's' : ''}</span><button data-rv="plus" aria-label="Plus">+</button></div><button class="nbtn nblack" data-rv="addmeal">＋ Ajouter aux repas</button></div>
      ${r.k ? `<div class="nadaptn">🎯 Portion adaptée à ton quota : <b>${kTxt(r)}</b> de la recette de base, soit ≈ <b>${r.kcal} kcal</b> par portion.</div>` : ''}<div class="ntabs">${[['ing', 'Ingrédients'], ['prep', 'Préparation'], ['nut', 'Nutrition']].map(([k, l]) => `<button data-rv="tab:${k}" class="${RV.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>${body}</div>
      ${RV.pick ? `<div class="nsheet" data-rv="pickbg"><div class="nbox"><b>Ajouter 1 portion à…</b><div class="nmrow" style="margin-top:10px;flex-direction:column">${MEALS.map(([m, l, ico]) => `<button class="nbtn ${m === 'dej' ? 'npri' : ''}" data-rv="log:${m}">${ico} ${l}</button>`).join('')}</div></div></div>` : ''}</div>`;
  }
  function rvRender() { const root = rvR(), keep = root.querySelector('.nrvb'), y = keep ? keep.scrollTop : 0; root.className = 'nu open'; root.innerHTML = rvHTML(); const nb = root.querySelector('.nrvb'); if (nb) nb.scrollTop = y; }
  async function wakeOn() { try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch (e) { /* refusé */ } }
  function wakeOff() { try { if (wake) wake.release(); } catch (e) { /* rien */ } wake = null; }
  function closeRecipe() { wakeOff(); RV.id = null; RV.cook = null; RV.pick = false; if (rvRoot) { rvRoot.className = 'nu'; rvRoot.innerHTML = ''; } document.body.style.overflow = ''; }
  function recipeModal(id) { const rr = recipes().find(x => x.id === id); RV.id = id; RV.base = (rr && rr.base) || 1; RV.n = RV.base; RV.tab = 'ing'; RV.cook = null; RV.pick = false; document.body.style.overflow = 'hidden'; rvRender(); }
  function rvClick(e) {
    if (e.target === rvRoot && innerWidth > 900) return closeRecipe();   // clic sur le fond : on ferme
    const el = e.target.closest('[data-rv]'); if (!el) return; const a = el.dataset.rv, r = recipes().find(x => x.id === RV.id); if (!r) return;
    if (a === 'phreset') { try { localStorage.removeItem('nu-img-' + r.id); } catch (x) { /* rien */ } return rvRender(); }
    if (a === 'pickbg') { if (e.target === el) { RV.pick = false; rvRender(); } return; }
    if (a === 'close') return closeRecipe();
    if (a === 'minus') { RV.n = Math.max(1, RV.n - 1); return rvRender(); }
    if (a === 'plus') { RV.n = Math.min(24, RV.n + 1); return rvRender(); }
    if (a.startsWith('tab:')) { RV.tab = a.slice(4); return rvRender(); }
    if (a === 'fav') { const fv = FAV(); fv[r.id] = fv[r.id] > 0 ? -Date.now() : Date.now(); save(); return rvRender(); }
    if (a === 'copy') { const done = () => toast('Nom copié 📋'); if (navigator.clipboard) navigator.clipboard.writeText(r.name).then(done, () => toast('Copie impossible, appuie longuement sur le titre')); else toast('Appuie longuement sur le titre'); return; }
    if (a === 'share') { const txt = `${r.name} (${r.kcal} kcal, ${r.p} g de protéines)\n` + r.ing.map(i => `- ${ingLine(i, RV.n)} ${i[2]}`).join('\n') + '\n\n' + r.steps.map((s, k) => `${k + 1}. ${s[0]}`).join('\n'); if (navigator.share) navigator.share({ title: r.name, text: txt }).catch(() => { /* annulé */ }); else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('Recette copiée 📋')); return; }
    if (a === 'addmeal') { RV.pick = true; return rvRender(); }
    if (a.startsWith('log:')) { RV.pick = false; const meal = a.slice(4), k = today(); (J()[k] = J()[k] || []).push({ id: uid(), meal, name: r.name, kcal: r.kcal, p: r.p, c: r.c, f: r.f, src: r.id === 'bowl' ? 'bowl' : undefined, at: Date.now() }); save(); rvRender(); toast('Ajouté à ton journal ✔'); try { renderApp(); } catch (x) { /* rien */ } return; }
    if (a === 'cook') { RV.cook = 0; wakeOn(); return rvRender(); }
    if (a === 'cookend') { RV.cook = null; wakeOff(); return rvRender(); }
    if (a === 'next') { RV.cook = Math.min(r.steps.length - 1, RV.cook + 1); return rvRender(); }
    if (a === 'prev') { RV.cook = Math.max(0, RV.cook - 1); return rvRender(); }
  }
  document.addEventListener('change', e => {
    const f = e.target; if (!f.matches || !f.matches('[data-rv-file]') || !f.files[0] || !RV.id) return; const id = RV.id, fr = new FileReader();
    fr.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, 1000 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); try { localStorage.setItem('nu-img-' + id, c.toDataURL('image/jpeg', .82)); } catch (x) { toast('Photo trop lourde pour la mémoire de l’appareil'); } rvRender(); }; im.src = fr.result; };
    fr.readAsDataURL(f.files[0]);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && RV.id) closeRecipe(); });
  /* ---------- fenêtre « ajouter un aliment » ---------- */
  function addModal(meal) {
    const ml = MEALS.find(m => m[0] === meal), T = targets(), bowl = recipeFull(RECIPES[0]);
    const foods = [{ name: 'Ma portion de bowl poulet-riz', por: 'plan de la semaine', kcal: bowl.kcal, p: bowl.p, c: bowl.c, f: bowl.f, src: 'bowl' }, ...FOODS];
    queueModal(() => openModal(`<div class="nu nmod"><h2>${ml[2]} ${ml[1]}</h2>${(() => { const d = dishOf(meal); return `<div class="ndishbox">${d ? `<div><b>🍱 Ma gamelle</b><small>${esc(d.name)} · ${d.kcal} kcal · ${d.p} g prot.</small></div><button class="nbtn npri" data-nu-dishlog="${meal}">Mangé ✓</button>` : `<div><b>🍱 Mon plat de gamelles</b><small>Choisis le plat que tu prépares</small></div>`}<button class="nbtn" data-nu-dishpick="${meal}">${d ? 'Changer' : 'Choisir'}</button></div>`; })()}<button class="nbtn" data-nu-photo="${meal}" style="width:100%;margin-bottom:8px">📷 Photo d’un plat (estimer avec Claude)</button><input class="nin" id="nuQ" placeholder="Rechercher : riz, poulet, œuf, skyr…" autocomplete="off">
      <div id="nuFoods" style="max-height:42vh;overflow:auto;margin:8px 0">${foods.map((f, i) => `<button class="nfd" data-nu-food="${i}" data-meal="${meal}" data-q="${esc((f.name + ' ' + f.por).toLowerCase())}"><span>${esc(f.name)}<small>${esc(f.por)} · ${r0(f.p)} g prot.</small></span><b>${f.kcal} kcal</b></button>`).join('')}</div>
      <details><summary style="cursor:pointer;font-weight:700;margin:6px 0">Autre aliment (saisie libre)</summary>
        <form data-nu-form="${meal}" style="display:grid;gap:8px;margin-top:8px"><input class="nin" name="name" placeholder="Nom (ex. Kebab)" required maxlength="50"><div class="nmrow"><input class="nin" name="kcal" inputmode="decimal" placeholder="kcal" required><input class="nin" name="p" inputmode="decimal" placeholder="prot. (g)"></div><button class="nbtn npri" type="submit">Ajouter</button></form></details>
      <div class="nmrow" style="margin-top:10px"><button class="nbtn mclose">Fermer</button></div></div>`));
    nuFoods = foods;
  }
  let nuFoods = [];
  function dishPicker(meal) {
    const ml = MEALS.find(m => m[0] === meal), cur = DISH()[meal];
    const list = recipes().slice().sort((a, b) => (b.tags.includes('rizpoulet') ? 1 : 0) - (a.tags.includes('rizpoulet') ? 1 : 0));
    queueModal(() => openModal(`<div class="nu nmod"><h2>🍱 Plat de gamelles · ${ml[1]}</h2><p class="nmuted" style="margin:0 0 8px">Choisis ce que tu prépares : il apparaîtra dans ton ${ml[1].toLowerCase()} avec un bouton « Mangé ».</p>
      <div style="max-height:52vh;overflow:auto">${list.map(r => `<button class="nfd" data-nu-dishset="${meal}|${r.id}"><span>${r.e} ${esc(r.name)}<small>${r.min} min · ${r.p} g prot.</small></span><b>${cur === r.id ? '✓ ' : ''}${r.kcal} kcal</b></button>`).join('')}</div>
      <div class="nmrow" style="margin-top:10px">${cur ? `<button class="nbtn" data-nu-dishset="${meal}|">Retirer le plat</button>` : ''}<button class="nbtn mclose">Fermer</button></div></div>`));
  }

  /* ---------- événements ---------- */
  document.addEventListener('click', e => {
    const t = e.target, q = s => t.closest && t.closest(s); let el;
    if ((el = q('[data-nu-tab]'))) { tab = el.dataset.nuTab; lsSet('nu-tab', tab); return void renderApp(); }
    if ((el = q('[data-nu-rf]'))) { const [a, b] = el.dataset.nuRf.split(':'); if (a === 'cat') RF.cat = b; else if (a === 'kcal') RF.kcal = b; else RF.fav = b === '1'; return void refresh(); }
    if ((el = q('[data-nu-recipe]'))) return recipeModal(el.dataset.nuRecipe);
    if ((el = q('[data-nu-btab]'))) { lsSet('nu-btab', el.dataset.nuBtab); return void refresh(); }
    if ((el = q('[data-nu-adapt]'))) { adaptOn = !!el.checked; lsSet('nu-adapt', adaptOn ? '1' : '0'); return void refresh(); }
    if ((el = q('[data-nu-pick]'))) { sel = el.dataset.nuPick; lsSet('nu-sel', sel); renderApp(); window.scrollTo({ top: 0, behavior: 'smooth' }); return toast(sel === 'bowl' ? 'Retour à ton bowl 🍗' : 'Recette affichée en haut 👆'); }
    if ((el = q('[data-nu-dishpick]'))) { closeModal(); return dishPicker(el.dataset.nuDishpick); }
    if ((el = q('[data-nu-dishset]'))) { const [m, id] = el.dataset.nuDishset.split('|'); if (id) DISH()[m] = id; else delete DISH()[m]; state.settings.dishesAt = Date.now(); save(); try { closeModal(); } catch (x) { /* rien */ } refresh(); return toast(id ? 'Plat de gamelles choisi 🍱' : 'Plat retiré'); }
    if ((el = q('[data-nu-dishlog]'))) { const m = el.dataset.nuDishlog, d = dishOf(m); if (!d) return; dishLog(m, d); try { closeModal(); } catch (x) { /* pas de fenêtre ouverte */ } refresh(); return toast('Gamelle enregistrée ✔'); }
    if ((el = q('[data-nu-add]'))) return addModal(el.dataset.nuAdd);
    if ((el = q('[data-nu-del]'))) return delItem(el.dataset.nuDel);
    if (q('[data-nu-bowl]')) { const b = recipeFull(RECIPES[0]); const o = { name: 'Portion de bowl poulet-riz', kcal: b.kcal, p: b.p, c: b.c, f: b.f }; const k = today(); (J()[k] = J()[k] || []).push({ id: uid(), meal: 'dej', ...o, src: 'bowl', at: Date.now() }); save(); refresh(); return toast('Portion enregistrée ✔'); }
    if ((el = q('[data-nu-wd]'))) { const k = today(), cur = (state.habits[k] || {}).eau || 0; return setHabit('eau', Math.max(0, Math.round((cur + +el.dataset.nuWd) * 100) / 100)); }
    if ((el = q('[data-nu-wml]'))) { const inp = document.getElementById('nuWml'), ml = parseFloat(String(inp && inp.value).replace(',', '.')); if (!(ml > 0 && ml <= 5000)) return toast('Entre une quantité en ml (ex. 150)'); const k = today(), cur = (state.habits[k] || {}).eau || 0; return setHabit('eau', Math.max(0, Math.round((cur + (+el.dataset.nuWml) * ml / 250) * 100) / 100)); }
    if ((el = q('[data-nu-water]'))) { const k = today(), cur = (state.habits[k] || {}).eau || 0, v = +el.dataset.nuWater; return setHabit('eau', cur === v ? v - 2 : v); }
    if ((el = q('[data-nu-food]'))) { const f = nuFoods[+el.dataset.nuFood]; if (!f) return; const k = today(); (J()[k] = J()[k] || []).push({ id: uid(), meal: el.dataset.meal, name: f.name, kcal: r0(f.kcal), p: f.p, c: f.c, f: f.f, src: f.src, at: Date.now() }); save(); closeModal(); refresh(); return toast('Ajouté : ' + f.name + ' ✔'); }
    if ((el = q('[data-nu-logr]'))) { const [id, meal] = el.dataset.nuLogr.split('|'), r = recipes().find(x => x.id === id); if (!r) return; closeModal(); return logItem(meal, { name: r.name, kcal: r.kcal, p: r.p, c: r.c, f: r.f }); }
    if ((el = q('[data-nu-fav]'))) { const id = el.dataset.nuFav, fv = FAV(); fv[id] = fv[id] > 0 ? -Date.now() : Date.now(); save(); closeModal(); return void refresh(); }
  });
  document.addEventListener('input', e => { if (e.target.id !== 'nuQ') return; const v = e.target.value.toLowerCase().trim(); document.querySelectorAll('#nuFoods .nfd').forEach(b => { b.style.display = !v || b.dataset.q.includes(v) ? '' : 'none'; }); });
  document.addEventListener('submit', e => {
    const f = e.target.closest && e.target.closest('[data-nu-form]'); if (!f) return; e.preventDefault(); e.stopPropagation();
    const d = Object.fromEntries(new FormData(f).entries()), kcal = parseFloat(String(d.kcal).replace(',', '.')), p = parseFloat(String(d.p || '0').replace(',', '.')) || 0;
    if (!d.name.trim() || !(kcal > 0 && kcal < 5000)) return toast('Nom et calories (nombre) à remplir');
    closeModal(); logItem(f.dataset.nuForm, { name: d.name.trim(), kcal, p });
  }, true);

  /* ---------- photo d'un plat -> estimation par l'appli Claude -> ajout au repas ---------- */
  const PH = { file: null, meal: 'dej' };
  const PH_PROMPT = 'Voici la photo de mon repas. Estime les calories et les macros de ce que je vais manger (la portion visible). Réponds uniquement sur UNE ligne, au format exact : NOM DU PLAT | kcal | protéines en g | glucides en g | lipides en g. Exemple : Poulet riz brocoli | 650 | 45 | 70 | 15. Si tu hésites, donne ta meilleure estimation.';
  function parseReply(t) {
    const num = x => { const m = String(x || '').replace(',', '.').match(/\d+(\.\d+)?/); return m ? Math.round(parseFloat(m[0]) * 10) / 10 : 0; };
    const line = String(t).split(/\n/).map(x => x.replace(/[*_`]/g, '').trim()).find(x => (x.match(/\|/g) || []).length >= 2 && /\d/.test(x));
    if (line) { const p = line.split('|').map(x => x.trim()).filter((x, i, a) => !(i === 0 && x === '') && !(i === a.length - 1 && x === '')); return { name: p[0], kcal: num(p[1]), p: num(p[2]), c: num(p[3]), f: num(p[4]) }; }
    const flat = String(t).replace(/[*_`]/g, ''), g = re => { const m = flat.match(re); return m ? num(m[1]) : 0; };
    return { name: (flat.split('\n').find(x => x.trim()) || '').slice(0, 50).trim(), kcal: g(/(\d[\d\s.,]*)\s*kcal/i), p: g(/prot[ée]ines?\D{0,14}(\d+[.,]?\d*)/i), c: g(/glucides?\D{0,14}(\d+[.,]?\d*)/i), f: g(/(?:lipides?|graisses?|mati[èe]res grasses)\D{0,14}(\d+[.,]?\d*)/i) };
  }
  function photoModal(meal) {
    PH.file = null; PH.meal = meal; const ml = MEALS.find(m => m[0] === meal);
    queueModal(() => openModal(`<div class="nu nmod"><h2>📷 Photo d’un plat · ${ml[1]}</h2>
      <p class="nmuted" style="margin:0 0 10px">1. Prends ou choisis la photo · 2. Envoie-la à Claude · 3. Colle sa réponse ici.</p>
      <label class="nbtn npri" style="display:block;text-align:center;margin-bottom:10px">📷 Prendre / choisir une photo<input id="nuPhFile" type="file" accept="image/*" hidden></label>
      <div id="nuPhPrev" hidden style="margin-bottom:10px"><img id="nuPhImg" alt="" style="width:100%;max-height:200px;object-fit:cover;border-radius:14px;display:block;margin-bottom:8px">
        <div class="nmrow"><button class="nbtn npri" data-nu-phgem>✨ Analyser avec Gemini</button></div><div class="nmrow" style="margin-top:6px"><button class="nbtn" data-nu-phshare>Envoyer à Claude</button><button class="nbtn" data-nu-phcopy>Copier la demande</button></div>
        <p class="nmuted" id="nuPhMsg" style="margin:6px 0 0;font-size:13px">Gemini lit la photo et remplit les cases (clé à mettre dans le coach, « IA du coach »). Sinon, « Envoyer à Claude » ouvre le partage de l’iPhone.</p></div>
      <textarea id="nuPhReply" class="nin" rows="3" placeholder="3. Colle ici la réponse de Claude (ex. Poulet riz brocoli | 650 | 45 | 70 | 15)" style="width:100%;box-sizing:border-box"></textarea>
      <form data-nu-pform="${meal}" style="display:grid;gap:8px;margin-top:10px"><input class="nin" name="name" placeholder="Nom du plat" required maxlength="60">
        <div class="nmrow"><input class="nin" name="kcal" inputmode="decimal" placeholder="kcal" required><input class="nin" name="p" inputmode="decimal" placeholder="prot. g"><input class="nin" name="c" inputmode="decimal" placeholder="gluc. g"><input class="nin" name="f" inputmode="decimal" placeholder="lip. g"></div>
        <button class="nbtn npri" type="submit">Ajouter à ${ml[1]}</button></form>
      <div class="nmrow" style="margin-top:10px"><button class="nbtn mclose">Fermer</button></div></div>`));
  }
  const phSmall = file => new Promise(res => { const fr = new FileReader(); fr.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, 1280 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); c.toBlob(b => res(b), 'image/jpeg', .85); }; im.onerror = () => res(null); im.src = fr.result; }; fr.onerror = () => res(null); fr.readAsDataURL(file); });
  document.addEventListener('change', async e => {
    if (e.target.id !== 'nuPhFile' || !e.target.files[0]) return;
    const b = await phSmall(e.target.files[0]); if (!b) return toast('Photo illisible');
    PH.file = new File([b], 'plat.jpg', { type: 'image/jpeg' }); const img = document.getElementById('nuPhImg'); img.src = URL.createObjectURL(b); document.getElementById('nuPhPrev').hidden = false;
  });
  document.addEventListener('input', e => {
    if (e.target.id !== 'nuPhReply') return; const r = parseReply(e.target.value), f = document.querySelector('[data-nu-pform]'); if (!f) return;
    const E = f.elements; if (r.name) E.name.value = r.name; if (r.kcal) E.kcal.value = r.kcal; E.p.value = r.p || ''; E.c.value = r.c || ''; E.f.value = r.f || '';
  });
  document.addEventListener('click', async e => {
    if (e.target.closest('[data-nu-photo]')) { const m = e.target.closest('[data-nu-photo]').dataset.nuPhoto; try { closeModal(); } catch (x) { /* rien */ } return photoModal(m); }
    if (e.target.closest('[data-nu-phgem]')) {
      const key = lsGet('salle-gemini-key'), msg = document.getElementById('nuPhMsg'); if (!key) return toast('Ajoute ta clé Gemini dans le coach (« IA du coach »)'); if (!PH.file) return;
      msg.textContent = 'Analyse en cours…';
      try {
        const b64 = await new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = ko; fr.readAsDataURL(PH.file); });
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(lsGet('salle-ia-model') || 'gemini-3.5-flash-lite') + ':generateContent', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: PH_PROMPT }, { inline_data: { mime_type: 'image/jpeg', data: b64 } }] }], generationConfig: { maxOutputTokens: 300, temperature: .2 } }) });
        const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || ('erreur ' + r.status));
        const txt = ((j.candidates && j.candidates[0] && j.candidates[0].content.parts) || []).map(p => p.text || '').join('').trim();
        const ta = document.getElementById('nuPhReply'); ta.value = txt; ta.dispatchEvent(new Event('input', { bubbles: true })); msg.textContent = 'Estimation faite : vérifie les chiffres puis ajoute.';
      } catch (x) { msg.textContent = 'Analyse impossible : ' + x.message; }
      return;
    }
    if (e.target.closest('[data-nu-phcopy]')) { try { await navigator.clipboard.writeText(PH_PROMPT); toast('Demande copiée 📋'); } catch (x) { toast('Copie impossible'); } return; }
    if (e.target.closest('[data-nu-phshare]')) {
      try { if (navigator.canShare && PH.file && navigator.canShare({ files: [PH.file] })) { await navigator.share({ files: [PH.file], text: PH_PROMPT }); return; } } catch (x) { if (x && x.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(PH_PROMPT); toast('Demande copiée : ouvre Claude, colle-la et joins la photo'); } catch (x) { toast('Ouvre Claude et joins la photo'); }
    }
  });
  document.addEventListener('submit', e => {
    const f = e.target.closest && e.target.closest('[data-nu-pform]'); if (!f) return; e.preventDefault(); e.stopPropagation();
    const E = f.elements, n = k => parseFloat(String(E[k].value || '0').replace(',', '.')) || 0, kcal = n('kcal');
    if (!E.name.value.trim() || !(kcal > 0 && kcal < 5000)) return toast('Nom et calories (nombre) à remplir');
    try { closeModal(); } catch (x) { /* rien */ } logItem(f.dataset.nuPform, { name: E.name.value.trim(), kcal, p: n('p'), c: n('c'), f: n('f') });
  }, true);


  /* ---------- recette choisie : remplace le bowl en haut de l'onglet Recettes ---------- */
  const css2 = `
.nmc{border-radius:50%;background:#FCE5E2;display:flex;justify-content:center;padding-top:20px;font-size:34px;line-height:1}
.nmc.p{background:#FDEBDC}.nmc.c{background:#FCF3CF}.nmc.f{background:#E3F1FB}
body.dark .nmc{background:rgba(255,120,90,.16)}body.dark .nmc.p{background:rgba(255,160,70,.16)}body.dark .nmc.c{background:rgba(255,205,60,.15)}body.dark .nmc.f{background:rgba(70,170,255,.16)}
.nmc.s{width:100%;aspect-ratio:1;padding:0;align-items:center;flex-direction:column;justify-content:center;font-size:20px;gap:2px;text-align:center}
.nmc.s b{font-size:15px}.nmc.s small{font-size:10px;color:#6E6E73}body.dark .nmc.s small{color:#A0A3AD}
.nmtx{color:#1C1C1E}body.dark .nmtx{color:#F2F2F5}.nmmut{color:#6E6E73}body.dark .nmmut{color:#A0A3AD}
.nmopen{border:0;border-radius:14px;background:#EAF7EE;color:#1E8E44;font:700 17px/1 inherit;font-family:inherit;cursor:pointer}
body.dark .nmopen{background:rgba(47,180,90,.2);color:#7ED36A}
.nmback{border:1.5px solid #CFEAD8;border-radius:14px;background:none;color:#1E8E44;font:700 15px/1 inherit;font-family:inherit;cursor:pointer;padding:0 16px;height:42px;white-space:nowrap}
body.dark .nmback{border-color:rgba(126,211,106,.4);color:#7ED36A}
.nmlist{overflow:auto;padding-right:6px}
.nmlist .rw{display:flex;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid #EFEFF2;font-size:21px;color:#1C1C1E}
body.dark .nmlist .rw{border-color:#34363D;color:#F2F2F5}
.nmlist .rw label{flex:1;display:flex;align-items:center;gap:10px;cursor:pointer;min-width:0}
.nmlist .rw .cb{position:relative;left:auto;top:auto;flex:none;width:28px;height:28px}
.nmlist .rw span.nm{flex:1;min-width:0}.nmlist .rw b{font-weight:700;white-space:nowrap;color:#6E6E73}body.dark .nmlist .rw b{color:#A0A3AD}
.nmlist .nico{width:30px;height:30px;object-fit:contain;flex:none}
.nmsteps{overflow:auto;font-size:21px;line-height:1.5;color:#1C1C1E;display:flex;flex-direction:column;gap:10px}body.dark .nmsteps{color:#F2F2F5}
.nmsteps .nms,.nmsteps .nmk{display:flex;gap:14px;align-items:flex-start;padding:10px 14px;border-radius:16px;background:rgba(255,255,255,.7);transition:transform .25s cubic-bezier(.2,.8,.2,1),box-shadow .25s}
body.dark .nmsteps .nms,body.dark .nmsteps .nmk{background:rgba(255,255,255,.06)}
.nmsteps .nms:hover,.nmsteps .nmk:hover{transform:translateX(5px);box-shadow:0 10px 22px -14px rgba(47,180,90,.7)}
.nmsteps .nms i{flex:none;width:34px;height:34px;border-radius:50%;background:linear-gradient(180deg,#4CCB78,#2FB45A);color:#fff;font:800 17px/34px inherit;font-family:inherit;text-align:center;font-style:normal;box-shadow:0 4px 10px -3px rgba(47,180,90,.6)}
.nmsteps .nmk .e{font-size:30px;line-height:1.1;flex:none}.nmsteps .nmk b{display:block;font-size:18px}
body.phone .nmsteps{font-size:15px;gap:8px}body.phone .nmsteps .nms i{width:28px;height:28px;font-size:14px;line-height:28px}body.phone .nmsteps .nms:hover,body.phone .nmsteps .nmk:hover{transform:none}
/* survol des cartes de Nutrition : comme le reste de l'app (la carte se soulève, un halo suit la souris) */
@media(hover:hover){.nu .ncd,.nu .nrc{position:relative;transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .35s,border-color .35s}
.nu .ncd::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;transition:opacity .35s;background:radial-gradient(420px circle at var(--mx,50%) var(--my,50%),color-mix(in srgb,var(--nu-acc) 14%,transparent),transparent 60%)}
.nu .ncd:hover,.nu .nrc:hover{transform:translateY(-5px);border-color:color-mix(in srgb,var(--nu-acc) 35%,transparent);box-shadow:0 26px 50px -24px color-mix(in srgb,var(--nu-acc) 60%,transparent)}.nu .ncd:hover::after{opacity:1}}
.nmsteps div{display:flex;gap:12px;align-items:flex-start}.nmsteps i{flex:none;width:26px;height:26px;border-radius:50%;background:#2FB45A;color:#fff;font:700 15px/26px inherit;font-family:inherit;text-align:center;font-style:normal;margin-top:2px}
.nu .nrc.nsel{outline:3px solid var(--nu-acc);outline-offset:-1px}
.nu .nadapt{display:flex;gap:10px;align-items:center;margin:0 0 12px;padding:10px 14px;border:1.5px solid var(--nu-line);border-radius:14px;background:var(--nu-soft);cursor:pointer}.nu .nadapt input{width:20px;height:20px;accent-color:var(--nu-acc);flex:none}.nu .nadapt small{display:block;color:var(--nu-mut);font-weight:500;font-size:13px}.nu .nadaptn{margin:0 0 10px;padding:8px 12px;border-radius:12px;background:var(--nu-soft);font-size:14px}
body.phone .nmlist{max-height:none}.nbt{display:flex;gap:6px}.nbt button{flex:1;border:0;border-radius:12px;padding:9px 4px;font:700 13px inherit;font-family:inherit;background:#F1F2F5;color:#6E6E73}.nbt button.on{background:#EAF7EE;color:#1E8E44}body.dark .nbt button{background:#2b2c31;color:#A0A3AD}body.dark .nbt button.on{background:rgba(47,180,90,.2);color:#7ED36A}body.phone .nmlist .rw{font-size:16px;padding:8px 0}body.phone .nmlist .nico{width:26px;height:26px}
`;
  try { const sh2 = new CSSStyleSheet(); sh2.replaceSync(css2); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sh2]; } catch (e) { /* rien */ }
  const MAC = [['k', '🔥', 'kcal', r => r.kcal], ['p', '💪', 'protéines', r => r.p + ' g'], ['c', '🌾', 'glucides', r => r.c + ' g'], ['f', '💧', 'lipides', r => r.f + ' g']];
  const selRecipe = () => (sel && sel !== 'bowl' ? recipes().find(r => r.id === sel) : null);
  const shopKey = (r, i) => `r:${r.id}:${i[2]}`;
  const shopGot = r => r.ing.filter(i => shopWeek()[shopKey(r, i)]).length;
  const shopRows = r => r.ing.map(i => `<div class="rw"><label><input type="checkbox" class="cb" data-shop="${esc(shopKey(r, i))}" ${shopWeek()[shopKey(r, i)] ? 'checked' : ''}>${ico(i[3], 'nico')}<span class="nm">${esc(i[2])}</span></label><b>${qty(i[0], 1)}${i[1] ? ' ' + esc(i[1]) : ''}</b></div>`).join('');
  const stepsHTML = r => r.steps.map((s, k) => `<div><i>${k + 1}</i><span>${esc(s[0])}</span></div>`).join('');
  const macroCanvas = m => [[390, 0], [547, 1], [705, 2], [863, 3]].map(([cx, k]) => { const [cl, em, lab, fn] = MAC[k];
    return `<div class="a nmc ${cl}" style="left:${cx - 70}px;top:441px;width:140px;height:140px">${em}</div>` + CV.tx(cx, 516, fn(m), 32, { al: 'c', w: 140, fw: 700 }) + CV.tx(cx, 546, lab, 21, { al: 'c', w: 140, c: '#6E6E73' }); }).join('');
  const btabKey = () => (lsGet('nu-btab') === 'cons' ? 'cons' : 'prep');
  const keepList = r => (r.keep && r.keep.length ? r.keep : KEEP_RP);
  const keepIco = s => (/^Congélation|congeler/i.test(s) ? '❄️' : /^Frigo/.test(s) ? '🧊' : '📦');
  const keepTxt = s => { const x = s.replace(/^(Frigo|Congélation)\s*:\s*/, ''); return x.charAt(0).toUpperCase() + x.slice(1); };
  function tabBody(r, big) {
    if (btabKey() === 'cons') return keepList(r).map(s => `<div class="nmk"><span class="e">${keepIco(s)}</span><span><b>${/^Congélation|congeler/i.test(s) ? 'Congélation' : /^Frigo/.test(s) ? 'Au frigo' : 'Conseil'}</b>${esc(keepTxt(s))}</span></div>`).join('');
    return r.steps.map((s, k) => `<div class="nms"><i>${k + 1}</i><span>${esc(s[0])}</span></div>`).join('');
  }
  const bottomRecipe = () => selRecipe() || recipeFull(RECIPES[0]);
  function bottomH() {   // la boîte grandit avec son contenu : plus rien n'est coupé
    const r = bottomRecipe(), items = btabKey() === 'cons' ? keepList(r).map(s => keepTxt(s).length + 14) : r.steps.map(s => s[0].length);
    return Math.max(340, 68 + 70 + items.reduce((h, n) => h + Math.max(1, Math.ceil(n / 80)) * 33 + 30, 0));
  }
  function bottomHTML(r) {
    const key = btabKey(), H = bottomH(), TX = { prep: 303, cons: 907 }, W = 604, ac = k => key === k ? '#EE4B3E' : '#6E6E73', fw = k => key === k ? 600 : 500;
    return CV.card(303, 790, 1209, H, 'overflow:hidden;background:#F2F3F6;border-color:transparent;box-shadow:none') + CV.box(TX[key], 790, W, 68, 'border-radius:22px 22px 0 0;background:#fff') + CV.box(TX[key] + 27, 855, W - 54, 3, 'background:#EE4B3E;border-radius:2px')
      + CV.im(500, 826, 34, 34, 'ic/chef.png') + CV.tx(548, 826, 'Préparation', 26, { fw: fw('prep'), c: ac('prep'), w: 260 })
      + CV.im(1110, 826, 26, 34, 'ic/fridge.png') + CV.tx(1150, 826, 'Conservation', 26, { fw: fw('cons'), c: ac('cons'), w: 240 })
      + ['prep', 'cons'].map(k => `<button class="a" data-nu-btab="${k}" style="left:${TX[k]}px;top:790px;width:${W}px;height:68px;background:none;border:0;cursor:pointer"></button>`).join('')
      + `<div class="a nmsteps" style="left:343px;top:880px;width:1140px;height:${H - 100}px">${tabBody(r)}</div>`;
  }
  function canvasFix(html, r, bowl) {
    const tp = document.createElement('template'); tp.innerHTML = html;
    [...tp.content.children].forEach(el => { const top = parseFloat(el.style.top), left = parseFloat(el.style.left); if (isNaN(top) || isNaN(left) || left < 303) return;
      if (top >= 785 || (r ? top >= 105 && top <= 680 : top >= 441 && top <= 581 && left < 960)) el.remove(); });
    let add;
    if (!r) add = macroCanvas(bowl) + bottomHTML(bowl);
    else {
      const long = r.name.length > 30;
      add = CV.card(303, 105, 647, 565) + CV.tx(321, 143, esc(r.name), long ? 26 : 30, { fw: 600, w: 600, clip: true })
        + CV.box(321, 178, 611, 252, 'border-radius:18px;overflow:hidden', `<img src="${photo(r)}" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center 45%;display:block">`)
        + macroCanvas(r)
        + CV.tx(321, 611, `⏱ ${r.min} min${r.k ? ' · 🎯 ' + kTxt(r) : ''}`, 24, { fw: 600, c: '#8E8E93', w: 250 }) + CV.tx(932, 611, `🍽️ Valeurs pour 1 portion${r.est ? ' · estimé' : ''}`, 22, { al: 'r', fw: 600, c: '#8E8E93', w: 380 })
        + `<button class="a nmopen" data-nu-recipe="${r.id}" style="left:321px;top:628px;width:611px;height:34px;font-size:16px">📖 Ouvrir la fiche : portions, ajouter aux repas, mode cuisine</button>`
        + CV.card(973, 105, 539, 565) + CV.ic(996, 143, 36, 'cart', '#1C1C1E') + CV.tx(1051, 138, 'Liste de courses', 30, { fw: 600, w: 300 }) + CV.tx(1051, 168, `pour ${r.base || 1} portion${(r.base || 1) > 1 ? 's' : ''} (quantités à acheter)`, 17, { fw: 500, c: '#8E8E93', w: 420 })
        + CV.tx(1493, 143, `${shopGot(r)} / ${r.ing.length}`, 28, { al: 'r', w: 160, fw: 700, c: '#EE4B3E' })
        + `<div class="a nmlist" style="left:996px;top:192px;width:493px;height:466px">${shopRows(r)}</div>`
        + bottomHTML(r) + `<button class="a nmback" data-nu-pick="bowl" style="left:1330px;top:30px">↩ Revenir à mon bowl</button>`;
    }
    return tp.innerHTML + add;
  }
  const phMacros = m => `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">${MAC.map(([cl, em, lab, fn]) => `<div class="nmc s ${cl}"><span>${em}</span><b class="nmtx">${fn(m)}</b><small>${lab}</small></div>`).join('')}</div>`;
  function phRecipe(r) {
    return `<div class="pc"><div class="pr" style="justify-content:space-between;align-items:flex-start;gap:8px"><div class="pt nmtx">${esc(r.name)}</div><button class="nmopen" data-nu-recipe="${r.id}" style="flex:none;padding:0 14px;height:34px;font-size:14px">Fiche ›</button></div>
      <div style="height:170px;border-radius:14px;overflow:hidden;margin-bottom:10px"><img src="${photo(r)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block"></div>${phMacros(r)}
      <div class="pr nmmut" style="justify-content:space-between;margin-top:12px;font-weight:700"><span>⏱ ${r.min} min</span><span>🍽️ Valeurs pour 1 portion${r.est ? ' · estimé' : ''}</span></div>
      <button class="nmback" data-nu-pick="bowl" style="width:100%;margin-top:12px;height:38px">↩ Revenir à mon bowl</button></div>
      <div class="pc"><div class="pr" style="justify-content:space-between"><div><div class="pt" style="margin:0">Liste de courses</div><div class="nmmut" style="font-size:12px">pour ${r.base || 1} portion${(r.base || 1) > 1 ? 's' : ''}</div></div><b style="color:#EE4B3E">${shopGot(r)} / ${r.ing.length}</b></div><div class="nmlist" style="margin-top:6px">${shopRows(r)}</div></div>`;
  }
  document.addEventListener('pointermove', e => { const c = e.target.closest && e.target.closest('.nu .ncd'); if (!c) return; const r = c.getBoundingClientRect(); c.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%'); c.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%'); }, { passive: true });
  /* ---------- branchements : PC (maquette) et téléphone ---------- */
  const vn0 = viewNutrition;
  viewNutrition = function () { if (tab === 'resume') return ''; const r = selRecipe(); return canvasFix(vn0.apply(this, arguments), r, recipeFull(RECIPES[0])) + `<div class="a nu" style="left:907px;top:30px;transform:translateX(-50%)">${seg()}</div>`; };
  Object.defineProperty(VIEWS2.nutrition, 'H', { get() { return tab === 'resume' ? 0 : 790 + bottomH() + 40; }, configurable: true });
  EXTRAS.nutrition = () => {
    if (innerWidth <= 900) return tab === 'resume' ? '' : `<div class="nu" style="margin:6px 0 16px">${recettesHTML()}</div>`;
    if (tab === 'resume') return `${CV.tx(305, 58, 'Nutrition', 50, { fw: 800, w: 400, ls: -.02 })}<div class="a nu" style="left:907px;top:30px;transform:translateX(-50%)">${seg()}</div><div class="nu" style="padding:122px 0 40px 303px;width:1512px;box-sizing:border-box">${resumeHTML()}</div>`;
    return `<div class="nu" style="margin:24px 0 40px 303px;width:1209px"><h3 style="font-size:26px;margin:0 0 6px;font-weight:800">Recettes</h3><p class="nmuted" style="margin:0 0 12px">Ton plat de la semaine est juste au-dessus. Voici d’autres idées, riz + poulet d’abord.</p>${recettesHTML()}</div>`;
  };
  if (typeof PHONE_VIEWS !== 'undefined') {
    const pn0 = PHONE_VIEWS.nutrition;
    PHONE_VIEWS.nutrition = function () {
      const bar = `<div class="nu" style="margin:0 0 12px">${seg()}</div>`;
      if (tab === 'resume') return PH_HEAD('Nutrition') + bar + `<div class="nu">${resumeHTML()}</div>`;
      const h = pn0.apply(this, arguments), parts = h.split('<div class="pc"'), r = selRecipe();
      if (parts.length < 5) { const i = h.indexOf('<div class="pc"'); return i < 0 ? bar + h : h.slice(0, i) + bar + h.slice(i); }
      if (!r) return parts[0] + bar + '<div class="pc"' + parts[1].replace(/<div style="display:grid;grid-template-columns:repeat\(4,1fr\);gap:6px;text-align:center">[\s\S]*?<\/div><\/div><\/div><\/div>(?=<div class="pr" style="justify-content:space-between;margin-top:12px)/, phMacros(recipeFull(RECIPES[0]))) + parts.slice(2).map(x => '<div class="pc"' + x).join('');
      return parts[0] + bar + phRecipe(r) + '<div class="pc"' + parts[3] + `<div class="pc"><div class="nbt">${[['prep', 'Préparation'], ['cons', 'Conservation']].map(([k, l]) => `<button data-nu-btab="${k}" class="${btabKey() === k ? 'on' : ''}">${l}</button>`).join('')}</div><div class="nmsteps" style="font-size:14px;margin-top:10px">${tabBody(r)}</div></div>`;
    };
  }
  { const rp = renderPhone; renderPhone = function () { const y = window.scrollY, same = view === lastView; const r = rp.apply(this, arguments); lastView = view; if (same) window.scrollTo(0, y); return r; }; }
  { const ra = renderApp; renderApp = function () { const r = ra.apply(this, arguments); lastView = view; return r; }; }
})();
