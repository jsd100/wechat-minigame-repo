// 磁力吞噬：关卡编排。建物件、跑磁核、判定吸附、计时与结算。
// 判定全部走 core/suck-rules，这一层只管“看得见的手感”。
import { _decorator, Camera, Component, EventTouch, input, Input, Layers, Node, Vec3, tween } from 'cc';
import type { SuckLevelDef } from '../../core/suck-types';
import {
    MAGNET_TIERS, canReach, canSuck, effRadius, isBlocked, starsFor, tierForMass, totalSuckableMass,
} from '../../core/suck-rules';
import { CameraRig } from '../CameraRig';
import type { MaterialLibrary } from '../visual/material-lib';
import { GRASS_TOP_Y } from '../visual/island-kit';
import { lightHaptic } from '../haptics';
import type { Sfx } from '../Sfx';
import { MagnetCore } from './MagnetCore';
import { SuckItemView } from './SuckItemView';
import { attachScar, SkyIsland } from './SuckKit';

const { ccclass } = _decorator;

/** 磁核中心的离地高度，与 MagnetCore 保持一致。 */
const CORE_Y = 0.52;

export interface SuckHud {
    goal(text: string): void;
    progress(text: string): void;
    hint(text: string): void;
    result(title: string, body: string, stars: number): void;
}

@ccclass('SuckScene')
export class SuckScene extends Component {
    private level!: SuckLevelDef;
    private lib!: MaterialLibrary;
    private camera: Camera | null = null;
    private root: Node | null = null;
    private core: MagnetCore | null = null;
    private items: SuckItemView[] = [];
    private hud: SuckHud | null = null;
    private sfx: Sfx | null = null;

    private totalMass = 1;
    private absorbMass = 0;
    private combo = 0;
    private comboT = 0;
    private timeLeft = 0;
    private level_ = 1;
    private running = false;
    private cleared = false;
    private hudT = 0;
    private waitedTierHint = '';
    /** 塌落慢镜剩余时间：结构砸下来的 0.35 秒里世界变慢，让大场面被看清。 */
    private slowT = 0;
    /** 矿口开放件：平台倒向另一侧后，这些被压着的件才吸得动。 */
    private readonly exposed = new Set<string>();
    /** 最后一个被吸走的承重件位置：全死时才需要它来判断倒向。 */
    private lastRootDead: { x: number; z: number } | null = null;
    /** 拆掉第一根柱子后改一次提示，避免一上来就讲“留哪根”却没说清在拆什么。 */
    private rootHinted = false;
    /**
     * 吸不动提示的节流：只做全局最短间隔（1.1 秒），不按原因各自节流。
     * 原来按 2.2 秒压全局，站在塔身旁边会一直显示上一次的“太重”，
     * 而实际原因是“被上面压着”，文案和顶部目标直接打架。
     */
    private lastHintAt = 0;
    /** 每件自己的弹动节流：全局节流会让同一件在磁核停住时被连续弹几十次，一路弹着滑走。 */
    private readonly lastBounceAt = new Map<string, number>();

    // 大场面：塔倒塌、整岛下沉
    private island: Node | null = null;
    private sky: SkyIsland | null = null;
    private skyToppled = false;
    /** 连锁层数：砸下来的东西最多再引发 3 级塌落，再多就变成看动画了。 */
    private chainDepth = 0;
    private collapsedGroups = new Set<string>();
    private sinking = false;
    private sinkK = 0;
    private settleT = 0;
    private scars: Node[] = [];
    private readonly islandHome = new Vec3();

    // 屏幕位移 → 世界位移的 2x2 基（相机固定，标定一次）
    private exs = new Vec3(1, 0, 0);
    private ezs = new Vec3(0, 0, 1);
    private det = 1;
    private dragging = false;
    private startScreen = new Vec3();
    private startCore = new Vec3();

