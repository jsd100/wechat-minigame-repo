// 磁核视觉组合层：实体核、白星、流体壳、双极光带、地面魔法阵、光丝与粒子。
// 只消费 MagnetFeel 的视觉包络；吸附判定仍然在 SuckScene。
import { Layers, Material, Node, Vec3, Vec4, primitives, utils } from 'cc';
import type { MaterialLibrary } from '../visual/material-lib';
import { attachMesh } from '../visual/model-kit';
import { hexToSrgb } from '../visual/diorama/material';
import type { MagnetFeel } from './magnet-feel';
import {
    buildAuroraRibbon,
    buildCoreAura,
    buildFacetedSphere,
    buildMagnetField,
    buildSparkRing,
    buildThreadStrip,
    MAGNET_COLORS,
} from './magnet-geometry';

const CORE_Y = 0.52;
const RING_Y = 0.30;

function color4(hex: string, alpha = 1): Vec4 {
    const c = hexToSrgb(hex);
    return new Vec4(c[0], c[1], c[2], alpha);
}

function ownNode(name: string, parent: Node): Node {
    const n = new Node(name);
    n.layer = Layers.Enum.DEFAULT;
    n.setParent(parent);
    return n;
}

export class MagnetVisuals {
    readonly root: Node;
    readonly fieldRoot: Node;

    private readonly body: Node;
    private readonly aura: Node;
    private readonly star: Node;
    private readonly seam: Node;
    private readonly shellA: Node;
    private readonly shellB: Node;
    private readonly ribbonA: Node;
    private readonly ribbonB: Node;
    private readonly fieldPulse: Node;
    private readonly thread: Node;
    private readonly spark: Node;
    private readonly ribbonMat: Material;
    private readonly fieldMat: Material;
    private readonly seamMat: Material;
    private time = 0;
    private pulseScale = 1;
    private gold = false;

    constructor(parent: Node, lib: MaterialLibrary) {
        this.root = ownNode('磁核视觉', parent);

        this.aura = ownNode('aura', this.root);
        this.aura.setPosition(0, 0, -0.34);
        attachMesh(this.aura, buildCoreAura(0.82, 40), lib.magnet('aura'), false);

        this.body = ownNode('body', this.root);
        attachMesh(this.body, buildFacetedSphere(0.32, 12), lib.magnet('core'), false);

        // 白星不埋在球心：压扁后贴在球面前上方，读成釉面上的高光点。
        this.star = ownNode('star', this.root);
        this.star.setPosition(0.060, 0.085, 0.292);
        this.star.setScale(0.26, 0.26, 0.18);
        attachMesh(this.star, utils.createMesh(primitives.sphere(0.12, { segments: 12 })), lib.magnet('star'), false);

        this.seam = ownNode('seam', this.body);
        this.seam.setRotationFromEuler(90, 0, 8);
        attachMesh(this.seam, utils.createMesh(primitives.torus(0.34, 0.007, { radialSegments: 4, tubularSegments: 32 })), lib.magnet('seam'), false);

        this.shellA = ownNode('shell-a', this.root);
        attachMesh(this.shellA, utils.createMesh(primitives.sphere(0.36, { segments: 12 })), lib.magnet('shell'), false);
        this.shellB = ownNode('shell-b', this.root);
        attachMesh(this.shellB, utils.createMesh(primitives.sphere(0.42, { segments: 12 })), lib.magnet('shell'), false);

        this.ribbonMat = lib.magnet('ribbon');
        this.ribbonA = ownNode('ribbon-a', this.root);
        this.ribbonA.setRotationFromEuler(62, 0, 8);
        attachMesh(this.ribbonA, buildAuroraRibbon(0.44, 0.160, 48, 0.09, 2), this.ribbonMat, false);
        this.ribbonB = ownNode('ribbon-b', this.root);
        this.ribbonB.setRotationFromEuler(-18, 0, -18);
        attachMesh(this.ribbonB, buildAuroraRibbon(0.60, 0.120, 36, 0.07, 3), this.ribbonMat, false);

        this.fieldRoot = ownNode('field-root', this.root);
        this.fieldRoot.setPosition(0, RING_Y - CORE_Y, 0);
        this.fieldPulse = ownNode('field-pulse', this.fieldRoot);
        this.fieldMat = lib.magnet('field');
        this.fieldMat.setProperty('mainColor', color4(MAGNET_COLORS.field));
        attachMesh(this.fieldPulse, buildMagnetField(), this.fieldMat, false);

        this.thread = ownNode('thread', this.root);
        attachMesh(this.thread, buildThreadStrip(0.018), lib.magnet('thread'), false);
        this.thread.active = false;

        this.spark = ownNode('spark', this.root);
        attachMesh(this.spark, buildSparkRing(16, 0.4), lib.magnet('spark'), false);
        this.spark.active = false;

        this.seamMat = lib.magnet('seam');
    }

