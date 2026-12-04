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
    return `${item.kind}|${item.size.map((n) => n.toFixed(2)).join(',')}|${item.roof ? 'roof' : ''}`;
}

function buildScrew(w: number, h: number, d: number): SuckMeshes {
    const brass = new GeometryBuilder();
    const ink = new GeometryBuilder();
    const r = Math.min(w, d) / 2;
    const headH = h * 0.32;
    // 立起来、歪 10°：平躺的螺钉在俯视下就是一个圆点，和石屑分不出来。
    // 竖起来之后“头—垫圈—杆—螺纹”四段高度差全露出来，屏上能读出是一根紧固件
    const tilt = v(-10, 0, 0);
    brass.begin(v(0, 0, 0), tilt);
    // 六角头：用满直径，六个棱面在侧光下有明显明暗差
    brass.add({ geometry: cyl(r * 1.0, r * 0.96, headH, 6), position: v(0, h / 2 - headH / 2, 0) });
    // 头下垫圈：比头再外扩一点，压出一道亮边，头和杆之间有了分界
    brass.add({ geometry: cyl(r * 1.10, r * 1.10, h * 0.055, 14), position: v(0, h / 2 - headH - h * 0.03, 0) });
    // 杆身：细长，和头形成明显粗细对比
    brass.add({ geometry: cyl(r * 0.34, r * 0.28, h * 0.54, 8), position: v(0, -h * 0.07, 0) });
    // 螺纹：五圈粗环，远看是杆身上一串横向暗纹
    for (let i = 0; i < 5; i += 1) {
        brass.add({ geometry: torus(r * 0.34, r * 0.075), position: v(0, -h * 0.04 - i * h * 0.105, 0) });
    }
    brass.end();
    // 内六角凹槽：头顶一口深色，说明这是能拧的
    ink.begin(v(0, 0, 0), tilt);
    ink.add({ geometry: cyl(r * 0.36, r * 0.36, headH * 0.62, 6), position: v(0, h / 2 - headH * 0.40, 0) });
    ink.end();
    return { brass: brass.build(), enamel: null, ink: ink.build() };
}
function buildGear(w: number, h: number): SuckMeshes {
    const b = new GeometryBuilder();
    const ink = new GeometryBuilder();
    const t = Math.max(0.06, h * 0.4);
    // 斜立 72°：躺平的齿轮在俯视下只是一个圆盘，和“披萨”没区别；
    // 立起来之后一整圈齿的轮廓露出来，隔着屏幕也能认出是齿轮
    b.begin(v(0, 0, 0), v(-18, 0, 0));
    gear(b, w * 0.5, 16, t);
    b.end();
    // 轴孔：沿齿轮轴向贯穿的深色圆柱
    ink.add({ geometry: cyl(w * 0.10, w * 0.10, t * 1.9, 12), rotation: v(72, 0, 0) });
    return { brass: b.build(), enamel: null, ink: ink.build() };
}
function buildPanel(w: number, h: number, d: number): SuckMeshes {
    // size 是 [x, 厚度, z]：板躺在地上，釉面朝上
    const brass = new GeometryBuilder();
    const enamel = new GeometryBuilder();
    const t = Math.max(0.05, h);
    const lip = 0.022;
    brass.add({ geometry: box(w, t, d) });
    // 四周折边：板缘立起一圈薄壁，光下有一条亮线，不再是切出来的一块板
    for (const sz of [-1, 1]) brass.add({ geometry: box(w + lip * 2, t + lip, lip), position: v(0, lip * 0.4, sz * (d / 2 + lip * 0.5)) });
    for (const sx of [-1, 1]) brass.add({ geometry: box(lip, t + lip, d + lip * 2), position: v(sx * (w / 2 + lip * 0.5), lip * 0.4, 0) });
    // 角部包边：四个角各一块，暗示这块板是包了角的
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        brass.add({ geometry: box(0.07, t + lip * 1.6, 0.07), position: v(sx * (w / 2 - 0.02), lip * 0.4, sz * (d / 2 - 0.02)) });
        brass.add({ geometry: sph(0.024, 7), position: v(sx * (w / 2 - 0.045), t * 0.62, sz * (d / 2 - 0.045)) });
    }
    // 釉面比板面低一点，四周折边把它围出一个凹槽
    enamel.add({ geometry: box(w - 0.07, t * 0.55, d - 0.07), position: v(0, t * 0.34, 0) });
    return { brass: brass.build(), enamel: enamel.build(), ink: null };
}
function buildBeam(w: number, h: number, d: number): SuckMeshes {
    const b = new GeometryBuilder();
    latticeBeam(b, w, h, d);
    // 上弦加劲肋：沿梁长每隔一段立一片小竖板，格构梁不再只有两根光杆
    const ribs = Math.max(3, Math.round(w / 0.22));
    for (let i = 1; i < ribs; i += 1) {
        const x = -w / 2 + (w / ribs) * i;
        b.add({ geometry: box(0.022, h * 0.9, d * 0.55), position: v(x, 0, 0) });
    }
    return { brass: b.build(), enamel: null, ink: null };
}
function buildTowerSeg(w: number, h: number, d: number, roof = false): SuckMeshes {
    const brass = new GeometryBuilder();
    const enamel = new GeometryBuilder();
    const ink = new GeometryBuilder();
    // 奶油/青搪瓷塔身占主导，黄铜只留细角柱、一道腰线和出檐。
    // 旧版满身黄铜框会把 3~4 段叠起来读成一摞金箱子。
    const bw = w * 0.94;
    const bd = d * 0.94;
    // 矮塔段（h≈0.5）：默认只做塔身和薄檐；只有最顶一段 roof=true 才加四坡金顶。
    if (h <= 0.62) {
        if (!roof) {
            enamel.add({ geometry: box(bw, h * 0.96, bd) });
            brass.add({ geometry: box(bw + 0.018, 0.022, bd + 0.018), position: v(0, -h * 0.12, 0) });
            brass.add({ geometry: box(bw + 0.030, 0.022, bd + 0.030), position: v(0, h * 0.46, 0) });
            for (const sz of [-1, 1]) ink.add({ geometry: box(w * 0.34, h * 0.30, 0.02), position: v(0, h * 0.05, sz * (bd / 2 - 0.012)) });
            for (const sx of [-1, 1]) ink.add({ geometry: box(0.02, h * 0.24, d * 0.18), position: v(sx * (bw / 2 - 0.012), h * 0.05, 0) });
            return { brass: brass.build(), enamel: enamel.build(), ink: ink.build() };
        }
        enamel.add({ geometry: box(bw, h * 0.62, bd), position: v(0, -h * 0.19, 0) });
        brass.add({ geometry: box(bw + 0.05, 0.03, bd + 0.05), position: v(0, h * 0.03, 0) });
        brass.add({ geometry: primitives.cone(w * 0.42, h * 0.80, { radialSegments: 4 }), position: v(0, h * 0.30, 0), rotation: v(0, 45, 0) });
        brass.add({ geometry: sph(0.038, 6), position: v(0, h * 0.76, 0) });
        return { brass: brass.build(), enamel: enamel.build(), ink: ink.build() };
    }
    enamel.add({ geometry: box(bw, h * 0.96, bd) });
    const post = Math.max(0.026, w * 0.045);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        brass.add({ geometry: box(post, h * 0.98, post), position: v(sx * (bw / 2 - post / 2), 0, sz * (bd / 2 - post / 2)) });
    }
    // 一道腰线 + 上檐，给叠起来的塔段提供水平分界。
    brass.add({ geometry: box(bw + 0.012, 0.028, bd + 0.012), position: v(0, -h * 0.10, 0) });
    brass.add({ geometry: box(bw + 0.07, 0.032, bd + 0.07), position: v(0, h / 2 - 0.018, 0) });
    // 窗：前后两面各一扇深色竖窗，窗框用塔身同色，不再加金框。
    for (const sz of [-1, 1]) {
        ink.add({ geometry: box(w * 0.34, h * 0.34, 0.02), position: v(0, h * 0.07, sz * (bd / 2 - 0.012)) });
    }
    // 侧面窄窗，保证 90/270 视角塔身不空。
    for (const sx of [-1, 1]) {
        ink.add({ geometry: box(0.02, h * 0.26, d * 0.20), position: v(sx * (bw / 2 - 0.012), h * 0.07, 0) });
    }
    return { brass: brass.build(), enamel: enamel.build(), ink: ink.build() };
}

