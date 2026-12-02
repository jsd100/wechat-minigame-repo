// 几何合并器：把多个 primitives 基本体按矩阵变换后拼成一个 IGeometry，生成单个 Mesh，
// 让“几十个齿轮的机器山”只占 1 个 draw call。支持变换栈，便于在局部坐标系拼子构件。
import { Mat4, Mesh, primitives, Quat, utils, Vec3 } from 'cc';


export interface GeoPlacement {
    geometry: primitives.IGeometry;
    position?: Vec3;
    rotation?: Vec3; // 欧拉角（度）
    scale?: Vec3 | number;
}

const _m = new Mat4();
const _n = new Mat4();
const _v = new Vec3();
const _p = new Vec3();

export class GeometryBuilder {
    private positions: number[] = [];
    private normals: number[] = [];
    private uvs: number[] = [];
    private indices: number[] = [];
    private vertexOffset = 0;
    private stack: Mat4[] = [];

    /** 进入局部坐标系（相对上一层）。 */
    begin(position?: Vec3, rotation?: Vec3, scale?: Vec3 | number): this {
        const s = typeof scale === 'number' ? new Vec3(scale, scale, scale) : (scale ?? new Vec3(1, 1, 1));
        const local = Mat4.fromRTS(new Mat4(), Quat.fromEuler(new Quat(), rotation?.x ?? 0, rotation?.y ?? 0, rotation?.z ?? 0), position ?? new Vec3(), s);
        const parent = this.stack.length ? this.stack[this.stack.length - 1] : null;
        this.stack.push(parent ? Mat4.multiply(new Mat4(), parent, local) : local);
        return this;
    }

    end(): this {
        this.stack.pop();
        return this;
    }

    add(placement: GeoPlacement): this {
        const { geometry } = placement;
        const pos = placement.position ?? new Vec3();
        const rot = placement.rotation ?? new Vec3();
        const scale = typeof placement.scale === 'number' ? new Vec3(placement.scale, placement.scale, placement.scale) : (placement.scale ?? new Vec3(1, 1, 1));
        Mat4.fromRTS(_m, Quat.fromEuler(new Quat(), rot.x, rot.y, rot.z), pos, scale);
        const parent = this.stack.length ? this.stack[this.stack.length - 1] : null;
        if (parent) Mat4.multiply(_m, parent, _m);
        // 法线矩阵：逆转置（旋转 + 非均匀缩放都正确）
        Mat4.invert(_n, _m);
        _n.transpose();

        const p = geometry.positions as ArrayLike<number>;
        const nn = geometry.normals as ArrayLike<number>;
        const uv = geometry.uvs as ArrayLike<number>;
        const idx = geometry.indices as ArrayLike<number>;
        for (let i = 0; i < p.length; i += 3) {
            _p.set(p[i], p[i + 1], p[i + 2]);
            Vec3.transformMat4(_v, _p, _m);
            this.positions.push(_v.x, _v.y, _v.z);
            _p.set(nn[i], nn[i + 1], nn[i + 2]);
            Vec3.transformMat4(_v, _p, _n);
            _v.normalize();
            this.normals.push(_v.x, _v.y, _v.z);
        }
        for (let i = 0; i < uv.length; i += 1) this.uvs.push(uv[i]);
        const base = this.vertexOffset;
        for (let i = 0; i < idx.length; i += 1) this.indices.push(idx[i] + base);
        this.vertexOffset += p.length / 3;
        return this;
    }

    get isEmpty(): boolean { return this.indices.length === 0; }

    build(): Mesh {
        const geometry = {
            positions: new Float32Array(this.positions),
            normals: new Float32Array(this.normals),
            uvs: new Float32Array(this.uvs),
            indices: this.vertexOffset > 65535 ? new Uint32Array(this.indices) : new Uint16Array(this.indices),
        } as unknown as primitives.IGeometry;
        return utils.createMesh(geometry);
    }
}

/** 确定性伪随机（装饰布局需要每次一致）。 */
export function seededRandom(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
