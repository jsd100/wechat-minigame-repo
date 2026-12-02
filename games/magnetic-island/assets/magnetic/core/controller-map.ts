// 手势 → Action 翻译：把 InputRouter 的意图与当前 AssemblyState 对照，返回合法 Action 或 null。
// 纯函数、不可变；运行时（LevelController）只负责动画与 busy，不在这里判定规则。

import { legalSocketsFor } from './assembly';
import type { Action, AssemblyState } from './assembly';
import { attractableParts } from './magnet';

export type MagnetMode = 'attract' | 'repel';

export type Gesture =
    | { kind: 'tap-part'; partId: string; mode: MagnetMode }
    | { kind: 'drop-part'; partId: string; socketId: string | null };

export function gestureToAction(gesture: Gesture, state: AssemblyState): Action | null {
    if (state.busy) return null;
    switch (gesture.kind) {
        case 'tap-part': {
            if (gesture.mode !== 'repel') return null; // 吸引模式靠拖动取件，点选不产生 Action
            if (!state.level.parts.some((p) => p.id === gesture.partId)) return null;
            const status = state.status[gesture.partId];
            const attractable = attractableParts(state).includes(gesture.partId);
            if (status === 'carried' || attractable) return { type: 'repel', partId: gesture.partId };
            return null;
        }
        case 'drop-part': {
            if (gesture.socketId === null) return null; // 未落在接口上：保持 carried
            if (state.status[gesture.partId] !== 'carried') return null;
            const carriedCount = Object.values(state.status).filter((s) => s === 'carried').length;
            if (carriedCount > 1) return null; // 集群携带：先排斥其余零件
            if (!legalSocketsFor(state, gesture.partId).some((s) => s.id === gesture.socketId)) return null;
            return { type: 'attach', partId: gesture.partId, socketId: gesture.socketId };
        }
    }
}

/** 启动检验的门槛：只有 busy（动画中）禁止；carried 零件不算装入，但允许检验。 */
export function activationAllowed(state: AssemblyState): boolean {
    return !state.busy;
}

/** 替代构筑判定：目标接口上装了搪瓷件，而关卡里存在可装同接口的黄铜件（用“废料”解出了目标）。 */
export function usedAlternateBuild(state: AssemblyState): boolean {
    const installedParts = state.installed
        .map((i) => state.level.parts.find((p) => p.id === i.partId))
        .filter((p): p is NonNullable<typeof p> => Boolean(p));
    if (!installedParts.some((p) => p.material === 'enamel')) return false;
    const goalSockets = new Set(state.level.goals.flatMap((g) => g.socketIds));
    return state.level.parts.some(
        (p) => p.material === 'brass'
            && state.level.sockets.some((s) => goalSockets.has(s.id) && s.accepts.includes(p.kind)),
    );
}
