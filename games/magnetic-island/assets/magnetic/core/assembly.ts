// 装配状态机：拆解、吸引、排斥、装入与撤销。全部不可变更新，不依赖引擎。

import { isExposed } from './exposure';
import type { LevelData, PartDef, PartStatus, SocketDef } from './level-types';

export type Action =
    | { type: 'detach'; connectionId: string }
    | { type: 'attract'; partIds: string[] }
    | { type: 'repel'; partId: string }
    | { type: 'release'; partId: string }
    | { type: 'attach'; partId: string; socketId: string };

export interface AssemblyState {
    level: LevelData;
    status: Record<string, PartStatus>;
    detachedConnections: string[];
    installed: Array<{ partId: string; socketId: string }>;
    repelled: string[];
    busy: boolean;
    history: Action[];
}

export function createAssembly(level: LevelData): AssemblyState {
    const status: Record<string, PartStatus> = {};
    for (const p of level.parts) {
        const anchored = level.connections.some((c) => c.a === p.id || c.b === p.id);
        status[p.id] = anchored ? 'attached' : 'detached';
    }
    return { level, status, detachedConnections: [], installed: [], repelled: [], busy: false, history: [] };
}

function partMap(level: LevelData): Map<string, PartDef> {
    return new Map(level.parts.map((p) => [p.id, p]));
}

function connectionOf(state: AssemblyState, connectionId: string) {
    return state.level.connections.find((c) => c.id === connectionId);
}

function assertIdle(state: AssemblyState): void {
    if (state.busy) throw new Error('assembly is busy animating');
}

export function detachableConnections(state: AssemblyState): string[] {
    const parts = partMap(state.level);
    const detached = new Set(state.detachedConnections);
    return state.level.connections
        .filter((c) => c.detachable && !detached.has(c.id))
        .filter((c) => isExposed(c.a, parts, state.level.connections, detached)
            || isExposed(c.b, parts, state.level.connections, detached))
        .map((c) => c.id);
}

/** 无守卫的状态迁移：undo 重放与 magnet 模块的守卫包装共用。 */
export function applyAction(state: AssemblyState, action: Action): AssemblyState {
    assertIdle(state);
    switch (action.type) {
        case 'detach': {
            const connection = connectionOf(state, action.connectionId);
            if (!connection) throw new Error(`connection ${action.connectionId} not found`);
            if (!connection.detachable) throw new Error(`connection ${action.connectionId} is not detachable`);
            if (state.detachedConnections.includes(action.connectionId)) {
                throw new Error(`connection ${action.connectionId} already detached`);
            }
            const detachedConnections = [...state.detachedConnections, action.connectionId];
            const status = { ...state.status };
            for (const p of state.level.parts) {
                if (status[p.id] !== 'attached') continue;
                const remaining = state.level.connections.some(
                    (c) => !detachedConnections.includes(c.id) && (c.a === p.id || c.b === p.id),
                );
                if (!remaining) status[p.id] = 'detached';
            }
            return { ...state, status, detachedConnections, history: [...state.history, action] };
        }
        case 'attract': {
            const status = { ...state.status };
            for (const id of action.partIds) status[id] = 'carried';
            return { ...state, status, history: [...state.history, action] };
        }
        case 'repel': {
            const status = { ...state.status };
            if (status[action.partId] === 'carried') status[action.partId] = 'detached';
            const repelled = state.repelled.includes(action.partId)
                ? state.repelled : [...state.repelled, action.partId];
            return { ...state, status, repelled, history: [...state.history, action] };
        }
        case 'release': {
            // 松手未装入：零件从“携带”回到“已拆下”，不留下排斥标记，可再次被磁吸
            if (state.status[action.partId] !== 'carried') throw new Error(`part ${action.partId} is not carried`);
            const status = { ...state.status };
            status[action.partId] = 'detached';
            return { ...state, status, history: [...state.history, action] };
        }
        case 'attach': {
            const status = { ...state.status, [action.partId]: 'installed' as PartStatus };
            return {
                ...state, status,
                installed: [...state.installed, { partId: action.partId, socketId: action.socketId }],
                history: [...state.history, action],
            };
        }
    }
}

export function detach(state: AssemblyState, connectionId: string): AssemblyState {
    if (!detachableConnections(state).includes(connectionId)) {
        throw new Error(`connection ${connectionId} is not detachable now`);
    }
    return applyAction(state, { type: 'detach', connectionId });
}

export function legalSocketsFor(state: AssemblyState, partId: string): SocketDef[] {
    const part = partMap(state.level).get(partId);
    if (!part) return [];
    const occupied = new Set(state.installed.map((i) => i.socketId));
    return state.level.sockets.filter((s) => s.accepts.includes(part.kind) && !occupied.has(s.id));
}

export function attach(state: AssemblyState, partId: string, socketId: string): AssemblyState {
    assertIdle(state);
    if (state.status[partId] !== 'carried') throw new Error(`part ${partId} is not carried`);
    const carried = Object.values(state.status).filter((s) => s === 'carried').length;
    if (carried > 1) throw new Error('cluster carried: repel the rest before installing');
    if (!legalSocketsFor(state, partId).some((s) => s.id === socketId)) {
        throw new Error(`socket ${socketId} does not accept part ${partId}`);
    }
    return applyAction(state, { type: 'attach', partId, socketId });
}

/** 松手释放：拖动中松手但未落入接口时调用，零件回到 detached（可撤销）。 */
export function release(state: AssemblyState, partId: string): AssemblyState {
    assertIdle(state);
    if (state.status[partId] !== 'carried') throw new Error(`part ${partId} is not carried`);
    return applyAction(state, { type: 'release', partId });
}

export function undo(state: AssemblyState): AssemblyState {
    if (state.history.length === 0) return state;
    const replay = createAssembly(state.level);
    return state.history.slice(0, -1).reduce((acc, action) => applyAction(acc, action), replay);
}

export function reset(state: AssemblyState): AssemblyState {
    return createAssembly(state.level);
}

export function metrics(state: AssemblyState): { detachedCount: number; minDetach: number } {
    return { detachedCount: state.detachedConnections.length, minDetach: state.level.minDetach };
}
