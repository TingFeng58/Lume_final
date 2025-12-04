import { Component, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { Member } from '../../_models/member';
import { MembersService } from '../../_services/members.service';
import { ActivatedRoute } from '@angular/router';
import { TabDirective, TabsetComponent, TabsModule } from 'ngx-bootstrap/tabs';
import { GalleryItem, GalleryModule, ImageItem } from 'ng-gallery';
import { CommonModule, DatePipe } from '@angular/common';
import { TimeagoPipe } from '../../_pipes/timeago.pipe';
import { MemberMessagesComponent } from '../member-messages/member-messages.component';
import { MessageService } from '../../_services/message.service';
import { Message } from '../../_models/message';
import { PresenceService } from '../../_services/presence.service';
import { AccountService } from '../../_services/account.service';
import { take, combineLatest } from 'rxjs';
import { User } from '../../_models/user';
import { ToastrService } from 'ngx-toastr';

@Component({
  selector: 'app-member-detail',
  standalone: true,
  imports: [TabsModule, GalleryModule, CommonModule, DatePipe, TimeagoPipe, MemberMessagesComponent],
  templateUrl: './member-detail.component.html',
  styleUrl: './member-detail.component.scss'
})
export class MemberDetailComponent implements OnInit, OnDestroy{
  
  @ViewChild('memberTabs', {static: true}) memberTabs?: TabsetComponent;

  member: Member = {} as Member;
  images: GalleryItem[] = [];
  messages: Message[] = [];
  activeTab?: TabDirective;
  user?: User;
  hasLikedMember = false;
  isMutualMatch = false;
  isMessagesView = false;
  routeUsername: string | null = null;

  private messageService: MessageService = inject(MessageService);
  private router: ActivatedRoute = inject(ActivatedRoute);
  private accountService: AccountService = inject(AccountService);
  public presenceService: PresenceService = inject(PresenceService);
  private membersService: MembersService = inject(MembersService);
  private toastr: ToastrService = inject(ToastrService);

 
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
      
      // Combine route data and query params to handle both member loading and tab selection
      combineLatest([this.router.data, this.router.queryParams]).subscribe({
        next: ([data, params]) => {
          const member = data['member'];
          
          // If member is null or invalid, try to load it directly from route params
          if(!member || !member.userName) {
            if(this.routeUsername) {
              // Try to load member directly
              this.membersService.getMember(this.routeUsername).subscribe({
                next: (loadedMember) => {
                  if(loadedMember && loadedMember.userName) {
                    this.member = loadedMember;
                    this.checkLikeStatus();
                    this.getImages();
                    this.handleTabSelection(params);
                  } else {
                    // Member not found, but still allow chat if Messages tab is requested
                    if(params['tab'] === 'Messages') {
                      this.isMessagesView = true;
                      // Create minimal member object for chat
                      this.member = { userName: this.routeUsername } as Member;
                      // Try to initialize message connection
                      if(this.user) {
                        setTimeout(() => {
                          this.messageService.createHubConnection(this.user!, this.routeUsername!);
                        }, 500);
                      }
                    } else {
                      // For non-message views, try to show member detail or redirect
                      console.warn('Member not found:', this.routeUsername);
                    }
                  }
                },
                error: (err) => {
                  console.error('Error loading member:', err);
                  // Even if member load fails, allow chat interface if Messages tab is requested
                  if(params['tab'] === 'Messages' && this.routeUsername) {
                    this.isMessagesView = true;
                    this.member = { userName: this.routeUsername } as Member;
                    // Try to initialize message connection
                    if(this.user) {
                      setTimeout(() => {
                        this.messageService.createHubConnection(this.user!, this.routeUsername!);
                      }, 500);
                    }
                  }
                }
              });
            }
            return;
          }
          
          // Member is valid, proceed normally
          this.member = member;
          this.checkLikeStatus();
          this.getImages();
          this.handleTabSelection(params);
        },
        error: (err) => {
          console.error('Error in ngOnInit:', err);
          // Still allow chat interface if Messages tab is requested
          const params = this.router.snapshot.queryParams;
          if(params['tab'] === 'Messages' && this.routeUsername) {
            this.isMessagesView = true;
            this.member = { userName: this.routeUsername } as Member;
            if(this.user) {
              setTimeout(() => {
                this.messageService.createHubConnection(this.user!, this.routeUsername!);
              }, 500);
            }
          }
        }
      })
  }

  private handleTabSelection(params: any) {
    // Check if Messages tab is requested
    if(params['tab'] === 'Messages') {
      this.isMessagesView = true;
      // For Messages view, we can still show chat even if member data isn't fully loaded
      // The username from route params is sufficient for messaging
      if(this.user && this.member && this.member.userName) {
        // Initialize message service connection
        // Allow messaging if user has liked or there's a mutual match
        setTimeout(() => {
          if(this.hasLikedMember || this.isMutualMatch) {
            this.messageService.createHubConnection(this.user!, this.member.userName);
          }
        }, 500);
      } else {
        // Try to get username from route params
        const username = this.router.snapshot.paramMap.get('username');
        if(username && this.user) {
          // Set a minimal member object with just the username for messaging
          this.member = { userName: username } as Member;
          // Try to connect - messaging restrictions will be handled by backend
          setTimeout(() => {
            this.messageService.createHubConnection(this.user!, username);
          }, 500);
        }
      }
    } else {
      this.isMessagesView = false;
      if(params['tab']) {
        this.selectTab(params['tab']);
      }
    }
  }

  checkLikeStatus(){
    if(this.member && this.user){
      // Check if user has liked this member
      this.membersService.getLikes('liked', 1, 100).subscribe({
        next: response => {
          if(response.result){
            this.hasLikedMember = response.result.some(m => m.userName === this.member.userName);
            // Check for mutual match
            this.membersService.getMutualLikes(1, 100).subscribe({
              next: mutualResponse => {
                if(mutualResponse.result){
                  this.isMutualMatch = mutualResponse.result.some(m => m.userName === this.member.userName);
                }
              }
            });
          }
        }
      });
    }
  }

  ngOnDestroy(): void {
      this.messageService.stopHubConnection();
  }

  onTabActivated(data: TabDirective) {
    this.activeTab = data;
    if(this.activeTab.heading === 'Messages' && this.user){
      // Check if user can message (has liked or mutual match)
      if(!this.hasLikedMember && !this.isMutualMatch){
        this.toastr.warning('Please like this person first before sending a message', 'Like Required');
        // Switch to About tab instead
        this.selectTab('About ' + this.member.knownAs);
        return;
      }
      this.messageService.createHubConnection(this.user, this.member.userName);
    }
    else{
      this.messageService.stopHubConnection();
    }
  }

  sendMessageClick(){
    if(!this.hasLikedMember && !this.isMutualMatch){
      this.toastr.warning('Please like this person first before sending a message', 'Like Required');
      return;
    }
    this.selectTab('Messages');
  }

  likeMember(){
    if(this.member && !this.hasLikedMember){
      this.membersService.addLike(this.member.userName).subscribe({
        next: () => {
          this.hasLikedMember = true;
          this.checkLikeStatus();
          this.toastr.success('You have liked ' + this.member.knownAs);
        },
        error: () => {
          this.toastr.error('Failed to like member');
        }
      });
    }
  }

  loadMessages(){
    if(this.member){
      this.messageService.getMessageThread(this.member.userName).subscribe({
        next: messages => this.messages = messages
      })
    }
  }

  selectTab(heading: string){
    if(this.memberTabs){
      this.memberTabs.tabs.find(x => x.heading === heading)!.active = true;
    }
  }

  getImages(){
    if(!this.member) return;

    for(const photo of this.member.photos){
      this.images.push(new ImageItem({src: photo.url, thumb: photo.url}));
    }
  }
}
