// Emberfall — tuning and world constants. One file, one job: every number the
// game balances on lives here, so a balance change touches nothing else.
export const VIEW = { width: 1280, height: 480 };
export const WORLD = { width: 2400, height: 1600, tile: 40 };
export const DAY_LENGTH = 150; // seconds for one full day+night cycle
export const DAY_FRACTION = 0.55; // of the cycle that is daylight
export const DUSK_FRACTION = 0.65; // day ends, night begins
export const DAWN_FRACTION = 0.95; // night ends, day begins

export const PLAYER = {
  radius: 14,
  speed: 165, // px per second
  maxHealth: 100,
  maxHunger: 100,
  hungerDrainPerSec: 100 / 260, // empty stomach after ~4.3 minutes
  starveDamagePerSec: 2.5,
  regenPerSec: 1.6, // only while well fed and unhurt recently
  regenHungerAbove: 50,
  axeDamage: 1,
  axeRange: 62,
  axeArc: 1.15, // radians either side of aim
  axeCooldown: 0.38,
  gatherRange: 74,
  gatherSecondsPerHit: 0.55,
};

export const WOLF = {
  radius: 15,
  speed: 118,
  nightSpeed: 138,
  maxHealth: 3,
  damage: 12,
  attackCooldown: 1.1,
  attackRange: 34,
  senseRange: 460,
  nightSenseRange: 640,
  meatDrop: 2,
};

export const NODE = {
  treeHits: 3,
  rockHits: 3,
  bushHits: 2,
  woodPerHit: 2,
  stonePerHit: 2,
  berryPerHit: 2,
};

export const RECIPES = {
  campfire: { name: 'Campfire', wood: 5, stone: 3, berry: 0, meat: 0, meal: 0, blurb: 'Warm light. Wolves keep their distance.' },
  wall: { name: 'Wooden Wall', wood: 4, stone: 0, berry: 0, meat: 0, meal: 0, blurb: 'Blocks wolves. Spend wood to buy safety.' },
  meal: { name: 'Berry Meal', wood: 0, stone: 0, berry: 3, meat: 0, meal: 0, blurb: 'Restores 40 hunger, 10 health.' },
};

export const FOOD = {
  berry: { hunger: 18, health: 0 },
  meat: { hunger: 26, health: 0 },
  meal: { hunger: 40, health: 10 },
};

export const CAMPFIRE = { lightRadius: 190, wolfKeepOut: 110, healPerSec: 1.2 };
export const WALL = { width: 46, height: 46 };
