// 勇者小米的八界冒險 — 主程式
'use strict';
(() => {
const T = TILE, VW = 960, VH = 540, H = MAP_H;
const cv = document.getElementById('game');
const mainCtx = cv.getContext('2d');
// 世界先畫在半解析度畫布，再放大成像素風格；HUD 文字則用全解析度畫，保持清晰
const low = document.createElement('canvas'); low.width = VW / 2; low.height = VH / 2;
const lowCtx = low.getContext('2d');
let ctx = lowCtx;
const wrap = document.getElementById('wrap');
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a, b) => a + Math.random() * (b - a);
const srand = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const mod = (a, m) => ((a % m) + m) % m;
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const FONT = '"PingFang TC","Microsoft JhengHei","Noto Sans TC",sans-serif';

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
let save = { unlocked: 1, best: 0, hi: 0, cleared: false };
try { Object.assign(save, JSON.parse(localStorage.getItem('adv5_save') || '{}')); } catch (e) {}
if (save.cleared) save.unlocked = Math.max(save.unlocked, 8);
const writeSave = () => { try { localStorage.setItem('adv5_save', JSON.stringify(save)); } catch (e) {} };

// ═══════════════ 輸入 ═══════════════
const kb = { l: false, r: false, j: false, a: false, d: false, p: false }, tc = { l: false, r: false, j: false, a: false, d: false, p: false };
let jumpEdge = false, atkEdge = false, dashEdge = false, poundEdge = false;
const KEYMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'j', KeyW: 'j', Space: 'j', KeyZ: 'j', KeyK: 'j', KeyX: 'a', KeyJ: 'a', KeyF: 'a', KeyC: 'd', KeyL: 'd', ShiftLeft: 'd', ShiftRight: 'd', ArrowDown: 'p', KeyS: 'p' };
window.addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;   // 正在輸入名字
  const k = KEYMAP[e.code];
  if (k) {
    e.preventDefault();
    if (k === 'j' && !kb.j) jumpEdge = true;
    if (k === 'a' && !kb.a) atkEdge = true;
    if (k === 'd' && !kb.d) dashEdge = true;
    if (k === 'p' && !kb.p) poundEdge = true;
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
window.addEventListener('blur', () => { kb.l = kb.r = kb.j = kb.a = kb.d = kb.p = false; if (state === 'playing') togglePause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') togglePause(); });

// 觸控：方向盤（左半=左、右半=右，可滑動切換）＋ 跳躍鍵 ＋ 攻擊鍵，支援多點觸控
const dpad = $('dpad'), jumpBtn = $('jumpBtn'), atkBtn = $('atkBtn'), dashBtn = $('dashBtn'), poundBtn = $('poundBtn');
const pointers = new Map();
function touchSync() {
  let l = false, r = false, j = false, a = false, d = false, pd = false;
  for (const p of pointers.values()) {
    if (p.zone === 'dpad') { if (p.side < 0) l = true; else r = true; }
    else if (p.zone === 'jump') j = true;
    else if (p.zone === 'dash') d = true;
    else if (p.zone === 'pound') pd = true;
    else a = true;
  }
  if (j && !tc.j) jumpEdge = true;
  if (a && !tc.a) atkEdge = true;
  if (d && !tc.d) dashEdge = true;
  if (pd && !tc.p) poundEdge = true;
  tc.l = l; tc.r = r; tc.j = j; tc.a = a; tc.d = d; tc.p = pd;
  dashBtn.classList.toggle('on', d); poundBtn.classList.toggle('on', pd);
  dpad.classList.toggle('l', l); dpad.classList.toggle('r', r);
  jumpBtn.classList.toggle('on', j); atkBtn.classList.toggle('on', a);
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
bindPad(dpad, 'dpad'); bindPad(jumpBtn, 'jump'); bindPad(atkBtn, 'atk'); bindPad(dashBtn, 'dash'); bindPad(poundBtn, 'pound');
let isTouch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');
window.addEventListener('touchstart', () => { isTouch = true; document.body.classList.add('touch'); }, { passive: true });
const input = () => ({ l: kb.l || tc.l, r: kb.r || tc.r, j: kb.j || tc.j, a: kb.a || tc.a });

// ═══════════════ 遊戲狀態 ═══════════════
let state = 'title';            // title | playing | paused | clear | gameover | victory
let W = null;                    // 目前關卡世界
let levelIdx = 0;
let totalCoins = 0, levelStartCoins = 0, totalTime = 0, coinHealCounter = 0;
let score = 0, levelStartScore = 0;
let freeze = 0;                  // 打擊停頓（hit-stop）
// 難度設定：普通（預設）與困難
const DIFFS = {
  normal: { name: '普通', hp: 3, heal: 100, enemy: 1.35, fire: 0.75, proj: 1.15, bossHp: 1.4, bossSpd: 0.25, star: 360, inv: 90, hearts: true, shots: 2, mult: 1, time: 240 },
  hard:   { name: '困難', hp: 2, heal: 0, enemy: 1.6, fire: 0.55, proj: 1.3, bossHp: 1.8, bossSpd: 0.5, star: 300, inv: 80, hearts: false, shots: 1, mult: 2, time: 180 },
};
let D = DIFFS[save.diff] || DIFFS.normal;
// ═══════════════ 技能與道具 ═══════════════
// 每關都有一個「技能道具」：撿到後學會新技能，之後的關卡都能使用（從選關進入時，自動擁有前面關卡的技能）
const SKILL_ORDER = ['dash', 'glide', 'boomer', 'wall', 'fire', 'pound', 'charge'];
const SKILLS = {
  dash:   { item: '疾風靴', name: '衝刺', col: '#5ad8ff', key: 'C',
            desc: '按 C / L / Shift 快速衝刺，衝刺中無敵還能撞飛怪物（空中可衝一次）', touch: '按「衝」快速衝刺，衝刺中無敵還能撞飛怪物（空中可衝一次）' },
  glide:  { item: '蝙蝠斗篷', name: '滑翔', col: '#b48aff', key: '按住跳',
            desc: '落下時按住跳躍鍵，就能張開斗篷慢慢滑翔', touch: '落下時按住「跳」，就能張開斗篷慢慢滑翔' },
  boomer: { item: '回力鏢', name: '回力鏢', col: '#ffb347', key: 'X',
            desc: '按 X 丟出回力鏢：會飛回來、穿透怪物、抵銷子彈、順手收集金幣', touch: '按「攻」丟出回力鏢：會飛回來、穿透怪物、順手收集金幣' },
  wall:   { item: '攀岩爪', name: '蹬牆跳', col: '#9fe8ff', key: '貼牆跳',
            desc: '空中往牆壁方向按住會抓牆下滑，這時按跳躍就能蹬牆跳', touch: '空中往牆壁方向按住會抓牆下滑，這時按「跳」就能蹬牆跳' },
  fire:   { item: '火焰之心', name: '火焰強化', col: '#ff6a3a', key: '被動',
            desc: '星星變火球、回力鏢著火（打魔王傷害加倍），衝刺能燒穿刺刺蝟、撞傷魔王', touch: '星星變火球、回力鏢著火（打魔王傷害加倍），衝刺能燒穿刺刺蝟、撞傷魔王' },
  pound:  { item: '隕石鐵靴', name: '重擊', col: '#c8a0ff', key: '↓',
            desc: '空中按 ↓ / S 往下猛砸：砸穿磚塊、落地震波打倒附近怪物，砸魔王頭上傷害更高', touch: '空中按「砸」往下猛砸：砸穿磚塊、落地震波打倒附近怪物，砸魔王頭上傷害更高' },
  charge: { item: '能量核心', name: '蓄力砲', col: '#5affc8', key: '按住X',
            desc: '按住 X 蓄力（勇者發光後）放開，射出巨大能量砲：穿透所有怪物、消掉子彈、轟碎磚塊，打魔王超痛', touch: '按住「攻」蓄力（勇者發光後）放開，射出巨大能量砲：穿透所有怪物、消掉子彈、轟碎磚塊，打魔王超痛' },
};
// 各關專屬的一次性道具（藏在問號磚或放在場上）
const ITEMS = {
  bag:       { name: '金幣袋', col: '#ffd84a' },
  magnet:    { name: '磁鐵', col: '#ff5a6a' },
  hourglass: { name: '沙漏', col: '#9fe8ff' },
  shield:    { name: '冰晶護盾', col: '#bfe8ff' },
  watch:     { name: '時停懷錶', col: '#ffe066' },
};
let skills = new Set();
const has = k => skills.has(k);
function syncSkillUI() { dashBtn.classList.toggle('off', !has('dash')); poundBtn.classList.toggle('off', !has('pound')); }

const STOMP_PTS = [100, 200, 400, 800, 1000, 2000, 4000, 8000];

const THEMES = {
  grass:  { plank: '#c08a4a', spike: '#d9dde6' },
  cave:   { plank: '#8b6b4a', spike: '#c9c3e6' },
  desert: { plank: '#b07a40', spike: '#5b8a3a' },
  snow:   { plank: '#9fc0d8', spike: '#e6f6ff' },
  castle: { plank: '#7a5232', spike: '#b0a8a8' },
  sky:    { plank: '#e8c060', spike: '#d8d0f0' },
  swamp:  { plank: '#7a5a3a', spike: '#a8c8a0' },
  factory:{ plank: '#8a8a9a', spike: '#c8c8d0' },
};
// 液體顏色（岩漿／毒沼）
const LIQUID = { swamp: ['#4a9a2a', '#8ad84a', '#e0ffa0', '#2f7a1e'], default: ['#ff5a1a', '#ffb02e', '#fff2a0', '#e0400e'] };

const isSolid = c => c === 'M' || c === '>' || c === '<' || c === '#' || c === '=' || c === 'K' || c === 'G' || c === 'B' || c === '%' || c === 'Q' || c === 'U' || c === 'b';

// ═══════════════ 關卡載入 ═══════════════
function loadLevel(i) {
  skills = new Set(SKILL_ORDER.slice(0, i));
  const lv = buildLevel(LEVELS[i]);
  levelIdx = i;
  W = {
    def: lv.def, theme: THEMES[lv.def.theme], grid: lv.grid, w: lv.W, arena: lv.arena, items: lv.items,
    ents: [], projs: [], shots: [], parts: [], texts: [], corpses: [], bumps: [], flyCoins: [],
    time: 0, frame: 0, camX: 0, camY: 0, shake: 0, flash: 0, coinPulse: 0,
    boss: null, bossActive: false, bossDone: !lv.arena, banner: null,
    respawn: { x: 2 * T, y: 13 * T - 30 }, levelCoins: 0, clearing: 0,
    ready: 75, go: 0, music: null, timeLimit: (D.time + (lv.def.extraTime || 0)) * 60, hurried: false, timeUp: false,
    timeStop: 0, boomer: null, magCoins: [], blasts: [],
  };
  for (const s of lv.ents) {
    const e = makeEnt(s);
    if (!e) continue;
    W.ents.push(e);
    if (e.type === 'boss') W.boss = e;
  }
  player = makePlayer(W.respawn.x, W.respawn.y);
  W.camX = 0;
  banner(lv.def.final ? `最終關・${lv.def.name}` : `第 ${i + 1} 關・${lv.def.name}`, lv.def.ice ? '小心！冰面很滑' : `打倒魔王「${lv.def.boss}」`, 110);
  levelStartCoins = totalCoins; levelStartScore = score;
  freeze = 0;
  Sound.play('ready');
  Sound.setTempo(1);
  syncSkillUI();
  syncMusic();
}

// 依目前狀況選擇背景音樂：無敵星星 > 魔王戰 > 關卡曲
function syncMusic() {
  if (!W || player.dead || W.clearing) return;
  const want = player.star > 0 ? 'star' : W.bossActive ? (W.boss.kind === 'king' ? 'final' : W.boss.phase >= 2 || W.boss.st === 'phase' ? 'boss2' : 'boss') : W.def.music;
  if (W.music !== want) { W.music = want; Sound.music(want); }
}

function banner(title, sub, dur = 150) { W.banner = { title, sub, t: 0, dur }; }

function makeEnt(s) {
  const x = s.tx * T, y = s.ty * T, bot = (s.ty + 1) * T;
  switch (s.type) {
    case 'slime': return { type: 'slime', x: x + 4, y: bot - 20, w: 24, h: 20, vx: -1 * D.enemy, vy: 0, stomp: true, shootable: true, anim: Math.random() * 6, hop: 60 + Math.random() * 120 };
    case 'spiky': return { type: 'spiky', x: x + 3, y: bot - 22, w: 26, h: 22, vx: -0.8 * D.enemy, vy: 0, stomp: false, shootable: true, anim: 0 };
    case 'frog':  return { type: 'frog', x: x + 3, y: bot - 22, w: 26, h: 22, vx: 0, vy: 0, stomp: true, shootable: true, timer: 40 + Math.random() * 60, face: -1 };
    case 'bat':   return { type: 'bat', x, y, w: 30, h: 18, bx: x, by: y, t: Math.random() * 6, stomp: true, shootable: true, swoop: 0, cool: 0 };
    case 'cannon': W.grid[s.ty][s.tx] = 'K'; return { type: 'cannon', x, y, w: T, h: T, timer: 60 + Math.random() * 60, face: -1, noHit: true };
    case 'podoboo': return { type: 'podoboo', x: x + 6, y: y + 8, w: 20, h: 22, baseY: y + 8, vy: 0, hidden: true, timer: 30 + Math.random() * 90, stomp: false };
    case 'firebar': W.grid[s.ty][s.tx] = '%'; return { type: 'firebar', cx: x + 16, cy: y + 16, n: s.n || 4, sp: (s.speed || 0.03) * D.enemy, a: Math.random() * 6, x, y, w: T, h: T, noHit: true };
    case 'move': return { type: 'move', plat: true, x, y, ox: x, oy: y, w: s.w * T, h: 14, dx: (s.dx || 0) * T, dy: (s.dy || 0) * T, sp: s.speed || 0.02, t: 0, mx: 0, my: 0, noHit: true };
    case 'fall': return { type: 'fall', plat: true, x, y, ox: x, oy: y, w: s.w * T, h: 14, st: 'idle', timer: 0, vy: 0, mx: 0, my: 0, noHit: true };
    case 'icicle': return { type: 'icicle', x: x + 8, y, w: 16, h: 26, st: 'hang', timer: 0, vy: 0, stomp: false };
    case 'crusher': return { type: 'crusher', x, y, oy: y, w: 64, h: 40, st: 'wait', timer: 40 + (s.delay || 0), vy: 0, noHit: true };
    case 'flag': return { type: 'flag', x: x + 10, y: bot - 64, w: 14, h: 64, raised: false, noHit: true, wave: 0 };
    case 'heart': if (!D.hearts && !s.fromBlock) return null; return { type: 'heart', x: x + 6, y: y + 6, w: 20, h: 20, by: y + 6, noHit: true };
    case 'star': return { type: 'star', x: x + 5, y, w: 22, h: 22, vx: 2.6, vy: 0, noHit: true };
    case 'bag': case 'magnet': case 'hourglass': case 'shield': case 'watch':
      return { type: 'item', kind: s.type, x: x + 6, y: y + 6, w: 20, h: 20, by: y + 6, noHit: true };
    case 'skill': if (skills.has(s.kind)) return null; return { type: 'skill', kind: s.kind, x: x + 4, y: y - 6, w: 24, h: 24, by: y - 6, noHit: true };
    case 'sign': return { type: 'sign', x: x + 2, y: bot - 26, w: 28, h: 26, text: s.text, touchText: s.touchText, noHit: true };
    case 'goal': return { type: 'goal', x: x + 8, y: bot - 128, w: 20, h: 128, noHit: true };
    case 'boss': return makeBoss(s.kind, x, bot);
  }
  return null;
}

// hp 以「踩頭次數」計：踩一次扣 3、星星彈扣 1
const BOSS_DEF = {
  slime:  { name: '史萊姆王', w: 76, h: 58, hp: 4 },
  bat:    { name: '暗影蝙蝠王', w: 76, h: 46, hp: 5, fly: true },
  golem:  { name: '沙岩巨像', w: 64, h: 78, hp: 5 },
  wizard: { name: '冰霜巫師', w: 42, h: 64, hp: 5 },
  dragon: { name: '熔岩炎龍', w: 104, h: 74, hp: 7 },
  king:   { name: '暗黑魔王', w: 56, h: 84, hp: 7 },
  shroom: { name: '毒蘑菇王', w: 84, h: 74, hp: 6 },
  mech:   { name: '機械巨像', w: 80, h: 92, hp: 7 },
};
function makeBoss(kind, x, bottom) {
  const d = BOSS_DEF[kind];
  return { type: 'boss', kind, name: d.name, fly: !!d.fly, w: d.w, h: d.h, hp: Math.round(d.hp * 3 * D.bossHp), maxHp: Math.round(d.hp * 3 * D.bossHp),
    x: x - d.w / 2, y: bottom - d.h, vx: 0, vy: 0, st: 'sleep', t: 0, inv: 0, hurtFlash: 0, face: -1, alpha: 1,
    onGround: false, cycle: 0, stomp: true, dead: false };
}

// ═══════════════ 玩家 ═══════════════
let player = null;
function makePlayer(x, y) {
  return { x, y, w: 22, h: 30, vx: 0, vy: 0, face: 1, onGround: true, coyote: 0, jumpBuf: 0, jumping: false, canDouble: true,
    hp: D.hp, inv: 0, riding: null, anim: 0, dead: false, deadT: 0, sx: 1, sy: 1, spin: 0, combo: 0,
    shotCd: 0, throwT: 0, star: 0, blink: 0,
    dashT: 0, dashCd: 0, wallLock: 0, airDash: true, dashHit: false, grace: 0, wallDir: 0, wallSide: 0, wallT: 0, gliding: false, shield: false, magnet: 0, pounding: 0, charge: 0 };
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
    for (let tx = l; tx <= r; tx++) if (isSolid(tile(tx, ty))) { b.y = (ty + 1) * T; b.vy = 0; hitHead = ty; break; }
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
function dust(x, y, n = 5, dir = 0) {
  for (let i = 0; i < n; i++) W.parts.push({ x: x + rnd(-6, 6), y: y - 2, vx: rnd(-1.2, 1.2) + dir, vy: -rnd(0.3, 1.4), g: 0.02, life: 18 + Math.random() * 10, max: 28, color: '#ffffffcc', size: rnd(4, 8), puff: true });
}
function ring(x, y, color = '#ffffff') {
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; W.parts.push({ x, y, vx: Math.cos(a) * 3, vy: Math.sin(a) * 1.5, g: 0, life: 16, max: 16, color, size: 5 }); }
}
function floatText(x, y, text, color = '#ffe066', big = false) { W.texts.push({ x, y, text, color, life: 55, big }); }
function addScore(n, x, y, color) { n *= D.mult; score += n; if (x !== undefined) floatText(x, y, String(n), color || '#ffffff'); }

// ═══════════════ 傷害與死亡 ═══════════════
function hurt(src, amount = 1) {
  const p = player;
  if (p.inv > 0 || p.star > 0 || p.dead || W.clearing || p.dashT > 0 || p.grace > 0) return;
  if (p.shield) {
    p.shield = false; p.inv = 60;
    Sound.play('shield'); W.shake = 5; freeze = 4;
    burst(p.x + p.w / 2, p.y + p.h / 2, '#bfe8ff', 22, 4);
    floatText(p.x - 20, p.y - 20, '護盾擋下了！', '#bfe8ff', true);
    return;
  }
  p.hp -= amount;
  p.inv = D.inv;
  const dir = src ? Math.sign((p.x + p.w / 2) - (src.x + (src.w || 0) / 2)) || -p.face : -p.face;
  p.vx = dir * 4.5; p.vy = -6.5; p.combo = 0;
  W.shake = 9; freeze = 6; W.flash = 4;
  Sound.play('hurt');
  burst(p.x + p.w / 2, p.y + p.h / 2, '#ff5a5a', 14, 3.5);
  if (p.hp <= 0) killPlayer();
}
function fallDamage() {
  const p = player;
  if (p.dead) return;
  p.hp -= 1;
  Sound.play('hurt');
  if (p.hp <= 0) { p.hp = 0; killPlayer(true); return; }
  if (W.bossActive && W.arena) { p.x = (W.arena.x0 + 2) * T; p.y = 13 * T - p.h; }
  else { p.x = W.respawn.x; p.y = W.respawn.y; }
  p.vx = 0; p.vy = 0; p.inv = D.inv + 20; p.riding = null; p.combo = 0; p.pounding = 0; p.charge = 0;
  W.shake = 6;
}
function killPlayer(fell) {
  const p = player;
  p.dead = true; p.deadT = 0; p.vx = 0; p.vy = fell ? -14 : -10; p.star = 0;
  if (fell) p.y = Math.min(p.y, W.camY + VH - 10);
  freeze = 20;
  Sound.stopMusic();
  Sound.play('gameover');
}

// 打倒一般怪物：mode = 'flat'（踩扁）或 'flip'（翻倒掉出畫面）
function killEnemy(e, mode, pts, fromX) {
  if (e.dead) return;
  e.dead = true;
  if (e.type === 'wclone') { floatText(e.x, e.y - 20, '假的！', '#cfefff', true); burst(e.x + e.w / 2, e.y + e.h / 2, '#cfefff', 16, 3); addScore(pts, e.x, e.y - 6); return; }
  const c = Object.assign({}, e, { mode, t: 0, vx: mode === 'flip' ? (Math.sign((e.x + e.w / 2) - (fromX ?? e.x)) || 1) * 2 : 0, vy: mode === 'flip' ? -7 : 0 });
  W.corpses.push(c);
  addScore(pts, e.x, e.y - 6);
  burst(e.x + e.w / 2, e.y + e.h / 2, '#ffffff', 8, 3, 0.1, 4);
}

// ═══════════════ 主更新 ═══════════════
function update() {
  W.frame++;
  const p = player;
  if (W.flash > 0) W.flash--;
  if (W.coinPulse > 0) W.coinPulse--;
  updateFx();

  if (p.dead) {
    p.deadT++;
    if (p.deadT > 25) { p.vy += 0.5; p.y += p.vy; }
    if (W.banner) W.banner.t++;
    if (p.deadT > 120) gameOver();
    return;
  }

  if (W.banner) { W.banner.t++; if (W.banner.t > W.banner.dur) W.banner = null; }
  if (W.go > 0) W.go--;
  // READY…GO! 開場：怪物與玩家都先不動
  if (W.ready > 0) {
    W.ready--;
    p.blink++;
    if (W.ready === 0) { W.go = 45; Sound.play('go'); }
    updateCamera(true);
    return;
  }
  if (!W.clearing && !p.dead) {
    W.time++;
    // 限時通關
    const left = W.timeLimit - W.time;
    if (left <= 1800 && !W.hurried) {
      W.hurried = true; Sound.setTempo(1.25); Sound.play('hurry');
      banner('快沒時間了！', '剩下 30 秒', 120);
    } else if (left > 1800 && W.hurried) { W.hurried = false; Sound.setTempo(1); }
    if (left > 0 && left <= 600 && left % 60 === 0) Sound.play('tick2');
    if (left <= 0) {
      W.timeUp = true; Sound.setTempo(1);
      banner('時間到！', '勇者來不及了……', 200);
      floatText(p.x - 20, p.y - 20, '時間到！', '#ff5a5a', true);
      player.hp = 0; killPlayer(false);
      return;
    }
  }

  if (W.timeStop > 0 && --W.timeStop === 0) Sound.play('unfreeze');
  for (const e of W.ents) if (e.plat) updatePlatform(e);
  if (p.riding) {
    const r = p.riding;
    const sv = p.vx; p.vx = r.mx; moveX(p); p.vx = sv;   // 跟著平台移動（會被牆擋住）
    p.y = r.y - p.h;
  }

  updatePlayer();
  for (const e of W.ents) if (!e.dead && !e.plat) updateEnt(e);
  updateShots();
  updateBoomer();
  updateBlasts();
  if (W.timeStop <= 0) updateProjectiles();
  W.ents = W.ents.filter(e => !e.dead || e.type === 'boss');

  if (W.arena && !W.bossActive && !W.bossDone && p.x > (W.arena.x0 + 1.5) * T) startBoss();
  updateCamera(false);

  if (W.clearing) {
    W.clearing++;
    if (W.clearing > 110) levelClear();
  }
}

function updateCamera(instant) {
  const p = player;
  let tx;
  if (W.bossActive) tx = ((W.arena.x0 + W.arena.x1 + 1) / 2) * T - VW / 2;
  else tx = p.x + p.w / 2 - VW / 2 + p.face * 70;
  tx = clamp(tx, 0, W.w * T - VW);
  W.camX += (tx - W.camX) * (instant ? 1 : W.bossActive ? 0.06 : 0.1);
  W.camX = clamp(W.camX, 0, W.w * T - VW);
  W.camY = clamp(p.y - VH * 0.55, 0, H * T - VH);
  if (W.shake > 0) { W.shake *= 0.88; if (W.shake < 0.3) W.shake = 0; }
}

function updateFx() {
  for (const q of W.parts) { q.vy += q.g; q.x += q.vx; q.y += q.vy; q.life--; }
  W.parts = W.parts.filter(q => q.life > 0);
  if (W.parts.length > 700) W.parts.splice(0, W.parts.length - 700);
  for (const t of W.texts) { t.y -= 0.9; t.life--; }
  W.texts = W.texts.filter(t => t.life > 0);
  for (const b of W.bumps) b.t++;
  W.bumps = W.bumps.filter(b => b.t < 12);
  for (const c of W.flyCoins) c.t++;
  W.flyCoins = W.flyCoins.filter(c => { if (c.t >= 24) { W.coinPulse = 8; return false; } return true; });
  for (const c of W.corpses) {
    c.t++;
    if (c.mode === 'flip') { c.vy += 0.5; c.x += c.vx; c.y += c.vy; }
  }
  W.corpses = W.corpses.filter(c => c.mode === 'flip' ? c.y < H * T + 80 : c.t < 26);
}

function updatePlayer() {
  const p = player, inp = input(), ice = W.def.ice;
  if (jumpEdge) p.jumpBuf = 8;
  jumpEdge = false;
  const wantShot = atkEdge; atkEdge = false;
  const wantDash = dashEdge; dashEdge = false;
  const wantPound = poundEdge; poundEdge = false;
  if (p.dashCd > 0) p.dashCd--;
  if (p.grace > 0) p.grace--;
  if (p.jumpBuf > 0) p.jumpBuf--;
  if (p.inv > 0) p.inv--;
  if (p.shotCd > 0) p.shotCd--;
  if (p.throwT > 0) p.throwT--;
  if (p.spin > 0) p.spin--;
  p.blink++;
  if (p.star > 0) {
    p.star--;
    if (W.frame % 3 === 0) W.parts.push({ x: p.x + rnd(0, p.w), y: p.y + rnd(0, p.h), vx: 0, vy: -0.5, g: 0, life: 18, max: 18, color: ['#ffe066', '#ffffff', '#ff9ec0', '#7ac8ff'][W.frame % 4], size: 4 });
    if (p.star === 0) syncMusic();
  }
  p.sx += (1 - p.sx) * 0.22; p.sy += (1 - p.sy) * 0.22;
  const wasGround = p.onGround, fallSpeed = p.vy;

  if (W.clearing) {
    p.vx = 2.2; p.face = 1;
  } else {
    const dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    // 衝刺
    if (wantDash && has('dash') && !p.pounding && p.dashCd <= 0 && p.dashT <= 0 && (p.onGround || p.airDash)) {
      if (!p.onGround) p.airDash = false;
      if (dir) p.face = dir;
      p.dashT = 12; p.dashCd = 34; p.dashHit = false; p.vy = 0; p.jumping = false; p.riding = null;
      p.sx = 1.35; p.sy = 0.75;
      Sound.play('dash'); W.shake = 2;
      dust(p.x + p.w / 2, p.y + p.h, 4, -p.face);
    }
    // 重擊：空中按 ↓ → 停頓一下再往下猛砸
    if (wantPound && has('pound') && !p.onGround && !p.pounding && p.dashT <= 0) {
      p.pounding = 1; p.vx = 0; p.vy = 0; p.jumping = false; p.bounceUp = false; p.spin = 0;
      p.sx = 0.8; p.sy = 1.2;
      Sound.play('poundUp');
    }
  }
  if (p.pounding && !W.clearing) {
    if (p.pounding < 9) { p.pounding++; p.vx = 0; p.vy = 0; p.spin = 0; }
    else {
      p.vx = 0; p.vy = 17; p.sx = 0.75; p.sy = 1.3;
      if (W.frame % 2 === 0) W.parts.push({ x: p.x + rnd(0, p.w), y: p.y, vx: 0, vy: -2, g: 0, life: 12, max: 12, color: ['#c8a0ff', '#ffffff'][W.frame % 4 >> 1], size: rnd(4, 7) });
    }
  }
  if (p.pounding) {
    // 重擊中：不能移動
  } else if (p.dashT > 0 && !W.clearing) {
    p.dashT--;
    p.vx = p.face * 10.5; p.vy = 0;
    const fire = has('fire');
    for (let i = 0; i < 2; i++) W.parts.push({ x: p.x + p.w / 2 - p.face * 8, y: p.y + rnd(4, p.h - 4), vx: -p.face * rnd(0.5, 2), vy: rnd(-0.3, 0.3), g: 0, life: 14, max: 14, color: fire ? ['#ff6a3a', '#ffd84a'][i] : ['#9fe8ff', '#ffffff'][i], size: rnd(4, 7) });
    p.ghosts = p.ghosts || [];
    if (p.dashT % 3 === 0) p.ghosts.push({ x: p.x, y: p.y, face: p.face, life: 12 });
    if (p.dashT === 0) { p.vx = p.face * 4.4; p.grace = 10; }
  } else if (!W.clearing) {
    if (p.wallLock > 0) p.wallLock--;
    const dir = p.wallLock > 0 ? 0 : (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    const onIce = ice && p.onGround;
    const acc = p.onGround ? (onIce ? 0.14 : 0.75) : 0.5;
    const max = 4.4;
    if (dir) {
      if (p.onGround && Math.sign(p.vx) === -dir && Math.abs(p.vx) > 2.5 && W.frame % 3 === 0) dust(p.x + p.w / 2, p.y + p.h, 1, -dir); // 急轉彎煙塵
      p.vx += dir * acc;
      p.vx = clamp(p.vx, -max, max);
      p.face = dir;
    } else {
      p.vx *= p.onGround ? (onIce ? 0.975 : 0.72) : 0.93;
      if (Math.abs(p.vx) < 0.05) p.vx = 0;
    }
    // 跳躍（含土狼時間、預輸入、二段跳）
    if (p.jumpBuf > 0) {
      if (p.onGround || p.coyote > 0) {
        p.vy = -11; p.jumping = true; p.onGround = false; p.coyote = 0; p.jumpBuf = 0; p.riding = null; p.canDouble = true;
        p.sx = 0.7; p.sy = 1.35;
        Sound.play('jump');
        dust(p.x + p.w / 2, p.y + p.h, 4);
      } else if (p.wallT > 0 && has('wall')) {      // 蹬牆跳
        p.vy = -11; p.vx = -p.wallSide * 5.6; p.face = -p.wallSide; p.wallLock = 9;
        p.jumping = true; p.jumpBuf = 0; p.wallT = 0; p.canDouble = true; p.airDash = true;
        p.sx = 0.75; p.sy = 1.3;
        Sound.play('walljump');
        dust(p.x + (p.wallSide > 0 ? p.w : 0), p.y + p.h / 2, 4, -p.wallSide);
      } else if (p.canDouble) {
        p.vy = -9.6; p.jumping = true; p.canDouble = false; p.jumpBuf = 0; p.spin = 22;
        p.sx = 0.75; p.sy = 1.3;
        Sound.play('jump2');
        ring(p.x + p.w / 2, p.y + p.h, '#ffffffcc');
      }
    }
    // 蓄力砲：按住攻擊鍵蓄力，放開發射
    if (has('charge')) {
      if (inp.a) {
        p.charge++;
        if (p.charge > 12 && p.charge < CHARGE_FULL && W.frame % 2 === 0) {
          const a = rnd(0, 7), r = rnd(26, 38);
          W.parts.push({ x: p.x + p.w / 2 + Math.cos(a) * r, y: p.y + p.h / 2 + Math.sin(a) * r, vx: -Math.cos(a) * r / 10, vy: -Math.sin(a) * r / 10, g: 0, life: 10, max: 10, color: '#5affc8', size: 3 });
        }
        if (p.charge === CHARGE_FULL) { Sound.play('charged'); ring(p.x + p.w / 2, p.y + p.h / 2, '#5affc8'); }
      } else {
        if (p.charge >= CHARGE_FULL) fireBlast();
        p.charge = 0;
      }
    }
    // 丟星星
    if (wantShot && p.shotCd <= 0) {
      if (has('boomer') && !W.boomer) {
        p.shotCd = 12; p.throwT = 10;
        W.boomer = { x: p.x + p.w / 2 - 9 + p.face * 10, y: p.y + 6, w: 18, h: 18, vx: p.face * 9.5, sp: 3, t: 0, back: false, rot: 0, hit: new Set(), fire: has('fire') };
        Sound.play('boomer');
      } else if (W.shots.length < D.shots) {
        p.shotCd = 12; p.throwT = 10;
        W.shots.push({ x: p.x + p.w / 2 - 7 + p.face * 10, y: p.y + 6, w: 14, h: 14, vx: p.face * 7.5 + p.vx * 0.25, vy: -1.5, life: 110, rot: 0, bounces: 0, fire: has('fire') });
        Sound.play(has('fire') ? 'fireball' : 'throw');
      }
    }
  }
  let g = 0.6;
  if (p.vy < 0) g = ((inp.j && p.jumping) || p.bounceUp) ? 0.5 : 1.1;
  if (p.dashT > 0 || p.pounding) g = 0;
  p.vy = p.pounding ? p.vy : Math.min(p.vy + g, 11.5);
  if (p.vy >= 0) { p.jumping = false; p.bounceUp = false; }
  // 蹬牆：空中往牆壁方向按住 → 抓牆下滑
  p.wallDir = 0;
  if (has('wall') && !p.onGround && p.vy > 0 && p.dashT <= 0 && !p.pounding && !W.clearing) {
    const dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    if (dir && touchingWall(p, dir)) {
      p.wallDir = dir; p.wallSide = dir; p.wallT = 7; p.face = dir;
      if (p.vy > 2.2) p.vy = 2.2;
      if (W.frame % 5 === 0) dust(p.x + (dir > 0 ? p.w : 0), p.y + p.h - 4, 1, 0);
    }
  }
  if (!p.wallDir && p.wallT > 0) p.wallT--;
  // 滑翔：落下時按住跳躍
  p.gliding = false;
  if (has('glide') && inp.j && !p.onGround && p.vy > 1.6 && p.dashT <= 0 && !p.pounding && !p.wallDir && !W.clearing) {
    p.vy = 1.6; p.gliding = true;
    if (W.frame % 6 === 0) W.parts.push({ x: p.x + p.w / 2 + rnd(-14, 14), y: p.y - 4, vx: 0, vy: -0.6, g: 0, life: 16, max: 16, color: '#d8c4ff', size: 3 });
  }

  moveX(p);
  if (p.pounding >= 9) poundBricks(p);
  const prevBottom = p.y + p.h;
  const head = moveY(p);
  if (head !== false) bumpFromBelow(head);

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
  if (p.onGround && p.pounding >= 9) poundLand();
  else if (p.onGround) p.pounding = 0;
  if (p.onGround) {
    p.coyote = 6; p.canDouble = true; p.airDash = true;
    if (!wasGround) {                               // 落地：壓扁＋煙塵
      p.combo = 0;
      if (fallSpeed > 4) { p.sx = 1.3; p.sy = 0.72; dust(p.x + p.w / 2, p.y + p.h, 5); Sound.play('land'); }
    }
    if (Math.abs(p.vx) > 3.5 && W.frame % 9 === 0) dust(p.x + p.w / 2 - p.face * 8, p.y + p.h, 1, -p.face * 0.5);
  } else if (p.coyote > 0) p.coyote--;
  p.anim += Math.abs(p.vx) * 0.11;

  // 彈跳蘑菇與輸送帶（看腳下的方塊）
  if (p.onGround && !p.riding) {
    const fy = Math.floor((p.y + p.h + 1) / T);
    const fl = tile(Math.floor((p.x + 3) / T), fy), fr = tile(Math.floor((p.x + p.w - 3) / T), fy);
    if (fl === 'M' || fr === 'M') {
      p.vy = p.poundBoost ? -19 : -15; p.jumping = true; p.onGround = false; p.canDouble = true; p.airDash = true; p.coyote = 0; p.jumpBuf = 0; p.bounceUp = true;
      p.sx = 0.7; p.sy = 1.4;
      Sound.play('boing');
      const mx = (fl === 'M' ? Math.floor((p.x + 3) / T) : Math.floor((p.x + p.w - 3) / T));
      W.bumps.push({ tx: mx, ty: fy, t: 0 });
      burst(p.x + p.w / 2, p.y + p.h, '#ff8a9a', 6, 2);
    } else {
      const cv = (fl === '>' || fr === '>') ? 1 : (fl === '<' || fr === '<') ? -1 : 0;
      if (cv && !W.clearing) { const sv = p.vx; p.vx = cv * 2.3; moveX(p); p.vx = sv; }
    }
  }
  p.poundBoost = false;
  // 衝刺殘影
  if (p.ghosts) { for (const gh of p.ghosts) gh.life--; p.ghosts = p.ghosts.filter(gh => gh.life > 0); }
  // 磁鐵：把附近的金幣吸過來
  if (p.magnet > 0) {
    p.magnet--;
    if (W.frame % 3 === 0) {
      const cx = Math.floor((p.x + p.w / 2) / T), cy = Math.floor((p.y + p.h / 2) / T);
      for (let ty = cy - 4; ty <= cy + 4; ty++) for (let tx = cx - 6; tx <= cx + 6; tx++)
        if (tile(tx, ty) === 'C') { W.grid[ty][tx] = ' '; W.magCoins.push({ x: tx * T + 16, y: ty * T + 16, t: 0 }); }
    }
  }
  for (const c of W.magCoins) {
    c.t++;
    const dx = p.x + p.w / 2 - c.x, dy = p.y + p.h / 2 - c.y, d = Math.hypot(dx, dy) || 1, sp = Math.min(14, 2 + c.t * 0.5);
    if (d < sp + 8) { c.done = true; addCoins(1, c.x, c.y); }
    else { c.x += dx / d * sp; c.y += dy / d * sp; }
  }
  if (W.magCoins.length) W.magCoins = W.magCoins.filter(c => !c.done);

  // 地形陷阱與道具
  const l = Math.floor(p.x / T), r = Math.floor((p.x + p.w - 0.01) / T);
  const t0 = Math.floor(p.y / T), t1 = Math.floor((p.y + p.h - 0.01) / T);
  for (let ty = t0; ty <= t1; ty++) for (let tx = l; tx <= r; tx++) {
    const c = tile(tx, ty);
    if (c === 'C') {
      W.grid[ty][tx] = ' ';
      addCoins(1, tx * T + 16, ty * T + 16);
    } else if (c === '^') {
      if (overlap(p, { x: tx * T + 4, y: ty * T + 14, w: 24, h: 18 })) { hurt({ x: p.x + p.w / 2 + p.face, w: 0 }); if (!p.dead && p.star <= 0) p.vy = -8; }
    } else if (c === 'v') {
      if (overlap(p, { x: tx * T + 4, y: ty * T, w: 24, h: 18 })) { hurt({ x: p.x + p.w / 2 + p.face, w: 0 }); if (!p.dead && p.star <= 0) p.vy = 2; }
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

// 從下方頂到磚塊
function bumpFromBelow(ty) {
  const p = player;
  const cx = Math.floor((p.x + p.w / 2) / T);
  const cands = [cx, Math.floor(p.x / T), Math.floor((p.x + p.w - 0.01) / T)];
  let tx = cands.find(x => { const c = tile(x, ty); return c === 'Q' || c === 'b'; });
  if (tx === undefined) tx = cx;
  const c = tile(tx, ty);
  // 頂到磚塊時，站在上面的怪物會被撞飛
  for (const e of W.ents) {
    if (e.dead || !e.shootable || e.type === 'bat') continue;
    if (Math.abs((e.y + e.h) - ty * T) < 4 && e.x + e.w > tx * T - 4 && e.x < tx * T + T + 4) killEnemy(e, 'flip', 100, tx * T + 16);
  }
  if (c === 'Q') {
    W.grid[ty][tx] = 'U';
    W.bumps.push({ tx, ty, t: 0 });
    let item = W.items[tx + ',' + ty] || 'coin';
    if (item === 'heart' && !D.hearts) item = 'coin';
    if (item === 'coin') {
      addCoins(1, tx * T + 16, ty * T - 10);
      W.corpses.push({ type: 'coinpop', mode: 'flip', x: tx * T + 6, y: ty * T - 26, w: 20, h: 26, vx: 0, vy: -9, t: 0 });
      addScore(200, tx * T + 4, ty * T - 30, '#ffe066');
    } else {
      const e = makeEnt({ type: item, tx, ty: ty - 1, fromBlock: true });
      e.emerge = 32; e.y = ty * T + 4;
      if (e.by !== undefined) e.by = (ty - 1) * T + 6;
      W.ents.push(e);
      Sound.play('sprout');
    }
    Sound.play('bump');
  } else if (c === 'b') {
    W.grid[ty][tx] = ' ';
    Sound.play('brick');
    W.shake = 4; freeze = 2;
    const pal = { grass: '#cc6c3a', cave: '#7462b4', desert: '#dea660', snow: '#acd8f6', castle: '#744840', sky: '#e8c060', swamp: '#6a5a3e', factory: '#b07a2a' }[W.def.theme];
    for (const [dx, dy, vx, vy] of [[0, 0, -2.5, -9], [16, 0, 2.5, -9], [0, 16, -2, -6], [16, 16, 2, -6]])
      W.parts.push({ x: tx * T + dx + 8, y: ty * T + dy + 8, vx, vy, g: 0.45, life: 70, max: 70, color: pal, size: 12, chunk: true });
    addScore(50, tx * T + 4, ty * T);
  } else {
    W.bumps.push({ tx, ty, t: 6 });
    Sound.play('bump');
  }
}

function addCoins(n, x, y) {
  totalCoins += n; W.levelCoins += n; coinHealCounter += n;
  score += 10 * n * D.mult;
  Sound.play('coin');
  burst(x, y, '#ffd84a', 6, 2, 0.1, 3);
  W.flyCoins.push({ sx: x - W.camX, sy: y - W.camY, t: 0 });
  if (D.heal && coinHealCounter >= D.heal) {
    coinHealCounter -= D.heal;
    if (player.hp < D.hp) { player.hp++; floatText(player.x, player.y - 10, '+1 ❤', '#ff7a9a', true); Sound.play('heart'); }
  }
}

function touchingWall(b, dir) {
  const x = dir > 0 ? b.x + b.w + 1 : b.x - 1, tx = Math.floor(x / T);
  return isSolid(tile(tx, Math.floor((b.y + 6) / T))) && isSolid(tile(tx, Math.floor((b.y + b.h - 6) / T)));
}

function useItem(e) {
  const p = player, it = ITEMS[e.kind], cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  Sound.play('powerup');
  burst(cx, cy, it.col, 16, 3.5);
  ring(cx, cy, it.col);
  addScore(500);
  switch (e.kind) {
    case 'bag':
      for (let i = 0; i < 10; i++) addCoins(1, cx + rnd(-24, 24), cy + rnd(-24, 8));
      floatText(cx - 30, cy - 30, '金幣袋 +10', '#ffd84a', true); break;
    case 'magnet':
      p.magnet = 15 * 60;
      floatText(cx - 40, cy - 30, '磁鐵：吸金幣 15 秒', '#ff9aa6', true); break;
    case 'hourglass':
      W.timeLimit += 30 * 60;
      floatText(cx - 30, cy - 30, '沙漏 +30 秒', '#9fe8ff', true); break;
    case 'shield':
      p.shield = true;
      floatText(cx - 40, cy - 30, '護盾：擋下一次傷害', '#bfe8ff', true); break;
    case 'watch':
      W.timeStop = 5 * 60; W.flash = 4; W.shake = 4;
      Sound.play('freeze');
      floatText(cx - 40, cy - 30, '時間暫停 5 秒！', '#ffe066', true); break;
  }
}

function learnSkill(e) {
  const k = e.kind, sk = SKILLS[k];
  skills.add(k);
  syncSkillUI();
  Sound.play('skill');
  freeze = 12; W.flash = 5; W.shake = 5;
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  ring(cx, cy, sk.col); burst(cx, cy, sk.col, 26, 4.5); burst(cx, cy, '#ffffff', 12, 3);
  floatText(cx - 40, cy - 40, `${sk.item}！`, sk.col, true);
  banner(`學會新技能：${sk.name}！`, isTouch ? sk.touch : sk.desc, 260);
  addScore(1000);
}

// ═══════════════ 重擊 ═══════════════
function breakBrick(tx, ty) {
  W.grid[ty][tx] = ' ';
  const pal = { grass: '#cc6c3a', cave: '#7462b4', desert: '#dea660', snow: '#acd8f6', castle: '#744840', sky: '#e8c060', swamp: '#6a5a3e', factory: '#b07a2a' }[W.def.theme];
  for (const [dx, dy, vx, vy] of [[0, 0, -2.5, -7], [16, 0, 2.5, -7], [0, 16, -2, -4], [16, 16, 2, -4]])
    W.parts.push({ x: tx * T + dx + 8, y: ty * T + dy + 8, vx, vy, g: 0.45, life: 70, max: 70, color: pal, size: 12, chunk: true });
  addScore(50, tx * T + 4, ty * T);
  Sound.play('brick');
}
// 往下砸時，腳下的磚塊直接砸碎（? 磚會被撞出道具）
function poundBricks(p) {
  const ty = Math.floor((p.y + p.h + p.vy) / T);
  if (ty <= Math.floor((p.y + p.h - 1) / T)) return;
  for (const tx of new Set([Math.floor((p.x + 2) / T), Math.floor((p.x + p.w - 2) / T)])) {
    const c = tile(tx, ty);
    if (c === 'b') { breakBrick(tx, ty); W.shake = 5; freeze = 2; }
  }
}
function poundLand() {
  const p = player, cx = p.x + p.w / 2, fy = p.y + p.h;
  p.pounding = 0; p.poundBoost = true;
  p.sx = 1.5; p.sy = 0.6;
  W.shake = 9; freeze = 4;
  Sound.play('pound');
  ring(cx, fy, '#c8a0ff'); dust(cx, fy, 8);
  for (const d of [-1, 1]) for (let i = 0; i < 6; i++)
    W.parts.push({ x: cx + d * i * 14, y: fy - 4, vx: d * rnd(2, 5), vy: -rnd(1, 4), g: 0.2, life: 22, max: 22, color: i % 2 ? '#c8a0ff' : '#ffffff', size: rnd(4, 7) });
  // 腳下的 ? 磚：撞出道具
  const ty = Math.floor((fy + 2) / T);
  for (const tx of new Set([Math.floor((p.x + 2) / T), Math.floor((p.x + p.w - 2) / T)])) if (tile(tx, ty) === 'Q') popBlockUp(tx, ty);
  // 震波：打倒附近地上的怪物，魔王在旁邊也會受傷
  for (const e of W.ents) {
    if (e.dead || e.noHit) continue;
    const ex = e.x + e.w / 2, dx = Math.abs(ex - cx), dy = Math.abs(e.y + e.h - fy);
    if (e.type === 'boss') {
      if (e.st === 'sleep' || e.st === 'dying' || e.st === 'phase' || e.ghost) continue;
      if (dx < e.w / 2 + 70 && dy < 24 && e.inv <= 0) hitBoss(e, 1);
    } else if (e.shootable && dx < 100 && dy < 40) {
      p.combo++;
      killEnemy(e, 'flip', STOMP_PTS[Math.min(p.combo - 1, 7)], cx);
      Sound.play('kill');
    }
  }
}
// 從上面砸 ? 磚：道具往上冒出來
function popBlockUp(tx, ty) {
  W.grid[ty][tx] = 'U';
  W.bumps.push({ tx, ty, t: 0 });
  let item = W.items[tx + ',' + ty] || 'coin';
  if (item === 'heart' && !D.hearts) item = 'coin';
  if (item === 'coin') { addCoins(1, tx * T + 16, ty * T - 10); addScore(200, tx * T + 4, ty * T - 30, '#ffe066'); }
  else {
    const e = makeEnt({ type: item, tx: tx + (player.x + player.w / 2 < tx * T + 16 ? 1 : -1), ty: ty - 1, fromBlock: true });
    if (e) { W.ents.push(e); Sound.play('sprout'); }
  }
  Sound.play('bump');
}

// ═══════════════ 蓄力砲 ═══════════════
const CHARGE_FULL = 40;
function fireBlast() {
  const p = player, fire = has('fire');
  W.blasts.push({ x: p.x + p.w / 2 - 18 + p.face * 16, y: p.y + p.h / 2 - 18, w: 36, h: 36, vx: p.face * 9, life: 70, hit: new Set(), t: 0 });
  p.throwT = 14; p.vx -= p.face * 3;
  p.sx = 1.25; p.sy = 0.8;
  W.shake = 5;
  Sound.play('blast');
  burst(p.x + p.w / 2 + p.face * 20, p.y + p.h / 2, '#5affc8', 10, 3);
}
function updateBlasts() {
  for (const s of W.blasts) {
    s.t++; s.life--;
    s.x += s.vx;
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    if (W.frame % 1 === 0) W.parts.push({ x: cx - Math.sign(s.vx) * 14, y: cy + rnd(-12, 12), vx: -Math.sign(s.vx) * rnd(0.5, 2), vy: 0, g: 0, life: 14, max: 14, color: ['#5affc8', '#ffffff', '#2ad8a8'][s.t % 3], size: rnd(4, 8) });
    // 牆：磚塊轟碎，其他牆就爆炸消失
    const tx = Math.floor((cx + Math.sign(s.vx) * 16) / T);
    for (const ty of [Math.floor((s.y + 4) / T), Math.floor(cy / T), Math.floor((s.y + s.h - 4) / T)]) {
      const c = tile(tx, ty);
      if (c === 'b') breakBrick(tx, ty);
      else if (c === 'Q') popBlockUp(tx, ty);
      else if (isSolid(c) && s.life > 0) { s.life = 0; burst(cx, cy, '#5affc8', 16, 4); Sound.play('bump'); W.shake = 4; }
    }
    if (s.x < W.camX - 60 || s.x > W.camX + VW + 60) s.life = 0;
    if (s.life <= 0) continue;
    // 穿透所有怪物（刺刺蝟、火球也打得倒）
    for (const e of W.ents) {
      if (e.dead || s.hit.has(e) || !overlap(s, e)) continue;
      if (e.type === 'boss') {
        if (e.st === 'sleep' || e.st === 'dying' || e.ghost || e.st === 'phase' || e.inv > 0) continue;   // 無敵中：穿過去，之後還能再打到
        s.hit.add(e);
        burst(cx, cy, '#5affc8', 14, 4);
        hitBoss(e, has('fire') ? 4 : 3);
      } else if (e.shootable) {
        s.hit.add(e);
        killEnemy(e, 'flip', 200, s.x);
        Sound.play('kill'); freeze = 2;
      }
    }
    // 消掉敵人的子彈
    for (const q of W.projs) {
      if (q.life <= 0 || q.kind.endsWith('wave')) continue;
      if (Math.abs(q.x - cx) < q.r + 18 && Math.abs(q.y - cy) < q.r + 18) { q.life = 0; burst(q.x, q.y, '#ffffff', 6, 2); addScore(50, q.x, q.y); }
    }
  }
  W.blasts = W.blasts.filter(s => s.life > 0);
}
function drawBlasts() {
  for (const s of W.blasts) {
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2, d = Math.sign(s.vx), pulse = Math.sin(s.t * 0.8) * 2;
    ctx.fillStyle = '#5affc833'; ctx.beginPath(); ctx.ellipse(cx - d * 10, cy, 34, 22 + pulse, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#2a1a3a'; ctx.beginPath(); ctx.arc(cx, cy, 20 + pulse, 0, 7); ctx.fill();
    ctx.fillStyle = '#2ad8a8'; ctx.beginPath(); ctx.arc(cx, cy, 18 + pulse, 0, 7); ctx.fill();
    ctx.fillStyle = '#9affe0'; ctx.beginPath(); ctx.arc(cx + d * 2, cy, 12, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx + d * 4, cy - 2, 6, 0, 7); ctx.fill();
  }
}

// 回力鏢：飛出去再飛回勇者手上，途中穿透怪物、收集金幣、抵銷子彈
function updateBoomer() {
  const b = W.boomer;
  if (!b) return;
  const p = player;
  b.t++; b.rot += 0.55;
  if (!b.back) {
    b.x += b.vx;
    b.vx -= Math.sign(b.vx) * 0.22;
    b.y += (p.y + 6 - b.y) * 0.04;
    if (Math.abs(b.vx) < 0.6 || isSolid(tile(Math.floor((b.x + 9 + Math.sign(b.vx) * 9) / T), Math.floor((b.y + 9) / T)))) {
      b.back = true; b.hit.clear();
    }
  } else {
    const dx = p.x + p.w / 2 - (b.x + 9), dy = p.y + p.h / 2 - (b.y + 9), d = Math.hypot(dx, dy) || 1;
    b.sp = Math.min(13, b.sp + 0.4);
    if (d < b.sp + 10 || b.t > 360 || p.dead) { W.boomer = null; return; }
    b.x += dx / d * b.sp; b.y += dy / d * b.sp;
  }
  if (b.t % 8 === 0) Sound.play('whoosh');
  if (W.frame % 2 === 0) W.parts.push({ x: b.x + 9, y: b.y + 9, vx: 0, vy: 0, g: 0, life: 10, max: 10, color: b.fire ? '#ff6a3a' : '#ffd08a', size: b.fire ? 6 : 4 });
  const tx = Math.floor((b.x + 9) / T), ty = Math.floor((b.y + 9) / T);
  if (tile(tx, ty) === 'C') { W.grid[ty][tx] = ' '; addCoins(1, tx * T + 16, ty * T + 16); }
  for (const e of W.ents) {
    if (e.dead || b.hit.has(e)) continue;
    if (e.type === 'boss') {
      if (e.st === 'sleep' || e.st === 'dying' || e.ghost) continue;
      if (overlap(b, e)) {
        b.hit.add(e);
        burst(b.x + 9, b.y + 9, b.fire ? '#ff6a3a' : '#ffd08a', 10, 3);
        if (e.st === 'phase' || e.inv > 0) Sound.play('bump'); else hitBoss(e, b.fire ? 2 : 1);
      }
    } else if (e.shootable && overlap(b, e)) {
      b.hit.add(e);
      killEnemy(e, 'flip', 100, b.x);
      Sound.play('kill'); freeze = 2;
    }
  }
  for (const q of W.projs) {
    if (q.kind.endsWith('wave') || q.life <= 0) continue;
    if (Math.abs(q.x - (b.x + 9)) < q.r + 9 && Math.abs(q.y - (b.y + 9)) < q.r + 9) {
      q.life = 0; burst(q.x, q.y, '#ffffff', 8, 2.5); addScore(50, q.x, q.y); Sound.play('bump');
    }
  }
}

// 時間暫停中：怪物不會動也不會傷人，碰到就直接打倒
const NO_FREEZE = new Set(['heart', 'star', 'item', 'skill', 'flag', 'goal', 'sign']);
function frozenContact(e) {
  const p = player;
  if (e.noHit || e.dead || p.dead || W.clearing) return;
  if (e.type === 'podoboo' && e.hidden) return;
  if (e.type === 'boss' && (e.st === 'sleep' || e.st === 'dying' || e.st === 'phase' || e.ghost)) return;
  if (!overlap(p, e)) return;
  if (e.type === 'boss') {
    if (p.vy > 0 && p.y + p.h - p.vy <= e.y + e.h * 0.45) { p.vy = -9; if (e.inv <= 0) hitBoss(e, 3); }
    return;
  }
  if (e.shootable) { p.combo++; killEnemy(e, 'flip', STOMP_PTS[Math.min(p.combo - 1, 7)], p.x + p.w / 2); Sound.play('kill'); freeze = 3; }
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

function stompEnemy(e) {
  const p = player;
  p.combo++;
  const pts = STOMP_PTS[Math.min(p.combo - 1, STOMP_PTS.length - 1)];
  killEnemy(e, 'flat', pts);
  Sound.play('stomp', p.combo);
  freeze = 4; W.shake = 3;
  if (p.combo >= 3) floatText(e.x - 10, e.y - 30, `${p.combo} 連踩！`, '#ffb3e6', true);
  if (p.combo === 5 && D.hearts && p.hp < D.hp) { p.hp++; floatText(p.x, p.y - 40, '+1 ❤', '#ff7a9a', true); Sound.play('heart'); }
}

function updateEnt(e) {
  const p = player;
  if (e.type !== 'boss') {
    if (!e.active) { if (onScreen(e, 40)) e.active = true; else return; }
    if (!onScreen(e, 700)) return;
  }
  if (e.emerge > 0) { e.emerge--; e.y -= 1; return; }   // 從問號磚冒出中
  if (W.timeStop > 0 && !NO_FREEZE.has(e.type)) { frozenContact(e); return; }
  switch (e.type) {
    case 'slime': case 'spiky': {
      e.vy = Math.min(e.vy + 0.5, 10);
      const d = e.vx || (e.type === 'slime' ? -1 : -0.8) * D.enemy;
      if (moveX(e)) e.vx = -d;
      moveY(e);
      if (e.onGround) {
        const ax = e.vx > 0 ? e.x + e.w + 2 : e.x - 2;
        if (!groundAt(ax, e.y + e.h + 4)) e.vx = -e.vx;
        if (e.type === 'slime' && --e.hop <= 0) { e.vy = -5.5; e.hop = 90 + Math.random() * 120; }
      }
      if (e.vx === 0) e.vx = (e.type === 'slime' ? -1 : -0.8) * D.enemy;
      e.anim = (e.anim || 0) + 0.15;
      break;
    }
    case 'frog': {
      e.vy = Math.min(e.vy + 0.5, 10);
      if (e.onGround) {
        e.vx *= 0.6;
        e.face = Math.sign(p.x - e.x) || -1;
        if (--e.timer <= 0) { e.vy = -9.5; e.vx = e.face * 2.6 * D.enemy; e.timer = (80 + Math.random() * 40) / D.enemy; }
      }
      moveX(e); moveY(e);
      break;
    }
    case 'bat': {
      // 平常繞圈飛；玩家靠近時俯衝
      if (e.cool > 0) e.cool--;
      if (e.swoop > 0) {
        e.swoop--;
        const k = Math.sin((1 - e.swoop / 70) * Math.PI);
        e.x += e.sdx; e.y = e.by + k * e.sdy;
        if (e.swoop === 0) { e.bx = e.x; e.cool = 140 / D.enemy; }
      } else {
        e.t += 0.03 * D.enemy;
        e.x = e.bx + Math.sin(e.t) * 70;
        e.y = e.by + Math.sin(e.t * 2.3) * 22;
        const dx = p.x - e.x;
        if (!e.cool && Math.abs(dx) < 140 && p.y > e.y + 30 && p.y - e.y < 260) {
          e.swoop = 70; e.sdx = Math.sign(dx) * 3 * D.enemy; e.sdy = Math.min(p.y - e.by, 220);
          e.face = Math.sign(dx);
        }
      }
      if (e.swoop <= 0) e.face = Math.cos(e.t) > 0 ? 1 : -1;
      break;
    }
    case 'cannon': {
      e.face = p.x < e.x ? -1 : 1;
      if (--e.timer <= 0) {
        e.timer = 120 * D.fire;
        if (Math.abs(p.x - e.x) < 15 * T && Math.abs(p.y - e.y) < 6 * T && onScreen(e, 0)) {
          W.projs.push({ x: e.x + 16 + e.face * 20, y: e.y + 12, vx: e.face * 3.3 * D.proj, vy: 0, g: 0, r: 7, kind: 'bullet', life: 300 });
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
        if (e.vy > 0 && e.y >= e.baseY) { e.y = e.baseY; e.hidden = true; e.timer = (90 + Math.random() * 70) * D.fire; }
      }
      break;
    }
    case 'firebar': {
      e.a += e.sp;
      if (p.inv <= 0 && p.star <= 0) {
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
        if (p.hp < D.hp) p.hp++;
        Sound.play('heart'); floatText(e.x, e.y, '+1 ❤', '#ff7a9a', true);
        burst(e.x + 10, e.y + 10, '#ff7a9a', 12, 2.5);
        addScore(500);
      }
      break;
    }
    case 'item': {
      e.y = e.by + Math.sin(W.frame * 0.08) * 3;
      if (overlap(p, e)) { e.dead = true; useItem(e); }
      break;
    }
    case 'skill': {
      e.y = e.by + Math.sin(W.frame * 0.06) * 4;
      if (W.frame % 5 === 0) W.parts.push({ x: e.x + rnd(0, e.w), y: e.y + e.h, vx: 0, vy: -rnd(0.6, 1.4), g: 0, life: 24, max: 24, color: SKILLS[e.kind].col, size: 4 });
      if (overlap(p, e)) { e.dead = true; learnSkill(e); }
      break;
    }
    case 'star': {
      e.vy = Math.min(e.vy + 0.4, 9);
      const d = e.vx || 2.6;
      if (moveX(e)) e.vx = -d;
      moveY(e);
      if (e.onGround) e.vy = -7.5;
      if (e.y > H * T + 40) e.dead = true;
      if (overlap(p, e)) {
        e.dead = true;
        p.star = D.star;
        Sound.play('powerup'); syncMusic();
        floatText(p.x - 20, p.y - 20, '無敵！', '#ffe066', true);
        ring(p.x + p.w / 2, p.y + p.h / 2, '#ffe066');
        addScore(1000);
      }
      break;
    }
    case 'crusher': {
      // 壓縮機：等待 → 抖動 → 重重壓下 → 停留 → 慢慢升回去
      if (e.st === 'wait') { if (--e.timer <= 0) { e.st = 'shake'; e.timer = 24; if (onScreen(e, 0)) Sound.play('shake'); } }
      else if (e.st === 'shake') { if (--e.timer <= 0) { e.st = 'drop'; e.vy = 2; } }
      else if (e.st === 'drop') {
        e.vy = Math.min(e.vy + 0.9, 15); e.y += e.vy;
        const by = Math.floor((e.y + e.h) / T);
        if (isSolid(tile(Math.floor((e.x + 8) / T), by)) || isSolid(tile(Math.floor((e.x + e.w - 8) / T), by)) || e.y > H * T) {
          e.y = by * T - e.h; e.st = 'stay'; e.timer = 34;
          if (onScreen(e, 0)) { Sound.play('clank'); W.shake = Math.max(W.shake, 6); }
          dust(e.x + 8, e.y + e.h, 3, -1); dust(e.x + e.w - 8, e.y + e.h, 3, 1);
          for (const o of W.ents) if (!o.dead && o.shootable && o.type !== 'boss' && overlap(o, e)) killEnemy(o, 'flat', 100);
        }
      } else if (e.st === 'stay') { if (--e.timer <= 0) e.st = 'rise'; }
      else if (e.st === 'rise') { e.y -= 2; if (e.y <= e.oy) { e.y = e.oy; e.st = 'wait'; e.timer = 70; } }
      if ((e.st === 'drop' || e.st === 'stay') && !p.dead && overlap(p, { x: e.x + 4, y: e.y, w: e.w - 8, h: e.h })) {
        hurt({ x: e.x + e.w / 2, w: 0 });
        if (!p.dead && p.dashT <= 0 && p.star <= 0 && p.grace <= 0) p.vx = (p.x + p.w / 2 < e.x + e.w / 2 ? -1 : 1) * 6;
      }
      break;
    }
    case 'flag': {
      e.wave += 0.15;
      if (!e.raised && overlap(p, e)) {
        e.raised = true;
        W.respawn = { x: e.x - 4, y: e.y + e.h - p.h };
        W.timeLimit += 20 * 60;
        floatText(e.x - 20, e.y - 32, '+20 秒', '#9fe8ff', true);
        Sound.play('checkpoint');
        floatText(e.x - 20, e.y - 10, '存檔點！', '#7dffb0', true);
        burst(e.x + 7, e.y, '#7dffb0', 14, 3);
      }
      break;
    }
    case 'goal': {
      if (W.bossDone && !W.clearing && overlap(p, e)) {
        W.clearing = 1;
        Sound.stopMusic(); Sound.play('clear');
        const h = clamp(Math.round((e.y + e.h - (p.y + p.h)) / 16) * 400, 400, 4000);
        addScore(h, e.x - 10, p.y - 20, '#7dffb0');
        for (let i = 0; i < 4; i++) burst(e.x + 10, e.y + i * 30, ['#ffe066', '#7dffb0', '#7ac8ff', '#ff9ec0'][i], 16, 4);
      }
      break;
    }
    case 'wclone': {
      const bo = W.boss;
      e.t++; e.alpha = Math.min(1, e.t / 30);
      e.face = Math.sign(p.x - e.x) || -1;
      if (e.t === e.shotAt || e.t === e.shotAt + 50) { shootAt(e.x + e.w / 2 + e.face * 20, e.y + 20, 4.2, 'ice', 0, 8); Sound.play('shoot'); }
      if (!bo || bo.dead || bo.st === 'dying' || bo.st === 'phase' || bo.cloneGen !== e.gen || bo.st === 'fade' && bo.t > 20) {
        e.dead = true; burst(e.x + e.w / 2, e.y + e.h / 2, '#cfefff', 14, 3);
      }
      break;
    }
    case 'boss':
      updateBoss(e);
      if (e.st !== 'sleep' && e.st !== 'intro' && e.st !== 'dying' && e.st !== 'phase' && !e.dead) {
        e.spdAcc = (e.spdAcc || 0) + D.bossSpd;
        if (e.spdAcc >= 1) { e.spdAcc -= 1; updateBoss(e); }
      }
      break;
  }

  // 與玩家的碰撞
  if (e.noHit || e.dead || p.dead || W.clearing) return;
  if (e.type === 'podoboo' && e.hidden) return;
  if (e.type === 'boss' && (e.st === 'sleep' || e.st === 'dying' || e.st === 'phase' || e.ghost)) return;
  const hb = e.type === 'boss' ? { x: e.x + 6, y: e.y + 4, w: e.w - 12, h: e.h - 4 } : e;
  if (!overlap(p, hb)) return;
  // 重擊中：從上方砸下的話直接打倒怪物、重創魔王
  if (p.pounding >= 9 && p.y + p.h - p.vy <= hb.y + Math.max(14, hb.h * 0.5)) {
    if (e.type === 'boss') {
      p.pounding = 0; p.vy = -10; p.jumping = false; p.canDouble = true; p.airDash = true; p.y = hb.y - p.h;
      W.shake = 10; burst(p.x + p.w / 2, p.y + p.h, '#c8a0ff', 14, 4);
      if (e.inv <= 0) hitBoss(e, 4); else Sound.play('bump');
      return;
    }
    if (e.shootable) { p.combo++; killEnemy(e, 'flat', STOMP_PTS[Math.min(p.combo - 1, 7)]); Sound.play('stomp', p.combo); freeze = 3; return; }
  }
  // 衝刺：撞飛怪物（刺刺蝟要有火焰強化），有火焰強化時還能撞傷魔王
  if (p.dashT > 0 || p.grace > 0) {
    if (p.dashT <= 0) return;
    if (e.type === 'boss') { if (has('fire') && !p.dashHit && e.inv <= 0 && e.st !== 'phase') { p.dashHit = true; hitBoss(e, 2); } }
    else if (e.shootable && (e.stomp || has('fire'))) { p.combo++; killEnemy(e, 'flip', STOMP_PTS[Math.min(p.combo - 1, 7)], p.x + p.w / 2); Sound.play('kill'); freeze = 3; W.shake = 3; }
    return;
  }
  // 無敵星星：碰到就打倒
  if (p.star > 0) {
    if (e.type === 'boss') { if (e.inv <= 0) hitBoss(e, 3); }
    else if (e.shootable) { p.combo++; killEnemy(e, 'flip', STOMP_PTS[Math.min(p.combo - 1, 7)], p.x + p.w / 2); Sound.play('kill'); freeze = 3; }
    return;
  }
  const stompable = e.stomp && p.vy > 0 && (p.y + p.h - p.vy) <= hb.y + Math.max(10, hb.h * 0.45);
  if (stompable) {
    p.vy = input().j ? -11 : -7.5; p.jumping = input().j; p.y = hb.y - p.h; p.canDouble = true;
    p.sx = 1.25; p.sy = 0.8;
    if (e.type === 'boss') {
      if (e.inv <= 0) hitBoss(e, 3);
    } else stompEnemy(e);
  } else {
    hurt(e);
  }
}

// ═══════════════ 玩家的星星彈 ═══════════════
function updateShots() {
  for (const s of W.shots) {
    s.life--; s.rot += 0.4 * Math.sign(s.vx);
    s.vy = Math.min(s.vy + 0.5, 9);
    const vx = s.vx;
    if (moveX(s)) { s.life = 0; burst(s.x + 7, s.y + 7, '#ffe066', 6, 2); Sound.play('bump'); continue; }
    s.vx = vx;
    moveY(s);
    if (s.onGround) { s.vy = -6.2; s.bounces++; }
    if (s.y > H * T || s.x < W.camX - 40 || s.x > W.camX + VW + 40) { s.life = 0; continue; }
    if (W.frame % 2 === 0) W.parts.push({ x: s.x + 7, y: s.y + 7, vx: 0, vy: 0, g: 0, life: 10, max: 10, color: s.fire ? '#ff6a3a' : '#ffe066', size: s.fire ? 6 : 4 });
    // 打怪物
    for (const e of W.ents) {
      if (e.dead || s.life <= 0) continue;
      if (e.type === 'boss') {
        if (e.st === 'sleep' || e.st === 'dying' || e.ghost || e.dead) continue;
        if (e.st === 'phase') { if (overlap(s, e)) { s.life = 0; burst(s.x + 7, s.y + 7, '#ffffff', 6, 2); Sound.play('bump'); } continue; }
        if (overlap(s, { x: e.x, y: e.y, w: e.w, h: e.h })) {
          s.life = 0; burst(s.x + 7, s.y + 7, '#ffe066', 8, 3);
          if (e.inv <= 0) hitBoss(e, s.fire ? 2 : 1); else Sound.play('bump');
        }
      } else if (e.shootable && overlap(s, e)) {
        s.life = 0;
        killEnemy(e, 'flip', 100, s.x);
        Sound.play('kill'); freeze = 2;
      }
    }
    // 抵銷敵人的子彈
    for (const q of W.projs) {
      if (s.life <= 0 || q.kind.endsWith('wave')) continue;
      if (Math.abs(q.x - (s.x + 7)) < q.r + 7 && Math.abs(q.y - (s.y + 7)) < q.r + 7) {
        q.life = 0; s.life = 0; burst(q.x, q.y, '#ffffff', 8, 2.5); addScore(50, q.x, q.y); Sound.play('bump');
      }
    }
  }
  W.shots = W.shots.filter(s => s.life > 0);
}

// ═══════════════ 魔王 ═══════════════
function startBoss() {
  W.bossActive = true;
  const x0 = W.arena.x0;
  for (let y = 0; y < 13; y++) if (W.grid[y][x0] === ' ' || W.grid[y][x0] === 'C') W.grid[y][x0] = 'G';
  Sound.play('gate');
  syncMusic();
  const b = W.boss;
  // 新技能讓攻擊變強：學會回力鏢、火焰強化後，魔王血量也跟著增加
  const k = 1 + (has('boomer') ? 0.25 : 0) + (has('fire') ? 0.3 : 0) + (has('pound') ? 0.1 : 0) + (has('charge') ? 0.2 : 0);
  if (!b.scaled) { b.scaled = true; b.maxHp = Math.round(b.maxHp * k); b.hp = b.maxHp; }
  b.st = 'intro'; b.t = 0;
  banner(`⚠ ${b.name} ⚠`, b.kind === 'king' ? '最終決戰！用上你學會的所有技能！' : has('boomer') ? '踩頭、丟回力鏢或星星攻擊它！' : '踩頭或丟星星攻擊它！', b.kind === 'king' ? 160 : 120);
  if (b.kind === 'king') Sound.play('roar');
  W.shake = 10;
}
function hitBoss(b, dmg) {
  b.hp -= dmg;
  b.inv = dmg >= 3 ? 60 : 10;
  b.hurtFlash = 8;
  W.shake = dmg >= 3 ? 12 : 4;
  freeze = dmg >= 3 ? 8 : 2;
  if (dmg >= 3) W.flash = 3;
  Sound.play('bossHit');
  burst(b.x + b.w / 2, b.y + 10, '#ffffff', dmg >= 3 ? 16 : 6, 4);
  addScore(dmg * 100, b.x + b.w / 2 - 10, b.y - 10, '#ff9a5a');
  if (b.hp <= 0) {
    b.st = 'dying'; b.t = 0; b.vx = 0; b.hp = 0;
    W.projs.length = 0;
    freeze = 30;
    Sound.play('boom');
  }
  else if (b.st !== 'phase' && (b.phase || 1) < (b.kind === 'king' ? 3 : 2) &&
           b.hp <= b.maxHp * (b.kind === 'king' ? ((b.phase || 1) === 1 ? 2 / 3 : 1 / 3) : 1 / 2)) {
    // 進入下一階段：清空彈幕、無敵變身
    b.toPhase = (b.phase || 1) + 1;
    b.st = 'phase'; b.t = 0; b.inv = 999; b.vx = 0; b.vy = 0; b.ghost = false; b.alpha = 1; b.marks = []; b.beam = null;
    W.projs.length = 0;
    for (const e of W.ents) if (e.type === 'wclone') e.dead = true;
    if (b.toPhase === 3) { banner(`${b.name} 釋放了全部力量！`, '最終階段！小心黑洞的吸力！', 140); Sound.setTempo(1.15); }
    else banner(`${b.name} 暴怒了！`, b.kind === 'king' ? '第二階段：魔王飛上天空了！' : '第二階段開始！', 120);
    W.music = null; syncMusic();
  }
  else if (dmg >= 3 && b.kind === 'golem' && b.st !== 'stun') { b.st = 'walk'; b.t = 0; }
  else if (dmg >= 3 && b.kind === 'bat' && b.st === 'rest') { b.t = 1000; }
}
function bossDefeated(b) {
  b.dead = true;
  W.bossActive = false; W.bossDone = true;
  for (let y = 0; y < H; y++) for (let x = 0; x < W.w; x++) {
    const c = W.grid[y][x];
    if (c === 'B' || c === 'G') { W.grid[y][x] = ' '; if (y % 3 === 0) burst(x * T + 16, y * T + 16, '#c9a6ff', 6, 2); }
  }
  for (let i = 0; i < 10; i++) addCoins(1, b.x + b.w / 2 + rnd(-30, 30), b.y + rnd(0, b.h));
  addScore(5000, b.x + b.w / 2 - 20, b.y - 30, '#ffe066');
  banner('魔王被打倒了！', '前往右邊的終點旗 ▶', 140);
  syncMusic();
}

function shootAt(x, y, speed, kind, spread = 0, r = 8) {
  const p = player;
  const a = Math.atan2(p.y + p.h / 2 - y, p.x + p.w / 2 - x) + spread;
  speed *= D.proj;
  W.projs.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, g: 0, r, kind, life: 400 });
}

function updateBoss(b) {
  const p = player;
  const px = p.x + p.w / 2, bx = b.x + b.w / 2;
  const groundY = 13 * T;
  const left = (W.arena.x0 + 1) * T, right = W.arena.x1 * T;
  const rage = b.phase >= 2;   // 第二階段（暗黑魔王有第三階段）
  if (b.inv > 0) b.inv--;
  if (b.hurtFlash > 0) b.hurtFlash--;
  b.t++;
  const grav = () => { b.vy = Math.min(b.vy + 0.5, 12); moveY(b); };
  const wave = (x, sp, kind = 'wave') => { for (const d of [-1, 1]) W.projs.push({ x: x + d * (b.w / 2), y: groundY - 14, vx: d * sp, vy: 0, g: 0, r: 13, kind, life: 220 }); };
  const ringShot = (n, sp, kind, r = 8) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + b.t * 0.05; W.projs.push({ x: bx, y: b.y + b.h / 2, vx: Math.cos(a) * sp * D.proj, vy: Math.sin(a) * sp * D.proj, g: 0, r, kind, life: 400 }); } };

  if (b.st === 'sleep') { if (!b.fly) grav(); return; }
  if (b.st === 'dying') {
    b.vx = 0;
    if (b.t % 6 === 0) { burst(b.x + rnd(0, b.w), b.y + rnd(0, b.h), ['#fff', '#ffb347', '#ff5a5a'][b.t % 3], 10, 4); W.shake = 6; Sound.play('bump'); }
    if (b.t > 90) { burst(bx, b.y + b.h / 2, '#ffe066', 40, 6); W.flash = 8; bossDefeated(b); }
    return;
  }
  const firstState = { slime: 'idle', bat: 'hover', golem: 'walk', wizard: 'cast', dragon: 'walk', king: 'idle', shroom: 'idle', mech: 'walk' }[b.kind];
  if (b.st === 'intro') {
    if (!b.fly) grav();
    b.face = Math.sign(px - bx) || -1;
    if (b.t > 80) { b.st = firstState; b.t = 0; }
    return;
  }
  // ── 變身進入第二階段
  if (b.st === 'phase') {
    b.vx = 0; b.alpha = 1; b.ghost = false;
    if (b.fly) b.y += (3 * T - b.y) * 0.05; else grav();
    if (b.t % 5 === 0) W.parts.push({ x: b.x + rnd(0, b.w), y: b.y + b.h, vx: rnd(-0.5, 0.5), vy: -rnd(2, 4), g: -0.02, life: 40, max: 40, color: ['#ff3b3b', '#ff9a2a', '#c03aff'][b.t % 3], size: 6 });
    if (b.t === 40) {
      Sound.play('roar'); W.shake = 22; W.flash = 6;
      ring(bx, b.y + b.h / 2, '#ff5a5a'); ring(bx, b.y + b.h / 2, '#ffe066');
      if (b.kind === 'slime') { const cx = bx, bot = b.y + b.h; b.w = 96; b.h = 72; b.x = cx - b.w / 2; b.y = bot - b.h; }
    }
    if (b.t > 110) { b.phase = b.toPhase || 2; b.st = firstState; b.t = 0; b.inv = 20; b.cycle = 0; }
    return;
  }
  if (rage && W.frame % 6 === 0) W.parts.push({ x: b.x + rnd(0, b.w), y: b.y + rnd(0, b.h), vx: 0, vy: -1.5, g: 0, life: 22, max: 22, color: '#ff5a2a', size: 5 });

  switch (b.kind) {
    // ── 史萊姆王：跳躍壓制；第二階段變巨大、落地震波、召喚更多小史萊姆
    case 'slime': {
      b.vy = Math.min(b.vy + 0.5, 12);
      if (b.st === 'idle') {
        b.vx *= 0.8; b.face = Math.sign(px - bx) || b.face;
        if (b.t > (rage ? 30 : 55) && b.onGround) {
          b.st = 'jump'; b.t = 0;
          b.vy = rage ? -13.5 : -11.5;
          b.vx = clamp((px - bx) / 48, -5, 5);
        }
      } else if (b.st === 'jump' && b.onGround && b.t > 5) {
        b.st = 'idle'; b.t = 0; b.vx = 0;
        W.shake = rage ? 14 : 10; Sound.play('thud');
        burst(bx, b.y + b.h, '#7ad35a', 14, 3);
        if (rage) {
          wave(bx, 4.2, 'slimewave');
          if (W.ents.filter(e => e.type === 'slime' && !e.dead).length < 3) {
            const m = makeEnt({ type: 'slime', tx: 0, ty: 12 });
            m.x = bx - 12; m.y = b.y + b.h - m.h; m.vx = (px < bx ? -1.3 : 1.3) * D.enemy; m.active = true;
            W.ents.push(m);
          }
        }
      }
      if (moveX(b)) b.vx = -b.vx * 0.5;
      moveY(b);
      break;
    }
    // ── 蝙蝠王：盤旋射擊、俯衝；第二階段放出環狀彈幕、召喚小蝙蝠
    case 'bat': {
      if (b.st === 'hover') {
        const tx = clamp(px + Math.sin(b.t * 0.03) * 160, left + 40, right - 40);
        b.x += (tx - bx) * 0.03;
        b.y += (3 * T + Math.sin(b.t * 0.08) * 14 - b.y) * 0.08;
        b.face = Math.sign(px - bx) || 1;
        if (b.t % (rage ? 60 : 85) === 0) { shootAt(bx, b.y + b.h, 3.6, 'dark'); shootAt(bx, b.y + b.h, 3.6, 'dark', 0.35); shootAt(bx, b.y + b.h, 3.6, 'dark', -0.35); Sound.play('shoot'); }
        if (rage && b.t % 95 === 50) { ringShot(10, 2.6, 'dark'); Sound.play('shoot'); }
        if (rage && b.t === 30 && W.ents.filter(e => e.type === 'bat' && !e.dead).length < 2) {
          for (const d of [-1, 1]) { const m = makeEnt({ type: 'bat', tx: 0, ty: 0 }); m.x = m.bx = bx + d * 60; m.y = m.by = b.y + 40; m.active = true; W.ents.push(m); }
          Sound.play('sprout');
        }
        if (b.t > (rage ? 170 : 210)) {
          b.st = 'dive'; b.t = 0;
          const a = Math.atan2(groundY - b.h / 2 - (b.y + b.h / 2), px - bx);
          const sp = rage ? 9 : 7;
          b.vx = Math.cos(a) * sp; b.vy = Math.max(2.5, Math.sin(a) * sp);
        }
      } else if (b.st === 'dive') {
        b.x += b.vx; b.y += b.vy;
        b.x = clamp(b.x, left, right - b.w);
        if (b.y + b.h >= groundY) {
          b.y = groundY - b.h; b.st = 'rest'; b.t = 0; W.shake = 8; Sound.play('thud'); burst(bx, groundY, '#9b7bff', 12, 3);
          if (rage) wave(bx, 3.8, 'darkwave');
        }
      } else if (b.st === 'rest') {
        if (b.t > (rage ? 55 : 85)) { b.st = 'rise'; b.t = 0; }
      } else if (b.st === 'rise') {
        b.y -= rage ? 4 : 3;
        if (b.y <= 3 * T) { b.st = 'hover'; b.t = 0; }
      }
      break;
    }
    // ── 沙岩巨像：丟石頭、衝撞；第二階段加入跳躍重踩，撞牆時震波＋落石更多
    case 'golem': {
      b.vy = Math.min(b.vy + 0.5, 12);
      if (b.st === 'walk') {
        b.face = Math.sign(px - bx) || b.face;
        b.vx = b.face * (rage ? 1.7 : 1.1);
        if (b.t % (rage ? 55 : 70) === 35) {
          W.projs.push({ x: bx, y: b.y + 10, vx: (px - bx) / 50, vy: -7.5, g: 0.3, r: 11, kind: 'rock', life: 300 });
          if (rage) W.projs.push({ x: bx, y: b.y + 10, vx: (px - bx) / 50 * 0.6, vy: -9, g: 0.3, r: 11, kind: 'rock', life: 300 });
          Sound.play('shoot');
        }
        if (b.t > (rage ? 150 : 190)) { b.st = rage && b.cycle++ % 2 === 0 ? 'leap' : 'prep'; b.t = 0; b.vx = 0; b.face = Math.sign(px - bx) || b.face; }
      } else if (b.st === 'prep') {
        b.vx = 0;
        if (b.t > (rage ? 30 : 40)) { b.st = 'charge'; b.t = 0; Sound.play('thud'); }
      } else if (b.st === 'charge') {
        b.vx = b.face * (rage ? 9 : 6.5);
        if (b.t % 6 === 0) burst(bx, b.y + b.h, '#e6b56a', 3, 1.5);
      } else if (b.st === 'leap') {
        if (b.t === 1) { b.vy = -14; b.vx = clamp((px - bx) / 55, -6, 6); Sound.play('jump'); }
        else if (b.onGround && b.t > 8) {
          W.shake = 18; Sound.play('thud'); wave(bx, 4.5, 'sandwave');
          for (let i = 0; i < 3; i++) W.projs.push({ x: rnd(left + 40, right - 40), y: 2.5 * T - i * 50, vx: 0, vy: 0, g: 0.25, r: 10, kind: 'rock', life: 300 });
          b.st = 'stun'; b.t = 40; b.vx = 0;
        }
      } else if (b.st === 'stun') {
        b.vx = 0;
        if (b.t > 95) { b.st = 'walk'; b.t = 0; }
      }
      if (moveX(b) && b.st === 'charge') {
        b.st = 'stun'; b.t = 0; W.shake = 16; Sound.play('thud');
        const n = rage ? 5 : 2;
        for (let i = 0; i < n; i++) W.projs.push({ x: rnd(left + 40, right - 40), y: 2.5 * T - i * 40, vx: 0, vy: 0, g: 0.25, r: 10, kind: 'rock', life: 300 });
        if (rage) wave(bx, 4, 'sandwave');
      }
      moveY(b);
      break;
    }
    // ── 冰霜巫師：冰錐、瞬移；第二階段每次出現都帶兩個分身，並放出冰晶環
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
        b.alpha = 1 - b.t / 30;
        if (b.t >= 30) {
          const spots = [];
          const pick = () => { let nx, tries = 0; do { nx = rnd(left + 40, right - 40 - b.w); tries++; } while ((Math.abs(nx + b.w / 2 - px) < 160 || spots.some(s => Math.abs(s - nx) < 90)) && tries < 30); spots.push(nx); return nx; };
          b.x = pick(); b.st = 'appear'; b.t = 0;
          if (rage) {
            b.cloneGen = (b.cloneGen || 0) + 1;
            for (let i = 0; i < 2; i++) W.ents.push({ type: 'wclone', kind: 'wizard', x: pick(), y: b.y, w: b.w, h: b.h, face: -1, alpha: 0, t: 0, inv: 0, hurtFlash: 0, st: 'cast', stomp: true, shootable: true, active: true, gen: b.cloneGen, shotAt: 50 + i * 25 });
            for (let i = 0; i < 3; i++) W.projs.push({ x: rnd(left + 30, right - 30), y: 1.5 * T - i * 60, vx: 0, vy: 0, g: 0.22, r: 9, kind: 'icicle', life: 300 });
          }
        }
        b.ghost = b.t > 10;
      } else if (b.st === 'appear') {
        b.alpha = b.t / 30; b.ghost = b.t < 15;
        if (b.t >= 30) { b.st = 'cast'; b.t = 0; if (rage) { ringShot(8, 2.4, 'ice'); Sound.play('crack'); } }
      }
      b.vx = 0;
      moveY(b);
      break;
    }
    // ── 熔岩炎龍：噴火、跳躍震波、衝撞；第二階段會飛上天降下流星火雨，再俯衝砸地
    // ── 毒蘑菇王：跳躍壓制（毒液震波）、噴出拋物線孢子、孢子雨；第二階段連跳、召喚小史萊姆
    case 'shroom': {
      const sp = rage ? 1.25 : 1;
      b.vy = Math.min(b.vy + 0.5, 12);
      if (b.puff > 0) b.puff--;
      if (b.st === 'idle') {
        b.vx *= 0.8; b.face = Math.sign(px - bx) || b.face;
        const list = rage ? ['hop', 'spore', 'summon', 'rain', 'hop', 'spore'] : ['hop', 'spore', 'hop', 'rain'];
        if (b.t > 50 / sp && b.onGround) { b.st = list[b.cycle++ % list.length]; b.t = 0; b.hops = rage ? 3 : 1; }
      } else if (b.st === 'hop') {
        if (b.t === 1) { b.vy = -12.5; b.vx = clamp((px - bx) / 45, -5, 5) * sp; b.face = Math.sign(b.vx) || b.face; Sound.play('boing'); }
        else if (b.onGround && b.t > 6) {
          W.shake = 12; Sound.play('thud'); wave(bx, 4 * sp, 'slimewave'); b.vx = 0;
          if (--b.hops > 0) b.t = 0; else { b.st = 'idle'; b.t = 0; }
        }
      } else if (b.st === 'spore') {
        b.vx = 0; b.face = Math.sign(px - bx) || b.face;
        if (b.t % 26 === 10 && b.t < 90) {
          const n = rage ? 5 : 3;
          for (let i = 0; i < n; i++) W.projs.push({ x: bx, y: b.y + 10, vx: (px - bx) / 55 * D.proj + (i - (n - 1) / 2) * 1.4, vy: -7.5 - Math.random(), g: 0.22, r: 9, kind: 'spore', life: 300 });
          Sound.play('shoot'); b.puff = 12;
        }
        if (b.t > 110) { b.st = 'idle'; b.t = 0; }
      } else if (b.st === 'rain') {
        b.vx = 0;
        if (b.t === 1) { b.puff = 20; Sound.play('roar'); }
        if (b.t % (rage ? 10 : 15) === 0 && b.t < 120) W.projs.push({ x: rnd(left + 20, right - 20), y: T, vx: 0, vy: 1, g: 0.12, r: 9, kind: 'spore', life: 300 });
        if (b.t > 150) { b.st = 'idle'; b.t = 0; }
      } else if (b.st === 'summon') {
        b.vx = 0;
        if (b.t === 30 && W.ents.filter(e => e.type === 'slime' && !e.dead && e.x > left).length < 4) {
          for (const d of [-1, 1]) { const m = makeEnt({ type: 'slime', tx: 0, ty: 12 }); m.x = bx - 12 + d * 34; m.y = b.y + b.h - m.h; m.vx = d * 1.3 * D.enemy; m.active = true; W.ents.push(m); }
          Sound.play('sprout'); b.puff = 12;
        }
        if (b.t > 70) { b.st = 'idle'; b.t = 0; }
      }
      moveX(b); moveY(b);
      break;
    }
    // ── 機械巨像：追蹤飛彈、雷射掃射（先出現紅色瞄準線）、跳躍重踩；第二階段火箭升空投下炸彈
    case 'mech': {
      const sp = rage ? 1.25 : 1;
      const flying = b.st === 'rocket';
      if (!flying) b.vy = Math.min(b.vy + 0.5, 12);
      if (b.beam) {
        const bm = b.beam; bm.t++;
        if (bm.t === 50) { Sound.play('laser'); W.shake = 6; }
        if (bm.t >= 50 && bm.t < 80 && !p.dead && p.y < bm.y + 9 && p.y + p.h > bm.y - 9 && px > left && px < right) hurt({ x: bx, w: 0 });
        if (bm.t >= 80) b.beam = null;
      }
      if (b.st === 'walk') {
        b.face = Math.sign(px - bx) || b.face;
        b.vx = b.face * 1.1 * sp;
        if (b.t % 24 === 0 && b.onGround) { Sound.play('clank'); W.shake = Math.max(W.shake, 2); }
        const list = rage ? ['missile', 'laser', 'rocket', 'stomp', 'laser'] : ['missile', 'laser', 'stomp'];
        if (b.t > 70 / sp) { b.st = list[b.cycle++ % list.length]; b.t = 0; b.vx = 0; }
      } else if (b.st === 'missile') {
        b.vx = 0; b.face = Math.sign(px - bx) || b.face;
        const n = rage ? 4 : 2;
        if (b.t % 22 === 10 && b.t < 22 * n) { W.projs.push({ x: bx, y: b.y + 6, vx: b.face * 1.5, vy: -4, g: 0, r: 8, kind: 'missile', life: 280, home: 110, sp: 3.4 * D.proj }); Sound.play('missile'); }
        if (b.t > 22 * n + 40) { b.st = 'walk'; b.t = 0; }
      } else if (b.st === 'laser') {
        b.vx = 0; b.face = Math.sign(px - bx) || b.face;
        if (b.t === 1) { b.beam = { y: clamp(p.y + p.h / 2, groundY - 110, groundY - 14), t: rage ? 18 : 0 }; Sound.play('crack'); }
        if (b.t > 90) { b.st = 'walk'; b.t = 0; }
      } else if (b.st === 'stomp') {
        if (b.t === 1) { b.vy = -13; b.vx = clamp((px - bx) / 50, -5, 5); }
        else if (b.onGround && b.t > 6) { W.shake = 16; Sound.play('thud'); wave(bx, 4.6 * sp, 'steamwave'); b.st = 'stun'; b.t = 0; b.vx = 0; }
      } else if (b.st === 'rocket') {
        b.vx = 0;
        if (b.t < 45) { b.y += (2 * T - b.y) * 0.08; b.vy = 0; }
        else {
          b.x += clamp(px - bx, -2.6, 2.6); b.face = Math.sign(px - bx) || b.face;
          b.y = 2 * T + Math.sin(b.t * 0.1) * 6;
          if (b.t % 24 === 0) { W.projs.push({ x: bx, y: b.y + b.h, vx: (px - bx) / 80, vy: 1, g: 0.25, r: 10, kind: 'bomb', life: 300 }); Sound.play('shoot'); }
          if (b.t > 200) { b.st = 'slam'; b.t = 0; b.vy = 4; }
        }
        if (W.frame % 2 === 0) W.parts.push({ x: bx + rnd(-20, 20), y: b.y + b.h, vx: rnd(-0.5, 0.5), vy: rnd(2, 4), g: 0, life: 14, max: 14, color: ['#ffb347', '#ff5a1a', '#ffe066'][W.frame % 3], size: 6 });
      } else if (b.st === 'slam') {
        b.vy = Math.min(b.vy + 1, 15);
        if (b.onGround && b.t > 3) { W.shake = 20; W.flash = 3; Sound.play('thud'); wave(bx, 5, 'steamwave'); b.st = 'stun'; b.t = 0; }
      } else if (b.st === 'stun') {
        b.vx = 0;
        if (b.t % 8 === 0) burst(bx + rnd(-20, 20), b.y + 20, '#ffe066', 3, 2);
        if (b.t > 70) { b.st = 'walk'; b.t = 0; }
      }
      moveX(b); if (!flying) moveY(b);
      break;
    }
    // ── 暗黑魔王（最終魔王，三個階段）
    //   第一階段：暗黑彈、闇之劍衝刺、地面暗柱
    //   第二階段：飛上天空撒下彈幕與流星，再重重砸地（利用平台與蹬牆跳去踩它）
    //   最終階段：黑洞把勇者往身邊吸（用衝刺逃開），所有招式更快
    case 'king': {
      const ph = b.phase || 1, sp = ph === 3 ? 1.3 : ph === 2 ? 1.12 : 1;
      b.marks = b.marks || [];
      for (const m of b.marks) {
        if (--m.t === 0) {
          for (let i = 0; i < 5; i++) W.projs.push({ x: m.x, y: groundY - 10 - i * 30, vx: 0, vy: -7 - i * 0.6, g: 0.05, r: 11, kind: 'dark', life: 90 });
          burst(m.x, groundY, '#9b7bff', 12, 4); Sound.play('fire'); W.shake = 5;
        }
      }
      b.marks = b.marks.filter(m => m.t > 0);
      const flying = b.st === 'sky';
      if (!flying) b.vy = Math.min(b.vy + 0.5, 12);
      if (b.st === 'idle') {
        b.face = Math.sign(px - bx) || b.face;
        b.vx = b.face * 1.2 * sp;
        const list = ph === 1 ? ['orbs', 'sword', 'pillar'] : ph === 2 ? ['sky', 'orbs', 'sword', 'pillar'] : ['hole', 'sky', 'sword', 'orbs', 'pillar'];
        if (b.t > 60 / sp) { b.st = list[b.cycle++ % list.length]; b.t = 0; b.vx = 0; }
      } else if (b.st === 'orbs') {
        b.vx = 0; b.face = Math.sign(px - bx) || b.face;
        if (b.t % 24 === 12 && b.t < 80) {
          const sprs = ph === 1 ? [0, 0.25, -0.25] : [0, 0.2, -0.2, 0.45, -0.45];
          for (const a of sprs) shootAt(bx + b.face * 30, b.y + 30, 4.2 * sp, 'dark', a, 9);
          Sound.play('shoot');
        }
        if (b.t > 100) { b.st = 'idle'; b.t = 0; }
      } else if (b.st === 'sword') {
        if (b.t < 36) { b.vx = 0; b.face = Math.sign(px - bx) || b.face; if (b.t % 6 === 0) burst(bx, b.y + b.h / 2, '#c9a6ff', 3, 2); }
        else b.vx = b.face * 8 * sp;
        if (b.t > 140) { b.st = 'idle'; b.t = 0; }
      } else if (b.st === 'pillar') {
        b.vx = 0;
        if (b.t % 32 === 1 && b.t < 32 * (ph === 3 ? 4 : 3)) { b.marks.push({ x: clamp(px, left + 20, right - 20), t: 40 }); Sound.play('crack'); }
        if (b.t > 150) { b.st = 'idle'; b.t = 0; }
      } else if (b.st === 'sky') {
        b.vx = 0;
        if (b.t < 45) { b.y += (2 * T - b.y) * 0.08; b.vy = 0; }
        else {
          b.x += clamp(px - bx, -2.2 * sp, 2.2 * sp); b.face = Math.sign(px - bx) || b.face;
          b.y = 2 * T + Math.sin(b.t * 0.08) * 10;
          if (b.t % 50 === 20) { ringShot(ph === 3 ? 12 : 9, 2.8, 'dark', 9); Sound.play('shoot'); }
          if (b.t % 30 === 0) W.projs.push({ x: rnd(left + 30, right - 30), y: T, vx: rnd(-0.6, 0.6), vy: 1, g: 0.14, r: 10, kind: 'meteor', life: 300 });
          if (b.t > 220) { b.st = 'slam'; b.t = 0; b.vy = 4; }
        }
      } else if (b.st === 'slam') {
        b.vy = Math.min(b.vy + 1, 15);
        if (b.onGround && b.t > 3) { W.shake = 22; W.flash = 3; Sound.play('thud'); wave(bx, 5 * sp, 'darkwave'); b.st = 'stun'; b.t = 0; }
      } else if (b.st === 'hole') {
        b.vx = 0;
        if (b.t > 30 && b.t < 190 && !p.dead) {
          const d = bx - px;
          if (Math.abs(d) > 10) p.x += Math.sign(d) * Math.min(2.3, 300 / (Math.abs(d) + 60));
          if (W.frame % 2 === 0) { const a = rnd(0, 7), r = rnd(80, 160); W.parts.push({ x: bx + Math.cos(a) * r, y: b.y + b.h / 2 + Math.sin(a) * r * 0.6, vx: -Math.cos(a) * 4, vy: -Math.sin(a) * 2.4, g: 0, life: 22, max: 22, color: ['#5a2aa8', '#c9a6ff', '#1a0a2a'][W.frame % 3], size: 5 }); }
          if (b.t % 45 === 0) { ringShot(8, 2.4, 'dark', 8); Sound.play('shoot'); }
        }
        if (b.t === 190) { ringShot(14, 3.4, 'dark', 9); W.shake = 12; Sound.play('boom'); }
        if (b.t > 220) { b.st = 'idle'; b.t = 0; }
      } else if (b.st === 'stun') {
        b.vx = 0;
        if (b.t > 60) { b.st = 'idle'; b.t = 0; }
      }
      const hit = moveX(b);
      if (hit && b.st === 'sword' && b.t >= 36) {
        b.st = 'stun'; b.t = 0; W.shake = 14; Sound.play('thud');
        if (ph >= 2) wave(bx, 4.5 * sp, 'darkwave');
      }
      if (!flying) moveY(b);
      break;
    }
    case 'dragon': {
      const sp = rage ? 1.3 : 1;
      if (b.st !== 'fly') b.vy = Math.min(b.vy + 0.5, 12);
      if (b.st === 'walk') {
        b.face = Math.sign(px - bx) || b.face;
        b.vx = b.face * 1.4 * sp;
        const list = rage ? ['fire', 'fly', 'jump', 'charge'] : ['fire', 'jump', 'charge'];
        if (b.t > (rage ? 45 : 70)) { b.st = list[b.cycle++ % list.length]; b.t = 0; b.vx = 0; }
      } else if (b.st === 'fire') {
        b.vx = 0; b.face = Math.sign(px - bx) || b.face;
        if (b.t % 22 === 0 && b.t <= (rage ? 88 : 66)) {
          const mx = bx + b.face * 46, my = b.y + 22;
          const spreads = rage ? [0, 0.2, -0.2, 0.4, -0.4] : [0, 0.22, -0.22];
          for (const s of spreads) shootAt(mx, my, 5, 'fire', s, 10);
          Sound.play('fire');
        }
        if (b.t > 100) { b.st = 'walk'; b.t = 0; }
      } else if (b.st === 'jump') {
        if (b.t === 1) { b.vy = -14; b.vx = clamp((px - bx) / 56, -6, 6); b.face = Math.sign(b.vx) || b.face; }
        else if (b.onGround && b.t > 8) {
          W.shake = 16; Sound.play('thud');
          wave(bx, 4.5 * sp);
          b.st = 'walk'; b.t = 0; b.vx = 0;
        }
      } else if (b.st === 'fly') {
        b.vx = 0;
        if (b.t < 50) { b.y += (2.5 * T - b.y) * 0.08; b.vy = 0; }
        else {
          b.x += clamp(px - bx, -2.5, 2.5); b.face = Math.sign(px - bx) || b.face;
          b.y = 2.5 * T + Math.sin(b.t * 0.1) * 6;
          if (b.t % 16 === 0) { W.projs.push({ x: bx + b.face * 30, y: b.y + b.h, vx: (px - bx) / 70, vy: 2, g: 0.12, r: 10, kind: 'fire', life: 300 }); Sound.play('fire'); }
          if (b.t % 24 === 12) W.projs.push({ x: rnd(left + 30, right - 30), y: T, vx: rnd(-0.8, 0.8), vy: 1, g: 0.15, r: 11, kind: 'meteor', life: 300 });
          if (b.t > 200) { b.st = 'slam'; b.t = 0; b.vy = 4; }
        }
      } else if (b.st === 'slam') {
        b.vy = Math.min(b.vy + 1, 14);
        if (b.onGround && b.t > 3) { W.shake = 22; W.flash = 3; Sound.play('thud'); wave(bx, 5); b.st = 'stun'; b.t = 20; }
      } else if (b.st === 'charge') {
        if (b.t < 35) { b.vx = 0; b.face = Math.sign(px - bx) || b.face; }
        else b.vx = b.face * 7.5 * sp;
      } else if (b.st === 'stun') {
        b.vx = 0;
        if (b.t > 70) { b.st = 'walk'; b.t = 0; }
      }
      const hit = moveX(b);
      if (hit && b.st === 'charge' && b.t >= 35) { b.st = 'stun'; b.t = 0; W.shake = 14; Sound.play('thud'); if (rage) for (let i = 0; i < 3; i++) W.projs.push({ x: rnd(left + 30, right - 30), y: T - i * 50, vx: 0, vy: 0, g: 0.18, r: 11, kind: 'meteor', life: 300 }); }
      if (b.st !== 'fly') moveY(b);
      break;
    }
  }
  b.x = clamp(b.x, left, right - b.w);
}

// ═══════════════ 敵方投射物 ═══════════════
const WAVE_COL = { wave: ['#ff5a1a', '#ffd84a'], slimewave: ['#2fbf4f', '#b8ff8a'], darkwave: ['#5a2aa8', '#c9a6ff'], sandwave: ['#c8955e', '#f6d58a'], steamwave: ['#7a8098', '#e8ecf4'] };
function updateProjectiles() {
  const p = player;
  for (const q of W.projs) {
    q.life--;
    if (q.home > 0) {          // 追蹤飛彈：慢慢轉向勇者
      q.home--;
      const want = Math.atan2(p.y + p.h / 2 - q.y, p.x + p.w / 2 - q.x), cur = Math.atan2(q.vy, q.vx);
      let d = want - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      const na = cur + clamp(d, -0.055, 0.055);
      q.vx = Math.cos(na) * q.sp; q.vy = Math.sin(na) * q.sp;
    }
    if (q.kind === 'missile' && W.frame % 2 === 0) W.parts.push({ x: q.x - q.vx * 3, y: q.y - q.vy * 3, vx: 0, vy: 0, g: -0.02, life: 16, max: 16, color: '#cfd4e0', size: 6, puff: true });
    q.vy += q.g;
    q.x += q.vx; q.y += q.vy;
    if (q.kind.endsWith('wave')) {
      if (isSolid(tile(Math.floor((q.x + Math.sign(q.vx) * q.r) / T), Math.floor(q.y / T)))) q.life = 0;
      if (W.frame % 3 === 0) W.parts.push({ x: q.x, y: q.y + 10, vx: rnd(-0.5, 0.5), vy: -rnd(1, 3), g: 0.05, life: 20, max: 20, color: WAVE_COL[q.kind][0], size: 5 });
    } else if (isSolid(tile(Math.floor(q.x / T), Math.floor(q.y / T)))) {
      q.life = 0;
      if (q.kind === 'bomb') { burst(q.x, q.y, '#ffb347', 14, 3.5); Sound.play('thud'); W.shake = Math.max(W.shake, 4); }
      burst(q.x, q.y, q.kind === 'spore' ? '#b8ff6a' : q.kind === 'ice' || q.kind === 'icicle' ? '#cfefff' : q.kind === 'rock' ? '#c8955e' : q.kind === 'dark' ? '#9b7bff' : '#ffb347', q.kind === 'meteor' ? 14 : 6, q.kind === 'meteor' ? 3.5 : 2);
    }
    if (q.y > H * T + 50 || q.x < W.camX - 200 || q.x > W.camX + VW + 200) q.life = 0;
    if (q.life > 0 && !p.dead && p.inv <= 0) {
      const cx = clamp(q.x, p.x, p.x + p.w), cy = clamp(q.y, p.y, p.y + p.h);
      if ((cx - q.x) ** 2 + (cy - q.y) ** 2 < (q.r - 2) ** 2) {
        if (p.star > 0) { q.life = 0; burst(q.x, q.y, '#ffe066', 6, 2); }
        else { hurt({ x: q.x, w: 0 }); if (!q.kind.endsWith('wave')) q.life = 0; }
      }
    }
  }
  W.projs = W.projs.filter(q => q.life > 0);
}

// ═══════════════ 繪圖工具 ═══════════════
// 精靈以世界座標畫：每個像素 = 2 個世界單位（半解析度畫布上剛好 1:1）
function spr(s, x, y, flip = false, white = false) {
  const img = white ? (flip ? s.whiteL : s.white) : (flip ? s.l : s.r);
  ctx.drawImage(img, Math.round(x / 2) * 2, Math.round(y / 2) * 2, s.w * 2, s.h * 2);
}
// 以底部中央為錨點，可縮放
function sprAt(s, cx, by, flip = false, sx = 1, sy = 1, white = false) {
  const w = s.w * 2 * sx, h = s.h * 2 * sy;
  const img = white ? (flip ? s.whiteL : s.white) : (flip ? s.l : s.r);
  ctx.drawImage(img, Math.round(cx - w / 2), Math.round(by - h), Math.round(w), Math.round(h));
}

// ═══════════════ 繪圖：背景 ═══════════════
function drawBG(th, cx, t) {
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
    sky.addColorStop(0, '#4aa8f8'); sky.addColorStop(1, '#c8ecff');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    ctx.fillStyle = '#fff6b055'; ctx.beginPath(); ctx.arc(780 - cx * 0.02, 95, 70, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.arc(780 - cx * 0.02, 95, 46, 0, 7); ctx.fill();
    for (let i = 0; i < 9; i++) {
      const x = mod(i * 260 - cx * 0.15 - t * 0.15, 2340) - 200, y = 50 + srand(i) * 140, s = 0.7 + srand(i + 9) * 0.6;
      cloud(x, y, s);
    }
    fillWave(0.25, 340, [40, 16], '#8ad080', [0.004, 0.011]);
    fillWave(0.45, 400, [34, 12], '#5cb854', [0.006, 0.017]);
    for (let i = 0; i < 14; i++) {
      const x = mod(i * 170 - cx * 0.45, 2380) - 100, y = 400 + Math.sin((x + cx * 0.45) * 0.006) * 34;
      ctx.fillStyle = '#4c7a3a'; ctx.fillRect(x - 3, y - 30, 6, 30);
      ctx.fillStyle = '#3a8a36'; ctx.beginPath(); ctx.arc(x, y - 38, 20, 0, 7); ctx.fill();
      ctx.fillStyle = '#4ea24a'; ctx.beginPath(); ctx.arc(x - 5, y - 43, 11, 0, 7); ctx.fill();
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
    sky.addColorStop(0, '#7ab0e6'); sky.addColorStop(1, '#eaf5ff');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 9; i++) {
      const x = mod(i * 300 - cx * 0.15, 2700) - 300, s = 160 + srand(i) * 120;
      ctx.fillStyle = '#a0bcd8'; ctx.beginPath(); ctx.moveTo(x - s, 420); ctx.lineTo(x, 420 - s); ctx.lineTo(x + s, 420); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x - s * 0.3, 420 - s * 0.7); ctx.lineTo(x, 420 - s); ctx.lineTo(x + s * 0.3, 420 - s * 0.7);
      ctx.lineTo(x + s * 0.12, 420 - s * 0.62); ctx.lineTo(x, 420 - s * 0.72); ctx.lineTo(x - s * 0.14, 420 - s * 0.62); ctx.fill();
    }
    fillWave(0.35, 430, [16, 8], '#dbeaf7', [0.004, 0.012]);
    for (let i = 0; i < 16; i++) {
      const x = mod(i * 150 - cx * 0.45, 2400) - 100, y = 440 + Math.sin(i * 2.1) * 12;
      ctx.fillStyle = '#4f7e9c';
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x - 22 + k * 4, y - k * 20); ctx.lineTo(x, y - 36 - k * 20); ctx.lineTo(x + 22 - k * 4, y - k * 20); ctx.fill(); }
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x - 8, y - 66); ctx.lineTo(x, y - 76); ctx.lineTo(x + 8, y - 66); ctx.fill();
    }
  } else if (th === 'swamp') {
    sky.addColorStop(0, '#1e2a1a'); sky.addColorStop(0.6, '#3a4a2a'); sky.addColorStop(1, '#6a7a4a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    ctx.fillStyle = '#d8e8a855'; ctx.beginPath(); ctx.arc(700 - cx * 0.02, 120, 60, 0, 7); ctx.fill();
    for (let i = 0; i < 10; i++) {   // 枯樹
      const x = mod(i * 250 - cx * 0.2, 2500) - 150, hgt = 180 + srand(i) * 120;
      ctx.fillStyle = '#1a2414'; ctx.fillRect(x - 8, VH - hgt, 16, hgt);
      ctx.fillRect(x - 40, VH - hgt + 40, 36, 8); ctx.fillRect(x + 6, VH - hgt + 70, 40, 8); ctx.fillRect(x - 44, VH - hgt + 20, 8, 28); ctx.fillRect(x + 40, VH - hgt + 46, 8, 30);
    }
    fillWave(0.4, 440, [14, 8], '#2a3a1e', [0.006, 0.015]);
    ctx.fillStyle = '#c8e8a822'; for (let i = 0; i < 4; i++) ctx.fillRect(0, 300 + i * 50 + Math.sin(t * 0.01 + i) * 10, VW, 18);
    for (let i = 0; i < 16; i++) {   // 螢火蟲
      const x = mod(i * 157 - cx * 0.5 + Math.sin(t * 0.02 + i) * 30, VW + 100) - 50, y = 200 + srand(i + 4) * 260 + Math.cos(t * 0.03 + i) * 14;
      ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.05 + i)); ctx.fillStyle = '#e8ff8a'; ctx.fillRect(x, y, 4, 4);
    }
    ctx.globalAlpha = 1;
  } else if (th === 'factory') {
    sky.addColorStop(0, '#2a2430'); sky.addColorStop(0.7, '#4a3a3a'); sky.addColorStop(1, '#8a5a3a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    const gear = (gx, gy, r, a, col) => {
      ctx.fillStyle = col; ctx.beginPath();
      for (let k = 0; k < 16; k++) { const aa = a + k / 16 * Math.PI * 2, rr = k % 2 ? r : r * 1.18; ctx.lineTo(gx + Math.cos(aa) * rr, gy + Math.sin(aa) * rr); }
      ctx.fill(); ctx.fillStyle = '#2a2430'; ctx.beginPath(); ctx.arc(gx, gy, r * 0.35, 0, 7); ctx.fill();
    };
    for (let i = 0; i < 8; i++) { const x = mod(i * 330 - cx * 0.15, 2640) - 200, y = 120 + srand(i) * 220, r = 50 + srand(i + 3) * 50; gear(x, y, r, t * 0.01 * (i % 2 ? 1 : -1), '#3a3240'); }
    for (let i = 0; i < 9; i++) {   // 煙囪與廠房
      const x = mod(i * 280 - cx * 0.35, 2520) - 150, hgt = 140 + srand(i + 7) * 120;
      ctx.fillStyle = '#2a2228'; ctx.fillRect(x, VH - hgt, 120, hgt); ctx.fillRect(x + 80, VH - hgt - 90, 22, 90);
      ctx.fillStyle = (Math.sin(t * 0.05 + i) > 0) ? '#ffb347' : '#8a5a2a'; ctx.fillRect(x + 20, VH - hgt + 30, 16, 12); ctx.fillRect(x + 50, VH - hgt + 30, 16, 12);
      ctx.fillStyle = '#ffffff22'; ctx.beginPath(); ctx.arc(x + 91 + Math.sin(t * 0.02 + i) * 10, VH - hgt - 110 - (t * 0.3 + i * 40) % 60, 18, 0, 7); ctx.fill();
    }
  } else if (th === 'sky') {
    sky.addColorStop(0, '#1a0f40'); sky.addColorStop(0.55, '#6a3a9a'); sky.addColorStop(1, '#ffb0c8');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 40; i++) {
      const x = mod(srand(i) * 2400 - cx * 0.05, VW), y = srand(i + 30) * 260;
      ctx.globalAlpha = 0.4 + 0.5 * Math.abs(Math.sin(t * 0.03 + i)); ctx.fillStyle = '#fff'; ctx.fillRect(x, y, 3, 3);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff4d8'; ctx.beginPath(); ctx.arc(760 - cx * 0.02, 110, 54, 0, 7); ctx.fill();
    ctx.fillStyle = '#6a3a9a'; ctx.beginPath(); ctx.arc(738 - cx * 0.02, 96, 48, 0, 7); ctx.fill();
    // 漂浮的神殿島
    for (let i = 0; i < 6; i++) {
      const x = mod(i * 420 - cx * 0.2, 2520) - 200, y = 200 + srand(i) * 120 + Math.sin(t * 0.02 + i) * 6, s2 = 0.7 + srand(i + 5) * 0.5;
      ctx.fillStyle = '#4a2a6a'; ctx.beginPath(); ctx.moveTo(x - 70 * s2, y); ctx.lineTo(x + 70 * s2, y); ctx.lineTo(x, y + 70 * s2); ctx.fill();
      ctx.fillStyle = '#d8ccf6'; ctx.fillRect(x - 70 * s2, y - 8, 140 * s2, 10);
      for (let k = -2; k <= 2; k++) ctx.fillRect(x + k * 26 * s2 - 4, y - 50 * s2, 8, 44 * s2);
      ctx.beginPath(); ctx.moveTo(x - 70 * s2, y - 50 * s2); ctx.lineTo(x, y - 80 * s2); ctx.lineTo(x + 70 * s2, y - 50 * s2); ctx.fill();
    }
    for (let i = 0; i < 8; i++) {
      const x = mod(i * 300 - cx * 0.35 - t * 0.2, 2400) - 200, y = 380 + srand(i + 2) * 120;
      ctx.globalAlpha = 0.7; cloud(x, y, 1.1 + srand(i) * 0.6); ctx.globalAlpha = 1;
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
function drawWeather(th, cx, t) {
  if (th === 'snow') {
    ctx.fillStyle = '#ffffffcc';
    for (let i = 0; i < 90; i++) {
      const x = mod(srand(i) * VW + Math.sin(t * 0.01 + i) * 30 - cx * 0.6, VW), y = mod(srand(i + 50) * VH + t * (0.6 + srand(i + 9)), VH);
      ctx.fillRect(x, y, 2 + (i % 3) * 2, 2 + (i % 3) * 2);
    }
  } else if (th === 'castle') {
    for (let i = 0; i < 40; i++) {
      const x = mod(srand(i) * VW + Math.sin(t * 0.02 + i) * 20 - cx * 0.4, VW), y = mod(srand(i + 70) * VH - t * (0.5 + srand(i + 3)), VH);
      ctx.fillStyle = i % 2 ? '#ffb34799' : '#ff5a2a99'; ctx.fillRect(x, y, 4, 4);
    }
  } else if (th === 'swamp') {
    for (let i = 0; i < 20; i++) {
      const x = mod(srand(i) * VW + Math.sin(t * 0.02 + i) * 10 - cx * 0.5, VW), y = mod(srand(i + 70) * VH - t * (0.4 + srand(i + 3) * 0.4), VH);
      ctx.strokeStyle = '#b8ff6a88'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 3 + (i % 3), 0, 7); ctx.stroke();
    }
  } else if (th === 'factory') {
    for (let i = 0; i < 18; i++) {
      const life = (t * 2 + i * 37) % 120;
      if (life > 30) continue;
      const x = mod(srand(i) * VW * 3 - cx * 0.8, VW), y = 60 + srand(i + 9) * 300 + life * 3;
      ctx.fillStyle = life < 10 ? '#fff2a0' : '#ffb347'; ctx.fillRect(x + life * (i % 2 ? 1 : -1), y, 3, 3);
    }
  } else if (th === 'sky') {
    for (let i = 0; i < 30; i++) {
      const x = mod(srand(i) * VW + Math.sin(t * 0.02 + i) * 30 - cx * 0.5, VW), y = mod(srand(i + 70) * VH - t * (0.3 + srand(i + 3) * 0.5), VH);
      ctx.fillStyle = i % 3 ? '#fff4d899' : '#c9a6ff99'; ctx.fillRect(x, y, 3, 3);
    }
  } else if (th === 'desert') {
    ctx.fillStyle = '#fff3d055';
    for (let i = 0; i < 25; i++) {
      const x = mod(srand(i) * VW - t * (2 + srand(i + 3) * 2), VW), y = mod(srand(i + 40) * VH + Math.sin(t * 0.03 + i) * 10, VH);
      ctx.fillRect(x, y, 14, 2);
    }
  }
}

// ═══════════════ 繪圖：地形 ═══════════════
function drawTiles() {
  const th = W.theme, theme = W.def.theme;
  const x0 = Math.max(0, Math.floor(W.camX / T)), x1 = Math.min(W.w - 1, Math.ceil((W.camX + VW) / T));
  const y0 = Math.max(0, Math.floor(W.camY / T)), y1 = Math.min(H - 1, Math.ceil((W.camY + VH) / T));
  const t = W.frame;
  const bumpOf = (tx, ty) => { for (const b of W.bumps) if (b.tx === tx && b.ty === ty) return -Math.sin(b.t / 12 * Math.PI) * 10; return 0; };
  const qFrame = (t >> 4) % 4 === 0 ? 'q1' : 'q0';
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const c = W.grid[ty][tx];
    if (c === ' ') continue;
    const x = tx * T, y = ty * T;
    switch (c) {
      case '#': {
        const above = ty > 0 ? W.grid[ty - 1][tx] : '#';
        const exposed = !isSolid(above) && above !== 'L';
        spr(SPR.tile(exposed ? 'top' : 'ground', theme), x, y);
        break;
      }
      case '=': spr(SPR.tile('hard', theme), x, y); break;
      case 'b': spr(SPR.tile('brick', theme), x, y + bumpOf(tx, ty)); break;
      case 'Q': spr(SPR.tile(qFrame), x, y + bumpOf(tx, ty)); break;
      case 'U': spr(SPR.tile('used'), x, y + bumpOf(tx, ty)); break;
      case '-': {
        ctx.fillStyle = '#2a1a3a'; ctx.fillRect(x, y, T, 12);
        ctx.fillStyle = th.plank; ctx.fillRect(x, y + 2, T, 8);
        ctx.fillStyle = '#ffffff55'; ctx.fillRect(x, y + 2, T, 2);
        ctx.fillStyle = '#00000044'; ctx.fillRect(x + 30, y + 2, 2, 8);
        break;
      }
      case '^': case 'v': {
        ctx.fillStyle = '#2a1a3a';
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const sx = x + k * 10 + 1;
          if (c === '^') { ctx.moveTo(sx - 1, y + T); ctx.lineTo(sx + 5, y + 7); ctx.lineTo(sx + 11, y + T); }
          else { ctx.moveTo(sx - 1, y); ctx.lineTo(sx + 5, y + 25); ctx.lineTo(sx + 11, y); }
        }
        ctx.fill();
        ctx.fillStyle = th.spike;
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const sx = x + 2 + k * 10;
          if (c === '^') { ctx.moveTo(sx, y + T); ctx.lineTo(sx + 4, y + 11); ctx.lineTo(sx + 8, y + T); }
          else { ctx.moveTo(sx, y); ctx.lineTo(sx + 4, y + 21); ctx.lineTo(sx + 8, y); }
        }
        ctx.fill();
        break;
      }
      case 'L': {
        const above = ty > 0 ? W.grid[ty - 1][tx] : ' ', LQ = LIQUID[theme] || LIQUID.default;
        ctx.fillStyle = LQ[0]; ctx.fillRect(x, y, T, T);
        if (above !== 'L') {
          ctx.fillStyle = LQ[1];
          ctx.beginPath(); ctx.moveTo(x, y + T);
          for (let k = 0; k <= 8; k++) ctx.lineTo(x + k * 4, y + 6 + Math.sin((x + k * 4) * 0.15 + t * 0.12) * 3);
          ctx.lineTo(x + T, y + T); ctx.fill();
          ctx.fillStyle = LQ[2];
          ctx.fillRect(x + mod(t * 0.7 + tx * 11, T), y + 10, 4, 2);
        } else {
          ctx.fillStyle = LQ[3]; ctx.fillRect(x + srand(tx + ty) * 20, y + 8, 8, 4);
        }
        break;
      }
      case 'C': {
        const s = SPR.coin();
        const k = Math.max(0.2, Math.abs(Math.cos(t * 0.08 + tx * 0.5)));
        sprAt(s, x + 16, y + 29 + Math.round(Math.sin(t * 0.08 + tx) * 2), false, k, 1);
        break;
      }
      case 'K': {
        ctx.fillStyle = '#2a1a3a'; ctx.fillRect(x, y + 6, T, T - 6);
        ctx.fillStyle = '#3a3a48'; ctx.fillRect(x + 2, y + 8, T - 4, T - 10);
        ctx.fillStyle = '#56566a'; ctx.fillRect(x + 2, y + 8, T - 4, 4);
        ctx.fillStyle = '#ffcf3f'; ctx.fillRect(x + 12, y + 18, 8, 8);
        break;
      }
      case '%': {
        ctx.fillStyle = '#2a1a3a'; ctx.fillRect(x, y, T, T);
        ctx.fillStyle = '#8a7676'; ctx.fillRect(x + 2, y + 2, T - 4, T - 4);
        ctx.fillStyle = '#4a3a3a'; ctx.beginPath(); ctx.arc(x + 16, y + 16, 6, 0, 7); ctx.fill();
        break;
      }
      case 'M': {   // 彈跳蘑菇
        const by = y + bumpOf(tx, ty) * -0.6;
        ctx.fillStyle = '#2a1a3a'; ctx.fillRect(x + 9, by + 12, 14, T - 12);
        ctx.fillStyle = '#f2e2c4'; ctx.fillRect(x + 11, by + 14, 10, T - 14);
        ctx.fillStyle = '#2a1a3a'; ctx.beginPath(); ctx.ellipse(x + 16, by + 14, 18, 14, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 2, by + 12, T + 4, 5);
        ctx.fillStyle = '#ff4d6d'; ctx.beginPath(); ctx.ellipse(x + 16, by + 13, 16, 12, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 9, by + 7, 3, 0, 7); ctx.arc(x + 21, by + 5, 3.5, 0, 7); ctx.fill();
        break;
      }
      case '>': case '<': {   // 輸送帶
        const dir = c === '>' ? 1 : -1;
        ctx.fillStyle = '#2a2e3a'; ctx.fillRect(x, y, T, T);
        ctx.fillStyle = '#4a5064'; ctx.fillRect(x, y + 2, T, 10);
        ctx.fillStyle = '#ffd23f';
        const off = mod(t * 1.15 * dir, 16);
        for (let k = -1; k < 3; k++) {
          const ax = x + k * 16 + off;
          if (ax < x - 2 || ax > x + T - 6) continue;
          ctx.beginPath();
          if (dir > 0) { ctx.moveTo(ax, y + 3); ctx.lineTo(ax + 6, y + 7); ctx.lineTo(ax, y + 11); }
          else { ctx.moveTo(ax + 6, y + 3); ctx.lineTo(ax, y + 7); ctx.lineTo(ax + 6, y + 11); }
          ctx.fill();
        }
        ctx.fillStyle = '#6a7288'; for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.arc(x + 8 + k * 16, y + 22, 5, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#2a2e3a'; for (let k = 0; k < 2; k++) { const a = t * 0.12 * dir; ctx.fillRect(x + 8 + k * 16 + Math.cos(a) * 3 - 1, y + 22 + Math.sin(a) * 3 - 1, 2, 2); }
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
  const t = W.frame, theme = W.def.theme;
  switch (e.type) {
    case 'slime': {
      const f = e.onGround === false && e.vy < 0 ? 1 : (Math.floor(e.anim) % 2);
      sprAt(SPR.slime(f, theme), e.x + e.w / 2, e.y + e.h, e.vx > 0);
      break;
    }
    case 'spiky': sprAt(SPR.spiky(Math.floor(e.anim) % 2), e.x + e.w / 2, e.y + e.h, e.vx < 0); break;
    case 'frog': {
      const air = !e.onGround;
      sprAt(SPR.frog(air ? 1 : 0, theme), e.x + e.w / 2, e.y + e.h, false, air ? 0.9 : 1, air ? 1.1 : 1);
      break;
    }
    case 'bat': sprAt(SPR.bat(Math.floor(t / 7) % 2, theme), e.x + e.w / 2, e.y + e.h, false); break;
    case 'coinpop': sprAt(SPR.coin(), e.x + 10, e.y + 26, false, Math.max(0.2, Math.abs(Math.cos(e.t * 0.4))), 1); break;
    case 'cannon': {
      const cx = e.x + 16, cy = e.y + 12;
      ctx.fillStyle = '#2a1a3a';
      ctx.fillRect(e.face > 0 ? cx - 2 : cx - 24, cy - 9, 26, 18);
      ctx.fillStyle = '#44445a'; ctx.fillRect(e.face > 0 ? cx : cx - 22, cy - 7, 22, 14);
      ctx.fillStyle = '#2a1a3a'; ctx.beginPath(); ctx.arc(cx, cy, 13, 0, 7); ctx.fill();
      ctx.fillStyle = '#56566e'; ctx.beginPath(); ctx.arc(cx, cy, 10, 0, 7); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(e.face > 0 ? cx + 18 : cx - 22, cy - 8, 4, 16);
      if (e.timer < 20) { ctx.fillStyle = '#ff5a2a'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 7); ctx.fill(); }
      break;
    }
    case 'crusher': {
      ctx.fillStyle = '#3e4254'; ctx.fillRect(e.x + e.w / 2 - 7, e.oy - T, 14, e.y - e.oy + T);
      ctx.fillStyle = '#6a7088'; ctx.fillRect(e.x + e.w / 2 - 3, e.oy - T, 4, e.y - e.oy + T);
      const shk = e.st === 'shake' ? Math.sin(t * 2) * 2 : 0;
      ctx.fillStyle = '#2a1a3a'; ctx.fillRect(e.x - 2 + shk, e.y - 2, e.w + 4, e.h + 4);
      ctx.fillStyle = '#7a8098'; ctx.fillRect(e.x + shk, e.y, e.w, e.h - 10);
      ctx.fillStyle = '#ffd23f'; for (let k = 0; k < 4; k++) ctx.fillRect(e.x + 4 + k * 16 + shk, e.y + 6, 8, 14);
      ctx.fillStyle = '#4a5064'; ctx.fillRect(e.x + shk, e.y + e.h - 10, e.w, 10);
      ctx.fillStyle = '#c8ccd8'; for (let k = 0; k < 8; k++) { ctx.beginPath(); ctx.moveTo(e.x + k * 8 + shk, e.y + e.h - 2); ctx.lineTo(e.x + k * 8 + 4 + shk, e.y + e.h + 4); ctx.lineTo(e.x + k * 8 + 8 + shk, e.y + e.h - 2); ctx.fill(); }
      break;
    }
    case 'podoboo': {
      if (e.hidden) break;
      const up = e.vy < 0, PQ = W.def.theme === 'swamp' ? ['#4ac83a', '#e0ffa0'] : ['#ff5a1a', '#ffd84a'];
      ctx.save(); ctx.translate(e.x + 10, e.y + 11); if (!up) ctx.scale(1, -1);
      ctx.fillStyle = '#2a1a3a'; ctx.beginPath(); ctx.moveTo(-12, 2); ctx.quadraticCurveTo(0, -26, 12, 2); ctx.arc(0, 2, 12, 0, Math.PI); ctx.fill();
      ctx.fillStyle = PQ[0]; ctx.beginPath(); ctx.moveTo(-10, 2); ctx.quadraticCurveTo(0, -22, 10, 2); ctx.arc(0, 2, 10, 0, Math.PI); ctx.fill();
      ctx.fillStyle = PQ[1]; ctx.beginPath(); ctx.arc(0, 4, 6, 0, 7); ctx.fill();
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
      const jx = e.st === 'shake' ? Math.sin(t * 2) * 2 : 0;
      ctx.fillStyle = '#2a1a3a';
      ctx.beginPath(); ctx.moveTo(e.x - 2 + jx, e.y); ctx.lineTo(e.x + 18 + jx, e.y); ctx.lineTo(e.x + 8 + jx, e.y + e.h + 3); ctx.fill();
      ctx.fillStyle = '#cfefff';
      ctx.beginPath(); ctx.moveTo(e.x + jx, e.y); ctx.lineTo(e.x + 16 + jx, e.y); ctx.lineTo(e.x + 8 + jx, e.y + e.h); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(e.x + 4 + jx, e.y, 4, 12);
      break;
    }
    case 'move': case 'fall': {
      if (e.gone) break;
      const jx = e.st === 'shake' ? Math.sin(t * 1.5) * 2 : 0;
      const col = e.type === 'fall' ? '#d08a4a' : '#8a9ab8';
      ctx.fillStyle = '#2a1a3a'; ctx.fillRect(e.x + jx - 2, e.y - 2, e.w + 4, e.h + 4);
      ctx.fillStyle = col; ctx.fillRect(e.x + jx, e.y, e.w, e.h);
      ctx.fillStyle = '#ffffff66'; ctx.fillRect(e.x + jx, e.y, e.w, 4);
      ctx.fillStyle = '#00000044'; ctx.fillRect(e.x + jx, e.y + e.h - 4, e.w, 4);
      ctx.fillStyle = e.type === 'fall' ? '#8a5a2a' : '#5a6a88';
      for (let k = 8; k < e.w; k += 16) ctx.fillRect(e.x + k + jx, e.y + 5, 4, 4);
      break;
    }
    case 'flag': {
      ctx.fillStyle = '#2a1a3a'; ctx.fillRect(e.x + 3, e.y - 2, 8, e.h + 2);
      ctx.fillStyle = '#eee'; ctx.fillRect(e.x + 5, e.y, 4, e.h);
      ctx.fillStyle = '#2a1a3a'; ctx.fillRect(e.x - 2, e.y + e.h - 8, 18, 8);
      ctx.fillStyle = '#888'; ctx.fillRect(e.x, e.y + e.h - 6, 14, 6);
      const fy = e.raised ? e.y + 2 : e.y + e.h - 30;
      ctx.fillStyle = '#2a1a3a';
      ctx.beginPath(); ctx.moveTo(e.x + 9, fy - 2); ctx.lineTo(e.x + 35, fy + 7 + Math.sin(e.wave) * 2); ctx.lineTo(e.x + 9, fy + 18); ctx.fill();
      ctx.fillStyle = e.raised ? '#4cd964' : '#ff5a5a';
      ctx.beginPath(); ctx.moveTo(e.x + 9, fy); ctx.lineTo(e.x + 31, fy + 7 + Math.sin(e.wave) * 2); ctx.lineTo(e.x + 9, fy + 15); ctx.fill();
      break;
    }
    case 'heart': spr(SPR.heart(), e.x + 1, e.y + 2); break;
    case 'item': {
      ctx.fillStyle = ITEMS[e.kind].col + '44'; ctx.beginPath(); ctx.arc(e.x + 10, e.y + 10, 15 + Math.sin(t * 0.15) * 2, 0, 7); ctx.fill();
      drawIcon(e.kind, e.x + 10, e.y + 10, 0.95); break;
    }
    case 'skill': {
      const sk = SKILLS[e.kind], cx = e.x + 12, cy = e.y + 12;
      ctx.fillStyle = sk.col + '33'; ctx.beginPath(); ctx.arc(cx, cy, 26 + Math.sin(t * 0.12) * 4, 0, 7); ctx.fill();
      ctx.fillStyle = sk.col + '66'; ctx.beginPath(); ctx.arc(cx, cy, 18, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { const a = t * 0.05 + i * Math.PI / 2; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24, 2, 0, 7); ctx.stroke(); }
      drawIcon(e.kind, cx, cy, 1.25); break;
    }
    case 'star': sprAt(SPR.star((t >> 2) % 2), e.x + e.w / 2, e.y + e.h); break;
    case 'sign': spr(SPR.sign(), e.x, e.y); break;
    case 'goal': {
      const open = W.bossDone;
      ctx.fillStyle = '#2a1a3a'; ctx.fillRect(e.x + 5, e.y - 2, 11, e.h + 2);
      ctx.fillStyle = '#e0e0e0'; ctx.fillRect(e.x + 8, e.y, 5, e.h);
      ctx.fillStyle = '#2a1a3a'; ctx.beginPath(); ctx.arc(e.x + 10, e.y, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(e.x + 10, e.y, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a1a3a'; ctx.fillRect(e.x - 4, e.y + e.h - 12, 30, 12);
      ctx.fillStyle = '#666'; ctx.fillRect(e.x - 2, e.y + e.h - 10, 26, 10);
      ctx.fillStyle = open ? '#ffd84a' : '#777';
      ctx.beginPath(); ctx.moveTo(e.x + 13, e.y + 8); ctx.lineTo(e.x + 56, e.y + 22 + Math.sin(t * 0.1) * 3); ctx.lineTo(e.x + 13, e.y + 38); ctx.fill();
      ctx.fillStyle = open ? '#ff5a2a' : '#555'; star(e.x + 28, e.y + 23, 6);
      if (open) { ctx.globalAlpha = 0.25 + 0.15 * Math.sin(t * 0.1); ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.arc(e.x + 10, e.y + 60, 70, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
      break;
    }
    case 'boss': drawBoss(e); break;
    case 'wclone': drawBoss(e); break;
  }
}
// 技能與道具圖示：以 (cx, cy) 為中心、約 22×22 大小 × k
function drawIcon(kind, cx, cy, k = 1) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const O = '#2a1a3a';
  const fillPath = (col, draw) => { ctx.beginPath(); draw(); ctx.lineWidth = 4; ctx.strokeStyle = O; ctx.stroke(); ctx.fillStyle = col; ctx.fill(); };
  switch (kind) {
    case 'dash':   // 疾風靴
      fillPath('#3aa8e8', () => { ctx.moveTo(-6, -10); ctx.lineTo(2, -10); ctx.lineTo(2, 2); ctx.lineTo(10, 3); ctx.lineTo(10, 9); ctx.lineTo(-6, 9); ctx.closePath(); });
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-6, -10, 8, 3);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-8, -4); ctx.lineTo(-13, -7); ctx.moveTo(-8, 0); ctx.lineTo(-14, 0); ctx.moveTo(-8, 4); ctx.lineTo(-13, 7); ctx.stroke();
      break;
    case 'glide':  // 蝙蝠斗篷
      fillPath('#7a4ac8', () => { ctx.moveTo(0, -10); ctx.lineTo(11, 8); ctx.lineTo(6, 5); ctx.lineTo(3, 9); ctx.lineTo(0, 5); ctx.lineTo(-3, 9); ctx.lineTo(-6, 5); ctx.lineTo(-11, 8); ctx.closePath(); });
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, -8, 3, 0, 7); ctx.fill();
      ctx.fillStyle = '#b48aff'; ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(5, 4); ctx.lineTo(-5, 4); ctx.fill();
      break;
    case 'boomer': // 回力鏢
      ctx.strokeStyle = O; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-10, 7); ctx.lineTo(0, -8); ctx.lineTo(10, 7); ctx.stroke();
      ctx.strokeStyle = '#ff9a2a'; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-8, 5); ctx.lineTo(0, -6); ctx.stroke();
      break;
    case 'wall':   // 攀岩爪
      fillPath('#9ab0c8', () => { ctx.rect(-9, -2, 14, 11); });
      ctx.strokeStyle = O; ctx.lineWidth = 6;
      ctx.beginPath(); for (const y of [-9, -3, 3]) { ctx.moveTo(4, y + 6); ctx.lineTo(9, y + 2); ctx.lineTo(12, y + 6); } ctx.stroke();
      ctx.strokeStyle = '#e8f6ff'; ctx.lineWidth = 2.5; ctx.stroke();
      break;
    case 'fire':   // 火焰之心
      fillPath('#ff4a2a', () => { ctx.moveTo(0, 11); ctx.bezierCurveTo(-14, 2, -9, -9, -3, -12); ctx.bezierCurveTo(-3, -6, 0, -5, 2, -9); ctx.bezierCurveTo(9, -4, 13, 2, 0, 11); });
      ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(0, 8); ctx.bezierCurveTo(-8, 2, -5, -4, -1, -6); ctx.bezierCurveTo(0, -2, 3, -2, 3, -4); ctx.bezierCurveTo(7, 0, 7, 3, 0, 8); ctx.fill();
      ctx.fillStyle = '#fff2a0'; ctx.beginPath(); ctx.arc(0, 4, 2.5, 0, 7); ctx.fill();
      break;
    case 'pound':  // 隕石鐵靴
      fillPath('#8a7ab0', () => { ctx.moveTo(-7, -11); ctx.lineTo(3, -11); ctx.lineTo(3, 0); ctx.lineTo(11, 1); ctx.lineTo(11, 7); ctx.lineTo(-7, 7); ctx.closePath(); });
      ctx.fillStyle = '#c8a0ff'; ctx.fillRect(-7, -11, 10, 3); ctx.fillRect(-7, 3, 18, 4);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-10, 11); ctx.lineTo(-13, 13); ctx.moveTo(2, 11); ctx.lineTo(2, 14); ctx.moveTo(12, 11); ctx.lineTo(15, 13); ctx.stroke();
      break;
    case 'charge': // 能量核心
      fillPath('#2ad8a8', () => { ctx.moveTo(0, -12); ctx.lineTo(10, -4); ctx.lineTo(10, 6); ctx.lineTo(0, 12); ctx.lineTo(-10, 6); ctx.lineTo(-10, -4); ctx.closePath(); });
      ctx.fillStyle = '#9affe0'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-1, -1, 2.5, 0, 7); ctx.fill();
      break;
    case 'bag':    // 金幣袋
      fillPath('#c8843a', () => { ctx.moveTo(-4, -7); ctx.lineTo(4, -7); ctx.bezierCurveTo(14, 0, 12, 10, 0, 10); ctx.bezierCurveTo(-12, 10, -14, 0, -4, -7); });
      fillPath('#8a5422', () => { ctx.moveTo(-5, -11); ctx.lineTo(5, -11); ctx.lineTo(3, -7); ctx.lineTo(-3, -7); ctx.closePath(); });
      ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(0, 3, 4.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#a8701a'; ctx.fillRect(-1, 0, 2, 6);
      break;
    case 'magnet': // 磁鐵
      ctx.strokeStyle = O; ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(-7, 10); ctx.lineTo(-7, -1); ctx.arc(0, -1, 7, Math.PI, 0); ctx.lineTo(7, 10); ctx.stroke();
      ctx.strokeStyle = '#ff4d5a'; ctx.lineWidth = 6.5; ctx.stroke();
      ctx.fillStyle = '#e8e8f0'; ctx.fillRect(-10, 5, 6, 5); ctx.fillRect(4, 5, 6, 5);
      break;
    case 'hourglass': // 沙漏
      fillPath('#e8f6ff', () => { ctx.moveTo(-8, -10); ctx.lineTo(8, -10); ctx.lineTo(1, 0); ctx.lineTo(8, 10); ctx.lineTo(-8, 10); ctx.lineTo(-1, 0); ctx.closePath(); });
      ctx.fillStyle = '#f2c46a'; ctx.beginPath(); ctx.moveTo(-4, -5); ctx.lineTo(4, -5); ctx.lineTo(0, 0); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-6, 9); ctx.lineTo(6, 9); ctx.lineTo(0, 3); ctx.fill();
      ctx.fillStyle = '#8a5422'; ctx.fillRect(-10, -12, 20, 3); ctx.fillRect(-10, 9, 20, 3);
      break;
    case 'shield': // 冰晶護盾
      fillPath('#7ac8ff', () => { ctx.moveTo(0, -11); ctx.lineTo(10, -7); ctx.lineTo(8, 4); ctx.lineTo(0, 11); ctx.lineTo(-8, 4); ctx.lineTo(-10, -7); ctx.closePath(); });
      ctx.fillStyle = '#e8f8ff'; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(6, -4); ctx.lineTo(5, 3); ctx.lineTo(0, 7); ctx.fill();
      break;
    case 'watch':  // 時停懷錶
      fillPath('#ffd23f', () => { ctx.arc(0, 2, 10, 0, 7); });
      ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.arc(0, 2, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(-2, -12, 4, 4);
      ctx.strokeStyle = O; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, -3); ctx.moveTo(0, 2); ctx.lineTo(4, 3); ctx.stroke();
      break;
  }
  ctx.restore();
}
function drawBoomer(b) {
  ctx.save(); ctx.translate(b.x + 9, b.y + 9); ctx.rotate(b.rot);
  if (b.fire) { ctx.fillStyle = '#ff5a1a66'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, 7); ctx.fill(); }
  drawIcon('boomer', 0, 0, 1);
  ctx.restore();
}

