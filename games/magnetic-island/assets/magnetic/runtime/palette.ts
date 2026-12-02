// 珐琅机械调色板：纯数据，材质参数单一来源。黄铜骨架 + 搪瓷外壳 + 磁力青演出。
import type { Material, PartKind } from '../core/level-types';

export interface MaterialSpec {
    color: string;
    metalness: number;
    roughness: number;
    emissive?: string;
    emissiveIntensity?: number;
}

export const PALETTE: Record<string, MaterialSpec> = {
    brass: { color: '#b08d57', metalness: 0.9, roughness: 0.35 },
    enamelTeal: { color: '#17a398', metalness: 0.1, roughness: 0.5 },
    cream: { color: '#f3ead3', metalness: 0.05, roughness: 0.8 },
    coral: { color: '#e4572e', metalness: 0.2, roughness: 0.55 },
    magnet: { color: '#19e3ff', metalness: 0, roughness: 0.3, emissive: '#19e3ff', emissiveIntensity: 2.2 },
    island: { color: '#7a6a52', metalness: 0.35, roughness: 0.65 },
};

/** 零件材质：黄铜骨架件用黄铜，搪瓷外壳件按类型在青/奶油/珊瑚红间轮换。 */
export function partMaterial(material: Material, kind: PartKind, index: number): MaterialSpec {
    if (material === 'brass') return PALETTE.brass;
    const shells = [PALETTE.enamelTeal, PALETTE.cream, PALETTE.coral];
    return shells[index % shells.length];
}
