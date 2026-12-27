import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { GoogleButton } from './google-button';
import { GoogleIdentityService } from '../data-access/google-identity.service';
import { SessionService } from '../../../core/auth/session.service';

describe('Google Sign-In button', () => {
  let deliver: ((credential?: string) => void) | undefined;
  const renderButton = vi.fn();

  beforeEach(() => {
    deliver = undefined;
    renderButton.mockReset();
    renderButton.mockImplementation(
      async (_target: HTMLElement, callback: (credential?: string) => void) => {
        deliver = callback;
      },
    );
    TestBed.configureTestingModule({
      imports: [GoogleButton],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: GoogleIdentityService,
          useValue: { configured: () => true, renderButton },
        },
      ],
    });
  });

  it('exchanges the Google credential, establishes the session and redirects home', async () => {
    const fixture = TestBed.createComponent(GoogleButton);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(renderButton).toHaveBeenCalledOnce();
    const http = TestBed.inject(HttpTestingController);
    const navigation = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    deliver?.('fixture-google-credential');
    const request = http.expectOne('/api/auth/google');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({ credential: 'fixture-google-credential' });
    request.flush({ accessToken: 'google-token', expiresIn: 900, status: 'ACTIVE' });
    await vi.waitFor(() => expect(navigation).toHaveBeenCalledWith('/'));
    expect(TestBed.inject(SessionService).authenticated()).toBe(true);
    http.verify();
  });

  it('shows an error when Google authentication is unavailable', async () => {
    const fixture = TestBed.createComponent(GoogleButton);
    fixture.detectChanges();
    await fixture.whenStable();
    const http = TestBed.inject(HttpTestingController);
    const navigation = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    deliver?.('fixture-google-credential');
    http
      .expectOne('/api/auth/google')
      .flush(
        { error: { code: 'AUTH_UNAVAILABLE', message: 'Unavailable' } },
        { status: 503, statusText: 'Service Unavailable' },
      );
    await vi.waitFor(() => expect(fixture.componentInstance.state.error()).not.toBe(''));
    expect(navigation).not.toHaveBeenCalled();
    http.verify();
  });
});
