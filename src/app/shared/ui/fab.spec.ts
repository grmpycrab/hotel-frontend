import { Dialog } from '@angular/cdk/dialog';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../core/services/auth.service';
import { Fab, FabCover } from './fab';

@Component({
  imports: [Fab],
  template: `<app-fab label="Record payment" icon="wallet" (pressed)="pressed()" />`,
})
class Host {
  readonly pressed = vi.fn();
}

function setup(previewing = false) {
  const afterOpened = new Subject<unknown>();
  const afterAllClosed = new Subject<void>();
  const dialog = { openDialogs: [] as unknown[], afterOpened, afterAllClosed };
  const user = signal({ previewing });
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: Dialog, useValue: dialog }, { provide: AuthService, useValue: { user } }],
  });
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const host = fixture.nativeElement.querySelector('app-fab') as HTMLElement;
  return { fixture, host, dialog, afterOpened, afterAllClosed };
}

const scrollTo = (y: number) => {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
  window.dispatchEvent(new Event('scroll'));
};

describe('Fab', () => {
  afterEach(() => scrollTo(0));

  it('shows the extended button and emits when pressed', () => {
    const { fixture, host } = setup();
    const button = host.querySelector('button.fab') as HTMLButtonElement;
    expect(host.classList).toContain('active');
    expect(button.textContent).toContain('Record payment');
    expect(button.getAttribute('aria-label')).toBeNull();
    button.click();
    expect(fixture.componentInstance.pressed).toHaveBeenCalled();
  });

  it('collapses to an icon on scroll down, with an aria-label, and expands on scroll up', () => {
    const { fixture, host } = setup();
    scrollTo(300);
    fixture.detectChanges();
    const button = host.querySelector('button.fab') as HTMLButtonElement;
    expect(button.classList).toContain('mini');
    expect(button.getAttribute('aria-label')).toBe('Record payment');
    scrollTo(200);
    fixture.detectChanges();
    expect(button.classList).not.toContain('mini');
  });

  it('is not rendered in a read-only preview (the header button stays)', () => {
    const { host } = setup(true);
    expect(host.classList).not.toContain('active');
    expect(host.querySelector('.fab')).toBeNull();
  });

  it('hides while a FabCover panel is open (notification panel, nav drawer)', () => {
    const { fixture, host } = setup();
    const open = signal(false);
    TestBed.runInInjectionContext(() => TestBed.inject(FabCover).coverWhile(open));
    open.set(true);
    fixture.detectChanges();
    expect(host.classList).toContain('covered');
    open.set(false);
    fixture.detectChanges();
    expect(host.classList).not.toContain('covered');
  });

  it('hides while a drawer or modal is open', () => {
    const { fixture, host, dialog, afterOpened, afterAllClosed } = setup();
    dialog.openDialogs.push({});
    afterOpened.next({});
    fixture.detectChanges();
    expect(host.classList).toContain('covered');
    dialog.openDialogs.length = 0;
    afterAllClosed.next();
    fixture.detectChanges();
    expect(host.classList).not.toContain('covered');
  });
});
