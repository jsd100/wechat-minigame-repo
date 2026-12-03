// 模型套件：按设计稿的建模语言，用基本体拼出黄铜格构、齿轮、铆钉搪瓷板、管道、钟面、
// 格构风机塔与叶轮。全部用 GeometryBuilder 的变换栈拼装，再按材质合并成少量 Mesh。
import { Material, Mesh, MeshRenderer, Node, Quat, Vec3, primitives } from 'cc';

type IGeometry = primitives.IGeometry;
import { GeometryBuilder } from './geo-builder';

export const ISLAND_RADIUS = 3.2;
export const TOWER_HEIGHT = 6.0;
const SHADOW_ON = 1;

export function v(x: number, y: number, z: number): Vec3 { return new Vec3(x, y, z); }

export function attachMesh(node: Node, mesh: Mesh, material: Material, shadows = true): MeshRenderer {
    const child = new Node('mesh');
    const mr = child.addComponent(MeshRenderer) as MeshRenderer;
    mr.mesh = mesh;
    mr.material = material;
    if (shadows) { mr.shadowCastingMode = SHADOW_ON; mr.receiveShadow = SHADOW_ON; }
    node.addChild(child);
    return mr;
}

const box = (w: number, h: number, d: number): IGeometry => primitives.box({ width: w, height: h, length: d });
const cyl = (rt: number, rb: number, h: number, seg = 16): IGeometry => primitives.cylinder(rt, rb, h, { radialSegments: seg });
const sph = (r: number, seg = 10): IGeometry => primitives.sphere(r, { segments: seg });
const torus = (r: number, t: number, arc = Math.PI * 2): IGeometry => primitives.torus(r, t, { radialSegments: 8, tubularSegments: 40, arc });

/** 黄铜格构梁：上下弦杆 + 之字腹杆，沿 X 轴，中心在原点。 */
export function latticeBeam(b: GeometryBuilder, length: number, height = 0.26, width = 0.14): void {
    b.add({ geometry: box(length, 0.05, width), position: v(0, height / 2, 0) });
    b.add({ geometry: box(length, 0.05, width), position: v(0, -height / 2, 0) });
    const n = Math.max(3, Math.round(length / 0.3));
    const step = length / n;
    const diagLen = Math.hypot(step, height) + 0.04;
    const angle = Math.atan2(height, step) * 180 / Math.PI;
    for (let i = 0; i < n; i += 1) {
        const x = -length / 2 + step * (i + 0.5);
        b.add({ geometry: box(diagLen, 0.035, width * 0.6), position: v(x, 0, 0), rotation: v(0, 0, i % 2 === 0 ? angle : -angle) });
    }
    for (const sx of [-1, 1]) b.add({ geometry: box(0.06, height + 0.06, width + 0.04), position: v(sx * length / 2, 0, 0) });
}

/** 黄铜齿轮：轮辋 + 齿 + 轮毂 + 辐条，法线沿 Z 轴。 */
export function gear(b: GeometryBuilder, radius: number, teeth = 12, thickness = 0.1): void {
    // 轮辋做成环而不是实心盘：辐条才看得见，齿轮才不像一块圆饼
    b.add({ geometry: torus(radius * 0.78, thickness * 0.5) });
    b.add({ geometry: cyl(radius * 0.26, radius * 0.26, thickness * 1.7, 14), rotation: v(90, 0, 0) });
    for (let i = 0; i < teeth; i += 1) {
        const a = (i / teeth) * Math.PI * 2;
        b.add({ geometry: box(radius * 0.26, radius * 0.16, thickness), position: v(Math.cos(a) * radius * 0.9, Math.sin(a) * radius * 0.9, 0), rotation: v(0, 0, a * 180 / Math.PI) });
    }
    for (let i = 0; i < 4; i += 1) b.add({ geometry: box(radius * 1.5, 0.045, thickness * 0.7), rotation: v(0, 0, (i / 4) * 180) });
}

/** 在 position/rotation 处放一个齿轮（不改调用方的坐标系）。 */
export function gearAt(b: GeometryBuilder, radius: number, position: Vec3, rotation: Vec3, teeth = 12): void {
    b.begin(position, rotation); gear(b, radius, teeth); b.end();
}

