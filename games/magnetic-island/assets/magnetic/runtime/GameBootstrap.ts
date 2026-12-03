// 场景引导：按 LevelData 程序化生成浮岛场景，装配相机、输入与核心状态机。
// 视觉按设计稿 enamel-v1：浅蓝渐变天空、草岩浮岛、格构风机塔与三色铆钉搪瓷件。装饰从简，画面只突出可操作的东西。
import {
    _decorator, Camera, Color, Component, DirectionalLight, EffectAsset, Layers, Material, Mesh,
    MeshRenderer, Node, primitives, screen, utils, Vec3, Vec4, view,
} from 'cc';
import { createAssembly } from '../core/assembly';
import type { AssemblyState } from '../core/assembly';
import { validateLevel } from '../core/level-schema';
import type { LevelData, PartDef, PartKind } from '../core/level-types';
import { LEVELS } from '../levels';
import { FLOW_LEVELS } from '../levels/flow-levels';
import { SUCK_LEVELS } from '../levels/suck-levels';
import { SuckScene } from './suck/SuckScene';
import type { FlowLevelDef } from '../core/flow-types';
import type { SuckLevelDef } from '../core/suck-types';
import { FlowScene } from './flow/FlowScene';
import { Sfx } from './Sfx';
import { CameraRig } from './CameraRig';
import { ConnectionView } from './ConnectionView';
import { InputRouter } from './InputRouter';
import type { HitTarget } from './InputRouter';
import { PALETTE } from './palette';
import { PartView } from './PartView';
import { LevelController } from './LevelController';
import { HudController } from './HudController';
import { MagnetController } from './MagnetController';
import { InstallPreview } from './InstallPreview';
import { ActivationSequence } from './ActivationSequence';
import { GeometryBuilder } from './visual/geo-builder';

type IGeometry = primitives.IGeometry;
import { CYAN, ENAMEL, loadMaterials, makeMaterial, makeSkyTexture } from './visual/material-lib';
import type { MaterialLibrary } from './visual/material-lib';
import { ISLAND_RADIUS, TOWER_HEIGHT, enamelPanel, gear, latticeBeam, latticeTower, rotor, v } from './visual/model-kit';
import { GRASS_TOP_Y, buildGrassEdge, buildIslandTop, buildRimRivets, buildRockBase, buildTufts, machinePile } from './visual/island-kit';
import type { PileEnamel } from './visual/island-kit';
import { GoalProp } from './visual/goal-prop';

/** 可拆连接点的颜色：珊瑚红螺栓。全场景只有“可以点掉的东西”用这个颜色。 */
const BOLT = [0.95, 0.30, 0.18, 1] as [number, number, number, number];
/** 进关时的失控演出时长（秒）：风叶乱转，告诉玩家“这里坏了”。 */
const OUT_OF_CONTROL_SECONDS = 2.4;

const { ccclass, property } = _decorator;

type V3 = [number, number, number];
interface LevelLayout {
    parts: Record<string, V3>;
    sockets: Record<string, V3>;
    world: V3;
    anchors: Set<string>;
}

/** 竖屏取景：布局沿 X 压缩，岛体保持圆形，构图与设计稿一致。 */
const LAYOUT_X_SCALE = 0.72;
/** 风机塔中心（岛面后排，构图中心）。 */
const TOWER_CENTER = v(0, GRASS_TOP_Y, -0.9);
const HIT_RADIUS: Record<PartKind, number> = { panel: 0.8, beam: 0.9, gear: 0.6, weight: 0.5 };

