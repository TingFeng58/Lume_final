import { Component, OnInit, inject } from '@angular/core';
import { Member } from '../_models/member';
import { MembersService } from '../_services/members.service';
import { FormsModule } from '@angular/forms';
import { MemberCardComponent } from '../members/member-card/member-card.component';
import { ButtonsModule } from 'ngx-bootstrap/buttons';
import { Pagination } from '../_models/pagination';
import { PaginationModule } from 'ngx-bootstrap/pagination';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BsDropdownModule } from 'ngx-bootstrap/dropdown';
import { ProfilePreviewComponent } from '../shared/profile-preview/profile-preview.component';

@Component({
  selector: 'app-lists',
  standalone: true,
  imports: [CommonModule, FormsModule, MemberCardComponent, ButtonsModule, PaginationModule, BsDropdownModule, ProfilePreviewComponent],
  templateUrl: './lists.component.html',
  styleUrl: './lists.component.scss'
})
export class ListsComponent implements OnInit {
  members: Member[] | undefined;
  mutualMembers: Member[] | undefined;
  predicate = 'liked';
  activeTab: 'liked' | 'likedBy' | 'mutual' = 'mutual'; // Default to mutual matches
  pageNumber = 1;
  mutualPageNumber = 1;
  pageSize = 12;
  pagination: Pagination | undefined;
  mutualPagination: Pagination | undefined;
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

  // Dynamic counts for tab badges
  likedCount = 0;
  likedByCount = 0;

  private memberService: MembersService = inject(MembersService);
  private router: Router = inject(Router);
  private toastr: ToastrService = inject(ToastrService);

  constructor() { }

  ngOnInit() {
    this.loadMutualMatches();
    this.loadLikes();
    this.loadAllCounts(); // Load counts for all tabs
  }

  // Load counts for tab badges
  loadAllCounts() {
    // Get liked count
    this.memberService.getLikes('liked', 1, 1).subscribe({
      next: response => {
        this.likedCount = response.pagination?.totalItems || 0;
      }
    });
    // Get likedBy count
    this.memberService.getLikes('likedBy', 1, 1).subscribe({
      next: response => {
        this.likedByCount = response.pagination?.totalItems || 0;
      }
    });
  }

  loadLikes() {
    this.memberService.getLikes(this.predicate, this.pageNumber, this.pageSize).subscribe({
      next: response => {
        // Filter out invalid members
        this.members = response.result?.filter((member: Member) =>
          member && member.userName && member.userName.trim() !== ''
        );
        this.pagination = response.pagination;
      },
      error: (err) => {
        console.error('Error loading likes:', err);
        this.members = [];
      }
    })
  }

  loadMutualMatches() {
    this.memberService.getMutualLikes(this.mutualPageNumber, this.pageSize).subscribe({
      next: response => {
        // Filter out invalid members
        this.mutualMembers = response.result?.filter((member: Member) =>
          member && member.userName && member.userName.trim() !== ''
        );
        this.mutualPagination = response.pagination;
      },
      error: (err) => {
        console.error('Error loading mutual matches:', err);
        this.mutualMembers = [];
      }
    })
  }

  setActiveTab(tab: 'liked' | 'likedBy' | 'mutual') {
    this.activeTab = tab;
    if (tab === 'mutual') {
      this.mutualPageNumber = 1; // Reset to page 1 when switching to mutual tab
      this.loadMutualMatches();
    } else {
      this.predicate = tab;
      this.pageNumber = 1; // Reset to page 1 when switching to other tabs
      this.loadLikes();
    }
  }

  pageChanged(event: any) {
    if (this.activeTab === 'mutual') {
      if (this.mutualPageNumber != event.page) {
        this.mutualPageNumber = event.page;
        this.loadMutualMatches();
      }
    } else {
      if (this.pageNumber != event.page) {
        this.pageNumber = event.page;
        this.loadLikes();
      }
    }
  }

  openProfile(member: Member) {
    if (!member || !member.userName) return;

    // Fetch full member details
    this.memberService.getMember(member.userName).subscribe({
      next: (fullMember) => {
        if (fullMember) {
          this.selectedMember = fullMember;
          this.showProfileModal = true;
          this.checkLikeStatus(fullMember);
        }
      },
      error: (err) => {
        console.error('Error loading member for profile:', err);
        this.toastr.error('Failed to load profile');
      }
    });
  }

