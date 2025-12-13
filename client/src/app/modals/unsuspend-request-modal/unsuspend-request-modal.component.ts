import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { AdminService } from '../../_services/admin.service';
import { ToastrService } from 'ngx-toastr';

@Component({
  selector: 'app-unsuspend-request-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './unsuspend-request-modal.component.html',
  styleUrl: './unsuspend-request-modal.component.scss'
})
export class UnsuspendRequestModalComponent {
  requestId!: number;
  username!: string;
  knownAs!: string;
  reason!: string;
  requestedAt!: Date;
  suspendedUntil?: Date;
  suspensionReason?: string;
  reviewNotes: string = '';
  loading = false;

  private adminService = inject(AdminService);
  private toastr = inject(ToastrService);
  public bsModalRef = inject(BsModalRef);

  ngOnInit() {
    this.loadRequestDetails();
  }

  loadRequestDetails() {
    this.loading = true;
    this.adminService.getUnsuspendRequest(this.requestId).subscribe({
      next: (request: any) => {
        this.username = request.username;
        this.knownAs = request.knownAs;
        this.reason = request.reason;
        this.requestedAt = new Date(request.requestedAt);
        this.suspendedUntil = request.suspendedUntil ? new Date(request.suspendedUntil) : undefined;
        this.suspensionReason = request.suspensionReason;
        this.loading = false;
      },
      error: () => {
        this.toastr.error('Failed to load request details');
        this.loading = false;
      }
    });
  }

  approveRequest() {
    if (!confirm(`Are you sure you want to approve the unsuspend request for ${this.username}? This will reactivate their account.`)) {
      return;
    }

    this.loading = true;
    this.adminService.approveUnsuspendRequest(this.requestId, this.reviewNotes).subscribe({
      next: () => {
        this.toastr.success('Unsuspend request approved. User account has been reactivated.');
        this.bsModalRef.hide();
      },
      error: (error) => {
        const errorMessage = error.error?.message || 'Failed to approve request';
        this.toastr.error(errorMessage);
        this.loading = false;
      }
    });
  }

  rejectRequest() {
    if (!confirm(`Are you sure you want to reject the unsuspend request for ${this.username}?`)) {
      return;
    }

    this.loading = true;
    this.adminService.rejectUnsuspendRequest(this.requestId, this.reviewNotes).subscribe({
      next: () => {
        this.toastr.success('Unsuspend request rejected.');
        this.bsModalRef.hide();
      },
      error: (error) => {
        const errorMessage = error.error?.message || 'Failed to reject request';
        this.toastr.error(errorMessage);
        this.loading = false;
      }
    });
  }

  close() {
    this.bsModalRef.hide();
  }
}

