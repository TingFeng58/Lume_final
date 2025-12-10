import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AdminService } from '../../_services/admin.service';
import { Photo } from '../../_models/photo';
import { ToastrService } from 'ngx-toastr';
import { TimeagoPipe } from '../../_pipes/timeago.pipe';

@Component({
  selector: 'app-photo-management',
  standalone: true,
  imports: [CommonModule, TimeagoPipe],
  templateUrl: './photo-management.component.html',
  styleUrl: './photo-management.component.scss'
})
export class PhotoManagementComponent implements OnInit {
  photos: Photo[] = [];
  loading = true;

  private adminService = inject(AdminService);
  private toastr = inject(ToastrService);

  ngOnInit(): void {
    this.getPhotosForApproval();
  }

  getPhotosForApproval() {
    this.loading = true;
    this.adminService.getPhotosForApproval().subscribe({
      next: (photos) => {
        this.photos = photos.map(p => ({
          ...p,
          uploadedAt: p.uploadedAt ? new Date(p.uploadedAt) : undefined
        }));
        this.loading = false;
      },
      error: (error) => {
        console.error('Error loading photos:', error);
        this.toastr.error('Failed to load photos');
        this.loading = false;
      }
    });
  }

  approvePhoto(photoId: number) {
    this.adminService.approvePhoto(photoId).subscribe({
      next: () => {
        this.photos = this.photos.filter(p => p.id !== photoId);
        this.toastr.success('Photo approved successfully');
      },
      error: () => {
        this.toastr.error('Failed to approve photo');
      }
    });
  }

  rejectPhoto(photoId: number) {
    if (!confirm('Are you sure you want to reject this photo?')) return;

    this.adminService.rejectPhoto(photoId).subscribe({
      next: () => {
        this.photos = this.photos.filter(p => p.id !== photoId);
        this.toastr.success('Photo rejected successfully');
      },
      error: () => {
        this.toastr.error('Failed to reject photo');
      }
    });
  }

  viewPhoto(photo: Photo) {
    // Open photo in new window for full view
    window.open(photo.url, '_blank');
  }
}