    begin(
        level: SuckLevelDef,
        lib: MaterialLibrary,
        camera: Camera,
        parent: Node,
        hud: SuckHud,
        sfx?: Sfx,
        island?: Node | null,
    ): void {
        // 复用同一个组件时先把上一局的节点收干净，否则每进一次关就叠一套
        this.cleanup();
        this.level = level;
        this.lib = lib;
        this.camera = camera;
        this.hud = hud;
        this.sfx = sfx ?? null;
        this.island = island ?? null;
        this.collapsedGroups.clear();
        this.sky = null;
        this.skyToppled = false;
        this.chainDepth = 0;
        this.sinking = false;
        this.sinkK = 0;
        this.settleT = 0;
        this.items = [];
        this.scars = [];
        this.absorbMass = 0;
        this.combo = 0;
        this.comboT = 0;
        this.timeLeft = level.duration;
        this.level_ = 1;
        this.cleared = false;
        this.hudT = 0;
        this.slowT = 0;
        this.exposed.clear();
        this.lastRootDead = null;
        this.rootHinted = false;
        this.lastHintAt = 0;
        this.lastBounceAt.clear();
        this.totalMass = Math.max(1, totalSuckableMass(level));

        // 可吸物挂在岛体下：岛下沉时物件跟着掉，磁核留在原地把零件往上拽
        const host = island ?? parent;
        const root = new Node('磁力吞噬');
        root.layer = Layers.Enum.DEFAULT;
        root.setParent(host);
        this.root = root;
        // 每局都把岛体归位：上一局沉到 -2.6 的偏移不能带进新一局
        if (island) {
            island.setPosition(0, 0, 0);
            island.setRotationFromEuler(0, 0, 0);
            island.setScale(1, 1, 1);
            this.islandHome.set(0, 0, 0);
        } else {
            this.islandHome.set(0, 0, 0);
        }

        this.spawnItems(root);
        if (level.skyIsland) {
            this.sky = new SkyIsland(root, level.skyIsland.pos, level.skyIsland.radius, lib);
        }
        this.core = new MagnetCore(parent, lib, level.spawn);
        // 固定岩柱当障碍：第 3 关的“绕路”从视觉变成真的走不过去
        this.core.setBlockers(
            level.items
                .filter((i) => i.fixed && i.kind === 'rock')
                .map((i) => ({ x: i.pos[0], z: i.pos[2], r: Math.max(i.size[0], i.size[2]) * 0.5 + 0.28 })),
        );
        this.core.setFieldRadius(effRadius(1, 0));
        this.calibrate();

        hud.goal(level.brief);
        hud.progress('磁力 1 · 0%');
        hud.hint('拖动磁核，吸走金属');
        this.running = true;
        input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    }

    /**
     * 清掉上一局留下的节点。begin 复用时必须先跑一遍：
     * 之前只在 dispose 里清，直接从首页/结算进关会把上一套岛面、磁核留在场景里，
     * 进几次关就叠几套（表现为岛上有好几个磁核、凹坑糊成一片）。
     */
    private cleanup(): void {
        for (const it of this.items) it.dispose();
        this.items = [];
        this.root?.destroy();
        this.root = null;
        // 磁核挂在 parent 上（不随 root 一起销毁），必须单独收掉
        this.core?.node.destroy();
        this.core = null;
    }

