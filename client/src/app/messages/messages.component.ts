import { Component, inject, OnInit, ViewChild, ElementRef, AfterViewChecked, OnDestroy } from '@angular/core';
import { Message } from '../_models/message';
import { Conversation } from '../_models/conversation';
import { Member } from '../_models/member';
import { User } from '../_models/user';
import { MessageService } from '../_services/message.service';
import { AccountService } from '../_services/account.service';
import { MembersService } from '../_services/members.service';
import { PresenceService } from '../_services/presence.service';
import { TimeagoPipe } from '../_pipes/timeago.pipe';
import { TitleCasePipe, AsyncPipe } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule, NgForm } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { ProfilePreviewComponent } from '../shared/profile-preview/profile-preview.component';
import { Subject, takeUntil } from 'rxjs';

@Component({
  selector: 'app-messages',
  standalone: true,
  imports: [FormsModule, TimeagoPipe, TitleCasePipe, AsyncPipe, ProfilePreviewComponent],
  templateUrl: './messages.component.html',
  styleUrl: './messages.component.scss'
})
export class MessagesComponent implements OnInit, AfterViewChecked, OnDestroy {
  @ViewChild('chatHistory') chatHistory?: ElementRef;
  @ViewChild('messageForm') messageForm?: NgForm;
  @ViewChild('fileInput') fileInput?: ElementRef<HTMLInputElement>;

  conversations: Conversation[] = [];
  filteredConversations: Conversation[] = [];
  selectedConversation: string | null = null;
  messages: Message[] = [];
  messageContent = '';
  searchQuery = '';
  loadingConversations = false;
  isSending = false;
  
  currentUser: User | null = null;
  selectedMember: Member | null = null;
  showProfileModal = false;
  hasLikedSelectedMember = false;

  // File upload
  selectedFile: File | null = null;
  filePreviewUrl: string | null = null;

