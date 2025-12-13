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

@Component({
  selector: 'app-member-list',
  standalone: true,
  imports: [CommonModule, ProfilePreviewComponent],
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
  currentPhotoIndex = 0; // Track current photo index for swipe card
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
      case ' ':
        event.preventDefault();
        if (this.currentMember && this.getTotalPhotos() > 1) {
          this.nextPhoto();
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

  constructor(){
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
      if(params['goal']) {
        this.userParams!.goal = params['goal'];
      } else {
        this.userParams!.goal = undefined;
      }
      if(params['interests']) {
        this.userParams!.interests = params['interests'].split(',').filter((i: string) => i.trim() !== '');
      } else {
        this.userParams!.interests = undefined;
      }
      this.loadMembers();
    });
    this.loadLikedMembers();
  }

  loadLikedMembers(){
    // Load list of members user has liked
    this.membersService.getLikes('liked', 1, 100).subscribe({
      next: response => {
        if(response.result){
          this.likedMembers = new Set(response.result.map(m => m.userName));
        }
      }
    });
  }

  loadMembers(){
    if(this.userParams && this.currentUser){
      // Ensure gender is set to opposite of current user
      const oppositeGender = this.currentUser.gender === 'female' ? 'male' : 'female';
      this.userParams.gender = oppositeGender;
      
      // Clear cache to ensure fresh data
      this.membersService.memberCache.clear();
      
      this.membersService.setUserParams(this.userParams);
      this.membersService.getMembers(this.userParams).subscribe({
        next: response => {
          if(response.result && response.pagination){
            // Additional client-side validation: filter out same gender and self
            this.members = response.result.filter((member: Member) => 
              member.userName !== this.currentUser?.username &&
              member.gender === oppositeGender
            );
            this.pagination = response.pagination;
            if(this.members.length > 0){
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

  swipeLeft(){
    if(this.currentMember){
      this.cardState = 'swipeLeft';
      setTimeout(() => {
        this.nextMember();
      }, 500);
    }
  }

  swipeRight(){
    if(this.currentMember){
      this.addLike(this.currentMember);
      this.cardState = 'swipeRight';
      setTimeout(() => {
        this.nextMember();
      }, 500);
    }
  }

  superLike(){
    if(this.currentMember){
      this.addLike(this.currentMember);
      this.toastr.success('Super Like sent!', 'Success');
      this.nextMember();
    }
  }

  addLike(member: Member){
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

  nextMember(){
    this.currentIndex++;
    this.currentPhotoIndex = 0; // Reset photo index when moving to next member
    if(this.currentIndex < this.members.length){
      this.currentMember = this.members[this.currentIndex];
      this.cardState = 'normal';
      this.profileExpanded = false;
    } else {
      this.currentMember = undefined;
      // Load more if pagination available
      if(this.pagination && this.pagination.currentPage < this.pagination.totalPages){
        this.userParams!.pageNumber++;
        this.loadMembers();
      }
    }
  }

  undoSwipe(){
    if(this.currentIndex > 0){
      this.currentIndex--;
      this.currentMember = this.members[this.currentIndex];
      this.cardState = 'normal';
    }
  }

  sendMessage(){
    if(this.currentMember){
      // Check if user has liked this member before allowing messaging
      if(!this.hasLikedMember(this.currentMember.userName)){
        this.toastr.warning('Please like this person first before sending a message', 'Like Required');
        return;
      }
      this.router.navigate(['/members', this.currentMember.userName], { queryParams: { tab: 'Messages' } });
    }
  }

  toggleProfileExpanded(){
    this.profileExpanded = !this.profileExpanded;
  }

  hideProfile(){
    this.nextMember();
  }

  getCurrentPhotoUrl(): string {
    if (!this.currentMember) return './assets/user.png';
    
    // If member has multiple photos, return current photo
    if (this.currentMember.photos && this.currentMember.photos.length > 0) {
      const photo = this.currentMember.photos[this.currentPhotoIndex] || this.currentMember.photos[0];
      return photo.url || './assets/user.png';
    }
    
    // Fallback to main photoUrl
    return this.currentMember.photoUrl || './assets/user.png';
  }

  getTotalPhotos(): number {
    if (!this.currentMember || !this.currentMember.photos) return 1;
    return Math.max(1, this.currentMember.photos.length);
  }

  nextPhoto(event?: Event) {
    if (event) event.stopPropagation();
    const totalPhotos = this.getTotalPhotos();
    if (totalPhotos > 1) {
      this.currentPhotoIndex = (this.currentPhotoIndex + 1) % totalPhotos;
    }
  }

  prevPhoto(event?: Event) {
    if (event) event.stopPropagation();
    const totalPhotos = this.getTotalPhotos();
    if (totalPhotos > 1) {
      this.currentPhotoIndex = (this.currentPhotoIndex - 1 + totalPhotos) % totalPhotos;
    }
  }

  goToPhoto(index: number, event?: Event) {
    if (event) event.stopPropagation();
    this.currentPhotoIndex = index;
  }

  // Get details to display based on photo index - one field/section per photo
  getDetailsForPhoto(): any {
    if (!this.currentMember) return null;
    
    const photoIndex = this.currentPhotoIndex;
    const details: any = { section: null };
    
    // Photo 0: Location only
    if (photoIndex === 0) {
      details.section = 'location';
      details.distance = this.getLocationText();
    }
    // Photo 1: Relationship Goal
    else if (photoIndex === 1) {
      details.section = 'goal';
      details.relationshipGoal = this.currentMember.relationshipGoal || null;
    }
    // Photo 2: Interests/Passions (bubble display with all options)
    else if (photoIndex === 2) {
      details.section = 'interests';
      details.passions = this.currentMember.passions || [];
    }
    // Photo 3: Basics (languages, zodiac, education - bubble display)
    else if (photoIndex === 3) {
      details.section = 'basics';
      details.languages = this.currentMember.languages || [];
      details.zodiac = this.currentMember.zodiac || null;
      details.education = this.currentMember.education || null;
    }
    // Photo 4: Lifestyle (drinking, smoking, workout, pets - bubble display)
    else if (photoIndex === 4) {
      details.section = 'lifestyle';
      details.drinking = this.currentMember.drinking || null;
      details.smoking = this.currentMember.smoking || null;
      details.workout = this.currentMember.workout || null;
      details.pets = this.currentMember.pets || null;
    }
    // Photo 5+: More info (height, job, personality)
    else {
      details.section = 'more';
      details.height = this.currentMember.height ? `${this.currentMember.height}cm` : null;
      details.jobTitle = this.currentMember.jobTitle || null;
      details.personalityType = this.currentMember.personalityType || null;
    }
    
    return details;
  }

  getLocationText(): string {
    if(!this.currentMember) return '';
    
    // Calculate distance if both users have location coordinates
    const distance = this.getDistanceToMember(this.currentMember);
    
    const parts: string[] = [];
    if(this.currentMember.city) parts.push(this.currentMember.city);
    if(this.currentMember.country) parts.push(this.currentMember.country);
    
    const locationText = parts.length > 0 ? parts.join(', ') : 'Location not specified';
    
    // Add distance if available and member hasn't hidden it
    if (distance !== null && !this.currentMember.hideDistance) {
      return `${locationText} • ${this.locationService.formatDistance(distance)}`;
    }
    
    return locationText;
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
    if(!this.currentMember?.interests) return [];
    if(typeof this.currentMember.interests === 'string'){
      return this.currentMember.interests.split(',').map(i => i.trim());
    }
    return [];
  }

  resetFilters(){
    this.userParams = this.membersService.resetUserParams();
    this.currentIndex = 0;
    this.loadMembers();
  }

  dismissTips(){
    this.showTips = false;
  }

  ngOnDestroy(): void {
    // Cleanup if needed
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
    if (reasonIndex && parseInt(reasonIndex) >= 1 && parseInt(reasonIndex) <= 6) {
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
