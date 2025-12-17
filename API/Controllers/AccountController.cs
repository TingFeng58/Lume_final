using API.DTOs;
using API.Interfaces;
using API.Services;
using API.Data;
using AutoMapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Net;
using Microsoft.Extensions.Logging;

namespace API.Controllers
{
    public class AccountController : BaseApiController 
    {
        public readonly UserManager<AppUser> _userManager;
        public readonly ITokenService _tokenService;
        public readonly IMapper _mapper;
        public readonly IEmailService _emailService;
        private readonly IConfiguration _config;
        private readonly IUnitOfWork _uow;
        private readonly DataContext _context;
        private readonly ILogger<AccountController> _logger;

        public AccountController(UserManager<AppUser> userManager, ITokenService tokenService, IMapper mapper, IEmailService emailService, IConfiguration config, IUnitOfWork uow, DataContext context, ILogger<AccountController> logger)
        {
            _userManager = userManager;
            _tokenService = tokenService;
            _mapper = mapper;
            _emailService = emailService;
            _logger = logger;
            _config = config;
            _uow = uow;
            _context = context;
        }

        [HttpPost("register")] // POST: api/account/register
        public async Task<ActionResult<UserDTO>> Register([FromBody]RegisterDto registerDto)
        {
            // Check if the username already exists
            if(await UserExists(registerDto.Username)){
                return BadRequest("Username is taken");
            }

            // Check if email already exists
            if(await _userManager.FindByEmailAsync(registerDto.Email) != null){
                return BadRequest("Email is already registered");
            }

            var user = _mapper.Map<AppUser>(registerDto);

            user.UserName = registerDto.Username.ToLower();
            user.Email = registerDto.Email.ToLower();
            user.EmailConfirmed = false; // Require email verification
            
            // Set KnownAs from username if not provided
            if (string.IsNullOrWhiteSpace(user.KnownAs))
            {
                user.KnownAs = registerDto.Username;
            }
            
            var result = await _userManager.CreateAsync(user, registerDto.Password);

            if(!result.Succeeded) return BadRequest(result.Errors);
            
            var roleResult = await _userManager.AddToRoleAsync(user, "Member");

            if(!roleResult.Succeeded) return BadRequest(roleResult.Errors);

            // Send verification email
            try
            {
                var token = await _userManager.GenerateEmailConfirmationTokenAsync(user);
                var encodedToken = WebUtility.UrlEncode(token);
                await _emailService.SendVerificationEmailAsync(user.Email, encodedToken, user.UserName);
            }
            catch
            {
                // Continue even if email sending fails - user can request verification later
            }

            return new UserDTO
            {
                Username = user.UserName,
                Token = await _tokenService.CreateToken(user),
                KnownAs = user.KnownAs,
                Gender = user.Gender
            };
        }

        [HttpPost("login")]
        public async Task<ActionResult<UserDTO>> Login(LoginDto loginDto)
        {
            // Check if input is an email format
            var isEmail = loginDto.UsernameOrEmail.Contains("@");
            
            AppUser user = null;
            if (isEmail)
            {
                // Search by email
                user = await _userManager.Users
                    .Include(p => p.Photos)
                    .FirstOrDefaultAsync(x => x.Email == loginDto.UsernameOrEmail.ToLower());
            }
            else
            {
                // Search by username
                user = await _userManager.Users
                    .Include(p => p.Photos)
                    .FirstOrDefaultAsync(x => x.UserName == loginDto.UsernameOrEmail.ToLower());
            }

            if(user == null){
                return Unauthorized(new { message = "Invalid username or email" });
            }

            var result = await _userManager.CheckPasswordAsync(user, loginDto.Password);

            if(!result) return Unauthorized(new { message = "Invalid password." });

            // Check if user is banned - return BadRequest with structured response
            if (user.Status == UserStatus.Banned)
            {
                return BadRequest(new { 
                    message = "Your account has been banned. Please contact support for more information.",
                    status = "banned" 
                });
            }

            // Check if user is suspended - allow login but include suspension info
            if (user.Status == UserStatus.Suspended)
            {
                // Check if suspension has expired
                if (user.SuspendedUntil.HasValue && user.SuspendedUntil.Value <= DateTime.UtcNow)
                {
                    // Auto-reactivate
                    user.Status = UserStatus.Active;
                    user.SuspendedUntil = null;
                    user.SuspensionReason = null;
                    await _userManager.UpdateAsync(user);
                }
                else
                {
                    // Allow login but include suspension info in response
                    return Ok(new UserDTO
                    {
                        Username = user.UserName,
                        Token = await _tokenService.CreateToken(user),
                        PhotoUrl = user.Photos.FirstOrDefault(x => x.IsMain)?.Url,
                        KnownAs = user.KnownAs,
                        Gender = user.Gender,
                        Status = user.Status.ToString(),
                        SuspendedUntil = user.SuspendedUntil,
                        SuspensionReason = user.SuspensionReason
                    });
                }
            }

            return Ok(new UserDTO
            {
                Username = user.UserName,
                Token = await _tokenService.CreateToken(user),
                PhotoUrl = user.Photos.FirstOrDefault(x => x.IsMain)?.Url,
                KnownAs = user.KnownAs,
                Gender = user.Gender,
                Status = user.Status.ToString()
            });
        }

