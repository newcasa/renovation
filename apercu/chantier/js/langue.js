/* Valou — Chantier : français / italien, avec le même dictionnaire que l'aperçu (../i18n-it.json).
   Même principe que l'aperçu : un MutationObserver traduit les textes et les attributs affichés ;
   les nombres sont remplacés par {n} dans les clés. */
import { cle } from "../../js/chemins.js?v=202612121800";

let langue = "fr", DICO = null, obs = null, base = "", rappel = null;
try { langue = localStorage.getItem(cle("valou_langue")) === "it" ? "it" : "fr"; } catch (e) {}
const NUM = /\d(?:\d|[  ](?=\d)|[.,](?=\d)| (?=\d{3}(?!\d)))*/g;
function texte(v) {
  const t = v.replace(/\s+/g, " ").trim();
  if (!t || !DICO) return null;
  let r = DICO[t];
  if (r == null) { const nums = t.match(NUM); if (!nums) return null; const k = DICO[t.replace(NUM, "{n}")]; if (k == null) return null; let i = 0; r = k.replace(/\{n\}/g, () => nums[i++] ?? ""); }
  if (r === t) return null;
  return v.match(/^\s*/)[0] + r + v.match(/\s*$/)[0];
}
function arbre(n) {
  if (langue !== "it" || !DICO || !n) return;
  if (n.nodeType === 3) { const r = texte(n.nodeValue); if (r != null) n.nodeValue = r; return; }
  if (n.nodeType !== 1) return;
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), L = [];
  let x;
  while ((x = w.nextNode())) { const pe = x.parentElement; if (pe && pe.tagName !== "SCRIPT" && pe.tagName !== "STYLE") L.push(x); }
  L.forEach(x => { const r = texte(x.nodeValue); if (r != null) x.nodeValue = r; });
  [n, ...n.querySelectorAll("[placeholder],[aria-label],[title],[alt]")].forEach(e => ["placeholder", "aria-label", "title", "alt"].forEach(a => { const v = e.getAttribute && e.getAttribute(a); if (v) { const r = texte(v); if (r != null) e.setAttribute(a, r); } }));
}
function suivre() {
  if (obs) { obs.disconnect(); obs = null; }
  document.documentElement.lang = langue;
  if (langue !== "it" || !DICO) return;
  arbre(document.body);
  obs = new MutationObserver(L => {
    obs.disconnect();
    L.forEach(x => (x.type === "characterData" ? arbre(x.target) : x.addedNodes.forEach(arbre)));
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true });
}
function charger() {
  if (langue !== "it" || DICO) { suivre(); return Promise.resolve(); }
  return fetch(base + "i18n-it.json", { cache: "no-cache" }).then(r => r.json()).then(d => { DICO = d; suivre(); }).catch(() => {});
}
/* traduit un texte isolé (pour les images dessinées en 3D, qui ne sont pas du texte de la page) */
export const tr = t => (langue === "it" && DICO && texte(t)) || t;
export const langueActive = () => langue;
export function activerLangue(dossier, apres) { base = dossier; rappel = apres; return charger(); }
export function changerLangue() {
  langue = langue === "it" ? "fr" : "it";
  try { localStorage.setItem(cle("valou_langue"), langue); } catch (e) {}
  charger().then(() => rappel && rappel());
}
export const boutonLangue = () => `<button class="lang-btn" data-action="langue" aria-label="Langue : français ou italien"><span class="${langue === "fr" ? "on" : ""}">FR</span><span class="${langue === "it" ? "on" : ""}">IT</span></button>`;
