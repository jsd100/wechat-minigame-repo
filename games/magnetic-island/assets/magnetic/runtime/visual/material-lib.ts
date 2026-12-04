// 材质库：加载贴图，构建共享 PBR 材质（黄铜 / 釉面搪瓷 / 草地 / 岩石 / 自发光）。
import { AssetManager, EffectAsset, ImageAsset, Material, Texture2D, TextureCube, Vec3, Vec4, assetManager, gfx, resources } from "cc";
import type { IMaterialInfo } from "cc";
import { VISUAL_PALETTE } from "../../core/visual-palette";
import { createDioramaMaterials, hexToSrgb, rgbaToHex, type DioramaMaterialLibrary } from "./diorama/material";

export const ENAMEL = {
    cream: [0.961, 0.937, 0.863, 1] as [number, number, number, number],
    teal: [0.376, 0.741, 0.722, 1] as [number, number, number, number],
    coral: [0.898, 0.443, 0.376, 1] as [number, number, number, number],
    ink: [0.16, 0.19, 0.24, 1] as [number, number, number, number],
};

export const CYAN = [0.10, 0.85, 0.80, 1] as [number, number, number, number];

export type MagnetMaterialKind = 'core' | 'shell' | 'star' | 'seam' | 'ribbon' | 'ribbonGlow' | 'field' | 'thread' | 'spark' | 'aura';

export interface TextureSet { grass: Texture2D | null; rock: Texture2D | null; brass: Texture2D | null; tuft: Texture2D | null; cloud: Texture2D | null; }

export interface MaterialLibrary {
    textures: TextureSet;
    standard: EffectAsset | null;
    /** 自定义 diorama-lit 是否加载成功；false 时所有材质退回哑光 standard。 */
    diorama: boolean;
    /** 英雄件：顶点色反照率 + 顶点色 A 烘焙 AO。 */
    hero(): Material;
    heroSoft(): Material;
    /** 拉丝黄铜，高金属度。 */
    brass(tiling?: number, uniqueKey?: string): Material;
    /** 背景黄铜：机器山等不可操作的装饰件，比可操作零件更暗更哑。 */
    brassDim(tiling?: number): Material;
    /** 亮釉搪瓷：低粗糙度、强高光。 */
    enamel(color: [number, number, number, number]): Material;
    grass(): Material;
    rock(): Material;
    /** 岛底岩层：浅米灰、无贴图的干净石材，和草地/黄铜拉开明度。 */
    stone(): Material;
    /** 草丛透明贴片（alpha test）。 */
    tuft(): Material;
    /** 云朵贴片（半透明，配 Billboard 用）。alpha 决定云层的远近虚实。 */
    cloud(alpha?: number): Material;
    cloudTint(colorHex: string, alpha?: number): Material;
    /** 低模云团：受光但阴影偏冷蓝，避免云底被地面环境光染成绿色。 */
    cloudPuff(colorHex: string): Material;
    cloudSoft(colorHex: string): Material;
    /** 云海：顶点色烘焙明暗的整片低模云床。 */
    cloudSea(): Material;
    /**
     * 手绘 sprite：等距插画贴片。贴图异步补上，补上之前是一片白，
     * 所以调用方必须保证"第一帧就渲染"不是关键（物件都是静态摆放，晚一帧无所谓）。
     */
    sprite(key: string): Material;
    /** 自发光（磁力光带 / 插座光环）。 */
    glow(color: [number, number, number, number], intensity?: number): Material;
    /** 磁核专用预设：核、流体壳、白星、赤缝、极光带、魔法阵、光丝、粒子。 */
    magnet(kind: MagnetMaterialKind): Material;
    /** 接地阴影：透明深色圆片，补实时阴影在低配/背光角度下的缺失。 */
    shadow(alpha?: number): Material;
    /** 纯色哑光（花瓣、远景等）。 */
    flat(color: [number, number, number, number]): Material;
}

/**
 * 美术资源独立成一个 `art` Bundle：它被打进微信小游戏分包，
 * 主包只留脚本和场景，主包体积才压得进 4MB。
 * 这个 Bundle 必须在 loadMaterials 之前加载完，否则贴图会全部降级成纯色。
 */
