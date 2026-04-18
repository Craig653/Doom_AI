'use strict';

// ============================================================
// SHARED HELPERS
// ============================================================
function scanlines(alpha=0.08) {
  const W=canvas.width, H=canvas.height;
  ctx.fillStyle=`rgba(0,0,0,${alpha})`;
  for (let y=0;y<H;y+=2) ctx.fillRect(0,y,W,1);
}

function drawMenuBackground() {
  const W=canvas.width, H=canvas.height;
  const t=performance.now()*0.0003;
  ctx.fillStyle='#000'; ctx.fillRect(0,0,W,H);
  // Animated embers / smoke
  for (let i=0;i<50;i++) {
    const x=((i*137.1+t*70)%(W+200))-100;
    const y=((i*61.3 +t*35)%H);
    const r=30+Math.sin(t*1.8+i)*18;
    const cr=100+Math.sin(i*0.9)*55, cg=18+Math.sin(i*1.3)*10;
    ctx.fillStyle=`rgba(${cr},${cg},18,0.038)`;
    ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
  }
  // Radial vignette
  const grd=ctx.createRadialGradient(W/2,H/2,H*0.25,W/2,H/2,H*0.85);
  grd.addColorStop(0,'rgba(0,0,0,0)');
  grd.addColorStop(1,'rgba(0,0,0,0.88)');
  ctx.fillStyle=grd; ctx.fillRect(0,0,W,H);
  scanlines(0.06);
}

// ============================================================
// MAIN MENU
// ============================================================
function drawMainMenu() {
  const W=canvas.width, H=canvas.height;
  drawMenuBackground();
  const t=performance.now()*0.001;
  const pulse=Math.sin(t*3)*0.3+0.7;
  ctx.textAlign='center';

  // Glow behind title
  const glow=ctx.createRadialGradient(W/2,H*0.26,0,W/2,H*0.26,260);
  glow.addColorStop(0,`rgba(160,0,0,0.18)`); glow.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=glow; ctx.fillRect(0,0,W,H);

  // Title — drop shadow then fill
  ctx.font='bold 64px "Courier New"';
  ctx.fillStyle=`rgba(80,0,0,${pulse*0.8})`; ctx.fillText('LABYRINTH OF',W/2+4,H*0.20+4);
  ctx.fillStyle='#b11'; ctx.fillText('LABYRINTH OF',W/2,H*0.20);
  ctx.font='bold 88px "Courier New"';
  ctx.fillStyle=`rgba(160,10,10,${pulse})`;  ctx.fillText('AZATHOR',W/2+5,H*0.325+5);
  ctx.fillStyle='#f22'; ctx.fillText('AZATHOR',W/2,H*0.325);

  ctx.fillStyle='#777'; ctx.font='13px "Courier New"';
  ctx.fillText('3 CHAPTERS  ·  15 LEVELS  ·  SEVEN PRINCES',W/2,H*0.39);

  drawMenuChoices(H*0.48);

  ctx.fillStyle='#333'; ctx.font='11px "Courier New"';
  const prog=save.highestLevel>1?`${chapterOf(save.highestLevel)}-${levelInChapterOf(save.highestLevel)}`:'—';
  ctx.fillText(`KILLS: ${save.totalKills||0}   FURTHEST: CH ${prog}`,W/2,H-16);

  // Cheat code feedback
  if (cheatFeedback>0) {
    const a=Math.min(1, cheatFeedback);
    ctx.fillStyle=`rgba(0,255,80,${a})`; ctx.font='bold 15px "Courier New"';
    ctx.fillText(cheatMsg,W/2,H-38);
  }
  ctx.textAlign='start';
}

