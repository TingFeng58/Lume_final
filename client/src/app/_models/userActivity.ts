export interface UserActivity {
  id: number;
  activityType: 'PhotoUpload' | 'UserRegistered' | 'ReportCreated' | 'MatchCreated';
  username: string;
  description: string;
  created: Date;
  icon: string;
}
