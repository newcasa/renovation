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

test("lecture du plan : pièces, murs, ouvertures, pièce à vérifier, photo calée même tournée", () => {
  const P = M.nouveauProjet();
  const pts = L => L.map(([x, y]) => ({ x, y }));
  const lu = { lisible: true, cotes_lues: true, doutes: ["porte estimée"], contour_photo: pts([[0.1, 0.875], [0.9, 0.875], [0.9, 0.125], [0.1, 0.125]]),
    niveaux: [{ etage: 0, contour: pts([[0, 0], [8, 0], [8, 6], [0, 6]]), escaliers: [], ouvertures: [{ type: "fenetre", x: 2, y: 0, largeur: 1.8 }],
      pieces: [{ nom: "Séjour", type: "standard", points: pts([[0, 0], [4, 0], [4, 6], [0, 6]]), sol_m2: 24 }, { nom: "Bureau", type: "standard", points: pts([[4, 0], [8, 0], [8, 6], [4, 6]]), sol_m2: 12 }] }] };
  const r = M.depuisLecture(P, [{ lu, photo: "ph", etage: 0 }]);
  assert.equal(r.pieces, 2);
  assert.equal(r.ouvertures, 1);
  assert.equal(r.aVerifier, 1); // Bureau : 24 m² dessinés pour 12 écrits
  assert.ok(r.murs >= 5);
  const c = M.calerFond(r.fonds[0].contour, r.fonds[0].contourPhoto);
  assert.deepEqual([c.tour, c.x, c.y, c.w, c.h], [0, -1, -1, 10, 8]);
  /* la même photo prise avec la rue à gauche : un quart de tour */
  const tourne = r.fonds[0].contourPhoto.map(([a, b]) => [1 - b, a]);
  const c2 = M.calerFond(r.fonds[0].contour, tourne);
  assert.deepEqual([c2.tour, c2.x, c2.y, c2.w, c2.h], [1, -1, -1, 10, 8]);
});

test("couper un mur : deux morceaux, la fenêtre va sur le bon", () => {
  const P = M.nouveauProjet("t"), n = P.niveaux[0].id;
  const m = M.creer("mur", n, { a: [0, 0], b: [6, 0], ep: 0.2 });
  const f = M.creer("fenetre", n, { mur: m.id, t: 4.5 });
  P.elements.push(m, f);
  const k = M.couperMur(P, m.id, 2);
  assert.deepEqual(m.geo.b, [2, 0]);
  assert.deepEqual(k.geo.a, [2, 0]);
  assert.deepEqual(k.geo.b, [6, 0]);
  assert.equal(f.geo.mur, k.id);
  assert.equal(f.geo.t, 2.5);
  assert.equal(M.couperMur(P, m.id, 0.05), null);
});

test("escalier lu avec 2 quarts tournants : les coudes sont gardés", () => {
  const P = M.nouveauProjet("t");
  P.niveaux = []; P.elements = [];
  const r = M.depuisLecture(P, [{ lu: { lisible: true, cotes_lues: true, largeur: 10, profondeur: 8, doutes: [], niveaux: [{ etage: 0, contour: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 8 }, { x: 0, y: 8 }], ouvertures: [], pieces: [], escaliers: [{ ligne: [{ x: 9.5, y: 2 }, { x: 9.5, y: 5 }, { x: 9.5, y: 7.5 }, { x: 6.5, y: 7.5 }, { x: 6.5, y: 5 }], largeur: 0.9 }] }] }, photo: "x", etage: null }]);
  const e = P.elements.find(x => x.type === "escalier");
  assert.ok(r);
  assert.deepEqual(e.geo.via, [[9.5, 7.5], [6.5, 7.5]]); // le point aligné (9,5 ; 5) est retiré
  assert.equal(M.longueurLigne(M.ligneEscalier(e)), 11);
  M.deplacer(e, 1, 0);
  assert.deepEqual(e.geo.via[0], [10.5, 7.5]);
  const s = M.creer("escalier", P.niveaux[0].id, { a: [0, 0], b: [4, 0], larg: 0.9 });
  M.ajouterTournant(s);
  assert.deepEqual(s.geo.via, [[2, 0]]);
  assert.deepEqual(s.geo.b, [2, 2]);
  M.retirerTournant(s);
  assert.equal(s.geo.via, undefined);
});