/** 确定性布局：锚定机体坐在塔基机器山上；依附件作为“外壳”悬浮在塔身前方；散件在岛面前沿；接口在草地上成行。 */
function layoutLevel(level: LevelData): LevelLayout {
    const parts: Record<string, V3> = {};
    const sockets: Record<string, V3> = {};
    const world: V3 = [0, GRASS_TOP_Y, 0];
    const anchors = new Set<string>();
    for (const c of level.connections) {
        if (c.a === 'world') anchors.add(c.b);
        if (c.b === 'world') anchors.add(c.a);
    }
    const anchorList = level.parts.filter((p) => anchors.has(p.id));
    anchorList.forEach((p, i) => {
        const angle = Math.PI + (i - (anchorList.length - 1) / 2) * 0.8;
        parts[p.id] = [TOWER_CENTER.x + 1.1 * Math.sin(angle) * LAYOUT_X_SCALE, GRASS_TOP_Y + 1.05, TOWER_CENTER.z + 1.1 * Math.cos(angle)];
    });
    // 从锚点广度优先，把有连接的零件放到宿主前方扇形区（避开塔身背后的盲区）。
    const kids = new Map<string, PartDef[]>();
    for (const p of level.parts) {
        const conn = level.connections.find((c) => c.a === p.id || c.b === p.id);
        if (!conn || anchors.has(p.id)) continue;
        const hostId = conn.a === p.id ? conn.b : conn.a;
        kids.set(hostId, [...(kids.get(hostId) ?? []), p]);
    }
    const placed = new Set(anchors);
    const siblingCount = new Map<string, number>();
    let progress = true;
    while (progress) {
        progress = false;
        for (const p of level.parts) {
            if (placed.has(p.id)) continue;
            const conn = level.connections.find(
                (c) => (c.a === p.id && placed.has(c.b)) || (c.b === p.id && placed.has(c.a)),
            );
            if (!conn) continue;
            const hostId = conn.a === p.id ? conn.b : conn.a;
            const host = parts[hostId] ?? world;
            const index = siblingCount.get(hostId) ?? 0;
            siblingCount.set(hostId, index + 1);
            const total = Math.max(1, (kids.get(hostId) ?? []).length);
            const spread = Math.min(150, total * 70);
            const angle = ((index - (total - 1) / 2) * spread) / Math.max(1, total - 1 || 1) * (Math.PI / 180);
            if (p.kind === 'beam') {
                parts[p.id] = [host[0] + 1.6 * Math.sin(angle) * LAYOUT_X_SCALE, GRASS_TOP_Y + 1.6 + index * 0.9, host[2] + 1.6 * Math.cos(angle)];
            } else {
                // 搪瓷外壳贴着塔身：原来放在塔前 2.1 米处，悬在半空读成“漂浮的板子”
                parts[p.id] = [
                    TOWER_CENTER.x + 0.98 * Math.sin(angle) * LAYOUT_X_SCALE,
                    GRASS_TOP_Y + 2.65 + (index % 2) * 0.75,
                    TOWER_CENTER.z + 0.98 * Math.cos(angle),
                ];
            }
            placed.add(p.id);
            progress = true;
        }
    }
    // 无连接散件：岛面前沿一字排开。
    const free = level.parts.filter((p) => !level.connections.some((c) => c.a === p.id || c.b === p.id));
    free.forEach((p, i) => {
        parts[p.id] = [(i - (free.length - 1) / 2) * 1.3 * LAYOUT_X_SCALE, GRASS_TOP_Y + 0.9, 2.0];
    });
    // 世界接口按目标分行排在组装区草地上；宿主接口贴着宿主。
    const socketGoal = new Map<string, number>();
    level.goals.forEach((goal, index) => {
        for (const id of goal.socketIds) socketGoal.set(id, index);
        if (goal.sourceSocketId) socketGoal.set(goal.sourceSocketId, index);
        if (goal.targetSocketId) socketGoal.set(goal.targetSocketId, index);
    });
    const rows = new Map<number, string[]>();
    for (const socket of level.sockets) {
        if (socket.host !== 'world') continue;
        const row = socketGoal.get(socket.id) ?? level.goals.length;
        rows.set(row, [...(rows.get(row) ?? []), socket.id]);
    }
    for (const [row, ids] of Array.from(rows.entries()).sort((a, b) => a[0] - b[0])) {
        ids.forEach((id, i) => {
            sockets[id] = [(i - (ids.length - 1) / 2) * 1.25 * LAYOUT_X_SCALE, GRASS_TOP_Y, 1.15 + row * 1.0];
        });
    }
    for (const socket of level.sockets) {
        if (socket.host === 'world') continue;
        const host = parts[socket.host] ?? world;
        sockets[socket.id] = [host[0], host[1] + 0.55, host[2] + 0.75];
    }
    return { parts, sockets, world, anchors };
}

@ccclass('GameBootstrap')
export class GameBootstrap extends Component {
    @property
    levelIndex = 0;

    /**
     * 内置 standard PBR effect 的场景引用。运行时按名称查表即可拿到，但构建器只会打包
     * 被资源引用的 effect，因此必须由场景序列化引用（main.scene 指向 builtin-standard）以确保进包。
     */
    @property(EffectAsset)
    standardEffect: EffectAsset | null = null;

    private readonly views = new Map<string, PartView>();
    private readonly markers = new Map<string, ConnectionView>();
    private readonly socketPositions = new Map<string, Vec3>();
    private readonly padMaterials = new Map<string, Material>();
    private rotorNode: Node | null = null;
    private rotorAngle = 0;
    private introTime = 0;
    private restored = false;
    private goal: GoalProp | null = null;
    /** 本关生成的所有节点（不含 HUD），换关/重绘时整体销毁。 */
    private generated: Node[] = [];
    private lib: MaterialLibrary | null = null;
    private rig: CameraRig | null = null;
    private router: InputRouter | null = null;
    private camera: Camera | null = null;
    private controller: LevelController | null = null;
    private hud: HudController | null = null;
    private magnet: MagnetController | null = null;
    private preview: InstallPreview | null = null;
    private sequence: ActivationSequence | null = null;
    private flow: FlowScene | null = null;
    private suck: SuckScene | null = null;
    private islandRoot: Node | null = null;
    private sfx: Sfx | null = null;
    private ready = false;

