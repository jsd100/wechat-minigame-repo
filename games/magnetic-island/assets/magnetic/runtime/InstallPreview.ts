// 接口预览：拖动 carried 零件时高亮合法接口；最近的接口（吸附范围内）放大提示。
import { _decorator, Component, Node, tween, Vec3 } from 'cc';
import type { SocketDef } from '../core/level-types';

const { ccclass } = _decorator;

const SNAP_DISTANCE = 1.3;

@ccclass('InstallPreview')
export class InstallPreview extends Component {
    private pads = new Map<string, Node>();
    private positions = new Map<string, Vec3>();
    private showing = new Set<string>();
    /** 落点光环：跟着手指所在的零件高度走，提示“松手会落在这里”。 */
    private halo: Node | null = null;

    bindHalo(halo: Node): void {
        this.halo = halo;
        halo.active = false;
    }

    /** 由 GameBootstrap 注入接口环节点与其世界坐标。 */
    register(socketId: string, pad: Node, worldPosition: Vec3): void {
        this.pads.set(socketId, pad);
        this.positions.set(socketId, worldPosition);
    }

    /**
     * 显示合法接口；返回距离 partWorld 最近的合法接口 id（在吸附范围内）或 null。
     * 吸附按水平（XZ）距离判定：零件在自身高度的水平面上拖动，悬浮零件与地面接口之间
     * 的垂直落差不应影响能否安装。
     */
    showSockets(sockets: SocketDef[], partWorld: Vec3): string | null {
        const legal = new Set(sockets.map((s) => s.id));
        for (const [id, pad] of this.pads) {
            const legalNow = legal.has(id);
            if (legalNow && !this.showing.has(id)) {
                this.showing.add(id);
                tween(pad).to(0.18, { scale: new Vec3(1.25, 1.25, 1.25) }).start();
            } else if (!legalNow && this.showing.has(id)) {
                this.showing.delete(id);
                tween(pad).to(0.18, { scale: new Vec3(1, 1, 1) }).start();
            }
        }
        let nearest: string | null = null;
        let nearestDistance = SNAP_DISTANCE;
        for (const s of sockets) {
            const p = this.positions.get(s.id);
            if (!p) continue;
            const d = Math.hypot(p.x - partWorld.x, p.z - partWorld.z);
            if (d <= nearestDistance) { nearestDistance = d; nearest = s.id; }
        }
        for (const [id, pad] of this.pads) {
            const isNearest = id === nearest;
            const target = isNearest ? 1.45 : (this.showing.has(id) ? 1.12 : 1);
            tween(pad).to(0.12, { scale: new Vec3(target, target, target) }).start();
        }
        // 落点光环放在零件自身高度：接口在地面，手指和零件都在空中，
        // 只有把环提到同一高度，玩家才不用靠“猜脚下的位置”找落点。
        const halo = this.halo;
        if (halo) {
            const p = nearest ? this.positions.get(nearest) : null;
            halo.active = p !== null && p !== undefined;
            if (p) halo.setWorldPosition(p.x, partWorld.y + 0.05, p.z);
        }
        return nearest;
    }

    clear(): void {
        for (const id of this.showing) {
            const pad = this.pads.get(id);
            if (pad) tween(pad).to(0.18, { scale: new Vec3(1, 1, 1) }).start();
        }
        this.showing.clear();
        if (this.halo) this.halo.active = false;
    }
}
