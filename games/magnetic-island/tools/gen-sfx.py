#!/usr/bin/env python3
"""合成《磁力浮岛》的操作音效（v2：加低频拳感、音高摆动、短混响）。

设计取向：不是"写实拟音"，是"玩具合成器"——每个动作都要有明确的音高走向，
听起来像磁力本身在唱歌，而不是铁块掉地上。全部正弦/方波/噪声 + 手写包络，
不依赖任何外部素材；输出 22050Hz / 16bit / 单声道。
重新生成：python3 tools/gen-sfx.py
"""
import math
import os
import random
import struct
import wave

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'resources', 'magnetic-sfx')
TAU = 2 * math.pi


def write_wav(name, samples):
    peak = max(1e-6, max(abs(s) for s in samples))
    gain = 0.9 / peak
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


def reverb(samples, delay=0.055, decay=0.32, mix=0.22):
    """极简反馈延迟：给短音效垫一层空间，避免干巴巴贴在耳朵上。"""
    d = int(delay * SR)
    if d <= 0 or d >= len(samples):
        return samples
    buf = [0.0] * (len(samples) + d * 3)
    for i in range(len(samples)):
        buf[i] += samples[i]
        if i + d < len(buf):
            buf[i + d] += buf[i] * decay
    out = []
    for i in range(len(samples)):
        dry = samples[i]
        wet = (buf[i + d] - samples[i]) if i + d < len(samples) else 0.0
        out.append(dry * (1 - mix) + wet * mix)
    return out


def tick():
    """拨环吸附：短促电子咔哒，音高快速下滑。"""
    n = int(0.07 * SR)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SR
        k = i / n
        freq = 2100 - 700 * (k ** 0.6)        # 下滑：像磁力"啪"地扣上
        phase += TAU * freq / SR
        env = math.exp(-t * 78)
        sq = 1.0 if math.sin(phase) >= 0 else -1.0
        s = 0.5 * math.sin(phase) + 0.22 * sq + 0.28 * math.sin(phase * 2.7)
        s += 0.20 * random.uniform(-1, 1) * math.exp(-t * 320)
        s += 0.35 * math.sin(TAU * 92 * t) * math.exp(-t * 60)   # 低频拳感
        out.append(s * env)
    return reverb(out, 0.04, 0.25, 0.16)


def whoosh():
    """零件脱位飞行：上扬的磁力嗡鸣，带颤音。"""
    n = int(0.36 * SR)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SR
        k = i / n
        base = 150 + 900 * (k ** 1.5)
        wob = 1 + 0.06 * math.sin(TAU * 13 * t)      # 颤音：读成"被磁场拉扯"
        phase += TAU * base * wob / SR
        env = math.sin(math.pi * min(1.0, k * 1.08)) ** 0.6
        s = 0.62 * math.sin(phase) + 0.28 * math.sin(phase * 2.02) + 0.12 * math.sin(phase * 3.1)
        s += 0.16 * random.uniform(-1, 1) * (0.3 + 0.7 * k)
        out.append(s * env * (1 - 0.5 * k))
    return reverb(out, 0.06, 0.34, 0.24)


def snap():
    """结构断裂：瞬态爆点 + 低频下坠。"""
    n = int(0.24 * SR)
    out = []
    for i in range(n):
        t = i / SR
        env = math.exp(-t * 42)
        crack = random.uniform(-1, 1) * math.exp(-t * 180)
        thump = math.sin(TAU * 130 * t * math.exp(-t * 9)) * math.exp(-t * 26)
        s = 0.75 * crack + 0.55 * thump + 0.18 * math.sin(TAU * 640 * t) * math.exp(-t * 55)
        out.append(s * env)
    return reverb(out, 0.05, 0.3, 0.2)


def clank():
    """重件砸地/落位：非谐波金属撞击 + 低频。"""
    n = int(0.34 * SR)
    out = []
    partials = [(1.0, 0.5, 15), (1.73, 0.3, 22), (2.41, 0.22, 28), (3.17, 0.14, 34), (4.61, 0.08, 44)]
    f0 = 240
    for i in range(n):
        t = i / SR
        s = 0.0
        for ratio, amp, decay in partials:
            s += amp * math.sin(TAU * f0 * ratio * t) * math.exp(-t * decay)
        s += 0.3 * math.sin(TAU * 74 * t) * math.exp(-t * 18)       # 低频落地感
        s += 0.2 * random.uniform(-1, 1) * math.exp(-t * 160)
        out.append(s)
    return reverb(out, 0.07, 0.36, 0.26)


def roll():
    """翻倒滚动：带节奏脉冲的低通噪声，像木头在石头上滚。"""
    n = int(0.42 * SR)
    out = []
    prev = 0.0
    for i in range(n):
        t = i / SR
        k = i / n
        pulse = 0.5 + 0.5 * math.sin(TAU * (7 + 9 * k) * t)     # 越滚越快
        raw = random.uniform(-1, 1)
        prev = prev * 0.72 + raw * 0.28                        # 低通，去掉刺耳高频
        env = math.sin(math.pi * k) ** 0.8
        s = prev * pulse * 0.9 + 0.22 * math.sin(TAU * (60 + 40 * k) * t) * pulse
        out.append(s * env)
    return reverb(out, 0.05, 0.28, 0.2)


def chord():
    """通关：大三和弦上扬琶音 + 尾音颤动。"""
    n = int(0.9 * SR)
    out = []
    notes = [523.25, 659.25, 783.99, 1046.5]   # C5 E5 G5 C6
    for i in range(n):
        t = i / SR
        s = 0.0
        for idx, f in enumerate(notes):
            start = idx * 0.075
            if t < start:
                continue
            lt = t - start
            env = math.exp(-lt * (3.2 - idx * 0.35)) * (1 - math.exp(-lt * 90))
            vib = 1 + 0.008 * math.sin(TAU * 5.5 * lt)
            s += 0.26 * math.sin(TAU * f * vib * lt) * env
            s += 0.10 * math.sin(TAU * f * 2.01 * lt) * env       # 泛音让和弦更亮
        s += 0.22 * math.sin(TAU * 130.8 * t) * math.exp(-t * 4)  # C3 低音托底
        out.append(s)
    return reverb(out, 0.09, 0.4, 0.3)


if __name__ == '__main__':
    random.seed(7)   # 每次生成的噪声一致，便于对比试听
    write_wav('tick', tick())
    write_wav('whoosh', whoosh())
    write_wav('snap', snap())
    write_wav('clank', clank())
    write_wav('roll', roll())
    write_wav('chord', chord())
