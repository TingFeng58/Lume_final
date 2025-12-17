import { Component, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterOutlet, Router } from '@angular/router';
import { AccountService } from './_services/account.service';
import { NgxSpinnerModule } from 'ngx-spinner';

@Component({
    selector: 'app-root',
    standalone: true,
    templateUrl: './app.component.html',
    styleUrl: './app.component.scss',
    imports: [CommonModule, RouterOutlet, NgxSpinnerModule]
})
export class AppComponent implements OnInit{
  title = 'Dating App';

  private accountService: AccountService = inject(AccountService);
  private platformId: Object = inject(PLATFORM_ID);
  private router: Router = inject(Router);

  ngOnInit(): void {
    // Set current user synchronously before routing to prevent flickering
    this.setCurrentUser();
    
    // Redirect to login if not authenticated, or appropriate page based on role
    if (isPlatformBrowser(this.platformId)) {
      const userString = localStorage.getItem("user");
      
      // Use window.location.pathname instead of this.router.url
      // because router.url may not be initialized correctly during ngOnInit
      const currentPath = window.location.pathname;
      
      // List of public routes that don't require authentication
      const publicRoutes = ['/login', '/forgot-password', '/reset-password', '/verify-email', '/suspended'];
      const isPublicRoute = publicRoutes.some(route => currentPath.startsWith(route));
      
      // Only redirect if on root path AND not on a public route
      if ((currentPath === '/' || currentPath === '') && !isPublicRoute) {
        if (!userString) {
          this.router.navigateByUrl('/login');
        } else {
          const user = JSON.parse(userString);
          // Redirect admins to admin dashboard, regular users to members
          if (user.roles && user.roles.includes('Admin')) {
            this.router.navigateByUrl('/admin');
          } else {
            this.router.navigateByUrl('/members');
          }
        }
      }
    }
  }

  setCurrentUser(){
    if (isPlatformBrowser(this.platformId)){
      const userString = localStorage.getItem("user");
      if(!userString) return;
      const user = JSON.parse(userString);
      this.accountService.setCurrentUser(user);
    }
  }
}
