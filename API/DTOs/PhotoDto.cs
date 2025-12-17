namespace API.DTOs
{
    public class PhotoDto
    {
        public int Id { get; set;}
        public string Url { get; set;}
        public bool IsMain { get; set;}
        public bool IsApproved { get; set;}
        
        // Face verification fields
        public float? FaceSimilarityScore { get; set; }
        public string? VerificationStatus { get; set; }
        public bool HasFaceDetected { get; set; }
    }
}