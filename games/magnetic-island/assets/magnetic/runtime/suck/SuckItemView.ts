// 单件可吸物：idle → (struggle) → pulling → dead。
// 吸附是纯位移 + 缩放，不做物理。质感全靠“先挣扎一下、再被拽走”的节奏。
import { Layers, Material, MeshRenderer, Node, Quat, Vec3, primitives, tween, utils } from 'cc';
import type { SuckItemDef } from '../../core/suck-types';
import type { MaterialLibrary } from '../visual/material-lib';
import { attachItemVisual } from './SuckKit';
import { ITEM_VISUAL_SCALE } from '../../core/visual-manifest';

/** 已经有手绘插画的物件：只有出现在这里的 kind 才走 sprite，其余仍旧用几何体。 */
// 实测塔身不能 sprite 化：塔是 3~4 段叠起来的，每段一张 1:1 插画会变成一摞纸片。
// 适合的是"单体、轮廓简单、几何体读不出细节"的件，先留空，等对应插画齐了再逐个打开。
// panel 试过，不行：搪瓷板是 0.08 厚的躺平板，插画贴到竖直面片上会立起来，
// 满岛碎白片比原来的薄板更乱。躺平的薄件不能用竖直 sprite。
const SPRITE_KINDS: ReadonlySet<string> = new Set(['gear']);
const FLIP_Y = new Quat();
Quat.fromAxisAngle(FLIP_Y, Vec3.UNIT_Y, Math.PI);
/** 所有 sprite 共用一张 1×1 面片。 */
let quadMesh: ReturnType<typeof utils.createMesh> | null = null;
/** 接地阴影：全岛共用一张圆盘和一个材质实例，200 多件才能合批成一次 draw call。 */
let shadowMesh: ReturnType<typeof utils.createMesh> | null = null;
let shadowMat: Material | null = null;
const SHADOW_COLOR = [0.318, 0.484, 0.203, 1] as const;

/** 字符串哈希：同一关里的岩柱按 id 分流到三张不同形状的插画，避免一眼看出复制。 */
function hashOf(id: string): number {
    let h = 0;
    for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) | 0;
    return Math.abs(h);
}

function spriteKeyFor(def: SuckItemDef): string {
    if (!SPRITE_KINDS.has(def.kind)) return '';
    // 齿轮/基座只有黄铜一色，其余 kind 按搪瓷色分图
    if (def.kind === 'gear') return 'gear';
    if (def.kind === 'base') return 'base';
    if (def.kind === 'rock') return `rock-${hashOf(def.id) % 3}`;
    return `panel-${def.color ?? 'cream'}`;
}

/** 各 kind 的画布倍数：插画四周留白不同，统一倍数会让岩石过大、板过小。 */
function spriteScaleFor(kind: string): number {
    if (kind === 'gear') return 1.45;
    if (kind === 'base') return 1.12;
    if (kind === 'rock') return 1.02;
    return 1.3;
}

export type ItemState = 'idle' | 'struggle' | 'pulling' | 'dead';

const CORE_Y = 0.52;

export class SuckItemView {
    readonly node: Node;
    readonly def: SuckItemDef;
    state: ItemState = 'idle';
    /** 挣扎时长：质量越大越久，读成“这东西很重”。 */
    private struggleT = 0;
    private struggleTotal = 0;
    private pullSpeed = 0;
    /** 被吸走的时间：前 0.12s 放大 8%（“被磁力猛地一拽”），再用 0.12s 弹回。 */
    private pullT = 0;
    private shrink = 1;
    /** 已经倒过一次：不再参与“吸不动就弹一下”的位移演出，避免把倒地位置弹回去 */
    tumbled = false;
    /** 落地后的短暂禁吸：塌落动画还没播完就被吸走，玩家根本看不到“倒下”这件事 */
    private lockT = 0;
    private readonly base = new Vec3();
    private readonly tmp = new Vec3();

