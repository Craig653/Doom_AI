'use strict';

// ============================================================
// MAZE GENERATION
// ============================================================
function generateMaze() {
  grid = [];
  for (let y = 0; y < ROWS; y++) {
    const row = [];
    for (let x = 0; x < COLS; x++) row.push(1);
    grid.push(row);
  }

  // Recursive backtracker from start (1,1) — visits every odd cell
  const stack = [[1, 1]];
  grid[1][1] = 0;
  const dirs = [[0,-2],[2,0],[0,2],[-2,0]];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const shuffled = dirs.slice().sort(() => Math.random() - 0.5);
    let carved = false;
    for (const [dx, dy] of shuffled) {
      const nx = cx + dx, ny = cy + dy;
      if (nx > 0 && nx < COLS - 1 && ny > 0 && ny < ROWS - 1 && grid[ny][nx] === 1) {
        grid[ny][nx] = 0;
        grid[cy + dy/2][cx + dx/2] = 0;
        stack.push([nx, ny]);
        carved = true;
        break;
      }
    }
    if (!carved) stack.pop();
  }

  // Carve random rooms for variety
  rooms = [];
  const numRooms = Math.max(3, Math.floor(COLS / 5));
  for (let i = 0; i < numRooms; i++) {
    const rw = 3 + Math.floor(Math.random() * 3);
    const rh = 3 + Math.floor(Math.random() * 3);
    const rx = 2 + Math.floor(Math.random() * (COLS - rw - 4));
    const ry = 2 + Math.floor(Math.random() * (ROWS - rh - 4));
    for (let y = ry; y < ry + rh; y++)
      for (let x = rx; x < rx + rw; x++)
        grid[y][x] = 0;
    rooms.push({ x:rx, y:ry, w:rw, h:rh, cx:rx+rw/2, cy:ry+rh/2 });
  }

  // Boss arena (6×6 open space) near the exit for boss levels
  if (currentLevelData.boss) {
    const bw = 6, bh = 6;
    const bx = Math.max(2, Math.min(COLS - bw - 2, exit.x - Math.floor(bw/2)));
    const by = Math.max(2, Math.min(ROWS - bh - 2, exit.y - Math.floor(bh/2)));
    for (let y = by; y < by + bh; y++)
      for (let x = bx; x < bx + bw; x++)
        grid[y][x] = 0;
    rooms.push({ x:bx, y:by, w:bw, h:bh, cx:bx+bw/2, cy:by+bh/2, boss:true });
  }

  // Ensure start and exit are open
  grid[start.y][start.x] = 0;
  grid[exit.y][exit.x]   = 0;

  // ── Safety net #1: seal unreachable open pockets ───────────
  // Rooms can occasionally land disconnected from the maze corridors;
  // any enemy that spawns there makes the level unwinnable.
  let reach = floodFillOpen(start.x, start.y);
  for (let y = 1; y < ROWS - 1; y++)
    for (let x = 1; x < COLS - 1; x++)
      if (grid[y][x] === 0 && !reach[y][x]) grid[y][x] = 1;

  // ── Safety net #2: make exit a visual dead-end ─────────────
  // Wall off every open neighbour of the exit except the one that
  // keeps the exit reachable. Removes the "path continues past the
  // exit corner" confusion that can leave enemies unreachable.
  const exitNbrs = [
    [exit.x+1, exit.y], [exit.x-1, exit.y],
    [exit.x,   exit.y+1], [exit.x, exit.y-1],
  ].filter(([nx,ny]) => nx>0 && ny>0 && nx<COLS-1 && ny<ROWS-1 && grid[ny][nx]===0);
  exitNbrs.sort(() => Math.random() - 0.5);
  for (const [nx, ny] of exitNbrs) {
    grid[ny][nx] = 1;
    if (!floodFillOpen(start.x, start.y)[exit.y][exit.x]) {
      grid[ny][nx] = 0; // restore — needed for connectivity
    }
  }

  // Re-seal any pockets created by the dead-end pass
  reach = floodFillOpen(start.x, start.y);
  for (let y = 1; y < ROWS - 1; y++)
    for (let x = 1; x < COLS - 1; x++)
      if (grid[y][x] === 0 && !reach[y][x]) grid[y][x] = 1;

  // Initialise wall hit points for rocket destruction
  // Border walls are indestructible (-1); interior walls take 2 hits
  wallHP = [];
  for (let y=0; y<ROWS; y++) {
    const row=[];
    for (let x=0; x<COLS; x++)
      row.push((x===0||y===0||x===COLS-1||y===ROWS-1) ? -1 : 2);
    wallHP.push(row);
  }
}

