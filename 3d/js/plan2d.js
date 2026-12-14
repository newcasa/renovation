/* Valou — Chantier : le plan vu de dessus (SVG), au doigt.
   Un doigt : toucher pour choisir, glisser l'élément choisi pour le déplacer, glisser le vide pour se déplacer.
   Deux doigts (ou la molette) : zoomer et se déplacer.
   Outils : choisir, mur (point par point), pièce (coins), escalier, poser un équipement, échelle (cote connue),
   choisir un mur (à abattre, à replafonner), choisir une pièce (plafond). */
import * as M from "./modele.js?v=202612151200";

const NS = "http://www.w3.org/2000/svg";
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const f2 = v => (Math.round(v * 100) / 100).toLocaleString("fr-BE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const COUL_MUR = "#5E6977";

export function plan2D(hote, app) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "plan2d");
  hote.appendChild(svg);
  const vue = { k: 40, ox: 40, oy: 400 };
  let outil = { nom: "choisir" }, trace = null, geste = null, mesureEchelle = null, editionCote = null;
  const ptrs = new Map();

  const S = () => app.etat;
  const sx = x => x * vue.k + vue.ox, sy = y => vue.oy - y * vue.k;
  /* pour les tests : un point du plan → l'écran */
  svg._ecran = (x, y) => { const r = svg.getBoundingClientRect(); return [r.left + sx(x), r.top + sy(y)]; };
  const versPlan = (cx, cy) => { const r = svg.getBoundingClientRect(); return [(cx - r.left - vue.ox) / vue.k, (vue.oy - (cy - r.top)) / vue.k]; };
  const pt = p => `${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`;

  /* le niveau qui sert de guide quand il n'y a pas de photo du plan : celui du dessous (celui du dessus pour un sous-sol) */
  function guide() {
    const { P, niv } = S();
    if (P.fonds[niv]) return null;
    const L = M.niveauxTries(P), i = L.findIndex(n => n.id === niv);
    if (i < 0) return null;
    const N = L[i].e < 0 ? L[i + 1] : L[i - 1];
    if (!N) return null;
    const els = M.duNiveau(P, N.id).filter(e => e.statut !== "a_supprimer" && (e.type === "mur" || e.type === "piece"));
    return els.length ? { N, els } : null;
  }
  /* ---------- aimant : coins des murs et des pièces, angles droits, grille de 5 cm ---------- */
  function aimanter(p, { depuis = null, sauf = new Set() } = {}) {
    const P = S().P, niv = S().niv, tol = 14 / vue.k;
    let best = null;
    M.duNiveau(P, niv).forEach(el => {
      if (sauf.has(el.id)) return;
      const cand = el.geo.a ? [el.geo.a, el.geo.b] : el.geo.pts || [];
      cand.forEach(q => { const d = M.dist(p, q); if (d < tol && (!best || d < best.d)) best = { d, q }; });
    });
    /* les coins du niveau guide attirent aussi le doigt */
    const G = guide();
    if (G) G.els.forEach(el => (el.geo.a ? [el.geo.a, el.geo.b] : el.geo.pts || []).forEach(q => { const d = M.dist(p, q); if (d < tol && (!best || d < best.d)) best = { d, q }; }));
    if (trace && trace.pts.length >= 3 && outil.nom === "piece") { const d = M.dist(p, trace.pts[0]); if (d < tol) return { p: [...trace.pts[0]], coin: true, ferme: true }; }
    /* aimant coupé (bouton 🧲) : le point va exactement là où est le doigt, au centimètre */
    if (S().aimant === false) return { p: p.map(M.r2) };
    if (best) return { p: [...best.q], coin: true };
    let q = [...p];
    if (depuis) {
      const dx = q[0] - depuis[0], dy = q[1] - depuis[1], ang = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI) % 90;
      if (ang < 6 || ang > 84) { if (Math.abs(dx) > Math.abs(dy)) q[1] = depuis[1]; else q[0] = depuis[0]; }
      /* longueur ronde (5 cm) le long de la direction */
      const L = M.dist(depuis, q), Lr = Math.round(L * 20) / 20;
      if (L > 0.01) q = [depuis[0] + ((q[0] - depuis[0]) * Lr) / L, depuis[1] + ((q[1] - depuis[1]) * Lr) / L];
      /* un mur qui finit sur un autre mur s'y arrête */
      const mp = M.murProche(P, niv, q, 10 / vue.k);
      if (mp && outil.nom !== "echelle") q = mp.r.q;
    } else {
      const mp = M.murProche(P, niv, q, 10 / vue.k);
      if (mp && outil.nom !== "echelle" && outil.nom !== "poser") q = mp.r.q;
      else q = [Math.round(q[0] * 20) / 20, Math.round(q[1] * 20) / 20];
    }
    return { p: q.map(M.r2) };
  }

  /* ---------- ce qui est sous le doigt ---------- */
  function sousLeDoigt(p) {
    const P = S().P, niv = S().niv, tol = 16 / vue.k, sel = S().sel && M.parId(P, S().sel), filtre = S().filtre;
    /* un matériau du maçon est en main : le doigt attrape d'abord ce qui le reçoit (mur, porte ou fenêtre, pièce) */
    const ma = P && P.pro && S().matActif, au = ma && M.matAutre(ma), voulu = !ma ? null : M.matMur(ma) || (au && au.groupe === "fondation") ? "mur" : au && au.groupe === "linteau" ? "ouverture" : "piece";
    if (sel && sel.niveau === niv && (!voulu || M.TYPES[sel.type].forme === voulu)) {
      const poignees = sel.geo.a ? [["a", sel.geo.a], ["b", sel.geo.b], ...(sel.geo.via || []).map((q, i) => ["v" + i, q])] : (sel.geo.pts || []).map((q, i) => [i, q]);
      for (const [k, q] of poignees) if (M.dist(p, q) < tol * 1.2) return { el: sel, poignee: k };
      /* l'élément déjà choisi passe avant ce qui est dessous (sauf une pièce, qui couvre tout) : on peut le faire glisser */
      if (M.TYPES[sel.type].forme !== "piece" && touche(sel, p, tol * 1.3) != null) return { el: sel };
    }
    const opT = S().mode === "travaux" ? M.opAvantApres(P, S().avantApres) : new Map(); // curseur Avant ↔ Après : ce qui est caché ne se touche pas
    const els = M.duNiveau(P, niv).filter(el => visible(el, filtre) && (opT.get(el.id) ?? 1) > 0.02);
    let best = null;
    const prio = { point: 5, ouverture: 4, velux: 3, escalier: 3, mur: 2, piece: 1 };
    els.forEach(el => {
      const d = touche(el, p, voulu && M.TYPES[el.type].forme === voulu && voulu !== "piece" ? tol * 1.4 : tol), pr = voulu && M.TYPES[el.type].forme === voulu ? 10 : el.remplace ? 4.5 : el.verrou && M.TYPES[el.type].forme !== "piece" ? 1.5 : prio[M.TYPES[el.type].forme] || 0; // verrouillé : passe après tout le reste, sauf la pièce dessous
      if (d != null && (!best || pr > best.prio || (pr === best.prio && d < best.d))) best = { el, d, prio: pr };
    });
    return best ? { el: best.el } : null;
  }
  /* où se pose le cadenas d'un élément verrouillé (sous le nom pour une pièce) */
  function posCadenas(el) {
    const c = M.centreDe(S().P, el) || [0, 0];
    const f = M.TYPES[el.type].forme;
    if (f === "escalier") {
      /* au milieu de l'escalier (à mi-longueur de la ligne de marche) */
      const L = M.ligneEscalier(el), lg = L.slice(1).map((q, i) => M.dist(L[i], q));
      let r = lg.reduce((a, b) => a + b, 0) / 2;
      for (let i = 0; i < lg.length; i++) { if (r <= lg[i] || i === lg.length - 1) { const t = lg[i] ? Math.min(1, r / lg[i]) : 0; return [L[i][0] + (L[i + 1][0] - L[i][0]) * t, L[i][1] + (L[i + 1][1] - L[i][1]) * t]; } r -= lg[i]; }
    }
    return f === "piece" ? [c[0], c[1] - 34 / vue.k] : c;
  }
  /* distance du doigt à l'élément s'il est touché (null sinon) ; pour une pièce : sa surface (la plus petite gagne) */
  function touche(el, p, tol) {
    const P = S().P, f = M.TYPES[el.type].forme;
    if (f === "point") { const d = M.dist(p, [el.geo.x, el.geo.y]); return d < tol ? d : null; }
    if (f === "ouverture") { const o = M.posOuverture(P, el); if (!o) return null; const d = M.distSeg(p, o.a, o.b); return d < Math.max(tol * 0.8, 0.15) ? d : null; }
    if (f === "velux") { const d = M.dist(p, [el.geo.x, el.geo.y]); return d < Math.max(el.geo.l, el.geo.p) / 2 + tol / 2 ? d : null; }
    if (f === "escalier") { const L = M.ligneEscalier(el), d = Math.min(...L.slice(1).map((q, i) => M.distSeg(p, L[i], q))); return d < el.geo.larg / 2 + 0.05 ? d : null; }
    if (f === "mur") { const d = M.distSeg(p, el.geo.a, el.geo.b); return d < Math.max(el.geo.ep / 2 + 0.05, tol * 0.7) ? d : null; }
    if (f === "piece" && el.geo.pts && M.dedans(p, el.geo.pts)) return M.aire(el.geo.pts);
    return null;
  }
  const visible = (el, filtre) => !(S().mode === "maison" && el.travaux) && (!filtre || M.toujoursVisible(el) || M.concerne(el, filtre) || (M.TYPES[el.type].forme === "ouverture"));

  /* ---------- dessin ---------- */
  function dessiner() {
    if (!S().P || !svg.isConnected) return;
    const { niv, sel, filtre } = S(), P = S().mode === "maison" ? M.vueMaison(S().P) : S().P;
    const W = svg.clientWidth || 360, H = svg.clientHeight || 500, k = vue.k;
    const h = [];
    h.push(`<defs><marker id="fleche-h" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#3C4552"/></marker><pattern id="hachure" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#fff"/><rect width="4" height="8" fill="${M.statut("a_supprimer").c}"/></pattern><pattern id="carreaux" width="${Math.max(4, 0.3 * k)}" height="${Math.max(4, 0.3 * k)}" patternUnits="userSpaceOnUse" x="${vue.ox}" y="${vue.oy}"><rect width="100%" height="100%" fill="#EEEBE4"/><path d="M0 0H${Math.max(4, 0.3 * k)}M0 0V${Math.max(4, 0.3 * k)}" stroke="#B9B2A4" stroke-width="1"/></pattern></defs>`);
    /* grille : 1 m (et 0,5 m quand on zoome) */
    const pas = k > 60 ? 0.5 : k > 14 ? 1 : 5, x0 = Math.floor(-vue.ox / k / pas) * pas, x1 = (W - vue.ox) / k, y0 = Math.floor((vue.oy - H) / k / pas) * pas, y1 = vue.oy / k;
    let g = "";
    for (let x = x0; x <= x1; x += pas) g += `M${sx(x).toFixed(1)} 0V${H}`;
    for (let y = y0; y <= y1; y += pas) g += `M0 ${sy(y).toFixed(1)}H${W}`;
    h.push(`<path d="${g}" stroke="#DCE3ED" stroke-width="1" fill="none"/>`);
    /* l'image du plan */
    const F = P.fonds[niv];
    if (F && app.urlFond(niv)) h.push(`<image id="fond-img" href="${app.urlFond(niv)}" x="${sx(F.x)}" y="${sy(F.y + F.h)}" width="${F.w * k}" height="${F.h * k}" opacity="${F.op ?? 0.55}" preserveAspectRatio="none"/>`);
    const els = M.duNiveau(P, niv);
    /* curseur Avant ↔ Après : chaque élément nouveau ou qui disparaît est dessiné dans un groupe transparent */
    const opEl = S().mode === "travaux" ? M.opAvantApres(S().P, S().avantApres) : new Map();
    const chaque = (L, f) => L.forEach(el => {
      const o = opEl.has(el.id) ? opEl.get(el.id) : 1;
      if (o <= 0.02 && el.id !== sel) return;
      const n = h.length; f(el);
      if (o < 1 && h.length > n) { h.splice(n, 0, `<g opacity="${el.id === sel ? Math.max(o, 0.3) : o}">`); h.push(`</g>`); }
    });
    const terne = el => filtre && !M.concerne(el, filtre);
    /* pièces */
    chaque(els.filter(e => e.type === "piece" && e.geo.pts && e.geo.pts.length >= 3), el => {
      const so = el.faces && el.faces.sol, pl = el.faces && el.faces.plafond;
      const fill = so && so.statut !== "existant" && !terne(el) ? M.statut(so.statut).c + "33" : el.exterieur ? "#E3F1DC" : "#FFFFFF";
      h.push(`<polygon points="${el.geo.pts.map(pt).join(" ")}" fill="${fill}" fill-opacity="${F ? 0.55 : 0.9}" stroke="${el.exterieur ? "#6FA35A" : "none"}" stroke-width="1.5" stroke-dasharray="${el.exterieur ? "6 4" : ""}"/>`);
      if (pl && pl.statut !== "existant" && !terne(el)) h.push(`<polygon points="${el.geo.pts.map(pt).join(" ")}" fill="none" stroke="${M.statut(pl.statut).c}" stroke-width="3" stroke-dasharray="7 5" transform="" class="plafond"/>`);
      /* hourdis : leurs joints tous les 60 cm, dans le sens choisi, et une flèche de portée */
      if (el.mat === "hourdis" && !terne(el)) {
        const c = M.calepinageHourdis(el), xs = el.geo.pts.map(p => p[0]), ys = el.geo.pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), cid = "hd" + el.id;
        let d = "";
        if (c.sens === "x") for (let y = y0 + 0.6; y < y1 - 0.05; y += 0.6) d += `M${pt([x0, y])}L${pt([x1, y])}`;
        else for (let x = x0 + 0.6; x < x1 - 0.05; x += 0.6) d += `M${pt([x, y0])}L${pt([x, y1])}`;
        const m = [(x0 + x1) / 2, (y0 + y1) / 2], a = c.sens === "x" ? [x0 + 0.25, m[1] + 0.3] : [m[0] + 0.3, y0 + 0.25], b = c.sens === "x" ? [x1 - 0.25, m[1] + 0.3] : [m[0] + 0.3, y1 - 0.25];
        h.push(`<clipPath id="${cid}"><polygon points="${el.geo.pts.map(pt).join(" ")}"/></clipPath><g clip-path="url(#${cid})" pointer-events="none"><polygon points="${el.geo.pts.map(pt).join(" ")}" fill="#B9BCBF" fill-opacity=".28"/><path d="${d}" stroke="#7E8489" stroke-width="1" opacity=".8"/><path d="M${pt(a)}L${pt(b)}" stroke="#3C4552" stroke-width="2" marker-start="url(#fleche-h)" marker-end="url(#fleche-h)"/></g>`);
      }
      if (el.aVerifier) h.push(`<polygon points="${el.geo.pts.map(pt).join(" ")}" fill="#D93A3A" fill-opacity=".1" stroke="#D93A3A" stroke-width="2.5" stroke-dasharray="6 4"/>`);
    });
    /* pas de plan en photo : le niveau du dessous (du dessus pour un sous-sol) sert de guide, en gris */
    const G = F ? null : guide();
    if (G) {
      G.els.forEach(e => {
        if (e.type === "piece" && e.geo.pts && e.geo.pts.length >= 3) h.push(`<polygon points="${e.geo.pts.map(pt).join(" ")}" fill="none" stroke="#9AA6B8" stroke-width="1.2" stroke-dasharray="5 5" opacity=".7" pointer-events="none"/>`);
      });
      G.els.forEach(e => {
        if (e.type === "mur") h.push(`<line x1="${sx(e.geo.a[0])}" y1="${sy(e.geo.a[1])}" x2="${sx(e.geo.b[0])}" y2="${sy(e.geo.b[1])}" stroke="#9AA6B8" stroke-width="${Math.max(2, (e.geo.ep || 0.1) * k)}" stroke-linecap="square" opacity=".35" pointer-events="none"/>`);
      });
      G.els.forEach(e => {
        if (e.type === "piece" && e.geo.pts && e.geo.pts.length >= 3 && e.nom) { const c = M.centre(e.geo.pts); h.push(`<text x="${sx(c[0])}" y="${sy(c[1]) + 30}" text-anchor="middle" font-size="11" fill="#8A96A8" font-style="italic" pointer-events="none">${esc(e.nom)}</text>`); }
      });
    }
    /* escaliers */
    chaque(els.filter(e => e.type === "escalier"), el => {
      const larg = el.geo.larg, L = M.ligneEscalier(el), c = el.statut === "existant" ? "#8A94A3" : M.statut(el.statut).c, pr = M.profilEscalier(P, el);
      let fond = "", d = "", s0 = 0, pal = "";
      for (let i = 0; i + 1 < L.length; i++) {
        const a = L[i], b = L[i + 1], l = M.dist(a, b) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, nx = (-uy * larg) / 2, ny = (ux * larg) / 2;
        /* aux coudes, le tronçon déborde d'une demi-largeur : le carré du quart tournant est couvert */
        const e0 = i > 0 ? larg / 2 : 0, e1 = i + 2 < L.length ? larg / 2 : 0;
        const A = [a[0] - ux * e0, a[1] - uy * e0], B = [b[0] + ux * e1, b[1] + uy * e1];
        fond += `<polygon points="${[[A[0] + nx, A[1] + ny], [B[0] + nx, B[1] + ny], [B[0] - nx, B[1] - ny], [A[0] - nx, A[1] - ny]].map(pt).join(" ")}" fill="#fff" stroke="${c}" stroke-width="1.5"/>`;
        /* un trait par marche (le vrai nombre de marches) */
        pr.bornes.forEach(x => { const t = x - s0; if (t <= e0 + 0.01 || t >= l - e1 - 0.01) return; const cx = a[0] + ux * t, cy = a[1] + uy * t; d += `M${pt([cx + nx, cy + ny])}L${pt([cx - nx, cy - ny])}`; });
        if (i + 2 < L.length) {
          const q = L[i + 1], m = L[i + 2], lm = M.dist(q, m) || 1, vx = (m[0] - q[0]) / lm, vy = (m[1] - q[1]) / lm, h2 = larg / 2;
          if (pr.palier && pr.palier.i === i) {
            /* palier : un carré plat, carrelé */
            const C = [[q[0] + (ux + vx) * h2, q[1] + (uy + vy) * h2], [q[0] + (ux - vx) * h2, q[1] + (uy - vy) * h2], [q[0] + (-ux - vx) * h2, q[1] + (-uy - vy) * h2], [q[0] + (vx - ux) * h2, q[1] + (vy - uy) * h2]];
            pal += `<polygon points="${C.map(pt).join(" ")}" fill="${pr.palier.mat === "carrelage" ? "url(#carreaux)" : M.COUL_MAT[pr.palier.mat]}" stroke="${c}" stroke-width="1.5"/>`;
            if (k > 25) pal += `<text x="${sx(q[0])}" y="${sy(q[1]) + 4}" text-anchor="middle" class="nom-palier">Palier</text>`;
          } else d += `M${pt([q[0] + (vx - ux) * h2, q[1] + (vy - uy) * h2])}L${pt([q[0] + (ux - vx) * h2, q[1] + (uy - vy) * h2])}`; /* quart tournant : marches en diagonale */
        }
        s0 += M.dist(a, b);
      }
      h.push(fond.replace(/stroke-width="1.5"\/>/g, 'stroke-width="1.5" stroke-linejoin="round"/>') + `<path d="${d}" stroke="${c}" stroke-width="1"/>` + pal);
      const b = L[L.length - 1];
      h.push(`<polyline points="${L.map(pt).join(" ")}" fill="none" stroke="${c}" stroke-width="1.5"/><circle cx="${sx(b[0])}" cy="${sy(b[1])}" r="3.5" fill="${c}"/>`);
    });
    /* murs */
    const cotesMurs = [];
    chaque(els.filter(e => e.type === "mur"), el => {
      if (k >= 18 && M.dist(el.geo.a, el.geo.b) >= 0.3 && !(filtre && terne(el))) cotesMurs.push(el);
      const { a, b, ep } = el.geo, L = M.dist(a, b);
      if (L < 0.01) return;
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, nx = (-uy * ep) / 2, ny = (ux * ep) / 2;
      const coins = [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
      const t = terne(el), st = M.statut(el.statut);
      const fill = t ? "#C9D0D9" : el.statut === "a_supprimer" ? "url(#hachure)" : el.statut === "existant" ? COUL_MUR : st.c;
      /* fondation sous le mur : le contour de la semelle, en pointillés */
      const fo = !t && M.fondationDe(el);
      if (fo) { const l2 = fo.l / 200, d = Math.max(0, l2 - ep / 2), fx = -uy * l2, fy = ux * l2, a2 = [a[0] - ux * d, a[1] - uy * d], b2 = [b[0] + ux * d, b[1] + uy * d]; h.push(`<polygon points="${[[a2[0] + fx, a2[1] + fy], [b2[0] + fx, b2[1] + fy], [b2[0] - fx, b2[1] - fy], [a2[0] - fx, a2[1] - fy]].map(pt).join(" ")}" fill="rgba(127,132,135,.18)" stroke="#5E6670" stroke-width="1.2" stroke-dasharray="5 3" pointer-events="none"/>`); }
      h.push(`<polygon points="${coins.map(pt).join(" ")}" fill="${fill}" stroke="${t ? "#C9D0D9" : el.statut === "a_supprimer" ? st.c : "#3C4552"}" stroke-width="${el.statut === "a_supprimer" ? 1.5 : 0.6}"/>`);
      /* bloc choisi par le maçon : la couleur du bloc et les joints, à la vraie longueur des blocs */
      const mm = !t && el.statut !== "a_supprimer" && M.matMur(el.mat, el);
      if (mm) {
        h.push(`<polygon points="${coins.map(pt).join(" ")}" fill="${mm.coul}" stroke="${el.statut === "existant" ? "#3C4552" : st.c}" stroke-width="${el.statut === "existant" ? 0.6 : 1.6}"/>`);
        const pas = (mm.L + mm.joint) / 100;
        if (pas * k >= 4) for (let x = pas; x < L - 0.01; x += pas) { const c = [a[0] + ux * x, a[1] + uy * x]; h.push(`<line x1="${sx(c[0] + nx).toFixed(1)}" y1="${sy(c[1] + ny).toFixed(1)}" x2="${sx(c[0] - nx).toFixed(1)}" y2="${sy(c[1] - ny).toFixed(1)}" stroke="rgba(255,255,255,.7)" stroke-width="1" pointer-events="none"/>`); }
      }
      /* faces à replafonner : une bande de couleur du côté concerné */
      ["A", "B"].forEach(f => {
        const Fc = (el.faces || {})[f];
        if (!Fc || Fc.statut === "existant" || (filtre && filtre !== "plafonnage")) return;
        const z = M.zoneFace(P, el, f), s = f === "A" ? 1 : -1, e1 = ep / 2, e2 = ep / 2 + Math.max(0.05, 5 / k);
        const q = (tt, e) => [a[0] + ux * tt - uy * e * s, a[1] + uy * tt + ux * e * s];
        h.push(`<polygon points="${[q(z.t0, e1), q(z.t1, e1), q(z.t1, e2), q(z.t0, e2)].map(pt).join(" ")}" fill="${M.statut(Fc.statut).c}"/>`);
      });
    });
    /* la longueur de chaque mur, posée à côté de lui (on la touche pour la changer) */
    /* le métrage se lit sur les faces visibles : chaque morceau de face entre deux murs a sa longueur (on la touche pour la changer) */
    const ctxM = M.contexteMurs(P, niv);
    const cotesH = cotesMurs.flatMap(el => { if (!ctxM.rects.has(el.id)) return []; const F = M.facesVisibles(P, el, ctxM); return ["A", "B"].flatMap(f => F[f].map(([t0, t1], i) => t1 - t0 >= 0.15 ? coteFace(el, f, i, t0, t1, app.modifiable(el)) : "")); });
    /* portes et fenêtres : un trou dans le mur + le symbole */
    /* une ouverture qui en remplace une autre se dessine par-dessus, en couleur transparente */
    chaque(els.filter(e => M.TYPES[e.type].forme === "ouverture").sort((a, b) => !!a.remplace - !!b.remplace), el => {
      const o = M.posOuverture(P, el);
      if (!o) return;
      const ep = o.mur.geo.ep, nx = (-o.uy * ep) / 2, ny = (o.ux * ep) / 2, t = terne(el), rp = !!el.remplace && !t;
      const c = t ? "#C9D0D9" : el.statut === "existant" ? "#2D3642" : M.statut(el.statut).c;
      if (rp) h.push(`<g opacity=".8">`);
      /* linteau : un trait épais au-dessus de l'ouverture, qui dépasse de chaque côté */
      if (!t && M.matAutre(el.linteau)) { const ap = M.HYPOTHESES.appuiLinteau, q = (d, e) => [o.x + o.ux * d + nx * e, o.y + o.uy * d + ny * e], l2 = el.geo.l / 2 + ap; h.push(`<polygon points="${[q(-l2, 1.25), q(l2, 1.25), q(l2, -1.25), q(-l2, -1.25)].map(pt).join(" ")}" fill="${M.matAutre(el.linteau).coul}" opacity=".85" pointer-events="none"/>`); }
      h.push(`<polygon points="${[[o.a[0] + nx, o.a[1] + ny], [o.b[0] + nx, o.b[1] + ny], [o.b[0] - nx, o.b[1] - ny], [o.a[0] - nx, o.a[1] - ny]].map(pt).join(" ")}" fill="${rp ? c : "#fff"}" fill-opacity="${rp ? 0.3 : 1}" stroke="${c}" stroke-width="${rp ? 2 : 1}"/>`);
      if (el.type === "baie") {
        /* ouverture sans porte : le mur s'arrête, deux traits aux bords */
        h.push(`<path d="M${pt([o.a[0] + nx, o.a[1] + ny])}L${pt([o.a[0] - nx, o.a[1] - ny])}M${pt([o.b[0] + nx, o.b[1] + ny])}L${pt([o.b[0] - nx, o.b[1] - ny])}" stroke="${c}" stroke-width="2"/>`);
        h.push(`<path d="M${pt(o.a)}L${pt(o.b)}" stroke="${c}" stroke-width="1" stroke-dasharray="2 4" opacity=".6"/>`);
      } else if (/porte/.test(el.type) && el.type !== "porte_fenetre" && el.type !== "porte_garage") {
        /* battant + arc d'ouverture (côté A, ou B si inversé) */
        /* miroir : les charnières passent de l'autre côté (bout B) */
        const s = el.geo.inv ? -1 : 1, mi = !!el.geo.mir, l = el.geo.l, piv = mi ? o.b : o.a, fin = mi ? o.a : o.b, bout = [piv[0] - o.uy * l * s, piv[1] + o.ux * l * s];
        h.push(`<path d="M${pt(piv)}L${pt(bout)}M${pt(bout)}A${l * k} ${l * k} 0 0 ${(s > 0) !== mi ? 1 : 0} ${pt(fin)}" stroke="${c}" stroke-width="1.4" fill="none"/>`);
      } else {
        const d = ep / 6;
        h.push(`<path d="M${pt([o.a[0] - o.uy * d, o.a[1] + o.ux * d])}L${pt([o.b[0] - o.uy * d, o.b[1] + o.ux * d])}M${pt([o.a[0] + o.uy * d, o.a[1] - o.ux * d])}L${pt([o.b[0] + o.uy * d, o.b[1] - o.ux * d])}" stroke="${c}" stroke-width="2"/>`);
        if (el.type === "porte_garage") h.push(`<path d="M${pt(o.a)}L${pt(o.b)}" stroke="${c}" stroke-width="1" stroke-dasharray="4 3"/>`);
      }
      if (rp) h.push(`</g>`);
    });
    /* noms des pièces et m² (nets : sans l'épaisseur des murs) */
    const ctxS = M.contexteMurs(P, niv);
    chaque(els.filter(e => e.type === "piece" && e.geo.pts && e.geo.pts.length >= 3), el => {
      const c = M.posNom(P, el), pl = el.faces && el.faces.plafond;
      const nv = M.nomVu(el, S().mode === "travaux", S().avantApres ?? 0.5);
      const lignes = [`<tspan x="${sx(c[0])}" font-weight="800"${nv.autre && nv.apres ? ` fill="#1F8A4C"` : ""}>${el.exterieur ? "🌳 " : ""}${esc(nv.nom)}</tspan>`, `<tspan x="${sx(c[0])}" dy="15">${f2(M.surfaceSol(P, el, ctxS))} m²</tspan>`];
      if (nv.autre) lignes.push(`<tspan x="${sx(c[0])}" dy="15" fill="#6B7685" font-style="italic">${nv.apres ? "avant :" : "après :"}</tspan><tspan dx="4" fill="#6B7685" font-style="italic">${esc(nv.autre)}</tspan>`);
      if (el.aVerifier) lignes.push(`<tspan x="${sx(c[0])}" dy="15" fill="#D93A3A" font-weight="800">⚠️ À vérifier</tspan>`);
      const zs = M.solPiece(P, el);
      if (zs > 0) lignes.push(`<tspan x="${sx(c[0])}" dy="15" fill="#8A6A3E" font-weight="800">Sur le palier (+${f2(zs)} m)</tspan>`);
      if (pl && pl.statut !== "existant" && !terne(el)) lignes.push(`<tspan x="${sx(c[0])}" dy="15" fill="${M.statut(pl.statut).c}" font-weight="800">Plafond : ${esc(M.statut(pl.statut).nom)}</tspan>`);
      if (k > 12) h.push(`<text x="${sx(c[0])}" y="${sy(c[1]) - 4}" class="nom-piece" text-anchor="middle">${lignes.join("")}</text>`);
    });
    /* velux (au plafond) */
    chaque(els.filter(e => e.type === "velux" && visible(e, filtre)), el => {
      const c = [el.geo.x, el.geo.y], l = el.geo.l / 2, p = el.geo.p / 2, r = el.geo.rot || 0, t = terne(el);
      const coul = t ? "#C9D0D9" : el.statut === "existant" ? "#2D3642" : M.statut(el.statut).c;
      const Q = [[-l, -p], [l, -p], [l, p], [-l, p]].map(([u, v]) => M.tourner([c[0] + u, c[1] + v], c, r));
      h.push(`<polygon points="${Q.map(pt).join(" ")}" fill="#CFE6FA" fill-opacity=".6" stroke="${coul}" stroke-width="2" stroke-dasharray="5 3"/><path d="M${pt(Q[0])}L${pt(Q[2])}M${pt(Q[1])}L${pt(Q[3])}" stroke="${coul}" stroke-width="1"/>`);
    });
    /* équipements : une pastille avec l'icône, bordée de la couleur du statut */
    chaque(els.filter(e => M.TYPES[e.type].forme === "point" && visible(e, filtre)), el => {
      const T = M.TYPES[el.type], c = el.statut === "existant" ? "#6B7685" : M.statut(el.statut).c, X = sx(el.geo.x), Y = sy(el.geo.y), R = 12;
      h.push(`<g class="pastille"><circle cx="${X}" cy="${Y}" r="${R}" fill="#fff" stroke="${c}" stroke-width="3"/><text x="${X}" y="${Y + 4.5}" text-anchor="middle" font-size="12">${T.ico}</text>${el.statut === "a_supprimer" ? `<path d="M${X - 9} ${Y - 9}L${X + 9} ${Y + 9}" stroke="${c}" stroke-width="2.5"/>` : ""}${(+el.quantite || 1) > 1 ? `<circle cx="${X + 11}" cy="${Y - 11}" r="7.5" fill="${c}"/><text x="${X + 11}" y="${Y - 7.5}" text-anchor="middle" font-size="10" font-weight="800" fill="#fff">${+el.quantite}</text>` : ""}</g>`);
    });
    /* sélection (et sélection multiple : surlignée, sans poignées) */
    const surligner = (s, mod) => {
      const f = M.TYPES[s.type].forme, o = "#EC8224";
      if (s.geo.via) {
        const L = M.ligneEscalier(s);
        h.push(`<polyline points="${L.map(pt).join(" ")}" fill="none" stroke="${o}" stroke-width="${s.geo.larg * k + 4}" stroke-opacity=".35" stroke-linejoin="round"/>`);
        L.forEach(q => mod && h.push(`<circle cx="${sx(q[0])}" cy="${sy(q[1])}" r="9" fill="#fff" stroke="${o}" stroke-width="3"/>`));
      } else if (s.geo.a) {
        h.push(`<path d="M${pt(s.geo.a)}L${pt(s.geo.b)}" stroke="${o}" stroke-width="${Math.max(4, (s.geo.ep || s.geo.larg || 0.1) * k + 4)}" stroke-opacity=".35" stroke-linecap="round"/>`);
        [s.geo.a, s.geo.b].forEach(q => mod && h.push(`<circle cx="${sx(q[0])}" cy="${sy(q[1])}" r="9" fill="#fff" stroke="${o}" stroke-width="3"/>`));
        if ((s.type !== "mur" || k < 18) && !S().multi) h.push(cote(s.geo.a, s.geo.b, 18 + (s.geo.ep || 0) * k / 2));
      } else if (s.geo.pts) {
        h.push(`<polygon points="${s.geo.pts.map(pt).join(" ")}" fill="${o}" fill-opacity=".12" stroke="${o}" stroke-width="3"/>`);
        s.geo.pts.forEach(q => mod && h.push(`<circle cx="${sx(q[0])}" cy="${sy(q[1])}" r="9" fill="#fff" stroke="${o}" stroke-width="3"/>`));
      } else if (f === "ouverture") {
        const p = M.posOuverture(P, s);
        if (p) { h.push(`<path d="M${pt(p.a)}L${pt(p.b)}" stroke="${o}" stroke-width="${p.mur.geo.ep * k + 8}" stroke-opacity=".45"/>`); if (!S().multi) h.push(cote(p.a, p.b, 16 + (p.mur.geo.ep * k) / 2)); }
      } else h.push(`<circle cx="${sx(s.geo.x)}" cy="${sy(s.geo.y)}" r="17" fill="none" stroke="${o}" stroke-width="3"/>`);
    };
    (S().multi || []).forEach(id => { const e = M.parId(P, id); if (e && e.niveau === niv) surligner(e, false); });
    const s = sel && M.parId(P, sel);
    if (s && s.niveau === niv) surligner(s, app.modifiable(s));
    /* tracé en cours */
    if (trace) {
      const L = [...trace.pts, ...(trace.apercu ? [trace.apercu] : [])], c = outil.nom === "echelle" ? "#7B2FBF" : outil.statut && outil.statut !== "existant" ? M.statut(outil.statut).c : "#022250";
      if (L.length) h.push(`<polyline points="${L.map(pt).join(" ")}" fill="none" stroke="${c}" stroke-width="${outil.nom === "mur" ? Math.max(3, 0.1 * k) : 3}" stroke-dasharray="${outil.nom === "mur" ? "" : "8 5"}" stroke-linecap="round" opacity=".8"/>`);
      L.forEach((q, i) => h.push(`<circle cx="${sx(q[0])}" cy="${sy(q[1])}" r="${i === L.length - 1 && trace.apercu ? 8 : 6}" fill="#fff" stroke="${c}" stroke-width="3"/>`));
      for (let i = outil.nom === "mur" ? Math.max(1, trace.pts.length) : 1; i < L.length; i++) h.push(cote(L[i - 1], L[i], 20));
      if (trace.apercu) { const X = sx(trace.apercu[0]), Y = sy(trace.apercu[1]); h.push(`<path d="M${X - 30} ${Y}H${X + 30}M${X} ${Y - 30}V${Y + 30}" stroke="${c}" stroke-width="1" opacity=".6"/>`); }
    }
    h.push(...cotesH);
    /* cadenas (par-dessus tout), seulement sur l'élément choisi : ouvert ou fermé ; on le touche pour basculer */
    const selEl = sel && M.parId(S().P, sel);
    els.filter(e => selEl && e.id === selEl.id && (e.verrou || S().mode === "maison" || e.travaux)).forEach(el => {
      const q = posCadenas(el), X = sx(q[0]).toFixed(1), Y = sy(q[1]), ferme = !!el.verrou;
      h.push(`<g class="cadenas" data-cadenas="${el.id}"><circle cx="${X}" cy="${Y.toFixed(1)}" r="20" fill="transparent"/><circle cx="${X}" cy="${Y.toFixed(1)}" r="13" fill="${ferme ? "#022250" : "#fff"}" stroke="${ferme ? "#022250" : "#EC8224"}" stroke-width="2"/><text x="${X}" y="${(Y + 5).toFixed(1)}" text-anchor="middle" font-size="14">${ferme ? "🔒" : "🔓"}</text></g>`);
    });
    if (mesureEchelle) h.push(`<path d="M${pt(mesureEchelle[0])}L${pt(mesureEchelle[1])}" stroke="#7B2FBF" stroke-width="3"/>`);
    /* échelle graphique */
    const m1 = k >= 30 ? 1 : k >= 8 ? 5 : 10;
    h.push(`<g class="echelle-g"><path d="M12 ${H - 14}h${m1 * k}" stroke="#022250" stroke-width="3"/><text x="12" y="${H - 20}" font-size="11" font-weight="700" fill="#022250">${m1} m</text></g>`);
    svg.innerHTML = h.join("");
  }
  /* une cote (longueur) écrite le long d'un segment */
  function cote(a, b, decal = 18, mur = null) {
    const L = M.dist(a, b);
    if (L < 0.05) return "";
    if (mur) {
      /* cote d'un mur : une étiquette qu'on touche pour changer la longueur */
      const X1 = sx(a[0]), Y1 = sy(a[1]), X2 = sx(b[0]), Y2 = sy(b[1]), dx = X2 - X1, dy = Y2 - Y1, l = Math.hypot(dx, dy) || 1;
      const t = `${f2(L)} m`, w = t.length * 6.6 + 10, nx = -dy / l, ny = dx / l;
      /* l'étiquette (horizontale) est posée à côté du mur, sans le recouvrir : on peut toujours toucher le mur */
      const dc = (mur.ep || 0) / 2 + 5 + Math.abs(nx) * w / 2 + Math.abs(ny) * 9;
      const cx = (X1 + X2) / 2 + nx * dc, cy = (Y1 + Y2) / 2 + ny * dc;
      const on = editionCote && editionCote.id === mur.id;
      return `<g class="cote cote-mur${mur.mod ? " modif" : ""}" data-cote="${mur.id}"><rect x="${(cx - w / 2).toFixed(1)}" y="${(cy - 9).toFixed(1)}" width="${w.toFixed(1)}" height="18" rx="9" fill="${on ? "#EC8224" : "#fff"}" stroke="${mur.mod ? "#022250" : "#B8C2CF"}" stroke-width="${mur.mod ? 1.2 : 0.8}"/><text x="${cx.toFixed(1)}" y="${(cy + 0.5).toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="11.5" font-weight="800" fill="${on ? "#fff" : "#022250"}">${t}</text></g>`;
    }
    const X1 = sx(a[0]), Y1 = sy(a[1]), X2 = sx(b[0]), Y2 = sy(b[1]), dx = X2 - X1, dy = Y2 - Y1, l = Math.hypot(dx, dy) || 1;
    let nx = -dy / l, ny = dx / l;
    const cx = (X1 + X2) / 2 + nx * decal, cy = (Y1 + Y2) / 2 + ny * decal;
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    return `<g class="cote"><text x="${cx}" y="${cy}" transform="rotate(${ang.toFixed(1)} ${cx} ${cy})" text-anchor="middle" dominant-baseline="middle" paint-order="stroke" stroke="#fff" stroke-width="4" font-size="12" font-weight="800" fill="#022250">${f2(L)} m</text></g>`;
  }

  /* une cote de face : le long de la face, côté pièce, en petit */
  function coteFace(el, f, i, t0, t1, mod) {
    const a = M.pointFace(el, f, t0), b = M.pointFace(el, f, t1), L = t1 - t0;
    const X1 = sx(a[0]), Y1 = sy(a[1]), X2 = sx(b[0]), Y2 = sy(b[1]), dx = X2 - X1, dy = Y2 - Y1, l = Math.hypot(dx, dy) || 1;
    const t = `${f2(L)}`, w = t.length * 6 + 8;
    if (l < w + 4) return ""; // trop court à l'écran : on ne l'écrit pas
    /* vers l'extérieur de la face (loin de l'axe du mur) */
    const s = f === "A" ? 1 : -1, ux = (el.geo.b[0] - el.geo.a[0]), uy = (el.geo.b[1] - el.geo.a[1]), ul = Math.hypot(ux, uy) || 1;
    const nX = (-uy / ul) * s, nY = -(ux / ul) * s; // normale à l'écran (y inversé)
    const cx = (X1 + X2) / 2 + nX * 9, cy = (Y1 + Y2) / 2 + nY * 9;
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    const on = editionCote && editionCote.cle === `${el.id}:${f}:${i}`;
    return `<g class="cote cote-mur cote-face${mod ? " modif" : ""}" data-cote="${el.id}:${f}:${i}" data-l="${L.toFixed(3)}" transform="rotate(${ang.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)})"><rect x="${(cx - w / 2).toFixed(1)}" y="${(cy - 7.5).toFixed(1)}" width="${w.toFixed(1)}" height="15" rx="7.5" fill="${on ? "#EC8224" : "#fff"}" fill-opacity="${on ? 1 : 0.92}" stroke="${mod ? "#9FB0C6" : "#D5DCE6"}" stroke-width=".8"/><text x="${cx.toFixed(1)}" y="${(cy + 0.5).toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="10.5" font-weight="800" fill="${on ? "#fff" : "#022250"}">${t}</text></g>`;
  }

  /* ---------- cadrer : tout le niveau à l'écran ---------- */
  function cadrer(marges = {}) {
    if (!S().P) return;
    const haut = marges.haut || 0, bas = marges.bas || 0;
    const { P, niv } = S(), W = svg.clientWidth || 360, H = (svg.clientHeight || 500) - haut - bas;
    const pts = M.duNiveau(P, niv).flatMap(el => (el.geo.a ? [el.geo.a, el.geo.b] : el.geo.pts ? el.geo.pts : el.geo.x != null ? [[el.geo.x, el.geo.y]] : []));
    const F = P.fonds[niv];
    if (F) pts.push([F.x, F.y], [F.x + F.w, F.y + F.h]);
    if (!pts.length) pts.push([0, 0], [10, 8]);
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    vue.k = Math.max(4, Math.min(200, Math.min((W - 60) / Math.max(1, x1 - x0), (H - 70) / Math.max(1, y1 - y0))));
    vue.ox = W / 2 - ((x0 + x1) / 2) * vue.k;
    vue.oy = haut + H / 2 + ((y0 + y1) / 2) * vue.k;
    dessiner();
  }

  /* ---------- outils ---------- */
  function choisirOutil(nom, opts = {}) {
    if (trace && outil.nom === "piece" && trace.pts.length >= 3) finirPiece();
    outil = { nom, ...opts };
    trace = ["mur", "piece", "escalier", "echelle"].includes(nom) ? { pts: [], apercu: null } : null;
    mesureEchelle = null;
    svg.dataset.outil = nom;
    dessiner();
  }
  function terminer() {
    if (outil.nom === "piece" && trace && trace.pts.length >= 3) finirPiece();
    choisirOutil("choisir");
    app.outilFini();
  }
  /* « Valider » : la pièce se ferme sur le premier coin, et on peut tout de suite en dessiner une autre */
  function validerPiece() {
    if (outil.nom !== "piece" || !trace || trace.pts.length < 3) return false;
    finirPiece(); dessiner(); app.infoTrace(0);
    return true;
  }
  function finirPiece() {
    const pts = trace.pts.slice(), auto = trace.auto;
    trace = { pts: [], apercu: null };
    if (pts.length < 3) return;
    app.modifier(P => {
      /* créée d'un toucher : liée aux murs (elle les suit) ; dessinée coin par coin : libre (un coin cuisine dans un grand espace…) */
      const el = M.creer("piece", S().niv, auto ? { pts, lie: true, graine: auto } : { pts, libre: true }, outil.statut || "existant");
      if (outil.exterieur) { el.exterieur = true; el.nom = "Terrasse"; }
      else el.nom = "Pièce " + (M.duNiveau(P, S().niv).filter(e => e.type === "piece").length + 1);
      P.elements.push(el);
      app.choisir(el.id, { renommer: true });
    });
  }
  /* un point posé avec un outil de tracé */
  function poserPoint(p) {
    const { niv } = S();
    if (outil.nom === "mur") {
      const prec = trace.pts[trace.pts.length - 1];
      trace.pts.push(p);
      if (prec && M.dist(prec, p) > 0.05) app.modifier(P => {
        const w = M.creer("mur", niv, { a: prec, b: p, ep: outil.ep || 0.1 }, outil.statut || "existant"); if (outil.mat) w.mat = outil.mat; P.elements.push(w); trace.murs = trace.murs || []; trace.murs[trace.pts.length - 2] = w.id;
        /* outil intelligent : le mur se raccorde tout seul aux murs voisins (coin refermé, bout qui dépasse coupé) */
        if (S().aimant !== false && M.corrigerMurs(P, niv, [w.id])) { trace.pts[trace.pts.length - 2] = [...w.geo.a]; trace.pts[trace.pts.length - 1] = [...w.geo.b]; }
      });
      else dessiner();
      app.infoTrace(trace.pts.length);
    } else if (outil.nom === "piece") {
      /* premier toucher dans un espace fermé par des murs : la pièce se crée toute seule, collée aux faces des murs */
      if (!trace.pts.length) { const auto = M.pieceAuto(S().P, niv, p); if (auto) { trace.pts = auto; trace.auto = [...p]; finirPiece(); return; } }
      if (trace.pts.length >= 3 && M.dist(trace.pts[0], p) < 0.01) { finirPiece(); choisirOutil("choisir"); app.outilFini(); return; }
      trace.pts.push(p);
      dessiner();
      app.infoTrace(trace.pts.length);
    } else if (outil.nom === "escalier" || outil.nom === "echelle") {
      trace.pts.push(p);
      if (trace.pts.length === 2) {
        const [a, b] = trace.pts;
        if (outil.nom === "escalier") { app.modifier(P => { const el = M.creer("escalier", niv, { a, b, larg: 0.9 }, outil.statut || "a_creer"); P.elements.push(el); app.choisir(el.id); }); choisirOutil("choisir"); app.outilFini(); }
        else { mesureEchelle = [a, b]; trace = null; dessiner(); app.demanderCote(M.dist(a, b)); }
      } else { dessiner(); app.infoTrace(trace.pts.length); }
    }
  }

  /* ---------- changer la longueur d'un mur en touchant sa cote (un champ s'ouvre sur place) ---------- */
  function coteSous(cx, cy) {
    const sous = document.elementsFromPoint(cx, cy);
    if (sous.some(x => x.closest && x.closest(".cadenas"))) return null; // un cadenas posé dessus passe avant
    const g = sous.map(x => x.closest && x.closest(".cote-mur.modif")).find(Boolean);
    return g ? g.dataset.cote : null;
  }
  function editerCote(cle) {
    const [id, f, si] = String(cle).split(":"), P = S().P, el = M.parId(P, id);
    if (!el || !app.modifiable(el)) return;
    /* la face touchée : sa longueur visible, et le bout du mur qui bouge (le début si c'est le premier morceau d'une face coupée) */
    let L0 = M.longueur(el), bout = "b";
    if (f) { const F = M.facesVisibles(P, el)[f] || [], i = +si, m = F[i]; if (m) { L0 = m[1] - m[0]; bout = i === 0 && F.length > 1 ? "a" : "b"; } }
    fermerCote();
    editionCote = { id, cle, L0, bout };
    dessiner();
    const g = svg.querySelector(`[data-cote="${cle}"] rect`);
    if (!g) return;
    const r = g.getBoundingClientRect(), rh = hote.getBoundingClientRect();
    const inp = document.createElement("input");
    inp.className = "cote-in"; inp.inputMode = "decimal"; inp.enterKeyHint = "done";
    inp.value = f2(L0); inp.setAttribute("aria-label", "Longueur de la face du mur en mètres");
    inp.style.left = `${Math.max(4, Math.min(rh.width - 96, r.left - rh.left + r.width / 2 - 46))}px`;
    inp.style.top = `${Math.max(4, r.top - rh.top + r.height / 2 - 17)}px`;
    hote.appendChild(inp);
    editionCote.inp = inp;
    let fait = false;
    const valider = () => {
      if (fait) return; fait = true;
      const v = parseFloat(String(inp.value).replace(",", "."));
      fermerCote();
      if (v > 0.05 && v < 100 && Math.abs(v - L0) > 0.004) changerLongueurMur(id, M.longueur(el) + v - L0, bout);
      else dessiner();
    };
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); valider(); } if (e.key === "Escape") { fait = true; fermerCote(); dessiner(); } });
    inp.addEventListener("blur", valider);
    inp.focus(); inp.select();
  }
  function fermerCote() {
    if (editionCote && editionCote.inp) editionCote.inp.remove();
    editionCote = null;
  }
  /* la nouvelle longueur : le début du mur reste en place, le bout bouge.
     Pendant le tracé, les points suivants suivent (la suite des cloisons se décale) ; sinon, le mur voisin suit le coin. */
  function changerLongueurMur(id, v, bout = "b") {
    app.modifier(P => {
      const el = M.parId(P, id); if (!el) return;
      if (bout === "a") { const { a, b } = el.geo, l0 = M.dist(a, b) || 1; M.deplacerBout(P, el, "a", [M.r2(b[0] + ((a[0] - b[0]) * v) / l0), M.r2(b[1] + ((a[1] - b[1]) * v) / l0)]); }
      else M.allongerMur(P, el, v, trace);
    });
  }

  /* ---------- gestes ---------- */
  const SEUIL = 7;
  svg.addEventListener("pointerdown", e => {
    svg.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) {
      /* deux doigts : zoom et déplacement (on abandonne le geste à un doigt) */
      if (geste && geste.type === "bouger" && geste.bouge) app.enregistrer();
      const [p1, p2] = [...ptrs.values()];
      geste = { type: "pince", d0: Math.hypot(p2.x - p1.x, p2.y - p1.y), k0: vue.k, c0: [(p1.x + p2.x) / 2, (p1.y + p2.y) / 2], ox0: vue.ox, oy0: vue.oy };
      if (trace) trace.apercu = null;
      return;
    }
    if (ptrs.size > 2) return;
    const p = versPlan(e.clientX, e.clientY);
    geste = { type: "?", x0: e.clientX, y0: e.clientY, p0: p, bouge: false };
    const cad = trace ? null : document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest && x.closest("[data-cadenas]")).find(Boolean);
    if (cad) { geste.type = "cadenas"; geste.id = cad.dataset.cadenas; return; }
    const ct = coteSous(e.clientX, e.clientY);
    if (ct) { geste.type = "cote"; geste.id = ct; return; }
    if (trace) {
      const depuis = trace.pts[trace.pts.length - 1];
      const a = aimanter(p, { depuis });
      geste.type = "trace"; geste.debut = a.p; trace.apercu = a.p;
      dessiner();
      return;
    }
    if (outil.nom === "choisir") {
      const h = sousLeDoigt(p);
      if (h && S().sel === h.el.id && app.modifiable(h.el)) {
        geste.type = "bouger"; geste.el = h.el; geste.poignee = h.poignee;
        preparerDeplacement(geste);
      } else { geste.type = "pan"; geste.hit = h; geste.ox0 = vue.ox; geste.oy0 = vue.oy; }
    }
  });
  svg.addEventListener("pointermove", e => {
    if (!ptrs.has(e.pointerId)) {
      /* souris sans bouton : aperçu du tracé */
      if (trace && e.pointerType === "mouse") { trace.apercu = aimanter(versPlan(e.clientX, e.clientY), { depuis: trace.pts[trace.pts.length - 1] }).p; dessiner(); }
      return;
    }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!geste) return;
    if (geste.type === "pince" && ptrs.size >= 2) {
      const [p1, p2] = [...ptrs.values()], d = Math.hypot(p2.x - p1.x, p2.y - p1.y), c = [(p1.x + p2.x) / 2, (p1.y + p2.y) / 2];
      const k = Math.max(4, Math.min(300, (geste.k0 * d) / (geste.d0 || 1))), r = svg.getBoundingClientRect();
      const cx0 = geste.c0[0] - r.left, cy0 = geste.c0[1] - r.top;
      vue.ox = c[0] - r.left - ((cx0 - geste.ox0) * k) / geste.k0;
      vue.oy = c[1] - r.top - ((cy0 - geste.oy0) * k) / geste.k0;
      vue.k = k;
      dessiner();
      return;
    }
    const dpx = Math.hypot(e.clientX - geste.x0, e.clientY - geste.y0);
    if (dpx > SEUIL) geste.bouge = true;
    const p = versPlan(e.clientX, e.clientY);
    if (geste.type === "trace") {
      const depuis = trace.pts.length ? trace.pts[trace.pts.length - 1] : geste.bouge ? geste.debut : null;
      trace.apercu = aimanter(p, { depuis }).p;
      if (!trace.pts.length && geste.bouge) { trace.apercu = aimanter(p, { depuis: geste.debut }).p; trace.tmp = geste.debut; }
      dessinerAvecDebut();
      app.infoLongueur(depuis ? M.dist(depuis, trace.apercu) : null);
    } else if (geste.type === "cadenas" && geste.bouge && S().sel === geste.id && app.modifiable(M.parId(S().P, geste.id) || { verrou: true })) {
      /* glisser depuis le cadenas ouvert de l'élément choisi : on déplace l'élément */
      geste.type = "bouger"; geste.el = M.parId(S().P, geste.id); geste.poignee = undefined; preparerDeplacement(geste);
    } else if ((geste.type === "cote" || geste.type === "cadenas") && geste.bouge) {
      geste.type = "pan"; geste.ox0 = vue.ox; geste.oy0 = vue.oy;
    } else if (geste.type === "pan" && geste.bouge) {
      vue.ox = geste.ox0 + (e.clientX - geste.x0); vue.oy = geste.oy0 + (e.clientY - geste.y0);
      dessiner();
    } else if (geste.type === "bouger" && geste.bouge) {
      if (!geste.note) { app.noter(); geste.note = true; }
      deplacement(geste, p);
      dessiner();
      app.rafraichirPanneau();
    }
  });
  function dessinerAvecDebut() {
    /* premier segment tracé d'un seul geste : on montre le point de départ */
    if (trace && !trace.pts.length && trace.tmp) { trace.pts = [trace.tmp]; dessiner(); trace.pts = []; }
    else dessiner();
  }
  const fin = e => {
    if (!ptrs.has(e.pointerId)) return;
    app.etat.finToucher = { t: Date.now(), x: e.clientX, y: e.clientY };
    ptrs.delete(e.pointerId);
    if (!geste) return;
    if (geste.type === "pince") { if (ptrs.size === 0) geste = null; return; }
    const p = versPlan(e.clientX, e.clientY), g = geste;
    geste = null;
    if (g.type === "trace") {
      const depuis = trace.pts[trace.pts.length - 1];
      const fin_ = trace.apercu || aimanter(p, { depuis }).p;
      trace.apercu = null; trace.tmp = null;
      if (!trace.pts.length && g.bouge && M.dist(g.debut, fin_) > 0.1) { poserPoint(g.debut); poserPoint(fin_); }
      else poserPoint(fin_);
      app.infoLongueur(null);
      return;
    }
    if (g.type === "cote") { if (!g.bouge) editerCote(g.id); return; }
    if (g.type === "cadenas") { app.basculerVerrou(g.id); return; }
    if (g.type === "bouger") {
      if (g.bouge && g.el && g.el.type === "mur" && S().aimant !== false) M.corrigerMurs(S().P, g.el.niveau, [g.el.id, ...(g.lies || []).map(l => l.w.id), ...(g.tees || []).map(t => t.w.id)]);
      if (g.bouge) app.enregistrer();
      return;
    }
    if (g.bouge) return;
    /* un simple toucher */
    if (outil.nom === "choisir") { const h = sousLeDoigt(p); app.choisir(h ? h.el.id : null); return; }
    if (outil.nom === "poser") { app.poser(outil.type, aimanter(p).p); return; }
    if (outil.nom === "choisirMur") {
      const mp = M.murProche(S().P, S().niv, p, Math.max(0.3, 18 / vue.k));
      if (mp) app.murChoisi(mp.m.id, outil.action, mp.r.s >= 0 ? "A" : "B", mp.r.tc); else app.info("Touche un mur.");
      return;
    }
    if (outil.nom === "choisirPiece") {
      const pc = M.pieceEn(S().P, S().niv, p);
      if (pc) app.pieceChoisie(pc.id, outil.action); else app.info("Touche une pièce.");
    }
  };
  svg.addEventListener("pointerup", fin);
  svg.addEventListener("pointercancel", fin);
  svg.addEventListener("wheel", e => {
    e.preventDefault();
    const r = svg.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top, k = Math.max(4, Math.min(300, vue.k * Math.exp(-e.deltaY * 0.0015)));
    vue.ox = cx - ((cx - vue.ox) * k) / vue.k; vue.oy = cy - ((cy - vue.oy) * k) / vue.k; vue.k = k;
    dessiner();
  }, { passive: false });
  svg.addEventListener("contextmenu", e => e.preventDefault());

  /* ---------- déplacer l'élément choisi ---------- */
  function preparerDeplacement(g) {
    const P = S().P, el = g.el;
    g.depart = M.clone(el.geo);
    g.lies = [];
    /* les murs qui touchent un bout de ce mur suivent */
    if (el.type === "mur") {
      const bouts = g.poignee ? [g.poignee] : ["a", "b"];
      P.elements.forEach(w => {
        if (w.type !== "mur" || w.id === el.id || w.niveau !== el.niveau || w.verrou) return;
        /* un mur dans le prolongement (par exemple l'autre morceau d'un mur coupé) ne suit pas quand on glisse tout le mur : il resterait de travers */
        if (!g.poignee) { const u = [el.geo.b[0] - el.geo.a[0], el.geo.b[1] - el.geo.a[1]], v = [w.geo.b[0] - w.geo.a[0], w.geo.b[1] - w.geo.a[1]]; if (Math.abs(u[0] * v[1] - u[1] * v[0]) < 0.05 * Math.hypot(...u) * Math.hypot(...v)) return; }
        ["a", "b"].forEach(k => bouts.forEach(kb => { if (M.dist(w.geo[k], el.geo[kb]) < 0.03) g.lies.push({ w, k, kb, depart: [...w.geo[k]] }); }));
      });
      /* les cloisons accrochées au milieu de ce mur (en T) le suivent : elles s'allongent ou raccourcissent dans leur direction */
      g.tees = [];
      P.elements.forEach(w => {
        if (w.type !== "mur" || w.id === el.id || w.niveau !== el.niveau || w.verrou || g.lies.some(l => l.w === w)) return;
        ["a", "b"].forEach(k => { const r = M.projeter(w.geo[k], el.geo.a, el.geo.b); if (r.d < 0.03 && r.t > 0.03 && r.t < r.L - 0.03) { const o = w.geo[k === "a" ? "b" : "a"]; g.tees.push({ w, k, o: [...o], dir: [w.geo[k][0] - o[0], w.geo[k][1] - o[1]] }); } });
      });
    }
  }
  function suivreTees(g, el) {
    (g.tees || []).forEach(t => { const X = M.interAxes(t.o, [t.o[0] + t.dir[0], t.o[1] + t.dir[1]], el.geo.a, el.geo.b); if (X && M.dist(X, t.o) > 0.1) t.w.geo[t.k] = X.map(M.r2); });
  }
  function deplacement(g, p) {
    const P = S().P, el = g.el, dx = p[0] - g.p0[0], dy = p[1] - g.p0[1], f = M.TYPES[el.type].forme;
    if (typeof g.poignee === "string" && g.poignee[0] === "v") {
      const i = +g.poignee.slice(1), L = M.ligneEscalier(el);
      el.geo.via[i] = aimanter(p, { depuis: L[i], sauf: new Set([el.id]) }).p;
      return;
    }
    if (g.poignee != null) {
      const sauf = new Set([el.id, ...g.lies.map(l => l.w.id)]);
      if (el.geo.a) {
        const Lg = el.geo.via ? M.ligneEscalier(el) : [el.geo.a, el.geo.b], autre = g.poignee === "a" ? Lg[1] : Lg[Lg.length - 2];
        const q = aimanter(p, { depuis: autre, sauf }).p;
        el.geo[g.poignee] = q;
        g.lies.forEach(l => { l.w.geo[l.k] = [...q]; });
        suivreTees(g, el);
        /* les portes et fenêtres restent dans le mur */
        M.ouverturesDuMur(P, el).forEach(o => { o.geo.t = Math.max(o.geo.l / 2, Math.min(M.longueur(el) - o.geo.l / 2, o.geo.t)); });
      } else {
        const i = g.poignee, n = el.geo.pts.length, prec = el.geo.pts[(i - 1 + n) % n];
        el.geo.pts[i] = aimanter(p, { depuis: prec, sauf: new Set([el.id]) }).p;
        delete el.geo.lie; delete el.geo.graine; el.geo.libre = true; // coin bougé à la main : la pièce ne suit plus les murs
      }
      return;
    }
    if (f === "ouverture") {
      const mp = M.murProche(P, el.niveau, p, 0.8);
      if (mp) { el.geo.mur = mp.m.id; el.geo.t = M.r2(Math.max(el.geo.l / 2, Math.min(mp.r.L - el.geo.l / 2, mp.r.tc))); }
      return;
    }
    const pas = v => (S().aimant === false ? M.r2(v) : Math.round(v * 20) / 20);
    const ddx = pas(dx), ddy = pas(dy);
    el.geo = M.clone(g.depart);
    if (f === "point") { M.collerAuMur(P, el, [g.depart.x + dx, g.depart.y + dy]); if (!M.TYPES[el.type].mural) { el.geo.x = M.r2(g.depart.x + ddx); el.geo.y = M.r2(g.depart.y + ddy); } return; }
    M.deplacer(el, ddx, ddy);
    if (el.type === "mur") suivreTees(g, el);
    if (f === "piece") { delete el.geo.lie; delete el.geo.graine; el.geo.libre = true; }
    g.lies.forEach(l => { const b = el.geo[l.kb]; l.w.geo[l.k] = [...b]; });
  }

  new ResizeObserver(() => dessiner()).observe(svg);
  return {
    dessiner, cadrer, choisirOutil, terminer, validerPiece,
    get outil() { return outil; },
    /* ↶ pendant un tracé : retire le dernier point. Renvoie "modele" si un mur avait été créé avec ce point
       (l'appelant annule alors aussi le mur), "fait" si seul le tracé change, null s'il n'y a pas de tracé. */
    annulerTrace() {
      if (!trace || !trace.pts.length) return null;
      const avecMur = outil.nom === "mur" && trace.pts.length >= 2;
      trace.pts.pop(); trace.apercu = null;
      if (trace.murs) trace.murs.length = Math.max(0, trace.pts.length - 1);
      dessiner();
      return avecMur ? "modele" : "fait";
    },
    /* que le point soit visible au-dessus du panneau du bas */
    montrer(p, bas = 0) {
      const W = svg.clientWidth, H = svg.clientHeight, r = svg.getBoundingClientRect(), dispo = Math.min(H, window.innerHeight - bas - r.top) - 30;
      const X = sx(p[0]), Y = sy(p[1]);
      if (Y > dispo && dispo > 80) { vue.oy -= Y - dispo * 0.55; dessiner(); }
      else if (Y < 50 || X < 10 || X > W - 72) { vue.ox += (W - 66) / 2 - X; vue.oy += Math.max(80, dispo) * 0.5 - Y; dessiner(); }
    },
    effacerMesure() { mesureEchelle = null; dessiner(); },
    /* longueur entrée au clavier pour le prochain mur (dans la direction de l'aperçu, ou vers la droite) */
    longueurSuivante(L, dirDeg) {
      if (!trace || !trace.pts.length) return;
      const a = trace.pts[trace.pts.length - 1], r = (dirDeg * Math.PI) / 180;
      poserPoint([M.r2(a[0] + Math.cos(r) * L), M.r2(a[1] + Math.sin(r) * L)]);
    },
    get coinsPiece() { return outil.nom === "piece" && trace ? trace.pts.slice() : []; },
    get guide() { const G = guide(); return G ? G.N : null; },
    get dernierPoint() { return trace && trace.pts.length ? trace.pts[trace.pts.length - 1] : null; },
    get avantDernier() { return trace && trace.pts.length > 1 ? trace.pts[trace.pts.length - 2] : null; },
  };
}
