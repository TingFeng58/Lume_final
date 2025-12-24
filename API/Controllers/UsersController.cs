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

            // DEBUG LOGGING
            Console.WriteLine($"UpdateUser: Received request for {user.UserName}");
            Console.WriteLine($"UpdateUser: Intro='{memberUpdateDto.Introduction}'");
            Console.WriteLine($"UpdateUser: Languages Count={memberUpdateDto.Languages?.Count}");
            Console.WriteLine($"UpdateUser: Passions Count={memberUpdateDto.Passions?.Count}");
            Console.WriteLine($"UpdateUser: SpotifyAnthem='{memberUpdateDto.SpotifyAnthem}'");
            Console.WriteLine($"UpdateUser: SpotifyArtists Count={memberUpdateDto.SpotifyArtists?.Count}");
            Console.WriteLine($"UpdateUser: SpotifyArtistsData Count={memberUpdateDto.SpotifyArtistsData?.Count}");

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


            if(await _uow.Complete()) 
            {
                // Auto-Approval Check
                var userWithMetadata = await _context.Users
                    .Include(u => u.Photos)
                    .Include(u => u.VerificationRequests)
                    .FirstOrDefaultAsync(u => u.Id == user.Id);

                if (userWithMetadata != null)
                {
                    var pendingRequest = userWithMetadata.VerificationRequests
                        .OrderByDescending(r => r.RequestedAt)
                        .FirstOrDefault(r => r.Status == VerificationStatus.Pending);

                    if (pendingRequest != null)
                    {
                        var breakdown = CalculateProfileCompletionForUser(userWithMetadata);
                        var completionPercentage = CalculateCompletionPercentage(userWithMetadata);

                        // Update percentage on request object just in case
                        pendingRequest.CompletionPercentage = completionPercentage;

                        var mainPhoto = userWithMetadata.Photos.FirstOrDefault(p => p.IsMain);
                        var similarityScore = mainPhoto?.FaceSimilarityScore ?? 0;

                        if (completionPercentage >= 100 && 
                            breakdown.MeetsAutoApprovalRequirements && 
                            userWithMetadata.IsFaceVerified)
                        {
                            pendingRequest.Status = VerificationStatus.Approved;
                            pendingRequest.ReviewedAt = DateTime.UtcNow;
                            pendingRequest.ReviewedById = userWithMetadata.Id; // System/Self approval
                            
                            userWithMetadata.IsVerified = true;
                            
                            await _uow.Complete();
                        }
                    }
                }

                return NoContent();
            }

            return BadRequest(new { message = "Failed to update user. Please try again." });
        }
        
        // ... (existing CheckVerificationStatus and helpers) ...

        private int CalculateCompletionPercentage(AppUser user)
        {
            if (user == null) return 0;
            double completed = 0;
            double total = 0;

            // Basic fields (2 items, 1 each) - LookingFor removed as legacy field replaced by RelationshipGoal
            total += 2;
            if (!string.IsNullOrEmpty(user.Introduction)) completed += 1;
            if (!string.IsNullOrEmpty(user.City)) completed += 1;

            string[] fields = new[] {
                user.Height.HasValue && user.Height > 0 ? "height" : null,
                user.RelationshipGoal,
                user.Zodiac,
                user.Education,
                user.FamilyPlans,
                user.PersonalityType,
                user.CommunicationStyle,
                user.LoveStyle,
                user.Pets,
                user.Drinking,
                user.Smoking,
                user.Workout,
                user.DietaryPreference,
                user.SleepingHabits,
                user.JobTitle,
                user.Company,
                user.School
            };

            foreach (var field in fields)
            {
                total += 3;
                if (!string.IsNullOrEmpty(field)) completed += 3;
            }

            total += 3;
            var languages = ParseJsonArrayInternal(user.LanguagesJson);
            if (languages.Count > 0) completed += 3;

            // Passions (worth 15 if >= 2)
            total += 15;
            var passions = ParseJsonArrayInternal(user.PassionsJson);
            if (passions.Count >= 2) completed += 15;

            // Prompts
            total += 3;
            if (!string.IsNullOrEmpty(user.PromptsJson) && user.PromptsJson.Length > 5) 
            {
                completed += 3;
            }

            // Spotify Anthem
            total += 3;
            if (!string.IsNullOrEmpty(user.SpotifyAnthem)) completed += 3;

            // Spotify Artists
            total += 3;
            if (!string.IsNullOrEmpty(user.SpotifyArtistsJson) && user.SpotifyArtistsJson.Length > 2) completed += 3;

            if (total == 0) return 0;
            return (int)Math.Round((completed / total) * 100);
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

        /// <summary>
        /// Get verification status and profile completion breakdown
        /// </summary>
        [HttpGet("verification-status")]
        public async Task<ActionResult<VerificationStatusDto>> GetVerificationStatus()
        {
            var currentUsername = User.GetUsername();
            var user = await _context.Users
                .Include(u => u.Photos)
                .Include(u => u.VerificationRequests)
                .FirstOrDefaultAsync(u => u.UserName == currentUsername);
            
            if (user == null) return Unauthorized();

            var breakdown = CalculateProfileCompletion(user);
            var latestRequest = user.VerificationRequests
                .OrderByDescending(r => r.RequestedAt)
                .FirstOrDefault();

            return Ok(new VerificationStatusDto
            {
                IsVerified = user.IsVerified,
                HasPendingRequest = latestRequest?.Status == VerificationStatus.Pending,
                RequestedAt = latestRequest?.RequestedAt,
                Status = latestRequest?.Status.ToString(),
                RejectionReason = latestRequest?.RejectionReason,
                CompletionPercentage = breakdown.MeetsAutoApprovalRequirements ? 100 : CalculatePercentage(breakdown),
                CompletionBreakdown = breakdown
            });
        }

        /// <summary>
        /// Request verification badge - auto-approves if 100% complete, else sends to admin
        /// </summary>
        [HttpPost("request-verification")]
        public async Task<ActionResult> RequestVerification()
        {
            var currentUsername = User.GetUsername();
            var user = await _context.Users
                .Include(u => u.Photos)
                .Include(u => u.VerificationRequests)
                .FirstOrDefaultAsync(u => u.UserName == currentUsername);
            
            if (user == null) return Unauthorized();

            // Check if already verified
            if (user.IsVerified)
                return BadRequest(new { message = "You are already verified." });

            // Check if there's a pending request
            var pendingRequest = user.VerificationRequests.Any(r => r.Status == VerificationStatus.Pending);
            if (pendingRequest)
                return BadRequest(new { message = "You already have a pending verification request." });

            var breakdown = CalculateProfileCompletion(user);

            // Check minimum requirements
            if (!breakdown.MeetsMinimumRequirements)
                return BadRequest(new { 
                    message = "You don't meet the minimum requirements for verification. Please complete face verification, verify your email (or connect Google), and upload at least one approved photo.",
                    breakdown
                });

            var completionPercentage = breakdown.MeetsAutoApprovalRequirements ? 100 : CalculatePercentage(breakdown);

            var request = new VerificationRequest
            {
                UserId = user.Id,
                RequestedAt = DateTime.UtcNow,
                CompletionPercentage = completionPercentage,
                Status = breakdown.MeetsAutoApprovalRequirements 
                    ? VerificationStatus.Approved 
                    : VerificationStatus.Pending
            };

            // Auto-approve if meets all requirements
            if (breakdown.MeetsAutoApprovalRequirements)
            {
                user.IsVerified = true;
                request.ReviewedAt = DateTime.UtcNow;
            }

            _context.VerificationRequests.Add(request);
            await _context.SaveChangesAsync();

            if (breakdown.MeetsAutoApprovalRequirements)
            {
                return Ok(new { 
                    message = "Congratulations! Your profile has been verified automatically!",
                    isVerified = true,
                    autoApproved = true
                });
            }
            else
            {
                return Ok(new { 
                    message = "Your verification request has been submitted for admin review.",
                    isVerified = false,
                    autoApproved = false
                });
            }
        }

        private ProfileCompletionBreakdown CalculateProfileCompletion(AppUser user)
        {
            var approvedPhotos = user.Photos.Where(p => p.IsApproved).ToList();
            
            // Parse JSON arrays
            var languages = ParseJsonArray(user.LanguagesJson);
            var passions = ParseJsonArray(user.PassionsJson);
            var spotifyArtists = ParseJsonArray(user.SpotifyArtistsJson);

            var breakdown = new ProfileCompletionBreakdown
            {
                // Photos
                ApprovedPhotoCount = approvedPhotos.Count,
                HasMinPhotos = approvedPhotos.Count >= 1,
                HasFullPhotos = approvedPhotos.Count >= 3,
                
                // Identity verification
                EmailVerified = user.EmailConfirmed,
                GoogleConnected = !string.IsNullOrEmpty(user.GoogleId),
                FaceVerified = user.IsFaceVerified,
                
                // About section
                PassionCount = passions.Count,
                HasHeight = user.Height.HasValue && user.Height > 0,
                HasRelationshipGoal = !string.IsNullOrEmpty(user.RelationshipGoal),
                LanguageCount = languages.Count,
                
                // Basics section
                HasZodiac = !string.IsNullOrEmpty(user.Zodiac),
                HasEducation = !string.IsNullOrEmpty(user.Education),
                HasFamilyPlans = !string.IsNullOrEmpty(user.FamilyPlans),
                HasPersonalityType = !string.IsNullOrEmpty(user.PersonalityType),
                HasCommunicationStyle = !string.IsNullOrEmpty(user.CommunicationStyle),
                HasLoveStyle = !string.IsNullOrEmpty(user.LoveStyle),
                
                // Lifestyle section
                HasPets = !string.IsNullOrEmpty(user.Pets),
                HasDrinking = !string.IsNullOrEmpty(user.Drinking),
                HasSmoking = !string.IsNullOrEmpty(user.Smoking),
                HasWorkout = !string.IsNullOrEmpty(user.Workout),
                HasDietaryPreference = !string.IsNullOrEmpty(user.DietaryPreference),
                HasSleepingHabits = !string.IsNullOrEmpty(user.SleepingHabits),
                
                // Work/Education
                HasCity = !string.IsNullOrEmpty(user.City),
                HasJobTitle = !string.IsNullOrEmpty(user.JobTitle),
                HasCompany = !string.IsNullOrEmpty(user.Company),
                HasSchool = !string.IsNullOrEmpty(user.School),
                
                // Music
                HasSpotifyAnthem = !string.IsNullOrEmpty(user.SpotifyAnthem),
                HasSpotifyArtists = !string.IsNullOrEmpty(user.SpotifyArtistsJson) && user.SpotifyArtistsJson.Length > 2
            };

            // Minimum requirements: email/google + face + 1 photo
            breakdown.MeetsMinimumRequirements = 
                (breakdown.EmailVerified || breakdown.GoogleConnected) &&
                breakdown.FaceVerified &&
                breakdown.HasMinPhotos;

            // Auto-approval requirements (100%): all fields complete
            breakdown.MeetsAutoApprovalRequirements = 
                breakdown.HasFullPhotos && // 6+ photos
                (breakdown.EmailVerified || breakdown.GoogleConnected) &&
                breakdown.FaceVerified &&
                breakdown.PassionCount >= 2 &&
                breakdown.HasHeight &&
                breakdown.HasRelationshipGoal &&
                breakdown.LanguageCount >= 1 &&
                // Basics
                breakdown.HasZodiac &&
                breakdown.HasEducation &&
                breakdown.HasFamilyPlans &&
                breakdown.HasPersonalityType &&
                breakdown.HasCommunicationStyle &&
                breakdown.HasLoveStyle &&
                // Lifestyle
                breakdown.HasPets &&
                breakdown.HasDrinking &&
                breakdown.HasSmoking &&
                breakdown.HasWorkout &&
                breakdown.HasDietaryPreference &&
                breakdown.HasSleepingHabits &&
                // Work/Education
                breakdown.HasCity &&
                breakdown.HasJobTitle &&
                breakdown.HasCompany &&
                breakdown.HasSchool &&
                // Music
                breakdown.HasSpotifyAnthem &&
                breakdown.HasSpotifyArtists;

            return breakdown;
        }

        private int CalculatePercentage(ProfileCompletionBreakdown b)
        {
            int completed = 0;
            int total = 24; // Total checkable items

            // Count completed items
            if (b.HasFullPhotos) completed++; else if (b.HasMinPhotos) completed++;
            if (b.EmailVerified || b.GoogleConnected) completed++;
            if (b.FaceVerified) completed++;
            if (b.PassionCount >= 2) completed++;
            if (b.HasHeight) completed++;
            if (b.HasRelationshipGoal) completed++;
            if (b.LanguageCount >= 1) completed++;
            if (b.HasZodiac) completed++;
            if (b.HasEducation) completed++;
            if (b.HasFamilyPlans) completed++;
            if (b.HasPersonalityType) completed++;
            if (b.HasCommunicationStyle) completed++;
            if (b.HasLoveStyle) completed++;
            if (b.HasPets) completed++;
            if (b.HasDrinking) completed++;
            if (b.HasSmoking) completed++;
            if (b.HasWorkout) completed++;
            if (b.HasDietaryPreference) completed++;
            if (b.HasSleepingHabits) completed++;
            if (b.HasCity) completed++;
            if (b.HasJobTitle) completed++;
            if (b.HasCompany) completed++;
            if (b.HasSchool) completed++;
            if (b.HasSpotifyAnthem) completed++;
            if (b.HasSpotifyArtists) completed++;

            return (int)Math.Round((double)completed / total * 100);
        }

        private List<string> ParseJsonArray(string json)
        {
            if (string.IsNullOrEmpty(json)) return new List<string>();
            try
            {
                return JsonSerializer.Deserialize<List<string>>(json) ?? new List<string>();
            }
            catch
            {
                return new List<string>();
            }
        }
        [HttpPost("check-verification-status")]
        public async Task<ActionResult> CheckVerificationStatus()
        {
            var user = await _uow.UserRepository.GetUserByUsernameAsync(User.GetUsername());
            if (user == null) return NotFound();

            // Load verification request
            await _context.Entry(user)
                .Collection(u => u.VerificationRequests)
                .LoadAsync();

            var pendingRequest = user.VerificationRequests
                .OrderByDescending(r => r.RequestedAt)
                .FirstOrDefault(r => r.Status == VerificationStatus.Pending);

            if (pendingRequest == null)
                return BadRequest("No pending verification request found.");

            // Calculate breakdown using the strict logic
            var breakdown = CalculateProfileCompletionForUser(user);

            // Check Face Verification Similarity
            var mainPhoto = user.Photos.FirstOrDefault(p => p.IsMain);
            var similarityScore = mainPhoto?.FaceSimilarityScore ?? 0;
            
            // Auto Approval Logic:
            // 1. Meets all profile completeness requirements (Photos, Bio, Details, Spotify, etc.)
            // 2. Face Identity Verified (Camera)
            // 3. High Similarity Score on Main Photo (> 55%)
            
            if (breakdown.MeetsAutoApprovalRequirements && 
                user.IsFaceVerified)
            {
                pendingRequest.Status = VerificationStatus.Approved;
                pendingRequest.ReviewedAt = DateTime.UtcNow;
                pendingRequest.ReviewedById = user.Id; // System approval
                
                user.IsVerified = true;
                
                await _uow.Complete();
                
                return Ok(new { 
                    approved = true, 
                    message = "Congratulations! Your profile has been auto-verified based on your complete profile and face match." 
                });
            }

            return Ok(new { 
                approved = false, 
                message = "Verification is still pending. Ensure your profile is 100% complete and your photo matches your face.",
                breakdown = breakdown
            });
        }

        private ProfileCompletionBreakdown CalculateProfileCompletionForUser(AppUser user)
        {
            var approvedPhotos = user.Photos.Where(p => p.IsApproved).ToList();
            
            // Handle null JSON fields
            var languages = ParseJsonArrayInternal(user.LanguagesJson);
            var passions = ParseJsonArrayInternal(user.PassionsJson);
            var spotifyArtists = ParseJsonArrayInternal(user.SpotifyArtistsJson);

            var breakdown = new ProfileCompletionBreakdown
            {
                ApprovedPhotoCount = approvedPhotos.Count,
                HasMinPhotos = approvedPhotos.Count >= 1,
                HasFullPhotos = approvedPhotos.Count >= 3, // Requirements: 3+ photos
                EmailVerified = user.EmailConfirmed,
                GoogleConnected = !string.IsNullOrEmpty(user.GoogleId),
                FaceVerified = user.IsFaceVerified,
                PassionCount = passions.Count,
                HasHeight = user.Height.HasValue && user.Height > 0,
                HasRelationshipGoal = !string.IsNullOrEmpty(user.RelationshipGoal),
                LanguageCount = languages.Count,
                HasZodiac = !string.IsNullOrEmpty(user.Zodiac),
                HasEducation = !string.IsNullOrEmpty(user.Education),
                HasFamilyPlans = !string.IsNullOrEmpty(user.FamilyPlans),
                HasPersonalityType = !string.IsNullOrEmpty(user.PersonalityType),
                HasCommunicationStyle = !string.IsNullOrEmpty(user.CommunicationStyle),
                HasLoveStyle = !string.IsNullOrEmpty(user.LoveStyle),
                HasPets = !string.IsNullOrEmpty(user.Pets),
                HasDrinking = !string.IsNullOrEmpty(user.Drinking),
                HasSmoking = !string.IsNullOrEmpty(user.Smoking),
                HasWorkout = !string.IsNullOrEmpty(user.Workout),
                HasDietaryPreference = !string.IsNullOrEmpty(user.DietaryPreference),
                HasSleepingHabits = !string.IsNullOrEmpty(user.SleepingHabits),
                HasCity = !string.IsNullOrEmpty(user.City),
                HasJobTitle = !string.IsNullOrEmpty(user.JobTitle),
                HasCompany = !string.IsNullOrEmpty(user.Company),
                HasSchool = !string.IsNullOrEmpty(user.School),
                HasSpotifyAnthem = !string.IsNullOrEmpty(user.SpotifyAnthem),
                HasSpotifyArtists = !string.IsNullOrEmpty(user.SpotifyArtistsJson) && user.SpotifyArtistsJson.Length > 2
            };

            // Minimum requirements: email/google + face + 1 photo
            breakdown.MeetsMinimumRequirements = 
                (breakdown.EmailVerified || breakdown.GoogleConnected) &&
                breakdown.FaceVerified &&
                breakdown.HasMinPhotos;

            // Auto-approval requirements (100%): all fields complete
            breakdown.MeetsAutoApprovalRequirements = 
                breakdown.HasFullPhotos && // 6+ photos
                (breakdown.EmailVerified || breakdown.GoogleConnected) &&
                breakdown.FaceVerified &&
                breakdown.PassionCount >= 2 &&
                breakdown.HasHeight &&
                breakdown.HasRelationshipGoal &&
                breakdown.LanguageCount >= 1 &&
                // Basics
                breakdown.HasZodiac &&
                breakdown.HasEducation &&
                breakdown.HasFamilyPlans &&
                breakdown.HasPersonalityType &&
                breakdown.HasCommunicationStyle &&
                breakdown.HasLoveStyle &&
                // Lifestyle
                breakdown.HasPets &&
                breakdown.HasDrinking &&
                breakdown.HasSmoking &&
                breakdown.HasWorkout &&
                breakdown.HasDietaryPreference &&
                breakdown.HasSleepingHabits &&
                // Work/Education
                breakdown.HasCity &&
                breakdown.HasJobTitle &&
                breakdown.HasCompany &&
                breakdown.HasSchool &&
                // Music
                breakdown.HasSpotifyAnthem &&
                breakdown.HasSpotifyArtists;

            if (!breakdown.MeetsAutoApprovalRequirements)
            {
                Console.WriteLine("Auto-Approval Failed. Missing:");
                if (!breakdown.HasFullPhotos) Console.WriteLine("- HasFullPhotos (Needs 3+ approved)");
                if (!(breakdown.EmailVerified || breakdown.GoogleConnected)) Console.WriteLine("- Email/Google Verified");
                if (!breakdown.FaceVerified) Console.WriteLine("- Face Verified");
                if (breakdown.PassionCount < 2) Console.WriteLine("- Passions >= 2");
                if (!breakdown.HasHeight) Console.WriteLine("- Height");
                if (!breakdown.HasRelationshipGoal) Console.WriteLine("- RelationshipGoal");
                if (breakdown.LanguageCount < 1) Console.WriteLine("- Language >= 1");
                if (!breakdown.HasZodiac) Console.WriteLine("- Zodiac");
                if (!breakdown.HasEducation) Console.WriteLine("- Education");
                if (!breakdown.HasFamilyPlans) Console.WriteLine("- FamilyPlans");
                if (!breakdown.HasPersonalityType) Console.WriteLine("- PersonalityType");
                if (!breakdown.HasCommunicationStyle) Console.WriteLine("- CommunicationStyle");
                if (!breakdown.HasLoveStyle) Console.WriteLine("- LoveStyle");
                if (!breakdown.HasPets) Console.WriteLine("- Pets");
                if (!breakdown.HasDrinking) Console.WriteLine("- Drinking");
                if (!breakdown.HasSmoking) Console.WriteLine("- Smoking");
                if (!breakdown.HasWorkout) Console.WriteLine("- Workout");
                if (!breakdown.HasDietaryPreference) Console.WriteLine("- DietaryPreference");
                if (!breakdown.HasSleepingHabits) Console.WriteLine("- SleepingHabits");
                if (!breakdown.HasCity) Console.WriteLine("- City");
                if (!breakdown.HasJobTitle) Console.WriteLine("- JobTitle");
                if (!breakdown.HasCompany) Console.WriteLine("- Company");
                if (!breakdown.HasSchool) Console.WriteLine("- School");
                if (!breakdown.HasSpotifyAnthem) Console.WriteLine("- SpotifyAnthem");
                if (!breakdown.HasSpotifyArtists) Console.WriteLine("- SpotifyArtists");
            }

            return breakdown;
        }

        private List<string> ParseJsonArrayInternal(string json)
        {
            if (string.IsNullOrEmpty(json)) return new List<string>();
            try
            {
                return JsonSerializer.Deserialize<List<string>>(json) ?? new List<string>();
            }
            catch
            {
                return new List<string>();
            }
        }

    }

    public class ReportUserDto
    {
        public string Reason { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
    }
}