    dispose(): void {
        this.running = false;
        input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.off(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
        this.cleanup();
    }

    // ---------- 场景 ----------

    /** 支撑件全被吸走 → 整组塌下来（塔的主体砸在岛上）。 */
    private checkCollapse(): void {
        const cfg = this.level.collapseGroup;
        if (!cfg) return;
        const groups = Array.isArray(cfg) ? cfg : [cfg];
        for (const g of groups) {
            if (this.collapsedGroups.has(g)) continue;
            this.runCollapse(g);
        }
    }

    private runCollapse(g: string): void {
        if (this.collapsedGroups.has(g)) return;
        const roots = this.level.collapseRootsByGroup?.[g] ?? this.level.collapseRoots;
        const threshold = this.level.collapseThresholdByGroup?.[g] ?? this.level.collapseThreshold;
        const aliveRoots: SuckItemView[] = [];
        if (roots?.length) {
            for (const id of roots) {
                const r = this.items.find((x) => x.def.id === id);
                if (r?.alive) aliveRoots.push(r);
            }
            const needDead = threshold ?? roots.length;
            if (roots.length - aliveRoots.length < needDead) return;
        } else {
            let hasRoot = false;
            for (const it of this.items) {
                if (it.def.group !== g || it.def.supportBy) continue;
                hasRoot = true;
                if (it.alive) return; // 还有腿撑着，不倒
            }
            if (!hasRoot) return;
        }

        this.collapsedGroups.add(g);
        this.slowT = 0.35;
        this.node.getComponent(CameraRig)?.shake(0.045);

        const falling: SuckItemView[] = [];
        let cx = 0;
        let cz = 0;
        for (const it of this.items) {
            if (it.def.group !== g || !it.alive || !it.def.supportBy) continue;
            falling.push(it);
            cx += it.def.pos[0];
            cz += it.def.pos[2];
        }
        if (falling.length === 0) return;
        cx /= falling.length;
        cz /= falling.length;

        // 倒向“失去支撑的那一侧”：从还立着的墩子指向塌落体质心；全拆光了就用最后倒下的那根
        let dx = 0;
        let dz = 0;
        if (aliveRoots.length > 0) {
            // 留两根时倒向由两根的中点决定，而不是只看第一根
            let px = 0;
            let pz = 0;
            for (const r of aliveRoots) {
                px += r.def.pos[0];
                pz += r.def.pos[2];
            }
            px /= aliveRoots.length;
            pz /= aliveRoots.length;
            dx = cx - px;
            dz = cz - pz;
        } else if (this.lastRootDead) {
            dx = this.lastRootDead.x - cx;
            dz = this.lastRootDead.z - cz;
        }
        const len = Math.hypot(dx, dz) || 1;
        dx /= len;
        dz /= len;

        // 一件（平台）就朝决定的方向倒；多件按 ±40° 扇开，避免全堆在一点
        for (let i = 0; i < falling.length; i += 1) {
            const spread = falling.length === 1 ? 0 : ((i / (falling.length - 1)) - 0.5) * 2.2;
            const c = Math.cos(spread);
            const sn = Math.sin(spread);
            falling[i].tumble(dx * c - dz * sn, dx * sn + dz * c);
        }

        // 矿口：平台砸向它就被压住，倒向另一侧就把矿口让出来
        const pit = this.level.pit;
        if (pit && this.level.pitItems?.length) {
            const px = pit[0] - cx;
            const pz = pit[1] - cz;
            const plen = Math.hypot(px, pz) || 1;
            const dot = (dx * px + dz * pz) / plen;
            if (dot > 0.35) {
                this.hud?.hint('平台砸在矿口上，先把它吸走');
            } else {
                for (const id of this.level.pitItems) this.exposed.add(id);
                this.hud?.hint('矿口露出来了');
            }
        } else {
            this.hud?.hint(this.level.slab ? '结构塌了，砸碎了下面的东西' : '塔失去支撑，整座塌了');
        }

        // 塌下来的件不再算“被柱子撑着”：否则拆 3 根已经塌了，残留那根还把它锁死，
        // 玩家看得见板子倒在岛上，贴上去却吸不动，只能猜
        for (const it of falling) this.exposed.add(it.def.id);

        this.sfx?.play('clank', 1.0);
        this.core?.pulse(0.4);
        lightHaptic();

        // 塌落的东西砸到地：石板 / 平台本身若在落点，就砸碎它并放出下面的矿。
        // 这是“可拆结构”的第二层收益：拆支撑不只是让挡路的板子倒下，而是拿它当锤子。
        if (this.level.slab) {
            this.scheduleOnce(() => {
                if (!this.isValid) return;
                this.impactAt(cx, cz, cx + dx * 1.5, cz + dz * 1.5);
            }, 0.8);
        }
    }

    /** 吸到阈值：整岛倾斜着沉进云海，剩下的零件被磁核从下坠的岛上拽走。 */
    private stepSink(dt: number): void {
        if (!this.sinking) {
            const ratio = this.absorbMass / this.totalMass;
            if (ratio < this.level.sinkRatio) return;
            this.sinking = true;
            this.sinkK = 0;
            this.sfx?.play('roll', 0.9);
            this.core?.pulse(0.5);
            lightHaptic();
            this.hud?.hint('岛被吸塌了，往下沉');
            return;
        }
        if (this.sinkK >= 1) {
            // 沉完先留 0.9 秒看岛沉下去，再结算
            this.settleT += dt;
            if (this.settleT < 0.9) return;
            for (const it of this.items) {
                if (!it.alive) continue;
                this.absorbMass += it.mass;
                it.kill();
            }
            this.finish(this.absorbMass / this.totalMass);
            return;
        }
        this.sinkK = Math.min(1, this.sinkK + dt / 3.2);
        const e = this.sinkK * this.sinkK;
        const isl = this.island;
        if (isl) {
            // 边沉边缩小：只往下平移会让岛在透视里扑面变大，反而是“升起来”的错觉
            isl.setPosition(this.islandHome.x, this.islandHome.y - 4.4 * e, this.islandHome.z);
            isl.setRotationFromEuler(9 * e, 0, -7 * e);
            const k = 1 - 0.42 * e;
            isl.setScale(k, k, k);
        }
    }

    private spawnItems(parent: Node): void {
        for (const def of this.level.items) {
            const view = new SuckItemView(parent, def, this.lib);
            this.items.push(view);
        }
    }

    /** 用相机把两个世界基向量投到屏幕，得到“屏幕位移 → 世界位移”的逆矩阵。 */
    private calibrate(): void {
        const cam = this.camera;
        if (!cam) return;
        const o = new Vec3();
        const px = new Vec3();
        const pz = new Vec3();
        cam.worldToScreen(new Vec3(0, GRASS_TOP_Y, 0), o);
        cam.worldToScreen(new Vec3(1, GRASS_TOP_Y, 0), px);
        cam.worldToScreen(new Vec3(0, GRASS_TOP_Y, 1), pz);
        this.exs.set(px.x - o.x, px.y - o.y, 0);
        this.ezs.set(pz.x - o.x, pz.y - o.y, 0);
        this.det = this.exs.x * this.ezs.y - this.ezs.x * this.exs.y;
        if (Math.abs(this.det) < 1e-4) this.det = 1;
    }

    // ---------- 输入 ----------

    private onTouchStart(e: EventTouch): void {
        if (!this.running || !this.core) return;
        // 关卡创建时视口还没稳定，worldToScreen() 会先用 CSS 尺度；高 DPR 手机上
        // 触摸坐标却是画布物理像素，不重标定会让拖动被放大 2–3 倍，球一碰就冲到边缘。
        this.calibrate();
        const loc = e.getLocation();
        this.dragging = true;
        this.startScreen.set(loc.x, loc.y, 0);
        this.startCore.set(this.core.x, 0, this.core.z);
        // 首次按下就朝手指方向走一小步，避免“点了没反应”
        this.aimAt(loc.x - this.startScreen.x, loc.y - this.startScreen.y);
    }

    private onTouchMove(e: EventTouch): void {
        if (!this.running || !this.dragging) return;
        const loc = e.getLocation();
        this.aimAt(loc.x - this.startScreen.x, loc.y - this.startScreen.y);
    }

    private onTouchEnd(): void {
        this.dragging = false;
    }

    /** 屏幕位移 (sx,sy) 分解到世界基底上。 */
    private aimAt(sx: number, sy: number): void {
        if (!this.core) return;
        const a = (sx * this.ezs.y - this.ezs.x * sy) / this.det;
        const b = (this.exs.x * sy - sx * this.exs.y) / this.det;
        // 拖动增益：手指走 1 像素，磁核走 1.35 像素对应的世界距离，手感更跟
        const gain = 1.15;
        this.core.setTarget(this.startCore.x + a * gain, this.startCore.z + b * gain);
    }

    // ---------- 每帧 ----------

    update(dt: number): void {
        if (!this.running || !this.core) return;
        if (this.slowT > 0) this.slowT -= dt;
        const step = Math.min(0.05, dt) * (this.slowT > 0 ? 0.35 : 1);
        this.timeLeft = Math.max(0, this.timeLeft - step);

        this.core.setFieldRadius(effRadius(this.level_, this.combo));
        this.core.update(step);

        if (this.comboT > 0) {
            this.comboT -= step;
            if (this.comboT <= 0) this.combo = 0;
        }
        this.core.setCombo(this.combo);

        const remaining = new Set<string>();
        for (const it of this.items) if (it.alive) remaining.add(it.def.id);

        const cx = this.core.x;
        const cz = this.core.z;
        // 下沉阶段：磁核把整座岛残骸往外拽，半径临时放大
        const radius = this.sinking ? 6.4 : effRadius(this.level_, this.combo);
        let gained = 0;

        const camNode = this.camera?.node ?? null;
        for (const it of this.items) {
            if (!it.alive) continue;
            // 插画贴片每帧对准相机：相机一转向，纸片不能变成一张侧立的线
            it.faceCamera(camNode);
            if (it.def.fixed) continue;
            if (it.state === 'idle' && !it.locked) {
                const p = it.pos;
                const dist = Math.hypot(p.x - cx, p.z - cz);
                if (dist > radius) continue;
                // 三种“吸不动”必须分别给理由，否则玩家只会觉得这件点不动：
                // 被压住（支撑还在）→ 太重（磁力不够）→ 太高（高度门槛）
                if (isBlocked(it.def, remaining) && !this.exposed.has(it.def.id)) {
                    this.bounce(it, 'blocked');
                    continue;
                }
                if (!canSuck(it.def, this.level_)) {
                    this.bounce(it, 'heavy');
                    continue;
                }
                // 高处的件够不到：塔身、塔顶只能靠塌下来才吸得动
                if (!canReach(this.level_, it.pos.y, CORE_Y)) {
                    this.bounce(it, 'high');
                    continue;
                }
                this.core.attract(it.mass, it.pos.x, it.pos.z);
                if (it.mass >= 4) it.beginStruggle(); else it.beginPull(radius, cx, cz);
            }
            if (it.update(step, cx, cz, radius)) {
                this.core.absorb(it.mass);
                gained += it.mass;
                this.combo += 1;
                this.comboT = 2.0;
                this.spawnScar(it);
                if (this.level.collapseRoots?.includes(it.def.id)) {
                    this.lastRootDead = { x: it.def.pos[0], z: it.def.pos[2] };
                }
                this.sfx?.play(it.mass >= 4 ? 'clank' : 'tick', it.mass >= 4 ? 0.55 : 0.4);
            }
        }

        if (gained > 0) {
            this.absorbMass += gained;
            lightHaptic();
            const next = tierForMass(this.absorbMass);
            if (next.level > this.level_) {
                this.level_ = next.level;
                this.core.pulse(0.22);
                this.sfx?.play('whoosh', 0.7);
                this.hud?.hint(tierHint(next.level));
            }
        }

        // 拆掉第一根柱子后再讲“留哪根”，这时玩家已经知道自己拆的是什么
        if (!this.rootHinted && this.level.pit && this.level.collapseRoots) {
            const dead = this.level.collapseRoots.filter((id) => {
                const r = this.items.find((x) => x.def.id === id);
                return r && !r.alive;
            }).length;
            if (dead >= 1) {
                this.rootHinted = true;
                this.hud?.hint('再拆两根——留哪根，板子就往反方向倒');
            }
        }

        this.checkSkyIsland();
        this.checkCollapse();
        this.stepSink(step);

        // 结算
        const ratio = this.absorbMass / this.totalMass;
        // 下沉演出优先：正在沉岛就不许结算，否则动画会被结算打断
        if (!this.cleared && !this.sinking && (this.timeLeft <= 0 || ratio >= 0.999)) {
            this.finish(ratio);
            return;
        }

        this.hudT -= step;
        if (this.hudT <= 0) {
            this.hudT = 0.12;
            const sec = Math.ceil(this.timeLeft);
            const pct = Math.round(ratio * 100);
            this.hud?.progress(`磁力 ${this.level_} · ${pct}% · ${String(Math.floor(sec / 60)).padStart(1, '0')}:${String(sec % 60).padStart(2, '0')}`);
            // “塔松了”只在真有塔的关说：第 1、4 关没有塔，说出来玩家会去找一座不存在的塔
            if (this.level.collapseGroup === 'tower' && ratio >= 0.55 && ratio < 0.56) {
                this.hud?.hint('塔松了，接着吸');
            }
        }
    }

    /** 支柱拆到阈值：浮岛倾倒，落地时触发冲击。 */
    private checkSkyIsland(): void {
        const def = this.level.skyIsland;
        if (!def || this.skyToppled) return;
        const alive = def.pillarIds.filter((id) => {
            const it = this.items.find((x) => x.def.id === id);
            return it ? it.alive : false;
        });
        const needDead = def.threshold ?? 2;
        if (def.pillarIds.length - alive.length < needDead) return;
        this.skyToppled = true;

        // 倒向：还立着的支柱 → 浮岛质心的反方向（与第 4 关同一套算法）
        let dx = 0;
        let dz = 0;
        if (alive.length > 0) {
            const p = this.items.find((x) => x.def.id === alive[0])?.def.pos;
            if (p) { dx = def.pos[0] - p[0]; dz = def.pos[2] - p[2]; }
        }
        if (Math.hypot(dx, dz) < 1e-3) { dx = 1; dz = 0; }
        const len = Math.hypot(dx, dz);
        dx /= len;
        dz /= len;

        this.slowT = Math.max(this.slowT, 0.35);
        this.node.getComponent(CameraRig)?.shake(0.05);
        this.sfx?.play('clank', 1.0);
        this.hud?.hint('支柱断了——上面的岛砸下来了');
        this.sky?.topple(dx, dz, 1.0, (lx, lz) => this.impactAt(lx, lz));
        // 钟楼跟着浮岛一起倒
        for (const id of def.bodyIds) {
            const it = this.items.find((x) => x.def.id === id);
            if (it?.alive) it.tumble(dx, dz);
        }
    }

    /**
     * 落地冲击：石板按落点距离分三档（砸碎 / 砸裂 / 砸偏），
     * 并砸死半径内的承重件，让它们所属的组在下一帧由 checkCollapse 自然塌落。
     */
    private impactAt(x: number, z: number, lx = x, lz = z): void {
        if (this.chainDepth >= 3) return;
        this.chainDepth += 1;
        this.slowT = Math.max(this.slowT, 0.25);
        this.node.getComponent(CameraRig)?.shake(0.045);
        this.sfx?.play('roll', 1.0);

        const slab = this.level.slab;
        if (slab) {
            const it = this.items.find((v) => v.def.id === slab.id);
            if (it?.alive) {
                const d = Math.hypot(it.def.pos[0] - x, it.def.pos[2] - z);
                if (d <= slab.hitRadius) {
                    // 正中：石板碎、矿全露
                    this.absorbMass += it.mass;
                    it.kill();
                    for (const pid of slab.pitItems) this.exposed.add(pid);
                    // 浮岛自己也要让开：横在岛上会盖住刚砸出来的矿
                    this.sky?.shatter();
                    this.hud?.hint('板子被砸碎了，底下的矿全露出来');
                } else if (d <= slab.grazeRadius) {
                    // 擦边：只裂一半，隔一件露一件；石板还得自己吸
                    slab.pitItems.forEach((pid, i) => { if (i % 2 === 0) this.exposed.add(pid); });
                    this.hud?.hint('板子砸裂了——先吸走它，剩下的矿才出得来');
                } else {
                    this.hud?.hint('没砸到板子，先把它吸走');
                }
            }
        }

        // 其它可砸目标按“落点”算：塔 / 平台是朝倒向飞出去的，不是原地塌
        for (const c of this.level.crushTargets ?? []) {
            const it = this.items.find((v) => v.def.id === c.id);
            if (!it?.alive) continue;
            const d = Math.hypot(it.def.pos[0] - lx, it.def.pos[2] - lz);
            if (d > (c.radius ?? 1.5)) continue;
            this.absorbMass += it.mass;
            it.kill();
            for (const id of c.reveal) this.exposed.add(id);
        }

        const r = this.level.chainRadius ?? 1.5;
        let hit = 0;
        for (const it of this.items) {
            if (!it.alive) continue;
            if (!this.level.collapseRoots?.includes(it.def.id)) continue;
            const d = Math.hypot(it.def.pos[0] - x, it.def.pos[2] - z);
            if (d > r) continue;
            this.absorbMass += it.mass;
            it.kill();
            hit += 1;
        }
        if (hit > 0) {
            this.hud?.hint('砸断了塔腿——整座塔跟着塌');
        }
    }

    private bounce(it: SuckItemView, reason: 'blocked' | 'heavy' | 'high'): void {
        const now = performance.now();
        const last = this.lastBounceAt.get(it.def.id) ?? 0;
        if (now - last < 280) return; // 同一件 280ms 内只弹一次
        this.lastBounceAt.set(it.def.id, now);

        // 位移必须打在稳定基准上、并精确落回基准。
        // 之前拿 node.position 当起点，磁核停在一根柱子旁时每秒被弹十几次，
        // 柱子会一路滑到岛缘（实测偏了 1.33），看起来就是“这根永远吸不掉”。
        if (!it.tumbled && it.state === 'idle') {
            const n = it.node;
            const home = it.home.clone();
            tween(n)
                .to(0.07, { position: new Vec3(home.x + 0.035, home.y, home.z) })
                .to(0.07, { position: new Vec3(home.x - 0.03, home.y, home.z) })
                .to(0.07, { position: home })
                .start();
        }
        this.sfx?.play('snap', 0.3);

        if (now - this.lastHintAt < 1100) return;
        this.lastHintAt = now;
        if (reason === 'heavy') {
            // 说清“还差几级”，比“太重”有用：玩家立刻知道目标，而不是反复贴上去试
            const need = MAGNET_TIERS.find((t) => it.mass <= t.massCap + 1e-6);
            this.hud?.hint(need ? `这件太重，${need.level} 级磁力才吸得动` : '这件太重，再升一级磁力');
        }
        else if (reason === 'high') this.hud?.hint('够不到——先把下面拆空，让它塌下来');
        else this.hud?.hint('被上面压着，先吸掉撑着它的');
    }

    private spawnScar(it: SuckItemView): void {
        if (!this.root) return;
        const p = it.pos;
        const r = Math.max(0.1, Math.min(0.4, it.def.size[0] * 0.35));
        const n = attachScar(this.root, p.x, p.z, r, this.lib);
        // 凹坑只留最近 18 个：几百个叠在中心会糊成一块恶心的灰斑
        this.scars.push(n);
        if (this.scars.length > 18) {
            const old = this.scars.shift();
            if (old) old.active = false;
        }
    }

    private finish(ratio: number): void {
        this.cleared = true;
        this.running = false;
        const stars = starsFor(ratio, this.level.starRatio);
        const sec = Math.round(this.level.duration - this.timeLeft);
        this.sfx?.play('chord', 0.8);
        this.hud?.progress(`磁力 ${this.level_} · ${Math.round(ratio * 100)}%`);
        this.hud?.result(
            stars > 0 ? '岛吸空了' : '时间到了',
            `吸附 ${Math.round(ratio * 100)}% · 磁力 ${this.level_} 级 · 用时 ${sec} 秒 · ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`,
            stars,
        );
    }

    // ---------- 调试 ----------

    debugState() {
        const ratio = this.absorbMass / this.totalMass;
        return {
            level: this.level_,
            mass: Math.round(this.absorbMass),
            total: Math.round(this.totalMass),
            ratio: Math.round(ratio * 1000) / 1000,
            combo: this.combo,
            timeLeft: Math.round(this.timeLeft * 10) / 10,
            alive: this.items.filter((i) => i.alive).length,
            stars: starsFor(ratio, this.level.starRatio),
            running: this.running,
            core: this.core ? [Math.round(this.core.x * 100) / 100, Math.round(this.core.z * 100) / 100] : null,
        };
    }

    debugMove(x: number, z: number): void { this.core?.setTarget(x, z); }

    /** 直接触发整岛下沉，用来单独验证演出，不必先把岛吸到 80%。 */
    debugSink(): void {
        this.sinking = true;
        this.sinkK = 0;
        this.settleT = 0;
        this.hud?.hint('岛被吸塌了，往下沉');
    }

    /** 一键吸走所有当前可吸的物件，用于验证结算。 */
    debugVacuum(): number {
        let n = 0;
        for (const it of this.items) {
            if (!it.alive || it.def.fixed) continue;
            if (!canSuck(it.def, 6)) continue;
            it.beginPull(3, this.core?.x ?? 0, this.core?.z ?? 0);
            n += 1;
        }
        return n;
    }
}

function tierHint(level: number): string {
    if (level >= MAGNET_TIERS.length) return '磁力到顶了，什么都吸得动';
    const names: Record<number, string> = {
        2: '能吸齿轮了',
        3: '能吸搪瓷板了',
        4: '能吸横梁和平台了',
        5: '能吸塔段和底座了',
        6: '能吸岛基了',
    };
    return names[level] ?? `磁力 ${level} 级`;
}

