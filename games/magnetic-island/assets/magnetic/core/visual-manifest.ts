// 英雄件清单：Blender 生成什么、多少三角面、是否动态。
// 纯数据，不 import cc；asset-kit 按 id/file 加载，SuckKit 按 id 取 Mesh。
export type VisualAssetId =
    | 'island'
    | 'tower'
    | 'gear'
    | 'panel'
    | 'beam'
    | 'base'
    | 'rock'
    | 'screw'
    | 'crate'
    | 'plank'
    | 'bush'
    | 'grass'
    | 'flower'
    | 'roots'
    | 'distant-island'
    | 'cloud';

export interface VisualAssetSpec {
    id: VisualAssetId;
    file: string;
    triBudget: [number, number];
    dynamic: boolean;
}

export const HERO_ASSETS: VisualAssetSpec[] = [
    { id: 'island', file: 'heroes/island.glb', triBudget: [3000, 5000], dynamic: false },
    { id: 'tower', file: 'heroes/tower.glb', triBudget: [300, 600], dynamic: true },
    { id: 'gear', file: 'heroes/gear.glb', triBudget: [60, 140], dynamic: true },
    { id: 'panel', file: 'heroes/panel.glb', triBudget: [80, 160], dynamic: true },
    { id: 'beam', file: 'heroes/beam.glb', triBudget: [80, 160], dynamic: true },
    { id: 'base', file: 'heroes/base.glb', triBudget: [60, 120], dynamic: true },
    { id: 'rock', file: 'heroes/rock.glb', triBudget: [20, 80], dynamic: true },
    { id: 'screw', file: 'heroes/screw.glb', triBudget: [20, 60], dynamic: true },
    { id: 'crate', file: 'heroes/crate.glb', triBudget: [80, 140], dynamic: false },
    { id: 'plank', file: 'heroes/plank.glb', triBudget: [40, 80], dynamic: false },
    { id: 'bush', file: 'heroes/bush.glb', triBudget: [60, 120], dynamic: false },
    { id: 'grass', file: 'heroes/grass.glb', triBudget: [10, 20], dynamic: false },
    { id: 'flower', file: 'heroes/flower.glb', triBudget: [8, 16], dynamic: false },
    { id: 'roots', file: 'heroes/roots.glb', triBudget: [20, 40], dynamic: false },
    { id: 'distant-island', file: 'background/distant-island.glb', triBudget: [100, 200], dynamic: false },
    { id: 'cloud', file: 'background/cloud.glb', triBudget: [60, 150], dynamic: false },
];

/** 可吸物件的视觉放大：只放大视觉，吸附判定仍用 def.size。 */
export const ITEM_VISUAL_SCALE = 1.15;
