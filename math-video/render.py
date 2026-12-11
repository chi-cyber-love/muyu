# -*- coding: utf-8 -*-
"""國中數學考點大冒險 — 影片產生器（PIL 繪製畫面 + numpy 合成音樂 + ffmpeg 輸出）
用法：python render.py stills   # 輸出每幕預覽圖
      python render.py full     # 輸出完整影片
      PART=7b python render.py full   # 只輸出七下單集
      python render.py mux      # 只重做音訊並合併（畫面已算好時）
"""
import math, os, sys, random, subprocess, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

OUT = os.path.dirname(os.path.abspath(__file__))
WORK = os.environ.get('WORK', '/tmp/mathvid')
os.makedirs(WORK, exist_ok=True)
FPS = 24
PART = os.environ.get('PART', 'all')   # all | 7b
TITLE = ('國中數學', '考點大冒險', '七年級 → 九年級　必考重點，一次通關！')
END = ('恭喜通關！', '會考加油，你一定可以的！', '覺得有幫助，記得分享給同學一起複習！')
BOSS = ('會考魔王 HP', '會考')
OUTNAME = '國中數學考點大冒險.mp4'
W, H = 1280, 720

# ---------------------------------------------------------------- fonts
CJK = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts', 'jf-openhuninn-2.1.ttf')
DJV = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
CJK_CMAP = TTFont(CJK).getBestCmap()
FORCE_DJV = set('⁰¹²³⁴⁵⁶⁷⁸⁹ⁿᵐ⁻⁺ₙ₀₁₂₃✓✗★')
_fc = {}


def F(kind, size):
    k = (kind, size)
    if k not in _fc:
        _fc[k] = ImageFont.truetype(CJK if kind == 'c' else DJV, size)
    return _fc[k]


def runs(s):
    out = []
    for ch in s:
        k = 'd' if (ch in FORCE_DJV or ord(ch) not in CJK_CMAP) else 'c'
        if out and out[-1][0] == k:
            out[-1][1] += ch
        else:
            out.append([k, ch])
    return out


def text_w(s, size):
    return sum(F(k, size).getlength(r) for k, r in runs(s))


def txt(d, x, y, s, size, fill, anchor='l', stroke=0, sfill=None):
    if anchor == 'm':
        x -= text_w(s, size) / 2
    elif anchor == 'r':
        x -= text_w(s, size)
    base = y + size * 0.88
    for k, r in runs(s):
        f = F(k, size)
        d.text((x, base), r, font=f, fill=fill, anchor='ls', stroke_width=stroke, stroke_fill=sfill)
        x += f.getlength(r)


def wrap(s, size, maxw):
    lines, cur = [], ''
    for ch in s:
        if cur and text_w(cur + ch, size) > maxw and ch not in '，。！？、：；）」…':
            lines.append(cur)
            cur = ch
        else:
            cur += ch
    lines.append(cur)
    return lines

# ---------------------------------------------------------------- helpers


def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def prog(T, t0, dur):
    return clamp((T - t0) / dur) if dur > 0 else float(T >= t0)


def ease(p):
    p = clamp(p)
    return 1 - (1 - p) ** 3


def back(p):
    p = clamp(p)
    c = 1.9
    return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2


def mix(c1, c2, p):
    return tuple(int(a + (b - a) * p) for a, b in zip(c1, c2))


CW = (107, 69, 82)        # 主要墨色（啾啾的線條色）
CY = (255, 92, 122)       # 重點粉紅
CP = (205, 95, 170)       # 莓果紫粉
CC = (62, 146, 214)       # 柔和藍
CG = (58, 165, 112)       # 薄荷綠
CO = (238, 140, 40)       # 橘
CR = (232, 64, 88)        # 紅
GRAY = (176, 146, 156)
BOARD = (255, 252, 248)   # 奶油色筆記卡
YEL = (255, 210, 80)
PINK = (255, 159, 181)
PINKL = (255, 214, 224)
CPS = 18


def Wt(d, T, t0, x, y, s, size=32, c=CW, anchor='l', bg=False):
    """chalk text, typed out"""
    if T < t0:
        return
    n = int((T - t0) * CPS) + 1
    full = text_w(s, size)
    x0 = x - full / 2 if anchor == 'm' else (x - full if anchor == 'r' else x)
    if bg:
        d.rounded_rectangle([x0 - 8, y - 4, x0 + full + 8, y + size * 1.15], 8, fill=BOARD)
    txt(d, x0, y, s[:n], size, c)


def LN(d, T, t0, a, b, c, w=4, dur=0.5):
    p = prog(T, t0, dur)
    if p <= 0:
        return
    e = (a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p)
    d.line([a, e], fill=c, width=w)


def dashed(d, a, b, c, w=3, dash=10, p=1.0):
    L = math.dist(a, b) * p
    if L <= 0:
        return
    ux, uy = (b[0] - a[0]) / math.dist(a, b), (b[1] - a[1]) / math.dist(a, b)
    s = 0
    while s < L:
        e = min(s + dash, L)
        d.line([(a[0] + ux * s, a[1] + uy * s), (a[0] + ux * e, a[1] + uy * e)], fill=c, width=w)
        s += dash * 2


def dot(d, x, y, r, c):
    d.ellipse([x - r, y - r, x + r, y + r], fill=c)


def check(d, x, y, s, c=CG, w=6):
    d.line([(x, y + s * 0.5), (x + s * 0.35, y + s * 0.85), (x + s, y)], fill=c, width=w, joint='curve')


def cross(d, x, y, s, c=CR, w=6):
    d.line([(x, y), (x + s, y + s)], fill=c, width=w)
    d.line([(x + s, y), (x, y + s)], fill=c, width=w)


def wedge(d, v, a1, a2, r, c, outline=False):
    """angle wedge at vertex v between screen angles a1->a2 (deg, clockwise)"""
    box = [v[0] - r, v[1] - r, v[0] + r, v[1] + r]
    if outline:
        d.arc(box, a1, a2, fill=c, width=4)
    else:
        d.pieslice(box, a1, a2, fill=c)


def ang(a, b):
    return math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])) % 360


def inner_wedge(d, v, u, w_, r, c, outline=False):
    a1, a2 = ang(v, u), ang(v, w_)
    if (a2 - a1) % 360 > 180:
        a1, a2 = a2, a1
    wedge(d, v, a1, a1 + (a2 - a1) % 360, r, c, outline)

# ---------------------------------------------------------------- characters


_YY = {}


def yy_sprite(state, h):
    k = (state, h)
    if k not in _YY:
        im = Image.open(os.path.join(OUT, 'yuyu', state + '.png')).convert('RGBA').crop((60, 80, 540, 570))
        sc = h / im.height
        _YY[k] = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))), Image.LANCZOS)
    return _YY[k]


YY_MOOD = {'normal': 'idle', 'think': 'whisper', 'happy': 'happy', 'wow': 'star', 'sad': 'shy',
           'idea': 'wink', 'angry': 'pout', 'shock': 'wow'}


def kid(d, cx, cy, s, t, talk, mood):
    """芋芋（取代原本的小宇）。cy 是頭部中心附近，s 是縮放。"""
    img = d._image
    st = YY_MOOD.get(mood, 'idle')
    if talk and st == 'idle':
        st = 'talk' if int(t * 8) % 2 == 0 else 'idle'
    elif st == 'idle' and (t % 3.3) < 0.14:
        st = 'blink'
    h = int(225 * s)
    br = math.sin(t * 2.6)
    k = 1 + 0.03 * br + (0.05 * abs(math.sin(t * 8)) if talk else 0)
    sp = yy_sprite(st, h)
    w, hh = int(sp.width * (1 - 0.025 * br)), int(sp.height * k)
    im = sp.resize((max(1, w), max(1, hh)), Image.BILINEAR)
    bottom = cy + 102 * s
    img.paste(im, (int(cx - w / 2), int(bottom - hh)), im)
    if mood in ('think', 'wow'):
        txt(d, cx + 70 * s, bottom - hh - 10 * s, '?' if mood == 'think' else '!', int(48 * s), CP, stroke=4, sfill=(255, 255, 255))


# ---------------------------------------------------------------- regions

REG = [
    ('序章', '數學王國', ((255, 244, 246), (255, 224, 234)), (255, 159, 181)),
    ('七上', '數字村', ((240, 252, 248), (255, 228, 236)), (120, 205, 185)),
    ('七下', '方程森林', ((244, 252, 236), (255, 230, 236)), (150, 205, 120)),
    ('八上', '代數城堡', ((248, 242, 255), (255, 226, 238)), (190, 160, 230)),
    ('八下', '幾何山谷', ((255, 246, 236), (255, 226, 230)), (250, 175, 120)),
    ('九上', '圓之神殿', ((240, 247, 255), (255, 228, 238)), (130, 185, 240)),
    ('九下', '魔王之塔', ((255, 242, 244), (255, 214, 226)), (250, 130, 155)),
    ('終章', '會考魔王', ((248, 240, 252), (250, 214, 232)), (200, 140, 200)),
]


def acc(r, p=0.0):
    return mix(REG[r][3], (255, 255, 255), p)


def gradient(c1, c2):
    a = np.linspace(0, 1, H)[:, None, None]
    arr = (np.array(c1)[None, None, :] * (1 - a) + np.array(c2)[None, None, :] * a)
    arr = np.repeat(arr, W, axis=1).astype(np.uint8)
    return Image.fromarray(arr, 'RGB')


_base = {}


def base(r):
    if r in _base:
        return _base[r]
    c1, c2 = REG[r][2]
    img = gradient(c1, c2)
    d = ImageDraw.Draw(img)
    rnd = random.Random(r)
    for _ in range(60):
        x, y = rnd.randrange(W), rnd.randrange(H)
        if rnd.random() < 0.35:
            icon(d, 'heart', x, y, rnd.uniform(0.25, 0.45), color=mix(acc(r), (255, 255, 255), 0.45))
        else:
            dot(d, x, y, rnd.choice([3, 4, 5]), (255, 255, 255))
    d.rectangle([0, 0, W, 54], fill=(255, 255, 255))
    d.line([(0, 54), (W, 54)], fill=acc(r, 0.2), width=4)
    d.rounded_rectangle([32, 76, 912, 540], 30, fill=acc(r, 0.45))
    d.rounded_rectangle([24, 66, 904, 530], 30, fill=BOARD, outline=INK, width=5)
    d.rounded_rectangle([918, 70, 1256, 530], 30, fill=mix(c1, (255, 255, 255), 0.6), outline=PINK, width=4)
    d.rounded_rectangle([22, 548, 1258, 710], 28, fill=(255, 255, 255), outline=INK, width=4)
    _base[r] = img
    return img

# ---------------------------------------------------------------- stamp


_stamps = {}


def stamp_img(text, color=(255, 92, 122)):
    if text not in _stamps:
        im = Image.new('RGBA', (280, 120), (0, 0, 0, 0))
        dd = ImageDraw.Draw(im)
        dd.rounded_rectangle((6, 6, 274, 114), 18, outline=color + (255,), width=8)
        txt(dd, 140, 22, text, 64, color + (255,), 'm')
        _stamps[text] = im.rotate(12, expand=True, resample=Image.BICUBIC)
    return _stamps[text]


def draw_stamp(img, T, t0, text, cx=800, cy=112, scale=0.55):
    if T < t0:
        return
    p = ease(prog(T, t0, 0.3))
    sc = scale * (2.2 - 1.2 * p)
    im = stamp_img(text)
    im = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))), Image.BILINEAR)
    if p < 1:
        a = im.getchannel('A').point(lambda v: int(v * p))
        im.putalpha(a)
    img.paste(im, (int(cx - im.width / 2), int(cy - im.height / 2)), im)

# ================================================================ 圖示（圖案化的數學情境）
INK = (74, 44, 54)


def icon(d, name, x, y, s=1.0, label=None, color=None):
    def P(a, b):
        return (x + a * s, y + b * s)
    w = max(2, int(3 * s))
    o = dict(outline=INK, width=w)
    if name == 'thermo':
        d.rounded_rectangle([P(-9, -32), P(9, 18)], int(9 * s), fill=(255, 255, 255), **o)
        d.rectangle([P(-4, -4), P(4, 18)], fill=CR)
        d.ellipse([P(-15, 10), P(15, 40)], fill=CR, **o)
        for yy in (-22, -12, -2):
            d.line([P(9, yy), P(16, yy)], fill=INK, width=w)
    elif name == 'mountain':
        d.polygon([P(-36, 28), P(0, -28), P(36, 28)], fill=(120, 140, 175), **o)
        d.polygon([P(-12, -9), P(0, -27), P(12, -9), P(5, -3), P(0, -8), P(-5, -3)], fill=(255, 255, 255))
    elif name == 'candy':
        c = color or CP
        d.polygon([P(-12, 0), P(-28, -11), P(-28, 11)], fill=c, **o)
        d.polygon([P(12, 0), P(28, -11), P(28, 11)], fill=c, **o)
        d.ellipse([P(-15, -12), P(15, 12)], fill=c, **o)
        d.arc([P(-9, -7), P(9, 7)], 200, 320, fill=(255, 255, 255), width=w)
    elif name == 'notebook':
        d.rounded_rectangle([P(-20, -26), P(20, 26)], int(4 * s), fill=color or CC, **o)
        for k in range(5):
            yy = -18 + k * 9
            d.ellipse([P(-24, yy - 3), P(-16, yy + 3)], fill=(255, 255, 255), outline=INK, width=max(1, w - 1))
        if label:
            txt(d, x + 3 * s, y - 16 * s, label, int(28 * s), INK, 'm')
    elif name == 'eraser':
        d.rounded_rectangle([P(-24, -11), P(4, 11)], int(3 * s), fill=(255, 165, 185), **o)
        d.rounded_rectangle([P(4, -11), P(24, 11)], int(3 * s), fill=(120, 170, 230), **o)
    elif name == 'coin':
        d.ellipse([P(-22, -22), P(22, 22)], fill=(255, 205, 60), **o)
        d.ellipse([P(-15, -15), P(15, 15)], outline=(215, 150, 20), width=w)
        if label:
            sz = int((20 if len(label) < 3 else 15) * s)
            txt(d, x, y - sz * 0.62, label, sz, (110, 70, 0), 'm')
    elif name == 'egg':
        d.ellipse([P(-13, -17), P(13, 17)], fill=(255, 248, 228), **o)
        d.ellipse([P(-6, -11), P(-1, -4)], fill=(255, 255, 255))
        if label:
            txt(d, x, y - 10 * s, label, int(18 * s), INK, 'm')
    elif name == 'cup':
        d.polygon([P(-16, -12), P(16, -12), P(12, 18), P(-12, 18)], fill=(190, 215, 240), **o)
        d.ellipse([P(-16, -19), P(16, -6)], fill=(255, 255, 255), **o)
    elif name == 'pancake':
        for yy in (16, 6, -4):
            d.ellipse([P(-30, yy - 8), P(30, yy + 8)], fill=(222, 160, 80), **o)
        d.polygon([P(-16, -10), P(16, -10), P(12, 0), P(6, -4), P(0, 4), P(-8, -4)], fill=(140, 70, 30))
        d.rectangle([P(-6, -16), P(6, -9)], fill=(255, 230, 110), **o)
    elif name == 'ladder':
        d.rectangle([P(10, -36), P(36, 36)], fill=(205, 115, 95), **o)
        for k in range(1, 6):
            d.line([P(10, -36 + k * 12), P(36, -36 + k * 12)], fill=(160, 80, 65), width=max(1, w - 1))
        a, b = (-34, 36), (6, -30)
        a2, b2 = (-22, 36), (10, -22)
        col = (235, 190, 120)
        d.line([P(*a), P(*b)], fill=col, width=int(5 * s))
        d.line([P(*a2), P(*b2)], fill=col, width=int(5 * s))
        for k in range(1, 6):
            f = k / 6
            d.line([P(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f), P(a2[0] + (b2[0] - a2[0]) * f, a2[1] + (b2[1] - a2[1]) * f)], fill=col, width=int(3 * s))
    elif name in ('taxi', 'car'):
        c = color or ((255, 205, 40) if name == 'taxi' else CC)
        d.polygon([P(-16, -6), P(-10, -20), P(14, -20), P(20, -6)], fill=c, **o)
        d.rounded_rectangle([P(-32, -6), P(32, 14)], int(6 * s), fill=c, **o)
        d.polygon([P(-11, -7), P(-7, -17), P(0, -17), P(0, -7)], fill=(200, 235, 255))
        d.polygon([P(4, -7), P(4, -17), P(12, -17), P(16, -7)], fill=(200, 235, 255))
        if name == 'taxi':
            d.rectangle([P(-7, -27), P(7, -20)], fill=(255, 255, 255), **o)
        for cx in (-18, 18):
            d.ellipse([P(cx - 8, 7), P(cx + 8, 23)], fill=INK)
            d.ellipse([P(cx - 3, 12), P(cx + 3, 18)], fill=(200, 200, 200))
    elif name == 'cans':
        rows = [(3, 18), (2, -2), (1, -22)]
        for n, yy in rows:
            for k in range(n):
                cx = (k - (n - 1) / 2) * 18
                d.rectangle([P(cx - 8, yy - 10), P(cx + 8, yy + 10)], fill=(220, 70, 80), **o)
                d.rectangle([P(cx - 8, yy - 10), P(cx + 8, yy - 6)], fill=(210, 210, 220))
    elif name == 'cake':
        d.rectangle([P(-28, -4), P(28, 22)], fill=(255, 225, 232), **o)
        d.rectangle([P(-28, -14), P(28, -4)], fill=(255, 150, 185), **o)
        d.rectangle([P(-3, -30), P(3, -14)], fill=CC, **o)
        d.ellipse([P(-5, -40), P(5, -28)], fill=CO)
    elif name == 'scissors':
        d.line([P(-8, 10), P(12, -30)], fill=(190, 195, 205), width=int(6 * s))
        d.line([P(8, 10), P(-12, -30)], fill=(190, 195, 205), width=int(6 * s))
        d.ellipse([P(-22, 8), P(-4, 26)], outline=CR, width=int(5 * s))
        d.ellipse([P(4, 8), P(22, 26)], outline=CR, width=int(5 * s))
    elif name == 'pizza':
        d.polygon([P(0, 32), P(-28, -20), P(28, -20)], fill=(255, 210, 100), **o)
        d.polygon([P(-28, -20), P(28, -20), P(25, -30), P(-25, -30)], fill=(210, 150, 80), **o)
        for (a, b) in ((-8, -8), (8, -6), (0, 10)):
            d.ellipse([P(a - 5, b - 5), P(a + 5, b + 5)], fill=(210, 60, 60))
    elif name == 'shop':
        d.rectangle([P(-20, -6), P(20, 20)], fill=(255, 255, 255), **o)
        for k in range(4):
            d.rectangle([P(-24 + k * 12, -18), P(-12 + k * 12, -6)], fill=CR if k % 2 == 0 else (255, 255, 255), **o)
        d.rectangle([P(-6, 4), P(6, 20)], fill=(170, 110, 60))
    elif name == 'scooter':
        d.rectangle([P(-28, -20), P(-6, 2)], fill=CR, **o)
        d.line([P(-24, 8), P(16, 8)], fill=INK, width=int(5 * s))
        d.line([P(14, 8), P(20, -20)], fill=INK, width=int(4 * s))
        d.line([P(14, -20), P(26, -20)], fill=INK, width=int(4 * s))
        for cx in (-18, 20):
            d.ellipse([P(cx - 8, 6), P(cx + 8, 22)], fill=INK)
    elif name == 'ball':
        d.ellipse([P(-24, -24), P(24, 24)], fill=(240, 130, 40), **o)
        d.line([P(0, -24), P(0, 24)], fill=INK, width=w)
        d.line([P(-24, 0), P(24, 0)], fill=INK, width=w)
        d.arc([P(-38, -24), P(-6, 24)], 300, 60, fill=INK, width=w)
        d.arc([P(6, -24), P(38, 24)], 120, 240, fill=INK, width=w)
    elif name == 'dice':
        d.rounded_rectangle([P(-22, -22), P(22, 22)], int(7 * s), fill=(255, 255, 255), **o)
        for (a, b) in ((-11, -11), (11, -11), (-11, 0), (11, 0), (-11, 11), (11, 11)):
            d.ellipse([P(a - 4, b - 4), P(a + 4, b + 4)], fill=(210, 50, 60))
    elif name == 'icecream':
        d.polygon([P(-15, 0), P(15, 0), P(0, 36)], fill=(225, 175, 105), **o)
        d.ellipse([P(-22, -22), P(4, 4)], fill=(255, 170, 195), **o)
        d.ellipse([P(-4, -22), P(22, 4)], fill=(160, 225, 200), **o)
        d.ellipse([P(-12, -36), P(12, -12)], fill=(255, 240, 200), **o)
    elif name == 'gift':
        d.rectangle([P(-22, -8), P(22, 24)], fill=CP, **o)
        d.rectangle([P(-26, -18), P(26, -6)], fill=CP, **o)
        d.rectangle([P(-5, -18), P(5, 24)], fill=YEL)
        d.ellipse([P(-18, -30), P(0, -18)], outline=INK, width=w, fill=YEL)
        d.ellipse([P(0, -30), P(18, -18)], outline=INK, width=w, fill=YEL)
    elif name == 'wand':
        d.line([P(-24, 26), P(10, -8)], fill=INK, width=int(6 * s))
        star(d, x + 16 * s, y - 14 * s, 16 * s, YEL, outline=INK, w=w)
    elif name == 'chest':
        d.rectangle([P(-26, -6), P(26, 22)], fill=(170, 110, 60), **o)
        d.chord([P(-26, -26), P(26, 14)], 180, 360, fill=(195, 130, 70), **o)
        d.rectangle([P(-4, -24), P(4, 22)], fill=(250, 200, 60))
        d.rectangle([P(-7, -4), P(7, 8)], fill=(250, 200, 60), **o)
    elif name == 'heart':
        c = color or CR
        d.ellipse([P(-18, -14), P(2, 6)], fill=c)
        d.ellipse([P(-2, -14), P(18, 6)], fill=c)
        d.polygon([P(-17, -1), P(17, -1), P(0, 20)], fill=c)
    elif name == 'sticker':
        star(d, x, y, 24 * s, color or YEL, outline=INK, w=w)
    elif name == 'ballot':
        d.rectangle([P(-10, -30), P(10, -4)], fill=(255, 255, 255), **o)
        d.rectangle([P(-26, -6), P(26, 26)], fill=(140, 180, 230), **o)
        d.line([P(-14, -6), P(14, -6)], fill=INK, width=int(4 * s))
    elif name == 'chick':
        d.ellipse([P(-22, -20), P(22, 22)], fill=(255, 220, 90), **o)
        d.polygon([P(20, -2), P(32, 4), P(20, 9)], fill=CO)
        d.ellipse([P(6, -8), P(12, -2)], fill=INK)
        d.chord([P(-16, -2), P(6, 16)], 0, 180, fill=(240, 195, 60))
    elif name == 'sun':
        for k in range(10):
            a = math.radians(k * 36)
            d.line([P(24 * math.cos(a), 24 * math.sin(a)), P(34 * math.cos(a), 34 * math.sin(a))], fill=CO, width=int(4 * s))
        d.ellipse([P(-19, -19), P(19, 19)], fill=CO, **o)
    elif name == 'tree':
        d.rectangle([P(-6, 4), P(6, 32)], fill=(140, 95, 55), **o)
        for (a, b, r) in ((0, -16, 20), (-15, -2, 15), (15, -2, 15)):
            d.ellipse([P(a - r, b - r), P(a + r, b + r)], fill=(90, 170, 90), **o)
    elif name == 'pen':
        d.rectangle([P(-26, -7), P(16, 7)], fill=CY, **o)
        d.polygon([P(16, -7), P(30, 0), P(16, 7)], fill=(240, 210, 170), **o)
        d.rectangle([P(-32, -7), P(-26, 7)], fill=CP, **o)
    elif name == 'clock':
        d.ellipse([P(-18, -18), P(18, 18)], fill=(255, 255, 255), **o)
        d.line([P(0, 0), P(0, -12)], fill=INK, width=w)
        d.line([P(0, 0), P(9, 4)], fill=INK, width=w)


def star(d, x, y, r, c, outline=None, w=2):
    pts = []
    for k in range(10):
        rr = r if k % 2 == 0 else r * 0.45
        a = math.radians(-90 + k * 36)
        pts.append((x + rr * math.cos(a), y + rr * math.sin(a)))
    d.polygon(pts, fill=c, outline=outline, width=w if outline else 0)

