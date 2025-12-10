import { Component } from '@angular/core';
import { PhotoManagementComponent } from '../photo-management/photo-management.component';

@Component({
  selector: 'app-photo-management-page',
  standalone: true,
  imports: [PhotoManagementComponent],
  template: '<app-photo-management></app-photo-management>'
})
export class PhotoManagementPageComponent {}