function buildBase(w: number, h: number, d: number): SuckMeshes {
    const brass = new GeometryBuilder();
    const enamel = new GeometryBuilder();
    const ink = new GeometryBuilder();
    // 青釉水桶：桶身是搪瓷，黄铜只做口沿、两道箍和底裙。
    enamel.add({ geometry: cyl(w / 2 * 0.92, w / 2 * 0.82, h * 0.90, 20) });
    brass.add({ geometry: torus(w / 2 * 0.93, 0.045), position: v(0, h / 2 * 0.96, 0) });
    brass.add({ geometry: torus(w / 2 * 0.90, 0.030), position: v(0, h * 0.18, 0) });
    brass.add({ geometry: torus(w / 2 * 0.87, 0.030), position: v(0, -h * 0.22, 0) });
    brass.add({ geometry: cyl(w / 2 * 0.86, w / 2 * 0.86, h * 0.05, 20), position: v(0, -h / 2 + h * 0.025, 0) });
    ink.add({ geometry: cyl(w / 2 * 0.58, w / 2 * 0.58, h * 0.08, 18), position: v(0, h / 2 * 0.88, 0) });
    return { brass: brass.build(), enamel: enamel.build(), ink: ink.build() };
}

function buildRock(w: number, h: number, d: number): SuckMeshes {
    const b = new GeometryBuilder();
    // 主块：七棱柱，稍微歪一点，避免正对镜头时读成一个圆桶
    b.begin(v(0, 0, 0), v(0, 11, 0));
    b.add({ geometry: cyl(w / 2 * 0.66, w / 2, h * 0.82, 7), position: v(0, h * 0.41, 0) });
    b.end();
    // 顶面斜切：一块扁多面体压在主块顶上，形成不规则的山脊
    b.add({ geometry: cyl(w * 0.30, w * 0.34, h * 0.16, 5), position: v(w * 0.08, h * 0.88, d * 0.04), rotation: v(6, 20, -9) });
    // 侧面碎块：两块大小不等、朝向不同的棱柱，把轮廓打碎
    b.add({ geometry: cyl(w * 0.20, w * 0.24, h * 0.5, 6), position: v(-w * 0.30, h * 0.30, -d * 0.18), rotation: v(4, -14, 12) });
    b.add({ geometry: cyl(w * 0.15, w * 0.18, h * 0.38, 5), position: v(w * 0.26, h * 0.24, d * 0.22), rotation: v(-8, 26, 5) });
    // 底部散落的石屑
    b.add({ geometry: sph(w * 0.10, 5), position: v(-w * 0.34, h * 0.07, d * 0.20), scale: v(1, 0.6, 1) });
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
        case 'tower': out = buildTowerSeg(w, h, d, !!item.roof); break;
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
    // 描边试过两版都失败并已撤回：
    // 1) 放大 7% 的深色外壳直接盖住本体，满岛物件变成黑块；
    // 2) 加 overridePipelineStates({ cullMode: FRONT }) 在微信 WebGL 下不生效，仍然全黑。
    // 现在靠「剪影特征 + 接地阴影」把物件从背景里分离，效果已经够用，不再走描边。
    if (m.brass) {
        // 岩柱用纯色：石块贴图铺到 0.9 半径的圆柱上，1.5 次平铺会把石头放大成草垛
        const mat = item.kind === 'rock' ? lib.flat([0.63, 0.57, 0.47, 1]) : lib.brassDim(item.fixed ? 3 : 1.6);
        attachMesh(node, m.brass, mat, !item.fixed);
        mats.push(mat);
    }
    if (m.enamel) {
        const c = item.kind === 'base' ? ENAMEL.teal : ENAMEL[item.color ?? 'cream'];
        const mat = lib.enamel(c);
        attachMesh(node, m.enamel, mat, true);
        mats.push(mat);
    }
    // 窗洞/开口：近黑的哑光面，把“实心块”破开一块，视觉上才有内部空间
    if (m.ink) attachMesh(node, m.ink, lib.flat(item.kind === 'base' ? [0.09, 0.30, 0.30, 1] : [0.10, 0.13, 0.15, 1]), false);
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
