import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AccountService } from '../_services/account.service';
import { ToastrService } from 'ngx-toastr';

@Component({
    selector: 'app-verify-email-pending',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './verify-email-pending.component.html',
    styleUrls: ['./verify-email-pending.component.scss']
})
export class VerifyEmailPendingComponent implements OnInit {
    private accountService = inject(AccountService);
    private router = inject(Router);
    private route = inject(ActivatedRoute);
    private toastr = inject(ToastrService);

    email: string = '';
    username: string = '';
    verificationCode: string = '';
    isLoading: boolean = false;
    isResending: boolean = false;
    codeDigits: string[] = ['', '', '', '', '', ''];

    ngOnInit() {
        // Get email and username from query params or state
        this.route.queryParams.subscribe(params => {
            this.email = params['email'] || '';
            this.username = params['username'] || '';
        });

        // If no email provided, redirect to login
        if (!this.email) {
            this.router.navigate(['/login']);
        }
    }

    onDigitInput(event: any, index: number) {
        const value = event.target.value;

        // Only allow numbers
        if (!/^\d*$/.test(value)) {
            event.target.value = '';
            return;
        }

        // Move to next input
        if (value && index < 5) {
            const nextInput = document.getElementById(`code-${index + 1}`);
            if (nextInput) (nextInput as HTMLInputElement).focus();
        }

        // Update the code digits array
        this.codeDigits[index] = value;
        this.verificationCode = this.codeDigits.join('');

        // Auto-submit when all 6 digits are entered
        if (this.verificationCode.length === 6) {
            this.verifyCode();
        }
    }

    onKeyDown(event: KeyboardEvent, index: number) {
        // Handle backspace to move to previous input
        if (event.key === 'Backspace' && !this.codeDigits[index] && index > 0) {
            const prevInput = document.getElementById(`code-${index - 1}`);
            if (prevInput) (prevInput as HTMLInputElement).focus();
        }
    }

    onPaste(event: ClipboardEvent) {
        event.preventDefault();
        const pastedData = event.clipboardData?.getData('text') || '';
        const digits = pastedData.replace(/\D/g, '').slice(0, 6);

        for (let i = 0; i < digits.length; i++) {
            this.codeDigits[i] = digits[i] || '';
            const input = document.getElementById(`code-${i}`) as HTMLInputElement;
            if (input) input.value = this.codeDigits[i];
        }

        this.verificationCode = this.codeDigits.join('');

        if (this.verificationCode.length === 6) {
            this.verifyCode();
        }
    }

    verifyCode() {
        if (this.verificationCode.length !== 6) {
            this.toastr.error('Please enter the 6-digit verification code');
            return;
        }

        this.isLoading = true;
        this.accountService.verifyEmailCode(this.email, this.verificationCode).subscribe({
            next: (response) => {
                this.isLoading = false;
                this.toastr.success('Email verified successfully!');
                // Redirect to login after successful verification
                setTimeout(() => {
                    this.router.navigate(['/login']);
                }, 1500);
            },
            error: (error) => {
                this.isLoading = false;
                const message = error.error?.message || 'Invalid verification code. Please try again.';
                this.toastr.error(message);
                // Clear the code inputs
                this.codeDigits = ['', '', '', '', '', ''];
                this.verificationCode = '';
                for (let i = 0; i < 6; i++) {
                    const input = document.getElementById(`code-${i}`) as HTMLInputElement;
                    if (input) input.value = '';
                }
                const firstInput = document.getElementById('code-0');
                if (firstInput) (firstInput as HTMLInputElement).focus();
            }
        });
    }

    resendCode() {
        this.isResending = true;
        this.accountService.resendVerificationEmail(this.email).subscribe({
            next: (response) => {
                this.isResending = false;
                if (response.alreadyVerified) {
                    this.toastr.info('Your email is already verified!');
                    this.router.navigate(['/login']);
                } else {
                    this.toastr.success('A new verification code has been sent to your email!');
                }
            },
            error: (error) => {
                this.isResending = false;
                const message = error.error?.message || 'Failed to resend verification email.';
                this.toastr.error(message);
            }
        });
    }

    backToLogin() {
        this.router.navigate(['/login']);
    }
}
