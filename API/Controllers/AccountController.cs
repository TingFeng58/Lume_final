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
                return BadRequest(new { message = "Username is taken" });
            }

            // Check if email already exists
            if(await _userManager.FindByEmailAsync(registerDto.Email) != null){
                return BadRequest(new { message = "Email is already registered" });
            }

            var user = _mapper.Map<AppUser>(registerDto);

            user.UserName = registerDto.Username.ToLower();
            user.Email = registerDto.Email.ToLower();
            
            // Check if this is a Google sign-up (GoogleId provided)
            var isGoogleSignUp = !string.IsNullOrEmpty(registerDto.GoogleId);
            
            if (isGoogleSignUp)
            {
                // Google sign-up - auto verify email and link Google account
                user.EmailConfirmed = true;
                user.GoogleId = registerDto.GoogleId;
                user.GoogleEmail = registerDto.Email.ToLower();
            }
            else
            {
                // Regular sign-up - require email verification
                user.EmailConfirmed = false;
                
                // Generate 6-digit verification code for mobile users
                var random = new Random();
                var verificationCode = random.Next(100000, 999999).ToString();
                user.EmailVerificationCode = verificationCode;
                user.EmailVerificationCodeExpiry = DateTime.UtcNow.AddHours(24);
            }
            
            // Set KnownAs from username if not provided
            if (string.IsNullOrWhiteSpace(user.KnownAs))
            {
                user.KnownAs = registerDto.Username;
            }
            
            var result = await _userManager.CreateAsync(user, registerDto.Password);

            if(!result.Succeeded)
            {
                // Convert IdentityResult errors to a format the frontend expects
                var errors = new Dictionary<string, string[]>();
                foreach (var error in result.Errors)
                {
                    var key = error.Code;
                    if (!errors.ContainsKey(key))
                        errors[key] = new[] { error.Description };
                    else
                        errors[key] = errors[key].Append(error.Description).ToArray();
                }
                return BadRequest(new { errors = errors });
            }
            
            var roleResult = await _userManager.AddToRoleAsync(user, "Member");

            if(!roleResult.Succeeded)
            {
                // Convert role errors to proper format
                var errors = new Dictionary<string, string[]>();
                foreach (var error in roleResult.Errors)
                {
                    var key = error.Code;
                    if (!errors.ContainsKey(key))
                        errors[key] = new[] { error.Description };
                    else
                        errors[key] = errors[key].Append(error.Description).ToArray();
                }
                return BadRequest(new { errors = errors });
            }

            if (isGoogleSignUp)
            {
                // Google sign-up - return login token directly (no email verification needed)
                return new UserDTO
                {
                    Username = user.UserName,
                    Token = await _tokenService.CreateToken(user),
                    PhotoUrl = null,
                    KnownAs = user.KnownAs,
                    Gender = user.Gender,
                    Status = user.Status.ToString()
                };
            }
            else
            {
                // Regular sign-up - send verification email
                try
                {
                    // No longer generating link token, using OTP only
                    await _emailService.SendVerificationEmailAsync(user.Email, string.Empty, user.UserName, user.EmailVerificationCode);
                }
                catch
                {
                    // Continue even if email sending fails - user can request verification later
                }

                // Return response indicating email verification is required
                return Ok(new {
                    emailVerificationRequired = true,
                    email = user.Email,
                    username = user.UserName,
                    message = "Registration successful! Please check your email for the verification code."
                });
            }
        }

        [HttpPost("login")]
        public async Task<ActionResult<UserDTO>> Login(LoginDto loginDto)
        {
            // Check if input is an email format
            var isEmail = loginDto.UsernameOrEmail.Contains("@");
            var normalizedInput = loginDto.UsernameOrEmail.ToLower().Trim();
            
            AppUser user = null;
            if (isEmail)
            {
                // Search by email - use case-insensitive comparison
                user = await _userManager.Users
                    .Include(p => p.Photos)
                    .FirstOrDefaultAsync(x => x.Email.ToLower() == normalizedInput || 
                                               x.NormalizedEmail == normalizedInput.ToUpper());
            }
            else
            {
                // Search by username - use case-insensitive comparison
                user = await _userManager.Users
                    .Include(p => p.Photos)
                    .FirstOrDefaultAsync(x => x.UserName.ToLower() == normalizedInput);
            }

            if(user == null){
                return Unauthorized(new { message = "Invalid username or email" });
            }

            var result = await _userManager.CheckPasswordAsync(user, loginDto.Password);

            if(!result) return Unauthorized(new { message = "Invalid password." });

            // Check if email is verified - require verification before allowing login
            if (!user.EmailConfirmed)
            {
                return Ok(new {
                    emailVerificationRequired = true,
                    email = user.Email,
                    username = user.UserName,
                    message = "Please verify your email address to continue."
                });
            }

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
                return NotFound(new { message = "User not found" });

            if (user.EmailConfirmed)
                return BadRequest(new { message = "Email is already verified" });

            if (string.IsNullOrEmpty(user.Email))
                return BadRequest(new { message = "No email address associated with this account" });

            // Generate 6-digit verification code for mobile users
            var random = new Random();
            var verificationCode = random.Next(100000, 999999).ToString();
            
            // Save code to user record with 24-hour expiry
            user.EmailVerificationCode = verificationCode;
            user.EmailVerificationCodeExpiry = DateTime.UtcNow.AddHours(24);
            await _userManager.UpdateAsync(user);

            var token = await _userManager.GenerateEmailConfirmationTokenAsync(user);
            var encodedToken = WebUtility.UrlEncode(token);

            var emailSent = await _emailService.SendVerificationEmailAsync(user.Email, encodedToken, user.UserName, verificationCode);

            if (emailSent)
                return Ok(new { message = "Verification email sent successfully" });
            else
                return BadRequest(new { message = "Failed to send verification email. Please check email configuration." });
        }

        [HttpPost("resend-verification-email")]
        public async Task<ActionResult> ResendVerificationEmail([FromBody] ResendVerificationDto resendDto)
        {
            if (string.IsNullOrEmpty(resendDto.Email))
                return BadRequest(new { message = "Email is required" });

            var user = await _userManager.FindByEmailAsync(resendDto.Email.ToLower());
            if (user == null)
                return NotFound(new { message = "No account found with this email" });

            if (user.EmailConfirmed)
                return Ok(new { message = "Email is already verified", alreadyVerified = true });

            // Generate new 6-digit verification code
            var random = new Random();
            var verificationCode = random.Next(100000, 999999).ToString();
            
            // Update user with new code
            user.EmailVerificationCode = verificationCode;
            user.EmailVerificationCodeExpiry = DateTime.UtcNow.AddHours(24);
            await _userManager.UpdateAsync(user);

            var token = await _userManager.GenerateEmailConfirmationTokenAsync(user);
            var encodedToken = WebUtility.UrlEncode(token);

            var emailSent = await _emailService.SendVerificationEmailAsync(user.Email, encodedToken, user.UserName, verificationCode);

            if (emailSent)
                return Ok(new { message = "Verification email sent! Please check your inbox." });
            else
                return BadRequest(new { message = "Failed to send verification email. Please try again later." });
        }

        [HttpPost("verify-email")]
        public async Task<ActionResult> VerifyEmail([FromQuery] string token, [FromQuery] string email)
        {
            if (string.IsNullOrEmpty(token) || string.IsNullOrEmpty(email))
                return BadRequest(new { message = "Token and email are required" });

            var user = await _userManager.FindByEmailAsync(email);
            if (user == null)
                return NotFound(new { message = "User not found" });

            if (user.EmailConfirmed)
                return BadRequest(new { message = "Email is already verified" });

            var decodedToken = WebUtility.UrlDecode(token);
            var result = await _userManager.ConfirmEmailAsync(user, decodedToken);

            if (result.Succeeded)
                return Ok(new { message = "Email verified successfully" });
            else
                return BadRequest(new { message = "Invalid or expired verification token" });
        }

        [HttpPost("verify-email-code")]
        public async Task<ActionResult> VerifyEmailWithCode([FromBody] VerifyEmailCodeDto verifyDto)
        {
            if (string.IsNullOrEmpty(verifyDto.Email) || string.IsNullOrEmpty(verifyDto.Code))
                return BadRequest(new { message = "Email and verification code are required" });

            var user = await _userManager.FindByEmailAsync(verifyDto.Email.ToLower());
            if (user == null)
                return NotFound(new { message = "User not found" });

            if (user.EmailConfirmed)
                return Ok(new { message = "Email is already verified", alreadyVerified = true });

            // Check if code matches and hasn't expired
            if (string.IsNullOrEmpty(user.EmailVerificationCode))
                return BadRequest(new { message = "No verification code found. Please request a new one." });

            if (user.EmailVerificationCodeExpiry.HasValue && user.EmailVerificationCodeExpiry.Value < DateTime.UtcNow)
                return BadRequest(new { message = "Verification code has expired. Please request a new one." });

            if (user.EmailVerificationCode != verifyDto.Code.Trim())
                return BadRequest(new { message = "Invalid verification code. Please check and try again." });

            // Code is valid - mark email as confirmed
            user.EmailConfirmed = true;
            user.EmailVerificationCode = null;
            user.EmailVerificationCodeExpiry = null;
            
            var updateResult = await _userManager.UpdateAsync(user);
            
            if (updateResult.Succeeded)
            {
                // Generate token for auto-login
                var token = await _tokenService.CreateToken(user);
                
                return Ok(new 
                { 
                    message = "Email verified successfully!", 
                    verified = true,
                    user = new UserDTO
                    {
                        Username = user.UserName,
                        Token = token,
                        PhotoUrl = user.Photos.FirstOrDefault(x => x.IsMain)?.Url,
                        KnownAs = user.KnownAs,
                        Gender = user.Gender,
                        Status = user.Status.ToString()
                    }
                });
            }
            else
                return BadRequest(new { message = "Failed to verify email. Please try again." });
        }

        [HttpPost("google-login")]
        public async Task<ActionResult<UserDTO>> GoogleLogin([FromBody] GoogleLoginDto googleLoginDto)
        {
            if (string.IsNullOrEmpty(googleLoginDto.GoogleId) || string.IsNullOrEmpty(googleLoginDto.Email))
                return BadRequest(new { message = "Google ID and email are required" });

            // First, check for existing user by GoogleId (priority)
            var userByGoogleId = await _userManager.Users
                .Include(u => u.Photos)
                .FirstOrDefaultAsync(u => u.GoogleId == googleLoginDto.GoogleId);
            
            if (userByGoogleId != null)
            {
                // User found by GoogleId - process login
                return await ProcessGoogleLoginAsync(userByGoogleId);
            }
            
            // Check for existing user by email
            var userByEmail = await _userManager.Users
                .Include(u => u.Photos)
                .FirstOrDefaultAsync(u => u.Email == googleLoginDto.Email.ToLower());
            
            if (userByEmail != null)
            {
                // Email exists - check if it's verified
                if (!userByEmail.EmailConfirmed)
                {
                    // SECURITY: Prevent potential account takeover of unverified accounts
                    return BadRequest(new { 
                        message = "An account with this email exists but is not verified. Please verify your email first or use password login.",
                        code = "EMAIL_UNVERIFIED_CONFLICT"
                    });
                }
                
                // Email is verified - safe to link Google account and login
                userByEmail.GoogleId = googleLoginDto.GoogleId;
                userByEmail.GoogleEmail = googleLoginDto.Email;
                await _userManager.UpdateAsync(userByEmail);
                
                return await ProcessGoogleLoginAsync(userByEmail);
            }
            
            // No existing user - redirect to registration with Google data pre-filled
            return Ok(new { 
                needsRegistration = true,
                email = googleLoginDto.Email.ToLower(),
                googleId = googleLoginDto.GoogleId,
                name = googleLoginDto.Name,
                message = "Please complete your registration"
            });
        }

        private async Task<ActionResult<UserDTO>> ProcessGoogleLoginAsync(AppUser user)
        {
            // Check if user is banned
            if (user.Status == UserStatus.Banned)
            {
                return BadRequest(new { 
                    message = "Your account has been banned. Please contact support for more information.",
                    status = "banned" 
                });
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

            return new UserDTO
            {
                Username = user.UserName,
                Token = await _tokenService.CreateToken(user),
                PhotoUrl = user.Photos.FirstOrDefault(x => x.IsMain)?.Url,
                KnownAs = user.KnownAs,
                Gender = user.Gender,
                Status = user.Status.ToString()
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
                return NotFound(new { message = "User not found" });

            if (!string.IsNullOrEmpty(user.GoogleId))
                return BadRequest(new { message = "Google account is already linked" });

            if (string.IsNullOrEmpty(googleLoginDto.GoogleId) || string.IsNullOrEmpty(googleLoginDto.Email))
                return BadRequest(new { message = "Google ID and email are required" });

            // Check if Google email conflicts with another user's email
            var conflictingUser = await _userManager.Users
                .FirstOrDefaultAsync(u => u.Email == googleLoginDto.Email.ToLower() && u.Id != user.Id);
            
            if (conflictingUser != null)
            {
                return BadRequest(new { 
                    message = "This Google account's email is already registered to another user.",
                    code = "EMAIL_CONFLICT"
                });
            }

            // Check if Google account is already linked to another user
            var existingUser = await _userManager.Users.FirstOrDefaultAsync(u => u.GoogleId == googleLoginDto.GoogleId);
            if (existingUser != null && existingUser.Id != user.Id)
                return BadRequest(new { message = "This Google account is already linked to another user" });

            user.GoogleId = googleLoginDto.GoogleId;
            user.GoogleEmail = googleLoginDto.Email;

            var result = await _userManager.UpdateAsync(user);
            if (result.Succeeded)
                return Ok(new { message = "Google account linked successfully" });
            else
                return BadRequest(new { message = "Failed to link Google account" });
        }

        [Authorize]
        [HttpPost("unlink-google")]
        public async Task<ActionResult> UnlinkGoogleAccount()
        {
            var username = User.FindFirst(ClaimTypes.Name)?.Value;
            if (string.IsNullOrEmpty(username))
                return Unauthorized();

            var user = await _userManager.FindByNameAsync(username);
            if (user == null)
                return NotFound(new { message = "User not found" });

            if (string.IsNullOrEmpty(user.GoogleId))
                return BadRequest(new { message = "No Google account is linked" });

            // SECURITY: Ensure user has a password before unlinking OAuth
            var hasPassword = await _userManager.HasPasswordAsync(user);
            if (!hasPassword)
                return BadRequest(new { 
                    message = "Cannot unlink Google account. Please set a password first.",
                    code = "NO_PASSWORD"
                });

            user.GoogleId = null;
            user.GoogleEmail = null;

            var result = await _userManager.UpdateAsync(user);
            if (result.Succeeded)
                return Ok(new { message = "Google account unlinked successfully" });
            else
                return BadRequest(new { message = "Failed to unlink Google account" });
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
                return NotFound(new { message = "User not found" });

            var hasPassword = await _userManager.HasPasswordAsync(user);

            return Ok(new
            {
                email = user.Email,
                emailConfirmed = user.EmailConfirmed,
                googleId = user.GoogleId,
                googleEmail = user.GoogleEmail,
                hasGoogle = !string.IsNullOrEmpty(user.GoogleId),
                hasPassword = hasPassword
            });
        }

        [HttpGet("google-client-id")]
        public ActionResult GetGoogleClientId()
        {
            var clientId = _config["GoogleOAuth:ClientId"];
            return Ok(new { clientId = clientId ?? "" });
        }

        [Authorize]
        [HttpPost("set-password")]
        public async Task<ActionResult> SetPassword([FromBody] SetPasswordDto setPasswordDto)
        {
            var username = User.FindFirst(ClaimTypes.Name)?.Value;
            if (string.IsNullOrEmpty(username))
                return Unauthorized();

            var user = await _userManager.FindByNameAsync(username);
            if (user == null)
                return NotFound(new { message = "User not found" });

            // Check if user already has a password
            var hasPassword = await _userManager.HasPasswordAsync(user);
            if (hasPassword)
                return BadRequest(new { 
                    message = "You already have a password. Use 'Change Password' instead.",
                    code = "ALREADY_HAS_PASSWORD"
                });

            // Validate password requirements
            if (string.IsNullOrEmpty(setPasswordDto.NewPassword))
                return BadRequest(new { message = "Password is required" });

            if (setPasswordDto.NewPassword != setPasswordDto.ConfirmPassword)
                return BadRequest(new { message = "Passwords do not match" });

            // Add the password
            var result = await _userManager.AddPasswordAsync(user, setPasswordDto.NewPassword);
            if (result.Succeeded)
            {
                _logger.LogInformation("User {Username} set a password for their account", username);
                return Ok(new { message = "Password set successfully. You can now login with email and password." });
            }
            else
            {
                var errorMessages = result.Errors.Select(e => e.Description).ToList();
                var errorMessage = string.Join(" ", errorMessages);
                return BadRequest(new { message = errorMessage });
            }
        }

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
                return NotFound(new { message = "User not found" });

            try
            {
                // Delete message reactions first (child entities)
                var messagesSent = await _context.Messages
                    .Include(m => m.Reactions)
                    .Where(m => m.SenderId == user.Id)
                    .ToListAsync();
                var messagesReceived = await _context.Messages
                    .Include(m => m.Reactions)
                    .Where(m => m.RecipientId == user.Id)
                    .ToListAsync();
                
                // Collect all reactions from messages to be deleted
                var allReactions = messagesSent.SelectMany(m => m.Reactions)
                    .Concat(messagesReceived.SelectMany(m => m.Reactions))
                    .ToList();
                _context.MessageReactions.RemoveRange(allReactions);
                
                // Clear reply references to avoid FK issues
                var messagesToDelete = messagesSent.Union(messagesReceived).ToList();
                foreach (var msg in messagesToDelete)
                {
                    msg.ReplyToMessageId = null;
                }
                await _context.SaveChangesAsync();
                
                // Actually delete all messages where user is sender or recipient
                _context.Messages.RemoveRange(messagesToDelete);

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

                // Delete likes where user is source or target
                var likesGiven = await _context.Likes.Where(l => l.SourceUserId == user.Id).ToListAsync();
                var likesReceived = await _context.Likes.Where(l => l.TargetUserId == user.Id).ToListAsync();
                _context.Likes.RemoveRange(likesGiven);
                _context.Likes.RemoveRange(likesReceived);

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