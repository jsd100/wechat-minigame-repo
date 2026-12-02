// 材质库：加载贴图，构建共享 PBR 材质（黄铜 / 釉面搪瓷 / 草地 / 岩石 / 自发光）。
import { EffectAsset, ImageAsset, Material, Texture2D, Vec3, Vec4, gfx, resources } from "cc";
import type { IMaterialInfo } from "cc";

export const ENAMEL = {
    cream: [0.95, 0.89, 0.70, 1] as [number, number, number, number],
    teal: [0.12, 0.66, 0.60, 1] as [number, number, number, number],
    coral: [0.91, 0.38, 0.30, 1] as [number, number, number, number],
    ink: [0.16, 0.19, 0.24, 1] as [number, number, number, number],
};

export const CYAN = [0.10, 0.85, 0.80, 1] as [number, number, number, number];

export interface TextureSet { grass: Texture2D | null; rock: Texture2D | null; brass: Texture2D | null; tuft: Texture2D | null; }

export interface MaterialLibrary {
    textures: TextureSet;
    standard: EffectAsset | null;
    /** 拉丝黄铜，高金属度。 */
    brass(tiling?: number, uniqueKey?: string): Material;
    /** 背景黄铜：机器山等不可操作的装饰件，比可操作零件更暗更哑。 */
    brassDim(tiling?: number): Material;
    /** 亮釉搪瓷：低粗糙度、强高光。 */
    enamel(color: [number, number, number, number]): Material;
    grass(): Material;
    rock(): Material;
    /** 草丛透明贴片（alpha test）。 */
    tuft(): Material;
    /** 自发光（磁力光带 / 插座光环）。 */
    glow(color: [number, number, number, number], intensity?: number): Material;
    /** 纯色哑光（花瓣、远景等）。 */
    flat(color: [number, number, number, number]): Material;
}

