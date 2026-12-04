// 磁核的纯视觉时间包络：不依赖 cc，也不参与吸附判定。
// 真实事件由 SuckScene 打点：进入吸附态 attract，真正吸进去 absorb。

export const FEEL = {
    HEAVY_TENSION: 0.28,
    MID_TENSION: 0.22,
    LIGHT_TENSION: 0.07,
    SNAP: 0.12,
    SETTLE: 0.9,
    HOLD: 0.9,
    SNAP_OVERSHOOT: 1.25,
    CORE_SQUASH: 1.12,
    RIBBON_STRETCH: 1.14,
    GROUND_MIN: 0.90,
    GROUND_MAX: 1.04,
} as const;

export type FeelPhase = 'idle' | 'tension' | 'hold' | 'snap' | 'settle';

const LIGHT_HOLD = 0.25;
const EPS = 1e-6;

export class MagnetFeel {
    private phaseValue: FeelPhase = 'idle';
    private elapsed = 0;
    private duration = 0;
    private massValue = 0;
    private tensionValue = 0;
    private snapValue = 0;
    private settleValue = 0;

    /** 重物可以接管；轻物不能重置正在进行的重物绷紧。 */
    attract(mass: number): boolean {
        const nextMass = Math.max(0, mass);
        if ((this.phaseValue === 'tension' || this.phaseValue === 'hold') && nextMass <= this.massValue + EPS) {
            return false;
        }
        this.massValue = nextMass;
        this.duration = nextMass >= 4 ? FEEL.HEAVY_TENSION : nextMass >= 1 ? FEEL.MID_TENSION : FEEL.LIGHT_TENSION;
        this.phaseValue = 'tension';
        this.elapsed = 0;
        this.tensionValue = 0;
        this.snapValue = 0;
        this.settleValue = 0;
        return true;
    }

    /** 只有当前目标（或更重目标）的吸附才能触发 snap；轻物先被吸走时只由视觉层闪一下。 */
    absorb(mass: number): boolean {
        if (this.phaseValue === 'tension' || this.phaseValue === 'hold') {
            if (mass + EPS < this.massValue) return false;
            this.phaseValue = 'snap';
            this.elapsed = 0;
            this.tensionValue = 1;
            this.snapValue = 1;
            this.settleValue = 0;
            return true;
        }
        if (this.phaseValue === 'idle') {
            this.massValue = Math.max(0, mass);
            this.phaseValue = 'snap';
            this.elapsed = 0;
            this.tensionValue = 1;
            this.snapValue = 1;
            this.settleValue = 0;
            return true;
        }
        return false;
    }

    reset(): void {
        this.phaseValue = 'idle';
        this.elapsed = 0;
        this.duration = 0;
        this.massValue = 0;
        this.tensionValue = 0;
        this.snapValue = 0;
        this.settleValue = 0;
    }

    update(dt: number): void {
        if (dt <= 0) return;
        this.elapsed += dt;
        if (this.phaseValue === 'tension') {
            const ratio = this.duration > EPS ? Math.min(1, this.elapsed / this.duration) : 1;
            this.tensionValue = ratio;
            if (this.elapsed >= this.duration - EPS) {
                this.phaseValue = 'hold';
                this.tensionValue = this.massValue < 1 ? LIGHT_HOLD : FEEL.HOLD;
            }
            return;
        }
        if (this.phaseValue === 'hold') {
            this.tensionValue = this.massValue < 1 ? LIGHT_HOLD : FEEL.HOLD;
            return;
        }
        if (this.phaseValue === 'snap') {
            this.snapValue = Math.max(0, 1 - this.elapsed / FEEL.SNAP);
            this.tensionValue = this.snapValue;
            if (this.elapsed >= FEEL.SNAP - EPS) {
                this.phaseValue = 'settle';
                this.elapsed = 0;
                this.snapValue = 0;
                this.settleValue = 1;
            }
            return;
        }
        if (this.phaseValue === 'settle') {
            this.settleValue = Math.max(0, 1 - this.elapsed / FEEL.SETTLE);
            this.tensionValue = this.settleValue * 0.1;
            if (this.elapsed >= FEEL.SETTLE - EPS) {
                this.phaseValue = 'idle';
                this.elapsed = 0;
                this.tensionValue = 0;
                this.settleValue = 0;
            }
        }
    }

    get phase(): FeelPhase { return this.phaseValue; }
    get tension(): number { return this.tensionValue; }
    get snap(): number { return this.snapValue; }
    get settle(): number { return this.settleValue; }
    get mass(): number { return this.massValue; }
}
