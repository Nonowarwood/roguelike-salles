import { defineConfig, searchForWorkspaceRoot } from 'vite';
import { fileURLToPath } from 'node:url';
import { readdirSync, lstatSync, realpathSync } from 'node:fs';

// Version en ligne (PAGES=1) : sans les musiques du jukebox (musique/), sauf
// MUSIQUE_EN_LIGNE=1 (des musiques libres de droits)
const sansMusique = process.env.PAGES && !process.env.MUSIQUE_EN_LIGNE;

// Les liens de musique/ vers des dossiers de musiques ailleurs (musique/mp3 →
// ~/Desktop/MP3) : le serveur de dev a le droit d'y lire
const dossierMusique = fileURLToPath(new URL('./musique/', import.meta.url));
let liens = [];
try {
  liens = readdirSync(dossierMusique)
    .map((n) => dossierMusique + n)
    .filter((c) => lstatSync(c).isSymbolicLink())
    .map((c) => realpathSync(c));
} catch {
  /* pas de dossier musique/ */
}

export default defineConfig({
  base: process.env.PAGES ? '/roguelike-salles/' : '/',
  resolve: { alias: sansMusique ? [{ find: /^\.\/pistes\.js$/, replacement: fileURLToPath(new URL('./src/pistes-vides.js', import.meta.url)) }] : [] },
  server: { host: '127.0.0.1', port: 5180, strictPort: true, fs: { allow: [searchForWorkspaceRoot(process.cwd()), ...liens] } },
  preview: { host: '127.0.0.1', port: 5181, strictPort: true },
});
