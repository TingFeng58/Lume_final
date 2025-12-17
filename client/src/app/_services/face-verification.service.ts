import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface FaceVerificationStatus {
    isFaceVerified: boolean;
    faceVerifiedAt?: string;
    referenceFaceUrl?: string;
    hasEmbedding: boolean;
}

export interface FaceVerificationResult {
    success: boolean;
    message: string;
    referenceFaceUrl?: string;
    isFaceVerified: boolean;
}

export interface PhotoVerificationResult {
    success: boolean;
    hasFace: boolean;
    similarity: number;
    percentage: number;
    action: string;
    verified: boolean;
    message: string;
}

@Injectable({
    providedIn: 'root'
})
export class FaceVerificationService {
    private http = inject(HttpClient);
    private baseUrl = environment.apiUrl;

    /**
     * Get current user's face verification status
     */
    getStatus(): Observable<FaceVerificationStatus> {
        return this.http.get<FaceVerificationStatus>(`${this.baseUrl}faceverification/status`);
    }

    /**
     * Capture and store reference face photo
     */
    captureReferenceFace(imageBase64: string): Observable<FaceVerificationResult> {
        return this.http.post<FaceVerificationResult>(`${this.baseUrl}faceverification/capture-reference`, {
            imageBase64
        });
    }

    /**
     * Verify an uploaded photo against the reference face
     */
    verifyPhoto(imageBase64: string): Observable<PhotoVerificationResult> {
        return this.http.post<PhotoVerificationResult>(`${this.baseUrl}faceverification/verify-photo`, {
            imageBase64
        });
    }

    /**
     * Check if face verification service is healthy
     */
    checkHealth(): Observable<{ healthy: boolean; service: string }> {
        return this.http.get<{ healthy: boolean; service: string }>(`${this.baseUrl}faceverification/health`);
    }
}
