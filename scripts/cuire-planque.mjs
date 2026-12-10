// Cuisson de la planque (CONFIG.planque.piece, rendu/piece.js) : la chambre de rêve du projet
// ~/ma-chambre-3d, vue comme dans le jeu (orthographique, 48° de haut, le sol en pixels carrés), rendue une
// fois pour toutes en images dans public/sprites/planque3d/ :
//   piece.png      la chambre, telle quelle (le rendu « brut » de l'aperçu) ;
//   tri.png        pour chaque pixel de ce qui dépasse du sol : rouge = la ligne du sol (y de la salle) sous ce
//                  point, pour le cacher devant ce qui se tient plus au fond (personnages triés par leurs pieds) ;
//   obstacles.png  au sol, ce qui arrête le héros (tout ce qui touche son corps, vu de dessus) ;
//   porte-N.png    la porte qui s'ouvre (pour l'entrée en jeu et la sortie) ;
//   chambre.glb    la chambre elle-même en 3D (sans ce qu'on a retiré), pour l'ordinateur du bureau bas
//                  (rendu/ordi-scene.js) ; ses lumières et son rendu dans piece.json (chambre) ;
//   masque-*.png   la silhouette de chacun des meubles dont on se sert, pour les cerner en jeu ;
//   piece.json     tailles, cadrages, et la place des meubles dont on se sert (porte, hi-fi, rack, bureau bas).
// Repère de la salle : x = (Z1 − z) × pxm (vers la droite de l'écran), y = (x3d − X0) × pxm (vers le bas) ; un
// point à h m du sol monte de h × cot(48°) × pxm px à l'écran.
//
// Il faut : l'aperçu de la chambre (~/ma-chambre-3d/apercu-planque/, une page locale) servi par son vite,
//   cd ~/ma-chambre-3d && npx vite --port 5191
// puis, avec le navigateur sans tête de l'outil browser-automation :
//   node <browser.mjs> http://localhost:5191/apercu-planque/ --script scripts/cuire-planque.mjs --timeout 300000
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const SORTIE = fileURLToPath(new URL('../public/sprites/planque3d/', import.meta.url));
// ↓↓↓ À RÉGLER ↓↓↓
const RETIRES = ['chaise', 'plateau repas', 'sac à dos', 'sans nom #92', 'table basse', 'tapis Miffy', 'siège au sol'];
const HEURE = 19; // l'éclairage du soir (lampes allumées)
const TAILLE = 2; // dans l'aperçu : ×3 (51 px par mètre ; 1 : ×2,5, 42,5 px par mètre)
const PORTE_IMAGES = 4; // la porte, de fermée à ouverte

export default async function run(page) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(([caches, taille]) => localStorage.setItem('apercu-planque', JSON.stringify({ taille, style: 0, caches })), [RETIRES, TAILLE]);
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.pret === '1', null, { timeout: 180000 });
  await page.evaluate((h) => {
    const c = document.getElementById('curseur');
    c.value = h;
    c.dispatchEvent(new Event('input'));
  }, HEURE);
  await page.waitForTimeout(3000); // (les lumières finissent leur fondu, les murs leur descente)
  await page.addScriptTag({ content: `(${cuire.toString()})(${PORTE_IMAGES}, ${JSON.stringify(RETIRES)})` });
  await page.waitForFunction(() => document.body.dataset.cuit, null, { timeout: 120000 });
  const res = JSON.parse(await page.evaluate(() => document.body.dataset.cuit));
  if (res.erreur) return res;
  // La chambre en 3D : le .glb (lu par morceaux : il est gros), ses lumières
  await page.addScriptTag({ content: `(${exporter.toString()})()` });
  await page.waitForFunction(() => document.body.dataset.chambre, null, { timeout: 180000 });
  const chambre = JSON.parse(await page.evaluate(() => document.body.dataset.chambre));
  if (chambre.erreur) return chambre;
  const morceaux = [];
  for (let a = 0; a < chambre.longueur; a += 4e6) morceaux.push(await page.evaluate(([a, b]) => document.body.dataset.glb.slice(a, b), [a, a + 4e6]));
  delete chambre.longueur;
  res.donnees.chambre = chambre;
  fs.mkdirSync(SORTIE, { recursive: true });
  for (const [nom, url] of Object.entries(res.images)) fs.writeFileSync(SORTIE + nom, Buffer.from(url.split(',')[1], 'base64'));
  fs.writeFileSync(SORTIE + 'chambre.glb', Buffer.from(morceaux.join(''), 'base64'));
  fs.writeFileSync(SORTIE + 'piece.json', JSON.stringify(res.donnees, null, 1) + '\n');
  return { fichiers: [...Object.keys(res.images), 'chambre.glb'], donnees: res.donnees };
}

