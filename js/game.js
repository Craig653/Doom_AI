'use strict';

// ============================================================
// CANVAS SETUP
// ============================================================
const canvas = document.getElementById('c');
const ctx    = canvas.getContext('2d');

// ============================================================
// SAVE SYSTEM
// ============================================================
const SAVE_KEY = 'labyrinth_of_azathor_v2';
const defaultSave = () => ({
  highestLevel: 1,
  hasUnlocked:  [true, false, false, false],
  options: {
    musicVol:0.5, sfxVol:0.8, masterVol:0.7, mouseSens:1.0,
    // ── Polish-pass additions (Steam build) ─────────────
    difficulty:'normal',     // easy | normal | hard | nightmare
    brightness:0.5,          // 0–1 gamma slider
    fov:60,                  // 60–110 degrees
    damageNumbers:true,      // floating damage popups
    showFps:false,           // debug overlay
    hitMarkers:true,         // crosshair tick on hit
  },
  totalKills: 0,
  seenIntro:  false,
  // ── Polish-pass additions ─────────────────────────────
  achievements: {},          // { achId: unlockTimestampMs }
  killsByType:  {},          // { enemyType: count }
  bestTimes:    {},          // { levelNum: bestSeconds }
});

// Deep-merge defaults into loaded save so new fields appear after upgrades
function _mergeDefaults(target, defaults) {
  for (const k in defaults) {
    if (defaults[k] && typeof defaults[k] === 'object' && !Array.isArray(defaults[k])) {
      if (typeof target[k] !== 'object' || target[k] === null) target[k] = {};
      _mergeDefaults(target[k], defaults[k]);
    } else if (target[k] === undefined) {
      target[k] = defaults[k];
    }
  }
}
let save = defaultSave();
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const def = defaultSave();
      _mergeDefaults(parsed, def);
      save = parsed;
    }
  } catch(e) {}
}
function writeSave() {
  try { localStorage.setItem(SAVE_KEY,JSON.stringify(save)); } catch(e) {}
}
function resetSave() { save=defaultSave(); writeSave(); }
loadSave();

// ============================================================
// WORLD STATE
// ============================================================
let COLS=21, ROWS=21;
let grid=[];
let wallHP=[]; // 2D: 2=intact, 1=cracked, 0=destroyed; -1=indestructible border
let start={ x:1, y:1 };
let exit ={ x:COLS-2, y:ROWS-2 };
let zBuffer=[];
let rooms=[];
let levelNum=1;
let levelEnding=false;
let currentLevelData=null;
let levelKills=0;

// ============================================================
// PLAYER
// ============================================================
const player = {
  x:1.5, y:1.5, dir:0,
  fov:Math.PI/3, speed:3.4, rot:2.2,
  // fov is updated from save.options.fov on each beginLevel()
  hp:100, maxHp:100,
  weapon:0, unlocked:[true,false,false,false],
  fireCooldown:0, hurtFlash:0, muzzle:0, dead:false,
  armor:0, maxArmor:100,
  stamina:100, maxStamina:100,
  shielding:false, shieldFlash:0,
  hasMap:false,
};
const ammo = { bullets:40, shells:0, cells:0, rockets:0 };

// ============================================================
// ENTITIES
// ============================================================
let enemies=[], pickups=[], weaponPickups=[], particles=[], projectiles=[], myShots=[];

// ============================================================
// VISUAL EFFECTS STATE
// ============================================================
let screenShake=0, shakeOffX=0, shakeOffY=0;
function addShake(amount) { screenShake=Math.max(screenShake, amount); }

let camBob=0, camBobPhase=0;
let fadeAlpha=0;
let storyRevealLine=0, storyRevealTimer=0;

// ============================================================
// INPUT
// ============================================================
const keys={};
let mouseFire=false; // kept for pointer-lock; no longer fires weapon
let menuIndex=0;
let menuChoices=[];
let storyScroll=0;
let storyKind='intro';
let storyData=null; // extra data for story screen (e.g. chapter number for chapterclear)
let cheatBuffer='';
let cheatFeedback=0; // seconds to show cheat-activated message
let cheatMsg='';
let unlimitedAmmo=false;
let godMode=false;        // HEALTH cheat — invincibility toggle
let trackerActive=false;
let mapOpen=false;

function isMenuState() {
  return gameState===STATE.MENU||gameState===STATE.GAMEOVER||gameState===STATE.VICTORY||
         gameState===STATE.PAUSED||gameState===STATE.OPTIONS||gameState===STATE.CREDITS||
         gameState===STATE.LEVELSELECT;
}

