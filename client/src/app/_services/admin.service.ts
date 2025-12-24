import { inject, Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
import { HttpClient, HttpParams } from '@angular/common/http';
import { User } from '../_models/user';
import { Photo } from '../_models/photo';
import { Report } from '../_models/report';
import { UserActivity } from '../_models/userActivity';
import { DashboardStats } from '../_models/dashboardStats';
import { AdminSettings } from '../_models/adminSettings';
import { Subject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class AdminService {
  baseUrl = environment.apiUrl;

  private http: HttpClient = inject(HttpClient);

  // Subject to trigger notification count refresh
  private refreshCountsSubject = new Subject<void>();
  refreshCounts$ = this.refreshCountsSubject.asObservable();

  constructor() { }

  // Call this to trigger sidebar count refresh
  triggerCountRefresh(): void {
    this.refreshCountsSubject.next();
  }

  getUsersWithRoles() {
    return this.http.get<User[]>(this.baseUrl + 'admin/users-with-roles');
  }

  updatedUserRoles(username: string, roles: any[]) {
    return this.http.post<string[]>(this.baseUrl + 'admin/edit-roles/'
      + username + '?roles=' + roles, {})
  }

  getPhotosForApproval() {
    return this.http.get<Photo[]>(this.baseUrl + 'admin/photos-to-moderate');
  }

  approvePhoto(photoId: number) {
    return this.http.post(this.baseUrl + 'admin/approve-photo/' + photoId, {});
  }

  rejectPhoto(photoId: number, reason?: string) {
    return this.http.post(this.baseUrl + 'admin/reject-photo/' + photoId, { reason });
  }

  getPhotoRejections(username: string) {
    return this.http.get<any[]>(this.baseUrl + 'admin/photo-rejections/' + username);
  }

  markRejectionAsRead(rejectionId: number) {
    return this.http.put(this.baseUrl + 'admin/photo-rejections/' + rejectionId + '/read', {});
  }

  // Dashboard methods
  getDashboardStats() {
    return this.http.get<DashboardStats>(this.baseUrl + 'admin/dashboard/stats');
  }

  getRecentActivity() {
    return this.http.get<UserActivity[]>(this.baseUrl + 'admin/dashboard/activity');
  }

  // User management methods
  getUsers(search?: string, status?: string, role?: string) {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    if (status) params = params.set('status', status);
    if (role) params = params.set('role', role);
    return this.http.get<any[]>(this.baseUrl + 'admin/users', { params });
  }

  toggleUserVerification(username: string) {
    return this.http.put<{ isVerified: boolean }>(this.baseUrl + 'admin/users/' + username + '/verify', {});
  }

  suspendUser(username: string) {
    return this.http.put<{ status: string }>(this.baseUrl + 'admin/users/' + username + '/suspend', {});
  }

  banUser(username: string) {
    return this.http.put<{ status: string }>(this.baseUrl + 'admin/users/' + username + '/ban', {});
  }

  activateUser(username: string) {
    return this.http.put<{ status: string }>(this.baseUrl + 'admin/users/' + username + '/activate', {});
  }

  // Reports methods
  getReports(status?: string) {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    return this.http.get<Report[]>(this.baseUrl + 'admin/reports', { params });
  }

  getReport(id: number) {
    return this.http.get<Report>(this.baseUrl + 'admin/reports/' + id);
  }

  resolveReport(id: number) {
    return this.http.put(this.baseUrl + 'admin/reports/' + id + '/resolve', {});
  }

  suspendUserFromReport(id: number) {
    return this.http.post(this.baseUrl + 'admin/reports/' + id + '/suspend-user', {});
  }

  banUserFromReport(id: number) {
    return this.http.post(this.baseUrl + 'admin/reports/' + id + '/ban-user', {});
  }

  // Settings methods
  getSettings() {
    return this.http.get<AdminSettings>(this.baseUrl + 'admin/settings');
  }

  updateSettings(settings: AdminSettings) {
    return this.http.put<AdminSettings>(this.baseUrl + 'admin/settings', settings);
  }

  // Unsuspend request methods
  getUnsuspendRequest(requestId: number) {
    return this.http.get<any>(this.baseUrl + 'admin/unsuspend-requests/' + requestId);
  }

  approveUnsuspendRequest(requestId: number, reviewNotes?: string) {
    return this.http.post(this.baseUrl + 'admin/unsuspend-requests/' + requestId + '/approve', { reviewNotes });
  }

  rejectUnsuspendRequest(requestId: number, reviewNotes?: string) {
    return this.http.post(this.baseUrl + 'admin/unsuspend-requests/' + requestId + '/reject', { reviewNotes });
  }

  // Verification request methods
  getVerificationRequests(status: string = 'Pending') {
    let params = new HttpParams().set('status', status);
    return this.http.get<any[]>(this.baseUrl + 'admin/verification-requests', { params });
  }

  getVerificationRequest(requestId: number) {
    return this.http.get<any>(this.baseUrl + 'admin/verification-requests/' + requestId);
  }

  approveVerificationRequest(requestId: number) {
    return this.http.put(this.baseUrl + 'admin/verification-requests/' + requestId + '/approve', {});
  }

  rejectVerificationRequest(requestId: number, reason: string) {
    return this.http.put(this.baseUrl + 'admin/verification-requests/' + requestId + '/reject', { reason });
  }

  getPendingVerificationsCount() {
    return this.http.get<{ count: number }>(this.baseUrl + 'admin/verification-requests/count');
  }
}
