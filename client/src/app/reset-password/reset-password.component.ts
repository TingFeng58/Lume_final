import { Component, OnInit, inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators, AbstractControl, ValidatorFn } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AccountService } from '../_services/account.service';
import { ToastrService } from 'ngx-toastr';
import { TextInputComponent } from '../_forms/text-input/text-input.component';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink, TextInputComponent],
  templateUrl: './reset-password.component.html',
  styleUrl: './reset-password.component.scss'
})
export class ResetPasswordComponent implements OnInit {
  resetForm!: FormGroup;
  token = '';
  email = '';
  isSubmitting = false;

  private fb: FormBuilder = inject(FormBuilder);
  private route: ActivatedRoute = inject(ActivatedRoute);
  private router: Router = inject(Router);
  private accountService: AccountService = inject(AccountService);
  private toastr: ToastrService = inject(ToastrService);
  private platformId: Object = inject(PLATFORM_ID);

  ngOnInit(): void {
    // Initialize form first to prevent template errors
    this.initializeForm();
    
    // Get token and email from query params synchronously first
    const snapshot = this.route.snapshot;
    const queryParams = snapshot.queryParams;
    
    // Also try to get from URL directly as fallback (only in browser)
    let urlParams: URLSearchParams | null = null;
    let currentUrl = '';
    
    if (isPlatformBrowser(this.platformId)) {
      try {
        currentUrl = window.location.href;
        urlParams = new URLSearchParams(window.location.search);
      } catch (e) {
        console.warn('Could not access window object:', e);
      }
    }
    
    this.token = queryParams['token'] || (urlParams?.get('token') || '');
    this.email = queryParams['email'] || (urlParams?.get('email') || '');
    
    // Log for debugging (only in browser)
    if (isPlatformBrowser(this.platformId)) {
      console.log('Reset password component initialized:', { 
        routerUrl: this.router.url,
        windowUrl: currentUrl,
        queryParams: queryParams,
        urlParams: urlParams ? Object.fromEntries(urlParams) : {},
        hasToken: !!this.token,
        hasEmail: !!this.email,
        tokenLength: this.token?.length,
        emailValue: this.email
      });
    }

    // Also subscribe to handle navigation changes (in case of programmatic navigation)
    this.route.queryParams.subscribe(params => {
      if (params['token']) this.token = params['token'];
      if (params['email']) this.email = params['email'];
    });

    // Check if token/email are missing
    if (!this.token || !this.email) {
      const errorInfo: any = { 
        token: this.token ? 'present' : 'missing', 
        email: this.email ? 'present' : 'missing',
        allQueryParams: queryParams
      };
      
      if (isPlatformBrowser(this.platformId)) {
        try {
          errorInfo.fullUrl = window.location.href;
        } catch (e) {
          // Ignore if window is not available
        }
      }
      
      if (isPlatformBrowser(this.platformId)) {
        console.error('Reset password: Missing required parameters', errorInfo);
        this.toastr.error('Invalid reset link. Missing token or email. Please request a new password reset.');
        // Use setTimeout to ensure the toastr message is shown before navigation
        setTimeout(() => {
          this.router.navigateByUrl('/forgot-password');
        }, 100);
      }
      return;
    }

    // Angular automatically decodes URL-encoded query params, but handle edge cases
    // The token might need additional decoding in some cases
    try {
      // Only decode if it looks URL-encoded (contains %)
      if (this.token.includes('%')) {
        const decoded = decodeURIComponent(this.token);
        // Only use decoded if it's different (was actually encoded)
        if (decoded !== this.token) {
          this.token = decoded;
        }
      }
      if (this.email.includes('%')) {
        const decoded = decodeURIComponent(this.email);
        if (decoded !== this.email) {
          this.email = decoded;
        }
      }
    } catch (e) {
      if (isPlatformBrowser(this.platformId)) {
        console.error('Error processing URL parameters:', e);
      }
      // Continue with original values if decoding fails
    }
    
    if (isPlatformBrowser(this.platformId)) {
      console.log('Reset password params processed:', { 
        hasToken: !!this.token, 
        hasEmail: !!this.email,
        tokenLength: this.token?.length,
        email: this.email 
      });
    }
  }

  initializeForm() {
    this.resetForm = this.fb.group({
      newPassword: ['', [
        Validators.required,
        Validators.minLength(8),
        Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/)
      ]],
      confirmPassword: ['', [Validators.required, this.matchValues('newPassword')]]
    });

    this.resetForm.controls['newPassword'].valueChanges.subscribe({
      next: () => this.resetForm.controls['confirmPassword'].updateValueAndValidity()
    });
  }

  matchValues(matchTo: string): ValidatorFn {
    return (control: AbstractControl) => {
      return control.value === control.parent?.get(matchTo)?.value ? null : {isMatching: true};
    };
  }

  onSubmit() {
    if (!this.resetForm.valid) {
      this.toastr.error('Please fill in all fields correctly.');
      return;
    }

    if (this.resetForm.value.newPassword !== this.resetForm.value.confirmPassword) {
      this.toastr.error('Passwords do not match.');
      return;
    }

    this.isSubmitting = true;
    this.accountService.resetPassword({
      email: this.email,
      token: this.token,
      newPassword: this.resetForm.value.newPassword,
      confirmPassword: this.resetForm.value.confirmPassword
    }).subscribe({
      next: (user) => {
        this.isSubmitting = false;
        this.toastr.success('Password reset successfully! You are now logged in.');
        
        // Auto-login - user is already set in AccountService
        // Redirect based on role
        if (user?.roles?.includes('Admin')) {
          this.router.navigateByUrl('/admin');
        } else {
          this.router.navigateByUrl('/members');
        }
      },
      error: (error) => {
        this.isSubmitting = false;
        const errorMessage = error.error?.message || error.error || 'Failed to reset password. The link may have expired.';
        this.toastr.error(errorMessage);
      }
    });
  }
}