  checkLikeStatus(member: Member) {
    if (!member || !member.userName) {
      this.hasLikedSelectedMember = false;
      return;
    }

    // Check if current user has liked this member
    this.memberService.getLikes('liked', 1, 100).subscribe({
      next: response => {
        if (response.result) {
          this.hasLikedSelectedMember = response.result.some(m => m.userName === member.userName);
        } else {
          this.hasLikedSelectedMember = false;
        }
      },
      error: () => {
        this.hasLikedSelectedMember = false;
      }
    });
  }

  closeProfile() {
    this.showProfileModal = false;
    this.selectedMember = null;
    this.hasLikedSelectedMember = false;
  }

  goToChat(member: Member | null) {
    if (!member || !member.userName) return;
    this.router.navigate(['/members', member.userName], { queryParams: { tab: 'Messages' } });
    this.closeProfile();
  }

  onSendMessage(member: Member) {
    this.goToChat(member);
  }

  onAddLike(member: Member) {
    if (!member?.userName) return;
    this.memberService.addLike(member.userName).subscribe({
      next: () => {
        this.toastr.success(`You liked ${member.knownAs}!`);
        this.hasLikedSelectedMember = true;
        // Reload mutual matches to check for new matches
        this.loadMutualMatches();
        this.loadAllCounts(); // Refresh tab counts
      },
      error: (err) => {
        const errorMessage = err.error?.message || 'Failed to like user';
        this.toastr.error(errorMessage);
      }
    });
  }

  onRemoveLike(username: string) {
    this.removeLike(username);
  }

  onBlockUser(username: string) {
    this.blockUser(username);
  }

  onReportUser(username: string) {
    this.reportUser(username);
  }

  onHideUser(username: string) {
    this.hideUser(username);
  }

  removeLike(username: string) {
    if (!username || !this.selectedMember) return;

    if (confirm(`Are you sure you want to remove ${this.selectedMember.knownAs} from your likes?`)) {
      this.memberService.removeLike(username).subscribe({
        next: () => {
          this.toastr.success(`${this.selectedMember?.knownAs} removed from likes`);
          this.hasLikedSelectedMember = false;
          // Reload current tab to reflect changes
          if (this.activeTab === 'mutual') {
            this.loadMutualMatches();
          } else {
            this.loadLikes();
          }
          this.loadAllCounts(); // Refresh tab counts
          this.closeProfile();
        },
        error: (err) => {
          const errorMessage = err.error?.message || 'Failed to remove like';
          this.toastr.error(errorMessage);
        }
      });
    }
  }

  blockUser(username: string) {
    if (!username || !this.selectedMember) return;

    if (confirm(`Are you sure you want to block ${this.selectedMember.knownAs}? This action cannot be undone.`)) {
      this.memberService.blockUser(username).subscribe({
        next: () => {
          this.toastr.success(`${this.selectedMember?.knownAs} has been blocked`);
          // Reload current tab to reflect changes
          if (this.activeTab === 'mutual') {
            this.loadMutualMatches();
          } else {
            this.loadLikes();
          }
          this.closeProfile();
        },
        error: (err) => {
          const errorMessage = err.error?.message || 'Failed to block user';
          this.toastr.error(errorMessage);
        }
      });
    }
  }

  reportUser(username: string) {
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

    this.memberService.reportUser(
      this.selectedMember.userName,
      this.selectedReportReason,
      this.reportDescription,
      this.reportScreenshot || undefined
    ).subscribe({
      next: () => {
        this.toastr.info(`Thank you for reporting ${this.selectedMember?.knownAs}. We'll review this profile.`);
        this.closeReportModal();
        this.closeProfile();
      },
      error: (err) => {
        const errorMessage = err.error?.message || 'Failed to report user';
        this.toastr.error(errorMessage);
      }
    });
  }

  hideUser(username: string) {
    if (!username || !this.selectedMember) return;

    if (confirm(`Hide ${this.selectedMember.knownAs}'s profile from your matches?`)) {
      this.memberService.hideUser(username).subscribe({
        next: () => {
          this.toastr.success(`${this.selectedMember?.knownAs}'s profile has been hidden`);
          // Reload current tab to reflect changes
          if (this.activeTab === 'mutual') {
            this.loadMutualMatches();
          } else {
            this.loadLikes();
          }
          this.closeProfile();
        },
        error: (err) => {
          const errorMessage = err.error?.message || 'Failed to hide user';
          this.toastr.error(errorMessage);
        }
      });
    }
  }
}
