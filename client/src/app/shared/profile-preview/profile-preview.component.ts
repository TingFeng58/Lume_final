import { Component, Input, Output, EventEmitter, inject, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Member } from '../../_models/member';
import { MembersService } from '../../_services/members.service';
import { LocationService } from '../../_services/location.service';
import { SpotifyService } from '../../_services/spotify.service';
import { ToastrService } from 'ngx-toastr';
import { BsDropdownModule } from 'ngx-bootstrap/dropdown';

@Component({
  selector: 'app-profile-preview',
  standalone: true,
  imports: [CommonModule, BsDropdownModule],
  templateUrl: './profile-preview.component.html',
  styleUrl: './profile-preview.component.scss'
})
export class ProfilePreviewComponent implements OnChanges {
  @Input() member: Member | null = null;
  @Input() showModal = false;
  @Input() hasLiked = false;
  @Input() isSelfPreview = false; // When true, hides action buttons for self-preview mode
  @Input() currentUserLatitude?: number;
  @Input() currentUserLongitude?: number;
  @Output() closeModal = new EventEmitter<void>();
  @Output() sendMessage = new EventEmitter<Member>();
  @Output() removeLike = new EventEmitter<string>();
  @Output() addLike = new EventEmitter<Member>();
  @Output() blockUser = new EventEmitter<string>();
  @Output() reportUser = new EventEmitter<string>();
  @Output() hideUser = new EventEmitter<string>();

  // Photo gallery navigation
  currentPhotoIndex = 0;

  // Cached Spotify anthem URL to prevent iframe reload during playback
  cachedAnthemUrl: SafeResourceUrl | null = null;
  private lastAnthemValue: string | undefined = undefined;

  private router: Router = inject(Router);
  private memberService: MembersService = inject(MembersService);
  private locationService: LocationService = inject(LocationService);
  private spotifyService: SpotifyService = inject(SpotifyService);
  private sanitizer: DomSanitizer = inject(DomSanitizer);
  private toastr: ToastrService = inject(ToastrService);

  ngOnChanges(changes: SimpleChanges): void {
    // Only recalculate anthem URL when member changes
    if (changes['member'] || changes['showModal']) {
      this.updateAnthemUrl();
    }
  }

  private updateAnthemUrl(): void {
    const currentAnthem = this.member?.spotifyAnthem;

    // Only update if anthem actually changed
    if (currentAnthem !== this.lastAnthemValue) {
      this.lastAnthemValue = currentAnthem;

      if (!currentAnthem) {
        this.cachedAnthemUrl = null;
        return;
      }

      const trackId = this.spotifyService.extractTrackId(currentAnthem);
      if (!trackId) {
        this.cachedAnthemUrl = null;
        return;
      }

      this.cachedAnthemUrl = this.sanitizer.bypassSecurityTrustResourceUrl(
        this.spotifyService.getTrackEmbedUrl(trackId)
      );
    }
  }

  close() {
    this.currentPhotoIndex = 0;
    this.closeModal.emit();
  }

  onSendMessage() {
    if (this.member) {
      this.sendMessage.emit(this.member);
    }
  }

  onRemoveLike() {
    if (this.member?.userName) {
      this.removeLike.emit(this.member.userName);
    }
  }

  onAddLike() {
    if (this.member) {
      this.addLike.emit(this.member);
    }
  }

  onBlockUser() {
    if (this.member?.userName) {
      this.blockUser.emit(this.member.userName);
    }
  }

  onReportUser() {
    if (this.member?.userName) {
      this.reportUser.emit(this.member.userName);
    }
  }

  onHideUser() {
    if (this.member?.userName) {
      this.hideUser.emit(this.member.userName);
    }
  }

  getInterestsArray(): string[] {
    if (!this.member?.interests) return [];
    if (Array.isArray(this.member.interests)) return this.member.interests;
    return this.member.interests.split(',').map((i: string) => i.trim()).filter((i: string) => i);
  }

  // Photo gallery methods
  getPhotos(): any[] {
    if (!this.member?.photos) return [];
    return this.member.photos;
  }

  getCurrentPhotoUrl(): string {
    const photos = this.getPhotos();
    if (photos.length > 0 && this.currentPhotoIndex < photos.length) {
      return photos[this.currentPhotoIndex].url || './assets/user.png';
    }
    return this.member?.photoUrl || './assets/user.png';
  }

  nextPhoto(event?: Event) {
    if (event) event.stopPropagation();
    const photos = this.getPhotos();
    if (photos.length > 1) {
      this.currentPhotoIndex = (this.currentPhotoIndex + 1) % photos.length;
    }
  }

  prevPhoto(event?: Event) {
    if (event) event.stopPropagation();
    const photos = this.getPhotos();
    if (photos.length > 1) {
      this.currentPhotoIndex = (this.currentPhotoIndex - 1 + photos.length) % photos.length;
    }
  }

  goToPhoto(index: number, event?: Event) {
    if (event) event.stopPropagation();
    this.currentPhotoIndex = index;
  }

  getDistanceText(): string | null {
    if (!this.member?.latitude || !this.member?.longitude) return null;
    if (!this.currentUserLatitude || !this.currentUserLongitude) return null;

    const distance = this.locationService.calculateDistance(
      this.currentUserLatitude,
      this.currentUserLongitude,
      this.member.latitude,
      this.member.longitude
    );
    return distance !== null ? this.locationService.formatDistance(distance) : null;
  }

  // Use cached URL instead of creating new one on every render
  getAnthemEmbedUrl(): SafeResourceUrl | null {
    return this.cachedAnthemUrl;
  }
}
