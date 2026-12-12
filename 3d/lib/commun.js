/* Valou 3D (hoono.be/3d/) : le module Plan & 3D, à part de Valou.
   Ce petit fichier remplace ce que le module prenait dans Valou (noms de stockage, dossier, réglages du serveur). */
export const VERSION = (typeof document !== "undefined" && document.documentElement.dataset.version) || "complete";
export const DEMO_DIR = new URL("../", import.meta.url).href; // le dossier 3d/ (i18n-it.json)
export const RACINE = new URL("../../", import.meta.url).href; // racine du site
/* mêmes noms de stockage qu'avant : les plans déjà faits sur l'appareil restent là */
export const cle = k => (VERSION === "complete" ? k : `${k}__${VERSION}`);
/* le module ne touche plus aux maisons de Valou */
export const lireMaisons = () => [];
export const ecrireMaisons = () => {};
let cfg;
export function configServeur() {
  if (cfg === undefined) cfg = fetch(RACINE + "kozi-config.json", { cache: "no-cache" }).then(r => (r.ok ? r.json() : null)).then(c => (c && c.url && c.key ? c : null)).catch(() => null);
  return cfg;
}