// ============================================================
// MENU CHOICES  (shared by all screens)
// ============================================================
function drawMenuChoices(startY) {
  const W=canvas.width;
  const pal=chPal ? chPal() : {accent:'#f44'};
  ctx.textAlign='center'; ctx.font='bold 20px "Courier New"';
  // Tighter spacing for OPTIONS (more rows now); regular spacing elsewhere.
  const spacing = (gameState===STATE.OPTIONS) ? 34 : 42;
  for (let i=0;i<menuChoices.length;i++) {
    const c=menuChoices[i], y=startY+i*spacing, sel=i===menuIndex;
    const bw=440, bx=W/2-bw/2;
    if (c.kind==='slider') {
      // Label on left
      ctx.font='bold 14px "Courier New"';
      ctx.fillStyle=sel?pal.accent:'#999'; ctx.textAlign='left';
      ctx.fillText(c.label,bx,y+12); ctx.textAlign='center';
      // Slider bar on right
      const sx=bx+200, sw=180;
      ctx.fillStyle='#1a1a1a'; ctx.fillRect(sx,y,sw,14);
      ctx.fillStyle=sel?pal.accent:'#3a6a3a'; ctx.fillRect(sx,y,sw*c.get(),14);
      ctx.strokeStyle=sel?pal.accent:'#444'; ctx.lineWidth=1; ctx.strokeRect(sx,y,sw,14);
      // Numeric/percent display
      ctx.font='bold 11px "Courier New"';
      ctx.fillStyle=sel?'#fff':'#aaa';
      const disp = c.getDisplay ? c.getDisplay() : Math.round(c.get()*100)+'%';
      ctx.fillText(disp, sx+sw+30, y+12);
      ctx.font='bold 20px "Courier New"';
      c._rect={x:sx,y,w:sw,h:16};
    } else if (c.kind==='toggle') {
      ctx.font='bold 14px "Courier New"';
      ctx.fillStyle=sel?pal.accent:'#999'; ctx.textAlign='left';
      ctx.fillText(c.label,bx,y+12); ctx.textAlign='center';
      const on = !!c.get();
      const tx=bx+260, tw=80, th=18;
      ctx.fillStyle = on ? '#2a6a2a' : '#3a1010';
      ctx.fillRect(tx, y-2, tw, th);
      ctx.strokeStyle=sel?pal.accent:'#444'; ctx.lineWidth=1;
      ctx.strokeRect(tx+0.5, y-1.5, tw-1, th-1);
      ctx.fillStyle = on ? '#9f9' : '#f88';
      ctx.font='bold 12px "Courier New"';
      ctx.fillText(on?'ON':'OFF', tx+tw/2, y+11);
      ctx.font='bold 20px "Courier New"';
      c._rect={x:tx, y:y-2, w:tw, h:th};
    } else if (c.kind==='choice') {
      ctx.font='bold 14px "Courier New"';
      ctx.fillStyle=sel?pal.accent:'#999'; ctx.textAlign='left';
      ctx.fillText(c.label,bx,y+12); ctx.textAlign='center';
      // Value with arrows
      const cx=bx+320;
      ctx.fillStyle=sel?'#fff':'#aaa';
      ctx.font='bold 13px "Courier New"';
      if (sel) {
        ctx.fillStyle=pal.accent;
        ctx.fillText('‹', cx-58, y+12);
        ctx.fillText('›', cx+58, y+12);
      }
      ctx.fillStyle = (c.getColor && c.getColor()) || (sel?'#fff':'#aaa');
      ctx.fillText(c.get(), cx, y+12);
      ctx.font='bold 20px "Courier New"';
      c._rect={x:cx-60,y:y-4,w:120,h:22};
    } else {
      if (sel) {
        ctx.fillStyle='rgba(255,40,40,0.14)'; ctx.fillRect(bx,y-22,bw,30);
        ctx.strokeStyle=pal.accent+'44'; ctx.lineWidth=1; ctx.strokeRect(bx,y-22,bw,30);
      }
      ctx.fillStyle=c.disabled?'#3a3a3a':(sel?pal.accent:'#bbb');
      ctx.fillText((sel?'› ':'  ')+c.label+(sel?' ‹':'  '),W/2,y);
      c._rect={x:bx,y:y-22,w:bw,h:30};
    }
  }
  ctx.textAlign='start';
}

