// HUD：程序化 2D 界面（无图片资源）。关卡标题、状态行、撤销/重开/磁极/启动按钮、结算面板。
// 所有可点区域登记在 interactive 中，供 InputRouter 判定“这次触摸落在 UI 上，不进游戏手势”。
import { _decorator, Camera, Canvas, Color, Component, Graphics, Label, Layers, Node, UITransform, Vec2, view, Widget } from 'cc';

const { ccclass } = _decorator;

export interface HudCallbacks {
    onUndo(): void;
    onReset(): void;
    onToggleMode(): void;
    onActivate(): void;
    onNextLevel(): void;
}

const BUTTON_HEIGHT = 72;

interface TextButton { node: Node; label: Label }
const BUTTON_GAP = 14;

@ccclass('HudController')
export class HudController extends Component {
    private interactive: Node[] = [];
    private statusLabel: Label | null = null;
    private modeLabel: Label | null = null;
    private resultRoot: Node | null = null;
    private resultTitle: Label | null = null;
    private resultBody: Label | null = null;
    private nextButton: Node | null = null;
    private callbacks: HudCallbacks | null = null;
    private titleLabel: Label | null = null;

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
        const title = this.label('磁力浮岛', 30, '#5a4632', 'bold');
        title.string = '';
        this.pin(title.node, { top: 210, centerX: true }); // 避开微信顶部胶囊
        this.titleLabel = title;

        this.statusLabel = this.label('', 24, '#7a6a52');
        this.pin(this.statusLabel.node, { top: 262, centerX: true });

        const mode = this.button('磁极：吸引', '#17a398', () => this.callbacks?.onToggleMode(), 140);
        this.modeLabel = mode.label;
        this.pin(mode.node, { bottom: 96, centerX: true, offsetX: -210 });
        const undo = this.button('撤销', '#b08d57', () => this.callbacks?.onUndo());
        this.pin(undo.node, { bottom: 96, centerX: true, offsetX: -68 });
        const reset = this.button('重开', '#b08d57', () => this.callbacks?.onReset());
        this.pin(reset.node, { bottom: 96, centerX: true, offsetX: 62 });
        const activate = this.button('启动', '#e4572e', () => this.callbacks?.onActivate());
        this.pin(activate.node, { bottom: 96, centerX: true, offsetX: 192 });

        this.resultRoot = new Node('结算面板');
        this.resultRoot.layer = root.layer;
        this.resultRoot.setParent(root);
        const panel = this.resultRoot.addComponent(Graphics) as Graphics;
        panel.fillColor = Color.fromHEX(new Color(), '#f3ead3');
        panel.roundRect(-270, -220, 540, 440, 24);
        panel.fill();
        panel.strokeColor = Color.fromHEX(new Color(), '#b08d57');
        panel.lineWidth = 4;
        panel.stroke();
        const ut = this.resultRoot.addComponent(UITransform);
        ut.setContentSize(540, 440);
        this.pin(this.resultRoot, { centerX: true, centerY: true });
        this.resultTitle = this.label('区域恢复运转', 34, '#17a398', 'bold');
        this.resultTitle.node.setParent(this.resultRoot);
        this.resultTitle.node.setPosition(0, 150, 0);
        this.resultBody = this.label('', 24, '#5a4632');
        this.resultBody.node.setParent(this.resultRoot);
        this.resultBody.node.setPosition(0, 10, 0);
        this.resultBody.horizontalAlign = Label.HorizontalAlign.CENTER;
        this.nextButton = this.button('下一关', '#e4572e', () => this.callbacks?.onNextLevel()).node;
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
        label.lineHeight = size + 8;
        label.color = Color.fromHEX(new Color(), color);
        label.isBold = weight === 'bold';
        label.overflow = Label.Overflow.NONE;
        const ut = node.getComponent(UITransform) ?? node.addComponent(UITransform);
        ut.setContentSize(560, size + 12);
        return label;
    }

    /** 文本按钮：Graphics 画圆角底 + Label，登记为可交互区域。 */
    private button(text: string, color: string, onClick: () => void, width = 120): TextButton {
        const node = new Node(`button-${text}`);
        node.layer = this.node.layer;
        node.setParent(this.node);
        const ut = node.addComponent(UITransform);
        ut.setContentSize(width, BUTTON_HEIGHT);
        const g = node.addComponent(Graphics) as Graphics;
        g.fillColor = Color.fromHEX(new Color(), color);
        g.roundRect(-width / 2, -BUTTON_HEIGHT / 2, width, BUTTON_HEIGHT, 18);
        g.fill();
        const labelNode = new Node('text');
        labelNode.layer = this.node.layer;
        labelNode.setParent(node);
        const label = labelNode.addComponent(Label);
        label.string = text;
        label.fontSize = 26;
        label.lineHeight = 32;
        label.color = Color.fromHEX(new Color(), '#fffaf0');
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        labelNode.getComponent(UITransform)?.setContentSize(width, BUTTON_HEIGHT);
        node.on(Node.EventType.TOUCH_END, () => onClick(), this);
        this.interactive.push(node);
        return { node, label };
    }

    private pin(node: Node, opts: { top?: number; bottom?: number; centerX?: boolean; centerY?: boolean; offsetX?: number }): void {
        const w = node.addComponent(Widget);
        if (opts.centerX) { w.isAlignHorizontalCenter = true; w.horizontalCenter = opts.offsetX ?? 0; }
        if (opts.centerY) { w.isAlignVerticalCenter = true; w.verticalCenter = 0; }
        if (opts.top !== undefined) { w.isAlignTop = true; w.top = opts.top; }
        if (opts.bottom !== undefined) { w.isAlignBottom = true; w.bottom = opts.bottom; w.isAlignTop = false; }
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

    setTitle(text: string): void { if (this.titleLabel) this.titleLabel.string = text; }
    setStatus(text: string): void { if (this.statusLabel) this.statusLabel.string = text; }
    setMode(mode: 'attract' | 'repel'): void {
        if (!this.modeLabel) return;
        this.modeLabel.string = mode === 'attract' ? '磁极：吸引' : '磁极：排斥';
    }

    showResult(title: string, body: string, showNext: boolean): void {
        if (!this.resultRoot) return;
        if (this.resultTitle) this.resultTitle.string = title;
        if (this.resultBody) this.resultBody.string = body;
        if (this.nextButton) this.nextButton.active = showNext;
        this.resultRoot.active = true;
    }

    hideResult(): void { if (this.resultRoot) this.resultRoot.active = false; }

    /** busy（动画/演出中）时暂停按钮响应，避免重复触发；按钮外观保持不变。 */
    setBusy(busy: boolean): void {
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

    /** 按钮宽度（供布局参考）。 */
    static get layout(): { height: number; gap: number } { return { height: BUTTON_HEIGHT, gap: BUTTON_GAP }; }
}
