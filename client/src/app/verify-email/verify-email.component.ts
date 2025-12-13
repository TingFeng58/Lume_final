import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AccountService } from '../_services/account.service';
import { ToastrService } from 'ngx-toastr';

@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './verify-email.component.html',
  styleUrl: './verify-email.component.scss'
})
export class VerifyEmailComponent implements OnInit {
  token = '';
  email = '';
  isVerifying = true;
  isVerified = false;
  errorMessage = '';

  private route: ActivatedRoute = inject(ActivatedRoute);
  private router: Router = inject(Router);
  private accountService: AccountService = inject(AccountService);
  private toastr: ToastrService = inject(ToastrService);

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      this.token = params['token'] || '';
      this.email = params['email'] || '';
      
      if (!this.token || !this.email) {
        this.isVerifying = false;
        this.errorMessage = 'Invalid verification link. Please request a new verification email.';
        return;
      }

      this.verifyEmail();
    });
  }

  verifyEmail() {
    this.accountService.verifyEmail(this.token, this.email).subscribe({
      next: () => {
        this.isVerifying = false;
        this.isVerified = true;
        this.toastr.success('Email verified successfully!');
      },
      error: (error) => {
        this.isVerifying = false;
        this.isVerified = false;
        this.errorMessage = error.error?.message || 'Failed to verify email. The link may have expired.';
        this.toastr.error(this.errorMessage);
      }
    });
  }
}

