// 磁极环：立在岛上的大转盘。玩家按住拖动旋转，松手吸附到 3 个档位之一。
// 环是这一关唯一可交互的东西；触点判定按屏幕像素，直径远大于手指，真机不会点不中。
import { _decorator, Camera, Component, Layers, Material, Node, primitives, screen, Vec3, tween, Tween } from 'cc';
import type { FlowRingDef } from '../../core/flow-types';
import type { MaterialLibrary } from '../visual/material-lib';
import { CYAN, ENAMEL } from '../visual/material-lib';
import { GeometryBuilder } from '../visual/geo-builder';
import { attachMesh, v } from '../visual/model-kit';

type IGeometry = primitives.IGeometry;
const { ccclass } = _decorator;

const box = (w: number, h: number, d: number): IGeometry => primitives.box({ width: w, height: h, length: d });
const cyl = (rt: number, rb: number, h: number, seg = 24): IGeometry => primitives.cylinder(rt, rb, h, { radialSegments: seg });
const sph = (r: number): IGeometry => primitives.sphere(r, { segments: 16 });
const torus = (r: number, t: number): IGeometry => primitives.torus(r, t, { radialSegments: 8, tubularSegments: 48 });

/** 环盘面半径（世界单位）。屏幕上约等于屏高的 9%，真机 120px 左右。 */
export const RING_RADIUS = 0.8;
/** 触摸半径比可见半径大一圈，手指按偏一点也能抓到手。 */
const TOUCH_RADIUS = 1.12;
/** 拖动 1 像素对应的角度。约 170px 拨过一档。 */
const DEG_PER_PX = 0.72;
/** 小于这个位移算“点一下”，点一下前进一档。 */
const TAP_SLOP = 14;

@ccclass('MagnetRing')
export class MagnetRing extends Component {
    ringId = '';
    tier = 0;
    private dial: Node | null = null;
    private markMats: Material[] = [];
    private coreMat: Material | null = null;
    private camera: Camera | null = null;
    private angle = 0;
    private dragging = false;
    private startX = 0;
    private startAngle = 0;
    private moved = 0;
    private onTier: ((ringId: string, tier: number) => void) | null = null;
    private lib: MaterialLibrary | null = null;

    /** 建模并初始到指定档位。 */
    build(def: FlowRingDef, lib: MaterialLibrary, camera: Camera, onTier: (ringId: string, tier: number) => void): void {
        this.ringId = def.id;
        this.camera = camera;
        this.onTier = onTier;
        this.lib = lib;
        this.node.setPosition(def.position[0], def.position[1], def.position[2]);
        // 盘面略微后仰，正对 30° 俯视的镜头
        this.node.setRotationFromEuler(-30, 0, 0);

        // 底座：粗短柱 + 底盘，把环稳稳撑在草地上
        const postH = Math.max(0.2, def.position[1] - RING_RADIUS * 0.55);
        const post = new GeometryBuilder();
        post.add({ geometry: cyl(0.15, 0.18, postH, 14), position: v(0, -def.position[1] + postH / 2, 0.12) });
        post.add({ geometry: cyl(0.34, 0.38, 0.1, 18), position: v(0, -def.position[1] + 0.05, 0.12) });
        attachMesh(this.node, post.build(), lib.brass(2), true);

        // 盘体
        const dialFace = new GeometryBuilder();
        dialFace.add({ geometry: cyl(RING_RADIUS - 0.07, RING_RADIUS - 0.07, 0.05, 36), rotation: v(90, 0, 0) });
        attachMesh(this.node, dialFace.build(), lib.enamel(ENAMEL.teal), true);
        // 六根黄铜辐条：盘面不再是素面，一眼读成“可以转的机械盘”
        const spokes = new GeometryBuilder();
        for (let i = 0; i < 6; i += 1) {
            spokes.add({ geometry: box(0.045, RING_RADIUS * 1.72, 0.02), position: v(0, 0, 0.035), rotation: v(0, 0, i * 60) });
        }
        attachMesh(this.node, spokes.build(), lib.brass(1), false);
        const rim = new GeometryBuilder();
        rim.add({ geometry: torus(RING_RADIUS, 0.075) });
        // 外圈上的三个凹槽，让“三档”在静止时也看得出来
        for (let i = 0; i < 3; i += 1) {
            const rad = (i * 120 * Math.PI) / 180;
            rim.add({ geometry: box(0.09, 0.16, 0.12), position: v(Math.sin(rad) * RING_RADIUS, Math.cos(rad) * RING_RADIUS, 0.02) });
        }
        // 外圈齿轮：12 个小齿，机械感
        for (let i = 0; i < 12; i += 1) {
            const rad = (i * 30 * Math.PI) / 180;
            rim.add({
                geometry: box(0.06, 0.1, 0.09),
                position: v(Math.sin(rad) * (RING_RADIUS + 0.07), Math.cos(rad) * (RING_RADIUS + 0.07), 0.0),
                rotation: v(0, 0, -i * 30),
            });
        }
        attachMesh(this.node, rim.build(), lib.brass(2), true);

        // 三个档位刻度（不随拨动转，当前档位亮起）
        this.markMats = [];
        for (let i = 0; i < 3; i += 1) {
            const rad = (i * 120 * Math.PI) / 180;
            const mat = lib.glow(CYAN, 0.12);
            this.markMats.push(mat);
            const g = new GeometryBuilder();
            g.add({ geometry: sph(0.058), position: v(Math.sin(rad) * 0.58, Math.cos(rad) * 0.58, 0.05) });
            attachMesh(this.node, g.build(), mat, false);
        }

        // 指针：跟着档位转的黄铜杆 + 珊瑚色箭头
        const dial = new Node('指针');
        dial.layer = Layers.Enum.DEFAULT;
        dial.setParent(this.node);
        this.dial = dial;
        const pointer = new GeometryBuilder();
        pointer.add({ geometry: box(0.06, 0.68, 0.06), position: v(0, 0.34, 0.07) });
        attachMesh(dial, pointer.build(), lib.enamel(ENAMEL.coral), false);
        const arrow = new GeometryBuilder();
        arrow.add({ geometry: box(0.2, 0.2, 0.05), position: v(0, 0.72, 0.07), rotation: v(0, 0, 45) });
        attachMesh(dial, arrow.build(), lib.enamel(ENAMEL.coral), false);
        // 中心磁核
        const core = new GeometryBuilder();
        core.add({ geometry: sph(0.14), position: v(0, 0, 0.09) });
        this.coreMat = lib.glow(CYAN, 0.7);
        attachMesh(this.node, core.build(), this.coreMat, false);

        this.setTier(def.initial, false);
        this.startBreathing();
    }

