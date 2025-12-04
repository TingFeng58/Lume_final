import {
  Component,
  inject,
  Input,
  OnInit,
  ViewChild,
  ElementRef,
  AfterViewChecked,
} from '@angular/core';
import { MessageService } from '../../_services/message.service';
import { TimeagoPipe } from '../../_pipes/timeago.pipe';
import { FormsModule, NgForm } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { map, take } from 'rxjs';
import { MachineLearningService } from '../../_services/machineLearning.service';
import { AccountService } from '../../_services/account.service';
import { MembersService } from '../../_services/members.service';
import { PresenceService } from '../../_services/presence.service';
import { Member } from '../../_models/member';
import { User } from '../../_models/user';
import { Message } from '../../_models/message';

@Component({
  selector: 'app-member-messages',
  standalone: true,
  imports: [TimeagoPipe, FormsModule, CommonModule],
  templateUrl: './member-messages.component.html',
  styleUrl: './member-messages.component.scss',
})
export class MemberMessagesComponent implements OnInit, AfterViewChecked {
  @ViewChild('messageForm') messageForm?: NgForm;
  @ViewChild('chatHistory') chatHistory?: ElementRef;

  @Input() username?: string;

  public messageService: MessageService = inject(MessageService);
  public sentimentService: MachineLearningService = inject(MachineLearningService);
  private accountService: AccountService = inject(AccountService);
  private membersService: MembersService = inject(MembersService);
  public presenceService: PresenceService = inject(PresenceService);
  
  messageContent = '';
  currentUser: User | null = null;
  otherMember: Member | null = null;
  messages: Message[] = [];

  constructor() {
    this.accountService.currentUser$.pipe(take(1)).subscribe({
      next: user => this.currentUser = user
    });
  }

  ngOnInit(): void {
    if(this.username) {
      this.loadMemberInfo();
      // Load message thread
      this.messageService.getMessageThread(this.username).subscribe({
        next: messages => {
          if(messages) {
            this.messages = messages;
          }
        },
        error: (err) => {
          console.error('Error loading message thread:', err);
          // Don't show error toast for 404s - might be new conversation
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
    
    this.getSentiment();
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
    //Obtain a cleaned up version of all messages
    this.messageService.messsageThread$
      .pipe(
        map((messages) =>
          messages.map((message) => ({
            senderUsername: message.senderUsername,
            content: message.content,
          }))
        )
      )
      .subscribe((filteredMessages) => {
        //Once obtained. pass the cleaned up messages to sentimental analysis api
        console.log(filteredMessages);

        this.sentimentService
          .analyzeSentimentBatch(filteredMessages)
          .subscribe((result) => {
            //TING FENG HERE IS THE RESULT! TAKE IT AND USE FOR THE UI!
            console.log(result);
          });
      });
  }

  sendMessage() {
    if (!this.username || !this.messageContent.trim()) return;

    this.messageService
      .sendMessage(this.username, this.messageContent)
      .then(() => {
        this.messageContent = '';
        this.messageForm?.reset();
        this.scrollToBottom();
      });
  }
}
