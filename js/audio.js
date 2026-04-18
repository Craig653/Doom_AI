'use strict';

// ============================================================
// AUDIO ENGINE
// ============================================================
let audioCtx = null, masterGain, musicGain, sfxGain, muted = false;
let musicTimer = null, musicStep = 0;

function initAudio() {
  if (audioCtx) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = save.options.masterVol;
    masterGain.connect(audioCtx.destination);
    musicGain = audioCtx.createGain();
    musicGain.gain.value = save.options.musicVol * 0.25;
    musicGain.connect(masterGain);
    sfxGain = audioCtx.createGain();
    sfxGain.gain.value = save.options.sfxVol;
    sfxGain.connect(masterGain);
    startMusic();
  } catch (e) { audioCtx = null; }
}

function applyVolumes() {
  if (!audioCtx) return;
  masterGain.gain.value = muted ? 0 : save.options.masterVol;
  musicGain.gain.value  = save.options.musicVol * 0.25;
  sfxGain.gain.value    = save.options.sfxVol;
}

function tone(freq, dur, { type='sine', gain=0.3, attack=0.005, release=0.05, slide=0, dest } = {}) {
  if (!audioCtx || muted) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g   = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freq * slide), now + dur);
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(gain, now + attack);
  g.gain.setValueAtTime(gain, now + Math.max(attack, dur - release));
  g.gain.linearRampToValueAtTime(0, now + dur);
  osc.connect(g).connect(dest || sfxGain);
  osc.start(now); osc.stop(now + dur + 0.02);
}

function noiseBurst(dur, { gain=0.4, lowpass=2000, hipass=0, dest } = {}) {
  if (!audioCtx || muted) return;
  const now = audioCtx.currentTime;
  const buf = audioCtx.createBuffer(1, Math.max(1, audioCtx.sampleRate * dur), audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  const lp = audioCtx.createBiquadFilter(); lp.type = 'lowpass';  lp.frequency.value = lowpass;
  const hp = audioCtx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = hipass;
  const g  = audioCtx.createGain();
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + dur);
  src.connect(hp).connect(lp).connect(g).connect(dest || sfxGain);
  src.start(now); src.stop(now + dur + 0.02);
}

// ── Sound effects ───────────────────────────────────────────
const SFX = {
  pistol:      () => { noiseBurst(0.08,{gain:0.4,lowpass:4000,hipass:500}); tone(220,0.07,{type:'square',gain:0.2,slide:0.3}); },
  shotgun:     () => { noiseBurst(0.22,{gain:0.6,lowpass:2500,hipass:100}); tone(80,0.18,{type:'sawtooth',gain:0.35,slide:0.2}); },
  plasma:      () => { tone(600,0.12,{type:'square',gain:0.2,slide:2.5}); tone(900,0.08,{type:'sine',gain:0.15,slide:0.4}); },
  rocket:      () => { noiseBurst(0.4,{gain:0.5,lowpass:1200}); tone(80,0.5,{type:'sawtooth',gain:0.3,slide:0.3}); },
  explosion:   () => { noiseBurst(0.6,{gain:0.7,lowpass:800}); tone(50,0.5,{type:'sawtooth',gain:0.4,slide:0.2}); },
  enemyHit:    () => { tone(160,0.08,{type:'square',gain:0.25,slide:0.5}); noiseBurst(0.06,{gain:0.2,lowpass:1200}); },
  enemyDie:    () => { tone(220,0.35,{type:'sawtooth',gain:0.3,slide:0.2}); noiseBurst(0.3,{gain:0.25,lowpass:800}); },
  bossRoar:    () => { tone(70,0.9,{type:'sawtooth',gain:0.4,slide:0.4}); tone(110,0.7,{type:'square',gain:0.25,slide:0.5}); },
  bossDie:     () => { tone(50,1.6,{type:'sawtooth',gain:0.45,slide:0.3}); noiseBurst(1.2,{gain:0.35,lowpass:500}); },
  playerHurt:  () => { tone(180,0.18,{type:'sawtooth',gain:0.3,slide:0.4}); },
  playerDie:   () => { tone(300,1.5,{type:'sawtooth',gain:0.4,slide:0.15}); },
  pickup:      () => { tone(660,0.06,{type:'square',gain:0.25}); setTimeout(()=>tone(990,0.08,{type:'square',gain:0.25}),50); },
  weaponPickup:() => { [440,660,880,1100].forEach((f,i)=>setTimeout(()=>tone(f,0.08,{type:'square',gain:0.25}),i*70)); },
  fireball:    () => { tone(300,0.25,{type:'sawtooth',gain:0.25,slide:0.4}); noiseBurst(0.2,{gain:0.15,lowpass:1500}); },
  levelClear:  () => { [523,659,784,1046].forEach((f,i)=>setTimeout(()=>tone(f,0.18,{type:'square',gain:0.25}),i*120)); },
  chapterClear:() => { [523,659,784,1046,1319,1568].forEach((f,i)=>setTimeout(()=>tone(f,0.22,{type:'triangle',gain:0.3}),i*130)); },
  victory:     () => { [392,523,659,784,1046,1319].forEach((f,i)=>setTimeout(()=>tone(f,0.25,{type:'triangle',gain:0.3}),i*150)); },
  menu:        () => tone(440,0.05,{type:'square',gain:0.15}),
  menuSel:     () => { tone(660,0.08,{type:'square',gain:0.2}); setTimeout(()=>tone(880,0.1,{type:'square',gain:0.2}),40); },
  empty:       () => tone(120,0.05,{type:'square',gain:0.15}),
  doorOpen:    () => { tone(120,0.3,{type:'sawtooth',gain:0.3,slide:2}); noiseBurst(0.2,{gain:0.15,lowpass:600}); },
  // Crisp double-tick for hit confirmation; very short so it stacks well
  hitMarker:   () => { tone(1800,0.025,{type:'square',gain:0.18}); setTimeout(()=>tone(1400,0.020,{type:'square',gain:0.14}),18); },
};

