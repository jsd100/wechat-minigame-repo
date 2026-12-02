// 岛体与装饰：草顶圆盘、岩石锥底、草丛贴片、小花、塔基机器山、磁力光带、漂浮小石、天空球。
import { Mesh, Vec3, primitives, utils } from 'cc';

type IGeometry = primitives.IGeometry;
import { GeometryBuilder, seededRandom } from './geo-builder';
import { ISLAND_RADIUS, gearAt, pipe, v } from './model-kit';

const box = (w: number, h: number, d: number): IGeometry => primitives.box({ width: w, height: h, length: d });
const cyl = (rt: number, rb: number, h: number, seg = 16): IGeometry => primitives.cylinder(rt, rb, h, { radialSegments: seg });
const sph = (r: number, seg = 10): IGeometry => primitives.sphere(r, { segments: seg });

export const GRASS_TOP_Y = 0.18;

export function buildIslandTop(): Mesh {
    return utils.createMesh(cyl(ISLAND_RADIUS, ISLAND_RADIUS * 0.98, 0.36, 56));
}

/** 岩石锥底：上宽下尖，表面带不规则鼓包。 */
export function buildRockBase(): Mesh {
    const b = new GeometryBuilder();
    b.add({ geometry: cyl(ISLAND_RADIUS * 0.98, ISLAND_RADIUS * 0.10, 2.8, 40), position: v(0, -1.6, 0) });
    const rnd = seededRandom(7);
    for (let i = 0; i < 16; i += 1) {
        const a = rnd() * Math.PI * 2; const t = rnd();
        const r = ISLAND_RADIUS * (0.92 - t * 0.72);
        b.add({ geometry: sph(0.3 + rnd() * 0.32, 8), position: v(Math.cos(a) * r, -0.4 - t * 2.0, Math.sin(a) * r), scale: v(1, 0.75, 1) });
    }
    return b.build();
}

/** 漂浮小石：草顶 + 岩石尖，几块散在岛外下方。 */
export function buildFloatingRocks(): { grass: Mesh; rock: Mesh } {
    const grass = new GeometryBuilder(); const rock = new GeometryBuilder();
    const spots = [[4.6, -0.9, 1.4, 0.55], [-4.4, -1.6, -0.6, 0.7], [3.6, -2.4, -3.0, 0.45], [-3.2, -2.2, 3.0, 0.5], [0.6, -3.0, -4.6, 0.6]];
    for (const [x, y, z, s] of spots) {
        grass.begin(v(x, y, z), undefined, s);
        grass.add({ geometry: cyl(1, 0.96, 0.34, 20) });
        grass.end();
        rock.begin(v(x, y, z), undefined, s);
        rock.add({ geometry: cyl(0.96, 0.08, 1.3, 16), position: v(0, -0.8, 0) });
        rock.end();
    }
    return { grass: grass.build(), rock: rock.build() };
}

/** 草丛：三组交叉面片，正反双面，合并成一个 Mesh（alpha test）。 */
export function buildTufts(count: number, exclude?: (x: number, z: number) => boolean): Mesh {
    const b = new GeometryBuilder();
    const rnd = seededRandom(21);
    const quad: IGeometry = primitives.quad();
    for (let i = 0; i < count; i += 1) {
        const a = rnd() * Math.PI * 2; const r = Math.sqrt(rnd()) * (ISLAND_RADIUS - 0.25);
        const s = 0.17 + rnd() * 0.14;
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

/** 机器山：齿轮、滚轮、管道、铆钉搪瓷箱堆在塔基周围，合并进 brass + 三色 enamel builder。 */
export function machinePile(brass: GeometryBuilder, enamel: PileEnamel, center: Vec3, radius: number, count = 46): void {
    // 底层：大块铆钉搪瓷箱堆叠成山体（设计稿的“机器山”主体）
    // 几块大箱体即可读成“机器山”；数量多了会变成一片碎亮点，把可操作零件淹没。
    const rnd0 = seededRandom(5);
    const enamels0 = [enamel.cream, enamel.teal, enamel.coral];
    for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 2 + rnd0() * 0.3; const r = radius * (0.3 + rnd0() * 0.5);
        const w = 0.9 + rnd0() * 0.5; const h = 0.6 + rnd0() * 0.4; const d = 0.8 + rnd0() * 0.4;
        const x = center.x + Math.cos(a) * r; const z = center.z + Math.sin(a) * r * 0.8 - 0.25; const y = center.y + h / 2;
        brass.begin(v(x, y, z), v(0, rnd0() * 180, 0));
        brass.add({ geometry: box(w + 0.08, h + 0.08, d + 0.08) });
        brass.end();
        const eb = enamels0[i % 3];
        eb.begin(v(x, y, z), v(0, 0, 0));
        eb.add({ geometry: box(w, h, d + 0.12) });
        eb.end();
    }
    const rnd = seededRandom(11);
    const enamels = [enamel.cream, enamel.teal, enamel.coral];
    for (let i = 0; i < count; i += 1) {
        // 越高处堆积半径越小，形成山形
        const a = rnd() * Math.PI * 2;
        const lift = rnd();
        const r = radius * (0.3 + rnd() * 0.7) * (1 - lift * 0.4);
        const x = center.x + Math.cos(a) * r; const z = center.z + Math.sin(a) * r;
        const y = center.y + 0.6 + lift * 1.5;
        const kind = rnd();
        if (kind < 0.36) {
            gearAt(brass, 0.22 + rnd() * 0.3, v(x, y, z), v(rnd() * 50 - 25, rnd() * 180, rnd() * 60 - 30), 10);
        } else if (kind < 0.62) {
            brass.begin(v(x, y, z), v(rnd() * 90, rnd() * 180, 0));
            brass.add({ geometry: cyl(0.14 + rnd() * 0.12, 0.14 + rnd() * 0.12, 0.3 + rnd() * 0.5, 14) });
            brass.end();
        } else if (kind < 0.8) {
            brass.begin(v(x, y, z), v(0, rnd() * 180, rnd() * 60 - 30));
            pipe(brass, 0.5 + rnd() * 0.7, 0.05 + rnd() * 0.04);
            brass.end();
        } else {
            const w = 0.3 + rnd() * 0.3; const h = 0.22 + rnd() * 0.2;
            brass.begin(v(x, y, z), v(0, rnd() * 180, 0));
            brass.add({ geometry: box(w + 0.05, h + 0.05, 0.16) });
            brass.end();
            const eb = enamels[Math.floor(rnd() * 3)];
            eb.begin(v(x, y, z), v(0, 0, 0));
            eb.add({ geometry: box(w, h, 0.19) });
            eb.end();
        }
    }
}

/** 青色磁力光带：一段圆弧环（后续在运行时绕岛旋转）。 */
export function buildSwirl(radius: number, tube: number, arc: number): Mesh {
    const b = new GeometryBuilder();
    b.add({ geometry: primitives.torus(radius, tube, { radialSegments: 6, tubularSegments: 48, arc }) });
    return b.build();
}