/** 铆钉搪瓷板：黄铜边框 + 四角铆钉进 brass，釉面进 enamel。板面法线沿 Z。 */
export function enamelPanel(brass: GeometryBuilder, enamel: GeometryBuilder, w: number, h: number, frame = 0.07): void {
    brass.add({ geometry: box(w, frame, frame * 1.4), position: v(0, h / 2, 0) });
    brass.add({ geometry: box(w, frame, frame * 1.4), position: v(0, -h / 2, 0) });
    brass.add({ geometry: box(frame, h, frame * 1.4), position: v(w / 2, 0, 0) });
    brass.add({ geometry: box(frame, h, frame * 1.4), position: v(-w / 2, 0, 0) });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        brass.add({ geometry: sph(frame * 0.55, 8), position: v(sx * (w / 2 - frame * 0.9), sy * (h / 2 - frame * 0.9), frame * 0.7) });
    }
    enamel.add({ geometry: box(w - frame * 0.8, h - frame * 0.8, frame * 0.5) });
}

/** 管道：直管 + 两端法兰，沿 X 轴。 */
export function pipe(b: GeometryBuilder, length: number, radius: number): void {
    b.add({ geometry: cyl(radius, radius, length, 12), rotation: v(0, 90, 0) });
    for (const sx of [-1, 1]) b.add({ geometry: cyl(radius * 1.6, radius * 1.6, radius * 0.8, 12), position: v(sx * length / 2, 0, 0), rotation: v(0, 90, 0) });
}

/** 钟面：奶油盘 + 黄铜外圈 + 深色指针，法线沿 Z。 */
export function clock(brass: GeometryBuilder, cream: GeometryBuilder, ink: GeometryBuilder, radius: number): void {
    brass.begin(v(0, 0, 0), v(90, 0, 0));
    brass.add({ geometry: torus(radius, radius * 0.1) });
    brass.end();
    cream.add({ geometry: cyl(radius * 0.95, radius * 0.95, 0.05, 32), rotation: v(90, 0, 0) });
    ink.add({ geometry: box(radius * 0.6, radius * 0.07, 0.03), position: v(radius * 0.2, 0, 0.04) });
    ink.add({ geometry: box(radius * 0.07, radius * 0.42, 0.03), position: v(0, radius * 0.17, 0.04) });
}

/** 穹顶小屋：搪瓷圆筒 + 黄铜穹顶 + 烟囱，底在 y=0。 */
export function house(brass: GeometryBuilder, enamel: GeometryBuilder, radius: number): void {
    enamel.add({ geometry: cyl(radius, radius, radius * 1.6, 20), position: v(0, radius * 0.8, 0) });
    brass.add({ geometry: sph(radius * 1.08, 20), position: v(0, radius * 1.6, 0), scale: v(1, 0.55, 1) });
    brass.add({ geometry: cyl(radius * 0.12, radius * 0.14, radius * 0.9, 8), position: v(radius * 0.45, radius * 2.0, 0) });
}

/** 格构风机塔：四根渐收塔腿 + 水平撑 + 隔层斜撑 + 顶部平台，底在 y=0。返回顶部平台高度。 */
/** 在两点之间立一根截面为 t×t 的方杆：由两点直接求朝向，不靠手算欧拉角。 */
function strut(b: GeometryBuilder, from: Vec3, to: Vec3, t: number): void {
    const dir = Vec3.subtract(new Vec3(), to, from);
    const len = dir.length();
    if (len < 1e-4) return;
    const q = Quat.rotationTo(new Quat(), new Vec3(1, 0, 0), Vec3.normalize(dir, dir));
    const euler = new Vec3(); q.getEulerAngles(euler);
    const mid = new Vec3(); Vec3.lerp(mid, from, to, 0.5);
    b.add({ geometry: box(len, t, t), position: mid, rotation: euler });
}

const TOWER_CORNERS: ReadonlyArray<readonly [number, number]> = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

/**
 * 格构风机塔：四根收分立柱 + 每层一圈横撑 + 前后面各两道交叉斜撑 + 顶部平台护栏。
 * 线条刻意压少：塔架只做背景，不能和可拆的格构梁混在一起。
 */
