/* Valou 3D — les images des matériaux du maçon, dessinées ici (aucune photo à télécharger) :
   - l'appareillage des blocs posé sur les murs en 3D (deux rangs décalés d'un demi-bloc, qui se répètent) ;
   - l'aspect des sols (hourdis, dalle, paillasse, chape) ;
   - les vignettes du catalogue : un bloc en perspective, avec son épaisseur. */

const cache = new Map();
/* bruit fixe (toujours le même dessin pour un même matériau) */
function hasard(graine) { let s = graine >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const graineDe = t => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const teinte = (c, k) => { const n = parseInt(c.slice(1, 7), 16); const f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
const JOINT = "#DAD5CB";

/* grain de surface : petits points plus clairs et plus foncés */
function grain(g, w, h, coul, n, r, graine, fort = 0.12) {
  const R = hasard(graine);
  for (let i = 0; i < n; i++) { g.fillStyle = teinte(coul, 1 + (R() - 0.5) * 2 * fort); g.fillRect(R() * w, R() * h, r, r); }
}

/* deux rangs de blocs : la texture couvre (L + joint) de large et 2 × (H + joint) de haut */
export function canvasMur(m) {
  const cle = `mur|${m.type}|${m.L}|${m.H}|${m.joint}|${m.coul}`;
  if (cache.has(cle)) return cache.get(cle);
  const lc = m.L + m.joint, hc = m.H + m.joint, k = 256 / Math.max(lc, 2 * hc);
  const W = Math.max(32, Math.round(lc * k)), H = Math.max(32, Math.round(2 * hc * k));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), j = Math.max(1, Math.round(m.joint * k)), hb = H / 2;
  g.fillStyle = m.joint < 0.5 ? teinte(m.coul, 0.93) : JOINT; g.fillRect(0, 0, W, H);
  const R = hasard(graineDe(m.type));
  const bloc = (x, y, w, h) => {
    g.fillStyle = teinte(m.coul, 0.94 + R() * 0.12); g.fillRect(x, y, w, h);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    grain(g, W, H, m.coul, m.type === "cellulaire" ? 260 : 520, m.type === "cellulaire" ? 1.4 : 1.8, graineDe(m.type + x + y), m.type === "cellulaire" ? 0.06 : 0.14);
    g.restore();
  };
  /* rang du haut : un bloc entier ; rang du bas : décalé d'un demi-bloc (deux moitiés) */
  bloc(0, 0, W - j, hb - j);
  bloc(-W / 2, hb, W - j, hb - j); bloc(W / 2, hb, W - j, hb - j);
  cache.set(cle, c);
  return c;
}

/* sols : un carreau qui se répète, de « taille » mètres de côté */
export const TAILLE_SOL = { hourdis: 1.2, dalle: 1, paillasse: 1, chape: 1 };
export function canvasSol(id, coul) {
  const cle = `sol|${id}`;
  if (cache.has(cle)) return cache.get(cle);
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = coul; g.fillRect(0, 0, 256, 256);
  if (id === "hourdis") {
    /* deux hourdis de 60 cm, côte à côte, avec leurs alvéoles devinées et le joint entre eux */
    for (let i = 0; i < 2; i++) {
      const x = i * 128;
      g.fillStyle = teinte(coul, 1.04); g.fillRect(x + 3, 0, 122, 256);
      grain(g, 256, 256, coul, 300, 2, 11 + i, 0.1);
      g.fillStyle = teinte(coul, 0.9); for (let a = 0; a < 5; a++) g.fillRect(x + 12 + a * 22, 0, 12, 256);
      g.fillStyle = teinte(coul, 0.7); g.fillRect(x, 0, 3, 256);
    }
  } else {
    grain(g, 256, 256, coul, id === "chape" ? 900 : 1600, id === "chape" ? 1.5 : 2.2, graineDe(id), id === "chape" ? 0.05 : 0.13);
    if (id === "paillasse") { g.strokeStyle = teinte(coul, 0.85); g.lineWidth = 2; for (let a = -256; a < 256; a += 32) { g.beginPath(); g.moveTo(a, 256); g.lineTo(a + 256, 0); g.stroke(); } }
    if (id === "dalle") { g.strokeStyle = teinte(coul, 0.8); g.lineWidth = 1.5; g.strokeRect(0.75, 0.75, 254.5, 254.5); }
  }
  cache.set(cle, c);
  return c;
}

/* vignette du catalogue : un bloc en perspective (face, dessus, côté), l'épaisseur se voit ; dataURL gardée en mémoire */
export function vignetteBloc(m) {
  const cle = `vig|${m.type}|${m.ep}|${m.L}|${m.H}`;
  if (cache.has(cle)) return cache.get(cle);
  const W = 160, H = 110, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  /* échelle commune à tous les blocs (les tailles se comparent d'une vignette à l'autre) */
  const k = Math.min(1.9, 105 / (m.L + m.ep * 100 * 0.55)), l = m.L * k, h = m.H * k, e = m.ep * 100 * k;
  const dx = e * 0.6, dy = e * 0.42, x0 = (W - l - dx) / 2, y0 = (H - h - dy) / 2 + dy;
  const face = [[x0, y0], [x0 + l, y0], [x0 + l, y0 + h], [x0, y0 + h]];
  const dessus = [[x0, y0], [x0 + dx, y0 - dy], [x0 + l + dx, y0 - dy], [x0 + l, y0]];
  const cote = [[x0 + l, y0], [x0 + l + dx, y0 - dy], [x0 + l + dx, y0 + h - dy], [x0 + l, y0 + h]];
  const poly = (P, f) => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = f; g.fill(); g.strokeStyle = "rgba(30,40,55,.55)"; g.lineWidth = 1; g.stroke(); };
  poly(face, teinte(m.coul, 1)); poly(dessus, teinte(m.coul, 1.12)); poly(cote, teinte(m.coul, 0.8));
  g.save(); g.beginPath(); face.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.clip();
  grain(g, W, H, m.coul, 220, 1.6, graineDe(m.type), m.type === "cellulaire" ? 0.05 : 0.14); g.restore();
  /* les alvéoles vues du dessus : 2 ou 3 pour le béton et l'argile expansée, une rangée de trous pour la terre cuite */
  const surDessus = (u, v) => [x0 + u * l + v * dx, y0 - v * dy];
  const trou = (u0, u1, v0, v1) => { const P = [surDessus(u0, v0), surDessus(u1, v0), surDessus(u1, v1), surDessus(u0, v1)]; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = teinte(m.coul, 0.55); g.fill(); };
  if ((m.type === "beton" || m.type === "argile") && m.ep >= 0.14) { const n = m.ep >= 0.19 ? 3 : 2; for (let i = 0; i < n; i++) trou(0.08 + i * (0.86 / n), 0.08 + (i + 1) * (0.86 / n) - 0.06, 0.2, 0.8); }
  if (m.type === "terrecuite") for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) trou(0.06 + i * 0.15, 0.06 + i * 0.15 + 0.09, 0.12 + r * 0.29, 0.12 + r * 0.29 + 0.17);
  const url = c.toDataURL("image/png");
  cache.set(cle, url);
  return url;
}
/* vignette d'un sol : un morceau de la texture, vu en légère perspective */
export function vignetteSol(ms) {
  const cle = `vigsol|${ms.id}`;
  if (cache.has(cle)) return cache.get(cle);
  const W = 160, H = 110, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), src = canvasSol(ms.id, ms.coul);
  /* le dessus (texture) et la tranche (épaisseur) */
  g.save(); g.beginPath(); g.moveTo(20, 40); g.lineTo(150, 30); g.lineTo(140, 75); g.lineTo(10, 85); g.closePath(); g.clip();
  g.drawImage(src, 0, 0, 256, 256, 0, 20, 170, 90); g.restore();
  g.beginPath(); g.moveTo(10, 85); g.lineTo(140, 75); g.lineTo(140, 90); g.lineTo(10, 100); g.closePath(); g.fillStyle = teinte(ms.coul, 0.72); g.fill();
  if (ms.id === "hourdis") { g.fillStyle = teinte(ms.coul, 0.45); for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(18 + i * 14, 92 - i * 0.9, 4, 3, 0, 0, Math.PI * 2); g.fill(); } }
  g.strokeStyle = "rgba(30,40,55,.5)"; g.lineWidth = 1;
  g.beginPath(); g.moveTo(20, 40); g.lineTo(150, 30); g.lineTo(140, 75); g.lineTo(140, 90); g.lineTo(10, 100); g.lineTo(10, 85); g.closePath(); g.stroke();
  const url = c.toDataURL("image/png");
  cache.set(cle, url);
  return url;
}

