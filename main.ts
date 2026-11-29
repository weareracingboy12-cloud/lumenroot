// Lumenroot's hand-in program (Node 22, standard library only).
//
// The entry is this repository's game/: plain static files a desktop browser loads offline, with
// game/index.html as the page. This program copies game/ and screenshots/ beside it into the output
// directory and writes dossier.json there, the summary the judge reads, with the kit's own
// buildDossier from vendor/makefun-game.ts (unchanged). The scorer rebuilds the dossier from the
// copied files with the same library and requires the two to be byte-identical, so nothing here
// rewrites, minifies or filters what it copies.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// In the grader, MAKEFUN_OUTPUT_DIR is unset and the output directory is /output.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repo = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** What the scorer's gate.json allows: only text_max_bytes shapes the bytes, the rest only refuse. */
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
} as const;

const ENTRY_DIRS = ['game', 'screenshots'] as const;

/** Copy one entry directory in whole, replacing any copy an earlier run left in the output. */
function copyEntryDir(name: (typeof ENTRY_DIRS)[number]): void {
  const from = join(repo, name);
  if (!existsSync(from)) throw new Error(`main.ts: ${name}/ is missing from the repository`);
  const to = join(output, name);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}

mkdirSync(output, { recursive: true });
for (const name of ENTRY_DIRS) copyEntryDir(name);

// The dossier holds the game's sources, every screenshot and the Game block's totals. It throws on
// a tree the scorer would refuse (no index.html, a symlink, a screenshot over its cap, a game too
// large), which is the right way to fail here: better no dossier than one the gate rejects.
const dossier = buildDossier(output, CAPS);
writeFileSync(join(output, 'dossier.json'), dossier);

console.log(`Lumenroot handed in: ${join(output, 'game')}, ${join(output, 'screenshots')}`);
console.log(`dossier.json written: ${dossier.length} bytes`);
