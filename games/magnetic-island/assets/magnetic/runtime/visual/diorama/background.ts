// 360° 远景：近浮石、中远岛、远云带。全部绕 Y 轴均布，不投影，不参与碰撞。
import { Layers, Node, primitives, utils } from 'cc';
import type { MaterialLibrary } from '../material-lib';
import { attachMesh } from '../model-kit';
import { VISUAL_PALETTE } from '../../../core/visual-palette';
import { hexToSrgb } from './material';

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return (): number => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

export function buildDioramaBackground(parent: Node, lib: MaterialLibrary): Node {
    const host = new Node('DioramaBackground');
    host.layer = Layers.Enum.DEFAULT;
    host.setParent(parent);
    const rnd = seeded(97);

    // 近浮石：6–10 块，贴着岛缘，提供“浮”的参照，不抢主体。
    const nearCount = 0;
    for (let i = 0; i < nearCount; i += 1) {
        const angle = (Math.PI * 2 * i) / nearCount + (rnd() - 0.5) * 0.35;
        const radius = 11.0 + rnd() * 3.0;
        const node = new Node(`近浮石-${i}`);
        node.layer = Layers.Enum.DEFAULT;
        node.setParent(host);
        node.setPosition(Math.cos(angle) * radius, -2.0 + rnd() * 1.0, Math.sin(angle) * radius);
        const s = 0.10 + rnd() * 0.10;
        node.setScale(s * (1.0 + rnd() * 0.5), s * (0.45 + rnd() * 0.3), s * (0.75 + rnd() * 0.35));
        node.setRotationFromEuler((rnd() - 0.5) * 40, rnd() * 360, (rnd() - 0.5) * 25);
        const [r, g, b] = hexToSrgb(rnd() > 0.55 ? VISUAL_PALETTE.rockMid : VISUAL_PALETTE.rockShade);
        attachMesh(node, utils.createMesh(primitives.sphere(1, { segments: 5 })), lib.flat([r, g, b, 1]), false);
    }

    // 中远岛：8 个，半径 30–50，雾化后只留剪影和草顶；用球体而不是圆锥，避免“灯罩”剪影。
    const midCount = 6;
    for (let i = 0; i < midCount; i += 1) {
        const angle = (Math.PI * 2 * i) / midCount + (rnd() - 0.5) * 0.4;
        const radius = 44 + rnd() * 18;
        const s = 2.0 + rnd() * 1.2;
        const node = new Node(`远岛-${i}`);
        node.layer = Layers.Enum.DEFAULT;
        node.setParent(host);
        node.setPosition(Math.cos(angle) * radius, -3.2 + rnd() * 2.0, Math.sin(angle) * radius);
        node.setScale(s, s * 0.9, s);
        const [rr, rg, rb] = hexToSrgb(VISUAL_PALETTE.rockShade);
        attachMesh(node, utils.createMesh(primitives.cylinder(0.88, 0.52, 1.0, { radialSegments: 6 })), lib.flat([rr, rg, rb, 1]), false);
        const grass = new Node('草顶');
        grass.layer = Layers.Enum.DEFAULT;
        grass.setParent(node);
        grass.setPosition(0, 0.52, 0);
        grass.setScale(0.92, 1, 0.92);
        const [gr, gg, gb] = hexToSrgb(VISUAL_PALETTE.grassShade);
        attachMesh(grass, utils.createMesh(primitives.cylinder(1.0, 0.92, 0.14, { radialSegments: 6 })), lib.flat([gr, gg, gb, 1]), false);
    }

    // 远云带：8–12 团，压扁的球，雾色/半透明，只负责封住地平线。
    const farCount = 10;
    for (let i = 0; i < farCount; i += 1) {
        const angle = (Math.PI * 2 * i) / farCount + (rnd() - 0.5) * 0.45;
        const radius = 30 + rnd() * 30;
        const node = new Node(`远云-${i}`);
        node.layer = Layers.Enum.DEFAULT;
        node.setParent(host);
        node.setPosition(Math.cos(angle) * radius, -3.8 + rnd() * 2.0, Math.sin(angle) * radius);
        const s = 1.4 + rnd() * 2.2;
        node.setScale(s, s * 0.35, s);
        attachMesh(node, utils.createMesh(primitives.sphere(1, { segments: 8 })), lib.cloud(0.42), false);
    }

    return host;
}
