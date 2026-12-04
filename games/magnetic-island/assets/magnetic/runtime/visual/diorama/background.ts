// 360° 远景：高空云、远岛、云海。全部绕 Y 轴均布，不投影，不参与碰撞。
// 云按“层”合并成单 Mesh：云海 1–2 个 draw call，避免几十个白球把包和批次吃光。
import { Layers, MeshRenderer, Node, Vec3, primitives, utils } from 'cc';
import type { MaterialLibrary } from '../material-lib';
import type { DioramaAssetKit } from './asset-kit';
import { instantiateCloud, instantiateFarIsland } from './asset-kit';
import { attachMesh } from '../model-kit';
import { GeometryBuilder } from '../geo-builder';
import { VISUAL_PALETTE } from '../../../core/visual-palette';
import { hexToSrgb } from './material';

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return (): number => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

function flatColor(lib: MaterialLibrary, hex: string) {
    const [r, g, b] = hexToSrgb(hex);
    return lib.flat([r, g, b, 1]);
}

/** 远岛：雾要更晚才吃掉颜色，否则在 40–60 距离全变成白纸片。 */
function farColor(lib: MaterialLibrary, hex: string) {
    const m = flatColor(lib, hex);
    m.setProperty('fogStart', 65);
    m.setProperty('fogEnd', 190);
    return m;
}

const CLOUD_GEO = primitives.sphere(1, { segments: 9 });

/** 远岛：两层锥台 + 草顶，剪影像被云海托起来的台地。 */
function farIsland(parent: Node, name: string, x: number, y: number, z: number, scale: number, lib: MaterialLibrary): Node {
    const root = new Node(name);
    root.layer = Layers.Enum.DEFAULT;
    root.setParent(parent);
    root.setPosition(x, y, z);
    root.setScale(scale, scale, scale);

    const rock = new Node('岩体');
    rock.layer = Layers.Enum.DEFAULT;
    rock.setParent(root);
    rock.setPosition(0, -1.15, 0);
    attachMesh(rock, utils.createMesh(primitives.cylinder(0.92, 0.58, 3.6, { radialSegments: 6 })), farColor(lib, VISUAL_PALETTE.rockMid), false);
    const shelf = new Node('岩台');
    shelf.layer = Layers.Enum.DEFAULT;
    shelf.setParent(root);
    shelf.setPosition(0, 0.35, 0);
    shelf.setScale(0.82, 1, 0.82);
    attachMesh(shelf, utils.createMesh(primitives.cylinder(0.96, 0.82, 0.7, { radialSegments: 6 })), farColor(lib, VISUAL_PALETTE.rockLit), false);

    const grass = new Node('草顶');
    grass.layer = Layers.Enum.DEFAULT;
    grass.setParent(root);
    grass.setPosition(0, 0.78, 0);
    grass.setScale(0.94, 1, 0.94);
    attachMesh(grass, utils.createMesh(primitives.cylinder(1.0, 0.90, 0.18, { radialSegments: 6 })), farColor(lib, VISUAL_PALETTE.grassShade), false);
    return root;
}

function addPuff(b: GeometryBuilder, x: number, y: number, z: number, sx: number, sy: number, sz: number, rot = 0): void {
    b.add({
        geometry: CLOUD_GEO,
        position: new Vec3(x, y, z),
        rotation: new Vec3(0, rot, 0),
        scale: new Vec3(sx, sy, sz),
    });
}

/** 一团云 = 3 个错开的扁球；单球会读成鹅卵石。 */
function addCluster(b: GeometryBuilder, x: number, y: number, z: number, s: number, rnd: () => number): void {
    const rot = rnd() * 180;
    addPuff(b, x, y, z, s, s * 0.78, s * 0.90, rot);
    addPuff(b, x + (rnd() - 0.3) * s * 0.75, y + s * 0.06, z + (rnd() - 0.5) * s * 0.45, s * 0.68, s * 0.58, s * 0.64, rot + 20);
    addPuff(b, x - (rnd() - 0.3) * s * 0.65, y + s * 0.03, z - (rnd() - 0.5) * s * 0.40, s * 0.58, s * 0.50, s * 0.58, rot + 40);
}

/** 高空云：远、大、白，放在画面上半部，任何 yaw 都有 2–3 朵落在取景里。 */
function buildHighClouds(parent: Node, lib: MaterialLibrary): void {
    const white = new GeometryBuilder();
    const shade = new GeometryBuilder();
    const rnd = seeded(41);
    for (let i = 0; i < 6; i += 1) {
        const a = (Math.PI * 2 * i) / 6 + 0.4 + (rnd() - 0.5) * 0.35;
        const r = 36 + rnd() * 8;
        const s = 3.6 + rnd() * 2.0;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const y = 12.0 + rnd() * 6.0;
        addCluster(shade, x, y - 0.38, z, s * 1.02, rnd);
        addCluster(white, x, y, z, s, rnd);
    }
    attachMesh(parent, shade.build(), lib.cloudTint('#DCE8DD'), false);
    attachMesh(parent, white.build(), lib.cloudTint('#FDFBF0'), false);
}

