using API.DTOs;
using API.Entities;
using API.Extensions;
using API.Interfaces;
using API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace API.Controllers
{
    public class AdminController : BaseApiController
    {
        private readonly UserManager<AppUser> _userManager;
        private readonly IUnitOfWork _uow;
        private readonly IPhotoService _photoService;
        private readonly Data.DataContext _context;

        public AdminController(UserManager<AppUser> userManager, IUnitOfWork uow, IPhotoService photoService, Data.DataContext context)
        {
            _userManager = userManager;
            _uow = uow;
            _photoService = photoService;
            _context = context;
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpGet("users-with-roles")]
        public async Task<ActionResult> GetUsersWithRoles()
        {
            var users = await _userManager.Users
                .OrderBy(u => u.UserName)
                .Select(u => new
                {
                    u.Id,
                    Username = u.UserName,
                    Roles = u.UserRoles.Select(r => r.Role.Name).ToList()
                })
                .ToListAsync();

            return Ok(users);
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPost("edit-roles/{username}")]
        public async Task<ActionResult> EditRoles(string username, [FromQuery]string roles)
        {
            if(string.IsNullOrEmpty(roles)) return BadRequest("You must select at least one role");

            var selectedRoles = roles.Split(",").ToArray();

            var user = await _userManager.FindByNameAsync(username);

            if(user == null) return NotFound();

            var userRoles = await _userManager.GetRolesAsync(user);

            var result = await _userManager.AddToRolesAsync(user, selectedRoles.Except(userRoles));

            if(!result.Succeeded) return BadRequest("Failed to add to roles.");

            result = await _userManager.RemoveFromRolesAsync(user, userRoles.Except(selectedRoles));

            if(!result.Succeeded) return BadRequest("Failed to remove from roles.");

            return Ok(await _userManager.GetRolesAsync(user));
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpGet("photos-to-moderate")]
        public async Task<ActionResult> GetPhotosForModeration()
        {
            var photos = await _uow.PhotoRepository.GetUnapprovedPhotos();

            return Ok(photos);
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPost("approve-photo/{photoId}")]
        public async Task<ActionResult> ApprovePhoto(int photoId)
        {
            var photo = await _uow.PhotoRepository.GetPhotoById(photoId);
            if (photo == null) return BadRequest("Could not get photo from db");
            photo.IsApproved = true;
            var user = await _uow.UserRepository.GetUserByPhotoId(photoId);
            if (user == null) return BadRequest("Could not get user from db");
            if (!user.Photos.Any(x => x.IsMain)) photo.IsMain = true;
            await _uow.Complete();
            return Ok();
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPost("reject-photo/{photoId}")]
        public async Task<ActionResult> RejectPhoto(int photoId, [FromBody] RejectPhotoDto rejectDto)
        {
            var photo = await _uow.PhotoRepository.GetPhotoById(photoId);
            if (photo == null) return BadRequest("Could not get photo from db");
            
            // Store rejection record before deleting
            var rejection = new PhotoRejection
            {
                AppUserId = photo.AppUserId,
                ThumbnailUrl = photo.Url, // Store URL before deletion
                Reason = rejectDto?.Reason ?? "Photo rejected by admin",
                RejectedBy = User.GetUsername(),
                RejectedAt = DateTime.UtcNow,
                IsRead = false
            };
            _context.PhotoRejections.Add(rejection);
            
            // Delete the photo from cloud storage
            if (photo.PublicId != null)
            {
                var result = await _photoService.DeletePhotoAsync(photo.PublicId);
                if (result.Result == "ok")
                {
                    _uow.PhotoRepository.RemovePhoto(photo);
                }
            }
            else
            {
                _uow.PhotoRepository.RemovePhoto(photo);
            }
            await _uow.Complete();
            return Ok(new { message = "Photo rejected", reason = rejection.Reason });
        }

        /// <summary>
        /// Get photo rejections for a user (for user notification)
        /// </summary>
        [HttpGet("photo-rejections/{username}")]
        public async Task<ActionResult<IEnumerable<PhotoRejectionDto>>> GetUserPhotoRejections(string username)
        {
            var user = await _userManager.FindByNameAsync(username);
            if (user == null) return NotFound();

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
        /// Mark rejection as read
        /// </summary>
        [HttpPut("photo-rejections/{rejectionId}/read")]
        public async Task<ActionResult> MarkRejectionAsRead(int rejectionId)
        {
            var rejection = await _context.PhotoRejections.FindAsync(rejectionId);
            if (rejection == null) return NotFound();
            
            rejection.IsRead = true;
            await _context.SaveChangesAsync();
            return Ok();
        }

        // Dashboard Endpoints
        [Authorize(Policy = "RequireAdminRole")]
        [HttpGet("dashboard/stats")]
        public async Task<ActionResult<DashboardStatsDto>> GetDashboardStats()
        {
            var totalUsers = await _userManager.Users.CountAsync();
            var pendingPhotos = await _uow.PhotoRepository.GetUnapprovedPhotos();
            var pendingPhotosCount = pendingPhotos.Count();
            
            // Count new matches (users who liked each other) - simplified count
            var newMatches = 0; // In production, count mutual likes created in last 24 hours
            
            var pendingReports = await _uow.ReportRepository.GetReportsAsync("Pending");
            var pendingReportsCount = pendingReports.Count();
            
            var allReports = await _uow.ReportRepository.GetReportsAsync(null);
            var allReportsList = allReports.ToList();
            var resolvedReports = allReportsList.Count(r => r.Status == "Resolved");

            // Count pending verification requests
            var pendingVerifications = await _context.VerificationRequests
                .CountAsync(r => r.Status == VerificationStatus.Pending);

            return Ok(new DashboardStatsDto
            {
                TotalUsers = totalUsers,
                PendingPhotos = pendingPhotosCount,
                NewMatches = newMatches,
                PendingReports = pendingReportsCount,
                TotalReports = allReportsList.Count,
                ResolvedReports = resolvedReports,
                PendingVerifications = pendingVerifications
            });
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpGet("dashboard/activity")]
        public async Task<ActionResult<IEnumerable<UserActivityDto>>> GetRecentActivity()
        {
            var activities = new List<UserActivityDto>();
            var yesterday = DateTime.UtcNow.AddDays(-1);

            // Recent photo uploads (unapproved) - order by UploadedAt descending (most recent first)
            var recentPhotos = (await _uow.PhotoRepository.GetUnapprovedPhotos())
                .OrderByDescending(p => p.UploadedAt ?? DateTime.MinValue) // Order by upload date, most recent first
                .Take(5)
                .ToList();
            
            foreach(var photo in recentPhotos)
            {
                // Use UploadedAt from the photo and ensure it's treated as UTC
                var uploadDate = photo.UploadedAt ?? DateTime.UtcNow;
                activities.Add(new UserActivityDto
                {
                    ActivityType = "PhotoUpload",
                    Username = photo.Username,
                    Description = $"{photo.Username} uploaded a new photo",
                    Created = new DateTimeOffset(DateTime.SpecifyKind(uploadDate, DateTimeKind.Utc)),
                    Icon = "fas fa-image"
                });
            }

            // Recent user registrations
            var recentUsers = await _userManager.Users
                .Where(u => u.Created >= yesterday)
                .OrderByDescending(u => u.Created)
                .Take(5)
                .ToListAsync();

            foreach(var user in recentUsers)
            {
                activities.Add(new UserActivityDto
                {
                    ActivityType = "UserRegistered",
                    Username = user.UserName,
                    Description = $"{user.UserName} joined the platform",
                    Created = new DateTimeOffset(DateTime.SpecifyKind(user.Created, DateTimeKind.Utc)),
                    Icon = "fas fa-user-plus"
                });
            }

            // Recent reports
            var recentReports = (await _uow.ReportRepository.GetReportsAsync("Pending"))
                .Take(5)
                .ToList();

            foreach(var report in recentReports)
            {
                activities.Add(new UserActivityDto
                {
                    Id = report.Id,
                    ActivityType = "ReportCreated",
                    Username = report.ReportedUserUsername,
                    Description = $"{report.ReporterUsername} reported {report.ReportedUserUsername}",
                    Created = new DateTimeOffset(DateTime.SpecifyKind(report.Created, DateTimeKind.Utc)),
                    Icon = "fas fa-flag",
                    ReferenceId = report.Id
                });
            }

            // Recent unsuspend requests (pending only)
            var pendingUnsuspendRequests = await _uow.UnsuspendRequestRepository.GetPendingRequestsAsync();
            
            foreach(var request in pendingUnsuspendRequests)
            {
                activities.Add(new UserActivityDto
                {
                    Id = request.Id,
                    ActivityType = "UnsuspendRequest",
                    Username = request.Username,
                    Description = $"{request.Username} requested account unsuspension",
                    Created = new DateTimeOffset(DateTime.SpecifyKind(request.RequestedAt, DateTimeKind.Utc)),
                    Icon = "fas fa-unlock",
                    ReferenceId = request.Id,
                    Metadata = new
                    {
                        reason = request.Reason,
                        userId = request.UserId,
                        suspendedUntil = request.SuspendedUntil,
                        suspensionReason = request.SuspensionReason
                    }
                });
            }

            return Ok(activities.OrderByDescending(a => a.Created).Take(10));
        }

        // User Management Endpoints
        [Authorize(Policy = "RequireAdminRole")]
        [HttpGet("users")]
        public async Task<ActionResult> GetUsers([FromQuery] string search = null, [FromQuery] string status = null, [FromQuery] string role = null)
        {
            var query = _userManager.Users.AsQueryable();

            if (!string.IsNullOrEmpty(search))
            {
                query = query.Where(u => u.UserName.Contains(search) || u.Email.Contains(search));
            }

            if (!string.IsNullOrEmpty(status))
            {
                var userStatus = Enum.Parse<UserStatus>(status, true);
                query = query.Where(u => u.Status == userStatus);
            }

            if (!string.IsNullOrEmpty(role))
            {
                query = query.Where(u => u.UserRoles.Any(ur => ur.Role.Name == role));
            }

            var users = await query
                .Select(u => new
                {
                    u.Id,
                    Username = u.UserName,
                    u.Email,
                    u.KnownAs,
                    u.IsVerified,
                    Status = u.Status.ToString(),
                    Roles = u.UserRoles.Select(r => r.Role.Name).ToList(),
                    u.Created,
                    PhotoUrl = u.Photos.FirstOrDefault(p => p.IsMain && p.IsApproved).Url
                })
                .ToListAsync();

            return Ok(users);
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPut("users/{username}/verify")]
        public async Task<ActionResult> ToggleUserVerification(string username)
        {
            var user = await _userManager.FindByNameAsync(username);
            if (user == null) return NotFound();

            user.IsVerified = !user.IsVerified;
            var result = await _userManager.UpdateAsync(user);

            if (!result.Succeeded) return BadRequest("Failed to update verification status.");

            return Ok(new { IsVerified = user.IsVerified });
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPut("users/{username}/suspend")]
        public async Task<ActionResult> SuspendUser(string username, [FromBody] SuspendUserDto suspendDto)
        {
            var user = await _userManager.FindByNameAsync(username);
            if (user == null) return NotFound();

            user.Status = UserStatus.Suspended;
            
            // Set suspension duration (default 7 days if not specified)
            var days = suspendDto?.Days ?? 7;
            user.SuspendedUntil = DateTime.UtcNow.AddDays(days);
            user.SuspensionReason = suspendDto?.Reason ?? "Account suspended by administrator";

            var result = await _userManager.UpdateAsync(user);

            if (!result.Succeeded) return BadRequest("Failed to suspend user.");

            return Ok(new 
            { 
                Status = user.Status.ToString(),
                SuspendedUntil = user.SuspendedUntil,
                SuspensionReason = user.SuspensionReason
            });
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPut("users/{username}/ban")]
        public async Task<ActionResult> BanUser(string username)
        {
            var user = await _userManager.FindByNameAsync(username);
            if (user == null) return NotFound();

            user.Status = UserStatus.Banned;
            var result = await _userManager.UpdateAsync(user);

            if (!result.Succeeded) return BadRequest("Failed to ban user.");

            return Ok(new { Status = user.Status.ToString() });
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPut("users/{username}/activate")]
        public async Task<ActionResult> ActivateUser(string username)
        {
            var user = await _userManager.FindByNameAsync(username);
            if (user == null) return NotFound();

            user.Status = UserStatus.Active;
            user.SuspendedUntil = null;
            user.SuspensionReason = null;
            
            var result = await _userManager.UpdateAsync(user);

            if (!result.Succeeded) return BadRequest("Failed to activate user.");

            return Ok(new { Status = user.Status.ToString() });
        }

        // Reports Endpoints
        [Authorize(Policy = "RequireAdminRole")]
        [HttpGet("reports")]
        public async Task<ActionResult<IEnumerable<ReportDto>>> GetReports([FromQuery] string status = null)
        {
            var reports = await _uow.ReportRepository.GetReportsAsync(status);
            return Ok(reports);
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpGet("reports/{id}")]
        public async Task<ActionResult<ReportDto>> GetReport(int id)
        {
            var report = await _uow.ReportRepository.GetReportByIdAsync(id);
            if (report == null) return NotFound();

            return Ok(report);
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPut("reports/{id}/resolve")]
        public async Task<ActionResult> ResolveReport(int id)
        {
            var currentUserId = User.GetUserId();
            var result = await _uow.ReportRepository.ResolveReportAsync(id, currentUserId);

            if (!result) return BadRequest("Failed to resolve report.");

            return Ok();
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPost("reports/{id}/suspend-user")]
        public async Task<ActionResult> SuspendUserFromReport(int id, [FromBody] SuspendUserDto suspendDto = null)
        {
            var report = await _uow.ReportRepository.GetReportByIdAsync(id);
            if (report == null) return NotFound();

            var user = await _userManager.FindByNameAsync(report.ReportedUserUsername);
            if (user == null) return NotFound();

            user.Status = UserStatus.Suspended;
            var days = suspendDto?.Days ?? 7;
            user.SuspendedUntil = DateTime.UtcNow.AddDays(days);
            user.SuspensionReason = suspendDto?.Reason ?? $"Suspended due to report: {report.Reason}";
            var result = await _userManager.UpdateAsync(user);

            if (!result.Succeeded) return BadRequest("Failed to suspend user.");

            // Resolve the report
            var currentUserId = User.GetUserId();
            await _uow.ReportRepository.ResolveReportAsync(id, currentUserId);

            return Ok();
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPost("reports/{id}/ban-user")]
        public async Task<ActionResult> BanUserFromReport(int id)
        {
            var report = await _uow.ReportRepository.GetReportByIdAsync(id);
            if (report == null) return NotFound();

            var user = await _userManager.FindByNameAsync(report.ReportedUserUsername);
            if (user == null) return NotFound();

            user.Status = UserStatus.Banned;
            var result = await _userManager.UpdateAsync(user);

            if (!result.Succeeded) return BadRequest("Failed to ban user.");

            // Resolve the report
            var currentUserId = User.GetUserId();
            await _uow.ReportRepository.ResolveReportAsync(id, currentUserId);

            return Ok();
        }

        // Settings Endpoints
        [Authorize(Policy = "RequireAdminRole")]
        [HttpGet("settings")]
        public ActionResult<AdminSettingsDto> GetSettings()
        {
            // In production, load from database or configuration
            // For now, return default settings
            return Ok(new AdminSettingsDto());
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPut("settings")]
        public ActionResult UpdateSettings([FromBody] AdminSettingsDto settings)
        {
            // In production, save to database or configuration
            // For now, just return success
            return Ok(settings);
        }

        // Unsuspend Request Endpoints
        [Authorize(Policy = "RequireAdminRole")]
        [HttpGet("unsuspend-requests")]
        public async Task<ActionResult<IEnumerable<UnsuspendRequestDto>>> GetUnsuspendRequests([FromQuery] bool pendingOnly = false)
        {
            var requests = pendingOnly 
                ? await _uow.UnsuspendRequestRepository.GetPendingRequestsAsync()
                : await _uow.UnsuspendRequestRepository.GetAllRequestsAsync();
            
            return Ok(requests);
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpGet("unsuspend-requests/{requestId}")]
        public async Task<ActionResult<UnsuspendRequestDto>> GetUnsuspendRequest(int requestId)
        {
            var request = await _uow.UnsuspendRequestRepository.GetRequestByIdAsync(requestId);
            if (request == null)
                return NotFound("Unsuspend request not found");

            var requestDto = new UnsuspendRequestDto
            {
                Id = request.Id,
                UserId = request.UserId,
                Username = request.User.UserName,
                KnownAs = request.User.KnownAs,
                Reason = request.Reason,
                RequestedAt = request.RequestedAt,
                Status = request.Status.ToString(),
                ReviewedById = request.ReviewedById,
                ReviewedByUsername = request.ReviewedBy?.UserName,
                ReviewedAt = request.ReviewedAt,
                ReviewNotes = request.ReviewNotes,
                SuspendedUntil = request.User.SuspendedUntil,
                SuspensionReason = request.User.SuspensionReason
            };

            return Ok(requestDto);
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPost("unsuspend-requests/{requestId}/approve")]
        public async Task<ActionResult> ApproveUnsuspendRequest(int requestId, [FromBody] ReviewUnsuspendRequestDto reviewDto)
        {
            var currentUserId = User.GetUserId();
            var result = await _uow.UnsuspendRequestRepository.ApproveRequestAsync(requestId, currentUserId, reviewDto?.ReviewNotes);

            if (!result)
                return BadRequest("Failed to approve request. Request may not exist or already processed.");

            if (!await _uow.Complete())
                return BadRequest("Failed to save changes.");

            return Ok(new { message = "Unsuspend request approved. User account has been reactivated." });
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPost("unsuspend-requests/{requestId}/reject")]
        public async Task<ActionResult> RejectUnsuspendRequest(int requestId, [FromBody] ReviewUnsuspendRequestDto reviewDto)
        {
            var currentUserId = User.GetUserId();
            var result = await _uow.UnsuspendRequestRepository.RejectRequestAsync(requestId, currentUserId, reviewDto?.ReviewNotes);

            if (!result)
                return BadRequest("Failed to reject request. Request may not exist or already processed.");

            if (!await _uow.Complete())
                return BadRequest("Failed to save changes.");

            return Ok(new { message = "Unsuspend request rejected." });
        }

        // Verification Request Endpoints
        [Authorize(Policy = "RequireAdminRole")]
        [HttpGet("verification-requests")]
        public async Task<ActionResult<IEnumerable<VerificationRequestDto>>> GetVerificationRequests([FromQuery] string status = "Pending")
        {
            var query = _context.VerificationRequests
                .Include(r => r.User)
                    .ThenInclude(u => u.Photos)
                .AsQueryable();

            // Only filter by status if it's not empty/null and not "All"
            if (!string.IsNullOrEmpty(status) && 
                !status.Equals("All", StringComparison.OrdinalIgnoreCase) &&
                Enum.TryParse<VerificationStatus>(status, true, out var statusEnum))
            {
                query = query.Where(r => r.Status == statusEnum);
            }

            var requestEntities = await query
                .OrderByDescending(r => r.RequestedAt)
                .ToListAsync();

            var requests = requestEntities.Select(r => 
            {
                var breakdown = CalculateProfileCompletionForUser(r.User);
                var completionPercentage = CalculateCompletionPercentage(r.User);
                
                return new VerificationRequestDto
                {
                    Id = r.Id,
                    UserId = r.UserId,
                    Username = r.User.UserName,
                    KnownAs = r.User.KnownAs,
                    PhotoUrl = r.User.Photos.FirstOrDefault(p => p.IsMain && p.IsApproved)?.Url,
                    RequestedAt = r.RequestedAt,
                    CompletionPercentage = completionPercentage, // Real-time
                    Status = r.Status.ToString(),
                    ReviewedByUsername = r.ReviewedBy != null ? r.ReviewedBy.UserName : null,
                    ReviewedAt = r.ReviewedAt,
                    RejectionReason = r.RejectionReason,
                    
                    // User Details for Manual Review
                    Email = r.User.Email ?? r.User.GoogleEmail,
                    ReferenceFaceUrl = r.User.ReferenceFaceUrl,
                    FaceSimilarityScore = r.User.Photos.FirstOrDefault(p => p.IsMain)?.FaceSimilarityScore ?? 0,
                    Introduction = r.User.Introduction,
                    Interests = r.User.Interests,
                    City = r.User.City,
                    Country = r.User.Country,
                    Age = r.User.DateOfBirth.CalculateAge(),
                    Gender = r.User.Gender,
                    Photos = r.User.Photos.Select(p => new PhotoDto
                    {
                        Id = p.Id,
                        Url = p.Url,
                        IsMain = p.IsMain,
                        IsApproved = p.IsApproved
                    }).ToList(),
                    
                    CompletionBreakdown = breakdown
                };
            }).ToList();

            return Ok(requests);
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpGet("verification-requests/{requestId}")]
        public async Task<ActionResult<VerificationRequestDto>> GetVerificationRequest(int requestId)
        {
            var request = await _context.VerificationRequests
                .Include(r => r.User)
                    .ThenInclude(u => u.Photos)
                .Include(r => r.ReviewedBy)
                .FirstOrDefaultAsync(r => r.Id == requestId);

            if (request == null) return NotFound();

            // Calculate completion breakdown for the user
            var breakdown = CalculateProfileCompletionForUser(request.User);
            var completionPercentage = CalculateCompletionPercentage(request.User);

            return Ok(new VerificationRequestDto
            {
                Id = request.Id,
                UserId = request.UserId,
                Username = request.User.UserName,
                KnownAs = request.User.KnownAs,
                PhotoUrl = request.User.Photos.FirstOrDefault(p => p.IsMain && p.IsApproved)?.Url,
                RequestedAt = request.RequestedAt,
                CompletionPercentage = completionPercentage, // Real-time
                Status = request.Status.ToString(),
                ReviewedByUsername = request.ReviewedBy?.UserName,
                ReviewedAt = request.ReviewedAt,
                RejectionReason = request.RejectionReason,
                CompletionBreakdown = breakdown
            });
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPut("verification-requests/{requestId}/approve")]
        public async Task<ActionResult> ApproveVerificationRequest(int requestId)
        {
            var request = await _context.VerificationRequests
                .Include(r => r.User)
                .FirstOrDefaultAsync(r => r.Id == requestId);

            if (request == null) return NotFound();
            if (request.Status != VerificationStatus.Pending)
                return BadRequest("This request has already been processed.");

            var currentUserId = User.GetUserId();

            request.Status = VerificationStatus.Approved;
            request.ReviewedById = currentUserId;
            request.ReviewedAt = DateTime.UtcNow;

            // Grant the verified badge
            request.User.IsVerified = true;

            await _context.SaveChangesAsync();

            return Ok(new { message = "Verification request approved. User is now verified." });
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpPut("verification-requests/{requestId}/reject")]
        public async Task<ActionResult> RejectVerificationRequest(int requestId, [FromBody] RejectVerificationDto rejectDto)
        {
            var request = await _context.VerificationRequests
                .Include(r => r.User)
                .FirstOrDefaultAsync(r => r.Id == requestId);

            if (request == null) return NotFound();
            if (request.Status != VerificationStatus.Pending)
                return BadRequest("This request has already been processed.");

            var currentUserId = User.GetUserId();

            request.Status = VerificationStatus.Rejected;
            request.ReviewedById = currentUserId;
            request.ReviewedAt = DateTime.UtcNow;
            request.RejectionReason = rejectDto?.Reason ?? "Verification request rejected by admin.";

            await _context.SaveChangesAsync();

            return Ok(new { message = "Verification request rejected.", reason = request.RejectionReason });
        }

        [Authorize(Policy = "RequireAdminRole")]
        [HttpGet("verification-requests/count")]
        public async Task<ActionResult> GetPendingVerificationCount()
        {
            var count = await _context.VerificationRequests
                .CountAsync(r => r.Status == VerificationStatus.Pending);
            
            return Ok(new { count });
        }

        private ProfileCompletionBreakdown CalculateProfileCompletionForUser(AppUser user)
        {
            var approvedPhotos = user.Photos.Where(p => p.IsApproved).ToList();
            
            var languages = ParseJsonArrayInternal(user.LanguagesJson);
            var passions = ParseJsonArrayInternal(user.PassionsJson);
            var spotifyArtists = ParseJsonArrayInternal(user.SpotifyArtistsJson);

            var breakdown = new ProfileCompletionBreakdown
            {
                ApprovedPhotoCount = approvedPhotos.Count,
                HasMinPhotos = approvedPhotos.Count >= 1,
                HasFullPhotos = approvedPhotos.Count >= 3,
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

            breakdown.MeetsMinimumRequirements = 
                (breakdown.EmailVerified || breakdown.GoogleConnected) &&
                breakdown.FaceVerified &&
                breakdown.HasMinPhotos;

            breakdown.MeetsAutoApprovalRequirements = 
                breakdown.HasFullPhotos &&
                (breakdown.EmailVerified || breakdown.GoogleConnected) &&
                breakdown.FaceVerified &&
                breakdown.PassionCount >= 2 &&
                breakdown.HasHeight &&
                breakdown.HasRelationshipGoal &&
                breakdown.LanguageCount >= 1 &&
                breakdown.HasZodiac &&
                breakdown.HasEducation &&
                breakdown.HasFamilyPlans &&
                breakdown.HasPersonalityType &&
                breakdown.HasCommunicationStyle &&
                breakdown.HasLoveStyle &&
                breakdown.HasPets &&
                breakdown.HasDrinking &&
                breakdown.HasSmoking &&
                breakdown.HasWorkout &&
                breakdown.HasDietaryPreference &&
                breakdown.HasSleepingHabits &&
                breakdown.HasCity &&
                breakdown.HasJobTitle &&
                breakdown.HasCompany &&
                breakdown.HasSchool &&
                breakdown.HasSpotifyAnthem &&
                breakdown.HasSpotifyArtists;

            return breakdown;
        }

        private List<string> ParseJsonArrayInternal(string json)
        {
            if (string.IsNullOrEmpty(json)) return new List<string>();
            try
            {
                return System.Text.Json.JsonSerializer.Deserialize<List<string>>(json) ?? new List<string>();
            }
            catch
            {
                return new List<string>();
            }
        }


        private int CalculateCompletionPercentage(AppUser user)
        {
            if (user == null) return 0;
            double completed = 0;
            double total = 0;

            // Basic fields (2 items, 1 each) - LookingFor removed as it's legacy field replaced by RelationshipGoal
            total += 2;
            if (!string.IsNullOrEmpty(user.Introduction)) completed += 1;
            if (!string.IsNullOrEmpty(user.City)) completed += 1;

            // New fields (each worth 3)
            // height, relationshipGoal, zodiac, education, familyPlans,
            // personalityType, communicationStyle, loveStyle, pets, drinking,
            // smoking, workout, dietaryPreference, sleepingHabits, jobTitle,
            // company, school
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

            // Languages
            total += 3;
            var languages = ParseJsonArrayInternal(user.LanguagesJson);
            if (languages.Count > 0) completed += 3;

            // Passions (worth 15 if >= 2)
            total += 15;
            var passions = ParseJsonArrayInternal(user.PassionsJson);
            if (passions.Count >= 2) completed += 15;

            // Prompts
            total += 3;
            // Parse prompts JSON. It's a list of objects, not strings, but we just check count.
            // Simpler to just check string presence for now if JSON parsing is complex, 
            // but we have ParseJsonArrayInternal which returns List<string>.
            // PromptsJson is List<PromptDto>. Let's do a simple check.
            if (!string.IsNullOrEmpty(user.PromptsJson) && user.PromptsJson.Length > 5) 
            {
                // Basic check if it contains any data. 
                // Ideally deserialize List<PromptDto>.
                completed += 3;
            }

            // Spotify Anthem
            total += 3;
            if (!string.IsNullOrEmpty(user.SpotifyAnthem)) completed += 3;

            // Spotify Artists
            total += 3;
            if (!string.IsNullOrEmpty(user.SpotifyArtistsJson) && user.SpotifyArtistsJson.Length > 2) completed += 3;

            if (total == 0) return 0;
            var percentage = (int)Math.Round((completed / total) * 100);
            
            // Debug logging
            if (percentage < 100)
            {
                Console.WriteLine($"Admin Completion Debug for {user.UserName}:");
                Console.WriteLine($"  Total: {total}, Completed: {completed}, Percentage: {percentage}%");
                Console.WriteLine($"  Introduction: {!string.IsNullOrEmpty(user.Introduction)}");
                Console.WriteLine($"  City: {!string.IsNullOrEmpty(user.City)}");
                Console.WriteLine($"  Height: {user.Height.HasValue && user.Height > 0}");
                Console.WriteLine($"  Languages: {languages.Count}");
                Console.WriteLine($"  Passions: {passions.Count}");
                Console.WriteLine($"  Prompts: {!string.IsNullOrEmpty(user.PromptsJson) && user.PromptsJson.Length > 5}");
                Console.WriteLine($"  SpotifyAnthem: {!string.IsNullOrEmpty(user.SpotifyAnthem)}");
                Console.WriteLine($"  SpotifyArtists: {!string.IsNullOrEmpty(user.SpotifyArtistsJson) && user.SpotifyArtistsJson.Length > 2}");
            }
            
            return percentage;
        }
    }

    public class SuspendUserDto
    {
        public int? Days { get; set; } = 7;
        public string Reason { get; set; }
    }
}