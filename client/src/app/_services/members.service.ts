import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment.development';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Member } from '../_models/member';
import { map, of, take } from 'rxjs';
import { PaginatedResult } from '../_models/pagination';
import { UserParams } from '../_models/userParams';
import { AccountService } from './account.service';
import { User } from '../_models/user';
import { getPaginatedResult, getPaginationHeaders } from './paginationHelper';
import { NotificationPreferences } from '../_models/notification-preferences';

@Injectable({
  providedIn: 'root'
})
export class MembersService {

  baseUrl = environment.apiUrl;

  private http: HttpClient = inject(HttpClient);
  private accountService: AccountService = inject(AccountService);

  members: Member[] = [];
  memberCache = new Map();
  userParams: UserParams | undefined;
  user: User | undefined;

  constructor() {
    this.accountService.currentUser$.pipe(take(1)).subscribe({
      next: user => {
        if (user) {
          this.userParams = new UserParams(user);
          this.user = user;
        }
      }
    })
  }

  getUserParams() {
    return this.userParams;
  }

  setUserParams(params: UserParams) {
    this.userParams = params;
  }

  resetUserParams() {
    if (this.user) {
      this.userParams = new UserParams(this.user);
      return this.userParams;
    }

    return;
  }

  getMembers(userParams: UserParams) {
    const response = this.memberCache.get(Object.values(userParams).join('-'));

    if (response) return of(response);

    let params = getPaginationHeaders(userParams.pageNumber, userParams.pageSize);

    params = params.append('minAge', userParams.minAge);
    params = params.append('maxAge', userParams.maxAge);
    params = params.append('gender', userParams.gender);
    params = params.append('orderBy', userParams.orderBy);
    if (userParams.goal) {
      params = params.append('goal', userParams.goal);
    }
    if (userParams.interests && userParams.interests.length > 0) {
      params = params.append('interests', userParams.interests.join(','));
    }

    return getPaginatedResult<Member[]>(this.baseUrl + 'users', params, this.http).pipe(
      map(response => {
        this.memberCache.set(Object.values(userParams).join('-'), response);
        return response;
      })
    );
  }

  getMember(username: string) {
    const member = [...this.memberCache.values()]
      .reduce((arr, elem) => arr.concat(elem.result), [])
      .find((member: Member) => member.userName === username);

    if (member) return of(member);

    return this.http.get<Member>(this.baseUrl + 'users/' + username);
  }

  updateMember(member: Partial<Member>) {
    return this.http.put(this.baseUrl + 'users', member).pipe(
      map(() => {
        // Update local cache if member exists in members array
        if (this.members && member.userName) {
          const index = this.members.findIndex(m => m.userName === member.userName);
          if (index > -1) {
            this.members[index] = { ...this.members[index], ...member };
          }
        }
        // Clear cache to force refresh
        this.memberCache.clear();
      })
    );
  }

  setMainPhoto(photoId: number) {
    return this.http.put(this.baseUrl + 'users/set-main-photo/' + photoId, {});
  }

  deletePhoto(photoId: number) {
    return this.http.delete(this.baseUrl + 'users/delete-photo/' + photoId);
  }

  addLike(username: string) {
    return this.http.post(this.baseUrl + 'likes/' + username, {});
  }

  getLikes(predicate: string, pageNumber: number, pageSize: number) {

    let params = getPaginationHeaders(pageNumber, pageSize);

    params = params.append('predicate', predicate);

    return getPaginatedResult<Member[]>(this.baseUrl + 'likes', params, this.http);
  }

  getMutualLikes(pageNumber: number, pageSize: number) {
    return this.getLikes('mutual', pageNumber, pageSize);
  }

  checkMutualMatch(username: string) {
    // This would require a new endpoint, but for now we can check by getting mutual likes
    return this.getMutualLikes(1, 100).pipe(
      map(response => {
        if (response.result) {
          return response.result.some(member => member.userName === username);
        }
        return false;
      })
    );
  }

  removeLike(username: string) {
    return this.http.delete(this.baseUrl + 'likes/' + username);
  }

  blockUser(username: string) {
    return this.http.post(this.baseUrl + 'users/block/' + username, {});
  }

  unblockUser(username: string) {
    return this.http.delete(this.baseUrl + 'users/block/' + username);
  }

  reportUser(username: string, reason: string, description?: string, screenshot?: File) {
    const formData = new FormData();
    formData.append('reason', reason);
    if (description) {
      formData.append('description', description);
    }
    if (screenshot) {
      formData.append('screenshot', screenshot);
    }
    return this.http.post(this.baseUrl + 'users/report/' + username, formData);
  }

  hideUser(username: string) {
    return this.http.post(this.baseUrl + 'users/hide/' + username, {});
  }

  unhideUser(username: string) {
    return this.http.delete(this.baseUrl + 'users/hide/' + username);
  }

  getBlockedUsers() {
    return this.http.get<any[]>(this.baseUrl + 'users/blocked');
  }

  getNotificationPreferences() {
    return this.http.get<NotificationPreferences>(this.baseUrl + 'users/notification-preferences');
  }

  updateNotificationPreferences(preferences: NotificationPreferences) {
    return this.http.put(this.baseUrl + 'users/notification-preferences', preferences);
  }

  // Photo rejection methods
  getPhotoRejections() {
    return this.http.get<any[]>(this.baseUrl + 'users/photo-rejections');
  }

  markRejectionAsRead(rejectionId: number) {
    return this.http.put(this.baseUrl + 'users/photo-rejections/' + rejectionId + '/read', {});
  }

  // Verification badge methods
  getVerificationStatus() {
    return this.http.get<any>(this.baseUrl + 'users/verification-status');
  }

  requestVerification() {
    return this.http.post<any>(this.baseUrl + 'users/request-verification', {});
  }

  checkVerificationStatus() {
    return this.http.post<any>(this.baseUrl + 'users/check-verification-status', {});
  }
}
