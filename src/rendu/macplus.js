// Le Macintosh Plus de l'écran de fin (rendu/bilan-scene.js) : le modèle de
// la chambre en 3D (projet « ma-chambre-3d », src/modeles/reve.js,
// `macPlus`), repris tel quel avec ses outils et ses couleurs, ses deux
// décalques (public/sprites/macplus/). Seul changement : la vitre du tube
// est plate (l'image du jeu y tombe pile au départ, sans se déformer) et
// sans lumière (l'image du jeu, puis le terminal du bilan, y sont collés).
// Unités : mètres ; origine au centre du dessous, l'avant vers +z.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const PI = Math.PI;

// La vitre : le plan collé (un peu plus grand que son ouverture, les coins
// cachés par l'entonnoir), et l'ouverture visible (largeur, hauteur, rayon des coins)
export const VITRE = { plan: [0.196, 0.154], visible: [0.19, 0.148, 0.02] };

const mat = (nom, couleur, extra = {}) => {
  const m = new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.9, metalness: 0, ...extra });
  m.name = nom;
  return m;
};
function ombres(m) {
  m.castShadow = !m.material.transparent;
  m.receiveShadow = true;
  return m;
}
// Boîte à bords arrondis, posée par son centre-bas : [x, yBas, z]
function boite([l, h, p], materiau, [x, yBas, z], { r = 0.008, rot } = {}) {
  const rayon = Math.min(r, l / 2.05, h / 2.05, p / 2.05);
  const simple = rayon < 0.0035 || Math.min(l, h, p) < 0.016;
  const geo = simple ? new THREE.BoxGeometry(l, h, p) : new RoundedBoxGeometry(l, h, p, 1, rayon);
  const m = new THREE.Mesh(geo, materiau);
  m.position.set(x, yBas + h / 2, z);
  if (rot) m.rotation.set(...rot);
  return ombres(m);
}
// Cylindre posé par son centre-bas (ou par son centre : `centre`)
function cylindre(d, h, materiau, [x, yBas, z], { rot, centre = false, segments = 16 } = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(d / 2, d / 2, h, segments), materiau);
  m.position.set(x, centre ? yBas : yBas + h / 2, z);
  if (rot) m.rotation.set(...rot);
  return ombres(m);
}
// Rectangle aux coins arrondis, tracé dans un Shape ou un Path
function rectArrondi(chemin, x0, y0, x1, y1, r) {
  chemin.moveTo(x0 + r, y0);
  chemin.lineTo(x1 - r, y0);
  chemin.quadraticCurveTo(x1, y0, x1, y0 + r);
  chemin.lineTo(x1, y1 - r);
  chemin.quadraticCurveTo(x1, y1, x1 - r, y1);
  chemin.lineTo(x0 + r, y1);
  chemin.quadraticCurveTo(x0, y1, x0, y1 - r);
  chemin.lineTo(x0, y0 + r);
  chemin.quadraticCurveTo(x0, y0, x0 + r, y0);
  return chemin;
}
// Un décalque détouré (image de public/sprites/macplus/)
function decalque(nom) {
  const T = new THREE.TextureLoader().load(`/sprites/macplus/${nom}.png`);
  T.colorSpace = THREE.SRGBColorSpace;
  T.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: T, transparent: true, depthWrite: false, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

// --- Le Macintosh Plus (1986) ---
// 24,6 × 34,5 × 27,6 cm, en plastique beige platine. Devant : le cadre de l'écran aux arêtes adoucies, l'écran au
// fond d'un entonnoir incliné, la vitre cathodique ; la fente de la disquette avec son élargissement et le trou
// d'éjection ; la pomme arc-en-ciel et « Macintosh Plus » ; le menton en retrait avec les icônes de luminosité et du
// clavier, et la prise du clavier. Derrière : la poignée creusée sous le haut, les ouïes d'aération, les prises
// (souris, lecteur externe, SCSI, imprimante, modem, son), l'interrupteur et la prise secteur. Sur le flanc gauche,
// le petit bouton « reset / interrupt ». La coque s'affine un peu vers l'arrière.
// Rend { groupe, dalle (le plan de la vitre), ecran (son matériau) }.
export function macPlus() {
  const [W, H, D] = [0.246, 0.345, 0.276];
  const zF = D / 2; // la face avant du cadre
  const EB = 0.028; // la profondeur du cadre
  const yC = 0.052; // le haut du menton (le bas du cadre)
  const beige = mat('macplus-beige', '#ddd6c4', { roughness: 0.55 });
  const beigeFonce = mat('macplus-beige-fonce', '#cbc3af', { roughness: 0.6 });
  const biseau = mat('macplus-biseau', '#d3ccb9', { roughness: 0.6, side: THREE.DoubleSide });
  const noir = mat('macplus-noir', '#2a2824', { roughness: 0.7 });
  const grille = mat('macplus-ouies', '#6a645a', { roughness: 0.8 });
  const metal = mat('macplus-metal', '#b4b6b9', { roughness: 0.35, metalness: 0.6 });
  const ecran = new THREE.MeshBasicMaterial({ color: '#000000', toneMapped: false });
  const el = [];

  // — la coque arrière, qui s'affine vers le dos (x −4 %, y −2,5 %) —
  const zB0 = zF - EB + 0.004; // l'avant de la coque, caché dans le cadre
  const affine = (z) => {
    const t = Math.min(1, Math.max(0, (zB0 - z) / (zB0 + D / 2)));
    return [1 - 0.04 * t, 1 - 0.025 * t];
  };
  // d'un seul tenant : son profil de côté (avec l'encoche de la poignée sous le haut du dos) extrudé sur la
  // largeur, les arêtes arrondies
  const wC = (W - 0.006) / 2;
  {
    const bc = 0.004;
    const [zA0, zA1] = [-D / 2 + bc, zB0 - bc];
    const [yA0, yA1] = [0.004 + bc, H - 0.003 - bc];
    const yP0 = H - 0.076 + bc; // le bas de l'encoche
    const yP1 = H - 0.035 - bc; // le haut de l'encoche (le dessous du rebord)
    const profil = new THREE.Shape([[zA1, yA0], [zA1, yA1], [zA0, yA1], [zA0, yP1], [zA0 + 0.03, yP1], [zA0 + 0.03, yP0], [zA0, yP0], [zA0, yA0]].map(([u, v]) => new THREE.Vector2(u, v)));
    const g = new THREE.ExtrudeGeometry(profil, { depth: 2 * wC - 2 * bc, bevelEnabled: true, bevelThickness: bc, bevelSize: bc, bevelSegments: 3, curveSegments: 4 });
    g.rotateY(-PI / 2); // le profil passe dans le plan (z, y), l'épaisseur le long de x
    g.computeBoundingBox();
    g.translate(-(g.boundingBox.min.x + g.boundingBox.max.x) / 2, 0, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [kx, ky] = affine(p.getZ(i));
      p.setXY(i, p.getX(i) * kx, p.getY(i) * ky);
    }
    g.computeVertexNormals();
    el.push(ombres(new THREE.Mesh(g, beige)));
  }
  // un point de la coque à sa surface arrière ou sur le dessus, déformé comme elle
  const surCoque = (x, y, z) => {
    const [kx, ky] = affine(z);
    return [x * kx, y * ky, z];
  };

  // — le cadre de l'écran : une plaque aux arêtes adoucies, percée de l'ouverture de l'écran —
  const bs = 0.002; // le biseau du bord
  const forme = new THREE.Shape();
  {
    const [x0, x1, y0, y1, rb, rh] = [-W / 2 + bs, W / 2 - bs, yC + bs, H - bs, 0.004, 0.012];
    forme.moveTo(x0 + rb, y0);
    forme.lineTo(x1 - rb, y0);
    forme.quadraticCurveTo(x1, y0, x1, y0 + rb);
    forme.lineTo(x1, y1 - rh);
    forme.quadraticCurveTo(x1, y1, x1 - rh, y1);
    forme.lineTo(x0 + rh, y1);
    forme.quadraticCurveTo(x0, y1, x0, y1 - rh);
    forme.lineTo(x0, y0 + rb);
    forme.quadraticCurveTo(x0, y0, x0 + rb, y0);
  }
  const [oW, oH, oR, oY] = [0.212, 0.163, 0.014, 0.232]; // l'ouverture sur la face avant
  forme.holes.push(rectArrondi(new THREE.Path(), -oW / 2 - bs, oY - oH / 2 - bs, oW / 2 + bs, oY + oH / 2 + bs, oR + bs));
  const prof = EB - 2 * bs;
  const cadre = new THREE.ExtrudeGeometry(forme, { depth: prof, bevelEnabled: true, bevelThickness: bs, bevelSize: bs, bevelSegments: 3, curveSegments: 12 });
  cadre.translate(0, 0, zF - prof - bs);
  el.push(ombres(new THREE.Mesh(cadre, beige)));

  // — l'entonnoir de l'écran : de l'ouverture (sur la face) à la vitre, 2,3 cm plus loin —
  const contour = (w, h, r, n = 8) => {
    const pts = [];
    const coins = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 0.5], [-w / 2 + r, -h / 2 + r, 1], [w / 2 - r, -h / 2 + r, 1.5]];
    for (const [cx, cy, a0] of coins)
      for (let k = 0; k <= n; k++) {
        const a = (a0 + (k / n) * 0.5) * PI;
        pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
    return pts;
  };
  const [gW, gH, gR] = VITRE.visible; // la vitre
  const zV = zF - 0.024;
  {
    const a = contour(oW, oH, oR);
    const b = contour(gW, gH, gR);
    const pos = [];
    const n = a.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [p0, p1, q0, q1] = [[...a[i], zF - 0.0008], [...a[j], zF - 0.0008], [...b[i], zV], [...b[j], zV]].map(([x, y, z]) => [x, y + oY, z]);
      pos.push(...p0, ...q0, ...p1, ...p1, ...q0, ...q1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const entonnoir = new THREE.Mesh(g, biseau);
    entonnoir.receiveShadow = true; // (sans ombre portée : elle se rayerait elle-même)
    el.push(entonnoir);
  }
  // la vitre : plate ici, juste devant la coque (au fond de l'entonnoir), un peu plus grande que son ouverture
  // (ses bords et ses coins sont cachés par l'entonnoir)
  const dalle = new THREE.Mesh(new THREE.PlaneGeometry(...VITRE.plan), ecran);
  dalle.position.set(0, oY, zV + 0.0004);
  el.push(dalle);

  // — la fente de la disquette, à droite sous l'écran : son lèvre en creux, la fente, l'élargissement, l'éjection —
  const yF = 0.11;
  el.push(boite([0.099, 0.011, 0.0014], beigeFonce, [0.047, yF - 0.0055, zF - 0.0004], { r: 0 }));
  el.push(boite([0.028, 0.014, 0.0016], biseau, [0.083, yF - 0.0072, zF - 0.0003], { r: 0 }));
  el.push(boite([0.094, 0.0042, 0.0018], noir, [0.047, yF - 0.0021, zF - 0.0002], { r: 0 }));
  el.push(boite([0.022, 0.0075, 0.0018], noir, [0.084, yF - 0.0045, zF - 0.0001], { r: 0 }));
  el.push(cylindre(0.0019, 0.0012, noir, [0.103, yF - 0.008, zF + 0.0001], { rot: [PI / 2, 0, 0], centre: true, segments: 10 }));
  // la marque : la pomme arc-en-ciel et « Macintosh Plus » (un décalque, posé à 0,4 mm de la face)
  const marque = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.024), decalque('marque'));
  marque.position.set(-0.061, 0.106, zF + 0.0004);
  el.push(marque);

  // — le menton, en retrait de 1,2 cm sous le cadre : les icônes, la prise du clavier —
  const zM = zF - 0.012;
  el.push(boite([W - 0.01, yC - 0.004, 0.02], beige, [0, 0.004, zM - 0.01], { r: 0.003 }));
  const icones = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.052), decalque('icones'));
  icones.position.set(0, 0.026, zM + 0.0004);
  el.push(icones);
  el.push(boite([0.017, 0.021, 0.0012], beigeFonce, [0.092, 0.0185, zM - 0.0002], { r: 0.0008 }));
  el.push(boite([0.0125, 0.0165, 0.0016], noir, [0.092, 0.0207, zM - 0.0002], { r: 0.0006 }));
  el.push(boite([0.006, 0.0025, 0.0018], beigeFonce, [0.092, 0.0337, zM - 0.0003], { r: 0 })); // l'encoche du clip
  for (let k = 0; k < 4; k++) el.push(boite([0.0008, 0.003, 0.0019], metal, [0.0882 + k * 0.0025, 0.0315, zM - 0.0004], { r: 0 })); // les contacts

  // — les patins —
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) el.push(cylindre(0.018, 0.004, noir, [sx * 0.09, 0, sz * 0.1], { segments: 14 }));

  // — derrière (z = −D/2) : les ouïes sous la poignée, les prises, l'interrupteur et la prise secteur —
  const zA = -D / 2 - 0.0004;
  for (const cx of [-0.052, 0.052]) {
    for (let k = 0; k < 11; k++) {
      const [x, y] = surCoque(cx, H - 0.098 - k * 0.0095, -D / 2);
      el.push(boite([0.078, 0.0026, 0.0012], grille, [x, y, zA], { r: 0 }));
    }
  }
  const prise = (x, y, l, h, rond = false) => {
    const [px, py] = surCoque(x, y, -D / 2);
    if (rond) {
      el.push(cylindre(h + 0.004, 0.0014, metal, [px, py, zA + 0.0002], { rot: [PI / 2, 0, 0], centre: true, segments: 18 }));
      el.push(cylindre(h, 0.0016, noir, [px, py, zA - 0.0002], { rot: [PI / 2, 0, 0], centre: true, segments: 18 }));
    } else {
      el.push(boite([l + 0.006, h + 0.005, 0.0014], metal, [px, py - (h + 0.005) / 2, zA + 0.0002], { r: 0.0012 }));
      el.push(boite([l, h, 0.0018], noir, [px, py - h / 2, zA - 0.0002], { r: 0.0015 }));
    }
  };
  // (vu de dos, de gauche à droite : son, modem, imprimante, SCSI, lecteur externe, souris)
  prise(0.098, 0.045, 0, 0.0055, true);
  prise(0.078, 0.045, 0, 0.0105, true);
  prise(0.055, 0.045, 0, 0.0105, true);
  prise(0.012, 0.049, 0.05, 0.0085);
  prise(-0.045, 0.049, 0.038, 0.0085);
  prise(-0.085, 0.049, 0.019, 0.0085);
  // l'interrupteur à bascule et la prise secteur, en bas à gauche vu de dos (côté droit du Mac)
  {
    const [px, py] = surCoque(0.08, 0.1, -D / 2);
    el.push(boite([0.016, 0.022, 0.0016], noir, [px + 0.02, py - 0.011, zA], { r: 0.001 }));
    el.push(boite([0.011, 0.016, 0.004], mat('macplus-bascule', '#3a3732', { roughness: 0.5 }), [px + 0.02, py - 0.008, zA - 0.002], { r: 0.001, rot: [0.12, 0, 0] }));
    el.push(boite([0.03, 0.022, 0.0016], noir, [px - 0.012, py - 0.011, zA], { r: 0.0015 })); // la prise secteur
    for (const dx of [-0.007, 0, 0.007]) el.push(boite([0.0018, 0.006, 0.0018], metal, [px - 0.012 + dx, py - 0.003 + (dx ? 0 : -0.004), zA - 0.0003], { r: 0 }));
  }
  // — sur le dessus, devant la poignée : les fentes d'aération —
  for (let k = 0; k < 12; k++) {
    const z = -D / 2 + 0.045 + k * 0.0075;
    const [x, y] = surCoque(0, H - 0.003, z);
    el.push(boite([0.15 * affine(z)[0], 0.0008, 0.0022], grille, [x, y - 0.0004, z], { r: 0 }));
  }
  // — le petit bouton « reset / interrupt » sur le flanc gauche, en bas vers l'arrière —
  {
    const z = -0.075;
    const [kx] = affine(z);
    const x = -wC * kx - 0.002;
    el.push(boite([0.004, 0.045, 0.018], beige, [x, 0.028, z], { r: 0.0015 }));
    for (const y of [0.038, 0.058]) el.push(boite([0.004, 0.009, 0.01], beigeFonce, [x - 0.0015, y, z], { r: 0.0012 }));
  }
  const groupe = new THREE.Group();
  groupe.add(...el);
  return { groupe, dalle, ecran };
}
