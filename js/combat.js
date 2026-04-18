'use strict';

// ============================================================
// FLASH TEXT
// ============================================================
let flashText = '', flashTimer = 0, flashBad = false;
function flash(text, bad = false, ms = 1800) {
  flashText = text; flashBad = bad; flashTimer = ms / 1000;
}

// ============================================================
// PLAYER COMBAT
// ============================================================
function fire() {
  const w = WEAPONS[player.weapon];
  if (player.fireCooldown > 0 || player.dead) return;
  if (!unlimitedAmmo) {
    if (ammo[w.ammoType] < w.cost) { SFX.empty(); player.fireCooldown = 0.25; return; }
    ammo[w.ammoType] -= w.cost;
  }
  player.fireCooldown = w.cooldown;
  player.muzzle = 0.08;
  noteShotFired();
  // Weapon recoil shake: heavy weapons kick harder
  if (player.weapon === 1) addShake(0.20);       // shotgun
  else if (player.weapon === 3) addShake(0.15);  // rocket launcher
  SFX[w.sfx]();

  if (w.kind === 'plasma' || w.kind === 'rocket') {
    const v = w.kind === 'plasma' ? 12 : 8;
    // Offset muzzle so projectile originates from gun barrel, not player forehead
    const muz = 0.38;
    myShots.push({
      x: player.x + Math.cos(player.dir) * muz,
      y: player.y + Math.sin(player.dir) * muz,
      vx: Math.cos(player.dir) * v,
      vy: Math.sin(player.dir) * v,
      dmg: w.dmg, life: 2.5, kind: w.kind, splash: w.splash || 0,
    });
    return;
  }

  for (let p = 0; p < w.pellets; p++) {
    const spread = (Math.random() - 0.5) * w.spread * 2;
    const angle  = player.dir + spread;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const r = castRay(angle);
    const wallDist = r.dist;

    let best = null, bestDist = Infinity;
    for (const e of enemies) {
      if (e.dead) continue;
      const relX = e.x - player.x, relY = e.y - player.y;
      const dist = Math.hypot(relX, relY);
      if (dist > w.range || dist > wallDist) continue;
      const rayAng = Math.atan2(relY, relX);
      let diff = rayAng - angle;
      while (diff >  Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const perp = Math.abs(Math.sin(diff) * dist);
      if (perp < 0.35 * e.size && Math.cos(diff) > 0 && dist < bestDist) {
        best = e; bestDist = dist;
      }
    }
    if (best) {
      damageEnemy(best, w.dmg, player.x + cos * bestDist, player.y + sin * bestDist);
    } else {
      const hx = player.x + cos * wallDist * 0.98;
      const hy = player.y + sin * wallDist * 0.98;
      for (let k = 0; k < 4; k++)
        particles.push({ x:hx, y:hy, vx:(Math.random()-0.5)*1.5, vy:(Math.random()-0.5)*1.5, life:0.25, color:'#ccc' });
    }
  }
}

function damageEnemy(e, dmg, hx, hy) {
  e.hp  -= dmg;
  e.hurt = 0.2;
  SFX.enemyHit();
  // Polish: track hit, flash hit-marker, push damage number
  noteShotHit();
  pushDamageNumber(e.x, e.y - 0.3, dmg, e.isBoss);
  if (save.options.hitMarkers) flashHitMarker(e.hp <= 0);
  for (let k = 0; k < 6; k++)
    particles.push({ x:hx, y:hy, vx:(Math.random()-0.5)*2, vy:(Math.random()-0.5)*2, life:0.4, color: e.isBoss ? '#f80' : '#f44' });

  if (e.hp <= 0) {
    e.dead = true; e.deathTimer = 0;
    levelKills++;
    save.totalKills = (save.totalKills || 0) + 1;
    trackKill(e.type);
    if (e.isBoss) { SFX.bossDie(); flash(e.name + ' SLAIN!'); }
    else          SFX.enemyDie();
    // Achievement triggers — kill milestones and boss-specific
    checkAchievements({ event:'kill', killedType:e.type, killedBoss:e.isBoss?e.type:null });
  }
}

function explode(x, y, dmg, radius, hitWx=-1, hitWy=-1) {
  for (let k = 0; k < 30; k++)
    particles.push({
      x, y,
      vx: (Math.random()-0.5)*5, vy: (Math.random()-0.5)*5,
      life: 0.5 + Math.random()*0.3,
      color: Math.random() < 0.5 ? '#fa0' : '#f40',
    });
  addShake(1.2);
  SFX.explosion();
  for (const e of enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.x-x, e.y-y);
    if (d < radius) damageEnemy(e, dmg * (1 - d/radius), e.x, e.y);
  }
  const dp = Math.hypot(player.x-x, player.y-y);
  if (dp < radius) damagePlayer(dmg * 0.4 * (1 - dp/radius));

  // ── Rocket wall destruction: point-impact only ──────────
  // Only the exact wall cell the rocket struck is damaged.
  // Enemies and the player are still hit by the full AOE above.
  if (hitWx>=1 && hitWy>=1 && hitWx<COLS-1 && hitWy<ROWS-1) {
    if (grid[hitWy][hitWx]===1 && wallHP[hitWy] && wallHP[hitWy][hitWx]>=0) {
      wallHP[hitWy][hitWx]--;
      if (wallHP[hitWy][hitWx]<=0) {
        // Second hit: wall blows open
        grid[hitWy][hitWx]=0;
        for (let k=0;k<14;k++) particles.push({
          x:hitWx+Math.random(), y:hitWy+Math.random(),
          vx:(Math.random()-0.5)*5, vy:(Math.random()-0.5)*5,
          life:0.5+Math.random()*0.4, color:k%3?'#888':'#aaa',
        });
        checkAchievements({ event:'wallbroken' });
      }
      // First hit: crack state visible via wallHP===1 check in render.js
    }
  }
}

function enemyFire(e) {
  const dx = player.x - e.x, dy = player.y - e.y;
  const dist = Math.hypot(dx, dy);
  projectiles.push({
    x: e.x, y: e.y,
    vx: dx/dist * e.projSpeed,
    vy: dy/dist * e.projSpeed,
    dmg: e.projDmg, life: 3,
    color: e.isBoss ? '#f80' : '#a4f',
    // Tag projectile with shooter info so death can be attributed
    sourceType: e.type, sourceName: e.name || e.type,
  });
  SFX.fireball();
}

function damagePlayer(dmg, sourceEnemy) {
  // HEALTH cheat — full invincibility, but still register the hit visually
  if (typeof godMode !== 'undefined' && godMode) {
    player.hurtFlash = 0.4;
    return;
  }
  if (player.shielding && player.armor > 0) {
    // Shield blocks 85% — armor takes 1.4× the absorbed damage (active parry cost)
    const blocked = dmg * 0.85;
    player.armor  = Math.max(0, player.armor - blocked * 1.4);
    player.hp    -= Math.max(0, dmg - blocked);
    player.shieldFlash = 0.5;
    addShake(0.3);
  } else {
    const absorb = Math.min(player.armor, dmg * 0.5);
    player.armor -= absorb;
    player.hp    -= (dmg - absorb);
    player.hurtFlash = 1;
    addShake(0.5);
  }
  SFX.playerHurt();
  noteDamageTaken(dmg);
  if (sourceEnemy) noteKiller(sourceEnemy);
  if (player.hp <= 0) gameOver();
}
