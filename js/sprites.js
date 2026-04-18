'use strict';

// ============================================================
// SPRITE LOADER — 8-directional enemy bitmaps
// Loads all direction variants for every enemy/boss type.
// Falls back to procedural rendering if a sprite isn't ready.
// ============================================================

// Maps game enemy type key → sprite filename prefix
// (daemon → malphas, oblivion → serath because the boss names differ)
const ENEMY_SPRITE_MAP = {
  imp:        'imp',
  zombie:     'zombie',
  shade:      'shade',
  brute:      'brute',
  hellknight: 'hellknight',
  revenant:   'revenant',
  cultlord:   'cultlord',
  azathor:    'azathor',
  archon:     'archon',
  daemon:     'malphas',
  titan:      'titan',
  oblivion:   'serath',
};

const SPRITE_DIRS = [
  'south', 'north', 'east', 'west',
  'south-east', 'south-west', 'north-east', 'north-west',
];

// spriteImages[typeKey][dirName] = HTMLImageElement
const spriteImages = {};

function loadSprites() {
  for (const [type, prefix] of Object.entries(ENEMY_SPRITE_MAP)) {
    spriteImages[type] = {};
    for (const dir of SPRITE_DIRS) {
      const img = new Image();
      img.src = `sprites/${prefix}_${dir}.png`;
      spriteImages[type][dir] = img;
    }
  }
}

// ============================================================
// DIRECTION SELECTION
// PixelLab direction labels describe where the CAMERA is placed:
//   "south" = camera is to the south of the character
//           = you see the character's BACK (it faces north/away from camera)
//
// To show the front face we need the sprite whose camera angle is on the
// OPPOSITE side from the player.  So we use the angle from PLAYER→ENEMY
// (not ENEMY→PLAYER) — this selects the label that puts the camera where
// the player stands, which exposes the character's front toward the player.
//
// Coordinate convention:  +x = east,  +y = south (screen down)
// ============================================================
function getSpriteDir(e) {
  // Angle from player toward enemy = camera position label we want
  const angle = Math.atan2(e.y - player.y, e.x - player.x);
  // Normalise to [0, 2π)
  const a = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  // 8 equal sectors of 45°; sector 0=east, 1=SE, 2=south, 3=SW,
  //   4=west, 5=NW, 6=north, 7=NE
  const sector = Math.round(a / (Math.PI / 4)) % 8;
  return ['east', 'south-east', 'south', 'south-west',
          'west', 'north-west', 'north', 'north-east'][sector];
}

// ============================================================
// SPRITE COMPOSITING  (offscreen canvas, billboard-size)
//
// All overlays (distance darkening, hurt flash, death fade) are
// composed on a tiny offscreen canvas at billboard size, using
// source-atop so they only touch pixels where the sprite itself
// has alpha.  This eliminates the black border around transparent
// PNG edges AND avoids ctx.filter (which forces slow software
// compositing).
// ============================================================
const _sprOff    = document.createElement('canvas');
const _sprOffCtx = _sprOff.getContext('2d');

// shade  : 0-1 brightness (distance darkening)
// hurtAmt: 0-1 red flash intensity
// alpha  : 0-1 overall opacity (death fade); omit for 1
// ranges : optional [[c0,c1], ...] of visible column spans (in dest px,
//          relative to dx). When provided, only those strips are blitted —
//          this is how we honor per-column z-buffer occlusion so wall-
//          hidden parts of the sprite stay hidden.
function drawSpriteHurt(img, dx, dy, dw, dh, shade, hurtAmt, alpha, ranges) {
  const iw = Math.ceil(dw), ih = Math.ceil(dh);

  // Expand offscreen canvas lazily (stays at billboard size — cheap)
  if (_sprOff.width  < iw) _sprOff.width  = iw;
  if (_sprOff.height < ih) _sprOff.height = ih;

  _sprOffCtx.clearRect(0, 0, iw, ih);
  _sprOffCtx.drawImage(img, 0, 0, iw, ih);

  // Distance darkening — source-atop clips to sprite pixels only
  const darken = 1 - Math.max(0.18, shade);
  if (darken > 0.02) {
    _sprOffCtx.globalCompositeOperation = 'source-atop';
    _sprOffCtx.globalAlpha = darken;
    _sprOffCtx.fillStyle   = '#000';
    _sprOffCtx.fillRect(0, 0, iw, ih);
    _sprOffCtx.globalCompositeOperation = 'source-over';
    _sprOffCtx.globalAlpha = 1;
  }

  // Hurt flash — same clipping trick
  if (hurtAmt > 0) {
    _sprOffCtx.globalCompositeOperation = 'source-atop';
    _sprOffCtx.globalAlpha = Math.min(0.65, hurtAmt * 0.55);
    _sprOffCtx.fillStyle   = '#ff1e00';
    _sprOffCtx.fillRect(0, 0, iw, ih);
    _sprOffCtx.globalCompositeOperation = 'source-over';
    _sprOffCtx.globalAlpha = 1;
  }

  // Blit to main canvas (with optional death-fade alpha + per-column clip)
  const fadeOn = (alpha !== undefined && alpha < 1);
  if (fadeOn) ctx.globalAlpha = alpha;
  if (ranges && ranges.length) {
    for (let r = 0; r < ranges.length; r++) {
      const c0 = ranges[r][0], c1 = ranges[r][1];
      const sw = c1 - c0;
      if (sw <= 0) continue;
      // src strip from offscreen, dest strip on main canvas
      ctx.drawImage(_sprOff, c0, 0, sw, ih, dx + c0, dy, sw, ih);
    }
  } else {
    ctx.drawImage(_sprOff, 0, 0, iw, ih, dx, dy, iw, ih);
  }
  if (fadeOn) ctx.globalAlpha = 1;
}
