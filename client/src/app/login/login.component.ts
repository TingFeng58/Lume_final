import { Component, OnInit, OnDestroy, inject, AfterViewInit, PLATFORM_ID, NgZone, ChangeDetectorRef } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { AccountService } from '../_services/account.service';
import { GoogleAuthService } from '../_services/google-auth.service';
import { ToastrService } from 'ngx-toastr';
import { RegisterComponent } from '../register/register.component';
import { take } from 'rxjs/operators';
import { BsModalService, ModalModule } from 'ngx-bootstrap/modal';
import { BannedAccountModalComponent } from '../modals/banned-account-modal/banned-account-modal.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RegisterComponent, ModalModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent implements OnInit, AfterViewInit, OnDestroy {
  model: any = {};
  registerMode = false;
  showPassword = false;
  googleClientId = '';
  googleButtonInitialized = false;
  googleButtonReady = false; // Track if button is rendered successfully

  // Google signup data to pass to register component
  googleSignupEmail: string | null = null;
  googleSignupId: string | null = null;
  googleSignupName: string | null = null;

  private accountService: AccountService = inject(AccountService);
  private googleAuthService: GoogleAuthService = inject(GoogleAuthService);
  private router: Router = inject(Router);
  private route: ActivatedRoute = inject(ActivatedRoute);
  private toastr: ToastrService = inject(ToastrService);
  private platformId = inject(PLATFORM_ID);
  private modalService = inject(BsModalService);
  private ngZone = inject(NgZone);
  private cdr = inject(ChangeDetectorRef);

  ngOnInit(): void {
    // Reset button state on each init (important for navigation back)
    this.googleButtonInitialized = false;
    this.googleButtonReady = false;

    // Check for Google signup query params
    this.route.queryParams.subscribe(params => {
      if (params['googleId'] && params['email']) {
        // Google signup - switch to register mode with pre-filled data
        this.googleSignupEmail = params['email'];
        this.googleSignupId = params['googleId'];
        this.googleSignupName = params['name'] || '';
        this.registerMode = true;
      }
    });

    // If user is already logged in, redirect based on role
    this.accountService.currentUser$.pipe(take(1)).subscribe(user => {
      if (user) {
        if (user.roles?.includes('Admin')) {
          this.router.navigateByUrl('/admin');
        } else {
          this.router.navigateByUrl('/members');
        }
      }
    });

    // Get Google Client ID - only in browser
    if (isPlatformBrowser(this.platformId)) {
      this.googleAuthService.getGoogleClientId().subscribe({
        next: (response: any) => {
          this.googleClientId = response.clientId || '';
          // Initialize Google button once we have the client ID
          if (this.googleClientId && !this.registerMode) {
            // Use setTimeout to ensure DOM is ready
            setTimeout(() => this.initializeGoogleButton(), 100);
          }
        },
        error: () => {
          console.warn('Failed to load Google Client ID');
          this.googleButtonReady = true; // Show fallback
          this.cdr.detectChanges();
        }
      });
    }
  }

  ngAfterViewInit(): void {
    // Skip in non-browser environments (SSR)
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    // If we already have the client ID (rare case where API responded very fast), init now
    if (this.googleClientId && !this.registerMode && !this.googleButtonInitialized) {
      setTimeout(() => this.initializeGoogleButton(), 100);
    }
  }

  ngOnDestroy(): void {
    // Reset state when component is destroyed
    this.googleButtonInitialized = false;
    this.googleButtonReady = false;
  }

  private waitForGoogleAndInit(attempts = 0): void {
    const maxAttempts = 20; // Increased max attempts
    const retryDelay = 250; // Shorter delay

    // Check if Google script is loaded
    if (typeof window !== 'undefined' && (window as any).google?.accounts?.id) {
      // Script loaded, now wait for Client ID
      if (this.googleClientId) {
        this.initializeGoogleButton();
      } else {
        // Client ID not yet fetched, wait a bit and try again
        if (attempts < maxAttempts) {
          setTimeout(() => this.waitForGoogleAndInit(attempts + 1), retryDelay);
        } else {
          this.googleButtonReady = true;
          this.cdr.detectChanges();
          console.warn('Google Sign-In: Client ID not available after max attempts');
        }
      }
    } else {
      // Script not loaded yet, wait
      if (attempts < maxAttempts) {
        setTimeout(() => this.waitForGoogleAndInit(attempts + 1), retryDelay);
      } else {
        this.googleButtonReady = true;
        this.cdr.detectChanges();
        console.warn('Google Sign-In script failed to load after maximum attempts');
      }
    }
  }

  private hideGoogleLoading(): void {
    const loadingEl = document.querySelector('.google-signin-loading');
    if (loadingEl) {
      loadingEl.remove();
    }
  }

  initializeGoogleButton(): void {
    // Don't check googleButtonInitialized here - we need to re-render when toggling
    if (!this.googleClientId || typeof window === 'undefined' || !(window as any).google?.accounts?.id) {
      // Wait and retry if Google SDK not loaded yet
      if (!this.googleButtonInitialized) {
        this.waitForGoogleAndInit(0);
      }
      return;
    }

    try {
      // Always initialize with callback (Google SDK supports re-initialization)
      (window as any).google.accounts.id.initialize({
        client_id: this.googleClientId,
        callback: (response: any) => {
          // Run inside Angular zone to trigger change detection
          this.ngZone.run(() => this.handleGoogleSignIn(response));
        }
      });

      // Render the button
      const buttonElement = document.getElementById('google-signin-button');
      if (buttonElement) {
        // Clear any existing content (loading placeholder or previous button)
        buttonElement.innerHTML = '';

        (window as any).google.accounts.id.renderButton(buttonElement, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          width: 250
        });
        this.googleButtonInitialized = true;
        this.googleButtonReady = true;
        this.cdr.detectChanges();
      }
    } catch (error) {
      console.error('Error initializing Google Sign-In:', error);
      this.googleButtonReady = true;
      this.cdr.detectChanges();
    }
  }

  handleGoogleSignIn(response: any): void {
    if (!response.credential) {
      this.toastr.error('Google sign-in failed. Please try again.');
      return;
    }

    // Decode the credential to get user info
    const payload = JSON.parse(atob(response.credential.split('.')[1]));

    // Create GoogleUser object matching GoogleLoginDto structure
    const googleUser = {
      googleId: payload.sub,
      email: payload.email,
      name: payload.name || payload.email.split('@')[0],
      imageUrl: payload.picture
    };

    // Call the backend directly with the correct format
    this.accountService.googleLogin(googleUser).subscribe({
      next: (response: any) => {
        // Check if this is a new user that needs to complete registration
        if (response.needsRegistration) {
          // Directly switch to register mode with pre-filled data (no navigation needed)
          this.googleSignupEmail = response.email;
          this.googleSignupId = response.googleId;
          this.googleSignupName = response.name || '';
          this.registerMode = true;
          // Manually trigger change detection to update the view
          this.cdr.detectChanges();
          return;
        }

        // Existing user - set current user and redirect
        this.accountService.setCurrentUser(response);
        this.toastr.success('Successfully signed in with Google!');

        // Redirect based on user role
        if (response?.roles?.includes('Admin')) {
          this.router.navigateByUrl('/admin');
        } else {
          this.router.navigateByUrl('/members');
        }
      },
      error: (error: any) => {
        console.error('Google login error:', error);
        const errorMessage = error.error?.message || error.message || 'Failed to sign in with Google. Please try again.';
        this.toastr.error(errorMessage);
      }
    });
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  login() {
    this.accountService.login(this.model).subscribe({
      next: (response: any) => {
        // Check if email verification is required
        if (response?.emailVerificationRequired) {
          this.toastr.warning('Please verify your email to continue. Check your inbox for the verification code.');
          this.router.navigate(['/verify-email-pending'], {
            queryParams: {
              email: response.email,
              username: response.username
            }
          });
          return;
        }

        const user = response as any;

        // Check if user is suspended - show suspension notice
        if (user?.status === 'Suspended') {
          // Store suspended user info and redirect to suspension notice
          this.router.navigateByUrl('/suspended', {
            state: {
              suspendedUntil: user.suspendedUntil,
              suspensionReason: user.suspensionReason
            }
          });
          return;
        }

        // Redirect based on user role
        if (user?.roles?.includes('Admin')) {
          this.router.navigateByUrl('/admin');
        } else {
          this.router.navigateByUrl('/members');
        }
        this.model = {};
      },
      error: error => {
        // Handle banned user error - show modal popup
        // Note: For banned users, backend returns 400 with status='banned'
        if (error.error?.status === 'banned') {
          const modalRef = this.modalService.show(BannedAccountModalComponent, {
            class: 'modal-dialog-centered',
            initialState: {
              message: error.error?.message || 'Your account has been banned. Please contact support for more information.',
              title: 'Account Banned'
            }
          });
        }
        // For other errors (401, etc.), the error interceptor already shows the toast
        // So we don't need to show it again here to avoid duplicate messages
      }
    });
  }

  toggleRegisterMode() {
    this.registerMode = !this.registerMode;

    // If switching to login mode, re-initialize the Google button
    if (!this.registerMode && this.googleClientId && isPlatformBrowser(this.platformId)) {
      this.googleButtonInitialized = false;
      // Wait for DOM to render the button container
      setTimeout(() => this.initializeGoogleButton(), 150);
    }
  }

  cancelRegisterMode(event: boolean) {
    this.registerMode = event;

    // If switching to login mode (event is false), re-initialize the Google button
    if (!event && this.googleClientId && isPlatformBrowser(this.platformId)) {
      this.googleButtonInitialized = false;
      // Wait for DOM to render the button container
      setTimeout(() => this.initializeGoogleButton(), 150);
    }
  }
}
