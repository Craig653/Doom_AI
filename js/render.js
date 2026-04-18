'use strict';

// Shared tracker state — computed once per frame in drawWorld(),
// consumed by drawMinimap(), drawPathBreadcrumbs(), drawEnemyTracker().
let trackerPath=null, trackerTarget=null;

// ============================================================
// RAYCASTING  (DDA)
// ============================================================
function castRay(angle) {
  const sin=Math.sin(angle), cos=Math.cos(angle);
  let mapX=Math.floor(player.x), mapY=Math.floor(player.y);
  const dX=Math.abs(1/cos), dY=Math.abs(1/sin);
  let sX,sY,stX,stY, hit=0, side=0;
  if (cos<0){stX=-1;sX=(player.x-mapX)*dX;}else{stX=1;sX=(mapX+1-player.x)*dX;}
  if (sin<0){stY=-1;sY=(player.y-mapY)*dY;}else{stY=1;sY=(mapY+1-player.y)*dY;}
  for (let i=0;i<96&&!hit;i++) {
    if (sX<sY){sX+=dX;mapX+=stX;side=0;}else{sY+=dY;mapY+=stY;side=1;}
    if (mapX<0||mapY<0||mapX>=COLS||mapY>=ROWS) break;
    if (grid[mapY][mapX]===1) hit=1;
  }
  const dist=side===0?(mapX-player.x+(1-stX)/2)/cos:(mapY-player.y+(1-stY)/2)/sin;
  const isExitWall=hit&&(Math.abs(mapX-exit.x)<=1&&Math.abs(mapY-exit.y)<=1);
  let wallX=side===0?player.y+dist*sin:player.x+dist*cos;
  wallX-=Math.floor(wallX);
  return{dist:Math.max(0.01,dist),side,hit,isExitWall,mapX,mapY,wallX};
}

// ============================================================
// WALL DECAL SELECTION
// Returns the overlay texture key for a wall cell, or null.
// Uses value-noise hash of map coords so each cell is consistent.
// ============================================================
function wallDecal(theme, mx, my) {
  const h = vn(mx, my, 13);
  if (theme==='stone'||theme==='brick') {
    if (h < 0.13) return 'ovr_vine';
    if (h < 0.30) return 'ovr_crack';
  } else if (theme==='metal') {
    if (h < 0.20) return 'ovr_crack';
    if (h < 0.40) return 'ovr_leak';
  } else if (theme==='hell') {
    if (h < 0.18) return 'ovr_crack';
    if (h < 0.36) return 'ovr_rune';
  } else if (theme==='void') {
    if (h < 0.28) return 'ovr_rune';
    if (h < 0.42) return 'ovr_crack';
  }
  return null;
}

// Second overlay pass — adds layered variety using a different noise seed.
// Hell gets blood, void gets extra runes, stone/brick get extra cracks.
function wallDecal2(theme, mx, my) {
  const h = vn(mx, my, 37);
  if (theme==='hell') {
    if (h < 0.22) return 'ovr_blood';
    if (h < 0.42) return 'ovr_crack';
  } else if (theme==='void') {
    if (h < 0.32) return 'ovr_rune';
    if (h < 0.46) return 'ovr_crack';
  } else if (theme==='stone'||theme==='brick') {
    if (h < 0.24) return 'ovr_crack';
    if (h < 0.36) return 'ovr_vine';
  } else if (theme==='metal') {
    if (h < 0.28) return 'ovr_leak';
    if (h < 0.40) return 'ovr_crack';
  }
  return null;
}

// ============================================================
// CHAPTER COLOUR PALETTE
// ============================================================
const CH_PAL = {
  1:{ skyTop:'#0a0a14', skyBot:'#1a1820', flrTop:'#1a1008', flrBot:'#3a2012', fog:'0,0,0',     hudBorder:'#550', accent:'#f44' },
  2:{ skyTop:'#060508', skyBot:'#121018', flrTop:'#0a0805', flrBot:'#201205', fog:'20,5,0',     hudBorder:'#640', accent:'#f80' },
  3:{ skyTop:'#050010', skyBot:'#150028', flrTop:'#050015', flrBot:'#0a0025', fog:'10,0,30',    hudBorder:'#528', accent:'#c4f' },
};
function chPal() { return CH_PAL[currentLevelData ? currentLevelData.chapter : 1]; }

// ============================================================
// WORLD RENDERER
// ============================================================
function drawWorld() {
  const W=canvas.width, H=canvas.height;
  const theme=currentLevelData.theme;
  const ch=currentLevelData.chapter;
  const pal=chPal();
  const now=performance.now();

  // ── Tracker: find nearest enemy + BFS path (once per frame) ─
  trackerPath=null; trackerTarget=null;
  if (trackerActive) {
    let _nd=Infinity;
    for (const e of enemies) {
      if (e.dead) continue;
      const _d=Math.hypot(e.x-player.x,e.y-player.y);
      if (_d<_nd) { _nd=_d; trackerTarget=e; }
    }
    if (trackerTarget) {
      trackerPath=findPath(player.x,player.y,trackerTarget.x,trackerTarget.y);
    } else {
      // All enemies dead — path to the exit portal instead
      trackerPath=findPath(player.x,player.y,exit.x+0.5,exit.y+0.5);
    }
  }

  // ── Camera bob  ───────────────────────────────────────────
  const vertOff = camBob * H * 0.28;

  // ── Sky / floor  ──────────────────────────────────────────
  let skyT=pal.skyTop, skyB=pal.skyBot, flrT=pal.flrTop, flrB=pal.flrBot;
  if (theme==='hell'&&ch===3)  { skyT='#180008'; skyB='#2e0012'; flrT='#180008'; flrB='#2e0012'; }
  else if (theme==='hell')     { skyT='#1a0000'; skyB='#400010'; flrT='#200000'; flrB='#450'; }
  else if (theme==='void')     { skyT='#000008'; skyB='#08002a'; flrT='#050015'; flrB='#0a0025'; }
  else if (theme==='metal')    { skyT='#040406'; skyB='#0c0e12'; flrT='#0a0a0c'; flrB='#161820'; }

  const skyG=ctx.createLinearGradient(0,0,0,H/2+vertOff);
  skyG.addColorStop(0,skyT); skyG.addColorStop(1,skyB);
  ctx.fillStyle=skyG; ctx.fillRect(0,0,W,H/2+vertOff);

  const flrG=ctx.createLinearGradient(0,H/2+vertOff,0,H);
  flrG.addColorStop(0,flrT); flrG.addColorStop(1,flrB);
  ctx.fillStyle=flrG; ctx.fillRect(0,H/2+vertOff,W,H/2-vertOff);

  // ── Apply screen shake offset  ────────────────────────────
  ctx.save();
  ctx.translate(shakeOffX, shakeOffY + vertOff);

  const tex=textures[theme]||textures.stone;
  const exitTex=textures.exit;
  const numRays=Math.floor(W/2);
  const colWidth=W/numRays;
  zBuffer=new Array(W);

  // ── Wall columns  ─────────────────────────────────────────
  for (let i=0;i<numRays;i++) {
    const camX=2*i/numRays-1;
    const angle=player.dir+Math.atan(camX*Math.tan(player.fov/2));
    const r=castRay(angle);
    const cd=r.dist*Math.cos(angle-player.dir);
    const wallH=Math.min(H*4, H/cd);
    const y0=(H-wallH)/2;
    const useTex=r.isExitWall?exitTex:tex;
    const texX=Math.floor(r.wallX*TEX_SIZE);
    const x=Math.floor(i*colWidth);
    const cw=Math.ceil(colWidth)+1;
    ctx.drawImage(useTex,texX,0,1,TEX_SIZE,x,y0,cw,wallH);
    // Wall decal overlays (vines/cracks/runes/leaks/blood + damage state)
    if (!r.isExitWall) {
      const cracked = wallHP && wallHP[r.mapY] && wallHP[r.mapY][r.mapX]===1;
      if (cracked) {
        // Damaged wall: bold crack overlay so player can see it clearly
        ctx.globalAlpha=0.86;
        ctx.drawImage(textures.ovr_crack,texX,0,1,TEX_SIZE,x,y0,cw,wallH);
        ctx.globalAlpha=1;
      } else {
        // Primary theme decal
        const ovrKey=wallDecal(theme,r.mapX,r.mapY);
        if (ovrKey && textures[ovrKey]) {
          ctx.globalAlpha=0.62;
          ctx.drawImage(textures[ovrKey],texX,0,1,TEX_SIZE,x,y0,cw,wallH);
          ctx.globalAlpha=1;
        }
        // Secondary variety overlay (different noise seed)
        const ovrKey2=wallDecal2(theme,r.mapX,r.mapY);
        if (ovrKey2 && textures[ovrKey2]) {
          ctx.globalAlpha=0.40;
          ctx.drawImage(textures[ovrKey2],texX,0,1,TEX_SIZE,x,y0,cw,wallH);
          ctx.globalAlpha=1;
        }
      }
    }
    // Distance-based darkening  + side shading
    let dim=Math.min(0.78,cd/13)+(r.side===1?0.15:0);
    dim=Math.min(0.92,dim);
    if (dim>0.02) { ctx.fillStyle=`rgba(0,0,0,${dim})`; ctx.fillRect(x,y0,cw,wallH); }
    // Coloured depth fog
    const fogAmt=Math.max(0,Math.min(0.55,(cd-6)/12));
    if (fogAmt>0.01) { ctx.fillStyle=`rgba(${pal.fog},${fogAmt})`; ctx.fillRect(x,y0,cw,wallH); }
    for (let k=0;k<cw;k++) zBuffer[x+k]=cd;
  }

  // ── Sprites  ─────────────────────────────────────────────
  const sprites=[];
  for (const e of enemies)       sprites.push({kind:'enemy', ref:e, ox:e.x,oy:e.y});
  for (const p of pickups)       sprites.push({kind:'pickup',ref:p, ox:p.x,oy:p.y});
  for (const p of weaponPickups) sprites.push({kind:'weapon',ref:p, ox:p.x,oy:p.y});
  for (const p of projectiles)   sprites.push({kind:'proj',  ref:p, ox:p.x,oy:p.y});
  for (const p of myShots)       sprites.push({kind:'myshot',ref:p, ox:p.x,oy:p.y});
  const vis=[];
  for (const s of sprites) {
    const rx=s.ox-player.x, ry=s.oy-player.y;
    let diff=Math.atan2(ry,rx)-player.dir;
    while(diff>Math.PI)  diff-=Math.PI*2;
    while(diff<-Math.PI) diff+=Math.PI*2;
    const dist=Math.hypot(rx,ry);
    const cd=Math.cos(diff)*dist;
    if (cd<0.1||Math.abs(diff)>player.fov) continue;
    const sx=W/2+Math.tan(diff)/Math.tan(player.fov/2)*W/2;
    vis.push({...s,cameraDist:cd,screenX:sx,size:H/cd});
  }
  vis.sort((a,b)=>b.cameraDist-a.cameraDist);
  for (const s of vis) {
    if      (s.kind==='enemy')  drawEnemy(s.ref,s.cameraDist,s.screenX,s.size,H);
    else if (s.kind==='pickup') drawPickup(s.ref,s.cameraDist,s.screenX,s.size*0.6,H,false);
    else if (s.kind==='weapon') drawPickup(s.ref,s.cameraDist,s.screenX,s.size*0.7,H,true);
    else {
      const col=s.kind==='myshot'?(s.ref.kind==='rocket'?'#fa0':'#6cf'):s.ref.color;
      drawProjectile({color:col},s.cameraDist,s.screenX,s.size,H);
    }
  }

  // ── Particles  ───────────────────────────────────────────
  for (const p of particles) {
    let diff=Math.atan2(p.y-player.y,p.x-player.x)-player.dir;
    while(diff>Math.PI)  diff-=Math.PI*2;
    while(diff<-Math.PI) diff+=Math.PI*2;
    const dist=Math.hypot(p.x-player.x,p.y-player.y);
    const cd=Math.cos(diff)*dist;
    if (cd<0.1||Math.abs(diff)>player.fov) continue;
    const sx=W/2+Math.tan(diff)/Math.tan(player.fov/2)*W/2;
    const sz=Math.max(2,H/cd*0.05);
    const col=Math.min(W-1,Math.max(0,sx|0));
    if (zBuffer[col]!==undefined&&zBuffer[col]<cd) continue;
    ctx.fillStyle=p.color; ctx.globalAlpha=Math.max(0,p.life*2);
    ctx.fillRect(sx-sz/2,H/2-sz/2,sz,sz); ctx.globalAlpha=1;
  }

  // ── Path breadcrumbs (floor-level trail)  ────────────────
  if (trackerPath && trackerPath.length>0) drawPathBreadcrumbs();

  ctx.restore(); // end shake translate

  // ── Damage numbers (world-space, before HUD) ─────────────
  drawDamageNumbers();

  // ── Brightness/gamma overlay (full-screen tint) ──────────
  applyBrightness();

  // ── Weapon  ──────────────────────────────────────────────
  drawWeapon();
  drawHUD();
  drawMinimap();
  drawCrosshair();
  drawHitMarker();
  drawEnemyTracker();
  drawFps();

  // ── Vignette  ────────────────────────────────────────────
  const vig=ctx.createRadialGradient(W/2,H/2,H*0.18,W/2,H/2,H*0.82);
  vig.addColorStop(0,'rgba(0,0,0,0)');
  vig.addColorStop(1,'rgba(0,0,0,0.62)');
  ctx.fillStyle=vig; ctx.fillRect(0,0,W,H);

  // ── Hurt vignette  ───────────────────────────────────────
  if (player.hurtFlash>0) {
    const hv=ctx.createRadialGradient(W/2,H/2,H*0.1,W/2,H/2,H*0.7);
    hv.addColorStop(0,'rgba(255,0,0,0)');
    hv.addColorStop(1,`rgba(220,0,0,${player.hurtFlash*0.55})`);
    ctx.fillStyle=hv; ctx.fillRect(0,0,W,H);
  }

  // ── Shield vignette  ─────────────────────────────────────
  if (player.shielding || player.shieldFlash>0) {
    const sa=player.shielding
      ? (0.14+0.06*Math.sin(performance.now()*0.005))
      : player.shieldFlash*0.38;
    const sv=ctx.createRadialGradient(W/2,H/2,H*0.15,W/2,H/2,H*0.72);
    sv.addColorStop(0,'rgba(0,80,255,0)');
    sv.addColorStop(1,`rgba(0,130,255,${sa})`);
    ctx.fillStyle=sv; ctx.fillRect(0,0,W,H);
  }

  // ── Flash text  ──────────────────────────────────────────
  if (flashTimer>0) {
    ctx.textAlign='center'; ctx.globalAlpha=Math.min(1,flashTimer);
    ctx.font='bold 30px "Courier New"';
    // drop shadow
    ctx.fillStyle='rgba(0,0,0,0.7)';
    ctx.fillText(flashText,W/2+2,H*0.26+2);
    ctx.fillStyle=flashBad?'#ff6a6a':'#7fd';
    ctx.fillText(flashText,W/2,H*0.26);
    ctx.globalAlpha=1; ctx.textAlign='start';
  }

  // ── Fade overlay (level transitions)  ────────────────────
  if (fadeAlpha>0) {
    ctx.fillStyle=`rgba(0,0,0,${fadeAlpha})`; ctx.fillRect(0,0,W,H);
  }

  // ── Full-screen map overlay  ──────────────────────────────
  if (mapOpen) drawFullMap();
}

