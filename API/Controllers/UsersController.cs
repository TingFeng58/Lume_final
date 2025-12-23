using System.Security.Claims;
using API.DTOs;
using API.Entities;
using API.Extensions;
using API.Helpers;
using API.Interfaces;
using AutoMapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;

namespace API.Controllers
{
    [Authorize]
    public class UsersController : BaseApiController
    {
        private readonly IUnitOfWork _uow;
        private readonly IMapper _mapper;
        private readonly IPhotoService _photoService;
        private readonly IFaceVerificationService _faceService;
        private readonly UserManager<AppUser> _userManager;
        private readonly IConfiguration _config;
        private readonly ILogger<UsersController> _logger;
        private readonly Data.DataContext _context;

        public UsersController(
            IUnitOfWork uow, 
            IMapper mapper, 
            IPhotoService photoService,
            IFaceVerificationService faceService,
            UserManager<AppUser> userManager,
            IConfiguration config,
            ILogger<UsersController> logger,
            Data.DataContext context)
        {
            _uow = uow;
            _mapper = mapper;
            _photoService = photoService;
            _faceService = faceService;
            _userManager = userManager;
            _config = config;
            _logger = logger;
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<MemberDto>>> GetUsers([FromQuery]UserParams userParams, [FromQuery]string interests = null)
        {
            var currentUsername = User.GetUsername();
            var currentUser = await _uow.UserRepository.GetUserByUsernameAsync(currentUsername);
            var currentUserGender = await _uow.UserRepository.GetUserGender(currentUsername);
            userParams.CurrentUsername = currentUsername;
    
            // Always enforce opposite gender filter
            var oppositeGender = currentUserGender == "male" ? "female" : "male";
            
            // Override any provided gender to ensure it's always opposite
            userParams.Gender = oppositeGender;

            // Parse interests query parameter (comma-separated string)
            if (!string.IsNullOrEmpty(interests))
            {
                userParams.Interests = interests.Split(',', StringSplitOptions.RemoveEmptyEntries)
                    .Select(i => i.Trim())
                    .Where(i => !string.IsNullOrEmpty(i))
                    .ToList();
            }

            // Use current user's discovery preference if not specified in query params
            if (string.IsNullOrEmpty(userParams.DiscoveryPreference) && currentUser != null)
            {
                userParams.DiscoveryPreference = currentUser.DiscoveryPreference ?? "balanced";
            }

            var users = await _uow.UserRepository.GetMembersAsync(userParams);

            Response.AddPaginationHeader(new PaginationHeader(users.CurrentPage, users.PageSize, users.TotalCount, users.TotalPage));

            return Ok(users);
        }

        [HttpGet("{username}")]
        public async Task<ActionResult<MemberDto>> GetUser(string username)
        {
           var currentUsername = User.GetUsername();
            return await _uow.UserRepository.GetMemberAsync(username,
                isCurrentUser: currentUsername == username
            );
        }

        [HttpPut]
        public async Task<ActionResult> UpdateUser(MemberUpdateDto memberUpdateDto)
        {
            var user = await _uow.UserRepository.GetUserByUsernameAsync(User.GetUsername());

            if(user == null) return NotFound();

            // Check if email is being changed and if the new email already exists
            if (!string.IsNullOrEmpty(memberUpdateDto.Email) && 
                !memberUpdateDto.Email.Equals(user.Email, StringComparison.OrdinalIgnoreCase))
            {
                var normalizedEmail = memberUpdateDto.Email.ToLower().Trim();
                var existingUserWithEmail = await _userManager.FindByEmailAsync(normalizedEmail);
                
                if (existingUserWithEmail != null && existingUserWithEmail.Id != user.Id)
                {
                    return BadRequest(new { 
                        message = "This email address is already registered. Please try a different email.",
                        code = "EMAIL_ALREADY_EXISTS"
                    });
                }
            }

            _mapper.Map(memberUpdateDto, user);

            if(await _uow.Complete()) return NoContent();

            return BadRequest(new { message = "Failed to update user. Please try again." });
        }

        [HttpPost("add-photo")]
        public async Task<ActionResult<PhotoDto>> AddPhoto(IFormFile file)
        {
            // Use GetUserWithAllPhotosAsync to include unapproved photos
            var user = await _uow.UserRepository.GetUserWithAllPhotosAsync(User.GetUsername());

            if(user == null) return NotFound();

            var result = await _photoService.AddPhotoAsync(file);

            if(result.Error != null) return BadRequest(result.Error.Message);

            // Create photo with initial pending status
            var photo = new Photo
            {
                Url = result.SecureUrl.AbsoluteUri,
                PublicId = result.PublicId,
                DateAdded = DateTime.UtcNow,
                VerificationStatus = "pending",
                IsApproved = false
            };

            // If user has face verification, attempt automatic verification
            var fullUser = await _userManager.FindByNameAsync(User.GetUsername());
            _logger.LogInformation("Photo upload: Checking face verification for user. IsFaceVerified={IsFaceVerified}, HasEmbedding={HasEmbedding}",
                fullUser?.IsFaceVerified ?? false, 
                !string.IsNullOrEmpty(fullUser?.FaceEmbedding));
                
            if (fullUser != null && fullUser.IsFaceVerified && !string.IsNullOrEmpty(fullUser.FaceEmbedding))
            {
                try
                {
                    _logger.LogInformation("User has face verification. Attempting auto-approval...");
                    
                    // Download the uploaded photo and convert to base64 for comparison
                    using var httpClient = new HttpClient();
                    var imageBytes = await httpClient.GetByteArrayAsync(result.SecureUrl.AbsoluteUri);
                    var imageBase64 = Convert.ToBase64String(imageBytes);
                    _logger.LogInformation("Downloaded photo for comparison. Size: {Size} bytes", imageBytes.Length);

                    // Get reference embedding (stored as double precision)
                    var referenceEmbedding = JsonSerializer.Deserialize<List<double>>(fullUser.FaceEmbedding);
                    _logger.LogInformation("Reference embedding loaded. Dimension: {Dim}", referenceEmbedding?.Count ?? 0);
                    
                    var compareResult = await _faceService.CompareWithEmbeddingAsync(referenceEmbedding, imageBase64);
                    _logger.LogInformation("Comparison result: Success={Success}, Similarity={Similarity}, Action={Action}", 
                        compareResult.Success, compareResult.Similarity, compareResult.Action);

                    if (compareResult.Success)
                    {
                        photo.FaceSimilarityScore = compareResult.Similarity;
                        photo.HasFaceDetected = true;

                        // Trust the Python service's action decision
                        _logger.LogInformation("Python service action: {Action}, Similarity: {Similarity}", 
                            compareResult.Action, compareResult.Similarity);
                        
                        if (compareResult.Action == "auto_approve")
                        {
                            photo.IsApproved = true;
                            photo.VerificationStatus = "auto_approved";
                            _logger.LogInformation("Photo AUTO-APPROVED by Python service! Similarity: {Similarity}", 
                                compareResult.Similarity);
                        }
                        else if (compareResult.Action == "auto_reject")
                        {
                            photo.IsApproved = false;
                            photo.VerificationStatus = "auto_rejected";
                            _logger.LogInformation("Photo AUTO-REJECTED by Python service");
                        }
                        else
                        {
                            photo.IsApproved = false;
                            photo.VerificationStatus = "manual_review";
                            _logger.LogInformation("Photo sent for MANUAL REVIEW. Similarity: {Similarity}", 
                                compareResult.Similarity);
                        }
                    }
                    else
                    {
                        // Face service unavailable or comparison failed - send to manual review
                        photo.VerificationStatus = "manual_review";
                        _logger.LogWarning("Face comparison failed. Error: {Error}", compareResult.Error);
                    }
                }
                catch (Exception ex)
                {
                    // If face verification fails, still allow upload but send to manual review
                    photo.VerificationStatus = "manual_review";
                    _logger.LogError(ex, "Exception during face comparison. Sending to manual review.");
                }
            }
            else
            {
                // User hasn't completed face verification - send to manual review
                photo.VerificationStatus = "manual_review";
                _logger.LogInformation("User has NOT completed face verification. Sending to manual review.");
            }

            user.Photos.Add(photo);

            if( await _uow.Complete() == true) 
            {
                var photoDto = _mapper.Map<PhotoDto>(photo);
                return CreatedAtAction(
                    nameof(GetUser), 
                    new {username = user.UserName},
                    photoDto
                );
            }

            return BadRequest("There was a problem adding the photo.");
        }

        [HttpPut("set-main-photo/{photoId}")]
        public async Task<ActionResult> SetMainPhoto(int photoId)
        {
            // Use GetUserWithAllPhotosAsync to include unapproved photos
            var user = await _uow.UserRepository.GetUserWithAllPhotosAsync(User.GetUsername());

            if(user == null) return NotFound();

            var photo = user.Photos.FirstOrDefault(x => x.Id == photoId);

            if(photo == null) return NotFound();

            if(photo.IsMain) return BadRequest("This is already your main photo.");

            var currentMain = user.Photos.FirstOrDefault(x => x.IsMain);

            if(currentMain != null) currentMain.IsMain = false;

            photo.IsMain = true;

            if(await _uow.Complete()) return NoContent();

            return BadRequest("Problem setting the main photo.");
        }

        [HttpDelete("delete-photo/{photoId:int}")]
        public async Task<ActionResult> DeletePhoto(int photoId)
        {
            // Use GetUserWithAllPhotosAsync to include unapproved photos
            var user = await
            _uow.UserRepository.GetUserWithAllPhotosAsync(User.GetUsername());
            if (user == null) return BadRequest("User not found");
            
            // Find photo in user's photos (including unapproved)
            var photo = user.Photos.FirstOrDefault(p => p.Id == photoId);
            if (photo == null || photo.IsMain) return BadRequest("This photo cannot be deleted");
            if (photo.PublicId != null)
            {
                var result = await _photoService.DeletePhotoAsync(photo.PublicId);
                if (result.Error != null) return BadRequest(result.Error.Message);
            }
            user.Photos.Remove(photo);
            if (await _uow.Complete()) return Ok();
            return BadRequest("Problem deleting photo");
        }

        [HttpPut("smart-photos")]
        public async Task<ActionResult> UpdateSmartPhotos([FromBody] bool enabled)
        {
            var user = await _uow.UserRepository.GetUserByUsernameAsync(User.GetUsername());
            if (user == null) return NotFound();

            user.SmartPhotosEnabled = enabled;
            
            if (await _uow.Complete()) return NoContent();
            return BadRequest("Failed to update Smart Photos setting.");
        }

        [HttpPost("analyze-photos")]
        public async Task<ActionResult> AnalyzePhotos()
        {
            var user = await _uow.UserRepository.GetUserByUsernameAsync(User.GetUsername());
            if (user == null) return NotFound();

            if (user.Photos == null || user.Photos.Count < 2)
            {
                return BadRequest("You need at least 2 photos to analyze.");
            }

            // TODO: Call Python backend to analyze photos using Gemini Vision API
            // For now, return a placeholder response
            // The actual implementation would:
            // 1. Send photo URLs to Python backend
            // 2. Python backend uses Gemini Vision API to analyze each photo
            // 3. Rank photos by quality, composition, attractiveness
            // 4. Return ranked list
            // 5. Automatically set best photo as main if SmartPhotosEnabled is true

            return Ok(new { 
                message = "Photo analysis feature coming soon. For now, manually select your best photo.",
                photos = user.Photos.Select(p => new { p.Id, p.Url, p.IsMain }).ToList()
            });
        }

        [HttpPost("block/{username}")]
        public async Task<ActionResult> BlockUser(string username)
        {
            var currentUsername = User.GetUsername();
            var currentUser = await _uow.UserRepository.GetUserByUsernameAsync(currentUsername);
            var userToBlock = await _uow.UserRepository.GetUserByUsernameAsync(username);

            if(userToBlock == null) 
                return NotFound("User not found.");

            if(currentUser == null)
                return Unauthorized();

            if(currentUser.UserName == username)
                return BadRequest("You cannot block yourself.");

            // Check if already blocked
            var isAlreadyBlocked = await _uow.BlockRepository.IsBlockedAsync(currentUser.Id, userToBlock.Id);
            if (isAlreadyBlocked)
                return Ok(new { message = "User is already blocked." });

            // Store block relationship in database
            var result = await _uow.BlockRepository.BlockUserAsync(currentUser.Id, userToBlock.Id);
            
            if (!result)
                return BadRequest("Failed to block user.");

            if (!await _uow.Complete())
                return BadRequest("Failed to save changes.");

            return Ok(new { message = "User blocked successfully." });
        }

        [HttpDelete("block/{username}")]
        public async Task<ActionResult> UnblockUser(string username)
        {
            var currentUsername = User.GetUsername();
            var currentUser = await _uow.UserRepository.GetUserByUsernameAsync(currentUsername);
            var userToUnblock = await _uow.UserRepository.GetUserByUsernameAsync(username);

            if(userToUnblock == null) 
                return NotFound("User not found.");

            if(currentUser == null)
                return Unauthorized();

            // Remove block relationship
            var result = await _uow.BlockRepository.UnblockUserAsync(currentUser.Id, userToUnblock.Id);
            
            if (!result)
                return BadRequest("User is not blocked or failed to unblock.");

            if (!await _uow.Complete())
                return BadRequest("Failed to save changes.");

            return Ok(new { message = "User unblocked successfully." });
        }

        [HttpPost("report/{username}")]
        public async Task<ActionResult> ReportUser(string username, [FromForm] string reason, [FromForm] string description, IFormFile screenshot)
        {
            var currentUsername = User.GetUsername();
            var currentUser = await _uow.UserRepository.GetUserByUsernameAsync(currentUsername);
            var userToReport = await _uow.UserRepository.GetUserByUsernameAsync(username);

            if(userToReport == null) 
                return NotFound("User not found.");

            if(currentUser == null)
                return Unauthorized();

            if(currentUser.UserName == username)
                return BadRequest("You cannot report yourself.");

            if(string.IsNullOrWhiteSpace(reason))
                return BadRequest("Report reason is required.");

            string screenshotUrl = null;
            string screenshotPublicId = null;

            // Upload screenshot if provided
            if (screenshot != null)
            {
                var uploadResult = await _photoService.AddPhotoAsync(screenshot);
                if (uploadResult.Error == null)
                {
                    screenshotUrl = uploadResult.SecureUrl.AbsoluteUri;
                    screenshotPublicId = uploadResult.PublicId;
                }
            }

            // Store report in database
            var report = await _uow.ReportRepository.CreateReportAsync(
                currentUser.Id,
                userToReport.Id,
                reason,
                description ?? "",
                screenshotUrl,
                screenshotPublicId
            );

            if(report == null)
                return BadRequest("Failed to create report.");

            return Ok(new { message = "User reported successfully. We'll review this profile." });
        }

        [HttpPost("hide/{username}")]
        public async Task<ActionResult> HideUser(string username)
        {
            var currentUsername = User.GetUsername();
            var currentUser = await _uow.UserRepository.GetUserByUsernameAsync(currentUsername);
            var userToHide = await _uow.UserRepository.GetUserByUsernameAsync(username);

            if(userToHide == null) 
                return NotFound("User not found.");

            if(currentUser == null)
                return Unauthorized();

            if(currentUser.UserName == username)
                return BadRequest("You cannot hide yourself.");

            // Check if already hidden
            var isAlreadyHidden = await _uow.BlockRepository.IsHiddenAsync(currentUser.Id, userToHide.Id);
            if (isAlreadyHidden)
                return Ok(new { message = "User is already hidden." });

            // Store hide relationship in database
            var result = await _uow.BlockRepository.HideUserAsync(currentUser.Id, userToHide.Id);
            
            if (!result)
                return BadRequest("Failed to hide user.");

            if (!await _uow.Complete())
                return BadRequest("Failed to save changes.");

            return Ok(new { message = "User hidden successfully." });
        }

        [HttpDelete("hide/{username}")]
        public async Task<ActionResult> UnhideUser(string username)
        {
            var currentUsername = User.GetUsername();
            var currentUser = await _uow.UserRepository.GetUserByUsernameAsync(currentUsername);
            var userToUnhide = await _uow.UserRepository.GetUserByUsernameAsync(username);

            if(userToUnhide == null) 
                return NotFound("User not found.");

            if(currentUser == null)
                return Unauthorized();

            // Remove hide relationship
            var result = await _uow.BlockRepository.UnhideUserAsync(currentUser.Id, userToUnhide.Id);
            
            if (!result)
                return BadRequest("User is not hidden or failed to unhide.");

            if (!await _uow.Complete())
                return BadRequest("Failed to save changes.");

            return Ok(new { message = "User unhidden successfully." });
        }

        [HttpGet("blocked")]
        public async Task<ActionResult> GetBlockedUsers()
        {
            var currentUsername = User.GetUsername();
            var currentUser = await _uow.UserRepository.GetUserByUsernameAsync(currentUsername);

            if(currentUser == null)
                return Unauthorized();

            var blockedUsers = await _uow.BlockRepository.GetBlockedUsersAsync(currentUser.Id);
            
            var blockedUserDtos = blockedUsers.Select(ub => new
            {
                username = ub.BlockedUser.UserName,
                knownAs = ub.BlockedUser.KnownAs,
                photoUrl = ub.BlockedUser.Photos.FirstOrDefault(p => p.IsMain && p.IsApproved)?.Url,
                blockedAt = ub.CreatedAt
            }).ToList();

            return Ok(blockedUserDtos);
        }

        [HttpGet("notification-preferences")]
        public async Task<ActionResult<NotificationPreferencesDto>> GetNotificationPreferences()
        {
            var currentUsername = User.GetUsername();
            var user = await _uow.UserRepository.GetUserByUsernameAsync(currentUsername);

            if (user == null)
                return Unauthorized();

            var preferences = new NotificationPreferencesDto
            {
                ThemePreference = user.ThemePreference ?? "system"
            };

            // Deserialize email notifications
            if (!string.IsNullOrEmpty(user.EmailNotificationsJson))
            {
                try
                {
                    preferences.EmailNotifications = System.Text.Json.JsonSerializer.Deserialize<EmailNotificationPreferencesDto>(user.EmailNotificationsJson);
                }
                catch
                {
                    preferences.EmailNotifications = new EmailNotificationPreferencesDto();
                }
            }
            else
            {
                preferences.EmailNotifications = new EmailNotificationPreferencesDto();
            }

            // Deserialize push notifications
            if (!string.IsNullOrEmpty(user.PushNotificationsJson))
            {
                try
                {
                    preferences.PushNotifications = System.Text.Json.JsonSerializer.Deserialize<PushNotificationPreferencesDto>(user.PushNotificationsJson);
                }
                catch
                {
                    preferences.PushNotifications = new PushNotificationPreferencesDto();
                }
            }
            else
            {
                preferences.PushNotifications = new PushNotificationPreferencesDto();
            }

            return Ok(preferences);
        }

        [HttpPut("notification-preferences")]
        public async Task<ActionResult> UpdateNotificationPreferences(NotificationPreferencesDto preferences)
        {
            try
            {
                var currentUsername = User.GetUsername();
                var user = await _uow.UserRepository.GetUserByUsernameAsync(currentUsername);

                if (user == null)
                    return Unauthorized();

                // Serialize email notifications
                if (preferences.EmailNotifications != null)
                {
                    user.EmailNotificationsJson = System.Text.Json.JsonSerializer.Serialize(preferences.EmailNotifications);
                }

                // Serialize push notifications
                if (preferences.PushNotifications != null)
                {
                    user.PushNotificationsJson = System.Text.Json.JsonSerializer.Serialize(preferences.PushNotifications);
                }

                // Update theme preference
                if (!string.IsNullOrEmpty(preferences.ThemePreference))
                {
                    user.ThemePreference = preferences.ThemePreference;
                }

                if (await _uow.Complete())
                    return NoContent();

                return BadRequest(new { message = "Failed to update notification preferences. No changes were saved." });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = $"Failed to update notification preferences: {ex.Message}" });
            }
        }

