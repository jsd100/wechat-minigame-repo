#!/usr/bin/env python3
"""合成《磁力浮岛》的操作音效。

全部用正弦 + 噪声 + 指数包络合成，不依赖任何外部素材；输出 22050Hz / 16bit / 单声道
的小 WAV，六个文件合计约 130KB。重新生成：python3 tools/gen-sfx.py
"""
import math
import os
import random
import struct
import wave

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'resources', 'magnetic-sfx')


def write_wav(name, samples):
    peak = max(1e-6, max(abs(s) for s in samples))
    gain = 0.88 / peak
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'{name}.wav')
    with wave.open(path, 'w') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        frames = bytearray()
        for s in samples:
            v = max(-1.0, min(1.0, s * gain))
            frames += struct.pack('<h', int(v * 32767))
        w.writeframes(bytes(frames))
    print(f'{name}.wav  {len(samples) / SR * 1000:.0f}ms  {os.path.getsize(path) // 1024}KB')


def tick():
    """拨环吸附：一声短促的金属咔哒。"""
    n = int(0.06 * SR)
    out = []
    for i in range(n):
        t = i / SR
        env = math.exp(-t * 95)
        s = 0.6 * math.sin(2 * math.pi * 1850 * t) + 0.35 * math.sin(2 * math.pi * 2650 * t)
        s += 0.18 * random.uniform(-1, 1) * math.exp(-t * 260)
        out.append(s * env)
    return out


def whoosh():
    """零件脱位飞行：一段上扬的磁力嗡鸣。"""
    n = int(0.32 * SR)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SR
        k = i / n
        freq = 170 + 760 * (k ** 1.4)
        phase += 2 * math.pi * freq / SR
        env = math.sin(math.pi * min(1.0, k * 1.05)) ** 0.7
        s = 0.75 * math.sin(phase) + 0.25 * math.sin(phase * 2.01)
        s += 0.12 * random.uniform(-1, 1)
        out.append(s * env * (1 - 0.55 * k))
    return out


def snap():
    """构件落位：低频冲击 + 一声短「啪」。"""
    n = int(0.16 * SR)
    out = []
    for i in range(n):
        t = i / SR
        s = 0.95 * math.sin(2 * math.pi * 108 * t) * math.exp(-t * 26)
        s += 0.5 * math.sin(2 * math.pi * 840 * t) * math.exp(-t * 70)
        s += 0.3 * random.uniform(-1, 1) * math.exp(-t * 130)
        out.append(s)
    return out


def clank():
    """桥面咬合：三个金属分音，像两块板扣在一起。"""
    n = int(0.26 * SR)
    out = []
    for i in range(n):
        t = i / SR
        s = 0.0
        s += 0.55 * math.sin(2 * math.pi * 392 * t) * math.exp(-t * 22)
        s += 0.35 * math.sin(2 * math.pi * 947 * t) * math.exp(-t * 38)
        s += 0.22 * math.sin(2 * math.pi * 1580 * t) * math.exp(-t * 60)
        s += 0.18 * random.uniform(-1, 1) * math.exp(-t * 150)
        out.append(s)
    return out


def roll():
    """车轮滚动：低频轰鸣 + 缓慢起伏，可循环。"""
    n = int(0.80 * SR)
    out = []
    smooth = 0.0
    for i in range(n):
        t = i / SR
        smooth = smooth * 0.86 + random.uniform(-1, 1) * 0.14
        env = 0.7 + 0.3 * math.sin(2 * math.pi * 3.2 * t)
        s = 0.35 * math.sin(2 * math.pi * 52 * t) + 1.4 * smooth
        out.append(s * env)
    return out


def chord():
    """通关：C5–E5–G5 三音，慢起慢落。"""
    n = int(1.40 * SR)
    out = []
    notes = [523.25, 659.25, 783.99, 1046.5]
    for i in range(n):
        t = i / SR
        attack = min(1.0, t / 0.09)
        decay = math.exp(-t * 2.1)
        s = 0.0
        for j, f in enumerate(notes):
            s += (0.5 - j * 0.07) * math.sin(2 * math.pi * f * t)
            s += 0.12 * math.sin(2 * math.pi * f * 2 * t)
        out.append(s * attack * decay)
    return out


if __name__ == '__main__':
    random.seed(7)
    write_wav('tick', tick())
    write_wav('whoosh', whoosh())
    write_wav('snap', snap())
    write_wav('clank', clank())
    write_wav('roll', roll())
    write_wav('chord', chord())