let artBundle: AssetManager.Bundle | null = null;

export async function loadArtBundle(): Promise<AssetManager.Bundle | null> {
    if (artBundle) return artBundle;
    artBundle = await new Promise<AssetManager.Bundle | null>((resolve) => {
        assetManager.loadBundle('art', (err: Error | null, bundle: AssetManager.Bundle) => {
            if (err || !bundle) { console.warn('[magnetic] art bundle 加载失败', err?.message ?? ''); resolve(null); return; }
            resolve(bundle);
        });
    });
    return artBundle;
}

function loadTexture(path: string): Promise<Texture2D | null> {
    return new Promise((resolve) => {
        // 注意：图片资源的 Texture2D 子资源路径是 <path>/texture，直接用 <path> 带 Texture2D 类型会查不到
        // art bundle 缺失时退回内置 resources：两种部署方式共用同一份加载代码
        const loader: AssetManager.Bundle = resources;
        loader.load(`${path}/texture`, Texture2D, (err: Error | null, tex: Texture2D) => {
            if (err || !tex) { console.warn(`[magnetic] 贴图加载失败: ${path}`, err?.message ?? ''); resolve(null); return; }
            tex.setWrapMode(Texture2D.WrapMode.REPEAT, Texture2D.WrapMode.REPEAT);
            resolve(tex);
        });
    });
}

/**
 * 贴图类属性必须同时声明对应宏（USE_ALBEDO_MAP / USE_EMISSIVE_MAP），否则 setProperty 只绑定
 * sampler 而着色器仍走无贴图分支，画面会是没有纹理的纯色。
 */
export function makeMaterial(standard: EffectAsset | null, defines: Record<string, boolean> = {}): Material {
    const m = new Material();
    const info = { defines, ...(standard ? { effectAsset: standard } : { effectName: 'builtin-standard' }) };
    m.initialize(info as unknown as IMaterialInfo);
    return m;
}

function setTiling(m: Material, t: number): void {
    m.setProperty('tilingOffset', new Vec4(t, t, 0, 0));
}

/** 运行时生成一张竖向渐变图供天空球使用。 */
export function makeSkyTexture(): Texture2D {
    const h = 256; const w = 512;
    const data = new Uint8Array(w * h * 4);
    const rgb = (hex: string): [number, number, number] => { const [r, g, b] = hexToSrgb(hex); return [r, g, b]; };
    const top = rgb('#8FC9DA');
    const upper = rgb('#BFE3E4');
    const horizon = rgb('#F3EFDA');
    const lower = rgb('#E6EEE3');
    for (let y = 0; y < h; y += 1) {
        const t = y / (h - 1);
        const c = t < 0.55 ? lerp3(top, upper, t / 0.55)
            : t < 0.86 ? lerp3(upper, horizon, (t - 0.55) / 0.31)
            : lerp3(horizon, lower, Math.min(1, (t - 0.86) / 0.14));
        for (let x = 0; x < w; x += 1) {
            const i = (y * w + x) * 4;
            data[i] = Math.round(c[0] * 255);
            data[i + 1] = Math.round(c[1] * 255);
            data[i + 2] = Math.round(c[2] * 255);
            data[i + 3] = 255;
        }
    }

    const image = new ImageAsset({ _data: data, width: w, height: h, format: gfx.Format.RGBA8, _compressed: false } as any);
    const tex = new Texture2D();
    tex.image = image;
    tex.setWrapMode(Texture2D.WrapMode.REPEAT, Texture2D.WrapMode.CLAMP_TO_EDGE);
    tex.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
    return tex;
}

