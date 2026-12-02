// 场景引导：按 LevelData 程序化生成浮岛场景，装配相机、输入与核心状态机。
import {
    _decorator, Camera, Color, Component, DirectionalLight, EffectAsset, Layers, Material, Mesh,
    MeshRenderer, Node, primitives, utils, Vec3,
} from 'cc';
import { createAssembly, detach, detachableConnections } from '../core/assembly';
import type { AssemblyState } from '../core/assembly';
import { attract } from '../core/magnet';
import { validateLevel } from '../core/level-schema';
import type { LevelData, PartDef, PartKind } from '../core/level-types';
import { LEVELS } from '../levels';
import { CameraRig } from './CameraRig';
import { ConnectionView } from './ConnectionView';
import { InputRouter } from './InputRouter';
import type { HitTarget } from './InputRouter';
import { PALETTE, partMaterial } from './palette';
import type { MaterialSpec } from './palette';
import { PartView } from './PartView';

const { ccclass, property } = _decorator;

type V3 = [number, number, number];
interface LevelLayout {
    parts: Record<string, V3>;
    sockets: Record<string, V3>;
    world: V3;
    anchors: Set<string>;
}

/** 确定性布局：锚定机体在后排圆环，依附件绕宿主展开，散件在前排，接口按目标分行。 */
function layoutLevel(level: LevelData): LevelLayout {
    const parts: Record<string, V3> = {};
    const sockets: Record<string, V3> = {};
    const world: V3 = [0, 0.3, 0];
    const anchors = new Set<string>();
    for (const c of level.connections) {
        if (c.a === 'world') anchors.add(c.b);
        if (c.b === 'world') anchors.add(c.a);
    }
    const anchorList = level.parts.filter((p) => anchors.has(p.id));
    anchorList.forEach((p, i) => {
        const angle = Math.PI + (i - (anchorList.length - 1) / 2) * 0.9;
        parts[p.id] = [1.7 * Math.sin(angle), 0.55, 1.7 * Math.cos(angle)];
    });
    // 从锚点广度优先，把有连接的零件绕宿主扇形展开。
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
            const host = parts[hostId];
            const index = siblingCount.get(hostId) ?? 0;
            siblingCount.set(hostId, index + 1);
            const angle = index * (Math.PI / 3) + Math.PI / 6;
            parts[p.id] = [host[0] + 1.25 * Math.sin(angle), host[1] + 0.35, host[2] + 1.25 * Math.cos(angle)];
            placed.add(p.id);
            progress = true;
        }
    }
    // 无连接散件：前排弧线。
    const free = level.parts.filter((p) => !level.connections.some((c) => c.a === p.id || c.b === p.id));
    free.forEach((p, i) => {
        const angle = (i - (free.length - 1) / 2) * 0.5;
        parts[p.id] = [3.3 * Math.sin(angle), 0.2, 3.3 * Math.cos(angle)];
    });
    // 世界接口按目标分行排在组装区；宿主接口贴着宿主。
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
            sockets[id] = [(i - (ids.length - 1) / 2) * 1.3, 0.06, 2.9 + row * 1.15];
        });
    }
    for (const socket of level.sockets) {
        if (socket.host === 'world') continue;
        const host = parts[socket.host] ?? world;
        sockets[socket.id] = [host[0], host[1] + 0.5, host[2] + 0.7];
    }
    for (const table of [parts, sockets]) {
        for (const id of Object.keys(table)) {
            const [x, y, z] = table[id];
            table[id] = [x * LAYOUT_X_SCALE, y, z];
        }
    }
    return { parts, sockets, world, anchors };
}

/** 岛面椭圆半径：Z 向按布局外沿，X 向按压缩比例。 */
function islandRadii(layout: LevelLayout): { rx: number; rz: number } {
    let reach = 1.5;
    for (const [x, , z] of [...Object.values(layout.parts), ...Object.values(layout.sockets)]) {
        reach = Math.max(reach, Math.hypot(x / LAYOUT_X_SCALE, z));
    }
    return { rx: (reach + 0.45) * LAYOUT_X_SCALE, rz: reach + 0.45 };
}

