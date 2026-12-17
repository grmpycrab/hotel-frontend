import { Component, input } from '@angular/core';

/** Small pulsing dot for real-time indicators, with a text label. */
@Component({
  selector: 'app-live-dot',
  template: `<span class="dot" aria-hidden="true"></span>{{ label() }}`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      color: var(--success-text);
      font-size: var(--text-sm);
    }
    .dot {
      position: relative;
      width: 0.5rem;
      height: 0.5rem;
      border-radius: var(--radius-pill);
      background: var(--success);
    }
    .dot::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: inherit;
      background: var(--success);
      animation: pulse var(--duration-loop) var(--ease-out) infinite;
    }
    @keyframes pulse {
      to { transform: scale(2.6); opacity: 0; }
    }
    @media (prefers-reduced-motion: reduce) {
      .dot::after { animation: none; }
    }
  `,
})
export class LiveDot {
  readonly label = input('Live');
}
