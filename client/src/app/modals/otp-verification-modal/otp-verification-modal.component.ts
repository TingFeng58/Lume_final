import { Component, inject, Input, Output, EventEmitter, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ToastrService } from 'ngx-toastr';
import { AccountService } from '../../_services/account.service';

@Component({
  selector: 'app-otp-verification-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="modal-overlay" (click)="onOverlayClick($event)">
      <div class="modal-content">
        <div class="modal-header">
          <div class="header-icon">
            <i class="fas fa-envelope-open-text"></i>
          </div>
          <h2>Verify Your Email</h2>
          <p class="subtitle">We've sent a 6-digit code to</p>
          <p class="email">{{email}}</p>
        </div>
        
        <div class="modal-body">
          <div class="otp-input-container">
            <input 
              type="text" 
              maxlength="1"
              pattern="[0-9]"
              inputmode="numeric"
              class="otp-input"
              [value]="digit0"
              (input)="onOtpInput($event, 0)"
              (keydown)="onOtpKeyDown($event, 0)"
              (paste)="onPaste($event)"
              #input0
            >
            <input 
              type="text" 
              maxlength="1"
              pattern="[0-9]"
              inputmode="numeric"
              class="otp-input"
              [value]="digit1"
              (input)="onOtpInput($event, 1)"
              (keydown)="onOtpKeyDown($event, 1)"
              (paste)="onPaste($event)"
              #input1
            >
            <input 
              type="text" 
              maxlength="1"
              pattern="[0-9]"
              inputmode="numeric"
              class="otp-input"
              [value]="digit2"
              (input)="onOtpInput($event, 2)"
              (keydown)="onOtpKeyDown($event, 2)"
              (paste)="onPaste($event)"
              #input2
            >
            <input 
              type="text" 
              maxlength="1"
              pattern="[0-9]"
              inputmode="numeric"
              class="otp-input"
              [value]="digit3"
              (input)="onOtpInput($event, 3)"
              (keydown)="onOtpKeyDown($event, 3)"
              (paste)="onPaste($event)"
              #input3
            >
            <input 
              type="text" 
              maxlength="1"
              pattern="[0-9]"
              inputmode="numeric"
              class="otp-input"
              [value]="digit4"
              (input)="onOtpInput($event, 4)"
              (keydown)="onOtpKeyDown($event, 4)"
              (paste)="onPaste($event)"
              #input4
            >
            <input 
              type="text" 
              maxlength="1"
              pattern="[0-9]"
              inputmode="numeric"
              class="otp-input"
              [value]="digit5"
              (input)="onOtpInput($event, 5)"
              (keydown)="onOtpKeyDown($event, 5)"
              (paste)="onPaste($event)"
              #input5
            >
          </div>
          
          @if (errorMessage) {
          <div class="error-message">
            <i class="fas fa-exclamation-circle"></i>
            {{errorMessage}}
          </div>
          }
          
          <button 
            class="btn-verify" 
            [disabled]="isVerifying || getOtpValue().length < 6"
            (click)="verifyOtp()">
            @if (!isVerifying) {
              <span>Verify Email</span>
            } @else {
              <span><i class="fas fa-spinner fa-spin"></i> Verifying...</span>
            }
          </button>
          
          <div class="resend-container">
            <p>Didn't receive the code?</p>
            <button 
              class="btn-resend" 
              [disabled]="isResending || resendCooldown > 0"
              (click)="resendOtp()">
              @if (isResending) {
                <span><i class="fas fa-spinner fa-spin"></i> Sending...</span>
              } @else if (resendCooldown > 0) {
                <span>Resend in {{resendCooldown}}s</span>
              } @else {
                <span>Resend Code</span>
              }
            </button>
          </div>
        </div>
        
        <button class="btn-close-modal" (click)="close.emit()">
          <i class="fas fa-times"></i>
        </button>
      </div>
    </div>
  `,
  styles: [`
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.6);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 10000;
      backdrop-filter: blur(5px);
    }
    
    .modal-content {
      background: white;
      border-radius: 20px;
      padding: 2.5rem;
      max-width: 420px;
      width: 90%;
      position: relative;
      animation: slideUp 0.3s ease-out;
      box-shadow: 0 25px 50px rgba(0, 0, 0, 0.25);
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    
    @keyframes slideUp {
      from {
        opacity: 0;
        transform: translateY(30px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    
    .modal-header {
      text-align: center;
      margin-bottom: 2rem;
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    
    .header-icon {
      width: 70px;
      height: 70px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 1.5rem;
      flex-shrink: 0;
      
      i {
        font-size: 1.8rem;
        color: white;
      }
    }
    
    h2 {
      margin: 0 0 0.5rem;
      font-size: 1.5rem;
      font-weight: 700;
      color: #333;
    }
    
    .subtitle {
      margin: 0;
      color: #666;
      font-size: 0.95rem;
    }
    
    .email {
      margin: 0.25rem 0 0;
      font-weight: 600;
      color: #764ba2;
      font-size: 0.95rem;
    }
    
    .modal-body {
      display: flex;
      flex-direction: column;
      align-items: center;
      width: 100%;
      max-width: 360px;
    }
    
    .otp-input-container {
      display: flex;
      gap: 0.5rem;
      margin-bottom: 1.5rem;
      justify-content: center;
      width: 100%;
    }
    
    .otp-input {
      width: 45px;
      height: 54px;
      border: 2px solid #e0e0e0;
      border-radius: 12px;
      text-align: center;
      font-size: 1.5rem;
      font-weight: 700;
      color: #333;
      transition: all 0.2s;
      
      &:focus {
        outline: none;
        border-color: #764ba2;
        box-shadow: 0 0 0 3px rgba(118, 75, 162, 0.1);
      }
      
      &:hover {
        border-color: #b8b8b8;
      }
    }
    
    .error-message {
      color: #dc3545;
      font-size: 0.875rem;
      margin-bottom: 1rem;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      padding: 0.75rem 1rem;
      background: #fff5f5;
      border-radius: 8px;
      width: 100%;
      
      i {
        font-size: 1rem;
      }
    }
    
    .btn-verify {
      width: 100%;
      padding: 1rem;
      border: none;
      border-radius: 12px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      font-size: 1rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
      
      &:hover:not(:disabled) {
        transform: translateY(-2px);
        box-shadow: 0 5px 20px rgba(118, 75, 162, 0.4);
      }
      
      &:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
    }
    
    .resend-container {
      margin-top: 1.5rem;
      text-align: center;
      
      p {
        margin: 0 0 0.5rem;
        color: #666;
        font-size: 0.9rem;
      }
    }
    
    .btn-resend {
      background: none;
      border: none;
      color: #764ba2;
      font-weight: 600;
      cursor: pointer;
      font-size: 0.95rem;
      padding: 0.5rem 1rem;
      border-radius: 8px;
      transition: all 0.2s;
      
      &:hover:not(:disabled) {
        background: rgba(118, 75, 162, 0.1);
      }
      
      &:disabled {
        color: #999;
        cursor: not-allowed;
      }
    }
    
    .btn-close-modal {
      position: absolute;
      top: 1rem;
      right: 1rem;
      background: #f0f0f0;
      border: none;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s;
      
      i {
        color: #666;
        font-size: 1rem;
      }
      
      &:hover {
        background: #e0e0e0;
      }
    }
  `]
})
export class OtpVerificationModalComponent implements OnInit, OnDestroy {
  @Input() email: string = '';
  @Output() close = new EventEmitter<void>();
  @Output() verified = new EventEmitter<void>();

  private http = inject(HttpClient);
  private toastr = inject(ToastrService);
  private accountService = inject(AccountService);
  private baseUrl = environment.apiUrl;

  // Individual digit properties instead of array
  digit0 = '';
  digit1 = '';
  digit2 = '';
  digit3 = '';
  digit4 = '';
  digit5 = '';

  isVerifying = false;
  isResending = false;
  errorMessage = '';
  resendCooldown = 0;
  private cooldownInterval: any;

  ngOnInit(): void {
    // Focus first input on modal open
    setTimeout(() => {
      const firstInput = document.querySelector('.otp-input') as HTMLInputElement;
      if (firstInput) firstInput.focus();
    }, 100);
  }

  getOtpValue(): string {
    return this.digit0 + this.digit1 + this.digit2 + this.digit3 + this.digit4 + this.digit5;
  }

  setDigit(index: number, value: string): void {
    switch (index) {
      case 0: this.digit0 = value; break;
      case 1: this.digit1 = value; break;
      case 2: this.digit2 = value; break;
      case 3: this.digit3 = value; break;
      case 4: this.digit4 = value; break;
      case 5: this.digit5 = value; break;
    }
  }

  clearAllDigits(): void {
    this.digit0 = '';
    this.digit1 = '';
    this.digit2 = '';
    this.digit3 = '';
    this.digit4 = '';
    this.digit5 = '';
  }

  onOtpInput(event: Event, index: number) {
    const input = event.target as HTMLInputElement;
    const value = input.value.replace(/[^0-9]/g, '');

    this.setDigit(index, value);
    this.errorMessage = '';

    // Auto-focus next input
    if (value && index < 5) {
      const inputs = document.querySelectorAll('.otp-input');
      const nextInput = inputs[index + 1] as HTMLInputElement;
      if (nextInput) nextInput.focus();
    }

    // Auto-verify when all digits are entered
    if (this.getOtpValue().length === 6) {
      this.verifyOtp();
    }
  }

  onOtpKeyDown(event: KeyboardEvent, index: number) {
    // Handle backspace
    const currentDigit = [this.digit0, this.digit1, this.digit2, this.digit3, this.digit4, this.digit5][index];
    if (event.key === 'Backspace' && !currentDigit && index > 0) {
      const inputs = document.querySelectorAll('.otp-input');
      const prevInput = inputs[index - 1] as HTMLInputElement;
      if (prevInput) prevInput.focus();
    }
  }

  onPaste(event: ClipboardEvent) {
    event.preventDefault();
    const pastedData = event.clipboardData?.getData('text') || '';
    const digits = pastedData.replace(/[^0-9]/g, '').slice(0, 6);

    for (let i = 0; i < 6; i++) {
      this.setDigit(i, digits[i] || '');
    }

    // Focus the appropriate input
    const inputs = document.querySelectorAll('.otp-input');
    const focusIndex = Math.min(digits.length, 5);
    const input = inputs[focusIndex] as HTMLInputElement;
    if (input) input.focus();

    // Auto-verify if 6 digits were pasted
    if (digits.length === 6) {
      setTimeout(() => this.verifyOtp(), 100);
    }
  }

  verifyOtp() {
    const code = this.getOtpValue();
    if (code.length < 6) {
      this.errorMessage = 'Please enter all 6 digits';
      return;
    }

    this.isVerifying = true;
    this.errorMessage = '';

    this.http.post<any>(`${this.baseUrl}account/verify-email-code`, {
      email: this.email,
      code: code
    }).subscribe({
      next: (response) => {
        this.isVerifying = false;
        if (response.verified || response.alreadyVerified) {
          // Auto-login if user data is sent back
          if (response.user) {
            this.accountService.setCurrentUser(response.user);
            this.toastr.success('Email verified successfully! You are now logged in.');
          } else {
            // Fallback message if for some reason user object is missing, though it shouldn't be
            this.toastr.success('Email verified successfully! Please log in.');
          }
          this.verified.emit();
        }
      },
      error: (error) => {
        this.isVerifying = false;
        this.errorMessage = error.error?.message || 'Invalid verification code. Please try again.';
        // Clear the inputs on error
        this.clearAllDigits();
        const firstInput = document.querySelector('.otp-input') as HTMLInputElement;
        if (firstInput) firstInput.focus();
      }
    });
  }

  resendOtp() {
    this.isResending = true;
    this.errorMessage = '';

    this.http.post<any>(`${this.baseUrl}account/resend-verification-email`, {
      email: this.email
    }).subscribe({
      next: (response) => {
        this.isResending = false;
        this.toastr.success(response.message || 'Verification code sent!');
        this.startCooldown();
      },
      error: (error) => {
        this.isResending = false;
        this.errorMessage = error.error?.message || 'Failed to resend code. Please try again.';
      }
    });
  }

  startCooldown() {
    this.resendCooldown = 60;
    this.cooldownInterval = setInterval(() => {
      this.resendCooldown--;
      if (this.resendCooldown <= 0) {
        clearInterval(this.cooldownInterval);
      }
    }, 1000);
  }

  onOverlayClick(event: Event) {
    // Only close if clicking the overlay itself, not content
    if (event.target === event.currentTarget) {
      // Don't allow closing during verification
      if (!this.isVerifying) {
        // Optionally close - but usually we don't want to allow closing OTP modal
      }
    }
  }

  ngOnDestroy() {
    if (this.cooldownInterval) {
      clearInterval(this.cooldownInterval);
    }
  }
}
