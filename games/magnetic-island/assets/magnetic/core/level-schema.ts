// 关卡数据校验：引用完整性 + 可拆连接的不动点可达性。纯逻辑，不依赖引擎。

import { isExposed } from './exposure';
import type { LevelData, PartDef } from './level-types';

const WORLD = 'world';

export function validateLevel(level: LevelData): string[] {
    const errors: string[] = [];
    const partIds = new Set(level.parts.map((p) => p.id));
    const socketIds = new Set(level.sockets.map((s) => s.id));
    const known = (id: string) => partIds.has(id) || id === WORLD;

    for (const c of level.connections) {
        if (!known(c.a)) errors.push(`connection ${c.id}: endpoint a '${c.a}' not found`);
        if (!known(c.b)) errors.push(`connection ${c.id}: endpoint b '${c.b}' not found`);
    }
    for (const s of level.sockets) {
        if (!known(s.host)) errors.push(`socket ${s.id}: host '${s.host}' not found`);
    }
    for (const g of level.goals) {
        for (const id of g.socketIds) {
            if (!socketIds.has(id)) errors.push(`goal ${g.id}: socket '${id}' not found`);
        }
        if (g.sourceSocketId !== undefined && !socketIds.has(g.sourceSocketId)) {
            errors.push(`goal ${g.id}: socket '${g.sourceSocketId}' not found`);
        }
        if (g.targetSocketId !== undefined && !socketIds.has(g.targetSocketId)) {
            errors.push(`goal ${g.id}: socket '${g.targetSocketId}' not found`);
        }
    }
    if (level.minDetach < 1) errors.push(`minDetach must be >= 1, got ${level.minDetach}`);
    if (errors.length > 0) return errors;

    // 可达性：连接在至少一端零件暴露时可拆（暴露规则见 exposure.ts，与运行时共用）。
    // 迭代到不动点，仍不可拆的连接即死锁。
    const parts = new Map<string, PartDef>(level.parts.map((p) => [p.id, p]));
    const detached = new Set<string>();
    let progressed = true;
    while (progressed) {
        progressed = false;
        for (const c of level.connections) {
            if (!c.detachable || detached.has(c.id)) continue;
            if (isExposed(c.a, parts, level.connections, detached)
                || isExposed(c.b, parts, level.connections, detached)) {
                detached.add(c.id);
                progressed = true;
            }
        }
    }
    for (const c of level.connections) {
        if (c.detachable && !detached.has(c.id)) {
            errors.push(`connection ${c.id}: unreachable（端点被永久遮挡，无法拆解）`);
        }
    }
    return errors;
}
