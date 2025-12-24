using API.Entities;

namespace API.DTOs
{
    public class VerificationRequestDto
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public string Username { get; set; }
        public string KnownAs { get; set; }
        public string PhotoUrl { get; set; }
        public DateTime RequestedAt { get; set; }
        public int CompletionPercentage { get; set; }
        public string Status { get; set; }
        public string? ReviewedByUsername { get; set; }
        public DateTime? ReviewedAt { get; set; }
        public string? RejectionReason { get; set; }

        // User Details for Manual Review
        public string Email { get; set; }
        public string ReferenceFaceUrl { get; set; }
        public double FaceSimilarityScore { get; set; } // Score between 0 and 1
        public string Introduction { get; set; }
        public string Interests { get; set; }
        public string City { get; set; }
        public string Country { get; set; }
        public int Age { get; set; }
        public string Gender { get; set; }
        public List<PhotoDto> Photos { get; set; }
        
        // Completion breakdown for admin review
        public ProfileCompletionBreakdown CompletionBreakdown { get; set; }
    }

    public class ProfileCompletionBreakdown
    {
        // Photos
        public int ApprovedPhotoCount { get; set; }
        public bool HasMinPhotos { get; set; } // >=1
        public bool HasFullPhotos { get; set; } // >=3
        
        // Identity verification
        public bool EmailVerified { get; set; }
        public bool GoogleConnected { get; set; }
        public bool FaceVerified { get; set; }
        
        // About section
        public int PassionCount { get; set; }
        public bool HasHeight { get; set; }
        public bool HasRelationshipGoal { get; set; }
        public int LanguageCount { get; set; }
        
        // Basics section
        public bool HasZodiac { get; set; }
        public bool HasEducation { get; set; }
        public bool HasFamilyPlans { get; set; }
        public bool HasPersonalityType { get; set; }
        public bool HasCommunicationStyle { get; set; }
        public bool HasLoveStyle { get; set; }
        
        // Lifestyle section
        public bool HasPets { get; set; }
        public bool HasDrinking { get; set; }
        public bool HasSmoking { get; set; }
        public bool HasWorkout { get; set; }
        public bool HasDietaryPreference { get; set; }
        public bool HasSleepingHabits { get; set; }
        
        // Work/Education
        public bool HasCity { get; set; }
        public bool HasJobTitle { get; set; }
        public bool HasCompany { get; set; }
        public bool HasSchool { get; set; }
        
        // Music
        public bool HasSpotifyAnthem { get; set; }
        public bool HasSpotifyArtists { get; set; }
        
        // Computed eligibility
        public bool MeetsMinimumRequirements { get; set; }
        public bool MeetsAutoApprovalRequirements { get; set; }
    }

    public class VerificationStatusDto
    {
        public bool IsVerified { get; set; }
        public bool HasPendingRequest { get; set; }
        public DateTime? RequestedAt { get; set; }
        public string? Status { get; set; } // null, "Pending", "Approved", "Rejected"
        public string? RejectionReason { get; set; }
        public int CompletionPercentage { get; set; }
        public ProfileCompletionBreakdown CompletionBreakdown { get; set; }
    }

    public class RejectVerificationDto
    {
        public string Reason { get; set; }
    }
}