// ============================================================
// STORY / INTERSTITIAL SCREEN
// ============================================================
function drawStoryScreen() {
  const W=canvas.width, H=canvas.height;
  drawMenuBackground();

  let lines;
  if      (storyKind==='victory')      lines=VICTORY_TEXT;
  else if (storyKind==='campaign')     lines=STORY_INTRO_CH1;
  else if (storyKind==='chapterclear') lines=CHAPTER_CLEAR[storyData]||['[ Press SPACE ]'];
  else if (currentLevelData) {
    const ld=currentLevelData;
    lines=[ld.chapterLabel+'   '+ld.name,'', ...ld.intro.split('\n'), '','[ SPACE  to descend ]'];
  }
  else lines=['...','[ Press SPACE ]'];

  // Chapter/title colour
  const pal=chPal?chPal():{accent:'#f44'};
  ctx.textAlign='center';

  // Decorative horizontal rules
  ctx.strokeStyle='rgba(180,20,20,0.35)'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(W*0.15,H*0.18); ctx.lineTo(W*0.85,H*0.18); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W*0.15,H*0.88); ctx.lineTo(W*0.85,H*0.88); ctx.stroke();

  const startY=H*0.22, lineH=30;
  // Only render lines revealed so far (line-by-line reveal effect)
  const maxLine=Math.min(lines.length, storyRevealLine+1);
  for (let i=0;i<maxLine;i++) {
    const line=lines[i];
    // Fade in last revealed line
    const alpha=(i===maxLine-1)?Math.min(1,(storyRevealTimer/0.28)):1;
    ctx.globalAlpha=alpha;
    if (i===0) {
      ctx.font='bold 22px "Courier New"'; ctx.fillStyle=pal.accent;
    } else {
      ctx.font='15px "Courier New"';
      ctx.fillStyle=line.startsWith('[')&&'#7fd'||line.startsWith('—')&&'#f80'||line.startsWith('CH')&&pal.accent||'#ccc';
    }
    ctx.fillText(line,W/2,startY+i*lineH);
  }
  ctx.globalAlpha=1;

  // Blinking prompt once all lines are shown
  if (storyRevealLine>=lines.length-1) {
    const blink=Math.sin(performance.now()*0.005)*0.5+0.5;
    ctx.globalAlpha=0.5+0.5*blink;
    ctx.fillStyle='#7fd'; ctx.font='13px "Courier New"';
    ctx.fillText('— SPACE or CLICK to continue —',W/2,H*0.91);
    ctx.globalAlpha=1;
  }

  scanlines(0.10);
  ctx.textAlign='start';

  // Fade overlay
  if (fadeAlpha>0) { ctx.fillStyle=`rgba(0,0,0,${fadeAlpha})`; ctx.fillRect(0,0,W,H); }
}

// ============================================================
// PAUSE OVERLAY
// ============================================================
function drawPauseOverlay() {
  const W=canvas.width, H=canvas.height;
  drawWorld();
  ctx.fillStyle='rgba(0,0,0,0.72)'; ctx.fillRect(0,0,W,H);
  scanlines(0.06);
  ctx.textAlign='center';
  ctx.fillStyle='#f44'; ctx.font='bold 52px "Courier New"'; ctx.fillText('PAUSED',W/2,H*0.26);
  ctx.fillStyle='#555'; ctx.font='14px "Courier New"';
  ctx.fillText(currentLevelData.chapterLabel+'  '+currentLevelData.name,W/2,H*0.35);
  drawMenuChoices(H*0.46);
  ctx.textAlign='start';
}

