// La chambre en 3D, pour l'ordinateur du bureau bas (rendu/ordi.js) : le
// coin du bureau cuit depuis ma-chambre-3d (scripts/cuire-planque.mjs :
// chambre.glb, ses lumières du soir dans piece.json), rendu par Three.js à
// la résolution du jeu, sans lissage. Chargée à part (import dynamique), en
// arrière-plan.
//
// Le grand écran montre l'OS (une toile collée sur sa dalle, rendu/ordi-os.js),
// le ThinkPad son fond d'écran ou les chiffres de la partie ; la souris MX
// Master glisse sur son tapis avec le curseur. Trois poses de caméra :
// 'approche' (de trois quarts au-dessus du bureau, comme le jeu le voit),
// 'moniteur' (face au grand écran) et 'thinkpad' (face au portable).

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const lisse = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

// url : le .glb ; D : piece.json ; C : CONFIG.ordi
export async function creerSceneOrdi(url, D, C) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const toile = document.createElement('canvas');
  const R = new THREE.WebGLRenderer({ canvas: toile, antialias: false, preserveDrawingBuffer: true });
  R.setPixelRatio(1);
  const Ch = D.chambre;
  R.toneMapping = Ch.tonalite ?? THREE.ACESFilmicToneMapping;
  R.toneMappingExposure = (Ch.exposition ?? 1) * (C.exposition ?? 1);
  R.shadowMap.enabled = Ch.ombres != null;
  if (Ch.ombres != null) R.shadowMap.type = Ch.ombres;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.fond);
  const racine = gltf.scene;
  // (les lumières du .glb sont remplacées par celles relevées dans la page,
  // complètes : cibles des spots, ombres, ambiance)
  const aRetirer = [];
  racine.traverse((o) => {
    if (o.isLight) aRetirer.push(o);
    if (o.isMesh) {
      const transparent = [o.material].flat().some((m) => m.transparent);
      o.castShadow = !transparent;
      o.receiveShadow = true;
    }
  });
  for (const o of aRetirer) o.parent.remove(o);
  scene.add(racine);
  for (const L of Ch.lumieres) {
    const c = new THREE.Color(L.couleur);
    let l;
    if (L.type === 'AmbientLight') l = new THREE.AmbientLight(c, L.intensite);
    else if (L.type === 'HemisphereLight') l = new THREE.HemisphereLight(c, new THREE.Color(L.sol), L.intensite);
    else if (L.type === 'PointLight') l = new THREE.PointLight(c, L.intensite, L.distance, L.decay);
    else if (L.type === 'SpotLight') l = new THREE.SpotLight(c, L.intensite, L.distance, L.angle, L.penumbra, L.decay);
    else if (L.type === 'DirectionalLight') l = new THREE.DirectionalLight(c, L.intensite);
    else continue;
    l.position.fromArray(L.position);
    if (l.target && L.cible) {
      l.target.position.fromArray(L.cible);
      scene.add(l.target);
    }
    if (L.ombre) {
      l.castShadow = true;
      l.shadow.mapSize.set(L.ombre.taille, L.ombre.taille);
      l.shadow.bias = L.ombre.biais;
      l.shadow.normalBias = L.ombre.normal;
      l.shadow.radius = L.ombre.rayon;
    }
    scene.add(l);
  }
  scene.updateMatrixWorld(true);

  // Le bureau bas, ses deux écrans, sa souris
  const bureau = racine.getObjectByName('bureau bas') ?? racine;
  const dalle = bureau.getObjectByName('ecran-moniteur');
  const dalleTP = bureau.getObjectByName('ecran-thinkpad');
  const souris = bureau.getObjectByName('objet_souris');
  if (!dalle) throw new Error('ordinateur : pas de dalle « ecran-moniteur » dans la chambre');
  const sourisBase = souris?.position.clone();

  // Un écran dans le monde : son centre, ses axes (normale vers nous, vers
  // l'avant de la pièce : +x), sa taille (m). La dalle est une plaque mince
  // dans son repère local, à plat sur l'un des trois axes : sa normale est
  // l'axe le plus court, son haut l'autre axe le plus proche de la verticale.
  function ecran(M) {
    M.updateWorldMatrix(true, false);
    const b = (M.geometry.boundingBox ?? (M.geometry.computeBoundingBox(), M.geometry.boundingBox)).clone();
    const s = M.getWorldScale(new THREE.Vector3());
    const q = M.getWorldQuaternion(new THREE.Quaternion());
    const centre = b.getCenter(new THREE.Vector3()).applyMatrix4(M.matrixWorld);
    const taille = b.getSize(new THREE.Vector3()).multiply(s);
    const axes = [0, 1, 2].map((k) => ({
      k,
      t: taille.getComponent(k),
      v: new THREE.Vector3().setComponent(k, 1).applyQuaternion(q),
    }));
    const [n, ...plan] = [...axes].sort((a, b) => a.t - b.t);
    plan.sort((a, b) => Math.abs(b.v.y) - Math.abs(a.v.y));
    const normale = n.v.clone();
    if (normale.x < 0) normale.negate();
    const haut = plan[0].v.clone();
    if (haut.y < 0) haut.negate();
    const droite = haut.clone().cross(normale);
    return { centre, normale, haut, droite, l: plan[1].t, h: plan[0].t, mesh: M };
  }
  const E = ecran(dalle);
  const ETP = dalleTP ? ecran(dalleTP) : null;

  // Ce que montrent les écrans : l'OS (toile de rendu/ordi-os.js), le
  // ThinkPad son fond d'écran d'origine ou une toile (les chiffres)
  const surface = (c) => {
    const T = new THREE.CanvasTexture(c);
    T.colorSpace = THREE.SRGBColorSpace;
    T.magFilter = THREE.NearestFilter;
    T.minFilter = THREE.LinearFilter;
    T.generateMipmaps = false;
    return T;
  };
  const matOS = new THREE.MeshBasicMaterial({ color: '#000000', toneMapped: false });
  dalle.material = matOS;
  const matTPorigine = dalleTP?.material;
  const matTP = new THREE.MeshBasicMaterial({ toneMapped: false });
  // (la lueur de l'écran sur le bureau et le clavier : un spot large qui
  // part de la dalle, vers l'avant ; le mur derrière reste dans l'ombre)
  const lueur = new THREE.SpotLight(C.lueur.couleur, 0, C.lueur.portee, C.lueur.angle ?? 1.2, 1, 2);
  lueur.position.copy(E.centre).addScaledVector(E.normale, 0.02);
  lueur.target.position.copy(E.centre).addScaledVector(E.normale, 1).addScaledVector(E.haut, -0.35);
  scene.add(lueur, lueur.target);

  const camera = new THREE.PerspectiveCamera(C.champ, 16 / 9, 0.02, 30);
  let L = 0;
  let Hh = 0;
  const poses = {};
  // Face à un écran : il prend `part` de la hauteur de la toile (ou tient dans `largeur` de sa largeur)
  function face(Ec, part, largeur) {
    const k = Math.min((part * Hh) / Ec.h, (largeur * L) / Ec.l); // px par m
    const d = Hh / (2 * Math.tan(THREE.MathUtils.degToRad(C.champ) / 2) * k);
    return { pos: Ec.centre.clone().addScaledVector(Ec.normale, d), cible: Ec.centre.clone(), up: Ec.haut.clone(), k };
  }

  const S = {
    toile,
    rect: null, // le rectangle du grand écran à la pose 'moniteur' [x0, y0, x1, y1] (px de la toile)
    rectTP: null, // celui du ThinkPad à la pose 'thinkpad'
    thinkpad: !!ETP,

    dimensionner(l, h) {
      if (l === L && h === Hh) return false;
      L = l;
      Hh = h;
      R.setSize(L, Hh, false);
      camera.aspect = L / Hh;
      camera.updateProjectionMatrix();
      const P = C.poses;
      poses.moniteur = face(E, P.moniteur.hauteur, P.moniteur.largeur);
      if (ETP) poses.thinkpad = face(ETP, P.thinkpad.hauteur, P.thinkpad.largeur);
      // De trois quarts au-dessus du bureau, de l'avant de la pièce (comme la caméra du jeu, 48°)
      const A = P.approche;
      const avant = new THREE.Vector3(E.normale.x, 0, E.normale.z).normalize();
      const cible = E.centre.clone().addScaledVector(avant, A.avance).setY(A.hauteur);
      const dir = avant.clone().multiplyScalar(Math.cos(A.elevation)).add(new THREE.Vector3(0, Math.sin(A.elevation), 0));
      poses.approche = { pos: cible.clone().addScaledVector(dir, A.distance), cible, up: new THREE.Vector3(0, 1, 0) };
      // Les rectangles des écrans, une fois posé devant
      const rect = (Ec, pose) => {
        const w = Math.round(Ec.l * pose.k);
        const hh = Math.round(Ec.h * pose.k);
        S.poser(pose);
        const c = Ec.centre.clone().project(camera);
        const x0 = Math.round(((c.x + 1) / 2) * L - w / 2);
        const y0 = Math.round(((1 - c.y) / 2) * Hh - hh / 2);
        return [x0, y0, x0 + w, y0 + hh];
      };
      S.rect = rect(E, poses.moniteur);
      if (ETP) S.rectTP = rect(ETP, poses.thinkpad);
      return true;
    },

    // La caméra à une pose, ou entre deux (u : 0 → 1, adouci)
    poser(a, b = null, u = 0) {
      const v = lisse(u);
      const P = b ? a.pos.clone().lerp(b.pos, v) : a.pos;
      const T = b ? a.cible.clone().lerp(b.cible, v) : a.cible;
      const U = b ? a.up.clone().lerp(b.up, v).normalize() : a.up;
      camera.position.copy(P);
      camera.up.copy(U);
      camera.lookAt(T);
      camera.updateMatrixWorld(true);
    },
    pose: (nom) => poses[nom],

    // Ce que montrent les écrans (toiles 2D ; `change` : redessinées)
    montrerOS(c, change = true) {
      if (!matOS.map || matOS.map.image !== c) {
        matOS.map?.dispose();
        matOS.map = surface(c);
        matOS.color.set('#ffffff');
        matOS.needsUpdate = true;
      } else if (change) matOS.map.needsUpdate = true;
    },
    montrerTP(c, change = true) {
      if (!dalleTP) return;
      if (!c) {
        dalleTP.material = matTPorigine;
        return;
      }
      if (!matTP.map || matTP.map.image !== c) {
        matTP.map?.dispose();
        matTP.map = surface(c);
        matTP.needsUpdate = true;
      } else if (change) matTP.map.needsUpdate = true;
      dalleTP.material = matTP;
    },
    // La lueur de l'écran (force 0 : éteinte)
    eclairer(force) {
      lueur.intensity = force * C.lueur.force;
    },
    // La souris sur son tapis : (u, v) de 0 à 1 sur l'écran
    bougerSouris(u, v) {
      if (!souris) return;
      souris.position.copy(sourisBase).add(new THREE.Vector3((u - 0.5) * C.souris[0], 0, (v - 0.5) * C.souris[1]));
    },
    // Qu'y a-t-il sous le point (x, y) de la toile : 'moniteur', 'thinkpad' ou null
    sous(x, y) {
      const r = new THREE.Raycaster();
      r.setFromCamera(new THREE.Vector2((x / L) * 2 - 1, 1 - (y / Hh) * 2), camera);
      const cibles = [dalle, dalleTP, bureau.getObjectByName('objet_thinkpad')].filter(Boolean);
      const t = r.intersectObjects(cibles, true)[0];
      if (!t) return null;
      return t.object === dalle ? 'moniteur' : 'thinkpad';
    },

    rendre() {
      R.render(scene, camera);
      return toile;
    },
  };
  S.dimensionner(640, 360);
  S.poser(poses.approche);
  R.compile(scene, camera);
  return S;
}