/**
 * 云海：一圈有起伏上沿的云墙，立在远岛后面。
 * 不做地面：地面在浅俯仰下会变成一张白纸，云墙的上沿才是参考图里的“云海”。
 */
function buildCloudSea(parent: Node, lib: MaterialLibrary): void {
    const segments = 72;
    const radius = 46;
    const baseY = -9.0;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const cream = hexToSrgb('#FFFDF2');
    const topTint = hexToSrgb('#F2F0DC');
    const bottomTint = hexToSrgb('#D3E4E4');

    const topAt = (a: number): number => {
        return -3.1
            + Math.sin(a * 3.0 + 0.6) * 0.75
            + Math.sin(a * 7.0 - 0.4) * 0.42
            + Math.sin(a * 13.0 + 1.7) * 0.18;
    };

    for (let i = 0; i < segments; i += 1) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const p0 = [Math.cos(a0) * radius, baseY, Math.sin(a0) * radius];
        const p1 = [Math.cos(a1) * radius, baseY, Math.sin(a1) * radius];
        const t0 = [Math.cos(a0) * radius, topAt(a0), Math.sin(a0) * radius];
        const t1 = [Math.cos(a1) * radius, topAt(a1), Math.sin(a1) * radius];
        const base = positions.length / 3;
        const quad = [p0, p1, t1, t0];
        // 朝向圆心，站在岛上看得到内壁；unlit 不需要法线，但保留以防材质切换。
        const nx = -Math.cos((a0 + a1) * 0.5);
        const nz = -Math.sin((a0 + a1) * 0.5);
        for (const p of quad) {
            positions.push(p[0], p[1], p[2]);
            normals.push(nx, 0, nz);
            uvs.push(0, 0);
        }
        const topColor = i % 4 === 0 ? cream : topTint;
        // p0/p1 底部，t1/t0 顶部；逐顶点做竖向渐变。
        colors.push(bottomTint[0], bottomTint[1], bottomTint[2], 1);
        colors.push(bottomTint[0], bottomTint[1], bottomTint[2], 1);
        colors.push(topColor[0], topColor[1], topColor[2], 1);
        colors.push(topColor[0], topColor[1], topColor[2], 1);
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }

    const mesh = utils.createMesh({
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        uvs: new Float32Array(uvs),
        colors: new Float32Array(colors),
        indices: new Uint16Array(indices),
    } as any);
    const mat = lib.cloudSea();
    mat.setProperty('fogStart', 30);
    mat.setProperty('fogEnd', 96);
    attachMesh(parent, mesh, mat, false);
}

/** 地平线云带：又扁又大的云团，把远岛底部和天空接起来。 */
function buildHorizonClouds(parent: Node, lib: MaterialLibrary): void {
    const b = new GeometryBuilder();
    const rnd = seeded(67);
    for (let i = 0; i < 18; i += 1) {
        const a = (Math.PI * 2 * i) / 18 + (rnd() - 0.5) * 0.30;
        const r = 30 + rnd() * 25;
        addCluster(b, Math.cos(a) * r, -3.6 + rnd() * 2.6, Math.sin(a) * r, 2.2 + rnd() * 1.8, rnd);
    }
    attachMesh(parent, b.build(), lib.cloudPuff(VISUAL_PALETTE.cloudLit), false);
}

function buildCloudBank(parent: Node, lib: MaterialLibrary, kit: DioramaAssetKit | null): void {
    if (!kit) return;
    const rnd = seeded(123);
    const specs: Array<[number, number, number, number, 'a' | 'b']> = [];
    for (let i = 0; i < 16; i += 1) {
        const a = (Math.PI * 2 * i) / 16 + (rnd() - 0.5) * 0.24;
        const r = 10.0 + rnd() * 6.0;
        specs.push([Math.cos(a) * r, -9.1 + rnd() * 0.9, Math.sin(a) * r, 1.2 + rnd() * 0.8, i % 2 === 0 ? 'a' : 'b']);
    }
    for (const [x, y, z, scale, variant] of specs) {
        const cloud = instantiateCloud(kit, variant);
        if (!cloud) continue;
        cloud.name = `云海-${variant}`;
        cloud.setParent(parent);
        cloud.setPosition(x, y, z);
        cloud.setRotationFromEuler(0, Math.atan2(x, z) * 180 / Math.PI + 24, 0);
        cloud.setScale(scale, scale * 0.75, scale);
        const mat = lib.cloudSoft('#FFFDF2');
        mat.setProperty('fogStart', 80);
        mat.setProperty('fogEnd', 180);
        for (const renderer of cloud.getComponentsInChildren(MeshRenderer)) {
            renderer.setMaterial(mat, 0);
            renderer.shadowCastingMode = 0;
            renderer.receiveShadow = 0;
        }
    }
}

