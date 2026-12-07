// Stellar Drift — boot and the one loop: input is read every frame, the
// world advances in fixed 1/60 s steps, and the renderer paints what is
// there. Screens: title, play, paused, win, game over.
//
// ?seed=N fixes the star system. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import {
  WORLD_W, WORLD_H, FUEL_MAX, ORE_MAX,
  createWorld, update, scannableNear, fieldNear, contextAction, addLog,
} from './world.js';
import {
  createRenderer,
  SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_WIN, SCREEN_OVER,
} from './render.js';
import { createAudio } from './audio.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;
const BEST_KEY = 'stellar-drift-best';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
let seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const minimap = document.getElementById('map');
const statusEl = document.getElementById('status');
const fuelFill = document.getElementById('fuel-fill');
const fuelText = document.getElementById('fuel-text');
const oreText = document.getElementById('ore-text');
const dataText = document.getElementById('data-text');
const surveyText = document.getElementById('survey-text');
const timeText = document.getElementById('time-text');
const logList = document.getElementById('log-list');
const promptEl = document.getElementById('prompt');
const actionBtn = document.getElementById('btn-action');
const muteBtn = document.getElementById('btn-mute');

const audio = createAudio();
const renderer = createRenderer(canvas, minimap);

let world = createWorld(seed);
let screen = SCREEN_TITLE;
let best = readBest();
let lastLogShown = 0;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best time then lasts this visit only.
  }
}

function announce(message) {
  statusEl.textContent = message;
}

function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- input

const keys = new Set();
let pendingScan = false;
let mouseMineUntil = 0;

function inputState() {
  return {
    thrust: keys.has('KeyW') || keys.has('ArrowUp'),
    rotate: (keys.has('KeyA') || keys.has('ArrowLeft') ? -1 : 0) + (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0),
    brake: keys.has('KeyS') || keys.has('ArrowDown'),
    scanPressed: pendingScan,
    interactHeld: keys.has('KeyE') || performance.now() < mouseMineUntil,
    waypoint: world.waypoint,
  };
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  audio.ensure();
  if (e.code === 'Space' && screen === SCREEN_PLAY) pendingScan = true;
  if (e.code === 'Enter' || e.code === 'NumpadEnter') {
    if (screen === SCREEN_TITLE) startGame();
    else if (screen === SCREEN_WIN || screen === SCREEN_OVER) restart();
  }
  if (e.code === 'KeyP' && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) togglePause();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyR' && (screen === SCREEN_WIN || screen === SCREEN_OVER)) restart();
  if (e.code === 'KeyN' && screen === SCREEN_TITLE) {
    seed = Math.floor(Math.random() * 4294967296);
    world = createWorld(seed);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

function cameraOf() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const s = world.ship;
  const cx = Math.max(w / 2, Math.min(WORLD_W - w / 2, s.x));
  const cy = Math.max(h / 2, Math.min(WORLD_H - h / 2, s.y));
  return { x: cx - w / 2, y: cy - h / 2 };
}

function pickTarget(wx, wy) {
  const all = [
    ...world.planets.map((p) => ({ x: p.x, y: p.y, radius: p.radius, ref: p })),
    ...world.anomalies.map((a) => ({ x: a.x, y: a.y, radius: a.radius, ref: a })),
    { x: world.home.x, y: world.home.y, radius: world.home.radius, ref: world.home },
    ...world.depots.map((d) => ({ x: d.x, y: d.y, radius: d.radius, ref: d })),
  ];
  for (const t of all) {
    if (Math.hypot(wx - t.x, wy - t.y) < t.radius + 24) return t;
  }
  return null;
}

canvas.addEventListener('click', (e) => {
  audio.ensure();
  if (screen === SCREEN_TITLE) { startGame(); return; }
  if (screen === SCREEN_PAUSED) { togglePause(); return; }
  if (screen === SCREEN_WIN || screen === SCREEN_OVER) { restart(); return; }
  if (screen !== SCREEN_PLAY) return;
  const cam = cameraOf();
  const wx = e.clientX + cam.x;
  const wy = e.clientY + cam.y;
  const hit = pickTarget(wx, wy);
  if (hit) {
    world.selected = hit.ref;
    world.waypoint = { x: hit.x, y: hit.y };
    audio.play('click');
  } else {
    world.selected = null;
    world.waypoint = { x: wx, y: wy };
  }
});

actionBtn.addEventListener('click', () => {
  audio.ensure();
  const act = contextAction(world);
  if (!act || !act.action) return;
  if (act.action === 'scan') pendingScan = true;
  if (act.action === 'mine') mouseMineUntil = performance.now() + 1500;
});

muteBtn.addEventListener('click', () => toggleMute());

function toggleMute() {
  const muted = audio.toggleMute();
  muteBtn.textContent = muted ? 'Sound: off' : 'Sound: on';
}

function startGame() {
  world = createWorld(seed);
  screen = SCREEN_PLAY;
  lastLogShown = 0;
  keys.clear();
  pendingScan = false;
  audio.play('click');
  announce('Playing. Survey every planet and anomaly, then return home.');
}

function restart() {
  seed = Math.floor(Math.random() * 4294967296);
  world = createWorld(seed);
  screen = SCREEN_PLAY;
  lastLogShown = 0;
  keys.clear();
  pendingScan = false;
  audio.play('click');
  announce('Playing. A new star system awaits.');
}

function togglePause() {
  screen = screen === SCREEN_PLAY ? SCREEN_PAUSED : SCREEN_PLAY;
  announce(screen === SCREEN_PAUSED ? 'Paused.' : 'Playing.');
}

// ---------------------------------------------------------------- HUD

function updateHud() {
  const s = world.ship;
  fuelFill.style.width = `${(s.fuel / FUEL_MAX) * 100}%`;
  fuelFill.classList.toggle('low', s.fuel < 25);
  fuelText.textContent = `Fuel ${Math.round(s.fuel)}`;
  oreText.textContent = `Ore ${s.ore}/${ORE_MAX}`;
  dataText.textContent = `Data ${s.data}`;
  surveyText.textContent = `Survey ${world.surveyed}/${world.total}`;
  timeText.textContent = formatTime(world.time);

  if (world.log.length !== lastLogShown) {
    lastLogShown = world.log.length;
    logList.innerHTML = '';
    for (const entry of world.log.slice(-8).reverse()) {
      const li = document.createElement('li');
      li.textContent = entry.text;
      logList.appendChild(li);
    }
    if (world.log.length > 0) announce(world.log[world.log.length - 1].text);
  }

  const act = contextAction(world);
  if (act) {
    promptEl.textContent = act.label;
    actionBtn.style.display = act.action ? '' : 'none';
    actionBtn.textContent = act.action === 'scan' ? 'Scan' : 'Mine';
  } else {
    promptEl.textContent = screen === SCREEN_PLAY ? 'Click a world to fly there, or steer with W A S D.' : '';
    actionBtn.style.display = 'none';
  }
}

// ---------------------------------------------------------------- loop

function runGame() {
  let last = performance.now();
  let accumulator = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > MAX_FRAME) dt = MAX_FRAME;
    if (screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP) {
        const input = inputState();
        pendingScan = false;
        update(world, input, STEP);
        accumulator -= STEP;
        for (const ev of world.events) audio.play(ev);
        world.events.length = 0;
        if (world.status === 'won') {
          screen = SCREEN_WIN;
          if (best === 0 || world.winStats.time < best) {
            best = Math.round(world.winStats.time);
            saveBest(best);
          }
          announce(`Survey complete in ${formatTime(world.winStats.time)}.`);
        } else if (world.status === 'lost') {
          screen = SCREEN_OVER;
          announce('Out of fuel. The expedition ends here.');
        }
      }
    }
    renderer.draw(world, screen, best, now / 1000);
    updateHud();
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- screenshots