    async start(): Promise<void> {
        const effect = this.standardEffect ?? EffectAsset.get('builtin-standard');
        if (!effect) throw new Error('GameBootstrap 无法取得 builtin-standard effect（检查 main.scene 的 standardEffect 引用）');
        this.standardEffect = effect;
        const suckLevel = SUCK_LEVELS[this.levelIndex];
        if (suckLevel) { await this.startSuck(suckLevel, effect); return; }
        const flowLevel = FLOW_LEVELS[this.levelIndex];
        if (flowLevel) { await this.startFlow(flowLevel, effect); return; }
        this.controller = this.node.addComponent(LevelController);
        this.magnet = this.node.addComponent(MagnetController);
        this.preview = this.node.addComponent(InstallPreview);
        this.sequence = this.node.addComponent(ActivationSequence);
        this.goal = this.node.addComponent(GoalProp);
        this.hud = HudController.create(this.node.scene, {
            onTapConnection: (id) => this.controller?.onTapConnection(id),
            onUndo: () => this.controller?.undoLast(),
            onReset: () => this.controller?.resetLevel(),
            onToggleMode: () => this.controller?.toggleMode(),
            onNextLevel: () => this.nextLevel(),
        });
        this.setupInput();
        this.lib = await loadMaterials(effect);
        this.buildEnvironment();
        this.buildIsland();
        this.ready = true;
        this.loadLevel(this.levelIndex);
        // 调试钩子：供模拟器自动化验证读取状态与屏幕坐标（不参与玩法）
        (globalThis as unknown as { __magnetic: unknown }).__magnetic = {
            controller: this.controller,
            bootstrap: this,
            camera: this.node.scene.getChildByName('Main Camera')?.getComponent(Camera) ?? null,
            views: this.views,
            markers: this.markers,
            // 调试：按物理像素坐标查询命中结果，用于排查“点了没反应”
            pickAt: (x: number, y: number) => {
                const picked = (this.router as unknown as { pick: (x: number, y: number) => { target: { id: string } | null; kind: string } }).pick(x, y);
                return picked.target ? { id: picked.target.id, kind: picked.kind } : { id: null, kind: picked.kind };
            },
            lastTouch: () => this.router?.debugLast ?? null,
        };
    }

    // ---------- 磁力吞噬：新玩法分支 ----------

    /** 磁力吞噬关卡：只建天空、岛与磁核，岛上的可吸物由 SuckScene 铺。 */
    private async startSuck(level: SuckLevelDef, effect: EffectAsset): Promise<void> {
        this.hud = HudController.create(this.node.scene, {
            onTapConnection: () => {},
            onUndo: () => {},
            onReset: () => this.restartSuck(),
            onToggleMode: () => {},
            onNextLevel: () => this.restartSuck(),
        });
        this.hud.setFlowMode();
        this.setupCamera('suck');
        this.lib = await loadMaterials(effect);
        this.buildEnvironment();
        this.buildIsland('suck');
        this.ready = true;
        if (!this.sfx) this.sfx = Sfx.load(this.node);
        this.mountSuckScene(level);
        (globalThis as unknown as { __magnetic: unknown }).__magnetic = {
            bootstrap: this,
            camera: this.camera,
            suck: () => this.suck,
            state: () => this.suck?.debugState() ?? null,
            move: (x: number, z: number) => this.suck?.debugMove(x, z),
            vacuum: () => this.suck?.debugVacuum() ?? 0,
            sink: () => this.suck?.debugSink(),
            restart: () => this.restartSuck(),
            setLevel: (index: number) => { this.levelIndex = index; this.restartSuck(); },
        };
    }

    private mountSuckScene(level: SuckLevelDef): void {
        if (!this.lib || !this.camera) return;
        if (!this.suck) this.suck = this.node.addComponent(SuckScene);
        this.suck.begin(level, this.lib, this.camera, this.node, {
            goal: (t) => this.hud?.setGoal(t),
            progress: (t) => this.hud?.setProgress(t),
            hint: (t) => this.hud?.setHint(t),
            result: (title, body) => this.hud?.showResult(title, body, false),
        }, this.sfx ?? undefined, this.islandRoot);
    }

    private restartSuck(): void {
        const level = SUCK_LEVELS[this.levelIndex];
        if (!level) return;
        this.hud?.hideResult();
        this.suck?.dispose();
        this.mountSuckScene(level);
    }

    // ---------- 磁极机关：新玩法分支 ----------

