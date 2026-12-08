/* Tests du modèle Chantier : node --test apercu/chantier/tests/modele.test.mjs */
import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../js/modele.js";

test("m² d'une face de mur : longueur × hauteur moins les ouvertures", () => {
  const P = M.nouveauProjet();
  const mur = M.creer("mur", "n0", { a: [0, 0], b: [4, 0], ep: 0.2 }, "existant");
  P.elements.push(mur);
  assert.equal(M.r2(M.surfaceFace(P, mur, "A")), 10); // 4 × 2,5
  P.elements.push(M.creer("fenetre", "n0", { mur: mur.id, t: 2, l: 1, h: 1, b: 1 }));
  assert.equal(M.r2(M.surfaceFace(P, mur, "A")), 9);
  /* seulement une partie : de 0 à 2 m, jusqu'à 1,2 m de haut */
  mur.faces.A = { statut: "a_refaire", t0: 0, t1: 2, h0: 0, h1: 1.2 };
  assert.equal(M.r2(M.surfaceFace(P, mur, "A")), M.r2(2 * 1.2 - 0.5 * 0.2));
});

test("les côtés communs de deux pièces ne donnent qu'un mur", () => {
  const segs = M.fusionnerSegments([{ a: [0, 0], b: [4, 0] }, { a: [4, 0], b: [2, 0] }, { a: [3, 0], b: [6, 0] }], [[1, 0, 2, 0]]);
  assert.deepEqual(segs.map(s => [s.a, s.b].map(p => p.map(M.r2))), [[[0, 0], [1, 0]], [[2, 0], [6, 0]]]);
});

test("reprendre une maison de Valou : murs, pièces, ouvertures, escaliers, niveaux", () => {
  const P = M.depuisMaison({ id: "m", adresse: "Rue X", pieces: [{ nom: "Living", plan: { e: 0, pts: [[0, 0], [6, 0], [6, 5], [0, 5]] } }, { nom: "Chambre", plan: { e: 1, l: 4, p: 3, x: 0, y: 0 } }],
    planContours: { 0: [[0, 0], [6, 0], [6, 5], [0, 5]] }, planOuvertures: { 0: [{ t: "fenetre", x: 3, y: 0, l: 2 }] }, planEscaliers: { 0: [{ ligne: [[1, 1], [3, 1]], larg: 0.9 }] } });
  assert.equal(P.niveaux.length, 2);
  const murs = P.elements.filter(e => e.type === "mur" && e.niveau === "n0");
  assert.equal(murs.length, 4);
  assert.ok(murs.every(m => m.geo.ep === 0.3));
  assert.equal(P.elements.filter(e => e.type === "fenetre").length, 1);
  assert.equal(P.elements.filter(e => e.type === "escalier").length, 1);
});

test("la liste des travaux : quantités et m², jamais de prix", () => {
  const P = M.exemple();
  const L = M.listeTravaux(P);
  assert.ok(L.length > 10);
  assert.ok(L.every(l => !("prix" in l) && !/€/.test(JSON.stringify(l))));
  assert.ok(L.some(l => l.metier === "plafonnage" && l.unite === "m²"));
  assert.ok(L.some(l => l.libelle === "Mur à abattre"));
  const J = M.exportJSON(P);
  assert.equal(J.format, "valou-chantier");
});

test("annuler / rétablir", () => {
  const h = M.historique();
  let P = M.nouveauProjet();
  h.noter(P); P.elements.push(M.creer("prise", "n0", { x: 1, y: 1 }));
  P = h.annuler(P); assert.equal(P.elements.length, 0);
  P = h.retablir(P); assert.equal(P.elements.length, 1);
});

test("allonger un mur emporte le mur relié", () => {
  const P = M.nouveauProjet();
  const a = M.creer("mur", "n0", { a: [0, 0], b: [4, 0] }), b = M.creer("mur", "n0", { a: [4, 0], b: [4, 3] });
  P.elements.push(a, b);
  M.changerLongueur(a, 5, P);
  assert.deepEqual(b.geo.a, [5, 0]);
});