/** 远景浮岛：绕 Y 轴 8 个，半沉在云海里；雾把颜色压淡，只留剪影。 */
function buildFarIslands(parent: Node, lib: MaterialLibrary, kit: DioramaAssetKit | null): void {
    if (!kit) return;
    const rnd = seeded(202);
    for (let i = 0; i < 8; i += 1) {
        const sectors = [45, 75, 105, 135, 225, 255, 285, 315];
        const a = (sectors[i] / 180) * Math.PI + (rnd() - 0.5) * 0.10;
        const r = 30 + rnd() * 8;
        const scale = 0.85 + rnd() * 0.30;
        const far = instantiateFarIsland(kit);
        if (!far) continue;
        far.name = `远景浮岛-${i}`;
        far.setParent(parent);
        far.setPosition(Math.cos(a) * r, -11.5 + rnd() * 0.8, Math.sin(a) * r);
        far.setRotationFromEuler(0, (rnd() - 0.5) * 50, 0);
        far.setScale(scale, scale, scale);
        const mat = lib.hero();
        mat.setProperty('fogStart', 30);
        mat.setProperty('fogEnd', 80);
        for (const renderer of far.getComponentsInChildren(MeshRenderer)) {
            renderer.setMaterial(mat, 0);
            renderer.shadowCastingMode = 0;
            renderer.receiveShadow = 0;
        }
    }
}

/** 高空低模云：绕 Y 轴均匀布点，任意 yaw 都有 2–3 朵进画面。 */
function buildClouds(parent: Node, lib: MaterialLibrary, kit: DioramaAssetKit | null): void {
    if (!kit) return;
    const specs: Array<[number, number, number, number, 'a' | 'b']> = [
        [-9.5, 2.2, -17.0, 1.05, 'a'],
        [2.8, 2.6, -17.0, 0.95, 'b'],
        [2.6, 3.2, 16.0, 1.05, 'a'],
        [-2.8, 2.6, 17.0, 0.90, 'b'],
        [-16.0, 3.1, -2.6, 1.05, 'b'],
        [16.0, 2.7, 2.4, 0.95, 'a'],
        [-15.0, 2.8, 3.0, 0.90, 'a'],
        [15.0, 3.2, -2.8, 1.00, 'b'],
        [-11.0, 3.0, -11.0, 1.00, 'a'],
        [11.0, 2.8, -11.0, 0.90, 'b'],
        [-11.0, 2.7, 11.0, 0.95, 'b'],
        [11.0, 3.1, 11.0, 1.00, 'a'],
    ];
    for (const [x, y, z, scale, variant] of specs) {
        const cloud = instantiateCloud(kit, variant);
        if (!cloud) continue;
        cloud.name = `高空云-${variant}`;
        cloud.setParent(parent);
        cloud.setPosition(x, y, z);
        cloud.setRotationFromEuler(0, Math.atan2(x, z) * 180 / Math.PI + 18, 0);
        cloud.setScale(scale, scale, scale);
        const mat = lib.cloudSoft('#FFFDF2');
        mat.setProperty('fogStart', 80);
        mat.setProperty('fogEnd', 180);
        for (const renderer of cloud.getComponentsInChildren(MeshRenderer)) {
            renderer.setMaterial(mat, 0);
            renderer.shadowCastingMode = 0;
            renderer.receiveShadow = 0;
        }
    }
}

export function buildDioramaBackground(parent: Node, lib: MaterialLibrary, kit: DioramaAssetKit | null = null): Node {
    const host = new Node('DioramaBackground');
    host.layer = Layers.Enum.DEFAULT;
    host.setParent(parent);
    const rnd = seeded(97);

    buildClouds(host, lib, kit);
    buildCloudBank(host, lib, kit);

    // 中远岛：12 个，高度从云海里冒出来，不飘在天上；任何 yaw 至少看见 2–3 个。
    const midCount = 0;
    for (let i = 0; i < midCount; i += 1) {
        const a = (Math.PI * 2 * i) / midCount + (rnd() - 0.5) * 0.28;
        const radius = 46 + rnd() * 14;
        const s = 1.9 + rnd() * 0.7;
        farIsland(host, `远岛-${i}`, Math.cos(a) * radius, -7.0 + rnd() * 1.4, Math.sin(a) * radius, s, lib);
    }

    return host;
}