    /** 磁极机关关卡：不建旧零件与接口，只建天空、岛与塔，再交给 FlowScene 编排。 */
    private async startFlow(level: FlowLevelDef, effect: EffectAsset): Promise<void> {
        this.hud = HudController.create(this.node.scene, {
            onTapConnection: () => {},
            onUndo: () => {},
            onReset: () => this.restartFlow(),
            onToggleMode: () => {},
            onNextLevel: () => this.restartFlow(),
        });
        this.hud.setFlowMode();
        this.setupCamera();
        this.lib = await loadMaterials(effect);
        this.buildEnvironment();
        this.buildIsland();
        this.ready = true;
        if (!this.sfx) this.sfx = Sfx.load(this.node);
        this.mountFlowScene(level);
        (globalThis as unknown as { __magnetic: unknown }).__magnetic = {
            bootstrap: this,
            camera: this.camera,
            flow: () => this.flow,
            state: () => this.flow?.debugState() ?? null,
            turn: (ringId: string, tier: number) => this.flow?.debugTurn(ringId, tier),
            setLevel: (index: number) => { this.levelIndex = index; this.restartFlow(); },
        };
    }

    private mountFlowScene(level: FlowLevelDef): void {
        if (!this.lib || !this.camera) return;
        this.hud?.setGoal(level.brief);
        this.hud?.hideResult();
        if (!this.flow) this.flow = this.node.addComponent(FlowScene);
        const scene = this.flow;
        scene.begin(
            level, this.lib, this.camera, this.node,
            (progress, hint) => { this.hud?.setProgress(progress); this.hud?.setHint(hint); },
            () => {
                this.hud?.setProgress('●●●');
                this.hud?.setHint('');
                this.hud?.showResult('通路打通', '运输车已经到对岸', false);
            },
            this.sfx ?? undefined,
        );
    }

    private restartFlow(): void {
        const level = FLOW_LEVELS[this.levelIndex];
        if (!level) return;
        this.flow?.dispose();
        this.mountFlowScene(level);
    }

    update(dt: number): void {
        if (!this.ready) return;
        if (this.introTime > 0) {            // 失控演出：风叶忽快忽慢、时而倒转；结束后恢复匀速
            this.introTime -= dt;
            const t = this.introTime;
            this.rotorAngle += dt * (Math.sin(t * 9) > 0 ? 95 : -55);
        } else {
            this.rotorAngle -= dt * (this.restored ? 42 : 26);
        }
        this.rotorNode?.setRotationFromEuler(0, 0, this.rotorAngle);
        this.syncBeacons();
    }

    /** 把当前可拆的连接点投影到界面层，画成不会被遮挡的标记。 */
    private syncBeacons(): void {
        if (!this.hud || !this.camera) return;
        const visible = view.getVisibleSize();
        const size = screen.windowSize;
        const points: Array<{ id: string; x: number; y: number }> = [];
        // 演出/动画进行中不显示标记，避免盖在通关画面上
        for (const id of this.controller?.state?.busy ? [] : (this.controller?.detachableNow() ?? [])) {
            const marker = this.markers.get(id);
            if (!marker) continue;
            const s = this.camera.worldToScreen(marker.node.worldPosition);
            points.push({ id, x: (s.x / size.width - 0.5) * visible.width, y: (s.y / size.height - 0.5) * visible.height });
        }
        this.hud.syncBeacons(points);
    }

    /** 磁力状态由零件自身的青光表达；岛上不再有光带（保留接口供关卡控制器调用）。 */
    setMagnetActive(_active: boolean): void {}

    /** 通关后风机恢复运转（由关卡控制器在演出开始时调用）。 */
    setRestored(restored: boolean): void { this.restored = restored; }

    /** 加载关卡：清掉上一关节点，按初始状态渲染并重新绑定控制器。 */
    loadLevel(index: number): void {
        const level = LEVELS[((index % LEVELS.length) + LEVELS.length) % LEVELS.length];
        const errors = validateLevel(level);
        if (errors.length) throw new Error(`关卡 ${level.id} 校验失败：${errors.join('；')}`);
        this.render(createAssembly(level));
    }

    private nextLevel(): void {
        if (!this.controller) return;
        this.controller.prepareNextLevel();
        this.levelIndex = (this.levelIndex + 1) % LEVELS.length;
        this.loadLevel(this.levelIndex);
    }

