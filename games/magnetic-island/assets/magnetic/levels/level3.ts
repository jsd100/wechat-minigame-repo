// 第三关：长桥硬过 vs 配重开闸——goalMode any，两种方案各自成立，代价不同。
import type { LevelData } from '../core/level-types';

export const level3: LevelData = {
    id: 'cargo-gate',
    title: '货运闸门',
    minDetach: 2,
    brief: "搭桥过河，或用配重打开闸门",
    coach: true,
    goalMode: 'any',
    parts: [
        { id: 'rack', kind: 'panel', material: 'brass', mass: 5, shielded: false },
        { id: 'b1', kind: 'beam', material: 'brass', mass: 2, shielded: false },
        { id: 'b2', kind: 'beam', material: 'brass', mass: 2, shielded: false },
        { id: 'p1', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
        { id: 'p2', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
        { id: 'stand', kind: 'panel', material: 'brass', mass: 5, shielded: false },
        { id: 'w1', kind: 'weight', material: 'brass', mass: 2, shielded: false },
        { id: 'w2', kind: 'weight', material: 'brass', mass: 1, shielded: false },
    ],
    connections: [
        { id: 'rack-anchor', a: 'rack', b: 'world', detachable: false },
        { id: 'rack-b1', a: 'rack', b: 'b1', detachable: true },
        { id: 'rack-b2', a: 'rack', b: 'b2', detachable: true },
        { id: 'rack-p1', a: 'rack', b: 'p1', detachable: true },
        { id: 'rack-p2', a: 'rack', b: 'p2', detachable: true },
        { id: 'stand-anchor', a: 'stand', b: 'world', detachable: false },
        { id: 'stand-w1', a: 'stand', b: 'w1', detachable: true },
        { id: 'stand-w1b', a: 'stand', b: 'w1', detachable: true },
        { id: 'stand-w2', a: 'stand', b: 'w2', detachable: true },
    ],
    sockets: [
        { id: 'deck1', host: 'world', accepts: ['beam', 'panel'], distance: 0 },
        { id: 'deck2', host: 'world', accepts: ['beam', 'panel'], distance: 0 },
        { id: 'deck3', host: 'world', accepts: ['beam', 'panel'], distance: 0 },
        { id: 'deck4', host: 'world', accepts: ['beam', 'panel'], distance: 0 },
        { id: 'arm-near', host: 'world', accepts: ['weight'], distance: 1 },
        { id: 'arm-far', host: 'world', accepts: ['weight'], distance: 3 },
    ],
    goals: [
        { id: 'g-bridge', type: 'bridge', required: 6, socketIds: ['deck1', 'deck2', 'deck3', 'deck4'] },
        { id: 'g-counter', type: 'counterweight', required: 6, socketIds: ['arm-near', 'arm-far'] },
    ],
};
