import { EventTouch, Input, input, UITransform, Vec3 } from 'cc';
import type { LinePoint } from './SpikeLinePreview';

export type TouchCallbacks = {
  onStart: (p: LinePoint) => void;
  onMove: (p: LinePoint) => void;
  onEnd: (p: LinePoint) => void;
  onCancel: () => void;
};

/**
 * Single-finger touch source for the spike.
 *
 * The UI camera and the Canvas both live in UI coordinates, but touch events
 * arrive in UI world space. Converting through the Canvas UITransform keeps
 * draw points and later collision points in the same coordinate system when
 * the design resolution or safe area changes.
 */
export class SpikeTouchInput {
  private activeId: number | null = null;

  constructor(private ui: UITransform | null, private cb: TouchCallbacks) {
    input.on(Input.EventType.TOUCH_START, this.onStart, this);
    input.on(Input.EventType.TOUCH_MOVE, this.onMove, this);
    input.on(Input.EventType.TOUCH_END, this.onEnd, this);
    input.on(Input.EventType.TOUCH_CANCEL, this.onCancel, this);
  }

  destroy(): void {
    input.off(Input.EventType.TOUCH_START, this.onStart, this);
    input.off(Input.EventType.TOUCH_MOVE, this.onMove, this);
    input.off(Input.EventType.TOUCH_END, this.onEnd, this);
    input.off(Input.EventType.TOUCH_CANCEL, this.onCancel, this);
    this.activeId = null;
  }

  private toLocal(e: EventTouch): LinePoint {
    const p = e.getUILocation();
    if (!this.ui) return { x: p.x, y: p.y };
    const local = this.ui.convertToNodeSpaceAR(new Vec3(p.x, p.y, 0));
    return { x: local.x, y: local.y };
  }

  private onStart(e: EventTouch): void {
    if (this.activeId !== null) return;
    const id = e.getID();
    if (id === null) return;
    this.activeId = id;
    this.cb.onStart(this.toLocal(e));
  }

  private onMove(e: EventTouch): void {
    if (this.activeId === null || e.getID() !== this.activeId) return;
    this.cb.onMove(this.toLocal(e));
  }

  private onEnd(e: EventTouch): void {
    if (this.activeId === null || e.getID() !== this.activeId) return;
    this.cb.onEnd(this.toLocal(e));
    this.activeId = null;
  }

  private onCancel(e: EventTouch): void {
    if (this.activeId === null || e.getID() !== this.activeId) return;
    this.cb.onCancel();
    this.activeId = null;
  }
}
