// Emberfall — the game itself: state, the day-night clock, gathering,
// crafting, eating, wolf spawns and the win/lose arc. Rendering lives in
// render.js; input lives in input.js; this file is the rules.
import { VIEW, WORLD, DAY_LENGTH, DAY_FRACTION, DUSK_FRACTION, DAWN_FRACTION, PLAYER, WOLF, NODE, RECIPES, FOOD, CAMPFIRE } from './config.js';
import { mulberry32, randFloat } from './random.js';
import { createWorld, nearestNode, moveCircle, placeCampfire, placeWall, KIND_TREE, KIND_ROCK, KIND_BUSH } from './world.js';
import { createPlayer, createWolf, stepPlayer, stepWolf, swingAxe } from './entities.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

/** Daylight factor 0..1: 1 at noon, 0 in deep night. */
export function daylightAt(time) {
  if (time < DAY_FRACTION) return 1;
  if (time < DUSK_FRACTION) return 1 - (time - DAY_FRACTION) / (DUSK_FRACTION - DAY_FRACTION);
  if (time < DAWN_FRACTION) return 0;
  return (time - DAWN_FRACTION) / (1 - DAWN_FRACTION);
}

export function isNightAt(time) {
  return time >= DUSK_FRACTION && time < DAWN_FRACTION;
}

/** A fresh game: new seeded world, the survivor at its heart, day one. */
export function createGame(seed = 7) {
  const world = createWorld(seed);
  const player = createPlayer(WORLD.width / 2, WORLD.height / 2);
  return {
    seed,
    world,
    player,
    wolves: [],
    time: 0.08, // just after dawn on day one
    day: 1,
    elapsed: 0,
    screen: SCREEN_TITLE,
    paused: false,
    craftOpen: false,
    rain: 0, // 0..1, how hard it rains (weather, visual + a little mood)
    rainSeed: seed * 31 + 5,
    toasts: [], // {text, left}
    log: [], // short event lines for the HUD's corner feed
    kills: 0,
    gathered: 0,
    crafted: 0,
    swings: 0,
    spawnTimer: 6,
    rng: mulberry32(seed * 101 + 13),
  };
}

/** Push a short-lived toast (top centre) and a line in the event feed. */
export function say(game, text, toast = true) {
  game.log.unshift(text);
  if (game.log.length > 4) game.log.pop();
  if (toast) {
    game.toasts.push({ text, left: 3.2 });
    if (game.toasts.length > 2) game.toasts.shift();
  }
}

/** Start playing from the title screen. */
export function startGame(game) {
  game.screen = SCREEN_PLAY;
  say(game, 'Day 1 — gather wood, stone and berries before dark.');
}

/** Restart after game over: a new world from the next seed. */
export function restartGame(game) {
  const fresh = createGame(game.seed + 1);
  Object.assign(game, fresh);
  game.screen = SCREEN_PLAY;
}

/** Eat one unit of `kind` (berry, meat or meal) from the inventory. */
export function eat(game, kind) {
  const player = game.player;
  if (player.dead || game.screen !== SCREEN_PLAY) return false;
  if ((player.inv[kind] || 0) <= 0) return false;
  const food = FOOD[kind];
  player.inv[kind] -= 1;
  player.hunger = Math.min(PLAYER.maxHunger, player.hunger + food.hunger);
  player.health = Math.min(PLAYER.maxHealth, player.health + food.health);
  say(game, kind === 'meal' ? 'A warm meal. +40 hunger, +10 health.' : `Ate a ${kind}. +${food.hunger} hunger.`);
  return true;
}

/** Can the player afford this recipe right now? */
export function canAfford(game, key) {
  const recipe = RECIPES[key];
  const inv = game.player.inv;
  return inv.wood >= recipe.wood && inv.stone >= recipe.stone
    && inv.berry >= recipe.berry && inv.meat >= recipe.meat;
}

