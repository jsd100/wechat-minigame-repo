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
    /** 拖动结束（无论是否移动）：调用方据此判定落点接口。 */
    onDragEnd(partId: string): void;
    /** 短按零件（未拖动）：排斥模式下用于 repel。 */
    onTapPart(partId: string): void;
    /** 拖动中实时旋转：dx 为本次触摸移动的横向像素位移。 */
    onRotateDelta(dx: number): void;
    /** 旋转手势结束：flick 为轻扫方向，0 表示慢放。 */
    onRotateEnd(flick: 1 | -1 | 0): void;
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
    depthScale: number;
}

const TAP_MAX_DISTANCE = 14;
const TAP_MAX_MS = 400;
const ROTATE_MIN_DX = 30;
const FLICK_MAX_MS = 350;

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
    private blocked: (x: number, y: number) => boolean = () => false;
    private callbacks: InputRouterCallbacks | null = null;
    private drag: DragState | null = null;

    configure(options: {
        camera: Camera;
        parts: () => HitTarget[];
        connections: () => HitTarget[];
        busy: () => boolean;
        setCameraLocked: (locked: boolean) => void;
        /** 触摸点是否落在 HUD 等界面元素上：是则本次触摸不进入游戏手势。 */
        blocked?: (x: number, y: number) => boolean;
        callbacks: InputRouterCallbacks;
    }): void {
        this.camera = options.camera;
        this.parts = options.parts;
        this.connections = options.connections;
        this.busy = options.busy;
        this.setCameraLocked = options.setCameraLocked;
        this.blocked = options.blocked ?? (() => false);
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
        // 连接标记优先于零件：标记球体小、是拆解的唯一入口，不能被抬起/贴近的零件挡住
        for (const kind of ['connection', 'part'] as const) {
            const targets = kind === 'part' ? this.parts() : this.connections();
            for (const target of targets) {
                const d = raySphere(origin, dir, target.center, target.radius);
                if (d >= 0 && (!best || d < best.d)) best = { target, kind, d };
            }
            if (best) break;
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

    private depthScaleAt(x: number, y: number, planeY: number): number {
        const origin = this.planePoint(x, y, planeY);
        const right = this.planePoint(x + 1, y, planeY);
        const down = this.planePoint(x, y + 1, planeY);
        if (!origin || !right || !down) return 1;
        const rx = Math.hypot(right.x - origin.x, right.z - origin.z);
        const ry = Math.hypot(down.x - origin.x, down.z - origin.z);
        return Math.min(1, Math.max(0.25, ry > 1e-6 ? rx / ry : 1));
    }

    private onTouchStart(touch: EventTouch): void {
        if (this.busy() || !this.callbacks) return;
        if (this.drag) this.setCameraLocked(false); // 多指接管时先释放上一手势的相机锁
        const location = touch.getLocation();
        if (this.blocked(location.x, location.y)) return; // 落在 HUD 上：交给界面处理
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
            // 深度方向压缩比：屏幕横向 1px 与纵向 1px 在拖动平面上对应的世界位移之比
            depthScale: intent === 'drag-part' && target ? this.depthScaleAt(location.x, location.y, target.center.y) : 1,
            lastPoint: null,
        };
    }

    private onTouchMove(touch: EventTouch): void {
        if (!this.drag || !this.callbacks) return;
        const location = touch.getLocation();
        if (this.drag.intent === 'rotate') {
            const dx = location.x - (this.drag.lastPoint ? this.drag.lastPoint.x : this.drag.startX);
            this.drag.totalDx += dx;
            this.drag.lastPoint = new Vec3(location.x, location.y, 0);
            this.callbacks.onRotateDelta(dx);
            return;
        }
        if (this.drag.intent === 'drag-part' && this.drag.id) {
            const point = this.planePoint(location.x, location.y, this.drag.planeY);
            if (!point) return;
            if (this.drag.lastPoint) {
                const delta = point.clone().subtract(this.drag.lastPoint);
                // 低俯仰角下地面在屏幕上被压扁，沿视线方向的位移会被放大数倍（竖向几像素就滑出很远）。
                // 把沿相机水平视线的分量按 depthScale 压缩，使横竖两个方向的手感一致。
                const f = this.camera.node.forward; const fxz = new Vec3(f.x, 0, f.z).normalize();
                const depth = Vec3.dot(delta, fxz) * (this.drag.depthScale ?? 1);
                const perp = delta.subtract(fxz.clone().multiplyScalar(Vec3.dot(delta, fxz)));
                const scaled = perp.add(fxz.multiplyScalar(depth));
                if (scaled.lengthSqr() > 1e-7) this.callbacks.onDragPart(this.drag.id, scaled);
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
        // 快速滑动时最后一个移动事件可能早于松手点：先把零件补齐到松手位置，落点判定才准确
        if (drag.intent === 'drag-part' && drag.id && drag.lastPoint) {
            const point = this.planePoint(location.x, location.y, drag.planeY);
            if (point) {
                const delta = point.clone().subtract(drag.lastPoint);
                const f = this.camera.node.forward; const fxz = new Vec3(f.x, 0, f.z).normalize();
                const depth = Vec3.dot(delta, fxz) * (drag.depthScale ?? 1);
                const perp = delta.subtract(fxz.clone().multiplyScalar(Vec3.dot(delta, fxz)));
                const scaled = perp.add(fxz.multiplyScalar(depth));
                if (scaled.lengthSqr() > 1e-7) this.callbacks.onDragPart(drag.id, scaled);
            }
        }
        const moved = Math.hypot(location.x - drag.startX, location.y - drag.startY);
        const quick = Date.now() - drag.startTime <= TAP_MAX_MS;
        if (drag.intent === 'tap-connection' && drag.id) {
            if (moved <= TAP_MAX_DISTANCE && quick) this.callbacks.onTapConnection(drag.id);
            return;
        }
        if (drag.intent === 'drag-part' && drag.id) {
            // 未拖动的短按视为点选零件（排斥模式取件）；否则按落点处理
            if (moved <= TAP_MAX_DISTANCE && quick) this.callbacks.onTapPart(drag.id);
            else this.callbacks.onDragEnd(drag.id);
            return;
        }
        if (drag.intent === 'rotate') {
            const total = drag.totalDx + (location.x - (drag.lastPoint ? drag.lastPoint.x : drag.startX));
            const quick = Date.now() - drag.startTime <= FLICK_MAX_MS;
            this.callbacks.onRotateEnd(quick && Math.abs(total) >= ROTATE_MIN_DX ? (total > 0 ? 1 : -1) : 0);
        }
    }
}