# ================================================================ 啾啾（講者）
_JJ = {}


def jj_sprite(state, h):
    k = (state, h)
    if k not in _JJ:
        im = Image.open(os.path.join(OUT, 'jiujiu', state + '.png')).convert('RGBA').crop((40, 30, 600, 570))
        sc = h * 1.15 / im.height
        _JJ[k] = im.resize((int(im.width * sc), int(im.height * sc)), Image.LANCZOS)
    return _JJ[k]


def jiujiu(img, cx, bottom, h, T, state='idle', talk=False):
    if talk:
        st = 'talk' if int(T * 8) % 2 == 0 else ('pblink' if (T % 3.6) < 0.14 else 'point')
    elif state == 'idle':
        st = 'blink' if (T % 3.6) < 0.14 else 'idle'
    else:
        st = state
    sp = jj_sprite(st, h)
    br = math.sin(T * 2.4)
    sy = h / (sp.height / 1.15) * (1 + 0.03 * br + (0.05 * abs(math.sin(T * 8)) if talk else 0)) / 1.15
    sx = h / (sp.height / 1.15) * (1 - 0.025 * br) / 1.15
    w, hh = max(1, int(sp.width * sx)), max(1, int(sp.height * sy))
    im = sp.resize((w, hh), Image.BILINEAR)
    img.paste(im, (int(cx - w / 2), int(bottom - hh)), im)


# ================================================================ BOARDS
# each board: f(img, d, T, B) where B = beat start times


def b_intro(img, d, T, B):
    p = back(prog(T, 0.2, 0.7))
    if p > 0:
        sz = max(8, int(72 * p))
        txt(d, 465, 150, TITLE[0], sz, CY, 'm', stroke=2, sfill=(255, 255, 255))
    Wt(d, T, 0.9, 465, 240, ' '.join(TITLE[1]), 60, CW, 'm')
    Wt(d, T, B[1] + 0.5, 465, 325, TITLE[2], 30, CC, 'm')
    if T >= B[2]:
        pts = [(110, 450), (250, 395), (390, 450), (530, 395), (670, 450), (810, 395)]
        cols = [REG[i][3] for i in range(1, 7)]
        for i in range(5):
            dashed(d, pts[i], pts[i + 1], GRAY, 3, 8, prog(T, B[2] + 0.4 * i + 0.3, 0.4))
        for i, (x, y) in enumerate(pts):
            q = back(prog(T, B[2] + 0.4 * i, 0.4))
            if q > 0:
                r = 26 * q
                d.ellipse([x - r, y - r, x + r, y + r], fill=cols[i], outline=INK, width=3)
                txt(d, x, y - 15, str(i + 1), int(max(8, 26 * q)), (255, 255, 255), 'm')
                txt(d, x, y + 32, REG[i + 1][0], 22, CY, 'm')
                if i == 5:
                    txt(d, x, y - 62, '魔王', 22, CR, 'm')


def b_numline(img, d, T, B):
    Wt(d, T, B[0] + 0.3, 70, 150, '合歡山氣溫：零下 3 度', 30, CW)
    Wt(d, T, B[1] + 0.6, 70, 195, '零下 3 度  →  寫成 −3（負數）', 30, CC)
    if T >= B[0] + 0.5:
        icon(d, 'mountain', 680, 196, 1.45)
        icon(d, 'thermo', 830, 192, 1.3)
    y, cx, u = 300, 465, 70
    if T >= B[1] + 1.5:
        p = ease(prog(T, B[1] + 1.5, 0.8))
        d.line([(cx - 390 * p, y), (cx + 390 * p, y)], fill=CW, width=4)
        if p >= 1:
            d.polygon([(cx + 400, y), (cx + 384, y - 9), (cx + 384, y + 9)], fill=CW)
        for k in range(-5, 6):
            x = cx + k * u
            if abs(k * u) <= 390 * p:
                d.line([(x, y - 10), (x, y + 10)], fill=CW, width=3)
                txt(d, x, y + 16, str(k).replace('-', '−'), 24, CY if k == 0 else CW, 'm')
    if T >= B[2]:
        dot(d, cx - 3 * u, y, 11, CR)
        dot(d, cx + 3 * u, y, 11, CC)
        for sgn, c, lab in ((-1, CR, '|−3| = 3'), (1, CC, '|3| = 3')):
            p = prog(T, B[2] + 0.6, 0.6)
            if p > 0:
                xe = cx + sgn * 3 * u * p
                d.line([(cx, y - 32), (xe, y - 32)], fill=c, width=4)
                d.line([(cx, y - 40), (cx, y - 24)], fill=c, width=3)
                if p >= 1:
                    d.line([(xe, y - 40), (xe, y - 24)], fill=c, width=3)
                    txt(d, cx + sgn * 1.5 * u, y - 72, lab, 26, c, 'm')
        Wt(d, T, B[2] + 2.0, 465, 355, '← 越往左越小　　　　越往右越大 →', 24, GRAY, 'm')
    Wt(d, T, B[3] + 0.3, 90, 405, '(−2)² = (−2)×(−2) = 4', 34, CG)
    Wt(d, T, B[3] + 2.2, 90, 460, '−2²  = −(2×2) = −4', 34, CP)
    if T >= B[3] + 4:
        check(d, 520, 410, 30)
        check(d, 520, 465, 30, CP)


def b_factor(img, d, T, B):
    Wt(d, T, B[0] + 0.3, 70, 150, '72 顆糖，怎麼平分？', 30, CW)
    if T >= B[0] + 0.8:
        for k, c in enumerate((CP, CC, CY, CG)):
            icon(d, 'candy', 410 + k * 62, 164, 1.0, color=c)
    nodes = [('72', 230, 200, None), ('8', 140, 270, 0), ('9', 320, 270, 0), ('2', 85, 340, 1), ('4', 195, 340, 1),
             ('3', 280, 340, 2), ('3', 360, 340, 2), ('2', 150, 410, 4), ('2', 240, 410, 4)]
    primes = {3, 5, 6, 7, 8}
    for i, (s, x, y, par) in enumerate(nodes):
        t0 = B[1] + 0.5 + i * 0.45
        if par is not None:
            px, py = nodes[par][1], nodes[par][2]
            LN(d, T, t0 - 0.3, (px, py + 34), (x, y - 2), GRAY, 3, 0.3)
        if T >= t0:
            if i in primes:
                d.ellipse([x - 24, y - 4, x + 24, y + 42], outline=CY, width=3)
            txt(d, x, y, s, 34, CY if i in primes else CW, 'm')
    Wt(d, T, B[1] + 4.8, 230, 470, '質數：只有 1 和自己兩個因數', 22, GRAY, 'm')
    Wt(d, T, B[2] + 0.3, 470, 200, '72 = 2×2×2×3×3', 32, CW)
    Wt(d, T, B[2] + 2.5, 500, 245, '= 2³ × 3²', 44, CY)
    Wt(d, T, B[3] + 0.3, 470, 310, '48 = 2⁴ × 3', 30, CC)
    Wt(d, T, B[3] + 1.5, 470, 355, '最大公因數：共同質因數取「少」的', 22, CG)
    Wt(d, T, B[3] + 2.8, 470, 385, '(72, 48) = 2³×3 = 24', 30, CG)
    Wt(d, T, B[3] + 4.2, 470, 435, '最小公倍數：每個質因數取「多」的', 22, CO)
    Wt(d, T, B[3] + 5.5, 470, 465, '[72, 48] = 2⁴×3² = 144', 30, CO)


def b_sci(img, d, T, B):
    if T >= B[0]:
        p = ease(prog(T, B[0], 0.6))
        sx, sy = 130, 235
        for k in range(12):
            a = k * 30 + T * 20
            r1, r2 = 62, 62 + 14 * p
            d.line([(sx + r1 * math.cos(math.radians(a)), sy + r1 * math.sin(math.radians(a))),
                    (sx + r2 * math.cos(math.radians(a)), sy + r2 * math.sin(math.radians(a)))], fill=CO, width=4)
        dot(d, sx, sy, 55 * p, CO)
        dot(d, 770, 235, 20 * p, CC)
        d.arc([755, 222, 785, 238], 180, 360, fill=CG, width=3)
        dashed(d, (205, 235), (740, 235), GRAY, 3, 10, p)
        txt(d, 130, 300, '太陽', 22, CO, 'm')
        txt(d, 770, 265, '地球', 22, CC, 'm')
        Wt(d, T, B[0] + 0.8, 470, 185, '150000000 公里', 30, CW, 'm')
    Wt(d, T, B[1] + 0.4, 90, 320, '150000000 = 1.5 × 10⁸', 38, CY)
    Wt(d, T, B[1] + 3.0, 600, 330, 'a × 10ⁿ，1 ≤ a < 10', 24, GRAY)
    Wt(d, T, B[2] + 0.4, 90, 375, '0.00032 = 3.2 × 10⁻⁴', 38, CC)
    Wt(d, T, B[3] + 0.4, 90, 440, 'aᵐ × aⁿ = aᵐ⁺ⁿ　　(aᵐ)ⁿ = aᵐⁿ', 36, CG)


def b_balance(img, d, T, B):
    Wt(d, T, B[0] + 0.3, 70, 150, '3 本筆記本 + 5 元 = 20 元', 30, CW)
    if T >= B[0] + 1.0:
        icon(d, 'notebook', 452, 166, 0.8, color=CO)
        icon(d, 'eraser', 508, 166, 0.85)
    if T < B[1]:
        return
    ph = 0 if T < B[2] + 1.0 else (1 if T < B[2] + 3.4 else 2)
    fx, fy = 280, 330
    d.polygon([(fx, fy), (fx - 40, 470), (fx + 40, 470)], fill=(190, 150, 90))
    d.rectangle([fx - 90, 470, fx + 90, 482], fill=(160, 120, 70))
    d.line([(90, fy), (470, fy)], fill=(220, 180, 110), width=8)
    dot(d, fx, fy, 9, CY)
    for px in (150, 410):
        d.line([(px, fy), (px - 60, 410)], fill=GRAY, width=2)
        d.line([(px, fy), (px + 60, 410)], fill=GRAY, width=2)
        d.chord([px - 75, 380, px + 75, 440], 0, 180, fill=(200, 200, 210))
    nbox = 3 if ph < 2 else 1
    bx0 = 150 - (nbox * 40) / 2 - (20 if ph == 0 else 0)
    for i in range(nbox):
        x = bx0 + i * 40
        icon(d, 'notebook', x + 18, 386, 0.62, label='x', color=CO)
    if ph == 0:
        icon(d, 'coin', 205, 388, 0.8, label='5')
    elif ph == 1 and T < B[2] + 1.6:
        p = prog(T, B[2] + 1.0, 0.6)
        txt(d, 200, 376 - 80 * p, '−5', 26, CR, 'm')
        txt(d, 410, 300 - 60 * p, '−5', 26, CR, 'm')
    val = ['20', '15', '5'][ph]
    icon(d, 'coin', 410, 382, 1.05, label=val)
    Wt(d, T, B[1] + 0.6, 540, 180, '3x + 5 = 20', 36, CY)
    Wt(d, T, B[2] + 0.4, 540, 240, '3x = 20 − 5', 32, CW)
    Wt(d, T, B[2] + 1.8, 540, 285, '3x = 15', 32, CW)
    Wt(d, T, B[2] + 3.4, 540, 335, 'x = 5', 40, CG)
    Wt(d, T, B[3] + 0.5, 540, 405, '移項：+5 → −5', 28, CP)
    Wt(d, T, B[3] + 2.6, 540, 455, '驗算：3×5+5 = 20', 28, CC)
    if T > B[3] + 4.2:
        check(d, 825, 452, 30)


def make_quiz(q_lines, think_i, ans_i, ans_lines, wrong_i=None, wrong_lines=None, top=None, q_y=200):
    def f(img, d, T, B):
        if top:
            top(img, d, T, B)
        for k, (s, sz) in enumerate(q_lines):
            Wt(d, T, B[think_i - 1] + 0.3 + k * 1.2, 465, q_y + k * (sz + 18), s, sz, CY, 'm')
        y_ans = q_y + sum(sz + 18 for _, sz in q_lines) + 30
        if B[think_i] <= T < B[think_i + 1]:
            lt = T - B[think_i]
            cx, cy = 465, y_ans + 70
            d.ellipse([cx - 60, cy - 60, cx + 60, cy + 60], outline=(248, 226, 234), width=10)
            frac = clamp(lt / 5.0)
            d.arc([cx - 60, cy - 60, cx + 60, cy + 60], -90, -90 + 360 * (1 - frac), fill=CP, width=10)
            n = max(1, 5 - int(lt))
            pulse = 1 + 0.25 * (1 - (lt % 1))
            txt(d, cx, cy - 34 * pulse, str(n), int(56 * pulse), CW, 'm')
        y = y_ans
        if wrong_i is not None and T >= B[wrong_i]:
            for k, s in enumerate(wrong_lines):
                Wt(d, T, B[wrong_i] + 0.2 + k, 465, y + k * 50, s, 36, CR, 'm')
            if T >= B[wrong_i] + 0.8:
                w0 = text_w(wrong_lines[0], 36)
                cross(d, 465 + w0 / 2 + 20, y + 4, 34)
                if T >= B[ans_i]:
                    d.line([(465 - w0 / 2, y + 22), (465 + w0 / 2, y + 22)], fill=CR, width=4)
            y += 60 * len(wrong_lines)
        if T >= B[ans_i]:
            for k, s in enumerate(ans_lines):
                Wt(d, T, B[ans_i] + 0.2 + k * 1.3, 465, y + k * 52, s, 36, CG, 'm')
            if T >= B[ans_i] + 0.8:
                w0 = text_w(ans_lines[0], 36)
                check(d, 465 + w0 / 2 + 22, y, 36)
    return f


