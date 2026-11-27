// Golden Hour Ring Run: the entrypoint (Node 22, standard library only).
//
// The game is plain static files under game/ (game/index.html plus its ES
// modules, no library, no network request) and the screenshots are real
// renders of it under screenshots/. This program hands both in: it copies
// them beside this file into /output and writes /output/dossier.json, the
// summary the judge reads, using the kit's vendored make.fun library.
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');

// Refuse to hand in a game that is not there, or screenshots that are not,
// instead of writing an empty dossier the gate would reject.
if (!existsSync(join(gameDir, 'index.html'))) {
  throw new Error('main.ts: game/index.html is missing');
}
if (!existsSync(shotsDir) || readdirSync(shotsDir).filter((name) => !name.startsWith('.')).length < 3) {
  throw new Error('main.ts: screenshots/ needs at least 3 images');
}

// The gate takes plain files and directories only, so refuse a game that
// hides a symlink: it would pass locally and fail the sealed scorer.
function findSymlink(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isSymbolicLink()) return path;
    if (entry.isDirectory()) {
      const found = findSymlink(path);
      if (found) return found;
    }
  }
  return null;
}
const symlink = findSymlink(gameDir);
if (symlink) {
  throw new Error(`main.ts: game/ holds a symlink, which the gate refuses: ${symlink}`);
}

mkdirSync(outDir, { recursive: true });
cpSync(gameDir, join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

// The gate's own caps, from the competition's rules: at most 4 screenshots of
// 256 KiB each, game/ at most 993 entries and 48 MiB, paths at most 1000 bytes.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const dossier = buildDossier(outDir, caps);
const dossierPath = join(outDir, 'dossier.json');
writeFileSync(dossierPath, dossier);

// Read the dossier back and check it names the game and every screenshot:
// a dossier that silently dropped a file would fail the gate's dossier_matches.
const dossierText = readFileSync(dossierPath, 'utf8');
if (!dossierText.includes('game/index.html')) {
  throw new Error('main.ts: dossier.json does not list game/index.html');
}
for (const name of readdirSync(join(outDir, 'screenshots')).filter((entry) => !entry.startsWith('.'))) {
  if (!dossierText.includes(name)) {
    throw new Error(`main.ts: dossier.json does not list screenshots/${name}`);
  }
}

// A short report on stdout, so a local run shows what was handed in.
function countFiles(dir) {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    total += entry.isDirectory() ? countFiles(path) : 1;
  }
  return total;
}
const gameFiles = countFiles(join(outDir, 'game'));
const shotFiles = readdirSync(join(outDir, 'screenshots'))
  .filter((name) => !name.startsWith('.'))
  .map((name) => `${name} (${Math.round(statSync(join(outDir, 'screenshots', name)).size / 1024)} KiB)`);
console.log(`game/: ${gameFiles} files`);
console.log(`screenshots/: ${shotFiles.join(', ')}`);
console.log(`dossier.json: ${Math.round(dossier.length / 1024)} KiB`);
