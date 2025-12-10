import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AccountService } from '../_services/account.service';
import { ToastrService } from 'ngx-toastr';
import { RegisterComponent } from '../register/register.component';
import { take } from 'rxjs/operators';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RegisterComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent implements OnInit {
  model: any = {};
  registerMode = false;

  private accountService: AccountService = inject(AccountService);
  private router: Router = inject(Router);
  private toastr: ToastrService = inject(ToastrService);

  ngOnInit(): void {
    // If user is already logged in, redirect based on role
    this.accountService.currentUser$.pipe(take(1)).subscribe(user => {
      if (user) {
        if (user.roles?.includes('Admin') || user.roles?.includes('Moderator')) {
          this.router.navigateByUrl('/admin');
        } else {
          this.router.navigateByUrl('/members');
        }
      }
    });
  }

  login() {
    this.accountService.login(this.model).subscribe({
      next: (user) => {
        // Redirect based on user role
        if (user?.roles?.includes('Admin') || user?.roles?.includes('Moderator')) {
          this.router.navigateByUrl('/admin');
        } else {
          this.router.navigateByUrl('/members');
        }
        this.model = {};
      },
      error: error => {
        const errorMessage = error.error || 'Login failed. Please check your credentials.';
        this.toastr.error(errorMessage);
      }
    });
  }

  toggleRegisterMode() {
    this.registerMode = !this.registerMode;
  }

  cancelRegisterMode(event: boolean) {
    this.registerMode = event;
  }
}