// ============================================================
// OPTIONS SCREEN
// ============================================================
function drawOptionsScreen() {
  const W=canvas.width, H=canvas.height;
  if (previousState===STATE.PAUSED) {
    drawWorld(); ctx.fillStyle='rgba(0,0,0,0.72)'; ctx.fillRect(0,0,W,H);
  } else {
    drawMenuBackground();
  }
  ctx.textAlign='center';
  ctx.fillStyle='#f44'; ctx.font='bold 36px "Courier New"'; ctx.fillText('OPTIONS',W/2,H*0.10);
  ctx.fillStyle='#666'; ctx.font='12px "Courier New"';
  ctx.fillText('← →  adjust   ENTER  toggle   ESC  back',W/2,H*0.16);
  drawMenuChoices(H*0.22);
  ctx.textAlign='start';
}

// ============================================================
// LEVEL SELECT  (grouped by chapter)
// ============================================================
function drawLevelSelectScreen() {
  const W=canvas.width, H=canvas.height;
  drawMenuBackground();
  ctx.textAlign='center';
  ctx.fillStyle='#f44'; ctx.font='bold 40px "Courier New"'; ctx.fillText('SELECT LEVEL',W/2,H*0.10);
  ctx.fillStyle='#666'; ctx.font='12px "Courier New"';
  const maxUnlocked=Math.min(CAMPAIGN.length,save.highestLevel);
  ctx.fillText(`${maxUnlocked} / ${CAMPAIGN.length} levels unlocked`,W/2,H*0.16);

  const bw=620, bx=W/2-bw/2;
  let row=0, lastCh=0;
  const startY=H*0.22, rowH=30;
  const chNames=['','CHAPTER I  — THE LABYRINTH','CHAPTER II — THE ABYSS','CHAPTER III — THE INFERNAL COURT'];
  const chCols=['','#f44','#f80','#c4f'];

  for (let i=0;i<menuChoices.length;i++) {
    const c=menuChoices[i];
    if (!c._isLevel) continue;
    const ld=CAMPAIGN[c._levelNum-1];
    if (ld&&ld.chapter!==lastCh) {
      lastCh=ld.chapter;
      ctx.fillStyle='rgba(255,255,255,0.06)'; ctx.fillRect(bx,startY+row*rowH-22,bw,20);
      ctx.fillStyle=chCols[ld.chapter]; ctx.font='bold 13px "Courier New"';
      ctx.fillText(chNames[ld.chapter]||'',W/2,startY+row*rowH-8);
      row++;
    }
    const y=startY+row*rowH, sel=(i===menuIndex);
    c._rect={x:bx,y:y-20,w:bw,h:26};
    if (sel&&!c.disabled) { ctx.fillStyle='rgba(255,50,50,0.18)'; ctx.fillRect(bx,y-20,bw,26); }
    ctx.fillStyle=c.disabled?'#333':(sel?'#ff6':'#ccc');
    ctx.font=`${sel?'bold ':''} 13px "Courier New"`;
    const pre=c.disabled?'[LOCKED] ':(sel?'› ':'  ');
    const suf=c.disabled?'':(sel?' ‹':'');
    ctx.fillText(pre+c.label+suf,W/2,y);
    row++;
  }

  // BACK at bottom
  const back=menuChoices.find(c=>!c._isLevel);
  if (back) {
    const bi=menuChoices.indexOf(back), y=H*0.94;
    back._rect={x:bx,y:y-20,w:bw,h:26};
    const sel=(bi===menuIndex);
    if (sel) { ctx.fillStyle='rgba(255,50,50,0.18)'; ctx.fillRect(bx,y-20,bw,26); }
    ctx.fillStyle=sel?'#ff6':'#888'; ctx.font='bold 16px "Courier New"';
    ctx.fillText((sel?'› ':'  ')+'BACK'+(sel?' ‹':''),W/2,y);
  }
  scanlines(0.07);
  ctx.textAlign='start';
}

