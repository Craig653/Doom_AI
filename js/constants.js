'use strict';

// ============================================================
// GAME STATE ENUM
// ============================================================
const STATE = {
  MENU:'menu', STORY:'story', OVERVIEW:'overview',
  PLAY:'play', PAUSED:'paused', LEVELEND:'levelend',
  GAMEOVER:'gameover', VICTORY:'victory',
  OPTIONS:'options', CREDITS:'credits', LEVELSELECT:'levelselect',
  SPLASH:'splash',
};

// ============================================================
// WEAPONS
// ============================================================
const WEAPONS = [
  { name: 'Pistol',  ammoType: 'bullets', cost: 1, cooldown: 0.45, dmg: 20, pellets: 1, spread: 0.02, range: 50, sfx: 'pistol',  kind: 'bullet' },
  { name: 'Shotgun', ammoType: 'shells',  cost: 1, cooldown: 0.85, dmg: 15, pellets: 7, spread: 0.08, range: 12, sfx: 'shotgun', kind: 'bullet' },
  { name: 'Plasma',  ammoType: 'cells',   cost: 1, cooldown: 0.18, dmg: 22, pellets: 1, spread: 0.01, range: 50, sfx: 'plasma',  kind: 'plasma' },
  { name: 'Rocket',  ammoType: 'rockets', cost: 1, cooldown: 1.2,  dmg: 120,pellets: 1, spread: 0.00, range: 50, sfx: 'rocket',  kind: 'rocket', splash: 2.5 },
];

// ============================================================
// ENEMY TYPES
// Chapter 1 enemies: imp, brute, shade, zombie  (baseline)
// Chapter 2 enemies: hellknight, revenant       (+ch1 enemies via multipliers)
// Chapter 3 enemies: same pool, max multipliers
// Bosses: cultlord(ch1), azathor(ch1), archon(ch2), daemon(ch2), titan(ch3), oblivion(ch3)
// ============================================================
const ENEMY_TYPES = {
  // ── Chapter 1 ──────────────────────────────────────────────
  imp:       { hp: 30,   speed: 1.8,  dmg: 9,   color:[180,90,40],   range:0,   size:1.0 },
  brute:     { hp: 80,   speed: 0.9,  dmg: 20,  color:[110,40,30],   range:0,   size:1.3 },
  shade:     { hp: 45,   speed: 1.3,  dmg: 0,   color:[110,60,180],  range:7,   size:0.95, fireCd:2.2, projSpeed:4.5, projDmg:12 },
  zombie:    { hp: 60,   speed: 0.55, dmg: 14,  color:[70,140,60],   range:0,   size:1.1 },

  // ── Chapter 2 new types ─────────────────────────────────────
  hellknight:{ hp: 120,  speed: 2.1,  dmg: 28,  color:[180,60,20],   range:0,   size:1.4 },
  revenant:  { hp: 60,   speed: 1.6,  dmg: 0,   color:[200,180,60],  range:9,   size:1.1,  fireCd:1.5, projSpeed:6.0, projDmg:18 },

  // ── Bosses ─────────────────────────────────────────────────
  cultlord:  { hp:350,   speed:1.2,   dmg:25,   color:[140,30,180],  range:10,  size:2.0,  fireCd:1.4, projSpeed:5.0, projDmg:15, isBoss:true, name:'THE CULT LORD' },
  azathor:   { hp:800,   speed:1.1,   dmg:35,   color:[220,40,40],   range:11,  size:2.4,  fireCd:0.9, projSpeed:5.8, projDmg:20, isBoss:true, name:'AZATHOR, PRINCE OF THE PIT' },
  archon:    { hp:550,   speed:1.4,   dmg:30,   color:[180,50,220],  range:12,  size:2.1,  fireCd:1.2, projSpeed:5.5, projDmg:18, isBoss:true, name:'THE ARCHON OF RUIN' },
  daemon:    { hp:1200,  speed:1.3,   dmg:45,   color:[255,80,20],   range:12,  size:2.5,  fireCd:0.75,projSpeed:6.5, projDmg:25, isBoss:true, name:'MALPHAS, LORD OF FIRE' },
  titan:     { hp:900,   speed:1.5,   dmg:40,   color:[100,150,255], range:13,  size:2.2,  fireCd:1.0, projSpeed:6.0, projDmg:22, isBoss:true, name:'THE IRON TITAN' },
  oblivion:  { hp:1800,  speed:1.4,   dmg:55,   color:[220,220,255], range:14,  size:2.8,  fireCd:0.6, projSpeed:7.5, projDmg:30, isBoss:true, name:'SERATH, THE UNDYING DARK' },
};
