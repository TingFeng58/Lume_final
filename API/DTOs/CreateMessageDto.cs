namespace API.DTOs
{
    public class CreateMessageDto
    {
        public string RecipientUsername { get; set; }
        public string Content { get; set; }
        public string PhotoUrl { get; set; }
        public string PublicId { get; set; }
        public int? ReplyToMessageId { get; set; }
    }
}
