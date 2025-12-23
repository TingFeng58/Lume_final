using API.DTOs;
using API.Entities;
using API.Extensions;
using API.Helpers;
using API.Interfaces;
using API.Services;
using Microsoft.AspNetCore.Mvc;
using System.Text.Json;

namespace API.Controllers
{
    public class LikesController : BaseApiController
    {
        private readonly IUnitOfWork _uow;
        private readonly IEmailService _emailService;
        private readonly ILogger<LikesController> _logger;

        public LikesController(IUnitOfWork uow, IEmailService emailService, ILogger<LikesController> logger)
        {
            _uow = uow;
            _emailService = emailService;
            _logger = logger;
        }

        [HttpPost("{username}")]
        public async Task<ActionResult> AddLike(string username)
        {
            var sourceUserId = User.GetUserId();
            var likedUser = await _uow.UserRepository.GetUserByUsernameAsync(username);
            var sourceUser = await _uow.LikesRepository.GetUserWithLikes(sourceUserId);

            if(likedUser == null) return NotFound();

            if(sourceUser.UserName == username) return BadRequest("You cannot like yourself.");

            var userLike = await _uow.LikesRepository.GetUserLike(sourceUserId, likedUser.Id);

            if(userLike != null) return BadRequest("You already like this user.");

            userLike = new UserLike
            {
                SourceUserId = sourceUserId,
                TargetUserId = likedUser.Id
            };

            sourceUser.LikedUsers.Add(userLike);

            if(await _uow.Complete())
            {
                // Check if this creates a mutual match (both users have liked each other)
                var reverseLike = await _uow.LikesRepository.GetUserLike(likedUser.Id, sourceUserId);
                if (reverseLike != null)
                {
                    // It's a mutual match! Send email notifications to both users
                    await SendMatchNotificationEmailsAsync(sourceUser, likedUser);
                }
                
                return Ok();
            }

            return BadRequest("Failed to like user.");
        }

        private async Task SendMatchNotificationEmailsAsync(AppUser user1, AppUser user2)
        {
            try
            {
                // Send email to user1 about matching with user2
                if (ShouldSendMatchEmail(user1))
                {
                    var user2PhotoUrl = user2.Photos?.FirstOrDefault(p => p.IsMain)?.Url ?? "";
                    await _emailService.SendNewMatchEmailAsync(
                        user1.Email,
                        user1.KnownAs ?? user1.UserName,
                        user2.KnownAs ?? user2.UserName,
                        user2PhotoUrl
                    );
                    _logger.LogInformation("Sent match notification email to {User}", user1.UserName);
                }

                // Send email to user2 about matching with user1
                if (ShouldSendMatchEmail(user2))
                {
                    var user1PhotoUrl = user1.Photos?.FirstOrDefault(p => p.IsMain)?.Url ?? "";
                    await _emailService.SendNewMatchEmailAsync(
                        user2.Email,
                        user2.KnownAs ?? user2.UserName,
                        user1.KnownAs ?? user1.UserName,
                        user1PhotoUrl
                    );
                    _logger.LogInformation("Sent match notification email to {User}", user2.UserName);
                }
            }
            catch (Exception ex)
            {
                // Don't fail the like operation if email fails
                _logger.LogError(ex, "Error sending match notification emails");
            }
        }

        private bool ShouldSendMatchEmail(AppUser user)
        {
            // Check if user has email and email is confirmed
            if (string.IsNullOrEmpty(user.Email) || !user.EmailConfirmed)
                return false;

            // Check email notification preferences
            if (string.IsNullOrEmpty(user.EmailNotificationsJson))
                return true; // Default to sending if no preferences set

            try
            {
                var preferences = JsonSerializer.Deserialize<EmailNotificationPreferencesDto>(user.EmailNotificationsJson);
                return preferences?.NewMatches ?? true;
            }
            catch
            {
                return true; // Default to sending if preferences can't be parsed
            }
        }

        [HttpDelete("{username}")]
        public async Task<ActionResult> RemoveLike(string username)
        {
            var sourceUserId = User.GetUserId();
            var likedUser = await _uow.UserRepository.GetUserByUsernameAsync(username);

            if(likedUser == null) 
                return NotFound("User not found.");

            var sourceUser = await _uow.UserRepository.GetUserByUsernameAsync(User.GetUsername());
            if(sourceUser == null)
                return Unauthorized();

            if(sourceUser.UserName == username) 
                return BadRequest("You cannot unlike yourself.");

            var userLike = await _uow.LikesRepository.GetUserLike(sourceUserId, likedUser.Id);
            if(userLike == null) 
                return BadRequest("You have not liked this user.");

            var deleted = await _uow.LikesRepository.DeleteUserLike(sourceUserId, likedUser.Id);
            if(!deleted)
                return BadRequest("Failed to remove like.");

            if(await _uow.Complete()) 
                return Ok();

            return BadRequest("Failed to save changes.");
        }

        [HttpGet]
        public async Task<ActionResult<PagedList<LikeDto>>> GetUserLikes([FromQuery]LikesParams likesParams)
        {
            likesParams.UserId = User.GetUserId();
            
            var users = await _uow.LikesRepository.GetUserLikes(likesParams);

            Response.AddPaginationHeader(new PaginationHeader(
                users.CurrentPage, 
                users.PageSize, 
                users.TotalCount, 
                users.TotalPage
            ));

            return Ok(users);
        }
    }
}
