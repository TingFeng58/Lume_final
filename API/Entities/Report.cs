using System.ComponentModel.DataAnnotations.Schema;

namespace API.Entities
{
    [Table("Reports")]
    public class Report
    {
        public int Id { get; set; }
        public int ReporterId { get; set; }
        public AppUser Reporter { get; set; }
        public int ReportedUserId { get; set; }
        public AppUser ReportedUser { get; set; }
        public string Reason { get; set; }
        public string Description { get; set; }
        public string ScreenshotUrl { get; set; }  // URL of attached screenshot
        public string ScreenshotPublicId { get; set; }  // Cloudinary public ID
        public ReportStatus Status { get; set; } = ReportStatus.Pending;
        public DateTime Created { get; set; } = DateTime.UtcNow;
        public DateTime? ResolvedAt { get; set; }
        public int? ResolvedById { get; set; }
        public AppUser ResolvedBy { get; set; }
    }

    public enum ReportStatus
    {
        Pending,
        Resolved
    }
}

