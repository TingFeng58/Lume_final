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

            return Ok(new DashboardStatsDto
            {
                TotalUsers = totalUsers,
                PendingPhotos = pendingPhotosCount,
                NewMatches = newMatches,
                PendingReports = pendingReportsCount,
                TotalReports = allReportsList.Count,
                ResolvedReports = resolvedReports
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
    }

    public class SuspendUserDto
    {
        public int? Days { get; set; } = 7;
        public string Reason { get; set; }
    }
}