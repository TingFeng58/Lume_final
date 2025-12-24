import { Component, inject, Input, OnInit, ViewChild, ElementRef, QueryList, ViewChildren, Output, EventEmitter } from '@angular/core';
import { Member } from '../../_models/member';
import { FileUploader, FileUploadModule } from 'ng2-file-upload';
import { environment } from '../../../environments/environment';
import { User } from '../../_models/user';
import { AccountService } from '../../_services/account.service';
import { take } from 'rxjs';
import { CommonModule } from '@angular/common';
import { Photo } from '../../_models/photo';
import { MembersService } from '../../_services/members.service';
import { ToastrService } from 'ngx-toastr';
import { PhotoCropperComponent } from '../photo-cropper/photo-cropper.component';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { FaceVerificationService, FaceVerificationStatus } from '../../_services/face-verification.service';
import { BsModalService, BsModalRef } from 'ngx-bootstrap/modal';
import { FaceCaptureModalComponent } from '../../modals/face-capture-modal/face-capture-modal.component';

@Component({
  selector: 'photo-editor',
  standalone: true,
  imports: [FileUploadModule, CommonModule, PhotoCropperComponent],
  templateUrl: './photo-editor.component.html',
  styleUrl: './photo-editor.component.scss'
})
export class PhotoEditorComponent implements OnInit {

  @Input() member: Member | undefined;
  @Output() photosChanged = new EventEmitter<void>();
  @ViewChildren('fileInputRef') fileInputRefs!: QueryList<ElementRef<HTMLInputElement>>;

  uploader: FileUploader | undefined;
  hasBaseDropZoneOver = false;
  baseUrl = environment.apiUrl;
  user: User | undefined;

  // Photo cropper state
  showCropper = false;
  cropperImageFile: File | null = null;
  cropperImageUrl: string | null = null;
  editingPhoto: Photo | null = null;

  // Face verification state
  isFaceVerified = false;
  isCheckingVerification = false;
  pendingUploadFile: File | null = null;
  pendingPhotoToReplace: Photo | null = null;
  pendingSlotIndex: number | null = null;  // Track which slot triggered verification

  // Photo rejection state
  rejectedPhotos: any[] = [];

  private accountService: AccountService = inject(AccountService);
  private memberService: MembersService = inject(MembersService);
  private toastr: ToastrService = inject(ToastrService);
  private http: HttpClient = inject(HttpClient);
  private faceService: FaceVerificationService = inject(FaceVerificationService);
  private modalService: BsModalService = inject(BsModalService);
  private modalRef: BsModalRef | undefined;

  constructor() {
    this.accountService.currentUser$.pipe(take(1)).subscribe({
      next: user => {
        if (user) this.user = user
      }
    })
  }

  ngOnInit(): void {
    this.initializeUploader();
    this.checkFaceVerificationStatus();
    this.loadRejections();
  }

  /**
   * Check if user has completed face verification
   */
  checkFaceVerificationStatus(): void {
    this.faceService.getStatus().subscribe({
      next: (status: FaceVerificationStatus) => {
        this.isFaceVerified = status.isFaceVerified;
      },
      error: () => {
        // Assume not verified if API fails
        this.isFaceVerified = false;
      }
    });
  }

  /**
   * Handle click on add photo slot - check verification BEFORE opening file picker
   */
  onAddPhotoClick(event: Event, slotIndex: number): void {
    if (!this.isFaceVerified) {
      // Prevent the file input from opening
      event.preventDefault();
      event.stopPropagation();

      // Store which slot was clicked
      this.pendingSlotIndex = slotIndex;

      // Show face verification modal FIRST
      this.showFaceCaptureModalForUpload();
      return;
    }
    // If already verified, let the click propagate to file input naturally
  }

