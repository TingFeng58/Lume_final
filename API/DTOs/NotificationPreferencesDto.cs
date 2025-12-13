namespace API.DTOs
{
    public class EmailNotificationPreferencesDto
    {
        public bool NewMatches { get; set; } = true;
        public bool Messages { get; set; } = true;
    }

    public class PushNotificationPreferencesDto
    {
        public bool NewMatches { get; set; } = true;
        public bool Messages { get; set; } = true;
    }

    public class NotificationPreferencesDto
    {
        public EmailNotificationPreferencesDto EmailNotifications { get; set; } = new();
        public PushNotificationPreferencesDto PushNotifications { get; set; } = new();
        public string ThemePreference { get; set; } = "system";
    }
}

