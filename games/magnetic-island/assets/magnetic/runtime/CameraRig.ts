// 受控相机：固定俯仰 20°，拖动中实时跟手旋转（像素→角度），松手吸附到 45° 档位；拖动零件期间 lock() 忽略旋转。
// 距离按场景包围盒与相机实际视场角自适应：竖屏水平视场最窄，取任意旋转下的最大投影半宽，保证转动时距离恒定不“呼吸”。
import { _decorator, Camera, Component, Node, screen, tween, Tween, Vec3 } from 'cc';

const { ccclass } = _decorator;

const PITCH_DEG = 24;
/** 整屏横向滑动对应的旋转角度。 */
const FULL_SWIPE_DEG = 150;
/** 快速轻扫时把吸附方向往滑动方向推一下，避免回弹。 */
const FLICK_NUDGE_DEG = 18;
const STEP_DEG = 45;
const SNAP_SECONDS = 0.3;
const DEG2RAD = Math.PI / 180;
/** 竖屏水平视场极窄，略放宽 FOV 换取更大的主体占比（仍保持受控透视）。 */
const FOV_DEG = 55;

@ccclass('CameraRig')
export class CameraRig extends Component {
    private cameraNode: Node | null = null;
    private camera: Camera | null = null;
    private readonly target = new Vec3();
    private halfW = 1;
    private halfD = 1;
    private halfH = 1;
    private distance = 12;
    private yaw = 0;
    private locked = false;
    private snapProxy: { yaw: number } | null = null;

    bind(cameraNode: Node, camera: Camera | null): void {
        this.cameraNode = cameraNode;
        this.camera = camera;
        if (camera) camera.fov = FOV_DEG;
        this.apply();
    }

    /**
     * 按场景包围盒定相机距离。
     * @param halfW 布局半宽（X 方向）
     * @param halfD 布局半深（Z 方向，相对 center）
     */
    focus(center: Vec3, halfW: number, halfD: number, halfH?: number): void {
        this.target.set(center.x, center.y, center.z);
        this.halfW = halfW;
        this.halfD = halfD;
        this.halfH = halfH ?? 1;
        this.refit();
        this.apply();
    }

    /** 按包围盒在任意旋转下的最大投影半宽重算距离（与 yaw 无关，转动时距离稳定）。 */
    private refit(): void {
        const windowSize = screen.windowSize;
        const aspect = windowSize.height > 0 ? windowSize.width / windowSize.height : 0.5;
        const vFov = (this.camera?.fov ?? FOV_DEG) * DEG2RAD;
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
        // 旋转 yaw 后，包围盒在相机右方向上的投影半宽
        const projectedHalfW = this.halfW * Math.SQRT1_2 + this.halfD * Math.SQRT1_2;
        const dHorizontal = (projectedHalfW + 0.35) / Math.tan(hFov / 2);
        // 俯视下地面纵深在屏幕上按 sin(pitch) 压缩
        const dVertical = Math.max(this.halfH, this.halfD * Math.sin(PITCH_DEG * DEG2RAD) + 0.9) / Math.tan(vFov / 2);
        this.distance = Math.max(dHorizontal, dVertical);
    }

    lock(): void { this.locked = true; }
    unlock(): void { this.locked = false; }
    get isLocked(): boolean { return this.locked; }

    /** 吸附旋转一档（无拖动时的程序化入口）。 */
    snapRotate(direction: 1 | -1): void {
        if (this.locked) return;
        this.tweenTo((Math.round(this.yaw / STEP_DEG) + direction) * STEP_DEG);
    }

    /** 拖动中实时跟手：按横向像素位移旋转，取消进行中的吸附动画。 */
    rotateBy(dxPx: number): void {
        if (this.locked) return;
        if (this.snapProxy) { Tween.stopAllByTarget(this.snapProxy); this.snapProxy = null; }
        const width = screen.windowSize.width || 750;
        this.yaw += dxPx * (FULL_SWIPE_DEG / width);
        this.apply();
    }

    /** 松手吸附到最近档位；flick 为轻扫方向（0 表示慢放），会朝该方向取整避免回弹。 */
    endRotate(flick: 1 | -1 | 0): void {
        const base = this.yaw + flick * FLICK_NUDGE_DEG;
        this.tweenTo(Math.round(base / STEP_DEG) * STEP_DEG);
    }

    get currentYaw(): number { return this.yaw; }

    private tweenTo(targetYaw: number): void {
        if (this.snapProxy) Tween.stopAllByTarget(this.snapProxy);
        const proxy = { yaw: this.yaw };
        this.snapProxy = proxy;
        tween(proxy)
            .to(SNAP_SECONDS, { yaw: targetYaw }, {
                easing: 'quadOut',
                onUpdate: () => { this.yaw = proxy.yaw; this.apply(); },
            })
            .call(() => { this.snapProxy = null; })
            .start();
    }

    private apply(): void {
        if (!this.cameraNode) return;
        const yawRad = this.yaw * DEG2RAD;
        const pitchRad = PITCH_DEG * DEG2RAD;
        const horizontal = this.distance * Math.cos(pitchRad);
        this.cameraNode.setPosition(
            this.target.x + horizontal * Math.sin(yawRad),
            this.target.y + this.distance * Math.sin(pitchRad),
            this.target.z + horizontal * Math.cos(yawRad),
        );
        this.cameraNode.lookAt(this.target);
    }
}