  /**
   * Show face capture modal specifically for upload flow
   * After success, open file picker for the pending slot
   */
  showFaceCaptureModalForUpload(): void {
    const initialState = {
      onCaptureComplete: (success: boolean, referenceFaceUrl?: string) => {
        if (success) {
          this.isFaceVerified = true;
          this.toastr.success('Face verification complete! You can now add photos.');

          // Open file picker for the slot that was clicked
          if (this.pendingSlotIndex !== null && this.fileInputRefs) {
            const inputsArray = this.fileInputRefs.toArray();
            if (inputsArray[this.pendingSlotIndex]) {
              setTimeout(() => {
                inputsArray[this.pendingSlotIndex!].nativeElement.click();
              }, 300);
            }
          }
          this.pendingSlotIndex = null;
        } else {
          this.toastr.warning('Face verification is required to upload photos.');
          this.pendingSlotIndex = null;
        }
      }
    };

    this.modalRef = this.modalService.show(FaceCaptureModalComponent, {
      initialState,
      class: 'modal-lg modal-dialog-centered',
      backdrop: 'static',
      keyboard: false
    });
  }

  fileOverBase(e: any) {
    this.hasBaseDropZoneOver = e;
  }

  setMainPhoto(photo: Photo) {
    if (!photo || !photo.id) {
      console.error('Cannot set main photo: invalid photo or id', photo);
      return;
    }

    console.log('Setting main photo, photo id:', photo.id);

    this.memberService.setMainPhoto(photo.id).subscribe({
      next: () => {
        console.log('Main photo set successfully in database');
        if (this.user && this.member) {
          this.user.photoUrl = photo.url;
          this.accountService.setCurrentUser(this.user);
          this.member.photoUrl = photo.url;
          this.member.photos.forEach(p => {
            if (p.isMain) p.isMain = false;
            if (p.id === photo.id) p.isMain = true;
          })
          this.toastr.success('Main photo updated');
        }
      },
      error: (error) => {
        console.error('Error setting main photo:', error);
        this.toastr.error('Failed to set main photo. Please try again.');
      }
    })
  }

  deletePhoto(photoId: number) {
    if (!this.member) return;

    // Prevent deleting if it's the only photo (minimum 1 photo required)
    if (this.member.photos.length <= 1) {
      this.toastr.warning('You must have at least one photo');
      return;
    }

    const photo = this.member.photos.find(p => p.id === photoId);
    if (!photo) return;

    this.memberService.deletePhoto(photoId).subscribe({
      next: () => {
        if (this.member) {
          const wasMain = photo.isMain;
          this.member.photos = this.member.photos.filter(x => x.id !== photoId);
          this.toastr.success('Photo deleted');
          this.photosChanged.emit(); // Notify parent to refresh verification status
          // If deleted photo was main, set first remaining photo as main
          if (wasMain && this.member.photos.length > 0) {
            this.setMainPhoto(this.member.photos[0]);
          }
        }
      },
      error: (error) => {
        // Silently handle errors - the interceptor won't show them, and we'll just log
        console.error('Error deleting photo:', error);
        // Don't show error toast - operation might have succeeded on backend
        // Component state will be updated on next refresh
      }
    })
  }

