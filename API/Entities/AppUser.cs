using API.Entities;
using Microsoft.AspNetCore.Identity;

namespace API 
{
    public class AppUser : IdentityUser<int>
    {
        public DateOnly DateOfBirth { get; set; }
        public string KnownAs { get; set; }
        public DateTime Created { get; set; } = DateTime.UtcNow;
        public DateTime LastActive { get; set;} = DateTime.UtcNow;
        public string Gender { get; set; }
        public string Introduction { get; set; }
        public string LookingFor { get; set; }
        public string Interests  { get; set; }
        public string City { get; set; }
        public string Country { get; set; }
        public List<Photo> Photos { get; set; } = new();
        public List<UserLike> LikedByUsers { get; set; }
        public List<UserLike> LikedUsers { get; set; }
        public List<Message> MessagesSent { get; set; }
        public List<Message> MessagesRecieved { get; set; }
        public ICollection<AppUserRole> UserRoles { get; set; }
        public List<Report> ReportsMade { get; set; } = new();
        public List<Report> ReportsReceived { get; set; } = new();
        public List<Report> ReportsResolved { get; set; } = new();
        
        // New profile fields
        public string RelationshipGoal { get; set; }
        public int? Height { get; set; }
        public string LanguagesJson { get; set; } // JSON array stored as string
        public string Zodiac { get; set; }
        public string Education { get; set; }
        public string FamilyPlans { get; set; }
        public string PersonalityType { get; set; }
        public string CommunicationStyle { get; set; }
        public string LoveStyle { get; set; }
        public string Pets { get; set; }
        public string Drinking { get; set; }
        public string Smoking { get; set; }
        public string Workout { get; set; }
        public string DietaryPreference { get; set; }
        public string SleepingHabits { get; set; }
        public string JobTitle { get; set; }
        public string Company { get; set; }
        public string School { get; set; }
        public string PassionsJson { get; set; } // JSON array stored as string
        public string PromptsJson { get; set; } // JSON array stored as string
        public string SpotifyAnthem { get; set; }
        public string SpotifyArtistsJson { get; set; } // JSON array stored as string
        public bool HideAge { get; set; }
        public bool HideDistance { get; set; }
        public bool EnableDiscovery { get; set; } = true;
        
        // Google authentication fields
        public string GoogleId { get; set; }
        public string GoogleEmail { get; set; }
        
        // Discovery preference: "balanced" or "recent"
        public string DiscoveryPreference { get; set; } = "balanced";
        
        // Smart Photos: automatically test and select best photo
        public bool SmartPhotosEnabled { get; set; } = false;
        
        // Admin management fields
        public bool IsVerified { get; set; } = false;
        public UserStatus Status { get; set; } = UserStatus.Active;
        public DateTime? SuspendedUntil { get; set; }
        public string SuspensionReason { get; set; }
        
        // Block/Hide relationships
        public List<UserBlock> BlockedUsers { get; set; } = new(); // Users this user has blocked
        public List<UserBlock> BlockedByUsers { get; set; } = new(); // Users who have blocked this user
        public List<UserHide> HiddenUsers { get; set; } = new(); // Users this user has hidden
        
        // Location coordinates for distance calculation
        public double? Latitude { get; set; }
        public double? Longitude { get; set; }
        
        // Notification preferences (stored as JSON)
        public string EmailNotificationsJson { get; set; }
        public string PushNotificationsJson { get; set; }
        
        // Theme preference
        public string ThemePreference { get; set; } = "system";
        
        // Face Verification Fields
        public string? ReferenceFaceUrl { get; set; }           // Cloudinary URL of captured face
        public string? ReferenceFacePublicId { get; set; }      // Cloudinary public ID
        public string? FaceEmbedding { get; set; }              // JSON array of face embedding (512 floats)
        public bool IsFaceVerified { get; set; } = false;       // Whether face capture is completed
        public DateTime? FaceVerifiedAt { get; set; }           // When face was captured
        
        // Email Verification Code (for mobile users who can't click localhost links)
        public string? EmailVerificationCode { get; set; }      // 6-digit numeric code
        public DateTime? EmailVerificationCodeExpiry { get; set; } // Code expiration time
    }

    public enum UserStatus
    {
        Active,
        Suspended,
        Banned
    }
}

