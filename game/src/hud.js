// The cockpit, drawn over the 3D view: lit instruments (altitude, speed and
// heading, an attitude ball, fuel and throttle), the ring tally, the clock —
// and the title, pause, win and lose screens that frame the flight.

import { FONT, GAME, PALETTE, RINGS } from './config.js';
import { SCREEN_LOSE, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

function compassLabel(headingDeg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round(headingDeg / 45) % 8;
  return points[index];
}

function headingDegrees(heading) {
  // Heading is the clockwise angle from north; forward is (sin h, 0, -cos h),
  // so h itself is that angle, wrapped to 0..360.
  let deg = (heading * 180) / Math.PI;
  deg = ((deg % 360) + 360) % 360;
  return deg;
}

export function drawHud(ctx, width, height, world, best, now) {
  const plane = world.plane;
  const scale = height / 720;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  const headingDeg = headingDegrees(plane.heading);
  const speedKt = Math.round(plane.speed * 1.944);
  const altM = Math.max(0, Math.round(plane.y));

  // Top centre: the heading tape with the current course lit.
  const tapeW = 340 * scale;
  const tapeX = (width - tapeW) / 2;
  const tapeY = 14 * scale;
  ctx.fillStyle = 'rgba(12, 14, 20, 0.55)';
  roundRect(ctx, tapeX, tapeY, tapeW, 44 * scale, 8 * scale);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 233, 176, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `700 ${Math.round(20 * scale)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(headingDeg)).padStart(3, '0')}° ${compassLabel(headingDeg)}`, width / 2, tapeY + 29 * scale);
  ctx.font = `${Math.round(11 * scale)}px ${FONT}`;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('HEADING', width / 2, tapeY + 41 * scale);

  // Top left: score, rings and best.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(12, 14, 20, 0.55)';
  roundRect(ctx, 14 * scale, tapeY, 210 * scale, 76 * scale, 8 * scale);
  ctx.fill();
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `700 ${Math.round(22 * scale)}px ${FONT}`;
  ctx.fillText(`SCORE ${world.score}`, 26 * scale, tapeY + 28 * scale);
  ctx.font = `${Math.round(15 * scale)}px ${FONT}`;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText(`RINGS  ${world.ringsPassed}/${RINGS.length}    BEST ${best}`, 26 * scale, tapeY + 52 * scale);
  ctx.fillStyle = world.ringsPassed === RINGS.length ? PALETTE.ringDone : PALETTE.ringNext;
  ctx.font = `700 ${Math.round(14 * scale)}px ${FONT}`;
  ctx.fillText(world.ringsPassed === RINGS.length ? 'ALL RINGS — LAND IT!' : `NEXT RING ${world.ringsPassed + 1}`, 26 * scale, tapeY + 70 * scale);

  // Top right: the clock and the fuel bar.
  const rightX = width - 224 * scale;
  ctx.fillStyle = 'rgba(12, 14, 20, 0.55)';
  roundRect(ctx, rightX, tapeY, 210 * scale, 76 * scale, 8 * scale);
  ctx.fill();
  const minutes = Math.floor(Math.max(0, world.timeLeft) / 60);
  const seconds = Math.floor(Math.max(0, world.timeLeft) % 60);
  ctx.fillStyle = world.timeLeft < 60 ? PALETTE.danger : PALETTE.hud;
  ctx.font = `700 ${Math.round(22 * scale)}px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${minutes}:${String(seconds).padStart(2, '0')}`, width - 26 * scale, tapeY + 28 * scale);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `${Math.round(12 * scale)}px ${FONT}`;
  ctx.fillText('TIME LEFT', width - 26 * scale, tapeY + 46 * scale);
  const fuelW = 160 * scale;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, width - 26 * scale - fuelW, tapeY + 54 * scale, fuelW, 10 * scale, 5 * scale);
  ctx.fill();
  ctx.fillStyle = world.fuel < 20 ? PALETTE.danger : '#ffb347';
  roundRect(ctx, width - 26 * scale - fuelW, tapeY + 54 * scale, fuelW * Math.max(0, world.fuel / 100), 10 * scale, 5 * scale);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `${Math.round(11 * scale)}px ${FONT}`;
  ctx.fillText('FUEL', width - 26 * scale - fuelW - 6 * scale, tapeY + 63 * scale);

  // Bottom left: the lit instrument cluster — attitude ball, altimeter, airspeed.
  const clusterY = height - 118 * scale;
  drawAttitude(ctx, 78 * scale, clusterY + 54 * scale, 52 * scale, plane);
  drawDial(ctx, 168 * scale, clusterY + 54 * scale, 44 * scale, altM, 'ALT', 'm');
  drawDial(ctx, 246 * scale, clusterY + 54 * scale, 44 * scale, speedKt, 'SPD', 'kt');

  // Bottom right: throttle bar.
  const thrX = width - 200 * scale;
  const thrY = height - 46 * scale;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `${Math.round(12 * scale)}px ${FONT}`;
  ctx.fillText('THROTTLE', thrX, thrY - 8 * scale);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, thrX, thrY, 170 * scale, 12 * scale, 6 * scale);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  roundRect(ctx, thrX, thrY, 170 * scale * plane.throttle, 12 * scale, 6 * scale);
  ctx.fill();

  // Centre reticle.
  ctx.strokeStyle = 'rgba(255, 233, 176, 0.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, 14 * scale, 0, Math.PI * 2);
  ctx.moveTo(width / 2 - 22 * scale, height / 2);
  ctx.lineTo(width / 2 - 16 * scale, height / 2);
  ctx.moveTo(width / 2 + 16 * scale, height / 2);
  ctx.lineTo(width / 2 + 22 * scale, height / 2);
  ctx.moveTo(width / 2, height / 2 - 22 * scale);
  ctx.lineTo(width / 2, height / 2 - 16 * scale);
  ctx.moveTo(width / 2, height / 2 + 16 * scale);
  ctx.lineTo(width / 2, height / 2 + 22 * scale);
  ctx.stroke();

  // A shouted message (ring, fuel warning) fades in the middle of the screen.
  if (world.message && world.messageTime > 0) {
    ctx.globalAlpha = Math.min(1, world.messageTime);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = `700 ${Math.round(30 * scale)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 12;
    ctx.fillText(world.message, width / 2, height * 0.30);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  // A soft golden vignette, so the frame feels like late afternoon light.
  const vignette = ctx.createRadialGradient(
    width / 2, height / 2, height * 0.42,
    width / 2, height / 2, height * 0.95,
  );
  vignette.addColorStop(0, 'rgba(60, 30, 0, 0)');
  vignette.addColorStop(1, 'rgba(60, 30, 0, 0.28)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawAttitude(ctx, cx, cy, radius, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll);
  const pitchPx = Math.max(-radius, Math.min(radius, plane.pitch * radius * 1.6));
  ctx.fillStyle = '#3f6fb5';
  ctx.fillRect(-radius, -radius - pitchPx, radius * 2, radius + pitchPx);
  ctx.fillStyle = '#8a6a42';
  ctx.fillRect(-radius, -pitchPx, radius * 2, radius + pitchPx);
  ctx.strokeStyle = '#ffe9b0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-radius, -pitchPx);
  ctx.lineTo(radius, -pitchPx);
  ctx.stroke();
  ctx.rotate(plane.roll);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255, 233, 176, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath();
  ctx.moveTo(cx - 16, cy);
  ctx.lineTo(cx + 16, cy);
  ctx.lineTo(cx, cy + 5);
  ctx.closePath();
  ctx.fill();
}

function drawDial(ctx, cx, cy, radius, value, label, unit) {
  ctx.save();
  ctx.fillStyle = 'rgba(12, 14, 20, 0.6)';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 233, 176, 0.7)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffe9b0';
  ctx.font = `700 ${Math.round(radius * 0.52)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(String(value), cx, cy + radius * 0.18);
  ctx.fillStyle = '#c9b98a';
  ctx.font = `${Math.round(radius * 0.26)}px ${FONT}`;
  ctx.fillText(`${label} ${unit}`, cx, cy + radius * 0.55);
  ctx.restore();
}

export function drawScreen(ctx, width, height, screen, world, best) {
  const scale = height / 720;
  ctx.save();
  if (screen === SCREEN_TITLE) {
    ctx.fillStyle = 'rgba(10, 12, 24, 0.32)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9b0';
    ctx.font = `800 ${Math.round(64 * scale)}px ${FONT}`;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.fillText('GOLDEN HOUR', width / 2, height * 0.30);
    ctx.fillText('RING RUN', width / 2, height * 0.30 + 68 * scale);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#f7c98d';
    ctx.font = `${Math.round(20 * scale)}px ${FONT}`;
    ctx.fillText('Fly the coast at sunset. Thread all eight rings. Land on the island strip.', width / 2, height * 0.30 + 108 * scale);
    ctx.fillStyle = '#eef1f5';
    ctx.font = `${Math.round(17 * scale)}px ${FONT}`;
    ctx.fillText('Arrows / WASD — pitch and bank      Shift / Ctrl — throttle      Mouse — steer      Wheel — trim', width / 2, height * 0.62);
    ctx.fillText('Fly through a ring to score. Land slow and level on the runway to win.', width / 2, height * 0.62 + 26 * scale);
    ctx.fillStyle = '#ffe9b0';
    ctx.font = `700 ${Math.round(24 * scale)}px ${FONT}`;
    const blink = 0.65 + 0.35 * Math.sin(Date.now() / 350);
    ctx.globalAlpha = blink;
    ctx.fillText('PRESS SPACE OR CLICK TO FLY', width / 2, height * 0.78);
    ctx.globalAlpha = 1;
    if (best > 0) {
      ctx.fillStyle = '#c9b98a';
      ctx.font = `${Math.round(16 * scale)}px ${FONT}`;
      ctx.fillText(`Best score: ${best}`, width / 2, height * 0.84);
    }
  } else if (screen === SCREEN_PAUSED) {
    ctx.fillStyle = 'rgba(10, 12, 24, 0.55)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9b0';
    ctx.font = `800 ${Math.round(44 * scale)}px ${FONT}`;
    ctx.fillText('PAUSED', width / 2, height * 0.46);
    ctx.fillStyle = '#eef1f5';
    ctx.font = `${Math.round(18 * scale)}px ${FONT}`;
    ctx.fillText('Press P or Space to keep flying.', width / 2, height * 0.46 + 36 * scale);
  } else if (screen === SCREEN_WIN) {
    drawEndPanel(ctx, width, height, scale, world, best, true);
  } else if (screen === SCREEN_LOSE) {
    drawEndPanel(ctx, width, height, scale, world, best, false);
  }
  ctx.restore();
}

function drawEndPanel(ctx, width, height, scale, world, best, won) {
  ctx.fillStyle = 'rgba(10, 12, 24, 0.5)';
  ctx.fillRect(0, 0, width, height);
  const panelW = 520 * scale;
  const panelH = (won ? 340 : 300) * scale;
  const px = (width - panelW) / 2;
  const py = (height - panelH) / 2;
  ctx.fillStyle = 'rgba(18, 20, 32, 0.92)';
  roundRect(ctx, px, py, panelW, panelH, 14 * scale);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 233, 176, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7ee787' : '#ff6b5e';
  ctx.font = `800 ${Math.round(38 * scale)}px ${FONT}`;
  ctx.fillText(won ? 'LANDED!' : 'FLIGHT OVER', width / 2, py + 58 * scale);
  ctx.fillStyle = '#eef1f5';
  ctx.font = `${Math.round(17 * scale)}px ${FONT}`;
  const lines = won
    ? [
        `Rings flown: ${world.ringsPassed} of ${RINGS.length}  (+${world.ringsPassed * GAME.ringBonus})`,
        `Landing bonus: +${GAME.landingBonus}`,
        ...(world.goldenRun ? [`Golden run bonus: +${GAME.goldenBonus}`] : []),
        `Fuel and time bonus: +${Math.round(world.fuel) * 5 + Math.round(world.timeLeft) * 2}`,
      ]
    : [world.loseReason, `Rings flown: ${world.ringsPassed} of ${RINGS.length}`];
  lines.forEach((line, i) => {
    ctx.fillText(line, width / 2, py + 100 * scale + i * 28 * scale);
  });
  ctx.fillStyle = '#ffe9b0';
  ctx.font = `800 ${Math.round(30 * scale)}px ${FONT}`;
  ctx.fillText(`SCORE  ${world.score}`, width / 2, py + panelH - 76 * scale);
  ctx.fillStyle = '#c9b98a';
  ctx.font = `${Math.round(15 * scale)}px ${FONT}`;
  ctx.fillText(world.score >= best && world.score > 0 ? 'NEW BEST!' : `Best: ${best}`, width / 2, py + panelH - 48 * scale);
  ctx.fillStyle = '#ffe9b0';
  ctx.font = `700 ${Math.round(18 * scale)}px ${FONT}`;
  ctx.fillText('PRESS R TO FLY AGAIN', width / 2, py + panelH - 20 * scale);
}