test("mode Ma maison : la maison seule, sans les travaux", () => {
  const P = M.nouveauProjet("t"), n = P.niveaux[0].id;
  const m = M.creer("mur", n, { a: [0, 0], b: [4, 0], ep: 0.2 }, "a_supprimer");
  m.faces.A = { statut: "a_refaire" };
  const neuf = M.creer("mur", n, { a: [0, 2], b: [4, 2], ep: 0.1 }, "a_creer"); neuf.travaux = true;
  const f = M.creer("fenetre", n, { mur: neuf.id, t: 1 }); f.travaux = true;
  P.elements.push(m, neuf, f);
  const Q = M.vueMaison(P);
  assert.equal(Q.elements.length, 1);
  assert.equal(Q.elements[0].statut, "existant");
  assert.deepEqual(Q.elements[0].faces, {});
  assert.equal(P.elements.length, 3); // le projet n'est pas touché
  assert.equal(M.modeDe(P), "travaux");
  assert.equal(M.modeDe(M.nouveauProjet("x")), "maison");
});

test("deux pièces côte à côte : une seule cloison avec toute l'épaisseur", () => {
  const P = M.nouveauProjet("t");
  P.niveaux = []; P.elements = [];
  const pc = (nom, x0, x1) => ({ nom, type: "sejour", points: [{ x: x0, y: 0 }, { x: x1, y: 0 }, { x: x1, y: 8 }, { x: x0, y: 8 }], sol_m2: (x1 - x0) * 8 });
  M.depuisLecture(P, [{ lu: { lisible: true, cotes_lues: true, largeur: 10, profondeur: 8, doutes: [], niveaux: [{ etage: 0, contour: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 8 }, { x: 0, y: 8 }], ouvertures: [{ type: "porte", x: 6, y: 3, largeur: 0.8 }], escaliers: [], pieces: [pc("Living", 0, 5.95), pc("Hall", 6.05, 10)] }] }, photo: "x", etage: null }]);
  const murs = P.elements.filter(e => e.type === "mur");
  const cl = murs.filter(m => Math.abs(m.geo.a[0] - m.geo.b[0]) < 0.01 && m.geo.a[0] > 5 && m.geo.a[0] < 7);
  assert.equal(cl.length, 1, "une seule cloison entre les deux pièces");
  assert.equal(cl[0].geo.a[0], 6);
  assert.equal(cl[0].geo.ep, 0.2);
  const porte = P.elements.find(e => e.type === "porte");
  assert.equal(porte.geo.mur, cl[0].id);
  assert.equal(M.mursDoubles(P, P.niveaux[0].id).length, 0);
});

test("pas de fusion quand une pièce est entre les deux murs (placard)", () => {
  const P = M.nouveauProjet("t"), n = P.niveaux[0].id;
  P.elements.push(M.creer("mur", n, { a: [0, 0], b: [0, 4], ep: 0.1 }), M.creer("mur", n, { a: [0.4, 0], b: [0.4, 4], ep: 0.1 }));
  const pl = M.creer("piece", n, { pts: [[0, 0], [0.4, 0], [0.4, 4], [0, 4]] }); P.elements.push(pl);
  assert.equal(M.mursDoubles(P, n).length, 0);
  P.elements = P.elements.filter(e => e !== pl);
  assert.equal(M.fusionnerMursDoubles(P, n, { seul: "*" }), 1);
  const m = P.elements.filter(e => e.type === "mur");
  assert.equal(m.length, 1);
  assert.equal(m[0].geo.ep, 0.5);
  assert.deepEqual([m[0].geo.a, m[0].geo.b], [[0.2, 0], [0.2, 4]]);
});

