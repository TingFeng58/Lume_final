namespace API.DTOs
{
    public class UnsuspendRequestDto
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public string Username { get; set; }
        public string KnownAs { get; set; }
        public string Reason { get; set; }
        public DateTime RequestedAt { get; set; }
        public string Status { get; set; }
        public int? ReviewedById { get; set; }
        public string ReviewedByUsername { get; set; }
        public DateTime? ReviewedAt { get; set; }
        public string ReviewNotes { get; set; }
        public DateTime? SuspendedUntil { get; set; }
        public string SuspensionReason { get; set; }
    }

    public class CreateUnsuspendRequestDto
    {
        public string Reason { get; set; }
    }

    public class ReviewUnsuspendRequestDto
    {
        public string ReviewNotes { get; set; }
    }
}

