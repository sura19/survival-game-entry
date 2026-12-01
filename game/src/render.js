// Emberfall — everything the eye sees: the world, the survivor, the wolves,
// the night light, the weather and the HUD, all drawn on one canvas in the
// same flat, warm art style. No images, no network: every pixel is code.
import { VIEW, WORLD, DAY_LENGTH, PLAYER, WOLF, WALL, CAMPFIRE, RECIPES } from './config.js';
import { daylightAt, isNightAt, cameraFor, SCREEN_TITLE, SCREEN_OVER, scoreLine, canAfford } from './game.js';
import { KIND_TREE, KIND_ROCK, KIND_BUSH } from './world.js';

const TAU = Math.PI * 2;
const lightCanvas = document.createElement('canvas');
lightCanvas.width = VIEW.width;
lightCanvas.height = VIEW.height;

/** Deterministic pseudo-random from one integer (for rain and shimmer). */
function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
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

function bar(ctx, x, y, w, h, frac, fill, back) {
  ctx.fillStyle = back;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = fill;
    roundRect(ctx, x, y, Math.max(h, w * frac), h, h / 2);
    ctx.fill();
  }
}

/** The ground: grass, patches, flowers, tufts and the pond. */
function drawGround(ctx, world, cam, tick) {
  ctx.fillStyle = '#5d8a43';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Mow stripes, so the grass reads as a tended clearing, not flat paint.
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  const stripe = 80;
  const startX = -((cam.x % (stripe * 2)) + stripe * 2) % (stripe * 2);
  for (let x = startX; x < VIEW.width; x += stripe * 2) ctx.fillRect(x, 0, stripe, VIEW.height);
  for (const patch of world.patches) {
    const px = patch.x - cam.x;
    const py = patch.y - cam.y;
    if (px + patch.w < 0 || px > VIEW.width || py + patch.h < 0 || py > VIEW.height) continue;
    ctx.fillStyle = patch.kind === 'dirt' ? '#8a6b45' : patch.kind === 'meadow' ? '#6f9a4e' : '#648f49';
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.ellipse(px + patch.w / 2, py + patch.h / 2, patch.w / 2, patch.h / 2, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  for (const tuft of world.tufts) {
    const tx = tuft.x - cam.x;
    const ty = tuft.y - cam.y;
    if (tx < 0 || tx > VIEW.width || ty < 0 || ty > VIEW.height) continue;
    ctx.strokeStyle = '#4e7a38';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + tuft.lean * 8, ty - 9);
    ctx.moveTo(tx + 4, ty);
    ctx.lineTo(tx + 4 + tuft.lean * 8, ty - 7);
    ctx.stroke();
  }
  for (const flower of world.flowers) {
    const fx = flower.x - cam.x;
    const fy = flower.y - cam.y;
    if (fx < 0 || fx > VIEW.width || fy < 0 || fy > VIEW.height) continue;
    ctx.fillStyle = ['#e86a7a', '#f2d06b', '#e8e8f2'][flower.hue];
    ctx.beginPath();
    ctx.arc(fx, fy, 2.5, 0, TAU);
    ctx.fill();
  }
  // The pond, with a slow deterministic shimmer.
  const pond = world.pond;
  const px = pond.x - cam.x;
  const py = pond.y - cam.y;
  ctx.fillStyle = '#3f7fae';
  ctx.beginPath();
  ctx.ellipse(px, py, pond.r, pond.r * 0.72, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#5a9cc4';
  ctx.beginPath();
  ctx.ellipse(px, py, pond.r * 0.82, pond.r * 0.58, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const wob = Math.sin(tick * 0.0012 + i * 2.1) * 6;
    ctx.beginPath();
    ctx.ellipse(px + wob, py - 18 + i * 18, pond.r * (0.5 - i * 0.1), 5, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.strokeStyle = '#c9b183';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(px, py, pond.r + 2, pond.r * 0.72 + 2, 0, 0, TAU);
  ctx.stroke();
}

function drawTree(ctx, node, cam, tick) {
  const x = node.x - cam.x;
  const y = node.y - cam.y;
  const sway = Math.sin(tick * 0.001 + node.sway) * 2;
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(x - 4, y - 6, 8, 22);
  ctx.fillStyle = '#2f6b2f';
  for (let i = 0; i < 3; i += 1) {
    const w = 34 - i * 9;
    const ty = y - 8 - i * 16;
    ctx.beginPath();
    ctx.moveTo(x - w / 2 + sway * (i + 1) * 0.3, ty);
    ctx.lineTo(x + sway * (i + 1) * 0.3, ty - 26);
    ctx.lineTo(x + w / 2 + sway * (i + 1) * 0.3, ty);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#3f8a3a';
  ctx.beginPath();
  ctx.moveTo(x - 12 + sway * 0.3, y - 8);
  ctx.lineTo(x + sway * 0.3, y - 34);
  ctx.lineTo(x + 12 + sway * 0.3, y - 8);
  ctx.closePath();
  ctx.fill();
  drawNodeHealth(ctx, node, x, y - 52);
}

function drawRock(ctx, node, cam) {
  const x = node.x - cam.x;
  const y = node.y - cam.y;
  ctx.fillStyle = '#8d8d94';
  ctx.beginPath();
  ctx.moveTo(x - 22, y + 8);
  ctx.lineTo(x - 14, y - 16);
  ctx.lineTo(x + 6, y - 20);
  ctx.lineTo(x + 22, y - 2);
  ctx.lineTo(x + 14, y + 10);
  ctx.lineTo(x - 10, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a9a9b0';
  ctx.beginPath();
  ctx.moveTo(x - 14, y - 16);
  ctx.lineTo(x + 6, y - 20);
  ctx.lineTo(x + 10, y - 6);
  ctx.lineTo(x - 8, y - 4);
  ctx.closePath();
  ctx.fill();
  drawNodeHealth(ctx, node, x, y - 30);
}

function drawBush(ctx, node, cam, tick) {
  const x = node.x - cam.x;
  const y = node.y - cam.y;
  ctx.fillStyle = '#3c7a35';
  ctx.beginPath();
  ctx.arc(x - 10, y + 2, 11, 0, TAU);
  ctx.arc(x + 10, y + 2, 11, 0, TAU);
  ctx.arc(x, y - 8, 13, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#d23b4e';
  for (let i = 0; i < 5; i += 1) {
    const a = hash(node.x + i * 17) * TAU;
    const r = 8 + hash(node.y + i * 31) * 6;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r, y - 2 + Math.sin(a) * r * 0.6, 3, 0, TAU);
    ctx.fill();
  }
  drawNodeHealth(ctx, node, x, y - 26);
}

/** Small pips above a node, showing how many hits it has left. */
function drawNodeHealth(ctx, node, x, y) {
  if (node.hits >= node.maxHits) return;
  for (let i = 0; i < node.maxHits; i += 1) {
    ctx.fillStyle = i < node.hits ? '#f2d06b' : 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(x - (node.maxHits - 1) * 5 + i * 10, y, 3.5, 0, TAU);
    ctx.fill();
  }
}

function drawCampfire(ctx, fire, cam, tick) {
  const x = fire.x - cam.x;
  const y = fire.y - cam.y;
  const flick = Math.sin(tick * 0.011 + fire.x) * 0.5 + Math.sin(tick * 0.023 + fire.y) * 0.5;
  // Warm glow on the ground, before the fire itself.
  const glow = ctx.createRadialGradient(x, y, 6, x, y, 120 + flick * 8);
  glow.addColorStop(0, 'rgba(255,170,60,0.5)');
  glow.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 120 + flick * 8, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#8d8d94';
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * TAU;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 14, 5, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = '#5a3a22';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 12, y + 4);
  ctx.lineTo(x + 12, y - 4);
  ctx.moveTo(x - 12, y - 4);
  ctx.lineTo(x + 12, y + 4);
  ctx.stroke();
  const h = 26 + flick * 4;
  ctx.fillStyle = '#e86a1e';
  ctx.beginPath();
  ctx.moveTo(x - 9, y);
  ctx.quadraticCurveTo(x - 6, y - h, x, y - h - 6);
  ctx.quadraticCurveTo(x + 6, y - h, x + 9, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f7c948';
  ctx.beginPath();
  ctx.moveTo(x - 5, y);
  ctx.quadraticCurveTo(x - 3, y - h * 0.6, x, y - h * 0.6 - 3);
  ctx.quadraticCurveTo(x + 3, y - h * 0.6, x + 5, y);
  ctx.closePath();
  ctx.fill();
}

function drawWall(ctx, wall, cam) {
  const x = wall.x - cam.x;
  const y = wall.y - cam.y;
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(x - WALL.width / 2, y - WALL.height / 2, WALL.width, WALL.height);
  ctx.fillStyle = '#8f6d42';
  for (let i = 0; i < 3; i += 1) {
    ctx.fillRect(x - WALL.width / 2 + 3, y - WALL.height / 2 + 4 + i * 14, WALL.width - 6, 10);
  }
  ctx.fillStyle = '#5a4023';
  ctx.fillRect(x - WALL.width / 2, y - WALL.height / 2, 4, WALL.height);
  ctx.fillRect(x + WALL.width / 2 - 4, y - WALL.height / 2, 4, WALL.height);
}

function drawPlayer(ctx, player, cam, tick) {
  const x = player.x - cam.x;
  const y = player.y - cam.y;
  const bob = player.moving ? Math.sin(player.walkPhase) * 2 : 0;
  const swing = player.axeCooldown > 0 ? (1 - player.axeCooldown / PLAYER.axeCooldown) : 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 13, 14, 5, 0, 0, TAU);
  ctx.fill();
  // Axe, swung across the facing direction.
  const aim = Math.atan2(player.faceY, player.faceX);
  const swingAngle = swing > 0 ? aim - 1.1 + swing * 2.2 : aim - 0.5;
  const hx = x + Math.cos(swingAngle) * 18;
  const hy = y + Math.sin(swingAngle) * 12 - 2;
  ctx.strokeStyle = '#6b4a2b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y - 2);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.fillStyle = '#c8ccd4';
  ctx.beginPath();
  ctx.arc(hx, hy, 6, 0, TAU);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = '#c25e2e';
  ctx.beginPath();
  ctx.moveTo(x - 11, y + 12 + bob * 0.3);
  ctx.quadraticCurveTo(x - 13, y - 6, x, y - 12);
  ctx.quadraticCurveTo(x + 13, y - 6, x + 11, y + 12 + bob * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a34a22';
  ctx.fillRect(x - 11, y + 8, 22, 4);
  // Hood and face.
  ctx.fillStyle = '#8a3d1c';
  ctx.beginPath();
  ctx.arc(x, y - 14, 10, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath();
  ctx.arc(x + player.faceX * 2, y - 13, 6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#20242c';
  ctx.beginPath();
  ctx.arc(x + player.faceX * 3 - 2, y - 14, 1.4, 0, TAU);
  ctx.arc(x + player.faceX * 3 + 2.5, y - 14, 1.4, 0, TAU);
  ctx.fill();
  // Gather progress ring, when the axe is working a node.
  if (player.gatherTarget && player.gatherProgress > 0) {
    const gx = player.gatherTarget.x - cam.x;
    const gy = player.gatherTarget.y - cam.y - 34;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(gx, gy, 11, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#f2d06b';
    ctx.beginPath();
    ctx.arc(gx, gy, 11, -Math.PI / 2, -Math.PI / 2 + player.gatherProgress * TAU);
    ctx.stroke();
  }
}

function drawWolf(ctx, wolf, cam, tick, night) {
  const x = wolf.x - cam.x;
  const y = wolf.y - cam.y;
  const run = Math.sin(tick * 0.02 + wolf.phase) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 11, 15, 5, 0, 0, TAU);
  ctx.fill();
  // Tail.
  ctx.strokeStyle = '#4a4a55';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 2);
  ctx.quadraticCurveTo(x - 26, y - 6 + run, x - 24, y + 2);
  ctx.stroke();
  // Body.
  ctx.fillStyle = '#55555f';
  ctx.beginPath();
  ctx.ellipse(x, y, 18, 11, 0, 0, TAU);
  ctx.fill();
  // Head, ears, snout.
  ctx.beginPath();
  ctx.arc(x + 16, y - 6, 9, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 10, y - 13);
  ctx.lineTo(x + 12, y - 20);
  ctx.lineTo(x + 16, y - 13);
  ctx.moveTo(x + 18, y - 14);
  ctx.lineTo(x + 21, y - 20);
  ctx.lineTo(x + 23, y - 13);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3c3c46';
  ctx.beginPath();
  ctx.ellipse(x + 24, y - 4, 5, 3.5, 0, 0, TAU);
  ctx.fill();
  // Eyes: red at night, amber by day.
  ctx.fillStyle = night ? '#ff3b30' : '#f2a541';
  ctx.beginPath();
  ctx.arc(x + 17, y - 8, 2, 0, TAU);
  ctx.arc(x + 21, y - 8, 2, 0, TAU);
  ctx.fill();
  // Health pips once hurt.
  if (wolf.health < WOLF.maxHealth) {
    for (let i = 0; i < WOLF.maxHealth; i += 1) {
      ctx.fillStyle = i < wolf.health ? '#ff5a4e' : 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.arc(x - 10 + i * 10, y - 26, 3.5, 0, TAU);
      ctx.fill();
    }
  }
}

/** Night darkness with holes of light around the player and the fires. */
function drawLighting(ctx, game, cam, daylight) {
  if (daylight > 0.92) return;
  const lctx = lightCanvas.getContext('2d');
  lctx.clearRect(0, 0, VIEW.width, VIEW.height);
  lctx.globalCompositeOperation = 'source-over';
  const dark = 0.62 * (1 - daylight);
  lctx.fillStyle = `rgba(8,12,40,${dark})`;
  lctx.fillRect(0, 0, VIEW.width, VIEW.height);
  lctx.globalCompositeOperation = 'destination-out';
  const punch = (x, y, r) => {
    const g = lctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,0.95)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(x, y, r, 0, TAU);
    lctx.fill();
  };
  punch(game.player.x - cam.x, game.player.y - cam.y, 150);
  for (const fire of game.world.campfires) {
    if (fire.lit) punch(fire.x - cam.x, fire.y - cam.y, CAMPFIRE.lightRadius);
  }
  ctx.drawImage(lightCanvas, 0, 0);
}

/** Rain streaks, deterministic in the game's elapsed time. */
function drawRain(ctx, game) {
  if (game.rain <= 0) return;
  const count = Math.floor(90 * game.rain);
  ctx.strokeStyle = 'rgba(180,200,230,0.45)';
  ctx.lineWidth = 1.5;
  const t = game.elapsed;
  for (let i = 0; i < count; i += 1) {
    const speed = 620 + hash(i * 3 + 1) * 260;
    const x = ((hash(i * 7 + 2) * VIEW.width + t * 140) % (VIEW.width + 40)) - 20;
    const y = ((hash(i * 13 + 3) * VIEW.height + t * speed) % (VIEW.height + 30)) - 15;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 16);
    ctx.stroke();
  }
}

/** Small item icons, shared by the HUD and the craft panel. */
function drawIcon(ctx, kind, x, y, size) {
  const s = size / 24;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (kind === 'wood') {
    ctx.fillStyle = '#6b4a2b';
    ctx.beginPath();
    ctx.roundRect(-9, -4, 18, 8, 4);
    ctx.fill();
    ctx.fillStyle = '#c9a06b';
    ctx.beginPath();
    ctx.arc(9, 0, 4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#8a6b45';
    ctx.beginPath();
    ctx.arc(9, 0, 2, 0, TAU);
    ctx.stroke();
  } else if (kind === 'stone') {
    ctx.fillStyle = '#8d8d94';
    ctx.beginPath();
    ctx.moveTo(-9, 5);
    ctx.lineTo(-5, -8);
    ctx.lineTo(5, -9);
    ctx.lineTo(9, 2);
    ctx.lineTo(4, 8);
    ctx.lineTo(-6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b9b9c0';
    ctx.beginPath();
    ctx.moveTo(-5, -8);
    ctx.lineTo(5, -9);
    ctx.lineTo(6, -1);
    ctx.lineTo(-3, 0);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'berry') {
    ctx.fillStyle = '#d23b4e';
    ctx.beginPath();
    ctx.arc(-4, 2, 5, 0, TAU);
    ctx.arc(4, 3, 5, 0, TAU);
    ctx.arc(0, -5, 5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3c7a35';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(4, -13);
    ctx.lineTo(7, -8);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'meat') {
    ctx.fillStyle = '#c96a5a';
    ctx.beginPath();
    ctx.ellipse(0, 1, 9, 6, 0.3, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#e8d8c8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(8, -3);
    ctx.lineTo(12, -8);
    ctx.moveTo(8, 1);
    ctx.lineTo(12, -2);
    ctx.stroke();
  } else if (kind === 'meal') {
    ctx.fillStyle = '#7a5a34';
    ctx.beginPath();
    ctx.arc(0, 2, 9, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#d23b4e';
    ctx.beginPath();
    ctx.arc(-4, -1, 3, 0, TAU);
    ctx.arc(3, -2, 3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** The HUD: health and hunger, the day clock, resources, inventory, hints. */
function drawHUD(ctx, game) {
  const player = game.player;
  const night = isNightAt(game.time);
  // Top strip.
  ctx.fillStyle = 'rgba(16,20,16,0.72)';
  ctx.fillRect(0, 0, VIEW.width, 46);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 46, VIEW.width, 2);
  // Health: a small drawn heart, then the bar.
  ctx.fillStyle = '#e5484d';
  ctx.beginPath();
  ctx.arc(21, 15, 4, 0, TAU);
  ctx.arc(27, 15, 4, 0, TAU);
  ctx.moveTo(17, 17);
  ctx.lineTo(24, 24);
  ctx.lineTo(31, 17);
  ctx.closePath();
  ctx.fill();
  bar(ctx, 34, 10, 170, 13, player.health / 100, '#e5484d', 'rgba(0,0,0,0.5)');
  ctx.fillStyle = '#fff';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(`${Math.ceil(player.health)}`, 210, 21);
  // Hunger: a small drawn drumstick, then the bar.
  ctx.fillStyle = '#e8912d';
  ctx.beginPath();
  ctx.ellipse(24, 38, 6, 5, 0.5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#f2e2c8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, 41);
  ctx.lineTo(33, 45);
  ctx.stroke();
  bar(ctx, 34, 30, 170, 13, player.hunger / 100, '#e8912d', 'rgba(0,0,0,0.5)');
  ctx.fillStyle = '#fff';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(`${Math.ceil(player.hunger)}`, 210, 41);
  // Day clock, centre.
  const cx = VIEW.width / 2;
  const clock = 6 + game.time * 24; // day starts at 06:00
  const hh = Math.floor(clock) % 24;
  const mm = Math.floor((clock % 1) * 60);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${game.day}  •  ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, cx, 20);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = night ? '#9db8e8' : '#f2d06b';
  ctx.fillText(night ? 'NIGHT — wolves hunt' : 'DAY — gather before dark', cx, 39);
  ctx.textAlign = 'left';
  // Resources, top right.
  const res = [
    ['wood', player.inv.wood],
    ['stone', player.inv.stone],
    ['berry', player.inv.berry],
    ['meat', player.inv.meat],
  ];
  let rx = VIEW.width - 16;
  ctx.font = 'bold 14px system-ui, sans-serif';
  for (let i = res.length - 1; i >= 0; i -= 1) {
    const [kind, n] = res[i];
    ctx.fillStyle = '#fff';
    ctx.fillText(String(n), rx - 22, 20);
    drawIcon(ctx, kind, rx - 34, 15, 20);
    rx -= 74;
    if (i > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(rx - 2, 8, 1, 26);
    }
  }
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('Wolves driven off: ' + game.kills, VIEW.width - 150, 40);
  // Toasts.
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px system-ui, sans-serif';
  game.toasts.forEach((toast, i) => {
    const ty = 72 + i * 24;
    ctx.fillStyle = 'rgba(16,20,16,0.7)';
    const w = ctx.measureText(toast.text).width + 24;
    roundRect(ctx, cx - w / 2, ty - 17, w, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(toast.text, cx, ty - 1);
  });
  ctx.textAlign = 'left';
  // Inventory slots, bottom left.
  const slots = [
    ['wood', player.inv.wood, '1'],
    ['stone', player.inv.stone, '2'],
    ['berry', player.inv.berry, '3'],
    ['meat', player.inv.meat, '4'],
    ['meal', player.inv.meal, '5'],
  ];
  let sx = 14;
  const sy = VIEW.height - 52;
  slots.forEach(([kind, n, key]) => {
    ctx.fillStyle = 'rgba(16,20,16,0.72)';
    roundRect(ctx, sx, sy, 46, 46, 8);
    ctx.fill();
    ctx.strokeStyle = n > 0 ? '#f2d06b' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, sx, sy, 46, 46, 8);
    ctx.stroke();
    drawIcon(ctx, kind, sx + 23, sy + 20, 24);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(n), sx + 41, sy + 42);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(key, sx + 5, sy + 12);
    sx += 52;
  });
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('Pack — click food to eat', 14, VIEW.height - 58);
  // Controls hint, bottom right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('WASD move  •  E gather  •  Space swing axe  •  C craft  •  Q eat berry', VIEW.width - 14, VIEW.height - 62);
  ctx.fillText('Click a tree, rock or bush to gather it', VIEW.width - 14, VIEW.height - 44);
  ctx.textAlign = 'left';
  // Gather prompt.
  if (player.gatherTarget && game.screen === 'play') {
    const names = { tree: 'pine', rock: 'rock', bush: 'berry bush' };
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(`Hold E — gather the ${names[player.gatherTarget.kind]}`, VIEW.width / 2, VIEW.height - 62);
    ctx.textAlign = 'left';
  }
  // Event feed, right edge under the top strip — hidden while the craft
  // panel covers that corner.
  if (!game.craftOpen) {
    ctx.font = '11px system-ui, sans-serif';
    game.log.forEach((line, i) => {
      ctx.fillStyle = `rgba(255,255,255,${0.85 - i * 0.18})`;
      ctx.textAlign = 'right';
      ctx.fillText(line, VIEW.width - 14, 66 + i * 16);
      ctx.textAlign = 'left';
    });
  }
}

/** The craft panel: three recipes, costs, what each one buys you. */
function drawCraftPanel(ctx, game) {
  const x = VIEW.width - 300;
  const y = 56;
  const w = 286;
  const h = 214;
  ctx.fillStyle = 'rgba(16,20,16,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = '#f2d06b';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.fillStyle = '#f2d06b';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('CRAFT — spend to survive', x + 14, y + 22);
  let ry = y + 34;
  const keys = ['campfire', 'wall', 'meal'];
  keys.forEach((key, i) => {
    const recipe = RECIPES[key];
    const ok = canAfford(game, key);
    ctx.fillStyle = ok ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)';
    roundRect(ctx, x + 10, ry, w - 20, 46, 6);
    ctx.fill();
    ctx.fillStyle = ok ? '#fff' : 'rgba(255,255,255,0.45)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${recipe.name}`, x + 20, ry + 18);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = ok ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.4)';
    ctx.fillText(recipe.blurb, x + 20, ry + 35);
    // Cost icons, on the name line, right side — the blurb keeps full width.
    let cxp = x + w - 18;
    ctx.font = 'bold 12px system-ui, sans-serif';
    const costs = [['wood', recipe.wood], ['stone', recipe.stone], ['berry', recipe.berry]];
    for (let c = costs.length - 1; c >= 0; c -= 1) {
      const [kind, n] = costs[c];
      if (!n) continue;
      ctx.fillStyle = game.player.inv[kind] >= n ? '#fff' : '#e5484d';
      ctx.textAlign = 'right';
      ctx.fillText(String(n), cxp - 14, ry + 18);
      ctx.textAlign = 'left';
      drawIcon(ctx, kind, cxp - 24, ry + 12, 18);
      cxp -= 52;
    }
    ry += 52;
  });
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('Click a recipe, or press 1–3. C closes.', x + 14, y + h - 10);
}

/** The title screen over a bright morning world. */
function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(10,16,10,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f7c948';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERFALL', cx, 148);
  ctx.fillStyle = '#fff';
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText('A survival game — gather by day, craft by dusk, survive the night', cx, 182);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText('Chop wood · Mine stone · Pick berries · Build a campfire and walls · Drive off the wolves', cx, 218);
  ctx.fillStyle = '#2c2118';
  roundRect(ctx, cx - 190, 246, 380, 46, 10);
  ctx.fill();
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('▶  Press ENTER or click to survive', cx, 275);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('WASD / arrows — move      E — gather      Space — swing axe      C — craft      Q — eat', cx, 322);
  ctx.fillText('Hunger falls. Night brings wolves. A campfire\'s light keeps them back.', cx, 344);
  ctx.fillText('Survive as many nights as you can.', cx, 366);
  ctx.textAlign = 'left';
}

/** The game-over screen. */
function drawGameOver(ctx, game) {
  ctx.fillStyle = 'rgba(8,8,14,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6b5e';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('THE NIGHT TOOK YOU', cx, 170);
  ctx.fillStyle = '#fff';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(scoreLine(game), cx, 210);
  ctx.fillStyle = '#2c2118';
  roundRect(ctx, cx - 170, 240, 340, 46, 10);
  ctx.fill();
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('Press R — try again, wiser', cx, 269);
  ctx.textAlign = 'left';
}

/** Draw one frame of the game. `tick` is milliseconds since load (visuals only). */
export function render(game, ctx, tick) {
  const cam = cameraFor(game);
  const daylight = daylightAt(game.time);
  drawGround(ctx, game.world, cam, tick);
  // Draw order: structures and nodes sorted by y, so near things overlap far ones.
  const drawables = [];
  for (const node of game.world.nodes) if (node.hits > 0) drawables.push({ y: node.y, draw: () => {
    if (node.kind === KIND_TREE) drawTree(ctx, node, cam, tick);
    else if (node.kind === KIND_ROCK) drawRock(ctx, node, cam);
    else drawBush(ctx, node, cam, tick);
  } });
  for (const fire of game.world.campfires) drawables.push({ y: fire.y, draw: () => drawCampfire(ctx, fire, cam, tick) });
  for (const wall of game.world.walls) drawables.push({ y: wall.y, draw: () => drawWall(ctx, wall, cam) });
  for (const wolf of game.wolves) if (!wolf.dead) drawables.push({ y: wolf.y, draw: () => drawWolf(ctx, wolf, cam, tick, isNightAt(game.time)) });
  drawables.push({ y: game.player.y, draw: () => drawPlayer(ctx, game.player, cam, tick) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  // Dusk warmth, then night.
  if (daylight < 1) {
    const dusk = daylight > 0 ? (1 - daylight) * 0.35 : 0;
    if (dusk > 0) {
      ctx.fillStyle = `rgba(255,120,40,${dusk * 0.25})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    drawLighting(ctx, game, cam, daylight);
  }
  drawRain(ctx, game);
  // World edge vignette.
  const vg = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.45, VIEW.width / 2, VIEW.height / 2, VIEW.width * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawHUD(ctx, game);
  if (game.craftOpen && game.screen === 'play') drawCraftPanel(ctx, game);
  if (game.screen === SCREEN_TITLE) drawTitle(ctx, game);
  if (game.screen === SCREEN_OVER) drawGameOver(ctx, game);
  if (game.paused && game.screen === 'play') {
    ctx.fillStyle = 'rgba(8,8,14,0.5)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P to carry on', VIEW.width / 2, VIEW.height / 2);
    ctx.textAlign = 'left';
  }
}
