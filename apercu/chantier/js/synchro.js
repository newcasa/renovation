/* Synchronisation d'un plan entre appareils (téléphone ↔ PC) : le plan est rangé sur le serveur Supabase
   sous un code secret ; seul qui connaît le code (le lien « 🔄 Synchroniser ») peut le lire ou l'écrire. */
import { configServeur } from "../../js/donnees.js?v=202612121450";

export function nouveauCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", o = new Uint8Array(32);
  crypto.getRandomValues(o);
  return Array.from(o, x => A[x % A.length]).join("");
}
async function rpc(nom, corps) {
  const cfg = await configServeur();
  if (!cfg) { const e = new Error("serveur"); e.horsLigne = true; throw e; }
  const h = { apikey: cfg.key, "Content-Type": "application/json" };
  if (!/^sb_/.test(cfg.key)) h.Authorization = "Bearer " + cfg.key;
  let r;
  try { r = await fetch(cfg.url.replace(/\/$/, "") + "/rest/v1/rpc/" + nom, { method: "POST", headers: h, body: JSON.stringify(corps), cache: "no-store" }); }
  catch (e) { e.horsLigne = true; throw e; }
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    const e = new Error(r.status + " " + t.slice(0, 200));
    e.absent = r.status === 404 || /does not exist|Could not find the function|PGRST202/i.test(t);
    throw e;
  }
  return r.json();
}
export const lireServeur = (code, connues = []) => rpc("valou_plan_lire", { p_code: code, p_connues: connues });
export const ecrireServeur = (code, plan, photos, base) => rpc("valou_plan_ecrire", { p_code: code, p_plan: plan, p_photos: photos, p_base: base });
