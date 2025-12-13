import {
  Component,
  inject,
  Input,
  OnInit,
  OnChanges,
  SimpleChanges,
  ViewChild,
  ElementRef,
  AfterViewChecked,
  OnDestroy,
  HostListener,
} from '@angular/core';
import { MessageService } from '../../_services/message.service';
import { TimeagoPipe } from '../../_pipes/timeago.pipe';
import { FormsModule, NgForm } from '@angular/forms';
import { CommonModule, AsyncPipe } from '@angular/common';
import { map, take, debounceTime, distinctUntilChanged, Subject, switchMap, takeUntil, of, EMPTY, timeout, catchError } from 'rxjs';
import { MachineLearningService } from '../../_services/machineLearning.service';
import { AccountService } from '../../_services/account.service';
import { MembersService } from '../../_services/members.service';
import { PresenceService } from '../../_services/presence.service';
import { Member } from '../../_models/member';
import { User } from '../../_models/user';
import { Message } from '../../_models/message';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BsDropdownModule } from 'ngx-bootstrap/dropdown';
import { ProfilePreviewComponent } from '../../shared/profile-preview/profile-preview.component';

@Component({
  selector: 'app-member-messages',
  standalone: true,
  imports: [TimeagoPipe, FormsModule, CommonModule, AsyncPipe, BsDropdownModule, ProfilePreviewComponent],
  templateUrl: './member-messages.component.html',
  styleUrl: './member-messages.component.scss',
})
export class MemberMessagesComponent implements OnInit, OnChanges, AfterViewChecked, OnDestroy {
  @ViewChild('messageForm') messageForm?: NgForm;
  @ViewChild('chatHistory') chatHistory?: ElementRef;
  @ViewChild('fileInput') fileInput?: ElementRef<HTMLInputElement>;
  @ViewChild('emojiPicker') emojiPicker?: ElementRef;

  @Input() username?: string;

  public messageService: MessageService = inject(MessageService);
  public sentimentService: MachineLearningService = inject(MachineLearningService);
  private accountService: AccountService = inject(AccountService);
  private membersService: MembersService = inject(MembersService);
  public presenceService: PresenceService = inject(PresenceService);
  private router: Router = inject(Router);
  private toastr: ToastrService = inject(ToastrService);
  
  messageContent = '';
  currentUser: User | null = null;
  otherMember: Member | null = null;
  messages: Message[] = [];
  showProfileModal = false;
  selectedMember: Member | null = null;
  hasLikedSelectedMember = false;

  // File upload
  selectedFile: File | null = null;
  filePreviewUrl: string | null = null;
  isUploading = false;

