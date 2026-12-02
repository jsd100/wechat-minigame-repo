// 受控相机：固定俯仰 35°，水平 8 档（45° 步进）Tween 吸附；拖动零件期间 lock() 忽略旋转。
// 距离按场景包围盒与相机实际视场角自适应：竖屏水平视场最窄，取任意 45° 旋转下的最大半宽计算。
import { _decorator, Camera, Component, Node, screen, tween, Tween, Vec3 } from 'cc';

const { ccclass } = _decorator;

const PITCH_DEG = 35;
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
    focus(center: Vec3, halfW: number, halfD: number): void {
        // 注视点向近侧偏移：透视下近处物体在屏幕上更低更大，按几何中心取景会让整体偏下
        this.target.set(center.x, center.y, center.z + halfD * 0.28);
        this.halfW = halfW;
        this.halfD = halfD;
        this.refit();
    }

    /** 按当前 yaw 下包围盒投影到屏幕水平轴的半宽重算距离。 */
    private refit(): void {
        const windowSize = screen.windowSize;
        const aspect = windowSize.height > 0 ? windowSize.width / windowSize.height : 0.5;
        const vFov = (this.camera?.fov ?? FOV_DEG) * DEG2RAD;
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
        // 旋转 yaw 后，包围盒在相机右方向上的投影半宽
        const c = Math.abs(Math.cos(this.yaw * DEG2RAD));
        const s = Math.abs(Math.sin(this.yaw * DEG2RAD));
        const projectedHalfW = this.halfW * c + this.halfD * s;
        const dHorizontal = (projectedHalfW + 0.35) / Math.tan(hFov / 2);
        // 俯视下地面纵深在屏幕上按 sin(pitch) 压缩
        const dVertical = (this.halfD * Math.sin(PITCH_DEG * DEG2RAD) + 0.9) / Math.tan(vFov / 2);
        this.distance = Math.max(dHorizontal, dVertical);
        console.log(`[magnetic] camera refit yaw=${this.yaw} halfW=${this.halfW.toFixed(2)} halfD=${this.halfD.toFixed(2)} distance=${this.distance.toFixed(2)} aspect=${aspect.toFixed(3)}`);
    }

    lock(): void { this.locked = true; }
    unlock(): void { this.locked = false; }
    get isLocked(): boolean { return this.locked; }

    /** 吸附旋转一档。 */
    snapRotate(direction: 1 | -1): void {
        if (this.locked) return;
        this.tweenTo((Math.round(this.yaw / STEP_DEG) + direction) * STEP_DEG);
    }

    get currentYaw(): number { return this.yaw; }

    private tweenTo(targetYaw: number): void {
        if (this.snapProxy) Tween.stopAllByTarget(this.snapProxy);
        const proxy = { yaw: this.yaw };
        this.snapProxy = proxy;
        tween(proxy)
            .to(SNAP_SECONDS, { yaw: targetYaw }, {
                easing: 'quadOut',
                onUpdate: () => { this.yaw = proxy.yaw; this.refit(); this.apply(); },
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
