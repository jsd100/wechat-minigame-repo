// 关卡控制器：唯一持有 AssemblyState。把手势翻译成 core Action（经 controller-map 判定），
// 动画期间 busy=true；撤销/重开/启动/磁极切换也在这里收口。表现交给 GameBootstrap 注入的视图。
import { _decorator, Component, Vec3 } from 'cc';
import { applyAction, attach, createAssembly, detach, detachableConnections, legalSocketsFor, release, undo, reset, metrics } from '../core/assembly';
import type { Action, AssemblyState } from '../core/assembly';
import { activationAllowed, gestureToAction, usedAlternateBuild } from '../core/controller-map';
import type { MagnetMode } from '../core/controller-map';
import { attractableParts } from '../core/magnet';
import { evaluateStructure, structurePassed } from '../core/structure';
import type { GoalDef, LevelData, SocketDef } from '../core/level-types';
import type { ConnectionView } from './ConnectionView';
import type { HudController } from './HudController';
import type { InstallPreview } from './InstallPreview';
import type { MagnetController } from './MagnetController';
import type { ActivationSequence } from './ActivationSequence';
import type { GoalProp } from './visual/goal-prop';
import type { PartView } from './PartView';
import { lightHaptic } from './haptics';

const { ccclass } = _decorator;

const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

/** 每个目标的玩家可读名称与单位，如“桥面还差 2 格”。 */
function goalProgress(goal: GoalDef, state: AssemblyState): { name: string; done: number; total: number } {
    const filled = goal.socketIds.filter((id) => state.installed.some((i) => i.socketId === id)).length;
    const name = goal.type === 'bridge' ? '桥面' : goal.type === 'counterweight' ? '配重' : '中继';
    return { name, done: filled, total: goal.socketIds.length };
}

/** 顶部进度行：只说“还差多少”，不再用“0/4”这种需要玩家自己换算的读数。 */
export function describeProgress(state: AssemblyState): string {
    const joiner = (state.level.goalMode ?? 'all') === 'any' ? ' 或 ' : ' · ';
    const unit = (goal: GoalDef): string => (goal.type === 'bridge' ? '格' : goal.type === 'counterweight' ? '块' : '个');
    return state.level.goals
        .map((g) => {
            const p = goalProgress(g, state);
            const rest = p.total - p.done;
            const suffix = unit(g);
            return rest > 0 ? `${p.name}还差 ${rest} ${suffix}` : `${p.name}已就位`;
        })
        .join(joiner);
}

/** 分步提示：只告诉玩家下一步该做什么，一句话。装入即判定，所以最后一步不再提示按按钮。 */
export function hintFor(state: AssemblyState): string {
    const loose = Object.values(state.status).filter((s) => s === 'detached' || s === 'carried').length;
    if (loose > 0) return '拖到发光的圆环里';
    if (detachableConnections(state).length > 0) return '点红点，拆下零件';
    return '';
}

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
    /** 目标道具（断桥/运输车/导线），通关演出用。 */
    goal: GoalProp | null;
    /** 场景中是否有被拆下的零件：决定磁力光带是否显示。 */
    setMagnetActive(active: boolean): void;
    /** 通关后风机恢复运转。 */
    setRestored(restored: boolean): void;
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

    bind(level: LevelData, visuals: LevelVisuals, chapterNo = 1): void {
        this.state = createAssembly(level);
        this.visuals = visuals;
        this.mode = 'attract';
        this.dragging = null;
        this.pending = 0;
        visuals.hud.setMode(this.mode);
        visuals.hud.hideResult();
        visuals.hud.setBusy(false);
        visuals.hud.setGoal(level.brief ?? level.title);
        // 磁极切换只在关卡确实需要“推开”操作时出现（存在一开始就散落、会碍事的零件）
        visuals.hud.setModeVisible(level.parts.some((p) => !level.connections.some((c) => c.a === p.id || c.b === p.id)));
        visuals.hud.showIntro(`第${CN_NUM[Math.min(chapterNo - 1, CN_NUM.length - 1)]}章`, level.title);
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
        const hud = this.visuals.hud;
        hud.setProgress(describeProgress(this.state));
        hud.setHint(this.state.level.coach ? hintFor(this.state) : '');
        hud.setUndoEnabled(this.state.history.length > 0 && !this.state.busy);
        this.visuals.magnet.sync(attractableParts(this.state), this.state.repelled);
        this.visuals.preview.clear();
        this.visuals.setMagnetActive(
            Object.values(this.state.status).some((s) => s === 'detached' || s === 'carried'),
        );
    }

    /** 拿起零件时的观感：抬高、放大，让它在手指之外也看得见；松手恢复。 */
    private setCarriedLook(view: PartView, carried: boolean): void {
        if (view.carriedLook === carried) return;
        view.carriedLook = carried;
        const p = view.node.position;
        view.node.setPosition(p.x, p.y + (carried ? 0.9 : -0.9), p.z);
        view.setBodyScale(carried ? 1.14 : 1);
    }

    /** 目标达成时自动判定：装入即验证，不需要再按按钮。 */
    private tryAutoActivate(): void {
        if (!this.state || this.state.busy) return;
        const results = evaluateStructure(this.state);
        if (structurePassed(results, this.state.level.goalMode ?? 'all')) this.activate();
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
        lightHaptic();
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
            this.setCarriedLook(view, false);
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
        this.setCarriedLook(view, true);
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
        if (!action) {
            // 未落在接口：松手即放开，零件回到“已拆下”继续悬浮，不会卡在手里
            if (this.state.status[partId] === 'carried') {
                this.state = release(this.state, partId);
                this.setCarriedLook(view, false);
                view.setStatus('detached');
                this.syncHud();
            }
            return;
        }
        this.state = applyAction(this.state, action);
        this.setCarriedLook(view, false);
        const socketPosition = this.visuals.socketPositions.get(nearest as string);
        this.beginAnimations(1);
        lightHaptic();
        view.playAttach(socketPosition ?? world, () => { view.setStatus('installed'); this.animationDone(); this.tryAutoActivate(); });
        this.syncHud();
    }

    // ─── HUD ───

    toggleMode(): void {
        this.mode = this.mode === 'attract' ? 'repel' : 'attract';
        this.visuals?.hud.setMode(this.mode);
        this.visuals?.hud.setHint(this.mode === 'repel' ? '点一下碍事的零件，把它推开' : '拖到发光的圆环里');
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
        this.visuals.hud.setHint('');
        if (passed) this.visuals.setRestored(true);
        this.visuals.sequence.play(results, goalParts, goalSockets, passed, (ok) => {
            if (ok) {
                // 先让目标道具完成演出（运输车过桥 / 导线亮起），再弹出结算
                const goal = this.visuals?.goal;
                if (goal) { goal.play(true, () => this.finishLevel()); return; }
            } else {
                const failed = results.filter((r) => !r.ok).map((r) => describeReason(r.reason)).join('；');
                this.setBusy(false);
                this.visuals?.hud.setHint(`还差一点：${failed}`);
            }
        });
    }

    /** 通关演出结束：显示结算。 */
    private finishLevel(): void {
        if (!this.state || !this.visuals) return;
        const m = metrics(this.state);
        const alternate = usedAlternateBuild(this.state);
        const lines = [this.state.level.brief ?? '区域恢复运转', `拆解 ${m.detachedCount} 处（最少 ${m.minDetach} 处）`, alternate ? '★ 用“废料”完成了目标' : ''];
        this.visuals.hud.showResult('区域恢复运转', lines.filter(Boolean).join('\n'), true);
        this.visuals.hud.setNextEnabled(true);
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
