// 单件可吸物：idle → (struggle) → pulling → dead。
// 吸附是纯位移 + 缩放，不做物理。质感全靠“先挣扎一下、再被拽走”的节奏。
import { Layers, Node, Vec3, tween } from 'cc';
import type { SuckItemDef } from '../../core/suck-types';
import type { MaterialLibrary } from '../visual/material-lib';
import { attachItemVisual } from './SuckKit';

export type ItemState = 'idle' | 'struggle' | 'pulling' | 'dead';

const CORE_Y = 0.52;

export class SuckItemView {
    readonly node: Node;
    readonly def: SuckItemDef;
    state: ItemState = 'idle';
    /** 挣扎时长：质量越大越久，读成“这东西很重”。 */
    private struggleT = 0;
    private struggleTotal = 0;
    private pullSpeed = 0;
    private shrink = 1;
    /** 已经倒过一次：不再参与“吸不动就弹一下”的位移演出，避免把倒地位置弹回去 */
    tumbled = false;
    /** 落地后的短暂禁吸：塌落动画还没播完就被吸走，玩家根本看不到“倒下”这件事 */
    private lockT = 0;
    private readonly base = new Vec3();
    private readonly tmp = new Vec3();

    constructor(parent: Node, def: SuckItemDef, lib: MaterialLibrary) {
        this.def = def;
        this.node = new Node(`物-${def.id}`);
        this.node.layer = Layers.Enum.DEFAULT;
        this.node.setParent(parent);
        const [x, y, z] = def.pos;
        this.node.setPosition(x, y, z);
        if (def.yaw) this.node.setRotationFromEuler(0, def.yaw, 0);
        this.base.set(x, y, z);
        attachItemVisual(this.node, def, lib);
    }

    get mass(): number { return this.def.mass; }
    get alive(): boolean { return this.state !== 'dead'; }
    get pos(): Vec3 { return this.node.position; }
    /**
     * 稳定基准位置（开局摆放位置，塌落后是落地位置）。
     * 弹动演出必须打在它上面：拿 node.position 当基准，反复弹会把物件一路弹着滑走
     * （实测一根柱子被弹到离原位 1.33 的岛缘，看起来就是“这根吸不掉”）。
     */
    get home(): Vec3 { return this.base; }

    /** 落地演出期间锁住：这 0.6 秒里吸不动，让“倒下来”先被看见。 */
    get locked(): boolean { return this.lockT > 0; }

    /** 开始挣扎（大件被吸前的 0.3 秒）。 */
    beginStruggle(): void {
        if (this.state !== 'idle') return;
        this.state = 'struggle';
        this.struggleTotal = Math.min(0.5, 0.14 + this.def.mass * 0.006);
        this.struggleT = this.struggleTotal;
    }

    /** 拉走速度：越重越慢，但不能为 0。 */
    private speedFor(): number {
        return 2.2 + Math.min(4.2, 6.4 - (this.def.mass / 40));
    }

    /** 正式开始被拉走。 */
    beginPull(radius: number, coreX: number, coreZ: number): void {
        if (this.state === 'pulling' || this.state === 'dead') return;
        this.state = 'pulling';
        this.pullSpeed = this.speedFor();
        void radius; void coreX; void coreZ;
    }

    /** 返回 true 表示这一帧被吸进去了。 */
    update(dt: number, coreX: number, coreZ: number, radius: number): boolean {
        if (this.state === 'dead') return false;
        if (this.lockT > 0) this.lockT -= dt;
        if (this.state === 'struggle') {
            this.struggleT -= dt;
            // 原地高抖：读成“被磁力扯得发抖”
            const k = 0.045 * Math.max(0, this.struggleT / this.struggleTotal);
            this.tmp.set(this.base.x + Math.sin(performance.now() * 0.09) * k, this.base.y + Math.cos(performance.now() * 0.11) * k * 0.6, this.base.z + Math.sin(performance.now() * 0.07 + 1) * k);
            this.node.setPosition(this.tmp);
            if (this.struggleT <= 0) {
                // 挣扎结束必须补速度：否则重件会停在 pulling 态却永远不动
                this.state = 'pulling';
                this.pullSpeed = this.speedFor();
            }
            return false;
        }
        if (this.state !== 'pulling') return false;

        const p = this.node.position;
        const dx = coreX - p.x;
        const dz = coreZ - p.z;
        const dy = CORE_Y - p.y;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 0.34) {
            this.state = 'dead';
            this.node.active = false;
            return true;
        }
        const t = Math.min(1, dt * 8);
        // 越靠近越快，读成“被吸进去”
        const boost = 1 + Math.max(0, 1 - dist / Math.max(0.001, radius)) * 1.6;
        const v = this.pullSpeed * boost;
        // 关键：单帧位移不得超过剩余距离的一半，否则高速重件会穿过磁核飞出去
        const stepLen = Math.min(v * dt, dist * 0.5);
        this.node.setPosition(
            p.x + (dx / dist) * stepLen,
            p.y + (dy / dist) * stepLen,
            p.z + (dz / dist) * stepLen,
        );
        this.shrink += (0.1 - this.shrink) * t * 2;
        const s = Math.max(0.08, this.shrink);
        this.node.setScale(s, s, s);
        return false;
    }

    /** 失去支撑：整件朝 (dx,dz) 方向砸下去，落地后继续可吸。 */
    tumble(dx: number, dz: number): void {
        if (this.state === 'pulling' || this.state === 'dead') return;
        this.tumbled = true;
        const n = this.node;
        const from = n.position.clone();
        const yaw = n.eulerAngles.y;
        const fall = new Vec3(from.x + dx * 1.5, 0.30, from.z + dz * 1.5);
        // 先轻微抬起（失重的半秒），再加速砸地
        tween(n)
            .to(0.14, { position: new Vec3(from.x, from.y + 0.10, from.z) })
            .to(0.50, { position: fall, eulerAngles: new Vec3(0, yaw, 76) }, { easing: 'quadIn' })
            .to(0.10, { position: new Vec3(fall.x, 0.26, fall.z) })
            .to(0.10, { position: fall })
            .call(() => { this.base.set(fall); })
            .start();
        this.state = 'idle';
        this.lockT = 0.9;
    }

    /** 直接被吞（下沉收尾用），不走位移。 */
    kill(): void {
        if (this.state === 'dead') return;
        this.state = 'dead';
        this.node.active = false;
    }

    dispose(): void {
        this.node.destroy();
    }
}
