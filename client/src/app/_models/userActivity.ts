export interface UserActivity {
  id: number;
  activityType: 'PhotoUpload' | 'UserRegistered' | 'ReportCreated' | 'MatchCreated' | 'UnsuspendRequest';
  username: string;
  description: string;
  created: Date;
  icon: string;
  referenceId?: number;
  metadata?: {
    reason?: string;
    userId?: number;
    suspendedUntil?: string;
    suspensionReason?: string;
  };
}
