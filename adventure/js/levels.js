// 關卡資料：每關以「建造函式」描述地形、陷阱、怪物與魔王
// 地圖格子：' ' 空  '#' 地面  '=' 硬磚  'b' 可頂破的磚  'Q' 問號磚  'U' 用過的磚  '-' 單向平台  '^' 地刺  'v' 倒刺  'L' 岩漿  'C' 金幣
//           'K' 砲台座  '%' 火焰棒軸心  'B' 魔王結界（打倒魔王後消失）  'G' 魔王房閘門
'use strict';
const MAP_H = 17;   // 地圖高度（格）。地面頂端通常在第 13 列
const TILE = 32;

function buildLevel(def) {
  const W = def.width, H = MAP_H;
  const grid = Array.from({ length: H }, () => new Array(W).fill(' '));
  const ents = [];
  const items = {};   // 問號磚內容：key = "x,y"
  let arena = null;
  const set = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) grid[y][x] = c; };
  const B = {
    ground(x0, x1, top = 13, c = '#') { for (let x = x0; x <= x1; x++) for (let y = top; y < H; y++) set(x, y, c); },
    block(x, y, w = 1, h = 1, c = '=') { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) set(x + i, y + j, c); },
    oneway(x, y, w) { for (let i = 0; i < w; i++) set(x + i, y, '-'); },
    coins(x, y, n = 1, dx = 1, dy = 0) { for (let i = 0; i < n; i++) set(x + i * dx, y + i * dy, 'C'); },
    spikes(x0, x1, y, c = '^') { for (let x = x0; x <= x1; x++) set(x, y, c); },
    lava(x0, x1, top = 15) { for (let x = x0; x <= x1; x++) for (let y = top; y < H; y++) set(x, y, 'L'); },
    ceil(x0, x1, bottom) { for (let x = x0; x <= x1; x++) for (let y = 0; y <= bottom; y++) set(x, y, '#'); },
    q(x, y, item = 'coin') { set(x, y, 'Q'); items[x + ',' + y] = item; },
    bricks(x, y, w = 1) { for (let i = 0; i < w; i++) set(x + i, y, 'b'); },
    sign(x, text, touchText, ty = 12) { ents.push({ type: 'sign', tx: x, ty, text, touchText: touchText || text }); },
    e(type, tx, ty, o = {}) { ents.push(Object.assign({ type, tx, ty }, o)); },
    arena(x0, x1, kind) {
      B.ground(x0 - 3, W - 1, 13);
      for (let y = 0; y < 13; y++) set(x1, y, 'B');
      for (let y = 0; y < 13; y++) if (grid[y][x0] === '#') set(x0, y, ' ');
      arena = { x0, x1 };
      B.e('boss', x1 - 5, 12, { kind });
      B.e('goal', x1 + 3, 12);
    },
  };
  def.build(B);
  return { def, W, H, grid, ents, arena, items };
}

