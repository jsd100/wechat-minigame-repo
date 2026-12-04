// 磁核：负责“在哪、多大、被谁吸住”；造型与形变在 MagnetVisuals。
// 吸附判定仍在 SuckScene，这里只接收视觉事件，不改任何物理数值。
import { Layers, Node, Vec3 } from 'cc';
import type { MaterialLibrary } from '../visual/material-lib';
import { MagnetFeel } from './magnet-feel';
import { MagnetVisuals } from './magnet-visuals';

const CORE_Y = 0.52;
export const MAGNET_RING_Y = 0.30;

export class MagnetCore {
    readonly node: Node;
    private readonly visuals: MagnetVisuals;
    private readonly target = new Vec3();
    private readonly pos = new Vec3();
    private readonly vel = new Vec3();
    private readonly pullDir = new Vec3();
    private readonly feel = new MagnetFeel();
    private fieldScale = 1;
    private fieldTarget = 1;
    private pullDistance = 0;
    private combo = 0;

    constructor(parent: Node, lib: MaterialLibrary, spawn: [number, number] = [0, 0]) {
        this.node = new Node('磁核');
        this.node.layer = Layers.Enum.DEFAULT;
        this.node.setParent(parent);
        this.pos.set(spawn[0], CORE_Y, spawn[1]);
        this.target.set(spawn[0], CORE_Y, spawn[1]);
        this.node.setPosition(this.pos);
        this.visuals = new MagnetVisuals(this.node, lib);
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

    /** 结构事件（塌落/下沉/升级）的旧脉冲；与吸附 snap 分开。 */
    pulse(strength = 0.08): void {
        this.fieldScale = 1 + strength;
        this.visuals.pulse(strength);
    }

    /** 物件刚进入吸附态：只接受视觉计时，不延迟玩法。 */
    attract(mass: number, x: number, z: number): boolean {
        if (!this.feel.attract(mass)) return false;
        const dx = x - this.pos.x;
        const dz = z - this.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        this.pullDir.set(dx / d, 0, dz / d);
        this.pullDistance = d;
        return true;
    }

    /** 物件真正被吸进去：只有当前目标的吸附才会触发 snap。 */
    absorb(mass: number): boolean {
        const owned = this.feel.absorb(mass);
        if (owned) this.visuals.burst(mass);
        return owned;
    }

    setCombo(combo: number): void {
        this.combo = combo;
        this.visuals.setCombo(combo);
    }

    reset(): void {
        this.feel.reset();
        this.pullDir.set(0, 0, 0);
        this.pullDistance = 0;
        this.combo = 0;
        this.visuals.setCombo(0);
    }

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

        // 吸附环平滑到目标半径，脉冲回弹；视觉 snap 不碰 fieldRoot，避免范围看起来变小。
        const cur = this.visuals.fieldRoot.scale.x;
        const next = cur + (this.fieldTarget - cur) * Math.min(1, dt * 9);
        this.fieldScale += (1 - this.fieldScale) * Math.min(1, dt * 6);
        const s = next * this.fieldScale;
        this.visuals.fieldRoot.setScale(s, 1, s);

        this.feel.update(dt);
        this.visuals.update(dt, this.feel, this.pullDir, this.fieldScale, this.pullDistance);
    }
}
