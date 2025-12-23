namespace API.Entities
{
    public class MessageReaction
    {
        public int Id { get; set; }
        public int MessageId { get; set; }
        public Message Message { get; set; }
        public int UserId { get; set; }
        public AppUser User { get; set; }
        public string Emoji { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
