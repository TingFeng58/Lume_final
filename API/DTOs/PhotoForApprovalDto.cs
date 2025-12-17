namespace API;
public class PhotoForApprovalDto
{
    public int Id { get; set; }
    public required string Url { get; set; }
    public string Username { get; set; }
    public string UserPhotoUrl { get; set; }
    public int UserId { get; set; }
    public bool IsApproved { get; set; }
    public DateTime? UploadedAt { get; set; }
    
    // Face verification fields
    public float? FaceSimilarityScore { get; set; }
    public string? VerificationStatus { get; set; }
    public bool HasFaceDetected { get; set; }
    public string? ReferenceFaceUrl { get; set; }  // User's reference face for comparison view
}