test("escalier avec palier : marches, hauteur du palier, pièce posée dessus", () => {
  const P = M.nouveauProjet();
  P.niveaux.push({ id: "n1", e: 1, nom: "Étage 1", h: 2.5 });
  const esc = M.creer("escalier", "n0", { a: [0, 0], via: [[0, 2]], b: [2, 2], larg: 0.9, marches: 15, palier: 0, marchesPalier: 6, mat: "bois", matPalier: "carrelage" }, "existant");
  const wc = M.creer("piece", "n0", { pts: [[0.5, 2.5], [1.5, 2.5], [1.5, 3.5], [0.5, 3.5]] }, "existant");
  wc.nom = "WC"; wc.geo.surPalier = esc.id;
  P.elements.push(esc, wc);
  const pr = M.profilEscalier(P, esc);
  assert.equal(pr.n, 15);
  assert.equal(pr.palier.nP, 6);
  assert.ok(Math.abs(pr.palier.z - 6 * 2.7 / 15) < 1e-9);
  /* sur le palier, la hauteur est celle du palier ; en haut, celle de l'étage */
  assert.ok(Math.abs(pr.hauteur(2) - pr.palier.z) < 1e-9);
  assert.ok(Math.abs(pr.hauteur(pr.Ltot - 0.01) - 2.7) < 1e-9);
  assert.ok(Math.abs(M.solPiece(P, wc) - pr.palier.z) < 1e-9);
  assert.ok(Math.abs(M.hauteurSol(P, "n0", [1, 3]) - pr.palier.z) < 1e-9);
  assert.equal(M.hauteurSol(P, "n0", [5, 5]), 0);
  assert.match(M.detailEscalier(P, esc), /15 marches en bois.*palier en carrelage après 6 marches/);
  M.retirerTournant(esc);
  assert.equal(esc.geo.palier, undefined);
  assert.equal(M.solPiece(P, wc), 0);
});

test("la porte d'une pièce posée sur un palier monte avec elle", () => {
  const P = M.nouveauProjet();
  const esc = M.creer("escalier", "n0", { a: [0.5, 0], via: [[0.5, 2]], b: [2.5, 2], larg: 0.9, marches: 15, palier: 0, marchesPalier: 6 }, "existant");
  const mur = M.creer("mur", "n0", { a: [0, 2.6], b: [3, 2.6], ep: 0.1 }, "existant");
  const wc = M.creer("piece", "n0", { pts: [[0, 2.65], [3, 2.65], [3, 4], [0, 4]] }, "existant");
  wc.geo.surPalier = esc.id;
  const porte = M.creer("porte", "n0", { mur: mur.id, t: 0.6 }, "existant");
  const autre = M.creer("porte", "n0", { mur: mur.id, t: 2.4 }, "existant");
  P.elements.push(esc, mur, wc, porte, autre);
  const z = M.profilEscalier(P, esc).palier.z;
  assert.ok(Math.abs(M.baseOuverture(P, porte) - z) < 1e-9);
  assert.ok(Math.abs(M.trousDuMur(P, mur)[0].z0 - z) < 1e-9);
  delete wc.geo.surPalier;
  assert.equal(M.baseOuverture(P, porte), 0);
});

test("hauteur d'un coin partagé et longueur d'une cloison en chaîne", () => {
  const P = M.nouveauProjet();
  const w1 = M.creer("mur", "n0", { a: [0, 0], b: [2, 0], ep: 0.1 }, "existant");
  const w2 = M.creer("mur", "n0", { a: [2, 0], b: [2, 3], ep: 0.1 }, "existant");
  P.elements.push(w1, w2);
  M.changerHauteurCoin(P, "n0", [2, 0], 1.2);
  assert.deepEqual(M.hauteursMur(P, w1), [2.5, 1.2]);
  assert.deepEqual(M.hauteursMur(P, w2), [1.2, 2.5]);
  assert.equal(M.hauteurMur(P, w1), 2.5);
  /* chaîne ouverte : la suite se décale en gardant sa longueur */
  M.allongerMur(P, w1, 3);
  assert.deepEqual(w1.geo.b, [3, 0]);
  assert.deepEqual([w2.geo.a, w2.geo.b], [[3, 0], [3, 3]]);
});

