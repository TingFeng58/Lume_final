using API.Extensions;
using API.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class MatchmakingController : BaseApiController
    {
        private readonly IMatchmakingService _matchmakingService;
        private readonly ILogger<MatchmakingController> _logger;

        public MatchmakingController(IMatchmakingService matchmakingService, ILogger<MatchmakingController> logger)
        {
            _matchmakingService = matchmakingService;
            _logger = logger;
        }

        /// <summary>
        /// Get matchmaking model status
        /// </summary>
        [HttpGet("status")]
        public async Task<ActionResult<ModelStatus>> GetModelStatus()
        {
            var status = await _matchmakingService.GetModelStatusAsync();
            return Ok(status);
        }

        /// <summary>
        /// Retrain the matchmaking model (Admin only)
        /// </summary>
        [HttpPost("train")]
        [Authorize(Policy = "RequireAdminRole")]
        public async Task<ActionResult> TrainModel()
        {
            try
            {
                _logger.LogInformation("Manual model training requested by admin.");
                var success = await _matchmakingService.TrainModelAsync();
                
                if (success)
                {
                    return Ok(new { message = "Model trained successfully", timestamp = DateTime.UtcNow });
                }
                else
                {
                    return BadRequest(new { message = "Model training failed. Check logs for details." });
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error during manual model training");
                return StatusCode(500, new { message = "An error occurred during model training", error = ex.Message });
            }
        }

        /// <summary>
        /// Get compatibility score between current user and another user
        /// </summary>
        [HttpGet("compatibility/{username}")]
        public async Task<ActionResult<double>> GetCompatibilityScore(string username)
        {
            var currentUsername = User.GetUsername();
            
            // Get user IDs
            var currentUser = await _matchmakingService.GetModelStatusAsync(); // This doesn't return user, need to fix
            // For now, return a placeholder - this would need UserRepository injection
            
            return Ok(new { message = "Compatibility score endpoint - implementation needed" });
        }
    }
}