  // Emoji picker
  showEmojiPicker = false;
  commonEmojis = ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😙', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶', '😶‍🌫️', '😵', '🤯', '🤠', '🥳', '😎', '🤓', '🧐', '😕', '😟', '🙁', '☹️', '😮', '😯', '😲', '😳', '🥺', '😦', '😧', '😨', '😰', '😥', '😢', '😭', '😱', '😖', '😣', '😞', '😓', '😩', '😫', '🥱', '😤', '😡', '😠', '🤬', '😈', '👿', '💀', '☠️', '💩', '🤡', '👹', '👺', '👻', '👽', '👾', '🤖', '😺', '😸', '😹', '😻', '😼', '😽', '🙀', '😿', '😾'];

  // Sentiment analysis properties
  currentSentiment: 'positive' | 'neutral' | 'negative' | null = null;
  sentimentScore: number | null = null;
  isAnalyzingSentiment = false;
  private messageContentSubject = new Subject<string>();

  // AI Assist properties
  aiAssistEnabled = false;
  conversationTips: string[] = [];
  showTipsBox = false;
  isLoadingTips = false;

  // Quick Reply properties
  quickReplies: string[] = [];
  isLoadingQuickReplies = false;
  showQuickReplies = false;
  private quickRepliesSubject = new Subject<void>();
  
  // Request cancellation
  private destroy$ = new Subject<void>();
  private sentimentAnalysisSubject = new Subject<string>();

  constructor() {
    this.accountService.currentUser$.pipe(take(1)).subscribe({
      next: user => this.currentUser = user
    });

    // Subscribe to message content changes with debounce for sentiment analysis
    // Reduced debounce to 800ms for faster feedback while still reducing API calls
    this.messageContentSubject.pipe(
      debounceTime(800), // Faster feedback - analyze after 800ms pause
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(content => {
      // Only analyze sentiment if message is long enough and user is still typing
      // Don't analyze for very short messages (less than 3 chars)
      if (content && content.trim().length >= 3) {
        this.sentimentAnalysisSubject.next(content);
      } else {
        this.currentSentiment = null;
        this.sentimentScore = null;
        this.isAnalyzingSentiment = false;
      }
    });

    // Sentiment analysis with request cancellation using switchMap
    this.sentimentAnalysisSubject.pipe(
      switchMap(content => {
        if (!this.currentUser || !content || content.trim().length < 3) {
          this.isAnalyzingSentiment = false; // Reset loading state
          return EMPTY;
        }
        this.isAnalyzingSentiment = true;
        return this.sentimentService.analyzeSentimentSingle(content, this.currentUser.username).pipe(
          timeout(5000), // 5 second timeout to prevent infinite loading
          catchError(err => {
            console.warn('Sentiment analysis failed:', err);
            this.isAnalyzingSentiment = false;
            this.currentSentiment = 'neutral'; // Fallback to neutral
            this.sentimentScore = 50;
            return of({ sentiment: 50, raw_prediction: 'NEUTRAL' } as any);
          })
        );
      }),
      takeUntil(this.destroy$)
    ).subscribe({
      next: (result) => {
        if (result && result.sentiment !== undefined) {
          this.sentimentScore = result.sentiment;
          
          // Map sentiment score to labels
          if (result.sentiment >= 70) {
            this.currentSentiment = 'positive';
          } else if (result.sentiment <= 39) {
            this.currentSentiment = 'negative';
          } else {
            this.currentSentiment = 'neutral';
          }
        }
        
        this.isAnalyzingSentiment = false;
        // Don't reload tips while typing - only after message is sent
      },
      error: (err) => {
        console.warn('Sentiment analysis error:', err);
        this.isAnalyzingSentiment = false;
        this.currentSentiment = 'neutral';
        this.sentimentScore = 50;
      }
    });

    // Subscribe to quick replies loading trigger with debounce
    this.quickRepliesSubject.pipe(
      debounceTime(500), // Reduced to 500ms for faster feedback
      takeUntil(this.destroy$)
    ).subscribe(() => {
      if (this.aiAssistEnabled && this.messageContent.trim().length === 0) {
        // Only load quick replies if input is empty (user hasn't started typing)
        this.loadQuickReplies();
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    // React to username input changes (when navigating between conversations)
    if (changes['username'] && !changes['username'].firstChange) {
      const previousUsername = changes['username'].previousValue;
      const currentUsername = changes['username'].currentValue;
      
      if (previousUsername !== currentUsername && currentUsername) {
        // Username changed, reinitialize chat
        this.initializeChat();
      }
    }
  }

  ngOnInit(): void {
    // Setup loaders with request cancellation (lazy initialization)
    this.setupConversationTipsLoader();
    this.setupQuickRepliesLoader();
    
    // Initialize with current username if available
    this.initializeChat();
    
    // Subscribe to real-time message updates
    this.messageService.messsageThread$.pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: messages => {
        if(messages) {
          const previousMessageCount = this.messages.length;
          this.messages = messages;
          
          // Check if new message was received from other user
          const newMessageReceived = messages.length > previousMessageCount && 
            messages.length > 0 && 
            !this.isMessageFromCurrentUser(messages[messages.length - 1]);
          
          // Reload AI tips if AI assist is enabled (debounced)
          if (this.aiAssistEnabled && this.showTipsBox && newMessageReceived) {
            this.loadConversationTips();
          }
          
          // Load quick replies if AI assist is enabled and new message received
          if (this.aiAssistEnabled && newMessageReceived) {
            this.triggerQuickRepliesLoad();
          }
        }
      }
    });
    
    // Defer non-critical operations to improve initial load time
    // Sentiment analysis is optional and should not block initial render
    if (typeof requestIdleCallback !== 'undefined') {
      requestIdleCallback(() => {
        this.getSentiment();
      }, { timeout: 3000 });
    } else {
      setTimeout(() => this.getSentiment(), 2000);
    }
  }

  ngOnDestroy(): void {
    // Complete all subscriptions to prevent memory leaks
    this.destroy$.next();
    this.destroy$.complete();
    this.messageContentSubject.complete();
    this.sentimentAnalysisSubject.complete();
    this.quickRepliesSubject.complete();
    this.conversationTipsSubject.complete();
    this.quickRepliesLoaderSubject.complete();
  }

  ngAfterViewChecked(): void {
    this.scrollToBottom();
  }

  scrollToBottom(): void {
    if(this.chatHistory) {
      try {
        this.chatHistory.nativeElement.scrollTop = this.chatHistory.nativeElement.scrollHeight;
      } catch(err) {}
    }
  }

  private initializeChat(): void {
    // Validate: Prevent user from chatting with themselves
    if(this.username && this.currentUser && this.username.toLowerCase() === this.currentUser.username.toLowerCase()) {
      console.warn('Cannot chat with yourself. Redirecting to messages list.');
      this.router.navigateByUrl('/messages');
      return;
    }
    
    if(this.username && this.currentUser) {
      // Clear previous messages
      this.messages = [];
      
      // Load member info immediately (non-blocking)
      this.loadMemberInfo();
      
      // Stop any existing connection first, then create new one
      this.messageService.stopHubConnection();
      
      // Initialize SignalR connection with minimal delay
      // Using requestAnimationFrame for better performance than setTimeout
      requestAnimationFrame(() => {
        try {
          this.messageService.createHubConnection(this.currentUser!, this.username!);
        } catch (error) {
          console.error('Error creating hub connection:', error);
        }
      });
      
      // Load message thread immediately (parallel with SignalR)
      this.messageService.getMessageThread(this.username).pipe(
        timeout(5000), // 5 second timeout
        catchError(err => {
          if(err.status !== 404) {
            console.warn('Error loading message thread:', err);
          }
          return of([]);
        }),
        takeUntil(this.destroy$)
      ).subscribe({
        next: messages => {
          this.messages = messages || [];
        }
      });
    }
  }

  loadMemberInfo() {
    if(this.username) {
      this.membersService.getMember(this.username).pipe(
        timeout(3000), // 3 second timeout for member info
        catchError(err => {
          console.warn('Error loading member info (non-critical):', err);
          return of(null);
        }),
        takeUntil(this.destroy$)
      ).subscribe({
        next: member => {
          if(member) {
            this.otherMember = member;
          }
        }
      });
    }
  }

  isMessageFromCurrentUser(message: Message): boolean {
    return message.senderUsername === this.currentUser?.username;
  }

  getOtherUserPhoto(): string {
    // If we have otherMember loaded, use it
    if(this.otherMember?.photoUrl) {
      return this.otherMember.photoUrl;
    }
    
    // Otherwise, try to get from messages
    if(this.messages && this.messages.length > 0) {
      const firstMessage = this.messages[0];
      const photoUrl = this.isMessageFromCurrentUser(firstMessage) 
        ? firstMessage.recipientPhotoUrl 
        : firstMessage.senderPhotoUrl;
      if(photoUrl) {
        return photoUrl;
      }
    }
    
    // Fallback to default
    return './assets/user.png';
  }

  getOtherUserName(): string {
    // If we have otherMember loaded, use it
    if(this.otherMember?.knownAs) {
      return this.otherMember.knownAs;
    }
    
    // Otherwise, try to get from messages
    if(this.messages && this.messages.length > 0) {
      const firstMessage = this.messages[0];
      const name = this.isMessageFromCurrentUser(firstMessage) 
        ? firstMessage.recipientUsername 
        : firstMessage.senderUsername;
      if(name && name.toLowerCase() !== this.currentUser?.username.toLowerCase()) {
        return name;
      }
    }
    
    // Fallback to username from route (but validate it's not current user)
    if(this.username && this.username.toLowerCase() !== this.currentUser?.username.toLowerCase()) {
      return this.username;
    }
    
    return 'User';
  }

  getSentiment() {
    // Sentiment analysis is optional and non-blocking
    // Only attempt if messages exist and service is available
    try {
      this.messageService.messsageThread$
        .pipe(
          map((messages) => {
            if (!messages || messages.length === 0) {
              return [];
            }
            return messages.map((message) => ({
              senderUsername: message.senderUsername,
              content: message.content,
            }));
          })
        )
        .subscribe({
          next: (filteredMessages) => {
            // Only call sentiment API if we have messages
            if (filteredMessages && filteredMessages.length > 0) {
              this.sentimentService
                .analyzeSentimentBatch(filteredMessages)
                .subscribe({
                  next: (result) => {
                    //TING FENG HERE IS THE RESULT! TAKE IT AND USE FOR THE UI!
                    console.log('Sentiment analysis result:', result);
                  },
                  error: (err) => {
                    // Silently handle sentiment errors - don't show to user
                    console.warn('Sentiment analysis failed (non-critical):', err);
                  }
                });
            }
          },
          error: (err) => {
            // Silently handle errors - sentiment analysis is optional
            console.warn('Error preparing messages for sentiment analysis:', err);
          }
        });
    } catch (error) {
      // Silently handle any errors - sentiment analysis is optional
      console.warn('Sentiment analysis initialization failed (non-critical):', error);
    }
  }

  sendMessage(event?: Event) {
    // Prevent default form submission
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    
    if (!this.username || !this.messageContent.trim()) {
      return;
    }

    const messageToSend = this.messageContent.trim();
    
    // Disable send button to prevent double-sending
    const sendButton = document.querySelector('.send-btn') as HTMLButtonElement;
    if (sendButton) {
      sendButton.disabled = true;
    }
    
    // Immediately analyze sentiment for the message being sent (faster feedback)
    if (this.currentUser && messageToSend.length >= 3) {
      // Trigger immediate sentiment analysis without debounce
      this.isAnalyzingSentiment = true;
      this.sentimentService.analyzeSentimentSingle(messageToSend, this.currentUser.username).pipe(
        timeout(5000),
        takeUntil(this.destroy$),
        catchError(err => {
          console.warn('Sentiment analysis failed:', err);
          this.isAnalyzingSentiment = false;
          this.currentSentiment = 'neutral';
          this.sentimentScore = 50;
          return of({ sentiment: 50, raw_prediction: 'NEUTRAL' } as any);
        })
      ).subscribe({
        next: (result) => {
          if (result && result.sentiment !== undefined) {
            this.sentimentScore = result.sentiment;
            if (result.sentiment >= 70) {
              this.currentSentiment = 'positive';
            } else if (result.sentiment <= 39) {
              this.currentSentiment = 'negative';
            } else {
              this.currentSentiment = 'neutral';
            }
          }
          this.isAnalyzingSentiment = false;
        }
      });
    }

    // Handle file upload if file is selected
    if (this.selectedFile && this.filePreviewUrl) {
      this.isUploading = true;
      this.messageService.uploadMessagePhoto(this.selectedFile).subscribe({
        next: (result) => {
          // Send message with photo
          this.messageService
            .sendMessage(this.username!, messageToSend || '', result.url, result.publicId)
            .then(() => {
              this.messageContent = '';
              this.selectedFile = null;
              this.filePreviewUrl = null;
              this.isUploading = false;
              this.messageForm?.reset();
              // Keep sentiment visible briefly, then clear
              setTimeout(() => {
                this.currentSentiment = null;
                this.sentimentScore = null;
              }, 2000);
              this.scrollToBottom();
              
              // Only reload AI tips and quick replies if AI assist is enabled AND tips box is visible
              if (this.aiAssistEnabled && this.showTipsBox) {
                setTimeout(() => {
                  this.loadConversationTips();
                }, 500);
              }
              
              if (this.aiAssistEnabled && this.messageContent.trim().length === 0) {
                setTimeout(() => {
                  this.loadQuickReplies();
                }, 500);
              }
            })
            .catch((error: any) => {
              this.isUploading = false;
              console.error('Error sending message:', error);
              this.toastr.error('Failed to send message. Please try again.', 'Message Send Failed');
            });
        },
        error: (error) => {
          this.isUploading = false;
          console.error('Error uploading file:', error);
          this.toastr.error('Failed to upload file. Please try again.', 'Upload Failed');
        }
      });
    } else {
      // Send text-only message
      this.messageService
        .sendMessage(this.username, messageToSend)
        .then(() => {
          this.messageContent = '';
          this.messageForm?.reset();
          // Keep sentiment visible briefly, then clear
          setTimeout(() => {
            this.currentSentiment = null;
            this.sentimentScore = null;
          }, 2000);
          this.scrollToBottom();
          
          // Only reload AI tips and quick replies if AI assist is enabled AND tips box is visible
          // Reduced wait time for faster feedback
          if (this.aiAssistEnabled && this.showTipsBox) {
            setTimeout(() => {
              this.loadConversationTips();
            }, 500); // Faster reload after message sent
          }
          
          // Load quick replies only if input is empty (user hasn't started typing new message)
          if (this.aiAssistEnabled && this.messageContent.trim().length === 0) {
            setTimeout(() => {
              this.loadQuickReplies();
            }, 500); // Faster reload after message sent
          }
        })
        .catch((error: any) => {
        console.error('Error sending message:', error);
        
        // Provide more specific error messages
        let errorMessage = 'Failed to send message. Please try again.';
        if (error?.message) {
          errorMessage = error.message;
        } else if (typeof error === 'string') {
          errorMessage = error;
        }
        
        this.toastr.error(errorMessage, 'Message Send Failed', {
          timeOut: 5000,
          closeButton: true
        });
        
        // Reset loading states on error
        this.isAnalyzingSentiment = false;
        
        // Re-enable send button
        if (sendButton) {
          sendButton.disabled = false;
        }
        
        // If connection issue, try to reconnect
        if (errorMessage.includes('Connection') || errorMessage.includes('connection')) {
          setTimeout(() => {
            if (this.currentUser && this.username) {
              try {
                this.messageService.createHubConnection(this.currentUser, this.username);
              } catch (reconnectError) {
                console.error('Failed to reconnect:', reconnectError);
              }
            }
          }, 1000);
        }
      })
      .finally(() => {
        // Re-enable send button in case it wasn't re-enabled
        if (sendButton) {
          sendButton.disabled = false;
        }
      });
    }
  }

  // Sentiment Analysis Methods
  onMessageContentChange() {
    this.messageContentSubject.next(this.messageContent);
    
    // Hide quick replies when user starts typing
    if (this.messageContent && this.messageContent.trim().length > 0) {
      this.showQuickReplies = false;
    } else if (this.aiAssistEnabled && this.messageContent.trim().length === 0) {
      // Show quick replies again when input is cleared
      setTimeout(() => {
        this.loadQuickReplies();
      }, 500);
    }
  }

  // Sentiment analysis is now handled via switchMap in constructor for automatic request cancellation
  // This method is kept for backward compatibility but is no longer used

  getSentimentIcon(): string {
    switch (this.currentSentiment) {
      case 'positive':
        return 'fas fa-laugh-beam sentiment-positive';
      case 'negative':
        return 'fas fa-frown sentiment-negative';
      default:
        return 'far fa-smile sentiment-neutral';
    }
  }

  getSentimentLabel(): string {
    switch (this.currentSentiment) {
      case 'positive':
        return 'Positive vibe';
      case 'negative':
        return 'Consider improving tone';
      default:
        return 'Neutral';
    }
  }

  // AI Assist Methods
  toggleAIAssist() {
    this.aiAssistEnabled = !this.aiAssistEnabled;
    
    if (this.aiAssistEnabled) {
      // Immediately show loading states for better UX
      this.isLoadingTips = true;
      this.isLoadingQuickReplies = true;
      this.showTipsBox = true; // Show tips box immediately with loading indicator
      
      // Load tips and quick replies
      this.loadConversationTips();
      this.loadQuickReplies();
    } else {
      this.showTipsBox = false;
      this.conversationTips = [];
      this.showQuickReplies = false;
      this.quickReplies = [];
      this.isLoadingTips = false;
      this.isLoadingQuickReplies = false;
    }
  }

  private conversationTipsSubject = new Subject<void>();

  loadConversationTips() {
    if (!this.aiAssistEnabled) return;
    
    // Trigger the subject to use switchMap for cancellation
    this.conversationTipsSubject.next();
  }

  private setupConversationTipsLoader() {
    this.conversationTipsSubject.pipe(
      switchMap(() => {
        if (!this.aiAssistEnabled) {
          this.isLoadingTips = false; // Reset loading state
          return EMPTY;
        }
        
        this.isLoadingTips = true;
        
        // Get current sentiment if available
        const currentSentiment = this.sentimentScore !== null ? {
          sentiment: this.sentimentScore,
          raw_prediction: this.currentSentiment?.toUpperCase() || 'NEUTRAL'
        } : undefined;

        return this.sentimentService.getConversationTips(
          this.messages,
          this.messageContent,
          currentSentiment as any
        ).pipe(
          timeout(10000), // 10 second timeout to prevent infinite loading
          catchError(err => {
            console.warn('Failed to load conversation tips:', err);
            // Return fallback tips immediately
            return of({
              tips: this.getFallbackTips(),
              source: 'fallback'
            } as any);
          })
        );
      }),
      takeUntil(this.destroy$)
    ).subscribe({
      next: (response) => {
        if (response) {
          this.conversationTips = response.tips || this.getFallbackTips();
          this.showTipsBox = true;
        } else {
          // Fallback if response is empty
          this.conversationTips = this.getFallbackTips();
          this.showTipsBox = true;
        }
        this.isLoadingTips = false;
      },
      error: (err) => {
        console.warn('Failed to load conversation tips:', err);
        // Use fallback tips
        this.conversationTips = this.getFallbackTips();
        this.showTipsBox = true;
        this.isLoadingTips = false;
      }
    });
  }

  hideTipsBox() {
    this.showTipsBox = false;
  }

  // Quick Reply Methods
  private quickRepliesLoaderSubject = new Subject<void>();

  loadQuickReplies() {
    if (!this.aiAssistEnabled || !this.messages || this.messages.length === 0) {
      this.showQuickReplies = false;
      return;
    }

    // Don't load if user is currently typing a message
    if (this.messageContent && this.messageContent.trim().length > 0) {
      return;
    }
    
    // Trigger the subject to use switchMap for cancellation
    this.quickRepliesLoaderSubject.next();
  }

  private setupQuickRepliesLoader() {
    this.quickRepliesLoaderSubject.pipe(
      switchMap(() => {
        if (!this.aiAssistEnabled || !this.messages || this.messages.length === 0) {
          this.isLoadingQuickReplies = false; // Reset loading state
          return EMPTY;
        }

        // Don't load if user is currently typing a message
        if (this.messageContent && this.messageContent.trim().length > 0) {
          this.isLoadingQuickReplies = false; // Reset loading state
          return EMPTY;
        }

        this.isLoadingQuickReplies = true;
        
        // Get the last message from the other user
        const lastMessageFromOther = this.messages
          .slice()
          .reverse()
          .find(msg => !this.isMessageFromCurrentUser(msg)) || null;

        // Only show quick replies if there's a message from the other user
        if (!lastMessageFromOther) {
          this.showQuickReplies = false;
          this.isLoadingQuickReplies = false;
          return EMPTY;
        }

        return this.sentimentService.getQuickReplies(
          this.messages,
          lastMessageFromOther,
          this.messageContent
        ).pipe(
          timeout(10000), // 10 second timeout to prevent infinite loading
          catchError(err => {
            console.warn('Failed to load quick replies:', err);
            // Return fallback quick replies
            return of({
              suggestions: this.getFallbackQuickReplies(),
              source: 'fallback'
            } as any);
          })
        );
      }),
      takeUntil(this.destroy$)
    ).subscribe({
      next: (response) => {
        if (response) {
          this.quickReplies = response.suggestions || this.getFallbackQuickReplies();
          this.showQuickReplies = this.quickReplies.length > 0;
        } else {
          // Fallback if response is empty
          this.quickReplies = this.getFallbackQuickReplies();
          this.showQuickReplies = this.quickReplies.length > 0;
        }
        this.isLoadingQuickReplies = false;
      },
      error: (err) => {
        console.warn('Failed to load quick replies:', err);
        this.quickReplies = this.getFallbackQuickReplies();
        this.showQuickReplies = this.quickReplies.length > 0;
        this.isLoadingQuickReplies = false;
      }
    });
  }

  private getFallbackQuickReplies(): string[] {
    // Fallback quick replies when API fails
    return [
      "That sounds great!",
      "I'd love to hear more about that",
      "Sure! That works for me"
    ];
  }

  triggerQuickRepliesLoad() {
    // Trigger quick replies loading with debounce
    this.quickRepliesSubject.next();
  }

  insertQuickReply(reply: string) {
    if (!reply || reply.trim() === '') return;
    
    // Insert the reply into the message input
    this.messageContent = reply.trim();
    
    // Focus the input field
    setTimeout(() => {
      const input = document.querySelector('.message-input') as HTMLInputElement;
      if (input) {
        input.focus();
        // Move cursor to end
        input.setSelectionRange(input.value.length, input.value.length);
      }
    }, 100);
    
    // Trigger sentiment analysis on the inserted text
    this.onMessageContentChange();
    
    // Optionally hide quick replies after selection (or keep them visible)
    // this.showQuickReplies = false;
  }

  private getFallbackTips(): string[] {
    const messageCount = this.messages.length;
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
    } else {
      return [
        "Suggest meeting up for coffee or a casual activity",
        "Show genuine interest in their hobbies",
        "Plan future activities together"
      ];
    }
  }

  viewProfile() {
    if (this.username) {
      // Load member info and open modal
      this.membersService.getMember(this.username).subscribe({
        next: (member) => {
          if (member) {
            this.selectedMember = member;
            this.showProfileModal = true;
            this.checkIfLiked(member.userName);
          }
        },
        error: (err) => {
          console.error('Error loading member for profile:', err);
          this.toastr.error('Failed to load profile');
        }
      });
    }
  }

  openProfileModal() {
    this.viewProfile();
  }

  closeProfileModal() {
    this.showProfileModal = false;
    this.selectedMember = null;
    this.hasLikedSelectedMember = false;
  }

  onSendMessage(member: Member) {
    // Already in chat, just close modal
    this.closeProfileModal();
  }

  onRemoveLike(username: string) {
    this.removeLike();
  }

  onBlockUser(username: string) {
    this.blockUser();
  }

  onReportUser(username: string) {
    this.reportUser();
  }

  onHideUser(username: string) {
    this.hideUser();
  }

  checkIfLiked(username: string) {
    if (!username) return;
    this.membersService.getLikes('liked', 1, 100).subscribe({
      next: response => {
        this.hasLikedSelectedMember = response.result?.some(m => m.userName === username) || false;
      },
      error: err => {
        console.error('Error checking like status:', err);
        this.hasLikedSelectedMember = false;
      }
    });
  }

  removeLike() {
    if (!this.selectedMember || !this.selectedMember.userName) return;
    const username = this.selectedMember.userName;
    if (!confirm(`Are you sure you want to remove ${this.selectedMember.knownAs} from your likes?`)) return;
    
    this.membersService.removeLike(username).subscribe({
      next: () => {
        this.toastr.success(`${this.selectedMember?.knownAs} removed from likes`);
        this.hasLikedSelectedMember = false;
        this.closeProfileModal();
      },
      error: (err) => {
        const errorMessage = err.error?.message || 'Failed to remove like';
        this.toastr.error(errorMessage);
      }
    });
  }

  reportUser() {
    // If modal is not open, open it first
    if (!this.showProfileModal && this.username) {
      this.viewProfile();
      // Wait for modal to open, then call report
      setTimeout(() => this.reportUser(), 300);
      return;
    }
    
    if (!this.selectedMember || !this.selectedMember.userName) return;
    const username = this.selectedMember.userName;
    
    const reportReasons = [
      'Inappropriate content',
      'Fake profile',
      'Harassment',
      'Spam',
      'Underage',
      'Other'
    ];

    const reasonIndex = prompt(
      `Please select a reason for reporting ${this.selectedMember.knownAs}:\n\n` +
      reportReasons.map((r, i) => `${i + 1}. ${r}`).join('\n') +
      '\n\nEnter the number (1-6):'
    );

    if(reasonIndex && parseInt(reasonIndex) >= 1 && parseInt(reasonIndex) <= 6) {
      const selectedReason = reportReasons[parseInt(reasonIndex) - 1];
      
      this.membersService.reportUser(username, selectedReason).subscribe({
        next: () => {
          this.toastr.info(`Thank you for reporting ${this.selectedMember?.knownAs}. We'll review this profile.`);
          this.closeProfileModal();
        },
        error: (err) => {
          const errorMessage = err.error?.message || 'Failed to report user';
          this.toastr.error(errorMessage);
        }
      });
    }
  }

  blockUser() {
    // If modal is not open, open it first
    if (!this.showProfileModal && this.username) {
      this.viewProfile();
      // Wait for modal to open, then call block
      setTimeout(() => this.blockUser(), 300);
      return;
    }
    
    if (!this.selectedMember || !this.selectedMember.userName) return;
    const username = this.selectedMember.userName;
    
    if (confirm(`Are you sure you want to block ${this.selectedMember.knownAs}? This action cannot be undone.`)) {
      this.membersService.blockUser(username).subscribe({
        next: () => {
          this.toastr.success(`${this.selectedMember?.knownAs} has been blocked.`);
          this.closeProfileModal();
          // Navigate away from chat after blocking
          this.router.navigateByUrl('/messages');
        },
        error: (err) => {
          const errorMessage = err.error?.message || 'Failed to block user';
          this.toastr.error(errorMessage);
        }
      });
    }
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const file = input.files[0];
      
      // Validate file type (images only)
      if (!file.type.startsWith('image/')) {
        this.toastr.error('Please select an image file.', 'Invalid File Type');
        return;
      }
      
      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        this.toastr.error('File size must be less than 10MB.', 'File Too Large');
        return;
      }
      
      this.selectedFile = file;
      
      // Create preview
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.filePreviewUrl = e.target.result;
      };
      reader.readAsDataURL(file);
    }
  }

  removeFilePreview() {
    this.selectedFile = null;
    this.filePreviewUrl = null;
    if (this.fileInput) {
      this.fileInput.nativeElement.value = '';
    }
  }

  openFilePicker() {
    if (this.fileInput?.nativeElement) {
      this.fileInput.nativeElement.click();
    } else {
      console.warn('File input element not found');
    }
  }

  toggleEmojiPicker() {
    this.showEmojiPicker = !this.showEmojiPicker;
  }

  insertEmoji(emoji: string) {
    this.messageContent += emoji;
    this.showEmojiPicker = false;
    this.onMessageContentChange();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    // Close emoji picker if clicking outside of it
    if (this.showEmojiPicker && this.emojiPicker) {
      const target = event.target as HTMLElement;
      const emojiPickerElement = this.emojiPicker.nativeElement;
      const emojiButton = target.closest('.btn-icon');
      
      // Don't close if clicking inside the emoji picker or on the emoji button
      if (!emojiPickerElement.contains(target) && !emojiButton?.querySelector('.fa-smile')) {
        this.showEmojiPicker = false;
      }
    }
  }

  hideUser() {
    if (!this.selectedMember || !this.selectedMember.userName) return;
    const username = this.selectedMember.userName;
    
    if (confirm(`Hide ${this.selectedMember.knownAs}'s profile from your matches?`)) {
      this.membersService.hideUser(username).subscribe({
        next: () => {
          this.toastr.success(`${this.selectedMember?.knownAs}'s profile has been hidden`);
          this.closeProfileModal();
        },
        error: (err) => {
          const errorMessage = err.error?.message || 'Failed to hide user';
          this.toastr.error(errorMessage);
        }
      });
    }
  }
}
