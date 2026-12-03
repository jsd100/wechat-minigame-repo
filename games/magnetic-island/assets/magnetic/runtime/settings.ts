// 本地存档：音效/震动开关 + 关卡进度。微信小游戏里 sys.localStorage 映射到 wx storage。
import { sys } from 'cc';

const KEY = 'mi-settings-v1';

export interface GameSettings {
    sound: boolean;
    haptic: boolean;
    /** 已解锁的关卡数，从 1 起算。 */
    unlocked: number;
}

const DEFAULTS: GameSettings = { sound: true, haptic: true, unlocked: 1 };

export function loadSettings(): GameSettings {
    try {
        const raw = sys.localStorage.getItem(KEY);
        if (!raw) return { ...DEFAULTS };
        const parsed = JSON.parse(raw) as Partial<GameSettings>;
        return {
            sound: parsed.sound !== false,
            haptic: parsed.haptic !== false,
            unlocked: Math.max(1, Math.min(99, Number(parsed.unlocked) || 1)),
        };
    } catch {
        return { ...DEFAULTS };
    }
}

export function saveSettings(s: GameSettings): void {
    try {
        sys.localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
        // 存储不可用（隐私模式/配额满）时静默降级，不影响本局
    }
}
