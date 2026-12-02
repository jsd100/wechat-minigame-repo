// 关卡数据模型：纯类型定义，不依赖引擎。

export type Material = 'brass' | 'enamel';
export type PartStatus = 'attached' | 'detached' | 'carried' | 'installed';
export type PartKind = 'panel' | 'beam' | 'gear' | 'weight';

export interface PartDef {
    id: string;
    kind: PartKind;
    material: Material;
    mass: number;
    /** shielded=true 的零件被遮挡，须先拆走覆盖它的零件才可被磁吸。 */
    shielded: boolean;
}

export interface ConnectionDef {
    id: string;
    a: string;
    b: string;
    detachable: boolean;
}

export interface SocketDef {
    id: string;
    /** 宿主零件 id，或 'world' 表示场景固定点。 */
    host: string;
    accepts: PartKind[];
    /** 配重等规则使用的力臂距离。 */
    distance: number;
}

export interface GoalDef {
    id: string;
    type: 'bridge' | 'counterweight' | 'power';
    /** bridge: 所需承力值；counterweight: 所需力矩；power: 1 表示须导通。 */
    required: number;
    socketIds: string[];
    sourceSocketId?: string;
    targetSocketId?: string;
}

export interface LevelData {
    id: string;
    title: string;
    minDetach: number;
    /** all=全部目标达成才通过（默认）；any=任一目标达成即通过（多方案取舍关）。 */
    goalMode?: 'all' | 'any';
    parts: PartDef[];
    connections: ConnectionDef[];
    sockets: SocketDef[];
    goals: GoalDef[];
}
