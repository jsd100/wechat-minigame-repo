// 零件视图：状态视觉与拆解/装入动画。建模由 GameBootstrap 完成并注入，本组件只管表现。
import { _decorator, Color, Component, Material, MeshRenderer, Node, tween, Tween, Vec3 } from 'cc';
import type { PartStatus } from '../core/level-types';
import { PALETTE } from './palette';

const { ccclass } = _decorator;

type Glow = 'none' | 'attractable' | 'carried' | 'repelled' | 'lit' | 'fail';

@ccclass('PartView')
export class PartView extends Component {
    partId = '';
    /** 输入命中测试用的包围球半径。 */
    hitRadius = 0.7;
    /** 零件网格的容器：拆下后的上下浮动作用在它上面，不影响拖动修改的根节点坐标。 */
    body: Node | null = null;
    /** 是否处于“拿起”观感（抬高 + 放大），由关卡控制器维护，避免重复施加位移。 */
    carriedLook = false;
    private glowMaterials: Material[] = [];
    private glowTween: { value: number } | null = null;
    private floatTween: Node | null = null;

    /** baseMaterial：零件参与状态辉光的材质（可多张，例如黄铜骨架 + 搪瓷面），需为该零件独占的实例。 */
    bind(partId: string, body: MeshRenderer, baseMaterial: Material | Material[], hitRadius: number): void {
        this.partId = partId;
        this.glowMaterials = Array.isArray(baseMaterial) ? baseMaterial : [baseMaterial];
        this.hitRadius = hitRadius;
        this.body = body.node.parent;
        if (body.sharedMaterials.length === 0) body.setMaterial(this.glowMaterials[0], 0);
    }

    /** 拿起时的放大：作用在 body 上，不影响根节点坐标与浮动动画。 */
    setBodyScale(scale: number): void {
        this.body?.setScale(scale, scale, scale);
    }

    /** 已拆下的零件离开原位、悬在空中：缓慢上下浮动，表明“这件可以拿”。 */
    private setFloating(floating: boolean): void {
        const body = this.body;
        if (!body) return;
        if (this.floatTween) { Tween.stopAllByTarget(this.floatTween); this.floatTween = null; }
        if (!floating) { body.setPosition(0, 0, 0); return; }
        this.floatTween = body;
        tween(body).repeatForever(
            tween(body).to(0.9, { position: new Vec3(0, 0.12, 0) }, { easing: 'sineInOut' })
                .to(0.9, { position: new Vec3(0, 0, 0) }, { easing: 'sineInOut' }),
        ).start();
    }

    private setGlow(hex: string, scale: number): void {
        for (const mat of this.glowMaterials) {
            mat.setProperty('emissive', Color.fromHEX(new Color(), hex));
            mat.setProperty('emissiveScale', new Vec3(scale, scale, scale));
        }
    }

    private applyGlow(glow: Glow): void {
        this.stopGlowTween();
        switch (glow) {
            case 'carried': this.setGlow(PALETTE.magnet.color, 0.42); break;
            case 'attractable': this.setGlow(PALETTE.magnet.color, 0.18); break;
            case 'repelled': this.setGlow('#5a5a6e', 0.3); break;
            case 'lit': this.setGlow(PALETTE.magnet.color, 1.6); break;
            default: this.setGlow('#000000', 1);
        }
    }

    private stopGlowTween(): void {
        if (this.glowTween) Tween.stopAllByTarget(this.glowTween);
        this.glowTween = null;
    }

    /** core 状态同步：detached 浮动并微亮，carried 亮青，installed/attached 归位。 */
    setStatus(status: PartStatus): void {
        this.setFloating(status === 'detached');
        if (status !== 'detached') this.applyGlow(status === 'carried' ? 'carried' : 'none');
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
                onUpdate: () => this.setGlow(PALETTE.magnet.color, proxy.value),
            })
            .start();
    }

    /** 启动演出：该段失败时红色脉冲一次，然后恢复原样。 */
    playFail(): void {
        this.stopGlowTween();
        const proxy = { value: 0.2 };
        this.glowTween = proxy;
        const apply = (): void => this.setGlow(PALETTE.coral.color, proxy.value);
        apply();
        tween(proxy)
            .to(0.25, { value: 1.4 }, { onUpdate: apply })
            .to(0.35, { value: 0.2 }, { onUpdate: apply })
            .call(() => {
                this.setGlow('#000000', 1);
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