test("un mur extérieur ajusté sur un niveau l'est aussi aux autres", () => {
  const P = M.nouveauProjet();
  P.niveaux.push({ id: "n1", e: 1, nom: "Étage 1", h: 2.5 }, { id: "nm1", e: -1, nom: "Cave", h: 2 });
  const carre = nid => [[0, 0], [8, 0], [8, 6], [0, 6]].map((p, i, T) => { const w = M.creer("mur", nid, { a: p, b: T[(i + 1) % 4], ep: 0.3 }, "existant"); w.exterieur = true; return w; });
  const R = carre("n0"), E = carre("n1"), C = carre("nm1");
  P.elements.push(...R, ...E, ...C);
  /* la façade de droite (x = 8) recule à x = 8,4 au rez */
  const avant = M.photoExterieurs(P);
  M.deplacer(R[1], 0.4, 0); M.deplacerBout(P, R[1], "a", R[1].geo.a); M.deplacerBout(P, R[1], "b", R[1].geo.b);
  R[0].geo.b = [...R[1].geo.a]; R[2].geo.a = [...R[1].geo.b];
  assert.equal(M.propagerExterieurs(P, avant), 2);
  [E, C].forEach(N => {
    assert.deepEqual([N[1].geo.a, N[1].geo.b], [[8.4, 0], [8.4, 6]]);
    assert.deepEqual(N[0].geo.b, [8.4, 0]);
    assert.deepEqual(N[2].geo.a, [8.4, 6]);
  });
});

test("un grenier reprend les murs extérieurs et crée sa pièce", () => {
  const Q = M.nouveauProjet("L"); const n = Q.niveaux[0].id;
  const pts = [[0,0],[10,0],[10,4],[6,4],[6,9],[0,9]];
  pts.forEach((p,i)=>Q.elements.push(M.creer("mur", n, {a:p, b:pts[(i+1)%pts.length], ep:0.3}, "existant")));
  Q.elements.push(M.creer("mur", n, {a:[3,0], b:[3,9], ep:0.1}, "existant"));
  const g = M.ajouterNiveau(Q, false, "combles");
  assert.ok(M.remplirGrenier(Q, g.id));
  const els = M.duNiveau(Q, g.id);
  assert.equal(els.filter(e => e.type === "mur").length, 6);
  const pc = els.find(e => e.type === "piece");
  assert.equal(pc.nom, "Grenier");
  assert.deepEqual(pc.geo.pts[0], [0.15, 0.15]);
  assert.ok(!M.remplirGrenier(Q, g.id));
});

test("le tour extérieur supporte des murs mal recollés et un mur manquant", () => {
  const essai = segs => { const Q = M.nouveauProjet("x"), n = Q.niveaux[0].id; segs.forEach(([a, b, e]) => Q.elements.push(M.creer("mur", n, { a, b, ep: e || 0.3 }, "existant"))); return M.contourExterieur(Q, n).pts; };
  assert.equal(essai([[[0.1,0],[8,0]],[[8.12,0.1],[8.1,6]],[[8,6.05],[0.2,6]],[[0,5.9],[0,0.2]],[[4,0],[4,5.95],0.1]]).length, 4);
  assert.deepEqual(essai([[[0,0],[10,0]],[[10,0],[10,4]],[[10,4],[6,4]],[[6,4],[6,9]],[[6,9],[0,9]],[[0,9],[0,0]],[[3,0.15],[3,8.9],0.1],[[6,2],[10,2],0.1]]), [[0,0],[10,0],[10,4],[6,4],[6,9],[0,9]]);
  assert.deepEqual(essai([[[0,0],[8,0]],[[8,0],[8,6]],[[8,6],[0,6]],[[4,0],[4,6],0.1]]), [[0,0],[8,0],[8,6],[0,6]]);
});

test("un étage se glisse au-dessus du niveau choisi, sous le grenier", () => {
  const Q = M.nouveauProjet("x"), rez = Q.niveaux[0];
  const g = M.ajouterNiveau(Q, false, "combles", rez.id);
  const e1 = M.ajouterNiveau(Q, false, null, g.id);
  assert.equal(e1.e, 1); assert.equal(g.e, 2); assert.equal(e1.nom, "Étage 1");
  const e2 = M.ajouterNiveau(Q, false, null, rez.id);
  assert.equal(e2.e, 1); assert.equal(e1.e, 2); assert.equal(e1.nom, "Étage 2"); assert.equal(g.e, 3);
});