/** Craft a recipe: pay its cost, place it or pocket it. Returns what happened. */
export function craft(game, key) {
  const player = game.player;
  if (player.dead || game.screen !== SCREEN_PLAY) return null;
  if (!canAfford(game, key)) {
    say(game, 'Not enough resources for that.');
    return null;
  }
  const recipe = RECIPES[key];
  player.inv.wood -= recipe.wood;
  player.inv.stone -= recipe.stone;
  player.inv.berry -= recipe.berry;
  player.inv.meat -= recipe.meat;
  game.crafted += 1;
  if (key === 'meal') {
    player.inv.meal += 1;
    say(game, 'Cooked a Berry Meal — eat it from your pack (key 5).');
    return 'meal';
  }
  const facingX = player.x + player.faceX * 52;
  const facingY = player.y + player.faceY * 52;
  if (key === 'campfire') {
    const fire = placeCampfire(game.world, facingX, facingY);
    if (!fire) { say(game, 'No room for a campfire here.'); return null; }
    say(game, 'Campfire lit — its glow keeps the wolves back.');
    return 'campfire';
  }
  const wall = placeWall(game.world, facingX, facingY);
  if (!wall) { say(game, 'No room for a wall here.'); return null; }
  say(game, 'Wooden wall raised — wolves cannot pass it.');
  return 'wall';
}

/** One gather hit on the player's current target node. */
function gatherHit(game, node) {
  const player = game.player;
  if (node.kind === KIND_TREE) {
    player.inv.wood += NODE.woodPerHit;
    say(game, `+${NODE.woodPerHit} wood`, false);
  } else if (node.kind === KIND_ROCK) {
    player.inv.stone += NODE.stonePerHit;
    say(game, `+${NODE.stonePerHit} stone`, false);
  } else {
    player.inv.berry += NODE.berryPerHit;
    say(game, `+${NODE.berryPerHit} berries`, false);
  }
  node.hits -= 1;
  game.gathered += 1;
  if (node.hits <= 0) {
    say(game, node.kind === KIND_TREE ? 'The pine comes down. +2 wood.' : node.kind === KIND_ROCK ? 'The rock breaks apart. +2 stone.' : 'Bush picked clean. +2 berries.');
    if (node.kind === KIND_TREE) player.inv.wood += 2;
    if (node.kind === KIND_ROCK) player.inv.stone += 2;
    if (node.kind === KIND_BUSH) player.inv.berry += 2;
  }
}

/** Spawn one wolf at the world's edge, on the side the player is not facing. */
function spawnWolf(game, night) {
  const rng = game.rng;
  const side = Math.floor(rng() * 4);
  const m = 60;
  let x;
  let y;
  if (side === 0) { x = randFloat(rng, m, WORLD.width - m); y = m; }
  else if (side === 1) { x = randFloat(rng, m, WORLD.width - m); y = WORLD.height - m; }
  else if (side === 2) { x = m; y = randFloat(rng, m, WORLD.height - m); }
  else { x = WORLD.width - m; y = randFloat(rng, m, WORLD.height - m); }
  game.wolves.push(createWolf(x, y, night, randFloat(rng, 0, Math.PI * 2)));
}

