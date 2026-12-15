import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { StarDisplay, StarInput } from './star-rating';

@Component({
  imports: [StarInput],
  template: `<app-star-input label="Overall" [clearable]="clearable()" [(value)]="value" />`,
})
class InputHost {
  value: number | null = null;
  readonly clearable = signal(false);
}

@Component({
  imports: [StarDisplay],
  template: `<app-star-display [average]="avg()" [count]="count()" />`,
})
class DisplayHost {
  readonly avg = signal<string | null>('4.567');
  readonly count = signal(38);
}

function stars(el: HTMLElement): HTMLButtonElement[] {
  return Array.from(el.querySelectorAll<HTMLButtonElement>('button[role=radio]'));
}

describe('StarInput', () => {
  it('labels each star and sets the value on click', () => {
    const fixture = TestBed.createComponent(InputHost);
    fixture.detectChanges();
    const s = stars(fixture.nativeElement);
    expect(s.map((b) => b.getAttribute('aria-label'))).toEqual(['1 star', '2 stars', '3 stars', '4 stars', '5 stars']);
    s[3].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value).toBe(4);
    expect(s[3].getAttribute('aria-checked')).toBe('true');
    expect(s.filter((b) => b.tabIndex === 0)).toEqual([s[3]]);
  });

  it('changes the value with arrow keys, within 1–5', () => {
    const fixture = TestBed.createComponent(InputHost);
    fixture.componentInstance.value = 5;
    fixture.detectChanges();
    const s = stars(fixture.nativeElement);
    s[4].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(fixture.componentInstance.value).toBe(5);
    s[4].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(fixture.componentInstance.value).toBe(4);
    s[3].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(fixture.componentInstance.value).toBe(1);
  });

  it('clears an optional score when the same star is chosen again', () => {
    const fixture = TestBed.createComponent(InputHost);
    fixture.componentInstance.clearable.set(true);
    fixture.componentInstance.value = 3;
    fixture.detectChanges();
    stars(fixture.nativeElement)[2].click();
    expect(fixture.componentInstance.value).toBeNull();
  });
});

describe('StarDisplay', () => {
  it('shows the average to one decimal with the count', () => {
    const fixture = TestBed.createComponent(DisplayHost);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.replace(/\s+/g, ' ').trim()).toBe('4.6(38)');
  });

  it('says "No reviews yet" instead of zero stars', () => {
    const fixture = TestBed.createComponent(DisplayHost);
    fixture.componentInstance.avg.set(null);
    fixture.componentInstance.count.set(0);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('No reviews yet');
  });
});
