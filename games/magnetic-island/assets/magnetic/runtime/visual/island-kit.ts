// 岛体与装饰：草顶圆盘、岩石锥底、草丛贴片、小花、塔基机器山、磁力光带、漂浮小石、天空球。
import { Mesh, Vec3, primitives, utils } from 'cc';

type IGeometry = primitives.IGeometry;
import { GeometryBuilder, seededRandom } from './geo-builder';
import { ISLAND_RADIUS, v } from './model-kit';

const box = (w: number, h: number, d: number): IGeometry => primitives.box({ width: w, height: h, length: d });
const cyl = (rt: number, rb: number, h: number, seg = 16): IGeometry => primitives.cylinder(rt, rb, h, { radialSegments: seg });
const sph = (r: number, seg = 10): IGeometry => primitives.sphere(r, { segments: seg });

export const GRASS_TOP_Y = 0.18;

export function buildIslandTop(): Mesh {
    return utils.createMesh(cyl(ISLAND_RADIUS, ISLAND_RADIUS * 0.98, 0.36, 56));
}

/**
 * 岛底：浅色分层岩板。原来是一团深棕色球拼的锥体，在浅色画面里读成“一堆土”。
 * 现在改成四层浅米灰岩板、整体只有一米多厚：从 30° 俯视只能看到一圈干净的厚度，
 * 浮岛像一块有分量的石台，而不是一张纸片，也不会再出现土疙瘩。
 */
export function buildRockBase(): Mesh[] {
    const R = ISLAND_RADIUS;
    const layers: Array<[number, number, number, number]> = [
        [0.995, 0.950, 0.22, -0.11],
        [0.945, 0.900, 0.28, -0.38],
        [0.885, 0.800, 0.32, -0.70],
        [0.780, 0.625, 0.34, -1.04],
        [0.590, 0.330, 0.32, -1.36],
    ];
    // 每层单独成 mesh：调用方按层给不同明度，层与层的交界才读得出来。
    // 各层半径刻意错开 0.008~0.03，边缘形成一圈圈台阶，不是一根光滑的锥
    return layers.map(([top, bottom, h, y], i) => {
        const b = new GeometryBuilder();
        const jitter = 1 + (i % 2 === 0 ? 0.006 : -0.004);
        b.add({ geometry: cyl(R * top * jitter, R * bottom, h, 40), position: v(0, y, 0) });
        return b.build();
    });
}

/** 草顶边缘的圆角：一圈草色圆环包住草顶与岩石的交界，避免生硬的直角切面。 */
export function buildGrassEdge(): Mesh {
    const b = new GeometryBuilder();
    b.add({ geometry: primitives.torus(ISLAND_RADIUS - 0.04, 0.14, { radialSegments: 10, tubularSegments: 72 }), position: v(0, GRASS_TOP_Y - 0.13, 0) });
    return b.build();
}

/** 黄铜岛缘上的等距铆钉。 */
export function buildRimRivets(): Mesh {
    const b = new GeometryBuilder();
    // 56 颗会首尾相接读成一圈齿轮；26 颗才是“铆钉沿边排布”
    const count = 26;
    for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2;
        b.add({ geometry: sph(0.062, 8), position: v(Math.cos(a) * ISLAND_RADIUS * 0.99, GRASS_TOP_Y + 0.02, Math.sin(a) * ISLAND_RADIUS * 0.99) });
    }
    return b.build();
}

/** 草丛：三组交叉面片，正反双面，合并成一个 Mesh（alpha test）。 */
export function buildTufts(count: number, exclude?: (x: number, z: number) => boolean): Mesh {
    const b = new GeometryBuilder();
    const rnd = seededRandom(21);
    const quad: IGeometry = primitives.quad();
    for (let i = 0; i < count; i += 1) {
        const a = rnd() * Math.PI * 2; const r = Math.sqrt(rnd()) * (ISLAND_RADIUS - 0.25);
        const s = 0.26 + rnd() * 0.20; // 0.17 的草在 600 宽的屏上只有 15px，等于没有
        if (exclude?.(Math.cos(a) * r, Math.sin(a) * r)) continue;
        const p = v(Math.cos(a) * r, GRASS_TOP_Y + s / 2 - 0.02, Math.sin(a) * r);
        for (let k = 0; k < 3; k += 1) {
            const yaw = (k / 3) * 180 + rnd() * 40;
            b.add({ geometry: quad, position: p, rotation: v(0, yaw, 0), scale: v(s, s, 1) });
            b.add({ geometry: quad, position: p, rotation: v(0, yaw + 180, 0), scale: v(s, s, 1) });
        }
    }
    return b.build();
}

/** 小花：白色/淡黄小方块散在草地上。 */
export function buildFlowers(count: number, exclude?: (x: number, z: number) => boolean): Mesh {
    const b = new GeometryBuilder();
    const rnd = seededRandom(33);
    for (let i = 0; i < count; i += 1) {
        const a = rnd() * Math.PI * 2; const r = Math.sqrt(rnd()) * (ISLAND_RADIUS - 0.5);
        if (exclude?.(Math.cos(a) * r, Math.sin(a) * r)) continue;
        b.add({ geometry: box(0.08, 0.03, 0.08), position: v(Math.cos(a) * r, GRASS_TOP_Y + 0.2, Math.sin(a) * r), rotation: v(0, rnd() * 90, 0) });
    }
    return b.build();
}

export interface PileEnamel { cream: GeometryBuilder; teal: GeometryBuilder; coral: GeometryBuilder; }

/**
 * 塔基底座：几块大搪瓷箱围在风机塔脚下，让塔有东西可站。
 * 只放箱体，不放齿轮、管道等小件——小件堆多了会盖住可操作的零件。
 */
/** 塔基：三块搪瓷箱围住塔脚，亮黄铜包边 + 三色搪瓷面，是风机塔的“底座”，不再堆零件。 */
export function machinePile(brass: GeometryBuilder, enamel: PileEnamel, center: Vec3, radius: number): void {
    const enamels = [enamel.cream, enamel.teal, enamel.coral];
    for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2 + 0.9; const r = radius * 0.3;
        const w = 0.9; const h = 0.42; const d = 0.7;
        const x = center.x + Math.cos(a) * r; const z = center.z + Math.sin(a) * r; const y = center.y + h / 2;
        const yaw = (a * 180) / Math.PI + 90;
        brass.begin(v(x, y, z), v(0, yaw, 0));
        brass.add({ geometry: box(w + 0.07, h + 0.07, d + 0.07) });
        brass.end();
        enamels[i].begin(v(x, y, z), v(0, yaw, 0));
        enamels[i].add({ geometry: box(w - 0.02, h - 0.02, d + 0.06) });
        enamels[i].end();
    }
}
