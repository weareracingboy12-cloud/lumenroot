# Lumenroot

**A first-person voxel garden where nothing is placed — everything grows.**

[![make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/weareracingboy12-cloud/lumenroot/rank.svg)](https://make.fun/bounty/make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/weareracingboy12-cloud/lumenroot/reward.svg)](https://make.fun/bounty/make-minecraft-01)

Lumenroot is a small floating island of loam and shalestone hung over a starry deep, with a second,
far isle across a gap no jump can cross. There is no block-placing here: you carry four kinds of
seed, you plant them against a block, and each one **grows** a stalk away from the face it was
planted on. A floor grows a tower, a wall grows a bridge, and a ceiling grows a hanging vine. Two of
the five blooms wait on the far isle, so the way to win is to grow a crystal bridge over the deep.
Wake all five without falling off the island.

## Play

Open `game/index.html` in desktop Chrome (any static server works), or serve the repository:

```
node serve.ts
# http://localhost:8080
```

The game is static files with no build step and no network requests. Its only library is the
browser's own WebGL2.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Walk |
| `Shift` | Sprint |
| `Space` | Jump |
| Hold left mouse | Break the aimed block (crystals give sap back) |
| Right mouse | Plant the selected seed on the aimed face |
| `1` `2` `3` `4` | Loam (1 sap) · Crystal (2 sap) · Lumen (3 sap) · Lantern (3 sap) |
| Mouse wheel | Cycle seeds |
| `Enter` / click | Start a run |
| `R` | Restart after a win or a fall |

## The loop

- **Sap** is the one resource. Every block a seed grows costs it, and it refills slowly; breaking
  dewcrystal gives it back.
- **Seeds grow.** A crystal stalk reaches 16 blocks, so the way across the unjumpable gap to the
  far isle is to plant on the east rim and let the bridge build itself. A lantern seed grows its
  own short post of light for the trip after dusk.
- **Blooms wake** when a grown block lands within reach of one. Two sit on the far isle; all five
  wake the garden, fill the air with petals and show the Garden Complete screen.
- **Cut a stalk at its base** and everything above it falls, so the garden can be reshaped (and
  occasionally collapses under you).
- **Win** by waking all five blooms; **lose** by falling past the island's edge, or by spending your
  last sap in a place you cannot grow out of. Best time is kept in local storage.

## The repository

```
game/            the playable game: index.html and its ES modules
  src/           world, mesher, renderer, player, growth, blocks, hud, audio, shots
screenshots/     four real renders of the game, the title first and the win last
shots.json       the staged scenes tools/shoot.mjs photographs
serve.ts         a development static server for game/
main.ts          the hand-in program: copies game/ and screenshots/ and writes dossier.json
vendor/          the kit's makefun-game.ts, unchanged
tools/           development scripts: a browser playtest and the screenshot taker
```

`main.ts` is standard-library-only Node 22. It copies `game/` and `screenshots/` to the output
directory and writes `dossier.json` with the kit's `buildDossier`, exactly as the scorer rebuilds it:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Development checks

With `node serve.ts` running:

```
node tools/playtest.mjs   # drives the real game in headless Chromium: walk, jump, dig, grow, fall, win
node tools/shoot.mjs      # retakes screenshots/ from the staged scenes
```

Both need Playwright's Chromium and are not part of the entry.

## License

MIT — see [LICENSE](LICENSE).
