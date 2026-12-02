# Gesture Library: Operator Model with Explicit Competition

**Status:** Proposed
**Scope:** `clients/ts-web-client/src/lib/gestures/`
**Supersedes:** the coordination/harness design in `docs/GESTURE_RECOGNIZER_SPEC.txt`

## Goal

Replace the current gesture stack with an operator model in which a recognizer is
a single function `Observable<PointerSet> => Observable<GestureEvent>`, and
competition between recognizers is explicit at the call site through a `compete([...])`
combinator. Competition resolves by **first-to-claim**, with a recognizer's
**position in the `compete` array as its priority** to break same-frame ties.

The public call site (`onGesture(recognizer, handler, toCssVars?)`) and the typed
per-gesture events (`DragEvent`, `PinchEvent`, …) stay. The machinery beneath them
shrinks by roughly two thirds.

## Why

The current library is two systems stapled together:

- A **competition engine** (`coordination.ts`, 269 lines) that buffers pointers
  into 50 ms windows, races registered recognizers, scores each with
  `confidence * touches/pointerCount`, picks a winner at a `0.5` threshold, and
  reroutes late pointers through a mutable module-level `absorber` Subject.
- A **recognizer-authoring framework** (`harness.ts`, 236 lines) built on
  `defineRecognizer → describe → { decide, toEvent, toEnd }`, where `decide`
  returns a tri-state `number | false | null` (claim / reject / wait). It is the
  heart of the system yet is not exported.

Three concrete problems follow from that shape:

1. **A pointer crosses ~9 layers** before a handler sees an event, spread across
   ~8 small operator functions in one pipe. Following one finger means hopping
   between `free$`, `matchCandidates`, `raceRecognizers`, `competitionReducer`,
   `resolveWinner`, and `claimGesture`.
2. **Two parallel aggregation models** exist for the same data: `PointerSnapshot`
   (`pointer-tracker.ts`, used raw by the sandbox) and `PointerFrame`
   (`harness.ts`, used by recognizers). Nothing marks which is canonical, and the
   sandbox re-derives pinch/pan math the recognizers already compute.
3. **The competition is mostly unused.** Current call sites attach *non-overlapping*
   recognizers gated by `when()` — `tap()` and `pinch({ when: snapping })` on a
   grid button, a single `grab({ touches: 2 })` on a layer handle. Nothing
   genuinely races, yet the app pays for scoring, absorption, and early-settle.

The opaque `confidence` scoring and the invisible, ambient per-element race are the
two features that most resist reasoning. This plan removes both.

## Target Design

### Core types

```ts
// One pointer aggregation for the whole library.
type PointerSet = {
  pointers: Map<number, Point>; // active pointer id -> current position
  changed: "add" | "move" | "remove";
  t: number;
};

// A recognizer is just an operator on the pointer stream.
type Recognizer<T> = (pointers$: Observable<PointerSet>) => Observable<T>;
```

Every emitted event carries a discriminant so a union-typed handler and the
arbiter can tell recognizers apart:

```ts
type GestureEvent =
  | DragEvent   // { type: "drag";  phase: "start" | "move" | "end"; ... }
  | PinchEvent  // { type: "pinch"; ... }
  | TapEvent    // { type: "tap";   ... }
  | GrabEvent   // { type: "grab";  ... }
  | LongPressEvent;
```

Adding `type` to each existing event is the only change to the event shapes.

### The claim signal

A recognizer emits nothing until its condition is met — drag waits for 10 px,
long-press for its timer, tap for release, pinch for spread. So **the first
emission is the claim**; no separate decision channel and no tri-state `decide`.
The old `{ claimed, confidence, gesture$ }` `Recognition` type is deleted.

### Competition: `compete([...])`

Because a recognizer is `Observable<PointerSet> => Observable<T>`, a competition
is also `Observable<PointerSet> => Observable<T>` — the arbiter is itself a
recognizer, so it composes, nests, and drops into `onGesture` unchanged.

