// 受控相机：固定俯仰 24°，拖动中实时跟手旋转（像素→角度），松手吸附到 45° 档位；拖动零件期间 lock() 忽略旋转。
// 距离按场景包围盒在“当前视角”下的投影宽度自适应：正对时画面更大更清楚，转到斜角时平滑拉远一点保证岛不出框。
// 距离变化带阻尼，旋转过程中只做缓慢的推拉，不突兀。
import { _decorator, Camera, Component, Node, screen, tween, Tween, Vec3 } from 'cc';
import { CAMERA_CONFIG } from '../core/camera-config';

const { ccclass } = _decorator;

/** 整屏横向滑动对应的旋转角度。 */
const FULL_SWIPE_DEG = 150;
/** 快速轻扫时把吸附方向往滑动方向推一下，避免回弹。 */
const FLICK_NUDGE_DEG = 18;
const STEP_DEG = 45;
const SNAP_SECONDS = 0.3;
const DEG2RAD = Math.PI / 180;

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
    private pitchDeg: number = CAMERA_CONFIG.pitchDeg;
    private locked = false;
    private shakeAmp = 0;
    private shakeT = 0;
    private readonly SHAKE_LIFE = 0.25;
    private framingScale: number = CAMERA_CONFIG.framingScale;
    private snapProxy: { yaw: number } | null = null;

    bind(cameraNode: Node, camera: Camera | null): void {
        this.cameraNode = cameraNode;
        this.camera = camera;
        if (camera) camera.fov = CAMERA_CONFIG.fovDeg;
        this.apply();
    }

    /**
     * 按场景包围盒定相机距离。
     * @param halfW 布局半宽（X 方向）
     * @param halfD 布局半深（Z 方向，相对 center）
     */
    focus(center: Vec3, halfW: number, halfD: number, halfH?: number, framingScale: number = CAMERA_CONFIG.framingScale): void {
        this.framingScale = framingScale;
        // 视点略低于岛面：岛心落在屏幕 49% 左右，上方留给天空和提示、下方只留一窄条云
        this.target.set(center.x, center.y - 0.3, center.z);
        this.halfW = halfW;
        this.halfD = halfD;
        this.halfH = halfH ?? 1;
        this.distance = this.fitDistance(this.yaw);
        this.apply();
    }

    /** 当前视角下让包围盒刚好不出框所需的相机距离。 */
    private fitDistance(_yawDeg: number): number {
        const windowSize = screen.windowSize;
        const aspect = windowSize.height > 0 ? windowSize.width / windowSize.height : 0.5;
        const vFov = (this.camera?.fov ?? CAMERA_CONFIG.fovDeg) * DEG2RAD;
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
        // 取两个水平半轴里大的那个作为固定需求：旋转视角时距离完全不变，
        // 岛在屏幕上始终是同一圈大小。斜角时岛缘会被裁掉一点，换来可玩面积恒定
        const projectedHalfW = Math.max(this.halfW, this.halfD);
        // 允许横向溢出 12%：竖屏太窄，按“刚好不出框”算岛永远只占中间一条，
        // 略微裁掉岛缘换来岛面在屏幕上大一圈，可玩区域反而更好点
        const dHorizontal = (projectedHalfW * 1.05 + 0.10) / Math.tan(hFov / 2);
        // 竖向需求：纵深按 sin(pitch) 压缩、高度按 cos(pitch) 投影，不能用 halfH 直接除，
        // 否则竖塔会把相机推得过远
        const dVertical = (this.halfD * Math.sin(this.pitchDeg * DEG2RAD) + this.halfH * Math.cos(this.pitchDeg * DEG2RAD) + 0.5) / Math.tan(vFov / 2);
        return Math.max(dHorizontal, dVertical) * this.framingScale;
    }

    /** 距离向当前视角的合适值缓慢靠拢（每帧调用）。 */
    update(dt: number): void {
        const target = this.fitDistance(this.yaw);
        if (Math.abs(target - this.distance) > 0.01) {
            this.distance += (target - this.distance) * Math.min(1, dt * 6);
            this.apply();
        }
        if (this.shakeT > 0) {
            this.shakeT -= dt;
            const k = Math.max(0, this.shakeT / this.SHAKE_LIFE);
            const a = this.shakeAmp * k * k;
            this.apply((Math.random() * 2 - 1) * a, (Math.random() * 2 - 1) * a);
            if (this.shakeT <= 0) { this.shakeAmp = 0; this.apply(); }
        }
    }

    /** 震屏：幅度为世界单位，0.25 秒内二次衰减。 */
    shake(amp: number): void {
        this.shakeAmp = Math.max(this.shakeAmp, amp);
        this.shakeT = this.SHAKE_LIFE;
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
    get currentPitch(): number { return this.pitchDeg; }

    /** 风格实验室/验收用：直接落到指定 yaw/pitch，不经过吸附动画。 */
    setView(yawDeg: number, pitchDeg: number = CAMERA_CONFIG.pitchDeg): void {
        if (this.snapProxy) { Tween.stopAllByTarget(this.snapProxy); this.snapProxy = null; }
        this.yaw = yawDeg;
        this.pitchDeg = pitchDeg;
        this.distance = this.fitDistance(this.yaw);
        this.apply();
    }

    /** 首页背景缓慢自转：按角速度推 yaw，不走吸附。 */
    spin(dt: number, degPerSec: number): void {
        if (this.locked || this.snapProxy) return;
        this.yaw += degPerSec * dt;
        this.apply();
    }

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

    private apply(ox = 0, oy = 0): void {
        if (!this.cameraNode) return;
        const yawRad = this.yaw * DEG2RAD;
        const pitchRad = this.pitchDeg * DEG2RAD;
        const horizontal = this.distance * Math.cos(pitchRad);
        this.cameraNode.setPosition(
            this.target.x + horizontal * Math.sin(yawRad) + ox,
            this.target.y + this.distance * Math.sin(pitchRad) + oy,
            this.target.z + horizontal * Math.cos(yawRad),
        );
        this.cameraNode.lookAt(this.target);
    }
}
