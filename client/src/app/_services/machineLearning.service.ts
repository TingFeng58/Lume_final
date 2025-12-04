import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, catchError } from 'rxjs';
import { environment } from '../../environments/environment';

export interface SentimentResult {
  username: string;
  sentiment: number;
  confidence: number;
  raw_prediction: string;
}

export interface SentimentPayload {
  senderUsername: string;
  content: string;
}

@Injectable({
  providedIn: 'root',
})
export class MachineLearningService {
  apiUrl = environment.machineLearningUrl;

  constructor(private http: HttpClient) {}

  analyzeSentimentBatch(
    payload: SentimentPayload[]
  ): Observable<SentimentResult> {
    // Return empty observable on error - sentiment analysis is optional
    return this.http.post<SentimentResult>(`${this.apiUrl}/sentiment/batch`, {
      messages: payload,
    }).pipe(
      catchError((error) => {
        // Silently handle errors - sentiment analysis is optional
        console.warn('Sentiment analysis service unavailable (non-critical):', error);
        // Return empty observable to prevent error propagation
        return of({} as SentimentResult);
      })
    );
  }
}