// Dans la page : la chambre (ce qui est visible) en .glb, et de quoi l'éclairer pareil (ses lumières
// allumées, l'exposition du rendu). Les faces vues de l'intérieur (murs en BackSide) passent en double face :
// le glTF ne connaît pas le BackSide.
function exporter() {
  const fin = (o) => (document.body.dataset.chambre = JSON.stringify(o));
  (async () => {
    const { THREE, R, scene, racine, GLTFExporter } = globalThis.__apercu;
    const visible = (o) => {
      for (let x = o; x; x = x.parent) if (!x.visible) return false;
      return true;
    };
    const dos = [];
    racine.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [o.material].flat()) if (m && m.side === THREE.BackSide && !dos.includes(m)) dos.push(m);
    });
    for (const m of dos) m.side = THREE.DoubleSide;
    // (les textures qu'on ne peut plus lire — une image détachée, une vidéo — sont mises de côté le temps de
    // l'export : le matériau garde sa couleur)
    const essai = document.createElement('canvas').getContext('2d');
    const lisible = (T) => {
      const im = T.image;
      if (!im || im.data || T.isDataTexture) return true;
      if (T.isVideoTexture || (im.width ?? 0) === 0) return false;
      try {
        essai.drawImage(im, 0, 0, 1, 1);
        return true;
      } catch {
        return false;
      }
    };
    const retirees = [];
    racine.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [o.material].flat())
        for (const [k, T] of Object.entries(m ?? {}))
          if (T && T.isTexture && !lisible(T)) {
            retirees.push([m, k, T]);
            m[k] = null;
          }
    });
    // Seulement le coin du bureau bas, ce que voit la caméra de l'ordinateur (ZONE, en m : x vers l'avant de la
    // pièce, z vers la gauche de l'écran) ; les textures opaques en JPEG (le PNG pèse trois fois plus)
    const ZONE = { x: [-2, 0.7], z: [-1.4, 2.6] };
    const caches = [];
    const boite = new THREE.Box3();
    racine.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      boite.setFromObject(o);
      if (boite.max.x < ZONE.x[0] || boite.min.x > ZONE.x[1] || boite.max.z < ZONE.z[0] || boite.min.z > ZONE.z[1]) {
        o.visible = false;
        caches.push(o);
      }
    });
    const types = [];
    racine.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      for (const m of [o.material].flat())
        for (const [k, T] of Object.entries(m ?? {}))
          if (T && T.isTexture && !(m.transparent || m.alphaTest > 0 || k === 'alphaMap')) {
            types.push([T, T.userData.mimeType]);
            T.userData.mimeType = 'image/jpeg';
          }
    });
    const glb = await new GLTFExporter().parseAsync(racine, { binary: true, onlyVisible: true, maxTextureSize: 1024 });
    for (const m of dos) m.side = THREE.BackSide;
    for (const [m, k, T] of retirees) m[k] = T;
    for (const o of caches) o.visible = true;
    for (const [T, t] of types) T.userData.mimeType = t;
    // (en base64, par tranches : btoa d'un coup déborderait)
    const octets = new Uint8Array(glb);
    let b64 = '';
    for (let i = 0; i < octets.length; i += 0x8000) b64 += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000));
    b64 = btoa(b64);
    document.body.dataset.glb = b64;
    // Les lumières allumées, dans le repère du monde
    scene.updateMatrixWorld(true);
    const lumieres = [];
    const v = new THREE.Vector3();
    scene.traverse((o) => {
      if (!o.isLight || !visible(o) || !(o.intensity > 0)) return;
      const L = { type: o.type, couleur: '#' + o.color.getHexString(), intensite: o.intensity, position: o.getWorldPosition(v).toArray().map((x) => +x.toFixed(4)) };
      if (o.target) L.cible = o.target.getWorldPosition(v).toArray().map((x) => +x.toFixed(4));
      if (o.groundColor) L.sol = '#' + o.groundColor.getHexString();
      for (const k of ['distance', 'decay', 'angle', 'penumbra', 'width', 'height']) if (o[k] != null) L[k] = o[k];
      if (o.castShadow) L.ombre = { taille: o.shadow.mapSize.x, biais: o.shadow.bias, normal: o.shadow.normalBias, rayon: o.shadow.radius };
      if (o.isRectAreaLight) L.quaternion = o.getWorldQuaternion(new THREE.Quaternion()).toArray();
      lumieres.push(L);
    });
    fin({ longueur: b64.length, octets: octets.length, sansTexture: retirees.map(([m, k]) => `${m.name || m.type}.${k}`), lumieres, exposition: R.toneMappingExposure, tonalite: R.toneMapping, ombres: R.shadowMap.enabled ? R.shadowMap.type : null });
  })().catch((e) => fin({ erreur: String(e && e.stack ? e.stack : e) }));
}

