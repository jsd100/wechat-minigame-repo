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

// 一摞四段箱子：拆掉最下面那段，上面三段整摞倒下来。第 1 关唯一的“结构”，
// 让玩家在纯扫场之外第一次看到“先拆支撑”的收益，也把视线从地面抬到立体。
const STACK_IDS = ['stack-0', 'stack-1', 'stack-2', 'stack-3'];
const stackItems: SuckItemDef[] = STACK_IDS.map((id, i) => ({
    id, kind: 'tower' as const, mass: i === 0 ? 12 : 9,
    pos: [1.15, G + 0.32 + i * 0.5, 1.55] as [number, number, number],
    size: [0.62, 0.48, 0.62] as [number, number, number],
    color: (['cream', 'teal', 'cream', 'teal'] as SuckColor[])[i],
    roof: i === STACK_IDS.length - 1,
    supportBy: i > 0 ? [STACK_IDS[i - 1]] : undefined,
    group: 'stack',
}));

const islandAItems: SuckItemDef[] = [
    ...stackItems,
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
    // 一摞箱子：抽掉最下面那段，上面整摞倒
    collapseGroup: 'stack',
    collapseRoots: ['stack-0'],
    collapseThreshold: 1,
    spawn: [-0.15, 0.95],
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
    pos: [TOWER_X, G + 1.15 + i * 0.78, TOWER_Z],
    size: [0.66, 0.62, 0.66],
    color: (['cream', 'teal', 'cream'] as SuckColor[])[i],
    supportBy: LEG_IDS,
    group: 'tower',
}));

// 塔底三个方向各一个目标：东边一块石板压着矿，西边一座小塔，南边空地。
// 拆哪条腿 → 塔就往它对面倒 → 砸到什么全看这一下选择。
const SLAB2_X = 1.42;
const SLAB2_Z = TOWER_Z;
const SLAB2_PIT = ['b2-0', 'b2-1', 'b2-2', 'b2-3', 'b2-4', 'b2-5'];
const slab2: SuckItemDef = {
    id: 'slab-2', kind: 'rock', mass: 24,
    pos: [SLAB2_X, G + 0.16, SLAB2_Z], size: [1.15, 0.26, 1.15],
};
const slab2Pit: SuckItemDef[] = SLAB2_PIT.map((id, i) => {
    const a = (i / 6) * Math.PI * 2;
    const r = i < 2 ? 0.16 : 0.38;
    return {
        id, kind: 'gear' as const, mass: 5,
        pos: [SLAB2_X + Math.cos(a) * r, G + 0.10, SLAB2_Z + Math.sin(a) * r] as [number, number, number],
        size: [0.42, 0.18, 0.42] as [number, number, number],
        color: 'coral' as SuckColor,
        supportBy: ['slab-2'],
    };
});

const MINI_X = -1.46;
const MINI_IDS = ['mini-0', 'mini-1', 'mini-2'];
const miniTower: SuckItemDef[] = MINI_IDS.map((id, i) => ({
    id, kind: 'tower' as const, mass: i === 0 ? 12 : 9,
    pos: [MINI_X, G + 0.30 + i * 0.52, TOWER_Z] as [number, number, number],
    size: [0.52, 0.46, 0.52] as [number, number, number],
    color: (['teal', 'cream', 'coral'] as SuckColor[])[i],
    supportBy: i > 0 ? [MINI_IDS[i - 1]] : undefined,
    group: 'mini',
}));
const MINI_PIT = ['m-0', 'm-1', 'm-2', 'm-3'];
const miniPit: SuckItemDef[] = MINI_PIT.map((id, i) => {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    return {
        id, kind: 'gear' as const, mass: 4,
        pos: [MINI_X + Math.cos(a) * 0.34, G + 0.10, TOWER_Z + Math.sin(a) * 0.34] as [number, number, number],
        size: [0.40, 0.18, 0.40] as [number, number, number],
        color: 'teal' as SuckColor,
        supportBy: ['mini-0'],
    };
});

