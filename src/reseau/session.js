// La partie en ligne (PeerJS : WebRTC de navigateur à navigateur, mis en
// relation par le serveur public de PeerJS ; rien à héberger soi-même).
//
// L'hôte ouvre une partie sous un code de 4 lettres ; les autres (3 au plus)
// la rejoignent avec ce code. L'hôte fait tourner la partie et envoie l'état
// du monde (reseau/etat.js) ; les autres lui envoient leurs commandes et
// leurs actions. Tous les messages sont des chaînes JSON, sur un canal fiable.

import { Peer } from 'peerjs';

const PREFIXE = 'roguelike-salles-';
const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // (ni I ni O : pas de confusion avec 1 et 0)
const OPTIONS = { reliable: true, serialization: 'raw' };
const SEUIL = 6000; // octets encore à partir vers un invité : au-delà, on attend

// L'état du monde part compressé (deflate : ~5 fois moins lourd, pour les
// connexions par internet). Compresser et décompresser se font en tâche de
// fond : une file garde l'ordre des envois et des arrivées.
async function compresser(texte) {
  const flux = new Blob([texte]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Response(flux).arrayBuffer();
}
async function decompresser(donnees) {
  const flux = new Blob([donnees]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(flux).text();
}

export const codeAuHasard = () => Array.from({ length: 4 }, () => LETTRES[Math.floor(Math.random() * LETTRES.length)]).join('');

// rappels : { pret(code), arrivee(id), depart(id), message(id, objet), erreur(texte) }
// max : nombre de joueurs en tout (l'hôte compris)
export function heberger(code, max, rappels) {
  const peer = new Peer(PREFIXE + code);
  const liens = new Map(); // id du joueur → connexion
  let suivant = 1;
  let file = Promise.resolve();
  let envoye = 0;
  const enVol = new Map(); // id → états en train d'être compressés pour lui
  peer.on('open', () => rappels.pret(code));
  peer.on('error', (e) => rappels.erreur(e.type === 'unavailable-id' ? 'CODE DEJA PRIS' : 'RESEAU : ' + (e.type ?? e.message)));
  peer.on('connection', (conn) => {
    conn.on('open', () => {
      if (liens.size + 1 >= max) {
        conn.send(JSON.stringify({ refus: 'PARTIE PLEINE' }));
        setTimeout(() => conn.close(), 500);
        return;
      }
      const id = suivant++;
      liens.set(id, conn);
      // Bienvenue (son numéro) : redite chaque seconde tant qu'on n'a pas de
      // ses nouvelles, et à chaque « salut » de sa part (sans elle, il ne
      // peut pas jouer)
      const bienvenue = () => conn.open && conn.send(JSON.stringify({ bienvenue: true, id }));
      let entendu = false;
      bienvenue();
      const relance = setInterval(() => {
        if (entendu || !liens.has(id)) clearInterval(relance);
        else bienvenue();
      }, 1000);
      console.info(`[reseau] J${id + 1} connecté`);
      rappels.arrivee(id);
      conn.on('data', (d) => {
        if (typeof d !== 'string') return;
        try {
          const o = JSON.parse(d);
          if (o.salut) {
            bienvenue();
            return;
          }
          entendu = true;
          rappels.message(id, o);
        } catch {
          /* message illisible : ignoré */
        }
      });
      conn.on('close', () => {
        clearInterval(relance);
        liens.delete(id);
        console.info(`[reseau] J${id + 1} parti`);
        rappels.depart(id);
      });
    });
  });
  return {
    hote: true,
    code,
    joueurs: () => liens.size + 1,
    ids: () => [...liens.keys()],
    // Le joueur `id` peut-il recevoir un nouvel état ? Non tant que le
    // précédent n'est pas parti : sur une connexion lente, les états
    // s'empileraient et il verrait la partie de plus en plus en retard
    // (au ralenti). On saute alors cet état ; il aura le suivant.
    peutEnvoyer(id) {
      const conn = liens.get(id);
      return !!conn && conn.open && !enVol.get(id) && !(conn.bufferSize > 0) && (conn.dataChannel?.bufferedAmount ?? 0) < SEUIL;
    },
    // texte : l'état du monde (JSON), compressé, au joueur `id`
    envoyer(texte, id) {
      enVol.set(id, (enVol.get(id) ?? 0) + 1);
      file = file
        .then(() => compresser(texte))
        .then((octets) => {
          envoye = octets.byteLength;
          const conn = liens.get(id);
          if (conn?.open) conn.send(octets);
        })
        .catch(() => {})
        .finally(() => enVol.set(id, enVol.get(id) - 1));
    },
    taille: () => envoye, // (octets du dernier état envoyé)
    fermer() {
      peer.destroy();
    },
  };
}

// rappels : { bienvenue(id), etat(texte), refus(texte), perdu(), erreur(texte) }
export function rejoindre(code, rappels) {
  const peer = new Peer();
  let conn = null;
  peer.on('error', (e) => rappels.erreur(e.type === 'peer-unavailable' ? 'PARTIE ' + code + ' INTROUVABLE' : 'RESEAU : ' + (e.type ?? e.message)));
  peer.on('open', () => {
    conn = peer.connect(PREFIXE + code, OPTIONS);
    // (l'hôte répond par sa bienvenue)
    conn.on('open', () => {
      console.info('[reseau] connecté à la partie', code);
      conn.send(JSON.stringify({ salut: true }));
    });
    let file = Promise.resolve();
    conn.on('data', (d) => {
      if (typeof d === 'string') {
        if (d.startsWith('{"bienvenue"')) rappels.bienvenue(JSON.parse(d).id);
        else if (d.startsWith('{"refus"')) rappels.refus(JSON.parse(d).refus);
        return;
      }
      file = file
        .then(() => decompresser(d))
        .then((texte) => rappels.etat(texte))
        .catch((e) => console.error(e));
    });
    conn.on('close', () => rappels.perdu());
  });
  return {
    hote: false,
    code,
    envoyer(objet) {
      if (conn?.open) conn.send(JSON.stringify(objet));
    },
    fermer() {
      peer.destroy();
    },
  };
}
