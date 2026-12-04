// 磁核的程序化网格：极光带、地面魔法阵、光丝、粒子环。
// 全部顶点色 + unlit/additive，不依赖贴图；面数控制在磁核预算内。
import { Mesh, primitives, utils } from 'cc';
import { hexToSrgb } from '../visual/diorama/material';

export const MAGNET_COLORS = {
    core: '#3A9B93',
    teal: '#79CEC0',
    field: '#7BF7E8',
    deep: '#1B6565',
    cream: '#FAE3A2',
    white: '#FFFDF4',
    gold: '#E9B85C',
} as const;

/** 面向相机的柔光圆盘：中心白、边缘青且透明，用 additive 给实体核托一层光。 */
export function buildCoreAura(radius = 0.62, segments = 32): Mesh {
    const a = makeArrays();
    const white = hexToSrgb(MAGNET_COLORS.white);
    const cyan = hexToSrgb('#9CF8EE');
    const center = pushVertex(a, 0, 0, 0, [white[0], white[1], white[2], 0.30]);
    for (let i = 0; i < segments; i += 1) {
        const ang = (i / segments) * Math.PI * 2;
        const idx = pushVertex(a, Math.cos(ang) * radius, Math.sin(ang) * radius, 0, [cyan[0], cyan[1], cyan[2], 0]);
        if (i > 0) a.indices.push(center, idx - 1, idx);
    }
    // 封口：最后一个扇区连回第一个边缘点。
    a.indices.push(center, center + segments, center + 1);
    return buildMesh(a);
}

/** 低模面片球：复制每个三角形的顶点并写入面法线，保留清晰的低模切面。 */
export function buildFacetedSphere(radius: number, segments = 10): Mesh {
    const geo = primitives.sphere(radius, { segments }) as any;
    const srcPos = geo.positions as ArrayLike<number>;
    const srcUv = (geo.uvs as ArrayLike<number>) || null;
    const srcIdx = (geo.indices as ArrayLike<number>) || null;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const triCount = srcIdx ? srcIdx.length / 3 : srcPos.length / 9;
    for (let t = 0; t < triCount; t += 1) {
        const ia = srcIdx ? srcIdx[t * 3] : t * 3;
        const ib = srcIdx ? srcIdx[t * 3 + 1] : t * 3 + 1;
        const ic = srcIdx ? srcIdx[t * 3 + 2] : t * 3 + 2;
        const ax = srcPos[ia * 3], ay = srcPos[ia * 3 + 1], az = srcPos[ia * 3 + 2];
        const bx = srcPos[ib * 3], by = srcPos[ib * 3 + 1], bz = srcPos[ib * 3 + 2];
        const cx = srcPos[ic * 3], cy = srcPos[ic * 3 + 1], cz = srcPos[ic * 3 + 2];
        const ux = bx - ax, uy = by - ay, uz = bz - az;
        const vx = cx - ax, vy = cy - ay, vz = cz - az;
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len; ny /= len; nz /= len;
        for (const [i, x, y, z] of [[ia, ax, ay, az], [ib, bx, by, bz], [ic, cx, cy, cz]] as const) {
            positions.push(x, y, z);
            normals.push(nx, ny, nz);
            uvs.push(srcUv ? srcUv[i * 2] : 0, srcUv ? srcUv[i * 2 + 1] : 0);
            indices.push(indices.length);
        }
    }
    return utils.createMesh({ positions, normals, uvs, indices } as any);
}

type RGBA = [number, number, number, number];

function withAlpha(c: RGBA, a: number): RGBA {
    return [c[0], c[1], c[2], a];
}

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

function ribbonColor(t: number, edge = 1): RGBA {
    const cyan = hexToSrgb('#6FE6DA');
    const white = hexToSrgb(MAGNET_COLORS.white);
    // 沿环带做两段呼吸：亮段偏白，暗段偏青。顶点 alpha 单独控制强弱，
    // 这样 additive 不会整圈一样亮，读起来才有“流体在走”的方向感。
    const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 4 + 0.7);
    const c = lerpColor(cyan, white, 0.42 + 0.58 * pulse);
    return [c[0], c[1], c[2], (0.25 + 0.70 * pulse) * edge];
}

