// 首页：一屏解决三件事——这是什么游戏、我玩到哪了、从哪开始。
// 刻意不做“关卡卡片列表 + 一堆设置项”，那会把之前好不容易精简掉的杂乱加回来。
// 层级只有四层：标题 / 一个主按钮 / 一行进度点 / 一行小开关。
import {
    _decorator, Camera, Canvas, Color, Component, Graphics, Label, Layers, Node,
    tween, Tween, UITransform, Vec3, view, Widget,
} from 'cc';

const { ccclass } = _decorator;

const INK = '#4a3a2a';
const INK_SOFT = '#7a6650';
const CREAM = '#f3ead3';
const CORAL = '#e4572e';
const BRASS = '#b08d57';
const TEAL = '#17a398';
const MUTED = '#b9aa92';

export interface HomeLevelInfo {
    title: string;
    brief: string;
}

export interface HomeOptions {
    levels: HomeLevelInfo[];
    /** 已解锁的关卡数（从 1 起算）。 */
    unlocked: number;
    /** 默认选中的关卡下标（0 起）。 */
    select: number;
    sound: boolean;
    haptic: boolean;
    onStart: (index: number) => void;
    onToggleSound: (on: boolean) => void;
    onToggleHaptic: (on: boolean) => void;
}

@ccclass('HomeScene')
export class HomeScene extends Component {
    private opts!: HomeOptions;
    private selected = 0;
    private readonly dots: Node[] = [];
    private readonly dotFills: Graphics[] = [];
    private startLabel: Label | null = null;
    private levelLabel: Label | null = null;
    private soundLabel: Label | null = null;
    private hapticLabel: Label | null = null;
    private toastNode: Node | null = null;
    private toastLabel: Label | null = null;
    private toastT = 0;
    private helpRoot: Node | null = null;
    private W = 750;
    private H = 1624;

    /** 建独立 Canvas（和 HUD 同一套运行时建法），点“开始”后整棵树销毁。 */
    static create(scene: Node, opts: HomeOptions): HomeScene {
        const root = new Node('首页');
        root.layer = Layers.Enum.UI_2D;
        const canvas = root.addComponent(Canvas);
        canvas.alignCanvasWithScreen = true;
        const stretch = root.addComponent(Widget);
        stretch.isAlignTop = stretch.isAlignBottom = stretch.isAlignLeft = stretch.isAlignRight = true;
        stretch.top = stretch.bottom = stretch.left = stretch.right = 0;
        stretch.alignMode = Widget.AlignMode.ALWAYS;

        const cameraNode = new Node('UICamera');
        cameraNode.layer = Layers.Enum.UI_2D;
        cameraNode.setParent(root);
        const camera = cameraNode.addComponent(Camera);
        camera.projection = Camera.ProjectionType.ORTHO;
        camera.orthoHeight = view.getVisibleSize().height / 2;
        camera.visibility = Layers.Enum.UI_2D;
        camera.clearFlags = Camera.ClearFlag.DEPTH_ONLY;
        camera.priority = 1 << 30;
        cameraNode.setPosition(0, 0, 1000);
        canvas.cameraComponent = camera;

        root.setParent(scene);
        const home = root.addComponent(HomeScene);
        home.opts = opts;
        home.selected = Math.min(Math.max(0, opts.select), Math.max(0, opts.levels.length - 1));
        home.build();
        return home;
    }

    dispose(): void {
        this.node.destroy();
    }

    update(dt: number): void {
        if (this.toastT > 0) {
            this.toastT -= dt;
            if (this.toastT <= 0 && this.toastNode) this.toastNode.active = false;
        }
    }

    // ---------- 构建 ----------

    private build(): void {
        const vs = view.getVisibleSize();
        this.W = vs.width || 750;
        this.H = vs.height || 1624;
        const W = this.W;
        const H = this.H;

        this.buildScrim(H);
        this.buildTitle(H);
        this.buildStart(W, H);
        this.buildDots(W, H);
        this.buildSettings(W, H);
        this.buildToast(W, H);
        this.buildHelp(W, H);
        this.refreshSelection();
    }

