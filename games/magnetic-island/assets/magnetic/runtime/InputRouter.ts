// 输入分层：单指手势按 零件 > 连接点 > 旋转 分流（core/input-policy 判定意图）。
// 命中测试用自包含的射线-球体数学，不依赖物理模块。
import { _decorator, Camera, Component, EventTouch, input, Input, Vec3 } from 'cc';
import { resolveGesture } from '../core/input-policy';

const { ccclass } = _decorator;

export interface HitTarget {
    id: string;
    center: Vec3;
    radius: number;
}

export interface InputRouterCallbacks {
    onTapConnection(connectionId: string): void;
    onDragPart(partId: string, worldDelta: Vec3): void;
    onRotate(direction: 1 | -1): void;
}

interface DragState {
    intent: 'drag-part' | 'tap-connection' | 'rotate';
    id?: string;
    startX: number;
    startY: number;
    startTime: number;
    totalDx: number;
    planeY: number;
    lastPoint: Vec3 | null;
}

const TAP_MAX_DISTANCE = 14;
const TAP_MAX_MS = 400;
const ROTATE_MIN_DX = 30;

/** 射线-球体求交：返回最近交点距离，未命中返回 -1。dir 需归一化。 */
export function raySphere(origin: Vec3, dir: Vec3, center: Vec3, radius: number): number {
    const ox = origin.x - center.x;
    const oy = origin.y - center.y;
    const oz = origin.z - center.z;
    const b = ox * dir.x + oy * dir.y + oz * dir.z;
    const c = ox * ox + oy * oy + oz * oz - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return -1;
    const near = -b - Math.sqrt(disc);
    if (near >= 0) return near;
    return -b + Math.sqrt(disc) >= 0 ? 0 : -1;
}

@ccclass('InputRouter')
export class InputRouter extends Component {
    private camera: Camera | null = null;
    private parts: () => HitTarget[] = () => [];
    private connections: () => HitTarget[] = () => [];
    private busy: () => boolean = () => false;
    private setCameraLocked: (locked: boolean) => void = () => {};
    private callbacks: InputRouterCallbacks | null = null;
    private drag: DragState | null = null;

    configure(options: {
        camera: Camera;
        parts: () => HitTarget[];
        connections: () => HitTarget[];
        busy: () => boolean;
        setCameraLocked: (locked: boolean) => void;
        callbacks: InputRouterCallbacks;
    }): void {
        this.camera = options.camera;
        this.parts = options.parts;
        this.connections = options.connections;
        this.busy = options.busy;
        this.setCameraLocked = options.setCameraLocked;
        this.callbacks = options.callbacks;
    }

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

    private pick(x: number, y: number): { target: HitTarget | null; kind: 'part' | 'connection' | 'none' } {
        if (!this.camera) return { target: null, kind: 'none' };
        const ray = this.camera.screenPointToRay(x, y);
        const origin = ray.o;
        const dir = ray.d.clone().normalize();
        let best: { target: HitTarget; kind: 'part' | 'connection'; d: number } | null = null;
        for (const kind of ['part', 'connection'] as const) {
            const targets = kind === 'part' ? this.parts() : this.connections();
            for (const target of targets) {
                const d = raySphere(origin, dir, target.center, target.radius);
                if (d >= 0 && (!best || d < best.d)) best = { target, kind, d };
            }
            if (best) break; // 零件优先级高于连接点
        }
        return best ? { target: best.target, kind: best.kind } : { target: null, kind: 'none' };
    }

    private planePoint(x: number, y: number, planeY: number): Vec3 | null {
        if (!this.camera) return null;
        const ray = this.camera.screenPointToRay(x, y);
        if (Math.abs(ray.d.y) < 1e-5) return null;
        const t = (planeY - ray.o.y) / ray.d.y;
        if (t <= 0) return null;
        return new Vec3(ray.o.x + ray.d.x * t, planeY, ray.o.z + ray.d.z * t);
    }

    private onTouchStart(touch: EventTouch): void {
        if (this.busy() || !this.callbacks) return;
        if (this.drag) this.setCameraLocked(false); // 多指接管时先释放上一手势的相机锁
        const location = touch.getLocation();
        const { target, kind } = this.pick(location.x, location.y);
        const intent = resolveGesture(kind === 'none' ? 'none' : kind);
        if (intent === 'drag-part') this.setCameraLocked(true);
        this.drag = {
            intent,
            id: target?.id,
            startX: location.x,
            startY: location.y,
            startTime: Date.now(),
            totalDx: 0,
            planeY: target && intent === 'drag-part' ? target.center.y : 0,
            lastPoint: null,
        };
    }

    private onTouchMove(touch: EventTouch): void {
        if (!this.drag || !this.callbacks) return;
        const location = touch.getLocation();
        if (this.drag.intent === 'rotate') {
            this.drag.totalDx += location.x - (this.drag.lastPoint ? this.drag.lastPoint.x : this.drag.startX);
            this.drag.lastPoint = new Vec3(location.x, location.y, 0);
            return;
        }
        if (this.drag.intent === 'drag-part' && this.drag.id) {
            const point = this.planePoint(location.x, location.y, this.drag.planeY);
            if (!point) return;
            if (this.drag.lastPoint) {
                const delta = point.clone().subtract(this.drag.lastPoint);
                this.callbacks.onDragPart(this.drag.id, delta);
            }
            this.drag.lastPoint = point;
        }
    }

    private onTouchEnd(touch: EventTouch): void {
        if (!this.drag || !this.callbacks) { this.drag = null; return; }
        this.setCameraLocked(false);
        const location = touch.getLocation();
        const drag = this.drag;
        this.drag = null;
        if (drag.intent === 'tap-connection' && drag.id) {
            const moved = Math.hypot(location.x - drag.startX, location.y - drag.startY);
            if (moved <= TAP_MAX_DISTANCE && Date.now() - drag.startTime <= TAP_MAX_MS) {
                this.callbacks.onTapConnection(drag.id);
            }
            return;
        }
        if (drag.intent === 'rotate') {
            const total = drag.totalDx + (location.x - (drag.lastPoint ? drag.lastPoint.x : drag.startX));
            if (Math.abs(total) >= ROTATE_MIN_DX) this.callbacks.onRotate(total > 0 ? 1 : -1);
        }
    }
}
