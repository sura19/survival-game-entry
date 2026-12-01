// Emberfall — bootstrap: the canvas, the fixed-step loop, and the ?shot=
// scenes. In normal play the loop runs live; in a shot scene the state is
// staged once and rendered frozen, so a screenshot is byte-stable.
import { VIEW } from './config.js';
import { createGame, stepGame, SCREEN_TITLE } from './game.js';
import { render } from './render.js';
import { createInput, moveVector, gatherHeld, handleKeyDown, handleKeyUp, handleClick } from './input.js';
import { stageShot } from './shots.js';
import { cameraFor } from './game.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 7) || 7;

const FIXED_TICK = 12000; // frozen frame time for staged shots, in ms

if (shotName) {
  // A staged scene: render one frozen frame and stop. No loop, no input,
  // nothing moves — the screenshot is the same every run.
  const game = stageShot(shotName);
  render(game, ctx, FIXED_TICK);
  document.title = `Emberfall — ${shotName}`;
} else {
  const game = createGame(seed);
  const input = createInput();
  // Handle for local play-testing only (read by the Playwright test script).
  window.__emberfall = game;
  let last = performance.now();

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    handleKeyDown(game, input, event.code);
  });
  window.addEventListener('keyup', (event) => handleKeyUp(input, event.code));
  canvas.addEventListener('mousedown', (event) => {
    input.mouse.down = true;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * VIEW.width;
    const y = ((event.clientY - rect.top) / rect.height) * VIEW.height;
    const cam = cameraFor(game);
    handleClick(game, input, x, y, { x: x + cam.x, y: y + cam.y });
  });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    game.gatherHeld = gatherHeld(input);
    stepGame(game, dt, moveVector(input));
    render(game, ctx, now);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.title = 'Emberfall — a survival game';
}
