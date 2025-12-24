import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../_services/admin.service';
import { ToastrService } from 'ngx-toastr';
import { VerificationRequest } from '../../_models/verification';

@Component({
    selector: 'app-verification-requests',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './verification-requests.component.html',
    styleUrl: './verification-requests.component.scss'
})
export class VerificationRequestsComponent implements OnInit {
    private adminService = inject(AdminService);
    private toastr = inject(ToastrService);

    requests: VerificationRequest[] = [];
    filteredRequests: VerificationRequest[] = [];
    isLoading = false;

    // Filter states
    statusFilter = 'Pending';
    searchQuery = '';

    // Modal states
    showRejectModal = false;
    showReviewModal = false;
    selectedRequest: VerificationRequest | null = null;
    rejectionReason = '';

    ngOnInit(): void {
        this.loadRequests();
    }

    loadRequests(): void {
        this.isLoading = true;
        this.adminService.getVerificationRequests(this.statusFilter).subscribe({
            next: (requests) => {
                this.requests = requests;
                this.applyFilters();
                this.isLoading = false;
            },
            error: (err) => {
                console.error('Failed to load verification requests:', err);
                this.toastr.error('Failed to load verification requests');
                this.isLoading = false;
            }
        });
    }

    applyFilters(): void {
        let filtered = [...this.requests];

        // Apply search filter
        if (this.searchQuery.trim()) {
            const query = this.searchQuery.toLowerCase().trim();
            filtered = filtered.filter(r =>
                r.username.toLowerCase().includes(query) ||
                r.knownAs?.toLowerCase().includes(query)
            );
        }

        this.filteredRequests = filtered;
    }

    onStatusFilterChange(): void {
        this.loadRequests();
    }

    onSearchChange(): void {
        this.applyFilters();
    }

    approveRequest(request: VerificationRequest): void {
        if (!confirm(`Are you sure you want to approve verification for ${request.knownAs || request.username}?`)) {
            return;
        }

        this.adminService.approveVerificationRequest(request.id).subscribe({
            next: () => {
                this.toastr.success(`Verification approved for ${request.knownAs || request.username}`);
                this.adminService.triggerCountRefresh();
                this.loadRequests();
            },
            error: (err) => {
                console.error('Failed to approve verification:', err);
                this.toastr.error('Failed to approve verification request');
            }
        });
    }

    openRejectModal(request: VerificationRequest): void {
        this.selectedRequest = request;
        this.rejectionReason = '';
        this.showRejectModal = true;
    }

    closeRejectModal(): void {
        this.showRejectModal = false;
        this.rejectionReason = '';
    }

    openReviewModal(request: VerificationRequest): void {
        this.selectedRequest = request;
        this.showReviewModal = true;
    }

    closeReviewModal(): void {
        this.showReviewModal = false;
    }

    confirmReject(): void {
        if (!this.selectedRequest) return;

        if (!this.rejectionReason.trim()) {
            this.toastr.warning('Please provide a rejection reason');
            return;
        }

        this.adminService.rejectVerificationRequest(this.selectedRequest.id, this.rejectionReason).subscribe({
            next: () => {
                this.toastr.success(`Verification rejected for ${this.selectedRequest?.knownAs || this.selectedRequest?.username}`);
                this.closeRejectModal();
                this.adminService.triggerCountRefresh();
                this.loadRequests();
            },
            error: (err) => {
                console.error('Failed to reject verification:', err);
                this.toastr.error('Failed to reject verification request');
            }
        });
    }

    getStatusBadgeClass(status: string): string {
        switch (status.toLowerCase()) {
            case 'pending': return 'badge-pending';
            case 'approved': return 'badge-approved';
            case 'rejected': return 'badge-rejected';
            default: return 'badge-secondary';
        }
    }

    formatDate(date: Date | string): string {
        if (!date) return 'N/A';
        const dateStr = date.toString();
        // Assume backend sends UTC. If no timezone indicator, append Z to force UTC interpretation.
        const normalizedDate = (typeof date === 'string' && !dateStr.endsWith('Z') && !dateStr.match(/[+-]\d{2}:\d{2}$/))
            ? dateStr + 'Z'
            : dateStr;

        return new Date(normalizedDate).toLocaleString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }
}