function loadTexture(path: string): Promise<Texture2D | null> {
    return new Promise((resolve) => {
        // 注意：图片资源的 Texture2D 子资源路径是 <path>/texture，直接用 <path> 带 Texture2D 类型会查不到
        resources.load(`${path}/texture`, Texture2D, (err: Error | null, tex: Texture2D) => {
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
    const h = 128; const w = 4;
    const data = new Uint8Array(w * h * 4);
    // 贴图纵向对应天空球海拔：顶部深蓝 → 地平线浅蓝 → 地平线以下暖白
    const top: [number, number, number] = [0.34, 0.64, 0.98];
    const mid: [number, number, number] = [0.66, 0.86, 1.00];
    const low: [number, number, number] = [0.94, 0.95, 0.90];
    for (let y = 0; y < h; y += 1) {
        const t = y / (h - 1);
        const c = t < 0.5 ? lerp3(top, mid, t / 0.5) : lerp3(mid, low, Math.min(1, (t - 0.5) / 0.25));
        for (let x = 0; x < w; x += 1) {
            const i = (y * w + x) * 4;
            data[i] = Math.round(c[0] * 255); data[i + 1] = Math.round(c[1] * 255); data[i + 2] = Math.round(c[2] * 255); data[i + 3] = 255;
        }
    }
    const image = new ImageAsset({ _data: data, width: w, height: h, format: gfx.Format.RGBA8, _compressed: false } as any);
    const tex = new Texture2D();
    tex.image = image;
    tex.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE, Texture2D.WrapMode.CLAMP_TO_EDGE);
    return tex;
}

function lerp3(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export async function loadMaterials(standard: EffectAsset | null): Promise<MaterialLibrary> {
    const [grass, rock, brass, tuft] = await Promise.all([
        loadTexture('textures/grass'), loadTexture('textures/rock'), loadTexture('textures/brass'), loadTexture('textures/grass-tuft'),
    ]);
    const cache = new Map<string, Material>();
    const memo = (key: string, make: () => Material): Material => {
        let m = cache.get(key);
        if (!m) { m = make(); cache.set(key, m); }
        return m;
    };
    return {
        textures: { grass, rock, brass, tuft },
        standard,
        brass: (t = 1, uniqueKey = '') => memo(uniqueKey ? `brass-unique:${uniqueKey}` : `brass:${t}`, () => {
            const m = makeMaterial(standard, brass ? { USE_ALBEDO_MAP: true } : {});
            // 无环境反射贴图时金属度 1.0 会渲染成黑色，改为“亮黄铜漆面”：低金属度 + 暖色高光
            // 注意：没有环境反射时金属度一高就会发黑（试过 0.4，整体变深棕），只能靠低粗糙度收出亮高光
            m.setProperty('roughness', 0.16);
            m.setProperty('metallic', 0.22);
            m.setProperty('specularIntensity', 1.0);
            m.setProperty('mainColor', new Vec4(1.0, 0.84, 0.52, 1));
            if (brass) m.setProperty('mainTexture', brass), setTiling(m, t);
            return m;
        }),
        brassDim: (t = 2) => memo(`brass-dim:${t}`, () => {
            const m = makeMaterial(standard, brass ? { USE_ALBEDO_MAP: true } : {});
            m.setProperty('roughness', 0.6);
            m.setProperty('metallic', 0.1);
            m.setProperty('specularIntensity', 0.5);
            m.setProperty('mainColor', new Vec4(0.60, 0.47, 0.30, 1));
            if (brass) { m.setProperty('mainTexture', brass); setTiling(m, t); }
            return m;
        }),
        enamel: (color) => {
            const m = makeMaterial(standard, {});
            m.setProperty('mainColor', new Vec4(color[0], color[1], color[2], color[3]));
            m.setProperty('roughness', 0.1);
            m.setProperty('metallic', 0.0);
            m.setProperty('specularIntensity', 1.0);
            return m;
        },
        grass: () => memo('grass', () => {
            const m = makeMaterial(standard, grass ? { USE_ALBEDO_MAP: true } : {});
            m.setProperty('roughness', 0.95);
            m.setProperty('metallic', 0);
            if (grass) { m.setProperty('mainTexture', grass); setTiling(m, 1); } // 只铺一次：贴图不是无缝的，平铺多次会在草地上留下方格接缝
            else m.setProperty('mainColor', new Vec4(0.46, 0.74, 0.30, 1));
            return m;
        }),
        rock: () => memo('rock', () => {
            const m = makeMaterial(standard, rock ? { USE_ALBEDO_MAP: true } : {});
            m.setProperty('roughness', 0.85);
            m.setProperty('metallic', 0);
            if (rock) { m.setProperty('mainTexture', rock); setTiling(m, 3); }
            else m.setProperty('mainColor', new Vec4(0.55, 0.40, 0.30, 1));
            return m;
        }),
        tuft: () => memo('tuft', () => {
            const m = makeMaterial(standard, tuft ? { USE_ALBEDO_MAP: true, USE_ALPHA_TEST: true } : {});
            m.setProperty('roughness', 0.9);
            m.setProperty('metallic', 0);
            m.setProperty('alphaThreshold', 0.45);
            if (tuft) m.setProperty('mainTexture', tuft);
            else m.setProperty('mainColor', new Vec4(0.40, 0.70, 0.26, 1));
            return m;
        }),
        glow: (color, intensity = 2.2) => memo(`glow:${color.join(',')}:${intensity}`, () => {
            const m = makeMaterial(standard, {});
            m.setProperty('mainColor', new Vec4(0.02, 0.05, 0.05, 1));
            m.setProperty('emissive', new Vec4(color[0], color[1], color[2], 1));
            m.setProperty('emissiveScale', new Vec3(color[0] * intensity, color[1] * intensity, color[2] * intensity));
            return m;
        }),
        flat: (color) => memo(`flat:${color.join(',')}`, () => {
            const m = makeMaterial(standard, {});
            m.setProperty('mainColor', new Vec4(...color));
            m.setProperty('roughness', 0.6);
            m.setProperty('metallic', 0);
            return m;
        }),
    };
}
