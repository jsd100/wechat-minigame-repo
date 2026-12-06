import {
  _decorator, Component, Node, Sprite, SpriteFrame, Material, Texture2D,
  resources, UITransform, Color, Label, Vec3, Rect, Size, view, ResolutionPolicy, director,
  Camera, RenderTexture, gfx, Layers, Canvas, Graphics, UIOpacity,
} from 'cc';
import { SpikeLinePreview, LinePoint } from './SpikeLinePreview';
import { SpikeTouchInput } from './SpikeTouchInput';
import { KillImpact } from '../core/KillImpact';
const { ccclass } = _decorator;

type TexMap = Record<string, Texture2D>;
type MatMap = Record<string, Material>;

function getQuery(): Record<string, string> {
  const out: Record<string, string> = {};
  const search = typeof location !== 'undefined' && location.search ? location.search : '';
  for (const part of search.replace(/^\?/, '').split('&')) {
    if (!part) continue;
    const i = part.indexOf('=');
    const k = i >= 0 ? part.slice(0, i) : part;
    const v = i >= 0 ? part.slice(i + 1) : '';
    try { out[decodeURIComponent(k)] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}

function makeSF(tex: Texture2D): SpriteFrame {
  const sf = new SpriteFrame();
  // The spike loads raw Texture2D assets. Cocos' dynamic atlas would otherwise
  // repack them and point every frame at the wrong atlas region (paper-shard
  // diamonds around the ink burst). Keep these runtime frames un-packed.
  (tex as any).packable = false;
  sf.texture = tex;
  sf.rect = new Rect(0, 0, tex.width, tex.height);
  sf.originalSize = new Size(tex.width, tex.height);
  (sf as any).packable = false;
  return sf;
}

function loadTex(path: string): Promise<Texture2D> {
  return new Promise((resolve, reject) => {
    resources.load(`spike/${path}/texture`, Texture2D, (err, tex) => {
      if (err || !tex) reject(err || new Error(`texture missing: ${path}`));
      else resolve(tex);
    });
  });
}

function loadMat(path: string): Promise<Material> {
  return new Promise((resolve, reject) => {
    resources.load(`spike/materials/${path}`, Material, (err, mat) => {
      if (err || !mat) reject(err || new Error(`material missing: ${path}`));
      else resolve(mat);
    });
  });
}

@ccclass('SpikeController')
export class SpikeController extends Component {
  private tex: TexMap = {};
  private mat: MatMap = {};
  private root!: Node;
  private bgFar!: Node; private bgMid!: Node; private bgNear!: Node;
  private world!: Node;
  private heroRoot!: Node;
  private heroDash!: Node;
  private heroPoseIdle!: Node; private heroPoseDash!: Node; private heroPoseSlash!: Node;
  private rigRoot!: Node; private rigHips!: Node; private rigTorso!: Node;
  private rigHead!: Node; private rigArmBack!: Node; private rigArmFront!: Node;
  private rigSkirtBack!: Node; private rigSkirtFront!: Node; private rigBlade!: Node;
  private rigFeet: Node[] = [];
  private rigParts: Node[] = [];
  private heroShadow!: Node;
  private ghostNodes: Node[] = [];
  private slashGhostNodes: Node[] = [];
  private enemyRoot!: Node; private enemyBody!: Node; private enemyCore!: Node;
  private enemyHalfL!: Node; private enemyHalfR!: Node;
  private line!: Node; private arc!: Node; private burst!: Node;
  private crack!: Node; private stamp!: Node;
  private snapshotCam?: Camera; private snapshotRT?: RenderTexture;
  private crackPane?: Node; private captured = false; private capturing = false;
  private hudRoot!: Node;
  private particles: Node[] = [];
  private shards: Node[] = [];
  private flash!: Node;
  private arcCore!: Node; private arcBody!: Node; private arcDry!: Node;
  private slashCrescent!: Node;
  private arcGhosts: Node[] = [];
  private shockRing!: Node; private shockOpacity!: UIOpacity;
  private coreFragL!: Node; private coreFragR!: Node;
  private impact = new KillImpact();
  private impactStarted = false;
  private impactPerfect = false;
  private impactT = 0;
  private hitstopRemaining = 0;
  private slowRemaining = 0;
  private lastSlashAngle = -70;
  private ktDebug = false;
  private ktLogged = false;
  private inkBar!: Node; private comboLabel!: Label;
  private title!: Node;
  private statsLabel?: Label;
  private time = 0;
  private freeze = false;
  private startT = 0;
  private ready = false;
  private mode: 'play' | 'auto' = 'play';
  private dashing = false;
  private hasDashed = false;
  private touchInput?: SpikeTouchInput;
  private linePreview?: SpikeLinePreview;
  private hide = '';
  private statsOn = false;
  private frames = 0; private lastFpsT = 0; private fps = 0;
  private draws = 0;

  start() {
    view.setDesignResolutionSize(750, 1334, ResolutionPolicy.FIXED_WIDTH);
    const q = getQuery();
    this.freeze = q.freeze === '1';
    this.startT = Math.max(0, Math.min(10, parseFloat(q.t || '0') || 0));
    // Gate default is real touch. The old 10s auto timeline stays available only
    // when mode=auto or a fixed t= screenshot query is used.
    this.mode = q.mode === 'auto' || Object.prototype.hasOwnProperty.call(q, 't') ? 'auto' : 'play';
    this.time = this.mode === 'auto' ? this.startT : 0.4;
    // Visual-gate scrub: kt=<ms> renders one exact kill-impact frame without
    // changing the production play path. It is used only for the six-frame sheet.
    const kt = parseFloat(q.kt || '');
    if (Number.isFinite(kt)) {
      this.mode = 'auto';
      this.time = 3.6;
      this.dashing = true;
      this.impactStarted = true;
      this.impactPerfect = q.perfect !== '0';
      this.impactT = Math.max(0, kt);
      this.lastSlashAngle = -70;
      this.ktDebug = true;
    }
    this.hide = q.hide || '';
    this.statsOn = q.stats === '1';
    this.build().catch((e) => console.error('SPIKE build failed', e));
  }

  private async build() {
    const names = [
      'hero/hero_dash',
      'hero/rig_v3/pose_idle','hero/rig_v3/pose_slash','hero/rig_v3/pose_dash',
      'hero/rig_v2/head_hat','hero/rig_v2/torso',
      'hero/rig_v2/arm_back','hero/rig_v2/arm_front',
      'hero/rig_v2/skirt_back','hero/rig_v2/skirt_front',
      'hero/rig_v2/blade','hero/rig_v2/foot_l','hero/rig_v2/foot_r',
      'enemy/enemy_body','enemy/enemy_core','enemy/enemy_half_l','enemy/enemy_half_r',
      'background/bg_far','background/bg_mid','background/bg_near',
      'vfx/gold_stroke','vfx/white_stroke','vfx/gold_arc','vfx/gold_particle','vfx/ink_splat','vfx/paper_shard','vfx/paper_crack',
      'ui/paper_card','ui/seal_red','ui/seal_plain','ui/ink_bar','ui/title','ui/seal_text','ui/hint','paper_tex',
    ];
    const mats = ['ink-hero','ink-enemy','ink-bg','ink-core-cinnabar','gold-additive','paper-crack'];
    const [textures, materials] = await Promise.all([
      Promise.all(names.map((n) => loadTex(n))),
      Promise.all(mats.map((m) => loadMat(m))),
    ]);
    names.forEach((n, i) => { this.tex[n] = textures[i]; });
    mats.forEach((m, i) => { this.mat[m] = materials[i]; });
    for (const k of ['ink-hero','ink-enemy','ink-bg','ink-core-cinnabar']) {
      this.mat[k].setProperty('paperTex', this.tex['paper_tex']);
    }
    // A little warm paper show-through keeps the hero from reading as a flat vector
    // cut-out at 1080p; the silhouette is still carried by the near-black mass.
    this.mat['ink-hero'].setProperty('inkDark', new Color(26, 24, 21, 255));
    this.mat['ink-hero'].setProperty('inkMid', new Color(72, 64, 53, 255));
    this.mat['ink-hero'].setProperty('paperScale', 3.0);
    this.mat['ink-hero'].setProperty('goldSide', 1.0);
    // The baked AI art already carries the one-sided gold accent. The spike disables the
    // material rim until the 1.5px rim shader is validated on a real rig; otherwise the
    // 1px alpha-neighbour test produces gold speckles on the paper texture.
    this.mat['ink-hero'].setProperty('goldWidth', 0.0);
    this.mat['ink-enemy'].setProperty('goldWidth', 0.0);
    this.mat['ink-bg'].setProperty('goldWidth', 0.0);
    this.mat['ink-core-cinnabar'].setProperty('goldWidth', 0.0);
    this.compose();
    if (this.mode === 'play') this.setupTouchInput();
    (window as any).__spike = this;
    this.ready = true;
    this.renderAt(this.time);
    this.anchorGhostToActors();
    console.log('SPIKE ready', names.length, 'textures', mats.length, 'materials');
  }

  onDestroy() {
    this.touchInput?.destroy();
    this.touchInput = undefined;
  }

  private setupTouchInput() {
    const canvasNode = this.node.parent;
    const ui = canvasNode ? canvasNode.getComponent(UITransform) : null;
    this.touchInput = new SpikeTouchInput(ui, {
      onStart: (p) => this.onTouchStart(p),
      onMove: (p) => this.onTouchMove(p),
      onEnd: (p) => this.onTouchEnd(p),
      onCancel: () => this.onTouchCancel(),
    });
    console.log('SPIKE input ready', ui ? `ui=${ui.width}x${ui.height}` : 'ui=missing');
  }

  private onTouchStart(p: LinePoint) {
    if (this.mode !== 'play' || this.dashing || !this.linePreview) return;
    this.linePreview.begin(p);
  }

  private onTouchMove(p: LinePoint) {
    if (this.mode !== 'play' || this.dashing || !this.linePreview) return;
    this.linePreview.move(p);
  }

  private onTouchEnd(p: LinePoint) {
    if (this.mode !== 'play' || this.dashing || !this.linePreview) return;
    const result = this.linePreview.end(p);
    if (!result) return;
    if (result.length >= 80) {
      this.hasDashed = true;
      this.linePreview.setGhostEnabled(false);
      this.linePreview.fadeOut(0.2);
      this.dashing = true;
      this.time = 3.2;
      const pts = result.points;
      if (pts.length >= 2) {
        const a = pts[0], b = pts[pts.length - 1];
        this.lastSlashAngle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      }
      this.impactStarted = false;
      this.impactT = 0;
      this.impactPerfect = false;
      this.hitstopRemaining = 0;
      this.slowRemaining = 0;
      console.log('SPIKE dash', Math.round(result.length), 'px', result.points.length, 'points');
    } else {
      this.linePreview.collapse();
      console.log('SPIKE short line', Math.round(result.length), 'px');
    }
  }

  private onTouchCancel() {
    if (!this.linePreview) return;
    this.linePreview.cancel();
  }

  private spriteNode(name: string, parent: Node, texName: string, w: number, h: number,
                     ax = 0.5, ay = 0.5, matName?: string): Node {
    const n = new Node(name);
    n.parent = parent;
    const ui = n.addComponent(UITransform);
    ui.setAnchorPoint(ax, ay);
    ui.setContentSize(w, h);
    const sp = n.addComponent(Sprite);
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    sp.trim = false;
    sp.spriteFrame = makeSF(this.tex[texName]);
    sp.color = new Color(255, 255, 255, 255);
    if (matName) (sp as any).customMaterial = this.mat[matName];
    return n;
  }

  private texNode(name: string, parent: Node, texName: string, ax = 0.5, ay = 0.5,
                  matName?: string, scale = 1): Node {
    const tex = this.tex[texName];
    return this.spriteNode(name, parent, texName, tex.width * scale, tex.height * scale, ax, ay, matName);
  }

  private labelNode(name: string, parent: Node, text: string, size: number, color: Color,
                    w: number, h: number, x = 0, y = 0): Label {
    const n = new Node(name); n.parent = parent;
    const ui = n.addComponent(UITransform); ui.setContentSize(w, h);
    const l = n.addComponent(Label);
    l.string = text; l.fontSize = size; l.lineHeight = Math.round(size * 1.18);
    l.color = color; l.horizontalAlign = Label.HorizontalAlign.CENTER;
    l.verticalAlign = Label.VerticalAlign.CENTER; l.overflow = Label.Overflow.SHRINK;
    n.setPosition(new Vec3(x, y, 0));
    return l;
  }

  private buildHeroRig() {
    // Exact spec 6.15.2 tree: 8 movable nodes, Hips has no Sprite.
    // SkirtFront is a Torso child; Blade is an ArmFront child. FootL/FootR
    // are static patches under SkirtFront and are NOT part of the 8.
    this.rigRoot = new Node('HeroRig'); this.rigRoot.parent = this.heroRoot;
    this.rigRoot.setScale(new Vec3(0.42, 0.42, 1));

    this.rigHips = new Node('Hips'); this.rigHips.parent = this.rigRoot;
    this.rigHips.setPosition(new Vec3(0, 425, 0));

    this.rigSkirtBack = this.texNode('SkirtBack', this.rigHips, 'hero/rig_v2/skirt_back', 0.5, 1, 'ink-hero');
    this.rigSkirtBack.setPosition(new Vec3(-10, 142, 0));
    this.rigSkirtBack.setScale(new Vec3(1.15, 1.2, 1));

    this.rigTorso = this.texNode('Torso', this.rigHips, 'hero/rig_v2/torso', 0.5, 0, 'ink-hero');
    this.rigTorso.setPosition(new Vec3(0, -46, 0));

    this.rigSkirtFront = this.texNode('SkirtFront', this.rigTorso, 'hero/rig_v2/skirt_front', 0.5, 1, 'ink-hero');
    this.rigSkirtFront.setPosition(new Vec3(8, 140, 0));
    this.rigSkirtFront.setScale(new Vec3(1.15, 1.2, 1));

    this.rigArmBack = this.texNode('ArmBack', this.rigTorso, 'hero/rig_v2/arm_back', 0.5, 0.92, 'ink-hero');
    this.rigArmBack.setPosition(new Vec3(-80, 520, 0));
    this.rigArmBack.angle = -30;

    this.rigHead = this.texNode('Head', this.rigTorso, 'hero/rig_v2/head_hat', 0.5, 0, 'ink-hero');
    this.rigHead.setPosition(new Vec3(0, 465, 0));

    this.rigArmFront = this.texNode('ArmFront', this.rigTorso, 'hero/rig_v2/arm_front', 0.5, 0.92, 'ink-hero');
    this.rigArmFront.setPosition(new Vec3(80, 520, 0));
    this.rigArmFront.angle = 35;

    this.rigBlade = this.texNode('Blade', this.rigArmFront, 'hero/rig_v2/blade', 0.5, 1, 'ink-hero');
    this.rigBlade.setPosition(new Vec3(0, -8, 0));
    this.rigBlade.angle = 14;

    const footL = this.texNode('FootL', this.rigSkirtFront, 'hero/rig_v2/foot_l', 0.5, 0, 'ink-hero');
    footL.setPosition(new Vec3(-55, -330, 0));
    const footR = this.texNode('FootR', this.rigSkirtFront, 'hero/rig_v2/foot_r', 0.5, 0, 'ink-hero');
    footR.setPosition(new Vec3(55, -330, 0));
    this.rigFeet = [footL, footR];

    this.rigParts = [
      this.rigHips, this.rigSkirtBack, this.rigTorso,
      this.rigSkirtFront, this.rigArmBack, this.rigHead,
      this.rigArmFront, this.rigBlade,
    ];
    console.log('SPIKE rig nodes ' + this.rigParts.map((n) => n.name).join(','));
  }

  private setupPaperCrackRT() {
    const rt = new RenderTexture();
    rt.reset({ name: 'paper-crack-half', width: 375, height: 667 });
    this.snapshotRT = rt;

    const camNode = new Node('SnapshotCamera'); camNode.parent = this.root;
    const cam = camNode.addComponent(Camera);
    cam.projection = Camera.ProjectionType.ORTHO;
    const mainCam = this.node.getComponent(Canvas)?.cameraComponent;
    cam.orthoHeight = mainCam ? mainCam.orthoHeight : 637;
    cam.clearFlags = Camera.ClearFlag.SOLID_COLOR;
    cam.clearColor = new Color(0, 0, 0, 0);
    cam.visibility = Layers.Enum.DEFAULT | Layers.Enum.UI_2D;
    cam.priority = 100;
    cam.targetTexture = rt;
    cam.enabled = false;
    camNode.setPosition(new Vec3(0, 0, 1000));
    this.snapshotCam = cam;

    // Display pane is UI_2D, but the snapshot camera is disabled except during capture,
    // so it cannot feed the pane back into its own render texture.
    const pane = new Node('PaperCrackRT'); pane.parent = this.root;
    const ui = pane.addComponent(UITransform);
    ui.setContentSize(750, 1334);
    const sp = pane.addComponent(Sprite);
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    sp.trim = false;
    sp.color = new Color(255, 255, 255, 255);
    sp.customMaterial = this.mat['paper-crack'];
    pane.active = false;
    this.crackPane = pane;
    // keep the HUD above the snapshot pane
    pane.setSiblingIndex(this.hudRoot.getSiblingIndex());
    this.mat['paper-crack'].setProperty('crackMask', this.tex['vfx/paper_crack']);
    this.mat['paper-crack'].setProperty('split', 0);
  }

  private setCaptureHidden(hidden: boolean) {
    const targets = [this.hudRoot, this.line, this.arc, this.arcCore, this.arcDry, this.flash,
      this.stamp, this.crack, this.burst, this.shockRing, this.coreFragL, this.coreFragR, ...this.arcGhosts,
      ...this.ghostNodes, ...this.slashGhostNodes, ...this.particles, ...this.shards];
    for (const n of targets) if (n && n.isValid) n.active = !hidden && (n !== this.crack);
    this.linePreview?.setCaptureHidden(hidden);
  }

  private beginCrackCapture() {
    if (this.captured || this.capturing || !this.snapshotCam || !this.snapshotRT) return;
    this.capturing = true;
    this.setCaptureHidden(true);
    this.snapshotCam.enabled = true;
    this.scheduleOnce(() => {
      if (!this.snapshotCam || !this.snapshotRT || !this.crackPane) return;
      this.snapshotCam.enabled = false;
      this.captured = true;
      this.capturing = false;
      this.setCaptureHidden(false);
      const sf = new SpriteFrame();
      sf.texture = this.snapshotRT;
      sf.rect = new Rect(0, 0, 375, 667);
      sf.originalSize = new Size(375, 667);
      (sf as any).packable = false;
      const sp = this.crackPane.getComponent(Sprite) as Sprite;
      sp.spriteFrame = sf;
      this.crackPane.active = true;
      console.log('PAPER CRACK RT captured', 375, 667);
    }, 0.06);
  }

  private setRigAlpha(a: number) {
    const v = Math.max(0, Math.min(255, a));
    for (const n of this.rigParts) {
      const s = n.getComponent(Sprite);
      if (s) s.color = new Color(255, 255, 255, v);
    }
  }

  private compose() {
    this.root = this.node;
    this.bgFar = this.spriteNode('BgFar', this.root, 'background/bg_far', 750, 1334, 0.5, 0.5, 'ink-bg');
    this.bgMid = this.spriteNode('BgMid', this.root, 'background/bg_mid', 750, 1334, 0.5, 0.5, 'ink-bg');
    this.bgNear = this.spriteNode('BgNear', this.root, 'background/bg_near', 750, 1334, 0.5, 0.5, 'ink-bg');
    if (this.hide.includes('bgmid')) this.bgMid.active = false;
    const bgMidSprite = this.bgMid.getComponent(Sprite);
    if (bgMidSprite) bgMidSprite.color = new Color(238, 234, 226, 255);
    if (this.hide.includes('bgnear')) this.bgNear.active = false;

    this.world = new Node('World'); this.world.parent = this.root;

    this.heroShadow = this.spriteNode('HeroShadow', this.world, 'vfx/ink_splat', 236, 62, 0.5, 0.5, 'ink-enemy');
    (this.heroShadow.getComponent(Sprite) as Sprite).color = new Color(255,255,255,42);

    this.heroRoot = new Node('HeroRoot'); this.heroRoot.parent = this.world;
    this.heroDash = this.texNode('HeroDash', this.heroRoot, 'hero/hero_dash', 0.5, 0, 'ink-hero');
    this.heroDash.active = false;
    this.buildHeroRig();
    // 0R-E: the source three-pose set is the fidelity source of truth. The old
    // 8-node puppet remains in the tree as a fallback/debug rig, but the visible
    // hero uses these full-body source poses so the silhouette does not drift.
    this.rigRoot.active = false;
    const poseScale = 0.92;
    this.heroPoseIdle = this.texNode('HeroPoseIdle', this.heroRoot, 'hero/rig_v3/pose_idle', 0.5, 0, 'ink-hero', poseScale);
    this.heroPoseDash = this.texNode('HeroPoseDash', this.heroRoot, 'hero/rig_v3/pose_dash', 0.5, 0, 'ink-hero', poseScale);
    this.heroPoseSlash = this.texNode('HeroPoseSlash', this.heroRoot, 'hero/rig_v3/pose_slash', 0.5, 0, 'ink-hero', poseScale);
    this.heroPoseIdle.setPosition(new Vec3(0, 0, 0));
    this.heroPoseDash.setPosition(new Vec3(0, 0, 0));
    this.heroPoseSlash.setPosition(new Vec3(0, 0, 0));
    this.heroPoseDash.active = false; this.heroPoseSlash.active = false;
    for (let i = 0; i < 3; i++) {
      const g = this.texNode(`Ghost${i}`, this.world, 'hero/rig_v3/pose_dash', 0.5, 0, 'ink-hero', poseScale);
      (g.getComponent(Sprite) as Sprite).color = new Color(255, 255, 255, 48);
      g.active = false; this.ghostNodes.push(g);
    }
    for (let i = 0; i < 2; i++) {
      const g = this.texNode(`SlashGhostHero${i}`, this.world, 'hero/rig_v3/pose_slash', 0.5, 0, 'ink-hero', poseScale);
      (g.getComponent(Sprite) as Sprite).color = new Color(224, 176, 92, 32);
      g.active = false; this.slashGhostNodes.push(g);
    }

    this.enemyRoot = new Node('EnemyRoot'); this.enemyRoot.parent = this.world;
    this.enemyBody = this.texNode('EnemyBody', this.enemyRoot, 'enemy/enemy_body', 0.5, 0, 'ink-enemy');
    // core stays a plain Sprite for the spike: the shared ink-sprite material is tuned for black
    // silhouettes and turns a cinnabar texture nearly black; the core must be seen at 30% scale.
    this.enemyCore = this.spriteNode('EnemyCore', this.enemyRoot, 'enemy/enemy_core', 64, 64, 0.5, 0.5);
    this.enemyCore.setPosition(new Vec3(-7, 182, 0));
    this.enemyHalfL = this.texNode('EnemyHalfL', this.world, 'enemy/enemy_half_l', 0.5, 0, 'ink-enemy');
    this.enemyHalfR = this.texNode('EnemyHalfR', this.world, 'enemy/enemy_half_r', 0.5, 0, 'ink-enemy');
    this.enemyHalfL.active = false; this.enemyHalfR.active = false;

    this.line = this.spriteNode('DrawLine', this.world, 'vfx/gold_stroke', 500, 44, 0.5, 0.5, 'gold-additive');
    this.line.active = false;
    this.arc = this.spriteNode('SlashLine', this.world, 'vfx/white_stroke', 620, 56, 0.5, 0.5);
    this.arcBody = this.arc;
    this.arc.getComponent(Sprite)!.color = new Color(216, 162, 74, 255);
    this.arcCore = this.spriteNode('SlashCore', this.world, 'vfx/white_stroke', 620, 10, 0.5, 0.5);
    this.arcCore.getComponent(Sprite)!.color = new Color(255, 250, 226, 255);
    this.arcDry = this.spriteNode('SlashDry', this.world, 'vfx/white_stroke', 620, 24, 0.5, 0.5);
    this.arcDry.getComponent(Sprite)!.color = new Color(166, 112, 42, 255);
    this.arc.active = false; this.arcCore.active = false; this.arcDry.active = false;
    this.slashCrescent = this.spriteNode('SlashCrescent', this.world, 'vfx/gold_arc', 560, 300, 0.5, 0.5);
    (this.slashCrescent.getComponent(Sprite) as Sprite).color = new Color(236, 184, 86, 255);
    this.slashCrescent.active = false;
    for (let i = 0; i < 3; i++) {
      const g = this.spriteNode(`SlashGhost${i}`, this.world, 'vfx/white_stroke', 620, 34, 0.5, 0.5);
      g.getComponent(Sprite)!.color = new Color(210, 156, 66, 255);
      g.active = false; this.arcGhosts.push(g);
    }
    this.burst = this.spriteNode('InkBurst', this.world, 'vfx/ink_splat', 360, 360, 0.5, 0.5);
    this.burst.setSiblingIndex(this.enemyHalfL.getSiblingIndex());
    this.burst.active = false;
    // Keep the split halves above the ink burst so the cut remains readable.
    this.enemyHalfL.setSiblingIndex(this.world.children.length - 1);
    this.enemyHalfR.setSiblingIndex(this.world.children.length - 1);
    for (let i = 0; i < 14; i++) {
      const p = this.spriteNode(`InkDrop${i}`, this.world, 'vfx/ink_splat', 12 + (i % 4) * 6, 12 + (i % 4) * 6, 0.5, 0.5);
      p.active = false; this.particles.push(p);
    }
    for (let i = 0; i < 8; i++) {
      const n = this.spriteNode(`PaperShard${i}`, this.world, 'vfx/paper_shard', 34 + (i % 3) * 10, 28 + (i % 3) * 8, 0.5, 0.5);
      n.active = false; this.shards.push(n);
    }
    this.coreFragL = this.spriteNode('CoreFragL', this.world, 'enemy/enemy_core', 96, 96, 0.5, 0.5);
    this.coreFragR = this.spriteNode('CoreFragR', this.world, 'enemy/enemy_core', 96, 96, 0.5, 0.5);
    this.coreFragL.active = false; this.coreFragR.active = false;
    this.shockRing = this.spriteNode('ShockRing', this.world, 'vfx/gold_arc', 420, 420, 0.5, 0.5);
    this.shockRing.getComponent(Sprite)!.color = new Color(255, 246, 218, 255);
    this.shockOpacity = this.shockRing.addComponent(UIOpacity);
    this.shockRing.active = false;
    this.crack = this.spriteNode('PaperCrack', this.root, 'vfx/paper_crack', 750, 1334, 0.5, 0.5, 'paper-crack');
    this.crack.active = false;
    const flashNode = new Node('KillFlash');
    this.root.addChild(flashNode);
    const flashG = flashNode.addComponent(Graphics);
    flashG.fillColor = new Color(255, 255, 255, 255);
    flashG.rect(-375, -667, 750, 1334);
    flashG.fill();
    flashNode.active = false;
    this.flash = flashNode;

    // Input preview sits above the world/ink and below the HUD. It owns the
    // ghost finger, start/end rings, three-layer line and release label.
    this.linePreview = new SpikeLinePreview(this.root);
    // Enemy core in idle world space. The preview uses this only for the
    // 40px "near core" ring; it never snaps the player's line.
    this.linePreview.setCore({ x: 93, y: -68 });

    const hud = new Node('Hud'); hud.parent = this.root;
    this.hudRoot = hud;
    this.title = this.texNode('Title', hud, 'ui/title', 0.5, 0.5);
    this.title.setPosition(new Vec3(-250, 330, 0));

    this.inkBar = this.spriteNode('InkBar', hud, 'ui/ink_bar', 72, 320, 0.5, 0, undefined);
    this.inkBar.setPosition(new Vec3(318, 86, 0));

    const card = this.spriteNode('ComboCard', hud, 'ui/paper_card', 180, 132, 0.5, 0.5, undefined);
    card.setPosition(new Vec3(274, 510, 0));
    this.comboLabel = this.labelNode('Combo', hud, '11', 56, new Color(16,16,16,255), 150, 60, 274, 532);
    this.labelNode('ComboWord', hud, 'COMBO', 19, new Color(176,45,38,255), 130, 28, 274, 480);

    this.labelNode('Hint', hud, this.mode === 'play' ? '按住画线 · 松手突进' : '画线 · 突进 · 斩', 28, new Color(56,49,41,220), 520, 70, 0, -612);
    if (getQuery().debug === '1') {
      this.labelNode('Mode', hud, '视觉预研 · TASK 0', 18, new Color(120,108,92,220), 300, 30, 0, 626);
    }

    this.stamp = new Node('PerfectStamp'); this.stamp.parent = this.root;
    this.spriteNode('Seal', this.stamp, 'ui/seal_plain', 124, 124, 0.5, 0.5);
    this.spriteNode('SealText', this.stamp, 'ui/seal_text', 106, 106, 0.5, 0.5);
    this.stamp.setPosition(new Vec3(0, 170, 0));
    this.stamp.active = false;

    this.setupPaperCrackRT();

    if (this.statsOn) {
      this.statsLabel = this.labelNode('Stats', hud, 'fps', 20, new Color(20,20,20,220), 220, 80, -260, -300);
      this.statsLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
      this.statsLabel.overflow = Label.Overflow.NONE;
    }
  }

  private anchorGhostToActors() {
    if (!this.linePreview) return;
    // SpikeRoot is a plain Node with no UITransform; Canvas owns the UI transform.
    // Using the Canvas UITransform here returned null and silently skipped every
    // hint update. Resolve in SpikeRoot local space with its inverse world matrix.
    const handWorld = this.heroRoot.worldPosition.clone();
    // Hand offset in hero design units: the 600px pose is authored with the sword
    // hand above the feet. Tuned against the source idle render, not guessed root px.
    handWorld.x += 64;
    handWorld.y += 336;
    const start = this.root.inverseTransformPoint(new Vec3(), handWorld);
    const coreWorld = this.enemyCore.worldPosition.clone();
    const end = this.root.inverseTransformPoint(new Vec3(), coreWorld);
    this.linePreview.setGhostPoints({ x: start.x, y: start.y }, { x: end.x, y: end.y });
    this.linePreview.setCore({ x: end.x, y: end.y });
    console.log('SPIKE ghost anchor', `s=${start.x.toFixed(1)},${start.y.toFixed(1)}`,
      `e=${end.x.toFixed(1)},${end.y.toFixed(1)}`);
  }

  update(dt: number) {
    if (!this.ready) return;
    const dtMs = dt * 1000;
    if (this.hitstopRemaining > 0) this.hitstopRemaining = Math.max(0, this.hitstopRemaining - dtMs);
    if (this.slowRemaining > 0) this.slowRemaining = Math.max(0, this.slowRemaining - dtMs);
    if (this.impactStarted && !this.freeze) this.impactT += dtMs;
    const gameScale = this.hitstopRemaining > 0 ? 0.03 : (this.slowRemaining > 0 ? 0.35 : 1);
    if (!this.freeze) {
      if (this.mode === 'auto') {
        this.time += dt * gameScale;
        if (!this.impactStarted && this.time >= 3.55) {
          this.impactStarted = true;
          this.impactPerfect = true;
          this.impactT = 0;
          const autoPhase = this.impact.phaseAt(0, true);
          this.hitstopRemaining = autoPhase.hitstopMs;
          this.slowRemaining = 180;
        }
      } else if (this.dashing) {
        this.time += dt * gameScale;
        if (!this.impactStarted && this.time >= 3.55) {
          this.impactStarted = true;
          this.impactPerfect = true;
          this.impactT = 0;
          const phase = this.impact.phaseAt(0, this.impactPerfect);
          this.hitstopRemaining = phase.hitstopMs;
          this.slowRemaining = this.impactPerfect ? 180 : 0;
          console.log('SPIKE kill impact', phase.hitstopMs, 'ms', phase.shardCount, 'shards');
        }
        if (this.time >= 6.35) {
          this.time = 0.4;
          this.dashing = false;
          this.impactStarted = false;
          this.impactT = 0;
          this.hitstopRemaining = 0;
          this.slowRemaining = 0;
          if (!this.hasDashed) this.linePreview?.resetHint();
        }
      } else {
        // Idle loop stays below the old auto-draw window (1.6s). This keeps
        // breathing alive without ever faking a player line.
        this.time += dt * gameScale;
        if (this.time >= 1.55) this.time = 0.4;
      }
    }
    this.renderAt(this.time);
    if (this.dashing || this.impactStarted) this.linePreview?.setGhostEnabled(false);
    const allowGhost = this.mode === 'play' && !this.dashing && !this.impactStarted && !(this.linePreview?.isDrawing() ?? false);
    this.linePreview?.update(dt, allowGhost);
    this.frames++;
    const now = performance.now();
    if (now - this.lastFpsT > 500) {
      this.fps = Math.round(this.frames * 1000 / (now - this.lastFpsT));
      this.frames = 0; this.lastFpsT = now;
      if (this.statsLabel) this.statsLabel.string = `${this.fps} fps`;
    }
  }

  private setAlpha(n: Node, a: number) {
    const s = n.getComponent(Sprite);
    if (s) s.color = new Color(255, 255, 255, Math.max(0, Math.min(255, a)));
  }

  private renderAt(t: number) {
    const T = 10.0;
    const p = ((t % T) + T) % T;
    const heroBaseX = -176, heroBaseY = -560;
    const enemyX = 100, enemyY = -250;
    const coreX = enemyX - 7, coreY = enemyY + 182;
    const ease = (k: number) => k * k * (3 - 2 * k);
    const phase = this.impact.phaseAt(this.impactStarted ? this.impactT : 9999, this.impactPerfect);
    if (this.impactStarted && this.linePreview) this.linePreview.setGhostEnabled(false);
    const slashAngle = this.impactStarted
      ? this.lastSlashAngle
      : Math.atan2(coreY + 500, coreX + 118) * 180 / Math.PI;
    const slashNormal = (slashAngle + 90) * Math.PI / 180;
    if (this.ktDebug && !this.ktLogged) {
      this.ktLogged = true;
      console.log('SPIKE KT', p, this.time, this.freeze, this.impactStarted, this.impactT,
        'hero', this.heroRoot.active, this.heroRoot.position.toString(),
        'enemy', this.enemyRoot.active, this.enemyRoot.position.toString(),
        'world', this.world.active, this.world.scale.toString());
    }

    // background parallax
    const sway = Math.sin((p / T) * Math.PI * 2);
    this.bgFar.setPosition(new Vec3(-2 * sway, 0, 0));
    this.bgMid.setPosition(new Vec3(-6 * sway, 3 * sway, 0));
    this.bgNear.setPosition(new Vec3(9 * sway, 0, 0));

    // hero state + 8-node paper puppet
    let hx = heroBaseX, hy = heroBaseY, hrot = 0, halpha = 255;
    let shakeX = 0, shakeY = 0;
    let torsoA = 0, headA = 0, hatA = 0;
    let armLA = 6, armRA = -5, swordA = 14;
    let legLA = 0, legRA = 0, hipLift = 0, torsoShift = 0;
    let pose: 'idle' | 'dash' | 'slash' = 'idle';
    let poseAngle = -0.6, poseSX = 1, poseSY = 1, poseBob = 0, poseShift = 0;
    const breathe = Math.sin(t * 2.4);
    if (p >= 1.6 && p < 3.2) {
      // draw: settle, lift the sword arm, point the blade at the core
      hy += Math.sin((p - 1.6) * 10) * 1.2;
      hrot = -1;
      const k = ease(Math.min(1, (p - 1.6) / 1.2));
      torsoA = -1 - 2 * k;
      headA = 3 * k;
      hatA = -2 - 3 * k;
      armRA = -5 - 24 * k;
      swordA = 14 + 18 * k;
      armLA = 6 + 5 * k;
      legLA = -4 * k; legRA = 5 * k;
      pose = 'idle'; poseAngle = -0.9;
    } else if (p >= 3.2 && p < 3.55) {
      const k = ease(Math.min(1, (p - 3.2) / 0.35));
      pose = 'dash'; poseAngle = -4 - 5 * k; poseSX = 1 + 0.035 * k; poseSY = 1 - 0.025 * k; poseShift = -8 * k;
      hx = heroBaseX + (-118 - heroBaseX) * k;
      hy = heroBaseY + (-500 - heroBaseY) * k;
      hrot = -8 - 4 * k;
      torsoA = 8 + 5 * k;
      headA = -5 * k; hatA = -8 * k;
      armLA = 18 + 14 * k;
      armRA = -28 - 24 * k;
      swordA = 38 + 20 * k;
      legLA = -26 * k; legRA = 30 * k;
      hipLift = 8 * Math.sin(k * Math.PI);
      shakeX = 2 * k;
    } else if (p >= 3.55 && p < 4.55) {
      hx = -118; hy = -500; hrot = 3; pose = 'slash'; poseAngle = 1.5; poseSX = 1.025; poseSY = 0.985;
      // slash: torso twists, sword arm crosses the body; the arc and ink burst carry impact
      const k = Math.min(1, (p - 3.55) / 0.18);
      torsoA = 8 - 4 * k;
      headA = 5 * k; hatA = 7 * k;
      armLA = 8; armRA = 52 + 16 * k; swordA = 22;
      legLA = -8; legRA = 12;
      hipLift = -4;
      if (p < 3.78) {
        const q = (p - 3.55) / 0.23;
        shakeX = Math.sin(q * 60) * 7 * (1 - q);
        shakeY = Math.cos(q * 55) * 4 * (1 - q);
      }
      if (p > 4.55) halpha = Math.max(0, 255 * (1 - (p - 4.55) / 0.5));
    } else if (p >= 4.55 && p < 6.4) {
      hx = -118; hy = -500; halpha = 255; pose = 'idle'; poseAngle = -0.8;
      torsoA = 2; headA = 1; hatA = 2; armLA = 7; armRA = -7; swordA = 16;
      legLA = 2; legRA = -2;
    } else if (p >= 6.4) {
      hx = heroBaseX; hy = heroBaseY;
    }
    // idle breathing on the paper joints
    if (p < 1.6 || p >= 4.55) {
      headA += breathe * 0.8;
      hatA += breathe * 1.1;
      armLA += breathe * 1.2;
      armRA += breathe * 0.8;
      swordA += breathe * 1.4;
    }
    // reset fade at the loop seam
    if (p > 9.55) halpha = Math.max(0, 255 * (1 - (p - 9.55) / 0.3));
    if (p < 0.25) halpha = Math.min(halpha, 255 * (p / 0.25));

    // The visible hero is the three-pose source set. The 8-node rig is kept
    // inactive for diagnostics; it must never double-render under the pose.
    const bob = pose === 'idle' ? Math.sin(t * 2.4) * 1.8 : 0;
    const poseNodes = [this.heroPoseIdle, this.heroPoseDash, this.heroPoseSlash];
    const activePose = pose === 'dash' ? this.heroPoseDash : pose === 'slash' ? this.heroPoseSlash : this.heroPoseIdle;
    for (const n of poseNodes) n.active = n === activePose;
    activePose.setPosition(new Vec3(poseShift, bob, 0));
    activePose.setScale(new Vec3(poseSX, poseSY, 1));
    activePose.angle = poseAngle;
    for (const n of poseNodes) this.setAlpha(n, halpha);
    this.heroRoot.setPosition(new Vec3(hx, hy, 0));
    this.heroRoot.angle = hrot;
    this.setRigAlpha(0);
    this.rigHips.setPosition(new Vec3(0, 425 + hipLift, 0));
    this.rigTorso.angle = Math.max(-12, Math.min(15, torsoA));
    this.rigTorso.setPosition(new Vec3(torsoShift, -46, 0));
    // SkirtFront must compensate the torso rotation or it cuts through the body.
    this.rigSkirtFront.angle = Math.max(-20, Math.min(20, -torsoA + legRA * 0.55));
    this.rigSkirtBack.angle = Math.max(-15, Math.min(15, -torsoA * 0.25 + legLA * 0.45));
    this.rigHead.angle = Math.max(-8, Math.min(8, headA + hatA * 0.45));
    this.rigArmBack.angle = Math.max(-30, Math.min(45, -30 + armLA));
    this.rigArmFront.angle = Math.max(-35, Math.min(75, 35 + armRA));
    this.rigBlade.angle = Math.max(-10, Math.min(25, swordA));
    this.heroShadow.setPosition(new Vec3(hx, hy + 4, 0));
    this.setAlpha(this.heroShadow, 38 * (halpha / 255));

    // dash ghosts
    const ghostOn = p >= 3.22 && p < 3.62;
    for (let i = 0; i < 3; i++) {
      const g = this.ghostNodes[i];
      g.active = ghostOn;
      if (ghostOn) {
        const k = Math.max(0, Math.min(1, (p - 3.22) / 0.35));
        g.setPosition(new Vec3(hx - 34 - i * 34, hy - i * 2, 0));
        g.angle = hrot;
        this.setAlpha(g, 44 - i * 11);
      }
    }

    // slash afterimages: two low-alpha paper ghosts on the cut, not a full trail.
    const slashGhostOn = p >= 3.55 && p < 3.9;
    for (let i = 0; i < this.slashGhostNodes.length; i++) {
      const g = this.slashGhostNodes[i];
      g.active = slashGhostOn;
      if (slashGhostOn) {
        g.setPosition(new Vec3(hx - 16 - i * 20, hy - 2 - i * 3, 0));
        g.angle = hrot + 2 + i * 1.5;
        g.setScale(new Vec3(0.92, 0.92, 1));
        this.setAlpha(g, 38 - i * 12);
      }
    }

    // enemy
    const bodyOn = (!this.impactStarted && p < 3.68) || p >= 7.2;
    let spawn = 1;
    if (p >= 7.2 && p < 7.8) spawn = Math.min(1, (p - 7.2) / 0.6);
    if (p < 0.35) spawn = Math.min(1, p / 0.35);
    const coreOn = (!this.impactStarted && p < 3.95) || p >= 7.2;
    this.enemyRoot.setScale(new Vec3(0.92, 0.92, 1));
    this.enemyRoot.setPosition(new Vec3(enemyX, enemyY, 0));
    this.enemyRoot.active = bodyOn || coreOn || (this.impactStarted && p < 5.55);
    this.enemyBody.active = bodyOn;
    this.enemyCore.active = coreOn;
    if (bodyOn) {
      this.enemyBody.setScale(new Vec3(spawn, spawn, 1));
      const hit = p >= 3.55 && p < 3.82;
      const pulse = 1 + (hit ? 0.38 : 0.05 * Math.sin(t * 7));
      this.enemyCore.setScale(new Vec3(pulse, pulse, 1));
      this.setAlpha(this.enemyCore, (hit ? 255 : 225) * spawn);
      this.setAlpha(this.enemyBody, 255 * spawn);
      this.enemyCore.active = coreOn;
    }

    const splitOn = this.impactStarted && p < 5.55;
    this.enemyHalfL.active = splitOn; this.enemyHalfR.active = splitOn;
    if (splitOn) {
      const k = phase.split;
      const fade = p > 4.75 ? Math.max(0, 255 * (1 - (p - 4.75) / 0.8)) : 255;
      const sep = 24 + 40 * k;
      const nx = Math.cos(slashNormal), ny = Math.sin(slashNormal);
      this.enemyHalfL.setPosition(new Vec3(enemyX - nx * sep, enemyY - ny * sep, 0));
      this.enemyHalfR.setPosition(new Vec3(enemyX + nx * sep, enemyY + ny * sep, 0));
      this.enemyHalfL.angle = slashAngle + 22 * k;
      this.enemyHalfR.angle = slashAngle - 22 * k;
      this.setAlpha(this.enemyHalfL, fade); this.setAlpha(this.enemyHalfR, fade);
      this.enemyHalfL.setScale(new Vec3(spawn * 0.62, spawn * 0.62, 1));
      this.enemyHalfR.setScale(new Vec3(spawn * 0.62, spawn * 0.62, 1));
    }
    const fragOn = this.impactStarted && p < 5.55;
    this.coreFragL.active = fragOn; this.coreFragR.active = fragOn;
    if (fragOn) {
      const k = phase.split;
      const sep = 6 + 10 * k;
      const nx = Math.cos(slashAngle * Math.PI / 180), ny = Math.sin(slashAngle * Math.PI / 180);
      const fade = p > 4.75 ? Math.max(0, 255 * (1 - (p - 4.75) / 0.8)) : 255;
      this.coreFragL.setPosition(new Vec3(coreX - nx * sep, coreY - ny * sep, 0));
      this.coreFragR.setPosition(new Vec3(coreX + nx * sep, coreY + ny * sep, 0));
      this.coreFragL.setScale(new Vec3(0.24, 0.24, 1)); this.coreFragR.setScale(new Vec3(0.24, 0.24, 1));
      this.setAlpha(this.coreFragL, fade); this.setAlpha(this.coreFragR, fade);
    }

    // draw line
    const drawOn = this.mode === 'auto' && p >= 1.6 && p < 3.2;
    this.line.active = drawOn;
    if (drawOn) {
      const k = Math.min(1, (p - 1.6) / 1.6);
      const sx = hx + 78, sy = hy + 232;
      const ex = sx + (coreX - sx) * k;
      const ey = sy + (coreY - sy) * k;
      const dx = ex - sx, dy = ey - sy;
      const len = Math.max(1, Math.sqrt(dx*dx + dy*dy));
      this.line.setPosition(new Vec3((sx+ex)/2, (sy+ey)/2, 0));
      this.line.angle = Math.atan2(dy, dx) * 180 / Math.PI;
      (this.line.getComponent(UITransform) as UITransform).setContentSize(len, 56);
      this.setAlpha(this.line, 170 + 85 * k);
    }

    // slash arc: dry brush / gold body / white core / three afterimages.
    const arcOn = this.impactStarted && this.impactT < 420;
    const arcFade = this.impactT < 280 ? 1 : Math.max(0, 1 - (this.impactT - 280) / 140);
    const arcK = this.impact.phaseAt(this.impactT, this.impactPerfect).bladeT;
    const arcX = (hx + 120 + coreX + 36) / 2;
    const arcY = (hy + 300 + coreY + 18) / 2;
    this.arc.active = arcOn;
    this.arcCore.active = arcOn;
    this.arcDry.active = arcOn;
    this.slashCrescent.active = arcOn;
    if (arcOn) {
      this.slashCrescent.setPosition(new Vec3(arcX, arcY + 18, 0));
      this.slashCrescent.angle = slashAngle + 90;
      const cs = 0.72 + 0.18 * arcK;
      this.slashCrescent.setScale(new Vec3(cs, cs, 1));
      this.setAlpha(this.slashCrescent, 95 * arcFade);
      for (const [n, w, h, a] of [
        [this.arcDry, 430, 14, 75],
        [this.arc, 430, 10, 170],
        [this.arcCore, 430, 3, 240],
      ] as [Node, number, number, number][]) {
        n.setPosition(new Vec3(arcX, arcY, 0));
        n.angle = slashAngle;
        (n.getComponent(UITransform) as UITransform).setContentSize(w * (0.55 + 0.45 * arcK), h);
        this.setAlpha(n, a * arcFade);
      }
    }
    for (let i = 0; i < this.arcGhosts.length; i++) {
      const g = this.arcGhosts[i];
      g.active = arcOn && i < 3;
      if (g.active) {
        const off = (i + 1) * 7;
        g.setPosition(new Vec3(arcX - Math.sin(slashNormal) * off, arcY + Math.cos(slashNormal) * off, 0));
        g.angle = slashAngle;
        (g.getComponent(UITransform) as UITransform).setContentSize(600 * (0.55 + 0.45 * arcK), 34);
        this.setAlpha(g, (86 - i * 22) * arcFade);
      }
    }
    const burstOn = this.impactStarted && this.impactT < 180;
    this.burst.active = burstOn;
    if (burstOn) {
      const k = Math.min(1, this.impactT / 180);
      this.burst.setPosition(new Vec3(coreX, coreY, 0));
      const s = 0.24 + 1.05 * k;
      this.burst.setScale(new Vec3(s, s, 1));
      const burstAlpha = this.impactT < 55 ? 255 : Math.max(0, 235 * (1 - (this.impactT - 55) / 70));
      this.setAlpha(this.burst, burstAlpha);
    }
    for (let i = 0; i < this.particles.length; i++) {
      const n = this.particles[i];
      n.active = burstOn && i < phase.inkCount;
      if (n.active) {
        const k = phase.shardT;
        const a = (i / Math.max(1, phase.inkCount)) * Math.PI * 2 + 0.3;
        const dist = 30 + (150 + (i % 4) * 24) * k;
        n.setPosition(new Vec3(coreX + Math.cos(a) * dist, coreY + Math.sin(a) * dist, 0));
        const sc = 0.55 + 0.75 * (1-k);
        n.setScale(new Vec3(sc, sc, 1));
        this.setAlpha(n, this.impactT < 55 ? 255 : Math.max(0, 190 * (1 - (this.impactT - 55) / 70)));
      }
    }
    const ringOn = this.impactStarted && this.impactT < 300;
    this.shockRing.active = ringOn;
    if (ringOn) {
      const k = Math.max(0, Math.min(1, this.impactT / 260));
      this.shockRing.setPosition(new Vec3(coreX, coreY, 0));
      this.shockRing.setScale(new Vec3(0.35 + 1.55 * k, 0.35 + 1.55 * k, 1));
      this.shockRing.angle = -20 + 70 * k;
      this.shockOpacity.opacity = Math.round(210 * (1 - k));
    }
    for (let i = 0; i < this.shards.length; i++) {
      const n = this.shards[i];
      const on = this.impactStarted && this.impactT < 260 && i < phase.shardCount;
      n.active = on;
      if (on) {
        const k = Math.min(1, phase.shardT);
        const spread = (i / Math.max(1, phase.shardCount) - 0.5) * 2.2;
        const a = slashNormal + spread;
        const dist = 24 + (132 + (i % 4) * 40) * k;
        n.setPosition(new Vec3(coreX + Math.cos(a) * dist, coreY + Math.sin(a) * dist - 34 * k, 0));
        n.angle = this.lastSlashAngle + i * 37 + k * 210;
        const sc = 0.55 + 0.35 * (1 - k);
        n.setScale(new Vec3(sc, sc, 1));
        this.setAlpha(n, this.impactT < 150 ? 255 : Math.max(0, 255 * (1 - (this.impactT - 150) / 110)));
      }
    }

    // perfect crack + stamp. Crack is deliberately perfect-only and never a
    // single baked lightning: the shader builds three jagged tears from the mask.
    if (this.impactStarted && this.impactPerfect && this.impactT >= 20) {
      this.beginCrackCapture();
    }
    const crackOn = this.impactStarted && phase.crack && this.captured;
    this.crack.active = false; // baked fallback is intentionally retired
    if (this.crackPane) this.crackPane.active = !!crackOn;
    if (crackOn && this.crackPane) {
      this.crackPane.angle = this.lastSlashAngle + 90;
      this.crackPane.setScale(new Vec3(0.68, 1, 1));
      const k = Math.max(0, Math.min(1, (this.impactT - 120) / 180));
      const fade = this.impactT > 390 ? Math.max(0, 255 * (1 - (this.impactT - 390) / 60)) : 255;
      this.setAlpha(this.crackPane, fade);
      this.mat['paper-crack'].setProperty('split', k);
    }
    const stampOn = this.impactStarted && this.impactT >= 160 && this.impactT < 700;
    this.stamp.active = stampOn;
    if (stampOn) {
      const k = Math.min(1, (this.impactT - 160) / 150);
      const s = 0.55 + 0.55 * k + 0.06 * Math.sin((this.impactT - 160) * 0.08) * (1-k);
      this.stamp.setScale(new Vec3(s, s, 1));
      this.stamp.angle = -8;
      this.setAlpha(this.stamp.getChildByName('Seal') as Node, 235);
      this.setAlpha(this.stamp.getChildByName('SealText') as Node, 235);
    }

    // camera shake + one-frame flash + perfect punch-in on the world only.
    const impactShake = this.impactStarted ? phase.shakePx * Math.max(0, 1 - this.impactT / 180) : 0;
    if (this.impactStarted) {
      shakeX += Math.sin(this.impactT * 0.16) * impactShake;
      shakeY += Math.cos(this.impactT * 0.19) * impactShake * 0.7;
    }
    this.flash.active = this.impactStarted && phase.flash;
    const zoom = this.impactStarted ? phase.zoom : 0;
    this.world.setScale(new Vec3(1 + zoom, 1 + zoom, 1));
    this.world.setPosition(new Vec3(shakeX, shakeY, 0));

    // HUD
    const inkRatio = drawOn ? 0.55 : 1.0;
    this.inkBar.setScale(new Vec3(1, inkRatio, 1));
    this.comboLabel.string = p >= 3.9 && p < 6.5 ? '12' : '11';
    this.comboLabel.color = new Color(16,16,16,255);
  }

  public getRigStats() {
    return {
      nodes: this.rigParts.map((n) => n.name),
      count: this.rigParts.length,
      parts: this.rigParts.map((n) => {
        const ui = n.getComponent(UITransform);
        return { name: n.name, w: ui ? ui.width : 0, h: ui ? ui.height : 0, angle: n.angle };
      }),
      crack: {
        mode: this.snapshotRT ? 'render-texture' : 'missing',
        width: this.snapshotRT ? 375 : 0,
        height: this.snapshotRT ? 667 : 0,
        captured: this.captured,
      },
    };
  }

  public getStats() {
    const dev = (director.root as any).device;
    return {
      fps: this.fps,
      drawCalls: (dev && dev._numDrawCalls) || 0,
      tris: (dev && dev._numTris) || 0,
      nodes: this.root ? this.root.children.length : 0,
      time: this.time,
      mode: this.mode,
      dashing: this.dashing,
      lineLength: this.linePreview ? Math.round(this.linePreview.getLength()) : 0,
      lineDrawing: this.linePreview ? this.linePreview.isDrawing() : false,
    };
  }
}
