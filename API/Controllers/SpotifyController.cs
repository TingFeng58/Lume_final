using API.DTOs;
using API.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers
{
    [Authorize]
    public class SpotifyController : BaseApiController
    {
        private readonly ISpotifyService _spotifyService;
        private readonly ILogger<SpotifyController> _logger;

        public SpotifyController(ISpotifyService spotifyService, ILogger<SpotifyController> logger)
        {
            _spotifyService = spotifyService;
            _logger = logger;
        }

        [HttpGet("search/tracks")]
        public async Task<ActionResult<List<SpotifyTrackDto>>> SearchTracks([FromQuery] string q, [FromQuery] int limit = 10)
        {
            if (string.IsNullOrWhiteSpace(q))
                return BadRequest("Search query is required");

            if (limit < 1 || limit > 50)
                limit = 10;

            var tracks = await _spotifyService.SearchTracksAsync(q, limit);
            return Ok(tracks);
        }

        [HttpGet("search/artists")]
        public async Task<ActionResult<List<SpotifyArtistDto>>> SearchArtists([FromQuery] string q, [FromQuery] int limit = 10)
        {
            if (string.IsNullOrWhiteSpace(q))
                return BadRequest("Search query is required");

            if (limit < 1 || limit > 50)
                limit = 10;

            var artists = await _spotifyService.SearchArtistsAsync(q, limit);
            return Ok(artists);
        }

        [HttpGet("track/{id}")]
        public async Task<ActionResult<SpotifyTrackDto>> GetTrack(string id)
        {
            if (string.IsNullOrWhiteSpace(id))
                return BadRequest("Track ID is required");

            var track = await _spotifyService.GetTrackAsync(id);
            
            if (track == null)
                return NotFound("Track not found");

            return Ok(track);
        }

        [HttpGet("artist/{id}")]
        public async Task<ActionResult<SpotifyArtistDto>> GetArtist(string id)
        {
            if (string.IsNullOrWhiteSpace(id))
                return BadRequest("Artist ID is required");

            var artist = await _spotifyService.GetArtistAsync(id);
            
            if (artist == null)
                return NotFound("Artist not found");

            return Ok(artist);
        }
    }
}

