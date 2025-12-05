import { Component, OnInit, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, NavigationEnd } from '@angular/router';
import { AccountService } from '../_services/account.service';
import { MembersService } from '../_services/members.service';
import { MessageService } from '../_services/message.service';
import { User } from '../_models/user';
import { Member } from '../_models/member';
import { Message } from '../_models/message';
import { filter } from 'rxjs/operators';
import { RouterOutlet } from '@angular/router';
import { BsDropdownModule } from 'ngx-bootstrap/dropdown';
import { TimeagoPipe } from '../_pipes/timeago.pipe';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, BsDropdownModule, TimeagoPipe, DatePipe, FormsModule],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.scss'
})
export class MainLayoutComponent implements OnInit {
  currentUser: User | null = null;
  likesCount = 0;
  selectedGoal: string | null = null;
  currentRoute = '';
  showGoalSection = false;
  activeTab: 'matches' | 'messages' = 'matches';
  recentMatches: Member[] = [];
  recentMessages: Message[] = [];
  isSettingsPage = false;
  hasBio = false;
  keyboardShortcuts = false;
  previousRoute = '/members'; // Store previous route to navigate back

  private accountService: AccountService = inject(AccountService);
  private membersService: MembersService = inject(MembersService);
  private messageService: MessageService = inject(MessageService);
  private router: Router = inject(Router);