    constructor(parent: Node, def: SuckItemDef, lib: MaterialLibrary) {
        this.def = def;
        this.node = new Node(`物-${def.id}`);
        this.node.layer = Layers.Enum.DEFAULT;
        this.node.setParent(parent);
        const [x, y, z] = def.pos;
        this.node.setPosition(x, y, z);

        this.base.set(x, y, z);
        if (def.yaw) this.spinYaw = def.yaw;
        // 三层：node 管位置和缩放，facing 每帧对准相机，spin 只做平面内翻滚。
        // 分成三层是因为朝向和翻滚会互相覆盖：写在同一层上，翻到 90° 就变成一条线
        this.facing = new Node('朝向');
        this.facing.layer = Layers.Enum.DEFAULT;
        this.facing.setParent(this.node);
        this.spin = new Node('翻滚');
        this.spin.layer = Layers.Enum.DEFAULT;
        this.spin.setParent(this.facing);
        this.sprite = spriteKeyFor(def);
        if (this.sprite) this.attachSprite(def, lib);
        else attachItemVisual(this.spin, def, lib);
        // 视觉放大 1.3：俯视 30° 下 0.7 米的件在 600px 屏上只有 25px，放大才认得出是什么。
        // 只放大视觉，吸附判定仍用 def.size，手感不变
        const small = def.kind === 'gear' || def.kind === 'beam' || def.kind === 'panel' || def.kind === 'rock' ? 0.82 : 1.0;
        const s = ITEM_VISUAL_SCALE * small;
        const sy = def.kind === 'tower' ? ITEM_VISUAL_SCALE * 1.16 : s;
        this.spin.setScale(s, sy, s);
        if (this.spinYaw) this.spin.setRotationFromEuler(0, this.spinYaw, 0);
        this.shadow = this.attachShadow(parent, def, lib);
    }

    private readonly shadow: Node | null;
    private readonly shadowR: number = 0;
    /** 影子钉在物件底面所在的高度：物件被塌落到别处时影子跟着走，但不会飘起来 */
    private readonly groundY: number = 0;

    /**
     * 接地阴影：一圈略暗的软边圆盘。
     * 没有这一层，物件就是“贴”在草地上的色块；有了影子才有落地感和体积感，
     * 也是把物件从同色背景里分离出来的最便宜手段（比描边少一半开销）。
     */
    private attachShadow(parent: Node, def: SuckItemDef, lib: MaterialLibrary): Node {
        if (!shadowMesh) {
            // 16 边形最高点略高、边缘略低，做出中间深边缘浅的软边
            shadowMesh = utils.createMesh(primitives.cylinder(1, 1, 0.006, { radialSegments: 16 }));
        }
        if (!shadowMat) shadowMat = lib.flat([SHADOW_COLOR[0], SHADOW_COLOR[1], SHADOW_COLOR[2], SHADOW_COLOR[3]]);
        const n = new Node(`影-${def.id}`);
        n.layer = Layers.Enum.DEFAULT;
        n.setParent(parent);
        const bottom = def.pos[1] - def.size[1] * 0.5 + 0.010;
        n.setPosition(def.pos[0], bottom, def.pos[2]);
        const r = Math.max(def.size[0], def.size[2]) * 0.60;
        n.setScale(r, 1, r);
        const mr = n.addComponent(MeshRenderer) as MeshRenderer;
        mr.mesh = shadowMesh;
        mr.material = shadowMat;
        mr.shadowCastingMode = 0;
        mr.receiveShadow = 0;
        (this as { shadowR?: number }).shadowR = r;
        (this as { groundY?: number }).groundY = bottom;
        return n;
    }

    private spinYaw = 0;
    private readonly facing: Node;
    private readonly spin: Node;
    private readonly sprite: string;

    /** 手绘 sprite：一张永远对准相机的面片，尺寸取包围盒最大边。 */
    private attachSprite(def: SuckItemDef, lib: MaterialLibrary): void {
        if (!quadMesh) quadMesh = utils.createMesh(primitives.quad());
        // 插画自带厚度和投影，画布按最大边放大一点，避免比原几何显得小
        const s = Math.max(def.size[0], def.size[1], def.size[2]) * spriteScaleFor(def.kind);
        const n = new Node('贴片');
        n.layer = Layers.Enum.DEFAULT;
        n.setParent(this.spin);
        n.setScale(s, s, 1);
        const mr = n.addComponent(MeshRenderer) as MeshRenderer;
        mr.mesh = quadMesh;
        mr.material = lib.sprite(this.sprite);
        mr.shadowCastingMode = 1;
        mr.receiveShadow = 0;
    }

