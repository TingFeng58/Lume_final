namespace API.DTOs
{
    public class UserActivityDto
    {
        public int Id { get; set; }
        public string ActivityType { get; set; } // "PhotoUpload", "UserRegistered", "ReportCreated", "MatchCreated"
        public string Username { get; set; }
        public string Description { get; set; }
        public DateTime Created { get; set; }
        public string Icon { get; set; } // For frontend icon display
    }
}

