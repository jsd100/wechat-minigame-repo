// 启动演出：按下启动后压暗环境，按 SegmentResult 顺序逐段处理——ok 段磁力青点亮并保持，
// fail 段红色脉冲一次。全部通过进入结算；否则恢复光照回到编辑状态（已拆结构保留）。
import { _decorator, Color, Component, DirectionalLight, Material, tween, Vec3 } from 'cc';
import type { SegmentResult } from '../core/structure';
import type { PartView } from './PartView';
import { PALETTE } from './palette';

const { ccclass } = _decorator;

const DIM_SECONDS = 0.5;
const SEGMENT_SECONDS = 0.7;

@ccclass('ActivationSequence')
export class ActivationSequence extends Component {
    private light: DirectionalLight | null = null;
    private baseIlluminance = 65000;
    private views: ReadonlyMap<string, PartView> = new Map();
    private padMaterials = new Map<string, Material>();
    private playing = false;

    configure(light: DirectionalLight | null, views: ReadonlyMap<string, PartView>, padMaterials: Map<string, Material>): void {
        this.light = light;
        if (light) this.baseIlluminance = light.illuminance;
        this.views = views;
        this.padMaterials = padMaterials;
    }

    get isPlaying(): boolean { return this.playing; }

    /**
     * @param results 结构判定（顺序即演出顺序）
     * @param goalParts 每个目标对应的已装入零件 id
     * @param goalSockets 每个目标对应的接口 id
     * @param passed 是否整体通过
     */
    play(
        results: SegmentResult[],
        goalParts: Map<string, string[]>,
        goalSockets: Map<string, string[]>,
        passed: boolean,
        onDone: (passed: boolean) => void,
    ): void {
        if (this.playing) return;
        this.playing = true;
        this.dim(true);
        const proxy = { step: 0 };
        tween(proxy)
            .delay(DIM_SECONDS)
            .call(() => this.segment(results[0], goalParts, goalSockets))
            .start();
        for (let i = 1; i < results.length; i += 1) {
            const index = i;
            tween(proxy).delay(DIM_SECONDS + SEGMENT_SECONDS * i).call(() => this.segment(results[index], goalParts, goalSockets)).start();
        }
        const total = DIM_SECONDS + SEGMENT_SECONDS * Math.max(results.length, 1) + 0.4;
        tween(proxy)
            .delay(total)
            .call(() => {
                this.playing = false;
                if (!passed) this.dim(false);
                onDone(passed);
            })
            .start();
    }

    private segment(result: SegmentResult, goalParts: Map<string, string[]>, goalSockets: Map<string, string[]>): void {
        const pads = goalSockets.get(result.goalId) ?? [];
        if (result.ok) {
            for (const id of goalParts.get(result.goalId) ?? []) this.views.get(id)?.playLit();
            for (const id of pads) this.setPadGlow(id, PALETTE.magnet.color, 2.2);
        } else {
            for (const id of goalParts.get(result.goalId) ?? []) this.views.get(id)?.playFail();
            const proxy = { value: 0.3 };
            tween(proxy)
                .to(0.25, { value: 2.4 }, { onUpdate: () => { for (const id of pads) this.setPadGlow(id, PALETTE.coral.color, proxy.value); } })
                .to(0.4, { value: 0.3 }, { onUpdate: () => { for (const id of pads) this.setPadGlow(id, PALETTE.magnet.color, proxy.value); } })
                .start();
        }
    }

    private setPadGlow(socketId: string, color: string, intensity: number): void {
        const mat = this.padMaterials.get(socketId);
        if (!mat) return;
        mat.setProperty('emissive', Color.fromHEX(new Color(), color));
        mat.setProperty('emissiveScale', new Vec3(intensity, intensity, intensity));
    }

    /** 压暗/恢复：主平行光照度（3.8 的 DirectionalLight 用 illuminance）。 */
    private dim(on: boolean): void {
        if (!this.light) return;
        const proxy = { v: on ? 1 : 0.3 };
        tween(proxy)
            .to(DIM_SECONDS, { v: on ? 0.3 : 1 }, {
                onUpdate: () => { if (this.light) this.light.illuminance = this.baseIlluminance * proxy.v; },
            })
            .start();
    }

    /** 结算后恢复光照（进入下一关或继续编辑时由 LevelController 调用）。 */
    restore(): void {
        if (this.light) this.light.illuminance = this.baseIlluminance;
        for (const mat of this.padMaterials.values()) {
            mat.setProperty('emissive', Color.fromHEX(new Color(), PALETTE.magnet.color));
            mat.setProperty('emissiveScale', new Vec3(0.35, 0.35, 0.35));
        }
    }
}
