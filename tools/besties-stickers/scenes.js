/* 啾啾＆芋芋 動態貼圖：24 張貼圖的動作腳本
 * 角色圖形來自 besties.html（JUJU()/YUYU()），這裡只負責「每一格」的動作、表情、特效與文字。
 * t 是一輪動畫的進度 0 → 1（20 格 × 100ms = 2 秒一輪）。
 */
(() => {
const TAU = Math.PI * 2;
const S = (t, k = 1, ph = 0) => Math.sin(TAU * (k * t + ph));
const C = (t, k = 1, ph = 0) => Math.cos(TAU * (k * t + ph));
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = x => 1 - Math.pow(1 - clamp(x), 3);
const back = x => { if (x <= 0) return 0; if (x >= 1) return 1; const c = 2.4; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const bump = (t, a, b) => (t < a || t > b) ? 0 : Math.sin(Math.PI * (t - a) / (b - a)); // 0→1→0
const hop = p => 4 * p * (1 - p);
const lerp = (a, b, k) => a + (b - a) * k;
const INK = '#6b4552';

/* ---------- 特效小零件（回傳 SVG 字串） ---------- */
const FX = {
  heart: (x, y, s = 1, o = 1, r = 0, c = '#ff5c7a') => `<use href="#hrt" transform="translate(${x} ${y}) rotate(${r}) scale(${s})" fill="${c}" stroke="${INK}" stroke-width="${(2.6 / s).toFixed(2)}" opacity="${o}"/>`,
  star: (x, y, s = 1, o = 1, r = 0, c = '#ffd76a') => `<use href="#star" transform="translate(${x} ${y}) rotate(${r}) scale(${s})" fill="${c}" stroke="${INK}" stroke-width="${(2.4 / s).toFixed(2)}" stroke-linejoin="round" opacity="${o}"/>`,
  sparkle: (x, y, s = 1, o = 1, r = 0) => `<path transform="translate(${x} ${y}) rotate(${r}) scale(${s})" d="M0-10Q1.6-1.6 10 0Q1.6 1.6 0 10Q-1.6 1.6-10 0Q-1.6-1.6 0-10z" fill="#fff6b8" stroke="#eaa900" stroke-width="${(1.8 / s).toFixed(2)}" stroke-linejoin="round" opacity="${o}"/>`,
  sweat: (x, y, s = 1, o = 1, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})" opacity="${o}"><path d="M0-11Q8 1 0 8Q-8 1 0-11z" fill="#c9ecff" stroke="#4f9fd6" stroke-width="2.2" stroke-linejoin="round"/><ellipse cx="-2" cy="1" rx="1.6" ry="2.6" fill="#fff"/></g>`,
  note: (x, y, s = 1, o = 1, r = 0, c = '#b38be8') => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})" opacity="${o}"><path d="M4 2V-18q7 2 10 9" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="0" cy="2" rx="5.8" ry="4.4" transform="rotate(-20)" fill="${c}" stroke="${INK}" stroke-width="2.4"/></g>`,
  burst: (x, y, r1, r2, o = 1, n = 8, rot = 0, c = '#ffb400') => `<g stroke="${c}" stroke-width="4" stroke-linecap="round" opacity="${o}">${Array.from({ length: n }, (_, i) => { const a = rot + i * TAU / n; return `<path d="M${(x + Math.cos(a) * r1).toFixed(1)} ${(y + Math.sin(a) * r1).toFixed(1)}L${(x + Math.cos(a) * r2).toFixed(1)} ${(y + Math.sin(a) * r2).toFixed(1)}"/>`; }).join('')}</g>`,
  cloud: (x, y, s = 1, o = 1) => `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}"><path d="M-32 10a12 12 0 0 1 2-22a16 16 0 0 1 28-10a14 14 0 0 1 25 6a12 12 0 0 1 9 26z" fill="#e3e8f4" stroke="#7d86a8" stroke-width="3" stroke-linejoin="round"/><path d="M-14 0q4 3 8 0M6 0q4 3 8 0" fill="none" stroke="#7d86a8" stroke-width="2.4" stroke-linecap="round"/></g>`,
  rain: (x, y, len, o = 1) => `<path d="M${x} ${y}l-2 ${len}" stroke="#6fb2ea" stroke-width="3" stroke-linecap="round" opacity="${o}"/>`,
  sun: (x, y, r, rot = 0) => `<g transform="translate(${x} ${y})"><g transform="rotate(${rot})" stroke="#f2a900" stroke-width="4" stroke-linecap="round">${Array.from({ length: 8 }, (_, i) => { const a = i * TAU / 8; return `<path d="M${(Math.cos(a) * (r + 5)).toFixed(1)} ${(Math.sin(a) * (r + 5)).toFixed(1)}L${(Math.cos(a) * (r + 12)).toFixed(1)} ${(Math.sin(a) * (r + 12)).toFixed(1)}"/>`; }).join('')}</g>
    <circle r="${r}" fill="#ffd76a" stroke="#e39b00" stroke-width="3"/><g fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"><path d="M-8 -2q3 -4 6 0M2 -2q3 -4 6 0"/><path d="M-4 5q4 4 8 0"/></g><circle cx="-11" cy="5" r="3" fill="#ff9fb5" opacity=".8"/><circle cx="11" cy="5" r="3" fill="#ff9fb5" opacity=".8"/></g>`,
  moon: (x, y, s = 1, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M6-15a16 16 0 1 0 9 27a13 13 0 1 1-9-27z" fill="#ffe58a" stroke="#d9a400" stroke-width="2.6" stroke-linejoin="round"/><path d="M-4 3q2 2 4 0" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/></g>`,
  steam: (x, y, s = 1, o = 1) => `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}" fill="#fff" stroke="#b8a9c9" stroke-width="2.4"><circle cx="-6" cy="2" r="7"/><circle cx="6" cy="0" r="8"/><circle cx="0" cy="-8" r="7"/></g>`,
  think: (x, y, n, o = 1) => `<g transform="translate(${x} ${y})" opacity="${o}"><circle cx="-26" cy="26" r="4" fill="#fff" stroke="${INK}" stroke-width="2.4"/><circle cx="-16" cy="16" r="6" fill="#fff" stroke="${INK}" stroke-width="2.4"/><ellipse rx="26" ry="18" fill="#fff" stroke="${INK}" stroke-width="3"/>${[-11, 0, 11].slice(0, n).map(dx => `<circle cx="${dx}" cy="0" r="3.6" fill="${INK}"/>`).join('')}</g>`,
  broken: (x, y, s = 1, o = 1, gap = 0) => `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}"><g transform="translate(${-gap} 0) rotate(${-gap * 3})"><path d="M0-8C-2-11-4-16-8-16-12-16-16-13-16-8-16-2-10 3 0 10L-3 3 2-2-2-8z" fill="#ff5c7a" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/></g><g transform="translate(${gap} 0) rotate(${gap * 3})"><path d="M0-8C2-11 4-16 8-16 12-16 16-13 16-8 16-2 10 3 0 10L-3 3 2-2-2-8z" fill="#ff5c7a" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/></g></g>`,
  taro: (x, y, s = 1, r = 0) => `<use href="#ico-taro" x="-16" y="-16" width="32" height="32" transform="translate(${x} ${y}) rotate(${r}) scale(${s})"/>`,
  cake: (x, y, s = 1, fl = 1) => `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-28" y="-24" width="56" height="24" rx="7" fill="#fff6f0" stroke="${INK}" stroke-width="3"/>
    <path d="M-28 -16q7 8 14 0q7 8 14 0q7 8 14 0q7 8 14 0" fill="none" stroke="#ff9fb5" stroke-width="4" stroke-linecap="round"/>
    <rect x="-19" y="-42" width="38" height="20" rx="6" fill="#ffd0dc" stroke="${INK}" stroke-width="3"/>
    <circle cx="-10" cy="-32" r="3" fill="#ff5c7a"/><circle cx="10" cy="-32" r="3" fill="#b38be8"/>
    <rect x="-2.5" y="-58" width="5" height="16" rx="2" fill="#8fd3ff" stroke="${INK}" stroke-width="2.4"/>
    <g transform="translate(0 -60) scale(${fl.toFixed(2)})"><path d="M0 0q7 -6 0 -16q-7 10 0 16z" fill="#ffb400" stroke="#e07a00" stroke-width="2"/><path d="M0 -2q3 -3 0 -8q-3 5 0 8z" fill="#fff3a8"/></g></g>`,
  tea: (x, y, s = 1, r = 0) => `<use href="#ico-tea" x="-16" y="-16" width="32" height="32" transform="translate(${x} ${y}) rotate(${r}) scale(${s})"/>`,
  speed: (x, y, dir, o = 1) => `<g stroke="#a58fbf" stroke-width="3" stroke-linecap="round" opacity="${o}"><path d="M${x} ${y}q${dir * 8} -6 ${dir * 16} 0"/><path d="M${x} ${y + 12}q${dir * 8} -6 ${dir * 16} 0"/></g>`,
  confetti: (t, n = 16, W = 320, H = 270, seed = 1) => {
    const cols = ['#ff7a96', '#ffd76a', '#b38be8', '#8fd3ff', '#8fdca8'];
    let out = '';
    for (let i = 0; i < n; i++) {
      const r1 = ((Math.sin(i * 91.7 + seed) + 1) / 2), r2 = ((Math.sin(i * 37.3 + seed * 3) + 1) / 2);
      const k = 1 + (i % 2);                       // 一輪掉 1 或 2 次，才能無縫重播
      const y = ((r2 * (H + 40) + t * k * (H + 40)) % (H + 40)) - 20;
      const x = 12 + r1 * (W - 24) + S(t, k, r2) * 6;
      out += `<rect x="-4" y="-2.5" width="8" height="5" rx="1.5" fill="${cols[i % 5]}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(r1 * 360 + t * 360 * k).toFixed(0)})"/>`;
    }
    return out;
  },
};

/* ---------- 只給貼圖用的額外表情（加進角色裡） ---------- */
function extraFaces(w) {
  const e = w === 'J' ? '#4a2c36' : '#3d2a4d';
  const eye = (x) => `<ellipse cx="${x}" cy="192" rx="11" ry="13.5" fill="${e}"/><circle cx="${x + 4}" cy="186" r="4.5" fill="#fff"/><circle cx="${x - 3.5}" cy="198" r="2" fill="#fff"/>`;
  let s = `
 <g class="f f-kiss"><g fill="none" stroke="${e}" stroke-width="5" stroke-linecap="round"><path d="M110 190q12 10 24 0"/><path d="M166 190q12 10 24 0"/></g><path d="M146 203q10 2 3 7q9 3 0 9" fill="none" stroke="${e}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g>
 <g class="f f-panic"><g fill="#fff" stroke="${e}" stroke-width="4"><circle cx="122" cy="190" r="13"/><circle cx="178" cy="190" r="13"/></g><circle cx="122" cy="191" r="4.5" fill="${e}"/><circle cx="178" cy="191" r="4.5" fill="${e}"/><path d="M132 214q4.5 -6 9 0t9 0t9 0t9 0" fill="none" stroke="${e}" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/></g>
 <g class="f f-smug"><path d="M111 190a11 10 0 0 0 22 0z" fill="${e}"/><path d="M167 190a11 10 0 0 0 22 0z" fill="${e}"/><g stroke="${e}" stroke-width="4.5" stroke-linecap="round"><path d="M108 189h28"/><path d="M164 189h28"/></g><circle cx="126" cy="194" r="2.6" fill="#fff"/><circle cx="182" cy="194" r="2.6" fill="#fff"/><path d="M138 210q12 8 24 -4" fill="none" stroke="${e}" stroke-width="4" stroke-linecap="round"/></g>
 <g class="f f-gloomy"><g stroke="#9fb4e8" stroke-width="3" stroke-linecap="round" opacity=".85"><path d="M112 140v20M126 134v28M140 131v30M154 131v30M168 134v28M182 140v20"/></g><path d="M112 191a10 10 0 0 0 20 0z" fill="${e}"/><path d="M168 191a10 10 0 0 0 20 0z" fill="${e}"/><g stroke="${e}" stroke-width="4" stroke-linecap="round"><path d="M110 187l24 4"/><path d="M190 187l-24 4"/></g><path d="M143 214q7 -5 14 0" fill="none" stroke="${e}" stroke-width="3.8" stroke-linecap="round"/></g>
 <g class="f f-hmm"><ellipse cx="116" cy="192" rx="10" ry="12.5" fill="${e}"/><ellipse cx="172" cy="192" rx="10" ry="12.5" fill="${e}"/><circle cx="113" cy="186" r="4" fill="#fff"/><circle cx="169" cy="186" r="4" fill="#fff"/><path d="M141 212q4.5 -5 9 0q4.5 5 9 0" fill="none" stroke="${e}" stroke-width="3.6" stroke-linecap="round"/></g>`;
  if (w === 'J') s += `
 <g class="f f-wink">${eye(122)}<path d="M166 194q12 -12 24 0" fill="none" stroke="${e}" stroke-width="5" stroke-linecap="round"/><path d="M141 207q9 9 18 0" fill="none" stroke="${e}" stroke-width="4" stroke-linecap="round"/><path d="M147 210q3 8 7 7q4 -1 3 -8z" fill="#ff7a96" stroke="${e}" stroke-width="2.2"/></g>`;
  if (w === 'Y') s += `
 <g class="f f-love"><g class="beat"><use href="#hrt" transform="translate(122 190) scale(1.05)" fill="#ff5c7a" stroke="${e}" stroke-width="2.5"/></g><g class="beat"><use href="#hrt" transform="translate(178 190) scale(1.05)" fill="#ff5c7a" stroke="${e}" stroke-width="2.5"/></g><path d="M140 208q10 16 20 0z" fill="${e}" stroke="${e}" stroke-width="3" stroke-linejoin="round"/></g>`;
  // 講話用的嘴（開、半開）
  s += `
 <g class="tm tm-open"><path d="M139 205q11 21 22 0z" fill="${e}" stroke="${e}" stroke-width="3" stroke-linejoin="round"/><path d="M144 214q6 -5 12 0q-6 5 -12 0z" fill="#ff7a96"/></g>
 <g class="tm tm-half"><ellipse cx="150" cy="210" rx="6.5" ry="4.6" fill="${e}"/></g>
 <g class="tm tm-shut"><path d="M143 208q7 6 14 0" fill="none" stroke="${e}" stroke-width="4" stroke-linecap="round"/></g>`;
  return s;
}
const ALLFACES = ['idle', 'happy', 'love', 'shy', 'wow', 'sleep', 'cry', 'pout', 'star', 'wink', 'whisper', 'kiss', 'panic', 'smug', 'gloomy', 'hmm'];
const STICKER_CSS = ALLFACES.map(f => `.ch[data-f=${f}] .f-${f}{display:inline}`).join('') + `
.ch *,.ch,.pos{animation:none!important;transition:none!important}
.ch .tm{display:none}.ch[data-t=open] .tm-open,.ch[data-t=half] .tm-half,.ch[data-t=shut] .tm-shut{display:inline}
.ch[data-t] .f .mouth{display:none}
.ch .acc,.ch .item{display:none!important}
.scan .f{display:inline!important}`;

function charMarkup(w) {
  const raw = w === 'J' ? JUJU() : YUYU();
  const mark = '<g class="acc acc-face-glasses">';
  return raw.replace(mark, extraFaces(w) + mark);
}

/* ---------- 文字（一個字一個字蹦出來 ＝ 在講話） ---------- */
const HL = { '啾': '#ff4f7b', '芋': '#9466e0' };
function textSVG(lines, t, tm) {
  let out = '', g = 0;
  const N = lines.reduce((n, l) => n + [...l.t].length, 0);
  for (const L of lines) {
    const chars = [...L.t], size = L.size;
    const ws = chars.map(ch => (tm.width(ch, size)) * (HL[ch] ? 1.12 : 1));
    const gap = size * (L.gap ?? 0.02);
    const total = ws.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
    let x = (L.x ?? tm.W / 2) - total / 2;
    chars.forEach((ch, i) => {
      const ti = tm.T0 + (N > 1 ? g * (tm.T1 - tm.T0) / (N - 1) : 0);
      const sc = back((t - ti) / 0.11);
      const cx = x + ws[i] / 2;
      x += ws[i] + gap;
      if (sc <= 0) { g++; return; }
      const done = t > tm.T1 + 0.08;
      const dy = done ? -2.6 * S(t, 2, -g * 0.13) : 0;
      const rot = (L.tilt ?? 0) * (i % 2 ? 1 : -1) + (L.shake ? S(t, 6, g * .3) * 6 : 0);
      const fs = size * (HL[ch] ? 1.12 : 1);
      const fill = HL[ch] || L.color || '#5b3a55';
      const y = L.y + dy + (L.shake ? C(t, 6, g * .3) * 2 : 0);
      const txt = (extra) => `<text x="0" y="${(fs * 0.36).toFixed(1)}" font-size="${fs.toFixed(1)}" text-anchor="middle" ${extra}>${ch}</text>`;
      out += `<g transform="translate(${cx.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${sc.toFixed(3)})">
        <g transform="translate(0 3)">${txt(`fill="#4a2c36" stroke="#4a2c36" stroke-width="${(fs * 0.24).toFixed(1)}" stroke-linejoin="round" opacity=".16"`)}</g>
        ${txt(`fill="#fff" stroke="#fff" stroke-width="${(fs * 0.24).toFixed(1)}" stroke-linejoin="round"`)}
        ${txt(`fill="${fill}"`)}</g>`;
      g++;
    });
  }
  return out;
}

/* ---------- 24 張貼圖 ---------- */
// 角色預設值：x,y = 腳底在貼圖上的位置，s = 大小
const SOLO = { x: 160, y: 264, s: 0.74 };      // 啾啾
const SY = { x: 160, y: 264, s: 0.8 };         // 芋芋（本身比較矮，放大一點）
// 讓手停在貼圖上的 (X,Y)：c 是角色狀態，side 是 'L' 或 'R'
const handAt = (c, side, X, Y, rot = 0) => `translate(${(150 + (X - c.x) / c.s - (side === 'L' ? 62 : 238)).toFixed(1)}px,${(268 + (Y - c.y) / c.s - 218).toFixed(1)}px) rotate(${rot}deg)`;
const DUO = { J: { x: 90, y: 264, s: 0.6 }, Y: { x: 230, y: 264, s: 0.64 } };
const T1 = { t: '', size: 46, y: 50 };
const line = (t, size = 46, y = 50, more = {}) => ({ t, size, y, ...more });
const wave = (t, k = 4, base = 32, amp = 22) => `translate(6px,-36px) rotate(${(base + amp * S(t, k)).toFixed(1)}deg)`;
const waveL = (t, k = 4, base = 32, amp = 22) => `translate(-6px,-36px) rotate(${(-base - amp * S(t, k)).toFixed(1)}deg)`;

const SCENES = [
/* ===== 啾啾 ===== */
{ id: '01', who: 'J', name: '早安啾～', tag: '禮貌', lines: [line('早安啾～', 50)],
  frame: t => ({ J: { ...SOLO, y: SOLO.y - Math.abs(S(t, 2)) * 6, r: S(t, 1) * 4, f: 'happy', R: wave(t) },
    back: FX.sun(276, 132, 18, t * 45), fx: FX.sparkle(52, 150, .9 + .3 * S(t, 2), 1, t * 90) + FX.sparkle(70, 210, .6 + .2 * S(t, 2, .5)) }) },

{ id: '02', who: 'J', name: '啾甘心～謝謝你', tag: '禮貌', lines: [line('啾甘心～', 46, 42), line('謝謝你！', 26, 86, { color: '#8a5a7a' })],
  frame: t => { const b = bump(t, .5, .9); return { J: { ...SOLO, s: .66, sy: 1 - .12 * b, sx: 1 + .05 * b, look: [0, 9 * b], sway: 6 * S(t) + 24 * b, f: t < .5 ? 'happy' : 'love',
      L: `translate(${(46 * b).toFixed(1)}px,${(8 * b).toFixed(1)}px) rotate(${(20 * b).toFixed(0)}deg)`, R: `translate(${(-46 * b).toFixed(1)}px,${(8 * b).toFixed(1)}px) rotate(${(-20 * b).toFixed(0)}deg)` },
    fx: [0, 1, 2].map(k => { const p = (t + k / 3) % 1; return FX.heart(k === 1 ? 262 : 58 + k * 6, 220 - 110 * p, .5 + .25 * p, p < .8 ? 1 : (1 - p) / .2, S(p, 1) * 15); }).join('') }; } },

{ id: '03', who: 'J', name: '好啾不見！', lines: [line('好啾不見！', 46)],
  frame: t => { const p = (t * 2) % 1, h = hop(clamp(p / .7)); const land = p > .7 ? bump(p, .7, 1) : 0;
    return { J: { ...SOLO, y: SOLO.y - h * 34, sx: 1 + .12 * land - .06 * h, sy: 1 - .12 * land + .08 * h, f: h > .2 ? 'wow' : 'happy', a: 'up' },
      fx: FX.star(56, 150 - 10 * h, .8 + .3 * h, 1, t * 180) + FX.star(266, 158 - 10 * h, .7 + .3 * h, 1, -t * 180) + FX.sparkle(40, 220, .7 * (.5 + land)) + FX.sparkle(282, 222, .7 * (.5 + land)) }; } },

{ id: '04', who: 'J', name: '啾咪～', lines: [line('啾咪～', 54, 50, { x: 150 })],
  frame: t => { const k = ramp(t, .55, .7), fly = ramp(t, .6, 1);
    const L = k < 1 ? `translate(${(52 - 40 * k).toFixed(1)}px,${(-8 - 30 * k).toFixed(1)}px) rotate(${(30 - 70 * k).toFixed(0)}deg)` : `translate(12px,-38px) rotate(-40deg)`;
    return { J: { ...SOLO, x: 150, r: -6 + 4 * S(t), f: t < .55 ? 'wink' : 'kiss', L },
      fx: (fly > 0 ? FX.heart(lerp(156, 270, easeOut(fly)), lerp(212, 120, easeOut(fly)) - 18 * S(fly, .5), lerp(.4, 1.15, easeOut(fly)), 1, -10 + 20 * fly) : '') + FX.heart(252, 44, .55 + .1 * S(t, 2), 1, 12) + FX.sparkle(280, 76, .7) }; } },

{ id: '05', who: 'J', name: '啾命啊！', lines: [line('啾命啊！', 50, 48, { shake: 1 })],
  frame: t => ({ J: { ...SOLO, x: SOLO.x + S(t, 6) * 6, r: S(t, 3) * 5, f: 'panic', look: [S(t, 6) * 2, 0],
      L: `translate(-8px,${(-34 - 10 * S(t, 4)).toFixed(1)}px) rotate(${(-40 - 30 * S(t, 4)).toFixed(0)}deg)`, R: `translate(8px,${(-34 + 10 * S(t, 4)).toFixed(1)}px) rotate(${(40 - 30 * S(t, 4)).toFixed(0)}deg)` },
    fx: [0, 1, 2, 3].map(k => { const p = (t * 2 + k / 4) % 1, side = k % 2 ? 1 : -1; return FX.sweat(160 + side * (70 + 40 * p), 140 - 30 * p + 50 * p * p, .7 + .3 * p, 1 - p, side * 30); }).join('') + FX.speed(26, 190, 1, .8) + FX.speed(278, 190, -1, .8) }) },

{ id: '06', who: 'J', name: '啾心了…', lines: [line('啾心了…', 48)],
  frame: t => { const g = 2.5 + 2.5 * S(t, 2);
    return { J: { ...SOLO, sy: .96, sx: 1.03, r: S(t) * 3, f: 'cry', sway: 18, look: [0, 3], a: 'cheeks' },
      fx: FX.broken(258, 132 - 4 * S(t, 1), 1.3, 1, g) + FX.cloud(70, 118, .7, .9) + [0, 1, 2].map(k => { const p = (t * 2 + k / 3) % 1; return FX.rain(60 + k * 10, 128 + 30 * p, 7, 1 - p); }).join('') }; } },

{ id: '07', who: 'J', name: '啾是你了！', lines: [line('啾是你了！', 46)],
  frame: t => { const z = back(ramp(t, .25, .45)); const pt = ramp(t, .2, .35);
    return { J: { ...SOLO, x: 150, s: .58 + .1 * z, f: t < .3 ? 'idle' : 'wink',
        R: `translate(${(30 * pt).toFixed(1)}px,${(-14 * pt).toFixed(1)}px) scale(${(1 + .25 * pt).toFixed(2)})` },
      fx: z > 0 ? FX.burst(258, 186, 18, 30 + 6 * S(t, 3), z, 8, t * 0.6) + FX.sparkle(56, 160, .9 * z, 1, t * 120) + FX.sparkle(286, 128, .7 * z) : '' }; } },

{ id: '08', who: 'J', name: '對不起嘛～', tag: '禮貌', lines: [line('對不起嘛～', 44)],
  frame: t => { const b = Math.max(0, S(t, 2, -.25) * .5 + .5);
    return { J: { ...SOLO, sy: 1 - .1 * b, sx: 1 + .04 * b, look: [0, 8 * b], sway: 26 * b, f: 'shy',
        L: `translate(40px,10px) rotate(20deg)`, R: `translate(-40px,10px) rotate(-20deg)` },
      fx: FX.sweat(228, 140 + 10 * b, 1.1, 1, 20) + FX.sparkle(70, 140, .5 + .2 * b) }; } },

/* ===== 芋芋 ===== */
{ id: '09', who: 'Y', name: '收到！', tag: '禮貌', lines: [line('收到！', 56)],
  frame: t => { const k = back(ramp(t, .05, .2)), nod = bump(t, .55, .75);
    return { Y: { ...SY, sy: 1 - .06 * nod, look: [0, 6 * nod], f: t < .1 ? 'idle' : 'wink',
        R: `translate(${(-4 * k).toFixed(1)}px,${(-62 * k).toFixed(1)}px) rotate(${(60 * k).toFixed(0)}deg)` },
      fx: k > .5 ? FX.sparkle(254, 104, .8 + .3 * S(t, 2)) + FX.sparkle(70, 150, .6) : '' }; } },

{ id: '10', who: 'Y', name: '芋見你真好', lines: [line('芋見你真好', 42)],
  frame: t => ({ Y: { ...SY, r: S(t, 1) * 7, f: 'love', a: 'cheeks' },
    fx: [[54, 160, 0], [270, 150, .33], [250, 220, .66], [70, 224, .5]].map(([x, y, ph]) => FX.heart(x, y - 6 * S(t, 1, ph), .55 + .18 * Math.max(0, S(t, 2, ph)), 1, S(t, 1, ph) * 14)).join('') }) },

{ id: '11', who: 'Y', name: '芋芋寡歡…', lines: [line('芋芋寡歡…', 42, 44)],
  frame: t => ({ Y: { ...SY, y: 266, sy: .95, sx: 1.04, r: S(t) * 2.5, f: 'gloomy', sway: 20 },
    fx: FX.cloud(160, 100 + 2 * S(t), .95) + [0, 1, 2, 3, 4].map(k => { const p = (t * 2 + k / 5) % 1; return FX.rain(134 + k * 13, 116 + 36 * p, 8, p < .8 ? 1 : (1 - p) * 5); }).join('') }) },

{ id: '12', who: 'Y', name: '好芋悶喔～', lines: [line('好芋悶喔～', 44)],
  frame: t => { const puff = .5 + .5 * S(t, 2), st = Math.abs(S(t, 4));
    return { Y: { ...SY, sx: 1 + .07 * puff, sy: 1 - .04 * puff, y: SY.y - st * 3, f: 'pout', a: 'cross' },
      fx: [0, 1].map(k => { const p = (t * 2 + k * .5) % 1, side = k ? 1 : -1; return FX.steam(160 + side * (64 + 16 * p), 130 - 34 * p, .7 + .4 * p, 1 - p); }).join('') }; } },

{ id: '13', who: 'Y', name: '芋罷不能！', lines: [line('芋罷不能！', 44)],
  frame: t => { const k = bump((t * 2) % 1, 0, .5);              // 一輪咬兩口
    const hx = 62 + 52 * k, hy = 218 - 14 * k;                     // 左手在角色座標的位置
    return { Y: { ...SY, sy: 1 + .03 * k, f: 'star', L: `translate(${(52 * k).toFixed(1)}px,${(-14 * k).toFixed(1)}px) rotate(${(30 * k).toFixed(0)}deg)`, talkAlways: 1 },
      fx: FX.taro(160 + (hx - 150) * SY.s, 264 + (hy - 22 - 268) * SY.s, .95, -20 * k)
        + (k > .7 ? FX.sparkle(206, 196, .6) + FX.sparkle(208, 160, .45) : '') + FX.heart(266, 130, .5 + .1 * S(t, 2), 1, 14) }; } },

{ id: '14', who: 'Y', name: '芋言又止…', lines: [line('芋言又止…', 42)],
  frame: t => { const n = t < .55 ? 0 : t < .7 ? 1 : t < .85 ? 2 : 3;
    return { Y: { ...SY, x: 146, r: -3 + 3 * S(t), f: 'hmm', a: t > .5 ? 'mouth' : 'none', look: [-3, 0] },
      fx: (n ? FX.think(262, 118, n) : '') + FX.sweat(218, 150 + 3 * S(t, 2), 1, 1, 20) }; } },

{ id: '15', who: 'Y', name: '拜託拜託～', tag: '禮貌', lines: [line('拜託拜託～', 42)],
  frame: t => { const rub = S(t, 8) * 3;
    return { Y: { ...SY, r: S(t, 2) * 6, f: 'star',
        L: `translate(${(48 + rub).toFixed(1)}px,4px) rotate(20deg)`, R: `translate(${(-48 + rub).toFixed(1)}px,4px) rotate(-20deg)` },
      fx: FX.sparkle(58, 150, .8 + .3 * S(t, 2), 1, t * 90) + FX.sparkle(266, 140, .7 + .3 * S(t, 2, .5), 1, -t * 90) + FX.sparkle(272, 220, .5 + .2 * S(t, 2, .25)) }; } },

{ id: '16', who: 'Y', name: '芋你無關～', lines: [line('芋你無關～', 42)],
  frame: t => ({ Y: { ...SY, r: -8 + 4 * S(t, 1), x: 162, f: 'smug', a: 'cross', sway: 10 * S(t, 2) - 10, look: [6, -2] },
    fx: FX.sparkle(270, 136, .8 + .25 * S(t, 2), 1, t * 90) + FX.sparkle(58, 188, .55 + .2 * S(t, 2, .5)) + FX.note(254, 214 - 6 * S(t, 1), .9, 1, 10) }) },

/* ===== 閨蜜 ===== */
{ id: '17', who: 'D', name: '啾是芋眾不同！', lines: [line('啾是芋眾不同！', 36, 46)],
  frame: t => { const pj = clamp(t * 2.5), py = clamp((t - .5) * 2.5);
    return { J: { ...DUO.J, y: 264 - hop(pj < 1 ? pj : 1) * 26 * (pj < 1 ? 1 : 0), f: 'happy', a: 'up' },
      Y: { ...DUO.Y, y: 264 - (py > 0 && py < 1 ? hop(py) * 26 : 0), f: 'wink', a: 'up' },
      fx: FX.star(160, 150, .9 + .25 * S(t, 2), 1, t * 144) + FX.sparkle(28, 120, .7 + .2 * S(t, 2)) + FX.sparkle(294, 122, .7 + .2 * S(t, 2, .5)) + FX.sparkle(160, 214, .6) }; } },

{ id: '18', who: 'D', name: '芋來芋好！', lines: [line('芋來芋好！', 46)],
  frame: t => { const b = Math.abs(S(t, 2));
    return { J: { ...DUO.J, y: 264 - b * 12, f: 'happy', L: waveL(t, 4, 30, 18), R: wave(t, 4, 30, 18) },
      Y: { ...DUO.Y, y: 264 - b * 12, f: 'star', L: waveL(t, 4, 30, -18), R: wave(t, 4, 30, -18) },
      fx: FX.confetti(t, 16, 320, 270, 2) }; } },

{ id: '19', who: 'D', name: '生日芋快！', tag: '禮貌', lines: [line('生日芋快！', 46)],
  frame: t => ({ J: { ...DUO.J, x: 74, s: .56, r: 4 * S(t, 2), f: 'happy', a: 'up' }, Y: { ...DUO.Y, x: 246, s: .6, r: -4 * S(t, 2), f: 'star', a: 'up' },
    fx: FX.cake(160, 262, 1.05, 1 + .15 * S(t, 5)) + FX.confetti(t, 14, 320, 270, 5) }) },

{ id: '20', who: 'D', name: '啾醬決定！', lines: [line('啾醬決定！', 46)],
  frame: t => { const k = easeOut(ramp(t, .15, .4)), hit = bump(t, .38, .75);
    const J = { ...DUO.J, x: 90 + 10 * k, f: t < .38 ? 'idle' : 'happy' }, Y = { ...DUO.Y, x: 230 - 10 * k, f: t < .38 ? 'idle' : 'wink' };
    const hy = lerp(222, 150, k);
    J.R = handAt(J, 'R', lerp(160, 152, k) + (k < 1 ? 26 * (1 - k) : 0), hy, 20 * k); Y.L = handAt(Y, 'L', lerp(160, 168, k) - (k < 1 ? 26 * (1 - k) : 0), hy, -20 * k);
    J.r = 5 * k; Y.r = -5 * k;
    return { J, Y, fx: hit > 0 ? FX.burst(160, 142, 16, 28 + 16 * hit, hit, 10, t) + FX.star(160, 128, .6 + .4 * hit, 1, t * 200) : '' }; } },

{ id: '21', who: 'D', name: '芋你同在', lines: [line('芋你同在', 50)],
  frame: t => ({ J: { ...DUO.J, x: 116, r: 6 + 3 * S(t), f: 'love', a: 'hug' }, Y: { ...DUO.Y, x: 204, r: -6 + 3 * S(t), f: 'love', a: 'hug' },
    fx: [0, 1, 2].map(k => { const p = (t + k / 3) % 1; return FX.heart(160 + 18 * S(p, 1, k * .3), 178 - 90 * p, .45 + .35 * p, p < .75 ? 1 : (1 - p) / .25, S(p) * 12); }).join('') }) },

{ id: '22', who: 'D', name: '辛苦了～', tag: '禮貌', lines: [line('辛苦了～', 50)],
  frame: t => { const pat = Math.max(0, S(t, 3, .25)), sq = Math.max(0, -S(t, 3, .25));
    return { J: { ...DUO.J, x: 100, s: .54, sy: 1 - .08 * sq, sx: 1 + .04 * sq, f: 'shy' },
      Y: (() => { const Y = { ...DUO.Y, x: 222, f: 'happy', r: -6 }; Y.L = handAt(Y, 'L', 128, 160 + 9 * sq - 4 * pat, -30); return Y; })(),
      fx: FX.sparkle(92, 112, .6 + .3 * sq) + FX.sparkle(44, 150, .5 + .2 * pat) + FX.tea(30, 236, 1.1, -8) }; } },

{ id: '23', who: 'D', name: '啾寢囉～晚安', tag: '禮貌', lines: [line('啾寢囉～', 42, 40), line('晚安', 26, 82, { color: '#7a6aa8' })],
  frame: t => ({ J: { ...DUO.J, x: 106, s: .6, y: 266, r: 10, f: 'sleep', sway: 30, sx: 1 + .03 * S(t), sy: 1 - .03 * S(t) },
    Y: { ...DUO.Y, x: 214, s: .64, y: 266, r: -10, f: 'sleep', sway: 20, sx: 1 + .03 * S(t, 1, .5), sy: 1 - .03 * S(t, 1, .5) },
    back: FX.moon(286, 122, 1.2, -10), fx: FX.star(30, 128, .5 + .15 * S(t, 2), 1, 0, '#fff3a8') + FX.star(262, 70, .4 + .15 * S(t, 2, .5), 1, 0, '#fff3a8') + FX.star(52, 86, .35 + .1 * S(t, 2, .25), 1, 0, '#fff3a8') }) },

{ id: '24', who: 'D', name: '明天芋見！', tag: '禮貌', lines: [line('明天芋見！', 46)],
  frame: t => ({ J: { ...DUO.J, r: -4 + 4 * S(t), f: 'happy', L: waveL(t, 4) }, Y: { ...DUO.Y, r: 4 + 4 * S(t, 1, .5), f: 'wink', R: wave(t, 4, 32, -22) },
    fx: FX.heart(160, 170 - 8 * S(t), .7 + .1 * S(t, 2), 1, 0) + FX.sparkle(20, 140, .6 + .2 * S(t, 2)) + FX.sparkle(300, 140, .6 + .2 * S(t, 2, .5)) }) },
];

/* 主要圖片（240×240）與聊天室標籤（96×74） */
const EXTRA = [
  { id: 'main', who: 'D', W: 240, H: 240, lines: [],
    frame: t => ({ J: { x: 82, y: 222, s: .5, r: 6 + 3 * S(t), f: 'love', a: 'hug' }, Y: { x: 158, y: 222, s: .5, r: -6 + 3 * S(t), f: 'love', a: 'hug' },
      fx: [0, 1, 2].map(k => { const p = (t + k / 3) % 1; return FX.heart(120 + 14 * S(p, 1, k * .3), 136 - 80 * p, .4 + .3 * p, p < .75 ? 1 : (1 - p) / .25); }).join('') }) },
  { id: 'tab', who: 'D', W: 96, H: 74, lines: [],
    frame: () => ({ J: { x: 28, y: 92, s: .28, r: 8, f: 'happy' }, Y: { x: 68, y: 92, s: .28, r: -8, f: 'wink' } }) },
];

/* ---------- 繪製 ---------- */
let cur = null;
function setup(id) {
  const sc = SCENES.concat(EXTRA).find(s => s.id === id);
  const W = sc.W || 320, H = sc.H || 270;
  const box = document.getElementById('box');
  box.style.width = W + 'px'; box.style.height = H + 'px';
  const sv = document.getElementById('sv');
  sv.setAttribute('viewBox', `0 0 ${W} ${H}`); sv.setAttribute('width', W); sv.setAttribute('height', H);
  const who = sc.who === 'D' ? ['J', 'Y'] : [sc.who];
  document.getElementById('chars').innerHTML = who.map(w => `<g class="cw" data-w="${w}">${charMarkup(w)}</g>`).join('');
  // 找出每個表情裡的「嘴巴」，講話時換成開合的嘴
  const chars = {};
  document.querySelectorAll('#chars .cw').forEach(cw => {
    const ch = cw.querySelector('.ch'); chars[cw.dataset.w] = { cw, ch };
    ch.classList.add('scan');
    ch.querySelectorAll('.f path,.f ellipse,.f circle').forEach(el => {
      if (el.closest('.tear,.snot,.zz,.blink,.beat')) return;
      const b = el.getBBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
      if (cy >= 203 && cx >= 128 && cx <= 172 && b.height < 30 && b.width < 50) el.classList.add('mouth');
    });
    ch.classList.remove('scan');
  });
  // 量字寬
  const meas = document.getElementById('meas'), cache = {};
  const width = (ch, size) => { const k = ch; if (!(k in cache)) { meas.textContent = ch; meas.setAttribute('font-size', 100); cache[k] = meas.getComputedTextLength() / 100; } return cache[k] * size; };
  const N = sc.lines.reduce((n, l) => n + [...l.t].length, 0);
  const T0 = .04, T1 = Math.min(.5, T0 + N * .055);
  cur = { sc, chars, tm: { width, W, H, T0, T1 } };
  return { W, H };
}
function draw(t, frameIdx) {
  const { sc, chars, tm } = cur;
  const st = sc.frame(t);
  const talking = t >= tm.T0 && t <= tm.T1 + .06 && sc.lines.length;
  for (const w of Object.keys(chars)) {
    const { cw, ch } = chars[w], s = st[w];
    if (!s) continue;
    const brK = s.f === 'sleep' ? 0 : .022;
    const sx = (s.sx ?? 1) * (1 + brK * S(t, 1, w === 'Y' ? .5 : 0)), sy = (s.sy ?? 1) * (1 - brK * S(t, 1, w === 'Y' ? .5 : 0));
    cw.setAttribute('transform', `translate(${s.x.toFixed(2)} ${s.y.toFixed(2)}) rotate(${(s.r || 0).toFixed(2)}) scale(${(s.s * sx).toFixed(4)} ${(s.s * sy).toFixed(4)}) translate(-150 -268)`);
    ch.dataset.f = s.f || 'idle'; ch.dataset.a = s.a || 'none';
    const pat = ['open', 'half', 'open', 'shut'][frameIdx % 4];
    if ((talking || s.talkAlways) && s.talk !== false && s.f !== 'sleep') ch.dataset.t = pat; else delete ch.dataset.t;
    ch.querySelector('.armL').style.transform = s.L || '';
    ch.querySelector('.armR').style.transform = s.R || '';
    ch.querySelector('.sway').style.transform = `rotate(${(s.sway ?? 6 * S(t, 1, w === 'Y' ? .3 : 0)).toFixed(1)}deg)`;
    ch.querySelector('.look').style.transform = s.look ? `translate(${s.look[0]}px,${s.look[1]}px)` : '';
    // 角色身上的小動畫（愛心眼跳動、眼淚、口水泡、zz、尾巴、星星夾子）
    ch.querySelectorAll('.beat').forEach(e => e.style.transform = `scale(${(1 + .16 * Math.max(0, S(t, 2))).toFixed(3)})`);
    ch.querySelectorAll('.tear').forEach(e => { const p = (t * 2) % 1; e.style.transform = `translateY(${(-6 + 24 * p).toFixed(1)}px)`; e.style.opacity = p < .3 ? p / .3 : 1 - (p - .3) / .7; });
    ch.querySelectorAll('.snot').forEach(e => e.style.transform = `scale(${(1 + .7 * (.5 - .5 * C(t))).toFixed(3)})`);
    ch.querySelectorAll('.zz').forEach((e, i) => { const p = (t + i * .5) % 1; e.style.transform = `translate(${(14 * p).toFixed(1)}px,${(-28 * p).toFixed(1)}px)`; e.style.opacity = p < .2 ? p / .2 : 1 - (p - .2) / .8; });
    ch.querySelectorAll('.tail').forEach(e => e.style.transform = `rotate(${(18 * (.5 - .5 * C(t, 4))).toFixed(1)}deg)`);
    ch.querySelectorAll('.clip').forEach(e => e.style.transform = `rotate(${(18 * (.5 - .5 * C(t, 2))).toFixed(1)}deg) scale(${(1 + .1 * (.5 - .5 * C(t, 2))).toFixed(3)})`);
  }
  document.getElementById('fxb').innerHTML = st.back || '';
  document.getElementById('fx').innerHTML = st.fx || '';
  document.getElementById('tx').innerHTML = textSVG(sc.lines, t, tm);
}
window.STICKERS = { SCENES: SCENES.map(s => ({ id: s.id, who: s.who, name: s.name, tag: s.tag || '', text: s.lines.map(l => l.t).join(' ') })), EXTRA: EXTRA.map(s => s.id), STICKER_CSS, setup, draw,
  allText: SCENES.flatMap(s => s.lines.map(l => l.t)).join('') };
})();
