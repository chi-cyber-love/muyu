// 像素美術：所有角色、怪物、磚塊都用文字點陣畫成，再轉成小畫布快取
'use strict';
const SPR = (() => {
  const cache = new Map();

  function raster(rows, pal) {
    const w = Math.max(...rows.map(r => r.length)), h = rows.length;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    rows.forEach((r, j) => {
      for (let i = 0; i < r.length; i++) {
        const col = pal[r[i]];
        if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); }
      }
    });
    return c;
  }
  function flipped(c) {
    const f = document.createElement('canvas'); f.width = c.width; f.height = c.height;
    const x = f.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0);
    return f;
  }
  function tinted(c, color) {
    const f = document.createElement('canvas'); f.width = c.width; f.height = c.height;
    const x = f.getContext('2d'); x.drawImage(c, 0, 0);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    return f;
  }
  // 取得精靈（含左右翻轉與白色閃光版本），key 不同的調色盤會各自快取
  function get(name, rows, pal, key = '') {
    const k = name + '|' + key;
    let s = cache.get(k);
    if (!s) {
      const r = raster(rows, pal);
      s = { r, l: flipped(r), w: r.width, h: r.height, white: null, whiteL: null };
      s.white = tinted(r, '#ffffff'); s.whiteL = flipped(s.white);
      cache.set(k, s);
    }
    return s;
  }

  // ───────── 調色盤 ─────────
  const K = '#2a1a3a';
  const HERO = { K, H: '#43c85a', h: '#2a8a3e', Y: '#ffd23f', S: '#ffd0a8', s: '#e8a57c', W: '#ffffff', R: '#ff4d5a', r: '#b52a45', B: '#3d8bff', P: '#3a3266', N: '#8a4a22' };
  const HERO_STAR = Object.assign({}, HERO, { H: '#ffffff', h: '#ffe066', B: '#ffcf3f', R: '#ff9a2a', r: '#ff5a2a', P: '#ff5a8a' });

  // ───────── 勇者（面向右，14×16） ─────────
  const HEAD = [
    '..KKK.........',
    '.KHHHKKK......',
    '.KhHHHHHKK....',
    '..KhHHHHHHK...',
    '.KYYYYYYYYYK..',
    '..KSSSSSSSSK..',
    '..KSSSSSWKSK..',
    '..KSSSSSWKSK..',
    '..KsSSSSSSSK..',
    '...KsSSSSSK...',
  ];
  const BODY = {
    idle: ['.rRKKBBBBKK...', 'rRRKBBBBBBSK..', 'r.KYYYYYYYK...', '..KPPPKPPPK...', '..KNNK.KNNK...', '.KNNNK.KNNNK..'],
    runA: ['.rRKKBBBBKK...', 'rRRKBBBBBBK...', 'r.KYYYYYYYSK..', '.KPPPK.KPPK...', 'KNNK....KNNK..', 'KKK.....KNNNK.'],
    runB: ['rRRKKBBBBKK...', '.r.KBBBBBBSK..', '...KYYYYYYK...', '...KPPPPPK....', '...KNNNNK.....', '..KNNNNNK.....'],
    jump: ['rRRKKBBBBKKSK.', '.r.KBBBBBBBK..', '...KYYYYYYYK..', '..KPPPK.KPPK..', '.KNNK...KNNK..', '.KKK.....KK...'],
    throw: ['.rRKKBBBBKKKSS', 'rRRKBBBBBBBKK.', 'r.KYYYYYYYK...', '..KPPPKPPPK...', '..KNNK.KNNK...', '.KNNNK.KNNNK..'],
  };
  const hero = (pose, star) => get('hero_' + pose + (star ? '*' : ''), HEAD.concat(BODY[pose]), star ? HERO_STAR : HERO);

  // ───────── 怪物 ─────────
  const SLIME_COL = { grass: ['#5ee05a', '#2f9a3a'], cave: ['#5ad8ff', '#2a8ab8'], desert: ['#ffb347', '#c8702a'], snow: ['#bfe8ff', '#6aa8d8'], castle: ['#ff6a5a', '#b02a3a'], swamp: ['#c86aff', '#7a2ab8'], factory: ['#c8ccd8', '#6a7088'] };
  const SLIME = [
    ['.....KKKK.....', '...KKGGGGKK...', '..KGWWGGGGGK..', '.KGWGGGGGGGGK.', '.KGGGGKWGKWGK.', 'KGGGGGKKGKKGGK', 'KGGGGGGGGGGGGK', 'KgGGGGGGGGGGgK', '.KggggggggggK.', '..KKKKKKKKKK..'],
    ['..............', '.....KKKK.....', '..KKKGGGGKKK..', '.KGWWGGGGGGGK.', 'KGWGGGGKWGKWGK', 'KGGGGGGKKGKKGK', 'KGGGGGGGGGGGGK', 'KgGGGGGGGGGGgK', 'KggggggggggggK', '.KKKKKKKKKKKK.'],
  ];
  const slime = (f, theme) => { const c = SLIME_COL[theme] || SLIME_COL.grass; return get('slime' + f, SLIME[f], { K, G: c[0], g: c[1], W: '#fff' }, theme); };

  const BAT_COL = { grass: '#6a4aa8', cave: '#7a4ac8', desert: '#9a5a3a', snow: '#5a6ab0', castle: '#3a2a4a', swamp: '#3a5a2a', factory: '#4a5064' };
  const BAT = [
    ['K................K', 'KK..............KK', 'KMK....K..K....KMK', 'KMMK..KMKKMK..KMMK', '.KMMKKMMMMMMKKMMK.', '..KMMMMYKMYKMMMK..', '...KKKMMMMMMKKK...', '......KMWWMK......', '.......KKKK.......'],
    ['.......K..K.......', '......KMKKMK......', '.....KMMMMMMK.....', '..KKKMMYKMYKMKKK..', '.KMMMMMMMMMMMMMMK.', 'KMMMKKMMMMMMKKMMMK', 'KMMK..KMWWMK..KMMK', 'KMK....KKKK....KMK', 'KK..............KK'],
  ];
  const bat = (f, theme) => get('bat' + f, BAT[f], { K, M: BAT_COL[theme] || BAT_COL.cave, Y: '#ffe066', W: '#fff' }, theme);

  const SPIKY = [
    ['...K..K..K....', '..KTK.KTK.KTK.', '.KTTTKTTTKTTK.', '.KTTTTTTTTTTTK', 'KTTTTTTTTTTTTK', 'KTTTTTTTKFFFFK', 'KTTTTTTKFFWKFK', 'KTTTTTTKFFWKFK', '.KTTTTTKFFFFKK', '..KKKKKKKKKKK.', '...KNK...KNK..', '...KK....KK...'],
    ['...K..K..K....', '..KTK.KTK.KTK.', '.KTTTKTTTKTTK.', '.KTTTTTTTTTTTK', 'KTTTTTTTTTTTTK', 'KTTTTTTTKFFFFK', 'KTTTTTTKFFWKFK', 'KTTTTTTKFFWKFK', '.KTTTTTKFFFFKK', '..KKKKKKKKKKK.', '..KNK.....KNK.', '..KK......KK..'],
  ];
  const spiky = f => get('spiky' + f, SPIKY[f], { K, T: '#9a5a32', F: '#f2cc96', W: '#fff', N: '#5a3018' });

  const FROG_COL = { desert: ['#d8783a', '#a04a22'], default: ['#62c84a', '#3a8a2a'] };
  const FROG = [
    ['..KKK....KKK..', '.KWWWK..KWWWK.', '.KWKWKKKKWKWK.', 'KGGKKGGGGKKGGK', 'KGGGGGGGGGGGGK', 'KGGKKKKKKKKGGK', 'KGGGKRRRRKGGGK', '.KGGGKKKKGGGK.', 'KGGgggggggggGGK', 'KGGKKgggggKKGGK', 'KKK..KKKKK..KKK'],
    ['..KKK....KKK..', '.KWWWK..KWWWK.', '.KWKWKKKKWKWK.', 'KGGKKGGGGKKGGK', 'KGGGGGGGGGGGGK', 'KGGKKKKKKKKGGK', 'KGGGGKKKKGGGGK', '.KGGGGGGGGGGK.', '.KGgggggggggK.', 'KGGK.KKKK.KGGK', 'KGK........KGK', 'KK..........KK'],
  ];
  const frog = (f, theme) => { const c = theme === 'desert' ? FROG_COL.desert : FROG_COL.default; return get('frog' + f, FROG[f], { K, G: c[0], g: c[1], W: '#fff', R: '#ff6a7a' }, theme === 'desert' ? 'd' : 'n'); };

  // ───────── 道具 ─────────
  const COIN = ['...KKKK...', '..KYYYYK..', '.KYYWYYOK.', 'KYYWYYYYOK', 'KYYWYYYYOK', 'KYYWYYYYOK', 'KYYWYYYYOK', 'KYYWYYYYOK', 'KYYYYYYYOK', '.KYYYYYOK.', '..KOOOOK..', '...KKKK...'];
  const coin = () => get('coin', COIN, { K: '#6a4a00', Y: '#ffd84a', O: '#d49a1a', W: '#fff8c0' });
  const HEART = ['.KK...KK.', 'KRRK.KWRK', 'KRWRKRRRK', 'KRRRRRRRK', '.KRRRRRK.', '..KRRRK..', '...KRK...', '....K....'];
  const heart = (empty) => get('heart' + (empty ? 'e' : ''), HEART, empty ? { K: '#00000099', R: '#3a2a4a', W: '#5a4a6a' } : { K, R: '#ff4d6d', W: '#ffd0da' });
  const STAR = ['.....K.....', '....KYK....', '....KYK....', 'KKKKYYYKKKK', 'KYYYYYYYYYK', '.KYYKYKYYK.', '..KYKYKYK..', '.KYYYYYYYK.', '.KYYKKKYYK.', 'KYYK...KYYK', 'KKK.....KKK'];
  const star = (alt) => get('star' + (alt ? 'a' : ''), STAR, { K: alt ? '#b8460a' : '#8a5a00', Y: alt ? '#ffffff' : '#ffe14a' });
  const SHOT = ['...K...', '..KYK..', 'KKYWYKK', '.KYYYK.', '..KYK..', '.KYKYK.', '.KK.KK.'];
  const shot = () => get('shot', SHOT, { K: '#7a3a00', Y: '#ffd84a', W: '#ffffff' });
  const SIGN = ['.KKKKKKKKKKKK.', 'KllllllllllllK', 'KlKKKlKKKKlllK', 'KllllllllllllK', 'KlKKKKKlKKKllK', 'KllllllllllllK', 'KddddddddddddK', '.KKKKKKKKKKKK.', '......KdK.....', '......KdK.....', '......KdK.....', '.....KKdKK....', '....KdddddK...'];
  const sign = () => get('sign', SIGN, { K: '#3a2210', l: '#e0b070', d: '#a8723a' });

  // ───────── 地形磚塊（16×16，依主題換色） ─────────
  const TILE_PAL = {
    grass:  { a: '#8ef06a', b: '#5cc848', c: '#36962e', d: '#b07038', e: '#80491e', f: '#cc9050', l: '#ee9a5e', r: '#cc6c3a', x: '#7a3418' },
    cave:   { a: '#c4b2ff', b: '#9480e0', c: '#6652a8', d: '#4c3e72', e: '#30264f', f: '#6c5c94', l: '#9a86d8', r: '#7462b4', x: '#3a2c66' },
    desert: { a: '#fff0b8', b: '#f8d888', c: '#dcaa58', d: '#e2a65a', e: '#b67836', f: '#f4c680', l: '#f6cc84', r: '#dea660', x: '#9a6a2a' },
    snow:   { a: '#ffffff', b: '#e6f4ff', c: '#b6d8f2', d: '#84acd4', e: '#5a84b2', f: '#aacaea', l: '#e0f4ff', r: '#acd8f6', x: '#5a92c6' },
    swamp:  { a: '#8ad85a', b: '#5ab83a', c: '#3a8a2a', d: '#5a4a32', e: '#3a2e1e', f: '#6e5a3e', l: '#8a7a5a', r: '#6a5a3e', x: '#3a2e1e' },
    factory:{ a: '#c8ccd8', b: '#a0a6b8', c: '#7a8098', d: '#5a6074', e: '#3e4254', f: '#6a7088', l: '#d8a040', r: '#b07a2a', x: '#5a3a12' },
    sky:    { a: '#ffffff', b: '#f2ecff', c: '#d8ccf6', d: '#b9a8e8', e: '#9a86d4', f: '#cbbcf0', l: '#ffe9a8', r: '#e8c060', x: '#a8802a' },
    castle: { a: '#b29a96', b: '#927876', c: '#6e5654', d: '#564240', e: '#3a2a2a', f: '#705a56', l: '#946058', r: '#744840', x: '#3a2220' },
  };
  const GROUND_TOP = ['aaaaaaaaaaaaaaaa', 'abaaaabaaaaabaaa', 'bbabbbbbabbbbbab', 'bcbbcbbbbcbbbcbb', 'cdccdcdccdccdccd', 'ddcdddddcddddcdd', 'dddddfdddddddddd', 'ddeddddddddeddfd', 'dddddddedddddddd', 'dfdddddddddfdddd', 'ddddeddddddddedd', 'dddddddddfdddddd', 'ddfdddeddddddddd', 'dddddddddddeddfd', 'deddddddfddddddd', 'dddddddddddddddd'];
  const GROUND = ['dddddddddddddddd', 'ddeddddddfdddddd', 'dddddddddddddedd', 'dfddddeddddddddd', 'dddddddddddfdddd', 'ddddddddddddddfd', 'deddddfddddddddd', 'ddddddddddeddddd', 'dddfdddddddddddd', 'ddddddddddddfddd', 'ddddeddddddddddd', 'dfdddddddddddedd', 'ddddddddfddddddd', 'dddddddddddddddd', 'ddedddddddfddddd', 'dddddddddddddddd'];
  const BRICK = ['llllllllllllllll', 'lrrrrrrxlrrrrrrx', 'lrrrrrrxlrrrrrrx', 'lrrrrrrxlrrrrrrx', 'lrrrrrrxlrrrrrrx', 'lrrrrrrxlrrrrrrx', 'lrrrrrrxlrrrrrrx', 'xxxxxxxxxxxxxxxx', 'llllxllllllllxll', 'rrrrxlrrrrrrrxlr', 'rrrrxlrrrrrrrxlr', 'rrrrxlrrrrrrrxlr', 'rrrrxlrrrrrrrxlr', 'rrrrxlrrrrrrrxlr', 'rrrrxlrrrrrrrxlr', 'xxxxxxxxxxxxxxxx'];
  const HARD = ['lllllllllllllllx', 'llrrrrrrrrrrrrxx', 'lrlxrrrrrrrrlxrx', 'lrxxrrrrrrrrxxrx', 'lrrrrrrrrrrrrrrx', 'lrrrrrrrrrrrrrrx', 'lrrrrrrrrrrrrrrx', 'lrrrrrrrrrrrrrrx', 'lrrrrrrrrrrrrrrx', 'lrrrrrrrrrrrrrrx', 'lrrrrrrrrrrrrrrx', 'lrrrrrrrrrrrrrrx', 'lrlxrrrrrrrrlxrx', 'lrxxrrrrrrrrxxrx', 'lxxxxxxxxxxxxxxx', 'xxxxxxxxxxxxxxxx'];
  const QBLOCK = ['KKKKKKKKKKKKKKKK', 'KYYYYYYYYYYYYYYO', 'KYOYYYYYYYYYYOYO', 'KYYYYYKKKKYYYYYO', 'KYYYYKWWWWKYYYYO', 'KYYYYKWKKWWKYYYO', 'KYYYYYKYYKWKYYYO', 'KYYYYYYYKWWKYYYO', 'KYYYYYYKWWKYYYYO', 'KYYYYYYKWKYYYYYO', 'KYYYYYYYKYYYYYYO', 'KYYYYYYKWKYYYYYO', 'KYYYYYYKWKYYYYYO', 'KYOYYYYYKYYYYOYO', 'KYYYYYYYYYYYYYYO', 'KOOOOOOOOOOOOOOO'];
  const tile = (kind, theme) => {
    const p = TILE_PAL[theme] || TILE_PAL.grass;
    if (kind === 'top') return get('t_top', GROUND_TOP, p, theme);
    if (kind === 'ground') return get('t_g', GROUND, p, theme);
    if (kind === 'brick') return get('t_b', BRICK, p, theme);
    if (kind === 'hard') return get('t_h', HARD, p, theme);
    if (kind === 'q0') return get('t_q0', QBLOCK, { K: '#6a3a00', Y: '#ffc83a', O: '#c8781a', W: '#fff6d0' });
    if (kind === 'q1') return get('t_q1', QBLOCK, { K: '#6a3a00', Y: '#ffe07a', O: '#e0962a', W: '#ffffff' });
    if (kind === 'used') return get('t_u', HARD, { l: '#b8865a', r: '#8a5a32', x: '#4a2a12' });
  };

  return { hero, slime, bat, spiky, frog, coin, heart, star, shot, sign, tile };
})();
