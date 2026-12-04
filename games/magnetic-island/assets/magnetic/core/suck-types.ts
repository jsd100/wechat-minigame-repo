// 磁力吞噬：数据模型。只描述“这一关有什么”，不含表现与判定。
export type SuckKind = 'screw' | 'gear' | 'panel' | 'beam' | 'tower' | 'base' | 'rock';

export type SuckColor = 'cream' | 'teal' | 'coral';

/** 一个可吸（或不可吸）的物件。 */
export interface SuckItemDef {
    id: string;
    kind: SuckKind;
    /** 质量。等级不够时吸不动。 */
    mass: number;
    /** 世界坐标（岛面 y≈0.18）。 */
    pos: [number, number, number];
    /** 大致尺寸，用于生成几何与判定包围。 */
    size: [number, number, number];
    color?: SuckColor;
    /** 初始水平朝向（度）。 */
    yaw?: number;
    /** 成组：同组物件共享“支撑”关系。 */
    group?: string;
    /** 支撑件：这些 id 全被吸走后，本件才可吸。 */
    supportBy?: string[];
    /** 不可吸（岩石、混凝土），只挡路。 */
    fixed?: boolean;
    /** 视觉：塔段顶部是否带灯塔顶（仅影响建模，不参与规则）。 */
    roof?: boolean;
}

/** 主岛上方的浮岛：支柱拆到阈值就整座倾倒。 */
export interface SkyIslandDef {
    /** 浮岛中心（世界坐标）。 */
    pos: [number, number, number];
    /** 浮岛半径。 */
    radius: number;
    /** 支柱 id：这些件死到 threshold 根，浮岛就倒。 */
    pillarIds: string[];
    /** 死几根就倒，默认 2。 */
    threshold?: number;
    /** 跟着一起倒的件（钟楼）。 */
    bodyIds: string[];
}

/** 浮岛砸下来的目标石板：落点距离决定砸碎 / 砸裂 / 砸偏。 */
export interface SlabDef {
    id: string;
    /** 正中半径：石板碎、矿全露。 */
    hitRadius: number;
    /** 擦边半径：石板裂、只露一半矿。 */
    grazeRadius: number;
    /** 石板下的矿：正中全放，擦边放一半。 */
    pitItems: string[];
}

/** 一关。 */
export interface SuckLevelDef {
    id: string;
    title: string;
    brief: string;
    /** 秒。 */
    duration: number;
    islandRadius: number;
    /** 磁核出生点 [x, z]：结构立在岛中央时，出生点要避开它，否则开局磁核卡在结构里 */
    spawn?: [number, number];
    items: SuckItemDef[];
    /** 一星 / 二星 / 三星的质量占比。 */
    starRatio: [number, number, number];
    /** 该组失去支撑时整体倾倒（塔）。 */
    /** 一个关卡可以有多组可拆结构（塔、石柱平台…），每组独立塌一次 */
    collapseGroup?: string | string[];
    /** 明确的承重件：这些死到一定数量就触发倾倒。不填则取该组里没有 supportBy 的成员。 */
    collapseRoots?: string[];
    /** 多组结构时按 group 给承重件；单组仍用 collapseRoots */
    collapseRootsByGroup?: Record<string, string[]>;
    /** collapseRoots 里死到几根就倒；默认全死。第 4 关是 4 根死 3 根。 */
    collapseThreshold?: number;
    collapseThresholdByGroup?: Record<string, number>;
    /** 矿口位置：平台倒向它就算砸住，倒向另一侧就露出来。 */
    pit?: [number, number];
    /** 矿口里被平台压着的件：平台倒了、且倒向另一侧，这些件才开放。 */
    pitItems?: string[];
    /** 累计吸到该比例，岛开始下沉。 */
    sinkRatio: number;
    /** 整岛自转角速度（弧度/秒），0 为不转。 */
    spin?: number;
    /** 塌落冲击半径：砸下来的东西在这个半径内的承重件会被砸碎。默认 1.5。 */
    chainRadius?: number;
    /** 主岛上方的浮岛。 */
    skyIsland?: SkyIslandDef;
    /** 浮岛砸下来的目标石板。 */
    slab?: SlabDef;
    /** 结构塌下来能砸碎的其它目标：落点附近的 id 被砸碎，reveal 里的件解除封锁 */
    crushTargets?: { id: string; reveal: string[]; radius?: number }[];
}
