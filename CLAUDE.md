# hotel-frontend: conventions

Angular 21, standalone components, zoneless, Vitest.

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
