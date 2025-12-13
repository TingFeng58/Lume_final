namespace API.DTOs
{
    public class ConversationDto
    {
        public string OtherUsername { get; set; }
        public string OtherPhotoUrl { get; set; }
        public string LastMessageContent { get; set; }
        public DateTime? LastMessageDate { get; set; }
        public bool IsUnread { get; set; }
        public int UnreadCount { get; set; }
        public bool IsOnline { get; set; }
    }
}