const islandBBase: SuckItemDef[] = [
    ...legItems,
    slab2,
    ...slab2Pit,
    ...miniTower,
    ...miniPit,
    ...bodyItems,
    {
        id: 'cap-0', kind: 'tower', mass: 26, pos: [TOWER_X, G + 3.52, TOWER_Z], size: [0.56, 0.5, 0.56],
        color: 'coral', supportBy: bodyIds, group: 'tower',
    },
    ...scatter(21, 's', { kind: 'screw', count: 48, mass: 0.35, size: [0.30, 0.32, 0.30], rMin: 1.45, rMax: 2.9, avoid: (x, z) => Math.hypot(x - TOWER_X, z - TOWER_Z) < 0.85 || Math.hypot(x - SLAB2_X, z - SLAB2_Z) < 0.95 || Math.hypot(x - MINI_X, z - TOWER_Z) < 0.85 }),
    ...scatter(22, 'g', { kind: 'gear', count: 18, mass: 1.8, size: [0.72, 0.16, 0.72], rMin: 1.85, rMax: 2.9, avoid: (x, z) => Math.hypot(x - TOWER_X, z - TOWER_Z) < 0.9 || Math.hypot(x - SLAB2_X, z - SLAB2_Z) < 1.0 || Math.hypot(x - MINI_X, z - TOWER_Z) < 0.9 }),
    ...scatter(23, 'p', { kind: 'panel', count: 10, mass: 6, size: [0.68, 0.08, 0.48], rMin: 1.3, rMax: 2.95, color: ['cream', 'teal', 'coral'] }),
    ...scatter(24, 'b', { kind: 'beam', count: 5, mass: 18, size: [1.0, 0.28, 0.18], rMin: 1.95, rMax: 2.95 }),
    { id: 'base-0', kind: 'base', mass: 90, pos: [2.0, G + 0.29, 1.6], size: [1.0, 0.48, 1.0] },
    { id: 'base-1', kind: 'base', mass: 90, pos: [-2.05, G + 0.29, -1.5], size: [1.0, 0.48, 1.0] },
];

export const suck2: SuckLevelDef = {
    id: 'suck-2',
    title: '拆哪条腿',
    brief: '塔往哪边倒，取决于你留下哪条腿',
    duration: 90,
    islandRadius: 3.2,
    items: islandBBase,
    starRatio: [0.6, 0.72, 0.85],
    collapseGroup: ['tower', 'mini'],
    spawn: [0.95, 1.25],
    collapseRoots: LEG_IDS,
    collapseRootsByGroup: { tower: LEG_IDS, mini: ['mini-0'] },
    collapseThresholdByGroup: { tower: 3, mini: 1 },
    // 东边石板、西边小塔都是“倒下来才吃得到”的目标
    crushTargets: [
        { id: 'slab-2', reveal: SLAB2_PIT, radius: 1.35 },
        { id: 'mini-0', reveal: MINI_PIT, radius: 1.5 },
    ],
    sinkRatio: 0.8,
};

// ---------- 岛 C · 岩障（第 3 关，绕路） ----------

/** 吸不动的岩柱：挡在中间，逼玩家绕开走位，而不是站着挂机。 */
const rockPillars: SuckItemDef[] = [
    { id: 'rock-0', kind: 'rock', mass: 0, pos: [-1.15, G + 0.36, -1.35], size: [1.6, 0.72, 1.6], fixed: true },
    { id: 'rock-1', kind: 'rock', mass: 0, pos: [1.35, G + 0.32, -1.05], size: [1.4, 0.64, 1.4], fixed: true },
    { id: 'rock-2', kind: 'rock', mass: 0, pos: [0.15, G + 0.40, -2.25], size: [1.7, 0.80, 1.7], fixed: true },
];

// 石柱撑着岩板，岩板底下压着矿：拆两根柱子，板子塌下来砸碎自己，矿才露。
// 和第 5 关的浮岛是同一套机制，只是换成石头，落在“绕路”这一关里当第二个目标。
const STONE_CENTER: [number, number] = [-0.85, 1.15];
const STONE_IDS = ['stone-p0', 'stone-p1'];
const stonePillars: SuckItemDef[] = STONE_IDS.map((id, i) => {
    const a = i === 0 ? Math.PI : 0;
    return {
        id, kind: 'rock' as const, mass: 12,
        pos: [STONE_CENTER[0] + Math.cos(a) * 0.72, G + 0.45, STONE_CENTER[1] + Math.sin(a) * 0.72] as [number, number, number],
        size: [0.32, 0.9, 0.32] as [number, number, number],
        group: 'stoneslab',
    };
});
const slab3: SuckItemDef = {
    id: 'slab-3', kind: 'rock', mass: 22,
    pos: [STONE_CENTER[0], G + 1.0, STONE_CENTER[1]], size: [1.25, 0.2, 1.25],
    supportBy: STONE_IDS, group: 'stoneslab',
};
const SLAB3_PIT = ['st-0', 'st-1', 'st-2', 'st-3', 'st-4', 'st-5'];
const slab3Pit: SuckItemDef[] = SLAB3_PIT.map((id, i) => {
    const a = (i / 6) * Math.PI * 2;
    const r = i < 2 ? 0.18 : 0.42;
    return {
        id, kind: 'gear' as const, mass: 5,
        pos: [STONE_CENTER[0] + Math.cos(a) * r, G + 0.12, STONE_CENTER[1] + Math.sin(a) * r] as [number, number, number],
        size: [0.46, 0.20, 0.46] as [number, number, number],
        color: 'coral' as SuckColor,
        supportBy: ['slab-3'],
    };
});