        /// <summary>
        /// Get current user's rejected photos with reasons
        /// </summary>
        [HttpGet("photo-rejections")]
        public async Task<ActionResult<IEnumerable<PhotoRejectionDto>>> GetMyPhotoRejections()
        {
            var currentUsername = User.GetUsername();
            var user = await _userManager.FindByNameAsync(currentUsername);
            if (user == null) return Unauthorized();

            var rejections = await _context.PhotoRejections
                .Where(r => r.AppUserId == user.Id)
                .OrderByDescending(r => r.RejectedAt)
                .Select(r => new PhotoRejectionDto
                {
                    Id = r.Id,
                    ThumbnailUrl = r.ThumbnailUrl,
                    Reason = r.Reason,
                    RejectedAt = r.RejectedAt,
                    IsRead = r.IsRead
                })
                .ToListAsync();

            return Ok(rejections);
        }

        /// <summary>
        /// Mark a rejection as read
        /// </summary>
        [HttpPut("photo-rejections/{rejectionId}/read")]
        public async Task<ActionResult> MarkRejectionAsRead(int rejectionId)
        {
            var currentUsername = User.GetUsername();
            var user = await _userManager.FindByNameAsync(currentUsername);
            if (user == null) return Unauthorized();

            var rejection = await _context.PhotoRejections.FindAsync(rejectionId);
            if (rejection == null) return NotFound();
            
            // Ensure user owns this rejection
            if (rejection.AppUserId != user.Id) return Forbid();
            
            rejection.IsRead = true;
            await _context.SaveChangesAsync();
            return Ok();
        }
    }

    public class ReportUserDto
    {
        public string Reason { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
    }
}
