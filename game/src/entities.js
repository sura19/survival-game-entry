// Emberfall — the living things: the survivor and the wolves that hunt at
// night. Factories make them, step functions move them; the game owns the
// rules that use them.
import { PLAYER, WOLF, CAMPFIRE } from './config.js';
import { moveCircle } from './world.js';

/** The survivor, standing at the middle of the world with empty pockets. */
export function createPlayer(x, y) {
  return {
    x, y,
    radius: PLAYER.radius,
    faceX: 0, faceY: 1, // where the survivor looks (and swings, and builds)
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    inv: { wood: 0, stone: 0, berry: 0, meat: 0, meal: 0 },
    axeCooldown: 0,
    hurtCooldown: 0, // brief mercy after a bite, so one wolf cannot stunlock
    gatherTarget: null,
    gatherProgress: 0,
    moving: false,
    walkPhase: 0,
    dead: false,
  };
}

/** A wolf, spawned at the world's edge, hungry. `phase` seeds its idle drift. */
export function createWolf(x, y, night, phase = 0) {
  return {
    x, y,
    radius: WOLF.radius,
    health: WOLF.maxHealth,
    attackCooldown: 0,
    night,
    phase, // idle bob only; never read for rules
    dead: false,
  };
}

/** Step the player: drain hunger, heal or starve, tick cooldowns. */
export function stepPlayer(player, dt) {
  if (player.dead) return;
  player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrainPerSec * dt);
  if (player.hunger <= 0) {
    player.health -= PLAYER.starveDamagePerSec * dt;
  } else if (player.hunger > PLAYER.regenHungerAbove && player.hurtCooldown <= 0) {
    player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.regenPerSec * dt);
  }
  player.axeCooldown = Math.max(0, player.axeCooldown - dt);
  player.hurtCooldown = Math.max(0, player.hurtCooldown - dt);
  if (player.health <= 0) {
    player.health = 0;
    player.dead = true;
  }
}

/**
 * Step one wolf: stalk the player when close (further at night), keep out of
 * campfire light, bite when in reach. Returns 'bite' when it lands a hit.
 */
export function stepWolf(wolf, player, world, dt, isNight) {
  if (wolf.dead || player.dead) return null;
  wolf.attackCooldown = Math.max(0, wolf.attackCooldown - dt);
  const dx = player.x - wolf.x;
  const dy = player.y - wolf.y;
  const dist = Math.hypot(dx, dy) || 1;
  const sense = isNight ? WOLF.nightSenseRange : WOLF.senseRange;
  if (dist > sense) {
    // Out of scent: drift, so the pack does not freeze mid-field.
    const drift = moveCircle(world, wolf.x, wolf.y, wolf.radius, Math.sin(wolf.phase) * 8 * dt, Math.cos(wolf.phase) * 8 * dt);
    wolf.x = drift.x;
    wolf.y = drift.y;
    return null;
  }
  // Campfire light pushes wolves back: they circle the glow, never through it.
  for (const fire of world.campfires) {
    const fd = Math.hypot(fire.x - wolf.x, fire.y - wolf.y);
    if (fd < CAMPFIRE.wolfKeepOut) {
      const push = moveCircle(world, wolf.x, wolf.y, wolf.radius,
        ((wolf.x - fire.x) / (fd || 1)) * 60 * dt, ((wolf.y - fire.y) / (fd || 1)) * 60 * dt);
      wolf.x = push.x;
      wolf.y = push.y;
      return null;
    }
  }
  const speed = isNight ? WOLF.nightSpeed : WOLF.speed;
  const step = moveCircle(world, wolf.x, wolf.y, wolf.radius,
    (dx / dist) * speed * dt, (dy / dist) * speed * dt);
  // A wall in the way: slide sideways along it instead of pressing into it.
  if (step.x === wolf.x && step.y === wolf.y && dist > WOLF.attackRange + 6) {
    const side = moveCircle(world, wolf.x, wolf.y, wolf.radius,
      (-dy / dist) * speed * 0.7 * dt, (dx / dist) * speed * 0.7 * dt);
    wolf.x = side.x;
    wolf.y = side.y;
  } else {
    wolf.x = step.x;
    wolf.y = step.y;
  }
  if (dist <= WOLF.attackRange + wolf.radius && wolf.attackCooldown <= 0 && player.hurtCooldown <= 0) {
    wolf.attackCooldown = WOLF.attackCooldown;
    return 'bite';
  }
  return null;
}

/**
 * The player's axe swing: every wolf inside range and inside the swing arc
 * takes one damage. Returns how many wolves were hit.
 */
export function swingAxe(player, wolves) {
  if (player.axeCooldown > 0 || player.dead) return 0;
  player.axeCooldown = PLAYER.axeCooldown;
  const aim = Math.atan2(player.faceY, player.faceX);
  let hits = 0;
  for (const wolf of wolves) {
    if (wolf.dead) continue;
    const dx = wolf.x - player.x;
    const dy = wolf.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > PLAYER.axeRange + wolf.radius) continue;
    let diff = Math.atan2(dy, dx) - aim;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > PLAYER.axeArc) continue;
    wolf.health -= PLAYER.axeDamage;
    hits += 1;
    if (wolf.health <= 0) wolf.dead = true;
  }
  return hits;
}
