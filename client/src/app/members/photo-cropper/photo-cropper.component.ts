import { Component, EventEmitter, Input, Output, OnInit, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ImageCropperComponent, ImageTransform } from 'ngx-image-cropper';
import { Photo } from '../../_models/photo';

@Component({
  selector: 'app-photo-cropper',
  standalone: true,
  imports: [CommonModule, ImageCropperComponent],
  templateUrl: './photo-cropper.component.html',
  styleUrl: './photo-cropper.component.scss'
})
export class PhotoCropperComponent implements OnInit, OnChanges {
  @Input() imageFile: File | null = null;
  @Input() imageUrl: string | null = null; // For editing existing photos
  @Input() showCropper = false;
  @Input() isEditing = false; // Whether we're editing an existing photo or uploading new
  @Output() croppedImage = new EventEmitter<File>();
  @Output() cancel = new EventEmitter<void>();

  imageChangedEvent: any = '';
  croppedImageBlob: Blob | null = null;
  transform: ImageTransform = {};
  scale = 1;
  rotation = 0;
  flipHorizontal = false;
  flipVertical = false;

  imageCropped(event: any) {
    this.croppedImageBlob = event.blob;
  }

  imageLoaded() {
    // Image loaded
  }

  cropperReady() {
    // Cropper ready
  }

  loadImageFailed() {
    console.error('Failed to load image');
  }

  rotateLeft() {
    this.rotation -= 90;
    this.updateTransform();
  }

  rotateRight() {
    this.rotation += 90;
    this.updateTransform();
  }

  flipH() {
    this.flipHorizontal = !this.flipHorizontal;
    this.updateTransform();
  }

  flipV() {
    this.flipVertical = !this.flipVertical;
    this.updateTransform();
  }

  zoomIn() {
    this.scale += 0.1;
    this.updateTransform();
  }

  zoomOut() {
    this.scale = Math.max(0.1, this.scale - 0.1);
    this.updateTransform();
  }

  reset() {
    this.scale = 1;
    this.rotation = 0;
    this.flipHorizontal = false;
    this.flipVertical = false;
    this.updateTransform();
  }

  private updateTransform() {
    this.transform = {
      scale: this.scale,
      rotate: this.rotation,
      flipH: this.flipHorizontal,
      flipV: this.flipVertical
    };
  }

  onFileChange(event: any): void {
    this.imageChangedEvent = event;
    if (event.target.files && event.target.files.length > 0) {
      this.imageFile = event.target.files[0];
    }
  }

  save() {
    if (this.croppedImageBlob) {
      // Convert blob to File
      const file = new File([this.croppedImageBlob], this.imageFile?.name || 'cropped-image.jpg', {
        type: 'image/jpeg',
        lastModified: Date.now()
      });
      this.croppedImage.emit(file);
      this.close();
    }
  }

  close() {
    this.showCropper = false;
    this.imageChangedEvent = '';
    this.croppedImageBlob = null;
    this.reset();
    this.cancel.emit();
  }

  ngOnInit() {
    this.loadImage();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['imageFile'] || changes['imageUrl'] || changes['showCropper']) {
      if (this.showCropper) {
        this.loadImage();
      }
    }
  }

  private loadImage() {
    if (this.imageFile) {
      // Create a DataTransfer object to simulate file input
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(this.imageFile);
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.files = dataTransfer.files;
      this.imageChangedEvent = { target: fileInput };
    } else if (this.imageUrl) {
      // For editing existing photos, we need to fetch the image first
      fetch(this.imageUrl)
        .then(res => res.blob())
        .then(blob => {
          const file = new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg' });
          this.imageFile = file;
          const dataTransfer = new DataTransfer();
          dataTransfer.items.add(file);
          const fileInput = document.createElement('input');
          fileInput.type = 'file';
          fileInput.files = dataTransfer.files;
          this.imageChangedEvent = { target: fileInput };
        })
        .catch(err => {
          console.error('Failed to load image:', err);
        });
    }
  }
}

