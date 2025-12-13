export interface User {
  username: string;
  token: string;
  photoUrl: string;
  knownAs: string;
  gender: string;
  roles: string[];
  isVerified?: boolean;
  status?: 'Active' | 'Suspended' | 'Banned';
  suspendedUntil?: string;
  suspensionReason?: string;
}

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  knownAs: string;
  isVerified: boolean;
  status: 'Active' | 'Suspended' | 'Banned';
  roles: string[];
  created: Date;
  photoUrl?: string;
}