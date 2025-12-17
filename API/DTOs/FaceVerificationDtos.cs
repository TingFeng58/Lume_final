#nullable enable

namespace API.DTOs
{
    public class FaceVerificationStatusDto
    {
        public bool IsFaceVerified { get; set; }
        public DateTime? FaceVerifiedAt { get; set; }
        public string? ReferenceFaceUrl { get; set; }
        public bool HasEmbedding { get; set; }
    }

    public class CaptureReferenceDto
    {
        public string ImageBase64 { get; set; } = string.Empty;
    }

    public class FaceVerificationResultDto
    {
        public bool Success { get; set; }
        public string Message { get; set; } = string.Empty;
        public string? ReferenceFaceUrl { get; set; }
        public bool IsFaceVerified { get; set; }
    }

    public class VerifyPhotoDto
    {
        public string ImageBase64 { get; set; } = string.Empty;
    }

    public class PhotoVerificationResultDto
    {
        public bool Success { get; set; }
        public bool HasFace { get; set; }
        public float Similarity { get; set; }
        public float Percentage { get; set; }
        public string Action { get; set; } = "pending";  // "auto_approve", "pending", "auto_reject"
        public bool Verified { get; set; }
        public string Message { get; set; } = string.Empty;
    }

    // Internal DTOs for service communication
    public class FaceDetectResultDto
    {
        public bool Success { get; set; }
        public bool HasFace { get; set; }
        public int FaceCount { get; set; }
        public float Confidence { get; set; }
        public string? Error { get; set; }
    }

    public class FaceEmbeddingResultDto
    {
        public bool Success { get; set; }
        // Use double to match Python's float64 precision
        public List<double>? Embedding { get; set; }
        public string? Error { get; set; }
    }

    public class FaceCompareResultDto
    {
        public bool Success { get; set; }
        public bool Verified { get; set; }
        public float Similarity { get; set; }
        public float Percentage { get; set; }
        public string Action { get; set; } = "pending";
        public string? Error { get; set; }
    }
}
