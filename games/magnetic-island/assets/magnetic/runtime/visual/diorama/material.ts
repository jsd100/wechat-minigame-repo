// `diorama-lit` 材质的运行时封装。
// 只暴露低模粉彩需要的几种预设：实色、英雄件顶点色、天空、云、发光、雾参数。
import { EffectAsset, Material, Vec4 } from 'cc';
import type { IMaterialInfo } from 'cc';
import { VISUAL_PALETTE } from '../../../core/visual-palette';

export interface DioramaMaterialOptions {
    /** 使用 COLOR_0：RGB 反照率，A 烘焙 AO。 */
    vertexColor?: boolean;
    /** 是否让顶点色 A 参与 AO；默认 true。 */
    ao?: boolean;
    /** 走 transparent technique。 */
    transparent?: boolean;
    /** 走 additive technique；用于极光、魔法阵、光丝。 */
    additive?: boolean;
    /** 磁极光带：顶点朝目标方向拉伸。 */
    magnetRibbon?: boolean;
    /** 磁流体壳：顶点沿法线低频抖动。 */
    magnetWobble?: boolean;
    /** 实体磁核：增加镜面高光与冷色边缘。 */
    magnetCore?: boolean;
    /** 顶点色 A 参与输出 alpha；用于魔法阵/极光的分段亮度。 */
    vertexAlpha?: boolean;
    /** 跳过光照，只输出主色（天空、云、发光）。 */
    unlit?: boolean;
    /** 云专用：保留面，但把明暗压到粉白之间。 */
    cloud?: boolean;
    /** 主色 alpha；透明材质用。 */
    alpha?: number;
    /** 需要独占材质时传唯一 key（例如可高亮的零件）。 */
    cacheKey?: string;
}

export interface DioramaMaterialLibrary {
    lit(colorHex: string, options?: DioramaMaterialOptions): Material;
    /** 传入已经在线性空间的 rgba（顶点色/预转换色板），避免二次 gamma。 */
    litLinear(color: [number, number, number, number], options?: DioramaMaterialOptions): Material;
    hero(): Material;
    sky(): Material;
    cloud(alpha?: number): Material;
    glow(colorHex: string, intensity?: number): Material;
    fog(material: Material): Material;
}

const SHADE_TINT = '#8A7A62';
const LIGHT_TINT = '#FFF1D6';
const AMBIENT_SKY = '#C9DCD8';
const AMBIENT_GROUND = '#D8C8AC';
const FOG_START = 28;
const FOG_END = 75;

export function srgbToLinear(channel: number): number {
    return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
}

/** 十六进制显示色 → 近似线性色；Cocos 输出端会再做一次 LinearToSRGB。 */
export function hexToSrgb(hex: string, alpha = 1): [number, number, number, number] {
    const h = hex.replace('#', '');
    const r = parseInt(h.slice(0, 2), 16) / 255;
    const g = parseInt(h.slice(2, 4), 16) / 255;
    const b = parseInt(h.slice(4, 6), 16) / 255;
    // Cocos 输出端会做一次 LinearToSRGB；这里用 gamma 2.0 近似，颜色才不会像 2.2 那样发闷。
    return [r ** 2.0, g ** 2.0, b ** 2.0, alpha];
}

export function rgbaToHex(color: [number, number, number, number]): string {
    const to = (v: number): string => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
    return `#${to(color[0])}${to(color[1])}${to(color[2])}`;
}