canvas.addEventListener('mousedown', e => {
  initAudio();
  // Splash screen: any click skips
  if (gameState===STATE.SPLASH)    { dismissSplash(); openMenu(STATE.MENU); return; }
  // Confirm dialog intercepts everything
  if (isConfirmOpen())             { confirmClick(e.offsetX, e.offsetY); return; }
  if (isMenuState())               { handleMenuClick(e.offsetX,e.offsetY); return; }
  if (gameState===STATE.STORY)     { advanceStory(); return; }
  if (gameState===STATE.LEVELEND)  { proceedToNextLevel(); return; }
  if (gameState===STATE.PLAY) {
    if (document.pointerLockElement!==canvas && canvas.requestPointerLock) canvas.requestPointerLock();
    // mouseFire intentionally not set — click only captures pointer lock; Space fires
  }
});
window.addEventListener('mouseup',   e=>{ mouseFire=false; }); // kept for safety
document.addEventListener('mousemove', e=>{
  if (document.pointerLockElement===canvas && gameState===STATE.PLAY)
    player.dir += e.movementX*0.003*save.options.mouseSens;
  if (isMenuState()) hoverMenu(e.offsetX,e.offsetY);
});

window.addEventListener('keydown', e=>{
  keys[e.key.toLowerCase()]=true;
  const k=e.key.toLowerCase();
  // Splash screen: any key skips
  if (gameState===STATE.SPLASH) { dismissSplash(); openMenu(STATE.MENU); return; }
  // Confirm dialog intercepts everything (so Reset Save can't fire by accident)
  if (isConfirmOpen()) { confirmKeydown(k); e.preventDefault(); return; }
  // Quicksave / Quickload (always available in PLAY)
  if (gameState===STATE.PLAY && k==='f5') { e.preventDefault(); quickSave(); return; }
  if ((gameState===STATE.PLAY || gameState===STATE.MENU || gameState===STATE.PAUSED || gameState===STATE.GAMEOVER)
      && k==='f9') { e.preventDefault(); quickLoad(); return; }
  if (isMenuState()) {
    // ── Cheat code: type CHEAT on the main menu ──────────────
    if (gameState===STATE.MENU && /^[a-zA-Z]$/.test(e.key)) {
      cheatBuffer=(cheatBuffer+e.key.toUpperCase()).slice(-6);
      if (cheatBuffer.slice(-6)==='HEALTH') {
        godMode=!godMode; cheatBuffer=''; cheatFeedback=5;
        cheatMsg=godMode?'✓  HEALTH: INVINCIBILITY ENABLED':'✗  HEALTH: INVINCIBILITY DISABLED';
        SFX.chapterClear();
      }
      else if (cheatBuffer.slice(-5)==='CHEAT') {
        save.highestLevel=CAMPAIGN.length;
        save.hasUnlocked=[true,true,true,true];
        writeSave(); cheatBuffer=''; cheatFeedback=5;
        cheatMsg='✓  CHEAT CODE: ALL LEVELS UNLOCKED';
        openMenu(STATE.MENU); SFX.chapterClear();
      }
      else if (cheatBuffer.slice(-3)==='GUN') {
        unlimitedAmmo=true; cheatBuffer=''; cheatFeedback=5;
        cheatMsg='✓  GUN: UNLIMITED AMMO ENABLED'; SFX.chapterClear();
      }
    }
    if (k==='arrowup'||k==='w')   { menuIndex=(menuIndex-1+menuChoices.length)%menuChoices.length; SFX.menu(); e.preventDefault(); }
    if (k==='arrowdown'||k==='s') { menuIndex=(menuIndex+1)%menuChoices.length;                    SFX.menu(); e.preventDefault(); }
    if (k==='enter'||k===' ')     { SFX.menuSel(); pickMenu(menuIndex); e.preventDefault(); }
    if (k==='escape') {
      if (gameState===STATE.OPTIONS||gameState===STATE.CREDITS) openMenu(previousState===STATE.PAUSED?STATE.PAUSED:STATE.MENU);
      else if (gameState===STATE.LEVELSELECT) openMenu(STATE.MENU);
      else if (gameState===STATE.PAUSED)      resumeGame();
    }
    if (gameState===STATE.OPTIONS) {
      if (k==='arrowleft'||k==='a')  adjustOption(-1);
      if (k==='arrowright'||k==='d') adjustOption(1);
    }
    return;
  }
  if (gameState===STATE.STORY) {
    if (k===' '||k==='enter') advanceStory(); return;
  }
  if (gameState===STATE.PLAY) {
    if (k==='tab')    { e.preventDefault(); trackerActive=!trackerActive; return; }
    if (k==='escape') { if (mapOpen) { mapOpen=false; return; } pauseGame(); return; }
    if (k==='m')      { mapOpen=!mapOpen; return; }
    if (k==='1'&&player.unlocked[0]) player.weapon=0;
    if (k==='2'&&player.unlocked[1]) player.weapon=1;
    if (k==='3'&&player.unlocked[2]) player.weapon=2;
    if (k==='4'&&player.unlocked[3]) player.weapon=3;
    if (k==='q') cycleWeapon(-1);
    if (k==='e') cycleWeapon(1);
  }
  if (gameState===STATE.LEVELEND) {
    if (k===' '||k==='enter') proceedToNextLevel();
  }
});
window.addEventListener('keyup', e=>{ keys[e.key.toLowerCase()]=false; });

