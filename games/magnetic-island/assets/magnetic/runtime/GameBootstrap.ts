// 场景引导：按 LevelData 程序化生成浮岛场景，装配相机、输入与核心状态机。
// 视觉按设计稿 enamel-v1：浅蓝渐变天空、草岩浮岛、黄铜机器山与格构风机塔、三色铆钉搪瓷件、青色磁力光带。
import {
    _decorator, Camera, Color, Component, DirectionalLight, EffectAsset, Layers, Material, Mesh,
    MeshRenderer, Node, primitives, screen, utils, Vec3, Vec4, view,
} from 'cc';
import { createAssembly } from '../core/assembly';
import type { AssemblyState } from '../core/assembly';
import { validateLevel } from '../core/level-schema';
import type { LevelData, PartDef, PartKind } from '../core/level-types';
import { LEVELS } from '../levels';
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
import { ISLAND_RADIUS, TOWER_HEIGHT, clock, enamelPanel, gear, house, latticeBeam, latticeTower, rotor, v } from './visual/model-kit';
import { GRASS_TOP_Y, buildFloatingRocks, buildFlowers, buildIslandTop, buildRockBase, buildSwirl, buildTufts, machinePile } from './visual/island-kit';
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
                parts[p.id] = [
                    TOWER_CENTER.x + 2.1 * Math.sin(angle) * LAYOUT_X_SCALE,
                    GRASS_TOP_Y + 3.1 + (index % 2) * 0.9,
                    TOWER_CENTER.z + 2.1 * Math.cos(angle),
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
    private readonly swirls: Node[] = [];
    private rotorNode: Node | null = null;
    private rotorAngle = 0;
    private readonly swirlStarts: number[] = [];
    private introTime = 0;
    private restored = false;
    private goal: GoalProp | null = null;
    /** 本关生成的所有节点（不含 HUD），换关/重绘时整体销毁。 */
    private generated: Node[] = [];
    private lib: MaterialLibrary | null = null;
    private rig: CameraRig | null = null;
    private camera: Camera | null = null;
    private controller: LevelController | null = null;
    private hud: HudController | null = null;
    private magnet: MagnetController | null = null;
    private preview: InstallPreview | null = null;
    private sequence: ActivationSequence | null = null;
    private ready = false;

    async start(): Promise<void> {
        const effect = this.standardEffect ?? EffectAsset.get('builtin-standard');
        if (!effect) throw new Error('GameBootstrap 无法取得 builtin-standard effect（检查 main.scene 的 standardEffect 引用）');
        this.standardEffect = effect;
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
            onActivate: () => this.controller?.activate(),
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
        };
    }

    update(dt: number): void {
        if (!this.ready) return;
        if (this.introTime > 0) {
            // 失控演出：风叶忽快忽慢、时而倒转；结束后恢复匀速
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

    /** 场景里有被拆下的零件时才显示磁力光带：青色只代表“磁力正在起作用”，平时不占画面。 */
    setMagnetActive(active: boolean): void {
        for (const node of this.swirls) node.active = active;
    }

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
        if (this.goal && this.lib) {
            const propRoot = this.goal.configure(level, this.lib, this.socketPositions, this.node);
            this.generated.push(propRoot);
        }
        this.setMagnetActive(Object.values(state.status).some((st) => st === 'detached' || st === 'carried'));
        for (const conn of level.connections) {
            if (!conn.detachable || state.detachedConnections.includes(conn.id)) continue;
            // 标记放在连接线靠近非锚定端的一侧，避免落在锚定机体内部被遮住
            const [pa, pb] = layout.anchors.has(conn.a) ? [conn.a, conn.b] : [conn.b, conn.a];
            const a = this.endpointPosition(pa, layout);
            const b = this.endpointPosition(pb, layout);
            this.buildConnectionMarker(conn.id, a.lerp(b, 0.8).add3f(0, 0.1, 0));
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

    private endpointPosition(ref: string, layout: LevelLayout): Vec3 {
        const p = ref === 'world' ? layout.world : layout.parts[ref];
        return new Vec3(p[0], p[1], p[2]);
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
            light.shadowDistance = 40;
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

    // ---------- 岛体：草顶、岩石锥底、草丛、小花、漂浮小石、磁力光带 ----------

    private buildIsland(): void {
        const lib = this.lib as MaterialLibrary;
        const island = new Node('浮岛');
        island.layer = Layers.Enum.DEFAULT;
        island.setParent(this.node);
        this.addMeshNode(island, '草顶', buildIslandTop(), lib.grass()).node.setPosition(0, 0, 0);
        this.addMeshNode(island, '岩石底', buildRockBase(), lib.rock());
        // 断桥走廊（草地前沿 z≈1.15）不放草丛和小花，桥面、运输车和接口要一眼看清
        const offBridge = (x: number, z: number): boolean => Math.abs(z - 1.15) < 0.7 && Math.abs(x) < ISLAND_RADIUS;
        this.addMeshNode(island, '草丛', buildTufts(220, offBridge), lib.tuft(), false);
        this.addMeshNode(island, '小花', buildFlowers(70, offBridge), lib.flat([1, 1, 1, 1]), false);
        // 黄铜岛缘
        const rimB = new GeometryBuilder();
        rimB.add({ geometry: primitiveTorus(ISLAND_RADIUS * 0.99, 0.07), position: v(0, GRASS_TOP_Y - 0.02, 0) });
        this.addMeshNode(island, '黄铜岛缘', rimB.build(), lib.brass(8));
        const rocks = buildFloatingRocks();
        this.addMeshNode(island, '漂浮小石-草', rocks.grass, lib.grass());
        this.addMeshNode(island, '漂浮小石-岩', rocks.rock, lib.rock());
        // 机器山 + 穹顶小屋 + 钟面 + 风机塔（静态装饰，合并成少量 Mesh）
        const brass = new GeometryBuilder();
        const cream = new GeometryBuilder();
        const ink = new GeometryBuilder();
        const pile: PileEnamel = { cream, teal: new GeometryBuilder(), coral: new GeometryBuilder() };
        // 机器山用更暗的背景黄铜、件数压到原来的三成：它是布景，不能和可拿的零件一样亮
        const dim = new GeometryBuilder();
        machinePile(dim, pile, v(TOWER_CENTER.x, GRASS_TOP_Y, TOWER_CENTER.z), 2.0, 34);
        // 穹顶小屋坐在机器山左侧，钟面嵌在机器山正面
        const housePos = v(-1.55, GRASS_TOP_Y, -0.1); const houseRot = v(0, 35, 0);
        brass.begin(housePos, houseRot); pile.teal.begin(housePos, houseRot);
        house(brass, pile.teal, 0.5);
        brass.end(); pile.teal.end();
        const clockPos = v(0.75, GRASS_TOP_Y + 0.95, TOWER_CENTER.z + 1.35);
        brass.begin(clockPos); cream.begin(clockPos); ink.begin(clockPos);
        clock(brass, cream, ink, 0.48);
        brass.end(); cream.end(); ink.end();
        latticeTower(brass, TOWER_HEIGHT, 0.95, 0.42);
        this.addMeshNode(island, '机器山-黄铜', dim.build(), lib.brassDim(2));
        this.addMeshNode(island, '机器山-黄铜', brass.build(), lib.brass(2));
        this.addMeshNode(island, '机器山-奶油', cream.build(), lib.enamel(ENAMEL.cream));
        this.addMeshNode(island, '机器山-青', pile.teal.build(), lib.enamel(ENAMEL.teal));
        this.addMeshNode(island, '机器山-珊瑚', pile.coral.build(), lib.enamel(ENAMEL.coral));
        this.addMeshNode(island, '钟面指针', ink.build(), lib.flat(ENAMEL.ink));
        // 叶轮：单独节点，运行时旋转
        this.rotorNode = new Node('叶轮');
        this.rotorNode.layer = Layers.Enum.DEFAULT;
        this.rotorNode.setParent(island);
        this.rotorNode.setPosition(TOWER_CENTER.x, TOWER_CENTER.y + TOWER_HEIGHT + 0.75, TOWER_CENTER.z + 0.45);
        const rb = new GeometryBuilder(); const re = new GeometryBuilder();
        rotor(rb, re, 2.1);
        this.addMeshNode(this.rotorNode, '叶轮-黄铜', rb.build(), lib.brass(1));
        this.addMeshNode(this.rotorNode, '叶轮-帆', re.build(), lib.enamel(ENAMEL.cream));
        // 青色磁力光带：两段弧环绕岛体，运行时反向旋转
        const glow = lib.glow(CYAN, 1.6);
        for (const [radius, y, arc, start] of [[ISLAND_RADIUS + 0.55, 1.3, 2.4, 20], [ISLAND_RADIUS + 1.05, 2.6, 1.9, 200]] as const) {
            const node = new Node('磁力光带');
            node.layer = Layers.Enum.DEFAULT;
            node.setParent(island);
            node.setRotationFromEuler(0, start, 8);
            this.addMeshNode(node, '环', buildSwirl(radius, 0.035, arc), glow, false);
            node.active = false;
            this.swirls.push(node);
        }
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
        const material = lib.glow(CYAN, 0.35);
        this.padMaterials.set(socketId, material);
        const ring = new GeometryBuilder();
        ring.add({ geometry: primitiveTorus(0.42, 0.06) });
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

    private setupCamera(): void {
        const cameraNode = this.node.scene.getChildByName('Main Camera');
        if (!cameraNode) throw new Error('场景缺少 Main Camera 节点');
        const camera = cameraNode.getComponent(Camera);
        this.camera = camera;
        const rig = this.node.addComponent(CameraRig);
        rig.bind(cameraNode, camera);
        // 构图按设计稿：岛体落在画面下 1/3，塔身占据中上部，上方留白给天空
        // 取景：叶轮顶端落在顶部文字下方，岛底落在提示文字上方，断桥一行不被按钮遮挡
        rig.focus(new Vec3(0, 3.6, 0.5), ISLAND_RADIUS + 0.15, ISLAND_RADIUS + 0.6, 3.3);
        this.rig = rig;
    }

    private setupInput(): void {
        const cameraNode = this.node.scene.getChildByName('Main Camera');
        const camera = cameraNode?.getComponent(Camera);
        if (!camera) throw new Error('相机未就绪');
        const router = this.node.addComponent(InputRouter);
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
            connections: (): HitTarget[] => (this.controller?.detachableNow() ?? []).map((id) => {
                const marker = this.markers.get(id);
                const center = new Vec3();
                marker?.node.getWorldPosition(center);
                return { id, center, radius: marker?.hitRadius ?? 0.4 };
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