/** 绕 Y 轴的极光帘：环向走一圈，横向四道顶点落在竖直方向；中间亮、边缘淡。 */
export function buildAuroraRibbon(radius: number, width: number, segments: number, waveAmp = 0.10, waveFreq = 2): Mesh {
    const a = makeArrays();
    const lanes = [-0.5, -0.30, -0.10, 0.10, 0.30, 0.5];
    const edgeAlpha = [0.03, 0.26, 0.88, 0.88, 0.26, 0.03];
    for (let i = 0; i < segments; i += 1) {
        const t0 = i / segments;
        const t1 = (i + 1) / segments;
        const a0 = t0 * Math.PI * 2;
        const a1 = t1 * Math.PI * 2;
        const y0 = Math.sin(a0 * waveFreq + 0.6) * waveAmp + Math.cos(a0) * waveAmp * 0.22;
        const y1 = Math.sin(a1 * waveFreq + 0.6) * waveAmp + Math.cos(a1) * waveAmp * 0.22;
        const r0 = radius + Math.sin(a0 * 3 + 0.4) * 0.028;
        const r1 = radius + Math.sin(a1 * 3 + 0.4) * 0.028;
        const rows: number[][] = [[], []];
        for (let side = 0; side < 2; side += 1) {
            const angle = side === 0 ? a0 : a1;
            const baseY = side === 0 ? y0 : y1;
            const r = side === 0 ? r0 : r1;
            const t = side === 0 ? t0 : t1;
            for (let j = 0; j < lanes.length; j += 1) {
                const c = ribbonColor(t, edgeAlpha[j]);
                rows[side].push(pushVertex(a, Math.cos(angle) * r, baseY + width * lanes[j], Math.sin(angle) * r, c));
            }
        }
        for (let j = 0; j < lanes.length - 1; j += 1) {
            pushQuad(a, rows[0][j], rows[0][j + 1], rows[1][j + 1], rows[1][j]);
        }
    }
    return buildMesh(a);
}

function addArc(a: MeshArrays, radius: number, width: number, startAngle: number, endAngle: number, segments: number, color: RGBA): void {
    const inner = radius - width * 0.5;
    const outer = radius + width * 0.5;
    for (let i = 0; i < segments; i += 1) {
        const a0 = startAngle + (endAngle - startAngle) * (i / segments);
        const a1 = startAngle + (endAngle - startAngle) * ((i + 1) / segments);
        const p0 = pushVertex(a, Math.cos(a0) * inner, 0, Math.sin(a0) * inner, color);
        const p1 = pushVertex(a, Math.cos(a0) * outer, 0, Math.sin(a0) * outer, color);
        const p2 = pushVertex(a, Math.cos(a1) * outer, 0, Math.sin(a1) * outer, color);
        const p3 = pushVertex(a, Math.cos(a1) * inner, 0, Math.sin(a1) * inner, color);
        pushQuad(a, p0, p1, p2, p3);
    }
}

function addDiamond(a: MeshArrays, angle: number, radius: number, radial: number, tangent: number, color: RGBA): void {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const tx = -s;
    const tz = c;
    const cx = c * radius;
    const cz = s * radius;
    const top = pushVertex(a, cx + c * radial * 0.5, 0, cz + s * radial * 0.5, color);
    const right = pushVertex(a, cx + tx * tangent * 0.5, 0, cz + tz * tangent * 0.5, color);
    const bottom = pushVertex(a, cx - c * radial * 0.5, 0, cz - s * radial * 0.5, color);
    const left = pushVertex(a, cx - tx * tangent * 0.5, 0, cz - tz * tangent * 0.5, color);
    a.indices.push(top, right, bottom, top, bottom, left);
}

/** 半径 1 的断弧魔法阵：70% 外弧 + 内弧 + 8 个菱形节点 + 完整淡边界。 */
export function buildMagnetField(): Mesh {
    const a = makeArrays();
    const white = hexToSrgb(MAGNET_COLORS.white);
    // 外弧外径严格落在 fieldTarget 上：半径 0.986、宽 0.028，外缘正好 1.0。
    // 6 段 42° 外弧，18° 缺口：总覆盖 252° ≈ 70%。
    for (let i = 0; i < 6; i += 1) {
        const start = (i * 60 + 9) * Math.PI / 180;
        addArc(a, 0.986, 0.030, start, start + 42 * Math.PI / 180, 7, withAlpha(white, 0.86));
    }
    // 内圈 4 段 60° 弧，30° 缺口。
    for (let i = 0; i < 4; i += 1) {
        const start = (i * 90 + 15) * Math.PI / 180;
        addArc(a, 0.80, 0.011, start, start + 60 * Math.PI / 180, 8, withAlpha(white, 0.58));
    }
    // 完整淡边界：只做 0.20 alpha，负责把“范围”读出来，不抢断弧的节奏。
    const halo = withAlpha(white, 0.18);
    addArc(a, 0.996, 0.005, 0, Math.PI * 2, 96, halo);
    // 8 个节点，放在外圈内侧；径向 0.034、切向 0.052。
    for (let i = 0; i < 8; i += 1) {
        addDiamond(a, (i / 8) * Math.PI * 2, 0.89, 0.034, 0.052, withAlpha(white, 0.88));
    }
    return buildMesh(a);
}

/** 沿 +X 的 1 单位长光丝；运行时按目标距离缩放 X。 */
export function buildThreadStrip(width: number): Mesh {
    const a = makeArrays();
    const white = withAlpha(hexToSrgb(MAGNET_COLORS.white), 0.82);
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
    const white = withAlpha(hexToSrgb(MAGNET_COLORS.white), 0.90);
    for (let i = 0; i < count; i += 1) {
        addDiamond(a, (i / count) * Math.PI * 2, radius, 0.06, 0.06, white);
    }
    return buildMesh(a);
}
