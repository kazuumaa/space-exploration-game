// Stellar Drift — world: a procedurally generated star system and the rules
// that run inside it. No DOM, no network: pure state plus a fixed-step
// update. The entry point (main.js) owns input, rendering and sound and
// passes a plain input object in each step.

export const WORLD_W = 2600;
export const WORLD_H = 1800;
export const FUEL_MAX = 100;
export const ORE_MAX = 40;
export const SCAN_TIME = 1.2;

const THRUST = 250;
const ROT_SPEED = 3.4;
const MAX_SPEED = 330;
const DRAG = 0.1;
const THRUST_DRAIN = 2.4;
const SCAN_COST = 3;
const SCAN_RANGE_PAD = 120;
const REFUEL_RATE = 22;
const REFINE_EVERY = 2;
const REFINE_ORE = 5;
const REFINE_FUEL = 25;
const MINE_EVERY = 0.7;

const NAME_A = ['Zor', 'Kel', 'Thal', 'Mir', 'Vex', 'Ond', 'Sar', 'Nyx', 'Bel', 'Dra', 'Fen', 'Quil'];
const NAME_B = ['ath', 'ion', 'ara', 'eth', 'or', 'is', 'ul', 'an', 'ea', 'ova'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

const PLANET_KINDS = [
  { kind: 'Lava', color: '#e25822', dark: '#7a2c0e', data: 18 },
  { kind: 'Ocean', color: '#2f7fe0', dark: '#123f7a', data: 22 },
  { kind: 'Jungle', color: '#3fae5a', dark: '#14532a', data: 20 },
  { kind: 'Desert', color: '#d9a441', dark: '#7a5a17', data: 14 },
  { kind: 'Ice', color: '#a8d8e8', dark: '#4a7a8c', data: 16 },
  { kind: 'Rocky', color: '#9a8a7a', dark: '#4a4038', data: 12 },
  { kind: 'Gas Giant', color: '#b678d8', dark: '#5b2a7a', data: 24 },
  { kind: 'Swamp', color: '#7a8c3f', dark: '#3a4420', data: 15 },
];

/** mulberry32: a small seeded generator, so one seed makes one system. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function planetName(rng) {
  return `${pick(rng, NAME_A)}${pick(rng, NAME_B)} ${pick(rng, ROMAN)}`;
}

function farEnough(x, y, placed, minDist) {
  for (const p of placed) {
    const dx = p.x - x;
    const dy = p.y - y;
    if (dx * dx + dy * dy < minDist * minDist) return false;
  }
  return true;
}

/**
 * Build a fresh star system. `seed` fixes the map; every call with a new
 * seed makes a new one. Returns the whole mutable game state.
 */
export function createWorld(seed) {
  const rng = createRandom(seed);
  const home = { x: 320, y: 900, radius: 52, name: 'Meridian Gate' };
  const placed = [{ x: home.x, y: home.y }];

  const planets = PLANET_KINDS.map((k, i) => {
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 200; tries++) {
      x = 160 + rng() * (WORLD_W - 320);
      y = 160 + rng() * (WORLD_H - 320);
      if (farEnough(x, y, placed, 300)) break;
    }
    placed.push({ x, y });
    const radius = 26 + rng() * 34;
    const spots = [];
    for (let s = 0; s < 14; s++) {
      spots.push({ a: rng() * Math.PI * 2, d: rng() * 0.75, r: 2 + rng() * 5 });
    }
    return {
      id: `planet-${i}`,
      name: planetName(rng),
      kind: k.kind,
      color: k.color,
      dark: k.dark,
      x,
      y,
      radius,
      dataValue: k.data,
      scanned: false,
      spots,
      ring: k.kind === 'Gas Giant',
    };
  });

  const anomalyDefs = [
    { kind: 'Derelict Station', name: 'SS Vagabond', data: 28, radius: 44 },
    { kind: 'Ancient Monolith', name: 'The Pale Slab', data: 30, radius: 40 },
    { kind: 'Asteroid Field', name: 'Kessler Drift', data: 0, radius: 110, oreLeft: 20 },
    { kind: 'Nebula Bloom', name: 'Marrow Nebula', data: 26, radius: 90 },
  ];
  const anomalies = anomalyDefs.map((def, i) => {
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 200; tries++) {
      x = 160 + rng() * (WORLD_W - 320);
      y = 160 + rng() * (WORLD_H - 320);
      if (farEnough(x, y, placed, 320)) break;
    }
    placed.push({ x, y });
    const rocks = [];
    if (def.kind === 'Asteroid Field') {
      for (let r = 0; r < 16; r++) {
        rocks.push({ a: rng() * Math.PI * 2, d: rng() * 0.9, r: 5 + rng() * 12, spin: rng() * Math.PI * 2 });
      }
    }
    return { id: `anomaly-${i}`, ...def, x, y, scanned: false, rocks };
  });

  const depots = [];
  for (let i = 0; i < 2; i++) {
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 200; tries++) {
      x = 160 + rng() * (WORLD_W - 320);
      y = 160 + rng() * (WORLD_H - 320);
      if (farEnough(x, y, placed, 300)) break;
    }
    placed.push({ x, y });
    depots.push({ x, y, radius: 34, name: i === 0 ? 'Depot Halo' : 'Depot Lantern' });
  }

  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    const layerStars = [];
    const count = 90 - layer * 20;
    for (let s = 0; s < count; s++) {
      layerStars.push({
        x: rng() * WORLD_W,
        y: rng() * WORLD_H,
        r: 0.6 + rng() * (1.6 - layer * 0.4),
        tw: rng() * Math.PI * 2,
      });
    }
    stars.push(layerStars);
  }
  const nebulae = [];
  for (let i = 0; i < 5; i++) {
    nebulae.push({
      x: rng() * WORLD_W,
      y: rng() * WORLD_H,
      r: 260 + rng() * 320,
      color: pick(rng, ['#27306b', '#4b2350', '#123f4a', '#3a2a10']),
    });
  }

  return {
    seed,
    time: 0,
    status: 'playing',
    winStats: null,
    loseReason: null,
    ship: { x: home.x + 130, y: home.y, vx: 0, vy: 0, angle: 0, fuel: FUEL_MAX, ore: 0, data: 0 },
    home,
    depots,
    planets,
    anomalies,
    stars,
    nebulae,
    log: [],
    events: [],
    particles: [],
    scan: null,
    mineTimer: 0,
    refineTimer: 0,
    docked: null,
    dockLogged: false,
    selected: null,
    waypoint: null,
    surveyed: 0,
    total: planets.length + anomalies.length,
    lowFuelWarned: false,
    thrusting: false,
  };
}

