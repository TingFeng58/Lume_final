namespace API.DTOs
{
    /// <summary>
    /// DTO for admin rejecting a photo with reason
    /// </summary>
    public class RejectPhotoDto
    {
        public string Reason { get; set; }
    }
    
    /// <summary>
    /// DTO for returning rejection info to user
    /// </summary>
    public class PhotoRejectionDto
    {
        public int Id { get; set; }
        public string ThumbnailUrl { get; set; }
        public string Reason { get; set; }
        public DateTime RejectedAt { get; set; }
        public bool IsRead { get; set; }
    }
}
