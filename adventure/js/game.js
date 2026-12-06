// 勇者小米的五界冒險 — 主程式
'use strict';
(() => {
const T = TILE, VW = 960, VH = 540, H = MAP_H;
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const wrap = document.getElementById('wrap');
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a, b) => a + Math.random() * (b - a);
const srand = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const mod = (a, m) => ((a % m) + m) % m;
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// ═══════════════ 版面縮放 ═══════════════
let K = 1;
function resize() {
  const s = Math.min(window.innerWidth / VW, window.innerHeight / VH);
  const cw = Math.floor(VW * s), ch = Math.floor(VH * s);
  wrap.style.width = cw + 'px'; wrap.style.height = ch + 'px';
  wrap.style.fontSize = clamp(17 * s, 10, 22) + 'px';
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  K = cv.width / VW;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
resize();

// ═══════════════ 存檔 ═══════════════
let save = { unlocked: 1, best: 0, cleared: false };
try { Object.assign(save, JSON.parse(localStorage.getItem('adv5_save') || '{}')); } catch (e) {}
const writeSave = () => { try { localStorage.setItem('adv5_save', JSON.stringify(save)); } catch (e) {} };

// ═══════════════ 輸入 ═══════════════
const kb = { l: false, r: false, j: false }, tc = { l: false, r: false, j: false };
let jumpEdge = false;
const KEYMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'j', KeyW: 'j', Space: 'j', KeyZ: 'j', KeyK: 'j' };
window.addEventListener('keydown', e => {
  const k = KEYMAP[e.code];
  if (k) {
    e.preventDefault();
    if (k === 'j' && !kb.j) jumpEdge = true;
    kb[k] = true;
    Sound.init();
    return;
  }
  if (e.repeat) return;
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  else if (e.code === 'KeyR') { if (state === 'playing' || state === 'paused') restartLevel(); }
  else if (e.code === 'KeyM') toggleMute();
  else if (e.code === 'Enter') {
    if (state === 'title') startGame(0);
    else if (state === 'clear') $('btnNext').click();
    else if (state === 'gameover') restartLevel();
    else if (state === 'paused') togglePause();
  }
});
window.addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) kb[k] = false; });
window.addEventListener('blur', () => { kb.l = kb.r = kb.j = false; if (state === 'playing') togglePause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') togglePause(); });

// 觸控：方向盤（左半=左、右半=右，可滑動切換）＋ 跳躍鍵，支援多點觸控
const dpad = $('dpad'), jumpBtn = $('jumpBtn');
const pointers = new Map();
function touchSync() {
  let l = false, r = false, j = false;
  for (const p of pointers.values()) {
    if (p.zone === 'dpad') { if (p.side < 0) l = true; else r = true; }
    else j = true;
  }
  if (j && !tc.j) jumpEdge = true;
  tc.l = l; tc.r = r; tc.j = j;
  dpad.classList.toggle('l', l); dpad.classList.toggle('r', r); jumpBtn.classList.toggle('on', j);
}
const sideOf = e => { const b = dpad.getBoundingClientRect(); return e.clientX < b.left + b.width / 2 ? -1 : 1; };
function bindPad(el, zone) {
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); Sound.init();
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
    pointers.set(e.pointerId, { zone, side: zone === 'dpad' ? sideOf(e) : 0 });
    touchSync();
  });
  el.addEventListener('pointermove', e => {
    const p = pointers.get(e.pointerId);
    if (p && zone === 'dpad') { p.side = sideOf(e); touchSync(); }
  });
  const end = e => { if (pointers.delete(e.pointerId)) touchSync(); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
  el.addEventListener('contextmenu', e => e.preventDefault());
}
bindPad(dpad, 'dpad'); bindPad(jumpBtn, 'jump');
if (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) document.body.classList.add('touch');
window.addEventListener('touchstart', () => document.body.classList.add('touch'), { passive: true });
const input = () => ({ l: kb.l || tc.l, r: kb.r || tc.r, j: kb.j || tc.j });

// ═══════════════ 遊戲狀態 ═══════════════
let state = 'title';            // title | playing | paused | clear | gameover | victory
let W = null;                    // 目前關卡世界
let levelIdx = 0;
let totalCoins = 0, levelStartCoins = 0, totalTime = 0, coinHealCounter = 0;
const MAX_HP = 5;

const THEMES = {
  grass:  { top: '#62c94a', top2: '#3e9e2e', body: '#9a6233', body2: '#7a4a22', brick: '#d1773a', brick2: '#8f4518', plank: '#c08a4a', spike: '#d9dde6' },
  cave:   { top: '#8a76b8', top2: '#5e4c8a', body: '#463a62', body2: '#33294a', brick: '#6d5aa0', brick2: '#3d3060', plank: '#8b6b4a', spike: '#c9c3e6' },
  desert: { top: '#f6d58a', top2: '#ddb15c', body: '#d99a4e', body2: '#b87a34', brick: '#e3b66a', brick2: '#a8742e', plank: '#b07a40', spike: '#5b8a3a' },
  snow:   { top: '#ffffff', top2: '#cfe6f7', body: '#7fa9d1', body2: '#5f88b3', brick: '#b8e2ff', brick2: '#6fa8d6', plank: '#9fc0d8', spike: '#e6f6ff' },
  castle: { top: '#8a7070', top2: '#5e4848', body: '#4e3a3a', body2: '#3a2a2a', brick: '#6e4a44', brick2: '#3a2422', plank: '#7a5232', spike: '#b0a8a8' },
};

const isSolid = c => c === '#' || c === '=' || c === 'K' || c === 'G' || c === 'B' || c === '%';

// ═══════════════ 關卡載入 ═══════════════
function loadLevel(i) {
  const lv = buildLevel(LEVELS[i]);
  levelIdx = i;
  W = {
    def: lv.def, theme: THEMES[lv.def.theme], grid: lv.grid, w: lv.W, arena: lv.arena,
    ents: [], projs: [], parts: [], texts: [],
    time: 0, frame: 0, camX: 0, camY: 0, shake: 0,
    boss: null, bossActive: false, bossDone: !lv.arena, banner: null,
    respawn: { x: 2 * T, y: 13 * T - 30 }, levelCoins: 0, clearing: 0,
  };
  for (const s of lv.ents) {
    const e = makeEnt(s);
    if (!e) continue;
    W.ents.push(e);
    if (e.type === 'boss') W.boss = e;
  }
  player = makePlayer(W.respawn.x, W.respawn.y);
  W.camX = 0;
  banner(`第 ${i + 1} 關・${lv.def.name}`, lv.def.ice ? '小心！冰面很滑' : `擊敗魔王「${lv.def.boss}」`);
  levelStartCoins = totalCoins;
  Sound.music(lv.def.music);
}

function banner(title, sub, dur = 150) { W.banner = { title, sub, t: 0, dur }; }

function makeEnt(s) {
  const x = s.tx * T, y = s.ty * T, bot = (s.ty + 1) * T;
  switch (s.type) {
    case 'slime': return { type: 'slime', x: x + 4, y: bot - 20, w: 24, h: 20, vx: -1, vy: 0, stomp: true, phys: true, anim: Math.random() * 6 };
    case 'spiky': return { type: 'spiky', x: x + 3, y: bot - 22, w: 26, h: 22, vx: -0.8, vy: 0, stomp: false, phys: true, anim: 0 };
    case 'frog':  return { type: 'frog', x: x + 4, y: bot - 22, w: 24, h: 22, vx: 0, vy: 0, stomp: true, phys: true, timer: 40 + Math.random() * 60, face: -1 };
    case 'bat':   return { type: 'bat', x, y, w: 28, h: 18, bx: x, by: y, t: Math.random() * 6, stomp: true };
    case 'cannon': W.grid[s.ty][s.tx] = 'K'; return { type: 'cannon', x, y, w: T, h: T, timer: 60 + Math.random() * 60, face: -1, noHit: true };
    case 'podoboo': return { type: 'podoboo', x: x + 6, y: y + 8, w: 20, h: 22, baseY: y + 8, vy: 0, hidden: true, timer: 30 + Math.random() * 90, stomp: false, noStompHurt: true };
    case 'firebar': W.grid[s.ty][s.tx] = '%'; return { type: 'firebar', cx: x + 16, cy: y + 16, n: s.n || 4, sp: s.speed || 0.03, a: Math.random() * 6, x, y, w: T, h: T, noHit: true };
    case 'move': return { type: 'move', plat: true, x, y, ox: x, oy: y, w: s.w * T, h: 14, dx: (s.dx || 0) * T, dy: (s.dy || 0) * T, sp: s.speed || 0.02, t: 0, mx: 0, my: 0, noHit: true };
    case 'fall': return { type: 'fall', plat: true, x, y, ox: x, oy: y, w: s.w * T, h: 14, st: 'idle', timer: 0, vy: 0, mx: 0, my: 0, noHit: true };
    case 'icicle': return { type: 'icicle', x: x + 8, y, w: 16, h: 26, st: 'hang', timer: 0, vy: 0, stomp: false };
    case 'flag': return { type: 'flag', x: x + 10, y: bot - 64, w: 14, h: 64, raised: false, noHit: true, wave: 0 };
    case 'heart': return { type: 'heart', x: x + 6, y: y + 6, w: 20, h: 20, by: y + 6, noHit: true };
    case 'goal': return { type: 'goal', x: x + 8, y: bot - 128, w: 20, h: 128, noHit: true };
    case 'boss': return makeBoss(s.kind, x, bot);
  }
  return null;
}

const BOSS_DEF = {
  slime:  { name: '史萊姆王', w: 76, h: 58, hp: 4 },
  bat:    { name: '暗影蝙蝠王', w: 76, h: 46, hp: 5, fly: true },
  golem:  { name: '沙岩巨像', w: 64, h: 78, hp: 6 },
  wizard: { name: '冰霜巫師', w: 42, h: 64, hp: 6 },
  dragon: { name: '熔岩炎龍', w: 104, h: 74, hp: 9 },
};
function makeBoss(kind, x, bottom) {
  const d = BOSS_DEF[kind];
  return { type: 'boss', kind, name: d.name, fly: !!d.fly, w: d.w, h: d.h, hp: d.hp, maxHp: d.hp,
    x: x - d.w / 2, y: bottom - d.h, vx: 0, vy: 0, st: 'sleep', t: 0, inv: 0, face: -1, alpha: 1,
    onGround: false, cycle: 0, shots: 0, stomp: true, dead: false, deadT: 0 };
}

// ═══════════════ 玩家 ═══════════════
let player = null;
function makePlayer(x, y) {
  return { x, y, w: 22, h: 30, vx: 0, vy: 0, face: 1, onGround: false, coyote: 0, jumpBuf: 0, jumping: false,
    hp: MAX_HP, inv: 0, riding: null, anim: 0, dead: false, deadT: 0, squash: 0 };
}

