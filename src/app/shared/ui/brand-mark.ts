import { ChangeDetectionStrategy, Component } from '@angular/core';

import { IconComponent } from '../components/icon/icon.component';

/**
 * The HotelDesk mark: the key on a rounded square in the primary colour.
 * One mark for the whole app (sidebar, sign-in). It scales with font-size:
 * the square is 2.15em and the key 1.15em, so `font-size: 3.5rem` gives a
 * 120px mark.
 */
@Component({
  selector: 'app-brand-mark',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `<app-icon name="key" />`,
  styles: `
    :host {
      display: inline-grid;
      place-items: center;
      flex: none;
      width: 2.15em;
      height: 2.15em;
      border-radius: 0.65em;
      background: var(--primary);
      color: var(--on-primary);
    }
  `,
})
export class BrandMark {}
