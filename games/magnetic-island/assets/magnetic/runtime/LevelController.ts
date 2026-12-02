// 关卡控制器：唯一持有 AssemblyState。把手势翻译成 core Action（经 controller-map 判定），
// 动画期间 busy=true；撤销/重开/启动/磁极切换也在这里收口。表现交给 GameBootstrap 注入的视图。
import { _decorator, Component, Vec3 } from 'cc';
import { applyAction, attach, createAssembly, detach, detachableConnections, legalSocketsFor, undo, reset, metrics } from '../core/assembly';
import type { Action, AssemblyState } from '../core/assembly';
import { activationAllowed, gestureToAction, usedAlternateBuild } from '../core/controller-map';
import type { MagnetMode } from '../core/controller-map';
import { attractableParts } from '../core/magnet';
import { evaluateStructure, structurePassed } from '../core/structure';
import type { LevelData, SocketDef } from '../core/level-types';
import type { ConnectionView } from './ConnectionView';
import type { HudController } from './HudController';
import type { InstallPreview } from './InstallPreview';
import type { MagnetController } from './MagnetController';
import type { ActivationSequence } from './ActivationSequence';
import type { PartView } from './PartView';

const { ccclass } = _decorator;

/** core 的英文判定原因 → 玩家可读中文。 */
export function describeReason(reason?: string): string {
    if (!reason) return '目标未达成';
    if (reason === 'no conduction path') return '未形成导通路径';
    const capacity = /^capacity (-?\d+) < required (-?\d+)$/.exec(reason);
    if (capacity) return `承力 ${capacity[1]} 不足（需 ${capacity[2]}）`;
    const torque = /^torque (-?\d+) < required (-?\d+)$/.exec(reason);
    if (torque) return `力矩 ${torque[1]} 不足（需 ${torque[2]}）`;
    return reason;
}

export interface LevelVisuals {
    level: LevelData;
    views: ReadonlyMap<string, PartView>;
    markers: ReadonlyMap<string, ConnectionView>;
    socketPositions: ReadonlyMap<string, Vec3>;
    padMaterials: Map<string, Material>;
    hud: HudController;
    magnet: MagnetController;
    preview: InstallPreview;
    sequence: ActivationSequence;
    /** 状态整体回退（撤销/重开）后由 GameBootstrap 重建场景。 */
    rerender(state: AssemblyState): void;
}

import type { Material } from 'cc';

@ccclass('LevelController')
export class LevelController extends Component {
    state: AssemblyState | null = null;
    private visuals: LevelVisuals | null = null;
    private mode: MagnetMode = 'attract';
    private dragging: string | null = null;
    private pending = 0;

    bind(level: LevelData, visuals: LevelVisuals): void {
        this.state = createAssembly(level);
        this.visuals = visuals;
        this.mode = 'attract';
        this.dragging = null;
        this.pending = 0;
        visuals.hud.setMode(this.mode);
        visuals.hud.hideResult();
        visuals.hud.setBusy(false);
        visuals.hud.setTitle(`${level.title}`);
        this.syncHud();
    }

    get currentLevel(): LevelData | null { return this.state?.level ?? null; }

    private setBusy(busy: boolean): void {
        if (!this.state) return;
        this.state = { ...this.state, busy };
        this.visuals?.hud.setBusy(busy);
    }

    /** 动画计数归零时解除 busy。 */
    private animationDone(): void {
        this.pending -= 1;
        if (this.pending <= 0 && this.state?.busy) this.setBusy(false);
    }

    private beginAnimations(count: number): void {
        this.pending = count;
        this.setBusy(true);
    }

    private syncHud(): void {
        if (!this.state || !this.visuals) return;
        const m = metrics(this.state);
        this.visuals.hud.setStatus(`已拆 ${m.detachedCount} 处 · 最少 ${m.minDetach} 处`);
        this.visuals.magnet.sync(attractableParts(this.state), this.state.repelled);
        this.visuals.preview.clear();
    }

    // ─── 手势 ───

    onTapConnection(connectionId: string): void {
        if (!this.state || !this.visuals) return;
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
        this.state = next;
        this.visuals.markers.get(connectionId)?.setDetached();
        if (freed.length === 0) { this.syncHud(); return; }
        this.beginAnimations(freed.length);
        for (const part of freed) {
            const view = this.visuals.views.get(part.id);
            if (!view) { this.animationDone(); continue; }
            view.playDetach(() => { view.setStatus('detached'); this.animationDone(); });
        }
        this.syncHud();
    }

    onTapPart(partId: string): void {
        if (!this.state || !this.visuals) return;
        const action = gestureToAction({ kind: 'tap-part', partId, mode: this.mode }, this.state);
        if (!action) return;
        const wasCarried = this.state.status[partId] === 'carried';
        this.state = applyAction(this.state, action);
        const view = this.visuals.views.get(partId);
        if (view) {
            view.setStatus('detached');
            view.setRepelled(true);
            if (wasCarried) {
                const target = view.node.position.clone().add3f(0, -0.55, 0);
                view.playAttach(target, () => undefined);
            }
        }
        this.syncHud();
    }

