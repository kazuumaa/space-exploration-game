// Stellar Drift — renderer: everything the player sees, painted on canvas.
// No images, no assets: every planet, ship and station is drawn from shapes.

import { WORLD_W, WORLD_H } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

export function createRenderer(canvas, minimap) {
  const ctx = canvas.getContext('2d');
  const mapCtx = minimap ? minimap.getContext('2d') : null;

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (minimap) {
      minimap.width = 190 * dpr;
      minimap.height = 132 * dpr;
      mapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return { w, h };
  }

  function camera(world, w, h) {
    const s = world.ship;
    const cx = Math.max(w / 2, Math.min(WORLD_W - w / 2, s.x));
    const cy = Math.max(h / 2, Math.min(WORLD_H - h / 2, s.y));
    return { x: cx - w / 2, y: cy - h / 2 };
  }

  function drawStars(world, cam, w, h, time) {
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, w, h);
    for (const neb of world.nebulae) {
      const nx = neb.x - cam.x;
      const ny = neb.y - cam.y;
      if (nx < -neb.r || nx > w + neb.r || ny < -neb.r || ny > h + neb.r) continue;
      const g = ctx.createRadialGradient(nx, ny, 0, nx, ny, neb.r);
      g.addColorStop(0, neb.color + '55');
      g.addColorStop(1, neb.color + '00');
      ctx.fillStyle = g;
      ctx.fillRect(nx - neb.r, ny - neb.r, neb.r * 2, neb.r * 2);
    }
    const factors = [0.25, 0.5, 0.8];
    world.stars.forEach((layer, li) => {
      const f = factors[li];
      for (const st of layer) {
        const sx = (((st.x - cam.x * f) % WORLD_W) + WORLD_W) % WORLD_W;
        const sy = (((st.y - cam.y * f) % WORLD_H) + WORLD_H) % WORLD_H;
        if (sx > w || sy > h) continue;
        const tw = 0.55 + 0.45 * Math.sin(time * 1.5 + st.tw);
        ctx.globalAlpha = tw * (0.5 + li * 0.2);
        ctx.fillStyle = '#dfe8ff';
        ctx.fillRect(sx, sy, st.r, st.r);
      }
    });
    ctx.globalAlpha = 1;
  }

  function drawPlanet(p, time) {
    const g = ctx.createRadialGradient(p.x - p.radius * 0.35, p.y - p.radius * 0.35, p.radius * 0.1, p.x, p.y, p.radius);
    g.addColorStop(0, p.color);
    g.addColorStop(1, p.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (const s of p.spots) {
      const sx = p.x + Math.cos(s.a) * s.d * p.radius;
      const sy = p.y + Math.sin(s.a) * s.d * p.radius;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (p.ring) {
      ctx.strokeStyle = 'rgba(220,190,255,0.55)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.radius * 1.55, p.radius * 0.42, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = p.scanned ? 'rgba(127,224,255,0.9)' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = p.scanned ? 2 : 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + 3, 0, Math.PI * 2);
    ctx.stroke();
    label(p.x, p.y - p.radius - 12, `${p.name} · ${p.kind}`, p.scanned ? '#7fe0ff' : '#cfd8ea');
    if (p.scanned) label(p.x, p.y - p.radius - 28, 'SURVEYED', '#7fe0ff');
  }

  function drawAnomaly(a, time) {
    if (a.kind === 'Derelict Station') {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(0.5);
      ctx.fillStyle = '#5a6272';
      ctx.fillRect(-26, -8, 52, 16);
      ctx.fillStyle = '#39404d';
      ctx.fillRect(-34, -4, 12, 8);
      ctx.fillRect(22, -4, 12, 8);
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(-6, -3, 4, 6);
      ctx.restore();
    } else if (a.kind === 'Ancient Monolith') {
      const pulse = 0.5 + 0.5 * Math.sin(time * 2);
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(-0.12);
      ctx.fillStyle = '#1c2030';
      ctx.fillRect(-12, -34, 24, 68);
      ctx.strokeStyle = `rgba(127,224,255,${0.35 + pulse * 0.5})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(-12, -34, 24, 68);
      ctx.fillStyle = `rgba(127,224,255,${0.5 + pulse * 0.5})`;
      ctx.fillRect(-6, -18, 12, 3);
      ctx.fillRect(-6, -6, 12, 3);
      ctx.fillRect(-6, 6, 12, 3);
      ctx.restore();
    } else if (a.kind === 'Asteroid Field') {
      for (const r of a.rocks) {
        const rx = a.x + Math.cos(r.a) * r.d * a.radius;
        const ry = a.y + Math.sin(r.a) * r.d * a.radius;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(r.spin + time * 0.05);
        ctx.fillStyle = '#8a7f6d';
        ctx.beginPath();
        ctx.moveTo(-r.r, -r.r * 0.6);
        ctx.lineTo(0, -r.r);
        ctx.lineTo(r.r, -r.r * 0.4);
        ctx.lineTo(r.r * 0.7, r.r * 0.8);
        ctx.lineTo(-r.r * 0.6, r.r * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(201,168,106,0.35)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.2);
      const g = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, a.radius);
      g.addColorStop(0, `rgba(255,120,200,${0.25 + pulse * 0.2})`);
      g.addColorStop(1, 'rgba(255,120,200,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    if (a.kind !== 'Asteroid Field') {
      label(a.x, a.y - a.radius - 12, `${a.name} · ${a.kind}`, a.scanned ? '#7fe0ff' : '#cfd8ea');
      if (a.scanned) label(a.x, a.y - a.radius - 28, 'SURVEYED', '#7fe0ff');
    } else {
      label(a.x, a.y - a.radius - 12, `${a.name} · ${a.oreLeft} ore left`, '#d9c08a');
    }
  }

  function drawStation(x, y, radius, name, time) {
    ctx.strokeStyle = '#8fd6ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + time * 0.15;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * radius * 0.55, y + Math.sin(a) * radius * 0.55);
      ctx.lineTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
      ctx.stroke();
    }
    const blink = Math.sin(time * 3) > 0;
    ctx.fillStyle = blink ? '#ffd166' : '#8a6d2f';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    label(x, y - radius - 12, name, '#8fd6ff');
  }

  function drawShip(world, time) {
    const s = world.ship;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    if (world.thrusting) {
      const flick = 14 + Math.random() * 10;
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(-12, -5);
      ctx.lineTo(-12 - flick, 0);
      ctx.lineTo(-12, 5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#e8eef7';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, -10);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-12, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2f7fe0';
    ctx.beginPath();
    ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (world.scan) {
      const p = world.scan.progress;
      ctx.strokeStyle = '#7fe0ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 26 + p * 30, 0, Math.PI * 2);
      ctx.globalAlpha = 1 - p;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#7fe0ff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 24, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
      ctx.stroke();
    }
  }

  function label(x, y, text, color) {
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(3,6,12,0.7)';
    const w = ctx.measureText(text).width;
    ctx.fillRect(x - w / 2 - 4, y - 11, w + 8, 16);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y + 1);
  }

  function drawWaypoint(world) {
    const wp = world.waypoint;
    if (!wp) return;
    ctx.strokeStyle = 'rgba(255,209,102,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wp.x - 10, wp.y);
    ctx.lineTo(wp.x + 10, wp.y);
    ctx.moveTo(wp.x, wp.y - 10);
    ctx.lineTo(wp.x, wp.y + 10);
    ctx.stroke();
    ctx.setLineDash([4, 8]);
    ctx.strokeStyle = 'rgba(255,209,102,0.4)';
    ctx.beginPath();
    ctx.moveTo(world.ship.x, world.ship.y);
    ctx.lineTo(wp.x, wp.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawSelection(world) {
    const sel = world.selected;
    if (!sel) return;
    ctx.strokeStyle = 'rgba(255,209,102,0.85)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(sel.x, sel.y, sel.radius + 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawParticles(world) {
    for (const p of world.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawMinimap(world) {
    if (!mapCtx) return;
    const mw = 190;
    const mh = 132;
    const sx = mw / WORLD_W;
    const sy = mh / WORLD_H;
    mapCtx.fillStyle = 'rgba(5,7,15,0.85)';
    mapCtx.fillRect(0, 0, mw, mh);
    mapCtx.strokeStyle = 'rgba(255,255,255,0.2)';
    mapCtx.strokeRect(0.5, 0.5, mw - 1, mh - 1);
    mapCtx.fillStyle = '#8fd6ff';
    mapCtx.fillRect(world.home.x * sx - 3, world.home.y * sy - 3, 6, 6);
    for (const d of world.depots) {
      mapCtx.fillStyle = '#ffd166';
      mapCtx.fillRect(d.x * sx - 2, d.y * sy - 2, 4, 4);
    }
    for (const p of world.planets) {
      mapCtx.fillStyle = p.scanned ? '#7fe0ff' : p.color;
      mapCtx.beginPath();
      mapCtx.arc(p.x * sx, p.y * sy, 3, 0, Math.PI * 2);
      mapCtx.fill();
    }
    for (const a of world.anomalies) {
      mapCtx.fillStyle = a.scanned ? '#7fe0ff' : '#ff78c8';
      mapCtx.save();
      mapCtx.translate(a.x * sx, a.y * sy);
      mapCtx.rotate(Math.PI / 4);
      mapCtx.fillRect(-2.5, -2.5, 5, 5);
      mapCtx.restore();
    }
    const s = world.ship;
    mapCtx.save();
    mapCtx.translate(s.x * sx, s.y * sy);
    mapCtx.rotate(s.angle);
    mapCtx.fillStyle = '#ffffff';
    mapCtx.beginPath();
    mapCtx.moveTo(6, 0);
    mapCtx.lineTo(-4, -4);
    mapCtx.lineTo(-4, 4);
    mapCtx.closePath();
    mapCtx.fill();
    mapCtx.restore();
  }

  function panel(title, lines, accent) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pw = Math.min(560, w - 40);
    const ph = 46 + lines.length * 26 + 70;
    const x = (w - pw) / 2;
    const y = (h - ph) / 2;
    ctx.fillStyle = 'rgba(3,6,12,0.88)';
    ctx.fillRect(x, y, pw, ph);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, pw, ph);
    ctx.fillStyle = accent;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, w / 2, y + 44);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#dfe8ff';
    lines.forEach((line, i) => ctx.fillText(line, w / 2, y + 80 + i * 26));
    return { x, y, w: pw, h: ph };
  }

  function drawOverlay(world, screen, best) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.fillStyle = 'rgba(3,6,12,0.72)';
    ctx.fillRect(0, 0, w, h);
    if (screen === SCREEN_TITLE) {
      panel('STELLAR DRIFT', [
        'Pilot a survey ship across a new star system.',
        'Scan every planet and anomaly, mine ore, mind your fuel,',
        'then bring the survey home to Meridian Gate.',
        '',
        'Fly: W A S D or arrow keys · Brake: S · Scan: Space',
        'Mine: hold E in the asteroid field',
        'Mouse: click a world to fly there, click space to set a waypoint',
        'P pause · M mute · R restart',
        '',
        best > 0 ? `Fastest survey filed: ${formatTime(best)}` : 'No survey filed yet — the Drift is waiting.',
        '',
        'Click or press Enter to launch.',
      ], '#7fe0ff');
    } else if (screen === SCREEN_PAUSED) {
      panel('PAUSED', ['Press P or click Resume to keep flying.'], '#ffd166');
    } else if (screen === SCREEN_WIN) {
      const st = world.winStats || { time: 0, fuel: 0, ore: 0, data: 0 };
      panel('SURVEY COMPLETE', [
        `Time: ${formatTime(st.time)} · Fuel left: ${st.fuel}`,
        `Ore aboard: ${st.ore} · Data gathered: ${st.data}`,
        `Worlds surveyed: ${world.surveyed} of ${world.total}`,
        '',
        'The survey is filed. Meridian Gate salutes you, Captain.',
        '',
        'Press R or click Play Again for a new star system.',
      ], '#7fe0ff');
    } else if (screen === SCREEN_OVER) {
      panel('ADRIFT', [
        world.loseReason || 'The expedition ends here.',
        `Data gathered: ${world.ship.data} · Worlds surveyed: ${world.surveyed} of ${world.total}`,
        '',
        'Press R or click Try Again for a new star system.',
      ], '#ff6b6b');
    }
  }

  function formatTime(t) {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  return {
    resize,
    draw(world, screen, best, time) {
      const { w, h } = resize();
      const cam = camera(world, w, h);
      drawStars(world, cam, w, h, time);
      ctx.save();
      ctx.translate(-cam.x, -cam.y);
      for (const p of world.planets) drawPlanet(p, time);
      for (const a of world.anomalies) drawAnomaly(a, time);
      drawStation(world.home.x, world.home.y, world.home.radius, world.home.name, time);
      for (const d of world.depots) drawStation(d.x, d.y, d.radius, d.name, time);
      drawSelection(world);
      drawWaypoint(world);
      drawShip(world, time);
      drawParticles(world);
      ctx.restore();
      drawMinimap(world);
      if (screen !== SCREEN_PLAY) drawOverlay(world, screen, best);
    },
  };
}
