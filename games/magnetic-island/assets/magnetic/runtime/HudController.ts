// HUD：程序化 2D 界面（无图片资源）。参考纪念碑谷的“界面让位给场景”：
// 常驻元素只有顶部一行目标 + 一行进度、底部一个“撤销”、角落一个“重开”；
// 装入即判定，没有“启动”按钮。
// 关卡开场用章节卡代替常驻标题；分步提示只有一行，只在教学关出现。
// 所有可点区域登记在 interactive 中，供 InputRouter 判定“这次触摸落在 UI 上，不进游戏手势”。
import { _decorator, Camera, Canvas, Color, Component, Graphics, Label, Layers, Node, tween, Tween, UIOpacity, UITransform, Vec2, Vec3, view, Widget } from 'cc';

const { ccclass } = _decorator;

export interface HudCallbacks {
    /** 点中场景里的拆解标记（珊瑚红标记点）。 */
    onTapConnection(connectionId: string): void;
    onUndo(): void;
    onReset(): void;
    onToggleMode(): void;
    onNextLevel(): void;
    /** 从关卡回到首页。不传则该按钮不出现。 */
    onHome?(): void;
}

const INK = '#4a3a2a';
const INK_SOFT = '#6f5d46';
const CREAM = '#f3ead3';
const CORAL = '#e4572e';
const TEAL = '#17a398';

interface TextButton { node: Node; label: Label }

@ccclass('HudController')
export class HudController extends Component {
    private interactive: Node[] = [];
    private readonly beacons = new Map<string, Node>();
    private goalLabel: Label | null = null;
    private progressLabel: Label | null = null;
    private hintLabel: Label | null = null;
    private hintNode: Node | null = null;
    private modeButton: Node | null = null;
    private modeLabel: Label | null = null;
    private undoButton: Node | null = null;
    private introNode: Node | null = null;
    private introProxy: UIOpacity | null = null;
    private resultRoot: Node | null = null;
    private resultTitle: Label | null = null;
    private resultBody: Label | null = null;
    private nextButton: Node | null = null;
    private nextLabel: Label | null = null;
    private homeButton: Node | null = null;
    private callbacks: HudCallbacks | null = null;
    private busy = false;

    /** 在场景根创建 Canvas（含运行时手动创建的正交 UI 相机）与界面元素。 */
    static create(scene: Node, callbacks: HudCallbacks): HudController {
        const root = new Node('HUD');
        root.layer = Layers.Enum.UI_2D;
        const canvas = root.addComponent(Canvas);
        canvas.alignCanvasWithScreen = true;
        // 运行时创建的 Canvas 需自带四边贴屏的 Widget（编辑器创建时会自动加），否则画布尺寸为 0
        const stretch = root.addComponent(Widget);
        stretch.isAlignTop = stretch.isAlignBottom = stretch.isAlignLeft = stretch.isAlignRight = true;
        stretch.top = stretch.bottom = stretch.left = stretch.right = 0;
        stretch.alignMode = Widget.AlignMode.ALWAYS;
        // 3.8 运行时 Canvas 不自动创建相机：手动建一个只渲染 UI_2D 层的正交相机。
        // 必须在节点进入场景前绑定，Canvas 的 onLoad 才会按相机尺寸对齐画布。
        const cameraNode = new Node('UICamera');
        cameraNode.layer = Layers.Enum.UI_2D;
        cameraNode.setParent(root);
        const camera = cameraNode.addComponent(Camera);
        camera.projection = Camera.ProjectionType.ORTHO;
        camera.orthoHeight = view.getVisibleSize().height / 2;
        camera.visibility = Layers.Enum.UI_2D;
        camera.clearFlags = Camera.ClearFlag.DEPTH_ONLY;
        camera.priority = 1 << 30; // 远高于 3D 相机（默认 0），保证 UI 后绘制
        cameraNode.setPosition(0, 0, 1000);
        canvas.cameraComponent = camera;
        root.setParent(scene);
        const hud = root.addComponent(HudController);
        hud.callbacks = callbacks;
        hud.build();
        return hud;
    }

