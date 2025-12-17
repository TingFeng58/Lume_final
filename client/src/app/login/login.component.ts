import { Component, OnInit, OnDestroy, inject, AfterViewInit, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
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
export class LoginComponent implements OnInit, AfterViewInit {
  model: any = {};
  registerMode = false;
  showPassword = false;
  googleClientId = '';

  private accountService: AccountService = inject(AccountService);
  private googleAuthService: GoogleAuthService = inject(GoogleAuthService);
  private router: Router = inject(Router);
  private toastr: ToastrService = inject(ToastrService);
  private platformId = inject(PLATFORM_ID);
  private modalService = inject(BsModalService);

  ngOnInit(): void {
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
        },
        error: () => {
          console.warn('Failed to load Google Client ID');
        }
      });
    }
  }

  ngAfterViewInit(): void {
    // Skip in non-browser environments (SSR)
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    // Wait for Google script to load and client ID to be fetched
    setTimeout(() => {
      if (this.googleClientId && typeof window !== 'undefined' && (window as any).google) {
        this.initializeGoogleSignIn();
      } else {
        // Wait for Google script to load
        this.googleAuthService.isGoogleLoaded().pipe(take(1)).subscribe(loaded => {
          if (loaded && this.googleClientId) {
            this.initializeGoogleSignIn();
          }
        });
      }
    }, 500);
  }

  initializeGoogleSignIn(): void {
    if (!this.googleClientId || typeof window === 'undefined' || !(window as any).google) {
      return;
    }

    try {
      (window as any).google.accounts.id.initialize({
        client_id: this.googleClientId,
        callback: (response: any) => this.handleGoogleSignIn(response)
      });

      // Render the button
      const buttonElement = document.getElementById('google-signin-button');
      if (buttonElement) {
        (window as any).google.accounts.id.renderButton(buttonElement, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          width: 250
        });
      }
    } catch (error) {
      console.error('Error initializing Google Sign-In:', error);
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
      next: (user: any) => {
        this.toastr.success('Successfully signed in with Google!');

        // Redirect based on user role
        if (user?.roles?.includes('Admin')) {
          this.router.navigateByUrl('/admin');
        } else {
          this.router.navigateByUrl('/members');
        }
      },
      error: (error: any) => {
        const errorMessage = error.error?.message || 'Failed to sign in with Google. Please try again.';
        this.toastr.error(errorMessage);
      }
    });
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  login() {
    this.accountService.login(this.model).subscribe({
      next: (user) => {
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
  }

  cancelRegisterMode(event: boolean) {
    this.registerMode = event;
  }
}