    /** 从顶部透明到底部奶油的压暗层：3D 岛再花，字也读得清。 */
    private buildScrim(H: number): void {
        const node = this.newNode('压暗', this.node);
        const g = node.addComponent(Graphics) as Graphics;
        // 用叠加的矩形近似竖向渐变（Graphics 没有渐变填充）
        // 上半屏几乎不挡（要看得见天空和云），只在文字与底部按钮区轻轻加厚
        const bands = 14;
        for (let i = 0; i < bands; i += 1) {
            const k = i / (bands - 1);            // 0 = 屏底，1 = 屏顶
            const a = Math.round(8 + 96 * k * k * k);
            g.fillColor = new Color(246, 239, 222, a);
            const y0 = -H / 2 + (H / bands) * i;
            g.rect(-this.W / 2, y0, this.W, H / bands + 1);
            g.fill();
        }
        // 标题背后一块柔光，让深棕字压在云上也读得清
        const soft = this.newNode('标题柔光', this.node);
        const sg = soft.addComponent(Graphics) as Graphics;
        for (let i = 0; i < 6; i += 1) {
            const r = 150 + i * 46;
            sg.fillColor = new Color(250, 245, 232, 22);
            sg.ellipse(0, 0, r, r * 0.42);
            sg.fill();
        }
        soft.setPosition(0, H * 0.30, 0);
    }

    private buildTitle(H: number): void {
        const title = this.label('磁力浮岛', 64, INK, this.node);
        title.isBold = true;
        title.enableOutline = true;
        title.outlineColor = Color.fromHEX(new Color(), CREAM);
        title.outlineWidth = 6;
        this.pin(title.node, 0, H * 0.335);

        const sub = this.label('拖磁核，把整座岛吸空', 28, INK_SOFT, this.node);
        sub.enableOutline = true;
        sub.outlineColor = new Color(250, 245, 233, 220);
        sub.outlineWidth = 4;
        this.pin(sub.node, 0, H * 0.238);
    }

    private buildStart(W: number, H: number): void {
        const bw = Math.min(430, W * 0.72);
        const bh = 112;
        const node = this.newNode('开始按钮', this.node);
        node.addComponent(UITransform).setContentSize(bw, bh);
        const g = node.addComponent(Graphics) as Graphics;
        // 底影 + 主体：按下时整块下沉，读成“真的按下去了”
        g.fillColor = new Color(0, 0, 0, 28);
        g.roundRect(-bw / 2, -bh / 2 - 8, bw, bh, bh / 2);
        g.fill();
        g.fillColor = Color.fromHEX(new Color(), CORAL);
        g.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
        g.fill();

        const text = this.label('开 始 游 戏', 40, '#fffaf0', node);
        text.isBold = true;
        this.startLabel = text;

        this.pin(node, 0, H * 0.055);
        this.tappable(node, () => this.opts.onStart(this.selected), () => {
            tween(node).to(0.06, { position: new Vec3(0, H * 0.055 - 5, 0) }).start();
        }, () => {
            tween(node).to(0.08, { position: new Vec3(0, H * 0.055, 0) }).start();
        });
    }

    private buildDots(W: number, H: number): void {
        const n = this.opts.levels.length;
        const gap = Math.min(64, W * 0.11);
        const total = (n - 1) * gap;
        for (let i = 0; i < n; i += 1) {
            const node = this.newNode(`关卡点${i + 1}`, this.node);
            node.addComponent(UITransform).setContentSize(64, 64);
            const g = node.addComponent(Graphics) as Graphics;
            this.dotFills.push(g);
            this.dots.push(node);
            this.pin(node, -total / 2 + i * gap, H * 0.012);
            this.tappable(node, () => this.pick(i), undefined, undefined);
        }

        const name = this.label('', 26, INK, this.node);
        name.enableOutline = true;
        name.outlineColor = new Color(250, 245, 233, 230);
        name.outlineWidth = 4;
        this.levelLabel = name;
        this.pin(name.node, 0, H * -0.026);

    }

