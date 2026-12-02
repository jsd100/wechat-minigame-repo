// 离散结构判定：桥承重、配重力矩、能源导通。确定性计算，不依赖引擎与物理模块。

import type { AssemblyState } from './assembly';
import type { GoalDef, Material } from './level-types';

export interface SegmentResult {
    goalId: string;
    ok: boolean;
    reason?: string;
}

export const MATERIAL_VALUE: Record<Material, number> = { brass: 2, enamel: 1 };

function occupiedParts(state: AssemblyState, goal: GoalDef) {
    const wanted = new Set(goal.socketIds);
    return state.installed
        .filter((i) => wanted.has(i.socketId))
        .map((i) => {
            const part = state.level.parts.find((p) => p.id === i.partId);
            const socket = state.level.sockets.find((s) => s.id === i.socketId);
            return { part: part!, socket: socket! };
        });
}

function evaluateGoal(state: AssemblyState, goal: GoalDef): SegmentResult {
    const installed = occupiedParts(state, goal);
    switch (goal.type) {
        case 'bridge': {
            const capacity = installed.reduce((sum, i) => sum + MATERIAL_VALUE[i.part.material], 0);
            return capacity >= goal.required
                ? { goalId: goal.id, ok: true }
                : { goalId: goal.id, ok: false, reason: `capacity ${capacity} < required ${goal.required}` };
        }
        case 'counterweight': {
            const torque = installed.reduce((sum, i) => sum + i.part.mass * i.socket.distance, 0);
            return torque >= goal.required
                ? { goalId: goal.id, ok: true }
                : { goalId: goal.id, ok: false, reason: `torque ${torque} < required ${goal.required}` };
        }
        case 'power': {
            const conducting = goal.socketIds.every((id) => state.installed.some((i) => i.socketId === id));
            return conducting
                ? { goalId: goal.id, ok: true }
                : { goalId: goal.id, ok: false, reason: 'no conduction path' };
        }
    }
}

export function evaluateStructure(state: AssemblyState): SegmentResult[] {
    return state.level.goals.map((goal) => evaluateGoal(state, goal));
}

/** 关卡通过判定：all 需全部目标 ok，any 任一 ok（对应 LevelData.goalMode）。 */
export function structurePassed(results: SegmentResult[], mode: 'all' | 'any'): boolean {
    if (results.length === 0) return false;
    return mode === 'any' ? results.some((r) => r.ok) : results.every((r) => r.ok);
}
