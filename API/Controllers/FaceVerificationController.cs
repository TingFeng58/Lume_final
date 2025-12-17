using API.DTOs;
using API.Extensions;
using API.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using System.Text.Json;

namespace API.Controllers
{
    [Authorize]
    public class FaceVerificationController : BaseApiController
    {
        private readonly UserManager<AppUser> _userManager;
        private readonly IFaceVerificationService _faceService;
        private readonly IPhotoService _photoService;
        private readonly IUnitOfWork _uow;
        private readonly ILogger<FaceVerificationController> _logger;

        public FaceVerificationController(
            UserManager<AppUser> userManager,
            IFaceVerificationService faceService,
            IPhotoService photoService,
            IUnitOfWork uow,
            ILogger<FaceVerificationController> logger)
        {
            _userManager = userManager;
            _faceService = faceService;
            _photoService = photoService;
            _uow = uow;
            _logger = logger;
        }

        /// <summary>
        /// Get current user's face verification status
        /// </summary>
        [HttpGet("status")]
        public async Task<ActionResult<FaceVerificationStatusDto>> GetStatus()
        {
            var username = User.GetUsername();
            var user = await _userManager.FindByNameAsync(username);

            if (user == null)
                return NotFound("User not found");

            return Ok(new FaceVerificationStatusDto
            {
                IsFaceVerified = user.IsFaceVerified,
                FaceVerifiedAt = user.FaceVerifiedAt,
                ReferenceFaceUrl = user.ReferenceFaceUrl,
                HasEmbedding = !string.IsNullOrEmpty(user.FaceEmbedding)
            });
        }