/* treillis soudé : une grille de fers, sur fond transparent (posée par-dessus le sol en 3D) ; le carreau fait une maille */
export function canvasTreillis(m) {
  const cle = `treil|${m.id}`;
  if (cache.has(cle)) return cache.get(cle);
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"), e = Math.max(2, Math.round(m.diam / 2.2));
  g.fillStyle = m.coul; g.fillRect(0, 0, 64, e); g.fillRect(0, 0, e, 64);
  g.fillStyle = teinte(m.coul, 1.3); g.fillRect(0, 0, e, e);
  cache.set(cle, c);
  return c;
}
/* vignettes : treillis, linteau, fondation (la semelle sur sa couche de gravier) */
export function vignetteAutre(m) {
  const cle = `vigautre|${m.id}`;
  if (cache.has(cle)) return cache.get(cle);
  const W = 160, H = 110, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  const poly = (P, f) => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = f; g.fill(); g.strokeStyle = "rgba(30,40,55,.55)"; g.lineWidth = 1; g.stroke(); };
  if (m.groupe === "treillis") {
    /* une grille en perspective */
    const n = Math.round(1200 / m.maille), P = (u, v) => [22 + u * 112 + v * 26, 92 - v * 64 + u * -6];
    g.strokeStyle = m.coul; g.lineWidth = m.diam / 3.2; g.lineCap = "round";
    for (let i = 0; i <= n; i++) { const t = i / n; let a = P(t, 0), b = P(t, 1); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); a = P(0, t); b = P(1, t); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
  } else if (m.groupe === "linteau") {
    const l = 120, h = m.h * 1.6, e = 22, dx = e * 0.6, dy = e * 0.42, x0 = (W - l - dx) / 2, y0 = (H - h - dy) / 2 + dy;
    poly([[x0, y0], [x0 + l, y0], [x0 + l, y0 + h], [x0, y0 + h]], teinte(m.coul, 1));
    poly([[x0, y0], [x0 + dx, y0 - dy], [x0 + l + dx, y0 - dy], [x0 + l, y0]], teinte(m.coul, 1.18));
    poly([[x0 + l, y0], [x0 + l + dx, y0 - dy], [x0 + l + dx, y0 + h - dy], [x0 + l, y0 + h]], teinte(m.coul, 0.8));
    if (m.id === "linteau-beton") { g.fillStyle = "rgba(255,255,255,.18)"; for (let i = 0; i < 40; i++) g.fillRect(x0 + (i * 37) % l, y0 + (i * 13) % h, 2, 2); }
  } else if (m.groupe === "sousdalle") {
    /* la couche sous la dalle : la dalle grise par-dessus, la couche (gravier, sable, béton de propreté) en dessous */
    const R = hasard(9);
    poly([[14, 58], [146, 58], [146, 96], [14, 96]], m.coul);
    if (m.sous !== "propre") for (let i = 0; i < 140; i++) { g.fillStyle = teinte(m.coul, 0.7 + R() * 0.6); g.beginPath(); g.arc(16 + R() * 128, 60 + R() * 34, m.sous === "sable" ? 0.9 : 1.6 + R() * 1.8, 0, Math.PI * 2); g.fill(); }
    poly([[14, 34], [146, 34], [146, 58], [14, 58]], "#A7ABAE");
  } else {
    /* fondation : gravier dessous, semelle en béton dessus, le mur qui commence */
    const R = hasard(5);
    poly([[20, 78], [140, 78], [140, 96], [20, 96]], "#B5AA97");
    for (let i = 0; i < 90; i++) { g.fillStyle = teinte("#B5AA97", 0.7 + R() * 0.6); g.beginPath(); g.arc(22 + R() * 116, 80 + R() * 14, 1.6 + R() * 1.6, 0, Math.PI * 2); g.fill(); }
    poly([[28, 50], [132, 50], [132, 78], [28, 78]], m.coul);
    poly([[62, 14], [98, 14], [98, 50], [62, 50]], "#9EA3A8");
  }
  const url = c.toDataURL("image/png");
  cache.set(cle, url);
  return url;
}
