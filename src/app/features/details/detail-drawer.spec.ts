import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';

import { Dialogs } from '../../shared/ui';
import { DetailDrawer, DetailLink } from './detail-drawer';

@Component({
  imports: [DetailLink],
  template: `<a appDetailLink="booking" [detailId]="42" (detailClosed)="closed = closed + 1">#42</a>`,
})
class Host {
  closed = 0;
}

describe('DetailLink', () => {
  function setup() {
    const closed = new Subject<void>();
    const drawer = vi.fn(() => ({ closed }));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Dialogs, useValue: { drawer } }],
    });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a');
    return { fixture, link, drawer, closed };
  }

  it('is a real link to the detail page', () => {
    const { link } = setup();
    expect(link.getAttribute('href')).toBe('/bookings/42');
  });

  it('opens the drawer on a plain click and reports when it closes', () => {
    const { fixture, link, drawer, closed } = setup();
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(drawer).toHaveBeenCalledWith(DetailDrawer, { kind: 'booking', id: 42 }, { wide: true });
    closed.next();
    expect(fixture.componentInstance.closed).toBe(1);
  });

  it('leaves Ctrl/Cmd clicks to the browser (new tab)', () => {
    const { link, drawer } = setup();
    for (const init of [{ ctrlKey: true }, { metaKey: true }]) {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init });
      link.addEventListener('click', (e) => e.preventDefault(), { once: true }); // keep jsdom from navigating
      link.dispatchEvent(event);
    }
    expect(drawer).not.toHaveBeenCalled();
  });
});
