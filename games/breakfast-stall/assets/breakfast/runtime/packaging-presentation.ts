import type { FoodKind, GameEvent, GameState, Needs } from '../core/types';

/** Counter geometry shared by the bag nodes and the food flight targets, so they cannot drift apart. */
export const PACKAGE_BAG_ANCHOR = {
    x: .58,
    z: 1.28,
    mouthY: .64,
} as const;

export type PackagingStep =
    | { readonly kind: 'arm'; readonly orderId: string }
    | { readonly kind: 'food'; readonly foodId: string; readonly orderId: string }
    | { readonly kind: 'tray'; readonly foodId: string }
    | { readonly kind: 'revealed'; readonly foodId: string }
    | { readonly kind: 'seal'; readonly orderId: string }
    | { readonly kind: 'note'; readonly orderId: string };

export interface PackagingPhase {
    readonly steps: readonly PackagingStep[];
    readonly sealed: readonly string[];
    readonly instant: boolean;
}

export function packageTarget(orderId: string): readonly [number, number, number] | null {
    switch (orderId) {
        case 'A': return [-PACKAGE_BAG_ANCHOR.x, PACKAGE_BAG_ANCHOR.mouthY, PACKAGE_BAG_ANCHOR.z];
        case 'B': return [PACKAGE_BAG_ANCHOR.x, PACKAGE_BAG_ANCHOR.mouthY, PACKAGE_BAG_ANCHOR.z];
        default: return null;
    }
}

export function orderSealed(remaining: Needs | undefined): boolean {
    if (!remaining) return false;
    return !(Object.keys(remaining) as FoodKind[]).some((kind) => (remaining[kind] ?? 0) > 0);
}

export function orderArmed(state: Pick<GameState, 'level' | 'remainingByOrder'>, orderId: string): boolean {
    const order = state.level.orders.find(({ id }) => id === orderId);
    const remaining = state.remainingByOrder[orderId];
    if (!order || !remaining) return false;
    if (orderSealed(remaining)) return true;
    return (Object.keys(order.needs) as FoodKind[]).some((kind) =>
        (order.needs[kind] ?? 0) > (remaining[kind] ?? 0));
}

export interface BagPresentation {
    readonly visible: boolean;
    readonly foldClosed: boolean;
    readonly noteVisible: boolean;
}

/** The one derivation every renderer (board, help demo, reduced motion) must agree on. */
export function bagPresentation(state: Pick<GameState, 'level' | 'remainingByOrder'>, orderId: string): BagPresentation {
    const sealed = orderSealed(state.remainingByOrder[orderId]);
    return { visible: orderArmed(state, orderId), foldClosed: sealed, noteVisible: sealed };
}

export function packagePhase(events: readonly GameEvent[], reducedMotion: boolean): PackagingPhase {
    const steps: PackagingStep[] = [];
    const sealed: string[] = [];
    const armed = new Set<string>();
    for (const event of events) {
        switch (event.type) {
            case 'toOrder': {
                if (!armed.has(event.orderId)) {
                    armed.add(event.orderId);
                    steps.push({ kind: 'arm', orderId: event.orderId });
                }
                steps.push({ kind: 'food', foodId: event.foodId, orderId: event.orderId });
                break;
            }
            case 'toTray':
                steps.push({ kind: 'tray', foodId: event.foodId });
                break;
            case 'revealed':
                steps.push({ kind: 'revealed', foodId: event.foodId });
                break;
            case 'sealed':
                sealed.push(event.orderId);
                steps.push({ kind: 'seal', orderId: event.orderId });
                steps.push({ kind: 'note', orderId: event.orderId });
                break;
        }
    }
    return { steps: reducedMotion ? [] : steps, sealed, instant: reducedMotion };
}