  // Emoji picker
  showEmojiPicker = false;
  commonEmojis = ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😙', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶', '😶‍🌫️', '😵', '🤯', '🤠', '🥳', '😎', '🤓', '🧐', '😕', '😟', '🙁', '☹️', '😮', '😯', '😲', '😳', '🥺', '😦', '😧', '😨', '😰', '😥', '😢', '😭', '😱', '😖', '😣', '😞', '😓', '😩', '😫', '🥱', '😤', '😡', '😠', '🤬', '😈', '👿', '💀', '☠️', '💩', '🤡', '👹', '👺', '👻', '👽', '👾', '🤖', '😺', '😸', '😹', '😻', '😼', '😽', '🙀', '😿', '😾'];

  private destroy$ = new Subject<void>();
  private messageThreadSource = new Subject<Message[]>();

  private messageService: MessageService = inject(MessageService);
  public presenceService: PresenceService = inject(PresenceService);
  private accountService: AccountService = inject(AccountService);
  private membersService: MembersService = inject(MembersService);
  private router: Router = inject(Router);
  private toastr: ToastrService = inject(ToastrService);
  
  // Expose baseUrl for file upload
  get baseUrl() {
    return (this.messageService as any).baseUrl;
  }

  ngOnInit(): void {
    // Redirect to first conversation or show empty state
    // Conversations are now shown in sidebar, so this page can show a simple redirect or empty state
    this.accountService.currentUser$.pipe(takeUntil(this.destroy$)).subscribe({
      next: user => {
        this.currentUser = user;
        if (user) {
          // Load conversations to redirect to first one if available
          this.messageService.getConversations().subscribe({
            next: (conversations) => {
              if (conversations && conversations.length > 0) {
                // Redirect to first conversation
                this.router.navigate(['/members', conversations[0].otherUsername], { 
                  queryParams: { tab: 'Messages' } 
                });
              }
            }
          });
        }
      }
    });
  }

  ngAfterViewChecked(): void {
    this.scrollToBottom();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.messageService.stopHubConnection();
  }

  loadConversations(): void {
    this.loadingConversations = true;
    this.messageService.getConversations().subscribe({
      next: (conversations) => {
        this.conversations = conversations;
        this.filteredConversations = conversations;
        this.loadingConversations = false;
      },
      error: (err) => {
        console.error('Error loading conversations:', err);
        this.loadingConversations = false;
      }
    });
  }

  filterConversations(): void {
    if (!this.searchQuery.trim()) {
      this.filteredConversations = this.conversations;
      return;
    }

    const query = this.searchQuery.toLowerCase();
    this.filteredConversations = this.conversations.filter(c =>
      c.otherUsername.toLowerCase().includes(query) ||
      c.lastMessageContent.toLowerCase().includes(query)
    );
  }

  selectConversation(username: string): void {
    if (this.selectedConversation === username) return;

    this.selectedConversation = username;
    this.messageContent = '';
    this.selectedFile = null;
    this.filePreviewUrl = null;
    this.showEmojiPicker = false;

    // Load member details
    this.membersService.getMember(username).subscribe({
      next: (member) => {
        this.selectedMember = member;
        this.checkLikeStatus(member);
      }
    });

    // Stop existing connection
    this.messageService.stopHubConnection();

    // Load message thread
    if (this.currentUser) {
      this.messageService.getMessageThread(username).subscribe({
        next: (messages) => {
          this.messages = messages;
          
          // Create hub connection for real-time messaging
          // The hub connection will automatically update messages via messsageThread$ observable
          this.messageService.createHubConnection(this.currentUser!, username);
        },
        error: (err) => {
          console.error('Error loading message thread:', err);
          this.toastr.error('Failed to load messages');
        }
      });
    }
  }

  checkLikeStatus(member: Member): void {
    if (!this.currentUser) return;
    this.membersService.getLikes('liked', 1, 9999).subscribe({
      next: (response) => {
        this.hasLikedSelectedMember = response.result?.some(m => m.userName === member.userName) || false;
      }
    });
  }

  isMessageFromCurrentUser(message: Message): boolean {
    return message.senderUsername === this.currentUser?.username;
  }

  onMessageContentChange(): void {
    // Handle message content changes if needed
  }

  async sendMessage(): Promise<void> {
    if (!this.selectedConversation || !this.messageContent.trim() && !this.selectedFile) {
      return;
    }

    this.isSending = true;

    try {
      if (this.selectedFile) {
        // Handle file upload first
        await this.uploadAndSendFile();
      } else if (this.messageContent.trim()) {
        // Send text message
        await this.messageService.sendMessage(this.selectedConversation, this.messageContent);
        this.messageContent = '';
        if (this.messageForm) {
          this.messageForm.resetForm();
        }
      }
    } catch (error: any) {
      console.error('Error sending message:', error);
      this.toastr.error(error.message || 'Failed to send message');
    } finally {
      this.isSending = false;
    }
  }

  async uploadAndSendFile(): Promise<void> {
    if (!this.selectedFile || !this.selectedConversation) return;

    try {
      const formData = new FormData();
      formData.append('file', this.selectedFile);

      // Upload file first
      const uploadResponse = await fetch(`${this.baseUrl}messages/upload`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.currentUser?.token}`
        },
        body: formData
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload file');
      }

      const uploadResult = await uploadResponse.json();

      // Send message with photo URL
      await this.messageService.sendMessage(this.selectedConversation, '', uploadResult.url, uploadResult.publicId);
      
      this.removeFile();
      this.messageContent = '';
      if (this.messageForm) {
        this.messageForm.resetForm();
      }
    } catch (error: any) {
      console.error('Error uploading file:', error);
      this.toastr.error(error.message || 'Failed to upload file');
    }
  }

  triggerFileInput(): void {
    this.fileInput?.nativeElement.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      this.selectedFile = input.files[0];
      
      // Create preview
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.filePreviewUrl = e.target.result;
      };
      reader.readAsDataURL(this.selectedFile);
    }
  }

  removeFile(): void {
    this.selectedFile = null;
    this.filePreviewUrl = null;
    if (this.fileInput) {
      this.fileInput.nativeElement.value = '';
    }
  }

  toggleEmojiPicker(): void {
    this.showEmojiPicker = !this.showEmojiPicker;
  }

  insertEmoji(emoji: string): void {
    this.messageContent += emoji;
    this.showEmojiPicker = false;
  }

  getSelectedConversationPhoto(): string {
    const conversation = this.conversations.find(c => c.otherUsername === this.selectedConversation);
    return conversation?.otherPhotoUrl || './assets/user.png';
  }

  scrollToBottom(): void {
    if (this.chatHistory) {
      try {
        this.chatHistory.nativeElement.scrollTop = this.chatHistory.nativeElement.scrollHeight;
      } catch (err) {
        // Ignore scroll errors
      }
    }
  }

  openProfileModal(): void {
    if (this.selectedMember) {
      this.showProfileModal = true;
    }
  }

  closeProfileModal(): void {
    this.showProfileModal = false;
  }

  onSendMessage(member: Member): void {
    this.closeProfileModal();
    this.selectConversation(member.userName);
  }

  onRemoveLike(username: string): void {
    // Handle remove like
  }

  onBlockUser(username: string): void {
    // Handle block user
  }

  onReportUser(username: string): void {
    // Handle report user
  }

  onHideUser(username: string): void {
    // Handle hide user
  }
}