    /** 按 AssemblyState 重建本关全部场景节点（初始加载、撤销、重开共用）。 */
    private render(state: AssemblyState): void {
        this.clearGenerated();
        const level = state.level;
        const layout = layoutLevel(level);
        this.introTime = this.restored ? 0 : OUT_OF_CONTROL_SECONDS;
        this.restored = false;
        level.parts.forEach((part, index) => {
            const installed = state.installed.find((i) => i.partId === part.id);
            const base = layout.parts[part.id];
            const position: V3 = installed ? layout.sockets[installed.socketId] : base;
            this.buildPart(part, index, position, layout.anchors.has(part.id));
        });
        for (const socket of level.sockets) this.buildSocketPad(socket, layout.sockets[socket.id]);
        this.buildDropHalo();
        if (this.goal && this.lib) {
            const propRoot = this.goal.configure(level, this.lib, this.socketPositions, this.node);
            this.generated.push(propRoot);
        }
        this.setMagnetActive(Object.values(state.status).some((st) => st === 'detached' || st === 'carried'));
        const markerParts = new Set<string>();
        for (const conn of level.connections) {
            if (!conn.detachable || state.detachedConnections.includes(conn.id)) continue;
            // 标记长在“要拆走的那个零件”上，而不是连接线的中点上：
            // 塔身上多个接口挨得很近时，长在零件上的红点不会挤成一团，玩家也能一眼看出点的是哪件。
            const partId = layout.anchors.has(conn.a) ? conn.b : conn.a;
            if (markerParts.has(partId)) continue; // 一个零件有多条可拆连接时，只保留一颗
            markerParts.add(partId);
            const p = layout.parts[partId];
            this.buildConnectionMarker(conn.id, new Vec3(p[0], p[1] + 0.36, p[2]));
        }
        // 状态同步：detached/carried 抬起并亮辉光，repelled 变暗
        for (const [id, view] of this.views) {
            const status = state.status[id];
            if (status === 'detached' || status === 'carried') view.node.setPosition(view.node.position.x, view.node.position.y + 0.55, view.node.position.z);
            view.setStatus(status);
            if (state.repelled.includes(id)) view.setRepelled(true);
        }
        this.setupCamera();
        this.magnet?.bind(this.views);
        this.preview && this.registerPads();
        this.sequence?.configure(this.node.scene.getChildByName('Main Light')?.getComponent(DirectionalLight) ?? null, this.views, this.padMaterials);
        if (this.controller && this.hud && this.magnet && this.preview && this.sequence) {
            this.controller.bind(level, {
                level,
                views: this.views,
                markers: this.markers,
                socketPositions: this.socketPositions,
                goal: this.goal,
                setMagnetActive: (active) => this.setMagnetActive(active),
                setRestored: (restored) => this.setRestored(restored),
                padMaterials: this.padMaterials,
                hud: this.hud,
                magnet: this.magnet,
                preview: this.preview,
                sequence: this.sequence,
                rerender: (next) => this.render(next),
            });
        }
    }

    private registerPads(): void {
        this.preview?.clear();
        for (const [id, position] of this.socketPositions) {
            const pad = this.generated.find((n) => n.name === `接口-${id}`);
            if (pad) this.preview?.register(id, pad, position);
        }
    }

    private clearGenerated(): void {
        for (const node of this.generated) { node.removeFromParent(); node.destroy(); }
        this.generated = [];
        this.views.clear();
        this.markers.clear();
        this.socketPositions.clear();
        this.padMaterials.clear();
        if (this.rig) { this.rig.destroy(); this.rig = null; }
    }

    private track<T extends Node>(node: T): T {
        this.generated.push(node);
        return node;
    }

    private addMeshNode(parent: Node, name: string, mesh: Mesh, material: Material, shadows = true): MeshRenderer {
        const node = new Node(name);
        node.layer = Layers.Enum.DEFAULT;
        node.setParent(parent);
        const renderer = node.addComponent(MeshRenderer);
        renderer.mesh = mesh;
        renderer.setMaterial(material, 0);
        if (shadows) { renderer.shadowCastingMode = 1; renderer.receiveShadow = 1; }
        return renderer;
    }

    // ---------- 环境：天空、光照、阴影 ----------

    private buildEnvironment(): void {
        const scene = this.node.scene;
        const lib = this.lib as MaterialLibrary;
        const camera = scene.getChildByName('Main Camera')?.getComponent(Camera);
        if (camera) {
            camera.clearFlags = Camera.ClearFlag.SOLID_COLOR;
            camera.clearColor = Color.fromHEX(new Color(), '#9fd0f5');
            camera.visibility = Layers.Enum.DEFAULT;
        }
        const light = scene.getChildByName('Main Light')?.getComponent(DirectionalLight);
        if (light) {
            // 暖阳从右前上方照入，带柔和阴影
            light.node.setRotationFromEuler(-52, 28, 0);
            light.color = Color.fromHEX(new Color(), '#fff0d8');
            light.illuminance = 75000;
            light.shadowEnabled = true;
            light.shadowPcf = 2; // Shadows.PCFType.SOFT
            light.shadowDistance = 18; // 收紧阴影范围，影子更清晰
            light.shadowBias = 0.0005;
        }
        const ambient = scene.globals.ambient;
        ambient.skyColor = new Vec4(0.58, 0.76, 1.0, 1);
        ambient.groundAlbedo = new Vec4(0.47, 0.41, 0.31, 1);
        ambient.skyIllum = 18000;
        // 天空球：运行时渐变贴图自发光，负缩放翻面
        const sky = new Node('天空');
        sky.layer = Layers.Enum.DEFAULT;
        sky.setParent(scene);
        const skyMat = makeMaterial(this.standardEffect as EffectAsset, { USE_EMISSIVE_MAP: true });
        skyMat.setProperty('mainColor', new Vec4(0, 0, 0, 1));
        skyMat.setProperty('emissive', new Vec4(1, 1, 1, 1));
        skyMat.setProperty('emissiveScale', new Vec3(1, 1, 1));
        skyMat.setProperty('emissiveMap', makeSkyTexture());
        const skyMr = sky.addComponent(MeshRenderer) as MeshRenderer;
        skyMr.mesh = utils.createMesh(primitives.sphere(90, { segments: 32 }));
        skyMr.material = skyMat;
        sky.setScale(-1, -1, -1);
        void lib;
    }

