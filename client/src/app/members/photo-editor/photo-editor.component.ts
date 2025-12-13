import { Component, inject, Input, OnInit } from '@angular/core';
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

@Component({
  selector: 'photo-editor',
  standalone: true,
  imports: [FileUploadModule, CommonModule, PhotoCropperComponent],
  templateUrl: './photo-editor.component.html',
  styleUrl: './photo-editor.component.scss'
})
export class PhotoEditorComponent implements OnInit{

  @Input() member: Member | undefined;

  uploader: FileUploader | undefined;
  hasBaseDropZoneOver = false;
  baseUrl = environment.apiUrl;
  user: User | undefined;
  
  // Photo cropper state
  showCropper = false;
  cropperImageFile: File | null = null;
  cropperImageUrl: string | null = null;
  editingPhoto: Photo | null = null;
  
  private accountService: AccountService = inject(AccountService);
  private memberService: MembersService = inject(MembersService);
  private toastr: ToastrService = inject(ToastrService);
  private http: HttpClient = inject(HttpClient);
  
  constructor() {
    this.accountService.currentUser$.pipe(take(1)).subscribe({
      next: user => {
        if(user) this.user = user
      }
    })
  }

  ngOnInit(): void {
      this.initializeUploader();
  }

  fileOverBase(e: any){
    this.hasBaseDropZoneOver = e;
  }

  setMainPhoto(photo: Photo){
    this.memberService.setMainPhoto(photo.id).subscribe({
      next: () => {
        if(this.user && this.member){
          this.user.photoUrl = photo.url;
          this.accountService.setCurrentUser(this.user);
          this.member.photoUrl = photo.url;
          this.member.photos.forEach(p => {
            if(p.isMain) p.isMain = false;
            if(p.id === photo.id) p.isMain = true;
          })
          this.toastr.success('Main photo updated');
        }
      },
      error: (error) => {
        // Silently handle errors - the interceptor won't show them for photo endpoints
        console.error('Error setting main photo:', error);
        // Don't show error toast - operation might have succeeded on backend
        // Component state will be updated on next refresh
      }
    })
  }

  deletePhoto(photoId: number){
    if(!this.member) return;
    
    // Prevent deleting if it's the only photo (minimum 1 photo required)
    if(this.member.photos.length <= 1) {
      this.toastr.warning('You must have at least one photo');
      return;
    }
    
    const photo = this.member.photos.find(p => p.id === photoId);
    if(!photo) return;
    
    this.memberService.deletePhoto(photoId).subscribe({
      next: () => {
        if(this.member){
          const wasMain = photo.isMain;
          this.member.photos = this.member.photos.filter(x => x.id !== photoId);
          this.toastr.success('Photo deleted');
          // If deleted photo was main, set first remaining photo as main
          if(wasMain && this.member.photos.length > 0) {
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
    if(!this.member) return Array(9).fill(0).map((_, i) => i);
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
    
    if(event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      const file = event.dataTransfer.files[0];
      if(file.type.startsWith('image/')) {
        // Check if we can add more photos
        const currentPhotoCount = this.member?.photos?.length || 0;
        if(currentPhotoCount >= 9) {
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
    if(input.files && input.files.length > 0) {
      const file = input.files[0];
      if(file.type.startsWith('image/')) {
        // Check if we can add more photos
        const currentPhotoCount = this.member?.photos?.length || 0;
        if(currentPhotoCount >= 9) {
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
    
    // Upload the cropped image, passing the photo to replace (if editing)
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

  initializeUploader(){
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

    // Show upload progress
    const isEditing = photoToReplace !== null;
    const progressMessage = isEditing ? 'Updating photo...' : 'Uploading photo...';
    const progressToast = this.toastr.info(progressMessage, 'Please wait', { timeOut: 0 });

    const formData = new FormData();
    formData.append('file', file);

    const headers = new HttpHeaders({
      'Authorization': 'Bearer ' + this.user.token
    });

    // Use HttpClient for better error handling
    this.http.post<Photo>(this.baseUrl + 'users/add-photo', formData, { headers }).subscribe({
      next: (photo: Photo) => {
        this.toastr.clear(); // Clear progress toast
        
        if(this.member) {
          if(!this.member.photos) {
            this.member.photos = [];
          }
          
          // If editing existing photo, replace it; otherwise add new
          if(photoToReplace) {
            const index = this.member.photos.findIndex(p => p.id === photoToReplace.id);
            if(index >= 0) {
              // Replace the old photo with the new one at the same position
              // This ensures we don't add a duplicate photo
              this.member.photos[index] = photo;
              
              // Delete old photo from backend (fire and forget - don't wait for response)
              this.memberService.deletePhoto(photoToReplace.id).subscribe({
                next: () => {
                  console.log('Old photo deleted from backend');
                },
                error: (err) => {
                  console.error('Error deleting old photo from backend:', err);
                  // Photo is already replaced in UI, backend cleanup can happen later
                }
              });
              
              this.toastr.success('Photo updated successfully. Waiting for approval.');
            } else {
              // Photo not found in array, just add it
              this.member.photos.push(photo);
              this.toastr.success('Photo uploaded successfully. Waiting for approval.');
            }
          } else {
            // New photo upload - add to array
            this.member.photos.push(photo);
            this.toastr.success('Photo uploaded successfully. Waiting for approval.');
            
            // If this is the first photo, set it as main
            if(this.member.photos.length === 1) {
              this.setMainPhoto(photo);
            }
          }
        }
      },
      error: (error) => {
        this.toastr.clear(); // Clear progress toast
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
}