/** Append a line to the discovery log (newest kept, oldest dropped). */
export function addLog(world, text) {
  world.log.push({ text, t: world.time });
  if (world.log.length > 40) world.log.shift();
}

function addEvent(world, type) {
  world.events.push(type);
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The nearest scannable object in range of the ship, or null. */
export function scannableNear(world) {
  const s = world.ship;
  let best = null;
  let bestD = Infinity;
  for (const p of world.planets) {
    if (p.scanned) continue;
    const d = dist(s.x, s.y, p.x, p.y) - p.radius;
    if (d < SCAN_RANGE_PAD && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  for (const a of world.anomalies) {
    if (a.scanned || a.kind === 'Asteroid Field') continue;
    const d = dist(s.x, s.y, a.x, a.y) - a.radius;
    if (d < SCAN_RANGE_PAD && d < bestD) {
      best = a;
      bestD = d;
    }
  }
  return best;
}

/** The asteroid field the ship is inside, or null. */
export function fieldNear(world) {
  const s = world.ship;
  for (const a of world.anomalies) {
    if (a.kind !== 'Asteroid Field') continue;
    if (dist(s.x, s.y, a.x, a.y) < a.radius) return a;
  }
  return null;
}

function burst(world, x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.6);
    world.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.4, max: 0.9, color, r: 1.5 + Math.random() * 2 });
  }
}

/**
 * One fixed step (dt seconds). `input` is a plain object:
 * { thrust, rotate (-1/0/1), brake, scanPressed, interactHeld, waypoint }.
 * The world never touches the DOM.
 */
