// 磁吸控制器：把 core 的 attractable / repelled 集合同步到零件视图的辉光。
import { _decorator, Component } from 'cc';
import type { PartView } from './PartView';

const { ccclass } = _decorator;

@ccclass('MagnetController')
export class MagnetController extends Component {
    private views: ReadonlyMap<string, PartView> = new Map();
    private lastAttractable = '';
    private lastRepelled = '';

    bind(views: ReadonlyMap<string, PartView>): void {
        this.views = views;
        this.lastAttractable = '';
        this.lastRepelled = '';
    }

    /** 每次状态变化后调用；用集合签名避免重复写材质。 */
    sync(attractableIds: string[], repelledIds: string[]): void {
        const signature = `${attractableIds.join(',')}|${repelledIds.join(',')}`;
        const attractable = attractableIds.join(',');
        const repelled = repelledIds.join(',');
        if (signature === `${this.lastAttractable}|${this.lastRepelled}`) return;
        const attractableSet = new Set(attractableIds);
        const repelledSet = new Set(repelledIds);
        for (const [id, view] of this.views) {
            if (repelledSet.has(id)) view.setRepelled(true);
            else {
                view.setRepelled(false);
                view.setAttractable(attractableSet.has(id));
            }
        }
        this.lastAttractable = attractable;
        this.lastRepelled = repelled;
    }
}
