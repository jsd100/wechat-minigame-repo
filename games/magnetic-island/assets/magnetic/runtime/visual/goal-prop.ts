// 目标道具：把“这一关要干什么”做成场景里看得见的东西，而不是一句规则计数。
// - 桥类目标：草地前沿有一条断开的桥面，运输车停在缺口前、对岸有闸门；通关后闸门抬起、运输车驶过。
// - 导通类目标：起点与终点之间有一段断开的导线，缺口正对中继座；通关后导线亮起。
import { _decorator, Component, Layers, Material, Node, primitives, tween, Tween, Vec3 } from 'cc';
import type { LevelData } from '../../core/level-types';
import type { MaterialLibrary } from './material-lib';
import { CYAN, ENAMEL } from './material-lib';
import { GeometryBuilder } from './geo-builder';
import { GRASS_TOP_Y } from './island-kit';
import { ISLAND_RADIUS, attachMesh, v } from './model-kit';

type IGeometry = primitives.IGeometry;
const { ccclass } = _decorator;

const box = (w: number, h: number, d: number): IGeometry => primitives.box({ width: w, height: h, length: d });
const cyl = (rt: number, rb: number, h: number, seg = 14): IGeometry => primitives.cylinder(rt, rb, h, { radialSegments: seg });
const sph = (r: number): IGeometry => primitives.sphere(r, { segments: 12 });

/** 桥面板顶面高度（与装入接口的零件中心基本齐平）。 */
const DECK_TOP = GRASS_TOP_Y + 0.2;
/** 运输车从缺口一侧驶到对岸所用时间（秒）。 */
const CROSS_SECONDS = 1.7;

@ccclass('GoalProp')
export class GoalProp extends Component {
    private root: Node | null = null;
    private cart: Node | null = null;
    private wheels: Node[] = [];
    private gateBar: Node | null = null;
    private cable: Material | null = null;
    private cartFromX = 0;
    private cartToX = 0;
    private cartZ = 0;

    /** 按关卡重建目标道具；返回本次生成的根节点（由调用方登记，换关时整体销毁）。 */
    configure(level: LevelData, lib: MaterialLibrary, sockets: ReadonlyMap<string, Vec3>, parent: Node): Node {
        this.cart = null; this.gateBar = null; this.cable = null; this.wheels = [];
        const root = new Node('目标道具');
        root.layer = Layers.Enum.DEFAULT;
        root.setParent(parent);
        this.root = root;
        const bridge = level.goals.find((g) => g.type === 'bridge');
        const power = level.goals.find((g) => g.type === 'power');
        if (bridge) this.buildBridge(bridge.socketIds, lib, sockets, root);
        else if (power) this.buildCable(power.sourceSocketId, power.targetSocketId, power.socketIds[0], lib, sockets, root);
        return root;
    }

    private buildBridge(socketIds: string[], lib: MaterialLibrary, sockets: ReadonlyMap<string, Vec3>, root: Node): void {
        const points = socketIds.map((id) => sockets.get(id)).filter((p): p is Vec3 => Boolean(p));
        if (points.length === 0) return;
        const xs = points.map((p) => p.x);
        const minX = Math.min(...xs); const maxX = Math.max(...xs);
        const z = points.reduce((sum, p) => sum + p.z, 0) / points.length;
        const gapHalf = 0.62; // 缺口比最外侧接口再各让出一点，视觉上明确“断开”
        const slabLength = Math.max(0.5, Math.min(1.5, ISLAND_RADIUS - 0.25 - (maxX + gapHalf)));
        const deck = new GeometryBuilder(); const rail = new GeometryBuilder();
        for (const side of [-1, 1]) {
            const inner = side < 0 ? minX - gapHalf : maxX + gapHalf;
            const cx = inner + side * slabLength / 2;
            deck.add({ geometry: box(slabLength, 0.2, 0.9), position: v(cx, GRASS_TOP_Y + 0.1, z) });
            for (const sz of [-1, 1]) rail.add({ geometry: box(slabLength, 0.1, 0.06), position: v(cx, DECK_TOP + 0.05, z + sz * 0.42) });
            // 桥面板四角铆钉
            for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
                rail.add({ geometry: sph(0.04), position: v(cx + sx * (slabLength / 2 - 0.1), DECK_TOP + 0.01, z + sz * 0.34) });
            }
        }
        attachMesh(root, deck.build(), lib.enamel(ENAMEL.cream), false);
        attachMesh(root, rail.build(), lib.brass(1), false);

