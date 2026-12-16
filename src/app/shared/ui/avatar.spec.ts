import { TestBed } from '@angular/core/testing';

import { Avatar, nameTint } from './avatar';

describe('Avatar', () => {
  const render = (name: string, role: string | null = null) => {
    const fixture = TestBed.createComponent(Avatar);
    fixture.componentRef.setInput('name', name);
    fixture.componentRef.setInput('role', role);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('picks one of six tints from the name, the same every time', () => {
    const names = ['Ana Guest', 'Ben Cruz', 'Cara Lim', 'Dan Reyes', 'Eve Tan', 'Fay Uy', 'Gil Ong', 'Hana Sy'];
    for (const n of names) {
      expect(nameTint(n)).toBeGreaterThanOrEqual(1);
      expect(nameTint(n)).toBeLessThanOrEqual(6);
      expect(nameTint(n)).toBe(nameTint(`  ${n.toUpperCase()} `));
    }
    expect(new Set(names.map(nameTint)).size).toBeGreaterThan(2);
    expect(render('Ana Guest').style.getPropertyValue('--avatar-bg')).toBe(`var(--tint-${nameTint('Ana Guest')}-bg)`);
  });

  it('uses the role tint for staff', () => {
    expect(render('Seaside Desk', 'front_desk').style.getPropertyValue('--avatar-bg')).toBe('var(--role-desk-bg)');
    expect(render('Seaside Admin', 'hotel_admin').style.getPropertyValue('--avatar-fg')).toBe('var(--role-admin-fg)');
    // a guest is not staff: name tint
    expect(render('Ana Guest', 'guest').style.getPropertyValue('--avatar-bg')).toMatch(/^var\(--tint-\d-bg\)$/);
  });
});