// ============================================================
// CREDITS SCREEN
// ============================================================
function drawCreditsScreen() {
  const W=canvas.width, H=canvas.height;
  drawMenuBackground();
  ctx.textAlign='center';
  const t=performance.now()*0.0014;
  ctx.fillStyle=`rgba(255,220,100,${0.7+0.3*Math.sin(t)})`;
  ctx.font='bold 38px "Courier New"'; ctx.fillText('LABYRINTH OF AZATHOR',W/2,H*0.09);
  ctx.fillStyle='#666'; ctx.font='italic 12px "Courier New"';
  ctx.fillText('Three chapters. Fifteen levels. Seven Princes. One soldier.',W/2,H*0.15);
  ctx.strokeStyle='rgba(180,20,20,0.4)'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(W*0.2,H*0.19); ctx.lineTo(W*0.8,H*0.19); ctx.stroke();
  ctx.fillStyle='#f44'; ctx.font='bold 26px "Courier New"'; ctx.fillText('— CREDITS —',W/2,H*0.23);
  const rows=[
    ['CODE & DESIGN','#ccc'],['  A single-file descent into the pit','#777'],['',''],
    ['ART','#ccc'],['  Every pixel hand-crafted with Canvas 2D','#777'],['',''],
    ['MUSIC & SFX','#ccc'],['  Web Audio oscillators — zero samples','#777'],['',''],
    ['ENGINE','#ccc'],['  Raycasting (DDA) · Recursive backtracker · Sprite z-buffer','#777'],['',''],
    ['SPECIAL THANKS','#ccc'],['  id Software · John Carmack · John Romero','#777'],['',''],
    ['IN MEMORY OF','#ccc'],['  every marine who could not find the exit','#777'],['',''],
    ['— END OF CHAPTER III —','#f80'],['The pit is sealed. The darkness retreats.','#ccc'],
  ];
  ctx.font='12px "Courier New"';
  for (let i=0;i<rows.length;i++) {
    if (!rows[i][0]) continue;
    ctx.fillStyle=rows[i][1]; ctx.fillText(rows[i][0],W/2,H*0.28+i*17);
  }
  scanlines(0.08);
  drawMenuChoices(H*0.92);
  ctx.textAlign='start';
}