        // 运输车：黄铜车架 + 青色货箱 + 四个轮子，停在左岸、朝向缺口
        this.cartFromX = minX - gapHalf - slabLength / 2;
        this.cartToX = maxX + gapHalf + slabLength / 2;
        this.cartZ = z;
        const cart = new Node('运输车');
        cart.layer = Layers.Enum.DEFAULT;
        cart.setParent(root);
        cart.setPosition(this.cartFromX, DECK_TOP, z);
        const frame = new GeometryBuilder();
        frame.add({ geometry: box(0.66, 0.08, 0.44), position: v(0, 0.2, 0) });
        frame.add({ geometry: box(0.08, 0.3, 0.44), position: v(0.3, 0.34, 0) });
        frame.add({ geometry: cyl(0.05, 0.06, 0.22, 10), position: v(-0.24, 0.46, 0) });
        frame.add({ geometry: box(0.54, 0.04, 0.44), position: v(-0.02, 0.26, 0) });
        attachMesh(cart, frame.build(), lib.brass(1), false);
        const cargo = new GeometryBuilder();
        cargo.add({ geometry: box(0.48, 0.3, 0.38), position: v(-0.02, 0.43, 0) });
        attachMesh(cart, cargo.build(), lib.enamel(ENAMEL.teal), false);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
            const wheel = new Node('轮子');
            wheel.layer = Layers.Enum.DEFAULT;
            wheel.setParent(cart);
            wheel.setPosition(sx * 0.22, 0.13, sz * 0.24);
            const wb = new GeometryBuilder();
            wb.add({ geometry: cyl(0.13, 0.13, 0.08, 16), rotation: v(90, 0, 0) });
            attachMesh(wheel, wb.build(), lib.flat(ENAMEL.ink), false);
            this.wheels.push(wheel);
        }
        this.cart = cart;
        // 待机：轻微前后晃动，像在等路修好
        tween(cart).repeatForever(
            tween(cart).to(0.7, { angle: 2 }, { easing: 'sineInOut' }).to(0.7, { angle: -2 }, { easing: 'sineInOut' }),
        ).start();

        // 对岸闸门：两根立柱 + 一根珊瑚色横杆
        const gateX = this.cartToX + slabLength / 2 - 0.14;
        const posts = new GeometryBuilder();
        for (const sz of [-1, 1]) {
            posts.add({ geometry: box(0.1, 1.0, 0.1), position: v(gateX, DECK_TOP + 0.5, z + sz * 0.46) });
            posts.add({ geometry: sph(0.08), position: v(gateX, DECK_TOP + 1.02, z + sz * 0.46) });
        }
        attachMesh(root, posts.build(), lib.brass(1), false);
        const bar = new Node('闸门横杆');
        bar.layer = Layers.Enum.DEFAULT;
        bar.setParent(root);
        bar.setPosition(gateX, DECK_TOP + 0.4, z);
        const bb = new GeometryBuilder();
        bb.add({ geometry: box(0.1, 0.16, 1.0) });
        attachMesh(bar, bb.build(), lib.enamel(ENAMEL.coral), false);
        this.gateBar = bar;
    }

    private buildCable(sourceId: string | undefined, targetId: string | undefined, relayId: string, lib: MaterialLibrary, sockets: ReadonlyMap<string, Vec3>, root: Node): void {
        const src = sourceId ? sockets.get(sourceId) : undefined;
        const dst = targetId ? sockets.get(targetId) : undefined;
        const relay = sockets.get(relayId);
        if (!src || !dst || !relay) return;
        const height = 0.62;
        const posts = new GeometryBuilder();
        for (const p of [src, dst]) {
            posts.add({ geometry: cyl(0.07, 0.09, height, 10), position: v(p.x, GRASS_TOP_Y + height / 2, p.z) });
            posts.add({ geometry: sph(0.1), position: v(p.x, GRASS_TOP_Y + height + 0.06, p.z) });
        }
        attachMesh(root, posts.build(), lib.brass(1), false);
        // 导线：起点 → 中继座前断开；中继座后 → 终点。缺口对准中继座，装入齿轮才算接通。
        const cable = lib.glow(CYAN, 0.3);
        this.cable = cable;
        const gap = 0.5;
        const cb = new GeometryBuilder();
        for (const [from, to] of [[src, relay], [relay, dst]] as const) {
            const n = new Vec3(to.x - from.x, 0, to.z - from.z);
            const len = n.length();
            if (len < gap + 0.3) continue;
            n.normalize();
            const a = from.clone().add(n.clone().multiplyScalar(from === relay ? gap : 0.12));
            const b = to.clone().subtract(n.clone().multiplyScalar(to === relay ? gap : 0.12));
            this.bar(cb, a, b, height);
        }
        attachMesh(root, cb.build(), cable, false);
    }

    /** 两点之间的水平细杆（沿 XZ 平面）。 */
    private bar(b: GeometryBuilder, from: Vec3, to: Vec3, y: number): void {
        const dx = to.x - from.x; const dz = to.z - from.z;
        const len = Math.hypot(dx, dz);
        const yaw = -Math.atan2(dz, dx) * 180 / Math.PI;
        b.begin(v((from.x + to.x) / 2, GRASS_TOP_Y + y, (from.z + to.z) / 2), v(0, yaw, 0));
        b.add({ geometry: box(len, 0.05, 0.05) });
        b.end();
    }

    /** 通关演出：闸门抬起 → 运输车驶过缺口 / 导线亮起。失败或无目标道具时直接回调。 */
    play(passed: boolean, onDone: () => void): void {
        if (!passed || !this.root) { onDone(); return; }
        if (this.cable) {
            this.cable.setProperty('emissiveScale', new Vec3(1.6, 1.6, 1.6));
            this.scheduleOnce(() => onDone(), 0.6);
            return;
        }
        const cart = this.cart;
        if (!cart) { onDone(); return; }
        Tween.stopAllByTarget(cart);
        cart.angle = 0;
        if (this.gateBar) {
            const g = this.gateBar;
            tween(g).to(0.5, { position: new Vec3(g.position.x, g.position.y + 0.62, g.position.z) }, { easing: 'quadOut' }).start();
        }
        for (const wheel of this.wheels) {
            tween(wheel).by(CROSS_SECONDS, { eulerAngles: new Vec3(-540, 0, 0) }).start();
        }
        tween(cart)
            .delay(0.45)
            .to(CROSS_SECONDS, { position: new Vec3(this.cartToX, DECK_TOP, this.cartZ) }, { easing: 'linear' })
            .call(() => onDone())
            .start();
    }
}
