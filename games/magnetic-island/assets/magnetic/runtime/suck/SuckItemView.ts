// 单件可吸物：idle → (struggle) → pulling → dead。
// 吸附是纯位移 + 缩放，不做物理。质感全靠“先挣扎一下、再被拽走”的节奏。
import { Layers, Node, Vec3 } from 'cc';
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

    /** 开始挣扎（大件被吸前的 0.3 秒）。 */
    beginStruggle(): void {
        if (this.state !== 'idle') return;
        this.state = 'struggle';
        this.struggleTotal = Math.min(0.5, 0.14 + this.def.mass * 0.006);
        this.struggleT = this.struggleTotal;
    }

    /** 正式开始被拉走。 */
    beginPull(radius: number, coreX: number, coreZ: number): void {
        if (this.state === 'pulling' || this.state === 'dead') return;
        this.state = 'pulling';
        this.pullSpeed = 2.2 + Math.min(4.2, 6.4 - (this.def.mass / 40));
        void radius; void coreX; void coreZ;
    }

    /** 返回 true 表示这一帧被吸进去了。 */
    update(dt: number, coreX: number, coreZ: number, radius: number): boolean {
        if (this.state === 'dead') return false;
        if (this.state === 'struggle') {
            this.struggleT -= dt;
            // 原地高抖：读成“被磁力扯得发抖”
            const k = 0.045 * Math.max(0, this.struggleT / this.struggleTotal);
            this.tmp.set(this.base.x + Math.sin(performance.now() * 0.09) * k, this.base.y + Math.cos(performance.now() * 0.11) * k * 0.6, this.base.z + Math.sin(performance.now() * 0.07 + 1) * k);
            this.node.setPosition(this.tmp);
            if (this.struggleT <= 0) this.state = 'pulling';
            return false;
        }
        if (this.state !== 'pulling') return false;

        const p = this.node.position;
        const dx = coreX - p.x;
        const dz = coreZ - p.z;
        const dy = CORE_Y - p.y;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 0.26) {
            this.state = 'dead';
            this.node.active = false;
            return true;
        }
        const t = Math.min(1, dt * 8);
        // 越靠近越快，读成“被吸进去”
        const boost = 1 + Math.max(0, 1 - dist / Math.max(0.001, radius)) * 1.6;
        const v = this.pullSpeed * boost;
        this.node.setPosition(p.x + (dx / dist) * v * dt, p.y + (dy / dist) * v * dt + 0.5 * dt, p.z + (dz / dist) * v * dt);
        this.shrink += (0.1 - this.shrink) * t * 2;
        const s = Math.max(0.08, this.shrink);
        this.node.setScale(s, s, s);
        return false;
    }

    dispose(): void {
        this.node.destroy();
    }
}
