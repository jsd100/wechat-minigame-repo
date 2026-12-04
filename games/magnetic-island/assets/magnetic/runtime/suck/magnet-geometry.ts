// 磁核的程序化网格：极光带、地面魔法阵、光丝、粒子环。
// 全部顶点色 + unlit/additive，不依赖贴图；面数控制在磁核预算内。
import { Mesh, utils } from 'cc';
import { hexToSrgb } from '../visual/diorama/material';

export const MAGNET_COLORS = {
    teal: '#79CEC0',
    deep: '#1B6565',
    cream: '#FAE3A2',
    white: '#FFFDF4',
    gold: '#E9B85C',
} as const;

type RGBA = [number, number, number, number];

interface MeshArrays {
    positions: number[];
    normals: number[];
    uvs: number[];
    colors: number[];
    indices: number[];
}

function makeArrays(): MeshArrays {
    return { positions: [], normals: [], uvs: [], colors: [], indices: [] };
}

function buildMesh(a: MeshArrays): Mesh {
    return utils.createMesh({
        positions: new Float32Array(a.positions),
        normals: new Float32Array(a.normals),
        uvs: new Float32Array(a.uvs),
        colors: new Float32Array(a.colors),
        indices: new Uint16Array(a.indices),
    } as any);
}

function pushVertex(a: MeshArrays, x: number, y: number, z: number, color: RGBA, u = 0, v = 0): number {
    const index = a.positions.length / 3;
    a.positions.push(x, y, z);
    a.normals.push(0, 1, 0);
    a.uvs.push(u, v);
    a.colors.push(color[0], color[1], color[2], color[3]);
    return index;
}

function pushQuad(a: MeshArrays, p0: number, p1: number, p2: number, p3: number): void {
    a.indices.push(p0, p1, p2, p0, p2, p3);
}

function lerpColor(a: RGBA, b: RGBA, t: number): RGBA {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
}

function ribbonColor(t: number): RGBA {
    const cream = hexToSrgb(MAGNET_COLORS.cream);
    const teal = hexToSrgb(MAGNET_COLORS.teal);
    const white = hexToSrgb(MAGNET_COLORS.white);
    return t < 0.5 ? lerpColor(cream, teal, t * 2) : lerpColor(teal, white, (t - 0.5) * 2);
}

/** XZ 平面环带，沿角度做 奶油→青→白 渐变；用于两条极光带。 */
export function buildAuroraRibbon(radius: number, width: number, segments: number): Mesh {
    const a = makeArrays();
    const inner = Math.max(0.001, radius - width * 0.5);
    const outer = radius + width * 0.5;
    for (let i = 0; i < segments; i += 1) {
        const t0 = i / segments;
        const t1 = (i + 1) / segments;
        const a0 = t0 * Math.PI * 2;
        const a1 = t1 * Math.PI * 2;
        const c0 = ribbonColor(t0);
        const c1 = ribbonColor(t1);
        const p0 = pushVertex(a, Math.cos(a0) * inner, 0, Math.sin(a0) * inner, c0);
        const p1 = pushVertex(a, Math.cos(a0) * outer, 0, Math.sin(a0) * outer, c0);
        const p2 = pushVertex(a, Math.cos(a1) * outer, 0, Math.sin(a1) * outer, c1);
        const p3 = pushVertex(a, Math.cos(a1) * inner, 0, Math.sin(a1) * inner, c1);
        pushQuad(a, p0, p1, p2, p3);
    }
    return buildMesh(a);
}

function addArc(a: MeshArrays, radius: number, width: number, startAngle: number, endAngle: number, segments: number): void {
    const inner = radius - width * 0.5;
    const outer = radius + width * 0.5;
    const white = hexToSrgb(MAGNET_COLORS.white);
    for (let i = 0; i < segments; i += 1) {
        const a0 = startAngle + (endAngle - startAngle) * (i / segments);
        const a1 = startAngle + (endAngle - startAngle) * ((i + 1) / segments);
        const p0 = pushVertex(a, Math.cos(a0) * inner, 0, Math.sin(a0) * inner, white);
        const p1 = pushVertex(a, Math.cos(a0) * outer, 0, Math.sin(a0) * outer, white);
        const p2 = pushVertex(a, Math.cos(a1) * outer, 0, Math.sin(a1) * outer, white);
        const p3 = pushVertex(a, Math.cos(a1) * inner, 0, Math.sin(a1) * inner, white);
        pushQuad(a, p0, p1, p2, p3);
    }
}

function addDiamond(a: MeshArrays, angle: number, radius: number, radial: number, tangent: number): void {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const tx = -s;
    const tz = c;
    const cx = c * radius;
    const cz = s * radius;
    const white = hexToSrgb(MAGNET_COLORS.white);
    const top = pushVertex(a, cx + c * radial * 0.5, 0, cz + s * radial * 0.5, white);
    const right = pushVertex(a, cx + tx * tangent * 0.5, 0, cz + tz * tangent * 0.5, white);
    const bottom = pushVertex(a, cx - c * radial * 0.5, 0, cz - s * radial * 0.5, white);
    const left = pushVertex(a, cx - tx * tangent * 0.5, 0, cz - tz * tangent * 0.5, white);
    a.indices.push(top, right, bottom, top, bottom, left);
}

/** 半径 1 的断弧魔法阵：70% 外弧 + 内弧 + 8 个菱形节点。 */
export function buildMagnetField(): Mesh {
    const a = makeArrays();
    // 6 段 42° 外弧，18° 缺口：总覆盖 252° ≈ 70%。
    for (let i = 0; i < 6; i += 1) {
        const start = (i * 60 + 9) * Math.PI / 180;
        addArc(a, 1, 0.035, start, start + 42 * Math.PI / 180, 7);
    }
    // 内圈 4 段 60° 弧，30° 缺口。
    for (let i = 0; i < 4; i += 1) {
        const start = (i * 90 + 15) * Math.PI / 180;
        addArc(a, 0.82, 0.014, start, start + 60 * Math.PI / 180, 8);
    }
    // 8 个节点，放在外圈内侧；径向 0.045、切向 0.07。
    for (let i = 0; i < 8; i += 1) {
        addDiamond(a, (i / 8) * Math.PI * 2, 0.91, 0.045, 0.07);
    }
    return buildMesh(a);
}

/** 沿 +X 的 1 单位长光丝；运行时按目标距离缩放 X。 */
export function buildThreadStrip(width: number): Mesh {
    const a = makeArrays();
    const white = hexToSrgb(MAGNET_COLORS.white);
    const p0 = pushVertex(a, 0, 0, -width * 0.5, white);
    const p1 = pushVertex(a, 0, 0, width * 0.5, white);
    const p2 = pushVertex(a, 1, 0, width * 0.5, white);
    const p3 = pushVertex(a, 1, 0, -width * 0.5, white);
    pushQuad(a, p0, p1, p2, p3);
    return buildMesh(a);
}

/** 16 个菱形粒子，围绕半径 0.4；整组缩放做内爆。 */
export function buildSparkRing(count: number, radius: number): Mesh {
    const a = makeArrays();
    for (let i = 0; i < count; i += 1) {
        addDiamond(a, (i / count) * Math.PI * 2, radius, 0.06, 0.06);
    }
    return buildMesh(a);
}
