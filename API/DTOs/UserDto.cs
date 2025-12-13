namespace API.DTOs
{
    public class UserDTO
    {
        public string Username { get; set; }
        public string Token { get; set; }
        public string PhotoUrl { get; set; }
        public string KnownAs { get; set; }
        public string Gender { get; set; }
        public string Status { get; set; }
        public DateTime? SuspendedUntil { get; set; }
        public string SuspensionReason { get; set; }
    }
}