        [Authorize]
        [HttpPost("send-verification-email")]
        public async Task<ActionResult> SendVerificationEmail()
        {
            var username = User.FindFirst(ClaimTypes.Name)?.Value;
            if (string.IsNullOrEmpty(username))
                return Unauthorized();

            var user = await _userManager.FindByNameAsync(username);
            if (user == null)
                return NotFound("User not found");

            if (user.EmailConfirmed)
                return BadRequest("Email is already verified");

            if (string.IsNullOrEmpty(user.Email))
                return BadRequest("No email address associated with this account");

            var token = await _userManager.GenerateEmailConfirmationTokenAsync(user);
            var encodedToken = WebUtility.UrlEncode(token);

            var emailSent = await _emailService.SendVerificationEmailAsync(user.Email, encodedToken, user.UserName);

            if (emailSent)
                return Ok(new { message = "Verification email sent successfully" });
            else
                return BadRequest("Failed to send verification email. Please check email configuration.");
        }

        [HttpPost("verify-email")]
        public async Task<ActionResult> VerifyEmail([FromQuery] string token, [FromQuery] string email)
        {
            if (string.IsNullOrEmpty(token) || string.IsNullOrEmpty(email))
                return BadRequest("Token and email are required");

            var user = await _userManager.FindByEmailAsync(email);
            if (user == null)
                return NotFound("User not found");

            if (user.EmailConfirmed)
                return BadRequest("Email is already verified");

            var decodedToken = WebUtility.UrlDecode(token);
            var result = await _userManager.ConfirmEmailAsync(user, decodedToken);

            if (result.Succeeded)
                return Ok(new { message = "Email verified successfully" });
            else
                return BadRequest("Invalid or expired verification token");
        }

        [HttpPost("google-login")]
        public async Task<ActionResult<UserDTO>> GoogleLogin([FromBody] GoogleLoginDto googleLoginDto)
        {
            if (string.IsNullOrEmpty(googleLoginDto.GoogleId) || string.IsNullOrEmpty(googleLoginDto.Email))
                return BadRequest("Google ID and email are required");

            var user = await _userManager.Users.FirstOrDefaultAsync(u => u.GoogleId == googleLoginDto.GoogleId || u.Email == googleLoginDto.Email);

            if (user == null)
            {
                // Create new user with Google account
                user = new AppUser
                {
                    UserName = googleLoginDto.Email.Split('@')[0].ToLower(),
                    Email = googleLoginDto.Email,
                    EmailConfirmed = true,
                    GoogleId = googleLoginDto.GoogleId,
                    GoogleEmail = googleLoginDto.Email,
                    KnownAs = googleLoginDto.Name ?? googleLoginDto.Email.Split('@')[0],
                    Gender = googleLoginDto.Gender ?? "other"
                };

                var result = await _userManager.CreateAsync(user);
                if (!result.Succeeded)
                    return BadRequest(result.Errors);

                var roleResult = await _userManager.AddToRoleAsync(user, "Member");
                if (!roleResult.Succeeded)
                    return BadRequest(roleResult.Errors);
            }
            else
            {
                // Check if user is banned
                if (user.Status == UserStatus.Banned)
                {
                    return Unauthorized("Your account has been banned. Please contact support for more information.");
                }

                // Check if user is suspended
                if (user.Status == UserStatus.Suspended)
                {
                    // Check if suspension has expired
                    if (user.SuspendedUntil.HasValue && user.SuspendedUntil.Value <= DateTime.UtcNow)
                    {
                        // Auto-reactivate
                        user.Status = UserStatus.Active;
                        user.SuspendedUntil = null;
                        user.SuspensionReason = null;
                    }
                    else
                    {
                        var suspensionMessage = "Your account has been suspended.";
                        if (user.SuspendedUntil.HasValue)
                        {
                            suspensionMessage += $" Suspension will be lifted on {user.SuspendedUntil.Value:yyyy-MM-dd HH:mm} UTC.";
                        }
                        if (!string.IsNullOrEmpty(user.SuspensionReason))
                        {
                            suspensionMessage += $" Reason: {user.SuspensionReason}";
                        }
                        return Unauthorized(suspensionMessage);
                    }
                }

                // Update existing user with Google info if not already set
                if (string.IsNullOrEmpty(user.GoogleId))
                {
                    user.GoogleId = googleLoginDto.GoogleId;
                    user.GoogleEmail = googleLoginDto.Email;
                }
                
                await _userManager.UpdateAsync(user);
            }

            return new UserDTO
            {
                Username = user.UserName,
                Token = await _tokenService.CreateToken(user),
                PhotoUrl = user.Photos.FirstOrDefault(x => x.IsMain)?.Url,
                KnownAs = user.KnownAs,
                Gender = user.Gender
            };
        }