  getEmptySlots(): number[] {
    if (!this.member) return Array(9).fill(0).map((_, i) => i);
    const emptyCount = Math.max(0, 9 - (this.member.photos?.length || 0));
    return Array(emptyCount).fill(0).map((_, i) => i);
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.hasBaseDropZoneOver = true;
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.hasBaseDropZoneOver = false;
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.hasBaseDropZoneOver = false;

    // Check verification before allowing drop
    if (!this.isFaceVerified) {
      this.showFaceCaptureModalForUpload();
      return;
    }

    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      const file = event.dataTransfer.files[0];
      if (file.type.startsWith('image/')) {
        // Check if we can add more photos
        const currentPhotoCount = this.member?.photos?.length || 0;
        if (currentPhotoCount >= 9) {
          this.toastr.warning('Maximum 9 photos allowed');
          return;
        }
        // Open cropper with dropped file
        this.openPhotoCropper(file);
      }
    }
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      if (file.type.startsWith('image/')) {
        // Check if we can add more photos
        const currentPhotoCount = this.member?.photos?.length || 0;
        if (currentPhotoCount >= 9) {
          this.toastr.warning('Maximum 9 photos allowed');
          input.value = '';
          return;
        }
        // Open cropper with selected file
        this.openPhotoCropper(file);
      }
      // Reset input
      input.value = '';
    }
  }

  openPhotoCropper(file: File, existingPhoto?: Photo) {
    this.cropperImageFile = file;
    this.cropperImageUrl = null;
    this.editingPhoto = existingPhoto || null;
    this.showCropper = true;
  }

  onImageCropped(croppedFile: File) {
    // Store the editing photo reference before closing the cropper
    // because closeCropper() sets editingPhoto to null
    const photoToReplace = this.editingPhoto;

    // Close cropper first (sets editingPhoto to null)
    this.closeCropper();

    // Verification is checked BEFORE file picker opens (in onAddPhotoClick)
    // So we can directly upload here
    this.uploadPhoto(croppedFile, photoToReplace);
  }

  onCropperCancel() {
    this.closeCropper();
  }

  closeCropper() {
    this.showCropper = false;
    this.cropperImageFile = null;
    this.cropperImageUrl = null;
    this.editingPhoto = null;
  }

  editPhoto(photo: Photo) {
    // Open cropper with existing photo URL
    this.cropperImageUrl = photo.url;
    this.cropperImageFile = null;
    this.editingPhoto = photo;
    this.showCropper = true;
  }

  initializeUploader() {
    // Uploader will be used for direct uploads after cropping
    // Simplified - no queue management needed
  }

  /**
   * Upload photo directly (after cropping)
   * @param file - The cropped image file to upload
   * @param photoToReplace - If editing, the existing photo to replace (optional)
   */
  uploadPhoto(file: File, photoToReplace: Photo | null = null): void {
    if (!this.user?.token) {
      this.toastr.error('Please log in to upload photos');
      return;
    }

    const isEditing = photoToReplace !== null;
    const wasMain = photoToReplace?.isMain || false;
    const oldPhotoId = photoToReplace?.id;
    const progressMessage = isEditing ? 'Updating photo...' : 'Uploading photo...';
    this.toastr.info(progressMessage, 'Please wait', { timeOut: 0 });

    const formData = new FormData();
    formData.append('file', file);

    const headers = new HttpHeaders({
      'Authorization': 'Bearer ' + this.user.token
    });

    // NEW FLOW: Upload first, then set as main (if needed), then delete old
    // This works around the backend restriction that main photos cannot be deleted
    this.http.post<Photo>(this.baseUrl + 'users/add-photo', formData, { headers }).subscribe({
      next: (newPhoto: Photo) => {
        console.log('New photo uploaded, id:', newPhoto.id);

        if (this.member) {
          if (!this.member.photos) {
            this.member.photos = [];
          }

          // Add new photo to the array
          this.member.photos.push(newPhoto);

          // If old photo was main, we need to:
          // 1. Set new photo as main (this will unmark old photo's isMain in DB)
          // 2. Then delete the old photo
          if (wasMain && oldPhotoId) {
            this.memberService.setMainPhoto(newPhoto.id).subscribe({
              next: () => {
                console.log('New photo set as main, now deleting old photo');
                // Update local state
                if (this.user && this.member) {
                  this.user.photoUrl = newPhoto.url;
                  this.accountService.setCurrentUser(this.user);
                  this.member.photoUrl = newPhoto.url;
                  this.member.photos.forEach(p => {
                    p.isMain = (p.id === newPhoto.id);
                  });
                }

                // Now delete the old photo (it's no longer main)
                this.deleteOldPhoto(oldPhotoId);
                this.toastr.clear();
                this.toastr.success('Photo updated successfully!');
                this.photosChanged.emit(); // Notify parent to refresh verification status
              },
              error: (err) => {
                console.error('Error setting new photo as main:', err);
                this.toastr.clear();
                this.toastr.error('Failed to set as main photo');
              }
            });
          } else if (oldPhotoId) {
            // Not main, just delete the old photo directly
            this.deleteOldPhoto(oldPhotoId);
            this.toastr.clear();
            this.showPhotoUploadMessage(newPhoto);
          } else {
            // New upload, not replacing
            this.toastr.clear();
            if (this.member.photos.length === 1) {
              this.setMainPhoto(newPhoto);
            }
            this.showPhotoUploadMessage(newPhoto);
          }
        }
      },
      error: (error) => {
        this.toastr.clear();
        console.error('Photo upload error:', error);
        this.toastr.error('Failed to upload photo');
      }
    });
  }

  private deleteOldPhoto(photoId: number): void {
    this.memberService.deletePhoto(photoId).subscribe({
      next: () => {
        console.log('Old photo deleted successfully');
        // Remove from local array
        if (this.member) {
          this.member.photos = this.member.photos.filter(p => p.id !== photoId);
        }
      },
      error: (err) => {
        console.error('Error deleting old photo:', err);
        // Still remove from UI - user will see it on refresh if delete failed
        if (this.member) {
          this.member.photos = this.member.photos.filter(p => p.id !== photoId);
        }
      }
    });
  }

  private performUpload(formData: FormData, headers: HttpHeaders, setAsMain: boolean): void {
    this.http.post<Photo>(this.baseUrl + 'users/add-photo', formData, { headers }).subscribe({
      next: (photo: Photo) => {
        this.toastr.clear();

        if (this.member) {
          if (!this.member.photos) {
            this.member.photos = [];
          }

          // Add the new photo
          this.member.photos.push(photo);

          // If this was a main photo replacement, or first photo, set as main
          // Add a small delay to ensure photo is fully processed in database
          if (setAsMain || this.member.photos.length === 1) {
            setTimeout(() => {
              this.setMainPhoto(photo);
            }, 500);
          }

          this.showPhotoUploadMessage(photo);
        }
      },
      error: (error) => {
        this.toastr.clear();
        console.error('Photo upload error:', error);

        // Only show error if it's a critical failure
        // Most errors are handled by the interceptor silently for photo endpoints
        let errorMessage = 'Failed to upload photo';

        if (error?.error) {
          if (typeof error.error === 'string') {
            const errorText = error.error.trim();
            // Only show user-friendly errors, not parsing errors
            if (!errorText.includes('Unexpected token') &&
              !errorText.includes('is not valid JSON') &&
              (errorText.startsWith('Failed to') ||
                errorText.startsWith('Error') ||
                errorText.startsWith('Bad Request'))) {
              errorMessage = errorText;
              this.toastr.error(errorMessage, 'Upload Failed');
            }
            // Otherwise, silently fail - might be a parsing issue, not an actual error
          } else if (error.error.message && !error.error.message.includes('Unexpected token')) {
            errorMessage = error.error.message;
            this.toastr.error(errorMessage, 'Upload Failed');
          }
        }
      }
    });
  }

  /**
   * Show appropriate message based on photo verification status
   */
  private showPhotoUploadMessage(photo: Photo): void {
    if (photo.verificationStatus === 'auto_approved' || photo.isApproved) {
      this.toastr.success('Photo uploaded successfully!');
    } else if (photo.verificationStatus === 'auto_rejected') {
      this.toastr.error('Photo was rejected. Please upload a different photo.');
    } else {
      // manual_review or pending
      this.toastr.info('Photo will be reviewed by our team for approval.', 'Under Review');
    }
    this.photosChanged.emit(); // Notify parent to refresh verification status
  }

  // Photo rejection methods
  loadRejections(): void {
    this.memberService.getPhotoRejections().subscribe({
      next: (rejections) => {
        // Only show unread rejections - dismissed ones stay hidden
        this.rejectedPhotos = rejections.filter((r: any) => !r.isRead);

        // Show toast for unread rejections
        if (this.rejectedPhotos.length > 0) {
          this.toastr.warning(`${this.rejectedPhotos.length} photo(s) were rejected. Check details below.`, 'Photo Rejected');
        }
      },
      error: (err) => {
        console.error('Failed to load photo rejections:', err);
      }
    });
  }

  dismissRejection(rejection: any): void {
    this.memberService.markRejectionAsRead(rejection.id).subscribe({
      next: () => {
        this.rejectedPhotos = this.rejectedPhotos.filter(r => r.id !== rejection.id);
      },
      error: () => {
        // Still remove from UI
        this.rejectedPhotos = this.rejectedPhotos.filter(r => r.id !== rejection.id);
      }
    });
  }

  dismissAllRejections(): void {
    const promises = this.rejectedPhotos.map(r =>
      this.memberService.markRejectionAsRead(r.id).toPromise()
    );
    Promise.all(promises).finally(() => {
      this.rejectedPhotos = [];
    });
  }

  /**
   * Format date to local timezone with readable format
   */
  formatDate(dateString: string): string {
    if (!dateString) return '';

    // Parse the UTC date and convert to local time
    const date = new Date(dateString);

    // Check if it's a valid date
    if (isNaN(date.getTime())) return dateString;

    // Format: "Dec 21, 2025, 5:51 PM"
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  }
}
