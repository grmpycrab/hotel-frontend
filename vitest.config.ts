import { defineConfig } from 'vitest/config';

/**
 * Loaded by `ng test` (angular.json: test.options.runnerConfig).
 *
 * Workers: Vitest's default is one per logical CPU minus one (11 on a
 * 6-core/12-thread machine). Every worker boots jsdom and renders cold
 * Angular code at the same moment, so the first render in a heavy spec
 * ran 5-7x slower than alone (dashboard: 0.3 s alone, 2.3 s in a full run)
 * and crossed the 5 s test timeout when the dev servers or a browser also
 * had the CPU. Wall time is the same from 1 to 6 workers (the single
 * build/transform process is the bottleneck), so 4 keeps the speed and
 * leaves headroom.
 */
export default defineConfig({
  test: {
    maxWorkers: 4,
  },
});
