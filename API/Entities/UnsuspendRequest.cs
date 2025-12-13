using System.ComponentModel.DataAnnotations.Schema;

namespace API.Entities
{
    [Table("UnsuspendRequests")]
    public class UnsuspendRequest
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public AppUser User { get; set; }
        public string Reason { get; set; }
        public DateTime RequestedAt { get; set; } = DateTime.UtcNow;
        public UnsuspendRequestStatus Status { get; set; } = UnsuspendRequestStatus.Pending;
        public int? ReviewedById { get; set; }
        public AppUser ReviewedBy { get; set; }
        public DateTime? ReviewedAt { get; set; }
        public string ReviewNotes { get; set; }
    }

    public enum UnsuspendRequestStatus
    {
        Pending,
        Approved,
        Rejected
    }
}