function star(x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.fill();
}

function drawCorpse(c) {
  if (c.type === 'coinpop') { drawEnt(c); return; }
  ctx.save();
  if (c.mode === 'flat') {
    ctx.translate(c.x + c.w / 2, c.y + c.h);
    ctx.scale(1.3, 0.35);
    ctx.translate(-(c.x + c.w / 2), -(c.y + c.h));
    if (c.t > 18) ctx.globalAlpha = 1 - (c.t - 18) / 8;
  } else {
    ctx.translate(c.x + c.w / 2, c.y + c.h / 2);
    ctx.rotate(Math.PI);
    ctx.translate(-(c.x + c.w / 2), -(c.y + c.h / 2));
  }
  drawEnt(c);
  ctx.restore();
}

function drawBoss(b) {
  if (b.dead) return;
  if (b.beam && W.arena) {
    const bm = b.beam, L = (W.arena.x0 + 1) * T, R = W.arena.x1 * T;
    if (bm.t < 50) { ctx.fillStyle = (bm.t >> 2) % 2 ? '#ff3b3b99' : '#ff3b3b44'; ctx.fillRect(L, bm.y - 1, R - L, 3); }
    else { const k = 1 - (bm.t - 50) / 30; ctx.fillStyle = `rgba(255,60,60,${0.6 * k})`; ctx.fillRect(L, bm.y - 12, R - L, 24); ctx.fillStyle = `rgba(255,255,255,${k})`; ctx.fillRect(L, bm.y - 4, R - L, 8); }
  }
  if (b.marks) for (const m of b.marks) {
    const a = 0.25 + 0.25 * Math.sin(W.frame * 0.6);
    ctx.fillStyle = `rgba(155,123,255,${a})`; ctx.fillRect(m.x - 14, 0, 28, 13 * T);
    ctx.fillStyle = '#c9a6ff'; ctx.fillRect(m.x - 18, 13 * T - 6, 36, 6);
  }
  const t = W.frame, x = b.x, y = b.y, w = b.w, h = b.h;
  if (b.st !== 'phase' && b.inv > 10 && Math.floor(b.inv / 4) % 2 === 0) return;
  ctx.save();
  ctx.globalAlpha = clamp(b.alpha, 0, 1);
  // 第二階段：腳下與身後的紅色氣場
  if (b.type === 'boss' && (b.phase >= 2 || b.st === 'phase')) {
    const k = b.st === 'phase' ? Math.min(1, b.t / 40) : 1;
    const g = ctx.createRadialGradient(x + w / 2, y + h / 2, 4, x + w / 2, y + h / 2, Math.max(w, h) * (0.9 + 0.08 * Math.sin(t * 0.2)));
    g.addColorStop(0, `rgba(255,60,40,${0.45 * k})`); g.addColorStop(1, 'rgba(255,60,40,0)');
    ctx.fillStyle = g; ctx.fillRect(x - w, y - h, w * 3, h * 3);
  }
  if (b.st === 'dying' || (b.st === 'phase' && b.t > 30)) ctx.translate(rnd(-4, 4), rnd(-3, 3));
  if ((b.st === 'prep') || (b.kind === 'dragon' && b.st === 'charge' && b.t < 35)) ctx.translate(Math.sin(t * 2) * 2, 0);
  // 輪廓：先畫一層加粗的深色影子
  const f = b.face;
  const drawShape = () => {
    switch (b.kind) {
      case 'slime': {
        const sq = b.onGround ? Math.sin(t * 0.15) * 3 : -4;
        ctx.fillStyle = '#2fbf4f';
        ctx.beginPath(); ctx.ellipse(x + w / 2, y + h - 26 + sq / 2, w / 2 + sq, 30 - sq, 0, Math.PI, 0); ctx.lineTo(x + w + sq, y + h); ctx.lineTo(x - sq, y + h); ctx.fill();
        ctx.fillStyle = '#ffffff44'; ctx.beginPath(); ctx.ellipse(x + 18, y + 18, 8, 5, -0.5, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd84a';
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
        const sx = x + w / 2 + f * 22;
        ctx.fillStyle = '#7a5428'; ctx.fillRect(sx - 2, y + 10, 4, h - 10);
        ctx.fillStyle = '#bfefff'; ctx.beginPath(); ctx.arc(sx, y + 8, 7, 0, 7); ctx.fill();
        break;
      }
      case 'shroom': {
        const rage = b.phase >= 2;
        const sq = b.onGround ? Math.sin(t * 0.15) * 2 : -3;
        ctx.fillStyle = '#f2e2c4'; ctx.fillRect(x + w * 0.27, y + h * 0.42, w * 0.46, h * 0.58);
        ctx.fillStyle = '#d8c09a'; ctx.fillRect(x + w * 0.27, y + h - 6, w * 0.46, 6);
        eyes(x + w / 2 + f * 4, y + h * 0.62, f, 16, 5);
        ctx.fillStyle = '#5a2a1a'; ctx.fillRect(x + w / 2 - 8 + f * 4, y + h * 0.8, 16, 4);
        ctx.fillStyle = rage ? '#8a2ad8' : '#d83a3a';
        ctx.beginPath(); ctx.ellipse(x + w / 2, y + h * 0.46 + sq, w / 2 + 8, h * 0.44, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = rage ? '#5a1a9a' : '#a82a2a'; ctx.fillRect(x - 8, y + h * 0.42 + sq, w + 16, 7);
        ctx.fillStyle = rage ? '#b8ff6a' : '#ffffff';
        for (const [dx, dy, r] of [[-22, -18, 7], [4, -24, 6], [24, -12, 7], [-6, -8, 5], [-30, -4, 4], [32, -2, 4]]) { ctx.beginPath(); ctx.arc(x + w / 2 + dx, y + h * 0.46 + sq + dy, r, 0, 7); ctx.fill(); }
        if (b.puff > 0) { ctx.fillStyle = '#b8ff6a66'; ctx.beginPath(); ctx.arc(x + w / 2, y - 6, 16 + (12 - b.puff), 0, 7); ctx.fill(); }
        break;
      }
      case 'mech': {
        const rage = b.phase >= 2, walk = b.st === 'walk' && b.onGround ? Math.sin(t * 0.25) * 3 : 0;
        ctx.save(); ctx.translate(x + w / 2, y); ctx.scale(f, 1); ctx.translate(-w / 2, 0);
        if (b.st === 'rocket' || (b.st === 'slam' && !b.onGround)) {
          ctx.fillStyle = '#ffb347'; for (const lx of [23, w - 23]) { ctx.beginPath(); ctx.moveTo(lx - 8, h); ctx.lineTo(lx, h + 18 + Math.random() * 10); ctx.lineTo(lx + 8, h); ctx.fill(); }
        }
        ctx.fillStyle = '#4a5064'; ctx.fillRect(14, h - 26 + walk, 18, 26 - walk); ctx.fillRect(w - 32, h - 26 - walk, 18, 26 + walk);
        ctx.fillStyle = '#2a2e3a'; ctx.fillRect(10, h - 6, 26, 6); ctx.fillRect(w - 36, h - 6, 26, 6);
        ctx.fillStyle = '#5a6274'; ctx.fillRect(-6, 32, 14, 24);
        ctx.fillStyle = '#8a92a8'; ctx.fillRect(6, 26, w - 12, h - 52);
        ctx.fillStyle = '#6a7288'; ctx.fillRect(6, h - 34, w - 12, 8);
        ctx.fillStyle = '#ffd23f'; for (let k = 0; k < 4; k++) ctx.fillRect(10 + k * 16, h - 34, 8, 8);
        ctx.fillStyle = rage ? '#ff3b3b' : '#ffb347'; ctx.beginPath(); ctx.arc(w / 2, 48, 9 + Math.sin(t * 0.2) * 2, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff2c0'; ctx.beginPath(); ctx.arc(w / 2, 48, 4, 0, 7); ctx.fill();
        ctx.fillStyle = '#a0a8bc'; ctx.fillRect(w / 2 - 18, 2, 36, 26);
        ctx.fillStyle = '#1a1e28'; ctx.fillRect(w / 2 - 14, 10, 28, 9);
        ctx.fillStyle = rage ? '#ff2a2a' : '#ff6a3a'; ctx.fillRect(w / 2 + 2, 12, 10, 5);
        ctx.fillStyle = '#6a7288'; ctx.fillRect(w / 2 - 2, -10, 4, 12);
        ctx.fillStyle = (t >> 3) % 2 ? '#ff3b3b' : '#ffe066'; ctx.beginPath(); ctx.arc(w / 2, -12, 4, 0, 7); ctx.fill();
        ctx.fillStyle = '#5a6274'; ctx.fillRect(w - 14, 34, 24, 14);
        ctx.fillStyle = '#2a2e3a'; ctx.fillRect(w + 6, 36, 6, 10);
        if (b.st === 'laser' && b.t < 60) { ctx.fillStyle = (t >> 1) % 2 ? '#ff3b3b' : '#ffe066'; ctx.fillRect(w + 8, 38, 6, 6); }
        ctx.restore();
        break;
      }
      case 'king': {
        const ph = b.phase || 1;
        // 黑洞
        if (b.st === 'hole' && b.t > 20) {
          const r = 50 + Math.sin(t * 0.3) * 6;
          const gr = ctx.createRadialGradient(x + w / 2, y + h / 2, 4, x + w / 2, y + h / 2, r * 2);
          gr.addColorStop(0, '#000000ee'); gr.addColorStop(0.5, '#3a1a6a88'); gr.addColorStop(1, '#3a1a6a00');
          ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, r * 2, 0, 7); ctx.fill();
        }
        ctx.save(); ctx.translate(x + w / 2, y); ctx.scale(f, 1);
        const cw = Math.sin(t * 0.1) * 4;
        // 披風
        ctx.fillStyle = ph >= 3 ? '#8a0a2a' : '#4a1a7a';
        ctx.beginPath(); ctx.moveTo(-12, 22); ctx.lineTo(-34 - cw, h); ctx.lineTo(20, h); ctx.lineTo(12, 22); ctx.fill();
        ctx.fillStyle = '#1a0a2a';
        ctx.beginPath(); ctx.moveTo(-6, 22); ctx.lineTo(-26 - cw, h - 4); ctx.lineTo(10, h - 4); ctx.fill();
        // 身體（盔甲）
        ctx.fillStyle = '#2a2238'; ctx.fillRect(-16, 26, 32, h - 40);
        ctx.fillStyle = '#4a3e60'; ctx.fillRect(-16, 26, 32, 6); ctx.fillRect(-4, 32, 8, h - 46);
        ctx.fillStyle = '#c9a6ff'; ctx.beginPath(); ctx.arc(0, 44, 5, 0, 7); ctx.fill();
        ctx.fillStyle = '#1a1424'; ctx.fillRect(-14, h - 14, 11, 14); ctx.fillRect(4, h - 14, 11, 14);
        // 肩甲
        ctx.fillStyle = '#5a4a78'; ctx.beginPath(); ctx.arc(-15, 28, 9, 0, 7); ctx.arc(15, 28, 9, 0, 7); ctx.fill();
        // 頭盔與王冠
        ctx.fillStyle = '#2a2238'; ctx.beginPath(); ctx.arc(0, 14, 14, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath(); ctx.moveTo(-13, 4); ctx.lineTo(-13, -10); ctx.lineTo(-6, -2); ctx.lineTo(0, -14); ctx.lineTo(6, -2); ctx.lineTo(13, -10); ctx.lineTo(13, 4); ctx.fill();
        ctx.fillStyle = '#ff3b5a'; ctx.beginPath(); ctx.arc(0, -2, 2.5, 0, 7); ctx.fill();
        // 角
        ctx.fillStyle = '#e8e0f0';
        ctx.beginPath(); ctx.moveTo(-12, 10); ctx.quadraticCurveTo(-26, 4, -24, -10); ctx.lineTo(-16, 4); ctx.fill();
        ctx.beginPath(); ctx.moveTo(12, 10); ctx.quadraticCurveTo(26, 4, 24, -10); ctx.lineTo(16, 4); ctx.fill();
        // 發光的眼睛
        const ec = ph >= 3 ? '#ffffff' : '#ff3b3b';
        ctx.fillStyle = ec; ctx.fillRect(1, 11, 9, 4); ctx.fillRect(-8, 11, 6, 4);
        // 闇之劍
        const sw = b.st === 'sword' && b.t >= 36;
        ctx.save(); ctx.translate(18, 46); ctx.rotate(sw ? Math.PI / 2 : b.st === 'sword' ? -0.9 : 0.35);
        ctx.fillStyle = '#ffd23f'; ctx.fillRect(-7, -3, 14, 5);
        ctx.fillStyle = '#c9a6ff'; ctx.fillRect(-3, -48, 6, 46);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -46, 2, 40);
        ctx.restore();
        if (sw) { ctx.fillStyle = '#c9a6ff55'; ctx.fillRect(10, 30, 60, 30); }
        ctx.restore();
        break;
      }
      case 'dragon': {
        const rage = b.phase >= 2;
        const body = rage ? '#d12a1a' : '#b83a1a', belly = '#ffb347';
        ctx.save(); ctx.translate(x + w / 2, y); ctx.scale(f, 1); ctx.translate(-w / 2, 0);
        ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(10, h - 30); ctx.quadraticCurveTo(-30, h - 20 + Math.sin(t * 0.1) * 6, -26, h - 50); ctx.lineTo(16, h - 44); ctx.fill();
        const wf = Math.sin(t * 0.12) * 10;
        ctx.fillStyle = '#7a1a10'; ctx.beginPath(); ctx.moveTo(34, 20); ctx.lineTo(10, -24 - wf); ctx.lineTo(56, 4); ctx.fill();
        ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(46, h - 30, 40, 28, 0, 0, 7); ctx.fill();
        ctx.fillStyle = belly; ctx.beginPath(); ctx.ellipse(56, h - 24, 22, 18, 0, 0, 7); ctx.fill();
        ctx.fillStyle = body; ctx.fillRect(22, h - 12, 16, 12); ctx.fillRect(56, h - 12, 16, 12);
        ctx.beginPath(); ctx.ellipse(w - 18, 22, 24, 18, 0, 0, 7); ctx.fill();
        ctx.fillRect(w - 18, 22, 22, 14);
        ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.moveTo(w - 30, 8); ctx.lineTo(w - 38, -12); ctx.lineTo(w - 22, 6); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(w - 14, 16, 6, 0, 7); ctx.fill();
        ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(w - 12, 16, 3, 0, 7); ctx.fill();
        ctx.fillStyle = '#5a0a05'; ctx.fillRect(w - 10, 32, 14, 3);
        if (b.st === 'fire' && b.t % 22 < 10) { ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(w + 6, 30, 8, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#ffd84a';
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(18 + i * 14, h - 54 + i * -2); ctx.lineTo(24 + i * 14, h - 68); ctx.lineTo(30 + i * 14, h - 54); ctx.fill(); }
        ctx.restore();
        break;
      }
    }
  };
  // 四方向各偏移 3 單位畫深色剪影，形成粗外框
  ctx.save();
  ctx.filter = 'brightness(0)';
  const supportsFilter = ctx.filter === 'brightness(0)';
  if (supportsFilter) {
    ctx.globalAlpha *= 0.85;
    for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) { ctx.save(); ctx.translate(dx, dy); drawShape(); ctx.restore(); }
  }
  ctx.restore();
  drawShape();
  if (b.hurtFlash > 0 && supportsFilter) { ctx.save(); ctx.filter = 'brightness(3)'; ctx.globalAlpha = 0.7; drawShape(); ctx.restore(); }
  if (b.st === 'stun' && (b.kind === 'golem' || b.kind === 'dragon')) { ctx.fillStyle = '#ffe066'; for (let i = 0; i < 3; i++) star(x + w / 2 + Math.cos(t * 0.1 + i * 2.1) * 30, y - 8 + Math.sin(t * 0.1 + i * 2.1) * 6, 6); }
  if (b.kind === 'bat' && b.st === 'rest') { ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif'; ctx.fillText('Z z', x + w / 2 + 14, y - 6 - (t % 40) / 4); }
  ctx.restore();
}

function drawPlayer() {
  const p = player;
  // 衝刺殘影
  if (p.ghosts) for (const gh of p.ghosts) {
    ctx.globalAlpha = gh.life / 12 * 0.5;
    sprAt(SPR.hero('jump'), gh.x + p.w / 2, gh.y + p.h + 1, gh.face < 0, 1, 1, true);
  }
  ctx.globalAlpha = 1;
  if (!p.dead && p.inv > 0 && Math.floor(p.inv / 4) % 2 === 0) return;
  let pose = 'idle';
  if (p.dead) pose = 'jump';
  else if (p.throwT > 0) pose = 'throw';
  else if (!p.onGround) pose = 'jump';
  else if (Math.abs(p.vx) > 0.4) pose = ['runA', 'idle', 'runB', 'idle'][Math.floor(p.anim) % 4];
  const starOn = p.star > 0 && (p.star > 90 || (p.star >> 2) % 2 === 0) && (W.frame >> 2) % 2 === 0;
  const s = SPR.hero(pose, starOn);
  const cx = p.x + p.w / 2, by = p.y + p.h + 1;
  ctx.save();
  if (p.dead || p.spin > 0) {
    const ang = p.dead ? Math.min(p.deadT * 0.1, Math.PI) : (1 - p.spin / 22) * Math.PI * 2 * p.face;
    ctx.translate(cx, by - 16); ctx.rotate(ang); ctx.translate(-cx, -(by - 16));
  }
  // 腳下影子
  if (p.onGround && !p.dead) { ctx.fillStyle = '#00000033'; ctx.fillRect(cx - 12, by - 3, 24, 4); }
  // 滑翔斗篷
  if (p.gliding) {
    const fl = Math.sin(W.frame * 0.4) * 3;
    ctx.fillStyle = '#2a1a3a'; ctx.beginPath(); ctx.moveTo(cx, by - 30); ctx.lineTo(cx + 26, by - 18 + fl); ctx.lineTo(cx - 26, by - 18 - fl); ctx.fill();
    ctx.fillStyle = '#7a4ac8'; ctx.beginPath(); ctx.moveTo(cx, by - 28); ctx.lineTo(cx + 22, by - 19 + fl); ctx.lineTo(cx - 22, by - 19 - fl); ctx.fill();
  }
  if (p.dashT > 0) { ctx.globalAlpha = 0.9; }
  // 蓄力光環
  if (p.charge > 12 && !p.dead) {
    const full = p.charge >= CHARGE_FULL, r = full ? 22 + Math.sin(W.frame * 0.5) * 3 : 10 + 14 * (p.charge / CHARGE_FULL);
    ctx.fillStyle = full ? '#5affc855' : '#5affc833'; ctx.beginPath(); ctx.arc(cx, by - 15, r, 0, 7); ctx.fill();
  }
  const glow = (p.dashT > 0 && p.dashT % 4 < 2) || (p.charge >= CHARGE_FULL && (W.frame >> 2) % 2 === 0) || (p.pounding > 0 && p.pounding < 9 && p.pounding % 4 < 2);
  sprAt(s, cx, by, p.face < 0, p.sx, p.sy, glow);
  ctx.globalAlpha = 1;
  ctx.restore();
  // 護盾泡泡
  if (p.shield && !p.dead) {
    const r = 24 + Math.sin(W.frame * 0.12) * 1.5;
    ctx.strokeStyle = '#bfe8ffcc'; ctx.lineWidth = 3; ctx.fillStyle = '#9fe8ff22';
    ctx.beginPath(); ctx.arc(cx, p.y + p.h / 2, r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffffaa'; ctx.fillRect(cx - 12, p.y + p.h / 2 - 14, 5, 5);
  }
  // 磁鐵光環
  if (p.magnet > 0 && (p.magnet > 120 || (p.magnet >> 3) % 2)) {
    ctx.strokeStyle = '#ff5a6a66'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, p.y + p.h / 2, 30 + (W.frame % 30), 0, 7); ctx.stroke();
  }
}

function drawProjectiles() {
  const t = W.frame;
  for (const q of W.projs) {
    const outline = () => { ctx.fillStyle = '#2a1a3a'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r + 2, 0, 7); ctx.fill(); };
    switch (q.kind) {
      case 'bullet':
        outline();
        ctx.fillStyle = '#333'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#999'; ctx.beginPath(); ctx.arc(q.x - 2, q.y - 2, 2.5, 0, 7); ctx.fill(); break;
      case 'dark':
        ctx.fillStyle = '#9b7bff66'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r + 5, 0, 7); ctx.fill();
        outline();
        ctx.fillStyle = '#7a3ad8'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill(); break;
      case 'rock':
        outline();
        ctx.fillStyle = '#8a6238'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#b8874a'; ctx.beginPath(); ctx.arc(q.x - 3, q.y - 3, q.r * 0.45, 0, 7); ctx.fill(); break;
      case 'ice': case 'icicle': {
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(Math.atan2(q.vy, q.vx || 0.001));
        ctx.fillStyle = '#2a1a3a'; ctx.beginPath(); ctx.moveTo(q.r + 9, 0); ctx.lineTo(-q.r - 2, -q.r * 0.6 - 2); ctx.lineTo(-q.r - 2, q.r * 0.6 + 2); ctx.fill();
        ctx.fillStyle = '#cfefff'; ctx.beginPath(); ctx.moveTo(q.r + 6, 0); ctx.lineTo(-q.r, -q.r * 0.6); ctx.lineTo(-q.r, q.r * 0.6); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(-q.r, -1, q.r, 2);
        ctx.restore(); break;
      }
      case 'fire':
        ctx.fillStyle = '#ff5a1a88'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r + 5 + Math.sin(t * 0.5) * 2, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff2a0'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * 0.45, 0, 7); ctx.fill(); break;
      case 'meteor':
        ctx.fillStyle = '#ff5a1a55'; ctx.beginPath(); ctx.arc(q.x - q.vx * 3, q.y - q.vy * 3, q.r + 2, 0, 7); ctx.fill();
        outline();
        ctx.fillStyle = '#d12a1a'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(q.x - 2, q.y - 2, q.r * 0.55, 0, 7); ctx.fill(); break;
      case 'spore':
        outline();
        ctx.fillStyle = '#9a4ad8'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#b8ff6a'; ctx.fillRect(q.x - 4, q.y - 4, 3, 3); ctx.fillRect(q.x + 2, q.y - 1, 3, 3); ctx.fillRect(q.x - 2, q.y + 3, 3, 3); break;
      case 'missile': {
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(Math.atan2(q.vy, q.vx));
        ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(-10, -4); ctx.lineTo(-18 - Math.random() * 6, 0); ctx.lineTo(-10, 4); ctx.fill();
        ctx.fillStyle = '#2a1a3a'; ctx.fillRect(-12, -6, 22, 12);
        ctx.fillStyle = '#c8ccd8'; ctx.fillRect(-10, -4, 16, 8);
        ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.moveTo(6, -4); ctx.lineTo(13, 0); ctx.lineTo(6, 4); ctx.fill();
        ctx.restore(); break;
      }
      case 'bomb':
        outline();
        ctx.fillStyle = '#2a2a34'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#6a6a7a'; ctx.beginPath(); ctx.arc(q.x - 3, q.y - 3, 3, 0, 7); ctx.fill();
        ctx.fillStyle = (t >> 2) % 2 ? '#ffe066' : '#ff5a1a'; ctx.fillRect(q.x - 2, q.y - q.r - 6, 4, 5); break;
      case 'wave': case 'slimewave': case 'darkwave': case 'sandwave': case 'steamwave':
        ctx.fillStyle = WAVE_COL[q.kind][0];
        ctx.beginPath(); ctx.moveTo(q.x - 14, q.y + 14); ctx.quadraticCurveTo(q.x, q.y - 22 - Math.sin(t * 0.6) * 4, q.x + 14, q.y + 14); ctx.fill();
        ctx.fillStyle = WAVE_COL[q.kind][1];
        ctx.beginPath(); ctx.moveTo(q.x - 7, q.y + 14); ctx.quadraticCurveTo(q.x, q.y - 6, q.x + 7, q.y + 14); ctx.fill(); break;
    }
  }
  const ss = SPR.shot();
  for (const s of W.shots) {
    if (s.fire) {
      ctx.fillStyle = '#ff5a1a88'; ctx.beginPath(); ctx.arc(s.x + 7, s.y + 7, 12 + Math.sin(W.frame * 0.6) * 2, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(s.x + 7, s.y + 7, 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff2a0'; ctx.beginPath(); ctx.arc(s.x + 7, s.y + 7, 3.5, 0, 7); ctx.fill();
      continue;
    }
    ctx.save(); ctx.translate(s.x + 7, s.y + 7); ctx.rotate(s.rot);
    ctx.drawImage(ss.r, -7, -7, 14, 14);
    ctx.restore();
  }
  if (W.boomer) drawBoomer(W.boomer);
  drawBlasts();
  const cs = SPR.coin();
  for (const c of W.magCoins) ctx.drawImage(cs.r, c.x - 10, c.y - 12, cs.w * 2, cs.h * 2);
}

// ═══════════════ HUD（全解析度） ═══════════════
function hudText(text, x, y, size, color = '#fff', align = 'left') {
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size / 5); ctx.strokeStyle = '#2a1a3a';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function drawHUD() {
  const p = player;
  ctx.imageSmoothingEnabled = false;
  // 生命
  const low1 = p.hp === 1 && Math.floor(W.frame / 15) % 2 === 0;
  for (let i = 0; i < D.hp; i++) {
    const s = SPR.heart(i >= p.hp);
    const k = i < p.hp && low1 ? 3.6 : 3;
    ctx.drawImage(s.r, 18 + i * 32 - (k - 3) * 4, 16 - (k - 3) * 4, s.w * k, s.h * k);
  }
  // 金幣
  const cs = SPR.coin(), cp = W.coinPulse > 0 ? 1 + W.coinPulse * 0.04 : 1;
  ctx.drawImage(cs.r, 22 - (cp - 1) * 15, 50 - (cp - 1) * 18, cs.w * 2.6 * cp, cs.h * 2.6 * cp);
  hudText('× ' + totalCoins, 56, 66, 22);
  // 關卡與時間
  ctx.fillStyle = '#2a1a3aaa'; roundRect(VW / 2 - 125, 10, 250, 34, 10); ctx.fill();
  const left = Math.max(0, W.timeLimit - W.time), sec = Math.ceil(left / 60);
  const hurry = left <= 1800, blink = hurry && (W.frame >> 3) % 2 === 0;
  hudText(`${levelIdx + 1}-${W.def.name}・${D.name}　⏱ ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, VW / 2, 28, hurry ? 18 : 17, hurry ? (blink ? '#ff4a4a' : '#ffd0d0') : '#fff', 'center');
  // 分數
  hudText('SCORE', VW - 22, 64, 13, '#ffb3e6', 'right');
  hudText(String(score).padStart(7, '0'), VW - 22, 84, 22, '#ffe066', 'right');
  if (p.star > 0) {
    const ss = SPR.star((W.frame >> 2) % 2);
    ctx.drawImage(ss.r, 214, 18, ss.w * 3, ss.h * 3);
    ctx.fillStyle = '#2a1a3a'; ctx.fillRect(212, 54, 38, 7); ctx.fillStyle = '#ffe066'; ctx.fillRect(214, 56, 34 * p.star / D.star, 3);
  }
  // 技能列（已學會的技能）＋ 道具效果
  let hx = 18;
  for (const k of SKILL_ORDER) {
    if (!has(k)) continue;
    ctx.fillStyle = '#2a1a3acc'; roundRect(hx, 84, 38, 38, 8); ctx.fill();
    ctx.strokeStyle = SKILLS[k].col; ctx.lineWidth = 2; ctx.stroke();
    drawIcon(k, hx + 19, 101, 1.15);
    if (k === 'dash' && p.dashCd > 0) { ctx.fillStyle = '#000a'; ctx.fillRect(hx + 2, 86, 34, 34 * p.dashCd / 34); }
    if (k === 'boomer' && W.boomer) { ctx.fillStyle = '#0008'; roundRect(hx, 84, 38, 38, 8); ctx.fill(); }
    if (k === 'charge' && p.charge > 0) { ctx.fillStyle = p.charge >= CHARGE_FULL ? '#5affc8aa' : '#5affc855'; const f = Math.min(1, p.charge / CHARGE_FULL); ctx.fillRect(hx + 2, 120 - 34 * f, 34, 34 * f); }
    hudText(isTouch ? ({ dash: '衝', boomer: '攻', pound: '砸', charge: '按住攻' }[k] || SKILLS[k].key) : SKILLS[k].key, hx + 19, 128, 11, '#fff', 'center');
    hx += 44;
  }
  let ix = 18; const iy = hx > 18 ? 158 : 104;
  const effect = (kind, frac, label) => {
    ctx.fillStyle = '#2a1a3acc'; roundRect(ix, iy - 18, 36, 36, 18); ctx.fill();
    drawIcon(kind, ix + 18, iy, 1.05);
    if (frac !== null) { ctx.strokeStyle = ITEMS[kind].col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ix + 18, iy, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke(); }
    if (label) hudText(label, ix + 18, iy + 26, 11, '#fff', 'center');
    ix += 44;
  };
  if (p.shield) effect('shield', null, '護盾');
  if (p.magnet > 0) effect('magnet', p.magnet / 900, Math.ceil(p.magnet / 60) + 's');
  if (W.timeStop > 0) effect('watch', W.timeStop / 300, Math.ceil(W.timeStop / 60) + 's');
  // 飛向計數器的金幣
  for (const c of W.flyCoins) {
    const k = c.t / 24, e = k * k;
    const x = c.sx + (34 - c.sx) * e, y = c.sy + (66 - c.sy) * e - Math.sin(k * Math.PI) * 60;
    ctx.drawImage(cs.r, x - 13, y - 16, cs.w * 2.6, cs.h * 2.6);
  }
  // 魔王血條
  const b = W.boss;
  if (b && W.bossActive && !b.dead) {
    const bw = 360, bx = VW / 2 - bw / 2, by = 56;
    ctx.fillStyle = '#2a1a3acc'; roundRect(bx - 8, by - 6, bw + 16, 38, 8); ctx.fill();
    const p2 = b.phase >= 2 || b.st === 'phase';
    hudText(b.phase >= 3 ? `${b.name}・最終階段` : p2 ? `${b.name}・第二階段` : b.name, VW / 2, by + 6, 14, p2 ? '#ff9a9a' : '#fff', 'center');
    ctx.fillStyle = '#4a1010'; ctx.fillRect(bx, by + 16, bw, 10);
    ctx.fillStyle = p2 ? (W.frame % 20 < 10 ? '#ff2a5a' : '#c03aff') : '#ff9a2a'; ctx.fillRect(bx, by + 16, bw * Math.max(0, b.hp) / b.maxHp, 10);
    if (!p2) { ctx.fillStyle = '#ffffffaa'; ctx.fillRect(bx + bw / 2 - 1, by + 13, 2, 16); }
    ctx.fillStyle = '#ffffff55'; ctx.fillRect(bx, by + 16, bw * Math.max(0, b.hp) / b.maxHp, 3);
  }
  // 浮動文字
  for (const t of W.texts) {
    ctx.globalAlpha = clamp(t.life / 20, 0, 1);
    hudText(t.text, t.x - W.camX, t.y - W.camY, t.big ? 22 : 16, t.color, 'left');
  }
  ctx.globalAlpha = 1;
  // 告示牌
  for (const e of W.ents) {
    if (e.type !== 'sign' || Math.abs(p.x + p.w / 2 - (e.x + e.w / 2)) > 70) continue;
    const txt = isTouch ? e.touchText : e.text;
    ctx.font = `bold 16px ${FONT}`;
    const tw = ctx.measureText(txt).width + 28;
    const sx = clamp(e.x + e.w / 2 - W.camX, tw / 2 + 8, VW - tw / 2 - 8), sy = e.y - W.camY - 34;
    ctx.fillStyle = '#2a1a3a'; roundRect(sx - tw / 2 - 3, sy - 21, tw + 6, 42, 10); ctx.fill();
    ctx.fillStyle = '#fff8e6'; roundRect(sx - tw / 2, sy - 18, tw, 36, 8); ctx.fill();
    ctx.fillStyle = '#3a2210'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, sx, sy);
  }
  // 橫幅
  const bn = W.banner;
  if (bn) {
    const a = Math.min(1, bn.t / 15, (bn.dur - bn.t) / 20);
    ctx.globalAlpha = Math.max(0, a);
    ctx.fillStyle = '#2a1a3aaa'; ctx.fillRect(0, 160, VW, 110);
    hudText(bn.title, VW / 2, 200, 44, '#ffe066', 'center');
    hudText(bn.sub, VW / 2, 246, 20, '#ffffff', 'center');
    ctx.globalAlpha = 1;
  }
  if (W.ready > 0 && W.ready < 60) {
    const k = 1 + Math.max(0, (W.ready - 45) / 15) * 0.5;
    hudText('READY?', VW / 2, 330, 54 * k, '#ffffff', 'center');
  }
  if (W.go > 0) {
    const k = 1 + (W.go / 45) * 0.8;
    ctx.globalAlpha = Math.min(1, W.go / 12);
    hudText('GO!', VW / 2, 330, 70 * k, '#7dffb0', 'center');
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// ═══════════════ 合成畫面 ═══════════════
function render() {
  ctx = lowCtx;
  lowCtx.setTransform(0.5, 0, 0, 0.5, 0, 0);
  lowCtx.imageSmoothingEnabled = false;
  if (!W) drawTitleScene();
  else drawWorld();
  mainCtx.setTransform(K, 0, 0, K, 0, 0);
  mainCtx.imageSmoothingEnabled = false;
  mainCtx.drawImage(low, 0, 0, VW, VH);
  ctx = mainCtx;
  if (W) {
    drawHUD();
    if (W.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${W.flash / 10})`; ctx.fillRect(0, 0, VW, VH); }
    if (W.clearing) { ctx.fillStyle = `rgba(255,255,255,${clamp((W.clearing - 70) / 40, 0, 0.6)})`; ctx.fillRect(0, 0, VW, VH); }
    if (player.dead && player.deadT > 60) { ctx.fillStyle = `rgba(0,0,0,${clamp((player.deadT - 60) / 60, 0, 0.6)})`; ctx.fillRect(0, 0, VW, VH); }
  }
}
function drawWorld() {
  drawBG(W.def.theme, W.camX, W.frame);
  ctx.save();
  const sx = W.shake ? rnd(-W.shake, W.shake) : 0, sy = W.shake ? rnd(-W.shake, W.shake) : 0;
  ctx.translate(Math.round(-W.camX + sx), Math.round(-W.camY + sy));
  for (const e of W.ents) if ((e.type === 'heart' || e.type === 'star' || e.type === 'item') && e.emerge > 0) drawEnt(e);   // 冒出中的道具畫在磚塊後面
  drawTiles();
  for (const e of W.ents) if (e.plat) drawEnt(e);
  for (const e of W.ents) if (!e.plat && !e.dead && !(e.emerge > 0) && onScreen(e, 120)) drawEnt(e);
  for (const c of W.corpses) drawCorpse(c);
  drawPlayer();
  drawProjectiles();
  for (const q of W.parts) {
    ctx.globalAlpha = clamp(q.life / q.max, 0, 1);
    ctx.fillStyle = q.color;
    if (q.puff) { ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (0.6 + 0.4 * (1 - q.life / q.max)), 0, 7); ctx.fill(); }
    else if (q.chunk) { ctx.fillStyle = '#2a1a3a'; ctx.fillRect(q.x - 7, q.y - 7, 14, 14); ctx.fillStyle = q.color; ctx.fillRect(q.x - 5, q.y - 5, 10, 10); }
    else ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  drawWeather(W.def.theme, W.camX, W.frame);
  if (W.timeStop > 0) { ctx.fillStyle = `rgba(90,110,200,${Math.min(0.28, W.timeStop / 60 * 0.28)})`; ctx.fillRect(0, 0, VW, VH); }
}

// 標題畫面：五個世界輪流出現，勇者在前面奔跑
let titleT = 0;
const TITLE_THEMES = ['grass', 'cave', 'desert', 'snow', 'castle', 'swamp', 'factory', 'sky'];
function drawTitleScene() {
  titleT++;
  const idx = Math.floor(titleT / 300) % TITLE_THEMES.length, th = TITLE_THEMES[idx];
  const cam = titleT * 3;
  drawBG(th, cam, titleT);
  const gy = 13 * T - 20;
  const top = SPR.tile('top', th), gr = SPR.tile('ground', th);
  for (let x = -mod(cam, T); x < VW + T; x += T) { spr(top, x, gy); for (let y = gy + T; y < VH; y += T) spr(gr, x, y); }
  // 金幣列
  const cs = SPR.coin();
  for (let i = 0; i < 8; i++) {
    const x = mod(i * 140 - cam, VW + 280) - 140;
    sprAt(cs, x, gy - 90 + Math.sin(titleT * 0.08 + i) * 4, false, Math.max(0.2, Math.abs(Math.cos(titleT * 0.08 + i))), 1);
  }
  // 勇者
  const pose = ['runA', 'idle', 'runB', 'idle'][Math.floor(titleT / 5) % 4];
  sprAt(SPR.hero(pose, false), 330, gy + 1, false, 1.5, 1.5);
  // 追著跑的怪物
  sprAt(SPR.slime(Math.floor(titleT / 10) % 2, th), 200, gy + 1, true, 1.5, 1.5);
  sprAt(SPR.bat(Math.floor(titleT / 7) % 2, th), 130, gy - 110 + Math.sin(titleT * 0.06) * 20, false, 1.5, 1.5);
  sprAt(SPR.spiky(Math.floor(titleT / 8) % 2), 70, gy + 1, true, 1.5, 1.5);
  drawWeather(th, cam, titleT);
  // 換世界時的淡入
  const ph = titleT % 300;
  if (ph < 20 || ph > 285) { ctx.fillStyle = `rgba(0,0,0,${ph < 20 ? 1 - ph / 20 : (ph - 285) / 15})`; ctx.fillRect(0, 0, VW, VH); }
}

// ═══════════════ 主迴圈 ═══════════════
let last = performance.now(), acc = 0;
function loop(now) {
  acc += Math.min(now - last, 100); last = now;
  const step = 1000 / 60;
  while (acc >= step) {
    if (state === 'playing') {
      if (freeze > 0) freeze--;
      else update();
    }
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

let runStart = 0;
function startGame(i) {
  Sound.init(); Sound.play('select');
  runStart = i;
  totalCoins = 0; totalTime = 0; coinHealCounter = 0; score = 0;
  state = 'playing';
  loadLevel(i);
  show(null);
}
function restartLevel() {
  if (!W) return;
  Sound.init();
  totalCoins = levelStartCoins; score = levelStartScore;
  state = 'playing';
  Sound.duck(false);
  Sound.stopMusic();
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
  $('overText').textContent = W.timeUp
    ? `第 ${levelIdx + 1} 關「${W.def.name}」時間到了！要再快一點才行……`
    : `在第 ${levelIdx + 1} 關「${W.def.name}」倒下了……再試一次吧！`;
  $('overScore').textContent = `分數 ${score}`;
  prepareEntry('scrOver', false);
  show('scrOver');
}
const fmt = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
function levelClear() {
  totalTime += W.time;
  const sec = Math.floor(W.time / 60);
  const leftSec = Math.max(0, Math.ceil((W.timeLimit - W.time) / 60));
  Sound.setTempo(1);
  const timeBonus = leftSec * 50 * D.mult, hpBonus = player.hp * 500;
  score += timeBonus + hpBonus;
  save.hi = Math.max(save.hi || 0, score);
  if (levelIdx + 1 >= LEVELS.length) {
    state = 'victory';
    save.cleared = true;
    save.best = Math.max(save.best, totalCoins);
    save.unlocked = LEVELS.length;
    writeSave();
    $('winStats').innerHTML =
      `<div><b>${score}</b><small>總分</small></div>` +
      `<div><b>${save.hi}</b><small>最高分</small></div>` +
      `<div><b>${totalCoins}</b><small>總金幣</small></div>` +
      `<div><b>${fmt(Math.floor(totalTime / 60))}</b><small>總時間</small></div>`;
    Sound.music('title');
    Sound.play('victory');
    prepareEntry('scrWin', true);
    show('scrWin');
    return;
  }
  state = 'clear';
  save.unlocked = Math.max(save.unlocked, levelIdx + 2);
  writeSave();
  $('clearKicker').textContent = `STAGE ${levelIdx + 1} CLEAR`;
  $('clearTitle').textContent = `「${W.def.name}」過關！`;
  $('clearStats').innerHTML =
    `<div><b>${fmt(sec)}</b><small>通關時間</small></div>` +
    `<div><b>+${timeBonus}</b><small>剩餘 ${leftSec} 秒・時間獎勵</small></div>` +
    `<div><b>${'❤'.repeat(player.hp)}</b><small>剩餘生命 +${hpBonus}</small></div>` +
    `<div><b>${W.levelCoins}</b><small>本關金幣</small></div>` +
    `<div class="wide"><b id="tally">0</b><small>目前總分</small></div>`;
  // 分數跳動計數
  const el = $('tally'); let shown = Math.max(0, score - timeBonus - hpBonus);
  const tick = () => {
    if (state !== 'clear' || !el.isConnected) return;
    shown = Math.min(score, shown + Math.max(37, Math.ceil((score - shown) / 12)));
    el.textContent = shown;
    if (shown < score) { Sound.play('tick'); setTimeout(tick, 40); }
  };
  el.textContent = shown; setTimeout(tick, 500);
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
  for (const b of document.querySelectorAll('#diffSel button')) b.classList.toggle('sel', DIFFS[b.dataset.d] === D);
  $('bestLine').textContent = (save.cleared ? '🏆 已通關！' : `已解鎖關卡：${save.unlocked} / ${LEVELS.length}`) + (save.hi ? `　最高分：${save.hi}` : '');
}

// ═══════════════ 排行榜 ═══════════════
let entryDone = false;
function prepareEntry(scrId, cleared) {
  const box = $(scrId).querySelector('.entry');
  const inp = box.querySelector('input'), btn = box.querySelector('button'), msg = box.querySelector('.entryMsg');
  entryDone = false;
  box.dataset.cleared = cleared ? '1' : '';
  inp.value = save.name || '';
  btn.disabled = score <= 0;
  box.style.display = score > 0 ? '' : 'none';
  msg.textContent = score <= 0 ? '' : Rank.qualifies(score) ? '可以進入本機前 10 名！輸入名字登錄吧' : '輸入名字，把這次的分數登錄到排行榜';
}
async function submitEntry(box) {
  if (entryDone || score <= 0) return;
  const inp = box.querySelector('input'), btn = box.querySelector('button'), msg = box.querySelector('.entryMsg');
  const name = Rank.clean(inp.value) || '勇者';
  inp.value = name; save.name = name; writeSave();
  entryDone = true; btn.disabled = true;
  const cleared = box.dataset.cleared === '1';
  const entry = { name, score, diff: D === DIFFS.hard ? 'hard' : 'normal', reach: cleared ? LEVELS.length : levelIdx + 1, start: runStart + 1, cleared, at: Date.now() };
  const pos = Rank.addLocal(entry);
  Sound.play(pos ? 'checkpoint' : 'coin');
  const base = pos ? `本機排行第 ${pos} 名！` : '已登錄（沒有進入本機前 10 名）';
  msg.textContent = base + '　上傳全球排行榜中…';
  const r = await Rank.submitOnline(entry);
  msg.textContent = base + ({ saved: '　全球排行榜已更新！', kept: '　（全球榜保留你更高的紀錄）', error: '　全球排行榜暫時無法上傳', noperm: '　（你只有觀看權限，無法上傳全球排行榜）', off: '' }[r] || '');
}
for (const box of document.querySelectorAll('.entry')) {
  box.querySelector('button').addEventListener('click', e => { e.currentTarget.blur(); submitEntry(box); });
  box.querySelector('input').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitEntry(box); } });
}

const progressText = r => (r.cleared ? '全破 🏆' : `第 ${r.reach} 關`) + (r.start > 1 ? `（從第 ${r.start} 關）` : '');
function renderRank(rows, emptyText) {
  const box = $('rankList');
  box.textContent = '';
  if (!rows || !rows.length) {
    const p = document.createElement('div'); p.className = 'rankEmpty'; p.textContent = emptyText; box.appendChild(p);
    return;
  }
  const table = document.createElement('table');
  const head = table.insertRow();
  [['#', ''], ['名字', ''], ['難度', ''], ['進度', ''], ['分數', 's']].forEach(([t, c]) => { const th = document.createElement('th'); th.textContent = t; th.className = c; head.appendChild(th); });
  rows.forEach((r, i) => {
    const tr = table.insertRow();
    if (r.me) tr.className = 'me';
    const cells = [[['🥇', '🥈', '🥉'][i] || String(i + 1), 'n'], [r.name + (r.me ? '（你）' : ''), ''], [r.diff === 'hard' ? '困難' : '普通', r.diff === 'hard' ? 'hard' : ''], [progressText(r), ''], [String(r.score), 's']];
    for (const [t, c] of cells) { const td = tr.insertCell(); td.textContent = t; td.className = c; }
  });
  box.appendChild(table);
}
let rankTab = 'local', rankReq = 0;
async function showRank(tab) {
  rankTab = tab;
  for (const b of document.querySelectorAll('#scrRank .tabs button')) b.classList.toggle('sel', b.dataset.tab === tab);
  show('scrRank');
  const note = $('rankNote');
  if (tab === 'local') {
    renderRank(Rank.local(), '還沒有紀錄，快去冒險吧！');
    note.textContent = '本機排行榜存在這台裝置的瀏覽器裡，保留前 10 名。';
    return;
  }
  const req = ++rankReq;
  renderRank([], '載入中…');
  note.textContent = '';
  try {
    const rows = await Rank.fetchOnline();
    if (req !== rankReq || rankTab !== 'online') return;
    if (rows === null) {
      renderRank([], '全球排行榜只能在 Claude 線上版、登入之後使用。');
      return;
    }
    renderRank(rows, '還沒有人登錄，搶下第一名吧！');
    note.textContent = '全球排行榜：每位玩家保留自己的最高分，顯示前 20 名。';
  } catch (e) {
    if (req !== rankReq) return;
    renderRank([], '讀取失敗，請稍後再試。');
  }
}
for (const b of document.querySelectorAll('#scrRank .tabs button')) b.addEventListener('click', e => { e.currentTarget.blur(); Sound.play('select'); showRank(b.dataset.tab); });
$('btnRank').addEventListener('click', e => { e.currentTarget.blur(); Sound.init(); Sound.play('select'); showRank('local'); });
$('btnRankBack').addEventListener('click', e => { e.currentTarget.blur(); toTitle(); });
Rank.initOnline();

const blurAfter = fn => e => { e.currentTarget.blur(); fn(); };
$('btnStart').addEventListener('click', blurAfter(() => startGame(0)));
for (const b of document.querySelectorAll('#diffSel button')) b.addEventListener('click', blurAfter(() => {
  D = DIFFS[b.dataset.d]; save.diff = b.dataset.d; writeSave(); Sound.init(); Sound.play('select'); refreshTitle();
}));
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
window.addEventListener('pointerdown', () => { Sound.init(); if (state === 'title') Sound.music('title'); }, { once: true });

updateMuteBtn();
refreshTitle();
Sound.music('title');
show('scrTitle');

// 測試用：網址加上 ?level=3 可直接從第 3 關開始
const qs = new URLSearchParams(location.search);
if (qs.has('level')) { const n = clamp(parseInt(qs.get('level'), 10) - 1 || 0, 0, LEVELS.length - 1); startGame(n); }

// 除錯介面（供自動化測試使用）
window.__game = { get W() { return W; }, get player() { return player; }, get state() { return state; }, get score() { return score; }, kb,
  step: n => { for (let i = 0; i < n && state === 'playing'; i++) { if (freeze > 0) freeze--; else update(); } },
  get skills() { return [...skills]; },
  startGame, nextLevel, hitBoss: (d = 3) => W && W.boss && hitBoss(W.boss, d) };
})();
