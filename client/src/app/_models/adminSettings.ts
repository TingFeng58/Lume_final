export interface AdminSettings {
  // General Settings
  photoReviewTimeLimitHours: number;
  batchProcessingSize: number;
  
  // AI Moderation Settings
  aiModerationEnabled: boolean;
  aiAutoApproveEnabled: boolean;
  aiConfidenceThreshold: number;
  
  // Notification Settings
  emailNotificationsEnabled: boolean;
  dashboardNotificationsEnabled: boolean;
  aiAlertsEnabled: boolean;
  
  // System Settings
  dataRetentionDays: number;
  backupFrequency: 'Daily' | 'Weekly' | 'Monthly';
}
