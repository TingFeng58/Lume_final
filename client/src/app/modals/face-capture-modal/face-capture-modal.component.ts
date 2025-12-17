import { Component, OnInit, OnDestroy, ViewChild, ElementRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { FaceVerificationService, FaceVerificationResult } from '../../_services/face-verification.service';

@Component({
    selector: 'app-face-capture-modal',
    standalone: true,
    imports: [CommonModule],
    templateUrl: './face-capture-modal.component.html',
    styleUrl: './face-capture-modal.component.scss'
})
export class FaceCaptureModalComponent implements OnInit, OnDestroy {
    @ViewChild('videoElement') videoElement!: ElementRef<HTMLVideoElement>;
    @ViewChild('canvasElement') canvasElement!: ElementRef<HTMLCanvasElement>;

    // Modal state
    isLoading = false;
    isCameraReady = false;
    isCapturing = false;
    capturedImage: string | null = null;
    errorMessage: string | null = null;

    // Result callback
    onCaptureComplete?: (success: boolean, referenceFaceUrl?: string) => void;

    private stream: MediaStream | null = null;
    private modalRef = inject(BsModalRef);
    private toastr = inject(ToastrService);
    private faceService = inject(FaceVerificationService);

    ngOnInit(): void {
        this.initCamera();
    }

    ngOnDestroy(): void {
        this.stopCamera();
    }

    async initCamera(): Promise<void> {
        try {
            this.errorMessage = null;
            this.stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    facingMode: 'user'
                }
            });

            // Wait for video element to be available
            setTimeout(() => {
                if (this.videoElement?.nativeElement) {
                    this.videoElement.nativeElement.srcObject = this.stream;
                    this.videoElement.nativeElement.play();
                    this.isCameraReady = true;
                }
            }, 100);
        } catch (error: any) {
            console.error('Camera access error:', error);
            this.errorMessage = 'Camera access denied. Please allow camera access to verify your identity.';
            this.toastr.error('Camera access denied');
        }
    }

    stopCamera(): void {
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
            this.stream = null;
        }
    }

    capturePhoto(): void {
        if (!this.videoElement?.nativeElement || !this.canvasElement?.nativeElement) {
            return;
        }

        const video = this.videoElement.nativeElement;
        const canvas = this.canvasElement.nativeElement;
        const context = canvas.getContext('2d');

        if (!context) return;

        // Set canvas size to match video
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        // Draw the current frame
        context.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Convert to base64
        this.capturedImage = canvas.toDataURL('image/jpeg', 0.9);
        this.isCapturing = true;
    }

    retakePhoto(): void {
        this.capturedImage = null;
        this.isCapturing = false;
        this.errorMessage = null;

        // Reinitialize camera stream after a short delay to ensure DOM is updated
        setTimeout(() => {
            if (this.videoElement?.nativeElement && this.stream) {
                this.videoElement.nativeElement.srcObject = this.stream;
                this.videoElement.nativeElement.play();
            } else {
                // If stream was lost, reinitialize camera
                this.initCamera();
            }
        }, 100);
    }

    async submitCapture(): Promise<void> {
        if (!this.capturedImage) {
            this.toastr.error('No photo captured');
            return;
        }

        this.isLoading = true;
        this.errorMessage = null;

        try {
            const result: FaceVerificationResult | undefined = await this.faceService.captureReferenceFace(this.capturedImage).toPromise();

            if (result?.success) {
                this.toastr.success('Face verification completed!', 'Success');
                this.stopCamera();

                if (this.onCaptureComplete) {
                    this.onCaptureComplete(true, result.referenceFaceUrl);
                }

                this.modalRef.hide();
            } else {
                this.errorMessage = result?.message || 'Face verification failed. Please try again.';
                this.toastr.error(this.errorMessage ?? 'Face verification failed');
                this.retakePhoto();
            }
        } catch (error: any) {
            console.error('Face capture error:', error);
            this.errorMessage = error.error?.message || 'Failed to verify face. Please try again.';
            this.toastr.error(this.errorMessage ?? 'An error occurred');
            this.retakePhoto();
        } finally {
            this.isLoading = false;
        }
    }

    skipVerification(): void {
        this.stopCamera();
        if (this.onCaptureComplete) {
            this.onCaptureComplete(false);
        }
        this.modalRef.hide();
    }

    close(): void {
        this.stopCamera();
        this.modalRef.hide();
    }
}
