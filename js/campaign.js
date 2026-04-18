'use strict';

// ============================================================
// CAMPAIGN DATA — 3 chapters × 5 levels = 15 levels total
//
// Difficulty multipliers per level:
//   speedMult  — enemy movement speed
//   hpMult     — enemy max HP
//   dmgMult    — enemy damage (melee + ranged)
//
// Chapter 1 (1–5):  baseline  1.0 × everything
// Chapter 2 (6–10): abyss     ~1.3–1.5 ×
// Chapter 3 (11–15):court     ~1.6–2.5 ×
// ============================================================
const CAMPAIGN = [
  // ─── CHAPTER 1: THE LABYRINTH ──────────────────────────────
  {
    chapter:1, levelInChapter:1, chapterLabel:'CH 1-1',
    name:'I. THE SHATTERED VESTIBULE',
    size:17, theme:'stone', music:'calm',
    enemies:['imp','imp','imp','zombie'], enemyCount:6, boss:null,
    speedMult:1.0, hpMult:1.0, dmgMult:1.0,
    intro:"You descend the crumbling stone stairs.\nThe air is wet.\n\nSomewhere ahead, something drags itself\nacross the flagstones.",
  },
  {
    chapter:1, levelInChapter:2, chapterLabel:'CH 1-2',
    name:'II. THE OSSUARY',
    size:21, theme:'stone', music:'calm',
    enemies:['imp','zombie','brute'], enemyCount:10, boss:null,
    speedMult:1.0, hpMult:1.0, dmgMult:1.0,
    intro:"A hall of bones. Ten thousand skulls watching.\n\nThe Royal Division sent seven men before you.\nNone returned.",
  },
  {
    chapter:1, levelInChapter:3, chapterLabel:'CH 1-3',
    name:'III. CHARNEL PITS',
    size:25, theme:'brick', music:'battle',
    enemies:['imp','brute','shade','zombie'], enemyCount:14, boss:null,
    speedMult:1.0, hpMult:1.0, dmgMult:1.0,
    intro:"The walls weep red. You understand now why the\npriests sealed this place.\n\nThe shades can see you in the dark.\nKeep moving.",
  },
  {
    chapter:1, levelInChapter:4, chapterLabel:'CH 1-4',
    name:'IV. THE RED CATHEDRAL',
    size:29, theme:'brick', music:'battle',
    enemies:['brute','shade','zombie','imp'], enemyCount:18, boss:'cultlord',
    speedMult:1.0, hpMult:1.0, dmgMult:1.0,
    intro:"A profane altar. The Cult Lord stands above\na pile of the missing.\n\nShow him mercy. He deserves none.",
  },
  {
    chapter:1, levelInChapter:5, chapterLabel:'CH 1-5',
    name:'V. THE INFERNAL THRONE',
    size:35, theme:'hell', music:'boss',
    enemies:['imp','brute','shade'], enemyCount:12, boss:'azathor',
    speedMult:1.0, hpMult:1.0, dmgMult:1.0,
    intro:"AZATHOR. Prince of the Pit. First of the Seven.\n\nYou are Sgt. Vesper. You carry the Brand of St. Michael.\n\nRemake the seal. End this. Go home.",
  },

  // ─── CHAPTER 2: THE ABYSS ─────────────────────────────────
  {
    chapter:2, levelInChapter:1, chapterLabel:'CH 2-1',
    name:'VI. THE IRON VAULTS',
    size:17, theme:'metal', music:'battle',
    enemies:['imp','brute','hellknight'], enemyCount:8, boss:null,
    speedMult:1.3, hpMult:1.25, dmgMult:1.2,
    intro:"Three weeks since the first seal was remade.\n\nThe labyrinth did not close.\n\nDeeper levels — older passages, built before\nhumanity walked the earth — have opened.\n\nThey know your name now.",
  },
  {
    chapter:2, levelInChapter:2, chapterLabel:'CH 2-2',
    name:'VII. THE BURNING CATACOMBS',
    size:21, theme:'brick', music:'battle',
    enemies:['brute','hellknight','shade'], enemyCount:12, boss:null,
    speedMult:1.3, hpMult:1.25, dmgMult:1.2,
    intro:"The catacombs burn with a fire that needs no fuel.\n\nHellknights. The Princes' personal guard.\n\nFaster. Stronger. Trained to kill what you are.",
  },
  {
    chapter:2, levelInChapter:3, chapterLabel:'CH 2-3',
    name:'VIII. THE HALL OF CHAINS',
    size:25, theme:'metal', music:'intense',
    enemies:['hellknight','shade','revenant'], enemyCount:16, boss:null,
    speedMult:1.4, hpMult:1.35, dmgMult:1.3,
    intro:"Chains as thick as your arm hang from ceilings\nyou cannot see.\n\nThe Revenants float between them.\nThey do not miss.",
  },
  {
    chapter:2, levelInChapter:4, chapterLabel:'CH 2-4',
    name:'IX. THE CITADEL OF RUIN',
    size:29, theme:'hell', music:'intense',
    enemies:['hellknight','revenant','shade'], enemyCount:20, boss:'archon',
    speedMult:1.4, hpMult:1.35, dmgMult:1.3,
    intro:"The Archon of Ruin commands the second circle.\n\nHe has been waiting for you specifically.\n\nOblique. Prepared. Angry.",
  },
  {
    chapter:2, levelInChapter:5, chapterLabel:'CH 2-5',
    name:'X. THE ABYSS GATE',
    size:35, theme:'hell', music:'boss',
    enemies:['brute','hellknight','shade'], enemyCount:14, boss:'daemon',
    speedMult:1.5, hpMult:1.5, dmgMult:1.4,
    intro:"MALPHAS. Lord of Fire. Second Prince.\n\nThe gate behind him reaches to the bottom\nof the world.\n\nSeal it. Seal him. Keep moving.",
  },

  // ─── CHAPTER 3: THE INFERNAL COURT ────────────────────────
  {
    chapter:3, levelInChapter:1, chapterLabel:'CH 3-1',
    name:'XI. THE COURT OF ASH',
    size:21, theme:'hell', music:'intense',
    enemies:['hellknight','revenant'], enemyCount:10, boss:null,
    speedMult:1.3, hpMult:1.75, dmgMult:1.5,
    intro:"Two months in the dark. Sixty-three dead.\n\nYou have reached the Court of Ash —\nthe anteroom of hell itself.\n\nFive Princes remain at the centre.\nThey know you are coming.",
  },
  {
    chapter:3, levelInChapter:2, chapterLabel:'CH 3-2',
    name:'XII. THE CRIMSON HALLS',
    size:25, theme:'hell', music:'intense',
    enemies:['hellknight','shade','revenant'], enemyCount:14, boss:null,
    speedMult:1.35, hpMult:1.9, dmgMult:1.6,
    intro:"The walls run red. Not paint. Not flame.\n\nSomething vast breathes in the walls here.\n\nDo not think about it. Keep firing.",
  },
  {
    chapter:3, levelInChapter:3, chapterLabel:'CH 3-3',
    name:'XIII. THE VOID CORRIDORS',
    size:29, theme:'void', music:'boss',
    enemies:['hellknight','revenant','shade'], enemyCount:18, boss:null,
    speedMult:1.4, hpMult:2.0, dmgMult:1.7,
    intro:"Space bends here. Directions are suggestions.\n\nThe Void Corridors predate the universe.\n\nThey should not exist. Neither should you.\n\nAdvantage: yours.",
  },
  {
    chapter:3, levelInChapter:4, chapterLabel:'CH 3-4',
    name:'XIV. THE IRON THRONE',
    size:35, theme:'void', music:'boss',
    enemies:['hellknight','revenant','shade'], enemyCount:22, boss:'titan',
    speedMult:1.45, hpMult:2.2, dmgMult:1.8,
    intro:"The Iron Titan sits upon a throne of screaming metal.\n\nSix Princes down. One Prince remains\nbehind a gate sealed from the inside.\n\nThe Titan is his lock.",
  },
  {
    chapter:3, levelInChapter:5, chapterLabel:'CH 3-5',
    name:'XV. THE SEAT OF ANNIHILATION',
    size:41, theme:'void', music:'inferno',
    enemies:['hellknight','revenant','shade'], enemyCount:16, boss:'oblivion',
    speedMult:1.5, hpMult:2.5, dmgMult:2.0,
    intro:"SERATH. THE UNDYING DARK.\nPrince of the Seventh Circle.\n\nBeyond this gate: nothing.\nThe brand burns white in your hand.\n\nOne more seal, Sergeant.\nThen you can rest.",
  },
];

