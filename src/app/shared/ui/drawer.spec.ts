import { DialogRef } from '@angular/cdk/dialog';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';

import { Dialogs, DISCARD_CHANGES, Drawer } from './dialogs';

@Component({
  imports: [Drawer],
  template: `<app-drawer title="Edit" [dirty]="dirty()">body</app-drawer>`,
})
class Host {
  readonly dirty = signal(false);
}

function setup(answer: boolean) {
  const keydownEvents = new Subject<KeyboardEvent>();
  const backdropClick = new Subject<MouseEvent>();
  const ref = { close: vi.fn(), keydownEvents, backdropClick };
  const confirm = vi.fn(() => of(answer));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'bookings/:id', children: [] }]),
      { provide: DialogRef, useValue: ref },
      { provide: Dialogs, useValue: { confirm } },
    ],
  });
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const esc = () => keydownEvents.next(new KeyboardEvent('keydown', { key: 'Escape' }));
  return { fixture, ref, confirm, esc, backdropClick };
}

describe('Drawer', () => {
  it('closes straight away on Esc when nothing was edited', () => {
    const { ref, confirm, esc } = setup(true);
    esc();
    expect(confirm).not.toHaveBeenCalled();
    expect(ref.close).toHaveBeenCalledTimes(1);
  });

  it('asks before discarding edits, and stays open on "Keep editing"', () => {
    const { fixture, ref, confirm, esc, backdropClick } = setup(false);
    fixture.componentInstance.dirty.set(true);
    fixture.detectChanges();
    esc();
    backdropClick.next(new MouseEvent('click'));
    expect(confirm).toHaveBeenCalledWith(DISCARD_CHANGES);
    expect(ref.close).not.toHaveBeenCalled();
  });

  it('closes after the user confirms the discard', () => {
    const { fixture, ref, esc } = setup(true);
    fixture.componentInstance.dirty.set(true);
    fixture.detectChanges();
    esc();
    expect(ref.close).toHaveBeenCalledTimes(1);
  });

  it('closes when the app navigates (Open full page)', async () => {
    const { ref } = setup(true);
    await TestBed.inject(Router).navigateByUrl('/bookings/7');
    expect(ref.close).toHaveBeenCalledTimes(1);
  });
});
