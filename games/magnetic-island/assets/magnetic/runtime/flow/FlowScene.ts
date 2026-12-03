// 磁极机关场景：建桥、车、闸门与磁极环，并把“拨环 → 构件飞过去 → 车往前走一段”串起来。
// 这一层只做表现与编排，能不能通过由 core/flow-rules 判定。
import { _decorator, Camera, Component, EventTouch, input, Input, Layers, Material, Node, primitives, screen, tween, Tween, Vec3 } from 'cc';
import type { FlowCargoDef, FlowLevelDef, FlowPose } from '../../core/flow-types';
import {
    buildFlowIndex, gateOpen, gapFilled, initialStates, isCleared, reachableLane,
    truckTargetX, type FlowIndex, type RingStates,
} from '../../core/flow-rules';
import type { MaterialLibrary } from '../visual/material-lib';
import { CYAN, ENAMEL } from '../visual/material-lib';
import { GeometryBuilder } from '../visual/geo-builder';
import { GRASS_TOP_Y } from '../visual/island-kit';
import { attachMesh, v } from '../visual/model-kit';
import { lightHaptic } from '../haptics';
import { MagnetRing } from './MagnetRing';
import type { Sfx } from '../Sfx';

type IGeometry = primitives.IGeometry;
const { ccclass } = _decorator;

const box = (w: number, h: number, d: number): IGeometry => primitives.box({ width: w, height: h, length: d });
const cyl = (rt: number, rb: number, h: number, seg = 12): IGeometry => primitives.cylinder(rt, rb, h, { radialSegments: seg });
const sph = (r: number): IGeometry => primitives.sphere(r, { segments: 10 });
const torus = (r: number, t: number): IGeometry => primitives.torus(r, t, { radialSegments: 8, tubularSegments: 32 });

/** 桥面所在 z（与旧版断桥同一条走廊）。 */
const DECK_Z = 1.15;
/** 桥板中心高度：草地 0.18 + 板厚一半。 */
const DECK_CENTER_Y = GRASS_TOP_Y + 0.1;
/** 板厚。 */
const DECK_T = 0.2;
const CART_Y = DECK_CENTER_Y + DECK_T / 2;

/** 构件在 3 个档位下的位姿：0 收在塔身，1 架成桥面，2 斜插（看着就不对）。 */
function slabPoses(side: -1 | 1): [FlowPose, FlowPose, FlowPose] {
    const x = side * 0.62;
    return [
        { pos: [side * 1.34, 3.05 + (side < 0 ? 0 : 0.55), -0.9], rot: [0, 0, side * 9] },
        { pos: [x, DECK_CENTER_Y, DECK_Z], rot: [90, 0, 0] },
        { pos: [x * 0.9, 1.02, DECK_Z], rot: [58, 0, side * 12] },
    ];
}

@ccclass('FlowScene')
export class FlowScene extends Component {
    private level!: FlowLevelDef;
    private index!: FlowIndex;
    private states: RingStates = {};
    private lib!: MaterialLibrary;
    private camera: Camera | null = null;
    private rings: MagnetRing[] = [];
    private cargos = new Map<string, Node>();
    private cart: Node | null = null;
    private wheels: Node[] = [];
    private gateBar: Node | null = null;
    private activeRing: MagnetRing | null = null;
    private cleared = false;
    private arriving = false;
    private onProgress: ((progress: string, hint: string) => void) | null = null;
    private onClear: (() => void) | null = null;
    private root: Node | null = null;
    private sfx: Sfx | null = null;

    begin(
        level: FlowLevelDef,
        lib: MaterialLibrary,
        camera: Camera,
        parent: Node,
        onProgress: (progress: string, hint: string) => void,
        onClear: () => void,
        sfx?: Sfx,
    ): void {
        this.level = level;
        this.lib = lib;
        this.camera = camera;
        this.index = buildFlowIndex(level);
        this.states = initialStates(level);
        this.onProgress = onProgress;
        this.onClear = onClear;
        this.sfx = sfx ?? null;
        this.cleared = false;
        this.activeRing = null;
        this.rings = [];
        this.cargos.clear();
        this.wheels = [];
        this.enabled = true;
        const root = new Node('磁极机关');
        root.layer = Layers.Enum.DEFAULT;
        root.setParent(parent);
        this.root = root;
        this.buildRoute(root);
        this.buildRings(root);
        this.buildCargos(root);
        this.restorePoses(false);
        this.syncTruck(true);
        this.publish();
        if (level.coach) {
            this.scheduleOnce(() => this.rings[0]?.showCoachPulse(), 0.8);
        }
    }

