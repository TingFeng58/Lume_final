using System.ComponentModel.DataAnnotations.Schema;

namespace API.Entities
{
    [Table("Photos")]
    public class Photo
    {
        public int Id { get; set;}
        public string Url { get; set;}
        public bool IsMain { get; set;}
        public string PublicId { get; set;}
        public int AppUserId { get; set;}
        public AppUser AppUser { get; set;}
        public bool IsApproved { get; set;} = false;
        public DateTime DateAdded { get; set; } = DateTime.UtcNow;
        
        // Face Verification Fields
        public float? FaceSimilarityScore { get; set; }         // Similarity with reference face (0-1)
        public string? VerificationStatus { get; set; }         // "auto_approved", "pending", "manual_approved", "rejected"
        public bool HasFaceDetected { get; set; } = false;      // Whether a face was found in the photo
    }
}