// ============================================================
// LEVEL END SCREEN
// ============================================================
function drawLevelEndScreen() {
  const W=canvas.width, H=canvas.height;
  const isFinal=isGameFinal(levelNum);
  const isChFin=isChapterFinal(levelNum)&&!isFinal;
  const pal=chPal?chPal():{accent:'#f44',bg:'rgba(0,20,0,0.82)'};
  drawWorld();
  const ovCol=isFinal?'rgba(50,25,0,0.90)':isChFin?'rgba(20,0,50,0.88)':'rgba(0,18,0,0.80)';
  ctx.fillStyle=ovCol; ctx.fillRect(0,0,W,H);
  scanlines(0.08);
  ctx.textAlign='center';

  if (isFinal) {
    const t=performance.now()*0.002;
    ctx.fillStyle=`rgba(255,220,100,${0.65+0.35*Math.sin(t)})`;
    ctx.font='bold 52px "Courier New"'; ctx.fillText('THE SEAL IS REMADE',W/2,H*0.17);
    ctx.fillStyle='#f80'; ctx.font='22px "Courier New"';
    ctx.fillText(currentLevelData.boss?ENEMY_TYPES[currentLevelData.boss].name+' IS DESTROYED':'CHAPTER III COMPLETE',W/2,H*0.27);
  } else if (isChFin) {
    ctx.fillStyle=pal.accent; ctx.font='bold 46px "Courier New"'; ctx.fillText('CHAPTER COMPLETE',W/2,H*0.19);
    ctx.fillStyle='#aaa'; ctx.font='18px "Courier New"';
    ctx.fillText(`— END OF CHAPTER ${currentLevelData.chapter} —`,W/2,H*0.30);
  } else {
    ctx.fillStyle='#7fd'; ctx.font='bold 48px "Courier New"'; ctx.fillText('LEVEL CLEARED',W/2,H*0.24);
    ctx.fillStyle='#aaa'; ctx.font='15px "Courier New"'; ctx.fillText(currentLevelData.name,W/2,H*0.33);
  }

  // ── STATISTICS PANEL ─────────────────────────────────────
  ctx.strokeStyle='rgba(255,255,255,0.12)'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(W*0.20,H*0.40); ctx.lineTo(W*0.80,H*0.40); ctx.stroke();

  // Pull stats from polish module (resetRunStats() seeded these)
  const elapsed = (typeof runElapsedSec === 'function') ? runElapsedSec() : 0;
  const mins = Math.floor(elapsed / 60);
  const secs = (elapsed % 60).toFixed(1);
  const timeStr = (mins>0 ? mins+'m ' : '') + secs + 's';
  const accPct = (_runStats && _runStats.shotsFired>0)
    ? Math.min(100, Math.round(_runStats.shotsHit / _runStats.shotsFired * 100)) : 0;
  const dmg = _runStats ? _runStats.damageTaken : 0;
  const best = save.bestTimes && save.bestTimes[levelNum];
  const isNewBest = best && Math.abs(best - elapsed) < 0.05;

  // Two-column stats grid
  const colL = W*0.30, colR = W*0.70;
  ctx.font='bold 14px "Courier New"'; ctx.fillStyle='#aaa'; ctx.textAlign='left';
  ctx.fillText('ENEMIES SLAIN', colL, H*0.46);
  ctx.fillText('TIME',          colL, H*0.52);
  ctx.fillText('ACCURACY',      colL, H*0.58);
  ctx.fillText('DAMAGE TAKEN',  colL, H*0.64);
  ctx.font='bold 16px "Courier New"'; ctx.fillStyle='#fff'; ctx.textAlign='right';
  ctx.fillText(`${levelKills} / ${enemies.length}`, colR, H*0.46);
  ctx.fillText(timeStr,                              colR, H*0.52);
  ctx.fillStyle = accPct>=85 ? '#7fd' : accPct>=60 ? '#fff' : '#bbb';
  ctx.fillText(accPct + '%',                         colR, H*0.58);
  ctx.fillStyle = dmg===0 ? '#7fd' : dmg<50 ? '#fff' : '#fa8';
  ctx.fillText(dmg.toFixed(0),                       colR, H*0.64);

  ctx.textAlign='center';
  // Best-time badge
  if (best) {
    const bestStr = (best/60>=1 ? Math.floor(best/60)+'m ' : '') + (best%60).toFixed(1) + 's';
    ctx.fillStyle = isNewBest ? '#ff4' : '#777'; ctx.font = isNewBest ? 'bold 13px "Courier New"' : '13px "Courier New"';
    ctx.fillText(isNewBest ? `★  NEW BEST: ${bestStr}` : `BEST: ${bestStr}`, W/2, H*0.69);
  }
  // Medals row
  const medals = [];
  if (dmg === 0)                                          medals.push(['NO HITS', '#7fd']);
  if (_runStats && _runStats.shotsFired>=10 && accPct>=85) medals.push(['SHARPSHOOTER', '#fc4']);
  if (elapsed < 90)                                       medals.push(['SPEEDRUN', '#fa4']);
  if (save.options.difficulty === 'nightmare')            medals.push(['NIGHTMARE', '#f44']);
  if (medals.length) {
    ctx.font='bold 11px "Courier New"';
    let mx = W/2 - (medals.length*98)/2 + 49;
    for (const [label, col] of medals) {
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(mx-44, H*0.72-10, 88, 18);
      ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.strokeRect(mx-43.5, H*0.72-9.5, 87, 17);
      ctx.fillStyle = col; ctx.fillText(label, mx, H*0.72+3);
      mx += 98;
    }
  }
  ctx.fillStyle='#555'; ctx.font='10px "Courier New"';
  ctx.fillText(`CAREER KILLS  ${save.totalKills||0}`,W/2,H*0.78);

  if (!isFinal&&!isChFin) {
    const next=CAMPAIGN[levelNum];
    if (next) {
      ctx.beginPath(); ctx.moveTo(W*0.25,H*0.81); ctx.lineTo(W*0.75,H*0.81); ctx.stroke();
      ctx.fillStyle=pal.accent; ctx.font='13px "Courier New"'; ctx.fillText('NEXT: '+next.name,W/2,H*0.84);
    }
  }

  const t2=performance.now()*0.005;
  ctx.globalAlpha=0.45+0.55*Math.sin(t2); ctx.fillStyle='#ff4'; ctx.font='bold 15px "Courier New"';
  const prompt=isFinal?'[ SPACE — CREDITS ]':isChFin?'[ SPACE — ADVANCE ]':'[ SPACE — CONTINUE ]';
  ctx.fillText(prompt,W/2,H*0.86);
  ctx.globalAlpha=1; ctx.textAlign='start';
}