def b_hen(img, d, T, B):
    Wt(d, T, B[0] + 0.3, 70, 150, '頭：10 個　腳：28 隻', 32, CY)
    Wt(d, T, B[1] + 0.4, 70, 205, '設 雞 x 隻、兔 y 隻', 30, CW)
    Wt(d, T, B[2] + 0.4, 70, 255, '① x + y = 10', 32, CC)
    Wt(d, T, B[2] + 1.8, 70, 300, '② 2x + 4y = 28', 32, CC)
    Wt(d, T, B[2] + 3.6, 70, 350, '①×2：2x + 2y = 20', 28, CW)
    Wt(d, T, B[3] + 0.4, 70, 405, '② − ①×2：2y = 8 → y = 4', 28, CY)
    Wt(d, T, B[3] + 2.8, 70, 455, 'x = 10 − 4 = 6', 32, CY)
    reveal = T >= B[3] + 4.2
    if T >= B[0] + 0.8:
        for i in range(10):
            q = back(prog(T, B[0] + 0.8 + i * 0.12, 0.3))
            if q <= 0:
                continue
            x = 560 + (i % 5) * 64
            y = 230 + (i // 5) * 100
            if not reveal:
                dot(d, x, y, 22 * q, (244, 222, 230))
                txt(d, x, y - 16, '?', 26, CW, 'm')
                continue
            rabbit = i >= 6
            if rabbit:
                for lx in (-14, -5, 5, 14):
                    d.line([(x + lx, y + 18), (x + lx, y + 38)], fill=INK, width=3)
                d.ellipse([x - 14, y - 52, x - 4, y - 14], fill=(255, 255, 255), outline=INK, width=3)
                d.ellipse([x + 4, y - 52, x + 14, y - 14], fill=(255, 255, 255), outline=INK, width=3)
                d.ellipse([x - 22, y - 22, x + 22, y + 22], fill=(255, 255, 255), outline=INK, width=3)
                dot(d, x - 7, y - 4, 3, (40, 40, 40))
                dot(d, x + 7, y - 4, 3, (40, 40, 40))
                dot(d, x, y + 6, 3, CP)
            else:
                d.polygon([(x - 6, y - 26), (x, y - 36), (x + 6, y - 26)], fill=CR)
                d.ellipse([x - 22, y - 22, x + 22, y + 22], fill=(255, 220, 90), outline=INK, width=3)
                d.polygon([(x + 18, y - 2), (x + 30, y + 4), (x + 18, y + 8)], fill=CO)
                dot(d, x + 6, y - 6, 3, (40, 40, 40))
                for lx in (-7, 7):
                    d.line([(x + lx, y + 18), (x + lx, y + 38)], fill=CO, width=4)
    if reveal:
        Wt(d, T, B[3] + 4.4, 560, 440, '雞 6 隻 × 2 腳 = 12', 22, CY)
        Wt(d, T, B[3] + 5.4, 560, 470, '兔 4 隻 × 4 腳 = 16', 22, CW)


def b_coord(img, d, T, B):
    Wt(d, T, B[0] + 0.3, 70, 150, '寶藏在 (3, −2)', 30, CY)
    ox, oy, u = 470, 330, 32
    if T >= B[1]:
        p = ease(prog(T, B[1], 0.8))
        for k in range(-7, 8):
            d.line([(ox + k * u, oy - 5 * u), (ox + k * u, oy + 5 * u)], fill=(244, 230, 236), width=1)
        for k in range(-5, 6):
            d.line([(ox - 7 * u, oy + k * u), (ox + 7 * u, oy + k * u)], fill=(244, 230, 236), width=1)
        d.line([(ox - 7 * u * p, oy), (ox + 7.3 * u * p, oy)], fill=CW, width=3)
        d.line([(ox, oy + 5 * u * p), (ox, oy - 5.3 * u * p)], fill=CW, width=3)
        if p >= 1:
            d.polygon([(ox + 7.6 * u, oy), (ox + 7.1 * u, oy - 7), (ox + 7.1 * u, oy + 7)], fill=CW)
            d.polygon([(ox, oy - 5.6 * u), (ox - 7, oy - 5.1 * u), (ox + 7, oy - 5.1 * u)], fill=CW)
            txt(d, ox + 7.5 * u, oy + 6, 'x', 24, CW)
            txt(d, ox + 10, oy - 5.9 * u, 'y', 24, CW)
            txt(d, ox - 22, oy + 2, 'O', 22, CW)
        if T >= B[1] + 1.4:
            Wt(d, T, B[1] + 1.4, 700, 300, '左右', 22, CC)
            Wt(d, T, B[1] + 2.2, 482, 158, '上下', 22, CP)
    if T >= B[2] + 0.4:
        p1 = prog(T, B[2] + 0.6, 1.2)
        p2 = prog(T, B[2] + 1.9, 0.9)
        x = ox + 3 * u * p1
        y = oy + 2 * u * p2
        d.line([(ox, oy), (x, oy)], fill=CC, width=5)
        if p2 > 0:
            d.line([(ox + 3 * u, oy), (x, y)], fill=CP, width=5)
        dot(d, x, y, 9, CY)
        if p2 >= 1:
            cross(d, ox + 3 * u - 14, oy + 2 * u - 14, 28, CR, 6)
            Wt(d, T, B[2] + 2.9, ox + 3 * u + 24, oy + 2 * u - 8, '寶藏 (3, −2)', 24, CY)
            if T >= B[2] + 2.9:
                icon(d, 'chest', ox + 3 * u + 4, oy + 2 * u + 50, 1.0)
    if T >= B[3]:
        labs = [((3.6, -3.6), '一 (+,+)'), ((-3.6, -3.6), '二 (−,+)'), ((-3.6, 3.6), '三 (−,−)'), ((3.6, 3.6), '四 (+,−)')]
        for i, ((a, b), s) in enumerate(labs):
            Wt(d, T, B[3] + 0.5 + i * 1.1, ox + a * u, oy + b * u - 14, s, 24, CG if i != 3 else CY, 'm', bg=True)


def b_ratio(img, d, T, B):
    if T >= B[0] + 0.3:
        for k in range(2):
            icon(d, 'cup', 92 + k * 44, 166, 0.85)
        txt(d, 178, 146, ':', 34, CW, 'm')
        for k in range(3):
            icon(d, 'egg', 212 + k * 36, 166, 0.95)
        Wt(d, T, B[0] + 0.5, 320, 152, '2 杯 : 3 顆', 24, CW)
    if T >= B[0] + 1.8:
        for k in range(6):
            icon(d, 'cup', 86 + k * 30, 214, 0.6)
        txt(d, 262, 196, ':', 34, CW, 'm')
        icon(d, 'egg', 292, 213, 0.95, label='?')
        Wt(d, T, B[0] + 2.0, 320, 200, '6 杯 : ? 顆', 24, CW)
    Wt(d, T, B[1] + 0.4, 70, 250, '2 : 3 = 6 : x', 38, CY)
    Wt(d, T, B[1] + 2.2, 70, 305, '外項乘積 = 內項乘積', 24, GRAY)
    Wt(d, T, B[1] + 3.4, 70, 345, '2 × x = 3 × 6', 32, CC)
    Wt(d, T, B[1] + 4.8, 70, 400, 'x = 9 顆蛋', 38, CG)
    if T >= B[2]:
        ox, oy = 540, 305
        d.line([(ox, oy), (850, oy)], fill=CW, width=3)
        d.line([(ox, oy), (ox, 160)], fill=CW, width=3)
        LN(d, T, B[2] + 0.4, (ox, oy), (790, 165), CY, 5, 1.0)
        Wt(d, T, B[2] + 1.5, 660, 255, 'y = kx　正比', 26, CY)
    if T >= B[3]:
        ox, oy = 540, 500
        d.line([(ox, oy), (850, oy)], fill=CW, width=3)
        d.line([(ox, oy), (ox, 335)], fill=CW, width=3)
        p = prog(T, B[3] + 0.4, 1.2)
        pts = []
        for i in range(60):
            xv = 0.67 + (6 - 0.67) * i / 59
            if i / 59 > p:
                break
            pts.append((ox + 50 * xv, oy - 50 * (2 / xv)))
        if len(pts) > 1:
            d.line(pts, fill=CP, width=5, joint='curve')
        Wt(d, T, B[3] + 1.6, 680, 385, 'xy = k　反比', 26, CP)
        if T >= B[3] + 2.0:
            icon(d, 'car', 615, 356, 0.9)
            icon(d, 'clock', 845, 350, 0.85)


def quiz_ineq_top(img, d, T, B):
    Wt(d, T, B[0] + 0.4, 465, 140, '不等式兩邊 × 或 ÷ 負數 → 不等號要變向！', 28, CO, 'm')
    Wt(d, T, B[0] + 3.0, 465, 185, '例：2 > 1　→　−2 < −1', 28, CW, 'm')


def b_square(img, d, T, B):
    x0, y0, a, b = 80, 165, 180, 100
    Wt(d, T, B[0] + 0.3, 420, 165, '(a+b)² = a² + b²  ?', 32, CW)
    if T >= B[1]:
        p = ease(prog(T, B[1] + 0.3, 0.8))
        s = (a + b) * p
        d.rectangle([x0, y0, x0 + s, y0 + s], outline=CW, width=4)
        if p >= 1:
            txt(d, x0 + (a + b) / 2, y0 - 34, 'a + b', 24, CW, 'm')
        if T >= B[1] + 1.2:
            cross(d, 790, 165, 34)
    if T >= B[2]:
        regions = [((x0, y0, x0 + a, y0 + a), (195, 222, 248), 'a²'), ((x0 + a, y0, x0 + a + b, y0 + a), (255, 222, 186), 'ab'),
                   ((x0, y0 + a, x0 + a, y0 + a + b), (255, 222, 186), 'ab'), ((x0 + a, y0 + a, x0 + a + b, y0 + a + b), (252, 204, 228), 'b²')]
        for i, (box, c, lab) in enumerate(regions):
            if T >= B[2] + 0.5 + i * 0.7:
                d.rectangle(box, fill=c, outline=CW, width=3)
                txt(d, (box[0] + box[2]) / 2, (box[1] + box[3]) / 2 - 16, lab, 30, CW, 'm')
        txt(d, x0 + a / 2, y0 - 34, 'a', 24, CC, 'm') if T >= B[2] + 0.3 else None
        if T >= B[2] + 0.3:
            d.rectangle([x0, y0 - 40, x0 + a + b, y0 - 6], fill=BOARD)
            txt(d, x0 + a / 2, y0 - 34, 'a', 24, CC, 'm')
            txt(d, x0 + a + b / 2, y0 - 34, 'b', 24, CP, 'm')
            txt(d, x0 - 24, y0 + a / 2 - 12, 'a', 24, CC, 'm')
            txt(d, x0 - 24, y0 + a + b / 2 - 12, 'b', 24, CP, 'm')
        Wt(d, T, B[2] + 3.6, 420, 225, '(a+b)² = a² + 2ab + b²', 32, CY)
    Wt(d, T, B[3] + 0.3, 420, 290, '(a−b)² = a² − 2ab + b²', 28, CC)
    Wt(d, T, B[3] + 2.0, 420, 335, '(a+b)(a−b) = a² − b²', 28, CC)
    Wt(d, T, B[3] + 3.8, 420, 400, '速算：99² = (100−1)²', 28, CW)
    Wt(d, T, B[3] + 5.4, 420, 445, '= 10000 − 200 + 1 = 9801', 28, CG)


def b_pyth(img, d, T, B):
    A, Bp, C = (220, 380), (332, 380), (220, 296)
    n = (84, -112)
    if T >= B[0] + 0.5:
        icon(d, 'ladder', 112, 450, 1.5)
    if T >= B[0]:
        p = ease(prog(T, B[0] + 0.3, 0.8))
        d.line([A, (A[0] + 112 * p, A[1])], fill=CW, width=4)
        d.line([A, (A[0], A[1] - 84 * p)], fill=CW, width=4)
        if p >= 1:
            d.line([C, Bp], fill=CY, width=4)
            d.rectangle([A[0], A[1] - 14, A[0] + 14, A[1]], outline=CW, width=2)
            if T < B[1]:
                txt(d, 200, 325, '3', 24, CW, 'r')
                txt(d, 276, 388, '4', 24, CW, 'm')
                txt(d, 290, 300, '?', 28, CY, 'm')
    if T >= B[1]:
        sq = [
            ([(A[0], A[1]), (A[0] - 84, A[1]), (A[0] - 84, A[1] - 84), (A[0], A[1] - 84)], (195, 222, 248), '9', 3),
            ([(A[0], A[1]), (Bp[0], Bp[1]), (Bp[0], Bp[1] + 112), (A[0], A[1] + 112)], (255, 222, 186), '16', 4),
            ([C, Bp, (Bp[0] + n[0], Bp[1] + n[1]), (C[0] + n[0], C[1] + n[1])], (255, 238, 168), '25', 5),
        ]
        for i, (poly, c, lab, k) in enumerate(sq):
            if T < B[1] + 0.6 + i * 0.8:
                continue
            d.polygon(poly, fill=c, outline=CW)
            p0, p1, p3 = poly[0], poly[1], poly[3]
            for j in range(1, k):
                f = j / k
                d.line([(p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f),
                        (p3[0] + (p1[0] - p0[0]) * f, p3[1] + (p1[1] - p0[1]) * f)], fill=mix(c, CW, 0.35), width=1)
                d.line([(p0[0] + (p3[0] - p0[0]) * f, p0[1] + (p3[1] - p0[1]) * f),
                        (p1[0] + (p3[0] - p0[0]) * f, p1[1] + (p3[1] - p0[1]) * f)], fill=mix(c, CW, 0.35), width=1)
            cxp = sum(q[0] for q in poly) / 4
            cyp = sum(q[1] for q in poly) / 4
            txt(d, cxp, cyp - 16, lab, 30, CW, 'm', stroke=2, sfill=(255, 255, 255))
        d.line([C, Bp], fill=CY, width=4)
        Wt(d, T, B[1] + 3.0, 500, 180, 'a² + b² = c²', 40, CY)
    Wt(d, T, B[2] + 0.4, 480, 250, '3² + 4² = 9 + 16 = 25', 30, CW)
    Wt(d, T, B[2] + 2.8, 480, 300, 'c = √25 = 5', 36, CG)
    Wt(d, T, B[3] + 0.3, 480, 370, '常見組合：', 26, CC)
    Wt(d, T, B[3] + 1.2, 480, 410, '3-4-5　　6-8-10', 30, CW)
    Wt(d, T, B[3] + 2.6, 480, 455, '5-12-13　8-15-17', 30, CW)


def b_factor2(img, d, T, B):
    Wt(d, T, B[0] + 0.3, 70, 150, '乘法公式：(x+2)(x+3) → x² + 5x + 6', 28, CW)
    Wt(d, T, B[1] + 0.3, 70, 200, '因式分解：x² + 5x + 6 → (x+2)(x+3)', 28, CY)
    if T >= B[2]:
        x1, x2, y1, y2 = 160, 300, 270, 340
        txt(d, x1, y1, 'x', 36, CW, 'm')
        txt(d, x1, y2, 'x', 36, CW, 'm')
        Wt(d, T, B[2] + 0.6, x2, y1, '+2', 36, CC, 'm')
        Wt(d, T, B[2] + 1.0, x2, y2, '+3', 36, CC, 'm')
        LN(d, T, B[2] + 1.4, (185, 290), (270, 360), CP, 4, 0.5)
        LN(d, T, B[2] + 1.4, (185, 360), (270, 290), CP, 4, 0.5)
        Wt(d, T, B[2] + 2.2, 400, 270, '2 × 3 = 6', 32, CG)
        Wt(d, T, B[2] + 3.4, 400, 330, '2 + 3 = 5', 32, CG)
        icon(d, 'gift', 780, 300, 1.6)
        if T >= B[2] + 3.0:
            check(d, 570, 268, 30)
        if T >= B[2] + 4.2:
            check(d, 570, 328, 30)
    Wt(d, T, B[3] + 0.3, 70, 405, '(x+2)(x+3) = 0 → x = −2 或 x = −3', 30, CY)
    Wt(d, T, B[3] + 3.2, 70, 460, '拆不開 → 公式解 x = (−b ± √(b²−4ac)) ÷ 2a', 26, CC)


def b_gauss(img, d, T, B):
    items = ['1', '2', '3', '…', '98', '99', '100']
    xs = [120 + i * 105 for i in range(7)]
    Wt(d, T, B[0] + 0.3, 465, 150, '1 + 2 + 3 + … + 100 = ?', 32, CW, 'm')
    if T >= B[0] + 1.5:
        for x, s in zip(xs, items):
            txt(d, x, 205, s, 32, CW, 'm')
    pairs = [(0, 6, 125, CY), (1, 5, 82, CC), (2, 4, 40, CP)]
    for k, (i, j, h, c) in enumerate(pairs):
        t0 = B[1] + 1.5 + k * 1.3
        if T >= t0:
            p = prog(T, t0, 0.6)
            d.arc([xs[i], 245 - h, xs[j], 245 + h], 180 - 180 * p, 180, fill=c, width=4)
            d.arc([xs[i], 245 - h, xs[j], 245 + h], 0, 180 * p * 0 + (180 if p >= 1 else 0), fill=c, width=4) if p >= 1 else None
            if p >= 1:
                txt(d, 435, 245 + h + 6, '101', 22, c, 'm')
    if T >= B[0] + 1.5:
        icon(d, 'cans', 830, 320, 1.6)
    Wt(d, T, B[2] + 0.4, 90, 400, '101 × 50 = 5050', 40, CY)
    Wt(d, T, B[2] + 2.8, 90, 460, 'Sₙ = n(首項 + 末項) ÷ 2', 28, CC)
    Wt(d, T, B[3] + 0.4, 540, 400, '1, 4, 7, 10, …（+3）', 28, CW)
    Wt(d, T, B[3] + 2.8, 540, 460, 'aₙ = a₁ + (n−1)d', 30, CG)


def b_taxi(img, d, T, B):
    ox, oy = 110, 480
    Wt(d, T, B[0] + 0.3, 560, 170, '起跳 85 元', 30, CW)
    Wt(d, T, B[0] + 1.4, 560, 215, '每公里 +25 元', 30, CW)
    if T >= B[0] + 1.0:
        d.line([(ox, oy), (520, oy)], fill=CW, width=3)
        d.line([(ox, oy), (ox, 150)], fill=CW, width=3)
        txt(d, 520, oy + 6, 'x 公里', 20, CW, 'r')
        txt(d, ox + 10, 148, 'y 元', 20, CW)
        for k in range(0, 9, 2):
            txt(d, ox + 45 * k, oy + 6, str(k), 18, GRAY, 'm')
    Wt(d, T, B[1] + 0.4, 560, 285, 'y = 25x + 85', 36, CY)
    Wt(d, T, B[1] + 2.6, 560, 335, 'y = ax + b', 36, CC)
    if T >= B[2]:
        p = ease(prog(T, B[2] + 0.3, 1.5))
        x_end = 8 * p
        d.line([(ox, oy - 85), (ox + 45 * x_end, oy - 85 - 25 * x_end)], fill=CY, width=5)
        for k in range(0, 9):
            if k <= x_end:
                dot(d, ox + 45 * k, oy - 85 - 25 * k, 6, CO)
        dot(d, ox, oy - 85, 9, CP)
        icon(d, 'taxi', ox + 45 * x_end, oy - 85 - 25 * x_end - 30, 0.9)
        Wt(d, T, B[2] + 2.0, ox + 14, oy - 70, 'b = 85 截距', 22, CP)
        Wt(d, T, B[2] + 3.2, 250, 260, 'a = 25 斜率', 22, CO)
    Wt(d, T, B[3] + 0.3, 560, 400, 'a > 0　↗ 上升', 26, CG)
    Wt(d, T, B[3] + 1.6, 560, 440, 'a < 0　↘ 下降', 26, CP)
    Wt(d, T, B[3] + 2.9, 560, 480, 'a = 0　→ 水平線', 26, CW)


def b_triangle(img, d, T, B):
    P1, P2, P3 = (120, 420), (420, 420), (250, 200)
    angs = []
    for v, u, w_ in ((P1, P2, P3), (P2, P3, P1), (P3, P1, P2)):
        a1, a2 = ang(v, u), ang(v, w_)
        diff = (a2 - a1) % 360
        if diff > 180:
            a1, diff = a2, 360 - diff
        angs.append((v, a1, diff))
    cols = [CP, CC, CY]
    if T >= B[0]:
        for i, (v, a1, df) in enumerate(angs):
            wedge(d, v, a1, a1 + df, 42, cols[i])
        d.polygon([P1, P2, P3], outline=CW, width=4)
        for i, (v, a1, df) in enumerate(angs):
            m = math.radians(a1 + df / 2)
            txt(d, v[0] + 62 * math.cos(m), v[1] + 62 * math.sin(m) - 12, str(i + 1), 22, cols[i], 'm')
    if T >= B[1]:
        M = (690, 470)
        Wt(d, T, B[1] + 0.3, 690, 150, '把三個角拼起來', 26, CW, 'm')
        icon(d, 'scissors', 505, 245, 1.3)
        d.line([(520, M[1]), (860, M[1])], fill=CW, width=3)
        start = 180
        for i, (v, a1, df) in enumerate(angs):
            if T >= B[1] + 1.2 + i * 0.9:
                wedge(d, M, start, start + df, 110, cols[i])
            start += df
        Wt(d, T, B[1] + 4.0, 690, 480, '∠1 + ∠2 + ∠3 = 180°', 26, CY, 'm')
    if T >= B[2]:
        dashed(d, P2, (500, 420), CO, 3, 8, prog(T, B[2] + 0.3, 0.5))
        if T >= B[2] + 0.8:
            wedge(d, P2, ang(P2, P3), 360, 28, CO, outline=True)
            Wt(d, T, B[2] + 1.0, 445, 365, '外角', 22, CO)
        Wt(d, T, B[2] + 1.6, 70, 140, '外角 = ∠1 + ∠3（不相鄰兩內角）', 24, CO)
    if T >= B[3]:
        Wt(d, T, B[3] + 0.4, 690, 200, 'SSS　SAS　ASA', 30, CG, 'm', bg=True)
        Wt(d, T, B[3] + 1.8, 690, 245, 'AAS　RHS', 30, CG, 'm', bg=True)
        Wt(d, T, B[3] + 3.6, 690, 295, 'SSA ✗ 不能用！', 30, CR, 'm', bg=True)


def b_polygon(img, d, T, B):
    cx, cy, r = 240, 280, 120
    pts = [(cx + r * math.cos(math.radians(-90 + 72 * k)), cy + r * math.sin(math.radians(-90 + 72 * k))) for k in range(5)]
    if T >= B[0]:
        d.polygon(pts, outline=CW, width=4)
    if T >= B[1]:
        tri = [(pts[0], pts[1], pts[2]), (pts[0], pts[2], pts[3]), (pts[0], pts[3], pts[4])]
        cols = [(195, 222, 248), (255, 222, 186), (252, 204, 228)]
        for i, tr in enumerate(tri):
            if T >= B[1] + 0.6 + i * 0.7:
                d.polygon(tr, fill=cols[i], outline=CW)
        d.polygon(pts, outline=CW, width=4)
        Wt(d, T, B[1] + 2.8, 90, 420, '(n − 2) × 180°', 36, CY)
        Wt(d, T, B[1] + 4.4, 90, 470, '五邊形：3 × 180° = 540°', 26, CW)
    if T >= B[2]:
        p = ease(prog(T, B[2] + 0.2, 0.7))
        for y in (220, 330):
            d.line([(480, y), (480 + 380 * p, y)], fill=CW, width=4)
        LN(d, T, B[2] + 0.8, (560, 395), (780, 175), CC, 4, 0.6)
        if T >= B[2] + 1.5:
            I1, I2 = (735, 220), (625, 330)
            wedge(d, I1, 315, 360, 30, CY)
            wedge(d, I2, 315, 360, 30, CY)
            Wt(d, T, B[2] + 1.6, 480, 400, '同位角相等', 24, CY)
        if T >= B[2] + 3.2:
            wedge(d, (735, 220), 135, 180, 30, CY)
            Wt(d, T, B[2] + 3.3, 480, 435, '內錯角相等', 24, CY)
        if T >= B[2] + 5.0:
            wedge(d, (735, 220), 0, 135, 22, CO, outline=True)
            Wt(d, T, B[2] + 5.1, 480, 470, '同側內角互補（和 = 180°）', 24, CO)


def b_shadow(img, d, T, B):
    gy = 460
    d.line([(60, gy), (870, gy)], fill=(214, 180, 160), width=4)
    sx, sy = 850, 215
    for k in range(10):
        a = math.radians(k * 36 + T * 25)
        d.line([(sx + 30 * math.cos(a), sy + 30 * math.sin(a)), (sx + 42 * math.cos(a), sy + 42 * math.sin(a))], fill=CO, width=3)
    dot(d, sx, sy, 26, CO)
    px, ph, tx, th = 220, 67, 760, 270
    d.line([(px, gy), (px, gy - ph + 14)], fill=CC, width=5)
    dot(d, px, gy - ph + 6, 10, CC)
    d.rectangle([tx - 8, gy - th + 60, tx + 8, gy], fill=(140, 95, 55))
    for (ox_, oy_, rr) in ((0, -th + 50, 48), (-34, -th + 80, 36), (34, -th + 80, 36)):
        dot(d, tx + ox_, gy + oy_, rr, (70, 150, 70))
    if T >= B[1]:
        p = ease(prog(T, B[1] + 0.3, 1.0))
        d.line([(px, gy), (px - 90 * p, gy)], fill=(214, 196, 204), width=8)
        d.line([(tx, gy), (tx - 360 * p, gy)], fill=(214, 196, 204), width=8)
        if p >= 1:
            dashed(d, (px, gy - ph), (px - 90, gy), CY, 3, 8)
            dashed(d, (tx, gy - th), (tx - 360, gy), CY, 3, 8)
            txt(d, px - 45, gy + 10, '2 m', 22, CW, 'm')
            txt(d, tx - 180, gy + 10, '8 m', 22, CW, 'm')
            txt(d, px + 12, gy - 50, '1.5 m', 22, CC)
            txt(d, tx + 54, gy - 150, 'h = ?', 24, CY)
    Wt(d, T, B[2] + 0.6, 70, 150, '1.5 : 2 = h : 8', 34, CY)
    Wt(d, T, B[2] + 3.0, 70, 200, '2h = 12 → h = 6 m', 34, CG)
    Wt(d, T, B[3] + 0.4, 360, 270, '相似判別：AA、SAS、SSS', 28, CC, bg=True)
    Wt(d, T, B[3] + 2.6, 360, 320, '邊長比 a:b → 面積比 a²:b²', 28, CP, bg=True)


def b_circle(img, d, T, B):
    O, r = (280, 330), 150

    def pt(a):
        return (O[0] + r * math.cos(math.radians(a)), O[1] + r * math.sin(math.radians(a)))
    Aq, Bq, Cq = pt(270), pt(30), pt(150)
    if T >= B[0]:
        p = ease(prog(T, B[0] + 0.3, 1.0))
        d.arc([O[0] - r, O[1] - r, O[0] + r, O[1] + r], -90, -90 + 360 * p, fill=CW, width=4)
        dot(d, *O, 6, CW)
        txt(d, O[0] - 22, O[1] - 30, 'O', 22, CW)
    if T >= B[1]:
        if T >= B[1] + 0.5:
            wedge(d, O, 30, 150, 36, (195, 222, 248))
            d.line([O, Bq], fill=CC, width=4)
            d.line([O, Cq], fill=CC, width=4)
            txt(d, O[0], O[1] + 40, '120°', 22, CC, 'm')
        if T >= B[1] + 2.0:
            wedge(d, Aq, 60, 120, 44, (252, 204, 228))
            d.line([Aq, Bq], fill=CP, width=4)
            d.line([Aq, Cq], fill=CP, width=4)
            txt(d, Aq[0], Aq[1] + 48, '60°', 22, CP, 'm')
        for q in (Aq, Bq, Cq):
            dot(d, *q, 7, CY)
        Wt(d, T, B[1] + 3.0, 490, 180, '圓周角 = 圓心角 ÷ 2', 30, CY)
        Wt(d, T, B[1] + 4.6, 490, 225, '60° = 120° ÷ 2', 28, CW)
    if T >= B[2]:
        Tq = pt(0)
        LN(d, T, B[2] + 0.5, (Tq[0], 210), (Tq[0], 450), CG, 4, 0.6)
        if T >= B[2] + 1.1:
            d.line([O, Tq], fill=CG, width=3)
            d.rectangle([Tq[0] - 16, Tq[1] - 16, Tq[0], Tq[1]], outline=CG, width=2)
        Wt(d, T, B[2] + 0.4, 490, 300, '直徑所對圓周角 = 90°', 28, CC)
        Wt(d, T, B[2] + 2.2, 490, 345, '切線 ⊥ 半徑', 28, CG)
    Wt(d, T, B[3] + 0.4, 490, 415, '圓外一點的兩條切線段', 28, CP)
    Wt(d, T, B[3] + 1.8, 490, 455, '長度相等！', 28, CP)


def tri_centers(x0):
    A, Bq, C = (x0 + 20, 430), (x0 + 250, 430), (x0 + 90, 250)
    ax, ay = A
    bx, by = Bq
    cx, cy = C
    dd = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
    ux = ((ax ** 2 + ay ** 2) * (by - cy) + (bx ** 2 + by ** 2) * (cy - ay) + (cx ** 2 + cy ** 2) * (ay - by)) / dd
    uy = ((ax ** 2 + ay ** 2) * (cx - bx) + (bx ** 2 + by ** 2) * (ax - cx) + (cx ** 2 + cy ** 2) * (bx - ax)) / dd
    a, b, c = math.dist(Bq, C), math.dist(A, C), math.dist(A, Bq)
    ix = (a * ax + b * bx + c * cx) / (a + b + c)
    iy = (a * ay + b * by + c * cy) / (a + b + c)
    s = (a + b + c) / 2
    area = abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2
    return A, Bq, C, (ux, uy), math.dist((ux, uy), A), (ix, iy), area / s, ((ax + bx + cx) / 3, (ay + by + cy) / 3)


def b_centers(img, d, T, B):
    names = [('外心', '到三「頂點」等距', CC), ('內心', '到三「邊」等距', CP), ('重心', '中線分成 2 : 1', CG)]
    for i in range(3):
        x0 = 55 + i * 280
        A, Bq, C, O, R, I, r, G = tri_centers(x0)
        if T >= B[0] + 0.5:
            d.polygon([A, Bq, C], outline=CW, width=3)
        active = T >= B[i + 1]
        nm, sub, c = names[i]
        if not active:
            if T >= B[0] + 0.5:
                txt(d, x0 + 135, 150, '？', 30, GRAY, 'm')
            continue
        t0 = B[i + 1]
        txt(d, x0 + 135, 145, nm, 32, c, 'm')
        Wt(d, T, t0 + 0.3, x0 + 135, 188, sub, 22, CW, 'm')
        segs = []
        if i == 0:
            for (p, q) in ((A, Bq), (Bq, C), (C, A)):
                m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
                segs.append((m, O))
        elif i == 1:
            segs = [(A, I), (Bq, I), (C, I)]
        else:
            segs = [(A, ((Bq[0] + C[0]) / 2, (Bq[1] + C[1]) / 2)), (Bq, ((A[0] + C[0]) / 2, (A[1] + C[1]) / 2)), (C, ((A[0] + Bq[0]) / 2, (A[1] + Bq[1]) / 2))]
        for k, (p, q) in enumerate(segs):
            if T >= t0 + 0.8 + k * 0.5:
                dashed(d, p, q, c, 2, 6, prog(T, t0 + 0.8 + k * 0.5, 0.5))
        if T >= t0 + 2.6:
            center = [O, I, G][i]
            if i == 0:
                dd = prog(T, t0 + 2.8, 1.0)
                d.arc([O[0] - R, O[1] - R, O[0] + R, O[1] + R], 0, 360 * dd, fill=c, width=2)
            elif i == 1:
                dd = prog(T, t0 + 2.8, 1.0)
                d.arc([I[0] - r, I[1] - r, I[0] + r, I[1] + r], 0, 360 * dd, fill=c, width=2)
            dot(d, *center, 8, c)
            if i == 0:
                icon(d, 'scooter', O[0], O[1] - 30, 0.7)
        if i == 0 and T >= t0 + 0.5:
            for v in (A, Bq, C):
                icon(d, 'shop', v[0], v[1] - 24, 0.7)


def b_parabola(img, d, T, B):
    gy = 470
    vx, vy, cc = 450, 190, 210 / 320 ** 2

    def f(x):
        return vy + cc * (x - vx) ** 2
    d.line([(60, gy), (870, gy)], fill=(214, 180, 160), width=4)
    d.line([(108, gy), (100, 420)], fill=CC, width=5)
    d.line([(122, gy), (110, 420)], fill=CC, width=5)
    d.line([(105, 420), (110, 370)], fill=CC, width=6)
    d.line([(108, 385), (130, 400)], fill=CC, width=4)
    dot(d, 110, 355, 15, (255, 215, 176))
    d.line([(765, 270), (765, 370)], fill=CW, width=5)
    d.line([(765, gy), (765, 370)], fill=GRAY, width=4)
    d.ellipse([695, 333, 745, 345], outline=CR, width=4)
    if T >= B[0]:
        p = prog(T, B[0] + 0.5, 2.2)
        xe = 130 + (720 - 130) * p
        xs = np.arange(130, xe, 18)
        for x in xs:
            dot(d, x, f(x), 3, GRAY)
        if T >= B[1]:
            pts = [(x, f(x)) for x in np.arange(130, 721, 6)]
            d.line(pts, fill=CY, width=5, joint='curve')
            Wt(d, T, B[1] + 0.6, 450, 140, '拋物線', 26, CY, 'm')
        bx = xe
        dot(d, bx, f(bx) - 2, 14, CO)
        d.arc([bx - 14, f(bx) - 16, bx + 14, f(bx) + 12], 60, 300, fill=(150, 70, 20), width=2)
    if T >= B[2]:
        dot(d, vx, vy, 10, CP)
        Wt(d, T, B[2] + 0.4, 470, 196, '頂點 (h, k)', 24, CP)
        Wt(d, T, B[2] + 1.4, 70, 150, 'y = a(x − h)² + k', 32, CC)
    Wt(d, T, B[3] + 0.4, 70, 482, 'a > 0：開口向上 ∪ 有最小值', 22, CG)
    Wt(d, T, B[3] + 2.6, 480, 482, 'a < 0：開口向下 ∩ 有最大值', 22, CO)


def b_prob(img, d, T, B):
    if T >= B[0]:
        q = back(prog(T, B[0] + 0.2, 0.5))
        s = 120 * q
        x0, y0 = 150 - s / 2, 230 - s / 2
        d.rounded_rectangle([x0, y0, x0 + s, y0 + s], int(18 * q) + 1, fill=CW)
        if q >= 0.99:
            for (a, b) in ((0.27, 0.25), (0.27, 0.5), (0.27, 0.75), (0.73, 0.25), (0.73, 0.5), (0.73, 0.75)):
                dot(d, x0 + s * a, y0 + s * b, 9, (200, 40, 50))
        Wt(d, T, B[0] + 0.6, 250, 180, '擲出 6 的機率？', 28, CW)
    Wt(d, T, B[1] + 0.4, 250, 235, 'P = 想要的 ÷ 全部 = 1/6', 30, CY)
    if T >= B[2]:
        y = 335
        p = ease(prog(T, B[2] + 0.3, 0.8))
        d.line([(90, y), (90 + 430 * p, y)], fill=CW, width=4)
        for f_, lab in ((0, '0 不可能'), (0.5, '1/2'), (1, '1 一定')):
            if p >= f_:
                x = 90 + 430 * f_
                d.line([(x, y - 10), (x, y + 10)], fill=CW, width=3)
                txt(d, x, y + 14, lab, 20, CW, 'm')
        if T >= B[2] + 1.5:
            dot(d, 90 + 430 / 6, y, 9, CP)
            txt(d, 90 + 430 / 6, y - 40, '1/6', 22, CP, 'm')
    if T >= B[3]:
        y, top, bot = 455, 425, 485
        xs = [120, 300, 420, 600, 840]
        labs = ['最小', 'Q₁', '中位數', 'Q₃', '最大']
        p = ease(prog(T, B[3] + 0.4, 0.8))
        d.line([(xs[0], y), (xs[0] + (xs[4] - xs[0]) * p, y)], fill=CW, width=3)
        if p >= 1:
            d.rectangle([xs[1], top, xs[3], bot], fill=(195, 222, 248), outline=CW, width=3)
            d.line([(xs[2], top), (xs[2], bot)], fill=CY, width=4)
            for x in (xs[0], xs[4]):
                d.line([(x, top + 10), (x, bot - 10)], fill=CW, width=3)
            for k, (x, l) in enumerate(zip(xs, labs)):
                Wt(d, T, B[3] + 1.4 + k * 0.6, x, 392, l, 20, CY if k == 2 else CW, 'm')


def b_volume(img, d, T, B):
    Wt(d, T, B[2] + 0.4, 70, 145, '柱體 = 底面積 × 高', 28, CC)
    Wt(d, T, B[2] + 2.4, 70, 190, '錐體 = ⅓ × 底面積 × 高'.replace('⅓', '1/3'), 28, CY)
    ccx, top, bot, rx = 290, 250, 470, 90
    d.polygon([(ccx, top), (ccx - rx, bot), (ccx + rx, bot)], fill=(186, 222, 248))
    d.line([(ccx, top), (ccx - rx, bot)], fill=CW, width=3)
    d.line([(ccx, top), (ccx + rx, bot)], fill=CW, width=3)
    d.ellipse([ccx - rx, bot - 14, ccx + rx, bot + 14], outline=CW, width=3, fill=(186, 222, 248))
    txt(d, ccx, bot + 22, '圓錐', 22, CW, 'm')
    X0, X1 = 520, 700
    if T >= B[2]:
        icon(d, 'icecream', 800, 330, 1.6)
    level = 0
    pours = [B[1] + 1.2, B[1] + 3.2, B[1] + 5.2] if len(B) > 1 else []
    for k, t0 in enumerate(pours):
        if T >= t0:
            level = k + prog(T, t0, 0.9)
    wy = bot - (bot - top) * level / 3
    if level > 0:
        d.rectangle([X0, wy, X1, bot], fill=(186, 222, 248))
        d.ellipse([X0, wy - 14, X1, wy + 14], fill=(150, 200, 238))
    d.line([(X0, top), (X0, bot)], fill=CW, width=3)
    d.line([(X1, top), (X1, bot)], fill=CW, width=3)
    d.ellipse([X0, top - 14, X1, top + 14], outline=CW, width=3)
    d.arc([X0, bot - 14, X1, bot + 14], 0, 180, fill=CW, width=3)
    txt(d, (X0 + X1) / 2, bot + 22, '圓柱', 22, CW, 'm')
    for k, t0 in enumerate(pours):
        if t0 <= T < t0 + 0.9:
            d.line([(610, 175), (610, wy)], fill=CC, width=8)
        if T >= t0:
            msg = f'倒第 {k + 1} 次' + ('：滿了！' if k == 2 and T >= t0 + 0.9 else '')
            d.rectangle([515, 180, 800, 222], fill=BOARD)
            txt(d, 520, 185, msg, 26, CY)
    if T >= B[1] + 6.4:
        txt(d, 430, 330, '× 3', 44, CY, 'm', stroke=2, sfill=BOARD)


def b_boss(img, d, T, B):
    hp = 1.0
    for k in (1, 2, 3):
        if T >= B[k] + 1.0:
            hp = 1 - k / 3 + (1 / 3) * (1 - ease(prog(T, B[k] + 1.0, 0.6)))
    hp = clamp(hp)
    defeat = prog(T, B[4], 0.9) if T >= B[4] else 0
    d.rounded_rectangle([200, 138, 730, 166], 14, fill=(255, 235, 240), outline=INK, width=3)
    if hp > 0:
        d.rounded_rectangle([203, 141, 203 + 524 * hp, 163], 11, fill=CR)
    txt(d, 465, 98, BOSS[0], 24, CW, 'm')
    s = 1 - ease(defeat)
    if s > 0.02:
        shake = 0
        for k in (1, 2, 3):
            if B[k] + 1.0 <= T < B[k] + 1.5:
                shake = math.sin(T * 80) * 10
        cx, cy = 465 + shake, 340

        def P(x, y):
            return (cx + x * s, cy + y * s)
        purple = (200, 170, 235)
        lw = max(2, int(6 * s))
        d.polygon([P(-70, -80), P(-96, -150), P(-30, -100)], fill=(255, 236, 200), outline=INK, width=lw)
        d.polygon([P(70, -80), P(96, -150), P(30, -100)], fill=(255, 236, 200), outline=INK, width=lw)
        d.ellipse([P(-150, 110), P(150, 140)], fill=(225, 200, 230))
        d.chord([P(-140, -110), P(140, 260)], 180, 360, fill=purple, outline=INK, width=lw)
        d.rounded_rectangle([P(-140, 60), P(140, 140)], int(40 * s), fill=purple, outline=INK, width=lw)
        d.rectangle([P(-136, 50), P(136, 100)], fill=purple)
        for sx in (-1, 1):
            d.ellipse([P(sx * 52 - 18, -30), P(sx * 52 + 18, 8)], fill=INK)
            d.ellipse([P(sx * 52 - 6, -24), P(sx * 52 + 4, -14)], fill=(255, 255, 255))
            d.line([P(sx * 26, -52), P(sx * 80, -66)], fill=INK, width=lw)
            d.ellipse([P(sx * 88 - 20, 16), P(sx * 88 + 20, 34)], fill=PINK)
        d.chord([P(-34, 30), P(34, 74)], 180, 360, fill=INK)
        for k in range(2):
            x = -20 + k * 28
            d.polygon([P(x, 52), P(x + 12, 52), P(x + 6, 40)], fill=(255, 255, 255))
        txt(d, cx, cy + 92 * s, BOSS[1], int(max(8, 30 * s)), CY, 'm', stroke=3, sfill=(255, 255, 255))
    for k in (1, 2, 3):
        t0 = B[k] + 1.0
        if t0 <= T < t0 + 1.2:
            p = prog(T, t0, 1.2)
            txt(d, 640, 260 - 60 * p, '−33', 44, CY, 'm', stroke=3, sfill=(255, 255, 255))
            rr = 40 + 80 * p
            for j in range(8):
                a = math.radians(j * 45)
                d.line([(465 + rr * 0.6 * math.cos(a), 330 + rr * 0.6 * math.sin(a)),
                        (465 + rr * math.cos(a), 330 + rr * math.sin(a))], fill=CY, width=5)
    if T >= B[4] + 0.6:
        rnd = random.Random(7)
        for j in range(60):
            x = rnd.uniform(40, 890)
            sp = rnd.uniform(80, 180)
            y = 72 + ((T - B[4]) * sp + rnd.uniform(0, 460)) % 455
            c = rnd.choice([CY, CP, CC, CG, CO])
            w_ = rnd.uniform(6, 12)
            d.rectangle([x, y, x + w_, y + w_ * 0.6], fill=c)
        p = back(prog(T, B[4] + 0.6, 0.6))
        txt(d, 465, 200, 'VICTORY!', max(8, int(72 * p)), CY, 'm', stroke=3, sfill=(255, 255, 255))
        Wt(d, T, B[4] + 2.0, 465, 310, '① 懂原理，不死背', 34, CW, 'm')
        Wt(d, T, B[4] + 3.4, 465, 365, '② 整理錯題本', 34, CW, 'm')
        Wt(d, T, B[4] + 4.8, 465, 420, '③ 每天練一點', 34, CW, 'm')

# ================================================================ SCRIPT（講者：啾啾）


def O(text, **k):
    return dict(sp='O', text=text, **k)


def K(text, mood='normal', **k):
    return dict(sp='K', text=text, mood=mood, **k)


def THINK():
    return dict(sp='N', text='（倒數 5 秒，一起想想看！）', dur=5.5, mood='think', sfx='tick')


SCENES = []


def level(r, topics):
    SCENES.append(dict(kind='level', region=r, topics=topics, dur=3.6))


def talk(r, header, beats, board, stamp=None, music=None, bmap=None):
    beats = beats + PUNS().get(header, [])
    SCENES.append(dict(kind='talk', region=r, header=header, beats=beats, board=board, stamp=stamp, music=music, bmap=bmap))


def punch(r, lines, icon_name='sticker', tag=None, dur=3.6):
    tag = tag or PTAG.get(lines[0], '重點筆記！')
    SCENES.append(dict(kind='punch', region=r, lines=lines, icon=icon_name, tag=tag, dur=dur))


def quiz(full, core, *a, **k):
    if core or not full:
        talk(*a, **k)


def make_map(top, main, names, note):
    def f(img, d, T, B):
        p = back(prog(T, 0.2, 0.7))
        if p > 0:
            txt(d, 465, 140, top, max(8, int(56 * p)), CY, 'm', stroke=2, sfill=(255, 255, 255))
        Wt(d, T, 0.9, 465, 222, main, 52, CW, 'm')
        if T >= B[1]:
            n = len(names)
            gap = 720 / (n - 1)
            pts = [(105 + i * gap, 440 if i % 2 == 0 else 378) for i in range(n)]
            for i in range(n - 1):
                dashed(d, pts[i], pts[i + 1], GRAY, 3, 8, prog(T, B[1] + 0.35 * i + 0.3, 0.35))
            for i, (x, y) in enumerate(pts):
                q = back(prog(T, B[1] + 0.35 * i, 0.4))
                if q > 0:
                    r = 26 * q
                    last = i == n - 1
                    d.ellipse([x - r, y - r, x + r, y + r], fill=CR if last else PINK, outline=INK, width=3)
                    txt(d, x, y - 15, '!' if last else str(i + 1), int(max(8, 26 * q)), (255, 255, 255), 'm')
                    txt(d, x, y + 32, names[i], 20, CR if last else CY, 'm')
        if T >= B[2]:
            Wt(d, T, B[2] + 0.5, 465, 296, note, 26, CC, 'm')
    return f



# ---------------------------------------------------------------- 諧音梗
PTAG = {
    '負數與數線': '「負」責到底！', '質因數分解': '重點「質」得背！', '科學記號': '「十」在重要！',
    '一元一次方程式': '「平」安過關！', '雞兔同籠 → 聯立方程式': '「兔」然開朗！', '坐標 (x, y)': '「標」準答案！',
    '方程式的圖形': '一「線」生機！', '比例與正反比': '「比」個讚！', '不等式三大重點': '「等」你來背！',
    '統計圖表': '「圓」夢筆記！', '乘法公式': '「乘」勝追擊！', '畢氏定理': '順利「畢」業！',
    '因式分解': '「因」為很重要！', '等差數列與級數': '縮小「差」距！', '線型函數 y = ax + b': '「線」在就背！',
    '三角形': '「角」得重要！', '多邊形與平行線': '「邊」學邊記！', '相似形': '「影」響深遠！',
    '圓': '「圓」滿過關！', '三角形的三心': '專「心」記住！', '二次函數': '「拋」開煩惱！',
    '機率與統計': '「機」不可失！', '柱體與錐體': '「錐」心重點！',
}


def PUNS():
    return {
        '① 負數與數線': [
            K('負數好討厭，看到它我就「負」氣！', 'sad', emo='sweat'),
            O('啾～別「負」氣！學會負數，數學就「富」起來啦！', jj='happy', sfx='coin'),
        ],
        '② 質因數分解・公因數與公倍數': [
            K('質數只能被 1 和自己整除……好「執」著喔！', 'think', emo='idea'),
            O('啾！所以質數又叫「執」數……騙你的啦～', jj='shy'),
        ],
        '③ 科學記號與指數律': [
            K('10 的 8 次方，我「十」在太佩服了！', 'wow', emo='sparkle'),
            O('啾！這個梗「十」分好笑，給你 10⁸ 分！', jj='love'),
        ],
        '④ 一元一次方程式': [
            K('解方程式要「平」心靜氣，就跟天「平」一樣！', 'happy', emo='idea'),
            O('啾！你已經是「天平」小天才了！', jj='happy', sfx='coin'),
        ],
        '① 二元一次聯立方程式：雞兔同籠': [
            K('雞和兔關在一起，這題好「雞」婆……', 'think', emo='sweat'),
            O('解完就「兔」然開朗啦！啾！', jj='love', sfx='coin'),
        ],
        '② 直角坐標平面': [
            K('原來要「坐」好、看「標」，才找得到寶藏！', 'happy', emo='idea'),
            O('啾！下次找寶藏，先「標」好坐標再出發！', jj='happy'),
        ],
        '③ 二元一次方程式的圖形': [
            K('那兩條平行線呢？', 'think'),
            O('永遠不相交，所以聯立無解，真是「平」淡如水～', jj='shy'),
        ],
        '④ 比例式・正比與反比': [
            K('鬆餅比例不對，就會「比」較難吃！', 'happy', emo='idea'),
            O('啾！這個梗我「比」個讚！', jj='love', sfx='coin'),
        ],
        '⑤ 一元一次不等式': [
            K('不等式……是不是老師「不等」我就下課了？', 'sad', emo='sweat'),
            O('啾！老師會「等」你，但不等號遇到負數不會等，馬上變向！', jj='poke'),
        ],
        '⑥ 統計圖表': [
            O('遊樂園拿下 40%，大家終於「圓」夢了！', jj='happy'),
            K('圓形圖幫我們「圓」夢，太「圓」滿了！', 'wow', emo='sparkle', sfx='coin'),
        ],
        '① 乘法公式': [
            K('記住中間的 2ab，考試就能「乘」勝追擊！', 'happy', emo='idea'),
            O('啾！一路「乘」風破浪！', jj='love', sfx='coin'),
        ],
        '② 平方根與畢氏定理': [
            K('畢氏定理一定要在「畢」業前學會！', 'think', emo='idea'),
            O('啾！學會它，保證你順利「畢」業～', jj='happy', sfx='coin'),
        ],
        '③ 因式分解與一元二次方程式': [
            K('禮物拆完了，我的煩惱也「解」開了！', 'happy', emo='heart'),
            O('啾！這就叫「因」式得福～', jj='love', sfx='coin'),
        ],
        '① 等差數列與等差級數': [
            K('高斯好強，我跟他的「差」距好大……', 'sad', emo='sweat'),
            O('啾！每天進步一點，就是你的「等差」數列，總有一天追上！', jj='happy', sfx='coin'),
        ],
        '② 線型函數': [
            K('車資是線型的，我的零用錢卻是「限」量的……', 'sad', emo='sweat'),
            O('啾！「線」在開始存錢還來得及！', jj='happy', sfx='coin'),
        ],
        '③ 三角形的內角、外角與全等': [
            K('SSA 不能用……它是不是「傻傻啊」？', 'think', emo='idea'),
            O('哈哈！記住「傻傻啊」不能判全等，考試就不會傻傻的！', jj='love', sfx='coin'),
        ],
        '④ 多邊形內角和與平行線': [
            K('同側內角加起來 180°，是「互補」的好朋友！', 'happy', emo='heart'),
            O('啾！多邊形就「邊」切「邊」算，越切越簡單！', jj='happy'),
        ],
        '① 相似形：用影子量樹高': [
            K('我跟大樹的影子「相似」，我們是「影」友！', 'happy', emo='heart'),
            O('啾！這就是數學的「影」響力！', jj='love', sfx='coin'),
        ],
        '② 圓：圓心角、圓周角與切線': [
            K('圓周角是圓心角的一半，我的夢想終於「圓」了！', 'wow', emo='sparkle'),
            O('啾！祝你考試「圓」滿成功～', jj='love', sfx='coin'),
        ],
        '③ 三角形的三心': [
            K('外心、內心、重心……三個心，我快「三心」二意了！', 'sad', emo='sweat'),
            O('啾！只要專「心」，三心一次搞定！', jj='happy', sfx='coin'),
        ],
        '① 二次函數與拋物線': [
            K('我的成績也像拋物線，先上升再下降……', 'sad', emo='sweat'),
            O('啾！那就讓 a > 0，開口向上，越來越好！把煩惱「拋」開！', jj='love', sfx='coin'),
        ],
        '② 機率與統計': [
            K('我考試及格的機率是多少？', 'think'),
            O('啾！只要每天練習，「機」會就是 1！「機」不可失！', jj='happy', sfx='coin'),
        ],
        '③ 立體圖形：柱體與錐體': [
            K('甜筒只有杯裝的 1/3……真是「錐」心之痛！', 'sad', emo='sweat'),
            O('啾～那就兩種都買，數學是「柱」角！', jj='love', sfx='coin'),
        ],
    }

# ---------------------------------------------------------------- 七上
def sem1(full):
    r = 1
    talk(r, '① 負數與數線', [
        K('啾啾，冬天合歡山的氣溫是「零下 3 度」，零下要怎麼寫啊？', 'think'),
        O('比 0 還小的數叫「負數」，零下 3 度就寫成 −3。我們把數排到「數線」上看看！'),
        O('往右越來越大、往左越來越小。−3 和 3 離 0 一樣遠，所以「絕對值」都是 3。'),
        K('所以 −100 比 −1 大！100 比較大嘛！', 'happy', emo='idea'),
        O('啾——錯！−100 在更左邊，比 −1 還小！欠 100 元可比欠 1 元慘多了！', jj='poke', kid_mood='sad'),
        O('必考陷阱：(−2)² = 4，但 −2² = −4，有沒有括號差很多！'),
        K('原來括號這麼重要，記住了！', 'wow', emo='sparkle'),
    ], b_numline, stamp=(5, 0.2), bmap=[0, 1, 2, 5])
    punch(r, ['負數與數線', '數線上：越左越小，越右越大', '(−2)² = 4　　−2² = −4'], 'thermo')
    talk(r, '② 質因數分解・公因數與公倍數', [
        K('我有 72 顆糖要平分裝袋，有哪些分法呢？', 'think'),
        O('先把 72 拆成「質數」相乘，叫做質因數分解。像一棵樹，一直拆到拆不動！'),
        O('72 = 2×2×2×3×3，用指數寫成 2³×3²。指數就是「同一個數乘了幾次」。'),
        K('糖果樹！可以吃嗎？', 'happy', emo='heart'),
        O('啾……這是數學樹啦！', jj='shy'),
        O('最大公因數：共同的質因數取「少」的；最小公倍數：每個質因數取「多」的。'),
    ], b_factor, stamp=(5, 0.2), bmap=[0, 1, 2, 5])
    punch(r, ['質因數分解', '72 = 2³ × 3²', '公因數取少的・公倍數取多的'], 'candy')
    talk(r, '③ 科學記號與指數律', [
        K('地球到太陽大約 150000000 公里，0 好多，我數到眼花……', 'sad', emo='sweat'),
        O('用科學記號！寫成 a × 10ⁿ，a 要在 1 到 10 之間：150000000 = 1.5 × 10⁸。'),
        O('很小的數也行：0.00032 = 3.2 × 10⁻⁴，小數點往右移 4 位，指數就是 −4。'),
        O('再記住指數律：同底數相乘，指數相加；次方再次方，指數相乘！'),
        K('0 都不見了，好清爽！', 'wow', emo='sparkle'),
    ], b_sci, stamp=(3, 0.2))
    punch(r, ['科學記號', 'a × 10ⁿ（1 ≤ a < 10）', 'aᵐ × aⁿ = aᵐ⁺ⁿ　　(aᵐ)ⁿ = aᵐⁿ'], 'sun')
    talk(r, '④ 一元一次方程式', [
        K('3 本一樣的筆記本加一塊 5 元橡皮擦，總共 20 元，筆記本一本多少？', 'think'),
        O('設一本 x 元，列式：3x + 5 = 20。方程式就像天平，兩邊永遠一樣重！'),
        O('兩邊同時拿走 5，變成 3x = 15；再兩邊同除以 3，x = 5！'),
        K('那我只拿走左邊的 5 元，右邊不動呢？', 'happy', emo='idea'),
        O('天平就歪掉啦！兩邊要「同時」做一樣的事！', jj='poke'),
        O('這就是「移項」：+5 移到另一邊變成 −5。算完記得代回去驗算！'),
    ], b_balance, stamp=(5, 0.2), bmap=[0, 1, 2, 5])
    punch(r, ['一元一次方程式', '等號兩邊同時做一樣的事', '移項要變號，算完要驗算'], 'notebook')
    quiz(full, True, r, '隨堂小測驗 · 七上', [
        O('隨堂測驗！解方程式 3x − 5 = 2x + 7，答案是哪一個？'),
        THINK(),
        K('x 移到左邊、−5 移到右邊……3x − 2x = 7 + 5，選 C，x = 12！', 'think', sfx='ding', sfx_at=3.0),
        O('答對了！代回去：31 = 31，完美！', exp=200, jj='happy'),
    ], make_mcq([('3x − 5 = 2x + 7', 46)], ['x = 2', 'x = −12', 'x = 12', 'x = 6'], 1, 2, 2, 2, 3,
                '3x − 2x = 7 + 5 → x = 12', pick_at=2.6, res_at=3.0), music=10)
    quiz(full, False, r, '隨堂小測驗 · 七上', [
        O('再一題，小心陷阱！−2² 等於多少？'),
        THINK(),
        K('負負得正，選 A，4！', 'happy', sfx='buzz', sfx_at=1.4),
        O('啾——陷阱！沒有括號，只有 2 平方，答案是 B：−4。', sfx='ding', jj='poke', kid_mood='sad'),
        K('括號、括號、括號！我要刻在腦袋裡！', 'sad', emo='sweat'),
    ], make_mcq([('−2² = ?', 52)], ['4', '−4', '−2', '2'], 1, 2, 0, 1, 3, '−2² = −(2×2) = −4', pick_at=1.0, res_at=1.4), music=10)


# ---------------------------------------------------------------- 七下
def sem2(full):
    r = 2
    talk(r, '① 二元一次聯立方程式：雞兔同籠', [
        K('籠子裡有雞也有兔，一共 10 個頭、28 隻腳……', 'think'),
        K('我知道了！打開籠子，一隻一隻數！', 'happy', emo='idea'),
        O('兔子會跑光啦！用數學抓牠們：設雞 x 隻、兔 y 隻。', jj='poke'),
        O('頭：x + y = 10；腳：2x + 4y = 28。第一式乘以 2 再相減，x 就被「消滅」了！'),
        O('2y = 8，兔 4 隻、雞 6 隻。這招叫「加減消去法」，另一招叫「代入消去法」。'),
        K('不用開籠子就抓到了，數學好帥！', 'wow', emo='sparkle'),
    ], b_hen, stamp=(4, 0.2), music=8 if not full else None, bmap=[0, 2, 3, 4])
    punch(r, ['雞兔同籠 → 聯立方程式', '未知數設 x、y，列出兩條式子', '加減消去法 或 代入消去法'], 'chick')
    talk(r, '② 直角坐標平面', [
        K('我撿到一張藏寶圖！上面寫「寶藏在 (3, −2)」……是密碼嗎？', 'wow', emo='shock'),
        O('這是坐標！第一個數 x 管左右，第二個數 y 管上下，順序不能反！'),
        O('從原點 O 出發，向右 3 格、再向下 2 格……挖到了！'),
        K('寶藏是……一張數學考卷？！', 'sad', emo='sweat'),
        O('啾，知識就是寶藏！順便背熟四個象限：一 (+,+)、二 (−,+)、三 (−,−)、四 (+,−)。', jj='happy'),
    ], b_coord, stamp=(4, 0.2), music=8 if not full else None, bmap=[0, 1, 2, 4])
    punch(r, ['坐標 (x, y)', 'x 管左右、y 管上下，順序不能反', '一(+,+)　二(−,+)　三(−,−)　四(+,−)'], 'chest')
    talk(r, '③ 二元一次方程式的圖形', [
        K('方程式 x + y = 4 也能畫出來嗎？它又不是一張圖……', 'think'),
        O('先找出它的解：(0, 4)、(1, 3)、(2, 2)……每一組解都是一個點。'),
        O('把點連起來……變成一條直線！二元一次方程式的圖形就是直線。'),
        O('再畫 x − y = 2。兩條線的交點 (3, 1)，就是聯立方程式的解！'),
        K('所以聯立方程式，就是在找兩條線「約會」的地方！', 'wow', emo='heart'),
        O('啾！這個比喻我給滿分！', jj='love'),
    ], b_lines, stamp=(3, 2.8), music=8 if not full else None)
    punch(r, ['方程式的圖形', 'ax + by = c 的圖形是一條直線', '兩直線的交點 = 聯立的解'], 'heart')
    quiz(full, False, r, '隨堂小測驗 · 七下', [
        O('隨堂測驗！x + y = 7、x − y = 1，答案是哪一個？'),
        THINK(),
        K('A？不對不對……兩式相加，2x = 8，x = 4……選 B！', 'think', sfx='ding', sfx_at=2.6),
        O('答對了！代回去檢查：4 + 3 = 7、4 − 3 = 1，完美！', exp=200, jj='happy'),
    ], make_mcq([('x + y = 7　　x − y = 1', 40)], ['(3, 4)', '(4, 3)', '(5, 2)', '(6, 1)'], 1, 2, 1, 1, 3,
                '兩式相加：2x = 8 → x = 4，y = 3', pick_at=2.2, res_at=2.6), music=10)
    talk(r, '④ 比例式・正比與反比', [
        K('媽媽的鬆餅食譜：2 杯麵粉配 3 顆蛋。我要做 3 倍大的超級鬆餅！', 'happy', emo='heart'),
        O('6 杯麵粉要幾顆蛋？列比例式 2 : 3 = 6 : x，外項乘積 = 內項乘積，x = 9！'),
        O('麵粉越多、蛋越多，比值固定，叫「正比」：y = kx，圖形是過原點的直線。'),
        O('反過來：同一段路，跑越快、時間越短，乘積固定，就是「反比」：xy = k。'),
        K('懂了！那我先去吃鬆餅……', 'happy', emo='heart'),
        O('先上完課啦！', jj='poke'),
    ], b_ratio, stamp=(2, 0.2), music=9 if not full else None)
    punch(r, ['比例與正反比', '比例式：外項乘積 = 內項乘積', '正比 y = kx　　反比 xy = k'], 'pancake')
    talk(r, '⑤ 一元一次不等式', [
        K('我有 100 元，買一枝 15 元的筆，剩下買 12 元的貼紙，最多買幾張？', 'think'),
        O('設買 x 張，花的錢「不能超過」100 元：15 + 12x ≤ 100。'),
        O('移項：12x ≤ 85，所以 x ≤ 7.08……'),
        K('那我就買 7.08 張！', 'happy', emo='sparkle'),
        O('貼紙能撕成 0.08 張嗎？只能買整數，所以最多 7 張！', jj='shy'),
        O('畫在數線上：≤、≥ 用實心點，<、> 用空心點。還有，乘除負數時不等號要變向！'),
    ], b_ineq, stamp=(5, 0.2), music=9 if not full else None, bmap=[0, 1, 2, 4, 5])
    punch(r, ['不等式三大重點', '「不超過」是 ≤，「至少」是 ≥', '× ÷ 負數 → 不等號要變向！'], 'sticker')
    talk(r, '⑥ 統計圖表', [
        K('班上投票選校外教學，怎樣讓大家一眼看懂結果？', 'think'),
        O('先整理「次數分配表」：動物園 12、科博館 8、遊樂園 16、海生館 4，共 40 票。'),
        O('比多少用「長條圖」，看比例用「圓形圖」，看變化趨勢用「折線圖」。'),
        O('遊樂園占 16 ÷ 40 = 40%，圓心角是 360° × 40% = 144°！'),
        K('遊樂園贏了！老師，我們要去遊樂園！', 'wow', emo='sparkle'),
    ], b_stats, stamp=(3, 0.2), music=9 if not full else None)
    punch(r, ['統計圖表', '長條圖比多少・圓形圖看比例・折線圖看趨勢', '圓心角 = 360° × 百分比'], 'ballot')
    quiz(full, True, r, '隨堂小測驗 · 七下', [
        O('測驗時間，小心陷阱！解不等式 −2x > 6。'),
        THINK(),
        K('兩邊除以 −2……簡單！選 A，x > −3！', 'happy', sfx='buzz', sfx_at=2.4),
        O('啾——掉進陷阱了！除以負數要變向，答案是 B：x < −3。', sfx='ding', jj='poke', kid_mood='sad'),
        K('剛剛才教過的……我的經驗值……', 'sad', emo='sweat'),
    ], make_mcq([('−2x > 6', 50)], ['x > −3', 'x < −3', 'x > 3', 'x < 3'], 1, 2, 0, 1, 3,
                '÷(−2) 不等號要變向：x < −3', pick_at=1.8, res_at=2.4), music=10)
    quiz(full, False, r, '隨堂小測驗 · 七下', [
        O('扳回一城的機會！40 票中動物園有 12 票，圓形圖的圓心角是幾度？'),
        THINK(),
        K('12 ÷ 40 = 30%……B 是陷阱！360° × 30% = 108°，選 C！', 'wow', sfx='ding', sfx_at=3.2),
        O('連陷阱都看穿了！經驗值大爆發！', exp=300, jj='love'),
    ], make_mcq([('動物園 12 票／全班 40 票', 36), ('圓心角 = ?', 36)], ['12°', '30°', '108°', '120°'], 1, 2, 2, 2, 3,
                '360° × 12/40 = 108°', pick_at=2.8, res_at=3.2), music=10)


# ---------------------------------------------------------------- 八上
def sem3(full):
    r = 3
    talk(r, '① 乘法公式', [
        K('啾啾，(a+b)² 是不是就等於 a² + b²？', 'think'),
        O('很多人都這樣錯！我們畫一個邊長 a+b 的正方形來看看。'),
        O('切開來：一塊 a²、一塊 b²，還有兩塊 ab！所以 (a+b)² = a² + 2ab + b²。'),
        O('還有 (a−b)² 和平方差公式。拿來速算：99² = (100−1)² = 9801！'),
        K('99² 心算就出來，我是天才吧！', 'wow', emo='sparkle'),
        O('是公式的天才啦～', jj='happy'),
    ], b_square, stamp=(2, 3.6))
    punch(r, ['乘法公式', '(a+b)² = a² + 2ab + b²', '(a+b)(a−b) = a² − b²'], 'wand')
    talk(r, '② 平方根與畢氏定理', [
        K('梯子靠在牆上，梯腳離牆 4 公尺、梯頂高 3 公尺，梯子多長？', 'think'),
        O('直角三角形的祕密：在三邊畫正方形，兩個小正方形的面積加起來，剛好等於大的！'),
        O('3² + 4² = 9 + 16 = 25，斜邊 c = √25 = 5 公尺。√ 就是「平方根」。'),
        K('那我直接買 7 公尺的梯子最保險！', 'happy', emo='idea'),
        O('太長會頂到天花板啦！', jj='poke'),
        O('常見的組合背起來，考試直接秒殺：3-4-5、5-12-13、8-15-17！'),
    ], b_pyth, stamp=(1, 3.0), bmap=[0, 1, 2, 5])
    punch(r, ['畢氏定理', 'a² + b² = c²（c 是斜邊）', '3-4-5・5-12-13・8-15-17'], 'ladder')
    talk(r, '③ 因式分解與一元二次方程式', [
        K('乘法公式是「乘開」，那能不能反過來？', 'think'),
        O('反過來就是「因式分解」：把多項式拆成相乘，x² + 5x + 6 = (x + 2)(x + 3)。'),
        O('十字交乘法：找兩個數，相乘是 6、相加是 5……就是 2 和 3！'),
        O('解 x² + 5x + 6 = 0：兩數相乘是 0，其中一個一定是 0，x = −2 或 −3。拆不開就用公式解！'),
        K('像拆禮物一樣！', 'wow', emo='sparkle'),
    ], b_factor2, stamp=(3, 0.2))
    punch(r, ['因式分解', 'x² + 5x + 6 = (x + 2)(x + 3)', '相乘是 c、相加是 b → 十字交乘'], 'gift')
    quiz(full, True, r, '隨堂小測驗 · 八上', [
        O('隨堂測驗！直角三角形兩股長 6 和 8，斜邊是多少？'),
        THINK(),
        K('6² + 8² = 100……D 是陷阱，還要開根號！選 B，10！', 'wow', sfx='ding', sfx_at=3.2),
        O('完全正確！6-8-10 就是 3-4-5 放大兩倍。', exp=200, jj='happy'),
    ], make_mcq([('直角三角形兩股長 6 和 8', 38), ('斜邊 = ?', 38)], ['14', '10', '12', '100'], 1, 2, 1, 1, 3,
                '√(6² + 8²) = √100 = 10', pick_at=2.8, res_at=3.2), music=10)
    quiz(full, False, r, '隨堂小測驗 · 八上', [
        O('再一題！(x + 3)² 展開是多少？'),
        THINK(),
        K('平方就是各自平方，選 A！', 'happy', sfx='buzz', sfx_at=1.4),
        O('啾——忘記中間的 2ab 了！答案是 B：x² + 6x + 9。', sfx='ding', jj='poke', kid_mood='sad'),
        K('正方形切開明明有兩塊 ab……我又忘了！', 'sad', emo='sweat'),
    ], make_mcq([('(x + 3)² = ?', 48)], ['x² + 9', 'x² + 6x + 9', 'x² + 3x + 9', '2x + 6'], 1, 2, 0, 1, 3,
                '中間項 2 × x × 3 = 6x', pick_at=1.0, res_at=1.4), music=10)


# ---------------------------------------------------------------- 八下
def sem4(full):
    r = 4
    talk(r, '① 等差數列與等差級數', [
        K('老師要我們算 1 + 2 + 3 + … + 100，算到天黑也算不完啦！', 'sad', emo='sweat'),
        O('數學家高斯小時候就秒解：頭尾配對！1+100、2+99、3+98……每一對都是 101。'),
        O('一共 50 對，101 × 50 = 5050！公式：項數 ×（首項 + 末項）÷ 2。'),
        O('像 1, 4, 7, 10… 每次都加一樣的數，叫「等差數列」，第 n 項 = 首項 + (n−1) × 公差。'),
        K('高斯好帥，我也要當高斯！', 'wow', emo='sparkle'),
    ], b_gauss, stamp=(2, 0.4))
    punch(r, ['等差數列與級數', 'aₙ = a₁ + (n−1)d', 'Sₙ = n(首項 + 末項) ÷ 2'], 'cans')
    talk(r, '② 線型函數', [
        K('搭計程車起跳 85 元，之後每公里加 25 元，車資要怎麼算？', 'think'),
        O('設距離 x 公里、車資 y 元，y = 25x + 85。這叫「線型函數」y = ax + b。'),
        O('畫出來是一條直線！a 是斜率，決定陡不陡；b 是截距，就是和 y 軸相交的地方。'),
        K('那我坐計程車 100 公里去墾丁！', 'happy', emo='idea'),
        O('2585 元！還是搭火車吧～', jj='cry'),
        O('a > 0 往右上升，a < 0 往右下降，a = 0 是水平線，叫「常數函數」。'),
    ], b_taxi, stamp=(2, 0.2), bmap=[0, 1, 2, 5])
    punch(r, ['線型函數 y = ax + b', 'a 是斜率，b 是 y 截距', 'a > 0 上升・a < 0 下降・a = 0 水平'], 'taxi')
    talk(r, '③ 三角形的內角、外角與全等', [
        K('為什麼三角形的內角和一定是 180 度？', 'think'),
        O('做個實驗：把三個角剪下來拼在一起……剛好拼成一條直線，就是 180°！'),
        O('外角也很好用：一個外角 = 和它不相鄰的兩個內角相加。'),
        O('判斷全等有五招：SSS、SAS、ASA、AAS、RHS。注意！SSA 不能用！'),
        K('SSA 被淘汰了，好可憐……', 'sad', emo='sweat'),
        O('啾，因為它沒辦法決定出唯一的三角形喔！', jj='happy'),
    ], b_triangle, stamp=(3, 0.2))
    punch(r, ['三角形', '內角和 180°・外角 = 不相鄰兩內角和', '全等：SSS SAS ASA AAS RHS'], 'scissors')
    talk(r, '④ 多邊形內角和與平行線', [
        K('那四邊形、五邊形的內角和要怎麼算？', 'think'),
        O('從一個頂點畫對角線，把 n 邊形切成 (n − 2) 個三角形，內角和就是 (n − 2) × 180°。'),
        O('兩條平行線被一條線截過：同位角相等、內錯角相等、同側內角互補。'),
        K('切蛋糕的時候也用得到！', 'happy', emo='heart'),
    ], b_polygon, stamp=(2, 0.2))
    punch(r, ['多邊形與平行線', 'n 邊形內角和 = (n − 2) × 180°', '同位角、內錯角相等・同側內角互補'], 'cake')
    quiz(full, True, r, '隨堂小測驗 · 八下', [
        O('隨堂測驗！正六邊形的每一個內角是幾度？'),
        THINK(),
        K('(6 − 2) × 180° = 720°……D 是陷阱，還要平分！選 C，120°！', 'wow', sfx='ding', sfx_at=3.4),
        O('漂亮！正多邊形每個角都一樣大，總和平分就對了。', exp=200, jj='happy'),
    ], make_mcq([('正六邊形', 44), ('每個內角 = ?', 40)], ['60°', '108°', '120°', '720°'], 1, 2, 2, 2, 3,
                '(6 − 2) × 180° ÷ 6 = 120°', pick_at=3.0, res_at=3.4), music=10)
    quiz(full, False, r, '隨堂小測驗 · 八下', [
        O('再一題！3, 7, 11, 15, … 的第 10 項是多少？'),
        THINK(),
        K('公差 4，3 + 10 × 4 = 43，選 B！', 'happy', sfx='buzz', sfx_at=1.8),
        O('啾——是 (n − 1) 喔！3 + 9 × 4 = 39，答案是 A。', sfx='ding', jj='poke', kid_mood='sad'),
        K('第 1 項本來就在了，所以只加 9 次……懂了！', 'sad', emo='idea'),
    ], make_mcq([('3, 7, 11, 15, …', 44), ('第 10 項 = ?', 40)], ['39', '43', '40', '36'], 1, 2, 1, 0, 3,
                'a₁₀ = 3 + (10 − 1) × 4 = 39', pick_at=1.4, res_at=1.8), music=10)


# ---------------------------------------------------------------- 九上
def sem5(full):
    r = 5
    talk(r, '① 相似形：用影子量樹高', [
        K('學校的大樹好高，沒辦法用尺量，怎麼辦？', 'sad'),
        O('用影子！同一個時間，太陽光是平行的，人和樹的影子會形成「相似三角形」。'),
        O('你身高 1.5 公尺、影長 2 公尺；樹影 8 公尺。1.5 : 2 = h : 8，樹高 6 公尺！'),
        K('那我爬上去量不就好了？', 'happy', emo='idea'),
        O('太危險了！數學可以讓你安全量高度～', jj='poke'),
        O('相似判別：AA、SAS、SSS。記住：邊長比 a : b，面積比就是 a² : b²！'),
    ], b_shadow, stamp=(5, 0.2), bmap=[0, 1, 2, 5])
    punch(r, ['相似形', '對應邊成比例，對應角相等', '邊長比 a : b → 面積比 a² : b²'], 'tree')
    talk(r, '② 圓：圓心角、圓周角與切線', [
        K('圓的題目角度好多，看得我頭好暈……', 'sad', emo='sweat'),
        O('抓住一個關鍵：同一段弧所對的「圓周角」，是「圓心角」的一半！'),
        O('所以直徑所對的圓周角一定是 90°。還有，切線一定和半徑垂直。'),
        O('從圓外一點畫兩條切線，兩條切線段一樣長，這也很常考！'),
        K('圓周角是圓心角的一半……記住了！', 'wow', emo='sparkle'),
    ], b_circle, stamp=(1, 3.0))
    punch(r, ['圓', '圓周角 = 圓心角 ÷ 2', '直徑對 90°・切線 ⊥ 半徑'], 'pizza')
    talk(r, '③ 三角形的三心', [
        K('外心、內心、重心……名字都好像，要怎麼分？', 'think'),
        O('外心：三邊「中垂線」的交點，到三個「頂點」一樣遠，就像三家店中間的外送站！'),
        O('內心：三個「角平分線」的交點，到三個「邊」一樣遠，可以畫出內切圓。'),
        O('重心：三條「中線」的交點，把中線分成 2 : 1，一根手指就能撐住三角形！'),
        K('外送站、內切圓、平衡點，好記多了！', 'wow', emo='sparkle'),
    ], b_centers, stamp=(3, 0.2))
    punch(r, ['三角形的三心', '外心：到三頂點等距（中垂線）', '內心：到三邊等距・重心：中線 2 : 1'], 'shop')
    quiz(full, True, r, '隨堂小測驗 · 九上', [
        O('隨堂測驗！兩個相似三角形，邊長比 2 : 3，面積比是多少？'),
        THINK(),
        K('面積要平方……選 B，4 : 9！', 'happy', sfx='ding', sfx_at=1.8),
        O('正確！如果問體積比就要立方，變成 8 : 27。', exp=200, jj='happy'),
    ], make_mcq([('相似三角形　邊長比 2 : 3', 38), ('面積比 = ?', 38)], ['2 : 3', '4 : 9', '8 : 27', '4 : 6'], 1, 2, 1, 1, 3,
                '2² : 3² = 4 : 9', pick_at=1.4, res_at=1.8), music=10)
    quiz(full, False, r, '隨堂小測驗 · 九上', [
        O('再一題！直徑所對的圓周角是幾度？'),
        THINK(),
        K('直徑是一直線，選 D，180°！', 'happy', sfx='buzz', sfx_at=1.8),
        O('啾——180° 是圓心角！圓周角是它的一半，答案是 C：90°。', sfx='ding', jj='poke', kid_mood='sad'),
        K('一半、一半……我記住了！', 'sad', emo='sweat'),
    ], make_mcq([('直徑所對的圓周角 = ?', 40)], ['45°', '60°', '90°', '180°'], 1, 2, 3, 2, 3,
                '圓周角 = 圓心角 180° ÷ 2 = 90°', pick_at=1.4, res_at=1.8), music=10)


# ---------------------------------------------------------------- 九下
def sem6(full):
    r = 6
    talk(r, '① 二次函數與拋物線', [
        K('我投籃的時候，球飛出去的路線是一條弧線耶！', 'wow'),
        O('那條弧線叫「拋物線」，就是二次函數 y = ax² + bx + c 的圖形。'),
        O('寫成頂點式 y = a(x − h)² + k，頂點 (h, k) 一眼看出來，最高點或最低點就在那裡！'),
        O('a > 0 開口向上、有最小值；a < 0 開口向下、有最大值。|a| 越大，開口越窄。'),
        K('所以我投籃的拋物線 a < 0，開口向下！', 'happy', emo='idea'),
        O('答對！你要變成數學籃球員了！', jj='love'),
    ], b_parabola, stamp=(2, 1.4))
    punch(r, ['二次函數', '頂點式 y = a(x − h)² + k，頂點 (h, k)', 'a > 0 開口向上・a < 0 開口向下'], 'ball')
    talk(r, '② 機率與統計', [
        K('擲一顆骰子，擲出 6 點的機會有多大？', 'think'),
        O('機率 = 想要的結果數 ÷ 全部可能的結果數。骰子 6 面，擲出 6 的機率是 1/6。'),
        O('機率一定在 0 到 1 之間：不可能發生是 0，一定發生是 1。'),
        K('那我連擲 6 次，一定會出現 6！', 'happy', emo='idea'),
        O('不一定喔！機率是「可能性」，不是保證～', jj='shy'),
        O('統計要會看「盒狀圖」：最小值、Q₁、中位數、Q₃、最大值，五個數字畫成一個盒子。'),
    ], b_prob, stamp=(5, 0.2), bmap=[0, 1, 2, 5])
    punch(r, ['機率與統計', '機率 = 想要的 ÷ 全部（0 ≤ P ≤ 1）', '盒狀圖：最小・Q₁・中位數・Q₃・最大'], 'dice')
    talk(r, '③ 立體圖形：柱體與錐體', [
        K('圓錐和圓柱的底一樣大、高也一樣，誰裝的水比較多？', 'think'),
        O('做個倒水實驗：圓錐裝滿水，倒進圓柱……一次、兩次、三次，剛好滿了！'),
        O('所以錐體體積 = 1/3 × 底面積 × 高，柱體體積 = 底面積 × 高。'),
        K('那冰淇淋要買杯裝的，比甜筒多三倍！', 'happy', emo='heart'),
        O('啾！你很會精打細算喔～', jj='happy'),
    ], b_volume, stamp=(2, 2.4))
    punch(r, ['柱體與錐體', '柱體 = 底面積 × 高', '錐體 = 1/3 × 底面積 × 高'], 'icecream')
    quiz(full, True, r, '隨堂小測驗 · 九下', [
        O('隨堂測驗！y = 2(x − 3)² + 1 的頂點是哪裡？'),
        THINK(),
        K('看到 −3……選 A，(−3, 1)！', 'happy', sfx='buzz', sfx_at=1.8),
        O('啾——頂點式是 x − h，所以 h = 3！答案是 B：(3, 1)，最小值是 1。', sfx='ding', jj='poke', kid_mood='sad'),
        K('原來看到「減」，h 才是正的！', 'sad', emo='idea'),
    ], make_mcq([('y = 2(x − 3)² + 1', 44), ('頂點 = ?', 36)], ['(−3, 1)', '(3, 1)', '(3, −1)', '(2, 1)'], 1, 2, 0, 1, 3,
                'x − h = x − 3 → h = 3，頂點 (3, 1)', pick_at=1.4, res_at=1.8), music=10)
    quiz(full, False, r, '隨堂小測驗 · 九下', [
        O('最後一題！袋子裡有 3 顆紅球、2 顆白球，抽到紅球的機率是多少？'),
        THINK(),
        K('紅球 3 顆、全部 5 顆……選 C，3/5！', 'wow', sfx='ding', sfx_at=2.4),
        O('完美！記得分母是「全部」，不是另一種顏色喔！', exp=300, jj='love'),
    ], make_mcq([('3 紅球 + 2 白球', 40), ('抽到紅球的機率 = ?', 36)], ['3/2', '1/3', '3/5', '2/5'], 1, 2, 2, 2, 3,
                '想要的 3 ÷ 全部 5 = 3/5', pick_at=2.0, res_at=2.4), music=10)


SEMS = {
    1: dict(fn=sem1, g='七上', full='七年級上學期', place='數字村', names=['負數', '質因數', '科學記號', '方程式', '魔王'],
            topics='負數・質因數・科學記號・方程式', nxt='下一集：七下「方程森林」',
            intro=[K('啾啾～上了國中，數學課本裡竟然出現「負的」數字！', 'sad', emo='sweat'),
                   O('啾！別怕～我是啾啾，今天帶你逛「數字村」！', jj='happy'),
                   O('四個考點：負數、質因數、科學記號、方程式。學完有測驗，還有經驗值可以拿！'),
                   K('好！數字村，我來了！', 'happy', emo='sparkle')],
            boss=['負數、絕對值、數線！', '質因數分解、公因數、公倍數！', '科學記號、指數律、一元一次方程式！']),
    2: dict(fn=sem2, g='七下', full='七年級下學期', place='方程森林', names=['聯立', '坐標', '圖形', '比例', '不等式', '統計', '魔王'],
            topics='聯立・坐標・圖形・比例・不等式・統計', nxt='下一集：八上「代數城堡」',
            intro=[K('啾啾救命！七下數學又是雞又是兔，還有藏寶圖……這是數學課還是動物園？', 'sad', emo='sweat'),
                   O('啾！這裡是「方程森林」！六個關卡，全部破關就能拿到「七下通關證」！', jj='happy'),
                   O('每三關一場測驗。學會考點、答對題目，都能拿經驗值喔！'),
                   K('經驗值？那我要衝到滿等！出發！', 'happy', emo='sparkle')],
            boss=['雞兔同籠、加減消去、代入消去！', '坐標象限、方程式的直線、交點就是解！', '比例式、不等式、統計圖表！']),
    3: dict(fn=sem3, g='八上', full='八年級上學期', place='代數城堡', names=['乘法公式', '畢氏定理', '因式分解', '魔王'],
            topics='乘法公式・畢氏定理・因式分解', nxt='下一集：八下「幾何山谷」',
            intro=[K('啾啾，八上聽說全是 a、b、x，字母比數字還多……', 'sad', emo='sweat'),
                   O('啾！這裡是「代數城堡」，字母其實是魔法咒語，學會就能秒算！', jj='happy'),
                   O('三個考點：乘法公式、畢氏定理、因式分解與一元二次方程式。'),
                   K('學魔法？我要！', 'happy', emo='sparkle')],
            boss=['乘法公式、平方差！', '平方根、畢氏定理！', '因式分解、十字交乘、一元二次方程式！']),
    4: dict(fn=sem4, g='八下', full='八年級下學期', place='幾何山谷', names=['數列', '函數', '三角形', '多邊形', '魔王'],
            topics='數列・線型函數・三角形・多邊形', nxt='下一集：九上「圓之神殿」',
            intro=[K('啾啾，八下要學什麼呀？', 'think'),
                   O('歡迎來到「幾何山谷」！數列、函數、三角形、多邊形，四個考點！', jj='happy'),
                   O('這裡圖形超多，我們用眼睛學數學！'),
                   K('用看的？太好了！', 'happy', emo='sparkle')],
            boss=['等差數列、等差級數！', '線型函數、斜率、截距！', '三角形全等、多邊形內角和、平行線！']),
    5: dict(fn=sem5, g='九上', full='九年級上學期', place='圓之神殿', names=['相似形', '圓', '三心', '魔王'],
            topics='相似形・圓・三角形的三心', nxt='下一集：九下「魔王之塔」',
            intro=[K('啾啾，九上是不是很難？我有點緊張……', 'sad', emo='sweat'),
                   O('啾～這裡是「圓之神殿」！相似形、圓、三角形的三心，三個考點就能過關！', jj='happy'),
                   O('每一個都跟生活有關，學完你會發現到處都是數學！'),
                   K('好，我準備好了！', 'happy', emo='sparkle')],
            boss=['相似形、影子量樹高！', '圓心角、圓周角、切線！', '外心、內心、重心！']),
    6: dict(fn=sem6, g='九下', full='九年級下學期', place='魔王之塔', names=['二次函數', '機率', '立體', '魔王'],
            topics='二次函數・機率統計・立體圖形', nxt='國中數學全破關！會考加油！',
            intro=[K('啾啾，九下是最後一關了嗎？', 'wow'),
                   O('對！這裡是「魔王之塔」：二次函數、機率統計、立體圖形。', jj='happy'),
                   O('闖過這三關，國中數學就全部破關了！'),
                   K('衝啊！', 'happy', emo='sparkle')],
            boss=['拋物線、頂點式、開口方向！', '機率、盒狀圖！', '柱體、錐體、三分之一！']),
}
PART_SEM = {'7a': 1, '7b': 2, '8a': 3, '8b': 4, '9a': 5, '9b': 6}



# ================================================================ 公式總整理
SHEET_COL = [CY, CC, CG]


def make_sheet(cards):
    """cards: list of (formula, note, example, icon). Card k pops in at B[k]."""
    def f(img, d, T, B):
        r = CUR_R[0]
        for k, (fm, note, ex, ic) in enumerate(cards):
            if T < B[k]:
                continue
            p = ease(prog(T, B[k], 0.45))
            y = 134 + k * 128
            dx = (1 - p) * 70
            cur = B[k] <= T and (k == len(cards) - 1 or T < B[k + 1])
            d.rounded_rectangle([44 + dx + 6, y + 6, 884 + dx + 6, y + 118 + 6], 22, fill=acc(r, 0.35))
            d.rounded_rectangle([44 + dx, y, 884 + dx, y + 118], 22, fill=(255, 255, 255),
                                outline=CY if cur else INK, width=5 if cur else 3)
            d.ellipse([60 + dx, y + 12, 104 + dx, y + 56], fill=SHEET_COL[k % 3], outline=INK, width=3)
            txt(d, 82 + dx, y + 16, str(k + 1), 28, (255, 255, 255), 'm')
            Wt(d, T, B[k] + 0.3, 120 + dx, y + 10, fm, 34, SHEET_COL[k % 3])
            Wt(d, T, B[k] + 1.1, 120 + dx, y + 56, note, 23, CW)
            if ex:
                Wt(d, T, B[k] + 1.9, 120 + dx, y + 86, '例：' + ex, 21, CO)
            icon(d, ic, 830 + dx, y + 60 + 3 * math.sin(T * 3 + k), 0.85)
    return f


CUR_R = [1]


def sheet(r, header, beats, cards, bmap):
    board = make_sheet(cards)

    def b(img, d, T, B, r=r):
        CUR_R[0] = r
        board(img, d, T, B)
    talk(r, header, beats, b, bmap=bmap)


def formula_scenes():
    # ---------------- 七上
    level(1, '絕對值・指數律・科學記號・因數倍數・方程式')
    sheet(1, '七上 公式①：負數與絕對值', [
        K('啾啾，公式那麼多，我每次都背了就忘……', 'sad', emo='sweat'),
        O('別擔心！每個公式我都告訴你「為什麼」，懂了就忘不掉！先從七上開始～', jj='happy'),
        O('絕對值就是「到原點的距離」。距離不會是負的，所以 |−3| 和 |3| 都是 3。'),
        O('乘除看符號：同號得正、異號得負。負負得正，就像「不是不要」就是「要」！', jj='happy'),
        O('最常錯的：(−2)² 是負二乘負二，等於 4；−2² 只有 2 平方，再加負號，是 −4。', jj='poke'),
        K('括號是「保護罩」，有括號負號才會一起被平方！', 'wow', emo='idea', exp=100),
    ], [('|a| = a 到原點的距離', '絕對值一定大於或等於 0', '|−3| = |3| = 3', 'thermo'),
        ('(−) × (−) = (+)', '同號相乘除得正，異號得負', '(−4) × (−5) = 20', 'coin'),
        ('(−a)² ≠ −a²', '有括號，負號才會一起平方', '(−2)² = 4　　−2² = −4', 'eraser')], [2, 3, 4])
    sheet(1, '七上 公式②：指數律與科學記號', [
        O('指數就是「同一個數乘幾次」。2³ 乘 2⁴，就是 3 個 2 再乘 4 個 2，一共 7 個 2，所以指數相加！'),
        O('2³ 的平方，是兩組「3 個 2」，一共 6 個，所以指數相乘。還有，不是 0 的數，0 次方都是 1。'),
        O('科學記號是 a 乘 10 的 n 次方，a 一定要在 1 到 10 之間。數字很小的時候，n 是負的。'),
        K('指數律我「十」分了解了！', 'happy', emo='sparkle', exp=100),
    ], [('aᵐ × aⁿ = aᵐ⁺ⁿ', '同底數相乘，指數相加', '2³ × 2⁴ = 2⁷', 'sun'),
        ('(aᵐ)ⁿ = aᵐⁿ　　a⁰ = 1', '次方再次方，指數相乘', '(2³)² = 2⁶ = 64', 'wand'),
        ('a × 10ⁿ（1 ≤ a < 10）', '科學記號：大數 n 為正，小數 n 為負', '0.00032 = 3.2 × 10⁻⁴', 'sun')], [0, 1, 2])
    sheet(1, '七上 公式③：質因數與公因數、公倍數', [
        O('質因數分解，就是把數拆成質數相乘。72 拆到最後，是三個 2 和兩個 3。'),
        O('最大公因數，每個質因數取指數「少」的；最小公倍數，取指數「多」的。12 和 18，最大公因數 6，最小公倍數 36。'),
        O('還有一個好用的關係：兩數相乘，等於最大公因數乘最小公倍數。12 乘 18 是 216，6 乘 36 也是 216！'),
        K('公因數取「少」、公倍數取「多」，跟吃到飽一樣，越多越好！', 'happy', emo='idea', exp=100),
    ], [('72 = 2³ × 3²', '質因數分解：一直拆，拆到只剩質數', '用短除法一路除下去', 'candy'),
        ('公因數取少，公倍數取多', '比較同一個質因數的指數', '(12, 18) = 6　　[12, 18] = 36', 'gift'),
        ('a × b = (a, b) × [a, b]', '兩數乘積 = 最大公因數 × 最小公倍數', '12 × 18 = 6 × 36 = 216', 'cans')], [0, 1, 2])
    sheet(1, '七上 公式④：一元一次方程式', [
        O('方程式像天平：等號兩邊同時加減乘除同一個數，天平還是平的，這叫「等量公理」。'),
        O('移項是等量公理的捷徑：加的移過去變減，乘的移過去變除。'),
        O('最後一定要代回去驗算！x 等於 5 代進去，3 乘 5 加 5 等於 20，對了！'),
        K('移項一定要變號，不然就「號」可憐了！', 'happy', emo='sparkle', exp=100),
    ], [('等量公理', '等號兩邊同加、減、乘、除（不為 0）同一個數', '3x + 5 = 20 → 3x = 15', 'notebook'),
        ('移項要變號', '+ 移過去變 −，× 移過去變 ÷', 'x + 7 = 12 → x = 12 − 7', 'eraser'),
        ('解完要驗算', '代回原式，左邊 = 右邊才算對', 'x = 5：3 × 5 + 5 = 20 ✓', 'pen')], [0, 1, 2])
    # ---------------- 七下
    level(2, '聯立方程式・坐標・比例・正反比・不等式・統計')
    sheet(2, '七下 公式①：聯立方程式與坐標', [
        K('七下的雞兔同籠，我還是有點怕……', 'sad', emo='sweat'),
        O('兩招解聯立。加減消去法：把某個未知數的係數調成一樣，兩式相減就消掉了。'),
        O('代入消去法：先把一條式子寫成「y 等於什麼」，再代進另一條。兩招答案一樣，挑順手的用！'),
        O('坐標的象限，從右上角開始逆時針數：一、二、三、四。x 管左右、y 管上下。'),
        K('逆時針轉一圈，象限我就記住了，簡直「象」天才！', 'happy', emo='idea', exp=100),
    ], [('加減消去法', '係數調成一樣，兩式相加減，消掉一個未知數', 'x + y = 10　2x + 4y = 28', 'chick'),
        ('代入消去法', '一式寫成 y = …，代入另一式', 'y = 10 − x 代入 2x + 4y = 28', 'notebook'),
        ('一(+,+)　二(−,+)　三(−,−)　四(+,−)', '象限：從右上開始，逆時針數', '(3, −2) 在第四象限', 'chest')], [1, 2, 3])
    sheet(2, '七下 公式②：比例與正反比', [
        O('比例式：外面兩項相乘，等於裡面兩項相乘。2 比 3 等於 6 比 x，2x 等於 18，x 等於 9。'),
        O('正比：y 等於 k 乘 x。兩個量一起變大，比值 k 固定，圖形是通過原點的直線。'),
        O('反比：x 乘 y 等於固定的 k。同一段路，速度越快，時間越短。'),
        K('正比一起變大，反比你大我小，好像蹺蹺板！', 'wow', emo='idea', exp=100),
    ], [('a : b = c : d → ad = bc', '外項乘積 = 內項乘積', '2 : 3 = 6 : x → x = 9', 'pancake'),
        ('正比：y = kx', 'x 變大，y 也變大；y ÷ x 固定', '單價固定：買 2 倍，付 2 倍', 'cup'),
        ('反比：xy = k', 'x 變大，y 變小；x × y 固定', '路程固定：速度 × 時間 = 路程', 'car')], [0, 1, 2])
    sheet(2, '七下 公式③：不等式與統計', [
        O('不等式和方程式差不多，只有一個大陷阱：乘或除以負數，不等號要轉向！', jj='poke'),
        O('畫在數線上：有等號的「小於等於」、「大於等於」用實心點，沒有等號用空心點。'),
        O('圓形圖的圓心角，等於 360 度乘上百分比。占 40%，就是 144 度。'),
        K('遇到負數就「轉身」，不等式好像在跳舞！', 'happy', emo='sparkle', exp=100),
    ], [('× ÷ 負數，不等號變向', '加減任何數都不用變向', '−2x > 6 → x < −3', 'sticker'),
        ('≤ ≥ 實心點　< > 空心點', '在數線上畫出解的範圍', 'x ≤ 7 → 7 畫實心點', 'pen'),
        ('圓心角 = 360° × 百分比', '圓形圖看比例', '占 40% → 360° × 40% = 144°', 'ballot')], [0, 1, 2])
    # ---------------- 八上
    level(3, '乘法公式・平方根・畢氏定理・因式分解・公式解')
    sheet(3, '八上 公式①：乘法公式', [
        K('乘法公式三兄弟，我老是搞混……', 'think', emo='sweat'),
        O('和的平方：a 加 b 的平方，等於 a 平方加 2ab 加 b 平方。把正方形切成四塊就看得出來！'),
        O('差的平方只差一個符號：中間的 2ab 變成減號，最後的 b 平方還是加。'),
        O('平方差：a 加 b 乘 a 減 b，中間兩項剛好抵消，只剩 a 平方減 b 平方。拿來速算超好用！'),
        K('三兄弟我分清楚了，考試一定「乘」勝追擊！', 'wow', emo='sparkle', exp=100),
    ], [('(a + b)² = a² + 2ab + b²', '和的平方：別忘了中間的 2ab', '101² = 10000 + 200 + 1 = 10201', 'wand'),
        ('(a − b)² = a² − 2ab + b²', '差的平方：中間變減號，b² 還是加', '99² = 10000 − 200 + 1 = 9801', 'wand'),
        ('(a + b)(a − b) = a² − b²', '平方差：中間項剛好消掉', '51 × 49 = 50² − 1² = 2499', 'gift')], [1, 2, 3])
    sheet(3, '八上 公式②：平方根與畢氏定理', [
        O('根號可以相乘：根號 2 乘根號 8，等於根號 16，就是 4。但是根號不能直接相加喔！', jj='poke'),
        O('畢氏定理：直角三角形兩股的平方和，等於斜邊的平方。3-4-5、5-12-13 這些組合要背起來。'),
        O('坐標上兩點的距離，就是把橫的差、直的差當兩股，用畢氏定理算斜邊！'),
        K('距離公式就是畢氏定理換了衣服！我「畢」定記得住！', 'happy', emo='idea', exp=100),
    ], [('√a × √b = √(ab)', '根號可以相乘（a、b ≥ 0），但不能直接相加', '√2 × √8 = √16 = 4', 'sun'),
        ('a² + b² = c²', '直角三角形：兩股平方和 = 斜邊平方', '3-4-5・5-12-13・8-15-17', 'ladder'),
        ('距離 = √[(x₁ − x₂)² + (y₁ − y₂)²]', '坐標兩點的距離，其實就是畢氏定理', '(0, 0) 到 (3, 4) 的距離是 5', 'chest')], [0, 1, 2])
    sheet(3, '八上 公式③：因式分解與一元二次方程式', [
        O('因式分解就是把乘開的式子拆回去。十字交乘：找兩個數，相乘是常數項、相加是 x 的係數。'),
        O('拆成兩個式子相乘等於 0，那其中一個一定是 0，答案就出來了。'),
        O('拆不開就用公式解！先算判別式 b 平方減 4ac：大於 0 有兩個解，等於 0 是重根，小於 0 就無解。'),
        K('公式解好長……不過背起來就「解」脫了！', 'happy', emo='sparkle', exp=100),
    ], [('x² + 5x + 6 = (x + 2)(x + 3)', '十字交乘：相乘得常數項、相加得一次項係數', '2 × 3 = 6　2 + 3 = 5', 'gift'),
        ('AB = 0 → A = 0 或 B = 0', '解一元二次方程式的關鍵', '(x + 2)(x + 3) = 0 → x = −2 或 −3', 'scissors'),
        ('x = [−b ± √(b² − 4ac)] ÷ 2a', '公式解：判別式 b² − 4ac 決定有幾個解', '> 0 兩解　= 0 重根　< 0 無解', 'wand')], [0, 1, 2])
    # ---------------- 八下
    level(4, '等差數列・等差級數・斜率・三角形・多邊形')
    sheet(4, '八下 公式①：等差數列與等差級數', [
        O('等差數列第 n 項：從首項出發，走 n 減 1 步，每步加一個公差。是 n 減 1，不是 n！', jj='poke'),
        O('等差級數用高斯的頭尾配對：首項加末項，乘項數，再除以 2。'),
        O('三個數成等差，中間那個就是兩邊的平均，叫做等差中項。'),
        K('等差數列就像每天進步一點點，「差」不多就能變很強！', 'happy', emo='idea', exp=100),
    ], [('aₙ = a₁ + (n − 1)d', '第 n 項 = 首項 + (n − 1) 個公差', '3, 7, 11, … 第 10 項 = 3 + 9 × 4 = 39', 'ladder'),
        ('Sₙ = n(a₁ + aₙ) ÷ 2', '和 = 項數 × (首項 + 末項) ÷ 2', '1 + 2 + … + 100 = 100 × 101 ÷ 2 = 5050', 'cans'),
        ('等差中項 b = (a + c) ÷ 2', 'a、b、c 成等差，b 是 a 和 c 的平均', '4, b, 10 → b = 7', 'coin')], [0, 1, 2])
    sheet(4, '八下 公式②：線型函數與斜率', [
        O('線型函數 y 等於 ax 加 b：b 是直線和 y 軸相交的地方，a 是斜率。'),
        O('斜率就是「y 的變化除以 x 的變化」。從 (1, 2) 到 (3, 8)，y 增加 6、x 增加 2，斜率是 3。'),
        O('斜率是正的，直線往右上升；是負的，往右下降；等於 0，就是一條水平線。'),
        K('斜率越大越陡，就像溜滑梯，越陡越刺激！', 'wow', emo='idea', exp=100),
    ], [('y = ax + b', 'a 是斜率，b 是 y 截距', '計程車：y = 25x + 85', 'taxi'),
        ('斜率 = (y₂ − y₁) ÷ (x₂ − x₁)', 'x 每增加 1，y 變化多少', '(1, 2)、(3, 8) → 斜率 = 6 ÷ 2 = 3', 'mountain'),
        ('a > 0 上升　a < 0 下降　a = 0 水平', 'a = 0 時 y = b，叫常數函數', 'y = 5 是一條水平線', 'car')], [0, 1, 2])
    sheet(4, '八下 公式③：三角形與多邊形', [
        O('三角形內角和 180 度；一個外角，等於不相鄰的兩個內角相加。'),
        O('全等判別五招：SSS、SAS、ASA、AAS、RHS。SSA 和 AAA 不能用，要小心！', jj='poke'),
        O('n 邊形可以切成 n 減 2 個三角形，內角和就是 n 減 2 乘 180 度。外角和不管幾邊形，都是 360 度！'),
        K('外角和永遠 360°，「邊」再多也不怕！', 'happy', emo='sparkle', exp=100),
    ], [('內角和 180°　外角 = 兩內對角和', '三角形最基本的角度關係', '兩內角 50°、60° → 外角 110°', 'scissors'),
        ('SSS　SAS　ASA　AAS　RHS', '全等五招；SSA、AAA 不能判全等', 'RHS：直角 + 斜邊 + 一股', 'pen'),
        ('n 邊形內角和 = (n − 2) × 180°', '外角和永遠是 360°', '正六邊形：720° ÷ 6 = 每個內角 120°', 'cake')], [0, 1, 2])
    # ---------------- 九上
    level(5, '相似形・圓周角・弧長扇形・三角形三心')
    sheet(5, '九上 公式①：相似形', [
        O('相似形：形狀一樣、大小不同。對應角相等，對應邊成比例，判別用 AA、SAS、SSS。'),
        O('邊長比是 a 比 b，面積比就是 a 平方比 b 平方，因為面積是兩個長度相乘。'),
        O('體積是三個長度相乘，所以體積比是 a 立方比 b 立方。'),
        K('長度、面積、體積，次方一路加一，「比」想像中簡單！', 'wow', emo='idea', exp=100),
    ], [('邊長比 a : b', '對應角相等、對應邊成比例', '判別：AA、SAS、SSS', 'tree'),
        ('面積比 a² : b²', '面積是兩個長度相乘，所以平方', '邊長比 2 : 3 → 面積比 4 : 9', 'pizza'),
        ('體積比 a³ : b³', '體積是三個長度相乘，所以立方', '邊長比 1 : 2 → 體積比 1 : 8', 'gift')], [0, 1, 2])
    sheet(5, '九上 公式②：圓', [
        O('圓周角是同弧所對圓心角的一半，所以直徑所對的圓周角一定是 90 度。'),
        O('切線和過切點的半徑一定垂直；從圓外一點畫兩條切線，兩條切線段一樣長。'),
        O('弧長和扇形面積，就是把整個圓按照角度切一塊：乘上圓心角除以 360 度。'),
        K('扇形就是披薩！切 60 度，就是六分之一個披薩～', 'happy', emo='heart', exp=100),
    ], [('圓周角 = 圓心角 ÷ 2', '同一段弧所對的角', '直徑所對的圓周角 = 90°', 'pizza'),
        ('切線 ⊥ 半徑', '圓外一點的兩條切線段等長', '切點和圓心的連線一定垂直切線', 'ball'),
        ('弧長 = 2πr × 圓心角 ÷ 360°', '扇形面積 = πr² × 圓心角 ÷ 360°', 'r = 6、圓心角 60° → 弧長 2π', 'pizza')], [0, 1, 2])
    sheet(5, '九上 公式③：三角形的三心', [
        O('外心是三條中垂線的交點，到三個頂點一樣遠。直角三角形的外心，剛好在斜邊中點。'),
        O('內心是三條角平分線的交點，到三個邊一樣遠。三角形面積，等於二分之一乘內切圓半徑乘周長。'),
        O('重心是三條中線的交點，把每條中線分成 2 比 1，還把三角形切成 6 塊一樣大的面積。'),
        K('外心看頂點、內心看邊、重心 2 比 1，我「心」裡有數了！', 'happy', emo='sparkle', exp=100),
    ], [('外心：中垂線交點', '到三頂點等距（外接圓圓心）', '直角三角形的外心在斜邊中點', 'shop'),
        ('內心：角平分線交點', '到三邊等距；面積 = ½ × r × 周長', 'r 是內切圓半徑', 'heart'),
        ('重心：中線交點', '中線分成 2 : 1；切出 6 塊等面積', '頂點到重心 : 重心到中點 = 2 : 1', 'coin')], [0, 1, 2])
    # ---------------- 九下
    level(6, '二次函數・頂點・機率・中位數・四分位距・立體')
    sheet(6, '九下 公式①：二次函數', [
        O('頂點式：y 等於 a 乘 x 減 h 的平方加 k，頂點就是 (h, k)。注意括號裡是「減」h！', jj='poke'),
        O('如果是一般式，頂點的 x 坐標是負 b 除以 2a，再代回去求 y。'),
        O('a 大於 0 開口向上，有最小值；a 小於 0 開口向下，有最大值。'),
        K('開口向上的拋物線像在微笑，數學也對我笑了！', 'happy', emo='heart', exp=100),
    ], [('y = a(x − h)² + k', '頂點 (h, k)，對稱軸 x = h', 'y = 2(x − 3)² + 1 → 頂點 (3, 1)', 'ball'),
        ('頂點 x = −b ÷ 2a', '一般式 y = ax² + bx + c 用這招找頂點', 'y = x² − 4x + 1 → x = 2', 'ball'),
        ('a > 0 開口向上　a < 0 開口向下', '|a| 越大，開口越窄', 'a > 0 有最小值，a < 0 有最大值', 'sun')], [0, 1, 2])
    sheet(6, '九下 公式②：機率與統計', [
        O('機率等於想要的結果數除以全部的結果數，一定在 0 到 1 之間。'),
        O('中位數要先排好順序，取最中間；資料有偶數個，就取中間兩個的平均。'),
        O('四分位距是第三四分位數減第一四分位數。畫成盒狀圖，盒子越長，中間的資料越分散。'),
        K('機率要算清楚，才不會錯失良「機」！', 'happy', emo='idea', exp=100),
    ], [('P = 想要的結果數 ÷ 全部結果數', '0 ≤ P ≤ 1', '擲骰子出現偶數：3/6 = 1/2', 'dice'),
        ('中位數：排好後最中間的數', '偶數個資料，取中間兩數的平均', '2, 4, 7, 9 → (4 + 7) ÷ 2 = 5.5', 'ballot'),
        ('四分位距 = Q₃ − Q₁', '盒狀圖：最小、Q₁、中位數、Q₃、最大', '盒子越長，中間資料越分散', 'chest')], [0, 1, 2])
    sheet(6, '九下 公式③：柱體與錐體', [
        O('柱體體積就是底面積乘高。圓柱的底面積是 πr 平方。'),
        O('錐體只有同底同高柱體的三分之一，所以要多乘一個三分之一。'),
        O('圓柱表面積：上下兩個圓，加上側面。側面攤開是長方形，長就是底圓的周長。'),
        K('三分之一千萬別忘了，不然就「錐」心了！', 'sad', emo='sweat', exp=100),
    ], [('柱體體積 = 底面積 × 高', '角柱、圓柱都適用', '圓柱：V = πr²h', 'cans'),
        ('錐體體積 = 1/3 × 底面積 × 高', '同底同高，錐體是柱體的 1/3', '圓錐：V = 1/3 × πr²h', 'icecream'),
        ('圓柱表面積 = 2πr² + 2πrh', '兩個底圓 + 攤開的長方形側面', '側面的長 = 底圓周長 2πr', 'cans')], [0, 1, 2])
    # ---------------- 結尾
    sheet(7, '總複習：讀公式的三個祕訣', [
        O('三年的公式都複習完了！最後送你三個讀公式的祕訣。', jj='love'),
        O('第一，懂原理不死背：知道公式怎麼來的，就算忘了也推得出來。'),
        O('第二，自己動手寫一張公式卡，考前拿出來看一遍。'),
        O('第三，每天練一點，把寫錯的題目整理成錯題本。'),
        K('公式全收集！會考，我準備好了！', 'happy', emo='sparkle', sfx='fanfare', exp=500),
    ], [('懂原理，不死背', '每個公式都問自己「為什麼」', '忘了也能自己推出來', 'heart'),
        ('自己寫一張公式卡', '用自己的話寫解釋和例子', '考前十分鐘看一遍', 'notebook'),
        ('每天練一點', '寫錯的題目整理成錯題本', '一天一頁，積少成多', 'pen')], [1, 2, 3])


def build_formula():
    global TITLE, END, OUTNAME
    TITLE = ('國中數學', '公式總整理', '七上 → 九下　重點公式＋解釋＋例題')
    END = ('公式全收集！', '會考加油，你一定可以的！', '把影片存起來，考前再看一次！')
    OUTNAME = '國中數學公式總整理.mp4'
    SCENES.append(dict(kind='title', region=0, dur=4.5))
    talk(0, '序章：公式總整理', [
        K('啾啾！會考快到了，七上到九下的公式好多，我全部混在一起了……', 'sad', emo='sweat'),
        O('啾！今天我們不闖關，專心整理「公式」！每個公式都有解釋和例子。', jj='happy'),
        O('從七上一路到九下，總共六個學期。看完這支，公式卡就收集完成！'),
        K('好！公式們，通通到碗裡來！', 'happy', emo='sparkle'),
    ], b_intro)
    formula_scenes()
    SCENES.append(dict(kind='end', region=7, dur=5.0))


def build(part):
    global TITLE, END, BOSS, OUTNAME
    SCENES.clear()
    if part == 'formula':
        build_formula()
        return
    if part == 'all':
        SCENES.append(dict(kind='title', region=0, dur=4.5))
        talk(0, '序章：數學王國', [
            K('唉……明年就要會考了，國中數學三年的考點那麼多，我根本不知道從哪裡開始……', 'sad', emo='sweat'),
            O('啾！別擔心～我是啾啾，跟我走一趟數學王國，考點一網打盡！', jj='happy'),
            O('六個關卡，從七上一路到九下。每一關都有重點筆記和隨堂測驗喔！'),
            K('好！出發吧！', 'happy', emo='sparkle'),
        ], b_intro)
        for r in range(1, 7):
            level(r, SEMS[r]['topics'])
            SEMS[r]['fn'](True)
        talk(7, '終章：會考魔王', [
            O('芋芋，你已經走完整個數學王國……小心！會考魔王出現了！', jj='poke'),
            K('我不怕！負數、因數、科學記號、方程式、坐標、比例、不等式！', 'wow', sfx='hit'),
            K('乘法公式、畢氏定理、因式分解、數列、函數、三角形！', 'wow', sfx='hit'),
            K('相似形、圓、三心、拋物線、機率、立體圖形！全部收下！', 'wow', sfx='hit'),
            O('魔王被打倒了！最後送你三個祕訣：懂原理不死背、整理錯題本、每天練一點。', sfx='fanfare', exp=500, jj='love'),
            K('會考，我準備好了！大家一起加油！', 'happy', emo='sparkle'),
        ], b_boss, music=7)
        SCENES.append(dict(kind='end', region=7, dur=5.0))
        return
    r = PART_SEM[part]
    m = SEMS[r]
    TITLE = (m['full'], m['place'] + '大冒險', m['topics'])
    END = (m['g'] + '通關！', f'獲得「{m["g"]}通關證」！', m['nxt'])
    BOSS = (m['place'] + '魔王 HP', m['g'])
    OUTNAME = f'{m["g"]}數學考點大冒險.mp4'
    SCENES.append(dict(kind='title', region=r, dur=4.5))
    talk(r, '開場：' + m['place'], m['intro'], make_map(m['full'], ' '.join(m['place']), m['names'], '學會考點、答對測驗 → 拿經驗值！'))
    m['fn'](False)
    kw = m['boss']
    last = '國中數學全破關！會考，我準備好了！' if r == 6 else f'{m["g"]}我搞定了！我們下一集見！'
    talk(r, '關底：' + m['place'] + '魔王', [
        O(f'芋芋，{m["place"]}的出口到了……小心！魔王擋住去路了！', jj='poke'),
        K('我不怕！' + kw[0], 'wow', sfx='hit'),
        K(kw[1], 'wow', sfx='hit'),
        K(kw[2] + '全部收下！', 'wow', sfx='hit'),
        O('魔王被打倒了！送你三個祕訣：懂原理不死背、整理錯題本、每天練一點。', sfx='fanfare', exp=500, jj='love'),
        K(last, 'happy', emo='sparkle'),
    ], b_boss, music=7)
    SCENES.append(dict(kind='end', region=r, dur=5.0))


# ================================================================ 七下 單集版

def b_lines(img, d, T, B):
    ox, oy, u = 200, 420, 40
    for k in range(-2, 8):
        d.line([(ox + k * u, oy - 6 * u), (ox + k * u, oy + 2 * u)], fill=(244, 230, 236), width=1)
    for k in range(-2, 7):
        d.line([(ox - 2 * u, oy - k * u), (ox + 7 * u, oy - k * u)], fill=(244, 230, 236), width=1)
    d.line([(ox - 2 * u, oy), (ox + 7.3 * u, oy)], fill=CW, width=3)
    d.line([(ox, oy + 2 * u), (ox, oy - 6.3 * u)], fill=CW, width=3)
    txt(d, ox + 7.4 * u, oy - 12, 'x', 22, CW)
    txt(d, ox + 8, oy - 6.6 * u, 'y', 22, CW)
    txt(d, ox - 22, oy + 2, 'O', 20, CW)

    def P(x, y):
        return (ox + x * u, oy - y * u)
    Wt(d, T, B[0] + 0.3, 540, 160, 'x + y = 4', 36, CY)
    sols = [(0, 4), (1, 3), (2, 2), (3, 1), (4, 0)]
    if T >= B[1]:
        Wt(d, T, B[1] + 0.4, 540, 220, 'x：0　1　2　3　4', 28, CW)
        Wt(d, T, B[1] + 1.4, 540, 260, 'y：4　3　2　1　0', 28, CW)
        for k, (a, b) in enumerate(sols):
            if T >= B[1] + 2.0 + k * 0.5:
                dot(d, *P(a, b), 8, CY)
    if T >= B[2]:
        p = ease(prog(T, B[2] + 0.3, 1.0))
        a0, a1 = P(-1, 5), P(6, -2)
        d.line([a0, (a0[0] + (a1[0] - a0[0]) * p, a0[1] + (a1[1] - a0[1]) * p)], fill=CY, width=4)
        for (a, b) in sols:
            dot(d, *P(a, b), 8, CY)
        Wt(d, T, B[2] + 1.0, 540, 320, '點連起來 → 一條直線', 28, CG)
    if T >= B[3]:
        Wt(d, T, B[3] + 0.4, 540, 380, 'x − y = 2', 32, CP)
        p = ease(prog(T, B[3] + 1.2, 1.0))
        a0, a1 = P(0, -2), P(7, 5)
        d.line([a0, (a0[0] + (a1[0] - a0[0]) * p, a0[1] + (a1[1] - a0[1]) * p)], fill=CP, width=4)
        if T >= B[3] + 2.5:
            c = P(3, 1)
            rr = 12 + 6 * abs(math.sin(T * 5))
            d.ellipse([c[0] - rr, c[1] - rr, c[0] + rr, c[1] + rr], outline=CW, width=3)
            dot(d, *c, 7, CW)
            Wt(d, T, B[3] + 2.6, 540, 440, '交點 (3, 1) = 聯立的解', 26, CY)
    if len(B) > 4 and T >= B[4]:
        c = P(3, 1)
        for k in range(3):
            ph = (T - B[4]) * 0.8 + k / 3
            icon(d, 'heart', c[0] + 30 * math.sin(ph * 6 + k), c[1] - 20 - (ph % 1) * 70, 0.5 + 0.2 * k)


def b_ineq(img, d, T, B):
    Wt(d, T, B[0] + 0.3, 70, 150, '100 元：筆 15 元 + 貼紙 12 元 × x 張', 28, CW)
    if T >= B[0] + 0.8:
        icon(d, 'coin', 690, 205, 1.1, label='100')
        icon(d, 'pen', 772, 205, 1.1)
        icon(d, 'sticker', 850, 205, 1.0)
    Wt(d, T, B[1] + 0.4, 70, 210, '15 + 12x ≤ 100', 38, CY)
    Wt(d, T, B[1] + 2.6, 430, 222, '「不超過」→ ≤', 26, GRAY)
    Wt(d, T, B[2] + 0.4, 70, 275, '12x ≤ 85', 32, CW)
    Wt(d, T, B[2] + 1.8, 70, 320, 'x ≤ 7.08…', 32, CW)
    Wt(d, T, B[3] + 1.2, 290, 320, '→ 最多買 7 張', 32, CG)
    B = B[:3] + B[4:]
    if T >= B[3]:
        y = 410
        p = ease(prog(T, B[3] + 0.3, 0.6))
        d.line([(90, y), (90 + 770 * p, y)], fill=CW, width=3)
        for k in range(11):
            x = 115 + k * 70
            if x <= 90 + 770 * p:
                d.line([(x, y - 9), (x, y + 9)], fill=CW, width=3)
                txt(d, x, y + 14, str(k), 20, CY if k == 7 else CW, 'm')
        if T >= B[3] + 1.0:
            q = ease(prog(T, B[3] + 1.0, 0.8))
            x7 = 115 + 7 * 70
            d.line([(x7, y - 26), (x7 - (x7 - 100) * q, y - 26)], fill=CG, width=6)
            if q >= 1:
                d.polygon([(92, y - 26), (106, y - 35), (106, y - 17)], fill=CG)
            d.line([(x7, y - 26), (x7, y)], fill=CG, width=3)
            dot(d, x7, y - 26, 10, CG)
        if T >= B[3] + 2.4:
            dot(d, 90, 478, 9, CW)
            Wt(d, T, B[3] + 2.4, 108, 466, '≤ ≥ 實心（包含）', 22, CW)
            d.ellipse([371, 469, 389, 487], outline=CW, width=3)
            Wt(d, T, B[3] + 3.2, 398, 466, '< > 空心（不包含）', 22, CW)
        Wt(d, T, B[3] + 4.4, 640, 275, '÷ 負數 → 變向！', 28, CR)


STATS = [('動物園', 12, (60, 140, 200)), ('科博館', 8, (150, 110, 60)), ('遊樂園', 16, (210, 90, 120)), ('海生館', 4, (90, 170, 110))]


def b_stats(img, d, T, B):
    Wt(d, T, B[0] + 0.3, 70, 150, '校外教學投票結果？', 28, CW)
    if T >= B[1]:
        rows = [('地點', '票數', None)] + [(n, str(v), c) for n, v, c in STATS] + [('合計', '40', None)]
        for k, (n, v, c) in enumerate(rows):
            t0 = B[1] + 0.4 + k * 0.5
            if T < t0:
                continue
            y = 205 + k * 44
            if c:
                d.rectangle([62, y + 6, 78, y + 22], fill=c)
            txt(d, 86, y, n, 26, CY if k in (0, 5) else CW)
            txt(d, 260, y, v, 26, CY if k in (0, 5) else CW, 'r')
            if k in (0, 4):
                d.line([(60, y + 38), (275, y + 38)], fill=GRAY, width=2)
    if T >= B[2]:
        base_y = 480
        p = ease(prog(T, B[2] + 0.3, 1.0))
        d.line([(320, base_y), (590, base_y)], fill=CW, width=3)
        for k, (n, v, c) in enumerate(STATS):
            x = 340 + k * 62
            h = v * 12 * p
            d.rectangle([x, base_y - h, x + 40, base_y], fill=c)
            txt(d, x + 20, base_y + 6, n[0], 20, CW, 'm')
            if p >= 1:
                txt(d, x + 20, base_y - h - 26, str(v), 20, CW, 'm')
        Wt(d, T, B[2] + 0.6, 455, 228, '長條圖：比多少', 22, CY, 'm')
        if T >= B[2] + 2.6:
            cx, cy, r = 745, 380, 95
            q = prog(T, B[2] + 2.6, 1.2)
            a = -90
            hi = T >= B[3] + 1.0
            for n, v, c in STATS:
                sweep = 360 * v / 40
                end = min(a + sweep, -90 + 360 * q)
                if end > a:
                    off = 14 if (hi and n == '遊樂園') else 0
                    m = math.radians(a + sweep / 2)
                    ccx, ccy = cx + off * math.cos(m), cy + off * math.sin(m)
                    d.pieslice([ccx - r, ccy - r, ccx + r, ccy + r], a, end, fill=c, outline=BOARD, width=2)
                a += sweep
            Wt(d, T, B[2] + 3.0, 745, 245, '圓形圖：看比例', 22, CY, 'm')
            Wt(d, T, B[2] + 4.0, 745, 488, '折線圖：看變化趨勢', 20, GRAY, 'm')
            if hi:
                m = math.radians(-90 + 360 * 20 / 40 + 360 * 8 / 40)
                txt(d, cx + 52 * math.cos(m), cy + 52 * math.sin(m) - 12, '144°', 22, CW, 'm', stroke=2, sfill=(255, 255, 255))
    Wt(d, T, B[3] + 0.4, 330, 150, '16 ÷ 40 = 40%', 26, CY)
    Wt(d, T, B[3] + 2.4, 570, 150, '360° × 40% = 144°', 26, CG)


# ================================================================ 趣味強化：表情、選擇題、重點卡

def draw_emote(d, kind, x, y, t, lt):
    q = back(prog(lt, 0.15, 0.35))
    if q <= 0:
        return
    if kind == 'sweat':
        yy = y + min(lt, 1.5) * 10
        d.polygon([(x, yy - 18 * q), (x - 9 * q, yy), (x + 9 * q, yy)], fill=(120, 200, 255))
        d.ellipse([x - 9 * q, yy - 8 * q, x + 9 * q, yy + 10 * q], fill=(120, 200, 255))
    elif kind == 'sparkle':
        for k, (dx, dy, ph) in enumerate(((0, 0, 0), (34, 26, 1.5), (-20, 34, 3))):
            s = (10 + 6 * math.sin(t * 8 + ph)) * q
            cx, cy = x + dx, y + dy
            d.polygon([(cx, cy - s * 1.6), (cx + s * 0.35, cy - s * 0.35), (cx + s * 1.6, cy), (cx + s * 0.35, cy + s * 0.35),
                       (cx, cy + s * 1.6), (cx - s * 0.35, cy + s * 0.35), (cx - s * 1.6, cy), (cx - s * 0.35, cy - s * 0.35)], fill=YEL, outline=INK)
    elif kind == 'idea':
        r = 18 * q
        for k in range(8):
            a = math.radians(k * 45 + 22)
            d.line([(x + (r + 6) * math.cos(a), y + (r + 6) * math.sin(a)), (x + (r + 14 + 3 * math.sin(t * 10)) * math.cos(a), y + (r + 14 + 3 * math.sin(t * 10)) * math.sin(a))], fill=YEL, width=3)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 236, 120), outline=INK, width=3)
        d.rectangle([x - 8 * q, y + r - 2, x + 8 * q, y + r + 10 * q], fill=(170, 170, 180))
    elif kind == 'heart':
        yy = y - min(lt, 2) * 12
        s = 12 * q * (1 + 0.1 * math.sin(t * 10))
        d.ellipse([x - 2 * s, yy - s, x, yy + s], fill=CR)
        d.ellipse([x, yy - s, x + 2 * s, yy + s], fill=CR)
        d.polygon([(x - 2 * s + 1, yy + 0.3 * s), (x + 2 * s - 1, yy + 0.3 * s), (x, yy + 2.2 * s)], fill=CR)
    elif kind == 'anger':
        s = 16 * q * (1 + 0.15 * math.sin(t * 14))
        for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            d.arc([x + sx * s * 0.4 - s * 0.6, y + sy * s * 0.4 - s * 0.6, x + sx * s * 0.4 + s * 0.6, y + sy * s * 0.4 + s * 0.6],
                  {(-1, -1): 0, (1, -1): 90, (1, 1): 180, (-1, 1): 270}[(sx, sy)], {(-1, -1): 90, (1, -1): 180, (1, 1): 270, (-1, 1): 360}[(sx, sy)], fill=CR, width=4)
    elif kind == 'shock':
        for k in range(7):
            a = math.radians(-160 + k * 23)
            r1, r2 = 50, 50 + 22 * q
            d.line([(x - 60 + r1 * math.cos(a), y + 70 + r1 * math.sin(a)), (x - 60 + r2 * math.cos(a), y + 70 + r2 * math.sin(a))], fill=INK, width=4)


