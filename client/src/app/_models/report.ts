export interface Report {
  id: number;
  reporterUsername: string;
  reporterId: string;
  reportedUserUsername: string;
  reportedUserId: string;
  reason: string;
  description: string;
  screenshotUrl?: string;
  status: 'Pending' | 'Resolved';
  created: Date;
  resolvedAt?: Date;
  resolvedByUsername?: string;
}
