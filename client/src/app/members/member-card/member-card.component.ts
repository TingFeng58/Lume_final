import { Component, EventEmitter, Output, inject, Input } from '@angular/core';
import { Member } from '../../_models/member';
import { RouterLink } from '@angular/router';
import { MembersService } from '../../_services/members.service';
import { ToastrService } from 'ngx-toastr';
import { PresenceService } from '../../_services/presence.service';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'member-card',
  standalone: true,
  imports: [RouterLink, CommonModule],
  templateUrl: './member-card.component.html',
  styleUrl: './member-card.component.scss'
})
export class MemberCardComponent {
  @Input() member: Member | undefined;
  @Input() disableNavigate = false;
  @Output() cardClick = new EventEmitter<Member | undefined>();
  private defaultPhoto = './assets/user.png';
  currentPhotoIndex = 0;

  private memberService: MembersService = inject(MembersService);
  private toastr: ToastrService = inject(ToastrService);
  public presenceService: PresenceService = inject(PresenceService);

  getPhotoUrl(): string {
    if (!this.member) return this.defaultPhoto;

    // If member has multiple photos, return current photo
    if (this.member.photos && this.member.photos.length > 0) {
      const photo = this.member.photos[this.currentPhotoIndex] || this.member.photos[0];
      return photo.url || this.defaultPhoto;
    }

    // Fallback to main photoUrl
    const photoUrl = this.member.photoUrl;
    if (!photoUrl || photoUrl.trim() === '') {
      return this.defaultPhoto;
    }
    return photoUrl;
  }

  getPhotos(): any[] {
    if (!this.member) return [];
    return this.member.photos || [];
  }

  getCurrentPhotoIndex(): number {
    return this.currentPhotoIndex;
  }

  getTotalPhotos(): number {
    if (!this.member || !this.member.photos) return 1;
    return Math.max(1, this.member.photos.length);
  }

  nextPhoto(event: Event) {
    event.stopPropagation();
    const totalPhotos = this.getTotalPhotos();
    if (totalPhotos > 1) {
      this.currentPhotoIndex = (this.currentPhotoIndex + 1) % totalPhotos;
    }
  }

  prevPhoto(event: Event) {
    event.stopPropagation();
    const totalPhotos = this.getTotalPhotos();
    if (totalPhotos > 1) {
      this.currentPhotoIndex = (this.currentPhotoIndex - 1 + totalPhotos) % totalPhotos;
    }
  }

  goToPhoto(index: number, event: Event) {
    event.stopPropagation();
    this.currentPhotoIndex = index;
  }

  // Get details to display based on photo index - ONE detail per photo (Tinder style)
  getDetailsForPhoto(): any {
    if (!this.member) return null;

    const photoIndex = this.currentPhotoIndex;
    const details: any = { section: null, label: null };

    // Photo 0: Basic Info - location only (name/age shown separately)
    if (photoIndex === 0) {
      details.section = 'basic';
      details.location = this.member.city ? `${this.member.city}${this.member.country ? ', ' + this.member.country : ''}` : null;
    }
    // Photo 1: Looking For
    else if (photoIndex === 1) {
      details.section = 'lookingFor';
      details.label = 'Looking for';
      details.value = this.member.relationshipGoal || null;
    }
    // Photo 2: Interests/Passions (limit to 6 for 2 rows)
    else if (photoIndex === 2) {
      details.section = 'interests';
      details.label = 'Interests';
      const passions = this.member.passions || [];
      details.items = passions.slice(0, 6); // Max 6 items for 2 rows
    }
    // Photo 3: Basics & Lifestyle (limit to 4 items for 2 rows)
    else if (photoIndex === 3) {
      details.section = 'lifestyle';
      details.label = 'Basics & Lifestyle';
      const items: { icon: string; text: string }[] = [];
      if (this.member.pets) items.push({ icon: 'fa-paw', text: this.member.pets });
      if (this.member.drinking) items.push({ icon: 'fa-wine-glass', text: this.member.drinking });
      if (this.member.smoking) items.push({ icon: 'fa-smoking-ban', text: this.member.smoking });
      if (this.member.workout) items.push({ icon: 'fa-dumbbell', text: this.member.workout });
      details.items = items.slice(0, 4); // Max 4 items for 2 rows
    }
    // Photo 4: Work & Education
    else if (photoIndex === 4) {
      details.section = 'career';
      details.label = 'Work & Education';
      if (this.member.jobTitle) {
        details.value = this.member.jobTitle + (this.member.company ? ' at ' + this.member.company : '');
        details.icon = 'fa-briefcase';
      } else if (this.member.education) {
        details.value = this.member.education;
        details.icon = 'fa-graduation-cap';
      } else if (this.member.school) {
        details.value = this.member.school;
        details.icon = 'fa-school';
      }
    }
    // Photo 5+: Other details (zodiac, personality, etc.)
    else {
      details.section = 'other';
      if (this.member.zodiac) {
        details.label = 'Zodiac';
        details.value = this.member.zodiac;
        details.icon = 'fa-star';
      } else if (this.member.personalityType) {
        details.label = 'Personality';
        details.value = this.member.personalityType;
        details.icon = 'fa-user-circle';
      } else if (this.member.height) {
        details.label = 'Height';
        details.value = `${this.member.height}cm`;
        details.icon = 'fa-ruler-vertical';
      }
    }

    return details;
  }

  handleImageError(event: Event) {
    const img = event.target as HTMLImageElement;
    img.src = this.defaultPhoto;
  }

  addLike(member: Member) {
    this.memberService.addLike(member.userName).subscribe({
      next: () => this.toastr.success('You have liked ' + member.knownAs)
    })
  }

  handleClick(event: Event) {
    if (this.disableNavigate) {
      event.preventDefault();
      event.stopPropagation();
      this.cardClick.emit(this.member);
    }
  }
}