// ── Auto-pause on focus loss / tab hidden ─────────────────
// Prevents enemies hammering player while alt-tabbed.
// Also clears all "held" key states so the player doesn't keep moving.
function _autoPause() {
  for (const k in keys) keys[k] = false;
  if (gameState===STATE.PLAY) pauseGame();
}
window.addEventListener('blur', _autoPause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) _autoPause();
});

function cycleWeapon(dir) {
  let n=player.weapon;
  for (let i=0;i<4;i++) { n=(n+dir+4)%4; if (player.unlocked[n]) { player.weapon=n; break; } }
}

// ============================================================
// MENU SYSTEM
// ============================================================
let gameState=STATE.MENU;
let previousState=null;

function openMenu(state) {
  previousState=gameState;
  gameState=state;
  menuIndex=0;
  if (state===STATE.MENU) {
    const maxUnlocked=Math.min(CAMPAIGN.length, save.highestLevel);
    const selLabel=save.highestLevel>1
      ? `SELECT LEVEL (1-${maxUnlocked})`
      : 'SELECT LEVEL';
    menuChoices=[
      { label:'NEW GAME',  action:()=>startNewGame() },
      { label:selLabel,    action:()=>openMenu(STATE.LEVELSELECT), disabled:save.highestLevel<=1 },
      { label:'OPTIONS',   action:()=>openMenu(STATE.OPTIONS) },
      { label:'STORY',     action:()=>{ storyKind='campaign'; storyScroll=0; storyRevealLine=0; storyRevealTimer=0; gameState=STATE.STORY; } },
      { label:'CREDITS',   action:()=>openMenu(STATE.CREDITS) },
      { label:'RESET SAVE',action:()=>openConfirm(
          'RESET ALL PROGRESS?',
          'This will erase your level progress, unlocks,\nachievements, and statistics permanently.',
          ()=>{ resetSave(); openMenu(STATE.MENU); flash('PROGRESS RESET', true); }
        ) },
    ];
  } else if (state===STATE.PAUSED) {
    menuChoices=[
      { label:'RESUME',    action:()=>resumeGame() },
      { label:'OPTIONS',   action:()=>openMenu(STATE.OPTIONS) },
      { label:'MAIN MENU', action:()=>{ writeSave(); openMenu(STATE.MENU); } },
    ];
  } else if (state===STATE.OPTIONS) {
    menuChoices=[
      { label:'DIFFICULTY', kind:'choice',
        get:()=>currentDifficulty().label,
        getColor:()=>currentDifficulty().color,
        prev:()=>cycleDifficulty(-1),
        next:()=>cycleDifficulty( 1) },
      { label:'MASTER VOL', kind:'slider', get:()=>save.options.masterVol, set:v=>{ save.options.masterVol=v; applyVolumes(); } },
      { label:'MUSIC VOL',  kind:'slider', get:()=>save.options.musicVol,  set:v=>{ save.options.musicVol =v; applyVolumes(); } },
      { label:'SFX VOL',    kind:'slider', get:()=>save.options.sfxVol,    set:v=>{ save.options.sfxVol   =v; applyVolumes(); } },
      { label:'MOUSE SENS', kind:'slider', get:()=>save.options.mouseSens/2, set:v=>{ save.options.mouseSens=v*2; } },
      { label:'BRIGHTNESS', kind:'slider', get:()=>save.options.brightness, set:v=>{ save.options.brightness=v; } },
      { label:'FIELD OF VIEW', kind:'slider',
        get:()=>(save.options.fov-60)/50,
        set:v=>{ save.options.fov = 60 + Math.round(v*50); player.fov = save.options.fov*Math.PI/180; },
        getDisplay:()=>save.options.fov+'°' },
      { label:'DAMAGE NUMBERS', kind:'toggle',
        get:()=>save.options.damageNumbers,
        toggle:()=>{ save.options.damageNumbers=!save.options.damageNumbers; } },
      { label:'HIT MARKERS', kind:'toggle',
        get:()=>save.options.hitMarkers,
        toggle:()=>{ save.options.hitMarkers=!save.options.hitMarkers; } },
      { label:'SHOW FPS', kind:'toggle',
        get:()=>save.options.showFps,
        toggle:()=>{ save.options.showFps=!save.options.showFps; } },
      { label:'BACK', action:()=>{ writeSave(); openMenu(previousState===STATE.PAUSED?STATE.PAUSED:STATE.MENU); } },
    ];
  } else if (state===STATE.CREDITS) {
    menuChoices=[{ label:'BACK', action:()=>openMenu(STATE.MENU) }];
  } else if (state===STATE.LEVELSELECT) {
    menuChoices=[];
    const maxUnlocked=Math.min(CAMPAIGN.length, save.highestLevel);
    for (let i=0;i<CAMPAIGN.length;i++) {
      const unlocked=(i+1)<=maxUnlocked, n=i+1;
      menuChoices.push({ label:CAMPAIGN[i].chapterLabel+'  '+CAMPAIGN[i].name, action:()=>selectLevel(n), disabled:!unlocked, _isLevel:true, _levelNum:n });
    }
    menuChoices.push({ label:'BACK', action:()=>openMenu(STATE.MENU), _isLevel:false });
  } else if (state===STATE.GAMEOVER) {
    menuChoices=[
      { label:'RETRY LEVEL', action:()=>retryLevel() },
      { label:'MAIN MENU',   action:()=>openMenu(STATE.MENU) },
    ];
  } else if (state===STATE.VICTORY) {
    menuChoices=[
      { label:'VIEW CREDITS', action:()=>openMenu(STATE.CREDITS) },
      { label:'MAIN MENU',    action:()=>openMenu(STATE.MENU) },
    ];
  }
}

