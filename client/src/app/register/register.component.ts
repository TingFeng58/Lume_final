import { Component, OnInit, OnChanges, SimpleChanges, inject, output, input } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { AccountService } from '../_services/account.service';
import { TextInputComponent } from "../_forms/text-input/text-input.component";
import { DatePickerComponent } from '../_forms/date-picker/date-picker.component';
import { Router } from '@angular/router';
import { BsModalService } from 'ngx-bootstrap/modal';
import { FaceCaptureModalComponent } from '../modals/face-capture-modal/face-capture-modal.component';
import { OtpVerificationModalComponent } from '../modals/otp-verification-modal/otp-verification-modal.component';

@Component({
  selector: 'app-register',
  standalone: true,
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
  imports: [CommonModule, ReactiveFormsModule, TextInputComponent, DatePickerComponent, OtpVerificationModalComponent]
})
export class RegisterComponent implements OnInit, OnChanges {
  private accountService = inject(AccountService);
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private modalService = inject(BsModalService);
  cancelRegister = output<boolean>();
  registerForm: FormGroup = new FormGroup({});
  maxDate = new Date();
  validationErrors: string[] | undefined;

  // OTP Verification modal state
  showOtpModal = false;
  verificationEmail = '';

  // Google sign-up inputs from parent component
  googleEmail = input<string | null>(null);
  googleId = input<string | null>(null);
  googleName = input<string | null>(null);

  get isGoogleSignUp(): boolean {
    return !!(this.googleEmail() && this.googleId());
  }

  ngOnInit(): void {
    this.initializeForm();
    this.maxDate.setFullYear(this.maxDate.getFullYear() - 18);
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Reinitialize form when inputs change
    if (changes['googleEmail'] || changes['googleId'] || changes['googleName']) {
      this.initializeForm();
    }
  }

  initializeForm() {
    const name = this.googleName();
    const email = this.googleEmail();

    this.registerForm = this.fb.group({
      gender: ['male'],
      username: [name ? name.toLowerCase().replace(/\s+/g, '') : '', Validators.required],
      email: [{ value: email || '', disabled: this.isGoogleSignUp }, [Validators.required, Validators.email]],
      dateOfBirth: ['', Validators.required],
      password: ['', [
        Validators.required,
        Validators.minLength(8),
        Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/)
      ]],
      confirmPassword: ['', [Validators.required, this.matchValues('password')]],
    });
    this.registerForm.controls['password'].valueChanges.subscribe({
      next: () => this.registerForm.controls['confirmPassword'].updateValueAndValidity()
    });
  }

  matchValues(matchTo: string): ValidatorFn {
    return (control: AbstractControl) => {
      return control.value === control.parent?.get(matchTo)?.value ? null : { isMatching: true }
    }
  }

  register() {
    const dob = this.getDateOnly(this.registerForm.get('dateOfBirth')?.value);

    // Get form values including disabled fields
    const formData = this.registerForm.getRawValue();
    formData.dateOfBirth = dob;

    // Add googleId if this is a Google sign-up
    const gId = this.googleId();
    if (this.isGoogleSignUp && gId) {
      formData.googleId = gId;
    }

    this.accountService.register(formData).subscribe({
      next: (response: any) => {
        // Check if this is a Google sign-up (returns token directly)
        if (response?.token) {
          // Google sign-up - set user and redirect
          this.accountService.setCurrentUser(response);
          this.router.navigateByUrl('/members');
          return;
        }

        // Check if email verification is required (regular sign-up)
        if (response?.emailVerificationRequired) {
          // Show OTP verification modal instead of redirecting
          this.verificationEmail = response.email;
          this.showOtpModal = true;
          this.validationErrors = undefined; // Clear any previous errors
          return;
        }

        // Fallback: Show face capture modal for legacy flow
        this.showFaceCaptureModal(response);
      },
      error: error => {
        // Handle different error formats safely
        this.validationErrors = [];

        if (Array.isArray(error)) {
          this.validationErrors = error;
        } else if (typeof error === 'string') {
          this.validationErrors = [error];
        } else if (error && typeof error === 'object') {
          // Check if it's an HttpErrorResponse with 'error' property
          const errorBody = error.error;

          if (errorBody) {
            if (typeof errorBody === 'string') {
              this.validationErrors = [errorBody];
            } else if (Array.isArray(errorBody)) {
              this.validationErrors = errorBody;
            } else if (errorBody.message) {
              this.validationErrors = [errorBody.message];
            } else if (errorBody.errors) {
              // Validation errors object
              const valHandler = [];
              for (const key in errorBody.errors) {
                if (errorBody.errors[key]) {
                  valHandler.push(...errorBody.errors[key]);
                }
              }
              this.validationErrors = valHandler;
            } else if (errorBody.title) {
              this.validationErrors = [errorBody.title];
            }
          }

          // If we still don't have errors, try top-level properties
          if (this.validationErrors.length === 0) {
            if (error.message) this.validationErrors.push(error.message);
            else if (error.statusText) this.validationErrors.push(error.statusText);
          }
        }

        if (!this.validationErrors || this.validationErrors.length === 0) {
          this.validationErrors = ['An unexpected error occurred during registration.'];
        }
      }
    })
  }

  onOtpVerified() {
    // Email verified successfully and user logged in - close modal and redirect to discovery page
    this.showOtpModal = false;
    this.router.navigateByUrl('/members');
  }

  onOtpModalClose() {
    // User closed the modal - they can try to verify later
    this.showOtpModal = false;
  }

  private showFaceCaptureModal(user: any): void {
    const modalRef = this.modalService.show(FaceCaptureModalComponent, {
      class: 'modal-dialog-centered modal-lg',
      backdrop: 'static',
      keyboard: false
    });

    // Set the callback for when capture is complete
    if (modalRef.content) {
      modalRef.content.onCaptureComplete = (success: boolean) => {
        // Redirect based on user role regardless of capture success
        if (user?.roles?.includes('Admin')) {
          this.router.navigateByUrl('/admin');
        } else {
          this.router.navigateByUrl('/members');
        }
      };
    }
  }

  cancel() {
    this.cancelRegister.emit(false);
  }

  private getDateOnly(dob: string | undefined) {
    if (!dob) return;
    return new Date(dob).toISOString().slice(0, 10);
  }
}