export function latticeTower(b: GeometryBuilder, height: number, baseHalf: number, topHalf: number): number {
    const levels = 4;
    const halfAt = (y: number): number => baseHalf + (topHalf - baseHalf) * (y / height);
    // 四根立柱：底粗顶细，向内收分
    for (const [sx, sz] of TOWER_CORNERS) {
        strut(b, v(sx * baseHalf, 0, sz * baseHalf), v(sx * topHalf, height, sz * topHalf), 0.09);
        // 柱脚小方墩
        b.add({ geometry: box(0.2, 0.14, 0.2), position: v(sx * baseHalf, 0.07, sz * baseHalf) });
    }
    for (let i = 1; i <= levels; i += 1) {
        const y = (height * i) / levels; const h = halfAt(y);
        // 每层一圈横撑
        strut(b, v(-h, y, -h), v(h, y, -h), 0.05);
        strut(b, v(-h, y, h), v(h, y, h), 0.05);
        strut(b, v(-h, y, -h), v(-h, y, h), 0.05);
        strut(b, v(h, y, -h), v(h, y, h), 0.05);
        // 交叉斜撑只放在前后两面，隔层出现
        if (i % 2 === 0) {
            const y0 = (height * (i - 1)) / levels; const h0 = halfAt(y0);
            for (const sz of [-1, 1]) {
                strut(b, v(-h0, y0, sz * h0), v(h, y, sz * h), 0.04);
                strut(b, v(h0, y0, sz * h0), v(-h, y, sz * h), 0.04);
            }
        }
    }
    // 顶部平台 + 护栏
    b.add({ geometry: cyl(topHalf * 1.5, topHalf * 1.5, 0.12, 32), position: v(0, height, 0) });
    b.add({ geometry: torus(topHalf * 1.45, 0.035), position: v(0, height + 0.34, 0) });
    for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        b.add({ geometry: box(0.035, 0.3, 0.035), position: v(Math.cos(a) * topHalf * 1.45, height + 0.19, Math.sin(a) * topHalf * 1.45) });
    }
    b.add({ geometry: cyl(0.16, 0.22, 0.5, 14), position: v(0, height + 0.3, 0) });
    return height;
}

export function rotor(brass: GeometryBuilder, enamel: GeometryBuilder, sailLen: number): void {
    // 轮毂：轴筒 + 两圈装饰环 + 中心帽
    brass.add({ geometry: cyl(0.32, 0.32, 0.36, 20), rotation: v(90, 0, 0) });
    brass.add({ geometry: torus(0.4, 0.05), position: v(0, 0, 0.1) });
    brass.add({ geometry: torus(0.5, 0.03), position: v(0, 0, 0.06) });
    brass.add({ geometry: primitives.sphere(0.17, { segments: 14 }), position: v(0, 0, 0.24), scale: v(1, 1, 0.55) });
    const sw = sailLen * 0.3;
    for (let i = 0; i < 4; i += 1) {
        brass.begin(v(0, 0, 0.08), v(0, 0, i * 90));
        brass.add({ geometry: box(sailLen * 0.8, 0.05, 0.05), position: v(sailLen * 0.56, sw / 2, 0) });
        brass.add({ geometry: box(sailLen * 0.8, 0.05, 0.05), position: v(sailLen * 0.56, -sw / 2, 0) });
        brass.add({ geometry: box(0.05, sw, 0.05), position: v(sailLen * 0.96, 0, 0) });
        // 每片帆叶一根横撑 + 端角小铆钉
        brass.add({ geometry: box(0.04, sw, 0.04), position: v(sailLen * 0.62, 0, 0) });
        for (const sy of [-1, 1]) brass.add({ geometry: primitives.sphere(0.045, { segments: 8 }), position: v(sailLen * 0.2, sy * sw / 2, 0.03) });
        brass.end();
        enamel.begin(v(0, 0, 0.04), v(0, 0, i * 90));
        enamel.add({ geometry: box(sailLen * 0.72, sw * 0.9, 0.02), position: v(sailLen * 0.56, 0, 0) });
        enamel.end();
    }
}
