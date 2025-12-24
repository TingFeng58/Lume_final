import { Component, Input, Output, EventEmitter, inject, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Member } from '../../_models/member';
import { PresenceService } from '../../_services/presence.service';

@Component({
  selector: 'app-swipe-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './swipe-card.component.html',
  styleUrl: './swipe-card.component.scss'
})
export class SwipeCardComponent implements OnChanges {
  @Input() member!: Member;
  @Input() showExpandButton = true;
  @Input() showOnlineStatus = true;
  @Input() disableClick = false;

  @Output() expandClick = new EventEmitter<void>();
  @Output() cardClick = new EventEmitter<void>();

  presenceService = inject(PresenceService);

  currentPhotoIndex = 0;

  ngOnChanges(changes: SimpleChanges): void {
    // Reset photo index when member changes to ensure Recently Active badge shows on first photo
    if (changes['member'] && !changes['member'].firstChange) {
      this.currentPhotoIndex = 0;
    }
  }

  // Check if user was active within the last 1 hour
  isRecentlyActive(): boolean {
    if (!this.member?.lastActive) return false;

    // Convert lastActive string to Date object
    // Assuming lastActive is a UTC timestamp string
    const lastActiveDate = new Date(this.member.lastActive + (this.member.lastActive.endsWith('Z') ? '' : 'Z'));
    const now = new Date();

    // Difference in milliseconds
    const diffMs = now.getTime() - lastActiveDate.getTime();

    // Convert to hours
    const hoursSinceActive = diffMs / (1000 * 60 * 60);

    return hoursSinceActive <= 1;
  }


  // Get current photo URL
  getCurrentPhotoUrl(): string {
    if (!this.member) return './assets/user.png';

    // If member has multiple photos, return current photo
    if (this.member.photos && this.member.photos.length > 0) {
      const photo = this.member.photos[this.currentPhotoIndex] || this.member.photos[0];
      return photo.url || './assets/user.png';
    }

    // Fallback to main photoUrl
    return this.member.photoUrl || './assets/user.png';
  }

  // Get total photos
  getTotalPhotos(): number {
    return this.member?.photos?.length || 0;
  }

  // Navigate to next photo
  nextPhoto(event?: Event) {
    if (event) event.stopPropagation();
    const totalPhotos = this.getTotalPhotos();
    if (totalPhotos > 1) {
      this.currentPhotoIndex = (this.currentPhotoIndex + 1) % totalPhotos;
    }
  }

  // Navigate to previous photo
  prevPhoto(event?: Event) {
    if (event) event.stopPropagation();
    const totalPhotos = this.getTotalPhotos();
    if (totalPhotos > 1) {
      this.currentPhotoIndex = (this.currentPhotoIndex - 1 + totalPhotos) % totalPhotos;
    }
  }

  // Go to specific photo
  goToPhoto(index: number, event?: Event) {
    if (event) event.stopPropagation();
    this.currentPhotoIndex = index;
  }

  // Get details to display based on photo index - one field/section per photo
  getDetailsForPhoto(): any {
    if (!this.member) return null;

    const photoIndex = this.currentPhotoIndex;
    const details: any = { section: null };

    // Photo 0: Location (city + distance)
    if (photoIndex === 0) {
      details.section = 'location';
      details.city = this.member.city || null;
      details.distance = null; // Distance calculation done in parent
    }
    // Photo 1: Bio/Introduction
    else if (photoIndex === 1) {
      details.section = 'bio';
      details.introduction = this.member.introduction || null;
    }
    // Photo 2: Relationship Goal
    else if (photoIndex === 2) {
      details.section = 'goal';
      details.relationshipGoal = this.member.relationshipGoal || null;
    }
    // Photo 3: Passions (bubble display)
    else if (photoIndex === 3) {
      details.section = 'passions';
      details.passions = this.member.passions || [];
    }
    // Photo 4: Basics only (zodiac, education)
    else if (photoIndex === 4) {
      details.section = 'basics';
      details.zodiac = this.member.zodiac || null;
      details.education = this.member.education || null;
    }
    // Photo 5: Languages (separate section)
    else if (photoIndex === 5) {
      details.section = 'languages';
      details.languages = this.member.languages || [];
    }
    // Photo 6: Lifestyle (drinking, smoking, workout, pets)
    else if (photoIndex === 6) {
      details.section = 'lifestyle';
      details.drinking = this.member.drinking || null;
      details.smoking = this.member.smoking || null;
      details.workout = this.member.workout || null;
      details.pets = this.member.pets || null;
    }
    // Photo 7+: More info (height, job, personality)
    else {
      details.section = 'more';
      details.height = this.member.height ? `${this.member.height}cm` : null;
      details.jobTitle = this.member.jobTitle || null;
      details.personalityType = this.member.personalityType || null;
    }

    return details;
  }

  // Handle expand button click
  onExpandClick(event: Event) {
    event.stopPropagation();
    this.expandClick.emit();
  }

  // Handle card click
  onCardClick() {
    if (!this.disableClick) {
      this.cardClick.emit();
    }
  }
}