/** Advance the whole game by dt seconds. `move` is {x, y} in -1..1. */
export function stepGame(game, dt, move) {
  if (game.screen !== SCREEN_PLAY || game.paused) return;
  const player = game.player;
  if (player.dead) {
    game.screen = SCREEN_OVER;
    return;
  }
  game.elapsed += dt;
  const prevTime = game.time;
  game.time += dt / DAY_LENGTH;
  if (game.time >= 1) {
    game.time -= 1;
    game.day += 1;
    say(game, `Day ${game.day} — the night grows longer.`);
  }
  const night = isNightAt(game.time);
  // Dawn breaks the rain; dusk sometimes brings it.
  if (!night && prevTime < DAY_FRACTION && game.time >= DAY_FRACTION) game.rain = 0;
  if (game.time >= DUSK_FRACTION && prevTime < DUSK_FRACTION && game.rng() < 0.45) {
    game.rain = 0.4 + game.rng() * 0.5;
    say(game, 'Rain moves in with the dark.');
  }
  if (game.rain > 0) game.rain = Math.max(0, game.rain - dt * 0.01);

  // Movement, with the camera's friend: facing follows the last move.
  const mx = move.x;
  const my = move.y;
  player.moving = mx !== 0 || my !== 0;
  if (player.moving) {
    const len = Math.hypot(mx, my) || 1;
    player.faceX = mx / len;
    player.faceY = my / len;
    const next = moveCircle(game.world, player.x, player.y, player.radius,
      (mx / len) * PLAYER.speed * dt, (my / len) * PLAYER.speed * dt);
    player.x = next.x;
    player.y = next.y;
    player.walkPhase += dt * 9;
  }
  stepPlayer(player, dt);

  // Standing by a lit campfire warms and steadies the survivor.
  for (const fire of game.world.campfires) {
    if (fire.lit && Math.hypot(fire.x - player.x, fire.y - player.y) < CAMPFIRE.lightRadius * 0.7) {
      player.health = Math.min(PLAYER.maxHealth, player.health + CAMPFIRE.healPerSec * dt);
    }
  }

  // Gathering: hold E (or the mouse) near a node and the axe works.
  const target = nearestNode(game.world, player.x, player.y, PLAYER.gatherRange);
  player.gatherTarget = target;
  if (game.gatherHeld && target) {
    player.gatherProgress += dt / PLAYER.gatherSecondsPerHit;
    if (player.gatherProgress >= 1) {
      player.gatherProgress = 0;
      gatherHit(game, target);
    }
  } else {
    player.gatherProgress = 0;
  }

  // Wolves: more of them, and bolder, the deeper the night.
  game.spawnTimer -= dt;
  const alive = game.wolves.filter((w) => !w.dead).length;
  const want = night ? Math.min(2 + game.day, 6) : 0;
  if (game.spawnTimer <= 0 && alive < want) {
    spawnWolf(game, night);
    game.spawnTimer = night ? 7 : 12;
    if (alive === 0) say(game, night ? 'Eyes in the dark — wolves!' : 'Something stirs at the treeline.');
  }
  for (const wolf of game.wolves) {
    const result = stepWolf(wolf, player, game.world, dt, night);
    if (result === 'bite') {
      player.health -= WOLF.damage;
      player.hurtCooldown = 1.0;
      say(game, 'A wolf bites! −12 health.');
      if (player.health <= 0) {
        player.health = 0;
        player.dead = true;
      }
    }
  }
  // A dead wolf leaves meat behind.
  for (const wolf of game.wolves) {
    if (wolf.dead && !wolf.looted) {
      wolf.looted = true;
      player.inv.meat += WOLF.meatDrop;
      game.kills += 1;
      say(game, `Wolf down! +${WOLF.meatDrop} meat.`);
    }
  }
  game.wolves = game.wolves.filter((w) => !(w.dead && w.looted));

  for (const toast of game.toasts) toast.left -= dt;
  game.toasts = game.toasts.filter((t) => t.left > 0);
  if (player.dead) game.screen = SCREEN_OVER;
}

/** The axe swing, from a click or the Space key. */
export function swing(game) {
  const hits = swingAxe(game.player, game.wolves);
  game.swings += 1;
  if (hits > 0) say(game, hits > 1 ? `Axe connects — ${hits} wolves hit!` : 'Axe connects!', false);
  return hits;
}

/** Score line for the game-over screen. */
export function scoreLine(game) {
  return `Survived ${game.day - 1} night${game.day - 1 === 1 ? '' : 's'} · ${game.gathered} gathered · ${game.crafted} crafted · ${game.kills} wolves driven off`;
}

/** Camera: keep the player centred, clamped inside the world. */
export function cameraFor(game) {
  const x = Math.max(VIEW.width / 2, Math.min(game.player.x, WORLD.width - VIEW.width / 2));
  const y = Math.max(VIEW.height / 2, Math.min(game.player.y, WORLD.height - VIEW.height / 2));
  return { x: x - VIEW.width / 2, y: y - VIEW.height / 2 };
}