const islandCItems: SuckItemDef[] = [
    ...rockPillars,
    ...stonePillars,
    slab3,
    ...slab3Pit,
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
    brief: '拆掉石柱，让上面的岩板砸下来',
    duration: 100,
    islandRadius: 3.2,
    items: islandCItems,
    starRatio: [0.58, 0.7, 0.84],
    // 塔和石柱是两组独立结构，各自塌一次
    collapseGroup: ['tower', 'stoneslab'],
    spawn: [0.35, 0.9],
    collapseRootsByGroup: { tower: LEG_IDS, stoneslab: STONE_IDS },
    collapseThresholdByGroup: { tower: 4, stoneslab: 2 },
    slab: { id: 'slab-3', hitRadius: 0.6, grazeRadius: 1.2, pitItems: SLAB3_PIT },
    sinkRatio: 0.76,
};


// ---------- 岛 D · 两层（第 4 关，选柱子） ----------

// 平台偏到岛的一侧：盖在正中会把磁核一起盖住，玩家看不到自己在哪
const DECK_X = 1.05;
const DECK_Z = 0.15;
const PIT: [number, number] = [1.62, 0.15];

const PLINTH_IDS = ['plinth-0', 'plinth-1', 'plinth-2', 'plinth-3'];

/** 四块垫墩撑着一块大平台。平台底下压着矿口，拆到只剩一块，平台就往反方向倒。 */
const plinthItems: SuckItemDef[] = PLINTH_IDS.map((id, i) => {
    const a = (i / 4) * Math.PI * 2; // 正东 / 正北 / 正西 / 正南：留哪根就是选哪边
    return {
        id,
        kind: 'panel',
        mass: 9,
        // 墩子做成细高的柱子：从岛面一直顶到平台底面，才看得出“是它们在撑着”
        pos: [DECK_X + Math.cos(a) * 0.72, G + 0.52, DECK_Z + Math.sin(a) * 0.72],
        size: [0.36, 1.04, 0.36],
        color: 'cream',
        yaw: (a * 180) / Math.PI,
        group: 'deck',
    };
});

const pitIds = ['pit-0', 'pit-1', 'pit-2', 'pit-3', 'pit-4', 'pit-5', 'pit-6', 'pit-7'];

/** 矿口：平台正下方的矿石，平台不倒就吸不动。 */
const pitItems: SuckItemDef[] = pitIds.map((id, i) => {
    const a = (i / 8) * Math.PI * 2;
    const r = i < 3 ? 0.15 : 0.4;
    const heavy = i < 3;
    return {
        id,
        kind: heavy ? 'panel' : 'gear',
        mass: heavy ? 5 : 3,
        pos: [PIT[0] + Math.cos(a) * r, G + 0.10, PIT[1] + Math.sin(a) * r],
        size: heavy ? [0.34, 0.10, 0.34] : [0.30, 0.12, 0.30],
        color: heavy ? 'coral' : 'teal',
        yaw: (a * 180) / Math.PI,
        supportBy: ['deck-0'],
    };
});

// 平台四角各一个斜向目标：留哪两根墩子，平台就往它们的中点反方向倒，
// 砸到东南（石板）/ 西北（小塔）/ 东北（矿堆）/ 西南（空地）
const DECK_TARGET_R = 1.5;
const targetAt = (deg: number): [number, number] => {
    const a = (deg * Math.PI) / 180;
    return [DECK_X + Math.cos(a) * DECK_TARGET_R, DECK_Z + Math.sin(a) * DECK_TARGET_R];
};
const [SE_X, SE_Z] = targetAt(45);
const [NW_X, NW_Z] = targetAt(225);
const [NE_X, NE_Z] = targetAt(-45);
const [SW_X, SW_Z] = targetAt(135);