// ============================================================
// GAME OVER SCREEN
// ============================================================
function drawGameOverScreen() {
  const W=canvas.width, H=canvas.height;
  drawWorld();
  ctx.fillStyle='rgba(50,0,0,0.84)'; ctx.fillRect(0,0,W,H);
  scanlines(0.10);
  ctx.textAlign='center';
  const t=performance.now()*0.003;
  ctx.fillStyle=`rgb(${180+Math.sin(t)*40|0},0,0)`;
  ctx.font='bold 66px "Courier New"'; ctx.fillText('YOU HAVE FALLEN',W/2,H*0.24);

  // Killer attribution — read last damage source from polish module
  const k = (typeof getKiller === 'function') ? getKiller() : null;
  if (k) {
    ctx.fillStyle='#f88'; ctx.font='bold 17px "Courier New"';
    ctx.fillText(`SLAIN BY ${k.name.toUpperCase()}`, W/2, H*0.34);
  }
  ctx.fillStyle='#888'; ctx.font='15px "Courier New"';
  ctx.fillText(currentLevelData.chapterLabel+'  ·  '+currentLevelData.name,W/2,H*0.42);

  // Run summary stats
  const elapsed = (typeof runElapsedSec === 'function') ? runElapsedSec() : 0;
  const accPct  = (_runStats && _runStats.shotsFired>0)
    ? Math.min(100, Math.round(_runStats.shotsHit / _runStats.shotsFired * 100)) : 0;
  ctx.fillStyle='#777'; ctx.font='12px "Courier New"';
  ctx.fillText(
    `KILLS  ${levelKills}     TIME  ${elapsed.toFixed(1)}s     ACCURACY  ${accPct}%`,
    W/2, H*0.50,
  );
  drawMenuChoices(H*0.62);
  ctx.textAlign='start';
}

// ============================================================
// VICTORY SCREEN
// ============================================================
function drawVictoryScreen() {
  const W=canvas.width, H=canvas.height;
  drawMenuBackground();
  ctx.textAlign='center';
  const t=performance.now()*0.0013;
  ctx.fillStyle=`rgba(255,220,100,${0.65+0.35*Math.sin(t)})`;
  ctx.font='bold 50px "Courier New"'; ctx.fillText('THE LABYRINTH IS STILL',W/2,H*0.13);
  ctx.font='15px "Courier New"';
  for (let i=1;i<VICTORY_TEXT.length;i++) {
    const line=VICTORY_TEXT[i];
    ctx.fillStyle=line.startsWith('[')&&'#7fd'||line.startsWith('—')&&'#f80'||'#bbb';
    ctx.fillText(line,W/2,H*0.24+i*22);
  }
  ctx.fillStyle='#444'; ctx.font='11px "Courier New"';
  ctx.fillText(`Total kills: ${save.totalKills||0}`,W/2,H-18);
  drawMenuChoices(H*0.91);
  scanlines(0.07);
  ctx.textAlign='start';
}
