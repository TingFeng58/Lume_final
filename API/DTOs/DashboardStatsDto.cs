namespace API.DTOs
{
    public class DashboardStatsDto
    {
        public int TotalUsers { get; set; }
        public int PendingPhotos { get; set; }
        public int NewMatches { get; set; }
        public int PendingReports { get; set; }
        public int TotalReports { get; set; }
        public int ResolvedReports { get; set; }
        public int PendingVerifications { get; set; }
    }
}