function pickMenu(i) {
  const c=menuChoices[i]; if (!c||c.disabled) return;
  if (c.kind==='toggle') { c.toggle(); writeSave(); SFX.menu(); return; }
  if (c.kind==='choice') { c.next(); writeSave(); SFX.menu(); return; }
  if (c.action) c.action();
}

function adjustOption(dir) {
  const c=menuChoices[menuIndex]; if (!c) return;
  if (c.kind==='slider') { c.set(Math.max(0,Math.min(1,c.get()+dir*0.1))); writeSave(); SFX.menu(); }
  else if (c.kind==='choice') { (dir>0?c.next:c.prev)(); writeSave(); SFX.menu(); }
  else if (c.kind==='toggle') { c.toggle(); writeSave(); SFX.menu(); }
}
function handleMenuClick(mx,my) {
  for (let i=0;i<menuChoices.length;i++) {
    const c=menuChoices[i];
    if (c._rect&&mx>=c._rect.x&&mx<=c._rect.x+c._rect.w&&my>=c._rect.y&&my<=c._rect.y+c._rect.h) {
      if (c.kind==='slider') { c.set(Math.max(0,Math.min(1,(mx-c._rect.x)/c._rect.w))); writeSave(); SFX.menu(); }
      else if (c.kind==='toggle') { menuIndex=i; c.toggle(); writeSave(); SFX.menu(); }
      else if (c.kind==='choice') { menuIndex=i; c.next(); writeSave(); SFX.menu(); }
      else { menuIndex=i; SFX.menuSel(); pickMenu(i); }
      return;
    }
  }
}
function hoverMenu(mx,my) {
  for (let i=0;i<menuChoices.length;i++) {
    const c=menuChoices[i];
    if (c._rect&&mx>=c._rect.x&&mx<=c._rect.x+c._rect.w&&my>=c._rect.y&&my<=c._rect.y+c._rect.h) {
      if (menuIndex!==i) { menuIndex=i; SFX.menu(); } return;
    }
  }
}

function pauseGame()  { if (gameState===STATE.PLAY) { openMenu(STATE.PAUSED); if (document.pointerLockElement) document.exitPointerLock(); } }
function resumeGame() {
  gameState=STATE.PLAY;
  if (canvas.requestPointerLock) canvas.requestPointerLock();
}

// ============================================================
// GAME FLOW
// ============================================================
function startNewGame() {
  levelNum=1;
  player.unlocked=[true,false,false,false];
  player.weapon=0; player.armor=0; player.hp=player.maxHp;
  ammo.bullets=40; ammo.shells=0; ammo.cells=0; ammo.rockets=0;
  save.hasUnlocked=[true,false,false,false];
  if (!save.seenIntro) { save.seenIntro=true; writeSave(); storyKind='campaign'; storyScroll=0; gameState=STATE.STORY; }
  else beginLevel();
}

