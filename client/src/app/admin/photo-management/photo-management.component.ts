import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../_services/admin.service';
import { Photo } from '../../_models/photo';
import { ToastrService } from 'ngx-toastr';
import { TimeagoPipe } from '../../_pipes/timeago.pipe';

interface UserWithPhotos {
  username: string;
  photoUrl: string;
  photos: Photo[];
}

@Component({
  selector: 'app-photo-management',
  standalone: true,
  imports: [CommonModule, TimeagoPipe, FormsModule],
  templateUrl: './photo-management.component.html',
  styleUrl: './photo-management.component.scss'
})
export class PhotoManagementComponent implements OnInit {
  photos: Photo[] = [];
  loading = true;
  expandedUser: string | null = null;
  
  // Rejection modal
  showRejectModal = false;
  selectedPhoto: Photo | null = null;
  rejectReason = '';
  customReason = '';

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

  // Group photos by user
  getUsersWithPhotos(): UserWithPhotos[] {
    const userMap = new Map<string, UserWithPhotos>();
    
    for (const photo of this.photos) {
      const username = photo.username || 'Unknown';
      if (!userMap.has(username)) {
        userMap.set(username, {
          username,
          photoUrl: photo.userPhotoUrl || '/assets/user.png',
          photos: []
        });
      }
      userMap.get(username)!.photos.push(photo);
    }
    
    return Array.from(userMap.values());
  }

  toggleUser(username: string) {
    this.expandedUser = this.expandedUser === username ? null : username;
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

  // Rejection modal methods
  openRejectModal(photo: Photo) {
    this.selectedPhoto = photo;
    this.rejectReason = '';
    this.customReason = '';
    this.showRejectModal = true;
  }

  closeRejectModal() {
    this.showRejectModal = false;
    this.selectedPhoto = null;
    this.rejectReason = '';
    this.customReason = '';
  }

  onReasonSelect() {
    if (this.rejectReason !== 'custom') {
      this.customReason = '';
    }
  }

  confirmReject() {
    if (!this.selectedPhoto) return;
    
    const reason = this.rejectReason === 'custom' ? this.customReason : this.rejectReason;
    
    this.adminService.rejectPhoto(this.selectedPhoto.id, reason).subscribe({
      next: () => {
        this.photos = this.photos.filter(p => p.id !== this.selectedPhoto!.id);
        this.toastr.success('Photo rejected - user will be notified');
        this.closeRejectModal();
      },
      error: () => {
        this.toastr.error('Failed to reject photo');
      }
    });
  }

  viewPhoto(photo: Photo) {
    window.open(photo.url, '_blank');
  }
}
