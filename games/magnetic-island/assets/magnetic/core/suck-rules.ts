// 磁力吞噬：纯规则。等级、可吸判定、连击半径、星级。不依赖引擎，可单测。
import type { SuckItemDef, SuckLevelDef } from './suck-types';

/** 六级磁力：可吸质量上限、吸附半径、磁核视觉半径、升到本级所需累计质量。 */
export interface MagnetTier {
    level: number;
    massCap: number;
    radius: number;
    coreRadius: number;
    need: number;
}

export const MAGNET_TIERS: readonly MagnetTier[] = [
    { level: 1, massCap: 1.0, radius: 1.35, coreRadius: 0.22, need: 0 },
    { level: 2, massCap: 3.0, radius: 1.35, coreRadius: 0.26, need: 8 },
    { level: 3, massCap: 9.0, radius: 1.35, coreRadius: 0.30, need: 30 },
    { level: 4, massCap: 25.0, radius: 1.35, coreRadius: 0.35, need: 80 },
    { level: 5, massCap: 70.0, radius: 1.35, coreRadius: 0.40, need: 170 },
    { level: 6, massCap: Number.POSITIVE_INFINITY, radius: 1.35, coreRadius: 0.46, need: 300 },
];

/** 累计质量对应的等级。 */
export function tierForMass(totalMass: number): MagnetTier {
    let out = MAGNET_TIERS[0];
    for (const t of MAGNET_TIERS) if (totalMass >= t.need) out = t;
    return out;
}

/** 升到下一级还差多少；已满级返回 null。 */
export function nextTierAt(totalMass: number): number | null {
    const cur = tierForMass(totalMass);
    const next = MAGNET_TIERS.find((t) => t.level === cur.level + 1);
    return next ? next.need : null;
}

/** 等级够不够吸这件。 */
export function canSuck(item: SuckItemDef, level: number): boolean {
    if (item.fixed) return false;
    const tier = MAGNET_TIERS[Math.min(MAGNET_TIERS.length, Math.max(1, level)) - 1];
    return item.mass <= tier.massCap + 1e-6;
}

/** 磁力能抬起的高度（相对磁核）。塔身、塔顶超出这个上限，唯一解是让它塌下来。 */
export function liftHeight(level: number): number {
    const lv = Math.min(MAGNET_TIERS.length, Math.max(1, level));
    return 0.58 + (lv - 1) * 0.34;
}

/** 当前磁力能不能在这个高度上抓住物件。 */
export function canReach(level: number, itemY: number, coreY: number): boolean {
    return itemY - coreY <= liftHeight(level) + 1e-6;
}

/** 连击对半径的加成：每满 4 层 +8%，上限 +48%。 */
export function comboRadiusBonus(combo: number): number {
    if (combo < 4) return 0;
    return Math.min(0.48, Math.floor(combo / 4) * 0.08);
}

export function effRadius(level: number, combo: number): number {
    const tier = MAGNET_TIERS[Math.min(MAGNET_TIERS.length, Math.max(1, level)) - 1];
    return tier.radius * (1 + comboRadiusBonus(combo));
}

/** 支撑关系：supportBy 里还有一个没被吸走，就算被压着。 */
export function isBlocked(item: SuckItemDef, remaining: ReadonlySet<string>): boolean {
    if (!item.supportBy?.length) return false;
    return item.supportBy.some((id) => remaining.has(id));
}

/** 关卡总质量（不含不可吸物件）。 */
export function totalSuckableMass(level: SuckLevelDef): number {
    return level.items.reduce((sum, it) => sum + (it.fixed ? 0 : it.mass), 0);
}

/** 0 / 1 / 2 / 3 星。 */
export function starsFor(ratio: number, thresholds: readonly [number, number, number]): number {
    if (ratio >= thresholds[2]) return 3;
    if (ratio >= thresholds[1]) return 2;
    if (ratio >= thresholds[0]) return 1;
    return 0;
}

/** 本局评级标签。 */
export function rankLabel(stars: number): string {
    return ['未通关', '通路初开', '磁力成形', '吸空整岛'][Math.max(0, Math.min(3, stars))];
}