function continueGame() {
  if (save.highestLevel<=1) return;
  levelNum=Math.min(CAMPAIGN.length, save.highestLevel);
  player.unlocked=save.hasUnlocked.slice();
  player.weapon=0; for (let i=0;i<4;i++) if (player.unlocked[i]) { player.weapon=i; break; }
  player.armor=0;
  ammo.bullets=Math.max(40,ammo.bullets);
  ammo.shells = player.unlocked[1]?Math.max(20,ammo.shells):0;
  ammo.cells  = player.unlocked[2]?Math.max(40,ammo.cells):0;
  ammo.rockets= player.unlocked[3]?Math.max(6,ammo.rockets):0;
  beginLevel();
}

function selectLevel(n) {
  levelNum=n;
  const inCh2=(n>5), inCh3=(n>10);
  player.unlocked=[true, n>=2||inCh2, n>=3||inCh2, n>=4||inCh2];
  if (inCh3) player.unlocked=[true,true,true,true];
  save.hasUnlocked=player.unlocked.slice();
  // Default to highest unlocked weapon
  player.weapon=0; for (let i=0;i<4;i++) if (player.unlocked[i]) player.weapon=i;
  player.armor=0; player.hp=player.maxHp;
  ammo.bullets = inCh3?120:inCh2?80:60;
  ammo.shells  = player.unlocked[1]?(inCh3?40:inCh2?30:20):0;
  ammo.cells   = player.unlocked[2]?(inCh3?80:inCh2?60:40):0;
  ammo.rockets = player.unlocked[3]?(inCh3?15:inCh2?10:5):0;
  writeSave();
  beginLevel();
}

function retryLevel() {
  player.unlocked=save.hasUnlocked.slice();
  player.weapon=0; for (let i=0;i<4;i++) if (player.unlocked[i]) player.weapon=i;
  ammo.bullets=Math.max(40,ammo.bullets);
  if (player.unlocked[1]) ammo.shells =Math.max(10,ammo.shells);
  if (player.unlocked[2]) ammo.cells  =Math.max(20,ammo.cells);
  if (player.unlocked[3]) ammo.rockets=Math.max(3,ammo.rockets);
  beginLevel();
}

function beginLevel() {
  currentLevelData=CAMPAIGN[levelNum-1];
  COLS=currentLevelData.size;
  ROWS=currentLevelData.size;
  exit={ x:COLS-2, y:ROWS-2 };
  levelKills=0;
  storyKind='intro';
  storyScroll=0;
  storyRevealLine=0; storyRevealTimer=0;
  gameState=STATE.STORY;
}

function proceedToNextLevel() {
  if (isGameFinal(levelNum)) {
    SFX.victory();
    openMenu(STATE.CREDITS);
    return;
  }
  // Check if we're finishing a chapter (levels 5 or 10)
  const wasChapterFinal = isChapterFinal(levelNum);
  const clearedChapter  = currentLevelData.chapter;
  levelNum++;
  save.highestLevel=Math.max(save.highestLevel, levelNum);
  save.hasUnlocked=player.unlocked.slice();
  writeSave();

  // Grant weapons at chapter 2 and 3 starts
  if (levelNum===6 || levelNum===11) {
    player.unlocked=[true,true,true,true];
    save.hasUnlocked=[true,true,true,true];
    writeSave();
  }

  if (wasChapterFinal) {
    SFX.chapterClear();
    storyKind='chapterclear';
    storyData=clearedChapter;
    storyScroll=0;
    storyRevealLine=0; storyRevealTimer=0;
    gameState=STATE.STORY;
  } else {
    beginLevel();
  }
}

function advanceStory() {
  if (storyKind==='victory')      { openMenu(STATE.CREDITS); return; }
  if (storyKind==='campaign')     { beginLevel(); return; }
  if (storyKind==='chapterclear') { beginLevel(); return; }
  newLevelNow(); // storyKind==='intro' — play the level
}

function newLevelNow() {
  generateMaze();
  player.x=start.x+0.5; player.y=start.y+0.5; player.dir=0;
  player.hp=player.maxHp; player.dead=false;
  player.stamina=player.maxStamina;
  player.shielding=false; player.shieldFlash=0;
  player.hasMap=false;
  // Apply per-save FOV (in radians)
  player.fov = (save.options.fov || 60) * Math.PI / 180;
  trackerActive=false;
  mapOpen=false;
  levelEnding=false;
  camBob=0; camBobPhase=0;
  screenShake=0; shakeOffX=0; shakeOffY=0;
  fadeAlpha=1;    // fade in from black
  spawnEntities();
  startMusic(currentLevelData.music);
  gameState=STATE.PLAY;
  // Reset per-level stats and clear killer attribution
  resetRunStats();
  clearKiller();
  if (canvas.requestPointerLock) canvas.requestPointerLock();
}

