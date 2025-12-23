import { Component, OnInit, inject, HostListener, OnDestroy } from '@angular/core';
import { Member } from '../../_models/member';
import { MembersService } from '../../_services/members.service';
import { LocationService } from '../../_services/location.service';
import { Pagination } from '../../_models/pagination';
import { UserParams } from '../../_models/userParams';
import { User } from '../../_models/user';
import { AccountService } from '../../_services/account.service';
import { Router, ActivatedRoute } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { CommonModule } from '@angular/common';
import { trigger, state, style, transition, animate } from '@angular/animations';
import { ProfilePreviewComponent } from '../../shared/profile-preview/profile-preview.component';
import { FormsModule } from '@angular/forms';

import { SwipeCardComponent } from '../../shared/swipe-card/swipe-card.component';

@Component({
  selector: 'app-member-list',
  standalone: true,
  imports: [CommonModule, ProfilePreviewComponent, SwipeCardComponent, FormsModule],
  templateUrl: './member-list.component.html',
  styleUrl: './member-list.component.scss',
  animations: [
    trigger('cardAnimation', [
      state('swipeLeft', style({
        transform: 'translateX(-100vw) rotate(-20deg)',
        opacity: 0
      })),
      state('swipeRight', style({
        transform: 'translateX(100vw) rotate(20deg)',
        opacity: 0
      })),
      state('normal', style({
        transform: 'translateX(0) rotate(0deg)',
        opacity: 1
      })),
      transition('normal => swipeLeft', animate('0.5s ease-out')),
      transition('normal => swipeRight', animate('0.5s ease-out')),
      transition('* => normal', animate('0.3s ease-in'))
    ])
  ]
})
export class MemberListComponent implements OnInit, OnDestroy {

  members: Member[] = [];
  currentMember: Member | undefined;
  currentIndex = 0;

  pagination: Pagination | undefined;
  userParams: UserParams | undefined;
  currentUser: User | null = null;
  profileExpanded = false;
  cardState = 'normal';
  swipedMembers: Member[] = [];
  showTips = true;
  likedMembers: Set<string> = new Set(); // Track liked members
  showProfileModal = false;
  selectedMember: Member | null = null;
  hasLikedSelectedMember = false;

  // Report modal
  showReportModal = false;
  reportReasons = ['Inappropriate content', 'Fake profile', 'Harassment', 'Spam', 'Underage', 'Other'];
  selectedReportReason = '';
  reportDescription = '';
  reportScreenshot: File | null = null;
  reportScreenshotPreview: string | null = null;

  // Current user's location for distance calculation
  currentUserLocation: { latitude: number; longitude: number } | null = null;