function lerp3(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function loadDioramaEffect(): Promise<EffectAsset | null> {
    return new Promise((resolve) => {
        resources.load('effects/diorama-lit', EffectAsset, (err: Error | null, asset: EffectAsset) => {
            if (err || !asset) {
                console.warn('[magnetic] diorama-lit 加载失败，材质退回哑光 standard', err?.message ?? '');
                resolve(null);
                return;
            }
            resolve(asset);
        });
    });
}

export async function loadMaterials(standard: EffectAsset | null): Promise<MaterialLibrary> {
    const [grass, rock, brass, tuft, cloud, effect] = await Promise.all([
        loadTexture('textures/grass'), loadTexture('textures/rock'), loadTexture('textures/brass'), loadTexture('textures/grass-tuft'),
        loadTexture('textures/cloud'), loadDioramaEffect(),
    ]);
    const diorama: DioramaMaterialLibrary | null = effect ? createDioramaMaterials(effect) : null;
    const cache = new Map<string, Material>();
    const spriteCache = new Map<string, Material>();
    const memo = (key: string, make: () => Material): Material => {
        let m = cache.get(key);
        if (!m) { m = make(); cache.set(key, m); }
        return m;
    };
    const fallback = (color: [number, number, number, number], roughness = 1): Material => {
        const m = makeMaterial(standard, {});
        m.setProperty('mainColor', new Vec4(color[0], color[1], color[2], color[3]));
        m.setProperty('metallic', 0);
        m.setProperty('roughness', roughness);
        m.setProperty('specularIntensity', 0);
        return m;
    };
    const hex = (color: [number, number, number, number]): string => rgbaToHex(color);
    const magnetFallback = (colorHex: string, alpha = 1): Material => {
        const c = hexToSrgb(colorHex);
        return fallback([c[0], c[1], c[2], alpha], 0.9);
    };

    return {
        textures: { grass, rock, brass, tuft, cloud },
        standard,
        diorama: !!diorama,
        hero: () => memo('hero', () => diorama ? diorama.hero() : fallback([1, 1, 1, 1])),
        heroSoft: () => memo('hero-soft', () => {
            if (!diorama) return fallback([1, 1, 1, 1]);
            const m = diorama.lit('#FFFFFF', { vertexColor: true, ao: true, cacheKey: 'hero-soft' });
            m.setProperty('aoStrength', 0.35);
            return m;
        }),
        brass: (_t = 1, uniqueKey = '') => memo(uniqueKey ? `brass-unique:${uniqueKey}` : 'brass', () => diorama
            ? diorama.lit(VISUAL_PALETTE.brassGold, { ao: false, cacheKey: uniqueKey || undefined })
            : fallback([0.914, 0.722, 0.361, 1])),
        brassDim: (t = 2) => memo(`brass-dim:${t}`, () => diorama
            ? diorama.lit(VISUAL_PALETTE.rockLit, { ao: false })
            : fallback([0.706, 0.573, 0.369, 1])),
        enamel: (color) => memo(`enamel:${hex(color)}`, () => diorama
            ? diorama.lit(hex(color), { ao: false })
            : fallback([color[0], color[1], color[2], color[3]], 0.9)),
        grass: () => memo('grass', () => diorama
            ? diorama.lit(VISUAL_PALETTE.grassLit, { ao: false })
            : fallback([0.474, 0.706, 0.302, 1])),
        rock: () => memo('rock', () => diorama
            ? diorama.lit(VISUAL_PALETTE.rockMid, { ao: false })
            : fallback([0.741, 0.596, 0.404, 1])),
        stone: () => memo('stone', () => diorama
            ? diorama.lit(VISUAL_PALETTE.rockLit, { ao: false })
            : fallback([0.867, 0.757, 0.569, 1])),
        tuft: () => memo('tuft', () => {
            if (diorama) return diorama.lit(VISUAL_PALETTE.grassShade, { ao: false });
            const m = makeMaterial(standard, tuft ? { USE_ALBEDO_MAP: true, USE_ALPHA_TEST: true } : {});
            m.setProperty('roughness', 1);
            m.setProperty('metallic', 0);
            m.setProperty('specularIntensity', 0);
            m.setProperty('alphaThreshold', 0.45);
            if (tuft) m.setProperty('mainTexture', tuft);
            else m.setProperty('mainColor', new Vec4(0.40, 0.70, 0.26, 1));
            return m;
        }),
        cloudTint: (colorHex, alpha = 1) => memo(`cloud-tint:${colorHex}:${alpha}`, () => diorama
            ? diorama.lit(colorHex, { transparent: true, unlit: true, ao: false, alpha })
            : fallback([1, 1, 1, alpha])),
        cloudSea: () => memo('cloud-sea', () => diorama
            ? diorama.lit('#FFFFFF', { vertexColor: true, unlit: true, ao: false })
            : fallback([1, 1, 1, 1])),
        cloudPuff: (colorHex) => memo(`cloud-puff:${colorHex}`, () => {
            if (!diorama) return fallback([1, 1, 1, 1]);
            // 云要有一点点面，但不能有石头的深阴影：受光/背光都压到同一档粉白。
            const m = diorama.lit(colorHex, { ao: false, cloud: true });
            m.setProperty('shadeTint', new Vec4(...hexToSrgb('#B9CDD2')));
            m.setProperty('ambientSky', new Vec4(...hexToSrgb('#E2EEEE')));
            m.setProperty('ambientGround', new Vec4(...hexToSrgb('#F0E6D0')));
            m.setProperty('lightColor', new Vec4(...hexToSrgb('#FFFDF7')));
            m.setProperty('fogStart', 5);
            m.setProperty('fogEnd', 42);
            return m;
        }),
        cloudSoft: (colorHex) => memo(`cloud-soft:${colorHex}`, () => {
            if (!diorama) return fallback([1, 1, 1, 1]);
            // 云：保留低模切面，但阴影只压到浅蓝灰，不能压成石头。
            const m = diorama.lit(colorHex, { ao: false, cacheKey: 'cloud-soft' });
            m.setProperty('shadeTint', new Vec4(...hexToSrgb('#C8D8DC')));
            m.setProperty('ambientSky', new Vec4(...hexToSrgb('#E8F2EE')));
            m.setProperty('ambientGround', new Vec4(...hexToSrgb('#F0E7D4')));
            m.setProperty('fogStart', 20);
            m.setProperty('fogEnd', 70);
            return m;
        }),
        cloud: (alpha = 1) => memo(`cloud:${alpha}`, () => {
            if (diorama) return diorama.cloud(alpha);
            const m = makeMaterial(standard, cloud ? { USE_ALBEDO_MAP: true, USE_TRANSPARENT: true } : {});
            m.setProperty('mainColor', new Vec4(1, 1, 1, alpha));
            m.setProperty('roughness', 1);
            m.setProperty('metallic', 0);
            m.setProperty('specularIntensity', 0);
            if (cloud) m.setProperty('mainTexture', cloud);
            return m;
        }),
        sprite: (key) => {
            const hit = spriteCache.get(key);
            if (hit) return hit;
            const m = makeMaterial(standard, { USE_ALBEDO_MAP: true, USE_ALPHA_TEST: true });
            m.setProperty('mainColor', new Vec4(1, 1, 1, 1));
            m.setProperty('alphaThreshold', 0.42);
            // 贴图本身已经是"画好的成品光"，材质只做轻微着色，粗糙度拉满避免二次高光
            m.setProperty('roughness', 0.92);
            m.setProperty('metallic', 0);
            m.setProperty('specularIntensity', 0.15);
            // 插画自带明暗，再吃一遍场景光会发闷；补一点自发光把它提回画好的亮度
            m.setProperty('emissive', new Vec4(1, 1, 1, 1));
            m.setProperty('emissiveScale', new Vec3(0.13, 0.13, 0.13));
            spriteCache.set(key, m);
            resources.load(`textures/sprites/${key}/texture`, Texture2D, (err: Error | null, tex: Texture2D) => {
                if (!err && tex) { tex.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE, Texture2D.WrapMode.CLAMP_TO_EDGE); m.setProperty('mainTexture', tex); }
                else console.warn(`[magnetic] sprite 加载失败: ${key}`, err?.message ?? '');
            });
            return m;
        },
        shadow: (alpha = 0.26) => memo(`shadow:${alpha}`, () => diorama
            ? diorama.lit('#2E3A38', { transparent: true, unlit: true, ao: false, alpha })
            : (() => {
                const m = makeMaterial(standard, { USE_TRANSPARENT: true });
                m.setProperty('mainColor', new Vec4(0.18, 0.22, 0.20, alpha));
                m.setProperty('metallic', 0);
                m.setProperty('roughness', 1);
                m.setProperty('specularIntensity', 0);
                return m;
            })()),
        glow: (color, intensity = 2.2) => memo(`glow:${hex(color)}:${intensity}`, () => diorama
            ? diorama.glow(hex(color), intensity)
            : (() => {
                const m = makeMaterial(standard, {});
                m.setProperty('mainColor', new Vec4(0.02, 0.05, 0.05, 1));
                m.setProperty('metallic', 0);
                m.setProperty('roughness', 1);
                m.setProperty('specularIntensity', 0);
                m.setProperty('emissive', new Vec4(color[0], color[1], color[2], 1));
                m.setProperty('emissiveScale', new Vec3(color[0] * intensity, color[1] * intensity, color[2] * intensity));
                return m;
            })()),
        magnet: (kind) => memo(`magnet:${kind}`, () => {
            if (!diorama) {
                switch (kind) {
                    case 'core': return magnetFallback('#2A948C', 0.96);
                    case 'shell': return magnetFallback('#9BF0E4', 0.10);
                    case 'star': return magnetFallback('#FFFDF4');
                    case 'seam': return magnetFallback('#FAE3A2');
                    case 'ribbon':
                    case 'ribbonGlow':
                    case 'field':
                    case 'thread': return magnetFallback('#FFFFFF');
                    case 'spark': return magnetFallback('#FFFDF4');
                    case 'aura': return magnetFallback('#9CF8EE');
                }
                return magnetFallback('#FFFFFF');
            }
            switch (kind) {
                case 'core':
                    // 实体核：深青釉色 + 真光照 + 专用镜面高光，不能再做成浅色平涂光球。
                    return diorama.lit('#2A948C', { ao: false, magnetCore: true, cacheKey: 'magnet-core' });
                case 'shell':
                    return diorama.lit('#9BF0E4', { transparent: true, unlit: true, ao: false, alpha: 0.14, magnetWobble: true, cacheKey: 'magnet-shell' });
                case 'star':
                    return diorama.lit('#FFFDF4', { additive: true, unlit: true, ao: false, alpha: 0.90, cacheKey: 'magnet-star' });
                case 'seam':
                    return diorama.lit('#FAE3A2', { additive: true, unlit: true, ao: false, alpha: 0.65, cacheKey: 'magnet-seam' });
                case 'ribbon':
                    return diorama.lit('#FFFFFF', { vertexColor: true, vertexAlpha: true, transparent: true, unlit: true, ao: false, magnetRibbon: true, cacheKey: 'magnet-ribbon' });
                case 'ribbonGlow':
                    return diorama.lit('#E8FFFB', { vertexColor: true, vertexAlpha: true, transparent: true, unlit: true, ao: false, alpha: 0.12, cacheKey: 'magnet-ribbon-glow' });
                case 'field':
                    return diorama.lit('#FFFFFF', { vertexColor: true, vertexAlpha: true, transparent: true, unlit: true, ao: false, cacheKey: 'magnet-field' });
                case 'thread':
                    return diorama.lit('#FFFFFF', { vertexColor: true, vertexAlpha: true, additive: true, unlit: true, ao: false, cacheKey: 'magnet-thread' });
                case 'spark':
                    return diorama.lit('#FFFDF4', { vertexColor: true, vertexAlpha: true, additive: true, unlit: true, ao: false, cacheKey: 'magnet-spark' });
                case 'aura':
                    return diorama.lit('#D8FFF8', { vertexColor: true, vertexAlpha: true, transparent: true, unlit: true, ao: false, cacheKey: 'magnet-aura' });
            }
            return magnetFallback('#FFFFFF');
        }),
        flat: (color) => memo(`flat:${hex(color)}`, () => diorama
            ? diorama.litLinear(color, { ao: false })
            : fallback([color[0], color[1], color[2], color[3]], 0.9)),
    };
}

