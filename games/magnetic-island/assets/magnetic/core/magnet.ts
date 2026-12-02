// 磁吸规则：暴露零件可被吸引，排斥标记在 reset 前生效。守卫在此，迁移走 assembly.applyAction。

import { applyAction } from './assembly';
import type { AssemblyState } from './assembly';

/** 已被释放（detached）的零件即可被磁力够到；仍在结构上的零件不可。 */
export function exposedParts(state: AssemblyState): string[] {
    return state.level.parts.filter((p) => state.status[p.id] === 'detached').map((p) => p.id);
}

export function attractableParts(state: AssemblyState): string[] {
    return exposedParts(state).filter((id) => !state.repelled.includes(id));
}

export function attract(state: AssemblyState, partIds: string[]): AssemblyState {
    const allowed = new Set(attractableParts(state));
    for (const id of partIds) {
        if (!allowed.has(id)) throw new Error(`part ${id} is not attractable`);
    }
    return applyAction(state, { type: 'attract', partIds });
}

export function repel(state: AssemblyState, partId: string): AssemblyState {
    const status = state.status[partId];
    const attractable = attractableParts(state).includes(partId);
    if (!attractable && status !== 'carried') throw new Error(`part ${partId} cannot be repelled`);
    if (state.repelled.includes(partId)) throw new Error(`part ${partId} already repelled`);
    return applyAction(state, { type: 'repel', partId });
}
