// 关卡数据校验：引用完整性 + 可拆连接的不动点可达性。纯逻辑，不依赖引擎。

import type { LevelData } from './level-types';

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

    // 可达性：连接在至少一端零件暴露时可拆。暴露规则：非 shielded 零件恒暴露；
    // shielded 零件在其"完好连接"连通分量中不含任何非遮挡零件或 world 时暴露
    // （即罩子被拆开后内部整体暴露）。迭代到不动点，仍不可拆的连接即死锁。
    const shielded = new Map(level.parts.map((p) => [p.id, p.shielded]));
    const detached = new Set<string>();
    const isExposed = (id: string): boolean => {
        if (!shielded.get(id)) return true; // world 与非遮挡零件
        const stack = [id];
        const seen = new Set([id]);
        while (stack.length > 0) {
            const current = stack.pop() as string;
            for (const c of level.connections) {
                if (detached.has(c.id)) continue;
                if (c.a !== current && c.b !== current) continue;
                const other = c.a === current ? c.b : c.a;
                if (other === WORLD) return false; // 分量连着外部锚点 → 被固定在外壳上
                if (!shielded.get(other)) return false; // 分量含非遮挡零件 → 仍被罩住
                if (!seen.has(other)) {
                    seen.add(other);
                    stack.push(other);
                }
            }
        }
        return true;
    };
    let progressed = true;
    while (progressed) {
        progressed = false;
        for (const c of level.connections) {
            if (!c.detachable || detached.has(c.id)) continue;
            if (isExposed(c.a) || isExposed(c.b)) {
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
