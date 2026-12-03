// 磁极机关玩法的数据模型：纯类型，不依赖引擎。
// 一关 = 若干磁极环 + 一条桥路线。环的档位决定构件位姿，构件填上缺口，车才走得过去。

/** 一个构件在某个档位下的位姿。 */
export interface FlowPose {
    pos: [number, number, number];
    /** 欧拉角（度）。 */
    rot: [number, number, number];
}

export interface FlowCargoDef {
    /** 对应 LevelData.parts 里的零件 id（外观沿用零件建模）。 */
    partId: string;
    /** 桥板用哪种搪瓷色；不填按顺序轮换。 */
    color?: 'cream' | 'teal' | 'coral';
    /** slab=桥板（默认），weight=配重砝码。 */
    shape?: 'slab' | 'weight';
    /** 3 个档位：0 / 1 / 2。 */
    poses: [FlowPose, FlowPose, FlowPose];
}

export interface FlowRingDef {
    id: string;
    /** 环中心的世界坐标。 */
    position: [number, number, number];
    /** 初始档位 0..2。 */
    initial: number;
    cargos: FlowCargoDef[];
}

export interface FlowGapDef {
    id: string;
    centerX: number;
    halfWidth: number;
    /** 填这块缺口的构件 partId。 */
    filler: string;
    /** 构件处于该档位时算填上。 */
    filledAt: number;
}

export interface FlowLaneDef {
    fromX: number;
    toX: number;
}

export interface FlowRouteDef {
    /** 桥所在的 z。 */
    z: number;
    /** 可行驶平台，数量 = 缺口数 + 1，从左到右。 */
    lanes: FlowLaneDef[];
    gaps: FlowGapDef[];
    /** 终点 x（车驶到这里算到达）。 */
    finishX: number;
}

export interface FlowGateDef {
    /** 控制闸门的构件 partId。 */
    cargo: string;
    openAt: number;
    /** 闸门所在 x。 */
    x: number;
    closedY: number;
    openY: number;
}

export interface FlowLevelDef {
    id: string;
    title: string;
    /** 顶部一句话目标。 */
    brief: string;
    rings: FlowRingDef[];
    route: FlowRouteDef;
    gate?: FlowGateDef;
    /** 首次引入拨环的关卡：显示手指脉冲提示。 */
    coach?: boolean;
}
