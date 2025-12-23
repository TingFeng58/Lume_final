namespace API.DTOs
{
    public class MessageDto
    {
        public int Id { get; set; }
        public int SenderId { get; set; }
        public string SenderUsername { get; set; }
        public string SenderPhotoUrl { get; set; }
        public int RecipientId { get; set; }
        public string RecipientUsername { get; set; }
        public string RecipientPhotoUrl { get; set; }
        public string Content { get; set; }
        public string PhotoUrl { get; set; }
        public DateTime? DateRead { get; set; }
        public DateTime MessageSent { get; set; } = DateTime.UtcNow;
        public bool SenderDeleted { get; set; }
        public bool RecipientDeleted { get; set; }
        
        // Reply feature
        public int? ReplyToMessageId { get; set; }
        public ReplyMessageDto ReplyToMessage { get; set; }
        
        // Pin feature
        public bool IsPinned { get; set; }
        
        // Reactions
        public List<MessageReactionDto> Reactions { get; set; } = new List<MessageReactionDto>();
    }
    
    public class ReplyMessageDto
    {
        public int Id { get; set; }
        public string SenderUsername { get; set; }
        public string Content { get; set; }
        public string PhotoUrl { get; set; }
    }
}