    private buildSettings(W: number, H: number): void {
        const gap = 118;
        const sound = this.smallButton('音效', () => {
            this.opts.sound = !this.opts.sound;
            this.opts.onToggleSound(this.opts.sound);
            this.refreshSettings();
        });
        this.soundLabel = sound.label;
        this.pin(sound.node, -gap, H * -0.352);

        const haptic = this.smallButton('震动', () => {
            this.opts.haptic = !this.opts.haptic;
            this.opts.onToggleHaptic(this.opts.haptic);
            this.refreshSettings();
        });
        this.hapticLabel = haptic.label;
        this.pin(haptic.node, 0, H * -0.352);

        const help = this.smallButton('玩法', () => this.showHelp(true));
        this.pin(help.node, gap, H * -0.352);
        this.refreshSettings();
    }

    private buildToast(W: number, H: number): void {
        const node = this.newNode('提示条', this.node);
        node.addComponent(UITransform).setContentSize(Math.min(560, W * 0.86), 76);
        const g = node.addComponent(Graphics) as Graphics;
        g.fillColor = new Color(74, 58, 42, 232);
        g.roundRect(-Math.min(560, W * 0.86) / 2, -38, Math.min(560, W * 0.86), 76, 38);
        g.fill();
        const t = this.label('', 24, '#fdf6e6', node);
        t.lineHeight = 30;
        this.toastLabel = t;
        this.toastNode = node;
        this.pin(node, 0, H * -0.245);
        node.active = false;
    }

    private buildHelp(W: number, H: number): void {
        const root = this.newNode('玩法说明', this.node);
        root.addComponent(UITransform).setContentSize(W, H);
        const dim = this.newNode('遮罩', root);
        const dg = dim.addComponent(Graphics) as Graphics;
        dg.fillColor = new Color(30, 24, 18, 168);
        dg.rect(-W / 2, -H / 2, W, H);
        dg.fill();
        this.tappable(dim, () => this.showHelp(false), undefined, undefined);

        const cardW = Math.min(560, W * 0.86);
        const cardH = 470;
        const card = this.newNode('卡片', root);
        card.addComponent(UITransform).setContentSize(cardW, cardH);
        const cg = card.addComponent(Graphics) as Graphics;
        cg.fillColor = Color.fromHEX(new Color(), CREAM);
        cg.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 30);
        cg.fill();
        cg.strokeColor = Color.fromHEX(new Color(), BRASS);
        cg.lineWidth = 3;
        cg.stroke();

        const head = this.label('怎么玩', 34, INK, card);
        head.isBold = true;
        this.pin(head.node, 0, 168);
        const lines = [
            '按住屏幕拖动，磁核跟着手指走',
            '靠近金属，它会被吸进磁核',
            '吸得越多磁力越强，能吸更大的件',
            '把岛吸到 80%，整座岛会沉下去',
        ];
        lines.forEach((s, i) => {
            const l = this.label(s, 25, INK_SOFT, card);
            l.horizontalAlign = Label.HorizontalAlign.LEFT;
            l.node.getComponent(UITransform)?.setContentSize(cardW - 72, 40);
            this.pin(l.node, 0, 96 - i * 62);
        });
        const close = this.smallButton('知道了', () => this.showHelp(false));
        close.node.setParent(card);
        this.pin(close.node, 0, -168);

