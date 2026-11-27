// The coastline world: a height function, the terrain mesh the renderer draws, and
// the placed scenery (town, trees, lighthouse, runway) that makes the coast readable.
// Everything derives from the seed, so the same seed always builds the same island.

import { LIGHTHOUSE, PALETTE, RUNWAY, TOWN } from './config.js';
import { createRandom, fbm, valueNoise } from './random.js';

export const SEED = 20261126;

// The coast wanders east and west as it runs north, so the sea is never a straight edge.
export function coastX(z) {
  return 620 + 340 * Math.sin(z * 0.0006) + 150 * Math.sin(z * 0.0013 + 2.0);
}

function distToRunway(x, z) {
  const cx = Math.max(RUNWAY.x - RUNWAY.width / 2 - 60, Math.min(RUNWAY.x + RUNWAY.width / 2 + 60, x));
  const cz = Math.max(RUNWAY.z0 - 80, Math.min(RUNWAY.z1 + 80, z));
  return Math.hypot(x - cx, z - cz);
}

function distToTown(x, z) {
  return Math.hypot(x - TOWN.x, z - TOWN.z);
}

// Ground height in metres: 0 is the sea. Beaches fringe the coast, fields roll inland,
// hills rise further east and mountains cap the far edge. The runway field and the town
// are flattened so buildings and the strip sit level.
export function heightAt(x, z) {
  const inland = x - coastX(z);
  let h;
  if (inland < -60) {
    h = 0;
  } else if (inland < 30) {
    const t = (inland + 60) / 90;
    h = t * t * 5;
  } else if (inland < 900) {
    h = 6 + fbm(x * 0.004, z * 0.004, SEED) * 22 + fbm(x * 0.02, z * 0.02, SEED + 9) * 4;
  } else if (inland < 2000) {
    const t = (inland - 900) / 1100;
    h = 28 + t * 95 + fbm(x * 0.003, z * 0.003, SEED + 3) * 45;
  } else {
    const t = Math.min(1, (inland - 2000) / 900);
    h = 120 + t * 165 + fbm(x * 0.002, z * 0.002, SEED + 7) * 60;
  }
  // Flatten the runway field, then the town, with a smooth blend at each edge.
  const rd = distToRunway(x, z);
  if (rd < 420) {
    const t = Math.max(0, Math.min(1, (rd - 180) / 240));
    h = RUNWAY.ground + (h - RUNWAY.ground) * t * t * (3 - 2 * t);
  }
  const td = distToTown(x, z);
  if (td < TOWN.radius + 120) {
    const t = Math.max(0, Math.min(1, (td - TOWN.radius) / 120));
    h = TOWN.ground + (h - TOWN.ground) * t * t * (3 - 2 * t);
  }
  return h;
}

function isSea(x, z) {
  return x - coastX(z) < -60;
}

// One terrain cell's colour: sea, sand, patchwork fields, forest, rock or snow by height
// and by a seeded patch hash, so neighbouring fields read as different crops.
function cellColour(cx, cz, h) {
  if (isSea(cx, cz)) {
    const v = valueNoise(cx * 0.05, cz * 0.05, SEED + 11);
    return v > 0.72 ? PALETTE.seaLight : PALETTE.sea;
  }
  if (h < 7) return PALETTE.sand;
  if (h > 205) return PALETTE.snow;
  if (h > 105) return PALETTE.rock;
  const patch = valueNoise(cx * 0.011 + 40, cz * 0.011 + 9, SEED + 13);
  if (patch > 0.86) return PALETTE.forest;
  if (Math.abs(cx - TOWN.x) < TOWN.radius && Math.abs(cz - TOWN.z) < TOWN.radius) return PALETTE.townGround;
  const field = Math.floor(valueNoise(cx * 0.02 + 3, cz * 0.02 + 17, SEED + 17) * PALETTE.field.length);
  return PALETTE.field[field];
}

// The mesh covers the whole course. Cells are 150 m; the renderer culls by distance,
// so a frame only ever fills the few hundred cells near the camera.
export function buildTerrainMesh() {
  const cells = [];
  const x0 = -1100;
  const x1 = 3600;
  const z0 = -2300;
  const z1 = 1500;
  const step = 120;
  for (let z = z0; z < z1; z += step) {
    for (let x = x0; x < x1; x += step) {
      const cx = x + step / 2;
      const cz = z + step / 2;
      const h = heightAt(cx, cz);
      cells.push({
        x, z, step,
        h00: heightAt(x, z),
        h10: heightAt(x + step, z),
        h01: heightAt(x, z + step),
        h11: heightAt(x + step, z + step),
        colour: cellColour(cx, cz, h),
        cx, cy: h, cz,
      });
    }
  }
  return cells;
}

// The town: a cluster of small houses with pitched roofs around the town centre,
// each placed on the flattened town ground and clear of the runway.
export function buildTown() {
  const rng = createRandom(SEED + 21);
  const houses = [];
  for (let i = 0; i < 42; i += 1) {
    const angle = rng.next() * Math.PI * 2;
    const radius = 40 + rng.next() * (TOWN.radius - 60);
    const x = TOWN.x + Math.cos(angle) * radius;
    const z = TOWN.z + Math.sin(angle) * radius * 0.8;
    if (Math.abs(x - RUNWAY.x) < 120 && z > RUNWAY.z0 - 120 && z < RUNWAY.z1 + 120) continue;
    const w = 14 + rng.next() * 14;
    const d = 12 + rng.next() * 12;
    const h = 8 + rng.next() * 7;
    houses.push({
      x, z, w, d, h,
      ground: heightAt(x, z),
      wall: rng.pick(PALETTE.wall),
      roof: rng.pick(PALETTE.roof),
      rot: rng.next() * Math.PI,
    });
  }
  return houses;
}

// Pine trees dotted over the fields and hills, clear of the runway and the town centre.
export function buildTrees() {
  const rng = createRandom(SEED + 33);
  const trees = [];
  for (let i = 0; i < 170; i += 1) {
    const x = -400 + rng.next() * 3400;
    const z = -2100 + rng.next() * 3300;
    if (isSea(x, z)) continue;
    const h = heightAt(x, z);
    if (h < 8 || h > 130) continue;
    if (distToRunway(x, z) < 120) continue;
    if (distToTown(x, z) < TOWN.radius - 20) continue;
    trees.push({ x, z, ground: h, size: 7 + rng.next() * 9 });
  }
  return trees;
}

// The lighthouse stands on the beach where the course turns inland: a white tower
// with red bands, tall enough to spot from the first rings.
export function buildLighthouse() {
  const x = coastX(LIGHTHOUSE.z) - 24;
  return { x, z: LIGHTHOUSE.z, ground: heightAt(x, LIGHTHOUSE.z), height: 46, radius: 7 };
}
