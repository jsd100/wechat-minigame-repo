import {
  Color, Graphics, Label, LabelOutline, Layers, Node, UIOpacity, UITransform, Vec3,
} from 'cc';

export type LinePoint = { x: number; y: number };

const GOLD = new Color(216, 162, 74, 255);
const GOLD_DARK = new Color(100, 76, 34, 255);
const WHITE = new Color(255, 246, 218, 255);
const INK = new Color(26, 22, 18, 255);
const FADE_SECONDS = 0.2;

function distance(a: LinePoint, b: LinePoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function alpha(color: Color, a: number): Color {
  return new Color(color.r, color.g, color.b, Math.round(color.a * Math.max(0, Math.min(1, a))));
}

function quad(start: LinePoint, control: LinePoint, end: LinePoint, t: number): LinePoint {
  const u = 1 - t;
  return {
    x: u * u * start.x + 2 * u * t * control.x + t * t * end.x,
    y: u * u * start.y + 2 * u * t * control.y + t * t * end.y,
  };
}

/**
 * Touch-line renderer for the visual spike. It owns only presentation and line
 * sampling; gameplay decides whether a release is long enough to dash.
 *
 * Each visual layer has its own Graphics component. Cocos Graphics keeps the
 * current path after stroke(); drawing dry-brush, gold body, white core and
 * rings into one component compounds earlier paths and turns the line into a
 * thick band. Separate layers keep the line at its intended 1.3-7px weight.
 */
export class SpikeLinePreview {
  readonly node: Node;
  readonly ghostNode: Node;

  private dryG: Graphics;
  private bodyG: Graphics;
  private coreG: Graphics;
  private detailG: Graphics;
  private arrowG: Graphics;
  private ghostG: Graphics;
  private ghostOpacity: UIOpacity;
  private ghostReleaseNode: Node;
  private releaseNode: Node;
  private releaseLabel: Label;
  private startHintNode: Node;
  private startHintLabel: Label;
  private shortNode: Node;
  private shortLabel: Label;
  private shortT = 0;
  private corePoint: LinePoint | null = null;
  private startRingRadius = 24;

  private points: LinePoint[] = [];
  private drawing = false;
  private fading = 0;
  private collapseT = 0;
  private collapseAt: LinePoint | null = null;

  private ghostEnabled = true;
  private ghostPhase = 0;
  private ghostLoops = 0;
  private ghostStart: LinePoint = { x: -198, y: -280 };
  private ghostControl: LinePoint = { x: -78, y: -166 };
  private ghostEnd: LinePoint = { x: 93, y: -68 };

  constructor(parent: Node, width = 750, height = 1334) {
    this.ghostNode = new Node('GhostFinger');
    this.ghostNode.parent = parent;
    this.ghostNode.layer = Layers.Enum.UI_2D;
    const ghostUI = this.ghostNode.addComponent(UITransform);
    ghostUI.setContentSize(width, height);
    ghostUI.setAnchorPoint(0.5, 0.5);
    this.ghostG = this.ghostNode.addComponent(Graphics);
    this.ghostG.lineCap = Graphics.LineCap.ROUND;
    this.ghostG.lineJoin = Graphics.LineJoin.ROUND;
    this.ghostOpacity = this.ghostNode.addComponent(UIOpacity);
    this.ghostOpacity.opacity = 120;

    this.ghostReleaseNode = new Node('GhostRelease');
    this.ghostReleaseNode.parent = this.ghostNode;
    this.ghostReleaseNode.layer = Layers.Enum.UI_2D;
    const gru = this.ghostReleaseNode.addComponent(UITransform);
    gru.setContentSize(70, 26);
    const grl = this.ghostReleaseNode.addComponent(Label);
    grl.string = '松手';
    grl.fontSize = 17;
    grl.lineHeight = 21;
    grl.color = new Color(255, 242, 207, 230);
    grl.horizontalAlign = Label.HorizontalAlign.CENTER;
    grl.verticalAlign = Label.VerticalAlign.CENTER;
    grl.overflow = Label.Overflow.NONE;
    const gro = this.ghostReleaseNode.addComponent(LabelOutline);
    gro.color = new Color(30, 24, 18, 220);
    gro.width = 2;
    this.ghostReleaseNode.setPosition(new Vec3(this.ghostEnd.x, this.ghostEnd.y + 44, 0));

    this.node = new Node('LinePreview');
    this.node.parent = parent;
    this.node.layer = Layers.Enum.UI_2D;
    const ui = this.node.addComponent(UITransform);
    ui.setContentSize(width, height);
    ui.setAnchorPoint(0.5, 0.5);

    this.dryG = this.makeLayer('DryBrush', width, height, Graphics.LineCap.ROUND);
    this.bodyG = this.makeLayer('GoldBody', width, height, Graphics.LineCap.ROUND);
    this.coreG = this.makeLayer('WhiteCore', width, height, Graphics.LineCap.ROUND);
    this.detailG = this.makeLayer('Rings', width, height, Graphics.LineCap.BUTT);
    this.arrowG = this.makeLayer('Arrow', width, height, Graphics.LineCap.ROUND);

    this.releaseNode = new Node('ReleaseHint');
    this.releaseNode.parent = this.node;
    this.releaseNode.layer = Layers.Enum.UI_2D;
    const rui = this.releaseNode.addComponent(UITransform);
    rui.setContentSize(76, 30);
    this.releaseLabel = this.releaseNode.addComponent(Label);
    this.releaseLabel.string = '松手';
    this.releaseLabel.fontSize = 18;
    this.releaseLabel.lineHeight = 22;
    this.releaseLabel.color = new Color(255, 242, 207, 255);
    this.releaseLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
    this.releaseLabel.verticalAlign = Label.VerticalAlign.CENTER;
    this.releaseLabel.overflow = Label.Overflow.NONE;
    const outline = this.releaseNode.addComponent(LabelOutline);
    outline.color = new Color(30, 24, 18, 235);
    outline.width = 2;
    this.releaseNode.active = false;

    // Persistent start cue: the ghost path alone reads as decoration on a busy
    // ink background, so pair it with a direct verb at the hero's sword hand.
    this.startHintNode = new Node('StartHint');
    this.startHintNode.parent = this.node;
    this.startHintNode.layer = Layers.Enum.UI_2D;
    const shui = this.startHintNode.addComponent(UITransform);
    shui.setContentSize(128, 28);
    this.startHintLabel = this.startHintNode.addComponent(Label);
    this.startHintLabel.string = '按住起笔';
    this.startHintLabel.fontSize = 17;
    this.startHintLabel.lineHeight = 21;
    this.startHintLabel.color = new Color(255, 242, 207, 245);
    this.startHintLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
    this.startHintLabel.verticalAlign = Label.VerticalAlign.CENTER;
    this.startHintLabel.overflow = Label.Overflow.NONE;
    const shOutline = this.startHintNode.addComponent(LabelOutline);
    shOutline.color = new Color(30, 24, 18, 235);
    shOutline.width = 2;
    this.startHintNode.setPosition(new Vec3(this.ghostStart.x, this.ghostStart.y + 46, 0));

    this.shortNode = new Node('ShortLineHint');
    this.shortNode.parent = this.node;
    this.shortNode.layer = Layers.Enum.UI_2D;
    const sui = this.shortNode.addComponent(UITransform);
    sui.setContentSize(160, 30);
    this.shortLabel = this.shortNode.addComponent(Label);
    this.shortLabel.string = '画长一点';
    this.shortLabel.fontSize = 19;
    this.shortLabel.lineHeight = 24;
    this.shortLabel.color = new Color(255, 236, 190, 255);
    this.shortLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
    this.shortLabel.verticalAlign = Label.VerticalAlign.CENTER;
    this.shortLabel.overflow = Label.Overflow.NONE;
    const shortOutline = this.shortNode.addComponent(LabelOutline);
    shortOutline.color = new Color(32, 25, 18, 235);
    shortOutline.width = 2;
    this.shortNode.active = false;
  }

  private makeLayer(name: string, width: number, height: number, cap: number): Graphics {
    const n = new Node(name);
    n.parent = this.node;
    n.layer = Layers.Enum.UI_2D;
    const ui = n.addComponent(UITransform);
    ui.setContentSize(width, height);
    ui.setAnchorPoint(0.5, 0.5);
    const g = n.addComponent(Graphics);
    g.lineCap = cap as Graphics['lineCap'];
    g.lineJoin = Graphics.LineJoin.ROUND;
    return g;
  }

  getLength(): number {
    let total = 0;
    for (let i = 1; i < this.points.length; i++) total += distance(this.points[i - 1], this.points[i]);
    return total;
  }

  isDrawing(): boolean {
    return this.drawing;
  }

  begin(p: LinePoint): void {
    this.points = [{ x: p.x, y: p.y }];
    this.drawing = true;
    this.fading = 0;
    this.collapseT = 0;
    this.collapseAt = null;
    this.startRingRadius = 16;
    this.releaseNode.active = false;
    this.shortNode.active = false;
    this.shortT = 0;
    this.ghostNode.active = false;
    this.startHintNode.active = false;
    this.render();
  }

  move(p: LinePoint): void {
    if (!this.drawing) return;
    const last = this.points[this.points.length - 1];
    if (last && distance(last, p) < 10) return;
    this.points.push({ x: p.x, y: p.y });
    // Keep the preview cheap on low-end phones; 80 samples is more than enough
    // for a 45-75s run and still shows a smooth curve.
    if (this.points.length > 80) this.points.shift();
    this.render();
  }

  end(p?: LinePoint): { length: number; points: LinePoint[] } | null {
    if (!this.drawing) return null;
    if (p) {
      const last = this.points[this.points.length - 1];
      if (!last || distance(last, p) >= 10) this.points.push({ x: p.x, y: p.y });
    }
    this.drawing = false;
    this.releaseNode.active = false;
    this.shortNode.active = false;
    this.startHintNode.active = false;
    this.render();
    return { length: this.getLength(), points: this.points.map((v) => ({ x: v.x, y: v.y })) };
  }

  fadeOut(seconds = FADE_SECONDS): void {
    this.drawing = false;
    this.fading = Math.max(this.fading, seconds);
    this.releaseNode.active = false;
    this.render();
  }

  collapse(): void {
    if (!this.points.length) return;
    this.collapseAt = { ...this.points[this.points.length - 1] };
    this.points = [];
    this.drawing = false;
    this.fading = 0;
    this.collapseT = 0.3;
    this.shortT = 0.7;
    this.startRingRadius = 24;
    this.shortNode.active = true;
    this.shortNode.setPosition(new Vec3(this.collapseAt.x, this.collapseAt.y - 42, 0));
    this.releaseNode.active = false;
    if (this.ghostEnabled) this.ghostNode.active = true;
    this.render();
  }

  cancel(): void {
    this.points = [];
    this.drawing = false;
    this.fading = 0;
    this.collapseT = 0;
    this.collapseAt = null;
    this.releaseNode.active = false;
    this.shortNode.active = false;
    this.shortT = 0;
    this.startRingRadius = 24;
    if (this.ghostEnabled) this.ghostNode.active = true;
    this.render();
  }

  setCore(p: LinePoint | null): void {
    this.corePoint = p ? { x: p.x, y: p.y } : null;
  }

  /** Anchor the ghost to the actual hand/core instead of guessed layout units. */
  setGhostPoints(start: LinePoint, end: LinePoint): void {
    this.ghostStart = { x: start.x, y: start.y };
    this.ghostEnd = { x: end.x, y: end.y };
    this.ghostControl = {
      x: start.x + (end.x - start.x) * 0.42,
      y: start.y + (end.y - start.y) * 0.58,
    };
    this.startHintNode.setPosition(new Vec3(this.ghostStart.x, this.ghostStart.y + 46, 0));
    this.ghostReleaseNode.setPosition(new Vec3(this.ghostEnd.x, this.ghostEnd.y + 44, 0));
    this.renderGhost();
  }

  getPoints(): LinePoint[] {
    return this.points.map((v) => ({ x: v.x, y: v.y }));
  }

  setGhostEnabled(enabled: boolean): void {
    this.ghostEnabled = enabled;
    this.startHintNode.active = enabled;
    if (!enabled) {
      this.ghostNode.active = false;
    } else if (!this.drawing && !this.points.length && this.collapseT <= 0) {
      this.ghostNode.active = true;
    }
  }

  resetHint(): void {
    this.shortNode.active = false;
    this.shortT = 0;
    if (!this.ghostEnabled) return;
    this.ghostPhase = 0;
    this.ghostLoops = 0;
    this.ghostNode.active = true;
    this.startHintNode.active = true;
    this.renderGhost();
  }

  setCaptureHidden(hidden: boolean): void {
    this.node.active = !hidden;
    this.ghostNode.active = !hidden && this.ghostEnabled && !this.drawing && !this.fading && this.collapseT <= 0;
    this.startHintNode.active = !hidden && this.ghostEnabled;
  }

  update(dt: number, allowGhost: boolean): void {
    if (this.shortT > 0) {
      this.shortT -= dt;
      if (this.shortT <= 0) {
        this.shortT = 0;
        this.shortNode.active = false;
      }
    }

    if (this.fading > 0) {
      this.fading -= dt;
      if (this.fading <= 0) {
        this.fading = 0;
        this.points = [];
        this.startRingRadius = 24;
      }
      this.render();
    }

    if (this.collapseT > 0) {
      this.collapseT -= dt;
      if (this.collapseT <= 0) {
        this.collapseT = 0;
        this.collapseAt = null;
      }
      this.render();
    }

    if (allowGhost && this.ghostEnabled && !this.drawing && !this.points.length && this.collapseT <= 0) {
      this.ghostPhase += dt / 1.2;
      if (this.ghostPhase >= 1) {
        this.ghostPhase = 0;
        this.ghostLoops++;
        // Three loops is the design cap. After that keep a still target at the
        // end of the path so the player can still see where the gesture goes.
        if (this.ghostLoops >= 3) this.ghostPhase = 0.999;
      }
      this.ghostNode.active = true;
      this.renderGhost();
    } else {
      this.ghostNode.active = false;
      this.ghostG.clear();
    }
  }

  private clearLayers(): void {
    this.dryG.clear();
    this.bodyG.clear();
    this.coreG.clear();
    this.detailG.clear();
    this.arrowG.clear();
  }

  private render(): void {
    this.clearLayers();
    if (this.collapseT > 0 && this.collapseAt) {
      const k = Math.max(0, Math.min(1, this.collapseT / 0.3));
      this.detailG.fillColor = alpha(INK, 0.85 * k);
      this.detailG.circle(this.collapseAt.x, this.collapseAt.y, 5 + 7 * (1 - k));
      this.detailG.fill();
      this.detailG.lineWidth = 2;
      this.detailG.strokeColor = alpha(GOLD, 0.85 * k);
      this.detailG.circle(this.collapseAt.x, this.collapseAt.y, 3 + 4 * (1 - k));
      this.detailG.stroke();
      return;
    }

    if (!this.points.length) return;

    const fade = this.fading > 0 ? Math.max(0, Math.min(1, this.fading / FADE_SECONDS)) : 1;
    const start = this.points[0];
    const end = this.points[this.points.length - 1];

    if (this.points.length === 1) {
      this.ring(this.detailG, start.x, start.y, this.startRingRadius, 2.5, alpha(GOLD, fade));
      this.detailG.fillColor = alpha(WHITE, 0.95 * fade);
      this.detailG.circle(start.x, start.y, 8);
      this.detailG.fill();
      return;
    }

    // Dry brush: a slightly offset low-alpha edge. The offset is deliberately
    // small; a big offset reads as a double line instead of paper fibre.
    this.offsetPath(this.dryG, 1.6, alpha(GOLD_DARK, 0.50 * fade), 10.0);
    this.offsetPath(this.dryG, -1.0, alpha(GOLD_DARK, 0.34 * fade), 7.0);
    this.strokePath(this.bodyG, alpha(GOLD, 0.98 * fade), 5.6, 0);
    this.strokePath(this.coreG, alpha(WHITE, 0.95 * fade), 2.6, 20);

    // A few dry-brush fibres just outside the core.
    this.detailG.lineWidth = 1;
    this.detailG.strokeColor = alpha(GOLD_DARK, 0.45 * fade);
    for (let i = 1; i < this.points.length - 1; i += 6) {
      const p = this.points[i];
      const side = i % 12 === 0 ? 1 : -1;
      this.detailG.moveTo(p.x + side * 2, p.y);
      this.detailG.lineTo(p.x + side * (5 + (i % 4)), p.y + side * (3 + (i % 3)));
      this.detailG.stroke();
    }

    this.ring(this.detailG, start.x, start.y, this.startRingRadius, 2.5, alpha(GOLD, fade));
    this.detailG.fillColor = alpha(WHITE, 0.95 * fade);
    this.detailG.circle(start.x, start.y, 8);
    this.detailG.fill();

    this.ring(this.detailG, end.x, end.y, 32, 2.8, alpha(GOLD, fade));
    this.detailG.fillColor = alpha(WHITE, 0.92 * fade);
    this.detailG.circle(end.x, end.y, 5.5);
    this.detailG.fill();

    this.drawEndArrow(end, this.points[this.points.length - 2], alpha(GOLD, 0.85 * fade));
    if (this.corePoint && this.nearCore(end, 60)) {
      this.ring(this.detailG, this.corePoint.x, this.corePoint.y, 40, 2.6, alpha(GOLD, 0.82 * fade));
    }

    if (this.drawing && this.getLength() >= 70) {
      this.releaseNode.active = true;
      this.releaseNode.setPosition(new Vec3(end.x + 42, end.y + 30, 0));
    } else {
      this.releaseNode.active = false;
    }
  }

  private nearCore(end: LinePoint, radius: number): boolean {
    if (!this.corePoint) return false;
    for (const p of this.points) {
      if (distance(p, this.corePoint) <= radius) return true;
    }
    return distance(end, this.corePoint) <= radius;
  }

  private drawEndArrow(tip: LinePoint, prev: LinePoint, color: Color): void {
    const dx = tip.x - prev.x;
    const dy = tip.y - prev.y;
    const len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    const ux = dx / len;
    const uy = dy / len;
    // Keep the arrow outside the 32px endpoint ring, otherwise the ring hides
    // the only directional cue at the end of the stroke.
    const arrowTipX = tip.x + ux * 46;
    const arrowTipY = tip.y + uy * 46;
    const backX = tip.x + ux * 30;
    const backY = tip.y + uy * 30;
    this.arrowG.lineWidth = 2.4;
    this.arrowG.strokeColor = color;
    this.arrowG.moveTo(backX - uy * 7, backY + ux * 7);
    this.arrowG.lineTo(arrowTipX, arrowTipY);
    this.arrowG.lineTo(backX + uy * 7, backY - ux * 7);
    this.arrowG.stroke();
  }

  private strokePath(g: Graphics, color: Color, width: number, trimEndPercent: number): void {
    if (this.points.length < 2) return;
    const n = this.points.length;
    const last = Math.max(1, n - 1 - Math.ceil((n - 1) * trimEndPercent / 100));
    g.lineWidth = width;
    g.strokeColor = color;
    g.moveTo(this.points[0].x, this.points[0].y);
    for (let i = 1; i <= last; i++) g.lineTo(this.points[i].x, this.points[i].y);
    g.stroke();
  }

  private offsetPath(g: Graphics, offsetX: number, color: Color, width: number): void {
    if (this.points.length < 2) return;
    g.lineWidth = width;
    g.strokeColor = color;
    g.moveTo(this.points[0].x + offsetX, this.points[0].y - offsetX * 0.4);
    for (let i = 1; i < this.points.length; i++) {
      g.lineTo(this.points[i].x + offsetX, this.points[i].y - offsetX * 0.4);
    }
    g.stroke();
  }

  private ring(g: Graphics, x: number, y: number, radius: number, width: number, color: Color): void {
    g.lineWidth = width;
    g.strokeColor = color;
    g.circle(x, y, radius);
    g.stroke();
  }

  private renderGhost(): void {
    const t = Math.max(0, Math.min(1, this.ghostPhase));
    const finger = quad(this.ghostStart, this.ghostControl, this.ghostEnd, t);
    const g = this.ghostG;
    g.clear();

    // A persistent paper-gold gesture rail: ink shadow, outer wash, gold body,
    // white core. The dark underlay is what keeps the rail readable on paper.
    g.lineWidth = 13;
    g.strokeColor = alpha(INK, 0.38);
    g.moveTo(this.ghostStart.x, this.ghostStart.y);
    g.quadraticCurveTo(this.ghostControl.x, this.ghostControl.y, this.ghostEnd.x, this.ghostEnd.y);
    g.stroke();

    g.lineWidth = 20;
    g.strokeColor = alpha(GOLD, 0.12);
    g.moveTo(this.ghostStart.x, this.ghostStart.y);
    g.quadraticCurveTo(this.ghostControl.x, this.ghostControl.y, this.ghostEnd.x, this.ghostEnd.y);
    g.stroke();

    g.lineWidth = 7;
    g.strokeColor = alpha(GOLD, 0.86);
    g.moveTo(this.ghostStart.x, this.ghostStart.y);
    g.quadraticCurveTo(this.ghostControl.x, this.ghostControl.y, finger.x, finger.y);
    g.stroke();

    g.lineWidth = 2.6;
    g.strokeColor = alpha(WHITE, 0.72);
    g.moveTo(this.ghostStart.x, this.ghostStart.y);
    g.quadraticCurveTo(this.ghostControl.x, this.ghostControl.y, finger.x, finger.y);
    g.stroke();

    // Direction chevrons along the rail, kept outside the finger.
    for (let i = 1; i <= 3; i++) {
      const q = i / 4;
      const a = quad(this.ghostStart, this.ghostControl, this.ghostEnd, Math.max(0, q - 0.035));
      const b = quad(this.ghostStart, this.ghostControl, this.ghostEnd, Math.min(1, q + 0.035));
      const dx = b.x - a.x; const dy = b.y - a.y;
      const len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const ux = dx / len; const uy = dy / len;
      const px = b.x; const py = b.y;
      g.lineWidth = 3;
      g.strokeColor = alpha(GOLD, 0.92);
      g.moveTo(px - ux * 13 - uy * 8, py - uy * 13 + ux * 8);
      g.lineTo(px, py);
      g.lineTo(px - ux * 13 + uy * 8, py - uy * 13 - ux * 8);
      g.stroke();
    }

    // Start target: 24px ring + 8px white core.
    g.lineWidth = 2.6;
    g.strokeColor = alpha(GOLD, 0.95);
    g.circle(this.ghostStart.x, this.ghostStart.y, 24);
    g.stroke();
    g.fillColor = alpha(WHITE, 0.98);
    g.circle(this.ghostStart.x, this.ghostStart.y, 8);
    g.fill();

    // End target: 32px ring, where the ghost finger lets go.
    g.lineWidth = 3;
    g.strokeColor = alpha(GOLD, 0.92);
    g.circle(this.ghostEnd.x, this.ghostEnd.y, 32);
    g.stroke();

    this.drawGhostFinger(g, finger, this.ghostTangent(t));
  }

  private ghostTangent(t: number): LinePoint {
    const a = quad(this.ghostStart, this.ghostControl, this.ghostEnd, Math.max(0, t - 0.02));
    const b = quad(this.ghostStart, this.ghostControl, this.ghostEnd, Math.min(1, t + 0.02));
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    return { x: dx / len, y: dy / len };
  }

  /**
   * A translucent index finger, not just a target ring. The capsule and nail
   * are drawn in the Canvas coordinate space so it can travel along the ghost
   * Bézier and read as "put your finger here and drag".
   */
  private drawGhostFinger(g: Graphics, tipPoint: LinePoint, dir: LinePoint): void {
    const baseX = tipPoint.x - dir.x * 34;
    const baseY = tipPoint.y - dir.y * 34;
    const tipX = tipPoint.x + dir.x * 6;
    const tipY = tipPoint.y + dir.y * 6;

    g.lineWidth = 15;
    g.strokeColor = alpha(GOLD, 0.28);
    g.moveTo(baseX, baseY);
    g.lineTo(tipX, tipY);
    g.stroke();

    g.lineWidth = 11;
    g.strokeColor = alpha(WHITE, 0.58);
    g.moveTo(baseX, baseY);
    g.lineTo(tipX, tipY);
    g.stroke();

    // Nail and contact point.
    const nailX = tipPoint.x + dir.x * 1;
    const nailY = tipPoint.y + dir.y * 1;
    g.fillColor = alpha(WHITE, 0.92);
    g.circle(nailX, nailY, 4.2);
    g.fill();
    g.lineWidth = 1.2;
    g.strokeColor = alpha(GOLD, 0.75);
    g.circle(nailX, nailY, 4.2);
    g.stroke();

    g.fillColor = alpha(GOLD, 0.16);
    g.circle(tipPoint.x, tipPoint.y, 28);
    g.fill();
    g.lineWidth = 2;
    g.strokeColor = alpha(GOLD, 0.95);
    g.circle(tipPoint.x, tipPoint.y, 18);
    g.stroke();
    g.fillColor = alpha(WHITE, 0.98);
    g.circle(tipPoint.x, tipPoint.y, 7);
    g.fill();
  }
}