        [Authorize]
        [HttpPost("link-google")]
        public async Task<ActionResult> LinkGoogleAccount([FromBody] GoogleLoginDto googleLoginDto)
        {
            var username = User.FindFirst(ClaimTypes.Name)?.Value;
            if (string.IsNullOrEmpty(username))
                return Unauthorized();

            var user = await _userManager.FindByNameAsync(username);
            if (user == null)
                return NotFound("User not found");

            if (!string.IsNullOrEmpty(user.GoogleId))
                return BadRequest("Google account is already linked");

            if (string.IsNullOrEmpty(googleLoginDto.GoogleId) || string.IsNullOrEmpty(googleLoginDto.Email))
                return BadRequest("Google ID and email are required");

            // Check if Google account is already linked to another user
            var existingUser = await _userManager.Users.FirstOrDefaultAsync(u => u.GoogleId == googleLoginDto.GoogleId);
            if (existingUser != null && existingUser.Id != user.Id)
                return BadRequest("This Google account is already linked to another user");

            user.GoogleId = googleLoginDto.GoogleId;
            user.GoogleEmail = googleLoginDto.Email;

            var result = await _userManager.UpdateAsync(user);
            if (result.Succeeded)
                return Ok(new { message = "Google account linked successfully" });
            else
                return BadRequest("Failed to link Google account");
        }

        [Authorize]
        [HttpGet("connected-accounts")]
        public async Task<ActionResult> GetConnectedAccounts()
        {
            var username = User.FindFirst(ClaimTypes.Name)?.Value;
            if (string.IsNullOrEmpty(username))
                return Unauthorized();

            var user = await _userManager.FindByNameAsync(username);
            if (user == null)
                return NotFound("User not found");

            return Ok(new
            {
                email = user.Email,
                emailConfirmed = user.EmailConfirmed,
                googleId = user.GoogleId,
                googleEmail = user.GoogleEmail,
                hasGoogle = !string.IsNullOrEmpty(user.GoogleId)
            });
        }

        [HttpGet("google-client-id")]
        public ActionResult GetGoogleClientId()
        {
            var clientId = _config["GoogleOAuth:ClientId"];
            return Ok(new { clientId = clientId ?? "" });
        }

