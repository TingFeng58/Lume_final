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

  // Get details to display based on photo index - one complete section per photo
  getDetailsForPhoto(): any {
    if (!this.member) return null;
    
    const photoIndex = this.currentPhotoIndex;
    const details: any = { section: null };
    
    // Photo 0: Basic Info section (distance, relationship goal, personality type, height, age)
    if (photoIndex === 0) {
      details.section = 'basic';
      details.distance = this.member.city ? `${this.member.city}${this.member.country ? ', ' + this.member.country : ''}` : null;
      details.relationshipGoal = this.member.relationshipGoal || null;
      details.personalityType = this.member.personalityType || null;
      details.height = this.member.height ? `${this.member.height}cm` : null;
      details.age = this.member.age || null;
    }
    // Photo 1: Passions section (show ALL passions)
    else if (photoIndex === 1) {
      details.section = 'passions';
      details.passions = this.member.passions || [];
    }
    // Photo 2: Lifestyle section (drinking, smoking, workout, pets)
    else if (photoIndex === 2) {
      details.section = 'lifestyle';
      details.drinking = this.member.drinking || null;
      details.smoking = this.member.smoking || null;
      details.workout = this.member.workout || null;
      details.pets = this.member.pets || null;
    }
    // Photo 3: Education/Career section (job title, company, education, school)
    else if (photoIndex === 3) {
      details.section = 'career';
      details.jobTitle = this.member.jobTitle || null;
      details.company = this.member.company || null;
      details.education = this.member.education || null;
      details.school = this.member.school || null;
    }
    // Photo 4+: Communication/Love section (communication style, love style, zodiac, languages)
    else {
      details.section = 'communication';
      details.communicationStyle = this.member.communicationStyle || null;
      details.loveStyle = this.member.loveStyle || null;
      details.zodiac = this.member.zodiac || null;
      details.languages = this.member.languages || [];
    }
    
    return details;
  }

  handleImageError(event: Event) {
    const img = event.target as HTMLImageElement;
    img.src = this.defaultPhoto;
  }

  addLike(member: Member){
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
