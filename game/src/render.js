// The 3D scene: a small software renderer on a 2D canvas. It projects the
// terrain mesh, the sea, the town, the runway, the glowing rings and the
// aeroplane with a painter's sort, warms everything with a low western sun and
// fades the distance into golden haze. No library, no WebGL, no network.

import { PALETTE, RING_RADIUS, RINGS, RUNWAY, SKY, SUN, VIEW } from './config.js';
import { aircraftPolygons, flightBasis } from './flight.js';
import { buildLighthouse, buildTerrainMesh, buildTown, buildTrees, coastX, heightAt } from './terrain.js';
import { createRandom } from './random.js';

const NEAR = 0.6;
const FOV = 62 * (Math.PI / 180);

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function shadeColour(hex, light, haze) {
  const [r, g, b] = hexRgb(hex);
  const hr = 247;
  const hg = 201;
  const hb = 141;
  const f = Math.max(0, Math.min(1, haze));
  const rr = Math.round((r * light + hr * f) / (1 + f));
  const gg = Math.round((g * light + hg * f) / (1 + f));
  const bb = Math.round((b * light + hb * f) / (1 + f));
  return `rgb(${rr},${gg},${bb})`;
}

function normalize(v) {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const terrain = buildTerrainMesh();
  const town = buildTown();
  const trees = buildTrees();
  const lighthouse = buildLighthouse();
  const clouds = buildClouds();
  const glitter = buildGlitter();
  const sunDir = normalize(SUN);

  let width = VIEW.width;
  let height = VIEW.height;
  let focal = (height / 2) / Math.tan(FOV / 2);
  let camPos = { x: 0, y: 150, z: 700 };
  let camRoll = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = Math.max(320, Math.round(rect.width * dpr));
    height = Math.max(240, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    focal = (height / 2) / Math.tan(FOV / 2);
  }

  function buildClouds() {
    const rng = createRandom(777);
    const list = [];
    for (let i = 0; i < 14; i += 1) {
      list.push({
        x: -1400 + rng.next() * 5200,
        y: 320 + rng.next() * 260,
        z: -2600 + rng.next() * 4600,
        scale: 90 + rng.next() * 190,
        drift: 1.5 + rng.next() * 2.5,
      });
    }
    return list;
  }

  // Sun glitter: fixed sparkle points on the open sea that shimmer as the
  // light catches them, so the water reads as water and not flat paint.
  function buildGlitter() {
    const rng = createRandom(4242);
    const points = [];
    for (let i = 0; i < 110; i += 1) {
      const x = -1400 + rng.next() * 3800;
      const z = -2200 + rng.next() * 3600;
      if (x > coastX(z) - 90) continue;
      points.push({ x, z, phase: rng.next() * Math.PI * 2, size: 4 + rng.next() * 9 });
    }
    return points;
  }

  function drawGlitter(cam, now) {
    for (let i = 0; i < glitter.length; i += 1) {
      const g = glitter[i];
      const dx = g.x - cam.pos.x;
      const dz = g.z - cam.pos.z;
      if (dx * dx + dz * dz > 1800 * 1800) continue;
      const p = project({ x: g.x, y: 0.6, z: g.z }, cam);
      if (p.behind || p.d < 40) continue;
      const twinkle = 0.5 + 0.5 * Math.sin(now * 2.2 + g.phase);
      ctx.fillStyle = `rgba(255, 222, 150, ${0.05 + 0.22 * twinkle})`;
      const rx = (focal * g.size) / p.d;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, Math.max(1, rx), Math.max(0.6, rx * 0.18), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function updateCamera(plane, dt) {
    const basis = flightBasis(plane.heading, plane.pitch, plane.roll);
    const tx = plane.x - basis.forward.x * 17 + basis.up.x * 5;
    const ty = plane.y - basis.forward.y * 17 + basis.up.y * 5;
    const tz = plane.z - basis.forward.z * 17 + basis.up.z * 5;
    const k = 1 - Math.exp(-dt * 3.5);
    camPos.x += (tx - camPos.x) * k;
    camPos.y += (ty - camPos.y) * k;
    camPos.z += (tz - camPos.z) * k;
    const targetRoll = plane.roll * 0.45;
    camRoll += (targetRoll - camRoll) * (1 - Math.exp(-dt * 4));
    const look = {
      x: plane.x + basis.forward.x * 36,
      y: plane.y + basis.forward.y * 36 + 1,
      z: plane.z + basis.forward.z * 36,
    };
    const f = normalize({ x: look.x - camPos.x, y: look.y - camPos.y, z: look.z - camPos.z });
    // Right = forward x world-up, then rolled around forward.
    const r = normalize({ x: -f.z, y: 0, z: f.x });
    const u0 = {
      x: r.y * f.z - r.z * f.y,
      y: r.z * f.x - r.x * f.z,
      z: r.x * f.y - r.y * f.x,
    };
    const cr = Math.cos(camRoll);
    const sr = Math.sin(camRoll);
    const right = {
      x: r.x * cr + u0.x * sr,
      y: r.y * cr + u0.y * sr,
      z: r.z * cr + u0.z * sr,
    };
    const up = {
      x: u0.x * cr - r.x * sr,
      y: u0.y * cr - r.y * sr,
      z: u0.z * cr - r.z * sr,
    };
    return { pos: camPos, f, r: right, u: up };
  }

  function project(p, cam) {
    const dx = p.x - cam.pos.x;
    const dy = p.y - cam.pos.y;
    const dz = p.z - cam.pos.z;
    const zc = dx * cam.f.x + dy * cam.f.y + dz * cam.f.z;
    const xc = dx * cam.r.x + dy * cam.r.y + dz * cam.r.z;
    const yc = dx * cam.u.x + dy * cam.u.y + dz * cam.u.z;
    const clamped = Math.max(zc, NEAR);
    return {
      x: width / 2 + (focal * xc) / clamped,
      y: height / 2 - (focal * yc) / clamped,
      d: zc,
      behind: zc < NEAR,
    };
  }

  function drawSky(cam, now) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, SKY.top);
    grad.addColorStop(0.55, SKY.mid);
    grad.addColorStop(0.78, SKY.horizon);
    grad.addColorStop(1, SKY.haze);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // The sun, low in the west, with a soft halo.
    const sunPoint = {
      x: cam.pos.x + sunDir.x * 4000,
      y: cam.pos.y + sunDir.y * 4000,
      z: cam.pos.z + sunDir.z * 4000,
    };
    const s = project(sunPoint, cam);
    if (s.d > 0) {
      const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, height * 0.45);
      glow.addColorStop(0, 'rgba(255, 243, 196, 0.95)');
      glow.addColorStop(0.25, 'rgba(255, 200, 120, 0.55)');
      glow.addColorStop(1, 'rgba(255, 180, 90, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = SKY.sun;
      ctx.beginPath();
      ctx.arc(s.x, s.y, height * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }

    // Clouds drift slowly east: several soft puffs, warm underneath from the sun.
    for (const cloud of clouds) {
      const cx = cloud.x + now * cloud.drift;
      const p = project({ x: cx, y: cloud.y, z: cloud.z }, cam);
      if (p.d < 50 || p.d > 6000) continue;
      const scale = (focal * cloud.scale) / p.d;
      if (scale < 4) continue;
      ctx.globalAlpha = Math.max(0.08, Math.min(0.5, 700 / p.d));
      ctx.fillStyle = '#ffe9c8';
      const puffs = [
        [0, 0, 1, 0.32],
        [-0.55, 0.08, 0.6, 0.24],
        [0.6, 0.06, 0.55, 0.22],
        [-0.25, -0.1, 0.5, 0.2],
        [0.3, -0.08, 0.45, 0.18],
      ];
      for (const [ox, oy, ow, oh] of puffs) {
        ctx.beginPath();
        ctx.ellipse(p.x + ox * scale, p.y + oy * scale, ow * scale, oh * scale, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Push one flat-shaded triangle into the draw list, culled and projected.
  function pushTriangle(list, a, b, c, colour, cam) {
    const pa = project(a, cam);
    const pb = project(b, cam);
    const pc = project(c, cam);
    if (pa.behind && pb.behind && pc.behind) return;
    const depth = (Math.max(pa.d, NEAR) + Math.max(pb.d, NEAR) + Math.max(pc.d, NEAR)) / 3;
    if (depth > 4200) return;
    const e1 = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const e2 = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
    const n = normalize({
      x: e1.y * e2.z - e1.z * e2.y,
      y: e1.z * e2.x - e1.x * e2.z,
      z: e1.x * e2.y - e1.y * e2.x,
    });
    const lambert = 0.62 + 0.38 * Math.max(0, n.x * sunDir.x + n.y * sunDir.y + n.z * sunDir.z);
    const haze = Math.max(0, Math.min(1, (depth - 500) / 2600)) * 0.55;
    list.push({
      depth,
      kind: 'tri',
      pts: [pa, pb, pc],
      fill: shadeColour(colour, lambert, haze),
    });
  }

  function pushQuad(list, a, b, c, d, colour, cam) {
    pushTriangle(list, a, b, c, colour, cam);
    pushTriangle(list, a, c, d, colour, cam);
  }

  function drawTerrain(list, cam) {
    for (const cell of terrain) {
      const dx = cell.cx - cam.pos.x;
      const dz = cell.cz - cam.pos.z;
      if (dx * dx + dz * dz > 3400 * 3400) continue;
      const { x, z, step } = cell;
      const a = { x, y: cell.h00, z };
      const b = { x: x + step, y: cell.h10, z };
      const c = { x: x + step, y: cell.h11, z: z + step };
      const d = { x, y: cell.h01, z: z + step };
      pushTriangle(list, a, b, c, cell.colour, cam);
      pushTriangle(list, a, c, d, cell.colour, cam);
    }
  }

  function drawRunway(list, cam) {
    const g = RUNWAY.ground + 0.4;
    const hw = RUNWAY.width / 2;
    const a = { x: RUNWAY.x - hw, y: g, z: RUNWAY.z0 };
    const b = { x: RUNWAY.x + hw, y: g, z: RUNWAY.z0 };
    const c = { x: RUNWAY.x + hw, y: g, z: RUNWAY.z1 };
    const d = { x: RUNWAY.x - hw, y: g, z: RUNWAY.z1 };
    pushQuad(list, a, b, c, d, PALETTE.runway, cam);
    // Centreline dashes and the threshold bars.
    for (let z = RUNWAY.z0 + 60; z < RUNWAY.z1 - 40; z += 90) {
      pushQuad(
        list,
        { x: RUNWAY.x - 1.6, y: g + 0.15, z },
        { x: RUNWAY.x + 1.6, y: g + 0.15, z },
        { x: RUNWAY.x + 1.6, y: g + 0.15, z: z + 42 },
        { x: RUNWAY.x - 1.6, y: g + 0.15, z: z + 42 },
        PALETTE.runwayLine,
        cam,
      );
    }
    for (const zEdge of [RUNWAY.z0 + 8, RUNWAY.z1 - 26]) {
      for (let i = -3; i <= 3; i += 1) {
        const x0 = RUNWAY.x + i * 6 - 2;
        pushQuad(
          list,
          { x: x0, y: g + 0.15, z: zEdge },
          { x: x0 + 4, y: g + 0.15, z: zEdge },
          { x: x0 + 4, y: g + 0.15, z: zEdge + 18 },
          { x: x0, y: g + 0.15, z: zEdge + 18 },
          PALETTE.runwayLine,
          cam,
        );
      }
    }
    // Two hangars beside the strip and a windsock at the threshold.
    drawBox(list, { x: RUNWAY.x - 62, z: RUNWAY.z1 - 90, w: 26, d: 20, h: 10, ground: g - 0.4, wall: '#c9b189', roof: '#7d8a99', rot: 0 }, cam);
    drawBox(list, { x: RUNWAY.x + 62, z: RUNWAY.z1 - 130, w: 22, d: 18, h: 9, ground: g - 0.4, wall: '#b98a6a', roof: '#5f6d7d', rot: 0.3 }, cam);
    const sockBase = { x: RUNWAY.x - hw - 12, y: g, z: RUNWAY.z0 + 30 };
    pushTriangle(
      list,
      { x: sockBase.x, y: sockBase.y + 14, z: sockBase.z },
      { x: sockBase.x + 9, y: sockBase.y + 12.5, z: sockBase.z },
      { x: sockBase.x + 9, y: sockBase.y + 14.5, z: sockBase.z },
      '#ff7a3c',
      cam,
    );
  }

  function drawBox(list, house, cam) {
    const cos = Math.cos(house.rot);
    const sin = Math.sin(house.rot);
    const hw = house.w / 2;
    const hd = house.d / 2;
    const corners = [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ].map(([lx, lz]) => ({
      x: house.x + lx * cos - lz * sin,
      z: house.z + lx * sin + lz * cos,
    }));
    const g = house.ground;
    const top = g + house.h;
    const p = corners.map((c) => ({ x: c.x, z: c.z }));
    for (let i = 0; i < 4; i += 1) {
      const j = (i + 1) % 4;
      pushQuad(
        list,
        { x: p[i].x, y: g, z: p[i].z },
        { x: p[j].x, y: g, z: p[j].z },
        { x: p[j].x, y: top, z: p[j].z },
        { x: p[i].x, y: top, z: p[i].z },
        house.wall,
        cam,
      );
    }
    // Pyramid roof.
    const apex = { x: house.x, y: top + house.h * 0.55, z: house.z };
    for (let i = 0; i < 4; i += 1) {
      const j = (i + 1) % 4;
      pushTriangle(
        list,
        { x: p[i].x, y: top, z: p[i].z },
        { x: p[j].x, y: top, z: p[j].z },
        apex,
        house.roof,
        cam,
      );
    }
  }

  function drawTrees(list, cam) {
    for (const tree of trees) {
      const dx = tree.x - cam.pos.x;
      const dz = tree.z - cam.pos.z;
      if (dx * dx + dz * dz > 1600 * 1600) continue;
      const s = tree.size;
      const g = tree.ground;
      // A cone facing the camera: a billboard triangle plus a darker side triangle.
      const toCam = normalize({ x: cam.pos.x - tree.x, y: 0, z: cam.pos.z - tree.z });
      const side = { x: -toCam.z, y: 0, z: toCam.x };
      pushTriangle(
        list,
        { x: tree.x - side.x * s * 0.55, y: g + s * 0.25, z: tree.z - side.z * s * 0.55 },
        { x: tree.x + side.x * s * 0.55, y: g + s * 0.25, z: tree.z + side.z * s * 0.55 },
        { x: tree.x, y: g + s * 1.7, z: tree.z },
        '#2f6b2e',
        cam,
      );
      pushTriangle(
        list,
        { x: tree.x - side.x * s * 0.4, y: g, z: tree.z - side.z * s * 0.4 },
        { x: tree.x + side.x * s * 0.4, y: g, z: tree.z + side.z * s * 0.4 },
        { x: tree.x, y: g + s * 0.5, z: tree.z },
        '#4a7d33',
        cam,
      );
    }
  }

  function drawLighthouse(list, cam) {
    const lh = lighthouse;
    const g = lh.ground;
    const bands = [
      { y0: 0, y1: 16, colour: '#f6f1e6' },
      { y0: 16, y1: 28, colour: '#c94f38' },
      { y0: 28, y1: 46, colour: '#f6f1e6' },
    ];
    const r = lh.radius;
    const corners = [
      { x: lh.x - r, z: lh.z - r },
      { x: lh.x + r, z: lh.z - r },
      { x: lh.x + r, z: lh.z + r },
      { x: lh.x - r, z: lh.z + r },
    ];
    for (const band of bands) {
      for (let i = 0; i < 4; i += 1) {
        const j = (i + 1) % 4;
        pushQuad(
          list,
          { x: corners[i].x, y: g + band.y0, z: corners[i].z },
          { x: corners[j].x, y: g + band.y0, z: corners[j].z },
          { x: corners[j].x, y: g + band.y1, z: corners[j].z },
          { x: corners[i].x, y: g + band.y1, z: corners[i].z },
          band.colour,
          cam,
        );
      }
    }
    // The lamp room, glowing warm in the low sun.
    pushQuad(
      list,
      { x: lh.x - 3, y: g + 46, z: lh.z - 3 },
      { x: lh.x + 3, y: g + 46, z: lh.z - 3 },
      { x: lh.x + 3, y: g + 52, z: lh.z - 3 },
      { x: lh.x - 3, y: g + 52, z: lh.z - 3 },
      '#ffd23f',
      cam,
    );
    pushTriangle(
      list,
      { x: lh.x - 4, y: g + 52, z: lh.z - 4 },
      { x: lh.x + 4, y: g + 52, z: lh.z - 4 },
      { x: lh.x, y: g + 57, z: lh.z },
      '#7d3a2d',
      cam,
    );
  }

  function drawRings(list, cam, world, now) {
    for (let i = 0; i < RINGS.length; i += 1) {
      const ring = RINGS[i];
      const state = world.ringState[i];
      const isNext = i === world.ringsPassed;
      const dx = ring.x - cam.pos.x;
      const dy = ring.y - cam.pos.y;
      const dz = ring.z - cam.pos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 3600) continue;
      const centre = project(ring, cam);
      // A ring right behind the camera (just flown through) or closer than its
      // own radius would project to a giant arc across the frame: skip it.
      if (centre.behind || centre.d < RING_RADIUS * 1.6) continue;
      const radiusPx = (focal * RING_RADIUS) / Math.max(centre.d, NEAR);
      if (radiusPx < 2) continue;
      const colour = state === 'done' ? PALETTE.ringDone : isNext ? PALETTE.ringNext : PALETTE.ringLater;
      const pulse = isNext ? 1 + 0.12 * Math.sin(now * 4) : 1;
      const alpha = state === 'done' ? 0.55 : isNext ? 1 : 0.5;
      list.push({
        depth: centre.d,
        kind: 'ring',
        x: centre.x,
        y: centre.y,
        radius: radiusPx * pulse,
        colour,
        alpha,
        width: Math.max(2, radiusPx * 0.09),
      });
    }
  }

  function drawPlane(list, cam, plane) {
    const basis = flightBasis(plane.heading, plane.pitch, plane.roll);
    const origin = { x: plane.x, y: plane.y, z: plane.z };
    const toWorld = (lx, ly, lz) => ({
      x: origin.x + basis.right.x * lx + basis.up.x * ly + basis.forward.x * lz,
      y: origin.y + basis.right.y * lx + basis.up.y * ly + basis.forward.y * lz,
      z: origin.z + basis.right.z * lx + basis.up.z * ly + basis.forward.z * lz,
    });
    for (const poly of aircraftPolygons(plane.propAngle)) {
      const a = toWorld(...poly.pts[0]);
      const b = toWorld(...poly.pts[1]);
      const c = toWorld(...poly.pts[2]);
      pushTriangle(list, a, b, c, poly.colour, cam);
      if (poly.pts.length > 3) {
        const d = toWorld(...poly.pts[3]);
        pushTriangle(list, a, c, d, poly.colour, cam);
      }
    }
    // The plane's soft shadow on the ground below it.
    const groundY = heightAt(plane.x, plane.z);
    if (plane.y - groundY < 220) {
      const shadow = project({ x: plane.x, y: groundY + 0.6, z: plane.z }, cam);
      if (!shadow.behind) {
        const size = (focal * 9) / Math.max(shadow.d, NEAR) * Math.max(0.25, 1 - (plane.y - groundY) / 220);
        list.push({
          depth: shadow.d,
          kind: 'ellipse',
          x: shadow.x,
          y: shadow.y,
          rx: size,
          ry: size * 0.32,
          fill: 'rgba(20, 16, 10, 0.28)',
        });
      }
    }
  }

  function flush(list) {
    list.sort((a, b) => b.depth - a.depth);
    for (const item of list) {
      if (item.kind === 'tri') {
        ctx.fillStyle = item.fill;
        ctx.beginPath();
        ctx.moveTo(item.pts[0].x, item.pts[0].y);
        ctx.lineTo(item.pts[1].x, item.pts[1].y);
        ctx.lineTo(item.pts[2].x, item.pts[2].y);
        ctx.closePath();
        ctx.fill();
      } else if (item.kind === 'ring') {
        ctx.save();
        ctx.globalAlpha = item.alpha;
        ctx.strokeStyle = item.colour;
        ctx.lineWidth = item.width * 3.2;
        ctx.globalAlpha = item.alpha * 0.22;
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = item.alpha;
        ctx.lineWidth = item.width;
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = item.colour;
        ctx.beginPath();
        ctx.arc(item.x, item.y, Math.max(2, item.width * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (item.kind === 'ellipse') {
        ctx.fillStyle = item.fill;
        ctx.beginPath();
        ctx.ellipse(item.x, item.y, item.rx, item.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return {
    resize,
    // Put the chase camera exactly where the smoothed follow would settle, so
    // a screenshot's first frame already looks like the settled game.
    snap(plane) {
      const basis = flightBasis(plane.heading, plane.pitch, plane.roll);
      camPos = {
        x: plane.x - basis.forward.x * 17 + basis.up.x * 5,
        y: plane.y - basis.forward.y * 17 + basis.up.y * 5,
        z: plane.z - basis.forward.z * 17 + basis.up.z * 5,
      };
      camRoll = plane.roll * 0.45;
    },
    draw(world, screen, now, dt) {
      resize();
      const plane = world.plane;
      const cam = updateCamera(plane, Math.min(dt, 0.05));
      drawSky(cam, now);
      const list = [];
      drawTerrain(list, cam);
      drawRunway(list, cam);
      for (const house of town) {
        const dx = house.x - cam.pos.x;
        const dz = house.z - cam.pos.z;
        if (dx * dx + dz * dz < 2000 * 2000) drawBox(list, house, cam);
      }
      drawTrees(list, cam);
      drawLighthouse(list, cam);
      drawRings(list, cam, world, now);
      drawPlane(list, cam, plane);
      flush(list);
      drawGlitter(cam, now);
    },
    getSize() {
      return { width, height };
    },
  };
}