export function update(world, input, dt) {
  if (world.status !== 'playing') {
    updateParticles(world, dt);
    return;
  }
  world.time += dt;
  const ship = world.ship;
  world.thrusting = false;

  // --- steering: manual rotation, or autopilot toward the waypoint
  let wantThrust = input.thrust;
  if (world.waypoint && !input.thrust && input.rotate === 0) {
    const dx = world.waypoint.x - ship.x;
    const dy = world.waypoint.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d < 36) {
      world.waypoint = null;
    } else {
      const want = Math.atan2(dy, dx);
      let diff = want - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ship.angle += Math.max(-ROT_SPEED * dt, Math.min(ROT_SPEED * dt, diff));
      if (Math.abs(diff) < 0.6) wantThrust = true;
    }
  } else if (input.rotate !== 0) {
    ship.angle += input.rotate * ROT_SPEED * dt;
    world.waypoint = null;
  }

  // --- thrust, drag, brake
  if (wantThrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * THRUST * dt;
    ship.vy += Math.sin(ship.angle) * THRUST * dt;
    ship.fuel = Math.max(0, ship.fuel - THRUST_DRAIN * dt);
    world.thrusting = true;
    const bx = ship.x - Math.cos(ship.angle) * 16;
    const by = ship.y - Math.sin(ship.angle) * 16;
    world.particles.push({
      x: bx, y: by,
      vx: -Math.cos(ship.angle) * 90 + (Math.random() - 0.5) * 30,
      vy: -Math.sin(ship.angle) * 90 + (Math.random() - 0.5) * 30,
      life: 0.35, max: 0.35, color: '#ffb347', r: 2 + Math.random() * 2,
    });
  }
  const drag = Math.max(0, 1 - DRAG * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  if (input.brake) {
    const b = Math.max(0, 1 - 2.4 * dt);
    ship.vx *= b;
    ship.vy *= b;
  }
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > MAX_SPEED) {
    ship.vx = (ship.vx / speed) * MAX_SPEED;
    ship.vy = (ship.vy / speed) * MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // --- world bounds: soft bounce
  if (ship.x < 20) { ship.x = 20; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD_W - 20) { ship.x = WORLD_W - 20; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 20) { ship.y = 20; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD_H - 20) { ship.y = WORLD_H - 20; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // --- planet collisions: bounce off, no damage
  for (const p of world.planets) {
    const d = dist(ship.x, ship.y, p.x, p.y);
    const min = p.radius + 14;
    if (d < min && d > 0) {
      const nx = (ship.x - p.x) / d;
      const ny = (ship.y - p.y) / d;
      ship.x = p.x + nx * min;
      ship.y = p.y + ny * min;
      const dot = ship.vx * nx + ship.vy * ny;
      if (dot < 0) {
        ship.vx -= 1.6 * dot * nx;
        ship.vy -= 1.6 * dot * ny;
      }
    }
  }

  // --- docking: home station and fuel depots refuel the ship
  let docked = null;
  if (dist(ship.x, ship.y, world.home.x, world.home.y) < world.home.radius + 46) docked = 'home';
  else {
    for (const dep of world.depots) {
      if (dist(ship.x, ship.y, dep.x, dep.y) < dep.radius + 46) { docked = 'depot'; break; }
    }
  }
  if (docked && !world.docked) {
    addLog(world, docked === 'home' ? 'Docked at Meridian Gate — refueling.' : 'Docked at fuel depot — refueling.');
    addEvent(world, 'dock');
  }
  if (!docked && world.docked) addLog(world, 'Undocked.');
  world.docked = docked;
  if (docked) {
    ship.fuel = Math.min(FUEL_MAX, ship.fuel + REFUEL_RATE * dt);
    if (docked === 'home' && ship.ore > 0 && ship.fuel < FUEL_MAX) {
      world.refineTimer += dt;
      if (world.refineTimer >= REFINE_EVERY) {
        world.refineTimer = 0;
        const oreUsed = Math.min(REFINE_ORE, ship.ore);
        const fuelMade = Math.min(REFINE_FUEL, FUEL_MAX - ship.fuel);
        ship.ore -= oreUsed;
        ship.fuel = Math.min(FUEL_MAX, ship.fuel + fuelMade);
        addLog(world, `Refined ${oreUsed} ore into ${Math.round(fuelMade)} fuel.`);
        addEvent(world, 'refine');
      }
    } else {
      world.refineTimer = 0;
    }
  }

  // --- scanning: Space starts a channel on the nearest scannable object
  if (input.scanPressed && !world.scan) {
    const target = scannableNear(world);
    if (target && ship.fuel >= SCAN_COST) {
      ship.fuel -= SCAN_COST;
      world.scan = { target, progress: 0 };
      addEvent(world, 'scan-start');
    }
  }
  if (world.scan) {
    const t = world.scan.target;
    const d = dist(ship.x, ship.y, t.x, t.y) - t.radius;
    if (d > SCAN_RANGE_PAD + 30) {
      world.scan = null;
      addLog(world, 'Scan interrupted — out of range.');
    } else {
      world.scan.progress += dt / SCAN_TIME;
      if (world.scan.progress >= 1) {
        t.scanned = true;
        ship.data += t.dataValue;
        world.surveyed += 1;
        burst(world, t.x, t.y, '#7fe0ff', 22, 130);
        addLog(world, `Surveyed ${t.name} (${t.kind}) — +${t.dataValue} data.`);
        addEvent(world, 'scan-done');
        world.scan = null;
        if (world.surveyed === world.total) {
          addLog(world, 'Survey complete — return to Meridian Gate to file it.');
          addEvent(world, 'discover');
        }
      }
    }
  }

  // --- mining: hold E inside the asteroid field
  const field = fieldNear(world);
  if (input.interactHeld && field && field.oreLeft > 0 && ship.ore < ORE_MAX) {
    world.mineTimer += dt;
    if (world.mineTimer >= MINE_EVERY) {
      world.mineTimer = 0;
      field.oreLeft -= 1;
      ship.ore += 1;
      burst(world, ship.x, ship.y, '#c9a86a', 5, 60);
      addEvent(world, 'mine');
      if (field.oreLeft === 0) addLog(world, 'Kessler Drift mined out.');
    }
  } else {
    world.mineTimer = 0;
  }

  // --- low fuel warning
  if (ship.fuel < 25 && !world.lowFuelWarned) {
    world.lowFuelWarned = true;
    addLog(world, 'Fuel low — return to Meridian Gate or a depot.');
    addEvent(world, 'warn');
  } else if (ship.fuel > 40) {
    world.lowFuelWarned = false;
  }

  // --- win / lose
  if (world.surveyed === world.total && world.docked === 'home') {
    world.status = 'won';
    world.winStats = {
      time: world.time,
      fuel: Math.round(ship.fuel),
      ore: ship.ore,
      data: ship.data,
    };
    addLog(world, 'Survey filed at Meridian Gate. Expedition complete.');
    addEvent(world, 'win');
  } else if (ship.fuel <= 0 && !world.docked) {
    world.status = 'lost';
    world.loseReason = 'Out of fuel — the Drift goes dark.';
    addEvent(world, 'lose');
  }

  updateParticles(world, dt);
}

function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
}

/**
 * The one-line hint for the contextual action button / prompt line:
 * what the player can do right now.
 */
export function contextAction(world) {
  if (world.status !== 'playing') return null;
  if (world.scan) return { label: 'Scanning…', action: null };
  if (world.docked === 'home') {
    if (world.ship.ore > 0 && world.ship.fuel < FUEL_MAX) return { label: 'Refining ore into fuel…', action: null };
    if (world.ship.fuel < FUEL_MAX) return { label: 'Refueling…', action: null };
    if (world.surveyed === world.total) return { label: 'Survey filed', action: null };
    return { label: 'Tanks full', action: null };
  }
  if (world.docked === 'depot') return { label: 'Refueling…', action: null };
  const field = fieldNear(world);
  if (field && field.oreLeft > 0 && world.ship.ore < ORE_MAX) {
    return { label: `Mine ore (${field.oreLeft} left)`, action: 'mine' };
  }
  const target = scannableNear(world);
  if (target) return { label: `Scan ${target.name}`, action: 'scan' };
  return null;
}
