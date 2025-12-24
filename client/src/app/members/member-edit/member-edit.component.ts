import { Component, HostListener, inject, OnInit, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { AccountService } from '../../_services/account.service';
import { MembersService } from '../../_services/members.service';
import { MachineLearningService } from '../../_services/machineLearning.service';
import { LocationService, LocationDetails } from '../../_services/location.service';
import { SpotifyService, SpotifyTrack, SpotifyArtist } from '../../_services/spotify.service';
import { Member } from '../../_models/member';
import { User } from '../../_models/user';
import { take } from 'rxjs';
import { FormsModule, NgForm } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { CommonModule } from '@angular/common';
import { PhotoEditorComponent } from "../photo-editor/photo-editor.component";
import { PassionsSelectorComponent } from '../passions-selector/passions-selector.component';
import { LanguagesSelectorComponent } from '../languages-selector/languages-selector.component';
import { SpotifySearchComponent } from '../spotify-search/spotify-search.component';
import { SwipeCardComponent } from '../../shared/swipe-card/swipe-card.component';
import { ProfilePreviewComponent } from '../../shared/profile-preview/profile-preview.component';
import { TimeagoPipe } from '../../_pipes/timeago.pipe';
import { Router } from '@angular/router';
import { Prompt } from '../../_models/prompt';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import {
  RELATIONSHIP_GOALS,
  LANGUAGES,
  ZODIAC_SIGNS,
  EDUCATION_LEVELS,
  FAMILY_PLANS,
  PERSONALITY_TYPES,
  COMMUNICATION_STYLES,
  LOVE_STYLES,
  PETS_OPTIONS,
  DRINKING_OPTIONS,
  SMOKING_OPTIONS,
  WORKOUT_OPTIONS,
  DIETARY_PREFERENCES,
  SLEEPING_HABITS,
  GENDER_OPTIONS,
  COMMON_PASSIONS,
  PROFILE_PROMPTS
} from '../../_constants/profile-options';

@Component({
  selector: 'app-member-edit',
  standalone: true,
  imports: [FormsModule, CommonModule, PhotoEditorComponent, PassionsSelectorComponent, LanguagesSelectorComponent, SpotifySearchComponent, SwipeCardComponent, ProfilePreviewComponent, TimeagoPipe],
  templateUrl: './member-edit.component.html',
  styleUrl: './member-edit.component.scss'
})
export class MemberEditComponent implements OnInit, AfterViewInit {

  @ViewChild('editForm') editForm: NgForm | undefined;

  @HostListener('window:beforeunload', ['$event']) unloadNotification($event: any) {
    if (this.editForm?.dirty) {
      $event.returnValue = true;
    }
  }

  member: Member | undefined;
  user: User | null = null;
  currentUser: User | null = null;
  activeTab: 'edit' | 'preview' = 'edit';

  // Settings
  hasBio = false;
  keyboardShortcuts = false;
  askMeAbout = '';
  isEnhancing = false;
  originalText = '';

  // Track changes made through modals or code that Angular forms don't detect
  hasChanges = false;

  // Constants for dropdowns
  RELATIONSHIP_GOALS = RELATIONSHIP_GOALS;
  LANGUAGES = LANGUAGES;
  ZODIAC_SIGNS = ZODIAC_SIGNS;
  EDUCATION_LEVELS = EDUCATION_LEVELS;
  FAMILY_PLANS = FAMILY_PLANS;
  PERSONALITY_TYPES = PERSONALITY_TYPES;
  COMMUNICATION_STYLES = COMMUNICATION_STYLES;
  LOVE_STYLES = LOVE_STYLES;
  PETS_OPTIONS = PETS_OPTIONS;
  DRINKING_OPTIONS = DRINKING_OPTIONS;
  SMOKING_OPTIONS = SMOKING_OPTIONS;
  WORKOUT_OPTIONS = WORKOUT_OPTIONS;
  DIETARY_PREFERENCES = DIETARY_PREFERENCES;
  SLEEPING_HABITS = SLEEPING_HABITS;
  GENDER_OPTIONS = GENDER_OPTIONS;
  COMMON_PASSIONS = COMMON_PASSIONS;
  PROFILE_PROMPTS = PROFILE_PROMPTS;

  // Modal states
  showPassionsModal = false;
  showLanguagesModal = false;
  showSpotifyAnthemModal = false;
  showSpotifyArtistsModal = false;
  showProfilePreviewModal = false;

  // Location detection state
  isDetectingLocation = false;
  locationError: string | null = null;

  // Spotify state
  selectedAnthem: SpotifyTrack | null = null;
  selectedArtists: SpotifyArtist[] = [];
  anthemEmbedUrl: SafeResourceUrl | null = null;

  // Blocked users state
  blockedUsers: any[] = [];
  isLoadingBlockedUsers = false;

  // Verification status state
  verificationStatus: any = null;
  isLoadingVerification = false;
  isRequestingVerification = false;
  showRequirementsTips = localStorage.getItem('hideVerificationTips') !== 'true';

  // Preview card navigation state


  private accountService: AccountService = inject(AccountService);
  private membersService: MembersService = inject(MembersService);
  private machineLearningService: MachineLearningService = inject(MachineLearningService);
  private locationService: LocationService = inject(LocationService);
  private spotifyService: SpotifyService = inject(SpotifyService);
  private sanitizer: DomSanitizer = inject(DomSanitizer);
  private toastr: ToastrService = inject(ToastrService);
  private router: Router = inject(Router);

  constructor() {
    this.accountService.currentUser$.pipe(take(1)).subscribe({
      next: user => {
        this.user = user;
        this.currentUser = user;
      }
    })
  }

  ngOnInit(): void {
    this.loadMember();
    this.loadBlockedUsers();
    this.loadVerificationStatus();
  }

  ngAfterViewInit(): void {
    // No manual input initialization needed - only auto-detect
  }

  /**
   * Detect location using GPS with IP fallback
   */
  detectLocation(): void {
    this.isDetectingLocation = true;
    this.locationError = null;

    this.locationService.detectLocationWithFallback().subscribe({
      next: (location: LocationDetails) => {
        this.isDetectingLocation = false;
        if (this.member) {
          this.member.city = location.city;
          this.member.country = location.country;
          this.member.latitude = location.latitude;
          this.member.longitude = location.longitude;

          // Automatically save location to database
          this.saveLocationUpdate();

          this.toastr.success(`Location detected: ${location.city}, ${location.country}`);
        }
      },
      error: (error: string) => {
        this.isDetectingLocation = false;
        this.locationError = error;
        this.toastr.error(error, 'Location Detection Failed');
      }
    });
  }

  /**
   * Save location update to database
   */
  private saveLocationUpdate(): void {
    if (!this.member) return;

    const locationUpdate: any = {
      city: this.member.city,
      country: this.member.country,
      latitude: this.member.latitude,
      longitude: this.member.longitude
    };

    this.membersService.updateMember(locationUpdate).subscribe({
      next: () => {
        console.log('Location saved successfully');
        // Reload member to ensure data is synced
        this.loadMember();
      },
      error: (error) => {
        // Don't show error toast here - the error interceptor handles 400 errors
        console.error('Failed to save location:', error);
      }
    });
  }

  loadMember() {
    if (!this.user) return;
    this.membersService.getMember(this.user.username).subscribe({
      next: member => {
        this.member = member;
        if (!this.member) return;
        // Initialize arrays if undefined
        if (!this.member.passions) this.member.passions = [];
        if (!this.member.languages) this.member.languages = [];
        if (!this.member.prompts) this.member.prompts = [];
        if (!this.member.spotifyArtists) this.member.spotifyArtists = [];
        // Initialize enableDiscovery if undefined
        if (this.member.enableDiscovery === undefined) this.member.enableDiscovery = true;
        // Store original text for revert functionality
        this.originalText = this.member.introduction || '';

        // Load Spotify anthem if exists
        this.loadSpotifyAnthem();

        // Load Spotify artists if exists
        this.loadSpotifyArtists();
      }
    })
  }

  private loadSpotifyAnthem(): void {
    if (!this.member?.spotifyAnthem) {
      this.selectedAnthem = null;
      this.anthemEmbedUrl = null;
      return;
    }

    // Extract track ID from stored URI or ID
    const trackId = this.spotifyService.extractTrackId(this.member.spotifyAnthem);
    if (trackId) {
      // Get track details from Spotify
      this.spotifyService.getTrack(trackId).subscribe({
        next: (track) => {
          if (track) {
            this.selectedAnthem = track;
            this.anthemEmbedUrl = this.sanitizer.bypassSecurityTrustResourceUrl(
              this.spotifyService.getTrackEmbedUrl(trackId)
            );
          }
        },
        error: () => {
          // Just show embed if we can't get details
          this.anthemEmbedUrl = this.sanitizer.bypassSecurityTrustResourceUrl(
            this.spotifyService.getTrackEmbedUrl(trackId)
          );
        }
      });
    }
  }

  private loadSpotifyArtists(): void {
    if (!this.member?.spotifyArtistsData || this.member.spotifyArtistsData.length === 0) {
      this.selectedArtists = [];
      return;
    }

    // Parse stored artists data
    this.selectedArtists = this.member.spotifyArtistsData.map((artist: any) => ({
      id: artist.id,
      name: artist.name,
      imageUrl: artist.imageUrl,
      spotifyUrl: artist.spotifyUrl || '',
      followers: artist.followers || 0,
      genres: artist.genres || [],
      uri: artist.uri || `spotify:artist:${artist.id}`
    }));
  }

  enhanceText() {
    if (!this.member || !this.member.introduction || this.member.introduction.trim() === '') {
      this.toastr.warning('Please enter some text to enhance');
      return;
    }

    this.isEnhancing = true;
    // Store original text if not already stored
    if (!this.originalText) {
      this.originalText = this.member.introduction;
    }

    this.machineLearningService.enhanceProfileText(this.member.introduction).subscribe({
      next: (response) => {
        this.isEnhancing = false;
        if (response.enhanced) {
          this.member!.introduction = response.enhanced;
          this.toastr.success('Text enhanced successfully!', 'AI Enhancement', {
            timeOut: 3000
          });
        } else {
          this.toastr.warning('Could not enhance text. Please try again.');
        }
      },
      error: (error) => {
        this.isEnhancing = false;
        this.toastr.error('Failed to enhance text. Please try again.');
        console.error('Enhancement error:', error);
      }
    });
  }

  revertText() {
    if (this.originalText && this.member) {
      this.member.introduction = this.originalText;
      this.toastr.info('Text reverted to original');
    }
  }



  updateMember() {
    if (!this.member) return;

    // Prepare update data - only send fields that can be updated
    const updateData: any = {
      introduction: this.member.introduction,
      lookingFor: this.member.lookingFor,
      interests: this.member.interests,
      city: this.member.city,
      country: this.member.country,
      relationshipGoal: this.member.relationshipGoal,
      height: this.member.height,
      languages: this.member.languages || [],
      zodiac: this.member.zodiac,
      education: this.member.education,
      familyPlans: this.member.familyPlans,
      personalityType: this.member.personalityType,
      communicationStyle: this.member.communicationStyle,
      loveStyle: this.member.loveStyle,
      pets: this.member.pets,
      drinking: this.member.drinking,
      smoking: this.member.smoking,
      workout: this.member.workout,
      dietaryPreference: this.member.dietaryPreference,
      sleepingHabits: this.member.sleepingHabits,
      jobTitle: this.member.jobTitle,
      company: this.member.company,
      school: this.member.school,
      passions: this.member.passions || [],
      prompts: this.member.prompts || [],
      spotifyAnthem: this.member.spotifyAnthem,
      spotifyArtists: this.member.spotifyArtists || [],
      spotifyArtistsData: this.member.spotifyArtistsData || [],
      hideAge: this.member.hideAge || false,
      hideDistance: this.member.hideDistance || false,
      enableDiscovery: this.member.enableDiscovery !== undefined ? this.member.enableDiscovery : true,
      latitude: this.member.latitude,
      longitude: this.member.longitude
    };

    this.membersService.updateMember(updateData as any).subscribe({
      next: _ => {
        this.toastr.success('Profile updated successfully');
        this.editForm?.form.markAsPristine(); // Mark as pristine instead of resetting to avoid data loss
        this.hasChanges = false;
        this.loadMember(); // Reload to get updated data
        this.loadVerificationStatus(); // Refresh verification status in real-time
      },
      error: err => {
        // Don't show error toast here - the error interceptor already handles it
        console.error('Profile update error:', err);
      }
    });
  }

  addPrompt() {
    if (!this.member) return;
    if (!this.member.prompts) this.member.prompts = [];
    if (this.member.prompts.length < 3) {
      this.member.prompts.push({ question: '', answer: '' });
    }
  }

  removePrompt(index: number) {
    if (this.member?.prompts) {
      this.member.prompts.splice(index, 1);
    }
  }

  openPassionsModal() {
    this.showPassionsModal = true;
  }

  closePassionsModal() {
    this.showPassionsModal = false;
  }

  onPassionsChange(passions: string[]) {
    if (this.member) {
      this.member.passions = passions;
      this.hasChanges = true;
      this.editForm?.form.markAsDirty();
      this.closePassionsModal();
    }
  }

  addPassion(passion: string) {
    if (!this.member) return;
    if (!this.member.passions) this.member.passions = [];
    if (this.member.passions.length < 5 && !this.member.passions.includes(passion)) {
      this.member.passions.push(passion);
    }
  }

  removePassion(passion: string) {
    if (this.member?.passions) {
      const index = this.member.passions.indexOf(passion);
      if (index > -1) {
        this.member.passions.splice(index, 1);
        this.hasChanges = true;
      }
    }
  }

  openLanguagesModal() {
    this.showLanguagesModal = true;
  }

  closeLanguagesModal() {
    this.showLanguagesModal = false;
  }

  addLanguage(language: string) {
    if (!this.member) return;
    if (!this.member.languages) this.member.languages = [];
    if (!this.member.languages.includes(language)) {
      this.member.languages.push(language);
    }
  }

  removeLanguage(language: string) {
    if (this.member?.languages) {
      const index = this.member.languages.indexOf(language);
      if (index > -1) {
        this.member.languages.splice(index, 1);
        this.hasChanges = true;
      }
    }
  }

  onLanguagesChange(languages: string[]) {
    if (this.member) {
      this.member.languages = languages;
      this.hasChanges = true;
      this.editForm?.form.markAsDirty();
      this.closeLanguagesModal();
    }
  }

  openSpotifyAnthemModal() {
    this.showSpotifyAnthemModal = true;
  }

  closeSpotifyAnthemModal() {
    this.showSpotifyAnthemModal = false;
  }

  openSpotifyArtistsModal() {
    this.showSpotifyArtistsModal = true;
  }

  closeSpotifyArtistsModal() {
    this.showSpotifyArtistsModal = false;
  }

  openProfilePreviewModal() {
    this.showProfilePreviewModal = true;
  }

  closeProfilePreviewModal() {
    this.showProfilePreviewModal = false;
  }

  onAnthemSelected(track: SpotifyTrack): void {
    this.selectedAnthem = track;
    if (this.member) {
      this.member.spotifyAnthem = track.id; // Store track ID
      this.anthemEmbedUrl = this.sanitizer.bypassSecurityTrustResourceUrl(
        this.spotifyService.getTrackEmbedUrl(track.id)
      );
      // Mark form as dirty to enable save button
      this.editForm?.form.markAsDirty();
    }
    this.toastr.success(`Anthem set: ${track.name} by ${track.artistName}`);
  }

  removeAnthem(): void {
    this.selectedAnthem = null;
    this.anthemEmbedUrl = null;
    if (this.member) {
      this.member.spotifyAnthem = '';
      this.editForm?.form.markAsDirty();
    }
    this.toastr.info('Anthem removed');
  }

  onArtistsSelected(artists: SpotifyArtist[]): void {
    this.selectedArtists = artists;
    if (this.member) {
      // Store both IDs (for compatibility) and full data
      this.member.spotifyArtists = artists.map(a => a.id);
      this.member.spotifyArtistsData = artists.map(a => ({
        id: a.id,
        name: a.name,
        imageUrl: a.imageUrl,
        spotifyUrl: a.spotifyUrl,
        followers: a.followers,
        genres: a.genres,
        uri: a.uri
      }));
      // Mark form as dirty to enable save button
      this.editForm?.form.markAsDirty();
    }
    this.toastr.success(`${artists.length} artist(s) selected`);
  }

  removeArtist(artist: SpotifyArtist): void {
    const index = this.selectedArtists.findIndex(a => a.id === artist.id);
    if (index > -1) {
      this.selectedArtists.splice(index, 1);
      if (this.member) {
        this.member.spotifyArtists = this.selectedArtists.map(a => a.id);
        this.member.spotifyArtistsData = this.selectedArtists.map(a => ({
          id: a.id,
          name: a.name,
          imageUrl: a.imageUrl,
          spotifyUrl: a.spotifyUrl,
          followers: a.followers,
          genres: a.genres,
          uri: a.uri
        }));
        this.editForm?.form.markAsDirty();
      }
    }
  }

  logout() {
    this.accountService.logout();
    this.router.navigateByUrl('/');
  }

  calculateProfileCompletion(): number {
    if (!this.member) return 0;
    let completed = 0;
    let total = 0;

    // Basic fields (2 items) - lookingFor removed as legacy field replaced by relationshipGoal
    total += 2;
    if (this.member.introduction) completed++;
    if (this.member.city) completed++;

    // New fields (each worth 3%)
    const fields = [
      'height', 'relationshipGoal', 'zodiac', 'education', 'familyPlans',
      'personalityType', 'communicationStyle', 'loveStyle', 'pets', 'drinking',
      'smoking', 'workout', 'dietaryPreference', 'sleepingHabits', 'jobTitle',
      'company', 'school'
    ];

    fields.forEach(field => {
      total += 3;
      if ((this.member as any)[field]) completed += 3;
    });

    // Languages, Passions, Prompts
    total += 3;
    if (this.member.languages && this.member.languages.length > 0) completed += 3;

    total += 15;
    // Requirement is 2+ passions
    if (this.member.passions && this.member.passions.length >= 2) completed += 15;

    total += 3;
    if (this.member.prompts && this.member.prompts.length > 0) completed += 3;

    // Spotify
    total += 3;
    if (this.member.spotifyAnthem) completed += 3;

    total += 3;
    if (this.member.spotifyArtists && this.member.spotifyArtists.length > 0) completed += 3;

    if (total === 0) return 0;
    return Math.round((completed / total) * 100);
  }

  loadBlockedUsers(): void {
    this.isLoadingBlockedUsers = true;
    this.membersService.getBlockedUsers().subscribe({
      next: (users) => {
        this.blockedUsers = users;
        this.isLoadingBlockedUsers = false;
      },
      error: (err) => {
        console.error('Error loading blocked users:', err);
        this.isLoadingBlockedUsers = false;
      }
    });
  }

  unblockUser(username: string): void {
    if (!confirm(`Are you sure you want to unblock ${username}? They will be able to see your profile again.`)) {
      return;
    }

    this.membersService.unblockUser(username).subscribe({
      next: () => {
        this.toastr.success(`${username} has been unblocked`);
        this.loadBlockedUsers(); // Reload the list
      },
      error: (err) => {
        console.error('Error unblocking user:', err);
        this.toastr.error('Failed to unblock user');
      }
    });
  }

  formatBlockDate(dateString: string): string {
    if (!dateString) return '';
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'today';
    if (diffDays === 1) return 'yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) {
      const weeks = Math.floor(diffDays / 7);
      return `${weeks} week${weeks > 1 ? 's' : ''} ago`;
    }
    if (diffDays < 365) {
      const months = Math.floor(diffDays / 30);
      return `${months} month${months > 1 ? 's' : ''} ago`;
    }
    const years = Math.floor(diffDays / 365);
    return `${years} year${years > 1 ? 's' : ''} ago`;
  }

  // Verification methods
  loadVerificationStatus(): void {
    this.isLoadingVerification = true;
    this.membersService.getVerificationStatus().subscribe({
      next: (status) => {
        this.verificationStatus = status;
        this.isLoadingVerification = false;
      },
      error: (err) => {
        console.error('Error loading verification status:', err);
        this.isLoadingVerification = false;
      }
    });
  }

  requestVerification(): void {
    if (this.isRequestingVerification) return;

    this.isRequestingVerification = true;
    this.membersService.requestVerification().subscribe({
      next: (response) => {
        this.isRequestingVerification = false;
        if (response.autoApproved) {
          this.toastr.success(response.message, 'Verified!', { timeOut: 5000 });
          if (this.member) this.member.isVerified = true;
        } else {
          this.toastr.info(response.message, 'Request Submitted');
        }
        this.loadVerificationStatus();
      },
      error: (err) => {
        this.isRequestingVerification = false;
        const message = err.error?.message || 'Failed to request verification';
        this.toastr.error(message);
        console.error('Verification request error:', err);
      }
    });
  }

  isCheckingStatus = false;

  checkStatus(): void {
    if (this.isCheckingStatus) return;

    this.isCheckingStatus = true;
    this.membersService.checkVerificationStatus().subscribe({
      next: (response) => {
        this.isCheckingStatus = false;
        if (response.approved) {
          this.toastr.success(response.message, 'Verified!', { timeOut: 5000 });
          if (this.member) this.member.isVerified = true;
          this.loadVerificationStatus();
        } else {
          this.toastr.info(response.message, 'Status Checked');
        }
      },
      error: (err) => {
        this.isCheckingStatus = false;
        this.toastr.error(err.error?.message || 'Failed to check status');
      }
    });
  }

  formatDate(date: Date | string): string {
    if (!date) return 'N/A';
    const dateStr = date.toString();
    const normalizedDate = (typeof date === 'string' && !dateStr.endsWith('Z') && !dateStr.match(/[+-]\d{2}:\d{2}$/))
      ? dateStr + 'Z'
      : dateStr;

    return new Date(normalizedDate).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  getInterestsArray(): string[] {
    if (!this.member?.interests) return [];
    if (typeof this.member.interests === 'string') {
      return this.member.interests.split(',').map(i => i.trim()).filter(i => i.length > 0);
    }
    return [];
  }

  toggleRequirementsTips(): void {
    this.showRequirementsTips = !this.showRequirementsTips;
    localStorage.setItem('hideVerificationTips', this.showRequirementsTips ? 'false' : 'true');
  }


}
