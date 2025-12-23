import { Component, OnInit, OnChanges, SimpleChanges, inject, output, input } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { AccountService } from '../_services/account.service';
import { TextInputComponent } from "../_forms/text-input/text-input.component";
import { DatePickerComponent } from '../_forms/date-picker/date-picker.component';
import { Router } from '@angular/router';
import { BsModalService } from 'ngx-bootstrap/modal';
import { FaceCaptureModalComponent } from '../modals/face-capture-modal/face-capture-modal.component';

@Component({
  selector: 'app-register',
  standalone: true,
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
  imports: [ReactiveFormsModule, TextInputComponent, DatePickerComponent]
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
          // Redirect to verification pending page
          this.router.navigate(['/verify-email-pending'], {
            queryParams: {
              email: response.email,
              username: response.username
            }
          });
          return;
        }

        // Fallback: Show face capture modal for legacy flow
        this.showFaceCaptureModal(response);
      },
      error: error => this.validationErrors = error
    })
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
