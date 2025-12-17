export interface Photo {
    id: number;
    url: string;
    isMain: boolean;
    isApproved: boolean;
    username?: string;
    userId?: number;
    userPhotoUrl?: string;
    uploadedAt?: Date;

    // Face verification fields
    faceSimilarityScore?: number;
    verificationStatus?: string;
    hasFaceDetected?: boolean;
    referenceFaceUrl?: string;
}
