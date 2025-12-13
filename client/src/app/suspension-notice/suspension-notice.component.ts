import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AccountService } from '../_services/account.service';
import { HttpClient } from '@angular/common/http';
import { ToastrService } from 'ngx-toastr';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-suspension-notice',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './suspension-notice.component.html',
  styleUrl: './suspension-notice.component.scss'
})
export class SuspensionNoticeComponent implements OnInit {
  suspendedUntil: string | null = null;
  suspensionReason: string | null = null;
  requestReason: string = '';
  hasPendingRequest: boolean = false;
  loading: boolean = false;

  private router: Router = inject(Router);
  private route: ActivatedRoute = inject(ActivatedRoute);
  private accountService: AccountService = inject(AccountService);
  private http: HttpClient = inject(HttpClient);
  private toastr: ToastrService = inject(ToastrService);
  private baseUrl = environment.apiUrl;

  ngOnInit(): void {
    // Get suspension info from route state
    const navigation = this.router.getCurrentNavigation();
    if (navigation?.extras?.state) {
      this.suspendedUntil = navigation.extras.state['suspendedUntil'];
      this.suspensionReason = navigation.extras.state['suspensionReason'];
    }

    // Check if user has pending request
    this.checkPendingRequest();
  }

  checkPendingRequest(): void {
    // This would require an endpoint to check pending requests
    // For now, we'll assume no pending request
    this.hasPendingRequest = false;
  }

  submitUnsuspendRequest(): void {
    if (!this.requestReason.trim()) {
      this.toastr.warning('Please provide a reason for your unsuspend request.');
      return;
    }

    this.loading = true;
    this.http.post<any>(this.baseUrl + 'account/request-unsuspend', { reason: this.requestReason }, {
      observe: 'response'
    }).subscribe({
        next: (response: any) => {
          this.loading = false;
          const body = response.body || response;
          this.toastr.success(body?.message || 'Unsuspend request submitted successfully.');
          this.hasPendingRequest = true;
          this.requestReason = '';
        },
        error: (error: any) => {
          this.loading = false;
          let errorMessage = 'Failed to submit unsuspend request.';
          
          // Handle different error response formats - simplified to avoid JSON parsing errors
          if (error.error) {
            // If error.error is an object with a message property
            if (typeof error.error === 'object' && error.error !== null && error.error.message) {
              errorMessage = error.error.message;
            }
            // If error.error is a string, use it directly (don't try to parse)
            else if (typeof error.error === 'string') {
              errorMessage = error.error;
            }
            // If error.error is an object but no message, try to stringify or use default
            else if (typeof error.error === 'object' && error.error !== null) {
              errorMessage = JSON.stringify(error.error);
            }
          } 
          // Fallback to error.message if error.error is not available
          else if (error.message) {
            errorMessage = error.message;
          }
          
          this.toastr.error(errorMessage);
          console.error('Unsuspend request error:', error);
        }
      });
  }

  logout(): void {
    this.accountService.logout();
    this.router.navigateByUrl('/login');
  }

  formatDate(dateString: string | null): string {
    if (!dateString) return 'Unknown';
    try {
      const date = new Date(dateString);
      return date.toLocaleString();
    } catch {
      return dateString;
    }
  }
}