        /// <summary>
        /// Capture and store reference face photo
        /// </summary>
        [HttpPost("capture-reference")]
        public async Task<ActionResult<FaceVerificationResultDto>> CaptureReferenceFace([FromBody] CaptureReferenceDto captureDto)
        {
            try
            {
                var username = User.GetUsername();
                var user = await _userManager.FindByNameAsync(username);

                if (user == null)
                    return NotFound("User not found");

                _logger.LogInformation("Starting face capture for user {Username}", username);

                // STEP 1: Upload image to Cloudinary FIRST (always succeeds if image is valid)
                var uploadResult = await _photoService.AddPhotoFromBase64Async(captureDto.ImageBase64, "reference_faces");
                if (uploadResult.Error != null)
                {
                    _logger.LogWarning("Cloudinary upload failed: {Error}", uploadResult.Error.Message);
                    return BadRequest(new { 
                        success = false, 
                        message = "Failed to upload image. Please try again." 
                    });
                }

                _logger.LogInformation("Image uploaded to Cloudinary: {Url}", uploadResult.SecureUrl);

                // Delete old reference photo if exists
                if (!string.IsNullOrEmpty(user.ReferenceFacePublicId))
                {
                    await _photoService.DeletePhotoAsync(user.ReferenceFacePublicId);
                }

                // Update user with new reference face URL
                user.ReferenceFaceUrl = uploadResult.SecureUrl.AbsoluteUri;
                user.ReferenceFacePublicId = uploadResult.PublicId;

                // STEP 2: Extract face embedding - REQUIRED for auto photo approval
                var embeddingResult = await _faceService.ExtractEmbeddingAsync(captureDto.ImageBase64);
                if (!embeddingResult.Success || embeddingResult.Embedding == null || embeddingResult.Embedding.Count == 0)
                {
                    _logger.LogWarning("Face embedding extraction failed: {Error}", embeddingResult.Error ?? "Unknown error");
                    // Delete the uploaded image since we can't use it
                    await _photoService.DeletePhotoAsync(uploadResult.PublicId);
                    return BadRequest(new { 
                        success = false, 
                        message = "Could not detect face in the image. Please ensure your face is clearly visible and try again." 
                    });
                }

                var embeddingJson = JsonSerializer.Serialize(embeddingResult.Embedding);
                _logger.LogInformation("Face embedding extracted successfully. Dimension: {Dim}", embeddingResult.Embedding.Count);

                // STEP 3: Save user data with embedding
                user.FaceEmbedding = embeddingJson;
                user.IsFaceVerified = true;
                user.FaceVerifiedAt = DateTime.UtcNow;

                var result = await _userManager.UpdateAsync(user);
                if (!result.Succeeded)
                {
                    return BadRequest(new { 
                        success = false, 
                        message = "Failed to update user profile" 
                    });
                }

                _logger.LogInformation("User {Username} completed face verification. Has embedding: {HasEmbedding}", 
                    username, embeddingJson != null);

                return Ok(new FaceVerificationResultDto
                {
                    Success = true,
                    Message = "Face verification completed successfully!",
                    ReferenceFaceUrl = user.ReferenceFaceUrl,
                    IsFaceVerified = true
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error during face capture for user");
                return StatusCode(500, new { 
                    success = false, 
                    message = "An error occurred during face verification" 
                });
            }
        }

        /// <summary>
        /// Verify an uploaded photo against the reference face
        /// </summary>
        [HttpPost("verify-photo")]
        public async Task<ActionResult<PhotoVerificationResultDto>> VerifyPhoto([FromBody] VerifyPhotoDto verifyDto)
        {
            try
            {
                var username = User.GetUsername();
                var user = await _userManager.FindByNameAsync(username);

                if (user == null)
                    return NotFound("User not found");

                // Check if user has reference face
                if (!user.IsFaceVerified || string.IsNullOrEmpty(user.FaceEmbedding))
                {
                    return BadRequest(new { 
                        success = false, 
                        message = "Please complete face verification first",
                        requiresVerification = true 
                    });
                }

                // Detect face in uploaded photo
                var detectResult = await _faceService.DetectFaceAsync(verifyDto.ImageBase64);
                if (!detectResult.Success)
                {
                    return Ok(new PhotoVerificationResultDto
                    {
                        Success = true,
                        HasFace = false,
                        Action = "pending",
                        Message = "Face detection service unavailable. Photo sent for manual review."
                    });
                }

                if (!detectResult.HasFace)
                {
                    return Ok(new PhotoVerificationResultDto
                    {
                        Success = true,
                        HasFace = false,
                        Similarity = 0,
                        Action = "pending",
                        Message = "No face detected in the photo. Photo will be reviewed manually."
                    });
                }

                // Compare with reference embedding                
                var referenceEmbedding = JsonSerializer.Deserialize<List<double>>(user.FaceEmbedding);
                var compareResult = await _faceService.CompareWithEmbeddingAsync(
                    referenceEmbedding, 
                    verifyDto.ImageBase64
                );

                if (!compareResult.Success)
                {
                    return Ok(new PhotoVerificationResultDto
                    {
                        Success = true,
                        HasFace = true,
                        Action = "pending",
                        Message = "Comparison failed. Photo sent for manual review."
                    });
                }

                return Ok(new PhotoVerificationResultDto
                {
                    Success = true,
                    HasFace = true,
                    Similarity = compareResult.Similarity,
                    Percentage = compareResult.Percentage,
                    Action = compareResult.Action,
                    Verified = compareResult.Verified,
                    Message = compareResult.Action == "auto_approve" 
                        ? "Photo verified and approved!" 
                        : compareResult.Action == "auto_reject"
                            ? "Photo does not match your verified face."
                            : "Photo sent for review."
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error during photo verification");
                return StatusCode(500, new { 
                    success = false, 
                    message = "An error occurred during verification" 
                });
            }
        }

        /// <summary>
        /// Check if face verification service is healthy
        /// </summary>
        [HttpGet("health")]
        [AllowAnonymous]
        public async Task<ActionResult> HealthCheck()
        {
            var isHealthy = await _faceService.IsServiceHealthyAsync();
            return Ok(new { 
                healthy = isHealthy,
                service = "face-verification"
            });
        }
    }
}
