#!/usr/bin/env python3
"""把 build.js 截下來的每一格，壓成 LINE 動態貼圖用的 APNG（再附一份預覽 GIF）。

LINE 動態貼圖規格：APNG、最大 320×270（主要圖片 240×240）、5～20 格、
播放總長 ≤ 4 秒、重播 1～4 次、每個檔案 ≤ 300KB、背景透明。
"""
import sys, os, glob
from PIL import Image
import numpy as np

work, out, *ids = sys.argv[1:]
os.makedirs(out, exist_ok=True)
os.makedirs(os.path.join(out, 'gif'), exist_ok=True)

DELAY = 100        # 每格 100ms → 20 格一輪 2 秒
LOOPS = 2          # 播 2 輪 = 4 秒
LIMIT = 300 * 1024
SIZES = {'main': (240, 240), 'tab': (96, 74)}


def load(id_):
    W, H = SIZES.get(id_, (320, 270))
    files = sorted(glob.glob(os.path.join(work, 'frames', id_, '*.png')))
    return [Image.open(f).convert('RGBA').resize((W, H), Image.LANCZOS) for f in files]


def shared_palette(frames, colors=256, iters=14, seed=7):
    """用 k-means 幫整組動畫算一組共用調色盤（含半透明），回傳 P 模式的每一格。
    APNG 規定所有格子共用一個調色盤；Pillow 內建的減色對透明圖效果差，所以自己算。"""
    W, H = frames[0].size
    px = np.concatenate([np.asarray(f, dtype=np.uint8).reshape(-1, 4) for f in frames])
    px[px[:, 3] == 0] = 0                                   # 全透明一律當成同一色
    uniq, inv, cnt = np.unique(px, axis=0, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    vis = uniq[:, 3] > 0
    a = uniq[:, 3:4].astype(np.float64) / 255
    feat = np.hstack([uniq[:, :3] * a, uniq[:, 3:4]]).astype(np.float64)   # 預乘透明度，邊緣比較準
    fv, wv = feat[vis], cnt[vis].astype(np.float64)
    k = min(colors - 1, len(fv))
    rng = np.random.default_rng(seed)
    # k-means++ 起始點
    cent = [fv[rng.choice(len(fv), p=wv / wv.sum())]]
    d2 = ((fv - cent[0]) ** 2).sum(1)
    for _ in range(1, k):
        pr = wv * d2
        c = fv[rng.choice(len(fv), p=pr / pr.sum())] if pr.sum() > 0 else fv[rng.integers(len(fv))]
        cent.append(c); d2 = np.minimum(d2, ((fv - c) ** 2).sum(1))
    cent = np.array(cent)

    def assign(x):
        out = np.empty(len(x), dtype=np.int64)
        cn = (cent ** 2).sum(1)
        for i in range(0, len(x), 20000):
            b = x[i:i + 20000]
            out[i:i + 20000] = np.argmin(cn[None, :] - 2 * b @ cent.T, axis=1)
        return out
    for _ in range(iters):
        lab = assign(fv)
        sw = np.bincount(lab, weights=wv, minlength=k)
        for j in range(4):
            s_ = np.bincount(lab, weights=wv * fv[:, j], minlength=k)
            cent[:, j] = np.where(sw > 0, s_ / np.maximum(sw, 1e-9), cent[:, j])
    lab = assign(fv)
    # 調色盤：0 號是全透明，其餘還原成一般 RGBA
    al = np.clip(cent[:, 3], 1, 255)
    rgb = np.clip(cent[:, :3] / (al[:, None] / 255), 0, 255)
    pal = np.zeros((k + 1, 4), dtype=np.uint8)
    pal[1:, :3] = np.round(rgb); pal[1:, 3] = np.round(al)
    idx_u = np.zeros(len(uniq), dtype=np.uint8)
    idx_u[np.where(vis)[0]] = (lab + 1).astype(np.uint8)
    idx = idx_u[inv].reshape(len(frames), H, W)
    out = []
    for f in idx:
        im = Image.fromarray(f, 'P')
        im.putpalette(pal.tobytes(), rawmode='RGBA')
        out.append(im)
    return out


def save_apng(frames, path, colors=None):
    fr = shared_palette(frames, colors) if colors else frames
    fr[0].save(path, save_all=True, append_images=fr[1:], duration=DELAY, loop=LOOPS,
               disposal=0, blend=0, optimize=True)
    return os.path.getsize(path)


def save_gif(frames, path):
    # GIF 只有 1 位元透明，給 Telegram、預覽用；邊緣用白色打底比較乾淨
    out = []
    for f in frames:
        bg = Image.new('RGBA', f.size, (255, 255, 255, 0))
        a = f.getchannel('A').point(lambda v: 255 if v > 110 else 0)
        flat = Image.alpha_composite(Image.new('RGBA', f.size, (255, 255, 255, 255)), f)
        flat.putalpha(a)
        out.append(flat)
    pal = [o.convert('RGB').quantize(255, method=Image.MEDIANCUT) for o in out]
    gif = []
    for o, q in zip(out, pal):
        q = q.copy()
        mask = o.getchannel('A').point(lambda v: 255 if v == 0 else 0)
        q.paste(255, mask=mask)
        q.info['transparency'] = 255
        gif.append(q)
    gif[0].save(path, save_all=True, append_images=gif[1:], duration=DELAY, loop=0, disposal=2, transparency=255)


for id_ in ids:
    frames = load(id_)
    path = os.path.join(out, id_ + '.png')
    if id_ == 'tab':
        frames[0].save(path, optimize=True)
        print(f'{id_}: {os.path.getsize(path)//1024}KB')
        continue
    size = save_apng(frames, path)
    note = 'RGBA'
    for colors in (256, 200, 160, 128):
        if size <= LIMIT:
            break
        size = save_apng(frames, path, colors)
        note = f'{colors} 色'
    if id_ != 'main':
        save_gif(frames, os.path.join(out, 'gif', id_ + '.gif'))
    flag = '' if size <= LIMIT else '  ← 超過 300KB！'
    print(f'{id_}: {size//1024}KB（{note}，{len(frames)} 格）{flag}')
