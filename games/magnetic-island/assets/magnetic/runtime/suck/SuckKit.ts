// 可吸物件的几何：螺丝、齿轮、搪瓷板、格构梁、塔段、基座、岩石。
// 同种类同尺寸共用一个 Mesh（缓存），让 200 多个物件能被引擎合批，而不是各建一份。
import { Layers, Material, Mesh, Node, Vec3, tween, utils } from 'cc';
import type { SuckItemDef, SuckKind } from '../../core/suck-types';
import type { MaterialLibrary } from '../visual/material-lib';
import { ENAMEL } from '../visual/material-lib';
import { GeometryBuilder } from '../visual/geo-builder';
import { attachMesh, gear, latticeBeam, v } from '../visual/model-kit';
import { primitives } from 'cc';

type IGeometry = primitives.IGeometry;
const box = (w: number, h: number, d: number): IGeometry => primitives.box({ width: w, height: h, length: d });
const cyl = (rt: number, rb: number, h: number, seg = 14): IGeometry => primitives.cylinder(rt, rb, h, { radialSegments: seg });
const sph = (r: number, seg = 10): IGeometry => primitives.sphere(r, { segments: seg });
const torus = (r: number, t: number): IGeometry => primitives.torus(r, t, { radialSegments: 8, tubularSegments: 28 });

export interface SuckMeshes { brass: Mesh | null; enamel: Mesh | null; ink: Mesh | null; }

const cache = new Map<string, SuckMeshes>();

function keyOf(item: SuckItemDef): string {
    return `${item.kind}|${item.size.map((n) => n.toFixed(2)).join(',')}`;
}

function buildScrew(w: number, h: number, d: number): SuckMeshes {
    const b = new GeometryBuilder();
    const r = Math.min(w, d) / 2;
    b.add({ geometry: cyl(r * 0.62, r * 0.62, h * 0.72, 10), position: v(0, -h * 0.06, 0) });
    b.add({ geometry: cyl(r, r * 0.92, h * 0.2, 6), position: v(0, h * 0.4, 0) });
    b.add({ geometry: torus(r * 0.72, r * 0.12), position: v(0, h * 0.2, 0) });
    return { brass: b.build(), enamel: null, ink: null };
}

function buildGear(w: number, h: number): SuckMeshes {
    const b = new GeometryBuilder();
    // 躺平：齿轮面朝上，俯视时才是一整块圆，不然只看得见一条边
    b.begin(v(0, 0, 0), v(-90, 0, 0));
    gear(b, w * 0.5, 12, Math.max(0.06, h * 0.4));
    b.end();
    return { brass: b.build(), enamel: null, ink: null };
}

function buildPanel(w: number, h: number, d: number): SuckMeshes {
    // size 是 [x, 厚度, z]：板躺在地上，釉面朝上
    const brass = new GeometryBuilder();
    const enamel = new GeometryBuilder();
    const t = Math.max(0.05, h);
    brass.add({ geometry: box(w, t, d) });
    enamel.add({ geometry: box(w - 0.07, t * 0.55, d - 0.07), position: v(0, t * 0.34, 0) });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        brass.add({ geometry: sph(0.024, 7), position: v(sx * (w / 2 - 0.045), t * 0.62, sz * (d / 2 - 0.045)) });
    }
    return { brass: brass.build(), enamel: enamel.build(), ink: null };
}

function buildBeam(w: number, h: number, d: number): SuckMeshes {
    const b = new GeometryBuilder();
    latticeBeam(b, w, h, d);
    return { brass: b.build(), enamel: null, ink: null };
}

