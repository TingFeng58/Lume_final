export interface ProfileCompletionBreakdown {
    // Photos
    approvedPhotoCount: number;
    hasMinPhotos: boolean;
    hasFullPhotos: boolean;

    // Identity verification
    emailVerified: boolean;
    googleConnected: boolean;
    faceVerified: boolean;

    // About section
    passionCount: number;
    hasHeight: boolean;
    hasRelationshipGoal: boolean;
    languageCount: number;

    // Basics section
    hasZodiac: boolean;
    hasEducation: boolean;
    hasFamilyPlans: boolean;
    hasPersonalityType: boolean;
    hasCommunicationStyle: boolean;
    hasLoveStyle: boolean;

    // Lifestyle section
    hasPets: boolean;
    hasDrinking: boolean;
    hasSmoking: boolean;
    hasWorkout: boolean;
    hasDietaryPreference: boolean;
    hasSleepingHabits: boolean;

    // Work/Education
    hasCity: boolean;
    hasJobTitle: boolean;
    hasCompany: boolean;
    hasSchool: boolean;

    // Music
    hasSpotifyAnthem: boolean;
    hasSpotifyArtists: boolean;

    // Computed eligibility
    meetsMinimumRequirements: boolean;
    meetsAutoApprovalRequirements: boolean;
}

export interface VerificationStatusResponse {
    isVerified: boolean;
    hasPendingRequest: boolean;
    requestedAt?: string;
    status?: string; // null, "Pending", "Approved", "Rejected"
    rejectionReason?: string;
    completionPercentage: number;
    completionBreakdown: ProfileCompletionBreakdown;
}

export interface VerificationRequest {
    id: number;
    userId: number;
    username: string;
    knownAs: string;
    photoUrl?: string;
    requestedAt: string;
    completionPercentage: number;
    status: string;
    reviewedByUsername?: string;
    reviewedAt?: string;
    rejectionReason?: string;
    completionBreakdown?: ProfileCompletionBreakdown;

    // User Details for Manual Review
    email?: string;
    referenceFaceUrl?: string;
    faceSimilarityScore?: number;
    introduction?: string;
    interests?: string;
    city?: string;
    country?: string;
    age?: number;
    gender?: string;
    photos?: any[]; // Using any[] for now to avoid circular dependency with Photo
}

export interface VerificationRequestResponse {
    message: string;
    isVerified: boolean;
    autoApproved: boolean;
}