        [Authorize]
        [HttpPost("request-unsuspend")]
        [Produces("application/json")]
        public async Task<ActionResult<object>> RequestUnsuspend([FromBody] CreateUnsuspendRequestDto requestDto)
        {
            try
            {
                var username = User.FindFirst(ClaimTypes.Name)?.Value;
                if (string.IsNullOrEmpty(username))
                    return Unauthorized(new { message = "User not authenticated." });

                var user = await _userManager.FindByNameAsync(username);
                if (user == null)
                    return NotFound(new { message = "User not found." });

                if (user.Status != UserStatus.Suspended)
                    return BadRequest(new { message = "Your account is not suspended." });

                if (string.IsNullOrWhiteSpace(requestDto?.Reason))
                    return BadRequest(new { message = "Reason is required for unsuspend request." });

                try
                {
                    var request = await _uow.UnsuspendRequestRepository.CreateRequestAsync(user.Id, requestDto.Reason);
                    
                    if (request == null)
                    {
                        return BadRequest(new { message = "Failed to create unsuspend request." });
                    }
                    
                    // Request created successfully (or already exists)
                    return Ok(new { message = "Unsuspend request submitted successfully. An admin will review your request." });
                }
                catch (Exception createEx)
                {
                    // Log the exception details for debugging
                    var errorMessage = createEx.Message;
                    if (createEx.InnerException != null)
                    {
                        errorMessage += $" Inner: {createEx.InnerException.Message}";
                    }
                    return BadRequest(new { message = $"Failed to create unsuspend request: {errorMessage}" });
                }

                return Ok(new { message = "Unsuspend request submitted successfully. An admin will review your request." });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = $"An error occurred: {ex.Message}" });
            }
        }

        [HttpPost("forgot-password")]
        public async Task<ActionResult> ForgotPassword([FromBody] ForgotPasswordDto forgotPasswordDto)
        {
            try
            {
                // Check if email service is configured
                if (!_emailService.IsEmailConfigured())
                {
                    _logger.LogWarning("Forgot password request received but email service is not configured.");
                    return BadRequest(new { message = "Email service is not configured. Please contact the administrator." });
                }

                var user = await _userManager.FindByEmailAsync(forgotPasswordDto.Email);
                
                // Always return success to prevent email enumeration
                if (user == null)
                {
                    _logger.LogInformation("Forgot password request for non-existent email: {Email}", forgotPasswordDto.Email);
                    return Ok(new { message = "If the email exists, a password reset link has been sent." });
                }

                var token = await _userManager.GeneratePasswordResetTokenAsync(user);
                var encodedToken = WebUtility.UrlEncode(token);
                
                _logger.LogInformation("Generating password reset token for user: {Email}", user.Email);
                var emailSent = await _emailService.SendPasswordResetEmailAsync(user.Email, encodedToken, user.UserName);
                
                if (emailSent)
                {
                    _logger.LogInformation("Password reset email sent successfully to: {Email}", user.Email);
                    return Ok(new { message = "If the email exists, a password reset link has been sent." });
                }
                else
                {
                    _logger.LogError("Failed to send password reset email to: {Email}", user.Email);
                    return BadRequest(new { message = "Failed to send password reset email. Please check email configuration or try again later." });
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error processing forgot password request for email: {Email}", forgotPasswordDto.Email);
                return BadRequest(new { message = "An error occurred while processing your request. Please try again later." });
            }
        }

        [HttpPost("reset-password")]
        public async Task<ActionResult<UserDTO>> ResetPassword([FromBody] ResetPasswordDto resetPasswordDto)
        {
            if (resetPasswordDto.NewPassword != resetPasswordDto.ConfirmPassword)
            {
                return BadRequest(new { message = "Passwords do not match." });
            }

            var user = await _userManager.FindByEmailAsync(resetPasswordDto.Email);
            if (user == null)
            {
                return BadRequest(new { message = "Invalid email address." });
            }

            // The token comes from the frontend which already decodes URL params
            // Only decode if the token still contains URL-encoded characters
            var token = resetPasswordDto.Token;
            if (token.Contains("%"))
            {
                try
                {
                    token = WebUtility.UrlDecode(token);
                }
                catch
                {
                    // If decoding fails, use the original token
                }
            }
            
            _logger.LogInformation("Attempting password reset for user: {Email}, Token length: {Length}", 
                resetPasswordDto.Email, token?.Length ?? 0);
            
            var result = await _userManager.ResetPasswordAsync(user, token, resetPasswordDto.NewPassword);

            if (!result.Succeeded)
            {
                // Format error messages properly instead of returning raw IdentityError objects
                var errorMessages = result.Errors.Select(e => e.Description).ToList();
                var errorMessage = string.Join(" ", errorMessages);
                _logger.LogWarning("Password reset failed for user {Email}: {Errors}", 
                    resetPasswordDto.Email, errorMessage);
                return BadRequest(new { message = errorMessage });
            }

            _logger.LogInformation("Password reset successful for user: {Email}", resetPasswordDto.Email);
            
            // Auto-login after successful password reset
            return Ok(new UserDTO
            {
                Username = user.UserName,
                Token = await _tokenService.CreateToken(user),
                PhotoUrl = user.Photos.FirstOrDefault(x => x.IsMain)?.Url,
                KnownAs = user.KnownAs,
                Gender = user.Gender
            });
        }

        [Authorize]
        [HttpDelete("delete-account")]
        public async Task<ActionResult> DeleteAccount()
        {
            var username = User.FindFirst(ClaimTypes.Name)?.Value;
            if (string.IsNullOrEmpty(username))
                return Unauthorized();

            var user = await _userManager.Users
                .Include(u => u.Photos)
                .FirstOrDefaultAsync(u => u.UserName == username);

            if (user == null)
                return NotFound("User not found");

            try
            {
                // Delete messages where user is sender or recipient (mark as deleted)
                var messagesSent = await _context.Messages.Where(m => m.SenderUsername == username).ToListAsync();
                var messagesReceived = await _context.Messages.Where(m => m.RecipientUsername == username).ToListAsync();
                
                foreach (var message in messagesSent)
                {
                    message.SenderDeleted = true;
                }
                foreach (var message in messagesReceived)
                {
                    message.RecipientDeleted = true;
                }

                // Delete user blocks where user is blocker or blocked
                var blocksAsBlocker = await _context.UserBlocks.Where(ub => ub.BlockerId == user.Id).ToListAsync();
                var blocksAsBlocked = await _context.UserBlocks.Where(ub => ub.BlockedUserId == user.Id).ToListAsync();
                _context.UserBlocks.RemoveRange(blocksAsBlocker);
                _context.UserBlocks.RemoveRange(blocksAsBlocked);

                // Delete user hides where user is hider or hidden
                var hidesAsUser = await _context.UserHides.Where(uh => uh.UserId == user.Id).ToListAsync();
                var hidesAsHidden = await _context.UserHides.Where(uh => uh.HiddenUserId == user.Id).ToListAsync();
                _context.UserHides.RemoveRange(hidesAsUser);
                _context.UserHides.RemoveRange(hidesAsHidden);

                // Delete unsuspend requests
                var unsuspendRequests = await _context.UnsuspendRequests.Where(ur => ur.UserId == user.Id || ur.ReviewedById == user.Id).ToListAsync();
                _context.UnsuspendRequests.RemoveRange(unsuspendRequests);

                // Delete reports where user is reporter or reported user
                var reportsAsReporter = await _context.Reports.Where(r => r.ReporterId == user.Id).ToListAsync();
                var reportsAsReported = await _context.Reports.Where(r => r.ReportedUserId == user.Id).ToListAsync();
                _context.Reports.RemoveRange(reportsAsReporter);
                _context.Reports.RemoveRange(reportsAsReported);

                // Delete photos (cascade should handle this, but we'll do it explicitly)
                _context.Photos.RemoveRange(user.Photos);

                // Save all changes
                await _context.SaveChangesAsync();

                // Delete the user account (Likes will cascade delete automatically)
                var result = await _userManager.DeleteAsync(user);
                if (!result.Succeeded)
                {
                    return BadRequest(new { message = "Failed to delete account", errors = result.Errors });
                }

                return Ok(new { message = "Account deleted successfully" });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = $"Failed to delete account: {ex.Message}" });
            }
        }

        [HttpPost("test-email-config")]
        public async Task<ActionResult> TestEmailConfig([FromBody] ForgotPasswordDto testDto)
        {
            try
            {
                if (!_emailService.IsEmailConfigured())
                {
                    return BadRequest(new { 
                        message = "Email service is not configured", 
                        configured = false,
                        details = "SMTP_USERNAME or SMTP_PASSWORD is missing. Check your appsettings.Development.json or environment variables."
                    });
                }

                // Try to send a test email
                var testUser = await _userManager.FindByEmailAsync(testDto.Email ?? "test@example.com");
                if (testUser == null)
                {
                    return BadRequest(new { 
                        message = "User not found. Use a registered email address.",
                        configured = true
                    });
                }

                var token = await _userManager.GeneratePasswordResetTokenAsync(testUser);
                var encodedToken = WebUtility.UrlEncode(token);
                
                _logger.LogInformation("Testing email configuration for: {Email}", testUser.Email);
                var emailSent = await _emailService.SendPasswordResetEmailAsync(testUser.Email, encodedToken, testUser.UserName);
                
                if (emailSent)
                {
                    return Ok(new { 
                        message = "Test email sent successfully! Check your inbox.",
                        configured = true,
                        emailSent = true
                    });
                }
                else
                {
                    return BadRequest(new { 
                        message = "Failed to send test email. Check server logs for details.",
                        configured = true,
                        emailSent = false,
                        hint = "Common issues: Invalid password (use Gmail App Password), network issues, or SMTP server problems."
                    });
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error testing email configuration");
                return BadRequest(new { 
                    message = $"Error testing email: {ex.Message}",
                    configured = _emailService.IsEmailConfigured(),
                    error = ex.GetType().Name
                });
            }
        }

        private async Task<bool> UserExists(string username)
        {
            return await _userManager.Users.AnyAsync(x => x.UserName == username.ToLower());
        }
    }
}