// ═══════════════ 地形碰撞 ═══════════════
function tile(tx, ty) {
  if (tx < 0 || tx >= W.w) return '#';
  if (ty < 0 || ty >= H) return ' ';
  return W.grid[ty][tx];
}
function moveX(b) {
  b.x += b.vx;
  const t0 = Math.floor(b.y / T), t1 = Math.floor((b.y + b.h - 0.01) / T);
  let hit = false;
  if (b.vx > 0) {
    const tx = Math.floor((b.x + b.w - 0.01) / T);
    for (let ty = t0; ty <= t1; ty++) if (isSolid(tile(tx, ty))) { b.x = tx * T - b.w; hit = true; break; }
  } else if (b.vx < 0) {
    const tx = Math.floor(b.x / T);
    for (let ty = t0; ty <= t1; ty++) if (isSolid(tile(tx, ty))) { b.x = (tx + 1) * T; hit = true; break; }
  }
  if (hit) b.vx = 0;
  return hit;
}
function moveY(b) {
  const prevBottom = b.y + b.h;
  b.y += b.vy;
  b.onGround = false;
  let hitHead = false;
  const l = Math.floor(b.x / T), r = Math.floor((b.x + b.w - 0.01) / T);
  if (b.vy > 0) {
    const ty = Math.floor((b.y + b.h - 0.01) / T);
    for (let tx = l; tx <= r; tx++) {
      const c = tile(tx, ty);
      if (isSolid(c) || (c === '-' && prevBottom <= ty * T + 0.5)) { b.y = ty * T - b.h; b.vy = 0; b.onGround = true; break; }
    }
  } else if (b.vy < 0) {
    const ty = Math.floor(b.y / T);
    for (let tx = l; tx <= r; tx++) if (isSolid(tile(tx, ty))) { b.y = (ty + 1) * T; b.vy = 0; hitHead = true; break; }
  }
  return hitHead;
}
const groundAt = (px, py) => { const c = tile(Math.floor(px / T), Math.floor(py / T)); return isSolid(c) || c === '-'; };

// ═══════════════ 特效 ═══════════════
function burst(x, y, color, n = 10, sp = 3, g = 0.15, size = 4) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = Math.random() * sp;
    W.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, g, life: 30 + Math.random() * 25, max: 55, color, size: size * (0.5 + Math.random() * 0.7) });
  }
}
function floatText(x, y, text, color = '#ffe066') { W.texts.push({ x, y, text, color, life: 50 }); }

// ═══════════════ 傷害與死亡 ═══════════════
function hurt(src, amount = 1) {
  const p = player;
  if (p.inv > 0 || p.dead || W.clearing) return;
  p.hp -= amount;
  p.inv = 100;
  const dir = src ? Math.sign((p.x + p.w / 2) - (src.x + (src.w || 0) / 2)) || -p.face : -p.face;
  p.vx = dir * 4.5; p.vy = -6.5;
  W.shake = 8;
  Sound.play('hurt');
  burst(p.x + p.w / 2, p.y + p.h / 2, '#ff5a5a', 12, 3);
  if (p.hp <= 0) killPlayer();
}
function fallDamage() {
  const p = player;
  if (p.dead) return;
  p.hp -= 1;
  Sound.play('hurt');
  if (p.hp <= 0) { p.hp = 0; killPlayer(true); return; }
  // 回到檢查點
  if (W.bossActive && W.arena) { p.x = (W.arena.x0 + 2) * T; p.y = 13 * T - p.h; }
  else { p.x = W.respawn.x; p.y = W.respawn.y; }
  p.vx = 0; p.vy = 0; p.inv = 100; p.riding = null;
  W.shake = 6;
}
function killPlayer(fell) {
  const p = player;
  p.dead = true; p.deadT = 0; p.vx = 0; p.vy = fell ? -14 : -10;
  if (fell) p.y = Math.min(p.y, W.camY + VH - 10);
  Sound.stopMusic();
  Sound.play('gameover');
}

// ═══════════════ 主更新 ═══════════════
function update() {
  W.frame++;
  const p = player;

  if (p.dead) {
    p.deadT++;
    if (p.deadT > 25) { p.vy += 0.5; p.y += p.vy; }
    updateParticles();
    if (p.deadT > 120) gameOver();
    return;
  }

  if (!W.clearing) W.time++;
  if (W.banner) { W.banner.t++; if (W.banner.t > W.banner.dur) W.banner = null; }

  // 平台先移動
  for (const e of W.ents) if (e.plat) updatePlatform(e);

  // 帶著玩家一起移動
  if (p.riding) {
    const r = p.riding;
    const savedVx = p.vx; p.vx = r.mx; moveX(p); p.vx = savedVx;   // 跟著平台水平移動（會被牆擋住）
    p.y = r.y - p.h;
  }

  updatePlayer();
  for (const e of W.ents) if (!e.dead && !e.plat) updateEnt(e);
  updateProjectiles();
  updateParticles();
  W.ents = W.ents.filter(e => !e.dead || e.type === 'boss');

  // 魔王房
  if (W.arena && !W.bossActive && !W.bossDone && p.x > (W.arena.x0 + 1.5) * T) startBoss();

  // 鏡頭
  let tx;
  if (W.bossActive) tx = ((W.arena.x0 + W.arena.x1 + 1) / 2) * T - VW / 2;
  else tx = p.x + p.w / 2 - VW / 2 + p.face * 60;
  tx = clamp(tx, 0, W.w * T - VW);
  W.camX += (tx - W.camX) * (W.bossActive ? 0.06 : 0.12);
  W.camX = clamp(W.camX, 0, W.w * T - VW);
  W.camY = clamp(p.y - VH * 0.55, 0, H * T - VH);
  if (W.shake > 0) W.shake *= 0.88, W.shake < 0.3 && (W.shake = 0);

  // 過關動畫
  if (W.clearing) {
    W.clearing++;
    if (W.clearing > 110) levelClear();
  }
}

function updatePlayer() {
  const p = player, inp = input(), ice = W.def.ice;
  if (jumpEdge) p.jumpBuf = 8;
  jumpEdge = false;
  if (p.jumpBuf > 0) p.jumpBuf--;
  if (p.inv > 0) p.inv--;
  if (p.squash > 0) p.squash--;

  if (W.clearing) {             // 過關時自動往右走
    p.vx = 2; p.face = 1;
  } else {
    const dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    const onIce = ice && p.onGround;
    const acc = p.onGround ? (onIce ? 0.14 : 0.7) : 0.45;
    const max = 4.3;
    if (dir) {
      p.vx += dir * acc;
      p.vx = clamp(p.vx, -max, max);
      p.face = dir;
    } else {
      p.vx *= p.onGround ? (onIce ? 0.975 : 0.72) : 0.93;
      if (Math.abs(p.vx) < 0.05) p.vx = 0;
    }
    // 跳躍（含土狼時間與預輸入）
    if (p.jumpBuf > 0 && (p.onGround || p.coyote > 0)) {
      p.vy = -11; p.jumping = true; p.onGround = false; p.coyote = 0; p.jumpBuf = 0; p.riding = null;
      Sound.play('jump');
      burst(p.x + p.w / 2, p.y + p.h, '#ffffffaa', 5, 1.5, 0.05, 3);
    }
  }
  // 可變跳躍高度：放開跳躍鍵重力變大
  let g = 0.6;
  if (p.vy < 0) g = (inp.j && p.jumping) ? 0.5 : 1.1;
  p.vy = Math.min(p.vy + g, 11.5);
  if (p.vy >= 0) p.jumping = false;

  moveX(p);
  const prevBottom = p.y + p.h;
  moveY(p);

  // 平台著地
  p.riding = null;
  if (p.vy >= 0) {
    for (const e of W.ents) {
      if (!e.plat || e.gone) continue;
      if (p.x + p.w > e.x + 2 && p.x < e.x + e.w - 2 && prevBottom <= e.y + 6 && p.y + p.h >= e.y) {
        p.y = e.y - p.h; p.vy = 0; p.onGround = true; p.riding = e;
        if (e.type === 'fall' && e.st === 'idle') { e.st = 'shake'; e.timer = 32; Sound.play('shake'); }
        break;
      }
    }
  }
  if (p.onGround) p.coyote = 6; else if (p.coyote > 0) p.coyote--;
  p.anim += Math.abs(p.vx) * 0.12;

  // 地形陷阱與道具
  const l = Math.floor(p.x / T), r = Math.floor((p.x + p.w - 0.01) / T);
  const t0 = Math.floor(p.y / T), t1 = Math.floor((p.y + p.h - 0.01) / T);
  for (let ty = t0; ty <= t1; ty++) for (let tx = l; tx <= r; tx++) {
    const c = tile(tx, ty);
    if (c === 'C') {
      W.grid[ty][tx] = ' ';
      addCoins(1, tx * T + 16, ty * T + 16);
    } else if (c === '^') {
      if (overlap(p, { x: tx * T + 4, y: ty * T + 14, w: 24, h: 18 })) { hurt({ x: p.x + p.w / 2 + p.face, w: 0 }); if (!p.dead) p.vy = -8; }
    } else if (c === 'v') {
      if (overlap(p, { x: tx * T + 4, y: ty * T, w: 24, h: 18 })) { hurt({ x: p.x + p.w / 2 + p.face, w: 0 }); if (!p.dead) p.vy = 2; }
    } else if (c === 'L') {
      if (p.y + p.h > ty * T + 10) {
        burst(p.x + p.w / 2, ty * T + 10, '#ff8a2a', 16, 4);
        Sound.play('fire');
        fallDamage();
        return;
      }
    }
  }
  if (p.y > H * T + 20) fallDamage();
}

function addCoins(n, x, y) {
  totalCoins += n; W.levelCoins += n; coinHealCounter += n;
  Sound.play('coin');
  burst(x, y, '#ffd84a', 6, 2, 0.1, 3);
  if (coinHealCounter >= 50) {
    coinHealCounter -= 50;
    if (player.hp < MAX_HP) { player.hp++; floatText(player.x, player.y - 10, '+1 ❤', '#ff7a9a'); Sound.play('heart'); }
  }
}

function updatePlatform(e) {
  const px = e.x, py = e.y;
  if (e.type === 'move') {
    e.t += e.sp;
    const k = 0.5 - 0.5 * Math.cos(e.t);
    e.x = e.ox + e.dx * k; e.y = e.oy + e.dy * k;
  } else if (e.type === 'fall') {
    if (e.st === 'shake') { if (--e.timer <= 0) { e.st = 'drop'; e.vy = 0; } }
    else if (e.st === 'drop') { e.vy = Math.min(e.vy + 0.35, 9); e.y += e.vy; if (e.y > H * T + 40) { e.st = 'gone'; e.gone = true; e.timer = 180; } }
    else if (e.st === 'gone') { if (--e.timer <= 0) { e.st = 'idle'; e.gone = false; e.x = e.ox; e.y = e.oy; e.vy = 0; } }
  }
  e.mx = e.x - px; e.my = e.y - py;
}

function onScreen(e, m = 80) { return e.x + e.w > W.camX - m && e.x < W.camX + VW + m; }

