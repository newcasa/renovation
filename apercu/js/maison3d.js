/* Maison en 3D (vue « maison de poupée ») dessinée sur un canvas, sans bibliothèque.
   Le modèle est construit à partir des données de la maison : largeur × profondeur, étages,
   pièces et leurs m² (placées par étage), espaces ouverts (pas de cloison entre leurs pièces),
   châssis (fenêtres sur les murs extérieurs), extérieurs (terrasse, jardin). */

const H_ETAGE = 2.6, EP = 0.25;
const COULEURS = ["#F6D7B0", "#CFE3F7", "#D8EED9", "#F7D4DA", "#E5DAF6", "#FBE8A6", "#D3EEF0", "#F3DCC8", "#E0E7EF", "#FAD9C1"];

/* étage d'une pièce d'après son nom ; null = pas dessinée (cave, grenier) */
function etageDe(pc, nbEtages) {
  const n = (pc.nom || "").toLowerCase();
  if (pc.type === "exterieur") return "ext";
  if (/cave|grenier|comble/.test(n)) return null;
  if (nbEtages >= 1 && (/chambre|bain|douche|bureau|palier|dressing/.test(n) || pc.type === "sdb")) return 1;
  return 0;
}

/* découpe d'un rectangle en rectangles proportionnels aux surfaces (treemap « en bandes ») */
function decouper(rect, L) {
  const tot = L.reduce((t, x) => t + x.a, 0) || 1, out = [];
  let { x, y, w, h } = rect, reste = [...L];
  while (reste.length) {
    const horiz = w >= h, cote = horiz ? h : w;
    let ligne = [], best = Infinity;
    for (let i = 0; i < reste.length; i++) {
      const essai = reste.slice(0, i + 1), s = essai.reduce((t, r) => t + r.a, 0) / tot * rect.w * rect.h;
      const ep = s / cote, pire = Math.max(...essai.map(r => { const l = (r.a / tot * rect.w * rect.h) / ep; return Math.max(l / ep, ep / l); }));
      if (pire <= best) { best = pire; ligne = essai; } else break;
    }
    const s = ligne.reduce((t, r) => t + r.a, 0) / tot * rect.w * rect.h, ep = s / cote;
    let pos = horiz ? y : x;
    ligne.forEach(r => {
      const l = (r.a / tot * rect.w * rect.h) / ep;
      out.push(horiz ? { ...r, x, y: pos, w: ep, d: l } : { ...r, x: pos, y, w: l, d: ep });
      pos += l;
    });
    if (horiz) { x += ep; w -= ep; } else { y += ep; h -= ep; }
    reste = reste.slice(ligne.length);
  }
  return out;
}