// Dans la page (monde principal) : la scène de l'aperçu (globalThis.__apercu)
function cuire(nPorte, retires) {
  const fin = (o) => (document.body.dataset.cuit = JSON.stringify(o));
  try {
    const { THREE, R, scene, racine, rendre, materiauVisible, taille } = globalThis.__apercu;
    R.setAnimationLoop(null); // (la scène ne bouge plus)
    const PXM = taille.pxm; // (la taille choisie dans l'aperçu : TAILLE)
    const ELEV = (48 * Math.PI) / 180;
    const COT = 1 / Math.tan(ELEV);
    const SIN = Math.sin(ELEV);
    const TETE = 29 / (PXM * COT); // la taille du héros, en mètres
    const MARCHE = 0.07; // plus bas : on marche dessus (tapis, câbles)
    // la pièce (src/chambre.js de ma-chambre-3d : 3,6 m de large, 3,7 + 3,4 m de profondeur, centrée)
    const [X0, X1, Z0, Z1] = [-1.8, 1.8, -3.55, 3.55];
    const W = Math.round((Z1 - Z0) * PXM);
    const H = Math.round((X1 - X0) * PXM);
    const versSalle = (p) => [(Z1 - p.z) * PXM, (p.x - X0) * PXM, (p.x - X0) * PXM - p.y * COT * PXM]; // [x, y au sol, y à l'écran]

    scene.updateMatrixWorld(true);
    const visible = (o) => {
      for (let x = o; x; x = x.parent) if (!x.visible) return false;
      return true;
    };
    const meshes = [];
    racine.traverse((o) => {
      if (o.isMesh && visible(o) && materiauVisible(o)) meshes.push(o);
    });
    const coins = (o) => {
      if ((o.isInstancedMesh || o.isBatchedMesh) && !o.boundingBox) o.computeBoundingBox();
      const b = o.isInstancedMesh || o.isBatchedMesh ? o.boundingBox : (o.geometry.boundingBox ?? (o.geometry.computeBoundingBox(), o.geometry.boundingBox));
      const l = [];
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) l.push(new THREE.Vector3(x, y, z).applyMatrix4(o.matrixWorld));
      return l;
    };
    // Le cadre de l'image : tout ce qu'on voit (à l'écran, en px de la salle), au pixel entier
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const o of meshes)
      for (const p of coins(o)) {
        const [u, , v] = versSalle(p);
        [u0, u1, v0, v1] = [Math.min(u0, u), Math.max(u1, u), Math.min(v0, v), Math.max(v1, v)];
      }
    [u0, u1, v0, v1] = [Math.floor(u0) - 2, Math.ceil(u1) + 2, Math.floor(v0) - 2, Math.ceil(v1) + 2];
    const IW = u1 - u0;
    const IH = v1 - v0;
    // La caméra : visée sur l'origine, le cadre exprimé dans son repère (droite = −z, haut = −x sin + y cos)
    const cam = new THREE.OrthographicCamera(u0 / PXM - Z1, u1 / PXM - Z1, -SIN * (v0 / PXM + X0), -SIN * (v1 / PXM + X0), 0.1, 100);
    cam.position.set(20 * Math.cos(ELEV), 20 * SIN, 0);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    R.setPixelRatio(1);
    R.setSize(IW, IH, false);
    R.setClearColor(0x000000, 0);
    const images = {};
    const photo = (nom) => {
      rendre(scene, cam);
      images[nom] = R.domElement.toDataURL('image/png');
    };
    photo('piece.png');

    // La ligne du sol sous chaque pixel : la position de chaque point vu, dans une image flottante
    const cote = (side) =>
      new THREE.ShaderMaterial({
        side,
        vertexShader: `varying vec3 vP;
          void main() {
            vec4 p = vec4(position, 1.0);
            #ifdef USE_INSTANCING
              p = instanceMatrix * p;
            #endif
            vec4 w = modelMatrix * p;
            vP = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: 'varying vec3 vP; void main() { gl_FragColor = vec4(vP, 1.0); }',
      });
    const mats = { [THREE.FrontSide]: cote(THREE.FrontSide), [THREE.BackSide]: cote(THREE.BackSide), [THREE.DoubleSide]: cote(THREE.DoubleSide) };
    const avant = new Map();
    for (const o of meshes) {
      avant.set(o, o.material);
      o.material = Array.isArray(o.material) ? o.material.map((m) => mats[m.side]) : mats[o.material.side];
    }
    const cachees = [];
    scene.traverse((o) => {
      if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && o.visible && !avant.has(o)) {
        o.visible = false;
        cachees.push(o);
      }
    });
    const rt = new THREE.WebGLRenderTarget(IW, IH, { type: THREE.FloatType });
    R.setRenderTarget(rt);
    R.setClearColor(0x000000, 0);
    R.clear();
    rendre(scene, cam);
    R.setRenderTarget(null);
    const pos = new Float32Array(IW * IH * 4);
    R.readRenderTargetPixels(rt, 0, 0, IW, IH, pos);
    for (const [o, m] of avant) o.material = m;
    for (const o of cachees) o.visible = true;
    const toileTri = document.createElement('canvas');
    toileTri.width = IW;
    toileTri.height = IH;
    const gt = toileTri.getContext('2d');
    const tri = gt.createImageData(IW, IH);
    for (let y = 0; y < IH; y++)
      for (let x = 0; x < IW; x++) {
        const i = ((IH - 1 - y) * IW + x) * 4; // (les lignes du GPU vont de bas en haut)
        const j = (y * IW + x) * 4;
        if (pos[i + 3] < 0.5 || pos[i + 1] < 0.03) continue; // (le sol, les tapis : ne cachent personne)
        tri.data[j] = Math.max(0, Math.min(255, Math.round((pos[i] - X0) * PXM)));
        tri.data[j + 3] = 255;
      }
    gt.putImageData(tri, 0, 0);
    images['tri.png'] = toileTri.toDataURL('image/png');

    // Les obstacles, vus de dessus : la silhouette au sol de chaque objet qui touche le corps du héros
    const toileObs = document.createElement('canvas');
    toileObs.width = W;
    toileObs.height = H;
    const go = toileObs.getContext('2d');
    go.fillStyle = go.strokeStyle = '#000000';
    go.lineWidth = 1;
    const enveloppe = (pts) => {
      // (enveloppe convexe, chaîne monotone)
      pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const croix = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const bas = [];
      for (const p of pts) {
        while (bas.length >= 2 && croix(bas[bas.length - 2], bas[bas.length - 1], p) <= 0) bas.pop();
        bas.push(p);
      }
      const haut = [];
      for (const p of [...pts].reverse()) {
        while (haut.length >= 2 && croix(haut[haut.length - 2], haut[haut.length - 1], p) <= 0) haut.pop();
        haut.push(p);
      }
      return bas.slice(0, -1).concat(haut.slice(0, -1));
    };
    for (const o of meshes) {
      const c = coins(o);
      const ys = c.map((p) => p.y);
      const [ymin, ymax] = [Math.min(...ys), Math.max(...ys)];
      if (ymax <= MARCHE || ymin >= TETE || ymin < -0.3) continue;
      const m = [o.material].flat()[0];
      const xs = c.map((p) => p.x);
      const zs = c.map((p) => p.z);
      if (m.side === THREE.BackSide && Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) > 0.12) continue; // (une pente, un plafond)
      const e = enveloppe(c.map((p) => versSalle(p).slice(0, 2)));
      const aire = Math.abs(e.reduce((s, [x, y], k) => s + x * e[(k + 1) % e.length][1] - e[(k + 1) % e.length][0] * y, 0)) / 2 / PXM / PXM;
      go.beginPath();
      if (aire > 1.5 && !o.isInstancedMesh && !o.isBatchedMesh) {
        // (un objet étalé, fait de plusieurs morceaux : les câbles et prises de toute la pièce, le lit…) : ses
        // vrais triangles qui touchent le corps, projetés au sol, plutôt que son enveloppe
        const P = o.geometry.attributes.position;
        const I = o.geometry.index;
        const n = I ? I.count : P.count;
        const v = [0, 1, 2].map(() => new THREE.Vector3());
        for (let t = 0; t + 2 < n; t += 3) {
          for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, I ? I.getX(t + k) : t + k).applyMatrix4(o.matrixWorld);
          if (Math.max(v[0].y, v[1].y, v[2].y) <= MARCHE || Math.min(v[0].y, v[1].y, v[2].y) >= TETE) continue;
          v.forEach((q, k) => {
            const [x, y] = versSalle(q);
            if (k) go.lineTo(x, y);
            else go.moveTo(x, y);
          });
          go.closePath();
        }
      } else {
        e.forEach(([x, y], k) => (k ? go.lineTo(x, y) : go.moveTo(x, y)));
        go.closePath();
      }
      go.fill();
      go.stroke();
    }
    images['obstacles.png'] = toileObs.toDataURL('image/png');

    // Les meubles dont on se sert : leur empreinte au sol et le haut de ce qu'on voit d'eux
    const trouver = (nom) => {
      let g = null;
      racine.traverse((o) => {
        if (!g && o.name === nom && !o.isMesh) g = o;
      });
      return g;
    };
    const empreinte = (noms) => {
      const pts = [];
      for (const nom of noms) {
        const g = trouver(nom);
        if (!g) continue;
        g.traverse((o) => {
          if (o.isMesh && visible(o)) pts.push(...coins(o));
        });
      }
      if (!pts.length) return null;
      const s = pts.map(versSalle);
      const r = (v) => Math.round(v * 10) / 10;
      return {
        bloc: [r(Math.min(...s.map((p) => p[0]))), r(Math.min(...s.map((p) => p[1]))), r(Math.max(...s.map((p) => p[0]))), r(Math.max(...s.map((p) => p[1])))],
        haut: r(Math.min(...s.map((p) => p[2]))),
      };
    };
    const meubles = {
      porte: empreinte(['porte']),
      hifi: empreinte(['meuble hi-fi']),
      vestiaire: empreinte(['rack à vêtements']),
      bureau: empreinte(['bureau bas']),
    };

    // La porte qui s'ouvre : son vantail tourne ; chaque image est le même cadre autour de la porte
    const porte = trouver('porte');
    let vantail = null;
    porte?.traverse((o) => {
      if (!vantail && /vantail/.test(o.name)) vantail = o;
    });
    let porteImages = null;
    if (vantail) {
      const angle0 = vantail.rotation.y;
      const cadre = (a) => {
        vantail.rotation.y = angle0 + a;
        porte.updateMatrixWorld(true);
        let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
        porte.traverse((o) => {
          if (!o.isMesh || !visible(o)) return;
          for (const p of coins(o)) {
            const [u, , v] = versSalle(p);
            [a0, a1, b0, b1] = [Math.min(a0, u), Math.max(a1, u), Math.min(b0, v), Math.max(b1, v)];
          }
        });
        return [a0, a1, b0, b1];
      };
      // (le sens qui l'ouvre vers la pièce : le vantail avance vers le bas de l'écran)
      const sens = cadre(0.6)[3] >= cadre(-0.6)[3] ? 1 : -1;
      const MAX = 1.45;
      let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (let k = 0; k < nPorte; k++) {
        const c = cadre((sens * MAX * k) / (nPorte - 1));
        [a0, a1, b0, b1] = [Math.min(a0, c[0]), Math.max(a1, c[1]), Math.min(b0, c[2]), Math.max(b1, c[3])];
      }
      const rect = [Math.floor(a0) - 1 - u0, Math.floor(b0) - 1 - v0, Math.ceil(a1) + 1 - u0, Math.ceil(b1) + 1 - v0].map((v, i) => Math.max(0, Math.min(i % 2 ? IH : IW, v)));
      porteImages = { cadre: rect, n: nPorte };
      for (let k = 0; k < nPorte; k++) {
        vantail.rotation.y = angle0 + (sens * MAX * k) / (nPorte - 1);
        porte.updateMatrixWorld(true);
        rendre(scene, cam);
        const c = document.createElement('canvas');
        c.width = rect[2] - rect[0];
        c.height = rect[3] - rect[1];
        c.getContext('2d').drawImage(R.domElement, rect[0], rect[1], c.width, c.height, 0, 0, c.width, c.height);
        images[`porte-${k}.png`] = c.toDataURL('image/png');
      }
      vantail.rotation.y = angle0;
      porte.updateMatrixWorld(true);
    }

    // La silhouette de chaque meuble dont on se sert, telle qu'on la voit (porte fermée ; ce qui passe devant
    // la cache), pour le cerner en jeu (rendu/piece.js) : lui en blanc, tout le reste en noir, recadré sur lui
    // (masque-<nom>.png ; meubles[nom].masque : [x, y, l, h] dans piece.png)
    const GROUPES = { porte: ['porte'], hifi: ['meuble hi-fi'], vestiaire: ['rack à vêtements'], bureau: ['bureau bas'] };
    const avantM = new Map(meshes.map((o) => [o, o.material]));
    const cacheesM = [];
    scene.traverse((o) => {
      if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && o.visible && !avantM.has(o)) {
        o.visible = false;
        cacheesM.push(o);
      }
    });
    const unis = new Map();
    const uni = (c, side) => {
      const k = `${c}|${side}`;
      if (!unis.has(k)) unis.set(k, new THREE.MeshBasicMaterial({ color: c, side, toneMapped: false, fog: false }));
      return unis.get(k);
    };
    const rtM = new THREE.WebGLRenderTarget(IW, IH);
    const d = new Uint8Array(IW * IH * 4);
    for (const [cle, noms] of Object.entries(GROUPES)) {
      if (!meubles[cle]) continue;
      const cibles = new Set();
      for (const nom of noms) trouver(nom)?.traverse((o) => o.isMesh && cibles.add(o));
      for (const o of meshes) {
        const c = cibles.has(o) ? 0xffffff : 0x000000;
        const m = avantM.get(o);
        o.material = Array.isArray(m) ? m.map((x) => uni(c, x.side)) : uni(c, m.side);
      }
      R.setRenderTarget(rtM);
      R.setClearColor(0x000000, 0);
      R.clear();
      rendre(scene, cam); // (le rendu d'origine : R.render de l'aperçu prend sa propre caméra)
      R.setRenderTarget(null);
      R.readRenderTargetPixels(rtM, 0, 0, IW, IH, d);
      // (x, y de l'image ; les lignes du GPU vont de bas en haut)
      const blanc = (x, y) => {
        const i = ((IH - 1 - y) * IW + x) * 4;
        return d[i + 3] > 128 && d[i] > 128 && d[i + 1] > 128 && d[i + 2] > 128;
      };
      let [x0, y0, x1, y1] = [IW, IH, -1, -1];
      for (let y = 0; y < IH; y++)
        for (let x = 0; x < IW; x++)
          if (blanc(x, y)) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      if (x1 < 0) continue;
      const l = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      const c = document.createElement('canvas');
      c.width = l;
      c.height = h;
      const g = c.getContext('2d');
      const out = g.createImageData(l, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < l; x++) if (blanc(x + x0, y + y0)) out.data.fill(255, (y * l + x) * 4, (y * l + x) * 4 + 4);
      g.putImageData(out, 0, 0);
      images[`masque-${cle}.png`] = c.toDataURL('image/png');
      meubles[cle].masque = [x0, y0, l, h];
    }
    for (const [o, m] of avantM) o.material = m;
    for (const o of cacheesM) o.visible = true;
    rtM.dispose();

    fin({
      images,
      donnees: {
        source: '~/ma-chambre-3d (chambre de rêve), scripts/cuire-planque.mjs',
        pxm: PXM,
        salle: [W, H],
        image: [u0, v0, IW, IH], // (où se pose piece.png dans la salle : son coin en haut à gauche, sa taille)
        retires,
        meubles,
        porte: porteImages,
      },
    });
  } catch (e) {
    fin({ erreur: String(e && e.stack ? e.stack : e) });
  }
}
