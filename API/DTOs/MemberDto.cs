namespace API.DTOs
{
    public class MemberDto
    {
        public int Id { get; set; }
        public string UserName { get; set;}
        public string PhotoUrl { get; set; }
        public int Age { get; set; }
        public string KnownAs { get; set; }
        public DateTime Created { get; set; }
        public DateTime LastActive { get; set;}
        public string Gender { get; set; }
        public string Introduction { get; set; }
        public string LookingFor { get; set; }
        public string Interests  { get; set; }
        public string City { get; set; }
        public string Country { get; set; }
        public List<PhotoDto> Photos { get; set; } = new();
        
        // New profile fields
        public string RelationshipGoal { get; set; }
        public int? Height { get; set; }
        public List<string> Languages { get; set; } = new();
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
        public List<string> Passions { get; set; } = new();
        public List<PromptDto> Prompts { get; set; } = new();
        public string SpotifyAnthem { get; set; }
        public List<string> SpotifyArtists { get; set; } = new();
        public List<SpotifyArtistDataDto> SpotifyArtistsData { get; set; } = new();
        public bool HideAge { get; set; }
        public bool HideDistance { get; set; }
        public bool EnableDiscovery { get; set; } = true;
        public string DiscoveryPreference { get; set; } = "balanced";
        public string Email { get; set; }
        public bool EmailConfirmed { get; set; }
        public string GoogleId { get; set; }
        public string GoogleEmail { get; set; }
        public bool IsVerified { get; set; }
        
        // Location coordinates for distance calculation
        public double? Latitude { get; set; }
        public double? Longitude { get; set; }
        
        // Notification preferences
        public string EmailNotificationsJson { get; set; }
        public string PushNotificationsJson { get; set; }
        public string ThemePreference { get; set; }
    }
}