// ============================================================
// ENEMY DRAWING — bitmap sprites with procedural fallback
// ============================================================
function drawEnemy(e, cd, sx, size, H) {
  const sprMap = spriteImages[e.type];
  if (!sprMap) { _drawEnemyProcedural(e, cd, sx, size, H); return; }

  // Always south (front-facing billboard)
  const img = sprMap['south'];
  if (!img || !img.complete || img.naturalWidth === 0) {
    _drawEnemyProcedural(e, cd, sx, size, H); return;
  }

  const scale  = e.isBoss ? 1.8 : 1.0;
  const h      = size * scale;
  const aspect = img.naturalWidth / img.naturalHeight;
  const w      = h * aspect;
  if (w < 1 || h < 1) return;

  const x0i = Math.floor(sx - w / 2);
  const ww  = Math.ceil(w);

  // ── Per-column z-buffer occlusion ──────────────────────────
  // Walk every screen column the sprite covers, accumulate runs
  // of visible columns, and only blit those strips. This mirrors
  // Doom's classic vertical-strip sprite renderer and prevents
  // the "see whole enemy through a wall" bug that single-sample
  // z-tests cause when a sprite is partly poking out from cover.
  const W = canvas.width;
  const ranges = [];
  let runStart = -1;
  for (let col = 0; col < ww; col++) {
    const screenCol = x0i + col;
    const occluded =
      screenCol < 0 || screenCol >= W ||
      (zBuffer[screenCol] !== undefined && zBuffer[screenCol] < cd);
    if (occluded) {
      if (runStart >= 0) { ranges.push([runStart, col]); runStart = -1; }
    } else if (runStart < 0) {
      runStart = col;
    }
  }
  if (runStart >= 0) ranges.push([runStart, ww]);
  if (ranges.length === 0) return; // every column behind a wall

  const shade = Math.max(0.2, 1 - cd / 18);
  const dy    = Math.floor(H / 2 - h / 2);

  if (e.dead) {
    const dt2  = Math.min(1, e.deathTimer / 0.6);
    const fade = Math.max(0, 1 - dt2);
    drawSpriteHurt(img, x0i, dy, ww, Math.ceil(h), shade * 0.5, 0, fade, ranges);
    return;
  }

  const bob = Math.sin(e.walkPhase) * h * 0.025;
  drawSpriteHurt(img, x0i, Math.floor(dy + bob), ww, Math.ceil(h), shade, e.hurt, undefined, ranges);
}

// ── Procedural silhouette fallback (used if sprite not loaded) ──
function _drawEnemyProcedural(e, cd, sx, size, H) {
  const t=ENEMY_TYPES[e.type];
  const scale=e.isBoss?1.8:1.0;
  const h=size*scale, w=size*0.7*scale;
  const x0=Math.floor(sx-w/2), y0=Math.floor(H/2-h/2);
  const shade=Math.max(0.25,1-cd/18);
  const pixW=Math.max(1,Math.round(w/(e.isBoss?22:14)));
  const cols=Math.ceil(w/pixW);
  const bob=e.dead?0:Math.sin(e.walkPhase)*h*0.025;
  for (let c=0;c<cols;c++) {
    const sx2=x0+c*pixW;
    if (sx2<0||sx2>=canvas.width) continue;
    const col=Math.min(canvas.width-1,Math.max(0,sx2|0));
    if (zBuffer[col]!==undefined&&zBuffer[col]<cd) continue;
    _drawEnemyColumn(e,t,sx2,y0+bob,pixW,h,c/(Math.max(1,cols-1)),shade);
  }
}

