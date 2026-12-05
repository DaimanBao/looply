import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { UsernamePage } from './username.page';
import { SessionService } from '../../../core/auth/session.service';
import { ProfileStore } from '../state/profile.store';

describe('Username native form submission', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [UsernamePage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(SessionService).accept({
      accessToken: 'owner',
      expiresIn: 900,
      status: 'ACTIVE',
    });
  });

  it('submits the real form event and displays the server cooldown timestamp', async () => {
    const fixture = TestBed.createComponent(UsernamePage);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/users/me').flush({ username: 'old_name', usernameChangedAt: null });
    await vi.waitFor(() => expect(fixture.componentInstance.state.busy()).toBe(false));
    fixture.detectChanges();
    const input = (fixture.nativeElement as HTMLElement).querySelector('input');
    if (!input) throw new Error('Missing username input');
    input.value = 'NEW_NAME';
    input.dispatchEvent(new Event('input'));
    (fixture.nativeElement as HTMLElement)
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const request = http.expectOne('/api/users/me/username');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ username: 'new_name' });
    request.flush({ username: 'new_name', usernameChangedAt: '2026-11-13T00:00:00Z' });
    await vi.waitFor(() => expect(fixture.componentInstance.state.busy()).toBe(false));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('13/12/2026');
    http.verify();
  });

  it('does not show the previous account cooldown while loading the new account or after failure', async () => {
    const http = TestBed.inject(HttpTestingController);
    const previous = TestBed.inject(ProfileStore).load();
    http.expectOne('/api/users/me').flush({
      username: 'old_owner',
      usernameChangedAt: '2026-11-13T00:00:00Z',
    });
    await previous;
    TestBed.inject(SessionService).accept({
      accessToken: 'new-owner',
      expiresIn: 900,
      status: 'ACTIVE',
    });
    const fixture = TestBed.createComponent(UsernamePage);
    fixture.detectChanges();
    const view = fixture.nativeElement as HTMLElement;
    expect(view.textContent).not.toContain('Lần đổi tiếp theo từ');
    http.expectOne('/api/users/me').flush(null, {
      status: 503,
      statusText: 'Service Unavailable',
    });
    await vi.waitFor(() => expect(fixture.componentInstance.state.busy()).toBe(false));
    fixture.detectChanges();
    expect(view.querySelector('.error')?.textContent).toBeTruthy();
    expect(view.textContent).not.toContain('Lần đổi tiếp theo từ');
    http.verify();
  });
});
