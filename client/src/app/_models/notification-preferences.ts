export interface EmailNotificationPreferences {
  newMatches: boolean;
  messages: boolean;
}

export interface PushNotificationPreferences {
  newMatches: boolean;
  messages: boolean;
}

export interface NotificationPreferences {
  emailNotifications: EmailNotificationPreferences;
  pushNotifications: PushNotificationPreferences;
  themePreference: 'system' | 'light' | 'dark';
}