function buildTowerSeg(w: number, h: number, d: number): SuckMeshes {
    const brass = new GeometryBuilder();
    const enamel = new GeometryBuilder();
    const ink = new GeometryBuilder();
    // 实心搪瓷箱 + 黄铜四角与上下箍：从任何角度都读成一个完整构件
    enamel.add({ geometry: box(w - 0.06, h - 0.09, d - 0.06) });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        brass.add({ geometry: box(0.055, h, 0.055), position: v(sx * (w / 2 - 0.027), 0, sz * (d / 2 - 0.027)) });
        // 角柱两端螺栓头：塔身读成“装配起来的”，不是一整块塑料
        brass.add({ geometry: sph(0.026, 6), position: v(sx * (w / 2 - 0.027), h / 2 - 0.012, sz * (d / 2 - 0.027)) });
        brass.add({ geometry: sph(0.026, 6), position: v(sx * (w / 2 - 0.027), -h / 2 + 0.012, sz * (d / 2 - 0.027)) });
    }
    for (const sy of [-1, 1]) {
        brass.add({ geometry: box(w, 0.05, 0.05), position: v(0, sy * h / 2, d / 2 - 0.025) });
        brass.add({ geometry: box(w, 0.05, 0.05), position: v(0, sy * h / 2, -d / 2 + 0.025) });
        brass.add({ geometry: box(0.05, 0.05, d), position: v(w / 2 - 0.025, sy * h / 2, 0) });
        brass.add({ geometry: box(0.05, 0.05, d), position: v(-w / 2 + 0.025, sy * h / 2, 0) });
    }
    // 腰线：中间一道外扩黄铜带，把塔身切成上下两段，比例上更像“一层”
    brass.add({ geometry: box(w + 0.018, 0.035, d + 0.018) });
    // 顶檐：外扩薄板，在下面压出一条硬阴影
    brass.add({ geometry: box(w + 0.065, 0.032, d + 0.065), position: v(0, h / 2 - 0.014, 0) });
    // 窗：前后两面各一扇，深色内芯 + 黄铜窗框 + 中梃
    for (const sz of [-1, 1]) {
        ink.add({ geometry: box(w * 0.3, h * 0.26, 0.018), position: v(0, h * 0.06, sz * (d / 2 - 0.032)) });
        brass.add({ geometry: box(w * 0.36, 0.016, 0.022), position: v(0, h * 0.06 + h * 0.145, sz * (d / 2 - 0.036)) });
        brass.add({ geometry: box(w * 0.36, 0.016, 0.022), position: v(0, h * 0.06 - h * 0.145, sz * (d / 2 - 0.036)) });
        brass.add({ geometry: box(0.016, h * 0.3, 0.022), position: v(w * 0.17, h * 0.06, sz * (d / 2 - 0.036)) });
        brass.add({ geometry: box(0.016, h * 0.3, 0.022), position: v(-w * 0.17, h * 0.06, sz * (d / 2 - 0.036)) });
    }
    return { brass: brass.build(), enamel: enamel.build(), ink: ink.build() };
}

function buildBase(w: number, h: number, d: number): SuckMeshes {
    const brass = new GeometryBuilder();
    brass.add({ geometry: cyl(w / 2, w / 2 * 0.86, h, 20) });
    brass.add({ geometry: torus(w / 2 * 0.98, 0.04), position: v(0, h / 2, 0) });
    // 两道侧箍：光下多两条暗线，圆柱不再是一根光溜溜的柱子
    brass.add({ geometry: torus(w / 2 * 0.96, 0.026), position: v(0, h * 0.18, 0) });
    brass.add({ geometry: torus(w / 2 * 0.93, 0.026), position: v(0, -h * 0.2, 0) });
    return { brass: brass.build(), enamel: null, ink: null };
}

function buildRock(w: number, h: number, d: number): SuckMeshes {
    const b = new GeometryBuilder();
    b.add({ geometry: cyl(w / 2 * 0.72, w / 2, h, 7), position: v(0, h / 2, 0) });
    b.add({ geometry: sph(w * 0.3, 6), position: v(w * 0.2, h * 0.82, d * 0.05), scale: v(1, 0.6, 1) });
    b.add({ geometry: sph(w * 0.22, 6), position: v(-w * 0.24, h * 0.6, -d * 0.12), scale: v(1, 0.55, 1) });
    return { brass: b.build(), enamel: null, ink: null };
}

export function meshesFor(item: SuckItemDef): SuckMeshes {
    const key = keyOf(item);
    const hit = cache.get(key);
    if (hit) return hit;
    const [w, h, d] = item.size;
    let out: SuckMeshes;
    switch (item.kind as SuckKind) {
        case 'screw': out = buildScrew(w, h, d); break;
        case 'gear': out = buildGear(w, h); break;
        case 'panel': out = buildPanel(w, h, d); break;
        case 'beam': out = buildBeam(w, h, d); break;
        case 'tower': out = buildTowerSeg(w, h, d); break;
        case 'base': out = buildBase(w, h, d); break;
        case 'rock': out = buildRock(w, h, d); break;
        default: out = buildScrew(w, h, d); break;
    }
    cache.set(key, out);
    return out;
}

export function clearMeshCache(): void { cache.clear(); }

/** 把一件物件的网格挂到节点上。返回需要随状态改色的材质（用于挣扎时闪一下）。 */
export function attachItemVisual(node: Node, item: SuckItemDef, lib: MaterialLibrary): Material[] {
    const m = meshesFor(item);
    const mats: Material[] = [];
    if (m.brass) {
        // 岩柱用纯色：石块贴图铺到 0.9 半径的圆柱上，1.5 次平铺会把石头放大成草垛
        const mat = item.kind === 'rock' ? lib.flat([0.63, 0.57, 0.47, 1]) : lib.brass(item.fixed ? 3 : 1);
        attachMesh(node, m.brass, mat, !item.fixed);
        mats.push(mat);
    }
    if (m.enamel) {
        const c = ENAMEL[item.color ?? 'cream'];
        const mat = lib.enamel(c);
        attachMesh(node, m.enamel, mat, true);
        mats.push(mat);
    }
    // 窗洞/开口：近黑的哑光面，把“实心块”破开一块，视觉上才有内部空间
    if (m.ink) attachMesh(node, m.ink, lib.flat([0.10, 0.13, 0.15, 1]), false);
    return mats;
}

