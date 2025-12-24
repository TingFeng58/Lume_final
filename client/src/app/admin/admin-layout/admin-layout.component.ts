import { Component, OnInit, OnDestroy, inject, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, NavigationEnd } from '@angular/router';
import { AccountService } from '../../_services/account.service';
import { AdminService } from '../../_services/admin.service';
import { User } from '../../_models/user';
import { filter } from 'rxjs/operators';
import { RouterOutlet } from '@angular/router';
import { HasRoleDirective } from '../../_directives/has-role.directive';
import { interval, Subscription } from 'rxjs';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, HasRoleDirective],
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.scss'
})
export class AdminLayoutComponent implements OnInit, OnDestroy {
  currentUser: User | null = null;
  currentRoute = '';
  showDropdown = false;

  // Notification counts for badges
  pendingPhotosCount = 0;
  pendingReportsCount = 0;
  pendingVerificationsCount = 0;
  private refreshSubscription?: Subscription;

  private accountService: AccountService = inject(AccountService);
  private adminService: AdminService = inject(AdminService);
  private router: Router = inject(Router);

  constructor() {
    this.accountService.currentUser$.subscribe(user => {
      this.currentUser = user;
    });

    // Track current route for active navigation highlighting
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      this.currentRoute = event.url;
    });
  }

  ngOnInit(): void {
    this.currentRoute = this.router.url;
    this.loadNotificationCounts();

    // Refresh notification counts every 30 seconds
    this.refreshSubscription = interval(30000).subscribe(() => {
      this.loadNotificationCounts();
    });

    // Subscribe to immediate refresh requests from child components
    this.adminService.refreshCounts$.subscribe(() => {
      this.loadNotificationCounts();
    });
  }

  ngOnDestroy(): void {
    if (this.refreshSubscription) {
      this.refreshSubscription.unsubscribe();
    }
  }

  loadNotificationCounts(): void {
    // Get dashboard stats which includes pending photos and reports
    this.adminService.getDashboardStats().subscribe({
      next: (stats) => {
        this.pendingPhotosCount = stats?.pendingPhotos || 0;
        this.pendingReportsCount = stats?.pendingReports || 0;
        this.pendingVerificationsCount = stats?.pendingVerifications || 0;
      },
      error: (err) => {
        console.warn('Failed to load notification counts:', err);
      }
    });
  }

  isActiveRoute(route: string): boolean {
    return this.currentRoute === route || this.currentRoute.startsWith(route + '/');
  }

  toggleDropdown(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.showDropdown = !this.showDropdown;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    const target = event.target as HTMLElement;
    if (!target.closest('.dropdown')) {
      this.showDropdown = false;
    }
  }

  logout() {
    this.showDropdown = false;
    this.accountService.logout();
    this.router.navigateByUrl('/login');
  }
}
