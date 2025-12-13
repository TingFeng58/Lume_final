import { Component, Input, Output, EventEmitter, inject } from '@angular/core';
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
export class ProfilePreviewComponent {
  @Input() member: Member | null = null;
  @Input() showModal = false;
  @Input() hasLiked = false;
  @Input() currentUserLatitude?: number;
  @Input() currentUserLongitude?: number;
  @Output() closeModal = new EventEmitter<void>();
  @Output() sendMessage = new EventEmitter<Member>();
  @Output() removeLike = new EventEmitter<string>();
  @Output() blockUser = new EventEmitter<string>();
  @Output() reportUser = new EventEmitter<string>();
  @Output() hideUser = new EventEmitter<string>();

  private router: Router = inject(Router);
  private memberService: MembersService = inject(MembersService);
  private locationService: LocationService = inject(LocationService);
  private spotifyService: SpotifyService = inject(SpotifyService);
  private sanitizer: DomSanitizer = inject(DomSanitizer);
  private toastr: ToastrService = inject(ToastrService);

  close() {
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
    if (typeof this.member.interests === 'string') {
      return this.member.interests.split(',').map(i => i.trim()).filter(i => i.length > 0);
    }
    return [];
  }

  getDistanceText(): string | null {
    if (!this.member || !this.currentUserLatitude || !this.currentUserLongitude || 
        !this.member.latitude || !this.member.longitude || this.member.hideDistance) {
      return null;
    }
    const distance = this.locationService.getDistanceBetweenUsers(
      this.currentUserLatitude,
      this.currentUserLongitude,
      this.member.latitude,
      this.member.longitude
    );
    return distance !== null ? this.locationService.formatDistance(distance) : null;
  }

  getAnthemEmbedUrl(): SafeResourceUrl | null {
    if (!this.member?.spotifyAnthem) return null;
    const trackId = this.spotifyService.extractTrackId(this.member.spotifyAnthem);
    if (!trackId) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      this.spotifyService.getTrackEmbedUrl(trackId)
    );
  }
}