function updateEnt(e) {
  const p = player;
  if (e.type !== 'boss') {
    if (!e.active) { if (onScreen(e, 40)) e.active = true; else return; }
    if (!onScreen(e, 700)) return;
  }
  switch (e.type) {
    case 'slime': case 'spiky': {
      e.vy = Math.min(e.vy + 0.5, 10);
      const d = e.vx || (e.type === 'slime' ? -1 : -0.8);
      if (moveX(e)) e.vx = -d;
      moveY(e);
      if (e.onGround) {
        const ax = e.vx > 0 ? e.x + e.w + 2 : e.x - 2;
        if (!groundAt(ax, e.y + e.h + 4)) e.vx = -e.vx;
      }
      if (e.vx === 0) e.vx = e.type === 'slime' ? -1 : -0.8;
      e.anim = (e.anim || 0) + 0.15;
      break;
    }
    case 'frog': {
      e.vy = Math.min(e.vy + 0.5, 10);
      if (e.onGround) {
        e.vx *= 0.6;
        e.face = Math.sign(p.x - e.x) || -1;
        if (--e.timer <= 0) { e.vy = -9; e.vx = e.face * 2.6; e.timer = 80 + Math.random() * 40; }
      }
      moveX(e); moveY(e);
      break;
    }
    case 'bat': {
      e.t += 0.03;
      e.x = e.bx + Math.sin(e.t) * 70;
      e.y = e.by + Math.sin(e.t * 2.3) * 22;
      e.face = Math.cos(e.t) > 0 ? 1 : -1;
      break;
    }
    case 'cannon': {
      e.face = p.x < e.x ? -1 : 1;
      if (--e.timer <= 0) {
        e.timer = 120;
        if (Math.abs(p.x - e.x) < 15 * T && Math.abs(p.y - e.y) < 6 * T && onScreen(e, 0)) {
          W.projs.push({ x: e.x + 16 + e.face * 20, y: e.y + 12, vx: e.face * 3.3, vy: 0, g: 0, r: 7, kind: 'bullet', life: 300 });
          Sound.play('shoot');
          burst(e.x + 16 + e.face * 20, e.y + 12, '#ccc', 5, 1.5, 0, 3);
        }
      }
      break;
    }
    case 'podoboo': {
      if (e.hidden) {
        if (--e.timer <= 0) { e.hidden = false; e.vy = -13.2; burst(e.x + 10, e.baseY, '#ffa53a', 8, 2.5); }
      } else {
        e.vy += 0.4; e.y += e.vy;
        if (e.vy > 0 && e.y >= e.baseY) { e.y = e.baseY; e.hidden = true; e.timer = 90 + Math.random() * 70; }
      }
      break;
    }
    case 'firebar': {
      e.a += e.sp;
      if (p.inv <= 0) {
        const pc = { x: p.x + p.w / 2, y: p.y + p.h / 2 };
        for (let i = 1; i <= e.n; i++) {
          const bx = e.cx + Math.cos(e.a) * i * 15, by = e.cy + Math.sin(e.a) * i * 15;
          if (Math.abs(bx - pc.x) < p.w / 2 + 6 && Math.abs(by - pc.y) < p.h / 2 + 6) { hurt({ x: bx, w: 0 }); break; }
        }
      }
      break;
    }
    case 'icicle': {
      if (e.st === 'hang') {
        if (Math.abs(p.x + p.w / 2 - (e.x + 8)) < 48 && p.y > e.y) { e.st = 'shake'; e.timer = 24; Sound.play('crack'); }
      } else if (e.st === 'shake') {
        if (--e.timer <= 0) e.st = 'drop';
      } else {
        e.vy = Math.min(e.vy + 0.5, 12); e.y += e.vy;
        const c = tile(Math.floor((e.x + 8) / T), Math.floor((e.y + e.h) / T));
        if (isSolid(c) || e.y > H * T) { e.dead = true; burst(e.x + 8, e.y + e.h, '#dff4ff', 12, 3); Sound.play('crack'); }
      }
      break;
    }
    case 'heart': {
      e.y = e.by + Math.sin(W.frame * 0.08) * 3;
      if (overlap(p, e)) {
        e.dead = true;
        if (p.hp < MAX_HP) p.hp++;
        Sound.play('heart'); floatText(e.x, e.y, '+1 ❤', '#ff7a9a');
        burst(e.x + 10, e.y + 10, '#ff7a9a', 12, 2.5);
      }
      break;
    }
    case 'flag': {
      e.wave += 0.15;
      if (!e.raised && overlap(p, e)) {
        e.raised = true;
        W.respawn = { x: e.x - 4, y: e.y + e.h - p.h };
        Sound.play('checkpoint');
        floatText(e.x - 20, e.y - 10, '存檔點！', '#7dffb0');
        burst(e.x + 7, e.y, '#7dffb0', 14, 3);
      }
      break;
    }
    case 'goal': {
      if (W.bossDone && !W.clearing && overlap(p, e)) {
        W.clearing = 1;
        Sound.stopMusic(); Sound.play('clear');
        for (let i = 0; i < 4; i++) burst(e.x + 10, e.y + i * 30, ['#ffe066', '#7dffb0', '#7ac8ff', '#ff9ec0'][i], 16, 4);
      }
      break;
    }
    case 'boss': updateBoss(e); break;
  }

  // 與玩家的碰撞
  if (e.noHit || e.dead || p.dead || W.clearing) return;
  if (e.type === 'podoboo' && e.hidden) return;
  if (e.type === 'boss' && (e.st === 'sleep' || e.st === 'dying' || e.ghost)) return;
  const hb = e.type === 'boss' ? { x: e.x + 6, y: e.y + 4, w: e.w - 12, h: e.h - 4 } : e;
  if (!overlap(p, hb)) return;
  const stompable = e.stomp && p.vy > 0 && (p.y + p.h - p.vy) <= hb.y + Math.max(10, hb.h * 0.45);
  if (stompable) {
    p.vy = input().j ? -11 : -7.5; p.jumping = input().j; p.y = hb.y - p.h;
    if (e.type === 'boss') {
      if (e.inv <= 0) hitBoss(e);
    } else {
      e.dead = true;
      Sound.play('stomp');
      burst(e.x + e.w / 2, e.y + e.h / 2, e.type === 'bat' ? '#9b7bff' : e.type === 'frog' ? '#7ad35a' : '#5ad8ff', 12, 3);
      floatText(e.x, e.y - 8, '踩扁！', '#fff');
      W.shake = 3;
    }
  } else {
    hurt(e);
  }
}

// ═══════════════ 魔王 ═══════════════
function startBoss() {
  W.bossActive = true;
  const x0 = W.arena.x0;
  for (let y = 0; y < 13; y++) if (W.grid[y][x0] === ' ' || W.grid[y][x0] === 'C') W.grid[y][x0] = 'G';
  Sound.play('gate');
  Sound.music('boss');
  const b = W.boss;
  b.st = 'intro'; b.t = 0;
  banner(`⚠ ${b.name} ⚠`, '踩它的頭來攻擊！', 120);
  W.shake = 10;
}
function hitBoss(b) {
  b.hp--; b.inv = 70;
  W.shake = 12;
  Sound.play('bossHit');
  burst(b.x + b.w / 2, b.y + 10, '#ffffff', 16, 4);
  floatText(b.x + b.w / 2 - 10, b.y - 10, b.hp > 0 ? `剩 ${b.hp}` : '擊破！', '#ff9a5a');
  if (b.hp <= 0) {
    b.st = 'dying'; b.t = 0; b.vx = 0;
    W.projs.length = 0;
    Sound.play('boom');
  }
  // 被打後立刻轉換行動，避免連續夾擊玩家
  else if (b.kind === 'golem' && b.st !== 'stun') { b.st = 'walk'; b.t = 0; }
  else if (b.kind === 'bat' && b.st === 'rest') { b.t = 1000; }
}
function bossDefeated(b) {
  b.dead = true;
  W.bossActive = false; W.bossDone = true;
  for (let y = 0; y < H; y++) for (let x = 0; x < W.w; x++) {
    const c = W.grid[y][x];
    if (c === 'B' || c === 'G') { W.grid[y][x] = ' '; if (y % 3 === 0) burst(x * T + 16, y * T + 16, '#c9a6ff', 6, 2); }
  }
  for (let i = 0; i < 10; i++) addCoins(1, b.x + b.w / 2 + rnd(-30, 30), b.y + rnd(0, b.h));
  floatText(b.x + b.w / 2 - 20, b.y - 30, '+10 金幣', '#ffe066');
  banner('魔王被打倒了！', '前往右邊的終點旗 ▶', 140);
  Sound.music(W.def.music);
}

function shootAt(x, y, speed, kind, spread = 0, r = 8) {
  const p = player;
  const a = Math.atan2(p.y + p.h / 2 - y, p.x + p.w / 2 - x) + spread;
  W.projs.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, g: 0, r, kind, life: 400 });
}

