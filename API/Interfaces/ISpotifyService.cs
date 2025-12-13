using API.DTOs;

namespace API.Interfaces
{
    public interface ISpotifyService
    {
        Task<List<SpotifyTrackDto>> SearchTracksAsync(string query, int limit = 10);
        Task<List<SpotifyArtistDto>> SearchArtistsAsync(string query, int limit = 10);
        Task<SpotifyTrackDto> GetTrackAsync(string trackId);
        Task<SpotifyArtistDto> GetArtistAsync(string artistId);
    }
}

