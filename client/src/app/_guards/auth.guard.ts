import { CanActivateFn, Router } from '@angular/router';
import { AccountService } from '../_services/account.service';
import { ToastrService } from 'ngx-toastr';
import { inject } from '@angular/core';
import { map, of } from 'rxjs';
import { PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export const authGuard: CanActivateFn = (route, state) => {
  const accountService: AccountService = inject(AccountService);
  const router: Router = inject(Router);
  const toastr: ToastrService = inject(ToastrService);
  const platformId: Object = inject(PLATFORM_ID);

  // Check localStorage synchronously first to prevent flickering
  if (isPlatformBrowser(platformId)) {
    const userString = localStorage.getItem("user");
    if (!userString) {
      router.navigateByUrl('/login');
      return of(false);
    }
    // Set user immediately if found in localStorage to prevent flickering
    const user = JSON.parse(userString);
    accountService.setCurrentUser(user);
    
    // Redirect admins away from user routes to admin dashboard
    if (user.roles && (user.roles.includes('Admin') || user.roles.includes('Moderator'))) {
      // If trying to access user routes (not admin routes and not login), redirect to admin
      if (state.url !== '/admin' && !state.url.startsWith('/admin') && 
          state.url !== '/login' && state.url !== '/') {
        router.navigateByUrl('/admin');
        return of(false);
      }
    }
  }

  return accountService.currentUser$.pipe(
    map(user => {
      if(user) {
        // Redirect admins away from user routes
        if (user.roles && (user.roles.includes('Admin') || user.roles.includes('Moderator'))) {
          // Allow access to admin routes and login, block user routes
          if (state.url !== '/admin' && !state.url.startsWith('/admin') && 
              state.url !== '/login' && state.url !== '/') {
            router.navigateByUrl('/admin');
            return false;
          }
        }
        return true;
      }
      else {
        router.navigateByUrl('/login');
        return false;
      }
    })
  )
};