function updateBoss(b) {
  const p = player;
  const px = p.x + p.w / 2, bx = b.x + b.w / 2;
  const groundY = 13 * T;
  const left = (W.arena.x0 + 1) * T, right = W.arena.x1 * T;
  const rage = b.hp <= Math.ceil(b.maxHp / 2);
  if (b.inv > 0) b.inv--;
  b.t++;

  if (b.st === 'sleep') { if (!b.fly) { b.vy = Math.min(b.vy + 0.5, 10); moveY(b); } return; }
  if (b.st === 'dying') {
    b.vx = 0;
    if (b.t % 6 === 0) { burst(b.x + rnd(0, b.w), b.y + rnd(0, b.h), ['#fff', '#ffb347', '#ff5a5a'][b.t % 3], 10, 4); W.shake = 6; }
    if (b.t > 90) { burst(bx, b.y + b.h / 2, '#ffe066', 40, 6); bossDefeated(b); }
    return;
  }
  if (b.st === 'intro') {
    if (!b.fly) { b.vy = Math.min(b.vy + 0.5, 10); moveY(b); }
    b.face = Math.sign(px - bx) || -1;
    if (b.t > 80) { b.st = ({ slime: 'idle', bat: 'hover', golem: 'walk', wizard: 'cast', dragon: 'walk' })[b.kind]; b.t = 0; }
    return;
  }

  switch (b.kind) {
    // ── 史萊姆王：跳躍壓制，半血後召喚小史萊姆
    case 'slime': {
      b.vy = Math.min(b.vy + 0.5, 12);
      if (b.st === 'idle') {
        b.vx *= 0.8; b.face = Math.sign(px - bx) || b.face;
        if (b.t > (rage ? 32 : 55) && b.onGround) {
          b.st = 'jump'; b.t = 0;
          b.vy = rage ? -13 : -11.5;
          b.vx = clamp((px - bx) / 48, -4.5, 4.5);
        }
      } else if (b.st === 'jump' && b.onGround && b.t > 5) {
        b.st = 'idle'; b.t = 0; b.vx = 0;
        W.shake = 10; Sound.play('thud');
        burst(bx, b.y + b.h, '#7ad35a', 14, 3);
        if (rage && W.ents.filter(e => e.type === 'slime' && !e.dead).length < 2) {
          const m = makeEnt({ type: 'slime', tx: 0, ty: 12 });
          m.x = bx - 12; m.y = b.y + b.h - m.h; m.vx = px < bx ? -1.2 : 1.2; m.active = true;
          W.ents.push(m);
        }
      }
      if (moveX(b)) b.vx = -b.vx * 0.5;
      moveY(b);
      break;
    }
    // ── 蝙蝠王：空中盤旋射擊，俯衝後在地面休息（攻擊時機）
    case 'bat': {
      if (b.st === 'hover') {
        const tx = clamp(px + Math.sin(b.t * 0.03) * 160, left + 40, right - 40);
        b.x += (tx - bx) * 0.03;
        b.y += (3 * T + Math.sin(b.t * 0.08) * 14 - b.y) * 0.08;
        b.face = Math.sign(px - bx) || 1;
        if (b.t % (rage ? 55 : 85) === 0) { shootAt(bx, b.y + b.h, 3.6, 'dark'); if (rage) { shootAt(bx, b.y + b.h, 3.6, 'dark', 0.35); shootAt(bx, b.y + b.h, 3.6, 'dark', -0.35); } Sound.play('shoot'); }
        if (b.t > 210) {
          b.st = 'dive'; b.t = 0;
          const a = Math.atan2(groundY - b.h / 2 - (b.y + b.h / 2), px - bx);
          const sp = rage ? 8.5 : 7;
          b.vx = Math.cos(a) * sp; b.vy = Math.max(2.5, Math.sin(a) * sp);
        }
      } else if (b.st === 'dive') {
        b.x += b.vx; b.y += b.vy;
        b.x = clamp(b.x, left, right - b.w);
        if (b.y + b.h >= groundY) { b.y = groundY - b.h; b.st = 'rest'; b.t = 0; W.shake = 8; Sound.play('thud'); burst(bx, groundY, '#9b7bff', 12, 3); }
      } else if (b.st === 'rest') {
        if (b.t > (rage ? 60 : 85)) { b.st = 'rise'; b.t = 0; }
      } else if (b.st === 'rise') {
        b.y -= 3;
        if (b.y <= 3 * T) { b.st = 'hover'; b.t = 0; }
      }
      break;
    }
    // ── 沙岩巨像：丟石頭、蓄力衝撞，撞牆後暈眩
    case 'golem': {
      b.vy = Math.min(b.vy + 0.5, 12);
      if (b.st === 'walk') {
        b.face = Math.sign(px - bx) || b.face;
        b.vx = b.face * (rage ? 1.6 : 1.1);
        if (b.t % 70 === 35) {
          const tt = 50;
          W.projs.push({ x: bx, y: b.y + 10, vx: (px - bx) / tt, vy: -7.5, g: 0.3, r: 11, kind: 'rock', life: 300 });
          Sound.play('shoot');
        }
        if (b.t > 190) { b.st = 'prep'; b.t = 0; b.vx = 0; b.face = Math.sign(px - bx) || b.face; }
      } else if (b.st === 'prep') {
        b.vx = 0;
        if (b.t > 40) { b.st = 'charge'; b.t = 0; b.vx = b.face * (rage ? 8 : 6.5); Sound.play('thud'); }
      } else if (b.st === 'charge') {
        b.vx = b.face * (rage ? 8 : 6.5);
        if (b.t % 6 === 0) burst(bx, b.y + b.h, '#e6b56a', 3, 1.5);
      } else if (b.st === 'stun') {
        b.vx = 0;
        if (b.t > 95) { b.st = 'walk'; b.t = 0; }
      }
      if (moveX(b) && b.st === 'charge') {
        b.st = 'stun'; b.t = 0; W.shake = 16; Sound.play('thud');
        const n = rage ? 4 : 2;
        for (let i = 0; i < n; i++) W.projs.push({ x: rnd(left + 40, right - 40), y: 2.5 * T, vx: 0, vy: 0, g: 0.25, r: 10, kind: 'rock', life: 300 });
      }
      moveY(b);
      break;
    }
    // ── 冰霜巫師：施放冰錐，瞬間移動，半血後天降冰柱
    case 'wizard': {
      b.vy = Math.min(b.vy + 0.5, 12);
      b.ghost = false;
      if (b.st === 'cast') {
        b.alpha = 1; b.face = Math.sign(px - bx) || b.face;
        if (b.t % 45 === 25) {
          const sx = bx + b.face * 20, sy = b.y + 20;
          shootAt(sx, sy, 4.6, 'ice', 0, 8);
          if (rage) { shootAt(sx, sy, 4.6, 'ice', 0.28, 8); shootAt(sx, sy, 4.6, 'ice', -0.28, 8); }
          Sound.play('shoot');
        }
        if (b.t > 150) { b.st = 'fade'; b.t = 0; }
      } else if (b.st === 'fade') {
        b.alpha = 1 - b.t / 30; b.ghost = b.t > 10;
        if (b.t >= 30) {
          let nx, tries = 0;
          do { nx = rnd(left + 40, right - 40 - b.w); tries++; } while (Math.abs(nx + b.w / 2 - px) < 180 && tries < 20);
          b.x = nx; b.st = 'appear'; b.t = 0;
          if (rage) for (let i = 0; i < 3; i++) W.projs.push({ x: rnd(left + 30, right - 30), y: 1.5 * T - i * 60, vx: 0, vy: 0, g: 0.22, r: 9, kind: 'icicle', life: 300 });
        }
        b.ghost = true;
      } else if (b.st === 'appear') {
        b.alpha = b.t / 30; b.ghost = b.t < 15;
        if (b.t >= 30) { b.st = 'cast'; b.t = 0; }
      }
      b.vx = 0;
      moveY(b);
      break;
    }
    // ── 熔岩炎龍：噴火、跳躍震波、衝撞
    case 'dragon': {
      b.vy = Math.min(b.vy + 0.5, 12);
      const sp = rage ? 1.3 : 1;
      if (b.st === 'walk') {
        b.face = Math.sign(px - bx) || b.face;
        b.vx = b.face * 1.4 * sp;
        if (b.t > (rage ? 45 : 70)) { b.st = ['fire', 'jump', 'charge'][b.cycle++ % 3]; b.t = 0; b.vx = 0; }
      } else if (b.st === 'fire') {
        b.vx = 0; b.face = Math.sign(px - bx) || b.face;
        if (b.t % 22 === 0 && b.t <= (rage ? 88 : 66)) {
          const mx = bx + b.face * 46, my = b.y + 22;
          shootAt(mx, my, 5, 'fire', 0, 10); shootAt(mx, my, 5, 'fire', 0.22, 10); shootAt(mx, my, 5, 'fire', -0.22, 10);
          Sound.play('fire');
        }
        if (b.t > 100) { b.st = 'walk'; b.t = 0; }
      } else if (b.st === 'jump') {
        if (b.t === 1) { b.vy = -14; b.vx = clamp((px - bx) / 56, -6, 6); b.face = Math.sign(b.vx) || b.face; }
        else if (b.onGround && b.t > 8) {
          W.shake = 16; Sound.play('thud');
          for (const d of [-1, 1]) W.projs.push({ x: bx + d * 50, y: groundY - 14, vx: d * 4.5 * sp, vy: 0, g: 0, r: 13, kind: 'wave', life: 200 });
          b.st = 'walk'; b.t = 0; b.vx = 0;
        }
      } else if (b.st === 'charge') {
        if (b.t < 35) { b.vx = 0; b.face = Math.sign(px - bx) || b.face; }
        else b.vx = b.face * 7.5 * sp;
      } else if (b.st === 'stun') {
        b.vx = 0;
        if (b.t > 70) { b.st = 'walk'; b.t = 0; }
      }
      const hit = moveX(b);
      if (hit && b.st === 'charge' && b.t >= 35) { b.st = 'stun'; b.t = 0; W.shake = 14; Sound.play('thud'); }
      moveY(b);
      break;
    }
  }
  b.x = clamp(b.x, left, right - b.w);
}

// ═══════════════ 投射物 ═══════════════
function updateProjectiles() {
  const p = player;
  for (const q of W.projs) {
    q.life--;
    q.vy += q.g;
    q.x += q.vx; q.y += q.vy;
    if (q.kind === 'wave') {
      if (isSolid(tile(Math.floor((q.x + Math.sign(q.vx) * q.r) / T), Math.floor(q.y / T)))) q.life = 0;
      if (W.frame % 3 === 0) W.parts.push({ x: q.x, y: q.y + 10, vx: rnd(-0.5, 0.5), vy: -rnd(1, 3), g: 0.05, life: 20, max: 20, color: '#ff8a2a', size: 5 });
    } else if (isSolid(tile(Math.floor(q.x / T), Math.floor(q.y / T)))) {
      q.life = 0;
      burst(q.x, q.y, q.kind === 'ice' || q.kind === 'icicle' ? '#cfefff' : q.kind === 'rock' ? '#c8955e' : q.kind === 'dark' ? '#9b7bff' : '#ffb347', 6, 2);
    }
    if (q.y > H * T + 50 || q.x < W.camX - 200 || q.x > W.camX + VW + 200) q.life = 0;
    if (q.life > 0 && !p.dead && p.inv <= 0) {
      const cx = clamp(q.x, p.x, p.x + p.w), cy = clamp(q.y, p.y, p.y + p.h);
      if ((cx - q.x) ** 2 + (cy - q.y) ** 2 < (q.r - 2) ** 2) { hurt({ x: q.x, w: 0 }); if (q.kind !== 'wave') q.life = 0; }
    }
  }
  W.projs = W.projs.filter(q => q.life > 0);
}
function updateParticles() {
  for (const q of W.parts) { q.vy += q.g; q.x += q.vx; q.y += q.vy; q.life--; }
  W.parts = W.parts.filter(q => q.life > 0);
  if (W.parts.length > 600) W.parts.splice(0, W.parts.length - 600);
  for (const t of W.texts) { t.y -= 0.8; t.life--; }
  W.texts = W.texts.filter(t => t.life > 0);
}