const slab4: SuckItemDef = {
    id: 'slab-4', kind: 'rock', mass: 20,
    pos: [SE_X, G + 0.15, SE_Z], size: [1.0, 0.24, 1.0],
};
const SLAB4_PIT = ['p4-0', 'p4-1', 'p4-2'];
const slab4Pit: SuckItemDef[] = SLAB4_PIT.map((id, i) => {
    const a = (i / 3) * Math.PI * 2;
    return {
        id, kind: 'gear' as const, mass: 5,
        pos: [SE_X + Math.cos(a) * 0.3, G + 0.10, SE_Z + Math.sin(a) * 0.3] as [number, number, number],
        size: [0.40, 0.18, 0.40] as [number, number, number],
        color: 'coral' as SuckColor,
        supportBy: ['slab-4'],
    };
});

const WT_IDS = ['wt-0', 'wt-1'];
const westTower: SuckItemDef[] = WT_IDS.map((id, i) => ({
    id, kind: 'tower' as const, mass: i === 0 ? 11 : 9,
    pos: [NW_X, G + 0.30 + i * 0.5, NW_Z] as [number, number, number],
    size: [0.48, 0.44, 0.48] as [number, number, number],
    color: (['cream', 'teal'] as SuckColor[])[i],
    supportBy: i > 0 ? [WT_IDS[i - 1]] : undefined,
    group: 'wtower',
}));
const WT_PIT = ['w4-0', 'w4-1', 'w4-2'];
const westPit: SuckItemDef[] = WT_PIT.map((id, i) => {
    const a = (i / 3) * Math.PI * 2 + 0.6;
    return {
        id, kind: 'gear' as const, mass: 4,
        pos: [NW_X + Math.cos(a) * 0.3, G + 0.10, NW_Z + Math.sin(a) * 0.3] as [number, number, number],
        size: [0.38, 0.16, 0.38] as [number, number, number],
        color: 'teal' as SuckColor,
        supportBy: ['wt-0'],
    };
});

const NE_PIT = ['n4-0', 'n4-1', 'n4-2'];
const nePile: SuckItemDef[] = NE_PIT.map((id, i) => {
    const a = (i / 3) * Math.PI * 2 + 1.0;
    return {
        id, kind: 'gear' as const, mass: 4,
        pos: [NE_X + Math.cos(a) * 0.28, G + 0.10, NE_Z + Math.sin(a) * 0.28] as [number, number, number],
        size: [0.38, 0.16, 0.38] as [number, number, number],
        color: 'coral' as SuckColor,
    };
});

const deckItem: SuckItemDef = {
    id: 'deck-0', kind: 'panel', mass: 22,
    // 平台架在四根柱子顶上，离岛面 1.1：下面压着矿口，抬起来才看得见缝隙
    pos: [DECK_X, G + 1.14, DECK_Z], size: [1.7, 0.16, 1.7],
    color: 'teal', yaw: 6,
    supportBy: PLINTH_IDS, group: 'deck',
};

const islandDItems: SuckItemDef[] = [
    ...plinthItems,
    slab4, ...slab4Pit,
    ...westTower, ...westPit,
    ...nePile,
    deckItem,
    ...pitItems,
    ...scatter(41, 's', { kind: 'screw', count: 40, mass: 0.35, size: [0.30, 0.32, 0.30], rMin: 1.55, rMax: 2.9, avoid: (x, z) => Math.hypot(x - DECK_X, z - DECK_Z) < 1.5 }),
    ...scatter(42, 'g', { kind: 'gear', count: 10, mass: 1.8, size: [0.72, 0.16, 0.72], rMin: 1.75, rMax: 2.9, avoid: (x, z) => Math.hypot(x - DECK_X, z - DECK_Z) < 1.55 }),
    ...scatter(43, 'p', { kind: 'panel', count: 6, mass: 6, size: [0.68, 0.08, 0.48], rMin: 1.7, rMax: 2.95, color: ['cream', 'teal', 'coral'] }),
    ...scatter(44, 'b', { kind: 'beam', count: 3, mass: 18, size: [1.0, 0.28, 0.18], rMin: 2.0, rMax: 2.95 }),
    { id: 'base-d', kind: 'base', mass: 60, pos: [-2.1, G + 0.29, 1.5], size: [1.0, 0.48, 1.0] },
];

