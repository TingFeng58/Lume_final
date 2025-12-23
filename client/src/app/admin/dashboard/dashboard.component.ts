import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminService } from '../../_services/admin.service';
import { DashboardStats } from '../../_models/dashboardStats';
import { UserActivity } from '../../_models/userActivity';
import { ToastrService } from 'ngx-toastr';
import { TimeagoPipe } from '../../_pipes/timeago.pipe';
import { BsModalService, ModalModule } from 'ngx-bootstrap/modal';
import { UnsuspendRequestModalComponent } from '../../modals/unsuspend-request-modal/unsuspend-request-modal.component';
import { interval, Subscription, forkJoin } from 'rxjs';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, TimeagoPipe, RouterLink, ModalModule],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements OnInit, OnDestroy {
  stats: DashboardStats | null = null;
  activities: UserActivity[] = [];
  loading = false;
  private activityRefreshSubscription?: Subscription;

  private adminService = inject(AdminService);
  private toastr = inject(ToastrService);
  private modalService = inject(BsModalService);

  ngOnInit(): void {
    this.loadDashboardData();
    // Refresh activities every 30 seconds for real-time updates
    this.activityRefreshSubscription = interval(30000).subscribe(() => {
      this.loadActivities();
    });
  }

  ngOnDestroy(): void {
    if (this.activityRefreshSubscription) {
      this.activityRefreshSubscription.unsubscribe();
    }
  }

  loadDashboardData() {
    this.loading = true;

    // Load stats
    this.adminService.getDashboardStats().subscribe({
      next: (stats) => {
        this.stats = stats;
      },
      error: (error) => {
        this.toastr.error('Failed to load dashboard statistics');
        console.error('Dashboard stats error:', error);
      }
    });

    // Load activities
    this.loadActivities();
  }

  loadActivities() {
    this.adminService.getRecentActivity().subscribe({
      next: (activities) => {
        // Sort by Created date descending to ensure most recent is at top
        this.activities = activities.sort((a, b) => {
          const dateA = new Date(a.created).getTime();
          const dateB = new Date(b.created).getTime();
          return dateB - dateA; // Descending order
        });
        this.loading = false;
      },
      error: (error) => {
        if (!this.loading) {
          this.toastr.error('Failed to load recent activity');
          console.error('Activity error:', error);
        }
        this.loading = false;
      }
    });
  }

  getActivityIconClass(icon: string): string {
    return icon || 'fas fa-circle';
  }

  getActivityColor(activityType: string): string {
    switch (activityType) {
      case 'PhotoUpload':
        return 'bg-warning';
      case 'UserRegistered':
        return 'bg-success';
      case 'ReportCreated':
        return 'bg-danger';
      case 'MatchCreated':
        return 'bg-info';
      case 'UnsuspendRequest':
        return 'bg-warning';
      default:
        return 'bg-primary';
    }
  }

  onActivityClick(activity: UserActivity) {
    if (activity.activityType === 'UnsuspendRequest' && activity.referenceId) {
      const config = {
        class: 'modal-dialog-centered modal-lg',
        initialState: {
          requestId: activity.referenceId
        }
      };
      const modalRef = this.modalService.show(UnsuspendRequestModalComponent, config);
      modalRef.onHide?.subscribe(() => {
        // Reload activities after modal closes
        this.loadDashboardData();
      });
    }
  }

  exportAllData() {
    this.loading = true;
    this.toastr.info('Starting data export...');

    forkJoin({
      users: this.adminService.getUsers(),
      reports: this.adminService.getReports()
    }).subscribe({
      next: (result) => {
        this.downloadCsv(result.users, 'users_export');
        this.downloadCsv(result.reports, 'reports_export');
        this.toastr.success('Data exported successfully');
        this.loading = false;
      },
      error: (error) => {
        console.error('Export error:', error);
        this.toastr.error('Failed to export data');
        this.loading = false;
      }
    });
  }

  private downloadCsv(data: any[], filename: string) {
    if (!data || data.length === 0) return;

    const separator = ',';
    // Handle flattening of objects if necessary, but simple key extraction is a good start
    // If data[0] is complex, this might just print [object Object], but custom DTOs usually have flat props
    const keys = Object.keys(data[0]);
    const csvContent =
      keys.join(separator) +
      '\n' +
      data.map((row) => {
        return keys.map((k) => {
          let cell = row[k] === null || row[k] === undefined ? '' : row[k];
          // Simple escaping
          cell = cell instanceof Date ? cell.toLocaleString() : cell.toString().replace(/"/g, '""');
          if (cell.search(/("|,|\n)/g) >= 0) {
            cell = `"${cell}"`;
          }
          return cell;
        }).join(separator);
      }).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `${filename}_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  }

  isClickable(activity: UserActivity): boolean {
    return activity.activityType === 'UnsuspendRequest' && !!activity.referenceId;
  }
}