    private build(): void {
        const root = this.node;

        // 顶部：目标一句话 + 进度（避开微信顶部胶囊区域）
        const goal = this.label('', 30, INK, 'bold');
        this.goalLabel = goal;
        this.pin(goal.node, { top: 214, centerX: true });
        this.progressLabel = this.label('', 24, INK_SOFT);
        this.pin(this.progressLabel.node, { top: 258, centerX: true });

        // 左上角：返回首页 + 重开（低权重，不抢场景）
        if (this.callbacks?.onHome) {
            const home = this.button('‹ 首页', CREAM, INK, () => this.callbacks?.onHome?.(), 112, 60, 22);
            this.homeButton = home.node;
            this.pin(home.node, { top: 196, left: 24 });
        }
        const reset = this.button('重开', CREAM, INK, () => this.callbacks?.onReset(), 96, 60, 22);
        this.pin(reset.node, { top: 196, left: this.callbacks?.onHome ? 148 : 28 });

        // 底部：只留一个“撤销”。装入即判定，不再需要“启动”
        const undo = this.button('撤销', CREAM, INK, () => this.callbacks?.onUndo(), 148, 76, 26);
        this.undoButton = undo.node;
        this.pin(undo.node, { bottom: 104, centerX: true });

        // 磁极切换：默认隐藏，只在需要排斥操作的关卡由 LevelController 打开
        const mode = this.button('磁极：吸引', TEAL, '#fffaf0', () => this.callbacks?.onToggleMode(), 168, 68, 24);
        this.modeButton = mode.node;
        this.modeLabel = mode.label;
        // 放在左上角“重开”下方，不与底部的分步提示、启动按钮争位置
        this.pin(mode.node, { top: 274, left: 28 });
        mode.node.active = false;

        // 分步提示：一行，深色字 + 奶油描边，压在海面/草地或浅色底上都读得清
        this.hintLabel = this.label('', 28, INK, 'bold');
        this.hintLabel.enableOutline = true;
        this.hintLabel.outlineColor = Color.fromHEX(new Color(), CREAM);
        this.hintLabel.outlineWidth = 4;
        this.hintNode = this.hintLabel.node;
        this.pin(this.hintNode, { bottom: 268, centerX: true });

        // 开场章节卡：章号 + 关卡名，停留片刻后淡出
        this.introNode = new Node('章节卡');
        this.introNode.layer = root.layer;
        this.introNode.setParent(root);
        // 半透明奶油底板：场景再乱也能读清章节名
        const card = this.introNode.addComponent(Graphics) as Graphics;
        card.fillColor = new Color(243, 234, 211, 225);
        card.roundRect(-270, -84, 540, 168, 26);
        card.fill();
        card.strokeColor = Color.fromHEX(new Color(), '#b08d57');
        card.lineWidth = 3;
        card.stroke();
        const chapter = this.label('', 26, TEAL, 'bold');
        chapter.node.removeFromParent();
        chapter.node.setParent(this.introNode);
        chapter.node.setPosition(0, 40, 0);
        const title = this.label('', 46, INK, 'bold');
        title.node.removeFromParent();
        title.node.setParent(this.introNode);
        title.node.setPosition(0, -26, 0);
        this.pin(this.introNode, { centerX: true, centerY: true });
        this.introNode.active = false;

        // 结算面板
        this.resultRoot = new Node('结算面板');
        this.resultRoot.layer = root.layer;
        this.resultRoot.setParent(root);
        const panel = this.resultRoot.addComponent(Graphics) as Graphics;
        panel.fillColor = Color.fromHEX(new Color(), CREAM);
        panel.roundRect(-280, -220, 560, 440, 28);
        panel.fill();
        panel.strokeColor = Color.fromHEX(new Color(), '#b08d57');
        panel.lineWidth = 4;
        panel.stroke();
        const ut = this.resultRoot.addComponent(UITransform);
        ut.setContentSize(560, 440);
        this.pin(this.resultRoot, { centerX: true, centerY: true });
        this.resultTitle = this.label('', 40, TEAL, 'bold');
        this.resultTitle.node.setParent(this.resultRoot);
        this.resultTitle.node.setPosition(0, 128, 0);
        this.resultBody = this.label('', 26, INK);
        this.resultBody.node.setParent(this.resultRoot);
        this.resultBody.node.setPosition(0, 0, 0);
        this.resultBody.horizontalAlign = Label.HorizontalAlign.CENTER;
        const next = this.button('下一关', CORAL, '#fffaf0', () => this.callbacks?.onNextLevel(), 240, 92, 32);
        this.nextButton = next.node;
        this.nextLabel = next.label;
        this.nextButton.setParent(this.resultRoot);
        this.nextButton.setPosition(0, -150, 0);
        this.resultRoot.active = false;
    }

    private label(text: string, size: number, color: string, weight?: string): Label {
        const node = new Node(`label-${text || 'x'}`);
        node.layer = this.node.layer;
        node.setParent(this.node);
        const label = node.addComponent(Label);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = size + 10;
        label.color = Color.fromHEX(new Color(), color);
        label.isBold = weight === 'bold';
        label.overflow = Label.Overflow.NONE;
        const ut = node.getComponent(UITransform) ?? node.addComponent(UITransform);
        ut.setContentSize(620, size + 14);
        return label;
    }

