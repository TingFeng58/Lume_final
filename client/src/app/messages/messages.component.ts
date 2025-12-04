import { Component, inject, OnInit } from '@angular/core';
import { Message } from '../_models/message';
import { Pagination } from '../_models/pagination';
import { MessageService } from '../_services/message.service';
import { ButtonsModule } from 'ngx-bootstrap/buttons';
import { FormsModule } from '@angular/forms';
import { TimeagoPipe } from '../_pipes/timeago.pipe';
import { TitleCasePipe, AsyncPipe } from '@angular/common';
import { PaginationModule } from 'ngx-bootstrap/pagination';
import { RouterLink, Router } from '@angular/router';
import { PresenceService } from '../_services/presence.service';
import { BsDropdownModule } from 'ngx-bootstrap/dropdown';

@Component({
  selector: 'app-messages',
  standalone: true,
  imports: [ButtonsModule, FormsModule, TimeagoPipe, TitleCasePipe, AsyncPipe, PaginationModule, RouterLink, BsDropdownModule],
  templateUrl: './messages.component.html',
  styleUrl: './messages.component.scss'
})
export class MessagesComponent implements OnInit{
  messages?: Message[];
  pagination?: Pagination;
  container = 'Unread';
  pageNumber = 1;
  pageSize = 12;
  loading = false;

  private messageService: MessageService = inject(MessageService);
  public presenceService: PresenceService = inject(PresenceService);
  private router: Router = inject(Router);

  ngOnInit(): void {
    this.loadMessages();
  }

  loadMessages(){
    this.loading = true;
    this.messageService.getMessages(this.pageNumber, this.pageSize, this.container).subscribe({
      next: response => {
        this.messages = response.result;
        this.pagination = response.pagination;
        this.loading = false;
      }
    })
  }

  deleteMessage(id: number, event?: Event){
    if(event) {
      event.stopPropagation();
    }
    if(confirm('Are you sure you want to delete this conversation?')){
      this.messageService.deleteMessage(id).subscribe({
        next: () => {
          this.messages = this.messages?.filter(m => m.id !== id);
          if(this.messages && this.messages.length === 0){
            this.loadMessages();
          }
        }
      })
    }
  }

  navigateToChat(message: Message){
    if(!message) return;

    const username = this.container === 'Outbox' 
      ? message.recipientUsername 
      : message.senderUsername;

    if(!username || username.trim() === '') {
      console.error('Cannot determine username for chat navigation');
      return;
    }

    this.router.navigate(['/members', username], { queryParams: { tab: 'Messages' } });
  }

  getOtherUserPhoto(message: Message): string {
    return this.container === 'Outbox'
      ? message.recipientPhotoUrl || './assets/user.png'
      : message.senderPhotoUrl || './assets/user.png';
  }

  getOtherUserName(message: Message): string {
    return this.container === 'Outbox'
      ? message.recipientUsername
      : message.senderUsername;
  }

  isUnread(message: Message): boolean {
    return this.container === 'Unread' && !message.dateRead;
  }

  getUnreadCount(): number {
    return this.messages?.filter(m => !m.dateRead).length || 0;
  }

  pageChanged(event: any){
    if(this.pageNumber !== event.page){
      this.pageNumber = event.page;
      this.loadMessages();
    }
  }

}