    /** 新手提示：一圈扩散的青色光环，重复三次后自己消失。 */
    showCoachPulse(): void {
        const lib = this.lib;
        if (!lib) return;
        const n = new Node('提示环');
        n.layer = Layers.Enum.DEFAULT;
        n.setParent(this.node);
        n.setPosition(0, 0, 0.06);
        const g = new GeometryBuilder();
        g.add({ geometry: torus(RING_RADIUS + 0.08, 0.035) });
        attachMesh(n, g.build(), lib.glow(CYAN, 1.4), false);
        n.setScale(1, 1, 1);
        tween(n)
            .repeat(3, tween(n)
                .to(0.55, { scale: new Vec3(1.2, 1.2, 1) }, { easing: 'sineOut' })
                .to(0.01, { scale: new Vec3(1, 1, 1) }))
            .call(() => n.destroy())
            .start();
    }

    /** 待机呼吸：环心与当前刻度缓慢明暗，告诉玩家“这个可以拨”。 */
    private startBreathing(): void {
        if (!this.coreMat) return;
        const pulse = { k: 0 };
        tween(pulse).repeatForever(
            tween(pulse).to(1.1, { k: 1 }, { easing: 'sineInOut' }).to(1.1, { k: 0 }, { easing: 'sineInOut' }),
        ).start();
        const tick = (): void => {
            const k = 0.55 + 0.35 * pulse.k;
            this.coreMat?.setProperty('emissiveScale', new Vec3(k, k, k));
            const mark = this.markMats[this.tier];
            if (mark) mark.setProperty('emissiveScale', new Vec3(1.1 + 0.35 * pulse.k, 1.1 + 0.35 * pulse.k, 1.1 + 0.35 * pulse.k));
        };
        this.schedule(tick, 0.05);
    }

    /** 环中心在屏幕上的位置与触摸半径（像素）。 */
    screenDisc(): { x: number; y: number; r: number } | null {
        if (!this.camera) return null;
        const center = this.node.worldPosition;
        const p = this.camera.worldToScreen(center);
        const distance = Vec3.distance(this.camera.node.worldPosition, center);
        const vFov = (this.camera.fov * Math.PI) / 180;
        const pxPerUnit = screen.windowSize.height / (2 * Math.tan(vFov / 2) * Math.max(0.001, distance));
        return { x: p.x, y: p.y, r: TOUCH_RADIUS * pxPerUnit };
    }

    hitTest(x: number, y: number): boolean {
        const d = this.screenDisc();
        return d ? Math.hypot(x - d.x, y - d.y) <= d.r : false;
    }

    beginDrag(x: number): void {
        this.dragging = true;
        this.startX = x;
        this.startAngle = this.angle;
        this.moved = 0;
    }

    dragTo(x: number): void {
        if (!this.dragging) return;
        const dx = x - this.startX;
        this.moved = Math.max(this.moved, Math.abs(dx));
        this.angle = this.startAngle + dx * DEG_PER_PX;
        this.applyAngle();
    }

    /** 松手：吸附到最近档位；位移很小则视为点一下，前进一档。 */
    endDrag(): void {
        if (!this.dragging) return;
        this.dragging = false;
        let next: number;
        if (this.moved < TAP_SLOP) {
            next = (this.tier + 1) % 3;
        } else {
            next = ((Math.round(this.angle / 120) % 3) + 3) % 3;
        }
        this.setTier(next, true);
    }

    private applyAngle(): void {
        this.dial?.setRotationFromEuler(0, 0, -this.angle);
    }

    setTier(tier: number, animate: boolean): void {
        const next = ((tier % 3) + 3) % 3;
        const changed = next !== this.tier;
        this.tier = next;
        // 吸附时角度取最近的等价角，避免指针绕远路
        const target = next * 120;
        this.angle = target;
        if (animate && this.dial) {
            const e = this.dial.eulerAngles;
            const from = e.z;
            const to = -target;
            // 选择最短旋转方向
            let delta = to - from;
            while (delta > 180) delta -= 360;
            while (delta < -180) delta += 360;
            Tween.stopAllByTarget(this.dial);
            tween(this.dial)
                .to(0.26, { eulerAngles: new Vec3(0, 0, from + delta) }, { easing: 'backOut' })
                .call(() => { this.dial?.setRotationFromEuler(0, 0, -target); })
                .start();
        } else {
            this.applyAngle();
        }
        this.refreshMarks();
        if (changed) this.onTier?.(this.ringId, next);
    }

    private refreshMarks(): void {
        this.markMats.forEach((mat, i) => {
            const on = i === this.tier;
            const k = on ? 1.25 : 0.1;
            mat.setProperty('emissiveScale', new Vec3(k, k, k));
        });
    }
}
