import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from '../../../core/services/auth.service';
import { RoleSwitcher } from './role-switcher';

describe('RoleSwitcher', () => {
  beforeEach(() => {
    localStorage.setItem(
      'hotel-auth',
      JSON.stringify({
        token: 't',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 8, username: 'SA-002', name: 'Role Preview', email: null, role: 'super_admin', hotel_id: null, must_change_password: false, can_preview: true, previewing: null },
      }),
    );
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  });

  afterEach(() => localStorage.clear());

  it('lists every role for every hotel and sends the chosen one', () => {
    const fixture = TestBed.createComponent(RoleSwitcher);
    fixture.detectChanges();
    const httpMock = TestBed.inject(HttpTestingController);
    httpMock.expectOne('/api/auth/view-as').flush({
      message: 'OK',
      data: { roles: ['hotel_admin', 'front_desk'], hotels: [{ id: 1, name: 'Seaside Grand', code: 'SEA' }, { id: 2, name: 'Mountain Lodge', code: 'MTN' }] },
    });
    fixture.detectChanges();

    const options = [...fixture.nativeElement.querySelectorAll('option')].map((o: HTMLOptionElement) => o.value);
    expect(options).toEqual(['super_admin', 'hotel_admin@1', 'front_desk@1', 'hotel_admin@2', 'front_desk@2']);

    const viewAs = vi.spyOn(TestBed.inject(AuthService), 'viewAs');
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    select.value = 'front_desk@2';
    select.dispatchEvent(new Event('change'));
    expect(viewAs).toHaveBeenCalledWith('front_desk', 2);
  });
});
