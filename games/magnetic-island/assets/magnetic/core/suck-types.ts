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
}

/** 一关。 */
export interface SuckLevelDef {
    id: string;
    title: string;
    brief: string;
    /** 秒。 */
    duration: number;
    islandRadius: number;
    items: SuckItemDef[];
    /** 一星 / 二星 / 三星的质量占比。 */
    starRatio: [number, number, number];
    /** 该组失去支撑时整体倾倒（塔）。 */
    collapseGroup?: string;
    /** 明确的承重件：这些死到一定数量就触发倾倒。不填则取该组里没有 supportBy 的成员。 */
    collapseRoots?: string[];
    /** collapseRoots 里死到几根就倒；默认全死。第 4 关是 4 根死 3 根。 */
    collapseThreshold?: number;
    /** 矿口位置：平台倒向它就算砸住，倒向另一侧就露出来。 */
    pit?: [number, number];
    /** 矿口里被平台压着的件：平台倒了、且倒向另一侧，这些件才开放。 */
    pitItems?: string[];
    /** 累计吸到该比例，岛开始下沉。 */
    sinkRatio: number;
    /** 整岛自转角速度（弧度/秒），0 为不转。 */
    spin?: number;
}
