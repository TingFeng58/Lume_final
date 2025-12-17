using API.DTOs;

namespace API.Interfaces
{
    public interface IFaceVerificationService
    {
        /// <summary>
        /// Check if the face verification service is healthy
        /// </summary>
        Task<bool> IsServiceHealthyAsync();

        /// <summary>
        /// Detect if an image contains a face
        /// </summary>
        Task<FaceDetectResultDto> DetectFaceAsync(string imageBase64);

        /// <summary>
        /// Extract face embedding from an image
        /// </summary>
        Task<FaceEmbeddingResultDto> ExtractEmbeddingAsync(string imageBase64);

        /// <summary>
        /// Compare a reference embedding with a new image
        /// </summary>
        Task<FaceCompareResultDto> CompareWithEmbeddingAsync(List<double>? referenceEmbedding, string imageBase64);

        /// <summary>
        /// Compare two images directly
        /// </summary>
        Task<FaceCompareResultDto> CompareTwoImagesAsync(string image1Base64, string image2Base64);
    }
}
