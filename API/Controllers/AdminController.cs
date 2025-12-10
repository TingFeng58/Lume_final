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

        public AdminController(UserManager<AppUser> userManager, IUnitOfWork uow, IPhotoService photoService)
        {
            _userManager = userManager;
            _uow = uow;
            _photoService = photoService;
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

        [Authorize(Policy = "ModeratePhotoRole")]
        [HttpGet("photos-to-moderate")]
        public async Task<ActionResult> GetPhotosForModeration()
        {
            var photos = await _uow.PhotoRepository.GetUnapprovedPhotos();

            return Ok(photos);
        }

       [Authorize(Policy = "ModeratePhotoRole")]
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

        [Authorize(Policy = "ModeratePhotoRole")]
        [HttpPost("reject-photo/{photoId}")]
        public async Task<ActionResult> RejectPhoto(int photoId)
        {
            var photo = await _uow.PhotoRepository.GetPhotoById(photoId);
            if (photo == null) return BadRequest("Could not get photo from db");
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

            // Recent photo uploads (unapproved)
            var recentPhotos = (await _uow.PhotoRepository.GetUnapprovedPhotos())
                .Where(p => true) // In production, filter by upload date
                .Take(5)
                .ToList();
            
            foreach(var photo in recentPhotos)
            {
                activities.Add(new UserActivityDto
                {
                    ActivityType = "PhotoUpload",
                    Username = photo.Username,
                    Description = $"{photo.Username} uploaded a new photo",
                    Created = DateTime.UtcNow.AddHours(-new Random().Next(1, 24)),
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
                    Created = user.Created,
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
                    ActivityType = "ReportCreated",
                    Username = report.ReportedUserUsername,
                    Description = $"{report.ReporterUsername} reported {report.ReportedUserUsername}",
                    Created = report.Created,
                    Icon = "fas fa-flag"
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
        public async Task<ActionResult> SuspendUser(string username)
        {
            var user = await _userManager.FindByNameAsync(username);
            if (user == null) return NotFound();

            user.Status = UserStatus.Suspended;
            var result = await _userManager.UpdateAsync(user);

            if (!result.Succeeded) return BadRequest("Failed to suspend user.");

            return Ok(new { Status = user.Status.ToString() });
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
        public async Task<ActionResult> SuspendUserFromReport(int id)
        {
            var report = await _uow.ReportRepository.GetReportByIdAsync(id);
            if (report == null) return NotFound();

            var user = await _userManager.FindByNameAsync(report.ReportedUserUsername);
            if (user == null) return NotFound();

            user.Status = UserStatus.Suspended;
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
    }
}