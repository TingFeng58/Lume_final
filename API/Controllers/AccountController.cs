using API.DTOs;
using API.Interfaces;
using API.Services;
using AutoMapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Net;

namespace API.Controllers
{
    public class AccountController : BaseApiController 
    {
        public readonly UserManager<AppUser> _userManager;
        public readonly ITokenService _tokenService;
        public readonly IMapper _mapper;
        public readonly IEmailService _emailService;
        private readonly IConfiguration _config;

        public AccountController(UserManager<AppUser> userManager, ITokenService tokenService, IMapper mapper, IEmailService emailService, IConfiguration config)
        {
            _userManager = userManager;
            _tokenService = tokenService;
            _mapper = mapper;
            _emailService = emailService;
            _config = config;
        }

        [HttpPost("register")] // POST: api/account/register
        public async Task<ActionResult<UserDTO>> Register([FromBody]RegisterDto registerDto)
        {
            // Check if the username already exists
            if(await UserExists(registerDto.Username)){
                return BadRequest("Username is taken");
            }

            var user = _mapper.Map<AppUser>(registerDto);

            user.UserName = registerDto.Username.ToLower();
            
            var result = await _userManager.CreateAsync(user, registerDto.Password);

            if(!result.Succeeded) return BadRequest(result.Errors);
            
            var roleResult = await _userManager.AddToRoleAsync(user, "Member");

            if(!roleResult.Succeeded) return BadRequest(roleResult.Errors);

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
            var user = await _userManager.Users
                .Include(p => p.Photos)
                .FirstOrDefaultAsync(x => x.UserName == loginDto.Username);

            if(user == null){
                return Unauthorized("Invalid Username");
            }

            var result = await _userManager.CheckPasswordAsync(user, loginDto.Password);

            if(!result) return Unauthorized("Invalid password.");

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
                // Update existing user with Google info if not already set
                if (string.IsNullOrEmpty(user.GoogleId))
                {
                    user.GoogleId = googleLoginDto.GoogleId;
                    user.GoogleEmail = googleLoginDto.Email;
                    await _userManager.UpdateAsync(user);
                }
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

        private async Task<bool> UserExists(string username)
        {
            return await _userManager.Users.AnyAsync(x => x.UserName == username.ToLower());
        }
    }
}