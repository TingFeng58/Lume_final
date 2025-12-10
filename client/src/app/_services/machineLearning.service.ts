import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, catchError } from 'rxjs';
import { environment } from '../../environments/environment';
import { Message } from '../_models/message';

export interface SentimentResult {
  username: string;
  sentiment: number;
  confidence: number;
  raw_prediction: string;
  cached?: boolean;
}

export interface SentimentPayload {
  senderUsername: string;
  content: string;
}

export interface ConversationTipsResponse {
  tips: string[];
  source?: 'gemini' | 'fallback';
  error?: string;
}

export interface QuickRepliesResponse {
  suggestions: string[];
  source?: 'gemini' | 'fallback';
  error?: string;
}

export interface ProfileTextEnhancementResponse {
  enhanced: string;
  source?: 'gemini' | 'fallback';
  original?: string;
  error?: string;
  message?: string;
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

  analyzeSentimentSingle(content: string, senderUsername: string): Observable<SentimentResult> {
    return this.http.post<SentimentResult>(`${this.apiUrl}/sentiment/analyze`, {
      senderUsername,
      content
    }).pipe(
      catchError((error) => {
        console.warn('Sentiment analysis failed (non-critical):', error);
        // Return neutral sentiment on error
        return of({
          username: senderUsername,
          sentiment: 50,
          confidence: 0.5,
          raw_prediction: 'NEUTRAL'
        } as SentimentResult);
      })
    );
  }

  getConversationTips(messages: Message[], currentMessage: string, sentiment?: SentimentResult): Observable<ConversationTipsResponse> {
    const payload = {
      messages: messages.map(msg => ({
        senderUsername: msg.senderUsername,
        content: msg.content
      })),
      currentMessage: currentMessage,
      sentiment: sentiment || null
    };

    return this.http.post<ConversationTipsResponse>(`${this.apiUrl}/ai/conversation-tips`, payload).pipe(
      catchError((error) => {
        console.warn('AI conversation tips failed (non-critical):', error);
        // Return fallback tips
        return of({
          tips: this.getFallbackTips(messages.length),
          source: 'fallback'
        } as ConversationTipsResponse);
      })
    );
  }

  getQuickReplies(messages: Message[], lastMessage: Message | null, currentMessage: string): Observable<QuickRepliesResponse> {
    const payload = {
      messages: messages.map(msg => ({
        senderUsername: msg.senderUsername,
        content: msg.content
      })),
      lastMessage: lastMessage ? {
        senderUsername: lastMessage.senderUsername,
        content: lastMessage.content
      } : null,
      currentMessage: currentMessage
    };

    return this.http.post<QuickRepliesResponse>(`${this.apiUrl}/ai/quick-replies`, payload).pipe(
      catchError((error) => {
        console.warn('AI quick replies failed (non-critical):', error);
        // Return fallback suggestions
        return of({
          suggestions: this.getFallbackQuickReplies(messages, lastMessage),
          source: 'fallback'
        } as QuickRepliesResponse);
      })
    );
  }

  private getFallbackTips(messageCount: number): string[] {
    if (messageCount < 5) {
      return [
        "Start with a friendly greeting! 👋",
        "Ask about their day to show interest",
        "Share something positive about your day"
      ];
    } else if (messageCount < 15) {
      return [
        "Ask follow-up questions to keep the conversation flowing",
        "Share a personal story or experience",
        "Find common interests to discuss"
      ];
    } else if (messageCount < 30) {
      return [
        "Suggest meeting up for coffee or a casual activity",
        "Share your weekend plans and ask about theirs",
        "Show genuine interest in their hobbies and passions"
      ];
    } else {
      return [
        "Plan a specific date or activity together",
        "Share deeper thoughts and feelings",
        "Express your feelings openly and honestly"
      ];
    }
  }

  private getFallbackQuickReplies(messages: Message[], lastMessage: Message | null): string[] {
    const lastMessageText = lastMessage?.content?.toLowerCase() || '';
    
    if (lastMessageText.includes('meet') || lastMessageText.includes('coffee') || lastMessageText.includes('date')) {
      return [
        "That sounds great! I'd love to meet up ☕",
        "I'm free this weekend! What did you have in mind?",
        "Sure! Where were you thinking?"
      ];
    } else if (lastMessageText.includes('how') && (lastMessageText.includes('day') || lastMessageText.includes('going'))) {
      return [
        "Going great! How about yours? 😊",
        "Pretty good! What about you?",
        "Doing well! Thanks for asking!"
      ];
    } else if (lastMessageText.includes('?')) {
      return [
        "That's a great question!",
        "I'd love to tell you more about that!",
        "Sure! Let me think..."
      ];
    } else {
      return [
        "That sounds great!",
        "I'd love to hear more about that",
        "Sure! That works for me"
      ];
    }
  }

  enhanceProfileText(text: string): Observable<ProfileTextEnhancementResponse> {
    return this.http.post<ProfileTextEnhancementResponse>(`${this.apiUrl}/ai/enhance-profile-text`, {
      text: text
    }).pipe(
      catchError((error) => {
        console.warn('Profile text enhancement failed (non-critical):', error);
        // Return original text on error
        return of({
          enhanced: text,
          source: 'fallback',
          original: text,
          error: error.message
        } as ProfileTextEnhancementResponse);
      })
    );
  }
}