export const suck4: SuckLevelDef = {
    id: 'suck-4',
    title: '选柱子',
    brief: '四根柱子撑着板，板下有矿',
    duration: 120,
    islandRadius: 3.2,
    items: islandDItems,
    starRatio: [0.55, 0.68, 0.85],
    collapseGroup: ['deck', 'wtower'],
    spawn: [-0.4, 1.35],
    collapseRoots: PLINTH_IDS,
    collapseRootsByGroup: { deck: PLINTH_IDS, wtower: ['wt-0'] },
    collapseThreshold: 2,
    collapseThresholdByGroup: { deck: 2, wtower: 1 },
    // 平台本身就是“锤子”：柱子的支撑一断，它砸到地上就碎，底下的矿跟着露出来
    slab: { id: 'deck-0', hitRadius: 1.3, grazeRadius: 2.2, pitItems: pitIds },
    // 留哪两根 → 倒向哪 → 砸到哪个角的目标
    crushTargets: [
        { id: 'slab-4', reveal: SLAB4_PIT, radius: 0.75 },
        { id: 'wt-0', reveal: WT_PIT, radius: 0.75 },
        { id: 'n4-0', reveal: NE_PIT, radius: 0.9 },
    ],
    sinkRatio: 0.82,
};

// ---------- 岛 E · 落岛（第 5 关，连锁） ----------

const SLAB_X = 1.35;
const SLAB_Z = 0.10;
const SKY_CENTER: [number, number, number] = [0, 1.75, 0];
const SKY_RADIUS = 1.15;
const SKY_PILLAR_IDS = ['sky-p0', 'sky-p1', 'sky-p2'];
const SLAB_ID = 'slab-5';

/** 三根支柱从主岛面顶到浮岛底（浮岛底在 y≈1.45）。 */
const skyPillars: SuckItemDef[] = SKY_PILLAR_IDS.map((id, i) => {
    // 从正西起排：留西边那根 → 浮岛往东倒 → 砸中偏东的石板；留东北/东南那根 → 往西南倒 → 砸西边的塔
    const a = Math.PI + (i / 3) * Math.PI * 2;
    return {
        // 用 tower 而不是 beam：beam 的几何是横着的格构梁，做成支柱会变成躺在地上的小方块
        id, kind: 'tower' as const, mass: 14,
        pos: [Math.cos(a) * SKY_RADIUS, 1.05, Math.sin(a) * SKY_RADIUS] as [number, number, number],
        size: [0.22, 1.73, 0.22] as [number, number, number],
        yaw: (a * 180) / Math.PI,
        group: 'sky',
    };
});

/** 浮岛上的钟楼：三段，跟着浮岛一起塌。 */
const skyBody: SuckItemDef[] = ['sky-b0', 'sky-b1', 'sky-b2'].map((id, i) => ({
    id, kind: 'tower' as const, mass: 12 + i * 2,
    pos: [0, 2.55 + i * 0.52, 0] as [number, number, number],
    size: [0.52, 0.44, 0.52] as [number, number, number],
    color: (['cream', 'coral', 'teal'] as SuckColor[])[i],
    group: 'sky',
}));

/** 石板：压在矿口上。浮岛砸正就碎，砸裂只露一半，砸偏就得自己吸走。 */
const slabItem: SuckItemDef = {
    id: SLAB_ID, kind: 'panel', mass: 26,
    pos: [SLAB_X, 0.30, SLAB_Z], size: [1.4, 0.14, 1.4],
    color: 'cream', yaw: 0,
};

const slabPitIds = ['sp-0', 'sp-1', 'sp-2', 'sp-3', 'sp-4', 'sp-5', 'sp-6', 'sp-7'];
const slabPit: SuckItemDef[] = slabPitIds.map((id, i) => {
    const a = (i / 8) * Math.PI * 2;
    const r = i < 3 ? 0.22 : 0.45;
    return {
        id, kind: (i < 3 ? 'panel' : 'gear') as SuckItemDef['kind'],
        mass: i < 3 ? 5 : 3,
        pos: [SLAB_X + Math.cos(a) * r, 0.12, SLAB_Z + Math.sin(a) * r] as [number, number, number],
        size: (i < 3 ? [0.34, 0.10, 0.34] : [0.30, 0.12, 0.30]) as [number, number, number],
        color: (i < 3 ? 'coral' : 'teal') as SuckColor,
        supportBy: [SLAB_ID],
    };
});

