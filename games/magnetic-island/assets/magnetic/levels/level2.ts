// 第二关：磁吸顺序——先排斥杂质再取齿轮；集群携带时装入被阻止，误排斥齿轮只能重开。
import type { LevelData } from '../core/level-types';

export const level2: LevelData = {
    id: 'gearbox-relay',
    title: '齿轮箱与中继',
    minDetach: 1,
    brief: '把齿轮装进中继座，接通线路',
    coach: true,
    parts: [
        { id: 'housing', kind: 'panel', material: 'brass', mass: 5, shielded: false },
        { id: 'cover', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
        { id: 'gear', kind: 'gear', material: 'brass', mass: 1, shielded: true },
        { id: 'j1', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
        { id: 'j2', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
    ],
    connections: [
        { id: 'base', a: 'housing', b: 'world', detachable: false },
        { id: 'lid', a: 'cover', b: 'housing', detachable: false },
        { id: 'seam', a: 'cover', b: 'gear', detachable: true },
    ],
    sockets: [
        { id: 'src', host: 'world', accepts: [], distance: 0 },
        { id: 'relay', host: 'world', accepts: ['gear'], distance: 0 },
        { id: 'dst', host: 'world', accepts: [], distance: 0 },
    ],
    goals: [{ id: 'g-power', type: 'power', required: 1, socketIds: ['relay'], sourceSocketId: 'src', targetSocketId: 'dst' }],
};
