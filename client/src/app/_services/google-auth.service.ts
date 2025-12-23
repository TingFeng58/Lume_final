import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Observable, BehaviorSubject } from 'rxjs';
import { isPlatformBrowser } from '@angular/common';

declare var google: any;

export interface GoogleUser {
  googleId: string;
  email: string;
  name: string;
  imageUrl?: string;
}

@Injectable({
  providedIn: 'root'
})
export class GoogleAuthService {
  baseUrl = environment.apiUrl;
  private googleLoaded = new BehaviorSubject<boolean>(false);
  private platformId = inject(PLATFORM_ID);

  constructor(private http: HttpClient) {
    this.loadGoogleScript();
  }

  private loadGoogleScript(): void {
    // Skip in non-browser environments (SSR)
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    if (typeof window !== 'undefined' && (window as any).google) {
      this.googleLoaded.next(true);
      return;
    }

    // Check if script is already loading
    if (document.querySelector('script[src*="accounts.google.com/gsi/client"]')) {
      const checkInterval = setInterval(() => {
        if ((window as any).google) {
          this.googleLoaded.next(true);
          clearInterval(checkInterval);
        }
      }, 100);
      return;
    }

    // Script should be loaded via index.html, just wait for it
    const checkInterval = setInterval(() => {
      if ((window as any).google) {
        this.googleLoaded.next(true);
        clearInterval(checkInterval);
      }
    }, 100);

    // Timeout after 5 seconds
    setTimeout(() => {
      clearInterval(checkInterval);
      if ((window as any).google) {
        this.googleLoaded.next(true);
      }
    }, 5000);
  }

  initializeGoogleSignIn(clientId: string, callback: (response: any) => void): void {
    if (!(window as any).google) {
      console.error('Google Sign-In script not loaded');
      return;
    }

    (window as any).google.accounts.id.initialize({
      client_id: clientId,
      callback: callback
    });
  }

  renderButton(elementId: string, options?: any): void {
    if (!(window as any).google) {
      console.error('Google Sign-In script not loaded');
      return;
    }

    (window as any).google.accounts.id.renderButton(
      document.getElementById(elementId),
      options || {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'signin_with',
        width: 250
      }
    );
  }

  prompt(): void {
    if (!(window as any).google) {
      console.error('Google Sign-In script not loaded');
      return;
    }

    (window as any).google.accounts.id.prompt();
  }

  googleLogin(googleUser: GoogleUser): Observable<any> {
    return this.http.post(`${this.baseUrl}account/google-login`, googleUser);
  }

  linkGoogleAccount(googleUser: GoogleUser): Observable<any> {
    return this.http.post(`${this.baseUrl}account/link-google`, googleUser);
  }

  getConnectedAccounts(): Observable<any> {
    return this.http.get(`${this.baseUrl}account/connected-accounts`);
  }

  getGoogleClientId(): Observable<any> {
    return this.http.get(`${this.baseUrl}account/google-client-id`);
  }

  unlinkGoogleAccount(): Observable<any> {
    return this.http.post(`${this.baseUrl}account/unlink-google`, {});
  }

  setPassword(newPassword: string, confirmPassword: string): Observable<any> {
    return this.http.post(`${this.baseUrl}account/set-password`, {
      newPassword,
      confirmPassword
    });
  }

  isGoogleLoaded(): Observable<boolean> {
    return this.googleLoaded.asObservable();
  }
}