        this.helpRoot = root;
        root.active = false;
    }

    // ---------- 状态 ----------

    private pick(i: number): void {
        if (i + 1 > this.opts.unlocked) {
            this.toast(`第 ${i + 1} 关还没解锁，先通关第 ${i} 关`);
            const node = this.dots[i];
            if (node) {
                tween(node)
                    .to(0.05, { position: new Vec3(node.position.x + 6, node.position.y, 0) })
                    .to(0.05, { position: new Vec3(node.position.x - 6, node.position.y, 0) })
                    .to(0.05, { position: new Vec3(node.position.x, node.position.y, 0) })
                    .start();
            }
            return;
        }
        this.selected = i;
        this.refreshSelection();
    }

    private refreshSelection(): void {
        for (let i = 0; i < this.dots.length; i += 1) {
            const g = this.dotFills[i];
            const unlocked = i + 1 <= this.opts.unlocked;
            const on = i === this.selected;
            g.clear();
            if (on) {
                g.fillColor = Color.fromHEX(new Color(), TEAL);
                g.circle(0, 0, 20);
                g.fill();
                g.strokeColor = new Color(255, 250, 240, 255);
                g.lineWidth = 4;
                g.circle(0, 0, 26);
                g.stroke();
            } else if (unlocked) {
                g.fillColor = Color.fromHEX(new Color(), CORAL);
                g.circle(0, 0, 14);
                g.fill();
                g.strokeColor = new Color(255, 250, 240, 220);
                g.lineWidth = 3;
                g.circle(0, 0, 18);
                g.stroke();
            } else {
                g.fillColor = Color.fromHEX(new Color(), MUTED);
                g.circle(0, 0, 12);
                g.fill();
            }
        }
        const lv = this.opts.levels[this.selected];
        if (this.levelLabel && lv) {
            this.levelLabel.string = `第 ${this.selected + 1} 关 · ${lv.title}`;
        }
        if (this.startLabel) {
            this.startLabel.string = this.selected === 0 ? '开 始 游 戏' : `进 入 第 ${this.selected + 1} 关`;
        }
    }

    private refreshSettings(): void {
        if (this.soundLabel) this.soundLabel.string = this.opts.sound ? '音效 开' : '音效 关';
        if (this.hapticLabel) this.hapticLabel.string = this.opts.haptic ? '震动 开' : '震动 关';
    }

    private showHelp(on: boolean): void {
        if (this.helpRoot) this.helpRoot.active = on;
    }

    private toast(text: string): void {
        if (!this.toastLabel || !this.toastNode) return;
        this.toastLabel.string = text;
        this.toastNode.active = true;
        this.toastT = 1.6;
        Tween.stopAllByTarget(this.toastNode);
        this.toastNode.setScale(1, 1, 1);
        tween(this.toastNode).to(0.12, { scale: new Vec3(1.04, 1.04, 1) }).to(0.12, { scale: new Vec3(1, 1, 1) }).start();
    }

    // ---------- 小工具 ----------

    private newNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.setParent(parent);
        return n;
    }

    private label(text: string, size: number, color: string, parent: Node): Label {
        const node = this.newNode(`文本-${text}`, parent);
        const ut = node.addComponent(UITransform);
        ut.setContentSize(this.W - 80, size + 14);
        const l = node.addComponent(Label);
        l.string = text;
        l.fontSize = size;
        l.lineHeight = size + 8;
        l.color = Color.fromHEX(new Color(), color);
        l.horizontalAlign = Label.HorizontalAlign.CENTER;
        l.verticalAlign = Label.VerticalAlign.CENTER;
        l.overflow = Label.Overflow.NONE;
        return l;
    }

    private smallButton(text: string, onClick: () => void): { node: Node; label: Label } {
        const w = 108;
        const h = 68;
        const node = this.newNode(`小按钮-${text}`, this.node);
        node.addComponent(UITransform).setContentSize(w, h);
        const g = node.addComponent(Graphics) as Graphics;
        g.fillColor = new Color(243, 234, 211, 235);
        g.roundRect(-w / 2, -h / 2, w, h, h / 2);
        g.fill();
        g.strokeColor = Color.fromHEX(new Color(), BRASS);
        g.lineWidth = 3;
        g.stroke();
        const l = this.label(text, 22, INK, node);
        this.tappable(node, onClick, undefined, undefined);
        return { node, label: l };
    }

    /** 只接受“按下并抬起都在这块区域”的点击，避免滑动误触。 */
    private tappable(node: Node, onTap: () => void, onDown?: () => void, onUp?: () => void): void {
        let down = false;
        node.on(Node.EventType.TOUCH_START, () => { down = true; onDown?.(); }, this);
        node.on(Node.EventType.TOUCH_CANCEL, () => { down = false; onUp?.(); }, this);
        node.on(Node.EventType.TOUCH_END, () => {
            const hit = down;
            down = false;
            onUp?.();
            if (hit) onTap();
        }, this);
    }

    private pin(node: Node, x: number, y: number): void {
        node.setPosition(x, y, 0);
    }
}