function stageShot(name) {
  if (name === 'play') {
    let done = 0;
    for (const p of world.planets) {
      if (done >= 4) break;
      p.scanned = true;
      world.surveyed += 1;
      world.ship.data += p.dataValue;
      done += 1;
    }
    const target = world.planets.find((p) => !p.scanned);
    world.ship.x = target.x - target.radius - 150;
    world.ship.y = target.y + 40;
    world.ship.angle = 0;
    world.ship.fuel = 62;
    world.ship.ore = 12;
    world.time = 187;
    world.selected = target;
    addLog(world, `Surveyed ${world.planets[0].name} (${world.planets[0].kind}) — +${world.planets[0].dataValue} data.`);
    addLog(world, 'Mined 12 ore from Kessler Drift.');
    addLog(world, 'Fuel low — return to Meridian Gate or a depot.');
    screen = SCREEN_PLAY;
  } else if (name === 'survey') {
    const target = world.planets[2];
    target.scanned = true;
    world.surveyed += 1;
    world.ship.data += target.dataValue;
    world.ship.x = target.x - target.radius - 120;
    world.ship.y = target.y + 30;
    world.ship.angle = 0;
    world.ship.fuel = 74;
    world.ship.ore = 6;
    world.time = 243;
    world.selected = target;
    addLog(world, `Surveyed ${target.name} (${target.kind}) — +${target.dataValue} data.`);
    addLog(world, 'Scan complete — 1 of 12 worlds charted.');
    addLog(world, 'Fuel steady — keep pushing toward the outer rim.');
    screen = SCREEN_PLAY;
  } else if (name === 'hazard') {
    const field = world.anomalies.find((a) => a.kind === 'Asteroid Field');
    world.ship.x = field.x;
    world.ship.y = field.y;
    world.ship.angle = 0.6;
    world.ship.fuel = 41;
    world.ship.ore = 18;
    world.time = 301;
    world.selected = field;
    addLog(world, 'Inside Kessler Drift — mining ore.');
    addLog(world, 'Mined 18 ore from Kessler Drift.');
    addLog(world, 'Fuel low — return to Meridian Gate or a depot.');
    screen = SCREEN_PLAY;
  } else if (name === 'end') {
    for (const p of world.planets) p.scanned = true;
    for (const a of world.anomalies) a.scanned = true;
    world.surveyed = world.total;
    world.ship.data = 214;
    world.ship.ore = 9;
    world.ship.fuel = 38;
    world.status = 'won';
    world.winStats = { time: 412, fuel: 38, ore: 9, data: 214 };
    screen = SCREEN_WIN;
  } else {
    screen = SCREEN_TITLE;
  }
  let painted = 0;
  function paint() {
    renderer.draw(world, screen, best, 1.5);
    updateHud();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

if (shot) stageShot(shot);
else runGame();