    // ---------- 岛体：草顶、岩石锥底、草丛、小花、塔基底座、穹顶小屋、风机塔 ----------

    private buildIsland(mode: 'legacy' | 'suck' = 'legacy'): Node {
        const lib = this.lib as MaterialLibrary;
        const island = new Node('浮岛');
        island.layer = Layers.Enum.DEFAULT;
        island.setParent(this.node);
        this.addMeshNode(island, '草顶', buildIslandTop(), lib.grass()).node.setPosition(0, 0, 0);
        this.addMeshNode(island, '岩石底', buildRockBase(), lib.stone());
        // 断桥走廊（草地前沿 z≈1.15）不放草丛和小花，桥面、运输车和接口要一眼看清
        const offBridge = (x: number, z: number): boolean => mode === 'legacy'
            ? Math.abs(z - 1.15) < 0.7 && Math.abs(x) < ISLAND_RADIUS
            : Math.hypot(x, z) < 2.85; // 吞噬玩法：中间是玩法区，草只留在岛缘，不然会把小件埋掉
        this.addMeshNode(island, '草顶圆边', buildGrassEdge(), lib.grass(), false);
        this.addMeshNode(island, '草丛', buildTufts(mode === 'suck' ? 26 : 28, offBridge), lib.tuft(), false);
        // 黄铜岛缘
        const rimB = new GeometryBuilder();
        rimB.add({ geometry: primitiveTorus(ISLAND_RADIUS * 0.99, 0.07), position: v(0, GRASS_TOP_Y - 0.02, 0) });
        this.addMeshNode(island, '黄铜岛缘', rimB.build(), lib.brass(8));
        this.addMeshNode(island, '岛缘铆钉', buildRimRivets(), lib.brass(1), false);
        if (mode === 'suck') { this.islandRoot = island; return island; } // 吞噬玩法的塔由关卡数据提供，不能是一整块
        // 塔基底座（三块大搪瓷箱）+ 风机塔：静态装饰，合并成少量 Mesh
        const brass = new GeometryBuilder();
        const pile: PileEnamel = { cream: new GeometryBuilder(), teal: new GeometryBuilder(), coral: new GeometryBuilder() };
        const dim = new GeometryBuilder();
        machinePile(dim, pile, v(TOWER_CENTER.x, GRASS_TOP_Y, TOWER_CENTER.z), 2.0);
        latticeTower(brass, TOWER_HEIGHT, 0.68, 0.42); // 塔脚收窄：立柱不再斜插到前沿的接口上
        this.addMeshNode(island, '塔基底座-黄铜', dim.build(), lib.brass(2));
        this.addMeshNode(island, '风机塔', brass.build(), lib.brass(2));
        this.addMeshNode(island, '塔基底座-奶油', pile.cream.build(), lib.enamel(ENAMEL.cream));
        this.addMeshNode(island, '塔基底座-青', pile.teal.build(), lib.enamel(ENAMEL.teal));
        this.addMeshNode(island, '塔基底座-珊瑚', pile.coral.build(), lib.enamel(ENAMEL.coral));
        // 叶轮：单独节点，运行时旋转
        this.rotorNode = new Node('叶轮');
        this.rotorNode.layer = Layers.Enum.DEFAULT;
        this.rotorNode.setParent(island);
        this.rotorNode.setPosition(TOWER_CENTER.x, TOWER_CENTER.y + TOWER_HEIGHT + 0.75, TOWER_CENTER.z + 0.45);
        const rb = new GeometryBuilder(); const re = new GeometryBuilder();
        rotor(rb, re, 2.1);
        this.addMeshNode(this.rotorNode, '叶轮-黄铜', rb.build(), lib.brass(1));
        this.addMeshNode(this.rotorNode, '叶轮-帆', re.build(), lib.enamel(ENAMEL.cream));
        this.islandRoot = island;
        return island;
    }

    // ---------- 零件 / 接口 / 连接标记 ----------