/** 西侧塔：浮岛往西倒时会砸到它的腿，触发第二级塌落。 */
const E_TOWER_X = -1.9;
const E_TOWER_Z = -0.6;
const eLegIds = ['e-leg-0', 'e-leg-1', 'e-leg-2', 'e-leg-3'];
const eLegs: SuckItemDef[] = eLegIds.map((id, i) => {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    return {
        id, kind: 'beam' as const, mass: 16,
        pos: [E_TOWER_X + Math.cos(a) * 0.5, 0.55, E_TOWER_Z + Math.sin(a) * 0.5] as [number, number, number],
        size: [0.72, 0.32, 0.16] as [number, number, number],
        yaw: (a * 180) / Math.PI + 90,
        group: 'etower',
    };
});
const eBodyIds = ['e-b0', 'e-b1', 'e-b2'];
const eBody: SuckItemDef[] = eBodyIds.map((id, i) => ({
    id, kind: 'tower' as const, mass: 42,
    pos: [E_TOWER_X, 1.15 + i * 0.62, E_TOWER_Z] as [number, number, number],
    size: [0.62, 0.58, 0.62] as [number, number, number],
    color: (['teal', 'cream', 'teal'] as SuckColor[])[i],
    supportBy: eLegIds, group: 'etower',
}));
const eCap: SuckItemDef = {
    id: 'e-cap', kind: 'tower', mass: 26,
    pos: [E_TOWER_X, 3.0, E_TOWER_Z], size: [0.52, 0.46, 0.52],
    color: 'coral', supportBy: eBodyIds, group: 'etower',
};

const islandEItems: SuckItemDef[] = [
    ...skyPillars, ...skyBody,
    slabItem, ...slabPit,
    ...eLegs, ...eBody, eCap,
    ...scatter(51, 's', {
        kind: 'screw', count: 40, mass: 0.9, size: [0.30, 0.32, 0.30], rMin: 1.55, rMax: 2.9,
        avoid: (x, z) => Math.hypot(x - SLAB_X, z - SLAB_Z) < 1.15 || Math.hypot(x - E_TOWER_X, z - E_TOWER_Z) < 0.95,
    }),
    ...scatter(52, 'g', {
        kind: 'gear', count: 10, mass: 2.6, size: [0.72, 0.16, 0.72], rMin: 1.75, rMax: 2.9,
        avoid: (x, z) => Math.hypot(x - SLAB_X, z - SLAB_Z) < 1.25,
    }),
    ...scatter(53, 'p', { kind: 'panel', count: 10, mass: 6, size: [0.68, 0.08, 0.48], rMin: 1.8, rMax: 2.95, color: ['cream', 'teal', 'coral'] }),
    ...scatter(54, 'b', { kind: 'beam', count: 3, mass: 18, size: [1.0, 0.28, 0.18], rMin: 2.0, rMax: 2.95 }),
    { id: 'base-e', kind: 'base', mass: 60, pos: [2.15, 0.28, 1.6], size: [1.0, 0.48, 1.0] },
];

export const suck5: SuckLevelDef = {
    id: 'suck-5',
    title: '落岛',
    brief: '拆两根支柱，让上面的岛砸下来',
    duration: 100,
    islandRadius: 3.2,
    items: islandEItems,
    starRatio: [0.55, 0.7, 0.85],
    sinkRatio: 0.8,
    chainRadius: 1.5,
    // 浮岛往西倒时只砸得到 3 根塔腿，所以阈值设 3：砸断 3 根塔就塌
    collapseGroup: 'etower',
    collapseRoots: eLegIds,
    collapseThreshold: 2,
    skyIsland: {
        pos: SKY_CENTER,
        radius: SKY_RADIUS,
        pillarIds: SKY_PILLAR_IDS,
        threshold: 2,
        bodyIds: ['sky-b0', 'sky-b1', 'sky-b2'],
    },
    slab: {
        id: SLAB_ID,
        hitRadius: 0.6,
        grazeRadius: 1.2,
        pitItems: slabPitIds,
    },
};

export const SUCK_LEVELS: SuckLevelDef[] = [suck1, suck2, suck3, suck4, suck5];
