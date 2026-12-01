// Emberfall — input: keyboard state and mouse clicks, translated into game
// actions. It knows the screen layout (HUD slots, craft panel) so a click
// lands on the thing the player meant.
import { VIEW } from './config.js';
import { startGame, restartGame, eat, craft, swing, SCREEN_TITLE, SCREEN_OVER } from './game.js';

const SLOT_KEYS = { Digit1: 'wood', Digit2: 'stone', Digit3: 'berry', Digit4: 'meat', Digit5: 'meal' };
const CRAFT_KEYS = { Digit1: 'campfire', Digit2: 'wall', Digit3: 'meal' };

/** Fresh input state: which keys are held, where the mouse is. */
export function createInput() {
  return {
    keys: new Set(),
    mouse: { x: 0, y: 0, down: false },
  };
}

/** Movement vector from the held keys, -1..1 on each axis. */
export function moveVector(input) {
  const k = input.keys;
  const x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
  const y = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
  return { x, y };
}

/** Is the gather key held? */
export function gatherHeld(input) {
  return input.keys.has('KeyE') || input.mouse.down;
}

/**
 * One key press (not a hold): menus, crafting, eating, pausing. Returns true
 * when the press was consumed as a menu action rather than a game action.
 */
export function handleKeyDown(game, input, code) {
  if (input.keys.has(code)) return false; // ignore key auto-repeat
  input.keys.add(code);
  if (game.screen === SCREEN_TITLE) {
    if (code === 'Enter' || code === 'Space') startGame(game);
    return true;
  }
  if (game.screen === SCREEN_OVER) {
    if (code === 'KeyR' || code === 'Enter') restartGame(game);
    return true;
  }
  if (code === 'KeyP' || code === 'Escape') {
    game.paused = !game.paused;
    return true;
  }
  if (game.paused) return true;
  if (code === 'KeyC') {
    game.craftOpen = !game.craftOpen;
    return true;
  }
  if (game.craftOpen && CRAFT_KEYS[code]) {
    craft(game, CRAFT_KEYS[code]);
    return true;
  }
  if (SLOT_KEYS[code]) {
    const kind = SLOT_KEYS[code];
    if (kind === 'berry' || kind === 'meat' || kind === 'meal') eat(game, kind);
    return true;
  }
  if (code === 'KeyQ') {
    if (!eat(game, 'berry')) eat(game, 'meat');
    return true;
  }
  if (code === 'Space') {
    swing(game);
    return true;
  }
  return false;
}

export function handleKeyUp(input, code) {
  input.keys.delete(code);
}

/** Inventory slot rectangles, in canvas pixels (must match render.js). */
function slotRects() {
  const rects = [];
  let sx = 14;
  const sy = VIEW.height - 52;
  for (let i = 0; i < 5; i += 1) {
    rects.push({ x: sx, y: sy, w: 46, h: 46 });
    sx += 52;
  }
  return rects;
}

/** Craft panel recipe rectangles, in canvas pixels (must match render.js). */
function craftRects() {
  const x = VIEW.width - 300;
  const y = 56;
  const rects = [];
  let ry = y + 34;
  for (let i = 0; i < 3; i += 1) {
    rects.push({ x: x + 10, y: ry, w: 266, h: 46 });
    ry += 52;
  }
  return rects;
}

function inside(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

/**
 * A mouse click: on the title screen it starts the game; in play it eats
 * from a clicked inventory slot, crafts from a clicked recipe, or aims the
 * axe (and the gather) at the clicked world point.
 */
export function handleClick(game, input, x, y, worldPoint) {
  input.mouse.x = x;
  input.mouse.y = y;
  if (game.screen === SCREEN_TITLE) {
    startGame(game);
    return;
  }
  if (game.screen === SCREEN_OVER) {
    restartGame(game);
    return;
  }
  if (game.paused) return;
  const slots = slotRects();
  const kinds = ['wood', 'stone', 'berry', 'meat', 'meal'];
  for (let i = 0; i < slots.length; i += 1) {
    if (inside(slots[i], x, y)) {
      if (kinds[i] === 'berry' || kinds[i] === 'meat' || kinds[i] === 'meal') eat(game, kinds[i]);
      return;
    }
  }
  if (game.craftOpen) {
    const rects = craftRects();
    const keys = ['campfire', 'wall', 'meal'];
    for (let i = 0; i < rects.length; i += 1) {
      if (inside(rects[i], x, y)) {
        craft(game, keys[i]);
        return;
      }
    }
  }
  // Aim at the click: face it, and swing if a wolf is near that way.
  const player = game.player;
  const dx = worldPoint.x - player.x;
  const dy = worldPoint.y - player.y;
  const len = Math.hypot(dx, dy) || 1;
  player.faceX = dx / len;
  player.faceY = dy / len;
  swing(game);
}
