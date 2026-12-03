// 磁极机关三关：拨环 → 桥板飞下来 → 车往前一段 → 全部到位通关。
// 坐标就是世界坐标：岛心原点，草地顶 0.18，桥在 z=1.15 的前沿走廊。
import type { FlowLevelDef, FlowPose } from '../core/flow-types';

const DECK_Z = 1.15;
/** 桥板中心高度（板厚 0.2，顶面 0.38）。 */
const DECK_Y = 0.28;

/** 一块桥板的三个档位：0 收在塔身、1 架成桥面、2 斜插（无效）。 */
function slab(side: -1 | 1, deckX: number, towerY: number): [FlowPose, FlowPose, FlowPose] {
    return [
        { pos: [side * 1.02, towerY, -0.9], rot: [0, 0, side * 9] },
        { pos: [deckX, DECK_Y, DECK_Z], rot: [90, 0, 0] },
        { pos: [deckX, 1.42, DECK_Z], rot: [52, 0, side * 16] },
    ];
}

/** 配重块：三个档位是一条上下滑轨，落到最下面才把闸门压开。 */
function weight(lockX: number, lockZ: number): [FlowPose, FlowPose, FlowPose] {
    return [
        { pos: [lockX, 2.52, lockZ], rot: [0, 0, 0] },
        { pos: [lockX, 0.62, lockZ], rot: [0, 0, 0] },
        { pos: [lockX, 1.62, lockZ], rot: [0, 0, 18] },
    ];
}

/** 第一关：一个环、两块板、一个缺口。教「拨 → 桥出现 → 车开走」。 */
export const flow1: FlowLevelDef = {
    id: 'ring-intro',
    title: '第一座桥',
    brief: '拨动磁极，让运输车过桥',
    coach: true,
    rings: [
        {
            id: 'ring-a',
            position: [2.1, 1.12, -0.62],
            initial: 0,
            cargos: [
                { partId: 'slab-a', color: 'cream', poses: slab(-1, -0.62, 3.05) },
                { partId: 'slab-b', color: 'cream', poses: slab(1, 0.62, 3.6) },
            ],
        },
    ],
    route: {
        z: DECK_Z,
        lanes: [
            { fromX: -3.05, toX: -1.25 },
            { fromX: 1.25, toX: 3.05 },
        ],
        gaps: [{ id: 'gap-a', centerX: 0, halfWidth: 1.25, filler: 'slab-a', filledAt: 1 }],
        finishX: 3.05,
    },
};

/** 第二关：两个环、两块板、两段缺口。拨对一段车走一段，中间有落脚岛。 */
export const flow2: FlowLevelDef = {
    id: 'two-spans',
    title: '两段桥',
    brief: '两个磁极，各管一段桥',
    rings: [
        {
            id: 'ring-left',
            position: [-2.2, 1.12, -0.5],
            initial: 0,
            cargos: [{ partId: 'slab-l', color: 'teal', poses: slab(-1, -1.3, 3.05) }],
        },
        {
            id: 'ring-right',
            position: [2.2, 1.12, -0.5],
            initial: 2,
            cargos: [{ partId: 'slab-r', color: 'cream', poses: slab(1, 0.8, 3.6) }],
        },
    ],
    route: {
        z: DECK_Z,
        lanes: [
            { fromX: -3.05, toX: -1.9 },
            { fromX: -0.7, toX: 0.2 },
            { fromX: 1.4, toX: 3.05 },
        ],
        gaps: [
            { id: 'gap-l', centerX: -1.3, halfWidth: 0.6, filler: 'slab-l', filledAt: 1 },
            { id: 'gap-r', centerX: 0.8, halfWidth: 0.6, filler: 'slab-r', filledAt: 1 },
        ],
        finishX: 3.05,
    },
};

/** 第三关：桥 + 闸门。桥通了车能到对岸，配重落地闸门才开，两件事都得对。 */
export const flow3: FlowLevelDef = {
    id: 'gate',
    title: '货运闸门',
    brief: '搭好桥，再用配重升起闸门',
    rings: [
        {
            id: 'ring-bridge',
            position: [-2.2, 1.12, -0.62],
            initial: 0,
            cargos: [
                { partId: 'slab-c', color: 'cream', poses: slab(-1, -0.62, 3.05) },
                { partId: 'slab-d', color: 'cream', poses: slab(1, 0.62, 3.6) },
            ],
        },
        {
            id: 'ring-gate',
            position: [1.5, 1.12, -1.5],
            initial: 2,
            cargos: [{ partId: 'weight-a', shape: 'weight', poses: weight(2.28, 1.78) }],
        },
    ],
    route: {
        z: DECK_Z,
        lanes: [
            { fromX: -3.05, toX: -1.25 },
            { fromX: 1.25, toX: 3.05 },
        ],
        gaps: [{ id: 'gap-c', centerX: 0, halfWidth: 1.25, filler: 'slab-c', filledAt: 1 }],
        finishX: 2.95,
    },
    gate: { cargo: 'weight-a', openAt: 1, x: 2.42, closedY: 0.8, openY: 1.55 },
};

export const FLOW_LEVELS: FlowLevelDef[] = [flow1, flow2, flow3];