    /** 让插画永远正对相机：只在 sprite 模式下有意义，几何体模式是空操作。 */
    faceCamera(cam: Node | null): void {
        // 影子跟随：x/z 跟物件走、y 钉在底面高度，半径跟着物件缩放一起缩
        if (this.shadow && this.shadow.isValid && this.shadow.active) {
            const p = this.node.position;
            this.shadow.setPosition(p.x, this.groundY, p.z);
            const k = this.node.scale.x * this.shadowR;
            this.shadow.setScale(Math.max(0.02, k), 1, Math.max(0.02, k));
        }
        if (!this.sprite || !cam) return;
        const q = new Quat();
        Quat.multiply(q, cam.worldRotation, FLIP_Y);
        this.facing.setWorldRotation(q);
    }

    get mass(): number { return this.def.mass; }
    get alive(): boolean { return this.state !== 'dead'; }
    get pos(): Vec3 { return this.node.position; }
    /**
     * 稳定基准位置（开局摆放位置，塌落后是落地位置）。
     * 弹动演出必须打在它上面：拿 node.position 当基准，反复弹会把物件一路弹着滑走
     * （实测一根柱子被弹到离原位 1.33 的岛缘，看起来就是“这根吸不掉”）。
     */
    get home(): Vec3 { return this.base; }

    /** 落地演出期间锁住：这 0.6 秒里吸不动，让“倒下来”先被看见。 */
    get locked(): boolean { return this.lockT > 0; }

    /** 开始挣扎（大件被吸前的 0.3 秒）。 */
    beginStruggle(): void {
        if (this.state !== 'idle') return;
        this.state = 'struggle';
        this.struggleTotal = Math.min(0.5, 0.14 + this.def.mass * 0.006);
        this.struggleT = this.struggleTotal;
    }

    /** 拉走速度：越重越慢，但不能为 0。 */
    private speedFor(): number {
        return 2.2 + Math.min(4.2, 6.4 - (this.def.mass / 40));
    }

    /** 正式开始被拉走。 */
    beginPull(radius: number, coreX: number, coreZ: number): void {
        if (this.state === 'pulling' || this.state === 'dead') return;
        this.state = 'pulling';
        this.pullSpeed = this.speedFor();
        this.pullT = 0;
        void radius; void coreX; void coreZ;
    }