    onDragPart(partId: string, delta: Vec3): void {
        if (!this.state || !this.visuals) return;
        const view = this.visuals.views.get(partId);
        if (!view) return;
        if (this.state.status[partId] === 'detached') {
            try {
                this.state = applyAction(this.state, { type: 'attract', partIds: [partId] } as Action);
            } catch {
                return;
            }
            view.setStatus('carried');
            this.dragging = partId;
        }
        if (this.state.status[partId] !== 'carried') return;
        const position = view.node.position;
        view.node.setPosition(position.x + delta.x, position.y, position.z + delta.z);
        // 拖动中实时高亮合法接口与最近吸附点
        const sockets = legalSocketsFor(this.state, partId);
        const world = new Vec3();
        view.node.getWorldPosition(world);
        this.visuals.preview.showSockets(sockets, world);
    }

    onDragEnd(partId: string): void {
        if (!this.state || !this.visuals) return;
        this.dragging = null;
        const view = this.visuals.views.get(partId);
        if (!view) { this.visuals.preview.clear(); return; }
        const sockets = legalSocketsFor(this.state, partId);
        const world = new Vec3();
        view.node.getWorldPosition(world);
        const nearest = this.visuals.preview.showSockets(sockets, world);
        this.visuals.preview.clear();
        const action = gestureToAction({ kind: 'drop-part', partId, socketId: nearest }, this.state);
        if (!action) return; // 未落在接口：保持 carried，玩家可继续拖动
        this.state = applyAction(this.state, action);
        const socketPosition = this.visuals.socketPositions.get(nearest as string);
        this.beginAnimations(1);
        view.playAttach(socketPosition ?? world, () => { view.setStatus('installed'); this.animationDone(); });
        this.syncHud();
    }

    // ─── HUD ───

    toggleMode(): void {
        this.mode = this.mode === 'attract' ? 'repel' : 'attract';
        this.visuals?.hud.setMode(this.mode);
        this.visuals?.hud.setStatus(this.mode === 'repel' ? '排斥模式：点选要推开的零件' : '吸引模式：拖动零件到接口');
    }

    undoLast(): void {
        if (!this.state || this.state.busy) return;
        this.state = undo(this.state);
        this.visuals?.rerender(this.state);
    }

    resetLevel(): void {
        if (!this.state || this.state.busy) return;
        this.state = reset(this.state);
        this.visuals?.sequence.restore();
        this.visuals?.rerender(this.state);
    }

    activate(): void {
        if (!this.state || !this.visuals) return;
        if (!activationAllowed(this.state)) return;
        const results = evaluateStructure(this.state);
        const passed = structurePassed(results, this.state.level.goalMode ?? 'all');
        const goalParts = new Map<string, string[]>();
        const goalSockets = new Map<string, string[]>();
        for (const goal of this.state.level.goals) {
            goalSockets.set(goal.id, goal.socketIds);
            goalParts.set(goal.id, this.state.installed.filter((i) => goal.socketIds.includes(i.socketId)).map((i) => i.partId));
        }
        this.setBusy(true);
        this.visuals.preview.clear();
        this.visuals.sequence.play(results, goalParts, goalSockets, passed, (ok) => {
            if (ok) {
                const m = metrics(this.state as AssemblyState);
                const alternate = usedAlternateBuild(this.state as AssemblyState);
                const lines = [`拆解 ${m.detachedCount} 处（最少 ${m.minDetach} 处）`, alternate ? '★ 替代构筑：用“废料”完成了目标' : ''];
                this.visuals?.hud.showResult('区域恢复运转', lines.filter(Boolean).join('\n'), true);
                this.visuals?.hud.setNextEnabled(true);
            } else {
                const failed = results.filter((r) => !r.ok).map((r) => describeReason(r.reason)).join('；');
                this.setBusy(false);
                this.visuals?.hud.setStatus(`未通过：${failed}。可继续调整后再次启动`);
            }
        });
    }

    /** 供 InputRouter 判定：只有 detached/carried 零件可被拖动命中。 */
    draggableParts(): string[] {
        if (!this.state) return [];
        return Object.keys(this.state.status).filter((id) => {
            const s = this.state?.status[id];
            return s === 'detached' || s === 'carried';
        });
    }

    detachableNow(): string[] {
        return this.state ? detachableConnections(this.state) : [];
    }

    /** 下一关：由 GameBootstrap 重建并重新 bind。 */
    prepareNextLevel(): void {
        this.visuals?.sequence.restore();
        this.visuals?.hud.hideResult();
    }
}

export type { SocketDef };