    /** 文本按钮：Graphics 画圆角底 + Label，登记为可交互区域。 */
    private button(text: string, color: string, textColor: string, onClick: () => void, width: number, height: number, fontSize: number): TextButton {
        const node = new Node(`button-${text}`);
        node.layer = this.node.layer;
        node.setParent(this.node);
        const ut = node.addComponent(UITransform);
        ut.setContentSize(width, height);
        const g = node.addComponent(Graphics) as Graphics;
        g.fillColor = Color.fromHEX(new Color(), color);
        g.roundRect(-width / 2, -height / 2, width, height, height / 2);
        g.fill();
        if (color === CREAM) {
            g.strokeColor = Color.fromHEX(new Color(), '#b08d57');
            g.lineWidth = 3;
            g.stroke();
        }
        const labelNode = new Node('text');
        labelNode.layer = this.node.layer;
        labelNode.setParent(node);
        const label = labelNode.addComponent(Label);
        label.string = text;
        label.fontSize = fontSize;
        label.lineHeight = fontSize + 8;
        label.color = Color.fromHEX(new Color(), textColor);
        label.isBold = fontSize >= 30;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        labelNode.getComponent(UITransform)?.setContentSize(width, height);
        node.on(Node.EventType.TOUCH_END, () => onClick(), this);
        this.interactive.push(node);
        return { node, label };
    }

    private pin(node: Node, opts: { top?: number; bottom?: number; left?: number; centerX?: boolean; centerY?: boolean; offsetX?: number }): void {
        const w = node.addComponent(Widget);
        if (opts.centerX) { w.isAlignHorizontalCenter = true; w.horizontalCenter = opts.offsetX ?? 0; }
        if (opts.centerY) { w.isAlignVerticalCenter = true; w.verticalCenter = 0; }
        if (opts.top !== undefined) { w.isAlignTop = true; w.top = opts.top; }
        if (opts.bottom !== undefined) { w.isAlignBottom = true; w.bottom = opts.bottom; w.isAlignTop = false; }
        if (opts.left !== undefined) { w.isAlignLeft = true; w.left = opts.left; }
        w.alignMode = Widget.AlignMode.ON_WINDOW_RESIZE;
    }

    /** 触摸点是否落在任何可交互 UI 上（UI 坐标与屏幕设计分辨率一致）。 */
    containsPoint(x: number, y: number): boolean {
        for (const node of this.interactive) {
            if (!node.activeInHierarchy) continue;
            const ut = node.getComponent(UITransform);
            if (!ut) continue;
            if (ut.getBoundingBoxToWorld().contains(new Vec2(x, y))) return true;
        }
        return this.resultRoot?.active ?? false;
    }

    /**
     * 同步拆解标记：画在界面层，永远盖在场景之上，不会被塔架或零件挡住。
     * @param points 标记 id 与界面坐标（画布中心为原点，y 向上）
     */
    syncBeacons(points: Array<{ id: string; x: number; y: number }>): void {
        const alive = new Set<string>();
        for (const p of points) {
            alive.add(p.id);
            let node = this.beacons.get(p.id);
            if (!node) {
                node = this.buildBeacon(p.id);
                this.beacons.set(p.id, node);
            }
            node.setPosition(p.x, p.y, 0);
        }
        for (const [id, node] of this.beacons) {
            if (!alive.has(id)) { this.removeFromInteractive(node); node.destroy(); this.beacons.delete(id); }
        }
    }

    private buildBeacon(connectionId: string): Node {
        const size = 104;
        const node = new Node(`拆解标记-${connectionId}`);
        node.layer = this.node.layer;
        node.setParent(this.node);
        const ut = node.addComponent(UITransform);
        ut.setContentSize(size, size);
        // 外圈：白色细环，缓慢呼吸
        const ring = new Node('ring');
        ring.layer = this.node.layer;
        ring.setParent(node);
        const rg = ring.addComponent(Graphics) as Graphics;
        rg.strokeColor = new Color(255, 250, 240, 235);
        rg.lineWidth = 4;
        rg.circle(0, 0, 36);
        rg.stroke();
        tween(ring).repeatForever(
            tween(ring).to(0.8, { scale: new Vec3(1.22, 1.22, 1) }, { easing: 'sineInOut' })
                .to(0.8, { scale: new Vec3(1, 1, 1) }, { easing: 'sineInOut' }),
        ).start();
        // 主体：珊瑚红圆点 + 白色十字（螺栓头）。直径比上一版大一圈，真机上看得清
        const dot = new Node('dot');
        dot.layer = this.node.layer;
        dot.setParent(node);
        const dg = dot.addComponent(Graphics) as Graphics;
        dg.fillColor = Color.fromHEX(new Color(), CORAL);
        dg.circle(0, 0, 24);
        dg.fill();
        dg.strokeColor = new Color(255, 250, 240, 255);
        dg.lineWidth = 3;
        dg.stroke();
        dg.strokeColor = new Color(255, 250, 240, 230);
        dg.lineWidth = 4;
        dg.moveTo(-11, 0); dg.lineTo(11, 0); dg.moveTo(0, -11); dg.lineTo(0, 11);
        dg.stroke();
        // 标记节点是纯视觉的（不挂触摸事件）。不要再对它 pause/resumeSystemEvents：
        // 恢复事件会把节点重新登记进 UI 命中队列，之后落在标记范围内的点击会被吞掉，
        // 表现为“第一次点得中、拆完一件后另一颗标记点不动”。
        return node;
    }

