import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { User } from '../_models/user';
import { BehaviorSubject, map } from 'rxjs';
import { isPlatformBrowser } from '@angular/common';
import { environment } from '../../environments/environment';
import { PresenceService } from './presence.service';

@Injectable({
  providedIn: 'root'
})
export class AccountService {
  baseUrl = environment.apiUrl;

  private http: HttpClient = inject(HttpClient);
  private platformId: Object = inject(PLATFORM_ID);
  private presenceService: PresenceService = inject(PresenceService);

  private currentUserSource = new BehaviorSubject<User | null>(null);
  currentUser$ = this.currentUserSource.asObservable();

  constructor() { }

  login(model: any) {
    return this.http.post<User>(this.baseUrl + "account/login", model).pipe(
      map(user => {
        if (user) {
          this.setCurrentUser(user);
          return user;
        }
        return user;
      }
      )
    )
  }

  register(model: any) {
    return this.http.post<User>(this.baseUrl + "account/register", model).pipe(
      map(user => {
        // Only set current user if we get a token (fully authenticated)
        // If email verification is required, token will be null/undefined
        if (user && user.token) {
          this.setCurrentUser(user);
        }
        return user;
      })
    )
  }

  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem("user");
    }
    this.currentUserSource.next(null);
    this.presenceService.stopHubConnection();
  }

  setCurrentUser(user: User) {
    user.roles = [];
    const roles = this.getDecodedToken(user.token).role;
    Array.isArray(roles) ? user.roles = roles : user.roles.push(roles);

    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem("user", JSON.stringify(user));
    }
    this.currentUserSource.next(user);
    this.presenceService.createHubConnection(user);
  }

  getDecodedToken(token: string) {
    return JSON.parse(atob(token.split('.')[1]));
  }

  forgotPassword(email: string) {
    return this.http.post(this.baseUrl + 'account/forgot-password', { email });
  }

  resetPassword(resetData: { email: string; token: string; newPassword: string; confirmPassword: string }) {
    return this.http.post<User>(this.baseUrl + 'account/reset-password', resetData).pipe(
      map(user => {
        if (user) {
          this.setCurrentUser(user);
          return user;
        }
        return user;
      })
    );
  }

  verifyEmail(token: string, email: string) {
    return this.http.post(this.baseUrl + `account/verify-email?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`, {});
  }

  googleLogin(googleUser: { googleId: string; email: string; name: string; imageUrl?: string }) {
    return this.http.post<any>(this.baseUrl + 'account/google-login', {
      GoogleId: googleUser.googleId,
      Email: googleUser.email,
      Name: googleUser.name,
      PhotoUrl: googleUser.imageUrl || ''
    }).pipe(
      map(response => {
        // Check if this is a needsRegistration response (new user)
        if (response && response.needsRegistration) {
          // Return as-is without calling setCurrentUser
          return response;
        }
        // Existing user - set current user
        if (response && response.token) {
          this.setCurrentUser(response);
        }
        return response;
      })
    );
  }

  deleteAccount() {
    return this.http.delete(this.baseUrl + 'account/delete-account').pipe(
      map(() => {
        // Logout user after account deletion
        this.logout();
        return true;
      })
    );
  }

  verifyEmailCode(email: string, code: string) {
    return this.http.post<any>(this.baseUrl + 'account/verify-email-code', { email, code });
  }

  resendVerificationEmail(email: string) {
    return this.http.post<any>(this.baseUrl + 'account/resend-verification-email', { email });
  }
}
