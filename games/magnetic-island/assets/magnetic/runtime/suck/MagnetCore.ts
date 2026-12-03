// 磁核：浮在岛面上的发光球 + 两圈反向旋转的黄铜环 + 贴地的吸附范围环。
// 只负责“在哪、多大”，吸附判定在 SuckScene。
import { Layers, Node, Vec3, primitives, utils } from 'cc';
import type { MaterialLibrary } from '../visual/material-lib';
const MAGNET_CYAN: [number, number, number, number] = [0.475, 0.808, 0.753, 1];
import { attachMesh } from '../visual/model-kit';
import { GeometryBuilder } from '../visual/geo-builder';

const CORE_Y = 0.52;
const RING_Y = 0.195;

export class MagnetCore {
    readonly node: Node;
    private readonly shell: Node;
    private readonly ringA: Node;
    private readonly ringB: Node;
    private readonly fieldNode: Node;
    private readonly target = new Vec3();
    private readonly pos = new Vec3();
    private readonly vel = new Vec3();
    private fieldScale = 1;
    private fieldTarget = 1;
    private spin = 0;

    constructor(parent: Node, lib: MaterialLibrary, spawn: [number, number] = [0, 0]) {
        this.node = new Node('磁核');
        this.node.layer = Layers.Enum.DEFAULT;
        this.node.setParent(parent);
        this.pos.set(spawn[0], CORE_Y, spawn[1]);
        this.node.setPosition(this.pos);

        this.shell = new Node('core');
        this.shell.layer = Layers.Enum.DEFAULT;
        this.shell.setParent(this.node);

        const body = new Node('body');
        body.layer = Layers.Enum.DEFAULT;
        body.setParent(this.shell);
        // 用自发光球体：磁核要在任何角度都亮
        attachMesh(body, utils.createMesh(primitives.sphere(0.30, { segments: 20 })), lib.glow(MAGNET_CYAN, 2.2), false);
        // 内核一点白，避免整团糊成一个色块
        const core = new Node('inner');
        core.layer = Layers.Enum.DEFAULT;
        core.setParent(this.shell);
        attachMesh(core, utils.createMesh(primitives.sphere(0.17, { segments: 14 })), lib.flat([1, 1, 1, 1]), false);

        this.ringA = this.makeRing('环A', lib, 0.42, 0.03);
        this.ringB = this.makeRing('环B', lib, 0.52, 0.022);
        // 水平主环 + 微微倾斜的第二环：从 30° 俯视看是一个盘，不是水滴
        this.ringA.setRotationFromEuler(0, 0, 0);
        this.ringB.setRotationFromEuler(24, 0, 0);

        // 贴地吸附环
        this.fieldNode = new Node('吸附环');
        this.fieldNode.layer = Layers.Enum.DEFAULT;
        this.fieldNode.setParent(this.node);
        this.fieldNode.setPosition(0, RING_Y - CORE_Y, 0);
        const fm = new GeometryBuilder();
        fm.add({ geometry: primitives.torus(1, 0.024, { radialSegments: 6, tubularSegments: 56 }) });
        fm.add({ geometry: primitives.torus(0.90, 0.010, { radialSegments: 6, tubularSegments: 56 }) });
        attachMesh(this.fieldNode, fm.build(), lib.glow(MAGNET_CYAN, 1.25), false);
    }

    private makeRing(name: string, lib: MaterialLibrary, radius: number, tube: number): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.DEFAULT;
        n.setParent(this.shell);
        attachMesh(n, utils.createMesh(primitives.torus(radius, tube, { radialSegments: 6, tubularSegments: 36 })), lib.brass(2), false);
        return n;
    }

    /** 岛上的圆形障碍（固定岩柱）：磁核推不过去，只能贴着边绕。 */
    private readonly blockers: { x: number; z: number; r: number }[] = [];

    setBlockers(list: { x: number; z: number; r: number }[]): void {
        this.blockers.length = 0;
        for (const b of list) this.blockers.push(b);
    }

    setTarget(x: number, z: number): void {
        const r = 3.2;
        const d = Math.hypot(x, z);
        const k = d > r ? r / d : 1;
        let tx = x * k;
        let tz = z * k;
        // 落点在岩柱内部就顶到边缘：手指划过柱体时磁核贴边走，而不是穿过去
        for (const b of this.blockers) {
            const bx = tx - b.x;
            const bz = tz - b.z;
            const bd = Math.hypot(bx, bz);
            if (bd < b.r) {
                if (bd < 1e-4) {
                    tx = b.x + b.r;
                    tz = b.z;
                } else {
                    tx = b.x + (bx / bd) * b.r;
                    tz = b.z + (bz / bd) * b.r;
                }
            }
        }
        this.target.set(tx, CORE_Y, tz);
    }

    get x(): number { return this.pos.x; }
    get z(): number { return this.pos.z; }

    /** 目标半径（世界单位）。 */
    setFieldRadius(r: number): void { this.fieldTarget = r; }

    /** 吸附时的脉冲反馈。 */
    pulse(strength = 0.08): void { this.fieldScale = 1 + strength; }

    update(dt: number): void {
        // 软跟随：先算期望速度，再限加速度，最后限最大速度。这样拖动跟手但不会瞬移。
        const dx = this.target.x - this.pos.x;
        const dz = this.target.z - this.pos.z;
        const dist = Math.hypot(dx, dz);
        // 拖动时手指瞬时速度能到 ~10 世界单位/秒，原来 9.5 的上限会让磁核一直落在后面（不跟手）
        const maxSpeed = 15.5;
        const accel = 120;
        const desX = dist > 1e-4 ? (dx / dist) * Math.min(maxSpeed, dist * 14) : 0;
        const desZ = dist > 1e-4 ? (dz / dist) * Math.min(maxSpeed, dist * 14) : 0;
        this.vel.x += Math.max(-accel * dt, Math.min(accel * dt, desX - this.vel.x));
        this.vel.z += Math.max(-accel * dt, Math.min(accel * dt, desZ - this.vel.z));
        this.pos.x += this.vel.x * dt;
        this.pos.z += this.vel.z * dt;
        this.node.setPosition(this.pos.x, CORE_Y + Math.sin(performance.now() / 420) * 0.035, this.pos.z);

        this.spin += dt;
        this.shell.setRotationFromEuler(0, this.spin * 42, 0);
        this.ringA.setRotationFromEuler(0, this.spin * 60, 0);
        this.ringB.setRotationFromEuler(24 + Math.sin(this.spin * 1.6) * 8, this.spin * 40, 0);

        // 吸附环平滑到目标半径，脉冲回弹
        const cur = this.fieldNode.scale.x;
        const next = cur + (this.fieldTarget - cur) * Math.min(1, dt * 9);
        this.fieldScale += (1 - this.fieldScale) * Math.min(1, dt * 6);
        const s = next * this.fieldScale;
        this.fieldNode.setScale(s, 1, s);
    }
}
