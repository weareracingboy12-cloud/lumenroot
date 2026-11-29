// Turns voxels into triangles: one quad per exposed face, with baked face brightness, corner
// ambient occlusion and a little per-block tint, so the garden reads as solid without a single
// texture file.

import { AIR, FACE_SHADE, blockOf, isSolid } from './blocks.js';

/** The six faces of a block: plane offset, two in-plane axes and the brightness of that side. */
const FACES = [
  { n: [1, 0, 0], base: [1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], shade: FACE_SHADE.east },
  { n: [-1, 0, 0], base: [0, 0, 0], u: [0, 0, 1], v: [0, 1, 0], shade: FACE_SHADE.west },
  { n: [0, 1, 0], base: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0], shade: FACE_SHADE.top },
  { n: [0, -1, 0], base: [0, 0, 0], u: [0, 0, 1], v: [1, 0, 0], shade: FACE_SHADE.bottom },
  { n: [0, 0, 1], base: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], shade: FACE_SHADE.north },
  { n: [0, 0, -1], base: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], shade: FACE_SHADE.south },
];

const AO_STEPS = [0.55, 0.72, 0.88, 1.0];
const SUN = [0.48, 0.4, -0.79];
const EXPOSURE = 1.32;

function tint(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return 0.94 + ((h ^ (h >>> 16)) >>> 0) / 4294967296 * 0.12;
}

/** Soft sunlight from the fixed sun direction, baked per face. */
function sunFor(n) {
  const dot = n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2];
  return 0.86 + Math.max(dot, 0) * 0.2;
}

/**
 * Build one chunk's mesh. Returns a Float32Array of [x, y, z, r, g, b] vertices, or null when the
 * chunk holds nothing visible.
 */
export function buildChunkMesh(world, cx, cy, cz) {
  const size = world.chunkSize;
  const x0 = cx * size;
  const y0 = cy * size;
  const z0 = cz * size;
  const verts = [];
  const solid = (x, y, z) => (isSolid(world.get(x, y, z)) ? 1 : 0);

  for (let y = y0; y < y0 + size; y += 1) {
    for (let z = z0; z < z0 + size; z += 1) {
      for (let x = x0; x < x0 + size; x += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const block = blockOf(id);
        const wobble = tint(x, y, z);
        for (const face of FACES) {
          const n = face.n;
          if (isSolid(world.get(x + n[0], y + n[1], z + n[2]))) continue;
          const top = face.base[1] === 1;
          const bottom = n[1] === -1;
          const base = top ? block.top : bottom ? block.bottom : block.side;
          const glow = block.glow ?? 0;
          const light = face.shade * sunFor(n) * wobble;
          const corners = [];
          for (let ci = 0; ci < 4; ci += 1) {
            const cu = ci === 1 || ci === 2 ? 1 : 0;
            const cv = ci >= 2 ? 1 : 0;
            const offU = face.u.map((a) => a * (cu ? 1 : -1));
            const offV = face.v.map((a) => a * (cv ? 1 : -1));
            const nx = x + n[0];
            const ny = y + n[1];
            const nz = z + n[2];
            const s1 = solid(nx + offU[0], ny + offU[1], nz + offU[2]);
            const s2 = solid(nx + offV[0], ny + offV[1], nz + offV[2]);
            const both = solid(nx + offU[0] + offV[0], ny + offU[1] + offV[1], nz + offU[2] + offV[2]);
            const ao = s1 && s2 ? 0 : 3 - (s1 + s2 + both);
            corners.push({
              x: x + face.base[0] + face.u[0] * cu + face.v[0] * cv,
              y: y + face.base[1] + face.u[1] * cu + face.v[1] * cv,
              z: z + face.base[2] + face.u[2] * cu + face.v[2] * cv,
              ao,
            });
          }
          const order = corners[0].ao + corners[2].ao > corners[1].ao + corners[3].ao ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0];
          for (const ci of order) {
            const c = corners[ci];
            const ao = AO_STEPS[c.ao];
            const r = Math.min(1, (base[0] / 255) * light * ao * EXPOSURE + glow * 0.22);
            const g = Math.min(1, (base[1] / 255) * light * ao * EXPOSURE + glow * 0.24);
            const b = Math.min(1, (base[2] / 255) * light * ao * EXPOSURE + glow * 0.2);
            verts.push(c.x, c.y, c.z, r, g, b);
          }
        }
      }
    }
  }
  return verts.length > 0 ? new Float32Array(verts) : null;
}
