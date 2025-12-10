import { Component } from '@angular/core';
import { UserManagementComponent } from '../user-management/user-management.component';

@Component({
  selector: 'app-user-management-page',
  standalone: true,
  imports: [UserManagementComponent],
  template: '<app-user-management></app-user-management>'
})
export class UserManagementPageComponent {}