    // ---------- 场景 ----------

    private buildRoute(parent: Node): void {
        const lib = this.lib;
        const route = this.level.route;
        for (const lane of route.lanes) this.buildLane(lane.fromX, lane.toX, parent);
        for (const gap of route.gaps) {
            // 缺口两侧的桥墩：既像结构，也明确告诉玩家“这里缺一块”
            const posts = new GeometryBuilder();
            const glow = new GeometryBuilder();
            for (const side of [-1, 1]) {
                const x = gap.centerX + side * gap.halfWidth;
                posts.add({ geometry: box(0.16, 0.52, 0.94), position: v(x, DECK_CENTER_Y + 0.06, DECK_Z) });
                posts.add({ geometry: sph(0.055), position: v(x, DECK_CENTER_Y + 0.32, DECK_Z - 0.42) });
                posts.add({ geometry: sph(0.055), position: v(x, DECK_CENTER_Y + 0.32, DECK_Z + 0.42) });
                // 接口顶面的青色灯条：缺口在哪一眼可见
                glow.add({ geometry: box(0.1, 0.05, 0.66), position: v(x, DECK_CENTER_Y + 0.31, DECK_Z) });
            }
            attachMesh(parent, posts.build(), lib.brass(2), true);
            attachMesh(parent, glow.build(), lib.glow(CYAN, 0.7), false);
            // 缺口底槽：暗色凹槽 + 两侧青色灯条，读成“空的、要补一块”
            const slot = new GeometryBuilder();
            slot.add({ geometry: box(gap.halfWidth * 2 - 0.02, 0.02, 0.78), position: v(gap.centerX, GRASS_TOP_Y + 0.015, DECK_Z) });
            attachMesh(parent, slot.build(), lib.flat([0.07, 0.16, 0.18, 1]), false);
        }
        this.buildCart(parent);
        if (this.level.gate) this.buildGate(parent);
        // 配重落点的锁座：一个黄铜托盘 + 四角铆钉，让“砝码会落到这里”看得见
        if (this.level.gate) {
            const cargo = this.cargoDefs().find((c) => c.partId === this.level.gate?.cargo);
            const pose = cargo?.poses[this.level.gate.openAt];
            if (pose) {
                const pad = new GeometryBuilder();
                pad.add({ geometry: box(0.86, 0.12, 0.86), position: v(pose.pos[0], GRASS_TOP_Y + 0.06, pose.pos[2]) });
                for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
                    pad.add({ geometry: sph(0.05), position: v(pose.pos[0] + sx * 0.36, GRASS_TOP_Y + 0.13, pose.pos[2] + sz * 0.36) });
                }
                attachMesh(parent, pad.build(), lib.brass(2), true);
            }
        }
    }

    private buildLane(fromX: number, toX: number, parent: Node): void {
        const lib = this.lib;
        const w = toX - fromX;
        const cx = (fromX + toX) / 2;
        const deck = new GeometryBuilder();
        deck.add({ geometry: box(w, DECK_T, 0.9), position: v(cx, DECK_CENTER_Y, DECK_Z) });
        attachMesh(parent, deck.build(), lib.enamel(ENAMEL.cream), true);
        const rail = new GeometryBuilder();
        for (const sz of [-1, 1]) {
            rail.add({ geometry: box(w, 0.09, 0.06), position: v(cx, DECK_CENTER_Y + 0.15, DECK_Z + sz * 0.42) });
            for (const sx of [-1, 1]) {
                rail.add({ geometry: sph(0.045), position: v(cx + sx * (w / 2 - 0.08), DECK_CENTER_Y + 0.19, DECK_Z + sz * 0.42) });
            }
        }
        attachMesh(parent, rail.build(), lib.brass(1), false);
    }

    private buildCart(parent: Node): void {
        const lib = this.lib;
        const cart = new Node('运输车');
        cart.layer = Layers.Enum.DEFAULT;
        cart.setParent(parent);
        cart.setPosition(this.level.route.lanes[0].fromX + 0.44, CART_Y, DECK_Z);
        this.cart = cart;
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
    }

    private buildGate(parent: Node): void {
        const gate = this.level.gate;
        if (!gate) return;
        const lib = this.lib;
        const posts = new GeometryBuilder();
        for (const sz of [-1, 1]) {
            posts.add({ geometry: box(0.12, 1.35, 0.12), position: v(gate.x, DECK_CENTER_Y + 0.67, DECK_Z + sz * 0.46) });
            posts.add({ geometry: sph(0.09), position: v(gate.x, DECK_CENTER_Y + 1.37, DECK_Z + sz * 0.46) });
        }
        attachMesh(parent, posts.build(), lib.brass(1), true);
        const bar = new Node('闸门横杆');
        bar.layer = Layers.Enum.DEFAULT;
        bar.setParent(parent);
        bar.setPosition(gate.x, gate.closedY, DECK_Z);
        const bb = new GeometryBuilder();
        bb.add({ geometry: box(0.12, 0.42, 0.98) });
        bb.add({ geometry: box(0.18, 0.08, 1.06), position: v(0, 0.25, 0) });
        attachMesh(bar, bb.build(), lib.enamel(ENAMEL.coral), false);
        this.gateBar = bar;
    }

    private buildRings(parent: Node): void {
        if (!this.camera) return;
        for (const def of this.level.rings) {
            const node = new Node(`磁极环-${def.id}`);
            node.layer = Layers.Enum.DEFAULT;
            node.setParent(parent);
            const ring = node.addComponent(MagnetRing);
            ring.build(def, this.lib, this.camera, (ringId, tier) => this.onTier(ringId, tier));
            this.rings.push(ring);
        }
    }

    private buildCargos(parent: Node): void {
        for (const ring of this.level.rings) {
            for (const cargo of ring.cargos) {
                const node = new Node(`构件-${cargo.partId}`);
                node.layer = Layers.Enum.DEFAULT;
                node.setParent(parent);
                if (cargo.shape === 'weight') this.buildWeight(node);
                else this.buildSlab(node, cargo.color);
                this.cargos.set(cargo.partId, node);
            }
        }
    }

    /** 桥板建模：竖直放置（宽 X、高 Y、厚 Z），档位里转到 90° 就是桥面。 */
    private buildSlab(node: Node, color?: 'cream' | 'teal' | 'coral'): void {
        const lib = this.lib;
        const colors = { cream: ENAMEL.cream, teal: ENAMEL.teal, coral: ENAMEL.coral };
        const w = 1.2; const h = 0.85; const t = DECK_T;
        const enamel = new GeometryBuilder();
        enamel.add({ geometry: box(w - 0.14, h - 0.14, t) });
        attachMesh(node, enamel.build(), lib.enamel(colors[color ?? 'cream']), true);
        const brass = new GeometryBuilder();
        brass.add({ geometry: box(w, 0.07, t + 0.04), position: v(0, h / 2 - 0.035, 0) });
        brass.add({ geometry: box(w, 0.07, t + 0.04), position: v(0, -h / 2 + 0.035, 0) });
        brass.add({ geometry: box(0.07, h - 0.14, t + 0.04), position: v(w / 2 - 0.035, 0, 0) });
        brass.add({ geometry: box(0.07, h - 0.14, t + 0.04), position: v(-w / 2 + 0.035, 0, 0) });
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
            brass.add({ geometry: sph(0.04), position: v(sx * (w / 2 - 0.1), sy * (h / 2 - 0.1), t / 2 + 0.02) });
        }
        attachMesh(node, brass.build(), lib.brass(1), true);
    }

    /** 配重砝码：黄铜圆柱 + 提环，落到锁座里把闸门压开。 */
    private buildWeight(node: Node): void {
        const lib = this.lib;
        const g = new GeometryBuilder();
        g.add({ geometry: cyl(0.26, 0.3, 0.5, 20) });
        g.add({ geometry: cyl(0.2, 0.2, 0.08, 20), position: v(0, 0.29, 0) });
        attachMesh(node, g.build(), lib.brass(2), true);
        const ring = new GeometryBuilder();
        ring.add({ geometry: torus(0.15, 0.04), position: v(0, 0.42, 0), rotation: v(90, 0, 0) });
        attachMesh(node, ring.build(), lib.brass(1), false);
    }

    // ---------- 状态 ----------

    private poseOf(partId: string, tier: number): FlowPose | null {
        for (const ring of this.level.rings) {
            for (const cargo of ring.cargos) {
                if (cargo.partId === partId) return cargo.poses[tier];
            }
        }
        return null;
    }

    private cargoDefs(): FlowCargoDef[] {
        const out: FlowCargoDef[] = [];
        for (const ring of this.level.rings) out.push(...ring.cargos);
        return out;
    }

    /** 把所有构件放到当前档位对应的位置（restore=true 时带飞行动画）。 */
    private restorePoses(animate: boolean): void {
        this.cargoDefs().forEach((cargo, i) => {
            const tier = this.states[this.index.ringOfPart[cargo.partId]] ?? 0;
            const pose = cargo.poses[tier];
            const node = this.cargos.get(cargo.partId);
            if (!node || !pose) return;
            const to = new Vec3(pose.pos[0], pose.pos[1], pose.pos[2]);
            const rot = new Vec3(pose.rot[0], pose.rot[1], pose.rot[2]);
            if (!animate) {
                node.setPosition(to);
                node.setRotationFromEuler(rot.x, rot.y, rot.z);
                return;
            }
            const from = node.position.clone();
            if (Vec3.distance(from, to) < 0.02) return;
            const mid = from.clone().lerp(to, 0.5);
            mid.y += 0.42;
            const midRot = new Vec3(
                (node.eulerAngles.x + rot.x) / 2,
                (node.eulerAngles.y + rot.y) / 2,
                (node.eulerAngles.z + rot.z) / 2,
            );
            Tween.stopAllByTarget(node);
            tween(node)
                .delay(i * 0.045)
                .to(0.3, { position: mid, eulerAngles: midRot }, { easing: 'quadOut' })
                .to(0.28, { position: to, eulerAngles: rot }, { easing: 'quadIn' })
                .call(() => { lightHaptic(); this.sfx?.play('snap', 0.45); })
                .start();
        });
    }

    private onTier(ringId: string, tier: number): void {
        if (this.cleared) return;
        this.states[ringId] = tier;
        this.sfx?.play('whoosh', 0.5);
        this.restorePoses(true);
        this.syncGate();
        // 等构件落位后再动车，让因果看得清
        this.scheduleOnce(() => this.syncTruck(false), 0.42);
        this.publish();
    }

    private syncGate(): void {
        const gate = this.level.gate;
        if (!gate || !this.gateBar) return;
        const open = gateOpen(this.level, this.states, this.index);
        const node = this.gateBar;
        Tween.stopAllByTarget(node);
        tween(node).to(0.5, { position: new Vec3(gate.x, open ? gate.openY : gate.closedY, DECK_Z) }, { easing: 'quadOut' }).start();
        if (open) { lightHaptic(); this.sfx?.play('clank', 0.8); }
    }

    private syncTruck(instant: boolean): void {
        const cart = this.cart;
        if (!cart || this.cleared) return;
        const target = truckTargetX(this.level, this.states, this.index);
        this.driveTo(target, instant);
    }

    private driveTo(x: number, instant: boolean): void {
        const cart = this.cart;
        if (!cart) return;
        const from = cart.position.x;
        const dist = Math.abs(x - from);
        if (dist < 0.02) {
            this.settleAngle(false);
            this.checkClear();
            return;
        }
        Tween.stopAllByTarget(cart);
        cart.angle = 0;
        if (instant) {
            cart.setPosition(x, CART_Y, DECK_Z);
            this.checkClear();
            return;
        }
        const seconds = Math.max(0.45, dist / 1.05);
        this.sfx?.play('roll', 0.45);
        for (const wheel of this.wheels) {
            Tween.stopAllByTarget(wheel);
            tween(wheel).by(seconds, { eulerAngles: new Vec3(-dist * 250, 0, 0) }).start();
        }
        const stopped = !this.gapOpenAhead(x);
        tween(cart)
            .to(seconds, { position: new Vec3(x, CART_Y, DECK_Z) }, { easing: 'sineInOut' })
            .call(() => {
                this.settleAngle(stopped);
                lightHaptic();
                this.checkClear();
            })
            .start();
    }

    /** 目标点是否停在断口边（用来做“车头微微下倾”）。 */
    private gapOpenAhead(targetX: number): boolean {
        return isCleared(this.level, this.states, this.index) && targetX > this.level.route.finishX - 0.5;
    }

    /** 停在断口前时车头下倾，表示“过不去”。 */
    private settleAngle(stopped: boolean): void {
        const cart = this.cart;
        if (!cart) return;
        Tween.stopAllByTarget(cart);
        tween(cart).to(0.25, { angle: stopped ? 0 : -5 }, { easing: 'sineOut' }).start();
    }

    private checkClear(): void {
        if (this.cleared) return;
        const cart = this.cart;
        if (!cart) return;
        if (!isCleared(this.level, this.states, this.index)) return;
        if (cart.position.x < this.level.route.finishX - 0.25) return;
        this.cleared = true;
        this.sfx?.play('chord', 0.9);
        this.onClear?.();
    }

    // ---------- 进度文案 ----------

    private publish(): void {
        if (!this.onProgress) return;
        const gaps = this.level.route.gaps;
        const filled = gaps.filter((g) => gapFilled(this.level, g.id, this.states, this.index)).length;
        const open = gateOpen(this.level, this.states, this.index);
        let progress: string;
        if (filled < gaps.length) progress = `桥面 ${filled}/${gaps.length}`;
        else if (!open) progress = '闸门未开';
        else progress = '通路已打通';
        let hint: string;
        if (isCleared(this.level, this.states, this.index)) hint = '';
        else if (filled === gaps.length && !open) hint = '桥通了，闸门还关着——拨另一个环';
        else hint = '拨动磁极环，把桥板送下来';
        this.onProgress(progress, hint);
    }

    // ---------- 触摸 ----------

    onEnable(): void {
        input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    }

    onDisable(): void {
        input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.off(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    }

    private onTouchStart(touch: EventTouch): void {
        if (this.cleared) return;
        const p = touch.getLocation();
        let best: { ring: MagnetRing; d: number } | null = null;
        for (const ring of this.rings) {
            const disc = ring.screenDisc();
            if (!disc) continue;
            const d = Math.hypot(p.x - disc.x, p.y - disc.y);
            if (d <= disc.r && (!best || d < best.d)) best = { ring, d };
        }
        this.activeRing = best?.ring ?? null;
        this.activeRing?.beginDrag(p.x);
    }

    private onTouchMove(touch: EventTouch): void {
        if (!this.activeRing) return;
        this.activeRing.dragTo(touch.getLocation().x);
    }

    private onTouchEnd(_touch: EventTouch): void {
        if (!this.activeRing) return;
        this.activeRing.endDrag();
        this.activeRing = null;
    }

    // ---------- 调试钩子 ----------

    debugState(): Record<string, unknown> {
        return {
            states: { ...this.states },
            cleared: this.cleared,
            truckX: this.cart?.position.x ?? null,
            targetX: truckTargetX(this.level, this.states, this.index),
            rings: this.rings.map((r) => ({ id: r.ringId, tier: r.tier })),
        };
    }

    debugTurn(ringId: string, tier: number): void {
        const ring = this.rings.find((r) => r.ringId === ringId);
        if (!ring) return;
        ring.setTier(tier, true);
    }

    /** 重开：拆掉本关所有节点并停止触摸监听。 */
    dispose(): void {
        this.enabled = false;
        this.rings = [];
        this.cargos.clear();
        this.cart = null;
        this.gateBar = null;
        if (this.root) { this.root.destroy(); this.root = null; }
    }
}
