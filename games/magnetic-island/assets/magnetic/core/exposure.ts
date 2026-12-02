// 暴露规则：连接至少一端暴露才可拆；shielded 零件在其完好连接分量
// 不含非遮挡零件与 world 时暴露。level-schema 与 assembly 共用，防规则漂移。

import type { ConnectionDef, PartDef } from './level-types';

export function isExposed(
    id: string,
    parts: ReadonlyMap<string, PartDef>,
    connections: readonly ConnectionDef[],
    detached: ReadonlySet<string>,
): boolean {
    const part = parts.get(id);
    if (!part || !part.shielded) return true; // world 与非遮挡零件恒暴露
    const stack = [id];
    const seen = new Set([id]);
    while (stack.length > 0) {
        const current = stack.pop() as string;
        for (const c of connections) {
            if (detached.has(c.id)) continue;
            if (c.a !== current && c.b !== current) continue;
            const other = c.a === current ? c.b : c.a;
            if (other === 'world') return false;
            const otherPart = parts.get(other);
            if (otherPart && !otherPart.shielded) return false;
            if (!seen.has(other)) {
                seen.add(other);
                stack.push(other);
            }
        }
    }
    return true;
}
