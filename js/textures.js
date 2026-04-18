'use strict';

// ============================================================
// PROCEDURAL TEXTURES  — all hand-crafted via ImageData
// ============================================================
const TEX_SIZE = 64;
const textures = {};

function makeTexture(name, drawFn) {
  const c = document.createElement('canvas');
  c.width = TEX_SIZE; c.height = TEX_SIZE;
  const cx = c.getContext('2d');
  drawFn(cx, TEX_SIZE);
  textures[name] = c;
}

// simple value noise helper
function vn(x, y, s=1) {
  const n = Math.sin(x*127.1*s + y*311.7*s)*43758.5453;
  return (n - Math.floor(n));
}

function buildTextures() {

  // ── Stone  ─────────────────────────────────────────────────
  // Individual varied stone blocks with mortar, cracks, moisture
  makeTexture('stone', (cx, S) => {
    const img = cx.createImageData(S, S);
    // Block layout: 4 rows × 4-5 cols of irregular stones
    const blockH = 16, blockW = 16;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const row = Math.floor(y / blockH);
        const xOff = (row % 2) * (blockW / 2);
        const col = Math.floor((x + xOff) / blockW);
        const bx = ((x + xOff) % blockW) / blockW; // 0-1 within block
        const by = (y % blockH) / blockH;           // 0-1 within block
        const mortar = bx < 0.06 || by < 0.06;     // mortar lines
        const crack  = vn(x,y,3) > 0.93 && !mortar; // random cracks
        // per-block color variation
        const blockSeed = col*37 + row*13;
        const baseV = 68 + (blockSeed % 28);
        const noise  = (vn(x,y,1)-0.5)*22;
        const fade   = 1 - Math.pow(Math.max(bx,by) - 0.5, 2)*2.5; // slight edge darkening
        let v = mortar ? 22 : (crack ? 14 : Math.max(0,(baseV + noise)*fade));
        // moisture streaks (occasional dark vertical smear)
        if (!mortar && vn(col*0.1, 0, 5) > 0.82 && by > 0.5) v *= 0.55;
        const i = (y*S+x)*4;
        img.data[i]   = v*0.90; img.data[i+1] = v*0.87;
        img.data[i+2] = v*0.80; img.data[i+3] = 255;
      }
    }
    cx.putImageData(img, 0, 0);
  });

  // ── Brick  ─────────────────────────────────────────────────
  // Cathedral brick — warm reds, damage variation, water stains
  makeTexture('brick', (cx, S) => {
    const img = cx.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const row  = Math.floor(y/10);
        const xOff = (row%2)*10;
        const col  = Math.floor((x+xOff)/20);
        const bx   = ((x+xOff)%20)/20;
        const by   = (y%10)/10;
        const mortar = bx < 0.07 || by < 0.08;
        // Per-brick tint variation
        const seed = row*17+col*31;
        const rVar = (seed%20) - 10;
        const n    = (vn(x,y,2)-0.5)*18;
        let r,g,b;
        if (mortar) { r=28; g=22; b=18; }
        else {
          r = 128 + rVar + n; g = 52 + rVar*0.3 + n*0.4; b = 38 + n*0.2;
          // edge darkening (brick inset look)
          const edge = Math.max(bx, by, 1-bx, 1-by);
          if (edge > 0.82) { r*=0.72; g*=0.72; b*=0.72; }
          // occasional damaged/missing brick
          if (vn(col*0.07,row*0.07,7) > 0.88) { r=62; g=50; b=40; }
          // water stain drip down from mortar above
          if (by > 0.85 && vn(col,0,9) > 0.78) { r*=0.60; g*=0.60; b*=0.68; }
        }
        const i=(y*S+x)*4;
        img.data[i]=Math.min(255,r)|0; img.data[i+1]=Math.min(255,g)|0;
        img.data[i+2]=Math.min(255,b)|0; img.data[i+3]=255;
      }
    }
    cx.putImageData(img, 0, 0);
  });

  // ── Hell flesh  ────────────────────────────────────────────
  // Organic surface — veins, tendons, raw meat
  makeTexture('hell', (cx, S) => {
    const img = cx.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const v1   = Math.sin(x*0.38+y*0.21)*Math.cos(y*0.29+x*0.13);
        const v2   = Math.sin(x*0.12+y*0.18+2.3)*0.55;
        const v3   = Math.sin(x*0.55+y*0.07)*0.35;
        const val  = (v1+v2+v3+1.5)/3.0;
        // thick pulsing veins
        const vein = Math.abs(Math.sin(x*0.71+y*0.34 + Math.sin(y*0.19)*3.8)) < 0.11;
        // bone fragments
        const bone = vn(x,y,4) > 0.94;
        let r,g,b;
        if (bone)      { r=220; g=200; b=180; }
        else if (vein) { r=200; g=18;  b=12; }
        else           { r=(80+val*110)|0; g=(16+val*28)|0; b=(14+val*20)|0; }
        // surface noise
        r = Math.min(255, r + (vn(x,y,6)-0.5)*20)|0;
        const i=(y*S+x)*4;
        img.data[i]=r; img.data[i+1]=g; img.data[i+2]=b; img.data[i+3]=255;
      }
    }
    cx.putImageData(img, 0, 0);
  });

  // ── Metal (ch2 iron vaults)  ──────────────────────────────
  // Industrial panels with bolts, seams, rust patches, scratches
  makeTexture('metal', (cx, S) => {
    const img = cx.createImageData(S, S);
    const panelW=16, panelH=16;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const px = x%panelW, py = y%panelH;
        const seam = px<2 || py<2;
        // Rivets at corners of each panel
        const rivet = (px<=3 && py<=3)||(px>=panelW-4 && py<=3)||(px<=3 && py>=panelH-4)||(px>=panelW-4 && py>=panelH-4);
        // Rust patch
        const rustSeed = (Math.floor(x/panelW))*41 + (Math.floor(y/panelH))*23;
        const rusty = vn(x,y,rustSeed%7+1) > 0.78 && !seam;
        // Scratch lines
        const scratch = Math.abs(Math.sin(y*0.6 + x*0.05)) > 0.96 && !seam;
        let v;
        if (seam)        v = 28;
        else if (rivet)  v = 130;
        else if (rusty)  { // rust: orange-brown
          const ri=(y*S+x)*4;
          img.data[ri]=90+(vn(x,y,3)-0.5)*30|0; img.data[ri+1]=45; img.data[ri+2]=12; img.data[ri+3]=255; continue;
        }
        else if (scratch) v = 22;
        else v = 62 + ((rustSeed%3)*8) + (vn(x,y,2)-0.5)*12;
        const i=(y*S+x)*4;
        img.data[i]=v*0.82|0; img.data[i+1]=v*0.88|0; img.data[i+2]=v|0; img.data[i+3]=255;
      }
    }
    cx.putImageData(img, 0, 0);
  });

  // ── Void (ch3 infernal court)  ────────────────────────────
  // Shattered dimensional space — dark with bright energy fractures
  makeTexture('void', (cx, S) => {
    const img = cx.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        // Background: near-black with faint galaxy dust
        const dust = vn(x,y,8);
        let r = (dust*14)|0, g = (dust*8)|0, b = (dust*30)|0;
        // Energy fractures — thin jagged bright lines
        const frac1 = Math.abs(Math.sin(x*1.1 + y*0.7 + Math.sin(x*0.31)*4.2)) < 0.055;
        const frac2 = Math.abs(Math.cos(x*0.7 - y*1.3 + Math.cos(y*0.44)*3.1)) < 0.045;
        const frac3 = Math.abs(Math.sin((x+y)*0.6 + Math.sin(x*0.2)*5)) < 0.035;
        if (frac1) { r=Math.min(255,r+180); g=Math.min(255,g+60); b=255; }
        if (frac2) { r=Math.min(255,r+120); g=Math.min(255,g+20); b=Math.min(255,b+220); }
        if (frac3) { r=Math.min(255,r+200); g=Math.min(255,g+100); b=255; }
        // Stars (occasional bright pixels)
        if (vn(x,y,11) > 0.97) { r=220; g=220; b=255; }
        const i=(y*S+x)*4;
        img.data[i]=r; img.data[i+1]=g; img.data[i+2]=b; img.data[i+3]=255;
      }
    }
    cx.putImageData(img, 0, 0);
  });

  // ── Exit portal  ──────────────────────────────────────────
  makeTexture('exit', (cx, S) => {
    const img = cx.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const dx=x-S/2, dy=y-S/2;
        const d     = Math.hypot(dx,dy);
        const angle = Math.atan2(dy,dx);
        const spin1 = Math.sin(d*0.45 + angle*3)*0.5+0.5;
        const spin2 = Math.cos(d*0.3  - angle*2)*0.5+0.5;
        const rim   = Math.abs(d - S*0.38) < 3;
        let r = (220*spin1+30)|0, g = (240*spin1+20)|0, b = (80+40*spin2)|0;
        if (rim) { r=255; g=255; b=180; }
        const i=(y*S+x)*4;
        img.data[i]=Math.min(255,r); img.data[i+1]=Math.min(255,g);
        img.data[i+2]=Math.min(255,b); img.data[i+3]=255;
      }
    }
    cx.putImageData(img, 0, 0);
  });

  // ── Overlay: Vines  (stone / brick — ch1) ─────────────────
  // Transparent background; sinuous green stems + small leaf clusters
  makeTexture('ovr_vine', (cx, S) => {
    const img = cx.createImageData(S, S);
    for (let i=0;i<img.data.length;i+=4) img.data[i+3]=0;
    for (const bx of [10, 30, 50]) {
      for (let y=0;y<S;y++) {
        const wob = Math.sin(y*0.26+bx*0.17)*2.6;
        const vx  = Math.round(bx+wob);
        for (let dx=-1;dx<=1;dx++) {
          const px=vx+dx; if (px<0||px>=S) continue;
          const thick = dx===0 ? 0.9 : (vn(px,y,bx)>0.58?0.5:0);
          if (thick<0.3) continue;
          const shade = 0.5+vn(px,y,3)*0.45;
          const i=(y*S+px)*4;
          img.data[i]=18; img.data[i+1]=Math.min(255,65*shade)|0; img.data[i+2]=10;
          img.data[i+3]=145*thick|0;
        }
        // Leaf clusters every ~11 rows
        if ((y+bx*3)%11===0) {
          const vx2=Math.round(bx+wob);
          const ldir=vn(bx,y,9)>0.5?1:-1;
          for (let lx=1;lx<=4;lx++) {
            const px=vx2+ldir*lx; if (px<0||px>=S) continue;
            const py=y+(lx>2?1:0); if (py>=S||py<0) continue;
            const i=(py*S+px)*4;
            img.data[i]=20; img.data[i+1]=68+lx*6; img.data[i+2]=16; img.data[i+3]=175;
          }
        }
      }
    }
    cx.putImageData(img, 0, 0);
  });

  // ── Overlay: Cracks  (stone / metal / any) ─────────────────
  // Two diagonal cracks with short branches, dark on transparent
  makeTexture('ovr_crack', (cx, S) => {
    const img = cx.createImageData(S, S);
    for (let i=0;i<img.data.length;i+=4) img.data[i+3]=0;
    for (let c=0;c<2;c++) {
      let x=c===0?S*0.32:S*0.62, y=0;
      const lean=c===0?0.38:-0.28;
      while (y<S) {
        x+=lean+(vn(x*0.08,y*0.08,c+1)-0.5)*0.8;
        y+=0.75+(vn(x*0.08,y*0.08,c+2)-0.5)*0.18;
        const px=Math.round(x), py=Math.round(y);
        for (let dx=-1;dx<=1;dx++) {
          const qx=px+dx; if (qx<0||qx>=S||py<0||py>=S) continue;
          const i=(py*S+qx)*4;
          img.data[i]=9; img.data[i+1]=9; img.data[i+2]=9;
          img.data[i+3]=dx===0?245:115;
        }
        // Short branch
        if (vn(x*0.06,y*0.06,c+5)>0.91) {
          let bx2=x, by=y;
          const bd=vn(x,y,7)>0.5?1:-1;
          for (let s=0;s<10;s++) {
            bx2+=bd*0.9; by+=0.85;
            const bpx=Math.round(bx2),bpy=Math.round(by);
            if (bpx<0||bpx>=S||bpy<0||bpy>=S) break;
            const bi=(bpy*S+bpx)*4;
            img.data[bi]=9;img.data[bi+1]=9;img.data[bi+2]=9;img.data[bi+3]=170;
          }
        }
      }
    }
    cx.putImageData(img, 0, 0);
  });

  // ── Overlay: Arcane Runes  (hell / void — ch2/ch3) ─────────
  // Glowing purple ring + 6 spokes + inner ring, transparent bg
  makeTexture('ovr_rune', (cx, S) => {
    const img = cx.createImageData(S, S);
    for (let i=0;i<img.data.length;i+=4) img.data[i+3]=0;
    const cx2=S/2, cy2=S/2, R=S*0.34;
    for (let y=0;y<S;y++) {
      for (let x=0;x<S;x++) {
        const dx=x-cx2, dy=y-cy2;
        const d=Math.hypot(dx,dy), ang=Math.atan2(dy,dx);
        const onRing  = d>R-1.8 && d<R+1.8;
        const onSpoke = Math.abs(Math.sin(ang*3))<0.17 && d<R-3;
        const onInner = Math.abs(d-R*0.44)<1.3;
        if (!onRing&&!onSpoke&&!onInner) continue;
        const i=(y*S+x)*4;
        const a=onRing?225:onSpoke?175:145;
        img.data[i]=165; img.data[i+1]=12; img.data[i+2]=135; img.data[i+3]=a;
      }
    }
    cx.putImageData(img, 0, 0);
  });

  // ── Overlay: Leak Streaks  (metal — ch2) ───────────────────
  // Dark fluid drips starting partway down the wall, transparent bg
  makeTexture('ovr_leak', (cx, S) => {
    const img = cx.createImageData(S, S);
    for (let i=0;i<img.data.length;i+=4) img.data[i+3]=0;
    for (let bx=4;bx<S;bx+=13) {
      const startY = S*(0.14+vn(bx,0,5)*0.22);
      let y=startY;
      while (y<S) {
        const t=1-(y-startY)/(S-startY+1);
        if (vn(bx,y*0.05,6+bx%5)>0.86+t*0.08) break;
        const px=bx+(vn(bx,y,8)>0.6?1:0); if (px>=S) break;
        const py=Math.floor(y); if (py>=S) break;
        const i=(py*S+px)*4;
        img.data[i]=12; img.data[i+1]=9; img.data[i+2]=7; img.data[i+3]=155*t|0;
        y+=0.8;
      }
    }
    cx.putImageData(img, 0, 0);
  });

  // ── Overlay: Blood Splatter  (hell — ch2/ch3) ─────────────
  // Dark crimson splotches and vertical drip trails, transparent bg
  makeTexture('ovr_blood', (cx, S) => {
    const img = cx.createImageData(S, S);
    for (let i=0;i<img.data.length;i+=4) img.data[i+3]=0;
    // Splat clusters
    for (let n=0;n<7;n++) {
      const bx=Math.floor(vn(n,0,41)*S), by=Math.floor(vn(n,1,42)*S);
      const br=3+Math.floor(vn(n,2,43)*9);
      for (let y=Math.max(0,by-br);y<Math.min(S,by+br+1);y++) {
        for (let x=Math.max(0,bx-br);x<Math.min(S,bx+br+1);x++) {
          if (Math.hypot(x-bx,y-by)<br*(0.55+vn(x,y,44+n)*0.45)) {
            const i2=(y*S+x)*4;
            img.data[i2]=130+Math.floor(vn(x,y,45)*25);
            img.data[i2+1]=8; img.data[i2+2]=8; img.data[i2+3]=195;
          }
        }
      }
    }
    // Vertical drip trails
    for (let bx=6;bx<S;bx+=11) {
      if (vn(bx,5,50)<0.45) continue;
      const sy=Math.floor(vn(bx,6,51)*S*0.5);
      const len=Math.floor(4+vn(bx,7,52)*S*0.35);
      for (let y=sy;y<Math.min(S,sy+len);y++) {
        const t=1-(y-sy)/len;
        const i2=(y*S+bx)*4;
        img.data[i2]=110; img.data[i2+1]=6; img.data[i2+2]=6;
        img.data[i2+3]=Math.floor(170*t)|0;
      }
    }
    cx.putImageData(img, 0, 0);
  });

  // ── Door  ─────────────────────────────────────────────────
  makeTexture('door', (cx, S) => {
    cx.fillStyle='#2a1005'; cx.fillRect(0,0,S,S);
    // planks
    for (let i=0;i<5;i++) {
      cx.fillStyle=`rgb(${50+i*4},${22+i*2},${10+i})`;
      cx.fillRect(0,i*13,S,12);
      cx.fillStyle='#1a0a04'; cx.fillRect(0,i*13+12,S,1);
    }
    // metal cross-brace
    cx.fillStyle='#666'; cx.fillRect(S*0.05,S*0.3,S*0.9,4);
    cx.fillRect(S*0.05,S*0.6,S*0.9,4);
    // handle
    cx.fillStyle='#aaa'; cx.fillRect(S*0.68,S*0.44,S*0.1,S*0.12);
    cx.fillStyle='#fff'; cx.fillRect(S*0.70,S*0.46,S*0.04,S*0.04);
  });
}
