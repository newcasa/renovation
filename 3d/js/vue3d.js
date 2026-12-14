/* Valou — Chantier : la maquette 3D (three.js, déjà servi par Valou dans ../js/vendor/).
   Deux façons de regarder : « 3D » (tourner autour, un doigt ; zoomer, deux doigts) et « Visite » (à hauteur d'homme :
   glisser pour regarder, toucher le sol pour y aller). Toucher un élément le choisit (même panneau que sur le plan).
   Repère du plan (x à droite, y vers l'arrière, z en haut) → repère three (x, z, -y) : une rotation, pas de miroir.
   Rendu seulement quand quelque chose change (économise la batterie du téléphone). */
const f2 = v => (Math.round(v * 100) / 100).toLocaleString("fr-BE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
import * as M from "./modele.js?v=202612151700";
import { canvasMur, canvasSol, canvasTreillis, TAILLE_SOL } from "./textures.js?v=202612151700";

const V = (x, y, z) => [x, z, -y];
const LUM = (() => { const l = [0.45, 1, 0.3], n = Math.hypot(...l); return l.map(v => v / n); })();
const hex = c => { const n = parseInt(c.slice(1, 7), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const melange = (a, b, t) => a.map((v, i) => v * (1 - t) + b[i] * t);
const ORANGE = hex("#EC8224"), TERNE = hex("#D5DBE3");

/* un sac de triangles colorés (avec un éclairage simple calculé ici : le matériau n'a pas de lumière) */
function sac() {
  const pos = [], col = [], lig = [];
  const ombre = (n, c) => { const d = Math.max(0, n[0] * LUM[0] + n[1] * LUM[1] + n[2] * LUM[2]); const k = 0.84 + 0.16 * d; return c.map(v => Math.min(1, v * k)); };
  return {
    pos, col, lig,
    /* quadrilatère p1 p2 p3 p4 (repère three), dans l'ordre */
    quad(p1, p2, p3, p4, c, lisse) {
      const u = [p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]], v = [p4[0] - p1[0], p4[1] - p1[1], p4[2] - p1[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) || 1; n = n.map(x => x / l);
      const cc = lisse ? c : ombre(n, c);
      [p1, p2, p3, p1, p3, p4].forEach(p => { pos.push(...p); col.push(...cc); });
    },
    tri(p1, p2, p3, c) { [p1, p2, p3].forEach(p => { pos.push(...p); col.push(...c); }); },
    ligne(a, b) { lig.push(...a, ...b); },
  };
}
/* une boîte le long d'une direction (u) au sol : de t0 à t1, de e0 à e1 sur la normale, de z0 à z1 */
function boite(S, o, u, t0, t1, e0, e1, z0, z1, cA, cB, cBout, aretes = true) {
  const n = [-u[1], u[0]];
  const P = (t, e, z) => V(o[0] + u[0] * t + n[0] * e, o[1] + u[1] * t + n[1] * e, z);
  const c = [P(t0, e1, z0), P(t1, e1, z0), P(t1, e1, z1), P(t0, e1, z1), P(t0, e0, z0), P(t1, e0, z0), P(t1, e0, z1), P(t0, e0, z1)];
  S.quad(c[0], c[1], c[2], c[3], cA); // côté A (normale +n)
  S.quad(c[5], c[4], c[7], c[6], cB); // côté B
  S.quad(c[3], c[2], c[6], c[7], cBout); // dessus
  S.quad(c[4], c[5], c[1], c[0], cBout); // dessous
  S.quad(c[4], c[0], c[3], c[7], cBout); // bout t0
  S.quad(c[1], c[5], c[6], c[2], cBout); // bout t1
  if (aretes) [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([i, j]) => S.ligne(c[i], c[j]));
}

/* les couleurs de Valou : un pastel par pièce, murs blancs, dessus des murs beige */
const PASTELS = ["#F6D7B0", "#CFE3F7", "#D8EED9", "#F7D4DA", "#E5DAF6", "#FBE8A6", "#D3EEF0", "#F3DCC8", "#E0E7EF", "#FAD9C1"];
const MUR_INT = "#FFFFFF", MUR_EXT = "#F4EFE6", MUR_DESSUS = "#E4DED4", DALLE = "#E6E2DA";

export function vue3D(T, canvas, app) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(50, 1, 0.05, 400);
  const ray = new T.Raycaster();
  const orb = { yaw: -0.5, pitch: 0.85, dist: 18, cible: [4, 0, -4] };
  const vis = { pos: [4, 1.6, -2], yaw: 0, pitch: -0.05 };
  let opEl = new Map(); // curseur Avant ↔ Après : opacité des éléments nouveaux ou qui disparaissent
  let Pvue = null; // le projet tel qu'il est montré (pour la hauteur des yeux en visite)
  /* façades (id → normale vers l'extérieur) ; en vue 3D, celles tournées vers la caméra sont coupées bas pour voir dedans */
  const facades = new Map();
  let cleCoupe = "";
  const versCam = () => [Math.sin(orb.yaw), -Math.cos(orb.yaw)];
  const estCoupe = id => { if (mode !== "orbite") return false; const n = facades.get(id); if (!n) return false; const c = versCam(); return n[0] * c[0] + n[1] * c[1] > 0.2; };
  const calcCleCoupe = () => [...facades.keys()].filter(estCoupe).join(",");
  let mode = "orbite", tous = false, sale = false, objets = [], icones = [], cadrage = null, anim = null;
  const textures = new Map();

  function taille() {
    const w = canvas.clientWidth || 360, h = canvas.clientHeight || 500;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.fov = mode === "visite" && w < h ? 68 : 50; cam.updateProjectionMatrix(); // téléphone debout : plus large en visite
  }
  function placerCamera() {
    if (mode === "orbite") {
      const { yaw, pitch, dist, cible } = orb;
      cam.position.set(cible[0] + Math.sin(yaw) * Math.cos(pitch) * dist, cible[1] + Math.sin(pitch) * dist, cible[2] + Math.cos(yaw) * Math.cos(pitch) * dist);
      cam.lookAt(cible[0], cible[1], cible[2]);
    } else {
      const { pos, yaw, pitch } = vis;
      cam.position.set(pos[0], pos[1], pos[2]);
      cam.lookAt(pos[0] - Math.sin(yaw) * Math.cos(pitch), pos[1] + Math.sin(pitch), pos[2] - Math.cos(yaw) * Math.cos(pitch));
    }
  }
  function rendre() {
    sale = false;
    if (mode === "orbite" && facades.size && calcCleCoupe() !== cleCoupe) { construire(); return; }
    taille(); placerCamera();
    /* mini-plan de la visite : où je suis (x, y du plan) et où je regarde */
    if (mode === "visite" && app.position) app.position(vis.pos[0], -vis.pos[2], -Math.sin(vis.yaw), Math.cos(vis.yaw));
    /* plafonds cachés tant que la caméra est au-dessus (arrivée en visite depuis le ciel) */
    objets.forEach(o => { if (o.userData.plafond != null) o.visible = cam.position.y < o.userData.plafond - 0.02; });
    icones.forEach(m => { const fn = m.userData.faceN; if (fn) m.visible = (cam.position.x - m.position.x) * fn[0] + (cam.position.z - m.position.z) * fn[1] > 0; });
    icones.forEach(m => { m.quaternion.copy(cam.quaternion); if (m.userData.cote) { const s = Math.max(0.35, Math.min(2.2, cam.position.distanceTo(m.position) * 0.24)); m.scale.set(s, s, 1); } });
    renderer.render(scene, cam);
  }
  const demander = () => { if (!sale) { sale = true; requestAnimationFrame(rendre); } };

  /* une petite image (icône dans une pastille, ou nom de pièce) devenue texture */
  function texture(cle, dessin, w = 128, h = 128) {
    if (textures.has(cle)) return textures.get(cle);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    dessin(c.getContext("2d"), w, h);
    const t = new T.Texture(c); t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true;
    textures.set(cle, t);
    return t;
  }
  const texIcone = (ico, coul, barre) => texture(`i:${ico}:${coul}:${barre}`, (g, w) => {
    g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 6, 0, 7); g.fillStyle = "#fff"; g.fill(); g.lineWidth = 12; g.strokeStyle = coul; g.stroke();
    g.font = "60px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#022250"; g.fillText(ico, w / 2, w / 2 + 4);
    if (barre) { g.beginPath(); g.moveTo(24, 24); g.lineTo(w - 24, w - 24); g.lineWidth = 10; g.strokeStyle = coul; g.stroke(); }
  });
  const texNom = (nom, sous, coul) => texture(`n:${nom}:${sous}:${coul}`, (g, w, h) => {
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#022250";
    g.font = "800 46px Manrope, system-ui, sans-serif"; g.fillText(nom, w / 2, h * 0.36, w - 10);
    g.font = "700 34px Manrope, system-ui, sans-serif"; g.fillStyle = coul || "#56657D"; g.fillText(sous, w / 2, h * 0.76, w - 10);
  }, 512, 160);

  const texCote = (txt, coul) => texture(`c:${txt}:${coul}`, (g, w, h) => {
    g.fillStyle = "#fff"; g.strokeStyle = coul; g.lineWidth = 6;
    const r = h / 2 - 4; g.beginPath(); g.moveTo(4 + r, 4); g.lineTo(w - 4 - r, 4); g.arc(w - 4 - r, h / 2, r, -Math.PI / 2, Math.PI / 2); g.lineTo(4 + r, h - 4); g.arc(4 + r, h / 2, r, Math.PI / 2, -Math.PI / 2); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = coul; g.font = "800 50px Manrope, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(txt, w / 2, h / 2 + 2, w - 24);
  }, 256, 84);
  function etiquette(cote, txt, p, coul) {
    const m = plan(null, p, 0.62, 0.62 * 84 / 256, texCote(txt, coul), 6, { devant: true });
    m.userData.cote = cote;
    icones.push(m);
  }
  function vider() {
    objets.forEach(o => { scene.remove(o); o.geometry.dispose(); if (o.material.map) { /* textures gardées en cache */ } o.material.dispose(); });
    objets = []; icones = [];
  }
  function ajouterSac(S, id, opts = {}) {
    const k = id != null && opEl.has(id) ? opEl.get(id) : 1;
    if (k < 1) opts = { ...opts, transp: (opts.transp || 1) * k, opLigne: (opts.opLigne || 0.5) * k };
    if (S.pos.length) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(S.pos, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(S.col, 3));
      const mat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, transparent: !!opts.transp, opacity: opts.transp || 1, depthWrite: !opts.transp });
      const m = new T.Mesh(g, mat);
      m.userData = { id, sol: opts.sol, niveau: opts.niveau };
      if (opts.transp) m.renderOrder = 2;
      scene.add(m); objets.push(m);
    }
    if (S.lig.length) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(S.lig, 3));
      const l = new T.LineSegments(g, new T.LineBasicMaterial({ color: opts.coulLigne || 0x34445E, transparent: true, opacity: opts.opLigne || 0.5 }));
      l.userData = {};
      scene.add(l); objets.push(l);
    }
  }
  /* les matériaux du maçon posés sur l'objet : une peau texturée (blocs sur les murs, hourdis ou béton au sol) */
  const texMat = new Map(), VERT_NEUF = "#6DBE5B";
  function texMatiere(cle, canvas) {
    if (!texMat.has(cle)) { const t = new T.Texture(canvas); t.wrapS = t.wrapT = T.RepeatWrapping ?? 1000; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; texMat.set(cle, t); }
    return texMat.get(cle);
  }
  /* tris : [[x,y,z, u,v] × 3] en repère three ; c : teinte (ombre, choix) */
  function ajouterPeau(id, niveau, tris, tex, sol, ajour, voile) {
    if (!tris.length) return;
    const pos = [], uv = [], col = [];
    tris.forEach(p => { pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); col.push(...p[5]); });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    const k = Math.min(id != null && opEl.has(id) ? opEl.get(id) : 1, voile || 1);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: tex, vertexColors: true, side: T.DoubleSide, transparent: k < 1 || !!ajour, alphaTest: ajour ? 0.3 : 0, opacity: k, depthWrite: k >= 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    m.userData = { id, niveau, sol: !!sol };
    scene.add(m); objets.push(m);
  }
  function plan(id, centre, larg, haut, tex, couche, opts = {}) {
    /* un rectangle avec une image : debout face à la caméra (icône) ou à plat (nom de pièce) */
    const g = new T.BufferGeometry(), w = larg / 2, h = haut / 2;
    const pos = opts.aPlat ? [-w, 0, h, w, 0, h, w, 0, -h, -w, 0, h, w, 0, -h, -w, 0, -h] : [-w, -h, 0, w, -h, 0, w, h, 0, -w, -h, 0, w, h, 0, -w, h, 0];
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: T.DoubleSide, depthTest: !opts.devant }));
    m.position.set(...centre);
    if (opts.rotY) m.rotation.y = opts.rotY;
    m.renderOrder = couche || 3;
    m.userData = { id };
    scene.add(m); objets.push(m);
    return m;
  }

  /* ---------- construire la scène à partir du projet ---------- */
  function construire() {
    vider();
    const { niv, sel, filtre } = app.etat, P = app.etat.mode === "maison" ? M.vueMaison(app.etat.P) : M.vueAvantApres(app.etat.P, app.etat.avantApres);
    opEl = app.etat.mode === "maison" ? new Map() : M.opAvantApres(app.etat.P, app.etat.avantApres);
    Pvue = P;
    if (app.miniPlan) app.miniPlan(mode === "visite" ? P : null);
    facades.clear();
    const niveaux = M.niveauxTries(P).filter(n => (mode === "visite" || !tous ? n.id === niv : true)); // « Tous les niveaux » : toute la maison, du bas jusqu'au grenier
    const mini = [Infinity, Infinity, -Infinity, -Infinity];
    niveaux.forEach(N => {
      const z0 = mode === "visite" || !tous ? 0 : M.altitude(P, N.id), H = N.h;
      const els = M.duNiveau(P, N.id);
      const terne = el => filtre && !M.concerne(el, filtre);
      const coulEl = (el, base) => { let c = hex(base); if (terne(el)) c = TERNE; if (el.id === sel) c = melange(c, ORANGE, 0.55); return c; };
      const coulSt = (el, existant) => coulEl(el, el.statut === "existant" ? existant : M.statut(el.statut).c);
      const etendre = (x, y) => { mini[0] = Math.min(mini[0], x); mini[1] = Math.min(mini[1], y); mini[2] = Math.max(mini[2], x); mini[3] = Math.max(mini[3], y); };
      /* sols des pièces */
      const pieces = els.filter(e => e.type === "piece" && e.geo.pts && e.geo.pts.length >= 3);
      pieces.forEach((el, ip) => {
        const S = sac(), sol = el.faces && el.faces.sol, base = sol && sol.statut !== "existant" ? M.statut(sol.statut).c : el.exterieur ? "#CFE5C2" : PASTELS[ip % PASTELS.length];
        const dans = P.elements.filter(x => x !== el && x.type === "piece" && x.niveau === el.niveau && x.geo.pts && x.geo.pts.length >= 3 && M.aire(x.geo.pts) > M.aire(el.geo.pts) && M.dedans(M.centre(el.geo.pts), x.geo.pts)).length;
        const c = coulEl(el, base), zs = z0 + M.solPiece(P, el) + 0.005 + dans * 0.006;
        let pts = el.geo.pts.map(([x, y]) => new T.Vector2(x, y));
        if (T.ShapeUtils.isClockWise(pts)) pts = pts.reverse();
        T.ShapeUtils.triangulateShape(pts, []).forEach(([i, j, k]) => S.tri(V(pts[i].x, pts[i].y, zs), V(pts[j].x, pts[j].y, zs), V(pts[k].x, pts[k].y, zs), c));
        /* posée sur un palier : le bord du plancher surélevé */
        if (zs > z0 + 0.05) { const cb = c.map(v => v * 0.8); el.geo.pts.forEach((p, i) => { const q = el.geo.pts[(i + 1) % el.geo.pts.length]; S.quad(V(p[0], p[1], z0), V(q[0], q[1], z0), V(q[0], q[1], zs), V(p[0], p[1], zs), cb, true); }); }
        el.geo.pts.forEach(p => etendre(...p));
        ajouterSac(S, el.id, { sol: true, niveau: N.id });
        /* le sol choisi par le maçon (hourdis, dalle, paillasse, chape) */
        const ms = M.matSol(el.mat);
        if (ms) {
          const tt = TAILLE_SOL[ms.id] || 1, cc = el.id === sel ? melange([1, 1, 1], ORANGE, 0.45) : terne(el) ? [0.85, 0.85, 0.85] : [1, 1, 1], tris = [];
          const tourne = ms.id === "hourdis" && M.sensHourdis(el) === "x"; // la texture montre des hourdis qui vont de l'avant vers l'arrière
          T.ShapeUtils.triangulateShape(pts, []).forEach(ijk => ijk.forEach(i => tris.push([...V(pts[i].x, pts[i].y, zs + 0.004), (tourne ? pts[i].y : pts[i].x) / tt, (tourne ? pts[i].x : pts[i].y) / tt, cc])));
          ajouterPeau(el.id, N.id, tris, texMatiere(`s|${ms.id}`, canvasSol(ms.id, ms.coul)), true);
        }
        /* le treillis posé dans le sol, par-dessus (il ne remplace pas le sol) */
        const tr = M.matAutre(el.treillis);
        if (tr && tr.groupe === "treillis") {
          const tt = tr.maille / 1000, cc = terne(el) ? [0.85, 0.85, 0.85] : [1, 1, 1], tris = [];
          T.ShapeUtils.triangulateShape(pts, []).forEach(ijk => ijk.forEach(i => tris.push([...V(pts[i].x, pts[i].y, zs + 0.012), pts[i].x / tt, pts[i].y / tt, cc])));
          ajouterPeau(el.id, N.id, tris, texMatiere(`t|${tr.id}`, canvasTreillis(tr)), true, true);
        }
        /* plafond fermé en hourdis par le maçon : posé en haut des murs, un peu transparent pour voir la pièce */
        if (el.plafondH && mode !== "visite") {
          const ms2 = M.matSol("hourdis"), tt = TAILLE_SOL.hourdis || 1, cc = terne(el) ? [0.85, 0.85, 0.85] : [1, 1, 1], tris = [], zh = z0 + H + 0.02;
          const tourne = M.sensHourdis(el, el.plafondH.sens) === "x";
          T.ShapeUtils.triangulateShape(pts, []).forEach(ijk => ijk.forEach(i => tris.push([...V(pts[i].x, pts[i].y, zh), (tourne ? pts[i].y : pts[i].x) / tt, (tourne ? pts[i].x : pts[i].y) / tt, cc])));
          ajouterPeau(el.id, N.id, tris, texMatiere(`s|hourdis`, canvasSol("hourdis", ms2.coul)), false, false, 0.6);
        }
        /* plafond : en visite, ou coloré quand il est à refaire */
        const pl = el.faces && el.faces.plafond;
        if (!el.exterieur && (mode === "visite" || (pl && pl.statut !== "existant" && !terne(el)))) {
          const S2 = sac(), cp = pl && pl.statut !== "existant" ? coulEl(el, M.statut(pl.statut).c) : hex("#FAFAF7");
          /* sous un toit (grenier mansardé) : le plafond suit la pente, de chaque côté du faîte */
          const toit = M.toitNiveau(P, N.id), zP = (x, y) => z0 + (toit ? toit.h(x, y) : H), cpv = mode === "visite" ? cp.map(v => v * 0.93) : cp;
          M.moitiesSousFaite(el.geo.pts, toit).forEach(Q => {
            let q = Q.map(([x, y]) => new T.Vector2(x, y));
            if (T.ShapeUtils.isClockWise(q)) q = q.reverse();
            T.ShapeUtils.triangulateShape(q, []).forEach(([i, j, k]) => S2.tri(V(q[i].x, q[i].y, zP(q[i].x, q[i].y)), V(q[j].x, q[j].y, zP(q[j].x, q[j].y)), V(q[k].x, q[k].y, zP(q[k].x, q[k].y)), cpv));
          });
          ajouterSac(S2, el.id, { transp: mode === "visite" ? 0 : 0.28, niveau: N.id });
          if (mode === "visite") objets[objets.length - 1].userData.plafond = z0 + H;
        }
        /* nom de la pièce, posé au sol */
        if (mode === "orbite") {
          const c0 = M.posNom(P, el), xs = el.geo.pts.map(p => p[0]), lg = Math.max(...xs) - Math.min(...xs);
          const larg = Math.max(0.9, Math.min(2.6, lg * 0.8));
          plan(el.id, V(c0[0], c0[1], zs + 0.025), larg, larg * 160 / 512, texNom(M.nomVu(el, app.etat.mode === "travaux", app.etat.avantApres ?? 0.5).nom, `${M.r2(M.surfaceSol(P, el)).toLocaleString("fr-BE")} m²`), 2, { aPlat: true });
        }
      });
      /* sans pièce : une dalle sous les murs */
      const murs = els.filter(e => e.type === "mur");
      let centreN = [4, 3];
      if (murs.length) {
        const xs = murs.flatMap(m => [m.geo.a[0], m.geo.b[0]]), ys = murs.flatMap(m => [m.geo.a[1], m.geo.b[1]]);
        const S = sac(), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), c = hex(DALLE);
        centreN = [(x0 + x1) / 2, (y0 + y1) / 2];
        S.quad(V(x0, y0, z0 - 0.01), V(x1, y0, z0 - 0.01), V(x1, y1, z0 - 0.01), V(x0, y1, z0 - 0.01), c, true);
        ajouterSac(S, null, { sol: true, niveau: N.id, opLigne: 0.25 });
        /* les murs de façade : leur face extérieure (pour la couleur, et pour les couper bas côté caméra) */
        const bord = 0.35;
        murs.forEach(m => {
          const L = M.dist(m.geo.a, m.geo.b) || 1, n = [-(m.geo.b[1] - m.geo.a[1]) / L, (m.geo.b[0] - m.geo.a[0]) / L], mid = [(m.geo.a[0] + m.geo.b[0]) / 2, (m.geo.a[1] + m.geo.b[1]) / 2];
          const surBord = Math.max(Math.abs(m.geo.a[0] - x0), Math.abs(m.geo.b[0] - x0)) < bord || Math.max(Math.abs(m.geo.a[0] - x1), Math.abs(m.geo.b[0] - x1)) < bord || Math.max(Math.abs(m.geo.a[1] - y0), Math.abs(m.geo.b[1] - y0)) < bord || Math.max(Math.abs(m.geo.a[1] - y1), Math.abs(m.geo.b[1] - y1)) < bord;
          if (!m.exterieur && !surBord) return;
          const s_ = (mid[0] - centreN[0]) * n[0] + (mid[1] - centreN[1]) * n[1] >= 0 ? 1 : -1;
          facades.set(m.id, [n[0] * s_, n[1] * s_]);
        });
      }
      /* murs, avec les trous des portes et fenêtres ; faces à replafonner en couleur */
      murs.forEach(el => {
        const { a, b, ep } = el.geo, L = M.dist(a, b);
        if (L < 0.02) return;
        etendre(...a); etendre(...b);
        const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], Hm = M.hauteurMur(P, el);
        const trous = M.trousDuMur(P, el);
        const fa = facades.get(el.id), dehorsA = fa ? fa[0] * -u[1] + fa[1] * u[0] > 0 : false;
        const base = coulSt(el, MUR_INT), bout = coulSt(el, MUR_DESSUS), ext = coulSt(el, MUR_EXT);
        const cA = fa && dehorsA ? ext : base, cB = fa && !dehorsA ? ext : base;
        const coupe = estCoupe(el.id);
        const fA = (el.faces || {}).A, fB = (el.faces || {}).B, plaf = !filtre || filtre === "plafonnage";
        const S = sac();
        /* le haut du mur : droit, en pente (une hauteur à chaque bout), ou en pointe (pignon sous le faîte d'un grenier) */
        const prof = M.profilMur(P, el).map(([t, h]) => [t, coupe ? Math.min(h, 0.5) : h]), hMin = Math.min(...prof.map(q => q[1]));
        M.rectsSansOuvertures(0, L, 0, hMin, coupe ? [] : trous).forEach(r => boite(S, a, u, r.t0, r.t1, -ep / 2, ep / 2, z0 + r.z0, z0 + r.z1, cA, cB, bout));
        if (prof.some(q => q[1] - hMin > 0.005)) {
          const n = [-u[1], u[0]], Q = (t, e, z) => V(a[0] + u[0] * t + n[0] * e, a[1] + u[1] * t + n[1] * e, z0 + z), e1 = ep / 2, e0 = -ep / 2;
          /* au-dessus des murets, le mur est découpé en bandes aux bords des portes et fenêtres : chaque trou garde sa place jusque sous la pente */
          const tr2 = coupe ? [] : trous.filter(tr => tr.z1 > hMin + 1e-3);
          prof.slice(1).forEach(([tb, hb], i) => {
            const [ta, ha] = prof[i], hAt = t => ha + (hb - ha) * (tb - ta > 1e-9 ? (t - ta) / (tb - ta) : 0);
            const xs = [...new Set([ta, tb, ...tr2.flatMap(tr => [tr.t0, tr.t1]).filter(t => t > ta + 1e-6 && t < tb - 1e-6)])].sort((x, y) => x - y);
            for (let k = 0; k + 1 < xs.length; k++) {
              const s0 = xs[k], s1 = xs[k + 1], h0 = hAt(s0), h1 = hAt(s1), m = (s0 + s1) / 2;
              const dessous = tr2.filter(tr => tr.t0 <= m && tr.t1 >= m);
              const zc = dessous.length ? Math.max(hMin, ...dessous.map(tr => tr.z1)) : hMin;
              const zr = Math.min(zc, h0, h1);
              if (zr > hMin + 1e-3) M.rectsSansOuvertures(s0, s1, hMin, zr, dessous).forEach(r => boite(S, a, u, r.t0, r.t1, e0, e1, z0 + r.z0, z0 + r.z1, cA, cB, bout, false));
              const b0 = Math.min(zc, h0), b1 = Math.min(zc, h1);
              if (h0 - b0 > 1e-3 || h1 - b1 > 1e-3) {
                S.quad(Q(s0, e1, b0), Q(s1, e1, b1), Q(s1, e1, h1), Q(s0, e1, h0), cA);
                S.quad(Q(s1, e0, b1), Q(s0, e0, b0), Q(s0, e0, h0), Q(s1, e0, h1), cB);
                if (zc > hMin + 1e-3) S.quad(Q(s1, e1, b1), Q(s0, e1, b0), Q(s0, e0, b0), Q(s1, e0, b1), bout);
              }
              S.quad(Q(s0, e1, h0), Q(s1, e1, h1), Q(s1, e0, h1), Q(s0, e0, h0), bout);
            }
            S.ligne(Q(ta, e1, ha), Q(tb, e1, hb)); S.ligne(Q(ta, e0, ha), Q(tb, e0, hb));
          });
          const [hA, hB] = [prof[0][1], prof[prof.length - 1][1]];
          if (hA - hMin > 0.005) S.quad(Q(0, e0, hMin), Q(0, e1, hMin), Q(0, e1, hA), Q(0, e0, hA), bout);
          if (hB - hMin > 0.005) S.quad(Q(L, e1, hMin), Q(L, e0, hMin), Q(L, e0, hB), Q(L, e1, hB), bout);
        }
        /* une porte montée sur un palier peut dépasser le haut du mur : le mur monte autour d'elle */
        if (!coupe) trous.filter(tr => tr.z1 > Hm - 0.1).forEach(tr => M.rectsSansOuvertures(Math.max(0, tr.t0 - 0.15), Math.min(L, tr.t1 + 0.15), Hm, tr.z1 + 0.15, trous).forEach(r => boite(S, a, u, r.t0, r.t1, -ep / 2, ep / 2, z0 + r.z0, z0 + r.z1, base, base, bout)));
        /* faces : une fine peau colorée sur la zone choisie */
        [["A", fA, 1], ["B", fB, -1]].forEach(([f, F, s]) => {
          if (!F || F.statut === "existant" || !plaf || el.statut === "a_supprimer" || coupe) return;
          const z = M.zoneFace(P, el, f), c = coulEl(el, M.statut(F.statut).c), e = (ep / 2 + 0.008) * s;
          M.rectsSansOuvertures(z.t0, z.t1, z.z0, z.z1, trous).forEach(r => {
            const p = (t, zz) => V(a[0] + u[0] * t - u[1] * e, a[1] + u[1] * t + u[0] * e, z0 + zz);
            S.quad(p(r.t0, r.z0), p(r.t1, r.z0), p(r.t1, r.z1), p(r.t0, r.z1), c, true);
          });
        });
        /* la fondation sous le mur : la semelle en béton et sa couche de gravier (ou autre), sous le sol */
        const fo = M.fondationDe(el);
        if (fo) {
          const Sf = sac(), cf = coulEl(el, fo.coul), cs = coulEl(el, M.COUL_SOUS[fo.sous] || "#B5AA97"), l2 = fo.l / 200, hf = fo.h / 100, he = fo.sous !== "aucun" ? (fo.sousEp || 0) / 100 : 0;
          const d = Math.max(0, l2 - ep / 2);
          boite(Sf, a, u, -d, L + d, -l2, l2, z0 - hf, z0 - 0.002, cf, cf, cf.map(v => v * 0.9));
          if (he > 0) boite(Sf, a, u, -d - 0.05, L + d + 0.05, -l2 - 0.05, l2 + 0.05, z0 - hf - he, z0 - hf, cs, cs, cs.map(v => v * 0.9));
          ajouterSac(Sf, el.id, { niveau: N.id, opLigne: 0.4 });
        }
        const sup = el.statut === "a_supprimer";
        /* le bloc choisi par le maçon : l'appareillage dessiné sur les deux faces, à la vraie taille des blocs */
        const mm = !sup && !coupe && M.matMur(el.mat, el);
        if (mm) {
          const tw = (mm.L + mm.joint) / 100, th = 2 * (mm.H + mm.joint) / 100, tris = [], n = [-u[1], u[0]];
          const ton = el.id === sel ? melange([1, 1, 1], ORANGE, 0.45) : terne(el) ? [0.85, 0.85, 0.85] : [1, 1, 1];
          [[1, 1], [-1, 0.86]].forEach(([s, ombre]) => {
            const e = (ep / 2 + 0.003) * s, cc = ton.map(v => v * ombre);
            const p = (t, zz) => { const q = V(a[0] + u[0] * t + n[0] * e, a[1] + u[1] * t + n[1] * e, z0 + zz); return [...q, t / tw, zz / th, cc]; };
            const q4 = (t0, t1, za, zb) => { const A = p(t0, za), B = p(t1, za), C = p(t1, zb), D = p(t0, zb); tris.push(A, B, C, A, C, D); };
            const zEx = Math.min(M.hautExistant(el), hMin);
            if (!zEx && prof.every(q => Math.abs(q[1] - hMin) < 0.005)) M.rectsSansOuvertures(0, L, 0, hMin, trous).forEach(r => q4(r.t0, r.t1, r.z0, r.z1));
            else {
              /* sous une pente ou un pignon, et au-dessus d'une partie existante : les blocs neufs rang par rang, comme on les compte */
              const c = (mm.H + mm.joint) / 100, hP = t => { for (let i = 0; i + 1 < prof.length; i++) { const [ta, ha] = prof[i], [tb, hb] = prof[i + 1]; if (t <= tb + 1e-9) return ha + (hb - ha) * (tb - ta > 1e-9 ? (t - ta) / (tb - ta) : 0); } return prof[prof.length - 1][1]; };
              const Hx = Math.max(...prof.map(q => q[1])), dt = Math.max(0.05, L / 120);
              for (let z = zEx; z < Hx - 1e-6; z += c) {
                const zt = z + c, zm = z + c / 2, ouv = trous.filter(o => o.z0 <= zm && o.z1 >= zm);
                let run = null;
                const fin = t => { if (run !== null && t > run + 1e-6) q4(run, t, z, zt); run = null; };
                for (let t = 0; t < L - 1e-6; t += dt) {
                  const t1 = Math.min(L, t + dt), hm = Math.min(hP(t), hP(t1)), hx = Math.max(hP(t), hP(t1)), dans = ouv.some(o => o.t0 < t1 - 1e-6 && o.t1 > t + 1e-6);
                  if (!dans && hm >= zt) { if (run === null) run = t; continue; }
                  fin(t);
                  if (!dans && hx > z) q4(t, t1, z, Math.min(zt, hx));
                }
                fin(L);
              }
            }
          });
          ajouterPeau(el.id, N.id, tris, texMatiere(`m|${mm.type}|${mm.L}|${mm.H}|vert`, canvasMur({ ...mm, coul: VERT_NEUF })), null); // les blocs neufs en vert
        }
        ajouterSac(S, el.id, { transp: sup ? (mode === "visite" ? 0.16 : 0.45) : 0, niveau: N.id, opLigne: sup ? 0.7 : 0.55, coulLigne: sup ? 0xd93a3a : undefined });
      });
      /* portes et fenêtres */
      els.filter(e => M.TYPES[e.type].forme === "ouverture").forEach(el => {
        const o = M.posOuverture(P, el);
        if (!o) return;
        /* façade coupée bas (côté caméra) : pas de porte ni de fenêtre, seulement l'icône d'un travail */
        if (estCoupe(o.mur.id)) { if (el.statut !== "existant" && !terne(el)) icone(el, V(o.x, o.y, z0 + 0.9), 0.34); return; }
        const ep = o.mur.geo.ep, u = [o.ux, o.uy], t0 = o.t - el.geo.l / 2, t1 = o.t + el.geo.l / 2, zb = z0 + M.baseOuverture(P, el), zh = zb + el.geo.h, a = o.mur.geo.a;
        const S = sac(), cadre = coulSt(el, /porte/.test(el.type) && el.type !== "porte_fenetre" ? "#B98A5E" : "#F4F6F8"), f = 0.05;
        if (el.type === "baie") {
          /* ouverture sans porte : juste le passage (un seuil à peine visible, pour pouvoir la toucher) */
          const cs = coulSt(el, "#E6DDCF");
          boite(S, a, u, t0, t1, -ep / 2, ep / 2, zb, zb + 0.012, cs, cs, cs, false);
        } else if (/porte/.test(el.type) && el.type !== "porte_fenetre") {
          /* porte : un battant plein (entrouvert pour les portes intérieures) */
          if (el.type === "porte") {
            const s = el.geo.inv ? -1 : 1, mi = !!el.geo.mir, w = mi ? [-u[0], -u[1]] : u, piv = [a[0] + u[0] * (mi ? t1 : t0), a[1] + u[1] * (mi ? t1 : t0)], ang = 0.5 * s * (mi ? -1 : 1), d = [w[0] * Math.cos(ang) - w[1] * Math.sin(ang), w[0] * Math.sin(ang) + w[1] * Math.cos(ang)];
            boite(S, piv, d, 0, el.geo.l - 0.02, -0.02, 0.02, zb, zh - 0.02, cadre, cadre, cadre);
          } else boite(S, a, u, t0, t1, -0.03, 0.03, zb, zh, cadre, cadre, cadre);
        } else {
          /* fenêtre : cadre + vitre */
          boite(S, a, u, t0, t1, -0.04, 0.04, zb, zb + f, cadre, cadre, cadre);
          boite(S, a, u, t0, t1, -0.04, 0.04, zh - f, zh, cadre, cadre, cadre);
          boite(S, a, u, t0, t0 + f, -0.04, 0.04, zb, zh, cadre, cadre, cadre);
          boite(S, a, u, t1 - f, t1, -0.04, 0.04, zb, zh, cadre, cadre, cadre);
          const Sv = sac(), cv = coulEl(el, el.statut === "existant" ? "#9CCBF0" : M.statut(el.statut).c);
          const p = (t, z) => V(a[0] + u[0] * t, a[1] + u[1] * t, z);
          Sv.quad(p(t0 + f, zb + f), p(t1 - f, zb + f), p(t1 - f, zh - f), p(t0 + f, zh - f), cv, true);
          ajouterSac(Sv, el.id, { transp: 0.45, niveau: N.id });
        }
        /* le linteau au-dessus de l'ouverture, qui dépasse de chaque côté */
        const li = M.matAutre(el.linteau);
        if (li && li.groupe === "linteau" && el.statut !== "a_supprimer") {
          const ap = M.HYPOTHESES.appuiLinteau, cl = coulEl(el, li.coul), Lm = M.longueur(o.mur);
          boite(S, a, u, Math.max(0, t0 - ap), Math.min(Lm, t1 + ap), -ep / 2 - 0.006, ep / 2 + 0.006, zh, zh + li.h / 100, cl, cl, cl.map(v => v * 0.85));
        }
        ajouterSac(S, el.id, { transp: el.statut === "a_supprimer" ? 0.5 : 0, niveau: N.id, opLigne: 0.2 });
        if (el.statut !== "existant" && !terne(el)) icone(el, V(o.x, o.y, zh + 0.25), 0.34);
        void ep;
      });
      /* velux : au plafond */
      els.filter(e => e.type === "velux" && (!filtre || M.concerne(e, filtre) || true)).forEach(el => {
        const c = [el.geo.x, el.geo.y], r = ((el.geo.rot || 0) * Math.PI) / 180, u = [Math.cos(r), Math.sin(r)], l = el.geo.l, p = el.geo.p;
        const o = [c[0] - u[0] * l / 2 + u[1] * p / 2, c[1] - u[1] * l / 2 - u[0] * p / 2];
        const S = sac(), cadre = coulSt(el, "#5D6774");
        boite(S, o, u, 0, l, 0, p, z0 + H - 0.06, z0 + H, cadre, cadre, cadre);
        ajouterSac(S, el.id, { transp: 0.75, niveau: N.id });
        icone(el, V(c[0], c[1], z0 + H + 0.3), 0.4);
      });
      /* escaliers : des marches jusqu'au niveau du dessus */
      els.filter(e => e.type === "escalier").forEach(el => {
        /* la ligne de foulée peut avoir des coudes (quarts tournants) : les marches la suivent, un carré de marche à chaque coude */
        const larg = el.geo.larg, Lg = M.ligneEscalier(el), pr = M.profilEscalier(P, el), Ltot = pr.Ltot;
        if (Ltot < 0.1) return;
        const c = coulSt(el, M.COUL_MAT[pr.mat] || "#C9A27A"), cb = c.map(v => v * 0.85);
        const cp = coulSt(el, pr.palier ? M.COUL_MAT[pr.palier.mat] || "#DCD8CF" : "#C9A27A"), cpb = cp.map(v => v * 0.88);
        const S = sac(), haut = d => z0 + pr.hauteur(Math.max(0, Math.min(Ltot - 1e-6, d)));
        let s0 = 0;
        for (let k = 0; k + 1 < Lg.length; k++) {
          const a = Lg[k], b = Lg[k + 1], l = M.dist(a, b);
          if (l < 0.01) { s0 += l; continue; }
          const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], h = larg / 2;
          const t0 = k > 0 ? Math.min(h, l / 2) : 0, t1 = k + 2 < Lg.length ? Math.max(t0, l - h) : l;
          /* les marches de ce tronçon (hors carrés des coudes), coupées là où la hauteur change */
          const cuts = [t0, ...pr.bornes.map(x => x - s0).filter(t => t > t0 + 0.005 && t < t1 - 0.005), t1];
          for (let j = 0; j + 1 < cuts.length; j++) boite(S, a, u, cuts[j], cuts[j + 1], -h, h, z0, haut(s0 + (cuts[j] + cuts[j + 1]) / 2), c, c, cb, false);
          /* le carré du coude : un palier plat (autre matériau) ou la marche qui y passe */
          if (k + 2 < Lg.length) { const pal = pr.palier && pr.palier.i === k; boite(S, b, u, -h, h, -h, h, z0, pal ? z0 + pr.palier.z : haut(s0 + l), pal ? cp : c, pal ? cp : c, pal ? cpb : cb, false); }
          s0 += l;
        }
        ajouterSac(S, el.id, { niveau: N.id });
      });
      /* équipements */
      els.filter(e => M.TYPES[e.type].forme === "point" && (!filtre || M.concerne(e, filtre))).forEach(el => {
        const Ty = M.TYPES[el.type], [w, d, h] = Ty.d, r = ((el.geo.rot || 0) * Math.PI) / 180;
        const zc = Ty.z === "plafond" ? z0 + H - h / 2 : z0 + Ty.z;
        const front = [Math.cos(r), Math.sin(r)], u = [-front[1], front[0]];
        /* u : largeur (le long du mur) ; la normale de u (= -front) : profondeur → e de -d/2 à d/2 */
        const o = [el.geo.x - u[0] * w / 2, el.geo.y - u[1] * w / 2];
        const S = sac(), c = coulSt(el, "#F4F6F8");
        boite(S, o, u, 0, w, -d / 2, d / 2, zc - h / 2, zc + h / 2, c, c, c.map(v => v * 0.9));
        ajouterSac(S, el.id, { niveau: N.id, transp: el.statut === "a_supprimer" ? 0.6 : 0 });
        const off = Ty.z === "plafond" ? [0, 0, -0.28] : [front[0] * 0.18, front[1] * 0.18, Math.max(h / 2 + 0.2, 0.24)];
        icone(el, V(el.geo.x + off[0], el.geo.y + off[1], zc + off[2]), 0.3);
      });
      function icone(el, p, taille) {
        const coul = el.id === sel ? "#EC8224" : el.statut === "existant" ? "#8A94A3" : M.statut(el.statut).c;
        icones.push(plan(el.id, p, taille, taille, texIcone(M.TYPES[el.type].ico, coul, el.statut === "a_supprimer"), 5, { devant: mode === "orbite" }));
      }
    });
    /* cotes des cloisons tracées (et du mur choisi) : longueur au sol, hauteur de chaque coin ; on les touche pour les changer */
    if (mode === "visite" || mode === "orbite") {
      const Pn = app.etat.P, ids = new Set([...((app.etat.traceV && app.etat.traceV.murs) || []), ...(sel ? [sel] : [])]);
      const murs = [...ids].map(id => M.parId(Pn, id)).filter(w => w && w.type === "mur" && w.niveau === niv && app.modifiable(w));
      const zN = mode === "visite" || !tous ? 0 : M.altitude(Pn, niv), coins = [];
      murs.forEach(w => {
        const [hA, hB] = M.hauteursMur(Pn, w), m = [(w.geo.a[0] + w.geo.b[0]) / 2, (w.geo.a[1] + w.geo.b[1]) / 2];
        etiquette({ t: "L", id: w.id }, `${f2(M.longueur(w))} m`, V(m[0], m[1], zN + 0.22), "#022250");
        /* les m² de chaque face (faces visibles, portes et fenêtres déduites), posés devant la face */
        const L = M.longueur(w) || 1, n = [-(w.geo.b[1] - w.geo.a[1]) / L, (w.geo.b[0] - w.geo.a[0]) / L], hm = Math.min(hA, hB);
        ["A", "B"].forEach(f => { const sg = f === "A" ? 1 : -1, d = w.geo.ep / 2 + 0.12, sf = M.surfaceFace(Pn, w, f); if (sf > 0.05) { etiquette({ t: "S" }, `${f2(sf)} m²`, V(m[0] + n[0] * d * sg, m[1] + n[1] * d * sg, zN + hm * 0.75), "#1F8A4C"); icones[icones.length - 1].userData.faceN = [n[0] * sg, -n[1] * sg]; } }); // seulement la face tournée vers moi (voir rendre)
        [[w.geo.a, hA], [w.geo.b, hB]].forEach(([p, h]) => { if (!coins.some(c => M.dist(c, p) < 0.03)) { coins.push(p); etiquette({ t: "H", p: [...p] }, `↕ ${f2(h)} m`, V(p[0], p[1], zN + h * 0.55), "#7B2FBF"); } });
      });
    }
    /* les points de la cloison en cours : des piquets orange, et un trait au sol entre eux */
    if (mode === "visite" && app.etat.traceV && app.etat.traceV.pts.length) {
      const S = sac(), L = app.etat.traceV.pts;
      L.forEach((q, i) => { const k = i === L.length - 1 ? 0.07 : 0.045; boite(S, [q[0] - k, q[1]], [1, 0], 0, 2 * k, -k, k, 0, i === L.length - 1 ? 1.4 : 1, ORANGE, ORANGE, ORANGE, false); });
      ajouterSac(S, null, { niveau: niv });
    }
    if (!isFinite(mini[0])) { mini[0] = 0; mini[1] = 0; mini[2] = 10; mini[3] = 8; }
    cadrage = mini;
    cleCoupe = calcCleCoupe();
    demander();
  }

  /* ---------- cadrer ---------- */
  /* o.z : hauteur visée ; o.recul : plus loin (aperçu de toute la maison) */
  function cadrer(o = {}) {
    const [x0, y0, x1, y1] = cadrage || [0, 0, 10, 8];
    orb.cible = V((x0 + x1) / 2, (y0 + y1) / 2, o.z ?? 0.8);
    orb.dist = Math.max(6, Math.hypot(x1 - x0, y1 - y0) * 1.15 * (o.recul || 1));
    demander();
  }
  function entrer(p) {
    /* en visite : au centre de la plus grande pièce (ou au milieu du niveau) */
    const { P, niv } = app.etat;
    let c = p;
    if (!c) {
      const pc = M.duNiveau(P, niv).filter(e => e.type === "piece" && e.geo.pts).sort((a, b) => M.aire(b.geo.pts) - M.aire(a.geo.pts))[0];
      c = pc ? M.centre(pc.geo.pts) : cadrage ? [(cadrage[0] + cadrage[2]) / 2, (cadrage[1] + cadrage[3]) / 2] : [4, 4];
    }
    vis.pos = V(c[0], c[1], 1.6); vis.pos[1] = oeil(vis.pos[0], vis.pos[2]);
    /* regarder dans la direction la plus dégagée (pas le nez contre un mur) */
    let best = -1;
    for (let k = 0; k < 16; k++) {
      const yaw = (k / 16) * Math.PI * 2, t = libre(c, yaw);
      if (t > best) { best = t; vis.yaw = yaw; }
    }
    vis.pitch = -0.12;
  }
  /* distance libre devant soi (jusqu'au premier mur), depuis c dans la direction yaw */
  function libre(c, yaw) {
    const { P, niv } = app.etat, d = [-Math.sin(yaw), Math.cos(yaw)]; // direction dans le plan (x, y)
    let tmin = 30;
    M.duNiveau(P, niv).filter(e => e.type === "mur" && e.statut !== "a_supprimer").forEach(m => {
      const [ax, ay] = m.geo.a, ex = m.geo.b[0] - ax, ey = m.geo.b[1] - ay, den = d[0] * ey - d[1] * ex;
      if (Math.abs(den) < 1e-9) return;
      const t = ((ax - c[0]) * ey - (ay - c[1]) * ex) / den, u = ((ax - c[0]) * d[1] - (ay - c[1]) * d[0]) / den;
      if (t > 0.05 && u >= 0 && u <= 1) tmin = Math.min(tmin, t - (m.geo.ep || 0.1) / 2);
    });
    return tmin;
  }

  /* ---------- gestes ---------- */
  const ptrs = new Map();
  let g = null;
  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (anim) { cancelAnimationFrame(anim); anim = null; }
    if (finPlongee) finPlongee();
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      g = { type: "pince", d0: Math.hypot(b.x - a.x, b.y - a.y), dist0: orb.dist, c0: [(a.x + b.x) / 2, (a.y + b.y) / 2], cible0: [...orb.cible], pos0: [...vis.pos] };
    } else if (ptrs.size === 1) g = { type: "un", x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, bouge: false, t: Date.now() };
  });
  canvas.addEventListener("pointermove", e => {
    if (!ptrs.has(e.pointerId) || !g) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.type === "pince" && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(b.x - a.x, b.y - a.y), c = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      if (mode === "orbite") {
        orb.dist = Math.max(2, Math.min(120, (g.dist0 * g.d0) / (d || 1)));
        /* glisser à deux doigts : déplacer la vue (droite de l'écran = (cos yaw, 0, -sin yaw)) */
        const k = (orb.dist / (canvas.clientHeight || 500)) * 1.1, dx = c[0] - g.c0[0], dy = c[1] - g.c0[1], cy = Math.cos(orb.yaw), sy = Math.sin(orb.yaw);
        orb.cible = [g.cible0[0] - dx * cy * k - dy * sy * k, g.cible0[1], g.cible0[2] + dx * sy * k - dy * cy * k];
      } else {
        /* en visite : écarter les doigts = avancer */
        const pas = (d - g.d0) * 0.01, f = [-Math.sin(vis.yaw), -Math.cos(vis.yaw)];
        vis.pos = [g.pos0[0] + f[0] * pas, oeil(g.pos0[0] + f[0] * pas, g.pos0[2] + f[1] * pas), g.pos0[2] + f[1] * pas];
      }
      demander();
      return;
    }
    if (g.type !== "un") return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    g.x = e.clientX; g.y = e.clientY;
    if (Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 6) g.bouge = true;
    if (!g.bouge) return;
    if (mode === "orbite") { orb.yaw -= dx * 0.008; orb.pitch = Math.max(0.08, Math.min(1.52, orb.pitch + dy * 0.006)); }
    else { vis.yaw += dx * 0.006; vis.pitch = Math.max(-1.1, Math.min(1.1, vis.pitch + dy * 0.005)); }
    demander();
  });
  const fin = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (!g) return;
    if (g.type === "un" && !g.bouge && ptrs.size === 0) toucher(e.clientX, e.clientY);
    if (ptrs.size === 0) g = null;
  };
  canvas.addEventListener("pointerup", fin);
  canvas.addEventListener("pointercancel", fin);
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    if (mode === "orbite") orb.dist = Math.max(2, Math.min(120, orb.dist * Math.exp(e.deltaY * 0.0012)));
    else { const f = [-Math.sin(vis.yaw), -Math.cos(vis.yaw)], pas = -e.deltaY * 0.004; vis.pos = [vis.pos[0] + f[0] * pas, 0, vis.pos[2] + f[1] * pas]; vis.pos[1] = oeil(vis.pos[0], vis.pos[2]); }
    demander();
  }, { passive: false });
  canvas.addEventListener("contextmenu", e => e.preventDefault());

  /* toucher : choisir un élément ; en visite, toucher le sol = y aller */
  function toucher(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), cam);
    /* une cote touchée : on la change sur place */
    const hc = ray.intersectObjects(icones.filter(o => o.userData.cote), false)[0];
    if (hc) { app.editerCote3D(hc.object.userData.cote, cx, cy); return; }
    /* tracé d'une cloison en visite : le point touché au sol (plan y = 0 de la visite) */
    if (mode === "visite" && app.etat.traceV) {
      const o = ray.ray.origin, d = ray.ray.direction;
      if (d.y > -0.02) { app.info("Touche le sol, pas le mur ni le plafond."); return; }
      const t = -o.y / d.y;
      app.pointVisite([o.x + d.x * t, -(o.z + d.z * t)]);
      return;
    }
    const hits = ray.intersectObjects(objets.filter(o => o.isMesh && o.userData && (o.userData.id || o.userData.sol)), false);
    const icone = hits.find(h => icones.includes(h.object));
    const h = icone || hits[0];
    if (!h) { app.choisir(null); return; }
    if (mode === "visite" && h.object.userData.sol) { aller(h.point); return; }
    app.choisir(h.object.userData.id || null);
  }
  /* hauteur des yeux en visite : 1,60 m au-dessus du sol sous les pieds (marches, palier, pièce sur le palier) */
  function oeil(x, z) {
    const P = Pvue || app.etat.P;
    try { return 1.6 + M.hauteurSol(P, app.etat.niv, [x, -z]); } catch (e) { return 1.6; }
  }
  function aller(p) {
    const de = [...vis.pos], vers = [p.x, oeil(p.x, p.z), p.z], t0 = performance.now();
    const pas = () => {
      const k = Math.min(1, (performance.now() - t0) / 450), e = k * (2 - k);
      vis.pos = [de[0] + (vers[0] - de[0]) * e, 0, de[2] + (vers[2] - de[2]) * e]; vis.pos[1] = oeil(vis.pos[0], vis.pos[2]);
      rendre();
      anim = k < 1 ? requestAnimationFrame(pas) : null;
    };
    pas();
  }
  /* arriver dans une pièce depuis la vue de dessus : on part du ciel au-dessus du niveau, plan à l'endroit,
     puis on descend dans la pièce jusqu'à hauteur des yeux en relevant la tête */
  let finPlongee = null;
  function plonger(c) {
    entrer(c);
    /* regarder dans le sens de la longueur de la pièce, vers le côté le plus dégagé */
    let mieux = -1;
    for (let k = 0; k < 4; k++) {
      const yaw = (k * Math.PI) / 2, av = libre(c, yaw), ar = libre(c, yaw + Math.PI), n = Math.min(av, 8) + Math.min(ar, 8) + Math.min(av, 8) * 0.01;
      if (n > mieux) { mieux = n; vis.yaw = yaw; }
    }
    vis.pitch = -0.2;
    /* reculer contre le mur d'en face pour voir toute la pièce, pas le nez dans un coin */
    const rec = Math.max(0, Math.min(libre(c, vis.yaw + Math.PI) - 0.35, 3));
    const h0 = vis.pos[1], at = r => [c[0] + Math.sin(vis.yaw) * r, c[1] - Math.cos(vis.yaw) * r];
    let r = 0; // sans monter sur une marche ni un palier
    while (r + 0.1 <= rec) { const q = at(r + 0.1); if (Math.abs(oeil(q[0], -q[1]) - h0) > 0.05) break; r += 0.1; }
    if (r > 0) { const q = at(r); vis.pos = V(q[0], q[1], 1.6); vis.pos[1] = oeil(vis.pos[0], vis.pos[2]); }
    const fin = { pos: [...vis.pos], yaw: vis.yaw, pitch: vis.pitch };
    const [x0, y0, x1, y1] = cadrage || [0, 0, 10, 8];
    const haut = Math.max(8, Math.max(x1 - x0, y1 - y0) * 1.4);
    const de = { pos: V((x0 + x1) / 2, (y0 + y1) / 2, haut), yaw: 0, pitch: -1.53 };
    let dy = fin.yaw - de.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const t0 = performance.now(), duree = 2000;
    if (anim) cancelAnimationFrame(anim);
    finPlongee = () => { Object.assign(vis, { pos: [...fin.pos], yaw: fin.yaw, pitch: fin.pitch }); finPlongee = null; demander(); };
    const pas = () => {
      const k = Math.min(1, (performance.now() - t0) / duree);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; // lent, rapide, lent
      const eh = 1 - (1 - e) ** 2; // la caméra se pose avant de relever la tête
      const ep = k < 0.55 ? 0 : (k - 0.55) / 0.45, ep2 = ep * ep * (3 - 2 * ep);
      vis.pos = [de.pos[0] + (fin.pos[0] - de.pos[0]) * e, de.pos[1] + (fin.pos[1] - de.pos[1]) * eh, de.pos[2] + (fin.pos[2] - de.pos[2]) * e];
      vis.yaw = de.yaw + dy * e;
      vis.pitch = de.pitch + (fin.pitch - de.pitch) * ep2;
      rendre();
      if (k < 1) anim = requestAnimationFrame(pas); else { anim = null; finPlongee = null; }
    };
    pas();
  }
  /* l'inverse : depuis la visite, remonter vers le ciel jusqu'à la vue de dessus, puis fin() ouvre le plan */
  function remonter(fin) {
    if (anim) cancelAnimationFrame(anim);
    if (finPlongee) finPlongee();
    const [x0, y0, x1, y1] = cadrage || [0, 0, 10, 8];
    const haut = Math.max(8, Math.max(x1 - x0, y1 - y0) * 1.4);
    const de = { pos: [...vis.pos], yaw: vis.yaw, pitch: vis.pitch }, vers = { pos: V((x0 + x1) / 2, (y0 + y1) / 2, haut), yaw: 0, pitch: -1.53 };
    let dy = vers.yaw - de.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const ici = [vis.pos[0], -vis.pos[2]], t0 = performance.now(), duree = 1400;
    const pas = () => {
      const k = Math.min(1, (performance.now() - t0) / duree);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const eh = e * e; // on baisse la tête d'abord, puis on monte
      const ep = Math.min(1, k / 0.45), ep2 = ep * ep * (3 - 2 * ep);
      vis.pos = [de.pos[0] + (vers.pos[0] - de.pos[0]) * e, de.pos[1] + (vers.pos[1] - de.pos[1]) * eh, de.pos[2] + (vers.pos[2] - de.pos[2]) * e];
      vis.yaw = de.yaw + dy * e;
      vis.pitch = de.pitch + (vers.pitch - de.pitch) * ep2;
      rendre();
      if (k < 1) anim = requestAnimationFrame(pas);
      else { anim = null; Object.assign(vis, de); fin(ici); }
    };
    pas();
  }
  /* clavier (ordinateur), fluide tant que la touche est tenue :
     vue 3D : flèches = se déplacer, Maj + flèches = tourner / pencher, Z = zoomer, S = dézoomer ;
     visite : ↑ ↓ = avancer / reculer, ← → = tourner, Maj + ← → = pas de côté, Z et S = avancer / reculer */
  const tenues = new Set(); let maj = false, tPrec = 0, boucle = null;
  const TOUCHES = { ArrowUp: "h", ArrowDown: "b", ArrowLeft: "g", ArrowRight: "d", z: "p", Z: "p", s: "m", S: "m" };
  const actif = () => app.clavier !== false && canvas.isConnected && canvas.offsetParent !== null && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName);
  const clavier = e => {
    if (e.key === "Shift") { maj = true; return; }
    const c = TOUCHES[e.key];
    if (!c || e.ctrlKey || e.metaKey || e.altKey || !actif()) return;
    e.preventDefault();
    maj = e.shiftKey;
    if (anim) { cancelAnimationFrame(anim); anim = null; }
    if (finPlongee) finPlongee();
    tenues.add(c);
    if (!boucle) { tPrec = performance.now(); boucle = requestAnimationFrame(avancerClavier); }
  };
  const lacher = e => { if (e.key === "Shift") maj = false; const c = TOUCHES[e.key]; if (c) tenues.delete(c); };
  const toutLacher = () => { tenues.clear(); maj = false; };
  function avancerClavier(t) {
    const dt = Math.min(0.05, Math.max(0, (t - tPrec) / 1000)); tPrec = t;
    if (!tenues.size || !actif()) { boucle = null; tenues.clear(); return; }
    const on = c => (tenues.has(c) ? 1 : 0), av = on("h") - on("b"), lat = on("d") - on("g"), zo = on("p") - on("m");
    if (mode === "orbite") {
      if (maj) { orb.yaw -= lat * 1.6 * dt; orb.pitch = Math.max(0.08, Math.min(1.52, orb.pitch + av * 1.1 * dt)); }
      else if (av || lat) {
        const v = Math.max(3, orb.dist * 0.6) * dt, sy = Math.sin(orb.yaw), cy = Math.cos(orb.yaw);
        orb.cible = [orb.cible[0] + (-sy * av + cy * lat) * v, orb.cible[1], orb.cible[2] + (-cy * av - sy * lat) * v];
      }
      if (zo) orb.dist = Math.max(2, Math.min(120, orb.dist * Math.exp(-zo * 1.6 * dt)));
    } else {
      const pas = (av + zo) * 2.2 * dt, cote = maj ? lat * 1.8 * dt : 0;
      if (!maj) vis.yaw -= lat * 1.8 * dt;
      if (pas || cote) {
        const f = [-Math.sin(vis.yaw), -Math.cos(vis.yaw)], d = [Math.cos(vis.yaw), -Math.sin(vis.yaw)];
        vis.pos = [vis.pos[0] + f[0] * pas + d[0] * cote, 0, vis.pos[2] + f[1] * pas + d[1] * cote]; vis.pos[1] = oeil(vis.pos[0], vis.pos[2]);
      }
    }
    rendre();
    boucle = requestAnimationFrame(avancerClavier);
  }
  window.addEventListener("keydown", clavier);
  window.addEventListener("keyup", lacher);
  window.addEventListener("blur", toutLacher);
  const ro = new ResizeObserver(() => demander());
  ro.observe(canvas);

  /* pour les tests : où sont les étiquettes à l'écran */
  canvas._vis = () => ({ vis: JSON.parse(JSON.stringify(vis)), cadrage, cam: cam.position.toArray() });
  canvas._cotes = () => icones.filter(o => o.userData.cote).map(o => { const p = o.position.clone().project(cam), r = canvas.getBoundingClientRect(); return { cote: o.userData.cote, x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height }; });
  return {
    construire,
    cadrer,
    demander,
    get mode() { return mode; },
    set mode(m) { if (m === mode) return; mode = m; if (m === "visite") entrer(); construire(); },
    get tous() { return tous; },
    set tous(v) { tous = !!v; construire(); },
    avancer(k) { const f = [-Math.sin(vis.yaw), -Math.cos(vis.yaw)]; aller({ x: vis.pos[0] + f[0] * k, z: vis.pos[2] + f[1] * k }); },
    tourner(a) { vis.yaw += a; demander(); },
    /* joystick : av > 0 avance, lat > 0 va à droite (en mètres) */
    bouger(av, lat) {
      if (mode !== "visite") return;
      const f = [-Math.sin(vis.yaw), -Math.cos(vis.yaw)], d = [Math.cos(vis.yaw), -Math.sin(vis.yaw)];
      vis.pos = [vis.pos[0] + f[0] * av + d[0] * lat, 0, vis.pos[2] + f[1] * av + d[1] * lat]; vis.pos[1] = oeil(vis.pos[0], vis.pos[2]);
      demander();
    },
    entrer,
    plonger,
    remonter,
    detruire() { window.removeEventListener("keydown", clavier); window.removeEventListener("keyup", lacher); window.removeEventListener("blur", toutLacher); if (boucle) cancelAnimationFrame(boucle); ro.disconnect(); vider(); renderer.dispose(); },
  };
}
