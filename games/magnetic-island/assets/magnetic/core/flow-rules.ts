// 磁极机关玩法的纯规则：档位 → 缺口是否填上 → 车能开到哪 → 是否通关。
// 不依赖引擎，可直接单测。

import type { FlowLevelDef } from './flow-types';

/** 每个环的当前档位：ringId → 0|1|2。 */
export type RingStates = Record<string, number>;

/** 构件 → 所属环 + 该环初始档位。 */
export interface FlowIndex {
    ringOfPart: Record<string, string>;
    partOfRing: Record<string, string[]>;
}

export function buildFlowIndex(level: FlowLevelDef): FlowIndex {
    const ringOfPart: Record<string, string> = {};
    const partOfRing: Record<string, string[]> = {};
    for (const ring of level.rings) {
        partOfRing[ring.id] = [];
        for (const cargo of ring.cargos) {
            ringOfPart[cargo.partId] = ring.id;
            partOfRing[ring.id].push(cargo.partId);
        }
    }
    return { ringOfPart, partOfRing };
}

export function initialStates(level: FlowLevelDef): RingStates {
    const states: RingStates = {};
    for (const ring of level.rings) states[ring.id] = ring.initial;
    return states;
}

/** 构件当前处于哪个档位。 */
export function tierOf(partId: string, level: FlowLevelDef, states: RingStates, index: FlowIndex): number {
    const ringId = index.ringOfPart[partId];
    if (!ringId) return -1;
    const ring = level.rings.find((r) => r.id === ringId);
    return states[ringId] ?? ring?.initial ?? 0;
}

/** 该缺口是否已被正确的构件填上。 */
export function gapFilled(level: FlowLevelDef, gapId: string, states: RingStates, index: FlowIndex): boolean {
    const gap = level.route.gaps.find((g) => g.id === gapId);
    if (!gap) return false;
    return tierOf(gap.filler, level, states, index) === gap.filledAt;
}

/** 车能到达的最远平台索引（0 表示停在第一个缺口前）。 */
export function reachableLane(level: FlowLevelDef, states: RingStates, index: FlowIndex): number {
    let lane = 0;
    for (const gap of level.route.gaps) {
        if (!gapFilled(level, gap.id, states, index)) break;
        lane += 1;
    }
    return lane;
}

/** 闸门是否打开。 */
export function gateOpen(level: FlowLevelDef, states: RingStates, index: FlowIndex): boolean {
    if (!level.gate) return true;
    return tierOf(level.gate.cargo, level, states, index) === level.gate.openAt;
}

/** 车身半长 + 安全余量：车停下的位置离缺口边留一点。 */
export const TRUCK_CLEARANCE = 0.42;
/** 车抵达终点时车头与终点线的距离。 */
export const FINISH_CLEARANCE = 0.1;

/**
 * 车应停靠的中心 x。
 * - 没填上的缺口：停在缺口左侧，车头对着断口；
 * - 全通但闸门关着：停在闸门前；
 * - 全通且闸门开：停在终点。
 */
export function truckTargetX(level: FlowLevelDef, states: RingStates, index: FlowIndex): number {
    const route = level.route;
    const lane = reachableLane(level, states, index);
    const lastLane = route.lanes.length - 1;
    if (lane < lastLane) {
        const gap = route.gaps[lane];
        return gap.centerX - gap.halfWidth - TRUCK_CLEARANCE;
    }
    if (level.gate && !gateOpen(level, states, index)) {
        return level.gate.x - TRUCK_CLEARANCE;
    }
    return route.finishX - FINISH_CLEARANCE;
}

/** 是否已经通关：所有缺口填上 + 闸门开（若有）。 */
export function isCleared(level: FlowLevelDef, states: RingStates, index: FlowIndex): boolean {
    for (const gap of route(level)) {
        if (!gapFilled(level, gap.id, states, index)) return false;
    }
    return gateOpen(level, states, index);
}

function route(level: FlowLevelDef) { return level.route.gaps; }
