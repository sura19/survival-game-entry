// Emberfall — the world: terrain tiles, the pond, resource nodes (trees, rocks,
// berry bushes) and the things the player builds (campfires, walls). It owns
// generation from a seed and the collision tests the game asks about.
import { WORLD, NODE, WALL } from './config.js';
import { mulberry32, randFloat, randInt } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';

/** A patch of ground that is not plain grass: dirt, meadow or flowers. */
function makePatches(rng) {
  const patches = [];
  const kinds = ['dirt', 'meadow', 'flowers', 'dirt', 'meadow'];
  for (let i = 0; i < 26; i += 1) {
    patches.push({
      kind: kinds[i % kinds.length],
      x: randFloat(rng, 60, WORLD.width - 260),
      y: randFloat(rng, 60, WORLD.height - 220),
      w: randFloat(rng, 120, 300),
      h: randFloat(rng, 90, 220),
    });
  }
  return patches;
}

/** One resource node: a tree to chop, a rock to mine, a bush to pick. */
function makeNode(rng, kind, x, y) {
  const hits = kind === KIND_TREE ? NODE.treeHits : kind === KIND_ROCK ? NODE.rockHits : NODE.bushHits;
  return {
    kind, x, y, hits, maxHits: hits,
    radius: kind === KIND_TREE ? 20 : kind === KIND_ROCK ? 22 : 18,
    sway: randFloat(rng, 0, Math.PI * 2), // phase for the idle sway drawing
  };
}

function scatterNodes(rng, pond) {
  const nodes = [];
  const clearOfPond = (x, y, r) => {
    const dx = x - pond.x;
    const dy = y - pond.y;
    return Math.hypot(dx, dy) > pond.r + r + 30;
  };
  const clearOfSpawn = (x, y) => Math.hypot(x - WORLD.width / 2, y - WORLD.height / 2) > 170;
  let guard = 0;
  while (nodes.length < 78 && guard < 900) {
    guard += 1;
    const x = randFloat(rng, 70, WORLD.width - 70);
    const y = randFloat(rng, 70, WORLD.height - 70);
    const kind = nodes.length % 10 < 4 ? KIND_TREE : nodes.length % 10 < 7 ? KIND_ROCK : KIND_BUSH;
    const radius = kind === KIND_TREE ? 20 : kind === KIND_ROCK ? 22 : 18;
    if (!clearOfPond(x, y, radius) || !clearOfSpawn(x, y)) continue;
    if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 74)) continue;
    nodes.push(makeNode(rng, kind, x, y));
  }
  return nodes;
}

/** Build a fresh world from a seed. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const pond = { x: randFloat(rng, 420, 900), y: randFloat(rng, 900, 1250), r: randFloat(rng, 130, 180) };
  return {
    seed,
    patches: makePatches(rng),
    pond,
    nodes: scatterNodes(rng, pond),
    campfires: [], // {x, y, lit}
    walls: [], // {x, y} axis-aligned squares
    flowers: Array.from({ length: 90 }, () => ({
      x: randFloat(rng, 30, WORLD.width - 30),
      y: randFloat(rng, 30, WORLD.height - 30),
      hue: randInt(rng, 0, 2),
    })),
    tufts: Array.from({ length: 160 }, () => ({
      x: randFloat(rng, 20, WORLD.width - 20),
      y: randFloat(rng, 20, WORLD.height - 20),
      lean: randFloat(rng, -0.4, 0.4),
    })),
  };
}

/** The nearest living node of any kind within `range` of a point, or null. */
export function nearestNode(world, x, y, range) {
  let best = null;
  let bestDist = range;
  for (const node of world.nodes) {
    if (node.hits <= 0) continue;
    const d = Math.hypot(node.x - x, node.y - y) - node.radius;
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

/** Is a circle at (x, y) with radius r blocked by terrain or structures? */
export function isBlocked(world, x, y, r) {
  if (x < r + 8 || y < r + 8 || x > WORLD.width - r - 8 || y > WORLD.height - r - 8) return true;
  const dx = x - world.pond.x;
  const dy = y - world.pond.y;
  if (Math.hypot(dx, dy) < world.pond.r + r - 6) return true;
  for (const node of world.nodes) {
    if (node.hits <= 0) continue;
    if (node.kind === KIND_BUSH) continue; // bushes are soft: walk through, pick from
    if (Math.hypot(node.x - x, node.y - y) < node.radius + r - 4) return true;
  }
  for (const wall of world.walls) {
    const cx = Math.max(wall.x - WALL.width / 2, Math.min(x, wall.x + WALL.width / 2));
    const cy = Math.max(wall.y - WALL.height / 2, Math.min(y, wall.y + WALL.height / 2));
    if (Math.hypot(x - cx, y - cy) < r) return true;
  }
  for (const fire of world.campfires) {
    if (Math.hypot(fire.x - x, fire.y - y) < 20 + r - 6) return true;
  }
  return false;
}

/** Slide a circle move along x then y, stopping at blockers. Returns the new point. */
export function moveCircle(world, x, y, r, dx, dy) {
  let nx = x;
  let ny = y;
  if (!isBlocked(world, x + dx, y, r)) nx = x + dx;
  if (!isBlocked(world, nx, y + dy, r)) ny = y + dy;
  return { x: nx, y: ny };
}

/** Add a campfire at a free spot near (x, y); returns the fire or null. */
export function placeCampfire(world, x, y) {
  const spot = findFreeSpot(world, x, y, 26);
  if (!spot) return null;
  const fire = { x: spot.x, y: spot.y, lit: true };
  world.campfires.push(fire);
  return fire;
}

/** Add a wall at a free spot near (x, y); returns the wall or null. */
export function placeWall(world, x, y) {
  const spot = findFreeSpot(world, x, y, 30);
  if (!spot) return null;
  const wall = { x: spot.x, y: spot.y };
  world.walls.push(wall);
  return wall;
}

/** The nearest unblocked point to (x, y) within a small search, or null. */
function findFreeSpot(world, x, y, r) {
  for (let ring = 0; ring < 6; ring += 1) {
    for (let a = 0; a < 8; a += 1) {
      const angle = (a / 8) * Math.PI * 2 + ring * 0.4;
      const px = x + Math.cos(angle) * ring * 34;
      const py = y + Math.sin(angle) * ring * 34;
      if (!isBlocked(world, px, py, r)) return { x: px, y: py };
    }
  }
  return null;
}
