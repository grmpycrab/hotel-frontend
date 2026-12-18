# hotel-frontend: conventions

Angular 21, standalone components, zoneless, Vitest.

Project context (architecture, locked decisions, sign-in and production
setup, open items): `../hotel-api/docs/PROJECT.md`. Read it before larger
changes and update it when behaviour it describes changes.

## Components and templates

- New components use `changeDetection: ChangeDetectionStrategy.OnPush`.
  Existing components move to OnPush when you work on them.
- Pipes are pure. If a pipe depends on app state (the hotel's currency,
  time format, ...), pass that state in as an argument from a signal:
  `{{ total | money: currency() }}` with
  `protected readonly currency = inject(TenantService).currency;`.
  Don't read services inside `transform`, and don't use `pure: false`.
- No formatting through template method calls (`{{ formatDate(b) }}`,
  `{{ nights(b) }}`). Use a pure pipe, a `computed()`, or a field
  precomputed when the data arrives. Template calls run on every check
  for every row.

## Unit tests

- Specs that depend on time (debounce, polling, toasts, delays) use
  `vi.useFakeTimers()` and `vi.advanceTimersByTime(...)`, and restore with
  `vi.useRealTimers()` in `afterEach`. Never wait with a real
  `setTimeout` promise: it adds wall time to every run and, under CPU
  load, pushes slow specs past the 5 s timeout.
- `ng test` runs Vitest with `isolate: false`, so spec files in one worker
  share globals. `src/test-setup.ts` clears storage after each test; don't
  rely on state left by another file.
- The worker count is capped in `vitest.config.ts` (4). Don't raise it or
  the test timeout to fix a slow spec: make the spec cheaper.
