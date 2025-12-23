namespace API.Entities
{
    public class Message
    {
        public int Id { get; set; }
        public int SenderId { get; set; }
        public string SenderUsername { get; set; }
        public AppUser Sender { get; set; }
        public int RecipientId { get; set; }
        public string RecipientUsername { get; set; }
        public AppUser Recipient { get; set; }
        public string Content { get; set; }
        public string PhotoUrl { get; set; }
        public string PublicId { get; set; }
        public DateTime? DateRead { get; set; }
        public DateTime MessageSent { get; set; } = DateTime.UtcNow;
        public bool SenderDeleted { get; set; }
        public bool RecipientDeleted { get; set; }
        
        // Reply feature
        public int? ReplyToMessageId { get; set; }
        public Message ReplyToMessage { get; set; }
        
        // Pin feature
        public bool IsPinned { get; set; }
        
        // Reactions
        public ICollection<MessageReaction> Reactions { get; set; } = new List<MessageReaction>();
    }
}
