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

export interface TextureSet { grass: Texture2D | null; rock: Texture2D | null; brass: Texture2D | null; tuft: Texture2D | null; cloud: Texture2D | null; }

export interface MaterialLibrary {
    textures: TextureSet;
    standard: EffectAsset | null;
    /** 自定义 diorama-lit 是否加载成功；false 时所有材质退回哑光 standard。 */
    diorama: boolean;
    /** 英雄件：顶点色反照率 + 顶点色 A 烘焙 AO。 */
    hero(): Material;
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
    /**
     * 手绘 sprite：等距插画贴片。贴图异步补上，补上之前是一片白，
     * 所以调用方必须保证"第一帧就渲染"不是关键（物件都是静态摆放，晚一帧无所谓）。
     */
    sprite(key: string): Material;
    /** 自发光（磁力光带 / 插座光环）。 */
    glow(color: [number, number, number, number], intensity?: number): Material;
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
    // 横向 256 列才能画出云团（云在水平方向首尾相接，转动相机时不会出现接缝）
    const h = 128; const w = 256;
    const data = new Uint8Array(w * h * 4);
    // 贴图纵向对应天空球海拔：顶部浅青 → 地平线暖白 → 地平线以下雾色。
    const rgb = (hex: string): [number, number, number] => { const [r, g, b] = hexToSrgb(hex); return [r, g, b]; };
    const top = rgb(VISUAL_PALETTE.skyTop);
    // 天空球在 pitch 25° 时屏幕顶端只采样到中段，先压深天顶，屏幕上沿才有参考图的浅青蓝。
    top[0] *= 0.82; top[1] *= 0.90; top[2] *= 0.92;
    const horizon = rgb(VISUAL_PALETTE.skyHorizon);
    const low = rgb(VISUAL_PALETTE.fog);
    const mid: [number, number, number] = [
        top[0] + (horizon[0] - top[0]) * 0.28,
        top[1] + (horizon[1] - top[1]) * 0.28,
        top[2] + (horizon[2] - top[2]) * 0.28,
    ];
    // 云：每团由几块扁椭圆叠成，只放在地平线上方一条带里，淡而柔，不抢主体
    const rnd = seeded(11);
    const blobs: Array<[number, number, number, number]> = [];
    for (let c = 0; c < 7; c += 1) {
        const cx = (c + 0.15 + rnd() * 0.7) / 7; const cy = 0.395 + rnd() * 0.085; const s = 0.8 + rnd() * 0.6;
        const n = 4 + Math.floor(rnd() * 3);
        for (let k = 0; k < n; k += 1) {
            blobs.push([cx + (rnd() - 0.5) * 0.07, cy + (rnd() - 0.5) * 0.014, (0.022 + rnd() * 0.02) * s, (0.005 + rnd() * 0.005) * s]);
        }
    }
    for (let y = 0; y < h; y += 1) {
        const t = y / (h - 1);
        const c = t < 0.5 ? lerp3(top, mid, t / 0.5) : lerp3(mid, low, Math.min(1, (t - 0.5) / 0.45));
        for (let x = 0; x < w; x += 1) {
            const u = (x + 0.5) / w;
            let d = 0;
            for (const [bx, by, rx, ry] of blobs) {
                let dx = Math.abs(u - bx); dx = Math.min(dx, 1 - dx); // 水平环绕
                const ex = dx / rx; const ey = (t - by) / ry;
                d += Math.exp(-(ex * ex + ey * ey) * 1.6);
            }
            const a = Math.max(0, Math.min(1, (d - 0.3) / 0.5)) * 0.8;
            const i = (y * w + x) * 4;
            data[i] = Math.round((c[0] + (1 - c[0]) * a) * 255);
            data[i + 1] = Math.round((c[1] + (1 - c[1]) * a) * 255);
            data[i + 2] = Math.round((c[2] + (1 - c[2]) * a) * 255);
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

/** 固定种子的伪随机数：云的位置每次一致。 */
function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return (): number => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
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

    return {
        textures: { grass, rock, brass, tuft, cloud },
        standard,
        diorama: !!diorama,
        hero: () => memo('hero', () => diorama ? diorama.hero() : fallback([1, 1, 1, 1])),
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
        flat: (color) => memo(`flat:${hex(color)}`, () => diorama
            ? diorama.litLinear(color, { ao: false })
            : fallback([color[0], color[1], color[2], color[3]], 0.9)),
    };
}