function _drawEnemyColumn(e, t, x, y, w, h, u, shade) {
  if (e.dead) {
    const dt2=Math.min(1,e.deathTimer/0.5);
    const sq=h*(1-dt2*0.8);
    const [br,bg,bb]=t.color;
    ctx.fillStyle=`rgb(${br*0.45*shade|0},${bg*0.45*shade|0},${bb*0.45*shade|0})`;
    ctx.fillRect(x,y+h-sq,w+1,sq);
    return;
  }
  const hit=e.hurt>0?1:0;
  const [br,bg,bb]=t.color;
  // fill helper: ya,yb in 0-1 of sprite height
  const F=(ya,yb,r,g,b,a=1)=>{
    if (yb<=ya) return;
    if (a<1) ctx.globalAlpha=a;
    ctx.fillStyle=`rgb(${Math.min(255,r*(hit?1.35:1))|0},${Math.min(255,g*(hit?1.15:1))|0},${Math.min(255,b)|0})`;
    ctx.fillRect(x,y+h*ya,w+1,h*(yb-ya));
    if (a<1) ctx.globalAlpha=1;
  };
  const C=(r,g,b)=>[r*shade|0,g*shade|0,b*shade|0]; // apply shade
  const [r,g,b]=C(br,bg,bb);
  const [dr,dg,db]=C(br*0.55,bg*0.55,bb*0.55);
  const [lr,lg,lb]=C(Math.min(255,br*1.4),Math.min(255,bg*1.4),Math.min(255,bb*1.4));

  // ── Imp ────────────────────────────────────────────────
  if (e.type==='imp') {
    if (u>0.17&&u<0.34) F(0,0.20,40,5,5);       // left horn
    if (u>0.66&&u<0.82) F(0,0.20,40,5,5);       // right horn
    if (u>0.12&&u<0.88) F(0.12,0.36,r,g,b);     // head
    if (u>0.28&&u<0.40) F(0.17,0.25,255,210,0); // left eye
    if (u>0.60&&u<0.72) F(0.17,0.25,255,210,0); // right eye
    if (u>0.30&&u<0.70) F(0.28,0.34,15,0,0);    // snarl
    F(0.36,0.82,dr,dg,db);                       // body (all columns)
    if (u<0.14) F(0.38,0.72,dr,dg,db);           // left arm
    if (u>0.86) F(0.38,0.72,dr,dg,db);           // right arm
    if (u<0.08) F(0.65,0.74,10,10,10);           // left claw
    if (u>0.92) F(0.65,0.74,10,10,10);           // right claw
    if (u>0.20&&u<0.44) F(0.82,1.00,dr,0,0);    // legs
    if (u>0.56&&u<0.80) F(0.82,1.00,dr,0,0);
    return;
  }
  // ── Brute ──────────────────────────────────────────────
  if (e.type==='brute') {
    if (u>0.08&&u<0.92) F(0.00,0.30,r,g,b);     // huge domed head
    if (u>0.25&&u<0.38) F(0.07,0.16,255,70,0);  // L eye (rage)
    if (u>0.62&&u<0.75) F(0.07,0.16,255,70,0);  // R eye
    if (u>0.30&&u<0.70) F(0.22,0.28,20,5,5);    // brow ridge
    F(0.28,0.78,dr,dg,db);                        // body
    if (u<0.14) F(0.22,0.58,r,g,b);              // L shoulder/arm
    if (u>0.86) F(0.22,0.58,r,g,b);              // R shoulder/arm
    if (u<0.09) F(0.52,0.70,lr,lg,lb);           // L fist
    if (u>0.91) F(0.52,0.70,lr,lg,lb);           // R fist
    if (u>0.22&&u<0.44) F(0.78,1.00,dr,0,0);    // L leg (thick)
    if (u>0.56&&u<0.78) F(0.78,1.00,dr,0,0);    // R leg
    return;
  }
  // ── Shade ──────────────────────────────────────────────
  if (e.type==='shade') {
    const d=Math.abs(u-0.5);
    const int=Math.max(0,1-d/0.42);
    if (int>0) F(0.08,0.68,r*int|0,g*int|0,Math.min(255,b*int+30)|0);
    if (d<0.18) F(0.22,0.42,200,160,255);        // bright core
    if (d<0.28) F(0.38,0.52,lr,lg,lb);           // inner glow
    // wispy tendrils at bottom
    if (d<0.38 && Math.sin(u*Math.PI*5)>0.2) F(0.60,0.90,dr,dg,Math.min(255,db+40)|0,0.7);
    // "eye"
    if (u>0.38&&u<0.62) F(0.18,0.28,220,180,255);
    return;
  }
  // ── Zombie ─────────────────────────────────────────────
  if (e.type==='zombie') {
    const tilt=(u-0.5)*0.22; // hunched lean
    if (Math.abs(u-0.38)<0.27) F(0.04+tilt,0.32+tilt,r,g,b);      // head (left-offset)
    if (u>0.24&&u<0.36) F(0.11+tilt,0.22+tilt,0,220,60);           // L eye (toxic)
    if (u>0.44&&u<0.56) F(0.11+tilt,0.22+tilt,0,220,60);           // R eye
    F(0.30+tilt,0.80,dr,dg,db);                                      // body
    if (u>0.72) F(0.44,0.80,r,g*0.5|0,b*0.5|0);                   // dragging arm
    if (u>0.18&&u<0.42) F(0.80,1.00,dr,dg*0.4|0,0);               // L leg
    if (u>0.56&&u<0.74) F(0.84,1.00,dr,dg*0.3|0,0);               // R leg (shorter - limp)
    return;
  }
  // ── Hellknight ─────────────────────────────────────────
  if (e.type==='hellknight') {
    if (u>0.10&&u<0.90) F(0.00,0.08,15,15,20);  // helm top
    if (u>0.12&&u<0.88) F(0.04,0.28,35,35,45);  // helm
    if (u>0.24&&u<0.76) F(0.10,0.20,255,110,0); // visor glow
    if (u>0.08&&u<0.92) F(0.28,0.72,dr,dg,db);  // armor body
    // Chest plate highlight
    if (u>0.30&&u<0.70) F(0.32,0.55,r*0.7|0,g*0.7|0,b*0.7|0);
    // Pauldrons
    if (u<0.16) F(0.22,0.50,45,45,55);
    if (u>0.84) F(0.22,0.50,45,45,55);
    // Armored greaves
    if (u>0.20&&u<0.44) F(0.72,1.00,30,30,42);
    if (u>0.56&&u<0.80) F(0.72,1.00,30,30,42);
    // Boot glow
    if (u>0.22&&u<0.38) F(0.92,1.00,255,80,0);
    if (u>0.62&&u<0.78) F(0.92,1.00,255,80,0);
    return;
  }
  // ── Revenant ───────────────────────────────────────────
  if (e.type==='revenant') {
    const d=Math.abs(u-0.5);
    if (u>0.12&&u<0.88) F(0.00,0.30,r,g,b);     // skull
    if (u>0.20&&u<0.38) F(0.04,0.21,5,5,5);     // L socket
    if (u>0.62&&u<0.80) F(0.04,0.21,5,5,5);     // R socket
    if (u>0.23&&u<0.36) F(0.06,0.18,255,220,0); // L eye glow
    if (u>0.64&&u<0.77) F(0.06,0.18,255,220,0); // R eye glow
    if (u>0.18&&u<0.82) F(0.24,0.32,5,5,5);     // jaw gap
    // Ribs (vertical bars)
    if (Math.sin(u*Math.PI*8)>0.3 && d<0.42) F(0.34,0.66,r*0.8|0,g*0.8|0,b*0.8|0);
    // Smoke wisps at bottom
    if (d<0.35) F(0.66,0.92,dr,dg,Math.min(255,db+60)|0,0.65);
    // Shoulder launchers
    if (u<0.12) F(0.28,0.50,lr,lg,lb);
    if (u>0.88) F(0.28,0.50,lr,lg,lb);
    return;
  }
  // ── Cultlord (boss) ────────────────────────────────────
  if (e.type==='cultlord') {
    if (u>0.18&&u<0.82) F(0.03,0.26,8,8,14);    // cowl shadow
    if (u>0.28&&u<0.72) F(0.11,0.24,r,g,b);     // face glow
    if (u>0.30&&u<0.42) F(0.13,0.21,255,0,255); // L eye
    if (u>0.58&&u<0.70) F(0.13,0.21,255,0,255); // R eye
    F(0.26,0.52,dr,dg,db);                        // upper robe
    F(0.52,1.00,r*0.6|0,g*0.6|0,Math.min(255,b+20)|0); // lower robe (wider)
    // Robe pattern
    if (Math.abs(Math.sin(u*Math.PI*6))>0.72) F(0.55,0.95,Math.min(255,r+40)|0,g,Math.min(255,b+50)|0);
    // Staff (rightmost columns)
    if (u>0.87) F(-0.05,1.02,160,120,50);
    if (u>0.88&&u<0.93) F(0.0,0.08,255,200,0);  // staff orb
    return;
  }
  // ── Generic boss (azathor / daemon / titan / oblivion) ─
  if (u>0.08&&u<0.92) F(0.00,0.28,r,g,b);       // head
  // Crown horns
  if (u>0.14&&u<0.28) F(-0.14,0.06,Math.min(255,r*1.8)|0,0,0);
  if (u>0.72&&u<0.86) F(-0.14,0.06,Math.min(255,r*1.8)|0,0,0);
  if (u>0.42&&u<0.58) F(-0.08,0.02,lr,lg,lb);   // centre crest
  if (u>0.24&&u<0.38) F(0.07,0.17,255,200,0);   // L eye
  if (u>0.62&&u<0.76) F(0.07,0.17,255,200,0);   // R eye
  if (u>0.04&&u<0.96) F(0.28,0.82,dr,dg,db);    // body
  if (u<0.10||u>0.90) F(0.25,0.68,r,g,b);       // wide shoulder slabs
  if (u>0.20&&u<0.44) F(0.82,1.00,dr,dg,db);    // L leg
  if (u>0.56&&u<0.80) F(0.82,1.00,dr,dg,db);    // R leg
  // Glowing chest sigil
  if (u>0.38&&u<0.62) F(0.38,0.52,Math.min(255,lr+60)|0,lg,Math.min(255,lb+40)|0);
}

// ============================================================
// PICKUPS
// ============================================================
function drawPickup(p, cd, sx, size, H, isWeapon) {
  const bob=Math.sin(p.bob*3)*4;
  const h=size*(isWeapon?0.7:0.45), w=size*(isWeapon?0.8:0.5);
  const x0=Math.floor(sx-w/2);
  const y0=Math.floor(H/2+(isWeapon?-h*0.2:h*0.6)+bob);
  const col=Math.min(canvas.width-1,Math.max(0,sx|0));
  if (zBuffer[col]!==undefined&&zBuffer[col]<cd) return;
  if (isWeapon) {
    ctx.fillStyle=p.weapon===1?'#7a5030':p.weapon===2?'#4488cc':p.weapon===3?'#667733':'#888';
    ctx.fillRect(x0,y0+h*0.3,w+1,h*0.3);
    ctx.fillStyle='#1a1a1a'; ctx.fillRect(x0+w*0.1,y0,w*0.3,h*0.6);
    // Glow halo
    const g=ctx.createRadialGradient(sx,y0+h*0.5,0,sx,y0+h*0.5,w*0.9);
    g.addColorStop(0,`rgba(255,255,80,${0.22+0.18*Math.sin(p.bob*4)})`);
    g.addColorStop(1,'rgba(255,255,0,0)');
    ctx.fillStyle=g; ctx.fillRect(x0-w*0.5,y0-h*0.3,w*3,h*1.6);
  } else {
    // ── Map pickup: distinctive scroll with pillar of light ──
    if (p.kind==='map') {
      const mh=size*1.05, mw=size*0.70;
      const mx0=Math.floor(sx-mw/2);
      const my0=Math.floor(H/2+bob*0.5);
      const pulse2=0.5+0.5*Math.sin(performance.now()*0.0042+p.bob);
      // Pillar of light rising upward
      const pl=ctx.createLinearGradient(sx,my0-mh*2.2,sx,my0);
      pl.addColorStop(0,'rgba(255,210,0,0)');
      pl.addColorStop(0.55,`rgba(255,185,0,${0.24*pulse2})`);
      pl.addColorStop(1,`rgba(255,185,0,${0.10*pulse2})`);
      ctx.fillStyle=pl; ctx.fillRect(sx-11,my0-mh*2.2,22,mh*2.2);
      // Large outer glow halo
      const g2=ctx.createRadialGradient(sx,my0+mh*0.35,0,sx,my0+mh*0.35,mw*3.2);
      g2.addColorStop(0,`rgba(255,200,0,${0.42*pulse2})`);
      g2.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=g2; ctx.fillRect(sx-mw*3.2,my0-mh*0.5,mw*6.4,mh*2);
      // Scroll body (parchment)
      ctx.fillStyle='#c8a040'; ctx.fillRect(mx0,my0,mw,mh);
      // Scroll end-caps
      ctx.fillStyle='#7a5010'; ctx.fillRect(mx0-2,my0,          mw+4,mh*0.13);
      ctx.fillStyle='#7a5010'; ctx.fillRect(mx0-2,my0+mh*0.87,  mw+4,mh*0.13);
      // Text lines on parchment
      for (let ln=0;ln<3;ln++) {
        ctx.fillStyle='rgba(90,55,0,0.55)';
        ctx.fillRect(mx0+mw*0.14, my0+mh*(0.21+ln*0.21), mw*0.72, Math.max(1,mh*0.06));
      }
      // Centre sparkle
      ctx.fillStyle=`rgba(255,255,200,${pulse2*0.92})`;
      ctx.beginPath(); ctx.arc(sx,my0+mh*0.38,Math.max(1.5,mw*0.13),0,Math.PI*2); ctx.fill();
      return;
    }
    // ── Generic pickup ───────────────────────────────────────
    const cols={health:'#33ff88',armor:'#44aaff',shells:'#ffdd44',cells:'#66ccff',rockets:'#ff6600',bullets:'#8888ff'};
    const cc=cols[p.kind]||'#8888ff';
    // Glow — parse 6-digit hex safely
    const _hr=parseInt(cc.slice(1,3),16), _hg=parseInt(cc.slice(3,5),16), _hb=parseInt(cc.slice(5,7),16);
    const g=ctx.createRadialGradient(sx,y0+h*0.5,0,sx,y0+h*0.5,w);
    g.addColorStop(0,`rgba(${_hr},${_hg},${_hb},0.35)`);
    g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g; ctx.fillRect(x0-w*0.5,y0-h*0.3,w*3,h*1.6);
    ctx.fillStyle=cc; ctx.fillRect(x0,y0,w+1,h);
    ctx.fillStyle='rgba(255,255,255,0.5)'; ctx.fillRect(x0+w*0.28,y0+h*0.18,w*0.2,h*0.2);
  }
}

