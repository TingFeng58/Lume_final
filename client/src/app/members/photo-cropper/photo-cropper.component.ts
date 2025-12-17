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
  @Input() imageUrl: string | null = null;
  @Input() showCropper = false;
  @Input() isEditing = false;
  @Output() croppedImage = new EventEmitter<File>();
  @Output() cancel = new EventEmitter<void>();

  imageChangedEvent: any = '';
  croppedImageBlob: Blob | null = null;
  transform: ImageTransform = {};
  scale = 1;
  rotation = 0;
  canvasRotation = 0;
  flipHorizontal = false;
  flipVertical = false;

  // Aspect ratio settings
  maintainAspectRatio = false;  // Default to freeform
  aspectRatio = 1;  // 1:1 default when maintaining ratio

  imageCropped(event: any) {
    this.croppedImageBlob = event.blob;
  }

  imageLoaded() {
    console.log('Image loaded successfully');
  }

  cropperReady() {
    console.log('Cropper ready');
  }

  loadImageFailed() {
    console.error('Failed to load image');
  }

  setAspectRatio(type: 'free' | 'square' | 'profile') {
    switch (type) {
      case 'free':
        this.maintainAspectRatio = false;
        break;
      case 'square':
        this.maintainAspectRatio = true;
        this.aspectRatio = 1;  // 1:1
        break;
      case 'profile':
        this.maintainAspectRatio = true;
        this.aspectRatio = 4 / 5;  // 4:5 portrait ratio for profile cards
        break;
    }
  }

  rotateLeft() {
    this.canvasRotation--;
    this.rotation = this.canvasRotation * 90;
  }

  rotateRight() {
    this.canvasRotation++;
    this.rotation = this.canvasRotation * 90;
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
    this.scale = Math.min(3, this.scale + 0.1);
    this.updateTransform();
  }

  zoomOut() {
    this.scale = Math.max(0.1, this.scale - 0.1);
    this.updateTransform();
  }

  reset() {
    this.scale = 1;
    this.rotation = 0;
    this.canvasRotation = 0;
    this.flipHorizontal = false;
    this.flipVertical = false;
    this.maintainAspectRatio = false;
    this.aspectRatio = 1;
    this.updateTransform();
  }

  private updateTransform() {
    this.transform = {
      scale: this.scale,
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
    if (this.showCropper) {
      this.loadImage();
    }
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['showCropper'] && this.showCropper) {
      // Reset state when opening
      this.reset();
      this.loadImage();
    }
  }

  private loadImage() {
    // Clear previous state
    this.imageChangedEvent = '';

    // When editing an existing photo (imageUrl provided), prioritize loading from URL
    if (this.imageUrl) {
      fetch(this.imageUrl)
        .then(res => res.blob())
        .then(blob => {
          const file = new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg' });
          const dataTransfer = new DataTransfer();
          dataTransfer.items.add(file);
          const fileInput = document.createElement('input');
          fileInput.type = 'file';
          fileInput.files = dataTransfer.files;
          this.imageChangedEvent = { target: fileInput };
        })
        .catch(err => {
          console.error('Failed to load image from URL:', err);
        });
    } else if (this.imageFile) {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(this.imageFile);
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.files = dataTransfer.files;
      this.imageChangedEvent = { target: fileInput };
    }
  }
}