// ── BFS flood fill over open cells ────────────────────────
// Returns a ROWS×COLS boolean 2D array.
function floodFillOpen(sx, sy) {
  const visited = [];
  for (let y = 0; y < ROWS; y++) visited.push(new Array(COLS).fill(false));
  const gx = Math.floor(sx), gy = Math.floor(sy);
  if (gx < 0 || gy < 0 || gx >= COLS || gy >= ROWS) return visited;
  if (grid[gy][gx] !== 0) return visited;
  const queue = [[gx, gy]];
  visited[gy][gx] = true;
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [nx, ny] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]) {
      if (nx>=0 && ny>=0 && nx<COLS && ny<ROWS && !visited[ny][nx] && grid[ny][nx]===0) {
        visited[ny][nx] = true;
        queue.push([nx, ny]);
      }
    }
  }
  return visited;
}

// ============================================================
// ENTITY SPAWNING
// ============================================================
function spawnEntities() {
  enemies=[];  pickups=[];  weaponPickups=[];
  particles=[]; projectiles=[]; myShots=[];

  // Build pool of open cells far enough from start
  const openCells = [];
  for (let y = 2; y < ROWS - 2; y++)
    for (let x = 2; x < COLS - 2; x++)
      if (grid[y][x] === 0 && Math.hypot(x - start.x, y - start.y) > 4)
        openCells.push({ x, y });

  const pick = () => openCells.splice(Math.floor(Math.random() * openCells.length), 1)[0];

  // Boss (first, in boss room)
  if (currentLevelData.boss) {
    const bossRoom = rooms.find(r => r.boss);
    if (bossRoom) {
      spawnEnemy(Math.floor(bossRoom.cx)+0.5, Math.floor(bossRoom.cy)+0.5, currentLevelData.boss);
      // Remove boss room cells from regular pool
      for (let i = openCells.length - 1; i >= 0; i--) {
        const c = openCells[i];
        if (c.x >= bossRoom.x && c.x < bossRoom.x + bossRoom.w &&
            c.y >= bossRoom.y && c.y < bossRoom.y + bossRoom.h) {
          openCells.splice(i, 1);
        }
      }
    }
  }

  // Regular enemies
  const types = currentLevelData.enemies;
  for (let i = 0; i < currentLevelData.enemyCount && openCells.length; i++) {
    const c = pick(); if (!c) break;
    spawnEnemy(c.x+0.5, c.y+0.5, types[Math.floor(Math.random()*types.length)]);
  }

  // Health / ammo pickups — only spawn ammo for weapons the player owns
  const ammoPool = [
    { k:'bullets', w:4 },
    { k:'health',  w:3 },
    { k:'armor',   w:2 },
  ];
  if (player.unlocked[1]) ammoPool.push({ k:'shells',  w:3 });
  if (player.unlocked[2]) ammoPool.push({ k:'cells',   w:3 });
  if (player.unlocked[3]) ammoPool.push({ k:'rockets', w:2 });
  const poolTotal = ammoPool.reduce((s,e)=>s+e.w, 0);

  const pickupCount = Math.max(3, Math.floor(COLS / 4));
  for (let i = 0; i < pickupCount && openCells.length; i++) {
    const c = pick(); if (!c) break;
    let roll = Math.random() * poolTotal;
    let kind = ammoPool[ammoPool.length-1].k;
    for (const {k,w} of ammoPool) { roll-=w; if (roll<=0) { kind=k; break; } }
    pickups.push({ x:c.x+0.5, y:c.y+0.5, kind, bob:Math.random()*6 });
  }

  // Weapon pickups (only for locked weapons appropriate to chapter)
  const weaponsForLevel = [];
  if (!player.unlocked[1]) weaponsForLevel.push(1);
  if (!player.unlocked[2] && levelNum >= 3) weaponsForLevel.push(2);
  if (!player.unlocked[3] && levelNum >= 4) weaponsForLevel.push(3);
  for (const w of weaponsForLevel) {
    if (!openCells.length) break;
    const c = pick();
    weaponPickups.push({ x:c.x+0.5, y:c.y+0.5, weapon:w, bob:0 });
  }

  // Map pickup — one per level, placed in the far half of the maze
  if (openCells.length) {
    // Sort remaining cells by distance from start (descending) and pick from far end
    const byDist = openCells.slice().sort((a,b)=>
      Math.hypot(b.x-start.x,b.y-start.y)-Math.hypot(a.x-start.x,a.y-start.y));
    const mc = byDist[Math.floor(Math.random()*Math.ceil(byDist.length*0.25))];
    if (mc) pickups.push({ x:mc.x+0.5, y:mc.y+0.5, kind:'map', bob:Math.random()*6 });
  }
}

