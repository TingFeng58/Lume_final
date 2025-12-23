using System.ComponentModel.DataAnnotations.Schema;

namespace API.Entities
{
    /// <summary>
    /// Stores photo rejection records with reason for user notification
    /// </summary>
    [Table("PhotoRejections")]
    public class PhotoRejection
    {
        public int Id { get; set; }
        public int AppUserId { get; set; }
        public AppUser AppUser { get; set; }
        
        public string ThumbnailUrl { get; set; }  // Small preview of rejected photo
        public string Reason { get; set; }        // Rejection reason from admin
        public string RejectedBy { get; set; }    // Admin username who rejected
        public DateTime RejectedAt { get; set; } = DateTime.UtcNow;
        public bool IsRead { get; set; } = false; // Whether user has seen this rejection
    }
}
