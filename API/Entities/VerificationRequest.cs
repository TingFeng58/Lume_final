namespace API.Entities
{
    public class VerificationRequest
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public AppUser User { get; set; }
        public DateTime RequestedAt { get; set; } = DateTime.UtcNow;
        public int CompletionPercentage { get; set; }
        public VerificationStatus Status { get; set; } = VerificationStatus.Pending;
        public int? ReviewedById { get; set; }
        public AppUser? ReviewedBy { get; set; }
        public DateTime? ReviewedAt { get; set; }
        public string? RejectionReason { get; set; }
    }

    public enum VerificationStatus
    {
        Pending,
        Approved,
        Rejected
    }
}