// ═══════════════ 繪圖：背景 ═══════════════
function drawBG() {
  const th = W.def.theme, cx = W.camX, t = W.frame;
  const sky = ctx.createLinearGradient(0, 0, 0, VH);
  const fillWave = (par, base, amps, color, freq) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, VH);
    for (let sx = 0; sx <= VW + 8; sx += 8) {
      const wx = sx + cx * par;
      ctx.lineTo(sx, base + Math.sin(wx * freq[0]) * amps[0] + Math.sin(wx * freq[1] + 1.7) * amps[1]);
    }
    ctx.lineTo(VW, VH); ctx.closePath(); ctx.fill();
  };
  if (th === 'grass') {
    sky.addColorStop(0, '#5ab8ff'); sky.addColorStop(1, '#d6f1ff');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.arc(780 - cx * 0.02, 95, 46, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff6b055'; ctx.beginPath(); ctx.arc(780 - cx * 0.02, 95, 66, 0, 7); ctx.fill();
    for (let i = 0; i < 9; i++) {
      const x = mod(i * 260 - cx * 0.15 - t * 0.15, 2340) - 200, y = 50 + srand(i) * 140, s = 0.7 + srand(i + 9) * 0.6;
      cloud(x, y, s);
    }
    fillWave(0.25, 340, [40, 16], '#93d98a', [0.004, 0.011]);
    fillWave(0.45, 400, [34, 12], '#62bf58', [0.006, 0.017]);
    // 遠景樹
    for (let i = 0; i < 14; i++) {
      const x = mod(i * 170 - cx * 0.45, 2380) - 100, y = 400 + Math.sin((x + cx * 0.45) * 0.006) * 34;
      ctx.fillStyle = '#4c8a3a'; ctx.fillRect(x - 3, y - 30, 6, 30);
      ctx.fillStyle = '#3f9a3a'; ctx.beginPath(); ctx.arc(x, y - 38, 20, 0, 7); ctx.fill();
    }
  } else if (th === 'cave') {
    sky.addColorStop(0, '#120a1e'); sky.addColorStop(1, '#2c1d40');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 26; i++) {
      const x = mod(i * 90 - cx * 0.3, 2340) - 100, len = 60 + srand(i) * 160, wdt = 30 + srand(i + 3) * 40;
      ctx.fillStyle = '#221634'; ctx.beginPath(); ctx.moveTo(x - wdt / 2, 0); ctx.lineTo(x + wdt / 2, 0); ctx.lineTo(x, len); ctx.fill();
      const h2 = 40 + srand(i + 7) * 120;
      ctx.beginPath(); ctx.moveTo(x + 40 - wdt / 2, VH); ctx.lineTo(x + 40 + wdt / 2, VH); ctx.lineTo(x + 40, VH - h2); ctx.fill();
    }
    for (let i = 0; i < 18; i++) {
      const x = mod(i * 133 - cx * 0.5, 2394) - 100, y = 140 + srand(i + 20) * 300;
      const a = 0.4 + 0.4 * Math.sin(t * 0.05 + i);
      const col = ['#62f0ff', '#ff7ae0', '#9b7bff'][i % 3];
      ctx.globalAlpha = a * 0.35; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 14, 0, 7); ctx.fill();
      ctx.globalAlpha = a; ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 5, y); ctx.fill();
      ctx.globalAlpha = 1;
    }
  } else if (th === 'desert') {
    sky.addColorStop(0, '#ff8a4a'); sky.addColorStop(0.6, '#ffc27a'); sky.addColorStop(1, '#ffe2a8');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    ctx.fillStyle = '#fff0b3'; ctx.beginPath(); ctx.arc(480 - cx * 0.03, 150, 70, 0, 7); ctx.fill();
    for (let i = 0; i < 5; i++) {
      const x = mod(i * 520 - cx * 0.15, 2600) - 300, s = 120 + srand(i) * 80;
      ctx.fillStyle = '#e0a458'; ctx.beginPath(); ctx.moveTo(x - s, 380); ctx.lineTo(x, 380 - s * 0.9); ctx.lineTo(x + s, 380); ctx.fill();
      ctx.fillStyle = '#c4883e'; ctx.beginPath(); ctx.moveTo(x, 380 - s * 0.9); ctx.lineTo(x + s, 380); ctx.lineTo(x + s * 0.2, 380); ctx.fill();
    }
    fillWave(0.3, 380, [18, 10], '#f0c070', [0.005, 0.013]);
    fillWave(0.55, 430, [24, 8], '#e6a955', [0.004, 0.02]);
    for (let i = 0; i < 10; i++) {
      const x = mod(i * 240 - cx * 0.55, 2400) - 100, y = 440 + Math.sin((x + cx * 0.55) * 0.004) * 24;
      ctx.fillStyle = '#5b8a3a';
      ctx.fillRect(x - 6, y - 60, 12, 60); ctx.fillRect(x - 22, y - 40, 8, 22); ctx.fillRect(x - 22, y - 24, 18, 8);
      ctx.fillRect(x + 14, y - 50, 8, 26); ctx.fillRect(x + 4, y - 30, 18, 8);
    }
  } else if (th === 'snow') {
    sky.addColorStop(0, '#8ab8e6'); sky.addColorStop(1, '#eaf5ff');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 9; i++) {
      const x = mod(i * 300 - cx * 0.15, 2700) - 300, s = 160 + srand(i) * 120;
      ctx.fillStyle = '#a9c3dc'; ctx.beginPath(); ctx.moveTo(x - s, 420); ctx.lineTo(x, 420 - s); ctx.lineTo(x + s, 420); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x - s * 0.3, 420 - s * 0.7); ctx.lineTo(x, 420 - s); ctx.lineTo(x + s * 0.3, 420 - s * 0.7);
      ctx.lineTo(x + s * 0.12, 420 - s * 0.62); ctx.lineTo(x, 420 - s * 0.72); ctx.lineTo(x - s * 0.14, 420 - s * 0.62); ctx.fill();
    }
    fillWave(0.35, 430, [16, 8], '#dbeaf7', [0.004, 0.012]);
    for (let i = 0; i < 16; i++) {
      const x = mod(i * 150 - cx * 0.45, 2400) - 100, y = 440 + Math.sin(i * 2.1) * 12;
      ctx.fillStyle = '#5c8aa6';
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x - 22 + k * 4, y - k * 20); ctx.lineTo(x, y - 36 - k * 20); ctx.lineTo(x + 22 - k * 4, y - k * 20); ctx.fill(); }
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x - 8, y - 66); ctx.lineTo(x, y - 76); ctx.lineTo(x + 8, y - 66); ctx.fill();
    }
  } else {
    sky.addColorStop(0, '#16040a'); sky.addColorStop(0.7, '#4a0f0a'); sky.addColorStop(1, '#a3260c');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 12; i++) {
      const x = mod(i * 210 - cx * 0.25, 2520) - 150, h = 160 + srand(i) * 180, w = 60 + srand(i + 4) * 50;
      ctx.fillStyle = '#2a0c0e';
      ctx.fillRect(x, VH - h, w, h);
      for (let k = 0; k < w; k += 16) ctx.fillRect(x + k, VH - h - 12, 10, 12);
      ctx.fillStyle = (Math.sin(t * 0.04 + i) > -0.2) ? '#ffa53a' : '#8a3a1a';
      ctx.fillRect(x + w / 2 - 5, VH - h + 30, 10, 16);
      if (h > 250) ctx.fillRect(x + w / 2 - 5, VH - h + 80, 10, 16);
    }
    const glow = ctx.createLinearGradient(0, VH - 160, 0, VH);
    glow.addColorStop(0, '#ff5a0000'); glow.addColorStop(1, '#ff5a0066');
    ctx.fillStyle = glow; ctx.fillRect(0, VH - 160, VW, 160);
  }
}
function cloud(x, y, s) {
  ctx.fillStyle = '#ffffffe6';
  ctx.beginPath();
  ctx.arc(x, y, 22 * s, 0, 7); ctx.arc(x + 26 * s, y - 10 * s, 28 * s, 0, 7); ctx.arc(x + 56 * s, y, 22 * s, 0, 7);
  ctx.fill();
  ctx.fillRect(x, y, 56 * s, 22 * s);
}
function drawWeather() {
  const th = W.def.theme, t = W.frame;
  if (th === 'snow') {
    ctx.fillStyle = '#ffffffcc';
    for (let i = 0; i < 90; i++) {
      const x = mod(srand(i) * VW + Math.sin(t * 0.01 + i) * 30 - W.camX * 0.6, VW), y = mod(srand(i + 50) * VH + t * (0.6 + srand(i + 9)), VH);
      ctx.fillRect(x, y, 2 + (i % 3), 2 + (i % 3));
    }
  } else if (th === 'castle') {
    for (let i = 0; i < 40; i++) {
      const x = mod(srand(i) * VW + Math.sin(t * 0.02 + i) * 20 - W.camX * 0.4, VW), y = mod(srand(i + 70) * VH - t * (0.5 + srand(i + 3)), VH);
      ctx.fillStyle = i % 2 ? '#ffb34799' : '#ff5a2a99'; ctx.fillRect(x, y, 3, 3);
    }
  } else if (th === 'desert') {
    ctx.fillStyle = '#fff3d055';
    for (let i = 0; i < 25; i++) {
      const x = mod(srand(i) * VW - t * (2 + srand(i + 3) * 2), VW), y = mod(srand(i + 40) * VH + Math.sin(t * 0.03 + i) * 10, VH);
      ctx.fillRect(x, y, 14, 1.5);
    }
  }
}

// ═══════════════ 繪圖：地形 ═══════════════
function drawTiles() {
  const th = W.theme;
  const x0 = Math.max(0, Math.floor(W.camX / T)), x1 = Math.min(W.w - 1, Math.ceil((W.camX + VW) / T));
  const y0 = Math.max(0, Math.floor(W.camY / T)), y1 = Math.min(H - 1, Math.ceil((W.camY + VH) / T));
  const t = W.frame;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const c = W.grid[ty][tx];
    if (c === ' ') continue;
    const x = tx * T, y = ty * T;
    switch (c) {
      case '#': {
        const above = ty > 0 ? W.grid[ty - 1][tx] : '#';
        const exposed = !isSolid(above) && above !== 'L';
        ctx.fillStyle = th.body; ctx.fillRect(x, y, T, T);
        ctx.fillStyle = th.body2;
        const r1 = srand(tx * 7 + ty * 13);
        ctx.fillRect(x + 4 + r1 * 16, y + 8 + srand(tx + ty * 3) * 14, 6, 4);
        ctx.fillRect(x + 18 - r1 * 10, y + 20, 5, 4);
        if (exposed) {
          ctx.fillStyle = th.top; ctx.fillRect(x, y, T, 10);
          ctx.fillStyle = th.top2; ctx.fillRect(x, y + 10, T, 3);
          if (W.def.theme === 'grass') { ctx.fillStyle = th.top; for (let k = 0; k < 4; k++) ctx.fillRect(x + k * 8 + 2, y + 10, 4, 4 + (k % 2) * 2); }
          if (W.def.theme === 'snow') { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x + 8, y + 10, 5, 0, 3.15); ctx.arc(x + 24, y + 11, 4, 0, 3.15); ctx.fill(); }
        }
        break;
      }
      case '=': {
        ctx.fillStyle = th.brick; ctx.fillRect(x, y, T, T);
        ctx.fillStyle = th.brick2;
        ctx.fillRect(x, y + 15, T, 2); ctx.fillRect(x, y + 31, T, 1);
        ctx.fillRect(x + 15, y, 2, 15); ctx.fillRect(x + 6, y + 17, 2, 15); ctx.fillRect(x + 24, y + 17, 2, 15);
        ctx.fillStyle = '#ffffff33'; ctx.fillRect(x, y, T, 2);
        break;
      }
      case '-': {
        ctx.fillStyle = th.plank; ctx.fillRect(x, y, T, 10);
        ctx.fillStyle = '#00000040'; ctx.fillRect(x, y + 8, T, 2); ctx.fillRect(x + 30, y, 2, 10);
        ctx.fillStyle = '#ffffff40'; ctx.fillRect(x, y, T, 2);
        break;
      }
      case '^': case 'v': {
        ctx.fillStyle = th.spike;
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const sx = x + 2 + k * 10;
          if (c === '^') { ctx.moveTo(sx, y + T); ctx.lineTo(sx + 5, y + 10); ctx.lineTo(sx + 10, y + T); }
          else { ctx.moveTo(sx, y); ctx.lineTo(sx + 5, y + 22); ctx.lineTo(sx + 10, y); }
        }
        ctx.fill();
        ctx.fillStyle = '#00000030';
        ctx.fillRect(x, c === '^' ? y + T - 3 : y, T, 3);
        break;
      }
      case 'L': {
        const above = ty > 0 ? W.grid[ty - 1][tx] : ' ';
        ctx.fillStyle = '#ff5a1a'; ctx.fillRect(x, y, T, T);
        if (above !== 'L') {
          ctx.fillStyle = '#ffb02e';
          ctx.beginPath(); ctx.moveTo(x, y + T);
          for (let k = 0; k <= 8; k++) ctx.lineTo(x + k * 4, y + 6 + Math.sin((x + k * 4) * 0.15 + t * 0.12) * 3);
          ctx.lineTo(x + T, y + T); ctx.fill();
          ctx.fillStyle = '#fff2a0';
          ctx.fillRect(x + mod(t * 0.7 + tx * 11, T), y + 10, 4, 2);
        } else {
          ctx.fillStyle = '#e0400e'; ctx.fillRect(x + srand(tx + ty) * 20, y + 8, 8, 4);
        }
        break;
      }
      case 'C': {
        const s = Math.abs(Math.sin(t * 0.07 + tx * 0.5));
        const cx = x + 16, cy = y + 16 + Math.sin(t * 0.08 + tx) * 2;
        ctx.fillStyle = '#b8860b'; ctx.beginPath(); ctx.ellipse(cx, cy, 10 * s + 1.5, 11, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.ellipse(cx, cy, 8 * s + 1, 9, 0, 0, 7); ctx.fill();
        if (s > 0.4) { ctx.fillStyle = '#fff3a8'; ctx.fillRect(cx - 1.5 * s, cy - 5, 3 * s, 10); }
        break;
      }
      case 'K': {
        ctx.fillStyle = '#3a3a48'; ctx.fillRect(x + 2, y + 8, T - 4, T - 8);
        ctx.fillStyle = '#56566a'; ctx.fillRect(x + 2, y + 8, T - 4, 4);
        ctx.fillStyle = '#ffcf3f'; ctx.fillRect(x + 12, y + 18, 8, 8);
        break;
      }
      case '%': {
        ctx.fillStyle = '#6a5a5a'; ctx.fillRect(x, y, T, T);
        ctx.fillStyle = '#8a7676'; ctx.fillRect(x + 2, y + 2, T - 4, T - 4);
        ctx.fillStyle = '#4a3a3a'; ctx.beginPath(); ctx.arc(x + 16, y + 16, 6, 0, 7); ctx.fill();
        break;
      }
      case 'G': case 'B': {
        const col = c === 'G' ? '#8a8aa0' : '#b07aff';
        ctx.fillStyle = c === 'G' ? '#2a2a38cc' : '#4a1a7a66'; ctx.fillRect(x, y, T, T);
        ctx.fillStyle = col;
        for (let k = 0; k < 3; k++) ctx.fillRect(x + 4 + k * 10, y, 4, T);
        ctx.fillRect(x, y + 14, T, 4);
        if (c === 'B') { ctx.globalAlpha = 0.3 + 0.2 * Math.sin(t * 0.1 + ty); ctx.fillStyle = '#e0c8ff'; ctx.fillRect(x, y, T, T); ctx.globalAlpha = 1; }
        break;
      }
    }
  }
}

