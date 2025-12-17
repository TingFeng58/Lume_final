namespace API.DTOs
{
    public class UserActivityDto
    {
        public int Id { get; set; }
        public string ActivityType { get; set; } // "PhotoUpload", "UserRegistered", "ReportCreated", "MatchCreated", "UnsuspendRequest"
        public string Username { get; set; }
        public string Description { get; set; }
        public DateTimeOffset Created { get; set; }
        public string Icon { get; set; } // For frontend icon display
        public int? ReferenceId { get; set; } // ID of the related entity (e.g., unsuspend request ID)
        public object Metadata { get; set; } // Additional data (e.g., unsuspend request reason)
    }
}