  constructor() {
    this.accountService.currentUser$.subscribe(user => {
      this.currentUser = user;
      // Load content when user logs in
      if (user) {
        this.loadLikesCount();
        this.loadRecentContent();
      } else {
        // Clear content when user logs out
        this.likesCount = 0;
        this.recentMatches = [];
        this.recentMessages = [];
      }
    });

    // Track current route for active navigation highlighting
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      const previousRoute = this.currentRoute;
      this.currentRoute = event.url;
      this.isSettingsPage = this.currentRoute.includes('/member/edit');
      
      // Store previous route when navigating away from settings
      if (previousRoute.includes('/member/edit') && !this.isSettingsPage) {
        this.previousRoute = previousRoute;
      }
      
      // Store route when navigating to settings
      if (this.isSettingsPage && !previousRoute.includes('/member/edit')) {
        this.previousRoute = previousRoute;
      }
      
      this.setActiveTabFromRoute(event.url);
      if (this.currentUser && !this.isSettingsPage) {
        this.loadRecentContent();
      }
    });
  }

  ngOnInit(): void {
    this.currentRoute = this.router.url;
    this.isSettingsPage = this.currentRoute.includes('/member/edit');
    this.setActiveTabFromRoute(this.router.url);
    // Only load content if user is authenticated and not on settings page
    if (this.currentUser && !this.isSettingsPage) {
      this.loadLikesCount();
      this.loadRecentContent();
    }
  }

  setActiveTabFromRoute(url?: string) {
    const routeUrl = url || this.currentRoute;
    
    // Check for chat interface: /members/:username (with or without tab=Messages query param)
    const membersMatch = routeUrl.match(/^\/members\/([^\/\?]+)/);
    if (membersMatch) {
      // Check if it has tab=Messages query parameter
      if (routeUrl.includes('tab=Messages') || routeUrl.includes('tab=Messages&')) {
        this.activeTab = 'messages';
        return;
      }
      // If it's /members/:username, it's a chat interface - switch to messages tab
      this.activeTab = 'messages';
      return;
    }
    
    // Check for other routes
    if (routeUrl.includes('/lists')) {
      this.activeTab = 'matches';
    } else if (routeUrl.includes('/messages')) {
      this.activeTab = 'messages';
    } else if (routeUrl === '/members' || routeUrl.startsWith('/members?')) {
      // Discover page (/members without username) - keep current tab or default to matches
      // Don't change tab here, let user's current selection persist
      if (!this.activeTab) {
        this.activeTab = 'matches';
      }
    }
  }

  loadLikesCount() {
    if (!this.currentUser) return;
    
    this.membersService.getLikes('likedBy', 1, 1).subscribe({
      next: response => {
        if (response.pagination) {
          this.likesCount = response.pagination.totalItems;
        }
      },
      error: () => {
        // Silently handle errors (user might not be authenticated)
        this.likesCount = 0;
      }
    });
  }

  filterByGoal(goal: string) {
    this.selectedGoal = this.selectedGoal === goal ? null : goal;
    // Navigate to discover page with goal filter
    this.router.navigate(['/members'], { queryParams: { goal: this.selectedGoal } });
  }

  navigateToMatches() {
    this.router.navigateByUrl('/lists');
  }

  navigateToDiscover() {
    this.router.navigateByUrl('/members');
  }

  handleCompassClick() {
    // Always navigate to discover page first
    if (!this.isActiveRoute('/members')) {
      this.navigateToDiscover();
    }
    // Toggle goal section
    this.toggleGoalSection();
  }

  toggleGoalSection() {
    this.showGoalSection = !this.showGoalSection;
  }

  setActiveTab(tab: 'matches' | 'messages') {
    this.activeTab = tab;
    // Navigate to respective page
    if(tab === 'matches') {
      this.router.navigateByUrl('/lists');
    } else if(tab === 'messages') {
      this.router.navigateByUrl('/messages');
    }
    // Load content after navigation
    this.loadRecentContent();
  }

  loadRecentContent() {
    if (!this.currentUser) return;
    
    if (this.activeTab === 'matches') {
      this.loadRecentMatches();
    } else if (this.activeTab === 'messages') {
      this.loadRecentMessages();
    }
  }

  loadRecentMatches() {
    if (!this.currentUser) return;
    
    // Load mutual matches for recent matches
    this.membersService.getMutualLikes(1, 5).subscribe({
      next: response => {
        if (response.result) {
          this.recentMatches = response.result.slice(0, 5);
        }
      },
      error: () => {
        // Fallback to regular likes if mutual matches fails
        this.membersService.getLikes('liked', 1, 5).subscribe({
          next: response => {
            if (response.result) {
              this.recentMatches = response.result.slice(0, 5);
            }
          },
          error: () => {
            this.recentMatches = [];
          }
        });
      }
    });
  }

  loadRecentMessages() {
    if (!this.currentUser) return;
    
    this.messageService.getMessages(1, 5, 'Inbox').subscribe({
      next: response => {
        if (response.result) {
          this.recentMessages = response.result.slice(0, 5);
        }
      },
      error: () => {
        // Silently handle errors
        this.recentMessages = [];
      }
    });
  }

  navigateToMember(username: string) {
    this.router.navigate(['/members', username]);
  }

  navigateToMatchesPage() {
    this.router.navigateByUrl('/lists');
  }

  navigateToMessage(message: Message) {
    if (!message) return;

    const username = message.senderUsername === this.currentUser?.username 
      ? message.recipientUsername 
      : message.senderUsername;

    if (!username || username.trim() === '') {
      console.error('Cannot determine username for message navigation');
      this.router.navigateByUrl('/messages');
      return;
    }

    this.router.navigate(['/members', username], { 
      queryParams: { tab: 'Messages' },
      queryParamsHandling: 'merge'
    }).catch(err => {
      console.error('Navigation error:', err);
      this.router.navigateByUrl('/messages');
    });
  }

  getMessagePhoto(message: Message): string {
    return message.senderUsername === this.currentUser?.username
      ? message.recipientPhotoUrl || ''
      : message.senderPhotoUrl || '';
  }

  getMessageName(message: Message): string {
    return message.senderUsername === this.currentUser?.username
      ? message.recipientUsername
      : message.senderUsername;
  }

  navigateToMessages() {
    this.router.navigateByUrl('/messages');
  }

  navigateToEditProfile() {
    // Store current route before navigating to settings
    if (!this.isSettingsPage) {
      this.previousRoute = this.currentRoute;
    }
    this.router.navigateByUrl('/member/edit');
  }

  navigateAwayFromSettings() {
    // Navigate back to previous route or default to discover page
    if (this.previousRoute && this.previousRoute !== '/member/edit') {
      this.router.navigateByUrl(this.previousRoute);
    } else {
      this.router.navigateByUrl('/members');
    }
  }

  logout() {
    this.accountService.logout();
    // After logout, user will be redirected by auth guard
    window.location.href = '/';
  }

  isActiveRoute(route: string): boolean {
    if (route === '/members') {
      return this.currentRoute === '/members' || this.currentRoute.startsWith('/members?');
    }
    return this.currentRoute === route || this.currentRoute.startsWith(route + '/');
  }
}

