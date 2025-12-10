namespace API.DTOs
{
    public class AdminSettingsDto
    {
        // General Settings
        public int PhotoReviewTimeLimitHours { get; set; } = 24;
        public int BatchProcessingSize { get; set; } = 25;
        
        // AI Moderation Settings
        public bool AiModerationEnabled { get; set; } = true;
        public bool AiAutoApproveEnabled { get; set; } = true;
        public int AiConfidenceThreshold { get; set; } = 85;
        
        // Notification Settings
        public bool EmailNotificationsEnabled { get; set; } = true;
        public bool DashboardNotificationsEnabled { get; set; } = true;
        public bool AiAlertsEnabled { get; set; } = true;
        
        // System Settings
        public int DataRetentionDays { get; set; } = 90;
        public string BackupFrequency { get; set; } = "Weekly"; // Daily, Weekly, Monthly
    }
}