    /** 返回 true 表示这一帧被吸进去了。 */
    update(dt: number, coreX: number, coreZ: number, radius: number): boolean {
        if (this.state === 'dead') return false;
        if (this.lockT > 0) this.lockT -= dt;
        if (this.state === 'struggle') {
            this.struggleT -= dt;
            // 原地高抖：读成“被磁力扯得发抖”
            const k = 0.045 * Math.max(0, this.struggleT / this.struggleTotal);
            this.tmp.set(this.base.x + Math.sin(performance.now() * 0.09) * k, this.base.y + Math.cos(performance.now() * 0.11) * k * 0.6, this.base.z + Math.sin(performance.now() * 0.07 + 1) * k);
            this.node.setPosition(this.tmp);
            if (this.struggleT <= 0) {
                // 挣扎结束必须补速度：否则重件会停在 pulling 态却永远不动
                this.state = 'pulling';
                this.pullSpeed = this.speedFor();
            }
            return false;
        }
        if (this.state !== 'pulling') return false;

        const p = this.node.position;
        const dx = coreX - p.x;
        const dz = coreZ - p.z;
        const dy = CORE_Y - p.y;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 0.34) {
            this.state = 'dead';
            this.node.active = false;
            if (this.shadow && this.shadow.isValid) this.shadow.active = false;
            return true;
        }
        const t = Math.min(1, dt * 8);
        // 越靠近越快，读成“被吸进去”
        const boost = 1 + Math.max(0, 1 - dist / Math.max(0.001, radius)) * 1.6;
        const v = this.pullSpeed * boost;
        // 关键：单帧位移不得超过剩余距离的一半，否则高速重件会穿过磁核飞出去
        const stepLen = Math.min(v * dt, dist * 0.5);
        this.node.setPosition(
            p.x + (dx / dist) * stepLen,
            p.y + (dy / dist) * stepLen,
            p.z + (dz / dist) * stepLen,
        );
        this.shrink += (0.1 - this.shrink) * t * 2;
        // overshoot：起步先胀 8% 再回落，读作“被猛拽了一下”，不是匀速缩小
        this.pullT += dt;
        const pop = this.pullT < 0.12
            ? 1 + (this.pullT / 0.12) * 0.08
            : 1.08 - Math.min(1, (this.pullT - 0.12) / 0.12) * 0.08;
        const s = Math.max(0.08, this.shrink * pop);
        this.node.setScale(s, s, s);
        return false;
    }

    /**
     * 失去支撑：整件朝 (dx,dz) 方向砸下去，落地后继续可吸。
     * 距离、翻滚轴、抛物线高度都带随机：同一个塔倒两次，落点不会一模一样，
     * 砸出来的散落也不像“统一动画”。
     */
    tumble(dx: number, dz: number): void {
        if (this.state === 'pulling' || this.state === 'dead') return;
        this.tumbled = true;
        const n = this.node;
        const from = n.position.clone();
        const yaw = this.spin.eulerAngles.y;
        const rnd = Math.random;
        const flat = !!this.sprite; // 插画只做平面内翻滚，带 x/y 旋转会翻成一条线
        // 远近比原来拉得更开（0.85~2.6）、方向再抖 ±21°：
        // 只抖角度不改距离时，几块会落在同一段圆弧上，看起来还是“全倒向一个点”
        const dist = 0.85 + rnd() * 1.75;
        const ang = Math.atan2(dz, dx) + (rnd() - 0.5) * 0.75;
        const vx = Math.cos(ang);
        const vz = Math.sin(ang);
        const spinZ = 62 + rnd() * 64;                   // 62 ~ 126°
        const spinX = flat ? 0 : (rnd() - 0.5) * 44;
        const spinY = flat ? 0 : (rnd() - 0.5) * 68;
        const arc = 0.35 + rnd() * 0.5;
        const fall = new Vec3(from.x + vx * dist, 0.28, from.z + vz * dist);
        const peak = new Vec3(
            (from.x + fall.x) / 2 + (rnd() - 0.5) * 0.45,
            Math.max(from.y, 0.8) + arc,
            (from.z + fall.z) / 2 + (rnd() - 0.5) * 0.45,
        );
        const bounce = new Vec3(fall.x + vx * 0.14, fall.y + 0.12, fall.z + vz * 0.14);
        tween(n)
            // 失重：先往上抽一点
            .to(0.11, { position: new Vec3(from.x, from.y + 0.14, from.z) })
            .to(0.24, { position: peak }, { easing: 'sineOut' })
            .to(0.28, { position: fall }, { easing: 'quadIn' })
            // 落地 squash：横向撑开、竖向压扁，再弹回。没有这一帧，落地像“贴图滑过去”
            .to(0.06, { scale: new Vec3(1.14, 0.84, 1.14) }, { easing: 'quadOut' })
            .to(0.09, { position: bounce, scale: new Vec3(0.97, 1.05, 0.97) }, { easing: 'quadOut' })
            .to(0.13, { position: fall, scale: Vec3.ONE }, { easing: 'quadIn' })
            .call(() => { this.base.set(fall); })
            .start();
        // 旋转单独一条时间轴，和位移对齐：翻滚在 spin 层，不会被朝向覆盖
        tween(this.spin)
            .to(0.11, { eulerAngles: new Vec3(0, 0, spinZ * 0.1) })
            .to(0.24, { eulerAngles: new Vec3(spinX * 0.35, yaw + spinY * 0.35, spinZ * 0.32) }, { easing: 'sineOut' })
            .to(0.28, { eulerAngles: new Vec3(spinX, yaw + spinY, spinZ) }, { easing: 'quadIn' })
            .to(0.22, { eulerAngles: new Vec3(spinX * 1.16, yaw + spinY * 1.12, spinZ * 1.14) }, { easing: 'quadOut' })
            .start();
        this.state = 'idle';
        this.lockT = 1.0;
    }

    /** 直接被吞（下沉收尾用），不走位移。 */
    kill(): void {
        if (this.state === 'dead') return;
        this.state = 'dead';
        this.node.active = false;
        if (this.shadow && this.shadow.isValid) this.shadow.active = false;
    }

    dispose(): void {
        if (this.shadow && this.shadow.isValid) this.shadow.destroy();
        this.node.destroy();
    }
}