function gameOver() {
  player.hp=0; player.dead=true;
  SFX.playerDie();
  setTimeout(()=>openMenu(STATE.GAMEOVER), 1200);
}

// ============================================================
// UPDATE LOOP
// ============================================================
function update(dt) {
  // ── Polish modules tick every frame ─────────────────────
  tickFps(dt);
  updateToasts(dt);
  updateHitMarker(dt);
  updateDamageNumbers(dt);

  if (gameState===STATE.SPLASH) {
    tickSplash(dt);
    // Auto-transition to main menu when splash finishes (2.6s)
    if (!shouldShowSplash()) openMenu(STATE.MENU);
    return;
  }

  if (flashTimer>0)    flashTimer-=dt;
  if (cheatFeedback>0) cheatFeedback-=dt;

  // ── Screen shake decay ──────────────────────────────────
  screenShake=Math.max(0, screenShake-dt*5);
  shakeOffX = screenShake>0 ? (Math.random()-0.5)*screenShake*10 : 0;
  shakeOffY = screenShake>0 ? (Math.random()-0.5)*screenShake*8  : 0;

  // ── Fade-in overlay decay ───────────────────────────────
  fadeAlpha=Math.max(0, fadeAlpha-dt*1.8);

  // ── Story line-reveal ticker ────────────────────────────
  if (gameState===STATE.STORY) {
    storyRevealTimer+=dt;
    if (storyRevealTimer>0.32) { storyRevealLine++; storyRevealTimer=0; }
  }

  if (gameState!==STATE.PLAY) return;

  // ── Camera bob ──────────────────────────────────────────
  const moving = !player.dead &&
    (keys['w']||keys['s']||keys['a']||keys['d']||keys['arrowup']||keys['arrowdown']);
  // Shift: sprint when moving, shield when standing still
  const canSprint = player.stamina > 10;
  const sprint = moving && !!keys['shift'] && canSprint;
  if (sprint) player.stamina = Math.max(0, player.stamina - 35*dt);
  else        player.stamina = Math.min(player.maxStamina, player.stamina + (moving ? 8 : 18)*dt);
  if (moving) camBobPhase+=dt*(sprint?11:7);
  camBob += (Math.sin(camBobPhase)*(moving?(sprint?0.034:0.022):0) - camBob)*0.18;

  player.fireCooldown=Math.max(0, player.fireCooldown-dt);
  player.muzzle      =Math.max(0, player.muzzle-dt);
  player.hurtFlash   =Math.max(0, player.hurtFlash-dt*2);
  player.shieldFlash =Math.max(0, player.shieldFlash-dt*4);

  // ── Shield: Shift while standing still ──────────────────
  player.shielding = !player.dead && !!keys['shift'] && !moving && player.armor > 0;
  if (player.shielding) {
    player.armor = Math.max(0, player.armor - 8*dt);
  } else if (player.armor < player.maxArmor) {
    player.armor = Math.min(player.maxArmor, player.armor + 3*dt);
  }

  if (!player.dead) {
    let mx=0, my=0;
    if (keys['w']||keys['arrowup'])    my+=1;
    if (keys['s']||keys['arrowdown'])  my-=1;
    if (keys['a'])                     mx-=1;
    if (keys['d'])                     mx+=1;
    if (keys['arrowleft'])  player.dir-=player.rot*dt;
    if (keys['arrowright']) player.dir+=player.rot*dt;
    if (mx||my) {
      const len=Math.hypot(mx,my); mx/=len; my/=len;
      const cos=Math.cos(player.dir), sin=Math.sin(player.dir);
      const spd=player.speed*(sprint?1.7:1.0);
      const dx=(cos*my-sin*mx)*spd*dt;
      const dy=(sin*my+cos*mx)*spd*dt;
      const pad=0.2;
      if (!isWall(player.x+dx+Math.sign(dx)*pad, player.y)) player.x+=dx;
      if (!isWall(player.x, player.y+dy+Math.sign(dy)*pad)) player.y+=dy;
    }
    if (keys[' ']) fire();
  }

  // Enemy AI
  for (const e of enemies) {
    if (e.dead) { e.deathTimer+=dt; continue; }
    e.hurt    =Math.max(0, e.hurt-dt);
    e.attackCd=Math.max(0, e.attackCd-dt);
    e.fireTimer=Math.max(0, e.fireTimer-dt);
    e.walkPhase+=dt*6;
    const dx=player.x-e.x, dy=player.y-e.y;
    const dist=Math.hypot(dx,dy);
    const sightRange=e.isBoss?25:12;
    const sees=dist<sightRange && lineOfSight(e.x,e.y,player.x,player.y);
    if (e.isBoss&&sees&&Math.random()<0.002) SFX.bossRoar();
    if (sees&&!player.dead) {
      if (e.range>0&&dist<e.range*0.4) tryMove(e,-dx/dist*e.speed*dt,-dy/dist*e.speed*dt,0.3);
      else if (dist>0.9)               tryMove(e, dx/dist*e.speed*dt,  dy/dist*e.speed*dt,0.3);
      if (e.range>0&&dist<e.range&&e.fireTimer===0) { enemyFire(e); e.fireTimer=e.fireCd*(0.7+Math.random()*0.6); }
      if (e.dmg>0&&dist<1.1&&e.attackCd===0) { damagePlayer(e.dmg, e); e.attackCd=1.0; }
    }
  }

  // Enemy projectiles
  for (let i=projectiles.length-1;i>=0;i--) {
    const p=projectiles[i]; p.life-=dt;
    const nx=p.x+p.vx*dt, ny=p.y+p.vy*dt;
    if (isWall(nx,ny)||p.life<=0) {
      for (let k=0;k<6;k++) particles.push({x:p.x,y:p.y,vx:(Math.random()-0.5)*2,vy:(Math.random()-0.5)*2,life:0.3,color:p.color});
      projectiles.splice(i,1); continue;
    }
    p.x=nx; p.y=ny;
    if (Math.hypot(p.x-player.x,p.y-player.y)<0.5) {
      // Synthesise a minimal "source enemy" so noteKiller can record name/type
      const src = p.sourceType ? { type:p.sourceType, name:p.sourceName } : null;
      damagePlayer(p.dmg, src);
      projectiles.splice(i,1);
    }
  }

  // Player projectiles
  for (let i=myShots.length-1;i>=0;i--) {
    const p=myShots[i]; p.life-=dt;
    const nx=p.x+p.vx*dt, ny=p.y+p.vy*dt;
    if (isWall(nx,ny)||p.life<=0) {
      if (p.splash>0) {
        // Pass the exact wall cell that was struck so only it gets damaged
        const wallHit = isWall(nx,ny);
        explode(p.x,p.y,p.dmg,p.splash, wallHit?Math.floor(nx):-1, wallHit?Math.floor(ny):-1);
      } else for (let k=0;k<8;k++) particles.push({x:p.x,y:p.y,vx:(Math.random()-0.5)*4,vy:(Math.random()-0.5)*4,life:0.3,color:p.kind==='plasma'?'#6cf':'#fa0'});
      myShots.splice(i,1); continue;
    }
    p.x=nx; p.y=ny;
    // All shot types check enemy collision (rockets were missing this)
    let absorbed=false;
    for (const e of enemies) {
      if (e.dead) continue;
      const hitR = p.kind==='rocket' ? 0.65 : 0.5;
      if (Math.hypot(p.x-e.x,p.y-e.y)<hitR) {
        if (p.splash>0) explode(p.x,p.y,p.dmg,p.splash);
        else            damageEnemy(e,p.dmg,p.x,p.y);
        myShots.splice(i,1); absorbed=true; break;
      }
    }
    if (absorbed) continue;
  }

  // Pickups
  for (let i=pickups.length-1;i>=0;i--) {
    const p=pickups[i]; p.bob+=dt;
    if (Math.hypot(p.x-player.x,p.y-player.y)<0.6) {
      SFX.pickup();
      if (p.kind==='health')   player.hp=Math.min(player.maxHp,player.hp+25);
      else if (p.kind==='armor') player.armor=Math.min(player.maxArmor,player.armor+30);
      else if (p.kind==='map') { player.hasMap=true; flash('MAP ACQUIRED'); }
      else ammo[p.kind]=Math.min(999,ammo[p.kind]+(p.kind==='bullets'?20:p.kind==='shells'?8:p.kind==='cells'?12:3));
      if (p.kind!=='map') flash('+'+p.kind.toUpperCase());
      pickups.splice(i,1);
    }
  }
  for (let i=weaponPickups.length-1;i>=0;i--) {
    const p=weaponPickups[i]; p.bob+=dt;
    if (Math.hypot(p.x-player.x,p.y-player.y)<0.7) {
      player.unlocked[p.weapon]=true; save.hasUnlocked[p.weapon]=true; writeSave();
      const wep=WEAPONS[p.weapon];
      if (wep.ammoType==='shells')  ammo.shells +=12;
      else if (wep.ammoType==='cells')  ammo.cells  +=40;
      else if (wep.ammoType==='rockets') ammo.rockets+=5;
      player.weapon=p.weapon;
      SFX.weaponPickup(); flash('ACQUIRED: '+wep.name.toUpperCase());
      weaponPickups.splice(i,1);
      checkAchievements({ event:'weapon', weapon:p.weapon });
    }
  }

  // Particles
  for (let i=particles.length-1;i>=0;i--) {
    const p=particles[i]; p.life-=dt; p.x+=p.vx*dt; p.y+=p.vy*dt;
    if (p.life<=0) particles.splice(i,1);
  }

  // Exit trigger
  if (!player.dead && !levelEnding && Math.floor(player.x)===exit.x && Math.floor(player.y)===exit.y) {
    const alive=enemies.filter(e=>!e.dead);
    // Safety: auto-kill any unreachable enemies so the level can never be permanently stuck
    if (alive.length>0) {
      const reach=floodFillOpen(player.x, player.y);
      let stranded=0;
      for (const e of alive) {
        const ex=Math.floor(e.x), ey=Math.floor(e.y);
        if (ex<0||ey<0||ex>=COLS||ey>=ROWS||!reach[ey][ex]) { e.hp=0; e.dead=true; e.deathTimer=0; stranded++; }
      }
      if (stranded>0) { levelKills+=stranded; save.totalKills=(save.totalKills||0)+stranded; }
    }
    const living=enemies.filter(e=>!e.dead).length;
    if (living===0) {
      SFX.levelClear();
      levelEnding=true;
      save.highestLevel=Math.max(save.highestLevel, levelNum+1);
      save.hasUnlocked=player.unlocked.slice();
      // Best time tracking
      const elapsed = runElapsedSec();
      if (!save.bestTimes[levelNum] || elapsed < save.bestTimes[levelNum]) {
        save.bestTimes[levelNum] = elapsed;
      }
      writeSave();
      // Achievement triggers — pass full level-clear context
      checkAchievements({
        event:'levelclear',
        level:levelNum,
        elapsedSec:elapsed,
        damageTaken:_runStats.damageTaken,
        shotsFired:_runStats.shotsFired,
        shotsHit:_runStats.shotsHit,
      });
      gameState=STATE.LEVELEND;
      if (document.pointerLockElement) document.exitPointerLock();
    } else {
      flash(`${living} still hunt you`, true, 1200);
      const pushX=player.x-Math.cos(player.dir)*0.8;
      const pushY=player.y-Math.sin(player.dir)*0.8;
      if (!isWall(pushX,pushY)) { player.x=pushX; player.y=pushY; }
    }
  }
}

