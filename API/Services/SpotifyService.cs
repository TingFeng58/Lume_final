using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using API.DTOs;
using API.Helpers;
using API.Interfaces;
using Microsoft.Extensions.Options;

namespace API.Services
{
    public class SpotifyService : ISpotifyService
    {
        private readonly HttpClient _httpClient;
        private readonly SpotifySettings _settings;
        private readonly ILogger<SpotifyService> _logger;
        private string _accessToken;
        private DateTime _tokenExpiry;
        private readonly SemaphoreSlim _tokenLock = new SemaphoreSlim(1, 1);

        private const string TokenUrl = "https://accounts.spotify.com/api/token";
        private const string ApiBaseUrl = "https://api.spotify.com/v1";

        public SpotifyService(IOptions<SpotifySettings> settings, ILogger<SpotifyService> logger)
        {
            _settings = settings.Value;
            _logger = logger;
            _httpClient = new HttpClient();
        }

        private async Task<string> GetAccessTokenAsync()
        {
            await _tokenLock.WaitAsync();
            try
            {
                // Return cached token if still valid
                if (!string.IsNullOrEmpty(_accessToken) && DateTime.UtcNow < _tokenExpiry)
                {
                    return _accessToken;
                }

                // Request new token using Client Credentials flow
                var credentials = Convert.ToBase64String(
                    Encoding.UTF8.GetBytes($"{_settings.ClientId}:{_settings.ClientSecret}"));

                var request = new HttpRequestMessage(HttpMethod.Post, TokenUrl);
                request.Headers.Authorization = new AuthenticationHeaderValue("Basic", credentials);
                request.Content = new FormUrlEncodedContent(new Dictionary<string, string>
                {
                    { "grant_type", "client_credentials" }
                });

                var response = await _httpClient.SendAsync(request);
                
                if (!response.IsSuccessStatusCode)
                {
                    var error = await response.Content.ReadAsStringAsync();
                    _logger.LogError("Failed to get Spotify access token: {Error}", error);
                    throw new Exception("Failed to authenticate with Spotify");
                }

                var json = await response.Content.ReadAsStringAsync();
                var tokenResponse = JsonSerializer.Deserialize<JsonElement>(json);

                _accessToken = tokenResponse.GetProperty("access_token").GetString();
                var expiresIn = tokenResponse.GetProperty("expires_in").GetInt32();
                _tokenExpiry = DateTime.UtcNow.AddSeconds(expiresIn - 60); // Refresh 1 minute early

                _logger.LogInformation("Spotify access token obtained, expires in {ExpiresIn} seconds", expiresIn);
                return _accessToken;
            }
            finally
            {
                _tokenLock.Release();
            }
        }

        public async Task<List<SpotifyTrackDto>> SearchTracksAsync(string query, int limit = 10)
        {
            if (string.IsNullOrWhiteSpace(query))
                return new List<SpotifyTrackDto>();

            try
            {
                var token = await GetAccessTokenAsync();
                var encodedQuery = Uri.EscapeDataString(query);
                var url = $"{ApiBaseUrl}/search?q={encodedQuery}&type=track&limit={limit}";

                var request = new HttpRequestMessage(HttpMethod.Get, url);
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

                var response = await _httpClient.SendAsync(request);
                
                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogWarning("Spotify track search failed for query: {Query}", query);
                    return new List<SpotifyTrackDto>();
                }

                var json = await response.Content.ReadAsStringAsync();
                var result = JsonSerializer.Deserialize<JsonElement>(json);

                var tracks = new List<SpotifyTrackDto>();
                var items = result.GetProperty("tracks").GetProperty("items");

                foreach (var item in items.EnumerateArray())
                {
                    tracks.Add(ParseTrack(item));
                }

                return tracks;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error searching Spotify tracks");
                return new List<SpotifyTrackDto>();
            }
        }