    private removeFromInteractive(node: Node): void {
        const i = this.interactive.indexOf(node);
        if (i >= 0) this.interactive.splice(i, 1);
    }

    /** 顶部目标一句话，如“让运输车过桥”。 */
    setGoal(text: string): void { if (this.goalLabel) this.goalLabel.string = text; }

    setProgress(text: string): void { if (this.progressLabel) this.progressLabel.string = text; }

    /** 分步提示；传空字符串隐藏。 */
    setHint(text: string): void {
        if (!this.hintLabel || !this.hintNode) return;
        this.hintLabel.string = text;
        this.hintNode.active = text.length > 0;
    }

    /** 撤销按钮：没有可撤销步骤时半透明且不响应。 */
    setUndoEnabled(enabled: boolean): void {
        const node = this.undoButton;
        if (!node) return;
        node.getComponent(Graphics)!.clear();
        this.redrawCream(node, enabled ? 1 : 0.45);
        if (enabled) node.resumeSystemEvents(true); else node.pauseSystemEvents(true);
    }

    /** 开场章节卡：显示约 1.8 秒后淡出。 */
    showIntro(chapter: string, title: string): void {
        const node = this.introNode;
        if (!node) return;
        const labels = node.getComponentsInChildren(Label);
        if (labels.length >= 2) { labels[0].string = chapter; labels[1].string = title; }
        node.active = true;
        const opacity = node.getComponent(UIOpacity) ?? node.addComponent(UIOpacity);
        this.introProxy = opacity;
        Tween.stopAllByTarget(opacity);
        opacity.opacity = 255;
        tween(opacity).delay(1.5).to(0.6, { opacity: 0 }).call(() => { node.active = false; }).start();
    }

    setMode(mode: 'attract' | 'repel'): void {
        if (!this.modeLabel) return;
        this.modeLabel.string = mode === 'attract' ? '磁极：吸引' : '磁极：排斥';
    }

    /** 磁极切换按钮只在使用排斥机制的关卡出现。 */
    setModeVisible(visible: boolean): void { if (this.modeButton) this.modeButton.active = visible; }

    /** 磁极机关：只留目标、进度、提示与重开，去掉撤销与磁极切换。 */
    setFlowMode(): void {
        if (this.undoButton) this.undoButton.active = false;
        if (this.modeButton) this.modeButton.active = false;
    }

    showResult(title: string, body: string, showNext: boolean): void {
        if (!this.resultRoot) return;
        if (this.resultTitle) this.resultTitle.string = title;
        if (this.resultBody) this.resultBody.string = body;
        if (this.nextButton) this.nextButton.active = showNext;
        this.resultRoot.active = true;
    }

    /** 结算面板主按钮的文案（最后一关是“回到首页”，中间关是“下一关”）。 */
    setNextLabel(text: string): void {
        if (this.nextLabel) this.nextLabel.string = text;
    }

    hideResult(): void { if (this.resultRoot) this.resultRoot.active = false; }

    /** busy（动画/演出中）时暂停按钮响应，避免重复触发；按钮外观保持不变。 */
    setBusy(busy: boolean): void {
        this.busy = busy;
        for (const node of this.interactive) {
            if (busy) node.pauseSystemEvents(true);
            else node.resumeSystemEvents(true);
        }
        if (this.nextButton && busy) this.nextButton.pauseSystemEvents(true);
    }

    /** 结算面板显示后单独恢复“下一关”按钮（其余按钮在通关等待期间保持暂停）。 */
    setNextEnabled(enabled: boolean): void {
        if (!this.nextButton) return;
        if (enabled) this.nextButton.resumeSystemEvents(true);
        else this.nextButton.pauseSystemEvents(true);
    }

    /** 重画奶油色按钮底（启用/停用两种透明度）。 */
    private redrawCream(node: Node, alpha: number): void {
        const ut = node.getComponent(UITransform);
        if (!ut) return;
        const w = ut.width; const h = ut.height;
        const g = node.getComponent(Graphics) as Graphics;
        g.fillColor = new Color(243, 234, 211, Math.round(255 * alpha));
        g.strokeColor = Color.fromHEX(new Color(), '#b08d57');
        g.lineWidth = 3;
        g.roundRect(-w / 2, -h / 2, w, h, h / 2);
        g.fill();
        g.stroke();
    }
}