// ============================================================
// PROJECTILE
// ============================================================
function drawProjectile(p, cd, sx, size, H) {
  const col=Math.min(canvas.width-1,Math.max(0,sx|0));
  if (zBuffer[col]!==undefined&&zBuffer[col]<cd) return;
  const s=Math.max(3,size*0.14);
  // outer glow
  const g=ctx.createRadialGradient(sx,H/2,0,sx,H/2,s*2.2);
  g.addColorStop(0,p.color); g.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=g; ctx.globalAlpha=0.55;
  ctx.beginPath(); ctx.arc(sx,H/2,s*2.2,0,Math.PI*2); ctx.fill();
  ctx.globalAlpha=0.92;
  ctx.fillStyle=p.color;
  ctx.beginPath(); ctx.arc(sx,H/2,s,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#fff'; ctx.globalAlpha=0.7;
  ctx.beginPath(); ctx.arc(sx,H/2,s*0.35,0,Math.PI*2); ctx.fill();
  ctx.globalAlpha=1;
}

// ============================================================
// WEAPON HAND-SPRITE
// ============================================================
function drawWeapon() {
  const W=canvas.width, H=canvas.height;
  const wep=WEAPONS[player.weapon];
  const kick=player.fireCooldown>0?Math.sin(player.fireCooldown/wep.cooldown*Math.PI)*22:0;
  // Walking sway
  const walkBob=camBobPhase;
  const swayX=Math.sin(walkBob*0.5)*4;
  const swayY=Math.abs(Math.sin(walkBob))*5;
  const cx2=W/2+swayX, cy=H-18+kick+swayY;

  // ── Drop-shadow under every weapon for depth ────────────
  ctx.fillStyle='rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.ellipse(cx2+6, cy-6, 64, 10, 0, 0, Math.PI*2);
  ctx.fill();

  if (player.weapon===0)      drawPistol(cx2, cy);
  else if (player.weapon===1) drawShotgun(cx2, cy);
  else if (player.weapon===2) drawPlasma(cx2, cy);
  else                        drawRocketLauncher(cx2, cy);

  if (player.muzzle>0) {
    const fl=player.muzzle/0.08;
    let cc; if(player.weapon===2) cc=[80,200,255]; else if(player.weapon===3) cc=[255,140,40]; else cc=[255,230,60];
    const gy=cy-(player.weapon===0?156:player.weapon===3?150:player.weapon===2?148:140);
    // Outer warm glow
    ctx.fillStyle=`rgba(255,200,50,${fl*0.5})`;
    ctx.beginPath(); ctx.arc(cx2,gy,52*fl,0,Math.PI*2); ctx.fill();
    // Inner colored core
    ctx.fillStyle=`rgba(${cc[0]},${cc[1]},${cc[2]},${fl*0.95})`;
    ctx.beginPath(); ctx.arc(cx2,gy,30*fl,0,Math.PI*2); ctx.fill();
    // White-hot center
    ctx.fillStyle=`rgba(255,255,240,${fl*0.9})`;
    ctx.beginPath(); ctx.arc(cx2,gy,12*fl,0,Math.PI*2); ctx.fill();
    // Spark shards
    ctx.strokeStyle=`rgba(255,220,120,${fl*0.85})`; ctx.lineWidth=2;
    for (let i=0;i<6;i++) {
      const a=i*Math.PI/3+performance.now()*0.02;
      const r1=14*fl, r2=(28+Math.sin(i*1.7)*8)*fl;
      ctx.beginPath();
      ctx.moveTo(cx2+Math.cos(a)*r1, gy+Math.sin(a)*r1);
      ctx.lineTo(cx2+Math.cos(a)*r2, gy+Math.sin(a)*r2);
      ctx.stroke();
    }
  }
}

// ── PISTOL: forward FPS view, barrel extending UP ──────────
function drawPistol(cx, cy) {
  // Walnut grip (front view — wider at top under frame)
  ctx.fillStyle='#3a2418';
  ctx.beginPath();
  ctx.moveTo(cx-20, cy-50);
  ctx.lineTo(cx+20, cy-50);
  ctx.lineTo(cx+22, cy-2);
  ctx.lineTo(cx-22, cy-2);
  ctx.closePath(); ctx.fill();
  // Grip left highlight
  ctx.fillStyle='#5a3a26';
  ctx.fillRect(cx-20, cy-50, 6, 48);
  // Grip right shadow
  ctx.fillStyle='#241008';
  ctx.fillRect(cx+14, cy-50, 6, 48);
  // Grip checkering (diagonal hatch)
  ctx.strokeStyle='rgba(0,0,0,0.45)'; ctx.lineWidth=1;
  for (let i=-16; i<20; i+=4) {
    ctx.beginPath();
    ctx.moveTo(cx+i,   cy-44);
    ctx.lineTo(cx+i+8, cy-8);
    ctx.stroke();
  }
  // Magazine baseplate
  ctx.fillStyle='#1a1a1a'; ctx.fillRect(cx-22, cy-4, 44, 4);

  // Frame / lower receiver (above grip, holds the trigger)
  ctx.fillStyle='#2c2c2c'; ctx.fillRect(cx-26, cy-78, 52, 28);
  ctx.fillStyle='#444';    ctx.fillRect(cx-26, cy-78, 52, 3);
  ctx.fillStyle='#1a1a1a'; ctx.fillRect(cx-26, cy-53, 52, 3);
  ctx.fillStyle='#3c3c3c'; ctx.fillRect(cx-26, cy-78, 4, 28);
  ctx.fillStyle='#181818'; ctx.fillRect(cx+22, cy-78, 4, 28);

  // Trigger guard (oval cutout)
  ctx.fillStyle='#0a0a0a';
  ctx.beginPath(); ctx.ellipse(cx, cy-60, 11, 9, 0, 0, Math.PI*2); ctx.fill();
  ctx.strokeStyle='#1a1a1a'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.ellipse(cx, cy-60, 11, 9, 0, 0, Math.PI*2); ctx.stroke();
  // Trigger
  ctx.fillStyle='#999'; ctx.fillRect(cx-3, cy-64, 6, 6);

  // Slide rear (above frame — wider, with serrations on the sides)
  ctx.fillStyle='#3c3c3c'; ctx.fillRect(cx-26, cy-110, 52, 32);
  // Slide top highlight
  ctx.fillStyle='#5c5c5c'; ctx.fillRect(cx-26, cy-110, 52, 4);
  // Slide left & right edge shading
  ctx.fillStyle='#4a4a4a'; ctx.fillRect(cx-26, cy-110, 4, 32);
  ctx.fillStyle='#1a1a1a'; ctx.fillRect(cx+22, cy-110, 4, 32);
  // Slide bottom shadow
  ctx.fillStyle='#181818'; ctx.fillRect(cx-26, cy-81, 52, 3);
  // Cocking serrations on both side faces
  ctx.fillStyle='#1a1a1a';
  for (let i=0; i<5; i++) {
    ctx.fillRect(cx-24+i*2.5, cy-105, 1.2, 22);
    ctx.fillRect(cx+15+i*2.5, cy-105, 1.2, 22);
  }
  // Rear sight notch (top of slide rear)
  ctx.fillStyle='#222';    ctx.fillRect(cx-12, cy-114, 24, 5);
  ctx.fillStyle='#0a0a0a'; ctx.fillRect(cx-3,  cy-113, 6, 4);
  ctx.fillStyle='#dd4';    ctx.fillRect(cx-9,  cy-112, 2, 2); // tritium dot
  ctx.fillStyle='#dd4';    ctx.fillRect(cx+7,  cy-112, 2, 2);

  // Slide front bevel (narrows down toward barrel)
  ctx.fillStyle='#3a3a3a';
  ctx.beginPath();
  ctx.moveTo(cx-26, cy-114);
  ctx.lineTo(cx+26, cy-114);
  ctx.lineTo(cx+16, cy-128);
  ctx.lineTo(cx-16, cy-128);
  ctx.closePath(); ctx.fill();
  // Bevel left highlight
  ctx.fillStyle='#5c5c5c';
  ctx.beginPath();
  ctx.moveTo(cx-26, cy-114);
  ctx.lineTo(cx-22, cy-114);
  ctx.lineTo(cx-13, cy-128);
  ctx.lineTo(cx-16, cy-128);
  ctx.closePath(); ctx.fill();

  // ── BARREL extending UP from slide front ──────────────
  // Barrel collar (where barrel meets slide)
  ctx.fillStyle='#1a1a1a'; ctx.fillRect(cx-12, cy-132, 24, 5);
  // Barrel cylinder body
  ctx.fillStyle='#2a2a2a'; ctx.fillRect(cx-10, cy-156, 20, 24);
  // Barrel left highlight
  ctx.fillStyle='#4c4c4c'; ctx.fillRect(cx-10, cy-156, 4, 24);
  // Barrel right shadow
  ctx.fillStyle='#0c0c0c'; ctx.fillRect(cx+6,  cy-156, 4, 24);
  // Subtle vertical highlight stripe
  ctx.fillStyle='rgba(255,255,255,0.10)'; ctx.fillRect(cx-3, cy-156, 1.5, 24);

  // Muzzle face (looking down the barrel — dark ellipse)
  ctx.fillStyle='#1a1a1a';
  ctx.beginPath(); ctx.ellipse(cx, cy-156, 10, 4, 0, 0, Math.PI*2); ctx.fill();
  // Inner barrel rifling (deepest dark)
  ctx.fillStyle='#000';
  ctx.beginPath(); ctx.ellipse(cx, cy-156, 6, 2.5, 0, 0, Math.PI*2); ctx.fill();
  // Top rim of muzzle (subtle highlight)
  ctx.strokeStyle='rgba(180,180,180,0.5)'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.ellipse(cx, cy-156, 10, 4, 0, Math.PI, Math.PI*2); ctx.stroke();

  // Front sight blade on top of barrel
  ctx.fillStyle='#888'; ctx.fillRect(cx-2, cy-164, 4, 8);
  ctx.fillStyle='#dd4'; ctx.fillRect(cx-1, cy-162, 2, 2);
}

// ── SHOTGUN: pump-action, walnut stock, ribbed pump ────────
function drawShotgun(cx, cy) {
  // Wooden stock (rear-down)
  ctx.fillStyle='#2a1608';
  ctx.beginPath();
  ctx.moveTo(cx-46, cy-58);
  ctx.lineTo(cx+8,  cy-58);
  ctx.lineTo(cx+8,  cy-12);
  ctx.lineTo(cx-50, cy-2);
  ctx.closePath(); ctx.fill();
  // Stock highlight (wood grain)
  ctx.fillStyle='#4a2a14';
  ctx.beginPath();
  ctx.moveTo(cx-46, cy-58);
  ctx.lineTo(cx-30, cy-58);
  ctx.lineTo(cx-32, cy-6);
  ctx.lineTo(cx-50, cy-2);
  ctx.closePath(); ctx.fill();
  // Wood grain striations
  ctx.strokeStyle='rgba(0,0,0,0.30)'; ctx.lineWidth=1;
  for (let i=0; i<5; i++) {
    ctx.beginPath();
    ctx.moveTo(cx-44+i*2, cy-56);
    ctx.bezierCurveTo(cx-30+i*3, cy-40, cx-20+i*4, cy-22, cx-44+i*2, cy-6);
    ctx.stroke();
  }
  // Stock rear butt-plate
  ctx.fillStyle='#0a0a0a'; ctx.fillRect(cx-52, cy-14, 6, 14);

  // Receiver (machined steel)
  ctx.fillStyle='#3a3a3a'; ctx.fillRect(cx-2, cy-70, 30, 18);
  ctx.fillStyle='#5a5a5a'; ctx.fillRect(cx-2, cy-70, 30, 3);
  ctx.fillStyle='#1a1a1a'; ctx.fillRect(cx-2, cy-54, 30, 2);
  // Trigger guard + trigger
  ctx.strokeStyle='#1a1a1a'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.arc(cx+8, cy-50, 9, 0.1, Math.PI-0.1, false); ctx.stroke();
  ctx.fillStyle='#888'; ctx.fillRect(cx+5, cy-54, 6, 6);
  // Loading port
  ctx.fillStyle='#0a0a0a'; ctx.fillRect(cx+4, cy-62, 12, 5);

  // Barrel (long, single)
  ctx.fillStyle='#2c2c2c'; ctx.fillRect(cx-12, cy-128, 36, 60);
  // Barrel left highlight
  ctx.fillStyle='#4a4a4a'; ctx.fillRect(cx-12, cy-128, 4, 60);
  // Barrel right shadow
  ctx.fillStyle='#181818'; ctx.fillRect(cx+20, cy-128, 4, 60);
  // Magazine tube under barrel
  ctx.fillStyle='#222'; ctx.fillRect(cx-8, cy-66, 28, 8);
  ctx.fillStyle='#3a3a3a'; ctx.fillRect(cx-8, cy-66, 28, 2);

  // Ribbed pump grip (front handle)
  ctx.fillStyle='#3c2008'; ctx.fillRect(cx-14, cy-88, 40, 22);
  ctx.fillStyle='#5a3010';
  for (let i=0; i<6; i++) ctx.fillRect(cx-12+i*7, cy-86, 4, 18);
  ctx.strokeStyle='rgba(0,0,0,0.5)'; ctx.lineWidth=1;
  ctx.strokeRect(cx-14, cy-88, 40, 22);

  // Front bead sight
  ctx.fillStyle='#888'; ctx.fillRect(cx+4, cy-132, 4, 5);
  ctx.fillStyle='#dd4'; ctx.fillRect(cx+5, cy-131, 2, 2);

  // Muzzle (dark void)
  ctx.fillStyle='#0a0a0a'; ctx.beginPath();
  ctx.ellipse(cx+6, cy-126, 8, 4, 0, 0, Math.PI*2); ctx.fill();
  ctx.strokeStyle='#555'; ctx.lineWidth=1.5; ctx.stroke();
}

// ── PLASMA RIFLE: glowing energy core, vented housing ──────
function drawPlasma(cx, cy) {
  const t = performance.now()*0.005;
  const glow = 0.5 + 0.5*Math.sin(t*2);

  // Underside grip / trigger housing
  ctx.fillStyle='#181826'; ctx.fillRect(cx-18, cy-58, 30, 56);
  ctx.fillStyle='#2c2c44'; ctx.fillRect(cx-18, cy-58, 30, 4);
  // Diagonal grip texture
  ctx.strokeStyle='rgba(80,120,180,0.4)'; ctx.lineWidth=1;
  for (let i=0; i<10; i++) {
    ctx.beginPath();
    ctx.moveTo(cx-16, cy-50+i*5);
    ctx.lineTo(cx+10, cy-54+i*5);
    ctx.stroke();
  }
  // Trigger
  ctx.strokeStyle='#0a0a14'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.arc(cx-2, cy-50, 9, 0.1, Math.PI-0.1, false); ctx.stroke();
  ctx.fillStyle='#7af'; ctx.fillRect(cx-5, cy-54, 6, 6);

  // Main body (angular, sci-fi)
  ctx.fillStyle='#1a1a30';
  ctx.beginPath();
  ctx.moveTo(cx-50, cy-78);
  ctx.lineTo(cx+38, cy-78);
  ctx.lineTo(cx+44, cy-58);
  ctx.lineTo(cx-44, cy-58);
  ctx.closePath(); ctx.fill();
  // Body top highlight strip
  ctx.fillStyle='#2e2e54'; ctx.fillRect(cx-50, cy-78, 88, 3);
  // Body bottom shadow
  ctx.fillStyle='#0a0a18'; ctx.fillRect(cx-44, cy-60, 88, 2);

  // Glowing energy strip embedded in side
  const stripGrad = ctx.createLinearGradient(cx-44, 0, cx+38, 0);
  stripGrad.addColorStop(0,   `rgba(40,120,255,${0.3+glow*0.3})`);
  stripGrad.addColorStop(0.5, `rgba(120,220,255,${0.7+glow*0.3})`);
  stripGrad.addColorStop(1,   `rgba(40,120,255,${0.3+glow*0.3})`);
  ctx.fillStyle = stripGrad;
  ctx.fillRect(cx-44, cy-72, 82, 4);

  // Cooling vents (top)
  ctx.fillStyle='#0a0a14';
  for (let i=0; i<5; i++) ctx.fillRect(cx-30+i*12, cy-86, 8, 8);
  // Vent inner glow
  ctx.fillStyle=`rgba(80,180,255,${0.4+glow*0.4})`;
  for (let i=0; i<5; i++) ctx.fillRect(cx-29+i*12, cy-83, 6, 2);

  // Barrel housing (forward)
  ctx.fillStyle='#22223a'; ctx.fillRect(cx-16, cy-128, 32, 50);
  ctx.fillStyle='#2e2e4e'; ctx.fillRect(cx-16, cy-128, 4, 50);
  ctx.fillStyle='#0a0a14'; ctx.fillRect(cx+12, cy-128, 4, 50);

  // Energy coils wrapping the barrel (3 rings)
  for (let i=0; i<3; i++) {
    const ry = cy-90-i*12;
    ctx.strokeStyle=`rgba(100,200,255,${0.5+glow*0.4})`;
    ctx.lineWidth=2;
    ctx.beginPath(); ctx.ellipse(cx, ry, 18, 4, 0, 0, Math.PI*2); ctx.stroke();
    ctx.fillStyle=`rgba(180,240,255,${0.7+glow*0.3})`;
    ctx.fillRect(cx-2, ry-2, 4, 4);
  }

  // Glowing emitter lens at muzzle
  const lensGrad = ctx.createRadialGradient(cx, cy-138, 2, cx, cy-138, 18);
  lensGrad.addColorStop(0, `rgba(220,250,255,${0.85+glow*0.15})`);
  lensGrad.addColorStop(0.4, `rgba(80,180,255,${0.7+glow*0.3})`);
  lensGrad.addColorStop(1, 'rgba(20,60,140,0)');
  ctx.fillStyle = lensGrad;
  ctx.beginPath(); ctx.arc(cx, cy-138, 18, 0, Math.PI*2); ctx.fill();
  // Lens core
  ctx.fillStyle='#0a1828';
  ctx.beginPath(); ctx.arc(cx, cy-134, 8, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle=`rgba(140,230,255,${0.8+glow*0.2})`;
  ctx.beginPath(); ctx.arc(cx, cy-134, 5, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle='#fff';
  ctx.beginPath(); ctx.arc(cx-1, cy-135, 2, 0, Math.PI*2); ctx.fill();
}

// ── ROCKET LAUNCHER: forward FPS view, tube extending UP ────
function drawRocketLauncher(cx, cy) {
  // Trigger grip + frame at the bottom
  ctx.fillStyle='#2a2a1a'; ctx.fillRect(cx-26, cy-52, 52, 50);
  ctx.fillStyle='#3a3a2a'; ctx.fillRect(cx-26, cy-52, 52, 4);
  ctx.fillStyle='#3a3a2a'; ctx.fillRect(cx-26, cy-52, 4, 50);
  ctx.fillStyle='#1a1a10'; ctx.fillRect(cx+22, cy-52, 4, 50);
  // Trigger guard
  ctx.fillStyle='#0a0a0a';
  ctx.beginPath(); ctx.ellipse(cx, cy-26, 11, 13, 0, 0, Math.PI*2); ctx.fill();
  ctx.strokeStyle='#1a1a10'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.ellipse(cx, cy-26, 11, 13, 0, 0, Math.PI*2); ctx.stroke();
  // Trigger
  ctx.fillStyle='#888'; ctx.fillRect(cx-3, cy-32, 6, 8);

  // ── TUBE main body extending UP (the launch barrel) ────
  const tubeTop = cy-150, tubeBot = cy-52;
  const tubeH = tubeBot - tubeTop;
  // Mid color (cylinder face)
  ctx.fillStyle='#3a3a22'; ctx.fillRect(cx-34, tubeTop, 68, tubeH);
  // Left highlight (cylinder lit-side shading)
  ctx.fillStyle='#5a5a3c'; ctx.fillRect(cx-34, tubeTop, 8, tubeH);
  ctx.fillStyle='#6a6a48'; ctx.fillRect(cx-34, tubeTop, 3, tubeH);
  // Right shadow (cylinder dark-side shading)
  ctx.fillStyle='#1a1a10'; ctx.fillRect(cx+26, tubeTop, 8, tubeH);
  ctx.fillStyle='#0a0a06'; ctx.fillRect(cx+31, tubeTop, 3, tubeH);
  // Bottom seam where tube meets grip
  ctx.fillStyle='#1a1a10'; ctx.fillRect(cx-34, tubeBot-3, 68, 3);

  // Stenciled bands every ~30px
  ctx.fillStyle='#1a1a10';
  ctx.fillRect(cx-34, cy-90,  68, 2);
  ctx.fillRect(cx-34, cy-120, 68, 2);
  ctx.fillStyle='#5a5a3c';
  ctx.fillRect(cx-34, cy-88,  68, 1);
  ctx.fillRect(cx-34, cy-118, 68, 1);

  // Hazard stripes near rear (around grip area)
  ctx.fillStyle='#c84';
  for (let i=0; i<10; i++) ctx.fillRect(cx-32+i*7, cy-72, 3, 8);
  ctx.fillStyle='#1a1a10';
  for (let i=0; i<10; i++) ctx.fillRect(cx-29+i*7, cy-72, 3, 8);

  // Stenciled "MK-IV" label near middle (military serial vibe)
  ctx.fillStyle='#1a1a10'; ctx.font='bold 9px "Courier New"';
  ctx.fillText('MK-IV', cx-12, cy-100);

  // Carrying handle on the right side of tube
  ctx.fillStyle='#1a1a10';
  ctx.fillRect(cx+34, cy-128, 8, 36);
  ctx.fillRect(cx+34, cy-128, 12, 4);
  ctx.fillRect(cx+34, cy-96,  12, 4);
  // Handle highlight
  ctx.fillStyle='#3a3a22'; ctx.fillRect(cx+35, cy-127, 2, 34);

  // Front iron sight on top-left of tube
  ctx.fillStyle='#1a1a10'; ctx.fillRect(cx-22, cy-160, 6, 14);
  ctx.fillStyle='#888';    ctx.fillRect(cx-21, cy-160, 4, 4);
  ctx.fillStyle='#dd4';    ctx.fillRect(cx-20, cy-159, 2, 2);

  // ── TOP of tube — opening (looking down the launch tube) ──
  // Outer rim
  ctx.fillStyle='#2a2a1a';
  ctx.beginPath(); ctx.ellipse(cx, tubeTop, 34, 11, 0, 0, Math.PI*2); ctx.fill();
  // Rim highlight (top edge)
  ctx.strokeStyle='#5a5a3c'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.ellipse(cx, tubeTop, 34, 11, 0, Math.PI, Math.PI*2); ctx.stroke();
  // Rim shadow (bottom edge)
  ctx.strokeStyle='#0a0a04'; ctx.lineWidth=1.5;
  ctx.beginPath(); ctx.ellipse(cx, tubeTop, 34, 11, 0, 0, Math.PI); ctx.stroke();
  // Inner darkness (bore of the tube)
  ctx.fillStyle='#0a0a04';
  ctx.beginPath(); ctx.ellipse(cx, tubeTop+2, 28, 8, 0, 0, Math.PI*2); ctx.fill();

  // Rocket nose visible inside the tube (peeking up)
  // Warhead body (cone)
  ctx.fillStyle='#a82a14';
  ctx.beginPath();
  ctx.moveTo(cx-14, tubeTop+2);
  ctx.lineTo(cx,    tubeTop-12);
  ctx.lineTo(cx+14, tubeTop+2);
  ctx.closePath(); ctx.fill();
  // Warhead left highlight
  ctx.fillStyle='#d84a2a';
  ctx.beginPath();
  ctx.moveTo(cx-12, tubeTop+1);
  ctx.lineTo(cx-2,  tubeTop-10);
  ctx.lineTo(cx,    tubeTop+1);
  ctx.closePath(); ctx.fill();
  // Warhead tip
  ctx.fillStyle='#f8a060';
  ctx.beginPath();
  ctx.arc(cx, tubeTop-12, 1.8, 0, Math.PI*2); ctx.fill();
  // Yellow warning band around warhead base
  ctx.fillStyle='#dd0';
  ctx.beginPath();
  ctx.moveTo(cx-11, tubeTop-2);
  ctx.lineTo(cx-9,  tubeTop-5);
  ctx.lineTo(cx+9,  tubeTop-5);
  ctx.lineTo(cx+11, tubeTop-2);
  ctx.closePath(); ctx.fill();

  // Pulsing pilot-light glow inside the tube (charged & ready)
  const pulse = 0.4 + 0.4*Math.sin(performance.now()*0.008);
  ctx.fillStyle = `rgba(255,140,40,${pulse*0.5})`;
  ctx.beginPath(); ctx.ellipse(cx, tubeTop+2, 24, 6, 0, 0, Math.PI*2); ctx.fill();
}

// ============================================================
// HUD
// ============================================================
function drawHUD() {
  const W=canvas.width, H=canvas.height;
  const hudH=92, pal=chPal();
  const LP=192, RP=216; // left and right panel widths (px)

  // Background + top accent stripe
  ctx.fillStyle='rgba(0,0,0,0.90)'; ctx.fillRect(0,H-hudH,W,hudH);
  ctx.fillStyle=pal.accent; ctx.fillRect(0,H-hudH,W,2);

  // Subtle vertical panel dividers
  ctx.strokeStyle='rgba(255,255,255,0.07)'; ctx.lineWidth=1;
  ctx.beginPath();
  ctx.moveTo(LP,H-hudH+4);    ctx.lineTo(LP,H-4);
  ctx.moveTo(W-RP,H-hudH+4);  ctx.lineTo(W-RP,H-4);
  ctx.stroke();

  // ── LEFT PANEL: bars ────────────────────────────────────
  const bx=10, bw=LP-18;
  const shd=player.shielding;

  // Armor / Shield row
  const arF=Math.max(0,player.armor/player.maxArmor);
  // Shield pentagon icon
  ctx.fillStyle=shd?'#5cf':(player.armor>0?'#4af':'#2a3a4a');
  ctx.beginPath();
  ctx.moveTo(bx,    H-86); ctx.lineTo(bx+13, H-86);
  ctx.lineTo(bx+13, H-78); ctx.lineTo(bx+6,  H-72);
  ctx.lineTo(bx,    H-78);
  ctx.closePath(); ctx.fill();
  if (shd) { ctx.strokeStyle='rgba(80,230,255,0.9)'; ctx.lineWidth=1.5; ctx.stroke(); }
  ctx.fillStyle='rgba(255,255,255,0.22)'; ctx.fillRect(bx+2,H-85,5,3);
  // Armor bar
  const abx=bx+17, abw=bw-17;
  ctx.fillStyle='#0a1520'; ctx.fillRect(abx,H-88,abw,13);
  ctx.fillStyle=shd?'#38d4f0':'#2e7ab8';
  ctx.fillRect(abx,H-88,abw*arF,13);
  if (shd&&arF>0) { ctx.fillStyle='rgba(120,240,255,0.22)'; ctx.fillRect(abx,H-88,abw*arF,6); }
  ctx.strokeStyle='rgba(255,255,255,0.10)'; ctx.lineWidth=1; ctx.strokeRect(abx,H-88,abw,13);
  ctx.fillStyle='#9bb'; ctx.font='bold 10px "Courier New"';
  ctx.fillText('ARMOR  '+Math.round(player.armor)+'%', abx+4, H-78);

  // HP row
  const hp=Math.max(0,Math.round(player.hp));
  const hpF=hp/player.maxHp;
  ctx.fillStyle='#180808'; ctx.fillRect(bx,H-67,bw,14);
  ctx.fillStyle=hpF>0.5?'#28b84e':hpF>0.25?'#c8960c':'#b82020';
  ctx.fillRect(bx,H-67,bw*hpF,14);
  ctx.strokeStyle='rgba(255,255,255,0.10)'; ctx.lineWidth=1; ctx.strokeRect(bx,H-67,bw,14);
  ctx.fillStyle='#ddd'; ctx.font='bold 11px "Courier New"';
  ctx.fillText('HEALTH  '+hp+' / '+player.maxHp, bx+4, H-56);

  // Stamina row
  const sf=player.stamina/player.maxStamina;
  const exhausted=player.stamina<10;
  ctx.fillStyle='#141200'; ctx.fillRect(bx,H-48,bw,9);
  ctx.fillStyle=exhausted?'#c05000':sf>0.5?'#70a800':'#c08000';
  ctx.fillRect(bx,H-48,bw*sf,9);
  ctx.strokeStyle='rgba(255,255,255,0.08)'; ctx.lineWidth=1; ctx.strokeRect(bx,H-48,bw,9);
  ctx.fillStyle=exhausted?'#f84':'#777'; ctx.font='9px "Courier New"';
  ctx.fillText(exhausted?'SPRINT  EXHAUSTED':'SPRINT', bx+3,H-41);

  // ── CENTER PANEL: weapon ────────────────────────────────
  const cx2=Math.floor((LP + W-RP)/2);
  ctx.textAlign='center';

  // Weapon name
  ctx.fillStyle=pal.accent; ctx.font='bold 13px "Courier New"';
  ctx.fillText(WEAPONS[player.weapon].name.toUpperCase(), cx2, H-75);

  // Ammo count (large)
  const wep=WEAPONS[player.weapon];
  ctx.fillStyle='#8ef'; ctx.font='bold 32px "Courier New"';
  ctx.fillText(ammo[wep.ammoType], cx2, H-44);
  ctx.fillStyle='#445'; ctx.font='9px "Courier New"';
  ctx.fillText(wep.ammoType.toUpperCase(), cx2, H-32);

  // Weapon slots
  const sw=28, sh=22, sg=4, stotal=(sw+sg)*4-sg;
  const ssx=cx2-stotal/2;
  for (let i=0;i<4;i++) {
    const sx2=Math.floor(ssx+i*(sw+sg));
    const sel=i===player.weapon;
    ctx.fillStyle=player.unlocked[i]?(sel?pal.accent+'33':'#1c1c1c'):'#0e0e0e';
    ctx.fillRect(sx2,H-24,sw,sh);
    ctx.strokeStyle=sel?pal.accent:(player.unlocked[i]?'#3a3a3a':'#1a1a1a');
    ctx.lineWidth=sel?2:1; ctx.strokeRect(sx2,H-24,sw,sh);
    ctx.fillStyle=player.unlocked[i]?(sel?'#fff':'#777'):'#2a2a2a';
    ctx.font=(sel?'bold ':'')+'11px "Courier New"';
    ctx.fillText((i+1).toString(), sx2+sw/2, H-8);
  }
  ctx.textAlign='start';

  // ── RIGHT PANEL: combat info ─────────────────────────────
  const rx=W-RP+10;
  const living=enemies.filter(e=>!e.dead).length;
  const boss=enemies.find(e=>!e.dead&&e.isBoss);

  // Enemy count (large, prominent)
  ctx.fillStyle='#666'; ctx.font='bold 10px "Courier New"';
  ctx.fillText('ENEMIES', rx, H-80);
  ctx.fillStyle=living===0?'#3c3':boss?'#f55':living>3?'#f88':'#fa8';
  ctx.font='bold 28px "Courier New"';
  ctx.fillText(living.toString(), rx, H-54);
  ctx.fillStyle='#444'; ctx.font='9px "Courier New"';
  ctx.fillText(living===0?'CLEARED':'REMAINING', rx, H-43);

  // Chapter + level name (right-aligned within panel)
  ctx.fillStyle=pal.accent; ctx.font='bold 11px "Courier New"';
  ctx.fillText(currentLevelData.chapterLabel, rx+72, H-80);
  ctx.fillStyle='#666'; ctx.font='9px "Courier New"';
  const lvn=currentLevelData.name.replace(/^[IVX]+\.\s*/,'').substring(0,18);
  ctx.fillText(lvn, rx+72, H-69);

  // Ammo reserves (compact grid)
  ctx.fillStyle='#445'; ctx.font='10px "Courier New"';
  ctx.fillText('BUL '+ammo.bullets,  rx,    H-28);
  ctx.fillText('SHL '+ammo.shells,   rx+72, H-28);
  ctx.fillText('CEL '+ammo.cells,    rx,    H-14);
  ctx.fillText('RKT '+ammo.rockets,  rx+72, H-14);

  // ── Boss bar ─────────────────────────────────────────────
  if (boss) {
    const bw2=Math.floor(W*0.44);
    ctx.fillStyle='rgba(0,0,0,0.92)'; ctx.fillRect(W/2-bw2/2,8,bw2,26);
    ctx.fillStyle='#400'; ctx.fillRect(W/2-bw2/2+2,10,bw2-4,22);
    const hpG=ctx.createLinearGradient(W/2-bw2/2+2,0,W/2+bw2/2-2,0);
    hpG.addColorStop(0,'#f60'); hpG.addColorStop(1,'#ff0');
    ctx.fillStyle=hpG; ctx.fillRect(W/2-bw2/2+2,10,(bw2-4)*boss.hp/boss.maxHp,22);
    ctx.strokeStyle='#770'; ctx.lineWidth=1; ctx.strokeRect(W/2-bw2/2+2,10,bw2-4,22);
    ctx.fillStyle='#fff'; ctx.font='bold 11px "Courier New"'; ctx.textAlign='center';
    ctx.fillText(boss.name,W/2,26); ctx.textAlign='start';
  }
  if (muted) { ctx.fillStyle='#f80'; ctx.font='bold 10px "Courier New"'; ctx.fillText('MUTED',4,14); }

  // Difficulty badge (top-left corner — small, unobtrusive)
  const D = (typeof currentDifficulty === 'function') ? currentDifficulty() : null;
  if (D) {
    ctx.font = 'bold 10px "Courier New"';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(4, 2, 80, 14);
    ctx.fillStyle = D.color;
    ctx.fillText(D.label, 8, 13);
  }

  // God-mode badge (HEALTH cheat) — pulses gold next to difficulty badge
  if (typeof godMode !== 'undefined' && godMode) {
    const pulse = 0.65 + 0.35*Math.sin(performance.now()*0.006);
    ctx.font = 'bold 10px "Courier New"';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(88, 2, 56, 14);
    ctx.fillStyle = `rgba(255,210,80,${pulse})`;
    ctx.fillText('GOD MODE', 92, 13);
  }
}

// ============================================================
// FULL-SCREEN MAP  (M key)
// ============================================================
function drawFullMap() {
  const W=canvas.width, H=canvas.height;
  const pal=chPal();

  // Dim the scene behind
  ctx.fillStyle='rgba(0,0,0,0.88)';
  ctx.fillRect(0,0,W,H);

  if (!player.hasMap) {
    // Map not yet found
    ctx.textAlign='center';
    ctx.fillStyle='rgba(255,204,0,0.70)';
    ctx.font='bold 120px "Courier New"';
    ctx.fillText('?', W/2, H*0.52);
    ctx.fillStyle='#665500';
    ctx.font='bold 18px "Courier New"';
    ctx.fillText('FIND THE MAP SCROLL', W/2, H*0.52+58);
    ctx.fillStyle='#333'; ctx.font='10px "Courier New"';
    ctx.fillText('[M] OR [ESC] TO CLOSE', W/2, H*0.52+80);
    ctx.textAlign='start';
    return;
  }

  // Compute cell size to fill window with padding
  const pad=48;
  const cs=Math.min((W-pad*2)/COLS, (H-pad*2-32)/ROWS);
  const ox=Math.floor((W-cs*COLS)/2);
  const oy=Math.floor((H-cs*ROWS)/2)+14;

  // Floor background
  ctx.fillStyle='#0a0806';
  ctx.fillRect(ox,oy,cs*COLS,cs*ROWS);

  // Walls
  for (let y=0;y<ROWS;y++) {
    for (let x=0;x<COLS;x++) {
      if (grid[y][x]===1) {
        const hp=wallHP&&wallHP[y]?wallHP[y][x]:2;
        ctx.fillStyle=hp===1?'#3a3028':(hp<0?'#1a1818':'#2c2a26');
        ctx.fillRect(ox+x*cs, oy+y*cs, cs+0.5, cs+0.5);
      }
    }
  }

  // Exit marker
  ctx.fillStyle='#ff3030';
  ctx.fillRect(ox+exit.x*cs, oy+exit.y*cs, cs*1.2, cs*1.2);
  ctx.fillStyle='#fff'; ctx.textAlign='center';
  ctx.font=`bold ${Math.max(7,cs*0.55)|0}px "Courier New"`;
  ctx.fillText('EXIT', ox+(exit.x+0.5)*cs, oy+(exit.y+0.75)*cs);

  // Pickups
  for (const p of pickups) {
    const col=(p.kind==='health')?'#33ff88':(p.kind==='armor')?'#44aaff':(p.kind==='map')?'#ffcc00':'#ffff44';
    ctx.fillStyle=col;
    ctx.beginPath();
    ctx.arc(ox+p.x*cs, oy+p.y*cs, Math.max(2,cs*0.38), 0, Math.PI*2);
    ctx.fill();
  }

  // Weapon pickups
  for (const p of weaponPickups) {
    ctx.fillStyle='#ff8800';
    ctx.beginPath();
    ctx.arc(ox+p.x*cs, oy+p.y*cs, Math.max(2,cs*0.44), 0, Math.PI*2);
    ctx.fill();
  }

  // Enemies
  for (const e of enemies) {
    if (e.dead) continue;
    const c=ENEMY_TYPES[e.type].color;
    ctx.fillStyle=`rgb(${c[0]},${c[1]},${c[2]})`;
    const sz=Math.max(2, cs*(e.isBoss?0.68:0.42));
    ctx.beginPath();
    ctx.arc(ox+e.x*cs, oy+e.y*cs, sz, 0, Math.PI*2);
    ctx.fill();
    if (e.isBoss) {  // ring around boss
      ctx.strokeStyle='#f80'; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.arc(ox+e.x*cs,oy+e.y*cs,sz*1.8,0,Math.PI*2); ctx.stroke();
    }
  }

  // Tracker path (dashed line)
  if (trackerPath && trackerPath.length>0) {
    ctx.strokeStyle='rgba(255,200,0,0.65)';
    ctx.lineWidth=Math.max(1,cs*0.28);
    ctx.setLineDash([cs*0.55, cs*0.28]);
    ctx.beginPath();
    ctx.moveTo(ox+player.x*cs, oy+player.y*cs);
    for (const pt of trackerPath)
      ctx.lineTo(ox+(pt.x+0.5)*cs, oy+(pt.y+0.5)*cs);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Player (yellow dot + direction line)
  const ppx=ox+player.x*cs, ppy=oy+player.y*cs;
  ctx.fillStyle='#ffe066';
  ctx.beginPath(); ctx.arc(ppx,ppy,Math.max(3,cs*0.52),0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='#ffe066'; ctx.lineWidth=1.5; ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(ppx,ppy);
  ctx.lineTo(ppx+Math.cos(player.dir)*cs*1.4, ppy+Math.sin(player.dir)*cs*1.4);
  ctx.stroke();

  // Map border
  ctx.strokeStyle=pal.accent; ctx.lineWidth=1.5;
  ctx.strokeRect(ox,oy,cs*COLS,cs*ROWS);

  // Title and close hint
  ctx.textAlign='center';
  ctx.fillStyle=pal.accent; ctx.font='bold 14px "Courier New"';
  ctx.fillText(currentLevelData.chapterLabel+' — '+currentLevelData.name.toUpperCase(), W/2, oy-10);
  ctx.fillStyle='#444'; ctx.font='10px "Courier New"';
  ctx.fillText('[M] OR [ESC] TO CLOSE', W/2, oy+cs*ROWS+16);
  ctx.textAlign='start';
}

// ============================================================
// MINIMAP
// ============================================================
function drawMinimap() {
  const W=canvas.width;
  const ms=110, mx=W-ms-10, my=46;
  ctx.fillStyle='rgba(0,0,0,0.7)'; ctx.fillRect(mx,my,ms,ms);
  ctx.strokeStyle='#333'; ctx.lineWidth=1; ctx.strokeRect(mx,my,ms,ms);

  // trackerPath/trackerTarget computed once per frame in drawWorld()

  if (!player.hasMap) {
    ctx.fillStyle='rgba(255,204,0,0.55)';
    ctx.font='bold 28px "Courier New"'; ctx.textAlign='center';
    ctx.fillText('?',mx+ms/2,my+ms*0.52);
    ctx.fillStyle='#554'; ctx.font='9px "Courier New"';
    ctx.fillText('FIND MAP',mx+ms/2,my+ms*0.76);
    ctx.textAlign='start';
    // Still draw minimap path dots even without map for directional hints
    if (trackerPath && trackerPath.length>0) {
      const cs=ms/COLS;
      ctx.fillStyle='#ffff00'; ctx.globalAlpha=0.7;
      for (const p of trackerPath) ctx.fillRect(mx+p.x*cs+cs*0.2,my+p.y*cs+cs*0.2,cs*0.6,cs*0.6);
      ctx.globalAlpha=1;
    }
    return;
  }

  const cs=ms/COLS;
  for (let y=0;y<ROWS;y++)
    for (let x=0;x<COLS;x++)
      if (grid[y][x]===1) { ctx.fillStyle='#445'; ctx.fillRect(mx+x*cs,my+y*cs,cs,cs); }
  // Exit marker
  ctx.fillStyle='#ff6a6a';
  ctx.fillRect(mx+exit.x*cs,my+exit.y*cs,cs*1.2,cs*1.2);
  // Enemies
  for (const e of enemies) {
    if (e.dead) continue;
    const c=ENEMY_TYPES[e.type].color;
    ctx.fillStyle=`rgb(${c[0]},${c[1]},${c[2]})`;
    const sz=e.isBoss?cs*1.6:cs*0.7;
    ctx.fillRect(mx+e.x*cs-sz/2,my+e.y*cs-sz/2,sz,sz);
  }
  // Weapon pickups
  for (const p of weaponPickups) {
    ctx.fillStyle='#ff0'; ctx.fillRect(mx+p.x*cs-cs*0.3,my+p.y*cs-cs*0.3,cs*0.6,cs*0.6);
  }
  // Tracker path dots on minimap
  if (trackerPath && trackerPath.length>0) {
    ctx.fillStyle='#ffff00'; ctx.globalAlpha=0.72;
    for (const p of trackerPath) ctx.fillRect(mx+p.x*cs+cs*0.2,my+p.y*cs+cs*0.2,cs*0.6,cs*0.6);
    ctx.globalAlpha=1;
  }
  // Player dot + FOV arc
  const px2=mx+player.x*cs, py2=my+player.y*cs;
  ctx.fillStyle='#ffe066';
  ctx.beginPath(); ctx.arc(px2,py2,3,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='rgba(255,220,100,0.5)'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(px2,py2);
  ctx.arc(px2,py2,cs*4,player.dir-player.fov/2,player.dir+player.fov/2);
  ctx.closePath(); ctx.stroke();
}

// ============================================================
// PATH BREADCRUMBS  — glowing floor trail while tracker is on
// ============================================================
function drawPathBreadcrumbs() {
  const W=canvas.width, H=canvas.height;
  const now=performance.now();
  const tanHalf=Math.tan(player.fov/2);
  const halfFov=player.fov/2+0.12; // tiny margin for edge cells

  for (let i=0; i<trackerPath.length; i++) {
    const wx=trackerPath[i].x+0.5, wy=trackerPath[i].y+0.5;
    const dx=wx-player.x, dy=wy-player.y;
    let diff=Math.atan2(dy,dx)-player.dir;
    while(diff> Math.PI) diff-=Math.PI*2;
    while(diff<-Math.PI) diff+=Math.PI*2;
    if (Math.abs(diff)>halfFov) continue;

    const dist=Math.hypot(dx,dy);
    const cd=dist*Math.cos(diff);    // camera-plane depth
    if (cd<0.4) continue;

    const sx=W/2+Math.tan(diff)/tanHalf*(W/2);
    const sy=H/2+H/(2*cd);          // floor-projection formula
    if (sy>H+6 || sy<H/2) continue;

    // Occlude behind walls using z-buffer
    const col=Math.min(W-1,Math.max(0,sx|0));
    if (zBuffer[col]!==undefined && zBuffer[col]<cd) continue;

    const t=i/Math.max(1,trackerPath.length-1); // 0=near player, 1=near enemy
    const pulse=0.48+0.52*Math.sin(now*0.006+i*0.9);
    const sz=Math.max(1.5, H/cd*0.055);
    const cr=255, cg=Math.round(200*(1-t*0.8)|0);

    // Glow halo
    const g=ctx.createRadialGradient(sx,sy,0,sx,sy,sz*2.8);
    g.addColorStop(0,`rgba(${cr},${cg},0,${(pulse*0.75).toFixed(2)})`);
    g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;
    ctx.beginPath(); ctx.arc(sx,sy,sz*2.8,0,Math.PI*2); ctx.fill();

    // Solid centre dot
    ctx.fillStyle=`rgba(${cr},${cg},30,${pulse.toFixed(2)})`;
    ctx.beginPath(); ctx.arc(sx,sy,sz,0,Math.PI*2); ctx.fill();
  }
}

// ============================================================
// ENEMY / EXIT TRACKER  — TAB toggle: edge-of-screen direction arrow
// ============================================================
function drawEnemyTracker() {
  if (!trackerActive) return;
  const W=canvas.width, H=canvas.height;
  const pulse=0.6+0.4*Math.sin(performance.now()*0.008);
  const r=Math.min(W,H)*0.38;
  const as=18;

  if (!trackerTarget) {
    // ── All enemies dead — point to the exit portal ────────────
    const ex=exit.x+0.5, ey=exit.y+0.5;
    const dist=Math.hypot(ex-player.x, ey-player.y);
    const ang=Math.atan2(ey-player.y, ex-player.x)-player.dir;
    const sx=W/2+Math.cos(ang)*r, sy=H/2+Math.sin(ang)*r;

    // Pulsing green arrow
    ctx.save();
    ctx.translate(sx,sy); ctx.rotate(ang+Math.PI/2);
    ctx.globalAlpha=pulse*0.92;
    ctx.fillStyle='#33ff88';
    ctx.beginPath();
    ctx.moveTo(0,-as); ctx.lineTo(as*0.6,as*0.5); ctx.lineTo(-as*0.6,as*0.5);
    ctx.closePath(); ctx.fill();
    // Inner highlight
    ctx.globalAlpha=pulse*0.5;
    ctx.fillStyle='#fff';
    ctx.beginPath();
    ctx.moveTo(0,-as*0.55); ctx.lineTo(as*0.3,as*0.1); ctx.lineTo(-as*0.3,as*0.1);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha=1;
    ctx.restore();

    // Label
    ctx.textAlign='center'; ctx.font='bold 12px "Courier New"';
    ctx.fillStyle='rgba(0,0,0,0.7)';
    ctx.fillText(`EXIT  ${dist.toFixed(1)}m`, sx+1, sy+as+14);
    ctx.fillStyle='#33ff88';
    ctx.fillText(`EXIT  ${dist.toFixed(1)}m`, sx, sy+as+13);

    // "AREA CLEAR" banner across the top (fades in/out with pulse)
    ctx.globalAlpha=0.55+0.2*Math.sin(performance.now()*0.004);
    ctx.font='bold 15px "Courier New"';
    ctx.fillStyle='rgba(0,0,0,0.6)';
    ctx.fillText('— AREA CLEAR — FIND THE EXIT —', W/2+1, 38);
    ctx.fillStyle='#33ff88';
    ctx.fillText('— AREA CLEAR — FIND THE EXIT —', W/2, 37);
    ctx.globalAlpha=1;
    ctx.textAlign='start';
    return;
  }

  // ── Nearest living enemy ────────────────────────────────────
  const nearest=trackerTarget;
  const dist=Math.hypot(nearest.x-player.x, nearest.y-player.y);
  const ang=Math.atan2(nearest.y-player.y, nearest.x-player.x)-player.dir;
  const sx=W/2+Math.cos(ang)*r, sy=H/2+Math.sin(ang)*r;

  ctx.save();
  ctx.translate(sx,sy); ctx.rotate(ang+Math.PI/2);
  ctx.globalAlpha=pulse*0.85;
  ctx.fillStyle=nearest.isBoss?'#f80':'#ff4';
  ctx.beginPath();
  ctx.moveTo(0,-as); ctx.lineTo(as*0.6,as*0.5); ctx.lineTo(-as*0.6,as*0.5);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha=1;
  ctx.restore();

  ctx.textAlign='center'; ctx.font='bold 12px "Courier New"';
  ctx.fillStyle='rgba(0,0,0,0.6)'; ctx.fillText(`${dist.toFixed(1)}m`,sx+1,sy+as+14);
  ctx.fillStyle='#ff4'; ctx.fillText(`${dist.toFixed(1)}m`,sx,sy+as+13);
  ctx.textAlign='start';
}

// ============================================================
// CROSSHAIR
// ============================================================
function drawCrosshair() {
  const W=canvas.width, H=canvas.height;
  const spread=player.fireCooldown>0?8+player.fireCooldown*20:5;
  ctx.strokeStyle='rgba(255,255,255,0.75)'; ctx.lineWidth=1.5;
  ctx.beginPath();
  ctx.moveTo(W/2-spread-4,H/2); ctx.lineTo(W/2-spread,H/2);
  ctx.moveTo(W/2+spread,H/2);   ctx.lineTo(W/2+spread+4,H/2);
  ctx.moveTo(W/2,H/2-spread-4); ctx.lineTo(W/2,H/2-spread);
  ctx.moveTo(W/2,H/2+spread);   ctx.lineTo(W/2,H/2+spread+4);
  ctx.stroke();
  // Centre dot
  ctx.fillStyle='rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.arc(W/2,H/2,1.2,0,Math.PI*2); ctx.fill();
}
