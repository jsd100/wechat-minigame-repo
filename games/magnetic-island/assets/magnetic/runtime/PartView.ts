// 零件视图：状态视觉与拆解/装入动画。建模由 GameBootstrap 完成并注入，本组件只管表现。
import { _decorator, Color, Component, Material, MeshRenderer, tween, Tween, Vec3 } from 'cc';
import type { PartStatus } from '../core/level-types';
import { PALETTE } from './palette';

const { ccclass } = _decorator;

type Glow = 'none' | 'attractable' | 'carried' | 'repelled' | 'lit' | 'fail';

@ccclass('PartView')
export class PartView extends Component {
    partId = '';
    /** 输入命中测试用的包围球半径。 */
    hitRadius = 0.7;
    private baseMaterial: Material | null = null;
    private glowTween: { value: number } | null = null;

    bind(partId: string, body: MeshRenderer, baseMaterial: Material, hitRadius: number): void {
        this.partId = partId;
        this.baseMaterial = baseMaterial;
        this.hitRadius = hitRadius;
        if (body.sharedMaterials.length === 0) body.setMaterial(baseMaterial, 0);
    }

    private applyGlow(glow: Glow): void {
        const mat = this.baseMaterial;
        if (!mat) return;
        this.stopGlowTween();
        switch (glow) {
            case 'carried':
                mat.setProperty('emissive', Color.fromHEX(new Color(), PALETTE.magnet.color));
                mat.setProperty('emissiveScale', new Vec3(0.9, 0.9, 0.9));
                break;
            case 'attractable':
                mat.setProperty('emissive', Color.fromHEX(new Color(), PALETTE.magnet.color));
                mat.setProperty('emissiveScale', new Vec3(0.35, 0.35, 0.35));
                break;
            case 'repelled':
                mat.setProperty('emissive', Color.fromHEX(new Color(), '#5a5a6e'));
                mat.setProperty('emissiveScale', new Vec3(0.3, 0.3, 0.3));
                break;
            case 'lit':
                mat.setProperty('emissive', Color.fromHEX(new Color(), PALETTE.magnet.color));
                mat.setProperty('emissiveScale', new Vec3(1.6, 1.6, 1.6));
                break;
            default:
                mat.setProperty('emissive', Color.fromHEX(new Color(), '#000000'));
                mat.setProperty('emissiveScale', new Vec3(1, 1, 1));
        }
    }

    private stopGlowTween(): void {
        if (this.glowTween) Tween.stopAllByTarget(this.glowTween);
        this.glowTween = null;
    }

    /** core 状态同步：attached/detached 清辉光，carried 亮青。 */
    setStatus(status: PartStatus): void {
        this.applyGlow(status === 'carried' ? 'carried' : 'none');
    }

    /** 可被磁吸的零件：微亮提示（detached 且未排斥）。 */
    setAttractable(attractable: boolean): void {
        if (attractable) this.applyGlow('attractable');
        else if (this.glowTween === null) this.applyGlow('none');
    }

    setRepelled(repelled: boolean): void {
        this.applyGlow(repelled ? 'repelled' : 'none');
    }

    /** 启动演出：该段导通时点亮脉冲一次，随后保持点亮。 */
    playLit(): void {
        this.stopGlowTween();
        const proxy = { value: 0.4 };
        this.glowTween = proxy;
        tween(proxy)
            .to(0.5, { value: 1.6 }, {
                onUpdate: () => {
                    this.baseMaterial?.setProperty('emissive', Color.fromHEX(new Color(), PALETTE.magnet.color));
                    this.baseMaterial?.setProperty('emissiveScale', new Vec3(proxy.value, proxy.value, proxy.value));
                },
            })
            .start();
    }

    /** 启动演出：该段失败时红色脉冲一次，然后恢复原样。 */
    playFail(): void {
        this.stopGlowTween();
        const proxy = { value: 0.2 };
        this.glowTween = proxy;
        const apply = (): void => {
            this.baseMaterial?.setProperty('emissive', Color.fromHEX(new Color(), PALETTE.coral.color));
            this.baseMaterial?.setProperty('emissiveScale', new Vec3(proxy.value, proxy.value, proxy.value));
        };
        apply();
        tween(proxy)
            .to(0.25, { value: 1.4 }, { onUpdate: apply })
            .to(0.35, { value: 0.2 }, { onUpdate: apply })
            .call(() => {
                this.baseMaterial?.setProperty('emissive', Color.fromHEX(new Color(), '#000000'));
                this.baseMaterial?.setProperty('emissiveScale', new Vec3(1, 1, 1));
                this.glowTween = null;
            })
            .start();
    }

    /** 拆解演出：零件沿 +Y 浮起，完成后回调（由调用方解除 core 的 busy）。 */
    playDetach(onDone: () => void): void {
        const from = this.node.position.clone();
        const to = from.clone().add3f(0, 0.55, 0);
        tween(this.node)
            .to(0.32, { position: to }, { easing: 'quadOut' })
            .call(() => onDone())
            .start();
    }

    /** 装入演出：零件落到目标位置。 */
    playAttach(target: Vec3, onDone: () => void): void {
        tween(this.node)
            .to(0.3, { position: target.clone() }, { easing: 'quadInOut' })
            .call(() => onDone())
            .start();
    }
}
