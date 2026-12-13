// Winter Arc · widget iPhone « Ta prochaine étape » (Scriptable)
// Ce petit lanceur télécharge à chaque fois la dernière version du widget :
// tu n'as plus jamais besoin de recopier le code. Ton lien et tes réglages sont déjà remplis.
// Ne partage pas ce script : il contient ta clé.
//
// Dans les réglages du widget (appui long → Modifier le widget) :
//   Script : Winter arc   ·   When Interacting : Run Script   → toucher le widget ouvre ton app ici.

const LIEN = "__LIEN__";
const REGLAGES = __REGLAGES__;
const SOURCE = "__SOURCE__";

const fm = FileManager.local();
const COPIE = fm.joinPath(fm.documentsDirectory(), "objectif-salle-widget.js");
let code = null;
try {
  const r = new Request(SOURCE + "?v=" + Date.now());
  r.timeoutInterval = 15;
  const texte = await r.loadString();
  if (texte.includes("async function construire")) { code = texte; fm.writeString(COPIE, texte); }
} catch (e) { console.log("Hors ligne, j'utilise la dernière version gardée : " + e); }
if (!code && fm.fileExists(COPIE)) code = fm.readString(COPIE);
if (!code) throw new Error("Lance le widget une première fois avec internet.");

code = code.replace('"__LIEN__"', () => JSON.stringify(LIEN)).replace("__REGLAGES__", () => JSON.stringify(REGLAGES));
try {
  const Asynchrone = Object.getPrototypeOf(async function () {}).constructor;
  await new Asynchrone(code)();
} catch (e) {
  if (!/Function|eval|unsafe/i.test(String(e))) throw e;
  // si le code dynamique est refusé : on passe par un module Scriptable
  const MODULE = fm.joinPath(fm.documentsDirectory(), "objectif-salle-module.js");
  fm.writeString(MODULE, "module.exports = async function () {\n" + code + "\n};");
  await importModule(MODULE)();
}