function spawnEnemy(x, y, type) {
  const t  = ENEMY_TYPES[type];
  // Per-level chapter multipliers
  const sm = currentLevelData.speedMult || 1;
  const hm = currentLevelData.hpMult    || 1;
  const dm = currentLevelData.dmgMult   || 1;
  // Player-selected difficulty multipliers (stack on top of chapter mults)
  const D  = (typeof currentDifficulty === 'function') ? currentDifficulty() : { hp:1, dmg:1, speed:1, projSpeed:1 };
  const hp = Math.round(t.hp * hm * D.hp);
  // Cap non-boss melee speed so enemies never outrun a walking player.
  // Bosses are exempt — they're scripted encounters where speed is intentional.
  const rawSpeed = t.speed * sm * D.speed;
  const cappedSpeed = t.isBoss ? rawSpeed : Math.min(rawSpeed, 2.4);
  enemies.push({
    x, y, type,
    hp, maxHp: hp,
    speed:    cappedSpeed,
    dmg:      Math.round(t.dmg * dm * D.dmg),
    size:     t.size,
    range:    t.range,
    fireCd:   t.fireCd   || 0,
    fireTimer:Math.random() * 2,
    projSpeed:(t.projSpeed||0) * D.projSpeed,
    projDmg:  Math.round((t.projDmg||0) * dm * D.dmg),
    isBoss:   !!t.isBoss,
    name:     t.name || type,
    dead:false, attackCd:0, hurt:0, deathTimer:0,
    walkPhase:Math.random()*Math.PI*2,
  });
}

// ============================================================
// PATHFINDING  — BFS through open grid cells
// ============================================================
function findPath(px, py, tx, ty) {
  const sx=Math.floor(px), sy=Math.floor(py);
  const ex=Math.floor(tx), ey=Math.floor(ty);
  if (sx===ex&&sy===ey) return [];

  const prev=[]; const vis=[];
  for (let y=0;y<ROWS;y++) { prev.push(new Array(COLS).fill(null)); vis.push(new Array(COLS).fill(false)); }
  const queue=[[sx,sy]]; vis[sy][sx]=true;
  while (queue.length) {
    const [cx2,cy2]=queue.shift();
    if (cx2===ex&&cy2===ey) {
      const path=[]; let cx3=ex,cy3=ey;
      while (!(cx3===sx&&cy3===sy)) {
        path.push({x:cx3,y:cy3});
        const p=prev[cy3][cx3]; if (!p) break;
        cx3=p.x; cy3=p.y;
      }
      return path.reverse();
    }
    for (const [nx,ny] of [[cx2+1,cy2],[cx2-1,cy2],[cx2,cy2+1],[cx2,cy2-1]]) {
      if (nx>=0&&ny>=0&&nx<COLS&&ny<ROWS&&!vis[ny][nx]&&grid[ny][nx]===0) {
        vis[ny][nx]=true; prev[ny][nx]={x:cx2,y:cy2}; queue.push([nx,ny]);
      }
    }
  }
  return []; // no path found
}

// ============================================================
// WORLD HELPERS
// ============================================================
function isWall(x, y) {
  const gx = Math.floor(x), gy = Math.floor(y);
  if (gx < 0 || gy < 0 || gx >= COLS || gy >= ROWS) return true;
  return grid[gy][gx] === 1;
}

function tryMove(e, dx, dy, radius = 0.25) {
  if (!isWall(e.x + dx + Math.sign(dx) * radius, e.y)) e.x += dx;
  if (!isWall(e.x, e.y + dy + Math.sign(dy) * radius)) e.y += dy;
}

function lineOfSight(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const dist  = Math.hypot(dx, dy);
  const steps = Math.ceil(dist * 8);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isWall(x1 + dx*t, y1 + dy*t)) return false;
  }
  return true;
}
