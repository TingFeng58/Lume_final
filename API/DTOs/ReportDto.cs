namespace API.DTOs
{
    public class ReportDto
    {
        public int Id { get; set; }
        public string ReporterUsername { get; set; }
        public string ReporterId { get; set; }
        public string ReportedUserUsername { get; set; }
        public string ReportedUserId { get; set; }
        public string Reason { get; set; }
        public string Description { get; set; }
        public string ScreenshotUrl { get; set; }
        public string Status { get; set; }
        public DateTime Created { get; set; }
        public DateTime? ResolvedAt { get; set; }
        public string ResolvedByUsername { get; set; }
    }
}

