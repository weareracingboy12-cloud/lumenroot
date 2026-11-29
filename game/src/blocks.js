// The garden's materials. Each block knows its own colours per face, how long a hand takes to
// break it and what it gives back, and nothing else in the game hard-codes a colour.

export const AIR = 0;
export const LOAM = 1;
export const STONE = 2;
export const DEEPSTONE = 3;
export const CRYSTAL = 4;
export const LUMEN = 5;

/** Side faces are dimmer than the top; `shade` bakes that into the vertex colour. */
export const FACE_SHADE = {
  top: 1.0,
  bottom: 0.52,
  east: 0.74,
  west: 0.66,
  north: 0.8,
  south: 0.6,
};

export const BLOCKS = [
  { id: AIR, key: 'air', name: 'air', solid: false },
  {
    id: LOAM,
    key: 'loam',
    name: 'loam',
    solid: true,
    hardness: 0.42,
    sap: 0,
    glow: 0,
    top: [140, 170, 98],
    side: [112, 132, 74],
    bottom: [90, 106, 62],
  },
  {
    id: STONE,
    key: 'stone',
    name: 'shalestone',
    solid: true,
    hardness: 0.95,
    sap: 0,
    glow: 0,
    top: [152, 160, 178],
    side: [130, 138, 158],
    bottom: [108, 116, 136],
  },
  {
    id: DEEPSTONE,
    key: 'deepstone',
    name: 'deepstone',
    solid: true,
    hardness: 1.3,
    sap: 0,
    glow: 0,
    top: [96, 104, 130],
    side: [80, 88, 112],
    bottom: [64, 72, 94],
  },
  {
    id: CRYSTAL,
    key: 'crystal',
    name: 'dewcrystal',
    solid: true,
    hardness: 0.7,
    sap: 4,
    glow: 0.5,
    top: [158, 248, 230],
    side: [104, 226, 211],
    bottom: [84, 200, 192],
  },
  {
    id: LUMEN,
    key: 'lumen',
    name: 'lumen bud',
    solid: true,
    hardness: 0.55,
    // A lumen bud returns the three sap a lumen seed costs, so a misplant is not a dead end.
    sap: 3,
    glow: 1,
    top: [255, 231, 158],
    side: [250, 209, 116],
    bottom: [240, 190, 96],
  },
];

/** A block record by id, with a harmless air record for anything out of range. */
export function blockOf(id) {
  return BLOCKS[id] ?? BLOCKS[AIR];
}

export function isSolid(id) {
  return id !== AIR && blockOf(id).solid;
}

export function sapOf(id) {
  return blockOf(id).sap ?? 0;
}

export function hardnessOf(id) {
  return blockOf(id).hardness ?? 0;
}

export function glowOf(id) {
  return blockOf(id).glow ?? 0;
}