```ts
// Position in the array is priority: earlier beats later on a same-frame tie.
function compete<T>(candidates: Recognizer<T>[]): Recognizer<T> {
  return (pointers$) => {
    const shared$ = pointers$.pipe(share());
    const claims$ = candidates.map((r, index) =>
      r(shared$).pipe(map((event) => ({ event, index }))),
    );

    // First candidate to emit wins; ties within the same frame resolve to the
    // lowest index. Once a winner is chosen, mirror its full stream and drop
    // the losers.
    return claims$-arbitrated-stream; // see "Arbitration" below
  };
}
```

**Arbitration rule.** On the first pointer-down, subscribe every candidate to the
shared stream. The first candidate to emit wins the interaction. If two or more
emit on the same source frame (same `PointerSet`), the one with the lowest array
index wins. The winner's stream is mirrored to the output for the rest of the
interaction; the losers are unsubscribed and never emit. This replaces
`competitionReducer`, the `confidence * touches/pointerCount` score, and the
`CONFIDENCE_THRESHOLD`.

The base case with no ties is exactly RxJS `race` over a shared stream. Priority
only matters on genuine same-frame ties, which is why array position — cheap to
read and reorder — is enough. There is **no settle window and no configurable
priority number**; a later phase can add one only if a real same-frame conflict
demands it.

### Competition lifetime and pointer capture

`pointers$(el)` emits **one continuous stream of the whole active pointer set**,
not discrete time-windowed groups. Consequences:

- **One competition = one interaction**, from first-pointer-down to
  last-pointer-up. The arbiter arms on the first pointer, a winner takes the
  interaction, and it re-arms when the active set empties.
- **The absorber disappears.** A winning recognizer stays subscribed to the
  shared stream, so a third finger simply appears in its next `PointerSet`. The
  mutable `let absorber` and the `free$` redirection in `coordination.ts` are
  deleted, not ported.
- **Side effects live in the pointer source.** `setPointerCapture` /
  `preventDefault` belong to `pointers$(el)` and the directive, keeping
  recognizers pure so cancelling a loser has no side effect to unwind.

### Touch count and `when` gating

Both become natural, not special-cased. A two-touch recognizer produces a stream
that never emits with one pointer down; a `when: () => false` recognizer never
emits. Either way it loses by never claiming. `compete` may skip subscribing an
obviously-inapplicable candidate as an optimization, but no arbitration logic
depends on it. The old `matchCandidates` collapses to a triviality.

### Explicit vs. ambient competition

Today competition is **ambient**: every `onGesture` on an element silently joins a
hidden per-element race. This plan makes it **explicit**: candidates that race are
grouped in one `compete([...])`, and separate `onGesture` calls become genuinely
independent. The call site now shows exactly what competes with what, and
single-recognizer elements pay nothing.

## Call Sites After the Change

```ts
// grid button — two recognizers visibly compete; pinch outranks tap by position.
onGesture(
  compete([
    pinch({ when: () => this.snapping }), // index 0 -> higher priority
    tap(),                                // index 1
  ]),
  (e) => (e.type === "pinch" ? this.adjustGrid(e) : this.toggleSnapping()),
);

// layer handle — a single recognizer, no competition, no ceremony.
onGesture(
  grab({ touches: 2 }).pipe(
    sustain("reshaping", (e) => e.scaling || e.rotating, SNAP_SETTLE_MS),
  ),
  (e) => this.handleGrab(e),
  grabVars,
);
```

`sustain` is unchanged: `Recognizer<T>` still exposes `.pipe(op)` for
operator-chaining, now because it is literally an operator.

## File-Level Plan