/** 材质统一使用 standard PBR；effect 由 GameBootstrap 注入（场景引用，确保构建打包）。 */
function makeMaterial(spec: MaterialSpec, effect: EffectAsset): Material {
    const mat = new Material();
    mat.initialize({ effectAsset: effect });
    mat.setProperty('mainColor', Color.fromHEX(new Color(), spec.color));
    mat.setProperty('metallic', spec.metalness);
    mat.setProperty('roughness', spec.roughness);
    if (spec.emissive) {
        mat.setProperty('emissive', Color.fromHEX(new Color(), spec.emissive));
        const glow = spec.emissiveIntensity ?? 1;
        mat.setProperty('emissiveScale', new Vec3(glow, glow, glow));
    }
    return mat;
}

const HIT_RADIUS: Record<PartKind, number> = { panel: 0.8, beam: 0.9, gear: 0.55, weight: 0.5 };
/** 竖屏取景：布局沿 X 压缩成纵向椭圆岛，把宽度让给水平视场极窄的竖屏。 */
const LAYOUT_X_SCALE = 0.72;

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

    private state: AssemblyState | null = null;
    private readonly views = new Map<string, PartView>();
    private readonly markers = new Map<string, ConnectionView>();
    private readonly meshes = new Map<string, Mesh>();
    private rig: CameraRig | null = null;

    start(): void {
        const effect = this.standardEffect ?? EffectAsset.get('builtin-standard');
        if (!effect) throw new Error('GameBootstrap 无法取得 builtin-standard effect（检查 main.scene 的 standardEffect 引用）');
        this.standardEffect = effect;
        this.build();
    }

    private build(): void {
        const level = LEVELS[((this.levelIndex % LEVELS.length) + LEVELS.length) % LEVELS.length];
        const errors = validateLevel(level);
        if (errors.length) throw new Error(`关卡 ${level.id} 校验失败：${errors.join('；')}`);
        this.state = createAssembly(level);
        const layout = layoutLevel(level);
        this.buildEnvironment();
        this.buildIsland(layout);
        level.parts.forEach((part, index) => {
            this.buildPart(part, index, layout.parts[part.id], layout.anchors.has(part.id));
        });
        for (const socket of level.sockets) this.buildSocketPad(layout.sockets[socket.id]);
        for (const conn of level.connections) {
            if (!conn.detachable) continue;
            // 标记放在连接线靠近非锚定端的一侧（70%），避免落在锚定机体内部被遮住
            const [pa, pb] = layout.anchors.has(conn.a) ? [conn.a, conn.b] : [conn.b, conn.a];
            const a = this.endpointPosition(pa, layout);
            const b = this.endpointPosition(pb, layout);
            const at = a.clone().lerp(b, 0.85).add3f(0, 0.14, 0);
            this.buildConnectionMarker(conn.id, at);
        }
        this.setupCamera(layout);
        this.setupInput(level);
    }

    private endpointPosition(ref: string, layout: LevelLayout): Vec3 {
        const p = ref === 'world' ? layout.world : layout.parts[ref];
        return new Vec3(p[0], p[1], p[2]);
    }

    private buildEnvironment(): void {
        const scene = this.node.scene;
        const cameraNode = scene.getChildByName('Main Camera');
        const camera = cameraNode?.getComponent(Camera);
        if (camera) {
            camera.clearFlags = Camera.ClearFlag.SOLID_COLOR;
            camera.clearColor = Color.fromHEX(new Color(), '#f7efdd');
            camera.visibility = Layers.Enum.DEFAULT;
        }
        const light = scene.getChildByName('Main Light')?.getComponent(DirectionalLight);
        if (light) {
            light.node.setRotationFromEuler(-42, 25, 0);
            light.color = Color.fromHEX(new Color(), '#fff1dc');
        }
    }

    private mesh(key: string, create: () => primitives.IGeometry): Mesh {
        let cached = this.meshes.get(key);
        if (!cached) {
            cached = utils.createMesh(create());
            this.meshes.set(key, cached);
        }
        return cached;
    }

    private addMeshNode(parent: Node, name: string, mesh: Mesh, material: Material): MeshRenderer {
        const node = new Node(name);
        node.layer = Layers.Enum.DEFAULT;
        node.setParent(parent);
        const renderer = node.addComponent(MeshRenderer);
        renderer.mesh = mesh;
        renderer.setMaterial(material, 0);
        return renderer;
    }

    private material(spec: MaterialSpec): Material {
        return makeMaterial(spec, this.standardEffect as EffectAsset);
    }

    private buildIsland(layout: LevelLayout): void {
        const island = new Node('浮岛基座');
        island.setParent(this.node);
        // 椭圆岛：X 向按压缩比例缩放节点，半径跟随布局外沿
        const { rx, rz } = islandRadii(layout);
        const base = this.mesh(`island-base-${rz.toFixed(2)}`, () => primitives.cylinder(rz, rz * 0.82, 0.8, { radialSegments: 36 }));
        this.addMeshNode(island, '基座', base, this.material(PALETTE.island)).node.setPosition(0, -0.4, 0);
        const rim = this.mesh(`island-rim-${rz.toFixed(2)}`, () => primitives.torus(rz, 0.12, { radialSegments: 10, tubularSegments: 48 }));
        const rimNode = this.addMeshNode(island, '黄铜缘', rim, this.material(PALETTE.brass)).node;
        rimNode.setPosition(0, 0, 0);
        rimNode.setRotationFromEuler(90, 0, 0);
        rimNode.setScale(rx / rz, 1, 1);
        island.setScale(1, 1, 1);
    }

    private buildPart(part: PartDef, index: number, position: V3, isAnchor: boolean): void {
        const root = new Node(`零件-${part.id}`);
        root.layer = Layers.Enum.DEFAULT;
        root.setParent(this.node);
        root.setPosition(position[0], position[1], position[2]);
        const material = this.material(partMaterial(part.material, part.kind, index));
        let body: MeshRenderer;
        if (part.kind === 'gear') {
            const ring = this.mesh('gear-ring', () => primitives.torus(0.34, 0.1, { radialSegments: 10, tubularSegments: 28 }));
            body = this.addMeshNode(root, '齿环', ring, material);
            body.node.setRotationFromEuler(90, 0, 0);
            const spoke = this.mesh('gear-spoke', () => primitives.box({ width: 0.6, height: 0.07, length: 0.09 }));
            this.addMeshNode(root, '辐条A', spoke, material);
            this.addMeshNode(root, '辐条B', spoke, material).node.setRotationFromEuler(0, 90, 0);
        } else {
            const mesh = this.partMesh(part.kind, isAnchor);
            body = this.addMeshNode(root, '本体', mesh, material);
        }
        const view = root.addComponent(PartView);
        view.bind(part.id, body, material, isAnchor ? 1.05 : HIT_RADIUS[part.kind]);
        this.views.set(part.id, view);
    }

    private partMesh(kind: PartKind, isAnchor: boolean): Mesh {
        const key = `${kind}${isAnchor ? '-anchor' : ''}`;
        if (isAnchor) return this.mesh(key, () => primitives.box({ width: 1.25, height: 1.1, length: 1.0 }));
        switch (kind) {
            case 'panel': return this.mesh(key, () => primitives.box({ width: 1.1, height: 0.12, length: 0.78 }));
            case 'beam': return this.mesh(key, () => primitives.box({ width: 1.55, height: 0.16, length: 0.28 }));
            case 'weight': return this.mesh(key, () => primitives.cylinder(0.24, 0.28, 0.45, { radialSegments: 20 }));
            default: return this.mesh(key, () => primitives.box({ width: 0.6, height: 0.2, length: 0.6 }));
        }
    }

    private buildSocketPad(position: V3): void {
        const pad = new Node('接口');
        pad.setParent(this.node);
        pad.setPosition(position[0], position[1], position[2]);
        const ring = this.mesh('socket-ring', () => primitives.torus(0.42, 0.05, { radialSegments: 8, tubularSegments: 28 }));
        const node = this.addMeshNode(pad, '环', ring, this.material({ ...PALETTE.magnet, emissiveIntensity: 0.9 })).node;
        node.setRotationFromEuler(90, 0, 0);
    }

    private buildConnectionMarker(connectionId: string, position: Vec3): void {
        const node = new Node(`连接-${connectionId}`);
        node.layer = Layers.Enum.DEFAULT;
        node.setParent(this.node);
        const marker = this.mesh('conn-marker', () => primitives.sphere(0.17, { segments: 12 }));
        this.addMeshNode(node, '标记', marker, this.material(PALETTE.magnet));
        const view = node.addComponent(ConnectionView);
        view.bind(connectionId, position);
        this.markers.set(connectionId, view);
    }

    private setupCamera(layout: LevelLayout): void {
        const cameraNode = this.node.scene.getChildByName('Main Camera');
        if (!cameraNode) throw new Error('场景缺少 Main Camera 节点');
        const camera = cameraNode.getComponent(Camera);
        // 取景范围 = 岛面椭圆（布局外沿已包含在内）
        const { rx, rz } = islandRadii(layout);
        const centerZ = 0.5;
        const rig = this.node.addComponent(CameraRig);
        rig.bind(cameraNode, camera);
        rig.focus(new Vec3(0, 0.35, centerZ), rx + 0.3, rz + 0.3);
        this.rig = rig;
    }

    private setupInput(level: LevelData): void {
        const cameraNode = this.node.scene.getChildByName('Main Camera');
        const camera = cameraNode?.getComponent(Camera);
        const rig = this.rig;
        if (!camera || !rig) throw new Error('相机未就绪');
        const router = this.node.addComponent(InputRouter);
        router.configure({
            camera,
            busy: () => this.state?.busy ?? false,
            setCameraLocked: (locked) => { locked ? rig.lock() : rig.unlock(); },
            parts: (): HitTarget[] => level.parts.map((p) => {
                const view = this.views.get(p.id);
                const center = new Vec3();
                view?.node.getWorldPosition(center);
                return { id: p.id, center, radius: view?.hitRadius ?? 0.6 };
            }),
            connections: (): HitTarget[] => {
                if (!this.state) return [];
                return detachableConnections(this.state).map((id) => {
                    const marker = this.markers.get(id);
                    const center = new Vec3();
                    marker?.node.getWorldPosition(center);
                    return { id, center, radius: marker?.hitRadius ?? 0.4 };
                });
            },
            callbacks: {
                onTapConnection: (id) => this.handleDetach(id),
                onDragPart: (id, delta) => this.handleDragPart(id, delta),
                onRotate: (direction) => rig.snapRotate(direction),
            },
        });
    }

    /** 点选拆解：core 判定 + busy 守卫，动画结束才解除 busy（Review Focus #3）。 */
    private handleDetach(connectionId: string): void {
        if (!this.state || this.state.busy) return;
        let next: AssemblyState;
        try {
            next = detach(this.state, connectionId);
        } catch {
            return; // 不可拆/已拆：忽略
        }
        const before = this.state;
        const freed = next.level.parts.filter(
            (p) => before.status[p.id] === 'attached' && next.status[p.id] === 'detached',
        );
        this.state = { ...next, busy: true };
        this.markers.get(connectionId)?.setDetached();
        let pending = freed.length;
        const settle = (): void => {
            pending -= 1;
            if (pending <= 0 && this.state) this.state = { ...this.state, busy: false };
        };
        if (freed.length === 0) {
            this.state = { ...this.state, busy: false };
            return;
        }
        for (const part of freed) {
            const view = this.views.get(part.id);
            if (!view) { settle(); continue; }
            view.playDetach(() => {
                view.setStatus('detached');
                settle();
            });
        }
    }

    /** 拖动零件：detached → 吸引为 carried，随后跟随手指水平移动。 */
    private handleDragPart(partId: string, delta: Vec3): void {
        if (!this.state || this.state.busy) return;
        const view = this.views.get(partId);
        if (!view) return;
        const status = this.state.status[partId];
        if (status === 'attached' || status === 'installed') return;
        if (status === 'detached') {
            try {
                this.state = attract(this.state, [partId]);
            } catch {
                return;
            }
            view.setStatus('carried');
        }
        const position = view.node.position;
        view.node.setPosition(position.x + delta.x, position.y, position.z + delta.z);
    }
}
