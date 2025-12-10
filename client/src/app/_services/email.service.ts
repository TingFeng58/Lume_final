import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class EmailService {
  baseUrl = environment.apiUrl;

  constructor(private http: HttpClient) { }

  sendVerificationEmail(): Observable<any> {
    return this.http.post(`${this.baseUrl}account/send-verification-email`, {});
  }

  verifyEmail(token: string, email: string): Observable<any> {
    return this.http.post(`${this.baseUrl}account/verify-email?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`, {});
  }
}