def make_mcq(q_lines, opts, think_i, pick_i, picked, correct, reveal_i, explain='', pick_at=1.6, res_at=2.4):
    def f(img, d, T, B):
        for k, (s, sz) in enumerate(q_lines):
            Wt(d, T, B[think_i - 1] + 0.3 + k * 0.8, 465, 145 + k * (sz + 12), s, sz, CY, 'm')
        top = 145 + sum(sz + 12 for _, sz in q_lines) + 18
        boxes = []
        for k in range(4):
            x0 = 70 + (k % 2) * 410
            y0 = top + (k // 2) * 92
            boxes.append((x0, y0, x0 + 380, y0 + 76))
        t_res = B[pick_i] + res_at
        t_rev = B[reveal_i] + 0.3
        for k, (box, s) in enumerate(zip(boxes, opts)):
            t0 = B[think_i - 1] + 1.0 + k * 0.25
            if T < t0:
                continue
            q = back(prog(T, t0, 0.3))
            cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
            hw, hh = (box[2] - box[0]) / 2 * q, (box[3] - box[1]) / 2 * q
            fill = (255, 240, 244)
            if T >= t_res and k == picked:
                fill = (205, 240, 215) if picked == correct else (255, 205, 212)
            if T >= t_rev and k == correct:
                fill = (205, 240, 215)
            d.rounded_rectangle([cx - hw, cy - hh, cx + hw, cy + hh], 18, fill=fill, outline=INK, width=3)
            if B[pick_i] + pick_at <= T and k == picked:
                w = 4 + int(3 * abs(math.sin(T * 8))) if T < t_res else 5
                d.rounded_rectangle([box[0] - 4, box[1] - 4, box[2] + 4, box[3] + 4], 16, outline=CY, width=w)
            if q >= 0.99:
                d.ellipse([box[0] + 16, cy - 22, box[0] + 60, cy + 22], fill=PINK, outline=INK, width=3)
                txt(d, box[0] + 38, cy - 15, 'ABCD'[k], 26, (255, 255, 255), 'm')
                txt(d, box[0] + 76, cy - 18, s, 34, CW)
                if (T >= t_res and k == picked) or (T >= t_rev and k == correct):
                    if k == correct:
                        check(d, box[2] - 52, cy - 16, 32, CG)
                    else:
                        cross(d, box[2] - 50, cy - 15, 30, CR)
        if B[think_i] <= T < B[think_i + 1]:
            lt = T - B[think_i]
            cx, cy = 465, top + 215
            d.ellipse([cx - 32, cy - 32, cx + 32, cy + 32], outline=(248, 226, 234), width=7)
            d.arc([cx - 32, cy - 32, cx + 32, cy + 32], -90, -90 + 360 * (1 - clamp(lt / 5.0)), fill=CP, width=7)
            n = max(1, 5 - int(lt))
            txt(d, cx, cy - 20, str(n), 34, CW, 'm')
        if explain:
            Wt(d, T, B[reveal_i] + 1.0, 465, top + 196, explain, 28, CG, 'm', bg=True)
    return f


def render_punch(sc, T):
    r = sc['region']
    img = Image.new('RGB', (W, H), acc(r, 0.55))
    d = ImageDraw.Draw(img)
    rot = T * 18
    for k in range(18):
        a0 = math.radians(rot + k * 20)
        a1 = math.radians(rot + k * 20 + 10)
        d.polygon([(640, 380), (640 + 1200 * math.cos(a0), 380 + 1200 * math.sin(a0)), (640 + 1200 * math.cos(a1), 380 + 1200 * math.sin(a1))], fill=acc(r, 0.75))
    rnd = random.Random(r + 50)
    for _ in range(16):
        x, y = rnd.uniform(0, W), (rnd.uniform(0, H) - T * 30) % H
        icon(d, 'heart', x, y, rnd.uniform(0.3, 0.6), color=(255, 255, 255))
    q = back(prog(T, 0.15, 0.45))
    if q > 0:
        hw, hh = 500 * q, 190 * q
        d.rounded_rectangle([640 - hw + 10, 390 - hh + 12, 640 + hw + 10, 390 + hh + 12], 40, fill=acc(r, 0.2))
        d.rounded_rectangle([640 - hw, 390 - hh, 640 + hw, 390 + hh], 40, fill=BOARD, outline=INK, width=6)
    if q >= 0.98:
        tp = back(prog(T, 0.5, 0.35))
        if tp > 0:
            x0 = 120
            tg = sc.get('tag', '重點筆記！')
            tw = max(300, len(tg) * 40 + 80)
            d.rounded_rectangle([x0, 160, x0 + tw * tp, 222], 31, fill=CY, outline=INK, width=4)
            if tp > 0.9:
                txt(d, x0 + tw / 2, 168, tg, 38, (255, 255, 255), 'm')
        icon(d, sc.get('icon', 'sticker'), 1048, 232 + 5 * math.sin(T * 4), 1.5)
        lines = sc['lines']
        for k, s_ in enumerate(lines):
            t0 = 0.7 + k * 0.45
            if T < t0:
                continue
            n = int((T - t0) * 40) + 1
            if k == 0:
                txt(d, 640, 245, s_[:n], 58, CY, 'm', stroke=0)
            else:
                y = 330 + (k - 1) * 70
                full = text_w(s_, 40)
                txt(d, 640 - full / 2, y, s_[:n], 40, INK)
        for k in range(10):
            a = math.radians(k * 36 + T * 40)
            rr = 560 + 20 * math.sin(T * 3 + k)
            x, y = 640 + rr * math.cos(a), 390 + rr * 0.42 * math.sin(a)
            star(d, x, y, 12 + 5 * math.sin(T * 9 + k), YEL, outline=INK, w=2)
    kid(d, 150, 620 - abs(math.sin(T * 6)) * 10, 0.62, T, False, 'wow')
    jiujiu(img, 1140, 712, 175, T, 'happy')
    draw_emote(d, 'sparkle', 200, 540, T, T)
    return img


def iris(img, T, dur):
    if T < 0.3:
        rad = ease(T / 0.3) * 760
    elif T > dur - 0.25:
        rad = ease((dur - T) / 0.25) * 760
    else:
        return img
    mask = Image.new('L', (W, H), 0)
    ImageDraw.Draw(mask).ellipse([640 - rad, 360 - rad, 640 + rad, 360 + rad], fill=255)
    return Image.composite(img, Image.new('RGB', (W, H), (255, 190, 206)), mask)


# ---------------------------------------------------------------- timing


VOICE = os.environ.get('VOICE', '1') == '1'


def voice_prep():
    if not VOICE:
        return
    import vo
    for sc in SCENES:
        if sc['kind'] == 'talk':
            for b in sc['beats']:
                b['vo'] = vo.clip(b['sp'], b['text'])
                b['vo_len'] = vo.length(b['vo'])
        elif sc['kind'] == 'punch':
            sc['vo'] = vo.clip('O', sc['lines'][0] + '，' + sc['tag'])
            sc['vo_len'] = vo.length(sc['vo'])
            sc['dur'] = max(sc['dur'], 0.9 + sc['vo_len'] + 0.9)


def beat_dur(b):
    if 'dur' in b:
        return max(b['dur'], b.get('vo_len', 0) + 0.8)
    if 'vo_len' in b:
        return max(0.9 + len(b['text']) / 22, 0.15 + b['vo_len'] + 0.55)
    return 1.0 + len(b['text']) / 8.5


EXP_EV = []


def layout():
    t = 0.0
    for sc in SCENES:
        if sc['kind'] == 'talk':
            B, s = [], 0.4
            for b in sc['beats']:
                B.append(s)
                s += beat_dur(b)
            sc['B'] = B
            sc['dur'] = s + 0.6
        sc['frames'] = int(round(sc['dur'] * FPS))
        sc['start'] = t
        if sc['kind'] == 'talk':
            st = sc.get('stamp')
            if st and (len(st) < 3 or st[2] == '必考！'):
                EXP_EV.append((t + sc['B'][st[0]] + st[1] + 0.3, 100))
            for b, t0 in zip(sc['beats'], sc['B']):
                if b.get('exp'):
                    EXP_EV.append((t + t0 + 0.5, b['exp']))
        t += sc['frames'] / FPS
    return t


build(PART)
voice_prep()
TOTAL = layout()

# ---------------------------------------------------------------- frame rendering
_wrap_cache = {}


def topbar(d, sc, gT):
    r = sc['region']
    g, nm = REG[r][0], REG[r][1]
    lab = f'{g}・{nm}' if (r in (0, 7) or PART != 'all') else f'LEVEL {r}・{g}・{nm}'
    txt(d, 24, 12, lab, 26, CW)
    x0, x1 = 860, 1250
    d.rounded_rectangle([x0, 17, x1, 39], 11, fill=(255, 240, 244), outline=INK, width=3)
    p = clamp(gT / TOTAL)
    if p > 0.02:
        d.rounded_rectangle([x0 + 3, 20, x0 + 3 + (x1 - x0 - 6) * p, 36], 8, fill=PINK)
        icon(d, 'heart', x0 + 3 + (x1 - x0 - 6) * p, 26, 0.6, color=CY)
    txt(d, x0 - 10, 14, '進度', 20, CW, 'r')
    if True:
        ex = sum(a for t, a in EXP_EV if t <= gT)
        d.rounded_rectangle([600, 10, 760, 44], 17, fill=CY)
        txt(d, 680, 13, f'EXP {ex}', 24, (255, 255, 255), 'm')


def render_talk(sc, T):
    r = sc['region']
    img = base(r).copy()
    d = ImageDraw.Draw(img)
    topbar(d, sc, sc['start'] + T)
    hw_ = text_w(sc['header'], 28)
    d.rounded_rectangle([44, 80, 44 + hw_ + 36, 120], 20, fill=PINKL)
    txt(d, 62, 85, sc['header'], 28, CW)
    B = sc['B']
    Bb = [B[j] for j in sc['bmap']] if sc.get('bmap') else B
    sc['board'](img, d, T, Bb)
    if sc.get('stamp'):
        st = sc['stamp']
        draw_stamp(img, T, B[st[0]] + st[1], st[2] if len(st) > 2 else '必考！')
    i = max(k for k in range(len(B)) if B[k] <= T) if T >= B[0] else 0
    b = sc['beats'][i]
    lt = max(0.0, T - B[i])
    text = b['text']
    key = text
    if key not in _wrap_cache:
        _wrap_cache[key] = wrap(text, 32, 1170)
    lines = _wrap_cache[key]
    n = int(lt * 22) + 1 if T >= B[0] else 0
    typing = n < len(text)
    sp = b['sp']
    talking = (0.15 <= lt < 0.15 + b['vo_len']) if b.get('vo_len') and sp != 'N' else typing
    c1 = REG[r][2][0]
    glow = (255, 226, 234)
    oy = 190 - (abs(math.sin(T * 7)) * 6 if sp == 'O' and talking else 0)
    ky = 425 - (abs(math.sin(T * 7)) * 8 if sp == 'K' and talking else 0)
    if sp == 'O' and T >= B[0]:
        d.ellipse([1085 - 130, 180 - 115, 1085 + 130, 180 + 115], fill=glow)
    if sp == 'K':
        d.ellipse([1085 - 115, 425 - 105, 1085 + 115, 425 + 105], fill=glow)
    jst = b.get('jj') or {'anger': 'poke', 'shock': 'poke', 'sweat': 'shy'}.get(b.get('emo_o'), 'idle')
    if sp == 'O' and jst == 'idle' and not talking:
        jst = 'point'
    jiujiu(img, 1085, oy + 118, 235, T, jst, sp == 'O' and talking and jst == 'idle')
    mood = b.get('mood', 'normal') if sp in ('K', 'N') else ('happy' if i > 0 and sc['beats'][i - 1]['sp'] == 'K' else 'normal')
    mood = b.get('kid_mood', mood)
    kid(d, 1085, ky, 0.95, T + 1.3, sp == 'K' and talking, mood)
    if b.get('emo') and T >= B[0]:
        draw_emote(d, b['emo'], 1150, ky - 70, T, lt)
    if b.get('emo_o') and T >= B[0]:
        draw_emote(d, b['emo_o'], 1185, oy - 70, T, lt)
    gT = sc['start'] + T
    for t_e, a in EXP_EV:
        if t_e <= gT < t_e + 1.4:
            p = prog(gT, t_e, 1.4)
            txt(d, 1085, 300 - 60 * ease(p), f'+{a} EXP', 34, CY, 'm', stroke=3, sfill=(255, 255, 255))
    # dialog
    if sp in ('O', 'K'):
        name, col = ('啾啾', CY) if sp == 'O' else ('芋芋', (170, 140, 225))
        w = text_w(name, 26) + 40
        d.rounded_rectangle([44, 530, 44 + w, 570], 20, fill=col, outline=INK, width=3)
        txt(d, 44 + w / 2, 535, name, 26, (255, 255, 255), 'm')
        tc = INK
    else:
        tc = GRAY
    left = n
    for li, line in enumerate(lines[:3]):
        if left <= 0:
            break
        txt(d, 62, 584 + li * 42, line[:left], 32, tc)
        left -= len(line)
    if not typing and T >= B[0] and int(T * 2) % 2 == 0 and i < len(B) - 1:
        icon(d, 'heart', 1230, 684, 0.45, color=PINK)
    fx_ = b.get('sfx')
    if fx_ in ('buzz', 'hit', 'ding'):
        at = b.get('sfx_at', 1.0 if fx_ == 'hit' else 0.1)
        dt = lt - at
        if fx_ in ('buzz', 'hit') and 0 <= dt < 0.45:
            amp = 12 * (1 - dt / 0.45)
            img2 = Image.new('RGB', (W, H), (0, 0, 0))
            img2.paste(img, (int(math.sin(dt * 90) * amp), int(math.cos(dt * 70) * amp * 0.5)))
            img = img2
            if fx_ == 'buzz':
                img = Image.blend(img, Image.new('RGB', (W, H), (200, 30, 40)), 0.18 * (1 - dt / 0.45))
        if fx_ == 'ding' and 0 <= dt < 0.3:
            img = Image.blend(img, Image.new('RGB', (W, H), (255, 255, 255)), 0.4 * (1 - dt / 0.3))
    return img


def floaters(d, T, r):
    rnd = random.Random(r)
    syms = list('+−×÷=π√∠△') + ['x²', '1/2', 'y']
    for k in range(30):
        x = rnd.uniform(0, W)
        sp = rnd.uniform(20, 55)
        y = (rnd.uniform(0, H + 100) - T * sp) % (H + 100) - 50
        kind = rnd.random()
        if kind < 0.35:
            icon(d, 'heart', x, y, rnd.uniform(0.4, 0.9), color=acc(r, 0.35))
        elif kind < 0.55:
            star(d, x, y, rnd.uniform(8, 16), (255, 255, 255))
        else:
            txt(d, x, y, rnd.choice(syms), rnd.randint(26, 54), acc(r, 0.25))


def sticker_text(d, x, y, s, size, fill=None):
    txt(d, x, y, s, size, fill or CY, 'm', stroke=max(3, size // 12), sfill=(255, 255, 255))


def render_level(sc, T):
    r = sc['region']
    c1, c2 = REG[r][2]
    img = gradient(c1, c2)
    d = ImageDraw.Draw(img)
    floaters(d, T, r)
    p = ease(prog(T, 0.0, 0.7))
    x = 640 - (1 - p) * 1000
    if sc['kind'] == 'level':
        sticker_text(d, x, 140, f'LEVEL {r}', 110, acc(r, -0.0))
        q = back(prog(T, 0.5, 0.6))
        if q > 0:
            sticker_text(d, 640, 290, f'{REG[r][0]}　「{REG[r][1]}」', max(8, int(72 * q)))
        n = int(max(0, T - 1.1) * 22)
        if n:
            w_ = text_w(sc['topics'], 32) + 50
            d.rounded_rectangle([640 - w_ / 2, 412, 640 + w_ / 2, 464], 26, fill=(255, 255, 255), outline=INK, width=3)
        txt(d, 640, 420, sc['topics'][:n], 32, INK, 'm')
        jiujiu(img, 1130, 690 - abs(math.sin(T * 6)) * 14, 170, T, 'happy')
        kid(d, 990, 615 - abs(math.sin(T * 6 + 1)) * 14, 0.6, T, False, 'happy')
    elif sc['kind'] == 'title':
        q = back(prog(T, 0.1, 0.7))
        sticker_text(d, 640, 110, TITLE[0], max(8, int(100 * q)), acc(r) if r else CP)
        q2 = back(prog(T, 0.6, 0.7))
        sticker_text(d, 640, 250, TITLE[1], max(8, int(120 * q2)))
        n = int(max(0, T - 1.3) * 18)
        if n:
            w_ = text_w(TITLE[2], 34) + 50
            d.rounded_rectangle([640 - w_ / 2, 425, 640 + w_ / 2, 480], 27, fill=(255, 255, 255), outline=INK, width=3)
        txt(d, 640, 433, TITLE[2][:n], 34, INK, 'm')
        jiujiu(img, 380, 700 - abs(math.sin(T * 5)) * 12, 200, T, 'happy')
        kid(d, 910, 600 - abs(math.sin(T * 5 + 1)) * 12, 0.7, T, False, 'happy')
    else:
        q = back(prog(T, 0.2, 0.7))
        sticker_text(d, 640, 150, END[0], max(8, int(110 * q)))
        n = int(max(0, T - 1.0) * 18)
        sticker_text(d, 640, 320, END[1][:n], 48, acc(r) if r else CP)
        n2 = int(max(0, T - 2.6) * 18)
        txt(d, 640, 410, END[2][:n2], 32, INK, 'm')
        jiujiu(img, 420, 705 - abs(math.sin(T * 5)) * 12, 200, T, 'love')
        kid(d, 860, 610 - abs(math.sin(T * 5 + 1)) * 12, 0.7, T, False, 'happy')
        for k in range(14):
            a = k * 0.45 + T * 0.8
            icon(d, 'heart', 640 + 560 * math.cos(a) * ((k % 3) * 0.15 + 0.7), 360 + 300 * math.sin(a * 1.3), 0.5, color=PINK)
    return img


def render(sc, T):
    if sc['kind'] == 'talk':
        img = render_talk(sc, T)
    elif sc['kind'] == 'punch':
        img = render_punch(sc, T)
    else:
        img = render_level(sc, T)
    img = iris(img, T, sc['frames'] / FPS)
    return img


def render_scene(i):
    sc = SCENES[i]
    out = f'{WORK}/seg_{i:03d}.mp4'
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
           '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-threads', '1', out]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in range(sc['frames']):
        p.stdin.write(render(sc, f / FPS).tobytes())
    p.stdin.close()
    p.wait()
    return out

# ---------------------------------------------------------------- audio
SR = 44100


def env(n, a=0.005, rel=None):
    e = np.ones(n)
    na = max(1, int(a * SR))
    e[:na] = np.linspace(0, 1, na)
    if rel is None:
        e *= np.exp(-np.arange(n) / SR * 6)
    return e


def osc(f, dur, kind='sq'):
    t = np.arange(int(SR * dur)) / SR
    if kind == 'sq':
        return np.sign(np.sin(2 * np.pi * f * t)) * 0.5
    if kind == 'tri':
        return 2 / np.pi * np.arcsin(np.sin(2 * np.pi * f * t))
    return np.sin(2 * np.pi * f * t)


def mf(m):
    return 440 * 2 ** ((m - 69) / 12)


def region_loop(r):
    rnd = random.Random(100 + r)
    bpm = [104, 116, 112, 108, 120, 100, 118, 126, 110, 122, 96, 114][r]
    root = [60, 62, 57, 64, 59, 61, 58, 55, 62, 65, 60, 57][r]
    minor = r in (6, 7)
    prog_ = [0, 8, 3, 10] if minor else [0, 9, 5, 7]
    scale = [0, 3, 5, 7, 10, 12, 15] if minor else [0, 2, 4, 7, 9, 12, 14]
    step = 60 / bpm / 2
    nstep = 32
    out = np.zeros(int(SR * step * nstep) + SR)
    for bar in range(4):
        ch = root + prog_[bar]
        for q in range(4):
            i0 = int(SR * step * (bar * 8 + q * 2))
            n = osc(mf(ch - 24 + (12 if q % 2 else 0)), step * 2, 'tri') * env(int(SR * step * 2)) * 0.10
            out[i0:i0 + len(n)] += n
        for s in range(8):
            i0 = int(SR * step * (bar * 8 + s))
            nz = np.random.RandomState(bar * 8 + s).randn(int(SR * 0.03))
            nz = np.diff(nz, prepend=0) * np.exp(-np.arange(len(nz)) / SR * 120) * (0.012 if s % 2 else 0.02)
            out[i0:i0 + len(nz)] += nz
            if rnd.random() < 0.68:
                deg = rnd.choice(scale)
                m = root + 12 + (prog_[bar] % 12 if rnd.random() < 0.3 else 0) + deg
                while m > root + 31:
                    m -= 12
                ln = step * rnd.choice([1, 1, 2])
                n = osc(mf(m), ln, 'sq') * env(int(SR * ln)) * 0.035
                out[i0:i0 + len(n)] += n
    return out[:int(SR * step * nstep)]


def sfx(name):
    if name == 'pop':
        t = np.arange(int(SR * 0.06)) / SR
        return np.sin(2 * np.pi * (700 + 3000 * t) * t) * np.exp(-t * 50) * 0.12
    if name == 'tick':
        t = np.arange(int(SR * 0.05)) / SR
        return np.sin(2 * np.pi * 1500 * t) * np.exp(-t * 90) * 0.25
    if name == 'ding':
        t = np.arange(int(SR * 0.9)) / SR
        a = (np.sin(2 * np.pi * 1318.5 * t) + 0.6 * np.sin(2 * np.pi * 1975.5 * t)) * np.exp(-t * 5)
        b = np.zeros_like(a)
        k = int(0.1 * SR)
        b[k:] = (np.sin(2 * np.pi * 1975.5 * t[:-k]) * np.exp(-t[:-k] * 5))
        return (a + b) * 0.16
    if name == 'buzz':
        t = np.arange(int(SR * 0.5)) / SR
        return np.sign(np.sin(2 * np.pi * 140 * t)) * np.exp(-t * 4) * 0.12
    if name == 'whoosh':
        n = int(SR * 0.6)
        nz = np.random.RandomState(1).randn(n)
        k = np.ones(30) / 30
        nz = np.convolve(nz, k, 'same')
        e = np.sin(np.linspace(0, np.pi, n)) ** 2
        return nz * e * 0.35
    if name == 'stamp':
        t = np.arange(int(SR * 0.2)) / SR
        return np.sin(2 * np.pi * 120 * t * (1 - t)) * np.exp(-t * 25) * 0.4
    if name == 'coin':
        out = np.zeros(int(SR * 0.4))
        for k, f in enumerate((988, 1319)):
            ln = 0.08 if k == 0 else 0.3
            n = osc(f, ln, 'sq') * env(int(SR * ln)) * 0.08
            i0 = int(SR * 0.08 * k)
            out[i0:i0 + len(n)] += n
        return out
    if name == 'impact':
        t = np.arange(int(SR * 0.6)) / SR
        nz = np.random.RandomState(5).randn(len(t))
        return (np.sin(2 * np.pi * (60 + 80 * np.exp(-t * 20)) * t) * 0.8 + nz * 0.25 * np.exp(-t * 18)) * np.exp(-t * 6) * 0.45
    if name.startswith('blip'):
        f = float(name[4:])
        t = np.arange(int(SR * 0.028)) / SR
        return np.sign(np.sin(2 * np.pi * f * t)) * np.exp(-t * 90) * 0.035
    if name == 'hit':
        t = np.arange(int(SR * 0.35)) / SR
        nz = np.random.RandomState(3).randn(len(t))
        return (nz * 0.5 + np.sin(2 * np.pi * 90 * t)) * np.exp(-t * 12) * 0.3
    if name == 'fanfare':
        out = np.zeros(int(SR * 1.6))
        for k, m in enumerate([72, 76, 79, 84]):
            ln = 0.14 if k < 3 else 0.9
            n = (osc(mf(m), ln, 'sq') * 0.6 + osc(mf(m), ln, 'sin')) * env(int(SR * ln)) * 0.12
            i0 = int(SR * 0.14 * k)
            out[i0:i0 + len(n)] += n
        return out
    raise ValueError(name)


def build_audio(path):
    N = int(SR * TOTAL) + SR
    mus = np.zeros(N)
    fx = np.zeros(N)
    loops = {}
    vo_ev = []
    for sc in SCENES:
        r = sc['region']
        mk = sc.get('music') or r
        if mk not in loops:
            loops[mk] = region_loop(mk)
        lp = loops[mk]
        i0 = int(sc['start'] * SR)
        n = int(sc['frames'] / FPS * SR)
        idx = (np.arange(i0, i0 + n)) % len(lp)
        seg = lp[idx].copy()
        f = min(n, int(0.08 * SR))
        seg[:f] *= np.linspace(0, 1, f)
        seg[-f:] *= np.linspace(1, 0, f)
        vol = 1.0 if sc['kind'] != 'talk' else 0.75
        mus[i0:i0 + n] += seg * vol
        events = []
        if sc['kind'] in ('level', 'title'):
            events.append((0.0, 'whoosh'))
        if sc['kind'] == 'end':
            events.append((0.2, 'fanfare'))
        if sc['kind'] == 'punch':
            events.append((0.0, 'whoosh'))
            events.append((0.3, 'impact'))
            if sc.get('vo'):
                vo_ev.append((sc['start'] + 0.9, sc['vo']))
        if sc['kind'] == 'talk':
            for b, t0 in zip(sc['beats'], sc['B']):
                events.append((t0, 'pop'))
                if b.get('sfx') == 'tick':
                    for k in range(5):
                        events.append((t0 + k, 'tick'))
                elif b.get('sfx') == 'hit':
                    events.append((t0 + 1.0, 'hit'))
                elif b.get('sfx'):
                    events.append((t0 + b.get('sfx_at', 0.6 if b['sfx'] == 'fanfare' else 0.1), b['sfx']))
                if b.get('vo'):
                    vo_ev.append((sc['start'] + t0 + 0.15, b['vo']))
                elif b['sp'] in ('O', 'K'):
                    base_f = 1050 if b['sp'] == 'O' else 760
                    for k in range(0, len(b['text']), 2):
                        if b['text'][k] not in '，。！？、…（）「」 ':
                            events.append((t0 + k / 22, f'blip{base_f + (k * 37) % 120}'))
                if b.get('sfx') == 'tick':
                    ki = sc['beats'].index(b)
                    for kk in range(ki + 1, len(sc['beats'])):
                        pass
            if sc.get('stamp'):
                st = sc['stamp']
                events.append((sc['B'][st[0]] + st[1] + 0.25, 'stamp'))
        for t_e, a in EXP_EV:
            if sc['start'] <= t_e < sc['start'] + sc['frames'] / FPS:
                events.append((t_e - sc['start'], 'coin'))
        for t0, nm in events:
            s = sfx(nm)
            j = int((sc['start'] + t0) * SR)
            fx[j:j + len(s)] += s[:max(0, N - j)]
    voc = np.zeros(N)
    env = np.zeros(N)
    if vo_ev:
        import vo
        for t0, pth in vo_ev:
            a = vo.load(pth)
            j = int(t0 * SR)
            a = a[:max(0, N - j)]
            voc[j:j + len(a)] += a * 0.95
            env[max(0, j - SR // 8):j + len(a) + SR // 6] = 1
        k = int(0.12 * SR)
        env = np.convolve(env, np.ones(k) / k, 'same')
        mus *= 1 - 0.55 * env
        fx *= 1 - 0.3 * env
    mix_ = mus * 0.9 + fx + voc
    mix_ = np.tanh(mix_ * 1.2) / 1.2
    pcm = (np.clip(mix_, -1, 1) * 32000).astype(np.int16)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())

# ---------------------------------------------------------------- main


if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'stills'
    print(f'scenes={len(SCENES)} total={TOTAL:.1f}s')
    if mode == 'stills':
        os.makedirs(f'{WORK}/stills', exist_ok=True)
        sel = [int(a) for a in sys.argv[2:]] or range(len(SCENES))
        for i in sel:
            sc = SCENES[i]
            ts = [sc['dur'] - 0.1]
            if sc['kind'] == 'talk':
                ts = [sc['B'][k] + 1.0 for k in range(len(sc['B']))] + ts
            for j, t in enumerate(ts):
                render(sc, t).save(f'{WORK}/stills/s{i:02d}_{j}.png')
    elif mode in ('full', 'mux'):
        from multiprocessing import Pool
        order = sorted(range(len(SCENES)), key=lambda i: -SCENES[i]['frames'])
        with Pool(4 if mode == 'full' else 1) as pool:
            for k, out in enumerate(pool.imap_unordered(render_scene, order if mode == 'full' else [])):
                print('done', out, flush=True)
        with open(f'{WORK}/list.txt', 'w') as fh:
            for i in range(len(SCENES)):
                fh.write(f"file '{WORK}/seg_{i:03d}.mp4'\n")
        build_audio(f'{WORK}/audio.wav')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', f'{WORK}/list.txt',
                        '-c', 'copy', f'{WORK}/silent.mp4'], check=True)
        final = os.path.join(OUT, OUTNAME)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{WORK}/silent.mp4', '-i', f'{WORK}/audio.wav',
                        '-c:v', 'copy', '-af', 'loudnorm=I=-18:TP=-1.5:LRA=11', '-ar', '44100', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', final], check=True)
        print('wrote', final)
