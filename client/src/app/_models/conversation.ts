export interface Conversation {
  otherUsername: string;
  otherPhotoUrl: string;
  lastMessageContent: string;
  lastMessageDate?: Date;
  isUnread: boolean;
  unreadCount: number;
  isOnline?: boolean;
}

