namespace API.DTOs
{
    public class MessageReactionDto
    {
        public string Emoji { get; set; }
        public string Username { get; set; }
    }
    
    public class AddReactionDto
    {
        public string Emoji { get; set; }
    }
}
