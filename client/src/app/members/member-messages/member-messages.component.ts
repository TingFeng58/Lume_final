import {
  Component,
  inject,
  Input,
  OnInit,
  ViewChild,
  ElementRef,
  AfterViewChecked,
  OnDestroy,
} from '@angular/core';
import { MessageService } from '../../_services/message.service';
import { TimeagoPipe } from '../../_pipes/timeago.pipe';
import { FormsModule, NgForm } from '@angular/forms';
import { CommonModule, AsyncPipe } from '@angular/common';
import { map, take } from 'rxjs';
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

@Component({
  selector: 'app-member-messages',
  standalone: true,
  imports: [TimeagoPipe, FormsModule, CommonModule, AsyncPipe, BsDropdownModule],
  templateUrl: './member-messages.component.html',
  styleUrl: './member-messages.component.scss',
})
export class MemberMessagesComponent implements OnInit, AfterViewChecked, OnDestroy {
  @ViewChild('messageForm') messageForm?: NgForm;
  @ViewChild('chatHistory') chatHistory?: ElementRef;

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

  constructor() {
    this.accountService.currentUser$.pipe(take(1)).subscribe({
      next: user => this.currentUser = user
    });
  }

  ngOnInit(): void {
    if(this.username && this.currentUser) {
      // Stop any existing connection first
      this.messageService.stopHubConnection();
      
      // Initialize SignalR connection
      setTimeout(() => {
        try {
          this.messageService.createHubConnection(this.currentUser!, this.username!);
        } catch (error) {
          console.error('Error creating hub connection:', error);
        }
      }, 300);
      
      this.loadMemberInfo();
      
      // Load message thread
      this.messageService.getMessageThread(this.username).subscribe({
        next: messages => {
          if(messages) {
            this.messages = messages;
          }
        },
        error: (err) => {
          // Don't show error toast for 404s - might be new conversation
          if(err.status !== 404) {
            console.error('Error loading message thread:', err);
          }
          this.messages = [];
        }
      });
    }
    
    // Subscribe to real-time message updates
    this.messageService.messsageThread$.subscribe({
      next: messages => {
        if(messages) {
          this.messages = messages;
        }
      }
    });
    
    // Call sentiment analysis asynchronously and non-blocking
    // Don't await or block on this - it's optional
    setTimeout(() => {
      this.getSentiment();
    }, 1000);
  }

  ngOnDestroy(): void {
    // Cleanup if needed - parent component manages hub connection
    // No cleanup required here as parent component handles SignalR connection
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

  loadMemberInfo() {
    if(this.username) {
      this.membersService.getMember(this.username).subscribe({
        next: member => {
          if(member) {
            this.otherMember = member;
          }
        },
        error: (err) => {
          console.error('Error loading member info:', err);
          // Don't prevent chat from working if member info fails to load
        }
      });
    }
  }

  isMessageFromCurrentUser(message: Message): boolean {
    return message.senderUsername === this.currentUser?.username;
  }

  getOtherUserPhoto(): string {
    if(!this.messages || this.messages.length === 0) {
      return this.otherMember?.photoUrl || './assets/user.png';
    }
    const firstMessage = this.messages[0];
    return this.isMessageFromCurrentUser(firstMessage) 
      ? firstMessage.recipientPhotoUrl || './assets/user.png'
      : firstMessage.senderPhotoUrl || './assets/user.png';
  }

  getOtherUserName(): string {
    return this.otherMember?.knownAs || this.username || 'User';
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

  sendMessage() {
    if (!this.username || !this.messageContent.trim()) return;

    this.messageService
      .sendMessage(this.username, this.messageContent)
      .then(() => {
        this.messageContent = '';
        this.messageForm?.reset();
        this.scrollToBottom();
      })
      .catch((error) => {
        console.error('Error sending message:', error);
        this.toastr.error('Failed to send message. Please try again.');
      });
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