    setCombo(combo: number): void {
        const gold = combo >= 8;
        if (gold === this.gold) return;
        this.gold = gold;
        const field = gold ? MAGNET_COLORS.gold : MAGNET_COLORS.field;
        const seam = gold ? MAGNET_COLORS.gold : MAGNET_COLORS.cream;
        this.fieldMat.setProperty('mainColor', color4(field));
        this.seamMat.setProperty('mainColor', color4(seam, 0.65));
    }

    pulse(strength: number): void {
        this.pulseScale = 1 + strength;
    }

    burst(_mass: number): void {
        this.spark.active = true;
    }

    update(dt: number, feel: MagnetFeel, dir: Vec3, fieldScale: number, distance = 1): void {
        this.time += dt;
        const tension = feel.tension;
        const snap = feel.snap;

        this.body.setRotationFromEuler(0, this.time * 10, 0);
        this.star.setRotationFromEuler(0, -this.time * 7, 0);
        this.body.setScale(1 + snap * 0.12, 1 - snap * 0.08, 1 + snap * 0.12);
        const auraScale = 1 + snap * 0.08;
        this.aura.setScale(auraScale, auraScale, 1);
        this.seam.setRotationFromEuler(0, 0, 8 + tension * 8);

        this.shellA.setRotationFromEuler(0, this.time * 16, 0);
        this.shellB.setRotationFromEuler(0, -this.time * 11, 0);

        this.ribbonA.setRotationFromEuler(62 + tension * 8, this.time * 18, 8);
        this.ribbonB.setRotationFromEuler(-18 - tension * 5, -this.time * 12, -18);
        const stretch = 1 + tension * 0.14;
        this.ribbonA.setScale(stretch, 1, stretch);
        this.ribbonB.setScale(1 + tension * 0.08, 1, 1 + tension * 0.08);
        this.ribbonMat.setProperty('magnetTension', tension);
        this.ribbonMat.setProperty('magnetDir', new Vec4(dir.x, 0, dir.z, 0));
        this.ribbonMat.setProperty('magnetTime', this.time);

        const pulse = 1 + snap * 0.04 + (this.pulseScale - 1);
        this.fieldPulse.setScale(pulse, 1, pulse);

        const len = distance > 0.01 ? distance : Math.max(0.2, fieldScale);
        const hasThread = tension > 0.03 && (Math.abs(dir.x) + Math.abs(dir.z) > 0.001);
        this.thread.active = hasThread;
        if (hasThread) {
            const angle = Math.atan2(dir.z, dir.x) * 180 / Math.PI;
            this.thread.setRotationFromEuler(0, -angle, 0);
            this.thread.setScale(len, 1, 1);
        }

        const sparkOn = feel.phase === 'snap' || feel.settle > 0;
        this.spark.active = sparkOn;
        if (sparkOn) {
            const s = 0.35 + snap * 0.9 + feel.settle * 0.2;
            this.spark.setScale(s, 1, s);
            this.spark.setRotationFromEuler(0, this.time * 40, 0);
        }

        this.star.setScale(0.26 * (1 + snap * 0.15), 0.26 * (1 + snap * 0.15), 0.18 * (1 + snap * 0.15));
        this.pulseScale += (1 - this.pulseScale) * Math.min(1, dt * 6);
    }

    destroy(): void {
        this.root.destroy();
    }
}
