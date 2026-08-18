export interface TimeScrubConfig {
    /** Pixels around the origin that produce no change. */
    deadZone: number;
    /** Pixels past the dead zone at which the rate reaches `maxRate`. */
    fullRange: number;
    /** Clock-ms per real-ms just past the dead zone. */
    minRate: number;
    /** Clock-ms per real-ms at or beyond `fullRange`. */
    maxRate: number;
}

/**
 * Signed rate at which the clock should change for a vertical drag of `deltaY`
 * pixels, in clock-ms per real-ms. Dragging up (screen-negative) adds time;
 * dragging down subtracts. The rate ramps quadratically with distance, so the
 * further the drag, the faster the change.
 */
export function scrubRate(deltaY: number, config: TimeScrubConfig): number {
    const magnitude = Math.abs(deltaY);
    if (magnitude <= config.deadZone) return 0;

    const direction = deltaY < 0 ? 1 : -1;
    const t = Math.min(1, (magnitude - config.deadZone) / config.fullRange);
    const speed = config.minRate + (config.maxRate - config.minRate) * t * t;

    return direction * speed;
}

export interface CarryState {
    /** Whole milliseconds to emit for the batch just folded in. */
    emit: number;
    /** Sub-millisecond remainder held back for the next batch. */
    carry: number;
}

export const CARRY_SEED: CarryState = { emit: 0, carry: 0 };

/**
 * Folds a batch's fractional milliseconds into the running carry, emitting the
 * whole part and keeping the remainder. Threaded through `scan`, it makes a
 * stream of small fractional deltas add up exactly, losing nothing to rounding
 * across batch boundaries.
 */
export function foldCarry(state: CarryState, batchMs: number): CarryState {
    const total = state.carry + batchMs;
    const emit = Math.trunc(total);
    return { emit, carry: total - emit };
}
