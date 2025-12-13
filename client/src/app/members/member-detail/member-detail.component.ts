import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Member } from '../../_models/member';
import { ActivatedRoute, Router, Params } from '@angular/router';
import { CommonModule } from '@angular/common';
import { MemberMessagesComponent } from '../member-messages/member-messages.component';
import { MessageService } from '../../_services/message.service';
import { AccountService } from '../../_services/account.service';
import { take, switchMap } from 'rxjs/operators';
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
  private route: ActivatedRoute = inject(ActivatedRoute);
  private router: Router = inject(Router);
  private accountService: AccountService = inject(AccountService);

 
  constructor() {
    this.accountService.currentUser$.pipe(take(1)).subscribe({
      next: user => {
        if(user) {
          this.user = user;
          // Validate after user is loaded
          this.validateAndInitialize();
        }
      }
    })
  }

  ngOnInit(): void {
      // Subscribe to route param changes to handle navigation between conversations
      this.route.params.subscribe((params: Params) => {
        const newUsername = params['username'];
        
        if (!newUsername) {
          console.error('No username in route params');
          return;
        }
        
        // Only reinitialize if username actually changed
        if (this.routeUsername !== newUsername) {
          this.routeUsername = newUsername;
          
          // Stop existing connection before switching
          this.messageService.stopHubConnection();
          
          // If user is already loaded, validate immediately
          if(this.user) {
            this.validateAndInitialize();
          }
          // Otherwise, validation will happen in constructor subscription
        }
      });
      
      // Also get initial username from snapshot
      this.routeUsername = this.route.snapshot.paramMap.get('username');
      
      if(!this.routeUsername) {
        console.error('No username in route params');
        return;
      }
      
      // If user is already loaded, validate immediately
      if(this.user) {
        this.validateAndInitialize();
      }
  }

  private validateAndInitialize(): void {
    if(!this.routeUsername) return;
    
    // Validate: Prevent user from chatting with themselves
    if(this.user && this.routeUsername.toLowerCase() === this.user.username.toLowerCase()) {
      console.warn('Cannot chat with yourself. Redirecting to messages list.');
      // Redirect to messages list instead
      this.router.navigateByUrl('/messages');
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