        public async Task<List<SpotifyArtistDto>> SearchArtistsAsync(string query, int limit = 10)
        {
            if (string.IsNullOrWhiteSpace(query))
                return new List<SpotifyArtistDto>();

            try
            {
                var token = await GetAccessTokenAsync();
                var encodedQuery = Uri.EscapeDataString(query);
                var url = $"{ApiBaseUrl}/search?q={encodedQuery}&type=artist&limit={limit}";

                var request = new HttpRequestMessage(HttpMethod.Get, url);
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

                var response = await _httpClient.SendAsync(request);
                
                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogWarning("Spotify artist search failed for query: {Query}", query);
                    return new List<SpotifyArtistDto>();
                }

                var json = await response.Content.ReadAsStringAsync();
                var result = JsonSerializer.Deserialize<JsonElement>(json);

                var artists = new List<SpotifyArtistDto>();
                var items = result.GetProperty("artists").GetProperty("items");

                foreach (var item in items.EnumerateArray())
                {
                    artists.Add(ParseArtist(item));
                }

                return artists;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error searching Spotify artists");
                return new List<SpotifyArtistDto>();
            }
        }

        public async Task<SpotifyTrackDto> GetTrackAsync(string trackId)
        {
            if (string.IsNullOrWhiteSpace(trackId))
                return null;

            try
            {
                var token = await GetAccessTokenAsync();
                var url = $"{ApiBaseUrl}/tracks/{trackId}";

                var request = new HttpRequestMessage(HttpMethod.Get, url);
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

                var response = await _httpClient.SendAsync(request);
                
                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogWarning("Failed to get Spotify track: {TrackId}", trackId);
                    return null;
                }

                var json = await response.Content.ReadAsStringAsync();
                var item = JsonSerializer.Deserialize<JsonElement>(json);

                return ParseTrack(item);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting Spotify track");
                return null;
            }
        }

        public async Task<SpotifyArtistDto> GetArtistAsync(string artistId)
        {
            if (string.IsNullOrWhiteSpace(artistId))
                return null;

            try
            {
                var token = await GetAccessTokenAsync();
                var url = $"{ApiBaseUrl}/artists/{artistId}";

                var request = new HttpRequestMessage(HttpMethod.Get, url);
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

                var response = await _httpClient.SendAsync(request);
                
                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogWarning("Failed to get Spotify artist: {ArtistId}", artistId);
                    return null;
                }

                var json = await response.Content.ReadAsStringAsync();
                var item = JsonSerializer.Deserialize<JsonElement>(json);

                return ParseArtist(item);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting Spotify artist");
                return null;
            }
        }

        private SpotifyTrackDto ParseTrack(JsonElement item)
        {
            var artists = item.GetProperty("artists");
            var artistNames = new List<string>();
            foreach (var artist in artists.EnumerateArray())
            {
                artistNames.Add(artist.GetProperty("name").GetString());
            }

            var album = item.GetProperty("album");
            var images = album.GetProperty("images");
            var albumImageUrl = images.GetArrayLength() > 0 
                ? images[0].GetProperty("url").GetString() 
                : null;

            return new SpotifyTrackDto
            {
                Id = item.GetProperty("id").GetString(),
                Name = item.GetProperty("name").GetString(),
                ArtistName = string.Join(", ", artistNames),
                AlbumName = album.GetProperty("name").GetString(),
                AlbumImageUrl = albumImageUrl,
                PreviewUrl = item.TryGetProperty("preview_url", out var preview) && preview.ValueKind != JsonValueKind.Null 
                    ? preview.GetString() 
                    : null,
                SpotifyUrl = item.GetProperty("external_urls").GetProperty("spotify").GetString(),
                DurationMs = item.GetProperty("duration_ms").GetInt32(),
                Uri = item.GetProperty("uri").GetString()
            };
        }

        private SpotifyArtistDto ParseArtist(JsonElement item)
        {
            var images = item.GetProperty("images");
            var imageUrl = images.GetArrayLength() > 0 
                ? images[0].GetProperty("url").GetString() 
                : null;

            var genres = new List<string>();
            if (item.TryGetProperty("genres", out var genresArray))
            {
                foreach (var genre in genresArray.EnumerateArray())
                {
                    genres.Add(genre.GetString());
                }
            }

            var followers = 0;
            if (item.TryGetProperty("followers", out var followersObj))
            {
                followers = followersObj.GetProperty("total").GetInt32();
            }

            return new SpotifyArtistDto
            {
                Id = item.GetProperty("id").GetString(),
                Name = item.GetProperty("name").GetString(),
                ImageUrl = imageUrl,
                SpotifyUrl = item.GetProperty("external_urls").GetProperty("spotify").GetString(),
                Followers = followers,
                Genres = genres,
                Uri = item.GetProperty("uri").GetString()
            };
        }
    }
}

