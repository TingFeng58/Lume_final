import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../_services/admin.service';
import { Report } from '../../_models/report';
import { ToastrService } from 'ngx-toastr';
import { TimeagoPipe } from '../../_pipes/timeago.pipe';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, TimeagoPipe],
  templateUrl: './reports.component.html',
  styleUrl: './reports.component.scss'
})
export class ReportsComponent implements OnInit {
  reports: Report[] = [];
  filteredReports: Report[] = [];
  loading = false;
  statusFilter = '';
  selectedReport: Report | null = null;
  today = new Date();

  private adminService = inject(AdminService);
  private toastr = inject(ToastrService);

  ngOnInit(): void {
    this.loadReports();
  }

  loadReports() {
    this.loading = true;
    this.adminService.getReports(this.statusFilter || undefined).subscribe({
      next: (reports) => {
        this.reports = reports.map(r => ({
          ...r,
          created: new Date(r.created),
          resolvedAt: r.resolvedAt ? new Date(r.resolvedAt) : undefined
        }));
        this.filteredReports = this.reports;
        this.loading = false;
      },
      error: (error) => {
        this.toastr.error('Failed to load reports');
        console.error('Load reports error:', error);
        this.loading = false;
      }
    });
  }

  applyFilter() {
    if (this.statusFilter) {
      this.filteredReports = this.reports.filter(r => r.status === this.statusFilter);
    } else {
      this.filteredReports = this.reports;
    }
  }

  viewReportDetails(report: Report) {
    this.selectedReport = report;
  }

  closeReportDetails() {
    this.selectedReport = null;
  }

  resolveReport(id: number) {
    if (!confirm('Are you sure you want to mark this report as resolved?')) return;

    this.adminService.resolveReport(id).subscribe({
      next: () => {
        this.toastr.success('Report resolved successfully');
        this.loadReports();
        this.closeReportDetails();
      },
      error: () => {
        this.toastr.error('Failed to resolve report');
      }
    });
  }

  suspendUserFromReport(id: number) {
    if (!confirm('Are you sure you want to suspend the reported user?')) return;

    this.adminService.suspendUserFromReport(id).subscribe({
      next: () => {
        this.toastr.success('User suspended and report resolved');
        this.loadReports();
        this.closeReportDetails();
      },
      error: () => {
        this.toastr.error('Failed to suspend user');
      }
    });
  }

  banUserFromReport(id: number) {
    if (!confirm('Are you sure you want to ban the reported user? This action cannot be undone.')) return;

    this.adminService.banUserFromReport(id).subscribe({
      next: () => {
        this.toastr.success('User banned and report resolved');
        this.loadReports();
        this.closeReportDetails();
      },
      error: () => {
        this.toastr.error('Failed to ban user');
      }
    });
  }

  printReports() {
    window.print();
  }

  exportReports() {
    // Simple CSV export
    const headers = ['Report ID', 'Reporter', 'Reported User', 'Reason', 'Description', 'Status', 'Date'];
    const rows = this.filteredReports.map(r => [
      `#RPT${r.id.toString().padStart(3, '0')}`,
      r.reporterUsername,
      r.reportedUserUsername,
      r.reason,
      r.description,
      r.status,
      r.created.toLocaleDateString()
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reports_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
    this.toastr.success('Reports exported successfully');
  }

  getStatusBadgeClass(status: string): string {
    return status === 'Pending' ? 'bg-warning' : 'bg-success';
  }

  getPendingCount(): number {
    return this.reports.filter(r => r.status === 'Pending').length;
  }

  getResolvedCount(): number {
    return this.reports.filter(r => r.status === 'Resolved').length;
  }

  viewScreenshot(url: string) {
    window.open(url, '_blank');
  }
}