// ── Music patterns ──────────────────────────────────────────
const MUSIC_PATTERNS = {
  calm:   { bass:[55,0,55,0,65,0,55,0,49,0,49,0,58,0,55,0],          lead:[0,0,220,0,0,262,0,220,0,0,196,0,0,220,0,262],       tempo:300 },
  battle: { bass:[55,55,0,55,65,65,0,65,49,49,0,49,58,58,0,58],       lead:[262,0,311,0,349,0,262,0,311,0,349,0,392,0,349,311], tempo:200 },
  boss:   { bass:[41,41,41,0,55,0,41,0,49,49,49,0,65,0,49,0],         lead:[523,392,349,0,466,349,311,0,392,311,262,0,349,311,262,0], tempo:180 },
  // Chapter 2: faster, more intense
  intense:{ bass:[41,41,55,41,49,49,65,49,55,55,41,55,65,65,49,65],   lead:[349,0,392,0,466,0,392,0,523,0,466,0,392,0,523,0],   tempo:160 },
  // Chapter 3: frenetic / ominous
  inferno:{ bass:[41,55,41,49,65,49,55,65,41,55,65,41,49,65,55,49],   lead:[523,0,466,0,392,349,0,392,466,0,523,0,588,466,0,523],tempo:140 },
};
let currentMusic = 'calm';

function startMusic(name = 'calm') {
  if (!audioCtx) return;
  currentMusic = name;
  const p = MUSIC_PATTERNS[name] || MUSIC_PATTERNS.calm;
  if (musicTimer) clearInterval(musicTimer);
  musicStep = 0;
  musicTimer = setInterval(() => {
    if (!musicGain) return;
    const s = musicStep % 16;
    if (p.bass[s]) tone(p.bass[s], p.tempo/1000*0.8, {type:'sawtooth', gain:0.35, dest:musicGain});
    if (p.lead[s]) tone(p.lead[s], p.tempo/1000*0.7, {type:'triangle', gain:0.22, dest:musicGain});
    if (s % 4 === 0) noiseBurst(0.05, {gain:0.3,  lowpass:200,  dest:musicGain});
    if (s % 4 === 2) noiseBurst(0.04, {gain:0.2,  lowpass:6000, hipass:3000, dest:musicGain});
    musicStep++;
  }, p.tempo);
}

function toggleMute() { muted = !muted; applyVolumes(); }
