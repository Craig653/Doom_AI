'use strict';

// ============================================================
// POLISH MODULE — Steam-deployment quality-of-life features
//   • Difficulty levels             • Hit markers
//   • Achievement system + toasts   • Damage number popups
//   • Per-enemy-type kill stats     • Splash screen
//   • End-of-level metrics tracking • Confirm dialog
//   • Quicksave / quickload         • FPS counter
//   • Brightness/gamma overlay      • Auto-pause on focus loss
// ============================================================

// ============================================================
// DIFFICULTY LEVELS
// Multipliers stack with per-level chapter multipliers in maze.js
// ============================================================
const DIFFICULTIES = {
  easy:      { label:'EASY',      hp:0.70, dmg:0.65, speed:0.85, projSpeed:0.85, color:'#3c3' },
  normal:    { label:'NORMAL',    hp:1.00, dmg:1.00, speed:1.00, projSpeed:1.00, color:'#9c9' },
  hard:      { label:'HARD',      hp:1.35, dmg:1.30, speed:1.10, projSpeed:1.10, color:'#fa4' },
  nightmare: { label:'NIGHTMARE', hp:1.75, dmg:1.60, speed:1.20, projSpeed:1.20, color:'#f44' },
};
const DIFFICULTY_ORDER = ['easy','normal','hard','nightmare'];
function currentDifficulty() {
  return DIFFICULTIES[save.options.difficulty] || DIFFICULTIES.normal;
}
function cycleDifficulty(dir) {
  const i = DIFFICULTY_ORDER.indexOf(save.options.difficulty);
  const ni = (i + dir + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length;
  save.options.difficulty = DIFFICULTY_ORDER[ni];
  writeSave();
}

// ============================================================
// ACHIEVEMENTS
// Each entry: { id, name, desc, check(ctx) -> bool }
// ctx is the most recent event payload (kill / level / damage / etc.)
// ============================================================
const ACHIEVEMENTS = [
  { id:'first_blood',  name:'FIRST BLOOD',     desc:'Kill your first enemy',
    check:()=> (save.totalKills||0) >= 1 },
  { id:'kills_100',    name:'CARNAGE',         desc:'100 total kills',
    check:()=> (save.totalKills||0) >= 100 },
  { id:'kills_500',    name:'BUTCHER',         desc:'500 total kills',
    check:()=> (save.totalKills||0) >= 500 },
  { id:'kills_1000',   name:'EXTERMINATOR',    desc:'1000 total kills',
    check:()=> (save.totalKills||0) >= 1000 },
  { id:'ch1_clear',    name:'OUT OF THE LABYRINTH', desc:'Complete Chapter I',
    check:()=> save.highestLevel >= 6 },
  { id:'ch2_clear',    name:'INTO THE INFERNAL COURT', desc:'Complete Chapter II',
    check:()=> save.highestLevel >= 11 },
  { id:'ch3_clear',    name:'THE SEAL IS REMADE', desc:'Complete the campaign',
    check:()=> save.highestLevel > 15 },
  { id:'cultlord',     name:'HERETIC HUNTER',  desc:'Slay the Cult Lord',
    check:c=> c && c.killedBoss==='cultlord' },
  { id:'azathor',      name:'PRINCE-SLAYER',   desc:'Slay Azathor, Prince of the Pit',
    check:c=> c && c.killedBoss==='azathor' },
  { id:'archon',       name:'RUIN UNMADE',     desc:'Slay the Archon of Ruin',
    check:c=> c && c.killedBoss==='archon' },
  { id:'daemon',       name:'FIRELORD FELLED', desc:'Slay Malphas, Lord of Fire',
    check:c=> c && c.killedBoss==='daemon' },
  { id:'titan',        name:'TITANFALL',       desc:'Slay the Iron Titan',
    check:c=> c && c.killedBoss==='titan' },
  { id:'oblivion',     name:'UNDOING THE DARK',desc:'Slay Serath, the Undying Dark',
    check:c=> c && c.killedBoss==='oblivion' },
  { id:'pacifist_lvl', name:'UNTOUCHABLE',     desc:'Clear a level taking no damage',
    check:c=> c && c.event==='levelclear' && c.damageTaken===0 },
  { id:'sharpshooter', name:'SHARPSHOOTER',    desc:'Clear a level with ≥85% accuracy (10+ shots)',
    check:c=> c && c.event==='levelclear' && c.shotsFired>=10 && (c.shotsHit/c.shotsFired)>=0.85 },
  { id:'speedrun',     name:'BLITZKRIEG',      desc:'Clear any level in under 90 seconds',
    check:c=> c && c.event==='levelclear' && c.elapsedSec < 90 },
  { id:'nightmare_lvl',name:'NO MERCY',        desc:'Clear a level on Nightmare',
    check:c=> c && c.event==='levelclear' && save.options.difficulty==='nightmare' },
  { id:'all_weapons',  name:'ARSENAL',         desc:'Unlock all 4 weapons',
    check:()=> save.hasUnlocked && save.hasUnlocked.every(Boolean) },
  { id:'wall_breaker', name:'WALL BREAKER',    desc:'Destroy a wall with a rocket',
    check:c=> c && c.event==='wallbroken' },
];

// Run all checks; show toasts for newly-unlocked
function checkAchievements(ctx) {
  if (!save.achievements) save.achievements = {};
  let changed = false;
  for (const a of ACHIEVEMENTS) {
    if (save.achievements[a.id]) continue;
    try {
      if (a.check(ctx)) {
        save.achievements[a.id] = Date.now();
        pushToast(a.name, a.desc);
        changed = true;
      }
    } catch (e) {}
  }
  if (changed) writeSave();
}

// ============================================================
// TOAST NOTIFICATIONS  (top-right slide-in, 3.6s)
// ============================================================
const _toasts = [];
function pushToast(title, body) {
  _toasts.push({ title, body, t:0, life:3.6 });
  // Cap to 4 visible at once
  while (_toasts.length > 4) _toasts.shift();
  if (typeof SFX !== 'undefined') SFX.chapterClear();
}
function updateToasts(dt) {
  for (let i=_toasts.length-1; i>=0; i--) {
    _toasts[i].t += dt;
    if (_toasts[i].t >= _toasts[i].life) _toasts.splice(i, 1);
  }
}
function drawToasts() {
  if (!_toasts.length) return;
  const W = canvas.width;
  const tw = 320, th = 56, pad = 10;
  for (let i=0; i<_toasts.length; i++) {
    const t = _toasts[i];
    // Slide-in (0.25s) and fade-out (last 0.6s)
    const slide = Math.min(1, t.t / 0.25);
    const fade  = Math.min(1, (t.life - t.t) / 0.6);
    const alpha = Math.min(slide, fade);
    const x = W - tw - pad - (1-slide)*40;
    const y = pad + i*(th + 8);
    ctx.save();
    ctx.globalAlpha = alpha;
    // Background
    ctx.fillStyle = 'rgba(10,8,4,0.92)';
    ctx.fillRect(x, y, tw, th);
    // Gold left bar
    ctx.fillStyle = '#fb3';
    ctx.fillRect(x, y, 4, th);
    // Border
    ctx.strokeStyle = 'rgba(255,200,80,0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x+0.5, y+0.5, tw-1, th-1);
    // Heading
    ctx.fillStyle = '#fb3';
    ctx.font = 'bold 11px "Courier New"';
    ctx.fillText('★ ACHIEVEMENT', x+12, y+16);
    // Title
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px "Courier New"';
    ctx.fillText(t.title, x+12, y+34);
    // Body
    ctx.fillStyle = '#bbb';
    ctx.font = '11px "Courier New"';
    ctx.fillText(t.body, x+12, y+49);
    ctx.restore();
  }
}

// ============================================================
// HIT MARKERS  (centre-screen flash + tick when shot connects)
// ============================================================
let _hitMarker = 0;
let _hitMarkerKill = false;
function flashHitMarker(killed) {
  _hitMarker = 0.18;
  _hitMarkerKill = !!killed;
  if (typeof SFX !== 'undefined' && SFX.hitMarker) SFX.hitMarker();
}
function updateHitMarker(dt) { if (_hitMarker > 0) _hitMarker = Math.max(0, _hitMarker - dt); }
function drawHitMarker() {
  if (_hitMarker <= 0) return;
  const W = canvas.width, H = canvas.height;
  const a = Math.min(1, _hitMarker / 0.18);
  const r = 12 + (1 - a) * 8;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = _hitMarkerKill ? '#f44' : '#fff';
  ctx.lineWidth = 2;
  // 4 little brackets — top-left, top-right, bottom-left, bottom-right
  ctx.beginPath();
  ctx.moveTo(W/2 - r, H/2 - r + 4); ctx.lineTo(W/2 - r, H/2 - r); ctx.lineTo(W/2 - r + 4, H/2 - r);
  ctx.moveTo(W/2 + r, H/2 - r + 4); ctx.lineTo(W/2 + r, H/2 - r); ctx.lineTo(W/2 + r - 4, H/2 - r);
  ctx.moveTo(W/2 - r, H/2 + r - 4); ctx.lineTo(W/2 - r, H/2 + r); ctx.lineTo(W/2 - r + 4, H/2 + r);
  ctx.moveTo(W/2 + r, H/2 + r - 4); ctx.lineTo(W/2 + r, H/2 + r); ctx.lineTo(W/2 + r - 4, H/2 + r);
  ctx.stroke();
  ctx.restore();
}

// ============================================================
// DAMAGE NUMBER POPUPS  (world-space, billboarded)
// ============================================================
const _dmgNums = [];
function pushDamageNumber(wx, wy, amount, isCrit) {
  if (!save.options.damageNumbers) return;
  _dmgNums.push({
    x:wx, y:wy, amount:Math.round(amount), isCrit:!!isCrit,
    t:0, life:0.9,
    drift: (Math.random()-0.5)*0.4,
  });
  if (_dmgNums.length > 50) _dmgNums.shift();
}
function updateDamageNumbers(dt) {
  for (let i=_dmgNums.length-1; i>=0; i--) {
    _dmgNums[i].t += dt;
    if (_dmgNums[i].t >= _dmgNums[i].life) _dmgNums.splice(i, 1);
  }
}
// Project world (x,y) into screen space using player camera
function _projectWorld(wx, wy) {
  const dx = wx - player.x, dy = wy - player.y;
  let diff = Math.atan2(dy, dx) - player.dir;
  while (diff >  Math.PI) diff -= Math.PI*2;
  while (diff < -Math.PI) diff += Math.PI*2;
  if (Math.abs(diff) > player.fov*0.6) return null;
  const dist = Math.hypot(dx, dy);
  const cd = Math.cos(diff) * dist;
  if (cd < 0.2) return null;
  const W = canvas.width, H = canvas.height;
  const sx = W/2 + Math.tan(diff)/Math.tan(player.fov/2) * (W/2);
  return { sx, cd };
}
function drawDamageNumbers() {
  if (!_dmgNums.length) return;
  const H = canvas.height;
  for (const n of _dmgNums) {
    const proj = _projectWorld(n.x, n.y);
    if (!proj) continue;
    // Z-buffer occlusion: hidden behind walls
    const col = Math.min(canvas.width-1, Math.max(0, proj.sx|0));
    if (zBuffer && zBuffer[col] !== undefined && zBuffer[col] < proj.cd - 0.3) continue;
    const t = n.t / n.life;
    const alpha = 1 - t;
    const lift = 40 * t;
    const baseY = H/2 - 30 - lift;
    const sx = proj.sx + n.drift * 30;
    const sz = Math.max(11, Math.min(26, 22 / proj.cd * 1.6));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `bold ${sz|0}px "Courier New"`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillText(n.amount, sx+1, baseY+1);
    ctx.fillStyle = n.isCrit ? '#ff4' : '#fff';
    ctx.fillText(n.amount, sx, baseY);
    ctx.restore();
  }
  ctx.textAlign='start';
}

// ============================================================
// FPS COUNTER  (debug toggle in options)
// ============================================================
let _fpsFrames = 0, _fpsTime = 0, _fpsValue = 0;
function tickFps(dt) {
  _fpsFrames++; _fpsTime += dt;
  if (_fpsTime >= 0.5) {
    _fpsValue = _fpsFrames / _fpsTime;
    _fpsFrames = 0; _fpsTime = 0;
  }
}
function drawFps() {
  if (!save.options.showFps) return;
  ctx.font = 'bold 11px "Courier New"';
  const txt = `${_fpsValue.toFixed(0)} FPS`;
  const c = _fpsValue >= 55 ? '#3f6' : _fpsValue >= 30 ? '#fc4' : '#f64';
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(4, 18, 60, 14);
  ctx.fillStyle = c;
  ctx.fillText(txt, 8, 29);
}

// ============================================================
// BRIGHTNESS / GAMMA OVERLAY  (full-screen tint)
// Drawn AFTER all world rendering, BEFORE HUD (HUD readability matters)
// ============================================================
function applyBrightness() {
  const b = save.options.brightness;  // 0–1, default 0.5
  if (b == null || Math.abs(b - 0.5) < 0.02) return;
  const W = canvas.width, H = canvas.height;
  if (b < 0.5) {
    // Darken
    ctx.fillStyle = `rgba(0,0,0,${(0.5 - b) * 1.4})`;
  } else {
    // Lighten
    ctx.fillStyle = `rgba(255,240,200,${(b - 0.5) * 0.5})`;
  }
  ctx.fillRect(0, 0, W, H);
}

// ============================================================
// SPLASH SCREEN  (first 2.6s of session, before main menu)
// ============================================================
let _splashT = 0, _splashShown = false;
function shouldShowSplash() {
  return !_splashShown;
}
function tickSplash(dt) {
  _splashT += dt;
  if (_splashT > 2.6) _splashShown = true;
}
function dismissSplash() { _splashShown = true; }
function drawSplashScreen() {
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const t = _splashT;
  const fadeIn = Math.min(1, t / 0.6);
  const fadeOut = Math.min(1, (2.6 - t) / 0.6);
  const a = Math.max(0, Math.min(fadeIn, fadeOut));
  ctx.save();
  ctx.globalAlpha = a;
  ctx.textAlign = 'center';
  // "Presented by" line
  ctx.fillStyle = '#666';
  ctx.font = '13px "Courier New"';
  ctx.fillText('A SINGLE-FILE DESCENT INTO THE PIT', W/2, H*0.32);
  // Big logo text
  const pulse = 0.85 + 0.15*Math.sin(t*4);
  ctx.fillStyle = `rgba(180,30,30,${pulse})`;
  ctx.font = 'bold 28px "Courier New"';
  ctx.fillText('OPUS GAMES', W/2, H*0.48);
  // Subtitle
  ctx.fillStyle = '#444';
  ctx.font = '11px "Courier New"';
  ctx.fillText('— PRESENTS —', W/2, H*0.55);
  // Engine credit
  ctx.fillStyle = '#333';
  ctx.font = '10px "Courier New"';
  ctx.fillText('CANVAS 2D · RAYCASTING ENGINE', W/2, H*0.66);
  ctx.restore();
  // Skip hint (always visible)
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = '#555';
  ctx.font = '10px "Courier New"';
  ctx.fillText('— click or press any key to skip —', W/2, H - 20);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'start';
}

// ============================================================
// CONFIRM DIALOG  (modal Yes/No used by Reset Save etc.)
// ============================================================
let _confirm = null;  // { title, body, onYes, sel }
function openConfirm(title, body, onYes) {
  _confirm = { title, body, onYes, sel:1 };  // default to "NO"
}
function isConfirmOpen() { return _confirm != null; }
function confirmKeydown(k) {
  if (!_confirm) return false;
  if (k==='arrowleft' || k==='arrowright' || k==='a' || k==='d') {
    _confirm.sel = 1 - _confirm.sel;
    if (typeof SFX !== 'undefined') SFX.menu();
    return true;
  }
  if (k==='enter' || k===' ') {
    const yes = _confirm.sel === 0;
    const cb = _confirm.onYes;
    _confirm = null;
    if (typeof SFX !== 'undefined') SFX.menuSel();
    if (yes && cb) cb();
    return true;
  }
  if (k==='escape') {
    _confirm = null;
    if (typeof SFX !== 'undefined') SFX.menu();
    return true;
  }
  return false;
}
function confirmClick(mx, my) {
  if (!_confirm || !_confirm._rects) return false;
  for (let i=0; i<2; i++) {
    const r = _confirm._rects[i];
    if (mx>=r.x && mx<=r.x+r.w && my>=r.y && my<=r.y+r.h) {
      _confirm.sel = i;
      const yes = i === 0;
      const cb = _confirm.onYes;
      _confirm = null;
      if (typeof SFX !== 'undefined') SFX.menuSel();
      if (yes && cb) cb();
      return true;
    }
  }
  return false;
}
function drawConfirmDialog() {
  if (!_confirm) return;
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = 'rgba(0,0,0,0.78)'; ctx.fillRect(0, 0, W, H);
  const bw = 480, bh = 200;
  const bx = (W - bw) / 2, by = (H - bh) / 2;
  ctx.fillStyle = '#1a0808';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = '#f44'; ctx.lineWidth = 2;
  ctx.strokeRect(bx+0.5, by+0.5, bw-1, bh-1);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f44';
  ctx.font = 'bold 22px "Courier New"';
  ctx.fillText(_confirm.title, W/2, by + 44);
  ctx.fillStyle = '#ccc';
  ctx.font = '14px "Courier New"';
  // Wrap body across lines
  const lines = String(_confirm.body).split('\n');
  for (let i=0; i<lines.length; i++) ctx.fillText(lines[i], W/2, by + 80 + i*20);
  // YES / NO buttons
  const btnY = by + bh - 50, btnW = 140, btnH = 36;
  const labels = ['YES','NO'];
  const btnX = [W/2 - btnW - 12, W/2 + 12];
  _confirm._rects = [];
  for (let i=0; i<2; i++) {
    const sel = _confirm.sel === i;
    ctx.fillStyle = sel ? (i===0 ? '#a22' : '#444') : '#1a1a1a';
    ctx.fillRect(btnX[i], btnY, btnW, btnH);
    ctx.strokeStyle = sel ? '#f88' : '#444';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(btnX[i]+0.5, btnY+0.5, btnW-1, btnH-1);
    ctx.fillStyle = sel ? '#fff' : '#888';
    ctx.font = 'bold 16px "Courier New"';
    ctx.fillText(labels[i], btnX[i] + btnW/2, btnY + 23);
    _confirm._rects.push({ x:btnX[i], y:btnY, w:btnW, h:btnH });
  }
  // Hint
  ctx.fillStyle = '#666';
  ctx.font = '10px "Courier New"';
  ctx.fillText('← →  select   ENTER  confirm   ESC  cancel', W/2, by + bh + 18);
  ctx.textAlign = 'start';
}

// ============================================================
// QUICKSAVE / QUICKLOAD  (F5 / F9)
// Captures level-mid run state separate from progress save.
// ============================================================
const QUICKSAVE_KEY = 'labyrinth_quicksave_v1';
function quickSave() {
  if (gameState !== STATE.PLAY || player.dead) return;
  const snapshot = {
    levelNum,
    player: {
      x:player.x, y:player.y, dir:player.dir,
      hp:player.hp, armor:player.armor, stamina:player.stamina,
      weapon:player.weapon, unlocked:player.unlocked.slice(),
      hasMap:player.hasMap,
    },
    ammo: { ...ammo },
    levelKills,
    runStats: { ..._runStats },
    grid:    JSON.stringify(grid),
    wallHP:  JSON.stringify(wallHP),
    enemies: enemies.map(e=>({
      x:e.x, y:e.y, type:e.type, hp:e.hp, maxHp:e.maxHp, dead:e.dead, deathTimer:e.deathTimer,
    })),
    pickups: pickups.map(p=>({ ...p })),
    weaponPickups: weaponPickups.map(p=>({ ...p })),
    exit: { ...exit },
    start: { ...start },
    when: Date.now(),
  };
  try {
    localStorage.setItem(QUICKSAVE_KEY, JSON.stringify(snapshot));
    flash('QUICKSAVE'); SFX.menuSel();
  } catch (e) {
    flash('QUICKSAVE FAILED', true);
  }
}
function hasQuickSave() {
  try { return localStorage.getItem(QUICKSAVE_KEY) != null; } catch (e) { return false; }
}
function quickLoad() {
  let raw;
  try { raw = localStorage.getItem(QUICKSAVE_KEY); } catch (e) {}
  if (!raw) { flash('NO QUICKSAVE', true); return; }
  try {
    const s = JSON.parse(raw);
    levelNum = s.levelNum;
    currentLevelData = CAMPAIGN[levelNum-1];
    COLS = currentLevelData.size; ROWS = currentLevelData.size;
    grid = JSON.parse(s.grid);
    wallHP = JSON.parse(s.wallHP);
    exit = s.exit; start = s.start;
    Object.assign(player, s.player);
    player.unlocked = s.player.unlocked.slice();
    Object.assign(ammo, s.ammo);
    levelKills = s.levelKills || 0;
    Object.assign(_runStats, s.runStats || {});
    enemies = s.enemies.map(e=>{
      const t = ENEMY_TYPES[e.type] || {};
      return {
        x:e.x, y:e.y, type:e.type,
        hp:e.hp, maxHp:e.maxHp,
        speed:t.speed||1, dmg:t.dmg||0, size:t.size||1,
        range:t.range||0, fireCd:t.fireCd||0, fireTimer:0,
        projSpeed:t.projSpeed||0, projDmg:t.projDmg||0,
        isBoss:!!t.isBoss, name:t.name||e.type,
        dead:!!e.dead, attackCd:0, hurt:0, deathTimer:e.deathTimer||0,
        walkPhase:Math.random()*Math.PI*2,
      };
    });
    pickups = s.pickups || [];
    weaponPickups = s.weaponPickups || [];
    particles = []; projectiles = []; myShots = [];
    levelEnding = false; player.dead = false;
    fadeAlpha = 1;
    startMusic(currentLevelData.music);
    gameState = STATE.PLAY;
    if (canvas.requestPointerLock) canvas.requestPointerLock();
    flash('QUICKLOAD'); SFX.levelClear();
  } catch (e) {
    flash('QUICKLOAD FAILED', true);
  }
}

// ============================================================
// RUN STATISTICS  (per-level, reset on beginLevel)
// ============================================================
const _runStats = {
  startTime: 0,
  damageTaken: 0,
  shotsFired: 0,
  shotsHit: 0,
};
function resetRunStats() {
  _runStats.startTime = performance.now();
  _runStats.damageTaken = 0;
  _runStats.shotsFired = 0;
  _runStats.shotsHit = 0;
}
function runElapsedSec() {
  return (performance.now() - _runStats.startTime) / 1000;
}
function noteShotFired() { _runStats.shotsFired++; }
function noteShotHit()   { _runStats.shotsHit++; }
function noteDamageTaken(d) { _runStats.damageTaken += d; }

// ============================================================
// PER-ENEMY-TYPE KILL TRACKING
// ============================================================
function trackKill(enemyType) {
  if (!save.killsByType) save.killsByType = {};
  save.killsByType[enemyType] = (save.killsByType[enemyType] || 0) + 1;
}

// ============================================================
// PLAYER DEATH ATTRIBUTION  (last damager — used in game-over screen)
// ============================================================
let _lastKiller = null;  // { type, name }
function noteKiller(enemy) {
  if (!enemy) return;
  _lastKiller = { type: enemy.type, name: enemy.name || enemy.type };
}
function clearKiller() { _lastKiller = null; }
function getKiller() { return _lastKiller; }