    private buildPart(part: PartDef, index: number, position: V3, isAnchor: boolean): void {
        const lib = this.lib as MaterialLibrary;
        const root = this.track(new Node(`零件-${part.id}`));
        root.layer = Layers.Enum.DEFAULT;
        root.setParent(this.node);
        root.setPosition(position[0], position[1], position[2]);
        const brass = new GeometryBuilder();
        const enamelColors: Array<[number, number, number, number]> = [ENAMEL.teal, ENAMEL.cream, ENAMEL.coral];
        const enamelMat = lib.enamel(enamelColors[index % enamelColors.length]);
        // 网格放在 body 子节点下：拆下后的浮动动画作用在 body 上，根节点坐标只由拖动与安装动画修改
        const bodyNode = new Node('body');
        bodyNode.layer = Layers.Enum.DEFAULT;
        bodyNode.setParent(root);
        let glowMats: Material[] = [];
        let body: MeshRenderer | null = null;
        const add = (name: string, mesh: Mesh, mat: Material): MeshRenderer => {
            const r = this.addMeshNode(bodyNode, name, mesh, mat);
            if (!body) body = r;
            return r;
        };
        if (isAnchor) {
            // 锚定机体：黄铜机箱 + 正面铆钉搪瓷板
            const eb = new GeometryBuilder();
            brass.add({ geometry: primitiveBox(1.15, 0.85, 0.85) });
            enamelPanel(brass, eb, 0.95, 0.68);
            glowMats = [lib.brass(1, part.id)];
            add('机箱', brass.build(), glowMats[0]);
            add('面板', eb.build(), enamelMat);
            glowMats.push(enamelMat);
        } else if (part.kind === 'gear') {
            gear(brass, 0.48, 12);
            glowMats = [lib.brass(1, part.id)];
            add('齿轮', brass.build(), glowMats[0]);
        } else if (part.kind === 'weight') {
            brass.add({ geometry: primitiveCyl(0.26, 0.3, 0.5) });
            brass.add({ geometry: primitiveTorus(0.16, 0.05), position: v(0, 0.3, 0) });
            glowMats = [lib.brass(1, part.id)];
            add('配重', brass.build(), glowMats[0]);
        } else if (part.kind === 'panel') {
            const eb = new GeometryBuilder();
            enamelPanel(brass, eb, 1.2, 0.85);
            const frameMat = lib.brass(1, part.id);
            glowMats = [frameMat, enamelMat];
            add('边框', brass.build(), frameMat);
            add('板面', eb.build(), enamelMat);
        } else {
            latticeBeam(brass, 1.9, 0.42, 0.26);
            glowMats = [lib.brass(1, part.id)];
            add('格构梁', brass.build(), glowMats[0]);
        }
        const view = root.addComponent(PartView);
        view.bind(part.id, body as MeshRenderer, glowMats, isAnchor ? 1.0 : HIT_RADIUS[part.kind]);
        this.views.set(part.id, view);
    }

    /**
     * 落点光环：拖动零件时，在“零件自身高度”的最近接口处亮一个大圆环。
     * 接口在地面、零件在空中，玩家看不清脚下的落点；把环提到同一高度就能直接对上。
     */
    private buildDropHalo(): void {
        const lib = this.lib;
        if (!lib) return;
        const halo = this.track(new Node('落点光环'));
        halo.layer = Layers.Enum.DEFAULT;
        halo.setParent(this.node);
        const g = new GeometryBuilder();
        g.add({ geometry: primitiveTorus(0.5, 0.05) });
        this.addMeshNode(halo, '环', g.build(), lib.glow(CYAN, 1.0), false);
        halo.active = false;
        this.preview?.bindHalo(halo);
    }

    private buildSocketPad(socket: LevelData['sockets'][number], position: V3): void {
        const socketId = socket.id;
        const pad = this.track(new Node(`接口-${socketId}`));
        pad.layer = Layers.Enum.DEFAULT;
        pad.setParent(this.node);
        pad.setPosition(position[0], position[1] + 0.04, position[2]);
        const lib = this.lib as MaterialLibrary;
        // 黄铜底环 + 青色发光内环
        const base = new GeometryBuilder();
        base.add({ geometry: primitiveCyl(0.5, 0.56, 0.08, 28) });
        this.addMeshNode(pad, '底座', base.build(), lib.brass(2));
        // 不能放东西的接口（电源起点/终点）只是黄铜座，不做青色圆环，避免被当成可安装位置
        if (socket.accepts.length === 0) { this.socketPositions.set(socketId, new Vec3(position[0], position[1] + 0.2, position[2])); return; }
        // 待机时圆环很暗：拖动零件时才亮起放大，平时不和其它东西抢视线
        const material = lib.glow(CYAN, 0.22);
        this.padMaterials.set(socketId, material);
        const ring = new GeometryBuilder();
        ring.add({ geometry: primitiveTorus(0.42, 0.06) });
        // 环内一层薄薄的青色底片：读成“嵌在地面的插座”，而不是一个悬空的线圈
        const disc = new GeometryBuilder();
        disc.add({ geometry: primitiveCyl(0.2, 0.2, 0.02, 28), position: v(0, 0.045, 0) });
        this.addMeshNode(pad, '底片', disc.build(), material, false);
        const ringNode = this.addMeshNode(pad, '环', ring.build(), material, false).node;
        ringNode.setPosition(0, 0.07, 0);
        this.socketPositions.set(socketId, new Vec3(position[0], position[1] + 0.2, position[2]));
    }