export function createDioramaMaterials(effect: EffectAsset): DioramaMaterialLibrary {
    const cache = new Map<string, Material>();
    const memo = (key: string, make: () => Material): Material => {
        let m = cache.get(key);
        if (!m) { m = make(); cache.set(key, m); }
        return m;
    };

    const makeRaw = (color: [number, number, number, number], options: DioramaMaterialOptions = {}): Material => {
        const defines: Record<string, boolean> = {};
        if (options.vertexColor) defines.USE_VERTEX_COLOR = true;
        if (options.unlit) defines.USE_UNLIT = true;
        if (options.cloud) defines.USE_CLOUD = true;
        if (options.magnetRibbon) defines.USE_MAGNET_RIBBON = true;
        if (options.magnetWobble) defines.USE_MAGNET_WOBBLE = true;
        if (options.magnetCore) defines.USE_MAGNET_CORE = true;
        if (options.vertexAlpha) defines.USE_VERTEX_ALPHA = true;
        const m = new Material();
        m.initialize({
            effectAsset: effect,
            technique: options.additive ? 2 : options.transparent ? 1 : 0,
            defines,
        } as unknown as IMaterialInfo);

        m.setProperty('mainColor', new Vec4(color[0], color[1], color[2], color[3]));
        m.setProperty('shadeTint', new Vec4(...hexToSrgb(SHADE_TINT)));
        m.setProperty('lightColor', new Vec4(...hexToSrgb(LIGHT_TINT)));
        m.setProperty('ambientSky', new Vec4(...hexToSrgb(AMBIENT_SKY)));
        m.setProperty('ambientGround', new Vec4(...hexToSrgb(AMBIENT_GROUND)));
        m.setProperty('fogColor', new Vec4(...hexToSrgb(VISUAL_PALETTE.fog)));
        m.setProperty('lightDir', new Vec4(0.35, 0.8, 0.45, 0));
        m.setProperty('fogStart', FOG_START);
        m.setProperty('fogEnd', FOG_END);
        m.setProperty('aoStrength', options.ao === false ? 0 : 1);
        m.setProperty('useVertexColor', options.vertexColor ? 1 : 0);
        return m;
    };

    const make = (colorHex: string, options: DioramaMaterialOptions = {}): Material => {
        const [r, g, b] = hexToSrgb(colorHex);
        return makeRaw([r, g, b, options.alpha ?? 1], options);
    };

    return {
        lit: (colorHex, options = {}) => {
            const base = `lit:${colorHex}:${options.vertexColor ? 1 : 0}:${options.ao === false ? 0 : 1}:${options.transparent ? 1 : 0}:${options.additive ? 1 : 0}:${options.unlit ? 1 : 0}:${options.cloud ? 1 : 0}:${options.magnetRibbon ? 1 : 0}:${options.magnetWobble ? 1 : 0}:${options.magnetCore ? 1 : 0}:${options.vertexAlpha ? 1 : 0}:${options.alpha ?? 1}`;
            const key = options.cacheKey ? `${base}:${options.cacheKey}` : base;
            return memo(key, () => make(colorHex, options));
        },
        litLinear: (color, options = {}) => memo(`lin:${color.join(',')}:${options.vertexColor ? 1 : 0}:${options.ao === false ? 0 : 1}:${options.transparent ? 1 : 0}:${options.unlit ? 1 : 0}:${options.cloud ? 1 : 0}:${options.magnetCore ? 1 : 0}:${options.vertexAlpha ? 1 : 0}:${color[3]}`, () => makeRaw(color, options)),
        hero: () => memo('hero', () => make('#FFFFFF', { vertexColor: true, ao: true })),
        sky: () => memo('sky', () => make(VISUAL_PALETTE.skyTop, { unlit: true, ao: false })),
        cloud: (alpha = 1) => memo(`cloud:${alpha}`, () => make('#FFFFFF', { transparent: true, unlit: true, ao: false, alpha })),
        glow: (colorHex, intensity = 2.2) => {
            const key = `glow:${colorHex}:${intensity}`;
            return memo(key, () => {
                const m = make(colorHex, { unlit: true, ao: false });
                const [r, g, b] = hexToSrgb(colorHex);
                m.setProperty('mainColor', new Vec4(r * intensity, g * intensity, b * intensity, 1));
                return m;
            });
        },
        fog: (material) => {
            material.setProperty('fogColor', new Vec4(...hexToSrgb(VISUAL_PALETTE.fog)));
            material.setProperty('fogStart', FOG_START);
            material.setProperty('fogEnd', FOG_END);
            return material;
        },
    };
}
