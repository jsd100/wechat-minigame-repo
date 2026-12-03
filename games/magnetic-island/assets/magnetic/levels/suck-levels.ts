// 磁力吞噬的五关。第 1、2 关用岛 A（规整、中央有塔基），第 3–5 关用岛 B（不规则、有岩障）。
import type { SuckItemDef, SuckLevelDef, SuckColor } from '../core/suck-types';

const G = 0.18; // 草地高度

/** 确定性伪随机，保证每次进关布局一致。 */
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

interface ScatterOpt {
    kind: SuckItemDef['kind'];
    count: number;
    mass: number;
    size: [number, number, number];
    rMin: number;
    rMax: number;
    color?: SuckColor[];
    avoid?: (x: number, z: number) => boolean;
}

function scatter(seed: number, prefix: string, opt: ScatterOpt): SuckItemDef[] {
    const rnd = rng(seed);
    const out: SuckItemDef[] = [];
    let guard = 0;
    while (out.length < opt.count && guard < opt.count * 40) {
        guard += 1;
        const a = rnd() * Math.PI * 2;
        const r = opt.rMin + Math.sqrt(rnd()) * (opt.rMax - opt.rMin);
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (opt.avoid?.(x, z)) continue;
        const color = opt.color ? opt.color[out.length % opt.color.length] : undefined;
        out.push({
            id: `${prefix}-${out.length}`,
            kind: opt.kind,
            mass: opt.mass,
            pos: [x, G + opt.size[1] / 2 + 0.07, z],
            size: opt.size,
            color,
            yaw: rnd() * 360,
        });
    }
    return out;
}

// ---------- 岛 A · 散落（第 1 关，教学） ----------

/** 开局脚下固定放六颗螺丝：保证进关 1 秒内就能吸到第一口，不需要教学。 */
const starterScrews: SuckItemDef[] = [
    [0.30, 0.22], [-0.26, 0.34], [0.06, -0.38], [0.52, -0.10], [-0.44, -0.18], [0.12, 0.56],
].map(([x, z], i) => ({
    id: `start-${i}`,
    kind: 'screw' as const,
    mass: 0.35,
    pos: [x, G + 0.18, z] as [number, number, number],
    size: [0.30, 0.32, 0.30] as [number, number, number],
    yaw: i * 47,
}));

const islandAItems: SuckItemDef[] = [
    ...starterScrews,
    ...scatter(11, 's', {
        kind: 'screw', count: 72, mass: 0.35, size: [0.30, 0.32, 0.30], rMin: 1.45, rMax: 2.9,
    }),
    ...scatter(12, 'g', {
        kind: 'gear', count: 22, mass: 1.8, size: [0.72, 0.16, 0.72], rMin: 1.35, rMax: 2.92,
    }),
    ...scatter(13, 'p', {
        kind: 'panel', count: 15, mass: 6, size: [0.68, 0.08, 0.48], rMin: 1.85, rMax: 2.95,
        color: ['cream', 'teal', 'coral'],
    }),
    ...scatter(14, 'b', {
        kind: 'beam', count: 7, mass: 18, size: [1.0, 0.28, 0.18], rMin: 1.95, rMax: 2.95,
    }),
    { id: 'tower-0', kind: 'tower', mass: 45, pos: [0.95, G + 0.44, 0.9], size: [0.72, 0.8, 0.72], color: 'cream', yaw: 18 },
    { id: 'tower-1', kind: 'tower', mass: 45, pos: [-1.05, G + 0.44, -0.75], size: [0.72, 0.8, 0.72], color: 'teal', yaw: -32 },
    { id: 'base-0', kind: 'base', mass: 90, pos: [1.9, G + 0.29, -1.55], size: [1.0, 0.48, 1.0], yaw: 0 },
    { id: 'base-1', kind: 'base', mass: 90, pos: [-1.75, G + 0.29, 1.7], size: [1.0, 0.48, 1.0], yaw: 0 },
];

export const suck1: SuckLevelDef = {
    id: 'suck-1',
    title: '散落的岛',
    brief: '吸走岛上的金属，连塔一起',
    duration: 60,
    islandRadius: 3.2,
    items: islandAItems,
    starRatio: [0.55, 0.7, 0.85],
    sinkRatio: 0.8,
};

// ---------- 岛 B · 塔（第 2 关，结构） ----------

const TOWER_X = 0;
const TOWER_Z = -0.4;
const LEG_IDS = ['leg-0', 'leg-1', 'leg-2', 'leg-3'];
const legItems: SuckItemDef[] = LEG_IDS.map((id, i) => {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    return {
        id,
        kind: 'beam',
        mass: 16,
        pos: [TOWER_X + Math.cos(a) * 0.52, G + 0.55, TOWER_Z + Math.sin(a) * 0.52],
        size: [0.78, 0.34, 0.16],
        yaw: (a * 180) / Math.PI + 90,
        group: 'tower',
    };
});

const bodyIds = ['body-0', 'body-1', 'body-2'];
const bodyItems: SuckItemDef[] = bodyIds.map((id, i) => ({
    id,
    kind: 'tower',
    mass: 42,
    pos: [TOWER_X, G + 1.15 + i * 0.62, TOWER_Z],
    size: [0.66, 0.62, 0.66],
    color: (['cream', 'teal', 'cream'] as SuckColor[])[i],
    supportBy: LEG_IDS,
    group: 'tower',
}));