    private buildConnectionMarker(connectionId: string, position: Vec3): void {
        const node = this.track(new Node(`连接-${connectionId}`));
        node.layer = Layers.Enum.DEFAULT;
        node.setParent(this.node);
        const lib = this.lib as MaterialLibrary;
        // 标记本身画在界面层（见 syncBeacons），这里只保留一个世界坐标锚点；场景内不再放模型，避免被遮挡
        void lib;
        const view = node.addComponent(ConnectionView);
        view.bind(connectionId, position);
        this.markers.set(connectionId, view);
    }

    // ---------- 相机与输入 ----------

    private setupCamera(mode: 'legacy' | 'suck' = 'legacy'): void {
        const cameraNode = this.node.scene.getChildByName('Main Camera');
        if (!cameraNode) throw new Error('场景缺少 Main Camera 节点');
        const camera = cameraNode.getComponent(Camera);
        this.camera = camera;
        const rig = this.node.addComponent(CameraRig);
        rig.bind(cameraNode, camera);
        // 构图按设计稿：岛体落在画面下 1/3，塔身占据中上部，上方留白给天空
        // 取景：叶轮顶端落在顶部文字下方，岛底落在提示文字上方，断桥一行不被按钮遮挡
        if (mode === 'suck') {
            // 吞噬玩法没有高塔要装：焦点压在岛面上，岛占满画面中段
            rig.focus(new Vec3(0, 0.45, 0), ISLAND_RADIUS + 0.25, ISLAND_RADIUS + 0.05, 1.0);
        } else {
            rig.focus(new Vec3(0, 3.25, 0.5), ISLAND_RADIUS + 0.15, ISLAND_RADIUS + 0.6, 3.3);
        }
        this.rig = rig;
    }

    private setupInput(): void {
        const cameraNode = this.node.scene.getChildByName('Main Camera');
        const camera = cameraNode?.getComponent(Camera);
        if (!camera) throw new Error('相机未就绪');
        const router = this.node.addComponent(InputRouter);
        this.router = router;
        router.configure({
            camera,
            busy: () => !this.ready || (this.controller?.state?.busy ?? true),
            setCameraLocked: (locked) => { if (this.rig) { if (locked) this.rig.lock(); else this.rig.unlock(); } },
            parts: (): HitTarget[] => (this.controller?.draggableParts() ?? []).map((id) => {
                const view = this.views.get(id);
                const center = new Vec3();
                view?.node.getWorldPosition(center);
                return { id, center, radius: view?.hitRadius ?? 0.6 };
            }),
            connections: (): HitTarget[] => (this.controller?.detachableNow() ?? []).flatMap((id) => {
                const marker = this.markers.get(id);
                if (!marker) return []; // 同一零件的多个连接只保留一颗标记
                const center = new Vec3();
                marker.node.getWorldPosition(center);
                return [{ id, center, radius: marker.hitRadius }];
            }),
            blocked: (x, y) => this.hud?.containsPoint(x, y) ?? false,
            callbacks: {
                onTapConnection: (id) => this.controller?.onTapConnection(id),
                onDragPart: (id, delta) => this.controller?.onDragPart(id, delta),
                onDragEnd: (id) => this.controller?.onDragEnd(id),
                onTapPart: (id) => this.controller?.onTapPart(id),
                onRotateDelta: (dx) => this.rig?.rotateBy(dx),
                onRotateEnd: (flick) => this.rig?.endRotate(flick),
            },
        });
    }
}

// primitives 的薄封装：统一返回 IGeometry，避免在多处断言类型。
function primitiveBox(w: number, h: number, d: number): IGeometry { return primitives.box({ width: w, height: h, length: d }) as unknown as IGeometry; }
function primitiveCyl(rt: number, rb: number, h: number, seg = 16): IGeometry { return primitives.cylinder(rt, rb, h, { radialSegments: seg }); }
function primitiveSphere(r: number, seg = 12): IGeometry { return primitives.sphere(r, { segments: seg }); }
function primitiveTorus(r: number, t: number): IGeometry { return primitives.torus(r, t, { radialSegments: 8, tubularSegments: 40 }); }