test("une ouverture nouvelle posée sur une ancienne la remplace (Après : l'ancienne disparaît)", () => {
  const Q = M.nouveauProjet("x"), n = Q.niveaux[0].id;
  const w = M.creer("mur", n, { a: [0, 0], b: [6, 0], ep: 0.3 }, "existant"); Q.elements.push(w);
  const f = M.creer("fenetre", n, { mur: w.id, t: 3 }, "existant"); Q.elements.push(f);
  const g = M.creer("fenetre", n, { mur: w.id, t: 5.2, l: 0.6 }, "existant"); Q.elements.push(g);
  const p = M.creer("baie", n, { mur: w.id, t: 3.2 }, "a_creer"); p.travaux = true; Q.elements.push(p);
  const r = M.remplacees(Q);
  assert.ok(r.has(f.id)); assert.ok(!r.has(g.id));
  assert.equal(M.vueAvantApres(Q, 1).elements.some(e => e.id === f.id), false);
  assert.equal(M.vueAvantApres(Q, 0).elements.some(e => e.id === p.id), false);
});

test("copier plusieurs éléments vers un autre niveau, au même endroit", () => {
  const Q = M.nouveauProjet("x"), n = Q.niveaux[0].id, e1 = M.ajouterNiveau(Q, false, null, n).id;
  const w = M.creer("mur", n, { a: [0, 0], b: [6, 0], ep: 0.2 }, "existant"); Q.elements.push(w);
  const f = M.creer("fenetre", n, { mur: w.id, t: 3 }, "existant"); Q.elements.push(f);
  const w2 = M.creer("mur", n, { a: [0, 4], b: [6, 4], ep: 0.2 }, "existant"); Q.elements.push(w2);
  const f2 = M.creer("fenetre", n, { mur: w2.id, t: 2 }, "existant"); Q.elements.push(f2);
  const haut = M.creer("mur", e1, { a: [6, 4.05], b: [0, 4.05], ep: 0.2 }, "existant"); Q.elements.push(haut);
  const r = M.copierVersNiveau(Q, [w.id, f2.id], e1);
  assert.equal(r.faits.length, 3); assert.equal(r.rates, 0);
  const murs = Q.elements.filter(e => e.niveau === e1 && e.type === "mur");
  assert.equal(murs.length, 2);
  const fs = Q.elements.filter(e => e.niveau === e1 && e.type === "fenetre");
  assert.equal(fs.length, 2);
  const sur = fs.find(o => o.geo.mur === haut.id);
  assert.ok(sur); assert.ok(Math.abs(sur.geo.t - 4) < 0.01);
  assert.equal(Q.elements.filter(e => e.niveau === n).length, 4);
});

test("une pièce existante peut changer de nom après travaux", () => {
  const Q = M.nouveauProjet("x"), n = Q.niveaux[0].id;
  const pc = M.creer("piece", n, { pts: [[0, 0], [4, 0], [4, 3], [0, 3]] }, "existant"); pc.nom = "Cuisine"; pc.nomApres = "Salle à manger"; Q.elements.push(pc);
  assert.equal(M.nomVu(pc, true, 1).nom, "Salle à manger");
  assert.equal(M.nomVu(pc, true, 0).nom, "Cuisine");
  assert.equal(M.nomVu(pc, false, 1).nom, "Cuisine");
  assert.equal(M.vueMaison(Q).elements[0].nomApres, undefined);
});

test("un grenier rehaussé après travaux : le faîte et les murets montent avec le curseur", () => {
  const Q = M.nouveauProjet("x"), n = Q.niveaux[0].id;
  [[[0,0],[8,0]],[[8,0],[8,6]],[[8,6],[0,6]],[[0,6],[0,0]]].forEach(([a,b]) => Q.elements.push(M.creer("mur", n, { a, b, ep: 0.3 }, "existant")));
  const g = M.ajouterNiveau(Q, false, "combles", n); g.h = 2.5; g.muret = 0.8; M.murerNiveau(Q, g.id);
  g.rehausse = { h: 3.4, muret: 1.8 };
  const av = M.niveauDe(M.vueAvantApres(Q, 0), g.id), ap = M.niveauDe(M.vueAvantApres(Q, 1), g.id);
  assert.equal(av.h, 2.5); assert.equal(av.muret, 0.8); assert.equal(ap.h, 3.4); assert.equal(ap.muret, 1.8);
  assert.equal(M.vueMaison(Q).niveaux.find(x => x.id === g.id).rehausse, undefined);
  assert.ok(M.listeTravaux(Q).some(p => p.type === "rehausse" && /murets 0,8 → 1,8 m/.test(p.detail)));
});
