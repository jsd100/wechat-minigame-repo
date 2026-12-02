// 连接点视图：可拆连接的磁力青标记，拆解后消失。建模注入同 PartView。
import { _decorator, Component, tween, Tween, Vec3 } from 'cc';

const { ccclass } = _decorator;

@ccclass('ConnectionView')
export class ConnectionView extends Component {
    connectionId = '';
    /** 输入命中测试用的包围球半径：比标记本身大，手指不必精确点中。 */
    hitRadius = 0.62;
    private pulsing = false;

    bind(connectionId: string, position: Vec3): void {
        this.connectionId = connectionId;
        this.node.setPosition(position);
        this.pulse();
    }

    /** 待机呼吸脉冲，提示可拆。 */
    private pulse(): void {
        if (this.pulsing) return;
        this.pulsing = true;
        tween(this.node)
            .repeatForever(
                tween(this.node)
                    .to(0.8, { scale: new Vec3(1.35, 1.35, 1.35) }, { easing: 'sineInOut' })
                    .to(0.8, { scale: new Vec3(1, 1, 1) }, { easing: 'sineInOut' }),
            )
            .start();
    }

    /** 已拆：收缩消失。 */
    setDetached(): void {
        this.pulsing = false;
        Tween.stopAllByTarget(this.node);
        tween(this.node)
            .to(0.25, { scale: new Vec3(0.01, 0.01, 0.01) }, { easing: 'backIn' })
            .call(() => { this.node.active = false; })
            .start();
    }
}