const LEVELS = [
  // ───────────── 第 1 關：翠綠草原 ─────────────
  {
    name: '翠綠草原', theme: 'grass', width: 200, music: 'grass', boss: '史萊姆王',
    build(B) {
      B.ground(0, 24);
      B.sign(3, '← → 移動，空白鍵跳躍', '左下方向鍵移動，「跳」鍵跳躍');
      B.coins(4, 10, 2);
      B.e('skill', 7, 12, { kind: 'dash' });
      B.bricks(9, 9); B.q(10, 9, 'bag'); B.bricks(11, 9); B.q(12, 9); B.bricks(13, 9);
      B.sign(14, '從下面頂 ? 磚塊有驚喜！');
      B.e('slime', 16, 12);
      B.block(19, 10, 3, 1); B.coins(19, 9, 3);
      // 缺口 25-27（衝刺可以一口氣衝過去吃到金幣）
      B.coins(25, 11, 3);
      B.ground(28, 46);
      B.sign(29, '在空中再按一次跳躍＝二段跳！', '在空中再按一次「跳」＝二段跳！');
      B.q(32, 9, 'star');
      B.e('slime', 34, 12); B.e('slime', 36, 12);
      B.spikes(38, 39, 12);
      B.e('slime', 43, 12);
      B.ground(47, 56, 11); B.coins(49, 8, 4); B.e('bat', 52, 7);
      // 缺口 57-60
      B.oneway(58, 10, 2);
      B.ground(61, 78);
      B.e('flag', 63, 12);
      B.bricks(65, 9, 4); B.q(67, 9, 'heart');
      B.e('frog', 70, 12); B.e('slime', 72, 12);
      B.block(73, 12, 1, 1); B.block(74, 11, 1, 2); B.block(75, 10, 1, 3);
      // 深淵 79-88：移動平台
      B.e('move', 80, 11, { w: 3, dx: 5, dy: 0, speed: 0.02 });
      B.coins(81, 8, 5);
      B.ground(89, 118);
      B.sign(90, '按 X 丟出彈跳星星，刺刺蝟也打得倒！', '按「攻」丟出彈跳星星，刺刺蝟也打得倒！');
      B.e('spiky', 95, 12); B.e('slime', 99, 12);
      B.oneway(97, 10, 3); B.oneway(101, 7, 3); B.coins(101, 6, 3);
      B.oneway(104, 4, 2); B.e('heart', 105, 3);
      B.e('slime', 106, 12);
      B.spikes(109, 111, 12);
      B.e('slime', 115, 12); B.bricks(112, 9, 4); B.q(113, 9, 'bag');
      B.ground(119, 128, 11); B.e('cannon', 124, 10); B.coins(120, 9, 3);
      B.ground(129, 134); B.e('slime', 131, 12);
      // 缺口 135-138：掉落平台
      B.e('fall', 136, 11, { w: 2 });
      B.ground(139, 165);
      B.e('flag', 141, 12);
      B.coins(144, 10, 4); B.bricks(150, 9, 5); B.q(152, 9, 'heart');
      B.e('bat', 148, 7); B.e('frog', 156, 12); B.e('slime', 159, 12); B.e('spiky', 163, 12);
      // 加強難度：更多怪物
      B.e('slime', 22, 12); B.e('bat', 59, 6); B.e('spiky', 68, 12); B.e('bat', 84, 7); B.e('frog', 93, 12);
      B.e('cannon', 117, 12); B.e('slime', 127, 10); B.e('bat', 137, 8); B.e('slime', 143, 12); B.e('spiky', 154, 12);
      B.arena(168, 194, 'slime');
    },
  },
  // ───────────── 第 2 關：幽暗洞窟 ─────────────
  {
    name: '幽暗洞窟', theme: 'cave', width: 210, music: 'cave', boss: '暗影蝙蝠王',
    build(B) {
      B.ceil(0, 209, 1);
      B.ground(0, 20);
      B.coins(4, 11, 3);
      B.e('skill', 6, 12, { kind: 'glide' });
      B.e('slime', 9, 12);
      B.ceil(12, 19, 7); B.spikes(12, 19, 8, 'v'); B.coins(13, 11, 6);   // 低矮刺頂：小跳通過
      // 缺口 21-23
      B.ground(24, 40);
      B.q(28, 9, 'magnet'); B.bricks(29, 9, 2); B.q(31, 9, 'star');
      B.e('bat', 30, 6); B.e('spiky', 35, 12); B.e('slime', 33, 12);
      B.block(37, 10, 3, 1); B.coins(37, 9, 3);
      // 深淵 41-50：掉落平台（滑翔可以慢慢飄過去吃金幣）
      B.coins(43, 7, 6);
      B.e('fall', 42, 11, { w: 2 }); B.e('fall', 46, 10, { w: 2 });
      B.ground(51, 72);
      B.e('flag', 53, 12);
      B.spikes(58, 60, 12); B.e('bat', 62, 7); B.e('slime', 67, 12); B.e('slime', 70, 12);
      B.bricks(63, 9, 3); B.q(64, 9, 'heart');
      // 升降平台通往高台
      B.e('move', 74, 12, { w: 2, dx: 0, dy: -5, speed: 0.022 });
      B.ground(77, 96, 8);
      B.coins(80, 6, 4); B.e('spiky', 86, 7); B.e('bat', 91, 4);
      B.ground(97, 100, 10); B.ground(101, 104, 12);
      B.ground(105, 125);
      B.e('frog', 108, 12);
      B.ceil(112, 122, 7); B.spikes(112, 122, 8, 'v'); B.coins(113, 12, 8);
      B.e('heart', 124, 11);
      // 缺口 126-129
      B.ground(130, 150);
      B.e('flag', 132, 12);
      B.q(135, 9, 'magnet'); B.q(137, 9); B.e('slime', 136, 12); B.e('slime', 148, 12);
      B.e('cannon', 140, 12); B.oneway(143, 9, 4); B.coins(143, 8, 4); B.e('bat', 146, 6);
      // 深淵 151-160：移動平台
      B.e('move', 152, 11, { w: 3, dx: 5, speed: 0.02 });
      B.ground(161, 178);
      B.e('spiky', 166, 12); B.e('slime', 171, 12); B.coins(165, 10, 3);
      B.bricks(169, 9, 3); B.q(170, 9); B.e('bat', 175, 7);
      // 加強難度：更多怪物
      B.e('spiky', 18, 12); B.e('bat', 45, 7); B.e('spiky', 56, 12); B.e('slime', 90, 7); B.e('frog', 118, 12);
      B.e('bat', 156, 7); B.e('frog', 173, 12);
      B.arena(180, 204, 'bat');
    },
  },
  // ───────────── 第 3 關：烈日沙漠 ─────────────
  {
    name: '烈日沙漠', theme: 'desert', width: 215, music: 'desert', boss: '沙岩巨像',
    build(B) {
      B.ground(0, 18);
      B.coins(3, 10, 3); B.e('skill', 5, 12, { kind: 'boomer' }); B.q(8, 9); B.bricks(9, 9, 2); B.q(11, 9, 'star');
      B.e('frog', 14, 12); B.e('slime', 16, 12);
      B.ground(19, 30, 11); B.e('cannon', 28, 10); B.coins(21, 8, 3);
      // 缺口 31-34
      B.ground(35, 50);
      B.spikes(40, 42, 12); B.coins(40, 9, 3); B.e('spiky', 46, 12); B.q(45, 9, 'hourglass');
      B.ground(51, 54, 11); B.ground(55, 58, 9); B.coins(55, 7, 4); B.ground(59, 62, 11);
      B.ground(63, 70);
      B.e('slime', 67, 12);
      // 深淵 71-82：水平與升降平台
      B.e('move', 72, 10, { w: 2, dx: 3, speed: 0.03 });
      B.e('move', 79, 8, { w: 2, dx: 0, dy: 3, speed: 0.025 });
      B.coins(75, 7, 3);
      B.ground(83, 105);
      B.e('flag', 85, 12);
      B.bricks(87, 9, 3); B.q(88, 9, 'heart');
      B.e('frog', 91, 12); B.oneway(94, 10, 3); B.coins(94, 9, 3); B.e('slime', 97, 12); B.e('spiky', 99, 12);
      B.e('cannon', 102, 12);
      B.ground(106, 108, 11);
      // 缺口 109-112
      B.e('fall', 110, 11, { w: 2 }); B.e('hourglass', 111, 7);
      B.ground(113, 130);
      B.spikes(117, 118, 12); B.e('bat', 120, 8); B.spikes(123, 124, 12);
      B.oneway(126, 10, 3); B.e('heart', 127, 9);
      // 深淵 131-145：連續掉落平台
      B.e('fall', 133, 11, { w: 2 }); B.e('fall', 137, 10, { w: 2 }); B.e('fall', 141, 11, { w: 2 });
      B.coins(137, 8, 2);
      B.ground(146, 171);
      B.e('flag', 148, 12);
      B.bricks(151, 9, 4); B.q(152, 9, 'hourglass'); B.e('slime', 158, 12);
      B.e('spiky', 155, 12); B.e('frog', 160, 12); B.block(164, 10, 2, 1); B.coins(164, 9, 2);
      B.e('cannon', 168, 12);
      // 加強難度：更多怪物
      B.e('cannon', 49, 12); B.e('bat', 76, 6); B.e('slime', 101, 12); B.e('bat', 139, 7); B.e('frog', 150, 12); B.e('spiky', 166, 12);
      B.arena(174, 200, 'golem');
    },
  },
  // ───────────── 第 4 關：冰封雪山（地面很滑！） ─────────────
  {
    name: '冰封雪山', theme: 'snow', width: 220, music: 'snow', boss: '冰霜巫師', ice: true,
    build(B) {
      B.ground(0, 36);
      B.coins(4, 10, 3); B.e('skill', 6, 12, { kind: 'wall' }); B.q(10, 9, 'shield'); B.bricks(11, 9); B.q(12, 9, 'star');
      B.e('slime', 15, 12); B.e('slime', 30, 12);
      B.block(22, 7, 7, 1); B.e('icicle', 23, 8); B.e('icicle', 25, 8); B.e('icicle', 27, 8);
      B.e('bat', 33, 8);
      // 缺口 37-40
      B.ground(41, 55, 12);
      B.e('spiky', 46, 11); B.spikes(51, 52, 11);
      // 缺口 56-60
      B.e('fall', 57, 10, { w: 2 });
      B.ground(61, 80);
      B.e('flag', 63, 12); B.e('frog', 69, 12);
      // 蹬牆跳挑戰：高高的冰柱，上面有獎勵
      B.block(66, 3, 1, 8); B.coins(65, 2, 3); B.e('shield', 66, 0);
      B.sign(64, '抓住冰柱蹬牆跳，爬到頂端有獎勵！');
      B.block(72, 10, 5, 1); B.coins(72, 9, 5); B.e('icicle', 74, 11);
      B.ground(81, 84, 10); B.ground(85, 95, 7);
      B.coins(87, 5, 5); B.e('spiky', 92, 6); B.e('bat', 90, 3);
      B.ground(96, 115);
      B.bricks(100, 9, 3); B.q(101, 9, 'heart');
      B.e('flag', 98, 12); B.e('slime', 103, 12); B.spikes(107, 109, 12); B.e('frog', 112, 12);
      // 深淵 116-127
      B.e('move', 117, 11, { w: 2, dx: 3, speed: 0.025 });
      B.e('move', 123, 9, { w: 2, dx: 0, dy: 3, speed: 0.03 });
      B.coins(119, 8, 3);
      B.ground(128, 150, 11);
      B.block(132, 5, 8, 1); B.e('icicle', 133, 6); B.e('icicle', 135, 6); B.e('icicle', 137, 6); B.e('icicle', 139, 6);
      B.coins(133, 9, 7); B.e('bat', 143, 6); B.e('heart', 146, 9); B.e('spiky', 148, 10);
      B.ground(151, 170);
      B.e('flag', 153, 12);
      B.block(160, 10, 1, 1, '%'); B.e('firebar', 160, 10, { n: 4, speed: 0.035 });
      B.e('slime', 166, 12); B.q(155, 9, 'shield'); B.q(156, 9); B.e('bat', 164, 7);
      // 缺口 171-174
      B.ground(175, 184);
      // 加強難度：更多怪物
      B.e('spiky', 20, 12); B.e('bat', 38, 7); B.e('slime', 48, 11); B.e('frog', 77, 12); B.e('bat', 121, 6);
      B.e('slime', 140, 10); B.e('frog', 168, 12);
      B.arena(187, 212, 'wizard');
    },
  },
  // ───────────── 第 5 關：熔岩城堡 ─────────────
  {
    name: '熔岩城堡', theme: 'castle', width: 225, music: 'castle', boss: '熔岩炎龍',
    build(B) {
      B.ceil(0, 224, 0);
      B.ground(0, 16);
      B.coins(3, 10, 3); B.e('skill', 4, 12, { kind: 'fire' }); B.q(7, 9, 'watch'); B.q(8, 9, 'star');
      B.e('spiky', 12, 12); B.e('slime', 14, 12);
      B.lava(17, 22); B.block(19, 11, 2, 1, '='); B.e('podoboo', 17, 16); B.e('podoboo', 22, 16);
      B.ground(23, 40);
      B.block(30, 10, 1, 1, '%'); B.e('firebar', 30, 10, { n: 5, speed: 0.035 });
      B.e('slime', 36, 12);
      B.lava(41, 50); B.e('move', 42, 11, { w: 3, dx: 4, speed: 0.025 }); B.e('podoboo', 48, 16);
      B.ground(51, 70);
      B.bricks(55, 9, 3); B.q(56, 9, 'heart');
      B.e('flag', 53, 12); B.e('bat', 58, 7); B.e('cannon', 62, 12);
      B.block(68, 12, 1, 1, '='); B.e('cannon', 68, 11); B.coins(64, 9, 3);
      B.ground(71, 74, 10);
      B.lava(75, 86); B.e('fall', 77, 10, { w: 2 }); B.e('fall', 81, 10, { w: 2 });
      B.e('podoboo', 79, 16); B.e('podoboo', 84, 16);
      B.ground(87, 92, 10); B.coins(88, 8, 4);
      B.ground(93, 115);
      B.e('flag', 95, 12);
      B.block(100, 9, 1, 1, '%'); B.e('firebar', 100, 9, { n: 6, speed: -0.03 });
      B.e('spiky', 105, 12); B.e('frog', 109, 12); B.q(107, 9, 'watch'); B.spikes(112, 113, 12);
      B.lava(116, 135);
      B.e('move', 117, 11, { w: 3, dx: 4, speed: 0.025 }); B.e('podoboo', 122, 16);
      B.oneway(125, 9, 3); B.coins(125, 8, 3);
      B.e('move', 129, 10, { w: 2, dx: 3, dy: 0, speed: 0.03 }); B.e('podoboo', 134, 16);
      B.ground(136, 160, 12);
      B.bricks(141, 8, 3); B.q(142, 8, 'magnet');
      B.e('flag', 138, 11); B.e('spiky', 145, 11); B.e('cannon', 150, 11); B.e('bat', 152, 6);
      B.e('heart', 155, 10);
      B.block(158, 8, 1, 1, '%'); B.e('firebar', 158, 8, { n: 4, speed: 0.045 });
      B.ground(161, 170);
      B.e('slime', 165, 12);
      B.lava(171, 174); B.e('podoboo', 172, 16);
      B.ground(175, 185);
      // 加強難度：更多怪物
      B.e('bat', 20, 8); B.e('slime', 26, 12); B.e('bat', 46, 8); B.e('spiky', 65, 12); B.e('bat', 80, 7);
      B.e('slime', 110, 12); B.e('bat', 126, 6); B.e('frog', 148, 11); B.e('spiky', 168, 12);
      B.arena(188, 214, 'dragon');
    },
  },
  // ───────────── 第 6 關：毒霧沼澤（彈跳蘑菇、毒沼） ─────────────
  {
    name: '毒霧沼澤', theme: 'swamp', width: 205, music: 'swamp', boss: '毒蘑菇王',
    build(B) {
      B.ground(0, 18);
      B.sign(3, '踩上彈跳蘑菇會彈得超高！在空中還能再二段跳');
      B.coins(4, 10, 3); B.e('skill', 7, 12, { kind: 'pound' });
      B.block(10, 12, 1, 1, 'M'); B.coins(10, 5, 1); B.coins(10, 3, 1);
      B.e('slime', 14, 12); B.q(16, 9, 'magnet');
      // 毒沼 19-30：踩著蘑菇過去
      B.lava(19, 30);
      B.block(21, 14, 1, 1, 'M'); B.block(25, 14, 1, 1, 'M'); B.block(29, 14, 1, 1, 'M');
      B.e('podoboo', 23, 16); B.e('podoboo', 27, 16);
      B.ground(31, 50);
      B.e('flag', 33, 12);
      B.e('frog', 38, 12); B.e('slime', 44, 12); B.bricks(40, 9, 3); B.q(41, 9, 'heart'); B.e('bat', 47, 7);
      // 高崖：用蘑菇或蹬牆跳上去
      B.block(49, 12, 1, 1, 'M');
      B.ground(51, 62, 6); B.coins(53, 4, 6); B.e('spiky', 58, 5);
      B.ground(63, 80);
      B.e('slime', 66, 12); B.e('frog', 72, 12); B.spikes(75, 76, 12); B.q(70, 9);
      B.e('cannon', 79, 12);
      // 大毒沼 81-104：蘑菇、掉落平台、移動平台
      B.lava(81, 104);
      B.block(83, 14, 1, 1, 'M'); B.e('fall', 87, 10, { w: 2 }); B.block(92, 14, 1, 1, 'M');
      B.e('move', 95, 10, { w: 3, dx: 4, speed: 0.025 }); B.block(103, 14, 1, 1, 'M');
      B.e('podoboo', 85, 16); B.e('podoboo', 90, 16); B.e('podoboo', 100, 16);
      B.coins(88, 7, 3); B.e('bat', 96, 6);
      B.ground(105, 128);
      B.e('flag', 107, 12);
      B.e('spiky', 112, 12); B.e('slime', 116, 12); B.e('frog', 121, 12);
      B.bricks(113, 9, 4); B.q(114, 9, 'bag'); B.q(115, 9, 'star');
      B.oneway(119, 9, 3); B.coins(119, 8, 3);
      B.e('bat', 125, 7);
      // 毒沼 129-140：蘑菇連跳
      B.lava(129, 140);
      B.block(131, 14, 1, 1, 'M'); B.block(135, 14, 1, 1, 'M'); B.block(139, 14, 1, 1, 'M');
      B.e('podoboo', 133, 16); B.e('podoboo', 137, 16);
      B.ground(141, 170);
      B.e('flag', 143, 12);
      B.e('slime', 148, 12); B.e('spiky', 152, 12); B.e('frog', 160, 12); B.e('cannon', 167, 12);
      B.q(150, 9, 'shield'); B.block(156, 12, 1, 1, 'M'); B.coins(155, 4, 3);
      B.e('bat', 163, 7);
      B.arena(173, 199, 'shroom');
    },
  },
  // ───────────── 第 7 關：齒輪工廠（輸送帶、壓縮機） ─────────────
  {
    name: '齒輪工廠', theme: 'factory', width: 210, music: 'factory', boss: '機械巨像',
    build(B) {
      B.ceil(0, 209, 0);
      B.ground(0, 20);
      B.sign(3, '輸送帶會把你往箭頭方向帶！小心上面的壓縮機');
      B.coins(4, 10, 3); B.e('skill', 6, 12, { kind: 'charge' });
      B.block(8, 13, 8, 1, '>'); B.coins(9, 10, 6);
      B.e('slime', 12, 12);
      B.e('crusher', 18, 1, { delay: 30 });
      // 深淵 21-24
      B.ground(25, 44);
      B.e('flag', 25, 12);
      B.block(27, 13, 10, 1, '<');
      B.e('crusher', 30, 1, { delay: 0 }); B.e('crusher', 34, 1, { delay: 50 });
      B.q(40, 9, 'bag'); B.e('spiky', 42, 12);
      // 深淵 45-50
      B.e('move', 46, 11, { w: 2, dx: 3, speed: 0.03 });
      B.ground(51, 75);
      B.e('cannon', 55, 12); B.e('bat', 60, 7);
      B.block(58, 13, 12, 1, '>');
      B.e('crusher', 61, 1, { delay: 20 }); B.e('crusher', 65, 1, { delay: 60 }); B.e('crusher', 69, 1, { delay: 100 });
      B.bricks(72, 9, 3); B.q(73, 9, 'heart'); B.e('slime', 74, 12);
      B.ground(76, 79, 10);
      B.e('flag', 77, 9);
      B.ground(80, 96);
      B.block(80, 13, 17, 1, '<');
      B.e('slime', 84, 12); B.e('spiky', 90, 12); B.e('frog', 94, 12);
      B.oneway(84, 9, 4); B.oneway(91, 9, 4); B.coins(84, 8, 4); B.coins(91, 8, 4);
      // 深淵 97-104：掉落平台
      B.e('fall', 98, 11, { w: 2 }); B.e('fall', 102, 10, { w: 2 });
      B.ground(105, 130);
      B.e('flag', 107, 12);
      B.e('crusher', 111, 1, { delay: 0 }); B.e('crusher', 114, 1, { delay: 40 }); B.e('crusher', 117, 1, { delay: 80 });
      B.bricks(121, 9); B.q(122, 9, 'watch'); B.bricks(123, 9);
      B.e('cannon', 128, 12); B.e('bat', 125, 6);
      // 深淵 131-150：空中的輸送帶
      B.block(132, 10, 6, 1, '>'); B.block(141, 9, 6, 1, '>');
      B.coins(133, 8, 4); B.coins(142, 7, 4);
      B.ground(151, 175);
      B.e('flag', 153, 12);
      B.e('spiky', 158, 12); B.e('slime', 162, 12); B.e('frog', 168, 12);
      B.e('crusher', 164, 1, { delay: 30 });
      B.q(156, 9, 'hourglass'); B.q(171, 9, 'star');
      B.e('cannon', 174, 12);
      B.arena(178, 204, 'mech');
    },
  },
  // ───────────── 最終關：天空神殿（通過第 7 關後解鎖） ─────────────
  {
    name: '天空神殿', theme: 'sky', width: 172, music: 'sky', boss: '暗黑魔王', extraTime: 30, final: true,
    build(B) {
      B.ground(0, 14);
      B.sign(3, '最終決戰！把學會的技能全部用上吧！');
      B.coins(6, 10, 3);
      // 缺口 15-20：衝刺＋二段跳
      B.coins(15, 10, 6);
      B.ground(21, 29);
      B.e('flag', 22, 12);
      B.e('slime', 25, 12); B.e('bat', 27, 7);
      B.q(26, 9, 'shield');
      B.ground(30, 34, 8);
      B.sign(31, '從高台往右跳，按住跳躍滑翔過去！', '從高台往右跳，按住「跳」滑翔過去！', 7);
      // 深淵 35-52：滑翔
      B.coins(36, 8, 4); B.coins(41, 9, 4); B.coins(47, 10, 4);
      B.e('fall', 44, 11, { w: 2 });
      B.ground(53, 80);
      B.e('flag', 55, 12);
      // 高牆：要蹬牆跳才爬得過去
      B.block(61, 5, 2, 8);
      B.sign(58, '高牆擋路！貼著牆按跳躍，蹬牆往上爬', '高牆擋路！貼著牆按「跳」，蹬牆往上爬');
      B.coins(61, 3, 2);
      B.e('spiky', 66, 12); B.e('frog', 68, 12);
      B.spikes(71, 74, 12); B.e('bat', 73, 8);
      B.e('slime', 78, 12);
      // 深淵 81-95：移動平台
      B.e('move', 82, 11, { w: 3, dx: 4, speed: 0.025 });
      B.e('move', 90, 10, { w: 2, dx: 0, dy: 3, speed: 0.03 });
      B.coins(90, 6, 3);
      B.ground(96, 120);
      B.e('flag', 98, 12);
      B.sign(101, '刺刺蝟擋路？火焰衝刺可以直接燒穿！');
      B.e('spiky', 104, 12); B.e('spiky', 107, 12);
      B.bricks(109, 9, 3); B.q(110, 9, 'watch');
      B.e('frog', 112, 12); B.e('bat', 115, 7); B.e('cannon', 118, 12);
      // 深淵 121-130：掉落平台
      B.e('fall', 122, 11, { w: 2 }); B.e('fall', 126, 10, { w: 2 }); B.e('hourglass', 126, 7);
      B.ground(131, 139);
      B.e('flag', 133, 12); B.q(136, 9, 'heart'); B.coins(134, 10, 2);
      B.arena(143, 166, 'king');
      // 魔王房的平台：第二階段魔王飛上天空時，用平台與蹬牆跳去踩它
      B.oneway(147, 9, 3); B.oneway(158, 9, 3); B.oneway(152, 6, 3);
    },
  },
];