const dansPoly = (x, y, pp) => { let c = false; for (let i = 0, j = pp.length - 1; i < pp.length; j = i++) { const [xi, yi] = pp[i], [xj, yj] = pp[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const aireSignee = pp => pp.reduce((t, [x, y], i) => { const [x2, y2] = pp[(i + 1) % pp.length]; return t + x * y2 - x2 * y; }, 0) / 2;
const rect = (x, y, w, d) => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];
export function modeleMaison(m, outils) {
  const { chassisNombre } = outils;
  const P = m.pieces || [];
  /* plan lu : chaque pièce a sa position (x, y depuis le coin avant gauche), sa largeur et sa profondeur */
  const okPlan = pc => pc.plan && pc.type !== "exterieur" && ((pc.plan.pts && pc.plan.pts.length >= 3) || (pc.plan.l > 0 && pc.plan.p > 0));
  const avecPlan = P.some(pc => okPlan(pc) && pc.plan.e >= 0);
  const D = m.toitDim || {}, nbEt = Math.max(0, +m.etages || 0, avecPlan ? Math.max(...P.filter(pc => pc.plan).map(pc => +pc.plan.e || 0)) : 0);
  const surfaceTot = P.filter(pc => etageDe(pc, nbEt) === 0).reduce((t, pc) => t + (+pc.sol || 0), 0);
  let L = +D.larg, Pr = +D.prof;
  if (!(L > 0 && Pr > 0)) { const s = Math.max(40, surfaceTot || (+m.surface || 100) / (nbEt + 1)); L = Math.round(Math.sqrt(s * 0.8) * 10) / 10; Pr = Math.round((s / L) * 10) / 10; }
  const espaceDe = id => (m.espacesOuverts || []).find(e => (e.pieces || []).includes(id) && e.pieces.length >= 2);
  const niveaux = [];
  for (let e = 0; e <= Math.min(nbEt, 2); e++) {
    const Pe = P.filter(pc => etageDe(pc, nbEt) === e).map((pc, i) => ({ id: pc.id, nom: pc.nom, a: Math.max(2, +pc.sol || 8), sol: +pc.sol || 0, pc, c: COULEURS[(i + e * 3) % COULEURS.length] }));
    /* l'entrée et le séjour du côté de la rue (devant) */
    Pe.sort((a, b) => (/hall|entr/i.test(b.nom) - /hall|entr/i.test(a.nom)) || (b.a - a.a));
    const salles = avecPlan
      ? P.filter(pc => okPlan(pc) && +pc.plan.e === e).map((pc, i) => ({ id: pc.id, nom: pc.nom, sol: +pc.sol || 0, pc, poly: pc.plan.pts && pc.plan.pts.length >= 3 ? pc.plan.pts.map(([x, y]) => [+x, +y]) : rect(+pc.plan.x || 0, +pc.plan.y || 0, +pc.plan.l, +pc.plan.p), c: COULEURS[(i + e * 3) % COULEURS.length] }))
      : Pe.length ? decouper({ x: 0, y: 0, w: L, h: Pr }, Pe).map(r => ({ ...r, poly: rect(r.x, r.y, r.w, r.d) })) : [];
    const contour = ((m.planContours || {})[e] || []).length >= 3 ? m.planContours[e].map(([x, y]) => [+x, +y]) : null;
    /* escaliers : la ligne de foulée lue sur le plan (du bas vers le haut) ; sinon la pièce « Escalier » */
    let escaliers = ((m.planEscaliers || {})[e] || []).filter(x => x.ligne && x.ligne.length >= 2).map(x => ({ ligne: x.ligne.map(([u, v]) => [+u, +v]), larg: Math.max(0.6, Math.min(1.6, +x.larg || 0.9)) }));
    if (!escaliers.length && e < nbEt) salles.filter(r => /escalier|trap/i.test(r.nom)).forEach(r => {
      const xs = r.poly.map(q => q[0]), ys = r.poly.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const lg = x1 - x0 >= y1 - y0, larg = Math.min(1.1, lg ? y1 - y0 : x1 - x0);
      escaliers.push({ ligne: lg ? [[x0 + 0.1, y0 + larg / 2], [x1 - 0.1, y0 + larg / 2]] : [[x0 + larg / 2, y0 + 0.1], [x0 + larg / 2, y1 - 0.1]], larg });
    });
    const ouvertures = ((m.planOuvertures || {})[e] || []).map(o => ({ t: o.t, x: +o.x, y: +o.y, l: Math.max(0.4, Math.min(5, +o.l || 0.9)) }));
    niveaux.push({ e, z: e * (H_ETAGE + 0.25), salles, contour, escaliers, ouvertures });
  }
  /* le dernier niveau n'a pas d'escalier qui monte : celui dessiné là-haut est l'arrivée de l'escalier du dessous */
  const centre = x => { const q = x.ligne; return [q.reduce((t, v) => t + v[0], 0) / q.length, q.reduce((t, v) => t + v[1], 0) / q.length]; };
  for (let k = niveaux.length - 1; k >= 1; k--) {
    const n = niveaux[k], dessous = niveaux[k - 1];
    if (n.e < nbEt) continue;
    n.escaliers.forEach(x => { const [cx0, cy0] = centre(x); if (!dessous.escaliers.some(y => { const [a, b] = centre(y); return Math.hypot(a - cx0, b - cy0) < 2.5; })) dessous.escaliers.push(x); });
    n.escaliers = [];
  }
  /* à l'étage, la trémie (le vide de l'escalier qui arrive) */
  niveaux.forEach((n, k) => { n.tremies = k ? niveaux[k - 1].escaliers : []; });
  /* extérieurs : derrière la maison */
  const ext = [];
  let yy = Pr;
  P.filter(pc => etageDe(pc, nbEt) === "ext").forEach(pc => { const d = Math.max(2, Math.min(12, (+pc.sol || 20) / L)); ext.push({ id: pc.id, nom: pc.nom, sol: +pc.sol || 0, x: 0, y: yy, w: L, d, c: /jardin/i.test(pc.nom) ? "#BFE3B4" : "#E9DCC6", pc }); yy += d; });
  if (avecPlan) { const S = niveaux.flatMap(n => [...n.salles.flatMap(r => r.poly), ...(n.contour || [])]); if (S.length) { L = Math.max(L, ...S.map(q => q[0])); Pr = Math.max(Pr, ...S.map(q => q[1])); } }
  return { L, P: Pr, nbEt, avecPlan, niveaux, ext, espaceDe, chassisNombre, toit: m.toiture || "batiere" };
}

/* ---------- rendu ---------- */
export function vue3D(canvas, modele, opts = {}) {
  const ctx = canvas.getContext("2d");
  const etat = { yaw: -0.65, pitch: 0.78, zoom: 1.15, niveau: opts.niveau ?? "tout", toit: !!opts.toit, choisie: null };
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let faces = [], W = 0, H = 0;
  const cx = modele.L / 2, cy = (modele.P + modele.ext.reduce((t, e) => t + e.d, 0)) / 2;
  const hauteurMax = (modele.niveaux.length) * (H_ETAGE + 4.2) - 4.2 + H_ETAGE;

  function proj([x, y, z]) {
    const X = x - cx, Y = cy - y, Z = z - hauteurMax / 3; // y vers l'arrière : la façade à rue face à nous, plan non inversé
    const c = Math.cos(etat.yaw), s = Math.sin(etat.yaw);
    const x1 = X * c - Y * s, y1 = X * s + Y * c;
    const sp = Math.sin(etat.pitch), cp = Math.cos(etat.pitch);
    const taille = Math.max(modele.L, modele.P + modele.ext.reduce((t, e) => t + e.d, 0), hauteurMax * 1.1);
    const sc = Math.min(W, H) / (taille * 1.55) * etat.zoom;
    return { x: W / 2 + x1 * sc, y: H / 2 + (y1 * sp - Z * cp) * sc, d: y1 * cp + Z * sp };
  }
  function construire() {
    faces = [];
    const voir = n => etat.niveau === "tout" || etat.niveau === n.e;
    const dernier = etat.niveau === "tout" ? modele.niveaux[modele.niveaux.length - 1] : modele.niveaux.find(n => n.e === etat.niveau);
    /* extérieurs */
    if (etat.niveau === "tout" || etat.niveau === 0) modele.ext.forEach(r => faces.push({ pts: [[r.x, r.y, 0], [r.x + r.w, r.y, 0], [r.x + r.w, r.y + r.d, 0], [r.x, r.y + r.d, 0]], f: r.c, t: "sol", salle: r, bord: "#9DB58F" }));
    modele.niveaux.filter(voir).forEach(n => {
      /* sans toit, les étages sont écartés (vue éclatée) pour voir chaque niveau */
      const z = etat.niveau === "tout" && !etat.toit ? n.e * (H_ETAGE + 4.2) : etat.niveau === "tout" ? n.z : 0, hm = H_ETAGE;
      /* dalle de l'étage : le contour du plan s'il est connu */
      const base = n.contour || rect(0, 0, modele.L, modele.P);
      faces.push({ pts: base.map(([x, y]) => [x, y, z - 0.02]), f: "#E6E2DA", t: "dalle", bord: "#C9C2B6" });
      const dehors = (x, y, soi) => n.contour ? !dansPoly(x, y, n.contour) : (x < 0 || y < 0 || x > modele.L || y > modele.P) && !n.salles.some(o => o !== soi && dansPoly(x, y, o.poly));
      n.salles.forEach(r => {
        const pp = r.poly, sens = aireSignee(pp) > 0 ? 1 : -1;
        faces.push({ pts: pp.map(([x, y]) => [x, y, z]), f: r.c, t: "sol", salle: r, z });
        /* murs le long du contour de la pièce ; pas de cloison entre deux pièces d'un même espace ouvert */
        const eo = modele.espaceDe(r.id);
        const cotes = pp.map((a, k) => { const b = pp[(k + 1) % pp.length], lg = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a, b, [sens * (b[1] - a[1]) / lg, -sens * (b[0] - a[0]) / lg], lg]; }).filter(c => c[3] > 0.05);
        const estExt = ([a, b, [nx, ny]]) => dehors((a[0] + b[0]) / 2 + nx * 0.3, (a[1] + b[1]) / 2 + ny * 0.3, r);
        cotes.forEach(c => {
          const [a, b, [nx, ny]] = c, exterieur = estExt(c);
          if (!exterieur && eo) { const mx = (a[0] + b[0]) / 2 + nx * 0.3, my = (a[1] + b[1]) / 2 + ny * 0.3, voisin = n.salles.find(o => o !== r && dansPoly(mx, my, o.poly)); if (voisin && eo.pieces.includes(voisin.id)) return; }
          faces.push({ pts: [[a[0], a[1], z], [b[0], b[1], z], [b[0], b[1], z + hm], [a[0], a[1], z + hm]], f: exterieur ? "#F4EFE6" : "#FFFFFF", t: exterieur ? "ext" : "int", n: [nx, ny], z, haut: hm });
          /* portes et fenêtres lues sur le plan, posées sur ce mur */
          const lg = c[3], ux = (b[0] - a[0]) / lg, uy = (b[1] - a[1]) / lg;
          n.ouvertures.forEach(o => {
            const t = (o.x - a[0]) * ux + (o.y - a[1]) * uy, dist = Math.abs((o.x - a[0]) * -uy + (o.y - a[1]) * ux);
            if (dist > 0.4 || t < -0.2 || t > lg + 0.2) return;
            const t0 = Math.max(0.02, t - o.l / 2), t1 = Math.min(lg - 0.02, t + o.l / 2); if (t1 - t0 < 0.3) return;
            const q = v => [a[0] + ux * v + nx * 0.015, a[1] + uy * v + ny * 0.015], [x0, y0] = q(t0), [x1, y1] = q(t1);
            const fen = o.t === "fenetre", bas = fen ? 0.9 : 0, haut = o.t === "porte_garage" ? 2.3 : fen ? 2.1 : o.t === "porte_fenetre" ? 2.2 : 2.1;
            const coul = fen || o.t === "porte_fenetre" ? "#9CC7EA" : o.t === "porte" ? "#C49A6C" : "#7A4E2D";
            faces.push({ pts: [[x0, y0, z + bas], [x1, y1, z + bas], [x1, y1, z + haut], [x0, y0, z + haut]], f: coul, t: "fen", n: [nx, ny], z, haut, bord: fen || o.t === "porte_fenetre" ? "#5E8DB8" : "#5A3A20" });
          });
        });
        /* fenêtres sur le mur extérieur le plus long de la pièce */
        const nbF = Math.min(4, Math.max(r.pc && r.pc.chOn ? modele.chassisNombre(r.pc) : 1, 1));
        const ext = cotes.filter(estExt).sort((u, v) => v[3] - u[3])[0];
        if (ext && !n.ouvertures.length && !/hall|wc|cave/i.test(r.nom)) {
          const [a, b, [nx, ny]] = ext, lg = ext[3], lf = Math.min(1.3, lg / (nbF * 1.6));
          for (let i = 0; i < nbF; i++) {
            const t0 = (i + 0.5) / nbF - lf / 2 / lg, t1 = t0 + lf / lg, q = t => [a[0] + (b[0] - a[0]) * t + nx * 0.01, a[1] + (b[1] - a[1]) * t + ny * 0.01];
            const [x0, y0] = q(t0), [x1, y1] = q(t1);
            faces.push({ pts: [[x0, y0, z + 0.9], [x1, y1, z + 0.9], [x1, y1, z + 2.1], [x0, y0, z + 2.1]], f: "#9CC7EA", t: "fen", n: [nx, ny], z, haut: 2.1 });
          }
        }
      });
    });
    /* portes et fenêtres marquées au sol (visibles en vue de dessus) */
    if (!etat.toit) modele.niveaux.filter(voir).forEach(n => {
      const z = etat.niveau === "tout" ? n.e * (H_ETAGE + 4.2) : 0;
      n.ouvertures.forEach(o => {
        let best = null; n.salles.forEach(r => r.poly.forEach((a, k) => { const b = r.poly[(k + 1) % r.poly.length], lg = Math.hypot(b[0] - a[0], b[1] - a[1]); if (lg < 0.3) return; const ux = (b[0] - a[0]) / lg, uy = (b[1] - a[1]) / lg, t = (o.x - a[0]) * ux + (o.y - a[1]) * uy, d = Math.abs((o.x - a[0]) * -uy + (o.y - a[1]) * ux); if (t > -0.2 && t < lg + 0.2 && d < 0.4 && (!best || d < best.d)) best = { d, ux, uy }; }));
        if (!best) return;
        const { ux, uy } = best, h = o.l / 2, e = 0.14, coul = o.t === "porte" ? "#C49A6C" : /fenetre/.test(o.t) ? "#9CC7EA" : "#7A4E2D";
        faces.push({ pts: [[o.x - ux * h - uy * e, o.y - uy * h + ux * e, z + 0.01], [o.x + ux * h - uy * e, o.y + uy * h + ux * e, z + 0.01], [o.x + ux * h + uy * e, o.y + uy * h - ux * e, z + 0.01], [o.x - ux * h + uy * e, o.y - uy * h - ux * e, z + 0.01]], f: coul, t: "seuil", bord: "#5A3A20" });
      });
    });
    /* trémies : le vide au-dessus de l'escalier qui arrive à cet étage */
    if (!etat.toit) modele.niveaux.filter(voir).forEach(n => {
      const z = etat.niveau === "tout" ? n.e * (H_ETAGE + 4.2) : 0;
      n.tremies.forEach(es => es.ligne.slice(1).forEach((b, k) => {
        const a = es.ligne[k], lg = Math.hypot(b[0] - a[0], b[1] - a[1]); if (lg < 0.2) return;
        const ux = (b[0] - a[0]) / lg, uy = (b[1] - a[1]) / lg, w = es.larg / 2 + 0.05, a2 = [a[0] - ux * w * (k ? 1 : 0), a[1] - uy * w * (k ? 1 : 0)], b2 = [b[0] + ux * w * (k < es.ligne.length - 2 ? 1 : 0), b[1] + uy * w * (k < es.ligne.length - 2 ? 1 : 0)];
        faces.push({ pts: [[a2[0] - uy * w, a2[1] + ux * w, z + 0.01], [b2[0] - uy * w, b2[1] + ux * w, z + 0.01], [b2[0] + uy * w, b2[1] - ux * w, z + 0.01], [a2[0] + uy * w, a2[1] - ux * w, z + 0.01]], f: "#8F877B", t: "seuil", bord: "#5F584E" });
      }));
    });
    /* escaliers : marches le long de la ligne de foulée, jusqu'au niveau du dessus */
    if (!etat.toit) modele.niveaux.filter(voir).forEach(n => {
      const z = etat.niveau === "tout" ? n.e * (H_ETAGE + 4.2) : 0;
      n.escaliers.forEach(es => {
        const L0 = es.ligne, seg = L0.slice(1).map((b, k) => Math.hypot(b[0] - L0[k][0], b[1] - L0[k][1])), Lt = seg.reduce((t, v) => t + v, 0);
        if (Lt < 0.5) return;
        const nb = Math.max(8, Math.min(20, Math.round(Lt / 0.26))), mont = H_ETAGE + 0.25, h = mont / nb, w = es.larg / 2;
        const en = t => { let d = t * Lt; for (let k = 0; k < seg.length; k++) { if (d <= seg[k] || k === seg.length - 1) { const a = L0[k], b = L0[k + 1], u = [(b[0] - a[0]) / (seg[k] || 1), (b[1] - a[1]) / (seg[k] || 1)], q = Math.min(d, seg[k]); return { p: [a[0] + u[0] * q, a[1] + u[1] * q], n: [-u[1], u[0]] }; } d -= seg[k]; } };
        for (let i = 0; i < nb; i++) {
          const A = en(i / nb), B = en((i + 1) / nb), zb = z + i * h, zh = z + (i + 1) * h, zs = Math.max(z, zb - 0.2);
          const g0 = [A.p[0] + A.n[0] * w, A.p[1] + A.n[1] * w], d0 = [A.p[0] - A.n[0] * w, A.p[1] - A.n[1] * w], g1 = [B.p[0] + A.n[0] * w, B.p[1] + A.n[1] * w], d1 = [B.p[0] - A.n[0] * w, B.p[1] - A.n[1] * w];
          faces.push({ pts: [[...g0, zh], [...d0, zh], [...d1, zh], [...g1, zh]], f: "#D9C3A0", t: "esc", bord: "#9C8462", z });
          faces.push({ pts: [[...g0, zs], [...d0, zs], [...d0, zh], [...g0, zh]], f: "#BFA57E", t: "esc", bord: "#9C8462", z });
          faces.push({ pts: [[...g0, zs], [...g1, zs], [...g1, zh], [...g0, zh]], f: "#C8B08A", t: "esc", z });
          faces.push({ pts: [[...d0, zs], [...d1, zs], [...d1, zh], [...d0, zh]], f: "#C8B08A", t: "esc", z });
        }
      });
    });
    /* toit (deux pentes) au-dessus du dernier niveau */
    if (etat.toit && dernier && etat.niveau === "tout") {
      const z0 = dernier.z + H_ETAGE, zf = z0 + Math.max(2.2, modele.P * 0.35), L = modele.L, P = modele.P, f = "#B5523B";
      if (modele.toit === "plat") faces.push({ pts: [[0, 0, z0 + 0.2], [L, 0, z0 + 0.2], [L, P, z0 + 0.2], [0, P, z0 + 0.2]], f: "#8C8C8C", t: "toit" });
      else {
        faces.push({ pts: [[-0.3, -0.3, z0], [L + 0.3, -0.3, z0], [L + 0.3, P / 2, zf], [-0.3, P / 2, zf]], f, t: "toit" });
        faces.push({ pts: [[-0.3, P + 0.3, z0], [L + 0.3, P + 0.3, z0], [L + 0.3, P / 2, zf], [-0.3, P / 2, zf]], f: "#9E4532", t: "toit" });
        faces.push({ pts: [[0, 0, z0], [0, P, z0], [0, P / 2, zf]], f: "#EDE5D8", t: "pignon" });
        faces.push({ pts: [[L, 0, z0], [L, P, z0], [L, P / 2, zf]], f: "#EDE5D8", t: "pignon" });
      }
    }
  }
  function dessiner() {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    W = r.width; H = r.height;
    if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    construire();
    /* vue de l'extérieur vers l'intérieur : les murs tournés vers la caméra sont coupés bas */
    const cam = [Math.sin(etat.yaw), -Math.cos(etat.yaw)];
    const P2 = faces.map(f => {
      let pts = f.pts;
      if ((f.t === "ext" || f.t === "int" || f.t === "fen") && f.n && !etat.toit) {
        const vers = f.n[0] * cam[0] + f.n[1] * cam[1];
        if (vers > 0.2) { const hc = f.t === "int" ? 0.35 : 0.5; if (f.t === "fen") return null; pts = pts.map(([x, y, z]) => [x, y, Math.min(z, f.z + hc)]); }
      }
      if (etat.toit && (f.t === "int" || f.t === "sol" || f.t === "dalle")) return null; // toit posé : on ne voit que l'extérieur
      const pp = pts.map(proj);
      return { ...f, pp, d: pp.reduce((t, p) => t + p.d, 0) / pp.length + (f.t === "dalle" ? -1.5 : f.t === "sol" ? -0.6 : f.t === "seuil" ? -0.5 : 0) + (f.t === "fen" ? 0.05 : 0) };
    }).filter(Boolean).sort((a, b) => a.d - b.d);
    P2.forEach(f => {
      ctx.beginPath(); f.pp.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath();
      ctx.fillStyle = f.salle && etat.choisie === f.salle ? "#EC8224" : f.f;
      ctx.globalAlpha = 1; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = f.bord || (f.t === "fen" ? "#5E8DB8" : "rgba(2,34,80,.35)"); ctx.lineWidth = f.t === "sol" ? 0.8 : 1; ctx.stroke();
    });
    /* noms des pièces */
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    /* noms : seulement l'étage du dessus (ou l'étage choisi), et pas quand le toit est posé */
    if (!etat.toit) P2.filter(f => f.t === "sol" && f.salle).forEach(f => {
      const N = f.pp.length, c = f.pp.reduce((t, p) => ({ x: t.x + p.x / N, y: t.y + p.y / N }), { x: 0, y: 0 });
      const aire = Math.abs(f.pp.reduce((t, p, i) => { const q = f.pp[(i + 1) % N]; return t + p.x * q.y - q.x * p.y; }, 0) / 2);
      if (aire < 900) return;
      ctx.font = "700 11px Manrope, system-ui, sans-serif"; ctx.fillStyle = "#022250";
      ctx.fillText(f.salle.nom.length > 16 ? f.salle.nom.slice(0, 15) + "…" : f.salle.nom, c.x, c.y - 6);
      ctx.font = "600 10px Manrope, system-ui, sans-serif"; ctx.fillStyle = "#3d4f6b";
      if (f.salle.sol) ctx.fillText(`${String(f.salle.sol).replace(".", ",")} m²`, c.x, c.y + 7);
    });
    etat.dernier = P2;
  }
  /* gestes : glisser = tourner, deux doigts / molette = zoom, toucher une pièce = la nommer */
  const doigts = new Map(); let ecart0 = 0, zoom0 = 1, bouge = false;
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", e => { canvas.setPointerCapture(e.pointerId); doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); bouge = false; if (doigts.size === 2) { const [a, b] = [...doigts.values()]; ecart0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = etat.zoom; } });
  canvas.addEventListener("pointermove", e => {
    const p = doigts.get(e.pointerId); if (!p) return;
    if (doigts.size === 2) { p.x = e.clientX; p.y = e.clientY; const [a, b] = [...doigts.values()]; etat.zoom = Math.max(0.5, Math.min(3, zoom0 * Math.hypot(a.x - b.x, a.y - b.y) / (ecart0 || 1))); dessiner(); bouge = true; return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; if (Math.abs(dx) + Math.abs(dy) > 2) bouge = true;
    etat.yaw += dx * 0.008; etat.pitch = Math.max(0.35, Math.min(1.45, etat.pitch - dy * 0.006)); p.x = e.clientX; p.y = e.clientY; dessiner();
  });
  const fin = e => {
    doigts.delete(e.pointerId);
    if (!bouge && etat.dernier) {
      const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const dedans = pp => { let c = false; for (let i = 0, j = pp.length - 1; i < pp.length; j = i++) if ((pp[i].y > y) !== (pp[j].y > y) && x < (pp[j].x - pp[i].x) * (y - pp[i].y) / (pp[j].y - pp[i].y) + pp[i].x) c = !c; return c; };
      const f = [...etat.dernier].reverse().find(f => f.t === "sol" && f.salle && dedans(f.pp));
      etat.choisie = f ? f.salle : null; dessiner(); if (opts.surChoix) opts.surChoix(etat.choisie);
    }
  };
  canvas.addEventListener("pointerup", fin); canvas.addEventListener("pointercancel", fin);
  canvas.addEventListener("wheel", e => { e.preventDefault(); etat.zoom = Math.max(0.5, Math.min(3, etat.zoom * (e.deltaY < 0 ? 1.1 : 0.9))); dessiner(); }, { passive: false });
  window.addEventListener("resize", dessiner);
  dessiner();
  return {
    niveau(n) { etat.niveau = n; if (n !== "tout") etat.toit = false; dessiner(); },
    dessus(v) { if (v) { etat.avant = { yaw: etat.yaw, pitch: etat.pitch }; etat.yaw = 0; etat.pitch = Math.PI / 2 - 0.001; } else if (etat.avant) { etat.yaw = etat.avant.yaw; etat.pitch = etat.avant.pitch; } dessiner(); },
    toit(v) { etat.toit = v; if (v) etat.niveau = "tout"; dessiner(); },
    etat, dessiner,
  };
}
