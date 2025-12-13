import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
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

  ngOnInit(): void {
    // Get token and email from query params
    this.route.queryParams.subscribe(params => {
      this.token = params['token'] || '';
      this.email = params['email'] || '';
      
      if (!this.token || !this.email) {
        this.toastr.error('Invalid reset link. Please request a new password reset.');
        this.router.navigateByUrl('/forgot-password');
      }
    });

    this.initializeForm();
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