// ── Story / interstitial texts ─────────────────────────────

const STORY_INTRO_CH1 = [
  "LABYRINTH OF AZATHOR",
  "",
  "The year is 1887.",
  "",
  "Beneath the Scottish highlands, Lord Pemberton's",
  "expedition unsealed what was never meant to wake.",
  "",
  "Seven gates of hell cracked open.",
  "",
  "You are Sergeant Vesper — the last of the Royal",
  "Occult Division. Armed with a service revolver",
  "and the Brand of St. Michael, you descend into",
  "the ancient labyrinth to reseal the gates",
  "and hunt the Princes of the Pit.",
  "",
  "There is no going back.",
  "",
  "[ Press SPACE to begin your descent ]",
];

const CHAPTER_CLEAR = {
  1: [
    "— END OF CHAPTER I —",
    "",
    "Azathor is sealed. For now.",
    "",
    "You climb toward daylight.",
    "The labyrinth does not close behind you.",
    "",
    "Somewhere beneath the stone, six Princes",
    "are calling your name.",
    "",
    "Six more seals. Six more descents.",
    "",
    "[ Press SPACE to continue ]",
  ],
  2: [
    "— END OF CHAPTER II —",
    "",
    "Two seals. Two Princes. Hundreds of dead.",
    "",
    "You have carved a path through the Abyss itself.",
    "Your ammunition is almost spent.",
    "Your hands no longer shake.",
    "",
    "One chapter remains.",
    "The Infernal Court awaits.",
    "",
    "They are afraid of you now.",
    "",
    "[ Press SPACE to descend further ]",
  ],
};

const VICTORY_TEXT = [
  "THE LABYRINTH IS STILL.",
  "",
  "Seven Princes. Seven seals.",
  "",
  "It took you eighty-three days",
  "and more ammunition than the",
  "Royal Armouries could spare.",
  "",
  "The last gate closes.",
  "The darkness retreats.",
  "",
  "Sergeant Vesper.",
  "",
  "Your war is over.",
  "",
  "— LABYRINTH OF AZATHOR —",
  "",
  "[ Press SPACE to return to the menu ]",
];

// ── Chapter helper functions ───────────────────────────────

/** Returns 1/2/3 for a 1-indexed levelNum */
function chapterOf(n) {
  return CAMPAIGN[n - 1] ? CAMPAIGN[n - 1].chapter : 1;
}

/** Returns 1–5 for position within chapter */
function levelInChapterOf(n) {
  return CAMPAIGN[n - 1] ? CAMPAIGN[n - 1].levelInChapter : 1;
}

/** true if n is the last level of its chapter */
function isChapterFinal(n) {
  return n === 5 || n === 10 || n === 15;
}

/** true if n is the very last level of the game */
function isGameFinal(n) {
  return n >= CAMPAIGN.length;
}
