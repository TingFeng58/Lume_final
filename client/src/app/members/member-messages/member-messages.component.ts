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
  currentSentiment: 'positive' | 'neutral' | 'negative' | 'extreme' | null = null;
  sentimentScore: number | null = null;
  isAnalyzingSentiment = false;
  sentimentSeverity: string | null = null;
  shouldBlockMessage = false;
  sentimentWarning: string | null = null;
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

  // Context menu properties
  showContextMenu = false;
  contextMenuPosition = { x: 0, y: 0 };
  contextMenuMessage: Message | null = null;

  // Reaction picker properties
  showReactionPicker = false;
  reactionPickerPosition = { x: 0, y: 0 };
  reactionEmojis = ['❤️', '😂', '😮', '😢', '😠', '👍'];
  selectedMessageForReaction: Message | null = null;

  // Reply feature
  replyingToMessage: Message | null = null;

  // Edit feature
  editingMessage: Message | null = null;
  editContent = '';

  // Report modal
  showReportModal = false;
  reportReasons = ['Inappropriate content', 'Fake profile', 'Harassment', 'Spam', 'Underage', 'Other'];
  selectedReportReason = '';
  reportDescription = '';
  reportScreenshot: File | null = null;
  reportScreenshotPreview: string | null = null;

  // Chat status (for pre-match message limit)
  isMatched = false;
  messagesRemaining = 3;
  recipientKnownAs = '';

  // Pinned message
  get pinnedMessage(): Message | null {
    return this.messages.find(m => m.isPinned) || null;
  }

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
          this.sentimentSeverity = result.severity || null;
          this.shouldBlockMessage = result.should_block || false;
          this.sentimentWarning = result.warning || null;

          // Map severity to sentiment categories
          if (result.severity === 'extreme' || result.should_block) {
            this.currentSentiment = 'extreme';
          } else if (result.severity === 'severe' || result.sentiment <= 20) {
            this.currentSentiment = 'negative';
          } else if (result.severity === 'negative' || result.severity === 'mildly_negative' || result.sentiment <= 39) {
            this.currentSentiment = 'negative';
          } else if (result.sentiment >= 70) {
            this.currentSentiment = 'positive';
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
        this.shouldBlockMessage = false;
        this.sentimentWarning = null;
      }
    });

    // Subscribe to quick replies loading trigger with debounce
    this.quickRepliesSubject.pipe(
      debounceTime(500), // Reduced to 500ms for faster feedback
      takeUntil(this.destroy$)
    ).subscribe(() => {
      if (this.aiAssistEnabled && (this.messageContent?.trim().length ?? 0) === 0) {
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
        if (messages) {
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
    if (this.chatHistory) {
      try {
        this.chatHistory.nativeElement.scrollTop = this.chatHistory.nativeElement.scrollHeight;
      } catch (err) { }
    }
  }

  private initializeChat(): void {
    // Validate: Prevent user from chatting with themselves
    if (this.username && this.currentUser && this.username.toLowerCase() === this.currentUser.username.toLowerCase()) {
      console.warn('Cannot chat with yourself. Redirecting to messages list.');
      this.router.navigateByUrl('/messages');
      return;
    }

    if (this.username && this.currentUser) {
      // Clear previous messages
      this.messages = [];

      // Load member info immediately (non-blocking)
      this.loadMemberInfo();
      
      // Load chat status (match status and message limit)
      this.loadChatStatus();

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
          if (err.status !== 404) {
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
    if (this.username) {
      this.membersService.getMember(this.username).pipe(
        timeout(3000), // 3 second timeout for member info
        catchError(err => {
          console.warn('Error loading member info (non-critical):', err);
          return of(null);
        }),
        takeUntil(this.destroy$)
      ).subscribe({
        next: member => {
          if (member) {
            this.otherMember = member;
          }
        }
      });
    }
  }

  loadChatStatus() {
    if (this.username) {
      this.messageService.getChatStatus(this.username).pipe(
        timeout(3000),
        catchError(err => {
          console.warn('Error loading chat status:', err);
          return of(null);
        }),
        takeUntil(this.destroy$)
      ).subscribe({
        next: status => {
          if (status) {
            this.isMatched = status.isMatched;
            this.messagesRemaining = status.messagesRemaining;
            this.recipientKnownAs = status.recipientKnownAs;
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
    if (this.otherMember?.photoUrl) {
      return this.otherMember.photoUrl;
    }

    // Otherwise, try to get from messages
    if (this.messages && this.messages.length > 0) {
      const firstMessage = this.messages[0];
      const photoUrl = this.isMessageFromCurrentUser(firstMessage)
        ? firstMessage.recipientPhotoUrl
        : firstMessage.senderPhotoUrl;
      if (photoUrl) {
        return photoUrl;
      }
    }

    // Fallback to default
    return './assets/user.png';
  }

  getOtherUserName(): string {
    // If we have otherMember loaded, use it
    if (this.otherMember?.knownAs) {
      return this.otherMember.knownAs;
    }

    // Otherwise, try to get from messages
    if (this.messages && this.messages.length > 0) {
      const firstMessage = this.messages[0];
      const name = this.isMessageFromCurrentUser(firstMessage)
        ? firstMessage.recipientUsername
        : firstMessage.senderUsername;
      if (name && name.toLowerCase() !== this.currentUser?.username.toLowerCase()) {
        return name;
      }
    }

    // Fallback to username from route (but validate it's not current user)
    if (this.username && this.username.toLowerCase() !== this.currentUser?.username.toLowerCase()) {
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
              
              // Update messages remaining counter (real-time)
              if (!this.isMatched && this.messagesRemaining > 0) {
                this.messagesRemaining--;
              }
              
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

              if (this.aiAssistEnabled && (this.messageContent?.trim().length ?? 0) === 0) {
                setTimeout(() => {
                  this.loadQuickReplies();
                }, 500);
              }
            })
            .catch((error: any) => {
              this.isUploading = false;
              console.error('Error sending message:', error);
              
              // Check for message limit error
              const errorStr = error?.message || (typeof error === 'string' ? error : '');
              if (errorStr.includes('3-message limit') || errorStr.includes('message limit')) {
                this.toastr.warning(
                  `You've used all 3 messages. Wait for ${this.recipientKnownAs || 'them'} to like you back to continue chatting!`,
                  'Message Limit Reached',
                  { timeOut: 8000, closeButton: true }
                );
                this.messagesRemaining = 0;
                return;
              }
              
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
          
          // Update messages remaining counter (real-time)
          if (!this.isMatched && this.messagesRemaining > 0) {
            this.messagesRemaining--;
          }
          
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
          if (this.aiAssistEnabled && (this.messageContent?.trim().length ?? 0) === 0) {
            setTimeout(() => {
              this.loadQuickReplies();
            }, 500); // Faster reload after message sent
          }
        })
        .catch((error: any) => {
          console.error('Error sending message:', error);

          // Check for message limit error
          const errorStr = error?.message || (typeof error === 'string' ? error : '');
          if (errorStr.includes('3-message limit') || errorStr.includes('message limit')) {
            // User-friendly message for quota exceeded
            this.toastr.warning(
              `You've used all 3 messages. Wait for ${this.recipientKnownAs || 'them'} to like you back to continue chatting!`,
              'Message Limit Reached',
              { timeOut: 8000, closeButton: true }
            );
            // Update UI to show blocked state
            this.messagesRemaining = 0;
            return;
          }

          // Provide more specific error messages for other errors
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
    } else if (this.aiAssistEnabled && (this.messageContent?.trim().length ?? 0) === 0) {
      // Show quick replies again when input is cleared
      setTimeout(() => {
        this.loadQuickReplies();
      }, 500);
    }
  }

  // Sentiment analysis is now handled via switchMap in constructor for automatic request cancellation
  // This method is kept for backward compatibility but is no longer used

  getSentimentIcon(): string {
    if (this.shouldBlockMessage || this.currentSentiment === 'extreme') {
      return 'fas fa-ban sentiment-blocked';
    }

    const score = this.sentimentScore || 50;

    if (score <= 10) {
      return 'fas fa-exclamation-triangle sentiment-extreme';
    } else if (score <= 20) {
      return 'fas fa-times-circle sentiment-severe';
    } else if (score <= 39) {
      return 'fas fa-frown sentiment-negative';
    } else if (score >= 80) {
      return 'fas fa-grin-stars sentiment-very-positive';
    } else if (score >= 60) {
      return 'fas fa-smile sentiment-positive';
    } else {
      return 'fas fa-meh sentiment-neutral';
    }
  }

  getSentimentLabel(): string {
    if (this.shouldBlockMessage) {
      return this.sentimentWarning || 'This message may be harmful';
    }

    const score = this.sentimentScore || 50;

    if (score <= 10) {
      return this.sentimentWarning || 'Extremely negative content';
    } else if (score <= 20) {
      return this.sentimentWarning || 'Very negative tone detected';
    } else if (score <= 39) {
      return 'Consider improving tone';
    } else if (score >= 80) {
      return 'Great energy! ✨';
    } else if (score >= 60) {
      return 'Positive vibe!';
    } else {
      return 'Neutral';
    }
  }

  getSentimentClass(): string {
    if (this.shouldBlockMessage || this.currentSentiment === 'extreme') {
      return 'sentiment-blocked';
    }

    const score = this.sentimentScore || 50;

    if (score <= 20) {
      return 'sentiment-severe';
    } else if (score <= 39) {
      return 'sentiment-negative';
    } else if (score >= 70) {
      return 'sentiment-positive';
    } else {
      return 'sentiment-neutral';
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

        // Get the last message overall and check if it's from the other user
        // Quick replies should only show when it's YOUR turn to reply
        const lastMessage = this.messages[this.messages.length - 1];
        const isLastMessageFromOther = lastMessage && !this.isMessageFromCurrentUser(lastMessage);
        
        // Only show quick replies if the LAST message is from the other user
        // This means it's your turn to reply
        if (!isLastMessageFromOther) {
          this.showQuickReplies = false;
          this.isLoadingQuickReplies = false;
          return EMPTY;
        }

        // The last message IS from the other user, so use it for context
        const lastMessageFromOther = lastMessage;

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
    
    // Open the report modal
    this.openReportModal();
  }

  openReportModal() {
    this.showReportModal = true;
    this.selectedReportReason = '';
    this.reportDescription = '';
    this.reportScreenshot = null;
    this.reportScreenshotPreview = null;
  }

  closeReportModal() {
    this.showReportModal = false;
    this.selectedReportReason = '';
    this.reportDescription = '';
    this.reportScreenshot = null;
    this.reportScreenshotPreview = null;
  }

  onReportScreenshotSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.reportScreenshot = input.files[0];
      // Create preview URL
      this.reportScreenshotPreview = URL.createObjectURL(this.reportScreenshot);
    }
  }

  removeReportScreenshot() {
    this.reportScreenshot = null;
    if (this.reportScreenshotPreview) {
      URL.revokeObjectURL(this.reportScreenshotPreview);
      this.reportScreenshotPreview = null;
    }
  }

  submitReport() {
    if (!this.selectedMember || !this.selectedReportReason) {
      this.toastr.error('Please select a reason for reporting');
      return;
    }

    const username = this.selectedMember.userName;
    
    this.membersService.reportUser(
      username, 
      this.selectedReportReason, 
      this.reportDescription,
      this.reportScreenshot || undefined
    ).subscribe({
      next: () => {
        this.toastr.info(`Thank you for reporting ${this.selectedMember?.knownAs}. We'll review this profile.`);
        this.closeReportModal();
        this.closeProfileModal();
      },
      error: (err) => {
        const errorMessage = err.error?.message || 'Failed to report user';
        this.toastr.error(errorMessage);
      }
    });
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
    if (emoji) {
      this.messageContent = (this.messageContent || '') + emoji;
    }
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
      if (!emojiPickerElement.contains(target) && !emojiButton?.querySelector('.fa-face-smile')) {
        this.showEmojiPicker = false;
      }
    }

    // Close context menu when clicking elsewhere
    if (this.showContextMenu) {
      this.showContextMenu = false;
      this.contextMenuMessage = null;
    }

    // Close reaction picker when clicking elsewhere
    if (this.showReactionPicker) {
      this.showReactionPicker = false;
      this.selectedMessageForReaction = null;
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

  // Context Menu Methods
  onMessageRightClick(event: MouseEvent, message: Message) {
    event.preventDefault();
    event.stopPropagation();

    // Get viewport dimensions
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // Menu approximate dimensions
    const menuWidth = 170;
    const menuHeight = message.senderUsername === this.currentUser?.username ? 230 : 150;

    // Calculate position, ensuring menu stays within viewport
    let x = event.clientX;
    let y = event.clientY;

    // Adjust if menu would go off right edge
    if (x + menuWidth > viewportWidth) {
      x = viewportWidth - menuWidth - 10;
    }

    // Adjust if menu would go off bottom edge
    if (y + menuHeight > viewportHeight) {
      y = viewportHeight - menuHeight - 10;
    }

    // Ensure minimum positioning
    x = Math.max(10, x);
    y = Math.max(10, y);

    this.contextMenuPosition = { x, y };
    this.contextMenuMessage = message;
    this.showContextMenu = true;
    this.showReactionPicker = false;
    this.selectedMessageForReaction = null;
  }

  closeContextMenu() {
    this.showContextMenu = false;
    this.contextMenuMessage = null;
  }

  // Reply Feature
  startReply() {
    if (this.contextMenuMessage) {
      this.replyingToMessage = this.contextMenuMessage;
      this.closeContextMenu();
      // Focus on message input
      setTimeout(() => {
        const input = document.querySelector('.message-input') as HTMLInputElement;
        if (input) input.focus();
      }, 100);
    }
  }

  cancelReply() {
    this.replyingToMessage = null;
  }

  // Reaction Feature
  openReactionPicker() {
    if (this.contextMenuMessage) {
      this.selectedMessageForReaction = this.contextMenuMessage;

      // Get viewport dimensions
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      // Reaction picker approximate dimensions
      const pickerWidth = 320;
      const pickerHeight = 60;

      // Calculate position from context menu position
      let x = this.contextMenuPosition.x;
      let y = this.contextMenuPosition.y;

      // Adjust if picker would go off right edge
      if (x + pickerWidth > viewportWidth) {
        x = viewportWidth - pickerWidth - 10;
      }

      // Adjust if picker would go off bottom edge
      if (y + pickerHeight > viewportHeight) {
        y = viewportHeight - pickerHeight - 10;
      }

      // Ensure minimum positioning
      x = Math.max(10, x);
      y = Math.max(10, y);

      this.reactionPickerPosition = { x, y };
      this.showReactionPicker = true;
      this.showContextMenu = false;
    }
  }

  addReaction(emoji: string) {
    const message = this.selectedMessageForReaction || this.contextMenuMessage;
    if (!message) return;

    const messageId = message.id;
    if (!messageId) return;

    this.messageService.addReaction(messageId, emoji).subscribe({
      next: () => {
        // Update local message reactions
        const msg = this.messages.find(m => m.id === messageId);
        if (msg) {
          if (!msg.reactions) msg.reactions = [];
          msg.reactions.push({ emoji, username: this.currentUser?.username || '' });
        }
        this.showReactionPicker = false;
        this.selectedMessageForReaction = null;
        this.contextMenuMessage = null;
        this.toastr.success('Reaction added!');
      },
      error: (err) => {
        if (err.status === 400) {
          this.toastr.info('You already reacted with this emoji');
        } else {
          this.toastr.error('Failed to add reaction');
        }
        this.showReactionPicker = false;
      }
    });
  }

  removeReaction(messageId: number, emoji: string) {
    this.messageService.removeReaction(messageId, emoji).subscribe({
      next: () => {
        const message = this.messages.find(m => m.id === messageId);
        if (message && message.reactions) {
          message.reactions = message.reactions.filter(
            r => !(r.emoji === emoji && r.username === this.currentUser?.username)
          );
        }
      },
      error: () => {
        this.toastr.error('Failed to remove reaction');
      }
    });
  }

  hasUserReacted(message: Message, emoji: string): boolean {
    return message.reactions?.some(
      r => r.emoji === emoji && r.username === this.currentUser?.username
    ) || false;
  }

  getReactionCount(message: Message, emoji: string): number {
    return message.reactions?.filter(r => r.emoji === emoji).length || 0;
  }

  getUniqueReactions(message: Message): string[] {
    if (!message.reactions) return [];
    return [...new Set(message.reactions.map(r => r.emoji))];
  }

  // Pin Feature
  togglePinMessage() {
    if (!this.contextMenuMessage) return;

    this.messageService.pinMessage(this.contextMenuMessage.id).subscribe({
      next: (result) => {
        const message = this.messages.find(m => m.id === this.contextMenuMessage?.id);
        if (message) {
          // Unpin any previously pinned message
          if (result.isPinned) {
            this.messages.forEach(m => {
              if (m.id !== message.id) m.isPinned = false;
            });
          }
          message.isPinned = result.isPinned;
        }
        this.toastr.success(result.isPinned ? 'Message pinned' : 'Message unpinned');
        this.closeContextMenu();
      },
      error: () => {
        this.toastr.error('Failed to pin message');
      }
    });
  }

  unpinMessage(messageId: number) {
    this.messageService.pinMessage(messageId).subscribe({
      next: (result) => {
        const message = this.messages.find(m => m.id === messageId);
        if (message) {
          message.isPinned = result.isPinned;
        }
        this.toastr.success('Message unpinned');
      },
      error: () => {
        this.toastr.error('Failed to unpin message');
      }
    });
  }

  // Edit Feature
  startEditMessage() {
    if (!this.contextMenuMessage) return;
    if (!this.isMessageFromCurrentUser(this.contextMenuMessage)) {
      this.toastr.error('You can only edit your own messages');
      return;
    }

    this.editingMessage = this.contextMenuMessage;
    this.editContent = this.contextMenuMessage.content || '';
    this.closeContextMenu();
  }

  cancelEdit() {
    this.editingMessage = null;
    this.editContent = '';
  }

  saveEdit() {
    if (!this.editingMessage || !this.editContent.trim()) return;

    this.messageService.editMessage(this.editingMessage.id, this.editContent.trim()).subscribe({
      next: () => {
        const message = this.messages.find(m => m.id === this.editingMessage?.id);
        if (message) {
          message.content = this.editContent.trim();
        }
        this.toastr.success('Message edited');
        this.cancelEdit();
      },
      error: () => {
        this.toastr.error('Failed to edit message');
      }
    });
  }

  // Delete Feature
  deleteMessage() {
    if (!this.contextMenuMessage) return;
    if (!this.isMessageFromCurrentUser(this.contextMenuMessage)) {
      this.toastr.error('You can only delete your own messages');
      return;
    }

    if (confirm('Are you sure you want to delete this message?')) {
      this.messageService.deleteMessage(this.contextMenuMessage.id).subscribe({
        next: () => {
          this.messages = this.messages.filter(m => m.id !== this.contextMenuMessage?.id);
          this.toastr.success('Message deleted');
          this.closeContextMenu();
        },
        error: () => {
          this.toastr.error('Failed to delete message');
        }
      });
    }
  }

  // Updated sendMessage to include reply
  sendMessageWithReply() {
    if (!this.username) return;

    const replyToId = this.replyingToMessage?.id;

    if (this.selectedFile && this.filePreviewUrl) {
      this.isUploading = true;
      this.messageService.uploadMessagePhoto(this.selectedFile).subscribe({
        next: (result) => {
          this.messageService
            .sendMessage(this.username!, this.messageContent.trim() || '', result.url, result.publicId, replyToId)
            .then(() => {
              this.resetAfterSend();
            })
            .catch((error: any) => {
              this.isUploading = false;
              const errorStr = error?.message || (typeof error === 'string' ? error : '');
              if (errorStr.includes('3-message limit') || errorStr.includes('message limit')) {
                this.toastr.warning(
                  `You've used all 3 messages. Wait for ${this.recipientKnownAs || 'them'} to like you back to continue chatting!`,
                  'Message Limit Reached',
                  { timeOut: 8000, closeButton: true }
                );
                this.messagesRemaining = 0;
                return;
              }
              this.toastr.error('Failed to send message');
            });
        },
        error: () => {
          this.isUploading = false;
          this.toastr.error('Failed to upload file');
        }
      });
    } else if (this.messageContent?.trim()) {
      this.messageService
        .sendMessage(this.username, this.messageContent.trim(), undefined, undefined, replyToId)
        .then(() => {
          this.resetAfterSend();
        })
        .catch((error: any) => {
          const errorStr = error?.message || (typeof error === 'string' ? error : '');
          if (errorStr.includes('3-message limit') || errorStr.includes('message limit')) {
            this.toastr.warning(
              `You've used all 3 messages. Wait for ${this.recipientKnownAs || 'them'} to like you back to continue chatting!`,
              'Message Limit Reached',
              { timeOut: 8000, closeButton: true }
            );
            this.messagesRemaining = 0;
            return;
          }
          this.toastr.error('Failed to send message');
        });
    }
  }

  private resetAfterSend() {
    this.messageContent = '';
    this.selectedFile = null;
    this.filePreviewUrl = null;
    this.isUploading = false;
    this.replyingToMessage = null;
    this.messageForm?.reset();
    
    // Update messages remaining counter (real-time)
    if (!this.isMatched && this.messagesRemaining > 0) {
      this.messagesRemaining--;
    }
    
    setTimeout(() => {
      this.currentSentiment = null;
      this.sentimentScore = null;
    }, 2000);
    this.scrollToBottom();
  }
}
