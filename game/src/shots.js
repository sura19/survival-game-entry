// Emberfall — the screenshot scenes behind ?shot=title|gather|night|craft.
// Each one stages a real game state through the game's own functions (a fresh
// seeded world, real crafting, real wolves) and freezes it, so the frame is
// exactly what a player sees at that moment — and the same seed always gives
// the same frame.
import { createGame, startGame, craft, say, SCREEN_TITLE } from './game.js';
import { nearestNode } from './world.js';
import { createWolf } from './entities.js';

function give(game, wood, stone, berry, meat, meal) {
  game.player.inv.wood += wood;
  game.player.inv.stone += stone;
  game.player.inv.berry += berry;
  game.player.inv.meat += meat;
  game.player.inv.meal += meal;
}

/** Stand the player beside the nearest tree, mid-chop, pack half full. */
function stageGather(game) {
  startGame(game);
  game.time = 0.18; // late morning, full light
  const player = game.player;
  give(game, 4, 2, 3, 0, 0);
  const tree = game.world.nodes.find((n) => n.kind === 'tree');
  if (tree) {
    player.x = tree.x - 52;
    player.y = tree.y + 10;
    player.faceX = 1;
    player.faceY = 0;
    player.gatherTarget = nearestNode(game.world, player.x, player.y, 90);
    player.gatherProgress = 0.6;
    player.moving = true;
    player.walkPhase = 1.2;
  }
  say(game, 'Chopping pine — wood for the night ahead.', false);
  game.log = ['Chopping pine — wood for the night ahead.', 'Day 1 — gather wood, stone and berries before dark.'];
}

/** Deep night: a lit campfire, walls up, wolves closing in through the rain. */
function stageNight(game) {
  startGame(game);
  game.time = 0.78; // deep night
  game.elapsed = 121.4; // fixes the rain streaks and flame flicker
  game.rain = 0.35;
  const player = game.player;
  give(game, 10, 4, 5, 2, 1);
  player.health = 78;
  player.hunger = 54;
  // Build for real: campfire ahead, a wall on the wolf side.
  player.faceX = 0;
  player.faceY = -1;
  craft(game, 'campfire');
  player.faceX = 1;
  player.faceY = 0;
  craft(game, 'wall');
  player.faceX = -1;
  player.faceY = 0.3;
  // Three wolves, staged at hunting range around the firelight.
  const spots = [
    { dx: 210, dy: -90, phase: 0.7 },
    { dx: -180, dy: 120, phase: 2.1 },
    { dx: 150, dy: -180, phase: 4.0 },
  ];
  for (const spot of spots) {
    game.wolves.push(createWolf(player.x + spot.dx, player.y + spot.dy, true, spot.phase));
  }
  game.wolves[0].health = 2; // one wolf already bloodied by the axe
  say(game, 'Eyes in the dark — wolves!', false);
  game.log = ['Eyes in the dark — wolves!', 'Campfire lit — its glow keeps the wolves back.', 'Rain moves in with the dark.'];
  game.toasts = [{ text: 'Eyes in the dark — wolves!', left: 3.2 }];
}

/** Afternoon: the craft panel open, a fire and walls standing, a wolf watching. */
function stageCraft(game) {
  startGame(game);
  game.time = 0.35; // afternoon, warm light
  const player = game.player;
  give(game, 16, 8, 6, 2, 0);
  player.faceX = 0;
  player.faceY = -1;
  craft(game, 'campfire');
  player.faceX = 1;
  player.faceY = 0;
  craft(game, 'wall');
  player.faceX = 1;
  player.faceY = 0.4;
  craft(game, 'wall');
  player.faceX = 0;
  player.faceY = 1;
  game.craftOpen = true;
  game.toasts = [{ text: 'Wooden wall raised — wolves cannot pass it.', left: 3.2 }];
  game.wolves.push(createWolf(player.x + 300, player.y - 140, false, 1.3));
  say(game, 'Wooden wall raised — wolves cannot pass it.', false);
  game.log = ['Wooden wall raised — wolves cannot pass it.', 'Campfire lit — its glow keeps the wolves back.'];
}

/**
 * Stage the named scene on a fresh game and return it. Any other name is the
 * title scene: a bright morning world behind the title screen.
 */
export function stageShot(name) {
  const game = createGame(7);
  if (name === 'gather') stageGather(game);
  else if (name === 'night') stageNight(game);
  else if (name === 'craft') stageCraft(game);
  else game.screen = SCREEN_TITLE; // title: fresh world, morning light
  return game;
}
