import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Member } from '../../_models/member';
import { ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { MemberMessagesComponent } from '../member-messages/member-messages.component';
import { MessageService } from '../../_services/message.service';
import { AccountService } from '../../_services/account.service';
import { take } from 'rxjs';
import { User } from '../../_models/user';

@Component({
  selector: 'app-member-detail',
  standalone: true,
  imports: [CommonModule, MemberMessagesComponent],
  templateUrl: './member-detail.component.html',
  styleUrl: './member-detail.component.scss'
})
export class MemberDetailComponent implements OnInit, OnDestroy{
  
  member: Member = {} as Member;
  user?: User;
  routeUsername: string | null = null;

  private messageService: MessageService = inject(MessageService);
  private router: ActivatedRoute = inject(ActivatedRoute);
  private accountService: AccountService = inject(AccountService);

 
  constructor() {
    this.accountService.currentUser$.pipe(take(1)).subscribe({
      next: user => {
        if(user) this.user = user
      }
    })
  }

  ngOnInit(): void {
      // Get username from route params first
      this.routeUsername = this.router.snapshot.paramMap.get('username');
      
      if(!this.routeUsername) {
        console.error('No username in route params');
        return;
      }
      
      // Always show chat interface - this route is chat-only now
      this.member = { userName: this.routeUsername } as Member;
      
      // Initialize SignalR connection
      if(this.user && this.routeUsername) {
        setTimeout(() => {
          try {
            this.messageService.createHubConnection(this.user!, this.routeUsername!);
          } catch (error) {
            console.error('Error creating hub connection:', error);
          }
        }, 300);
      }
  }


  ngOnDestroy(): void {
      this.messageService.stopHubConnection();
  }

}
