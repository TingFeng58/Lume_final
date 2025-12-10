using System.Security.Claims;
using API.DTOs;
using API.Entities;
using API.Extensions;
using API.Helpers;
using API.Interfaces;
using AutoMapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers
{
    [Authorize]
    public class UsersController : BaseApiController
    {
        private readonly IUnitOfWork _uow;
        private readonly IMapper _mapper;
        private readonly IPhotoService _photoService;

        public UsersController(IUnitOfWork uow, IMapper mapper, IPhotoService photoService)
        {
            _uow = uow;
            _mapper = mapper;
            _photoService = photoService;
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

            _mapper.Map(memberUpdateDto, user);

            if(await _uow.Complete()) return NoContent();

            return BadRequest("Failed to update user.");
        }

        [HttpPost("add-photo")]
        public async Task<ActionResult<PhotoDto>> AddPhoto(IFormFile file)
        {
            var user = await _uow.UserRepository.GetUserByUsernameAsync(User.GetUsername());

            if(user == null) return NotFound();

            var result = await _photoService.AddPhotoAsync(file);

            if(result.Error != null) return BadRequest(result.Error.Message);

            var photo = new Photo
            {
                Url = result.SecureUrl.AbsoluteUri,
                PublicId = result.PublicId
            };

            user.Photos.Add(photo);

            if( await _uow.Complete() == true) 
            {
                return CreatedAtAction(
                    nameof(GetUser), 
                    new {username = user.UserName},
                    _mapper.Map<PhotoDto>(photo)
                );
            }

            return BadRequest("There was a problem adding the photo.");
        }

        [HttpPut("set-main-photo/{photoId}")]
        public async Task<ActionResult> SetMainPhoto(int photoId)
        {
            var user = await _uow.UserRepository.GetUserByUsernameAsync(User.GetUsername());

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
            var user = await
            _uow.UserRepository.GetUserByUsernameAsync(User.GetUsername());
            if (user == null) return BadRequest("User not found");
            var photo = await _uow.PhotoRepository.GetPhotoById(photoId);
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

            // TODO: In production, store block relationship in database
            // For now, return success - frontend will handle UI updates
            return Ok(new { message = "User blocked successfully." });
        }

        [HttpPost("report/{username}")]
        public async Task<ActionResult> ReportUser(string username, [FromBody] ReportUserDto reportDto)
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

            if(string.IsNullOrWhiteSpace(reportDto?.Reason))
                return BadRequest("Report reason is required.");

            // Store report in database
            var report = await _uow.ReportRepository.CreateReportAsync(
                currentUser.Id,
                userToReport.Id,
                reportDto.Reason,
                reportDto.Description ?? ""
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

            // TODO: In production, store hidden user preference in database
            // For now, return success - frontend will handle UI updates
            return Ok(new { message = "User hidden successfully." });
        }
    }

    public class ReportUserDto
    {
        public string Reason { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
    }
}
