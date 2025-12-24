#nullable enable

using API.DTOs;
using API.Interfaces;
using System.Net.Http.Json;
using System.Text.Json;

namespace API.Services
{
    public class FaceVerificationService : IFaceVerificationService
    {
        private readonly HttpClient _httpClient;
        private readonly ILogger<FaceVerificationService> _logger;
        private readonly string _serviceUrl;

        public FaceVerificationService(
            IConfiguration config,
            ILogger<FaceVerificationService> logger,
            IHttpClientFactory httpClientFactory)
        {
            _logger = logger;
            _httpClient = httpClientFactory.CreateClient("FaceVerification");
            _serviceUrl = config["FaceVerification:ServiceUrl"] ?? "http://localhost:5003";
            _httpClient.BaseAddress = new Uri(_serviceUrl);
            _httpClient.Timeout = TimeSpan.FromSeconds(30);
        }

        public async Task<bool> IsServiceHealthyAsync()
        {
            try
            {
                var response = await _httpClient.GetAsync("/api/face/health");
                return response.IsSuccessStatusCode;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Face verification service health check failed");
                return false;
            }
        }

        public async Task<FaceDetectResultDto> DetectFaceAsync(string imageBase64)
        {
            try
            {
                var request = new { image = imageBase64 };
                var response = await _httpClient.PostAsJsonAsync("/api/face/detect", request);
                
                if (!response.IsSuccessStatusCode)
                {
                    var errorContent = await response.Content.ReadAsStringAsync();
                    _logger.LogWarning("Face detection failed: {Error}", errorContent);
                    return new FaceDetectResultDto 
                    { 
                        Success = false, 
                        Error = "Face detection service error" 
                    };
                }

                var result = await response.Content.ReadFromJsonAsync<FaceDetectApiResponse>();
                return new FaceDetectResultDto
                {
                    Success = result?.Success ?? false,
                    HasFace = result?.HasFace ?? false,
                    FaceCount = result?.FaceCount ?? 0,
                    Confidence = result?.Confidence ?? 0
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error calling face detection service");
                return new FaceDetectResultDto 
                { 
                    Success = false, 
                    Error = ex.Message 
                };
            }
        }

        public async Task<FaceEmbeddingResultDto> ExtractEmbeddingAsync(string imageBase64)
        {
            try
            {
                _logger.LogInformation("Calling extract-embedding API. Image length: {Length}", imageBase64?.Length ?? 0);
                var request = new { image = imageBase64 };
                var response = await _httpClient.PostAsJsonAsync("/api/face/extract-embedding", request);
                
                var responseContent = await response.Content.ReadAsStringAsync();
                _logger.LogInformation("Extract-embedding response: {StatusCode}. Content preview: {Content}", 
                    response.StatusCode, 
                    responseContent.Length > 200 ? responseContent.Substring(0, 200) : responseContent);
                
                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogWarning("Embedding extraction failed: {Error}", responseContent);
                    return new FaceEmbeddingResultDto 
                    { 
                        Success = false, 
                        Error = $"Could not extract face embedding: {responseContent}" 
                    };
                }

                var result = System.Text.Json.JsonSerializer.Deserialize<EmbeddingApiResponse>(responseContent, new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true });
                return new FaceEmbeddingResultDto
                {
                    Success = result?.Success ?? false,
                    Embedding = result?.Embedding
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error calling embedding extraction service");
                return new FaceEmbeddingResultDto 
                { 
                    Success = false, 
                    Error = ex.Message 
                };
            }
        }

        public async Task<FaceCompareResultDto> CompareWithEmbeddingAsync(List<double>? referenceEmbedding, string imageBase64)
        {
            try
            {
                var request = new 
                { 
                    referenceEmbedding = referenceEmbedding, 
                    image = imageBase64 
                };
                var response = await _httpClient.PostAsJsonAsync("/api/face/compare", request);
                
                if (!response.IsSuccessStatusCode)
                {
                    var errorContent = await response.Content.ReadAsStringAsync();
                    _logger.LogWarning("Face comparison failed: {Error}", errorContent);
                    return new FaceCompareResultDto 
                    { 
                        Success = false, 
                        Error = "Face comparison failed" 
                    };
                }

                var responseContent = await response.Content.ReadAsStringAsync();
                _logger.LogInformation("Compare response raw: {Content}", responseContent);

                var result = System.Text.Json.JsonSerializer.Deserialize<CompareApiResponse>(responseContent, 
                    new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true });
                
                _logger.LogInformation("Parsed Action: '{Action}', Similarity: {Similarity}", result?.Action, result?.Similarity);
                return new FaceCompareResultDto
                {
                    Success = result?.Success ?? false,
                    Verified = result?.Verified ?? false,
                    Similarity = result?.Similarity ?? 0,
                    Percentage = result?.Percentage ?? 0,
                    Action = result?.Action ?? "pending"
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error calling face comparison service");
                return new FaceCompareResultDto 
                { 
                    Success = false, 
                    Error = ex.Message 
                };
            }
        }

        public async Task<FaceCompareResultDto> CompareTwoImagesAsync(string image1Base64, string image2Base64)
        {
            try
            {
                var request = new 
                { 
                    image1 = image1Base64, 
                    image2 = image2Base64 
                };
                var response = await _httpClient.PostAsJsonAsync("/api/face/compare", request);
                
                if (!response.IsSuccessStatusCode)
                {
                    var errorContent = await response.Content.ReadAsStringAsync();
                    _logger.LogWarning("Face comparison failed: {Error}", errorContent);
                    return new FaceCompareResultDto 
                    { 
                        Success = false, 
                        Error = "Face comparison failed" 
                    };
                }

                var result = await response.Content.ReadFromJsonAsync<CompareApiResponse>();
                return new FaceCompareResultDto
                {
                    Success = result?.Success ?? false,
                    Verified = result?.Verified ?? false,
                    Similarity = result?.Similarity ?? 0,
                    Percentage = result?.Percentage ?? 0,
                    Action = result?.Action ?? "pending"
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error calling face comparison service");
                return new FaceCompareResultDto 
                { 
                    Success = false, 
                    Error = ex.Message 
                };
            }
        }

        // Private classes for API responses
        private class FaceDetectApiResponse
        {
            public bool Success { get; set; }
            public bool HasFace { get; set; }
            public int FaceCount { get; set; }
            public float Confidence { get; set; }
        }

        private class EmbeddingApiResponse
        {
            public bool Success { get; set; }
            public List<double>? Embedding { get; set; }
        }

        private class CompareApiResponse
        {
            public bool Success { get; set; }
            public bool Verified { get; set; }
            public float Similarity { get; set; }
            public float Percentage { get; set; }
            public string? Action { get; set; }
        }
    }
}