/** 物件被吸走后留下的凹坑：一圈浅色凹陷 + 金属屑。共用一个圆盘 mesh，靠缩放区分大小。 */
let scarMesh: Mesh | null = null;
export function attachScar(parent: Node, x: number, z: number, radius: number, lib: MaterialLibrary): Node {
    if (!scarMesh) {
        const b = new GeometryBuilder();
        b.add({ geometry: cyl(1, 0.92, 0.02, 18) });
        b.add({ geometry: cyl(0.72, 0.6, 0.03, 14), position: v(0, 0.004, 0) });
        scarMesh = b.build();
    }
    const n = new Node('凹坑');
    n.layer = Layers.Enum.DEFAULT;
    n.setParent(parent);
    n.setPosition(x, 0.19, z);
    n.setScale(radius, 1, radius);
    attachMesh(n, scarMesh, lib.flat([0.34, 0.40, 0.27, 1]), false);
    return n;
}

/** 主岛上方的浮岛：支柱拆到阈值就整座倾倒、砸到主岛。 */
export class SkyIsland {
    readonly node: Node;
    readonly radius: number;
    private readonly home: Vec3;
    private toppled = false;
    landed = false;

    constructor(parent: Node, center: [number, number, number], radius: number, lib: MaterialLibrary) {
        this.radius = radius;
        this.home = new Vec3(center[0], center[1], center[2]);
        const n = new Node('浮岛');
        n.layer = Layers.Enum.DEFAULT;
        n.setParent(parent);
        n.setPosition(this.home);

        const top = new Node('顶面');
        top.layer = Layers.Enum.DEFAULT;
        top.setParent(n);
        attachMesh(top, utils.createMesh(cyl(radius * 0.98, radius, 0.18, 24)), lib.grass(), true);
        top.setPosition(0, 0.09, 0);

        const rock = new Node('岩底');
        rock.layer = Layers.Enum.DEFAULT;
        rock.setParent(n);
        // 岩底不能太长：太长会把下面的支柱上半段整个遮住，看起来像浮岛悬空
        attachMesh(rock, utils.createMesh(cyl(radius * 0.96, radius * 0.42, 0.45, 20)), lib.stone(), true);
        rock.setPosition(0, -0.22, 0);

        const rim = new Node('边圈');
        rim.layer = Layers.Enum.DEFAULT;
        rim.setParent(n);
        attachMesh(rim, utils.createMesh(torus(radius * 0.99, 0.035)), lib.brass(1), true);
        rim.setPosition(0, 0.02, 0);

        this.node = n;
    }

    /**
     * 倾倒：先悬停 0.35 秒（失重），再加速砸向 dir 方向。
     * 落点距离 = 半径 × 0.9：太近看不出“倒”，太远会砸到岛外。
     */
    topple(dx: number, dz: number, duration: number, onLand: (x: number, z: number) => void): void {
        if (this.toppled) return;
        this.toppled = true;
        const dist = this.radius * 0.9;
        const land = new Vec3(this.home.x + dx * dist, 0.40, this.home.z + dz * dist);
        const n = this.node;
        const yaw = n.eulerAngles.y;
        tween(n)
            .to(0.35, { position: new Vec3(this.home.x, this.home.y + 0.12, this.home.z) })
            // 58° 才是“翻倒”：26° 只斜一点点，整块浮岛还是平铺在草地上，像块绿饼盖住战场
            .to(duration * 0.82, {
                position: new Vec3((this.home.x + land.x) / 2, land.y + 0.5, (this.home.z + land.z) / 2),
                eulerAngles: new Vec3(0, yaw, 34),
            }, { easing: 'sineOut' })
            .to(duration * 0.18, { position: land, eulerAngles: new Vec3(0, yaw, 64) }, { easing: 'quadIn' })
            .to(0.10, { position: new Vec3(land.x, land.y + 0.14, land.z), eulerAngles: new Vec3(0, yaw, 70) })
            .to(0.12, { position: land, eulerAngles: new Vec3(0, yaw, 66) }, { easing: 'quadIn' })
            .call(() => {
                this.landed = true;
                onLand(land.x, land.z);
            })
            .start();
    }

    /** 正中砸碎：浮岛自己缩进地底，把盖住的矿和战场让出来。 */
    shatter(duration = 0.5): void {
        if (!this.node || !this.node.isValid) return;
        const from = this.node.position.clone();
        tween(this.node)
            .to(duration, { scale: new Vec3(0.12, 0.04, 0.12), position: new Vec3(from.x, from.y - 0.55, from.z) }, { easing: 'quadIn' })
            .call(() => {
                if (this.node && this.node.isValid) this.node.active = false;
            })
            .start();
    }

    dispose(): void { this.node.destroy(); }
}
