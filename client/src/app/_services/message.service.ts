import { inject, Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { getPaginatedResult, getPaginationHeaders } from './paginationHelper';
import { Message } from '../_models/message';
import { Conversation } from '../_models/conversation';
import { HubConnection, HubConnectionBuilder, HubConnectionState, IRetryPolicy, RetryContext } from '@microsoft/signalr';
import { User } from '../_models/user';
import { BehaviorSubject, take } from 'rxjs';
import { Group } from '../_models/group';

@Injectable({
  providedIn: 'root'
})
export class MessageService {

  baseUrl = environment.apiUrl;
  hubUrl = environment.hubUrl;

  private hubConnection?: HubConnection;
  private messageThreadSource = new BehaviorSubject<Message[]>([]);
  messsageThread$ = this.messageThreadSource.asObservable();
  private http: HttpClient = inject(HttpClient);

  constructor() { }

  // Connection lock to prevent race conditions
  private isConnecting = false;

  async createHubConnection(user: User, otherUsername: string) {
    // Prevent multiple simultaneous connection attempts
    if (this.isConnecting) {
      console.log('Connection already in progress, skipping...');
      return;
    }

    this.isConnecting = true;

    try {
      // Stop existing connection if any and wait for it to fully close
      if (this.hubConnection) {
        await this.stopHubConnection();
        // Brief delay to ensure connection is fully closed
        await new Promise(resolve => setTimeout(resolve, 300));
      }

      // Create custom retry policy with exponential backoff
      const retryPolicy: IRetryPolicy = {
        nextRetryDelayInMilliseconds: (retryContext: RetryContext) => {
          // Exponential backoff: 0s, 2s, 10s, 30s
          if (retryContext.previousRetryCount === 0) return 0;
          if (retryContext.previousRetryCount === 1) return 2000;
          if (retryContext.previousRetryCount === 2) return 10000;
          return 30000;
        }
      };

      this.hubConnection = new HubConnectionBuilder()
        .withUrl(this.hubUrl + 'message?user=' + otherUsername, {
          accessTokenFactory: () => user.token
        })
        .withAutomaticReconnect(retryPolicy)
        .build();

      // Set up event handlers before starting connection
      this.hubConnection.on('ReceiveMessageThread', messages => {
        this.messageThreadSource.next(messages);
      });

      this.hubConnection.on('UpdatedGroup', (group: Group) => {
        if (group.connections.some(x => x.username === otherUsername)) {
          this.messsageThread$.pipe(take(1)).subscribe({
            next: messages => {
              messages.forEach(message => {
                if (!message.dateRead) {
                  message.dateRead = new Date(Date.now());
                }
              })
              this.messageThreadSource.next([...messages]);
            }
          })
        }
      })

      this.hubConnection.on('NewMessage', message => {
        this.messsageThread$.pipe(take(1)).subscribe({
          next: messages => {
            this.messageThreadSource.next([...messages, message])
          }
        })
      });

      // Handle reconnection events
      this.hubConnection.onreconnecting((error) => {
        console.log('SignalR reconnecting...', error);
      });

      this.hubConnection.onreconnected((connectionId) => {
        console.log('SignalR reconnected:', connectionId);
      });

      this.hubConnection.onclose((error) => {
        console.log('SignalR connection closed:', error);
        if (error) {
          console.error('Connection closed due to error:', error);
        }
      });

      // Start connection
      await this.hubConnection.start();
      console.log('SignalR connection established');
    } catch (error) {
      console.error('Error starting SignalR connection:', error);
      // Don't throw - let automatic reconnect handle it
    } finally {
      this.isConnecting = false;
    }
  }

  async stopHubConnection(): Promise<void> {
    if (this.hubConnection) {
      try {
        await this.hubConnection.stop();
        this.hubConnection = undefined;
      } catch (error) {
        console.warn('Error stopping hub connection:', error);
      }
    }
  }

  getMessages(pageNumber: number, pageSize: number, container: string) {
    let params = getPaginationHeaders(pageNumber, pageSize);

    params = params.append("Container", container);

    return getPaginatedResult<Message[]>(this.baseUrl + 'messages', params, this.http);
  }

  getMessageThread(username: string) {
    return this.http.get<Message[]>(this.baseUrl + 'messages/thread/' + username);
  }

  async sendMessage(username: string, content: string, photoUrl?: string, publicId?: string, replyToMessageId?: number): Promise<void> {
    if (!this.hubConnection) {
      console.error('Hub connection not established');
      throw new Error('Connection not established. Please refresh the page.');
    }

    // Helper function to get current state without type narrowing issues
    const getState = () => this.hubConnection!.state;

    // Check connection state and wait if connecting
    if (getState() === HubConnectionState.Connecting) {
      // Wait for connection to be established (max 5 seconds)
      let attempts = 0;
      while (getState() === HubConnectionState.Connecting && attempts < 50) {
        await new Promise(resolve => setTimeout(resolve, 100));
        attempts++;
      }
    }

    // Check connection state and handle accordingly
    const currentState = getState();

    if (currentState === HubConnectionState.Connected) {
      // Connection is ready, proceed to send
    } else if (currentState === HubConnectionState.Disconnected) {
      // Try to start connection if it's disconnected
      try {
        await this.hubConnection.start();
        // Wait a bit for connection to stabilize
        await new Promise(resolve => setTimeout(resolve, 300));

        // Verify connection is now established
        if (getState() !== HubConnectionState.Connected) {
          throw new Error('Failed to establish connection. Please refresh the page.');
        }
      } catch (error: any) {
        console.error('Failed to restart connection:', error);
        const errorMsg = error?.message || 'Connection lost. Please refresh the page.';
        throw new Error(errorMsg);
      }
    } else if (currentState === HubConnectionState.Reconnecting) {
      // Wait for reconnection (max 3 seconds)
      let attempts = 0;
      while (getState() === HubConnectionState.Reconnecting && attempts < 30) {
        await new Promise(resolve => setTimeout(resolve, 100));
        attempts++;
        if (getState() === HubConnectionState.Connected) {
          break; // Successfully reconnected
        }
      }
      // Check final state after reconnection attempt
      if (getState() !== HubConnectionState.Connected) {
        throw new Error('Connection is reconnecting. Please wait a moment and try again.');
      }
    } else {
      // For any other state (Disconnecting, Connecting, etc.), wait a bit and check again
      await new Promise(resolve => setTimeout(resolve, 500));

      const newState = getState();
      if (newState === HubConnectionState.Disconnected) {
        try {
          await this.hubConnection.start();
          await new Promise(resolve => setTimeout(resolve, 300));
        } catch (error: any) {
          throw new Error(error?.message || 'Connection not ready. Please refresh the page.');
        }
      }

      if (getState() !== HubConnectionState.Connected) {
        throw new Error('Connection not ready. Please refresh the page.');
      }
    }

    try {
      // Add timeout to prevent hanging
      const sendPromise = this.hubConnection.invoke('SendMessage', {
        recipientUsername: username,
        content: content || '',
        photoUrl: photoUrl || '',
        publicId: publicId || '',
        replyToMessageId: replyToMessageId || null
      });
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Message send timeout. Please try again.')), 10000)
      );

      await Promise.race([sendPromise, timeoutPromise]);
    } catch (error: any) {
      console.error('Error sending message:', error);

      // Check if it's a timeout error
      if (error?.message?.includes('timeout')) {
        throw error;
      }

      // Provide more specific error messages
      if (error?.message) {
        throw new Error(error.message);
      } else if (typeof error === 'string') {
        throw new Error(error);
      } else {
        throw new Error('Failed to send message. Please check your connection and try again.');
      }
    }
  }

  deleteMessage(id: number) {
    return this.http.delete(this.baseUrl + 'messages/' + id)
  }

  editMessage(id: number, content: string) {
    return this.http.put(this.baseUrl + 'messages/' + id, { content });
  }

  addReaction(messageId: number, emoji: string) {
    return this.http.post(this.baseUrl + 'messages/' + messageId + '/reactions', { emoji });
  }

  removeReaction(messageId: number, emoji: string) {
    return this.http.delete(this.baseUrl + 'messages/' + messageId + '/reactions/' + encodeURIComponent(emoji));
  }

  pinMessage(messageId: number) {
    return this.http.put<{ isPinned: boolean }>(this.baseUrl + 'messages/' + messageId + '/pin', {});
  }

  getConversations() {
    return this.http.get<Conversation[]>(this.baseUrl + 'messages/conversations');
  }

  uploadMessagePhoto(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<{ url: string; publicId: string }>(this.baseUrl + 'messages/upload', formData);
  }

  getChatStatus(recipientUsername: string) {
    return this.http.get<{
      isMatched: boolean;
      messagesSent: number;
      messagesRemaining: number;
      recipientKnownAs: string;
    }>(this.baseUrl + 'messages/status/' + recipientUsername);
  }
}