// ═══════════════ 繪圖：角色與物件 ═══════════════
function eyes(x, y, dir, gap = 8, r = 3.5, col = '#fff') {
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(x - gap / 2, y, r, 0, 7); ctx.arc(x + gap / 2, y, r, 0, 7); ctx.fill();
  ctx.fillStyle = '#111';
  ctx.beginPath(); ctx.arc(x - gap / 2 + dir * 1.3, y + 0.5, r * 0.5, 0, 7); ctx.arc(x + gap / 2 + dir * 1.3, y + 0.5, r * 0.5, 0, 7); ctx.fill();
}

function drawEnt(e) {
  const t = W.frame;
  switch (e.type) {
    case 'slime': {
      const sq = Math.sin(e.anim) * 2;
      const col = { grass: '#4cd964', cave: '#5ad8ff', desert: '#ffb347', snow: '#a8e0ff', castle: '#ff6a5a' }[W.def.theme];
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(e.x + 12, e.y + 12 - sq / 2, 13 + sq / 2, 10 - sq / 2 + 2, 0, Math.PI, 0); ctx.lineTo(e.x + 25, e.y + 20); ctx.lineTo(e.x - 1, e.y + 20); ctx.fill();
      ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.ellipse(e.x + 7, e.y + 8, 3, 2, -0.5, 0, 7); ctx.fill();
      eyes(e.x + 12, e.y + 11, Math.sign(e.vx), 9, 3);
      break;
    }
    case 'spiky': {
      const bob = Math.abs(Math.sin(e.anim)) * 2;
      ctx.fillStyle = '#7a4a2a';
      ctx.beginPath();
      for (let k = 0; k < 7; k++) {
        const a = Math.PI + k * Math.PI / 6;
        ctx.lineTo(e.x + 13 + Math.cos(a) * 16, e.y + 18 + Math.sin(a) * 16 - bob);
        ctx.lineTo(e.x + 13 + Math.cos(a + Math.PI / 12) * 10, e.y + 18 + Math.sin(a + Math.PI / 12) * 10 - bob);
      }
      ctx.fill();
      ctx.fillStyle = '#e6c08a'; ctx.beginPath(); ctx.ellipse(e.x + 13, e.y + 16 - bob, 11, 7, 0, 0, 7); ctx.fill();
      eyes(e.x + 13 + Math.sign(e.vx) * 3, e.y + 14 - bob, Math.sign(e.vx), 7, 2.5);
      ctx.fillStyle = '#333'; ctx.fillRect(e.x + 6, e.y + 20, 4, 2); ctx.fillRect(e.x + 16, e.y + 20, 4, 2);
      break;
    }
    case 'frog': {
      const col = W.def.theme === 'desert' ? '#c86a3a' : '#5bbf3a';
      const air = !e.onGround;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(e.x + 12, e.y + 14, 13, air ? 9 : 8, 0, 0, 7); ctx.fill();
      ctx.fillRect(e.x + (air ? -2 : 1), e.y + 18, 8, air ? 6 : 4); ctx.fillRect(e.x + (air ? 18 : 15), e.y + 18, 8, air ? 6 : 4);
      ctx.beginPath(); ctx.arc(e.x + 6, e.y + 6, 5, 0, 7); ctx.arc(e.x + 18, e.y + 6, 5, 0, 7); ctx.fill();
      eyes(e.x + 12, e.y + 6, e.face, 12, 3);
      ctx.fillStyle = '#ffffff66'; ctx.fillRect(e.x + 7, e.y + 16, 10, 2);
      break;
    }
    case 'bat': {
      const f = Math.sin(t * 0.4) * 8;
      const col = W.def.theme === 'desert' ? '#8a4a2a' : W.def.theme === 'snow' ? '#6a7ab0' : '#5a3a8a';
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(e.x + 14, e.y + 9); ctx.lineTo(e.x - 6, e.y + 2 - f); ctx.lineTo(e.x + 2, e.y + 12); ctx.lineTo(e.x + 8, e.y + 10); ctx.fill();
      ctx.beginPath(); ctx.moveTo(e.x + 14, e.y + 9); ctx.lineTo(e.x + 34, e.y + 2 - f); ctx.lineTo(e.x + 26, e.y + 12); ctx.lineTo(e.x + 20, e.y + 10); ctx.fill();
      ctx.beginPath(); ctx.arc(e.x + 14, e.y + 10, 8, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(e.x + 8, e.y + 5); ctx.lineTo(e.x + 9, e.y - 2); ctx.lineTo(e.x + 12, e.y + 4); ctx.moveTo(e.x + 20, e.y + 5); ctx.lineTo(e.x + 19, e.y - 2); ctx.lineTo(e.x + 16, e.y + 4); ctx.fill();
      eyes(e.x + 14, e.y + 9, e.face, 6, 2.2, '#ffe066');
      break;
    }
    case 'cannon': {
      const cx = e.x + 16, cy = e.y + 12;
      ctx.fillStyle = '#222230';
      ctx.fillRect(e.face > 0 ? cx : cx - 20, cy - 7, 20, 14);
      ctx.fillStyle = '#44445a'; ctx.beginPath(); ctx.arc(cx, cy, 11, 0, 7); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(e.face > 0 ? cx + 18 : cx - 22, cy - 8, 4, 16);
      if (e.timer < 20) { ctx.fillStyle = '#ff5a2a'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 7); ctx.fill(); }
      break;
    }
    case 'podoboo': {
      if (e.hidden) break;
      const up = e.vy < 0;
      ctx.save(); ctx.translate(e.x + 10, e.y + 11); if (!up) ctx.scale(1, -1);
      ctx.fillStyle = '#ff5a1a'; ctx.beginPath(); ctx.moveTo(-10, 2); ctx.quadraticCurveTo(0, -22, 10, 2); ctx.arc(0, 2, 10, 0, Math.PI); ctx.fill();
      ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(0, 4, 6, 0, 7); ctx.fill();
      ctx.restore();
      eyes(e.x + 10, e.y + (up ? 14 : 8), 0, 7, 2.3);
      break;
    }
    case 'firebar': {
      for (let i = 0; i <= e.n; i++) {
        const bx = e.cx + Math.cos(e.a) * i * 15, by = e.cy + Math.sin(e.a) * i * 15;
        ctx.fillStyle = '#ff5a1a'; ctx.beginPath(); ctx.arc(bx, by, 8, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(bx, by, 4.5, 0, 7); ctx.fill();
      }
      break;
    }
    case 'icicle': {
      const jx = e.st === 'shake' ? Math.sin(t * 2) * 1.5 : 0;
      ctx.fillStyle = '#cfefff';
      ctx.beginPath(); ctx.moveTo(e.x + jx, e.y); ctx.lineTo(e.x + 16 + jx, e.y); ctx.lineTo(e.x + 8 + jx, e.y + e.h); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(e.x + 4 + jx, e.y, 3, 12);
      break;
    }
    case 'move': case 'fall': {
      if (e.gone) break;
      const jx = e.st === 'shake' ? Math.sin(t * 1.5) * 2 : 0;
      const col = e.type === 'fall' ? '#c9864a' : '#8a9ab8';
      ctx.fillStyle = col; ctx.fillRect(e.x + jx, e.y, e.w, e.h);
      ctx.fillStyle = '#ffffff55'; ctx.fillRect(e.x + jx, e.y, e.w, 3);
      ctx.fillStyle = '#00000044'; ctx.fillRect(e.x + jx, e.y + e.h - 3, e.w, 3);
      ctx.fillStyle = e.type === 'fall' ? '#8a5a2a' : '#5a6a88';
      for (let k = 8; k < e.w; k += 16) ctx.fillRect(e.x + k + jx, e.y + 5, 4, 4);
      break;
    }
    case 'flag': {
      ctx.fillStyle = '#ddd'; ctx.fillRect(e.x + 5, e.y, 4, e.h);
      ctx.fillStyle = '#888'; ctx.fillRect(e.x, e.y + e.h - 6, 14, 6);
      const fy = e.raised ? e.y + 2 : e.y + e.h - 30;
      ctx.fillStyle = e.raised ? '#4cd964' : '#ff5a5a';
      ctx.beginPath(); ctx.moveTo(e.x + 9, fy); ctx.lineTo(e.x + 32, fy + 7 + Math.sin(e.wave) * 2); ctx.lineTo(e.x + 9, fy + 16); ctx.fill();
      break;
    }
    case 'heart': drawHeart(e.x + 10, e.y + 10, 11, '#ff4d6d'); break;
    case 'goal': {
      const open = W.bossDone;
      ctx.fillStyle = '#e0e0e0'; ctx.fillRect(e.x + 8, e.y, 5, e.h);
      ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(e.x + 10, e.y, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#666'; ctx.fillRect(e.x - 2, e.y + e.h - 10, 26, 10);
      const fl = open ? '#ffd84a' : '#777';
      ctx.fillStyle = fl;
      ctx.beginPath(); ctx.moveTo(e.x + 13, e.y + 8); ctx.lineTo(e.x + 56, e.y + 22 + Math.sin(t * 0.1) * 3); ctx.lineTo(e.x + 13, e.y + 38); ctx.fill();
      ctx.fillStyle = open ? '#ff5a2a' : '#555'; star(e.x + 28, e.y + 23, 6);
      if (open) { ctx.globalAlpha = 0.25 + 0.15 * Math.sin(t * 0.1); ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.arc(e.x + 10, e.y + 60, 70, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
      break;
    }
    case 'boss': drawBoss(e); break;
  }
}
function star(x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.fill();
}
function drawHeart(x, y, s, col) {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.85);
  ctx.bezierCurveTo(x - s * 1.3, y, x - s * 0.6, y - s * 0.9, x, y - s * 0.3);
  ctx.bezierCurveTo(x + s * 0.6, y - s * 0.9, x + s * 1.3, y, x, y + s * 0.85);
  ctx.fill();
}

function drawBoss(b) {
  if (b.dead) return;
  const t = W.frame, x = b.x, y = b.y, w = b.w, h = b.h;
  if (b.inv > 0 && Math.floor(b.inv / 4) % 2 === 0) return;
  ctx.save();
  ctx.globalAlpha = clamp(b.alpha, 0, 1);
  if (b.st === 'dying') ctx.translate(rnd(-3, 3), rnd(-3, 3));
  if ((b.st === 'prep') || (b.kind === 'dragon' && b.st === 'charge' && b.t < 35)) ctx.translate(Math.sin(t * 2) * 2, 0);
  const f = b.face;
  switch (b.kind) {
    case 'slime': {
      const sq = b.onGround ? Math.sin(t * 0.15) * 3 : -4;
      ctx.fillStyle = '#2fbf4f';
      ctx.beginPath(); ctx.ellipse(x + w / 2, y + h - 26 + sq / 2, w / 2 + sq, 30 - sq, 0, Math.PI, 0); ctx.lineTo(x + w + sq, y + h); ctx.lineTo(x - sq, y + h); ctx.fill();
      ctx.fillStyle = '#ffffff44'; ctx.beginPath(); ctx.ellipse(x + 18, y + 18, 8, 5, -0.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd84a'; // 王冠
      ctx.beginPath(); ctx.moveTo(x + w / 2 - 18, y + 2 + sq); ctx.lineTo(x + w / 2 - 18, y - 14 + sq); ctx.lineTo(x + w / 2 - 9, y - 4 + sq); ctx.lineTo(x + w / 2, y - 18 + sq); ctx.lineTo(x + w / 2 + 9, y - 4 + sq); ctx.lineTo(x + w / 2 + 18, y - 14 + sq); ctx.lineTo(x + w / 2 + 18, y + 2 + sq); ctx.fill();
      eyes(x + w / 2 + f * 4, y + 28, f, 22, 7);
      ctx.fillStyle = '#145a24'; ctx.fillRect(x + w / 2 - 10 + f * 4, y + 44, 20, 4);
      break;
    }
    case 'bat': {
      const fl = b.st === 'rest' ? 10 : Math.sin(t * 0.3) * 14;
      ctx.fillStyle = '#3a1f5e';
      ctx.beginPath(); ctx.moveTo(x + w / 2, y + 20); ctx.lineTo(x - 30, y + 4 - fl); ctx.lineTo(x - 18, y + 30); ctx.lineTo(x - 6, y + 22); ctx.lineTo(x + 8, y + 34); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + w / 2, y + 20); ctx.lineTo(x + w + 30, y + 4 - fl); ctx.lineTo(x + w + 18, y + 30); ctx.lineTo(x + w + 6, y + 22); ctx.lineTo(x + w - 8, y + 34); ctx.fill();
      ctx.fillStyle = '#4e2a7a'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + 24, 26, 22, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + w / 2 - 20, y + 10); ctx.lineTo(x + w / 2 - 16, y - 10); ctx.lineTo(x + w / 2 - 6, y + 6); ctx.moveTo(x + w / 2 + 20, y + 10); ctx.lineTo(x + w / 2 + 16, y - 10); ctx.lineTo(x + w / 2 + 6, y + 6); ctx.fill();
      eyes(x + w / 2, y + 20, f, 18, 6, b.st === 'rest' ? '#aaa' : '#ff4d4d');
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x + w / 2 - 8, y + 34); ctx.lineTo(x + w / 2 - 5, y + 41); ctx.lineTo(x + w / 2 - 2, y + 34); ctx.moveTo(x + w / 2 + 2, y + 34); ctx.lineTo(x + w / 2 + 5, y + 41); ctx.lineTo(x + w / 2 + 8, y + 34); ctx.fill();
      if (b.st === 'rest') { ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif'; ctx.fillText('Z z', x + w / 2 + 14, y - 6 - (t % 40) / 4); }
      break;
    }
    case 'golem': {
      ctx.fillStyle = '#b8874a'; ctx.fillRect(x + 4, y + 14, w - 8, h - 30);
      ctx.fillStyle = '#9a6e3a'; ctx.fillRect(x + 10, y, w - 20, 22);
      ctx.fillRect(x + 6, y + h - 18, 20, 18); ctx.fillRect(x + w - 26, y + h - 18, 20, 18);
      const arm = b.st === 'walk' ? Math.sin(t * 0.15) * 6 : 0;
      ctx.fillStyle = '#c99a5a'; ctx.fillRect(x - 10, y + 20 + arm, 16, 34); ctx.fillRect(x + w - 6, y + 20 - arm, 16, 34);
      ctx.fillStyle = '#7a5428'; ctx.fillRect(x + 14, y + 34, 10, 6); ctx.fillRect(x + 40, y + 46, 12, 5);
      const ec = b.st === 'stun' ? '#666' : b.st === 'prep' || b.st === 'charge' ? '#ff3b3b' : '#ffd84a';
      ctx.fillStyle = ec; ctx.fillRect(x + w / 2 - 14 + f * 4, y + 8, 9, 6); ctx.fillRect(x + w / 2 + 5 + f * 4, y + 8, 9, 6);
      if (b.st === 'stun') { ctx.fillStyle = '#ffe066'; for (let i = 0; i < 3; i++) star(x + w / 2 + Math.cos(t * 0.1 + i * 2.1) * 26, y - 10 + Math.sin(t * 0.1 + i * 2.1) * 6, 6); }
      break;
    }
    case 'wizard': {
      ctx.fillStyle = '#2f5fa8';
      ctx.beginPath(); ctx.moveTo(x + w / 2, y + 16); ctx.lineTo(x + w + 6, y + h); ctx.lineTo(x - 6, y + h); ctx.fill();
      ctx.fillStyle = '#9fd8ff'; ctx.fillRect(x - 6, y + h - 6, w + 12, 6);
      ctx.fillStyle = '#ffe2c6'; ctx.beginPath(); ctx.arc(x + w / 2, y + 18, 10, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x + w / 2 - 10, y + 22); ctx.lineTo(x + w / 2, y + 44); ctx.lineTo(x + w / 2 + 10, y + 22); ctx.fill();
      ctx.fillStyle = '#1f3f80'; ctx.beginPath(); ctx.moveTo(x + w / 2 - 16, y + 12); ctx.lineTo(x + w / 2 + f * 8, y - 22); ctx.lineTo(x + w / 2 + 16, y + 12); ctx.fill();
      ctx.fillStyle = '#9fd8ff'; star(x + w / 2 + f * 4, y - 2, 4);
      eyes(x + w / 2 + f * 2, y + 17, f, 7, 2.2, '#bfefff');
      // 法杖
      const sx = x + w / 2 + f * 22;
      ctx.fillStyle = '#7a5428'; ctx.fillRect(sx - 2, y + 10, 4, h - 10);
      ctx.fillStyle = '#bfefff'; ctx.globalAlpha *= 0.6 + 0.4 * Math.sin(t * 0.2); ctx.beginPath(); ctx.arc(sx, y + 8, 7, 0, 7); ctx.fill();
      break;
    }
    case 'dragon': {
      const rage = b.hp <= Math.ceil(b.maxHp / 2);
      const body = rage ? '#d12a1a' : '#b83a1a', belly = '#ffb347';
      ctx.save(); ctx.translate(x + w / 2, y); ctx.scale(f, 1); ctx.translate(-w / 2, 0);
      // 尾巴
      ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(10, h - 30); ctx.quadraticCurveTo(-30, h - 20 + Math.sin(t * 0.1) * 6, -26, h - 50); ctx.lineTo(16, h - 44); ctx.fill();
      // 翅膀
      const wf = Math.sin(t * 0.12) * 10;
      ctx.fillStyle = '#7a1a10'; ctx.beginPath(); ctx.moveTo(34, 20); ctx.lineTo(10, -24 - wf); ctx.lineTo(56, 4); ctx.fill();
      // 身體
      ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(46, h - 30, 40, 28, 0, 0, 7); ctx.fill();
      ctx.fillStyle = belly; ctx.beginPath(); ctx.ellipse(56, h - 24, 22, 18, 0, 0, 7); ctx.fill();
      // 腳
      ctx.fillStyle = body; ctx.fillRect(22, h - 12, 16, 12); ctx.fillRect(56, h - 12, 16, 12);
      // 頭
      ctx.beginPath(); ctx.ellipse(w - 18, 22, 24, 18, 0, 0, 7); ctx.fill();
      ctx.fillRect(w - 18, 22, 22, 14);
      ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.moveTo(w - 30, 8); ctx.lineTo(w - 38, -12); ctx.lineTo(w - 22, 6); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(w - 14, 16, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(w - 12, 16, 3, 0, 7); ctx.fill();
      ctx.fillStyle = '#5a0a05'; ctx.fillRect(w - 10, 32, 14, 3);
      if (b.st === 'fire' && b.t % 22 < 10) { ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(w + 6, 30, 8, 0, 7); ctx.fill(); }
      // 背刺
      ctx.fillStyle = '#ffd84a';
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(18 + i * 14, h - 54 + i * -2); ctx.lineTo(24 + i * 14, h - 68); ctx.lineTo(30 + i * 14, h - 54); ctx.fill(); }
      ctx.restore();
      if (b.st === 'stun') { ctx.fillStyle = '#ffe066'; for (let i = 0; i < 3; i++) star(x + w / 2 + Math.cos(t * 0.1 + i * 2.1) * 30, y - 8 + Math.sin(t * 0.1 + i * 2.1) * 6, 6); }
      break;
    }
  }
  ctx.restore();
}

function drawPlayer() {
  const p = player, t = W.frame;
  if (!p.dead && p.inv > 0 && Math.floor(p.inv / 4) % 2 === 0) return;
  const x = p.x, y = p.y, f = p.face;
  const walking = p.onGround && Math.abs(p.vx) > 0.4;
  const leg = walking ? Math.sin(p.anim) * 5 : 0;
  ctx.save();
  ctx.translate(x + p.w / 2, y + p.h);
  if (p.dead) ctx.rotate(Math.min(p.deadT * 0.08, Math.PI));
  ctx.scale(f, 1);
  // 披風
  const cw = Math.sin(t * 0.2) * 2 + (Math.abs(p.vx) > 1 ? 4 : 0);
  ctx.fillStyle = '#d6303a';
  ctx.beginPath(); ctx.moveTo(-4, -24); ctx.lineTo(-14 - cw, -6); ctx.lineTo(-4, -8); ctx.fill();
  // 腿
  ctx.fillStyle = '#3a3a6a';
  if (!p.onGround && !p.dead) { ctx.fillRect(-7, -10, 6, 8); ctx.fillRect(2, -12, 6, 8); }
  else { ctx.fillRect(-7 + leg * 0.5, -10, 6, 10); ctx.fillRect(2 - leg * 0.5, -10, 6, 10); }
  ctx.fillStyle = '#5a3218';
  if (p.onGround || p.dead) { ctx.fillRect(-8 + leg * 0.5, -3, 8, 3); ctx.fillRect(1 - leg * 0.5, -3, 8, 3); }
  // 身體
  ctx.fillStyle = '#2f80ed'; ctx.fillRect(-8, -22, 16, 13);
  ctx.fillStyle = '#ffd84a'; ctx.fillRect(-8, -12, 16, 3);
  // 手
  ctx.fillStyle = '#ffd2a8';
  const arm = walking ? Math.sin(p.anim) * 3 : (!p.onGround ? -5 : 0);
  ctx.fillRect(6, -20 + arm, 4, 7);
  // 頭
  ctx.fillStyle = '#ffd2a8'; ctx.beginPath(); ctx.arc(0, -28, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#111'; ctx.fillRect(3, -30, 2.5, 3.5);
  ctx.fillStyle = '#ff9a9a'; ctx.fillRect(1, -25, 3, 1.5);
  // 帽子
  ctx.fillStyle = '#2e9e4a';
  ctx.beginPath(); ctx.moveTo(-10, -31); ctx.lineTo(9, -33); ctx.lineTo(-2, -44); ctx.fill();
  ctx.fillStyle = '#ffd84a'; ctx.fillRect(-9, -33, 17, 3);
  ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(-4, -42, 2.5, 0, 7); ctx.fill();
  ctx.restore();
}

function drawProjectiles() {
  const t = W.frame;
  for (const q of W.projs) {
    switch (q.kind) {
      case 'bullet':
        ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#888'; ctx.beginPath(); ctx.arc(q.x - 2, q.y - 2, 2.5, 0, 7); ctx.fill(); break;
      case 'dark':
        ctx.fillStyle = '#9b7bff66'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r + 4, 0, 7); ctx.fill();
        ctx.fillStyle = '#5a2aa8'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill(); break;
      case 'rock':
        ctx.fillStyle = '#8a6238'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#b8874a'; ctx.beginPath(); ctx.arc(q.x - 3, q.y - 3, q.r * 0.45, 0, 7); ctx.fill(); break;
      case 'ice': case 'icicle': {
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(Math.atan2(q.vy, q.vx || 0.001));
        ctx.fillStyle = '#cfefff'; ctx.beginPath(); ctx.moveTo(q.r + 6, 0); ctx.lineTo(-q.r, -q.r * 0.6); ctx.lineTo(-q.r, q.r * 0.6); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(-q.r, -1, q.r, 2);
        ctx.restore(); break;
      }
      case 'fire':
        ctx.fillStyle = '#ff5a1a88'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r + 4 + Math.sin(t * 0.5) * 2, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff2a0'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * 0.45, 0, 7); ctx.fill(); break;
      case 'wave':
        ctx.fillStyle = '#ff5a1a';
        ctx.beginPath(); ctx.moveTo(q.x - 14, q.y + 14); ctx.quadraticCurveTo(q.x, q.y - 22 - Math.sin(t * 0.6) * 4, q.x + 14, q.y + 14); ctx.fill();
        ctx.fillStyle = '#ffd84a';
        ctx.beginPath(); ctx.moveTo(q.x - 7, q.y + 14); ctx.quadraticCurveTo(q.x, q.y - 6, q.x + 7, q.y + 14); ctx.fill(); break;
    }
  }
}

function drawHUD() {
  const p = player;
  // 生命
  ctx.fillStyle = '#00000066'; roundRect(10, 10, 186, 74, 12); ctx.fill();
  for (let i = 0; i < MAX_HP; i++) {
    drawHeart(32 + i * 34, 33, 12, i < p.hp ? '#ff4d6d' : '#00000088');
    if (i < p.hp) { ctx.fillStyle = '#ffffff88'; ctx.beginPath(); ctx.arc(27 + i * 34, 30, 3, 0, 7); ctx.fill(); }
  }
  // 金幣
  ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(30, 64, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#b8860b'; ctx.fillRect(28.5, 59, 3, 10);
  ctx.font = 'bold 20px "PingFang TC","Microsoft JhengHei",sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000'; ctx.fillText('× ' + totalCoins, 46, 66);
  ctx.fillStyle = '#fff'; ctx.fillText('× ' + totalCoins, 45, 65);
  // 關卡與時間
  ctx.textAlign = 'center';
  ctx.fillStyle = '#00000066'; roundRect(VW / 2 - 120, 10, 240, 34, 10); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 17px "PingFang TC","Microsoft JhengHei",sans-serif';
  const sec = Math.floor(W.time / 60);
  ctx.fillText(`${levelIdx + 1}-${W.def.name}　⏱ ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, VW / 2, 28);
  // 魔王血條
  const b = W.boss;
  if (b && W.bossActive && !b.dead) {
    const bw = 360, bx = VW / 2 - bw / 2, by = 56;
    ctx.fillStyle = '#000000aa'; roundRect(bx - 6, by - 4, bw + 12, 34, 8); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px "PingFang TC","Microsoft JhengHei",sans-serif';
    ctx.fillText(b.name, VW / 2, by + 6);
    ctx.fillStyle = '#4a1010'; ctx.fillRect(bx, by + 14, bw, 10);
    ctx.fillStyle = b.hp <= b.maxHp / 2 ? '#ff3b3b' : '#ff9a2a'; ctx.fillRect(bx, by + 14, bw * Math.max(0, b.hp) / b.maxHp, 10);
    ctx.fillStyle = '#00000066'; for (let i = 1; i < b.maxHp; i++) ctx.fillRect(bx + bw * i / b.maxHp - 1, by + 14, 2, 10);
  }
  // 橫幅
  const bn = W.banner;
  if (bn) {
    const a = Math.min(1, bn.t / 15, (bn.dur - bn.t) / 20);
    ctx.globalAlpha = Math.max(0, a);
    ctx.fillStyle = '#000000aa'; ctx.fillRect(0, 170, VW, 100);
    ctx.font = 'bold 40px "PingFang TC","Microsoft JhengHei",sans-serif';
    ctx.fillStyle = '#b34700'; ctx.fillText(bn.title, VW / 2 + 2, 207);
    ctx.fillStyle = '#ffe066'; ctx.fillText(bn.title, VW / 2, 204);
    ctx.font = 'bold 19px "PingFang TC","Microsoft JhengHei",sans-serif';
    ctx.fillStyle = '#fff'; ctx.fillText(bn.sub, VW / 2, 247);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function render() {
  ctx.setTransform(K, 0, 0, K, 0, 0);
  if (!W) { drawTitleBG(); return; }
  drawBG();
  ctx.save();
  const sx = W.shake ? rnd(-W.shake, W.shake) : 0, sy = W.shake ? rnd(-W.shake, W.shake) : 0;
  ctx.translate(Math.round(-W.camX + sx), Math.round(-W.camY + sy));
  drawTiles();
  for (const e of W.ents) if (e.plat) drawEnt(e);
  for (const e of W.ents) if (!e.plat && !e.dead && onScreen(e, 120)) drawEnt(e);
  drawPlayer();
  drawProjectiles();
  for (const q of W.parts) { ctx.globalAlpha = clamp(q.life / q.max, 0, 1); ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 16px "PingFang TC","Microsoft JhengHei",sans-serif';
  for (const t of W.texts) { ctx.globalAlpha = clamp(t.life / 20, 0, 1); ctx.fillStyle = '#000'; ctx.fillText(t.text, t.x + 1, t.y + 1); ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y); }
  ctx.globalAlpha = 1;
  ctx.restore();
  drawWeather();
  drawHUD();
  if (W.clearing) {
    ctx.fillStyle = `rgba(255,255,255,${clamp((W.clearing - 70) / 40, 0, 0.6)})`;
    ctx.fillRect(0, 0, VW, VH);
  }
}

// 標題畫面背景：草原 + 跑動的勇者
let titleT = 0;
function drawTitleBG() {
  titleT++;
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, '#2a1a5e'); g.addColorStop(0.6, '#ff8a6a'); g.addColorStop(1, '#ffd08a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.3 * Math.sin(titleT * 0.05 + i)})`; ctx.fillRect(srand(i) * VW, srand(i + 9) * 220, 2, 2); }
  const layers = [['#5a3a7a', 0.3, 360, 40], ['#3a2a5a', 0.6, 410, 30], ['#24183a', 1, 460, 18]];
  for (const [c, sp, base, amp] of layers) {
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, VH);
    for (let x = 0; x <= VW; x += 10) ctx.lineTo(x, base + Math.sin((x + titleT * sp * 2) * 0.008) * amp);
    ctx.lineTo(VW, VH); ctx.fill();
  }
}

// ═══════════════ 主迴圈 ═══════════════
let last = performance.now(), acc = 0;
function loop(now) {
  acc += Math.min(now - last, 100); last = now;
  const step = 1000 / 60;
  while (acc >= step) {
    if (state === 'playing') update();
    acc -= step;
  }
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ═══════════════ 畫面流程 ═══════════════
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id);
  $('btnPause').disabled = !(state === 'playing' || state === 'paused');
  $('btnRestart').disabled = !(state === 'playing' || state === 'paused' || state === 'gameover');
  $('touch').style.visibility = state === 'playing' ? 'visible' : 'hidden';
}

function startGame(i) {
  Sound.init(); Sound.play('select');
  totalCoins = 0; totalTime = 0; coinHealCounter = 0;
  state = 'playing';
  loadLevel(i);
  show(null);
}
function restartLevel() {
  if (!W) return;
  Sound.init();
  totalCoins = levelStartCoins;
  state = 'playing';
  Sound.duck(false);
  loadLevel(levelIdx);
  show(null);
}
function togglePause() {
  if (state === 'playing') { state = 'paused'; Sound.duck(true); Sound.play('pause'); show('scrPause'); }
  else if (state === 'paused') { state = 'playing'; Sound.duck(false); Sound.play('pause'); show(null); last = performance.now(); }
}
function toTitle() {
  state = 'title'; W = null;
  Sound.duck(false);
  Sound.music('title');
  refreshTitle();
  show('scrTitle');
}
function gameOver() {
  state = 'gameover';
  $('overText').textContent = `在第 ${levelIdx + 1} 關「${W.def.name}」倒下了……再試一次吧！`;
  show('scrOver');
}
function levelClear() {
  totalTime += W.time;
  const sec = Math.floor(W.time / 60);
  if (levelIdx + 1 >= LEVELS.length) {
    state = 'victory';
    save.cleared = true;
    save.best = Math.max(save.best, totalCoins);
    save.unlocked = LEVELS.length;
    writeSave();
    const ts = Math.floor(totalTime / 60);
    $('winStats').innerHTML =
      `<div><b>${totalCoins}</b><small>總金幣</small></div>` +
      `<div><b>${Math.floor(ts / 60)}:${String(ts % 60).padStart(2, '0')}</b><small>總時間</small></div>` +
      `<div><b>5 / 5</b><small>擊敗魔王</small></div>` +
      `<div><b>${save.best}</b><small>最高金幣紀錄</small></div>`;
    Sound.music('title');
    Sound.play('victory');
    show('scrWin');
    return;
  }
  state = 'clear';
  save.unlocked = Math.max(save.unlocked, levelIdx + 2);
  writeSave();
  $('clearKicker').textContent = `STAGE ${levelIdx + 1} CLEAR`;
  $('clearTitle').textContent = `「${W.def.name}」過關！`;
  $('clearStats').innerHTML =
    `<div><b>${W.levelCoins}</b><small>本關金幣</small></div>` +
    `<div><b>${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</b><small>通關時間</small></div>` +
    `<div><b>${'❤'.repeat(player.hp)}</b><small>剩餘生命</small></div>` +
    `<div><b>${totalCoins}</b><small>累計金幣</small></div>`;
  $('btnNext').textContent = `下一關：${LEVELS[levelIdx + 1].name} ▶`;
  show('scrClear');
}
function nextLevel() {
  state = 'playing';
  loadLevel(levelIdx + 1);
  show(null);
}
function toggleMute() {
  Sound.init();
  Sound.setMuted(!Sound.isMuted());
  updateMuteBtn();
}
function updateMuteBtn() { $('btnMute').innerHTML = Sound.isMuted() ? '🔇<span>靜音</span>' : '🔊<span>音效</span>'; }

function refreshTitle() {
  const box = $('levelSelect');
  box.innerHTML = '';
  LEVELS.forEach((lv, i) => {
    const b = document.createElement('button');
    b.textContent = `${i + 1}. ${lv.name}`;
    b.disabled = i >= save.unlocked;
    b.title = b.disabled ? '尚未解鎖' : `從第 ${i + 1} 關開始`;
    b.addEventListener('click', () => startGame(i));
    box.appendChild(b);
  });
  $('bestLine').textContent = save.cleared ? `🏆 已通關！最高金幣紀錄：${save.best}` : `已解鎖關卡：${save.unlocked} / ${LEVELS.length}`;
}

const blurAfter = fn => e => { e.currentTarget.blur(); fn(); };
$('btnStart').addEventListener('click', blurAfter(() => startGame(0)));
$('btnPause').addEventListener('click', blurAfter(togglePause));
$('btnRestart').addEventListener('click', blurAfter(restartLevel));
$('btnMute').addEventListener('click', blurAfter(toggleMute));
$('btnResume').addEventListener('click', blurAfter(togglePause));
$('btnPauseRestart').addEventListener('click', blurAfter(restartLevel));
$('btnPauseTitle').addEventListener('click', blurAfter(toTitle));
$('btnNext').addEventListener('click', blurAfter(nextLevel));
$('btnClearTitle').addEventListener('click', blurAfter(toTitle));
$('btnRetry').addEventListener('click', blurAfter(restartLevel));
$('btnOverTitle').addEventListener('click', blurAfter(toTitle));
$('btnWinAgain').addEventListener('click', blurAfter(() => startGame(0)));
$('btnWinTitle').addEventListener('click', blurAfter(toTitle));
// 第一次互動時啟動音效（瀏覽器規定需使用者操作後才能播放聲音）
window.addEventListener('pointerdown', () => { Sound.init(); if (state === 'title') Sound.music('title'); }, { once: true });

updateMuteBtn();
refreshTitle();
Sound.music('title');
show('scrTitle');

// 測試用：網址加上 ?level=3 可直接從第 3 關開始
const qs = new URLSearchParams(location.search);
if (qs.has('level')) { const n = clamp(parseInt(qs.get('level'), 10) - 1 || 0, 0, LEVELS.length - 1); startGame(n); }

// 除錯介面（供自動化測試使用）
window.__game = { get W() { return W; }, get player() { return player; }, get state() { return state; }, kb, step: n => { for (let i = 0; i < n && state === 'playing'; i++) update(); }, startGame, nextLevel, hitBoss: () => W && W.boss && hitBoss(W.boss) };
})();
