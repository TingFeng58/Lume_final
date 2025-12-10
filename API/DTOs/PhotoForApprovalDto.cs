namespace API;
public class PhotoForApprovalDto
{
    public int Id { get; set; }
    public required string Url { get; set; }
    public string Username { get; set; }
    public string UserPhotoUrl { get; set; }
    public int UserId { get; set; }
    public bool IsApproved { get; set; }
    public DateTime? UploadedAt { get; set; }
}