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
import { interval, Subscription } from 'rxjs';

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
    switch(activityType) {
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

  isClickable(activity: UserActivity): boolean {
    return activity.activityType === 'UnsuspendRequest' && !!activity.referenceId;
  }
}