// ============================================================
// MAIN LOOP
// ============================================================
let last=performance.now();
function loop(t) {
  const dt=Math.min(0.05,(t-last)/1000);
  last=t;
  update(dt);
  switch (gameState) {
    case STATE.SPLASH:     drawSplashScreen();   break;
    case STATE.MENU:       drawMainMenu();       break;
    case STATE.STORY:      drawStoryScreen();    break;
    case STATE.PLAY:       drawWorld();          break;
    case STATE.PAUSED:     drawPauseOverlay();   break;
    case STATE.OPTIONS:    drawOptionsScreen();  break;
    case STATE.CREDITS:    drawCreditsScreen();  break;
    case STATE.LEVELSELECT:drawLevelSelectScreen();break;
    case STATE.LEVELEND:   drawLevelEndScreen(); break;
    case STATE.GAMEOVER:   drawGameOverScreen(); break;
    case STATE.VICTORY:    drawVictoryScreen();  break;
  }
  // Toasts and confirm dialog draw on TOP of everything
  drawToasts();
  drawConfirmDialog();
  requestAnimationFrame(loop);
}

function resize() {
  canvas.width  = Math.min(window.innerWidth  - 20, 1280);
  canvas.height = Math.min(window.innerHeight - 20, 800);
}
window.addEventListener('resize', resize);
resize();

// ── Boot ──────────────────────────────────────────────────
buildTextures();
loadSprites();
// Splash screen plays once per session, then hands off to the main menu.
if (shouldShowSplash()) gameState = STATE.SPLASH;
else openMenu(STATE.MENU);
requestAnimationFrame(loop);