| File | Fate |
|------|------|
| `coordination.ts` | **Delete.** Replaced by `compete.ts` (~30–50 lines). |
| `harness.ts` | **Delete.** `pointerFrames` folds into `pointers$`; `describe`/`defineRecognizer`/`raceDecision`/`gestureStream` are no longer needed. |
| `pointer-tracker.ts` | **Delete.** `PointerSnapshot` is unified into `PointerSet`. |
| `pointers.ts` | **Rewrite** to emit `Observable<PointerSet>` (whole active set, continuous). Keeps the touch "gate" and capture side effects. |
| `recognizers/recognizer.ts` | **Replace** `Recognizer<T>`/`Recognition<T>` with the operator type + `.pipe`. |
| `recognizers/{drag,pinch,tap,grab,long-press}.ts` | **Rewrite** each as an operator over `PointerSet`; add `type` discriminant to events. Reuse existing geometry and thresholds. |
| `compete.ts` | **New.** The arbiter combinator. |
| `directive.ts` | **Simplify** to: subscribe `recognizer(pointers$(el))`, write CSS vars, call handler. Drop the per-element `gestures()` source and `active$` plumbing (reflect `data-gesture` from the winning event's `type`). |
| `operators.ts` (`sustain`) | **Keep** as-is. |
| `transform.ts` | **Keep.** Geometry is already clean. |
| `affordance.ts` | **Keep** for now; revisit whether it should read gesture state rather than run its own pointer streams (out of scope). |
| `index.ts` | **Trim** exports: remove `gestures`, `trackedPointers$`, and tracker types; keep recognizers, `compete`, `onGesture`, `sustain`, `pointers$`, geometry. |

## Migration Stages

Each stage type-checks and keeps `bun test` green before the next begins.

1. **Land the pointer model.** Rewrite `pointers.ts` to emit `PointerSet`. Add a
   temporary adapter so existing recognizers still run, or gate the new path
   behind an unused export. No behavior change yet.
2. **Introduce the operator `Recognizer<T>` and `compete.ts`.** Define the new
   types and the arbiter with unit tests over hand-built `PointerSet` arrays
   (first-to-claim, same-frame tie → lowest index, loser cancellation, re-arm on
   empty).
3. **Port recognizers one at a time**, in dependency order `drag → pinch → tap →
   long-press → grab`. Each carries its `type` discriminant and reuses existing
   thresholds and geometry. Port its test file alongside it.
4. **Rewrite `directive.ts`** onto the new source and delete the ambient
   `gestures()` path. Update `data-gesture` reflection to read the winning
   event's `type`.
5. **Migrate call sites** in `sq-grid-button`, `sq-layer-handle`, `sq-palette`,
   and the gesture sandbox. Group racing recognizers into `compete([...])`;
   convert the sandbox's manual pan/zoom onto `grab`/`pinch` or the unified
   `PointerSet`, removing its duplicate math.
6. **Delete** `coordination.ts`, `harness.ts`, `pointer-tracker.ts`, and their
   tests. Trim `index.ts`. Update `docs/GESTURE_RECOGNIZER_SPEC.txt` (or replace
   it) and `docs/standards/CLIENT_STANDARDS.md` to describe the operator model.

## Testing

- **`compete` arbiter:** table-driven tests over synthetic `PointerSet` sequences.
  Cover first-to-claim, same-frame ties resolving to the lowest index, loser
  cancellation (a losing recognizer's later emissions never reach output), and
  re-arming after the active set empties.
- **Recognizers:** feed each a `PointerSet[]` and assert the emitted event
  sequence. Pure functions, so no fake schedulers or DOM.
- **Directive:** one integration test that a recognized gesture reflects
  `data-gesture` and writes/clears CSS vars.

## Open Questions

- Whether any real interaction needs two recognizers to cross threshold on the
  *same* source frame. If none does, array-position priority never actually fires
  and could be documented as a tiebreak-only guarantee. If one does, that is the
  only place a settle window might return — scoped to `compete`, not global.
- Whether `affordance.ts` should be rebuilt to observe gesture state instead of
  running independent pointer streams. Deferred.

## Non-Goals

- Changing gesture *behavior* (thresholds, emitted geometry, feel).
- Adding new gestures.
- Reworking `sustain` or the CSS-var / `data-gesture` contract beyond wiring.
