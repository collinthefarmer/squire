# Refactoring Projects

Each subfolder holds a self-contained refactoring effort: a `PLAN.md` describing
the motivation, target design, and staged migration, plus any supporting notes.

Plans here describe intended change. Once a plan lands, move it to
`docs/archive/implementation/` and update the relevant standards docs.

## Active

- [`gestures-operator-model/`](./gestures-operator-model/PLAN.md) — Replace the
  gesture competition engine and recognizer harness with an operator model where
  a recognizer is `Observable<PointerSet> => Observable<GestureEvent>` and
  competition is an explicit `compete([...])` combinator.