const islandBBase: SuckItemDef[] = [
    ...legItems,
    ...bodyItems,
    {
        id: 'cap-0', kind: 'tower', mass: 26, pos: [TOWER_X, G + 3.0, TOWER_Z], size: [0.56, 0.5, 0.56],
        color: 'coral', supportBy: bodyIds, group: 'tower',
    },
    ...scatter(21, 's', { kind: 'screw', count: 48, mass: 0.35, size: [0.30, 0.32, 0.30], rMin: 1.45, rMax: 2.9, avoid: (x, z) => Math.hypot(x - TOWER_X, z - TOWER_Z) < 0.85 }),
    ...scatter(22, 'g', { kind: 'gear', count: 18, mass: 1.8, size: [0.72, 0.16, 0.72], rMin: 1.85, rMax: 2.9, avoid: (x, z) => Math.hypot(x - TOWER_X, z - TOWER_Z) < 0.9 }),
    ...scatter(23, 'p', { kind: 'panel', count: 10, mass: 6, size: [0.68, 0.08, 0.48], rMin: 1.3, rMax: 2.95, color: ['cream', 'teal', 'coral'] }),
    ...scatter(24, 'b', { kind: 'beam', count: 5, mass: 18, size: [1.0, 0.28, 0.18], rMin: 1.95, rMax: 2.95 }),
    { id: 'base-0', kind: 'base', mass: 90, pos: [2.0, G + 0.29, 1.6], size: [1.0, 0.48, 1.0] },
    { id: 'base-1', kind: 'base', mass: 90, pos: [-2.05, G + 0.29, -1.5], size: [1.0, 0.48, 1.0] },
];

export const suck2: SuckLevelDef = {
    id: 'suck-2',
    title: '先把腿拆了',
    brief: '塔身太高吸不到：拆掉塔腿，让它塌下来',
    duration: 90,
    islandRadius: 3.2,
    items: islandBBase,
    starRatio: [0.6, 0.72, 0.85],
    collapseGroup: 'tower',
    collapseRoots: LEG_IDS,
    sinkRatio: 0.8,
};

// ---------- 岛 C · 岩障（第 3 关，绕路） ----------

/** 吸不动的岩柱：挡在中间，逼玩家绕开走位，而不是站着挂机。 */
const rockPillars: SuckItemDef[] = [
    { id: 'rock-0', kind: 'rock', mass: 0, pos: [-1.15, G + 0.36, -1.35], size: [1.6, 0.72, 1.6], fixed: true },
    { id: 'rock-1', kind: 'rock', mass: 0, pos: [1.35, G + 0.32, -1.05], size: [1.4, 0.64, 1.4], fixed: true },
    { id: 'rock-2', kind: 'rock', mass: 0, pos: [0.15, G + 0.40, -2.25], size: [1.7, 0.80, 1.7], fixed: true },
];

const islandCItems: SuckItemDef[] = [
    ...rockPillars,
    // 塔挪到岩障后面：要先绕过去才能拆腿
    ...LEG_IDS.map((id, i) => {
        const a = (i / 4) * Math.PI * 2 + 1.1;
        return {
            id: `leg-${i}`, kind: 'beam' as const, mass: 16,
            pos: [1.15 + Math.cos(a) * 0.52, G + 0.55, 1.45 + Math.sin(a) * 0.52] as [number, number, number],
            size: [0.78, 0.34, 0.16] as [number, number, number],
            yaw: (a * 180) / Math.PI + 90, group: 'tower',
        };
    }),
    ...['body-0', 'body-1', 'body-2'].map((id, i) => ({
        id, kind: 'tower' as const, mass: 42,
        pos: [1.15, G + 1.15 + i * 0.62, 1.45] as [number, number, number],
        size: [0.66, 0.62, 0.66] as [number, number, number],
        color: (['teal', 'cream', 'teal'] as SuckColor[])[i],
        supportBy: LEG_IDS, group: 'tower',
    })),
    {
        id: 'cap-0', kind: 'tower', mass: 26, pos: [1.15, G + 3.0, 1.45], size: [0.56, 0.5, 0.56],
        color: 'coral', supportBy: ['body-0', 'body-1', 'body-2'], group: 'tower',
    },
    ...scatter(31, 's', { kind: 'screw', count: 64, mass: 0.35, size: [0.30, 0.32, 0.30], rMin: 1.30, rMax: 2.92, avoid: (x, z) => rockPillars.some((r) => Math.hypot(x - r.pos[0], z - r.pos[2]) < 1.15) }),
    ...scatter(32, 'g', { kind: 'gear', count: 26, mass: 1.8, size: [0.72, 0.16, 0.72], rMin: 1.30, rMax: 2.92, avoid: (x, z) => rockPillars.some((r) => Math.hypot(x - r.pos[0], z - r.pos[2]) < 1.2) }),
    ...scatter(33, 'p', { kind: 'panel', count: 14, mass: 6, size: [0.68, 0.08, 0.48], rMin: 1.70, rMax: 2.95, color: ['cream', 'teal', 'coral'] }),
    ...scatter(34, 'b', { kind: 'beam', count: 8, mass: 18, size: [1.0, 0.28, 0.18], rMin: 1.90, rMax: 2.95 }),
    { id: 'base-0', kind: 'base', mass: 90, pos: [-2.05, G + 0.29, 1.55], size: [1.0, 0.48, 1.0] },
    { id: 'base-1', kind: 'base', mass: 90, pos: [2.25, G + 0.29, -0.55], size: [1.0, 0.48, 1.0] },
];

export const suck3: SuckLevelDef = {
    id: 'suck-3',
    title: '石头挡路',
    brief: '岩柱吸不动，绕开它把后面的金属挖出来',
    duration: 100,
    islandRadius: 3.2,
    items: islandCItems,
    starRatio: [0.58, 0.7, 0.84],
    collapseGroup: 'tower',
    sinkRatio: 0.76,
};

export const SUCK_LEVELS: SuckLevelDef[] = [suck1, suck2, suck3];