  // Keyboard navigation handler
  @HostListener('document:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent) {
    // Don't trigger if modal is open or user is typing
    if (this.showProfileModal) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;

    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        this.swipeRight();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        this.swipeLeft();
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.openProfileModal();
        break;
      case 'ArrowDown':
        event.preventDefault();
        if (this.profileExpanded) {
          this.profileExpanded = false;
        }
        if (this.showProfileModal) {
          this.closeProfileModal();
        }
        break;

      case 'z':
        if (event.ctrlKey || event.metaKey) {
          event.preventDefault();
          this.undoSwipe();
        }
        break;
    }
  }

  private membersService: MembersService = inject(MembersService);
  private accountService: AccountService = inject(AccountService);
  private locationService: LocationService = inject(LocationService);
  private router: Router = inject(Router);
  private route: ActivatedRoute = inject(ActivatedRoute);
  private toastr: ToastrService = inject(ToastrService);

  constructor() {
    this.userParams = this.membersService.getUserParams();
    this.accountService.currentUser$.subscribe(user => {
      this.currentUser = user;
      // Load current user's location for distance calculation
      if (user) {
        this.loadCurrentUserLocation();
      }
    });
  }

  private loadCurrentUserLocation(): void {
    if (!this.currentUser) return;
    this.membersService.getMember(this.currentUser.username).subscribe({
      next: (member) => {
        if (member.latitude && member.longitude) {
          this.currentUserLocation = {
            latitude: member.latitude,
            longitude: member.longitude
          };
        }
      },
      error: () => {
        // Silently fail - distance just won't be shown
      }
    });
  }

  ngOnInit(): void {
    // Read goal and interests query parameters
    this.route.queryParams.subscribe(params => {
      if (params['goal']) {
        this.userParams!.goal = params['goal'];
      } else {
        this.userParams!.goal = undefined;
      }
      if (params['interests']) {
        this.userParams!.interests = params['interests'].split(',').filter((i: string) => i.trim() !== '');
      } else {
        this.userParams!.interests = undefined;
      }
      this.loadMembers();
    });
    this.loadLikedMembers();
  }

  loadLikedMembers() {
    // Load list of members user has liked
    this.membersService.getLikes('liked', 1, 100).subscribe({
      next: response => {
        if (response.result) {
          this.likedMembers = new Set(response.result.map(m => m.userName));
        }
      }
    });
  }

  loadMembers() {
    if (this.userParams && this.currentUser) {
      // Ensure gender is set to opposite of current user
      const oppositeGender = this.currentUser.gender === 'female' ? 'male' : 'female';
      this.userParams.gender = oppositeGender;

      // Clear cache to ensure fresh data
      this.membersService.memberCache.clear();

      this.membersService.setUserParams(this.userParams);
      this.membersService.getMembers(this.userParams).subscribe({
        next: response => {
          if (response.result && response.pagination) {
            // Additional client-side validation: filter out same gender and self
            this.members = response.result.filter((member: Member) =>
              member.userName !== this.currentUser?.username &&
              member.gender === oppositeGender
            );
            this.pagination = response.pagination;
            if (this.members.length > 0) {
              this.currentMember = this.members[0];
              this.currentIndex = 0;
            } else {
              this.currentMember = undefined;
            }
          }
        },
        error: (err) => {
          console.error('Error loading members:', err);
          // Don't show error toast here - let error interceptor handle it
          // But ensure currentMember is cleared on error
          this.currentMember = undefined;
          this.members = [];
        }
      })
    }
  }

  swipeLeft() {
    if (this.currentMember) {
      this.cardState = 'swipeLeft';
      setTimeout(() => {
        this.nextMember();
      }, 500);
    }
  }

  swipeRight() {
    if (this.currentMember) {
      this.addLike(this.currentMember);
      this.cardState = 'swipeRight';
      setTimeout(() => {
        this.nextMember();
      }, 500);
    }
  }

  superLike() {
    if (this.currentMember) {
      this.addLike(this.currentMember);
      this.toastr.success('Super Like sent!', 'Success');
      this.nextMember();
    }
  }

  addLike(member: Member) {
    this.membersService.addLike(member.userName).subscribe({
      next: () => {
        this.likedMembers.add(member.userName);
        this.toastr.success('You have liked ' + member.knownAs);
      }
    });
  }

  hasLikedMember(username: string): boolean {
    return this.likedMembers.has(username);
  }

  nextMember() {
    this.currentIndex++;

    if (this.currentIndex < this.members.length) {
      this.currentMember = this.members[this.currentIndex];
      this.cardState = 'normal';
      this.profileExpanded = false;
    } else {
      this.currentMember = undefined;
      // Load more if pagination available
      if (this.pagination && this.pagination.currentPage < this.pagination.totalPages) {
        this.userParams!.pageNumber++;
        this.loadMembers();
      }
    }
  }

  undoSwipe() {
    if (this.currentIndex > 0) {
      this.currentIndex--;
      this.currentMember = this.members[this.currentIndex];
      this.cardState = 'normal';
    }
  }

  sendMessage() {
    if (this.currentMember) {
      // Check if user has liked this member before allowing messaging
      if (!this.hasLikedMember(this.currentMember.userName)) {
        this.toastr.warning('Please like this person first before sending a message', 'Like Required');
        return;
      }
      this.router.navigate(['/members', this.currentMember.userName], { queryParams: { tab: 'Messages' } });
    }
  }

  toggleProfileExpanded() {
    this.profileExpanded = !this.profileExpanded;
  }

  hideProfile() {
    this.nextMember();
  }



  getDistanceText(): string {
    if (!this.currentMember) return '';

    const distance = this.getDistanceToMember(this.currentMember);

    if (distance !== null && !this.currentMember.hideDistance) {
      return this.locationService.formatDistance(distance);
    }

    return '';
  }

  getDistanceToMember(member: Member): number | null {
    if (!this.currentUserLocation || !member.latitude || !member.longitude) {
      return null;
    }
    return this.locationService.getDistanceBetweenUsers(
      this.currentUserLocation.latitude,
      this.currentUserLocation.longitude,
      member.latitude,
      member.longitude
    );
  }

  getInterestsArray(): string[] {
    if (!this.currentMember?.interests) return [];
    if (typeof this.currentMember.interests === 'string') {
      return this.currentMember.interests.split(',').map(i => i.trim());
    }
    return [];
  }

  resetFilters() {
    this.userParams = this.membersService.resetUserParams();
    this.currentIndex = 0;
    this.loadMembers();
  }

  dismissTips() {
    this.showTips = false;
  }

  ngOnDestroy(): void {
    // Cleanup if needed
  }

  // Handle card click (currently does nothing, card is not clickable in discover)
  handleCardClick() {
    // No action needed - cards in discover page aren't clickable
    // This method exists to satisfy the swipe-card component's output
  }

  openProfileModal() {
    if (this.currentMember) {
      this.selectedMember = this.currentMember;
      this.showProfileModal = true;
      this.checkLikeStatus(this.currentMember);
    }
  }

  closeProfileModal() {
    this.showProfileModal = false;
    this.selectedMember = null;
    this.hasLikedSelectedMember = false;
  }

  checkLikeStatus(member: Member) {
    if (!member || !member.userName) {
      this.hasLikedSelectedMember = false;
      return;
    }
    this.hasLikedSelectedMember = this.likedMembers.has(member.userName);
  }

  onSendMessage(member: Member) {
    if (!this.hasLikedMember(member.userName)) {
      this.toastr.warning('Please like this person first before sending a message', 'Like Required');
      return;
    }
    this.router.navigate(['/members', member.userName], { queryParams: { tab: 'Messages' } });
    this.closeProfileModal();
  }

  onAddLike(member: Member) {
    if (!member?.userName) return;
    this.membersService.addLike(member.userName).subscribe({
      next: () => {
        this.toastr.success(`You liked ${member.knownAs}!`);
        this.likedMembers.add(member.userName);
        this.hasLikedSelectedMember = true;
      },
      error: (err) => {
        const errorMessage = err.error?.message || 'Failed to like user';
        this.toastr.error(errorMessage);
      }
    });
  }

  onRemoveLike(username: string) {
    if (!username || !this.selectedMember) return;
    if (confirm(`Are you sure you want to remove ${this.selectedMember.knownAs} from your likes?`)) {
      this.membersService.removeLike(username).subscribe({
        next: () => {
          this.toastr.success(`${this.selectedMember?.knownAs} removed from likes`);
          this.likedMembers.delete(username);
          this.hasLikedSelectedMember = false;
          this.closeProfileModal();
        },
        error: (err) => {
          const errorMessage = err.error?.message || 'Failed to remove like';
          this.toastr.error(errorMessage);
        }
      });
    }
  }

  onBlockUser(username: string) {
    if (!username || !this.selectedMember) return;
    if (confirm(`Are you sure you want to block ${this.selectedMember.knownAs}? This action cannot be undone.`)) {
      this.membersService.blockUser(username).subscribe({
        next: () => {
          this.toastr.success(`${this.selectedMember?.knownAs} has been blocked`);
          this.closeProfileModal();
          this.nextMember();
        },
        error: (err) => {
          const errorMessage = err.error?.message || 'Failed to block user';
          this.toastr.error(errorMessage);
        }
      });
    }
  }

  onReportUser(username: string) {
    if (!username || !this.selectedMember) return;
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

    this.membersService.reportUser(
      this.selectedMember.userName,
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

  onHideUser(username: string) {
    if (!username || !this.selectedMember) return;
    if (confirm(`Hide ${this.selectedMember.knownAs}'s profile from your matches?`)) {
      this.membersService.hideUser(username).subscribe({
        next: () => {
          this.toastr.success(`${this.selectedMember?.knownAs}'s profile has been hidden`);
          this.closeProfileModal();
          this.nextMember();
        },
        error: (err) => {
          const errorMessage = err.error?.message || 'Failed to hide user';
          this.toastr.error(errorMessage);
        }
      });
    }
  }
}
