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

@Component({
  selector: 'photo-editor',
  standalone: true,
  imports: [FileUploadModule, CommonModule],
  templateUrl: './photo-editor.component.html',
  styleUrl: './photo-editor.component.scss'
})
export class PhotoEditorComponent implements OnInit{

  @Input() member: Member | undefined;

  uploader: FileUploader | undefined;
  hasBaseDropZoneOver = false;
  baseUrl = environment.apiUrl;
  user: User | undefined;
  
  private accountService: AccountService = inject(AccountService);
  private memberService: MembersService = inject(MembersService);
  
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
        }
      }
    })
  }

  deletePhoto(photoId: number){
    if(!this.member) return;
    
    // Prevent deleting if it's the only photo (minimum 1 photo required)
    if(this.member.photos.length === 1) {
      return;
    }
    
    // Prevent deleting main photo if it's the only one
    const photo = this.member.photos.find(p => p.id === photoId);
    if(photo?.isMain && this.member.photos.length === 1) {
      return;
    }
    
    this.memberService.deletePhoto(photoId).subscribe({
      next: () => {
        if(this.member){
          this.member.photos = this.member.photos.filter(x => x.id !== photoId);
          // If deleted photo was main, set first remaining photo as main
          if(photo?.isMain && this.member.photos.length > 0) {
            this.setMainPhoto(this.member.photos[0]);
          }
        }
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
    
    if(event.dataTransfer?.files && this.uploader) {
      const files = Array.from(event.dataTransfer.files);
      files.forEach(file => {
        if(file.type.startsWith('image/')) {
          this.uploader?.addToQueue([file], this.uploader.options, undefined);
        }
      });
    }
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if(input.files && this.uploader) {
      const files = Array.from(input.files);
      // Limit to max 9 photos total
      const currentPhotoCount = this.member?.photos?.length || 0;
      const remainingSlots = 9 - currentPhotoCount;
      const filesToAdd = files.slice(0, remainingSlots);
      
      filesToAdd.forEach(file => {
        if(file.type.startsWith('image/')) {
          this.uploader?.addToQueue([file], this.uploader.options, undefined);
        }
      });
      
      // Reset input
      input.value = '';
    }
  }

  editPhoto(photo: Photo) {
    // TODO: Implement photo editing functionality
    console.log('Edit photo:', photo);
  }

  initializeUploader(){
    this.uploader = new FileUploader({
      url: this.baseUrl + 'users/add-photo',
      authToken: 'Bearer ' + this.user?.token,
      isHTML5: true,
      allowedFileType: ['image'],
      removeAfterUpload: true,
      autoUpload: false,
      maxFileSize: 10 * 1024 * 1024,
      queueLimit: 9 // Maximum 9 photos
    });

    this.uploader.onAfterAddingFile = (file) => {
      file.withCredentials = false;
      
      // Check if adding this file would exceed max photos
      const currentPhotoCount = this.member?.photos?.length || 0;
      const queueLength = this.uploader!.queue.length;
      
      if(currentPhotoCount + queueLength > 9) {
        // Remove files that exceed the limit
        while(this.uploader!.queue.length > 0 && currentPhotoCount + this.uploader!.queue.length > 9) {
          this.uploader!.queue.pop();
        }
        alert('Maximum 9 photos allowed. Only the first ' + (9 - currentPhotoCount) + ' photos will be uploaded.');
        return;
      }
    }

    this.uploader.onSuccessItem = (item, response, status, headers) => {
      if(response) {
        const photo = JSON.parse(response);
        if(this.member) {
          if(!this.member.photos) {
            this.member.photos = [];
          }
          this.member.photos.push(photo);
          
          // If this is the first photo, set it as main
          if(this.member.photos.length === 1) {
            this.setMainPhoto(photo);
          }
        }
      }
    }
  }
}
