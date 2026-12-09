// 音效與背景音樂：全部以 Web Audio API 即時合成，不需要外部音檔
'use strict';
const Sound = (() => {
  let ctx = null, master, musicG, sfxG, noiseBuf;
  let muted = false, tempo = 1;
  try { muted = localStorage.getItem('adv5_muted') === '1'; } catch (e) {}
  let track = null, trackName = null, step = 0, nextT = 0, timer = null, pending = null, ducked = false;

  const mtof = n => 440 * Math.pow(2, (n - 69) / 12);

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
    musicG = ctx.createGain(); musicG.gain.value = 0.3; musicG.connect(master);
    // 音樂加一點回音，聽起來更飽滿
    const dl = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain();
    dl.delayTime.value = 0.21; fb.gain.value = 0.3; wet.gain.value = 0.28;
    musicG.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(master);
    sfxG = ctx.createGain(); sfxG.gain.value = 0.55; sfxG.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (pending) { const p = pending; pending = null; music(p); }
  }

  function tone(freq, t, dur, type = 'square', vol = 0.3, dest = sfxG, freqEnd = null) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.03);
  }

  function noise(t, dur, vol = 0.3, dest = sfxG, filter = null, freq = 1000) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = s;
    if (filter) {
      const f = ctx.createBiquadFilter(); f.type = filter; f.frequency.value = freq;
      s.connect(f); node = f;
    }
    node.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
  }

  const arp = (t, notes, gap, dur, type, vol) => notes.forEach((n, i) => tone(mtof(n), t + i * gap, dur, type, vol));

  const SFX = {
    jump: t => tone(300, t, 0.17, 'square', 0.16, sfxG, 720),
    jump2: t => { tone(520, t, 0.16, 'square', 0.13, sfxG, 1250); noise(t, 0.1, 0.08, sfxG, 'highpass', 3000); },
    throw: t => { tone(1200, t, 0.1, 'square', 0.1, sfxG, 400); },
    kill: t => { tone(900, t, 0.18, 'square', 0.14, sfxG, 150); noise(t, 0.12, 0.15, sfxG, 'bandpass', 2000); },
    bump: t => tone(190, t, 0.09, 'square', 0.22, sfxG, 110),
    brick: t => { noise(t, 0.3, 0.35, sfxG, 'lowpass', 1800); tone(320, t, 0.2, 'triangle', 0.3, sfxG, 70); },
    powerup: t => arp(t, [60, 64, 67, 72, 76, 79, 84, 88], 0.045, 0.12, 'square', 0.13),
    sprout: t => arp(t, [55, 62, 67, 74], 0.07, 0.12, 'triangle', 0.25),
    land: t => noise(t, 0.06, 0.08, sfxG, 'lowpass', 500),
    ready: t => tone(660, t, 0.12, 'square', 0.12),
    go: t => { tone(990, t, 0.35, 'square', 0.14); tone(1320, t, 0.35, 'square', 0.08); },
    tick: t => tone(1800, t, 0.03, 'square', 0.06),
    tick2: t => { tone(1320, t, 0.06, 'square', 0.16); tone(1320, t + 0.09, 0.05, 'square', 0.1); },
    hurry: t => { [0, 0.12, 0.24, 0.48, 0.6, 0.72].forEach((d, i) => tone(i < 3 ? 988 : 1175, t + d, 0.1, 'square', 0.18)); },
    coin: t => { tone(988, t, 0.07, 'square', 0.14); tone(1319, t + 0.06, 0.22, 'square', 0.14); },
    stomp: (t, n = 0) => { const f = 500 * Math.pow(1.12, Math.min(n, 10)); tone(f, t, 0.14, 'square', 0.22, sfxG, f * 0.25); noise(t, 0.08, 0.2, sfxG, 'lowpass', 1500); },
    hurt: t => { tone(420, t, 0.32, 'sawtooth', 0.22, sfxG, 70); noise(t, 0.15, 0.15, sfxG, 'lowpass', 900); },
    heart: t => arp(t, [72, 76, 79, 84, 88], 0.06, 0.16, 'triangle', 0.25),
    checkpoint: t => arp(t, [67, 72, 76, 79], 0.08, 0.18, 'square', 0.13),
    shoot: t => { tone(700, t, 0.12, 'square', 0.08, sfxG, 200); noise(t, 0.08, 0.08, sfxG, 'highpass', 2000); },
    fire: t => { noise(t, 0.35, 0.25, sfxG, 'lowpass', 700); tone(200, t, 0.3, 'sawtooth', 0.1, sfxG, 60); },
    thud: t => { tone(140, t, 0.3, 'sine', 0.5, sfxG, 40); noise(t, 0.25, 0.3, sfxG, 'lowpass', 400); },
    bossHit: t => { tone(220, t, 0.25, 'square', 0.25, sfxG, 60); noise(t, 0.2, 0.3, sfxG, 'bandpass', 1200); },
    boom: t => { noise(t, 1.2, 0.5, sfxG, 'lowpass', 600); tone(120, t, 1.0, 'sawtooth', 0.25, sfxG, 30); },
    crack: t => noise(t, 0.18, 0.25, sfxG, 'highpass', 2500),
    shake: t => noise(t, 0.12, 0.12, sfxG, 'bandpass', 600),
    gate: t => { tone(90, t, 0.5, 'square', 0.2, sfxG, 60); noise(t, 0.4, 0.2, sfxG, 'lowpass', 300); },
    clear: t => arp(t, [72, 76, 79, 84, 79, 84, 88], 0.11, 0.22, 'square', 0.16),
    gameover: t => arp(t, [76, 72, 67, 64, 60, 55], 0.2, 0.32, 'triangle', 0.28),
    victory: t => { arp(t, [72, 72, 72, 72, 68, 70, 72, 70, 72], 0.13, 0.25, 'square', 0.15); arp(t, [48, 48, 48, 48, 44, 46, 48, 46, 48], 0.13, 0.25, 'triangle', 0.25); },
    select: t => tone(880, t, 0.08, 'square', 0.1),
    roar: t => { tone(160, t, 1.1, 'sawtooth', 0.3, sfxG, 50); tone(240, t, 1.1, 'square', 0.12, sfxG, 70); noise(t, 1.2, 0.4, sfxG, 'lowpass', 700); },
    poundUp: t => { tone(500, t, 0.12, 'square', 0.12, sfxG, 900); },
    pound: t => { tone(140, t, 0.35, 'sawtooth', 0.3, sfxG, 40); noise(t, 0.3, 0.4, sfxG, 'lowpass', 600); },
    charged: t => { tone(880, t, 0.08, 'square', 0.12); tone(1320, t + 0.08, 0.14, 'square', 0.12); },
    blast: t => { tone(220, t, 0.4, 'sawtooth', 0.22, sfxG, 900); noise(t, 0.35, 0.25, sfxG, 'bandpass', 1600); tone(660, t, 0.3, 'square', 0.08, sfxG, 1800); },
    boing: t => { tone(180, t, 0.25, 'sine', 0.35, sfxG, 720); tone(360, t + 0.03, 0.18, 'square', 0.08, sfxG, 900); },
    clank: t => { tone(110, t, 0.18, 'square', 0.25, sfxG, 60); noise(t, 0.15, 0.3, sfxG, 'bandpass', 900); },
    laser: t => { tone(1400, t, 0.5, 'sawtooth', 0.14, sfxG, 300); noise(t, 0.4, 0.12, sfxG, 'highpass', 3000); },
    missile: t => { noise(t, 0.3, 0.2, sfxG, 'bandpass', 1400); tone(300, t, 0.25, 'square', 0.08, sfxG, 700); },
    dash: t => { noise(t, 0.22, 0.25, sfxG, 'bandpass', 2400); tone(260, t, 0.16, 'sawtooth', 0.1, sfxG, 900); },
    walljump: t => { tone(420, t, 0.12, 'square', 0.14, sfxG, 980); noise(t, 0.06, 0.12, sfxG, 'highpass', 2500); },
    boomer: t => { tone(700, t, 0.12, 'triangle', 0.18, sfxG, 1100); noise(t, 0.12, 0.08, sfxG, 'bandpass', 3000); },
    whoosh: t => noise(t, 0.08, 0.05, sfxG, 'bandpass', 1800),
    fireball: t => { noise(t, 0.18, 0.18, sfxG, 'lowpass', 1200); tone(500, t, 0.12, 'square', 0.08, sfxG, 160); },
    skill: t => { arp(t, [60, 64, 67, 72, 67, 72, 76, 79, 84], 0.06, 0.16, 'square', 0.14); arp(t + 0.54, [84, 88, 91, 96], 0.05, 0.3, 'triangle', 0.2); },
    shield: t => { tone(1500, t, 0.3, 'triangle', 0.2, sfxG, 400); noise(t, 0.25, 0.2, sfxG, 'highpass', 4000); },
    freeze: t => { tone(1200, t, 0.6, 'sine', 0.2, sfxG, 200); arp(t, [96, 91, 88, 84], 0.05, 0.2, 'triangle', 0.12); },
    unfreeze: t => tone(300, t, 0.3, 'sine', 0.2, sfxG, 1200),
    pause: t => { tone(660, t, 0.08, 'square', 0.1); tone(440, t + 0.08, 0.1, 'square', 0.1); },
  };

  function play(name, arg) {
    if (!ctx || muted || !SFX[name]) return;
    SFX[name](ctx.currentTime + 0.005, arg);
  }

  // ---------- 背景音樂（8 分音符步進的小型編曲器） ----------
  // lead/bass：MIDI 音高，0 = 休止；drum：k=大鼓 s=小鼓 h=鈸
  const TRACKS = {
    title: { bpm: 116, lw: 'square', bw: 'triangle',
      lead: [72,0,79,0,76,0,79,84, 83,0,79,0,81,0,0,0, 77,0,81,0,79,0,76,72, 74,0,71,0,72,0,0,0],
      bass: [48,0,55,0,52,0,55,0, 55,0,50,0,53,0,57,0, 53,0,57,0,48,0,52,0, 43,0,47,0,48,0,48,0],
      drum: 'k...h...s...h...k...h...s...h.h.' },
    grass: { bpm: 132, lw: 'square', bw: 'triangle',
      lead: [72,0,76,79,81,79,76,0, 74,76,77,76,74,0,71,0, 72,0,76,79,84,83,81,79, 77,76,74,71,72,0,0,0],
      bass: [48,0,55,0,53,0,57,0, 50,0,55,0,55,0,59,0, 48,0,55,0,53,0,57,0, 50,0,55,0,48,0,48,0],
      drum: 'k.h.s.h.k.h.s.h.k.h.s.h.k.hks.hh' },
    cave: { bpm: 100, lw: 'triangle', bw: 'triangle',
      lead: [69,0,72,0,76,0,74,72, 71,0,0,0,67,0,69,0, 69,0,72,0,76,0,79,77, 76,0,74,0,72,0,71,0],
      bass: [45,0,0,0,45,0,0,0, 43,0,0,0,43,0,0,0, 41,0,0,0,41,0,0,0, 40,0,0,0,40,0,44,0],
      drum: 'k...h...s...h...k...h...s..hh...' },
    desert: { bpm: 120, lw: 'square', bw: 'triangle',
      lead: [74,75,78,0,79,78,75,74, 72,0,74,0,75,0,0,0, 74,75,78,79,81,79,78,75, 78,75,74,72,74,0,0,0],
      bass: [50,0,50,57,50,0,50,57, 48,0,48,55,48,0,51,0, 50,0,50,57,50,0,50,57, 46,0,48,0,50,0,50,0],
      drum: 'k.hsk.h.k.hsk.hhk.hsk.h.k.hsks.h' },
    snow: { bpm: 110, lw: 'sine', bw: 'triangle',
      lead: [77,0,81,0,84,0,81,0, 79,0,76,0,72,0,0,0, 74,0,77,0,81,0,79,77, 76,0,79,0,77,0,0,0],
      bass: [41,0,48,0,45,0,48,0, 43,0,48,0,36,0,43,0, 38,0,45,0,46,0,45,0, 36,0,43,0,41,0,41,0],
      drum: 'k...h.h.s...h...k...h.h.s...h.h.' },
    castle: { bpm: 150, lw: 'sawtooth', bw: 'square',
      lead: [76,0,76,79,76,0,74,0, 72,0,71,0,72,74,71,0, 76,0,76,79,83,0,81,79, 78,79,81,78,76,0,0,0],
      bass: [40,40,52,40,40,40,52,40, 36,36,48,36,38,38,50,38, 40,40,52,40,43,43,55,43, 42,42,54,42,40,40,52,40],
      drum: 'k.hsk.hsk.hsk.hsk.hsk.hsk.hsksss' },
    star: { bpm: 190, lw: 'square', bw: 'square',
      lead: [72,76,79,84,79,76,72,76, 74,77,81,86,81,77,74,77, 72,76,79,84,79,76,72,76, 71,74,79,83,86,83,79,74],
      bass: [48,0,48,0,48,0,48,0, 50,0,50,0,50,0,50,0, 48,0,48,0,48,0,48,0, 43,0,43,0,47,0,47,0],
      drum: 'khskhhskkhskhhskkhskhhskkhskssss' },
    swamp: { bpm: 104, lw: 'triangle', bw: 'triangle',
      lead: [69,0,0,72,71,0,69,0, 64,0,0,0,67,0,65,64, 69,0,0,72,74,0,72,71, 69,0,68,0,69,0,0,0],
      bass: [45,0,45,0,52,0,45,0, 43,0,43,0,50,0,43,0, 41,0,41,0,48,0,41,0, 40,0,40,0,47,0,44,0],
      drum: 'k.....h.s.....h.k..k..h.s...h.h.' },
    factory: { bpm: 144, lw: 'square', bw: 'square',
      lead: [62,0,62,65,0,67,0,62, 0,62,69,0,67,65,0,0, 62,0,62,65,0,67,0,70, 0,69,67,0,65,64,62,0],
      bass: [38,38,0,38,50,0,38,0, 38,38,0,38,48,0,46,0, 38,38,0,38,50,0,38,0, 41,41,0,41,40,0,38,0],
      drum: 'khskkhshkhskkhshkhskkhshkhskksss' },
    sky: { bpm: 126, lw: 'square', bw: 'triangle',
      lead: [76,0,79,0,83,0,81,79, 76,0,74,0,76,0,0,0, 72,0,76,0,79,0,77,76, 74,0,71,0,74,0,79,0],
      bass: [52,0,59,0,52,0,59,0, 48,0,55,0,48,0,55,0, 45,0,52,0,45,0,52,0, 47,0,54,0,47,0,54,0],
      drum: 'k...h.h.s...h.h.k...h.h.s...hhs.' },
    final: { bpm: 172, lw: 'sawtooth', bw: 'square',
      lead: [69,0,72,69,75,0,74,72, 69,0,72,69,67,0,66,0, 69,0,72,69,75,0,77,75, 74,72,70,69,68,0,64,0],
      bass: [45,45,57,45,45,57,45,57, 45,45,57,45,44,56,44,56, 45,45,57,45,45,57,45,57, 46,46,58,46,44,56,44,56],
      drum: 'k.hsk.hsk.hsk.hsk.hsk.hsk.hsksss' },
    boss2: { bpm: 188, lw: 'sawtooth', bw: 'sawtooth',
      lead: [76,0,79,82,81,79,76,0, 76,0,79,82,84,83,82,81, 76,0,79,82,81,79,76,75, 88,87,86,85,84,83,82,81],
      bass: [40,40,52,40,41,41,53,41, 40,40,52,40,43,43,55,43, 40,40,52,40,41,41,53,41, 38,38,50,38,39,39,51,39],
      drum: 'kskskhskkskskhskkskskhskksksssss' },
    boss: { bpm: 168, lw: 'sawtooth', bw: 'square',
      lead: [64,0,67,0,70,0,69,67, 64,0,67,0,70,72,71,70, 64,0,67,0,70,0,69,67, 76,75,74,73,72,71,70,69],
      bass: [40,52,40,52,40,52,40,52, 41,53,41,53,41,53,41,53, 40,52,40,52,40,52,40,52, 38,50,38,50,39,51,39,51],
      drum: 'kshskshskshskshskshskshskshsksss' },
  };

  function playStep(i, t, spb) {
    const tr = track;
    const n = tr.lead[i % tr.lead.length];
    if (n) tone(mtof(n), t, spb * 0.9, tr.lw, tr.lw === 'sawtooth' ? 0.09 : tr.lw === 'square' ? 0.11 : 0.2, musicG);
    const b = tr.bass[i % tr.bass.length];
    if (b) {
      tone(mtof(b), t, spb * 0.95, tr.bw, tr.bw === 'square' ? 0.1 : 0.28, musicG);
      if (i % 2 === 0) { tone(mtof(b + 12), t, spb * 1.8, 'triangle', 0.06, musicG); tone(mtof(b + 19), t, spb * 1.8, 'triangle', 0.04, musicG); }
    }
    const d = tr.drum[i % tr.drum.length];
    if (d === 'k') tone(150, t, 0.16, 'sine', 0.55, musicG, 40);
    else if (d === 's') noise(t, 0.12, 0.22, musicG, 'bandpass', 1800);
    else if (d === 'h') noise(t, 0.04, 0.12, musicG, 'highpass', 7000);
  }

  function sched() {
    if (!track || !ctx) return;
    const spb = 60 / (track.bpm * tempo) / 2;
    if (nextT < ctx.currentTime - 0.3) nextT = ctx.currentTime + 0.05;
    while (nextT < ctx.currentTime + 0.15) {
      playStep(step, nextT, spb);
      nextT += spb; step++;
    }
  }

  function music(name) {
    if (!ctx) { pending = name; return; }
    if (trackName === name) return;
    trackName = name; track = TRACKS[name] || null; step = 0;
    nextT = ctx.currentTime + 0.08;
    if (!timer) timer = setInterval(sched, 25);
  }
  function stopMusic() { track = null; trackName = null; pending = null; }
  function duck(on) {
    ducked = on;
    if (ctx) musicG.gain.setTargetAtTime(on ? 0.07 : 0.3, ctx.currentTime, 0.05);
  }
  function setMuted(m) {
    muted = m;
    try { localStorage.setItem('adv5_muted', m ? '1' : '0'); } catch (e) {}
    if (ctx) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.03);
  }

  return { init, play, music, stopMusic, duck, setMuted, isMuted: () => muted, setTempo: v => { tempo = v; }, current: () => trackName };
})();
