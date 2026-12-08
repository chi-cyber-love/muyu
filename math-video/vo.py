"""Offline voice-over for the math videos (sherpa-onnx MeloTTS, no network).

啾啾 = TTS voice pitched up; 小宇 = pitched down. Clips are cached by text hash.
Model: https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-melo-tts-zh_en.tar.bz2
Set VOMODEL to the extracted folder and VOCACHE to a cache folder.
"""
import hashlib
import os
import re
import subprocess
import wave

import numpy as np

MODEL = os.environ.get('VOMODEL', '/tmp/claude-0/s/387901847472/scratchpad/voices/vits-melo-tts-zh_en')
CACHE = os.environ.get('VOCACHE', '/tmp/claude-0/s/387901847472/scratchpad/vo')
SR = 44100
VOICES = {  # speaker -> (tts speed, rubberband pitch ratio)
    'O': (1.08, 1.22),
    'K': (1.12, 0.86),
}

_tts = None
_cc = None

DIG = '零一二三四五六七八九'


def _int_zh(n):
    if n == 0:
        return '零'
    if n >= 10 ** 8:
        hi, lo = divmod(n, 10 ** 8)
        s = _int_zh(hi) + '億'
        return s + (('零' if lo < 10 ** 7 else '') + _int_zh(lo) if lo else '')
    if n >= 10 ** 4:
        hi, lo = divmod(n, 10 ** 4)
        s = _int_zh(hi) + '萬'
        return s + (('零' if lo < 1000 else '') + _int_zh(lo) if lo else '')
    out, zero = '', False
    for v, u in ((1000, '千'), (100, '百'), (10, '十'), (1, '')):
        dgt = n // v % 10
        if dgt:
            if zero and out:
                out += '零'
            out += DIG[dgt] + u
            zero = False
        elif out:
            zero = True
    if out.startswith('一十'):
        out = out[1:]
    return out


def _num(m):
    s = m.group(0)
    if '.' in s:
        a, b = s.split('.')
        return _int_zh(int(a)) + '點' + ''.join(DIG[int(c)] for c in b)
    if len(s) > 1 and s[0] == '0':
        return ''.join(DIG[int(c)] for c in s)
    return _int_zh(int(s))


SUP = {'⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
       'ⁿ': 'n', 'ᵐ': 'm', '⁻': '−'}
SUB = {'₀': '0', '₁': '1', '₂': '2', '₃': '3', 'ₙ': 'n'}


def speech(text):
    t = text
    t = re.sub(r'[（）]', '，', t)
    t = t.replace('「', '').replace('」', '').replace('——', '～').replace('—', '').replace('……', '，').replace('…', '，')
    t = t.replace('～', '，').replace(',', '，')
    t = re.sub(r'(\d)-(\d+)-(\d+)', r'\1、\2、\3', t)
    for k, v in SUB.items():
        t = t.replace(k, v)
    t = re.sub(r'\((−?\w+)\)²', r'括號\1括號的平方', t)
    t = re.sub(r'(?<![\w)])−(\d+)²', r'負的\1的平方', t)
    t = t.replace('²', '的平方').replace('³', '的立方')
    t = re.sub(r'[⁰¹⁴⁵⁶⁷⁸⁹ⁿᵐ⁻]+', lambda m: '的' + ''.join(SUP[c] for c in m.group(0)) + '次方', t)
    t = re.sub(r'\|([^|]+)\|', r'\1的絕對值', t)
    t = re.sub(r'(\d+)\s*/\s*(\d+)', lambda m: m.group(2) + '分之' + m.group(1), t)
    t = re.sub(r'(\d+(?:\.\d+)?)\s*%', r'百分之\1', t)
    t = t.replace(')(', ')乘(')
    t = re.sub(r'(?<=[0-9A-Za-z)方值])\s*[−-]\s*', '減', t)
    t = t.replace('−', '負').replace('-', '負')
    t = re.sub(r'(?<=[0-9A-Za-z])\s*:\s*(?=[0-9A-Za-z])', '比', t)
    for a, b in (('≤', '小於等於'), ('≥', '大於等於'), ('<', '小於'), ('>', '大於'), ('=', '等於'),
                 ('+', '加'), ('×', '乘以'), ('÷', '除以'), ('√', '根號'), ('°', '度'), ('(', ''), (')', ''),
                 ('?', '多少'), ('⊥', '垂直'), ('→', '，'), ('・', '、'), ('·', '、')):
        t = t.replace(a, b)
    t = re.sub(r'\d+(?:\.\d+)?', _num, t)
    t = re.sub(r'(?<![一二三四五六七八九十百千])二(?=[千萬億])', '兩', t)
    t = re.sub(r'\s+', ' ', t).strip(' ，')
    return t


def _engine():
    global _tts, _cc
    if _tts is None:
        import sherpa_onnx
        from opencc import OpenCC
        D = MODEL.rstrip('/') + '/'
        cfg = sherpa_onnx.OfflineTtsConfig(
            model=sherpa_onnx.OfflineTtsModelConfig(
                vits=sherpa_onnx.OfflineTtsVitsModelConfig(model=D + 'model.onnx', lexicon=D + 'lexicon.txt',
                                                           tokens=D + 'tokens.txt', dict_dir=D + 'dict'),
                num_threads=4),
            rule_fsts=D + 'date.fst,' + D + 'number.fst,' + D + 'phone.fst')
        _tts = sherpa_onnx.OfflineTts(cfg)
        _cc = OpenCC('t2s')
    return _tts, _cc


def clip(sp, text):
    """Return path of a cached 44.1 kHz mono wav for this line."""
    sp = 'K' if sp == 'K' else 'O'
    spd, pitch = VOICES[sp]
    say = speech(text)
    h = hashlib.md5(f'{sp}|{spd}|{pitch}|{say}'.encode()).hexdigest()[:16]
    os.makedirs(CACHE, exist_ok=True)
    out = os.path.join(CACHE, f'{sp}_{h}.wav')
    if os.path.exists(out):
        return out
    tts, cc = _engine()
    a = tts.generate(cc.convert(say), sid=0, speed=spd)
    raw = out + '.raw.wav'
    pcm = (np.clip(np.asarray(a.samples), -1, 1) * 32000).astype(np.int16)
    with wave.open(raw, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(a.sample_rate)
        w.writeframes(pcm.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', raw, '-af',
                    f'rubberband=pitch={pitch},silenceremove=start_periods=1:start_threshold=-50dB,'
                    'areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse',
                    '-ar', str(SR), '-ac', '1', out], check=True)
    os.remove(raw)
    return out


def load(path):
    with wave.open(path) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768.0
    rms = np.sqrt((a ** 2).mean()) + 1e-9
    g = min(10 ** (-21 / 20) / rms, 0.9 / (np.abs(a).max() + 1e-9))
    return a * g


def length(path):
    with wave.open(path) as w:
        return w.getnframes() / w.getframerate()


if __name__ == '__main__':
    import sys
    for s in sys.argv[1:]:
        print(speech(s))
