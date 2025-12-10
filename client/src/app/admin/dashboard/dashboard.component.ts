import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminService } from '../../_services/admin.service';
import { DashboardStats } from '../../_models/dashboardStats';
import { UserActivity } from '../../_models/userActivity';
import { ToastrService } from 'ngx-toastr';
import { TimeagoPipe } from '../../_pipes/timeago.pipe';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, TimeagoPipe, RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements OnInit {
  stats: DashboardStats | null = null;
  activities: UserActivity[] = [];
  loading = false;

  private adminService = inject(AdminService);
  private toastr = inject(ToastrService);

  ngOnInit(): void {
    this.loadDashboardData();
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
    this.adminService.getRecentActivity().subscribe({
      next: (activities) => {
        this.activities = activities;
        this.loading = false;
      },
      error: (error) => {
        this.toastr.error('Failed to load recent activity');
        console.error('Activity error:', error);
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
      default:
        return 'bg-primary';
    }
  }
}
