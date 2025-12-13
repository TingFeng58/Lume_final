namespace API.DTOs
{
    public class SpotifyTrackDto
    {
        public string Id { get; set; }
        public string Name { get; set; }
        public string ArtistName { get; set; }
        public string AlbumName { get; set; }
        public string AlbumImageUrl { get; set; }
        public string PreviewUrl { get; set; }
        public string SpotifyUrl { get; set; }
        public int DurationMs { get; set; }
        public string Uri { get; set; }
    }

    public class SpotifyArtistDto
    {
        public string Id { get; set; }
        public string Name { get; set; }
        public string ImageUrl { get; set; }
        public string SpotifyUrl { get; set; }
        public int Followers { get; set; }
        public List<string> Genres { get; set; }
        public string Uri { get; set; }
    }

    public class SpotifySearchResultDto
    {
        public List<SpotifyTrackDto> Tracks { get; set; }
        public List<SpotifyArtistDto> Artists { get; set; }
    }

    /// <summary>
    /// DTO for storing Spotify artist data in user profiles
    /// </summary>
    public class SpotifyArtistDataDto
    {
        public string Id { get; set; }
        public string Name { get; set; }
        public string ImageUrl { get; set; }
        public string SpotifyUrl { get; set; }
        public int Followers { get; set; }
        public List<string> Genres { get; set; }
        public string Uri { get; set; }
    }
}

