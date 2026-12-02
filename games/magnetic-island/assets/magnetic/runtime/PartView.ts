// 零件视图：状态视觉与拆解动画。建模由 GameBootstrap 完成并注入，本组件只管表现。
import { _decorator, Color, Component, Material, MeshRenderer, tween, Vec3 } from 'cc';
import type { PartStatus } from '../core/level-types';
import { PALETTE } from './palette';

const { ccclass } = _decorator;

@ccclass('PartView')
export class PartView extends Component {
    partId = '';
    /** 输入命中测试用的包围球半径。 */
    hitRadius = 0.7;
    private baseMaterial: Material | null = null;

    bind(partId: string, body: MeshRenderer, baseMaterial: Material, hitRadius: number): void {
        this.partId = partId;
        this.baseMaterial = baseMaterial;
        this.hitRadius = hitRadius;
        if (body.sharedMaterials.length === 0) body.setMaterial(baseMaterial, 0);
    }

    setStatus(status: PartStatus): void {
        const mat = this.baseMaterial;
        if (!mat) return;
        if (status === 'carried') {
            mat.setProperty('emissive', Color.fromHEX(new Color(), PALETTE.magnet.color));
            mat.setProperty('emissiveScale', new Vec3(0.9, 0.9, 0.9));
        } else {
            mat.setProperty('emissive', Color.fromHEX(new Color(), '#000000'));
            mat.setProperty('emissiveScale', new Vec3(1, 1, 1));
        }
    }

    /** 拆解演出：零件沿 +Y 浮起并微转，完成后回调（由调用方解除 core 的 busy）。 */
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
