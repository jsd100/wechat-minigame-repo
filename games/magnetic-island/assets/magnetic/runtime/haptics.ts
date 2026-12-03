// 轻震动反馈：拆下、拿起、装入时各震一下，手指挡住画面时也能确认“这一下成了”。
// 小程序/开发者工具里 wx 可能不存在或调用失败，统一吞掉异常，不影响玩法。
export let hapticsEnabled = true;

export function setHapticsEnabled(on: boolean): void {
    hapticsEnabled = on;
}

export function lightHaptic(): void {
    if (!hapticsEnabled) return;
    const wx = (globalThis as unknown as { wx?: { vibrateShort?: (o: { type: string }) => void } }).wx;
    if (!wx || typeof wx.vibrateShort !== 'function') return;
    try {
        wx.vibrateShort({ type: 'light' });
    } catch {
        // 忽略：部分机型/模拟器不支持震动
    }
}
