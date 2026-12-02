// 第一关：风机拆桥板——从塔架拆出两根黄铜梁搭桥，或用一根梁加两块搪瓷板。
import type { LevelData } from '../core/level-types';

export const level1: LevelData = {
    id: 'windmill-bridge',
    title: '风机外壳与断桥',
    minDetach: 2,
    brief: '让运输车过桥',
    coach: true,
    parts: [
        { id: 'tower', kind: 'panel', material: 'brass', mass: 5, shielded: false },
        { id: 'b1', kind: 'beam', material: 'brass', mass: 2, shielded: true },
        { id: 'b2', kind: 'beam', material: 'brass', mass: 2, shielded: true },
        { id: 'p1', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
        { id: 'p2', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
    ],
    connections: [
        { id: 'anchor', a: 'tower', b: 'world', detachable: false },
        { id: 'mount-b1', a: 'tower', b: 'b1', detachable: true },
        { id: 'mount-b2', a: 'tower', b: 'b2', detachable: true },
        { id: 'skin-p1', a: 'tower', b: 'p1', detachable: true },
        { id: 'skin-p2', a: 'tower', b: 'p2', detachable: true },
    ],
    sockets: [
        { id: 'deck1', host: 'world', accepts: ['beam', 'panel'], distance: 0 },
        { id: 'deck2', host: 'world', accepts: ['beam', 'panel'], distance: 0 },
        { id: 'deck3', host: 'world', accepts: ['beam', 'panel'], distance: 0 },
    ],
    goals: [{ id: 'g-bridge', type: 'bridge', required: 4, socketIds: ['deck1', 'deck2', 'deck3'] }],
};
