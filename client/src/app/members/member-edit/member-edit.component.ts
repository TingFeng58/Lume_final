import { Component, HostListener, inject, OnInit, ViewChild } from '@angular/core';
import { AccountService } from '../../_services/account.service';
import { MembersService } from '../../_services/members.service';
import { MachineLearningService } from '../../_services/machineLearning.service';
import { Member } from '../../_models/member';
import { User } from '../../_models/user';
import { take } from 'rxjs';
import { FormsModule, NgForm } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { CommonModule } from '@angular/common';
import { PhotoEditorComponent } from "../photo-editor/photo-editor.component";
import { PassionsSelectorComponent } from '../passions-selector/passions-selector.component';
import { TimeagoPipe } from '../../_pipes/timeago.pipe';
import { Router } from '@angular/router';
import { Prompt } from '../../_models/prompt';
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
  imports: [FormsModule, CommonModule, PhotoEditorComponent, PassionsSelectorComponent, TimeagoPipe],
  templateUrl: './member-edit.component.html',
  styleUrl: './member-edit.component.scss'
})
export class MemberEditComponent implements OnInit{

  @ViewChild('editForm') editForm: NgForm | undefined;  
  @HostListener('window:beforeunload', ['$event']) unloadNotification($event: any){
    if(this.editForm?.dirty){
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
  smartPhotos = false;
  askMeAbout = '';
  isEnhancing = false;
  originalText = '';
  isAnalyzing = false;
  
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
  
  private accountService: AccountService = inject(AccountService);
  private membersService: MembersService = inject(MembersService);
  private machineLearningService: MachineLearningService = inject(MachineLearningService);
  private toastr: ToastrService = inject(ToastrService);
  private router: Router = inject(Router);
  
  constructor(){
    this.accountService.currentUser$.pipe(take(1)).subscribe({
      next: user => {
        this.user = user;
        this.currentUser = user;
      }
    })
  }

  ngOnInit(): void {
    this.loadMember();
  }

  loadMember(){
    if(!this.user) return;
    this.membersService.getMember(this.user.username).subscribe({
      next: member => {
        this.member = member;
        if(!this.member) return;
        // Initialize arrays if undefined
        if(!this.member.passions) this.member.passions = [];
        if(!this.member.languages) this.member.languages = [];
        if(!this.member.prompts) this.member.prompts = [];
        if(!this.member.spotifyArtists) this.member.spotifyArtists = [];
        // Initialize enableDiscovery if undefined
        if(this.member.enableDiscovery === undefined) this.member.enableDiscovery = true;
        // Store original text for revert functionality
        this.originalText = this.member.introduction || '';
      }
    })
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

  updateSmartPhotos() {
    this.membersService.updateSmartPhotos(this.smartPhotos).subscribe({
      next: () => {
        this.toastr.success('Smart Photos setting updated');
      },
      error: (error) => {
        this.toastr.error('Failed to update Smart Photos setting');
        // Revert toggle on error
        this.smartPhotos = !this.smartPhotos;
        console.error('Smart Photos update error:', error);
      }
    });
  }

  analyzePhotos() {
    if (!this.member || !this.member.photos || this.member.photos.length < 2) {
      this.toastr.warning('You need at least 2 photos to analyze');
      return;
    }

    this.isAnalyzing = true;
    this.membersService.analyzePhotos().subscribe({
      next: (response: any) => {
        this.isAnalyzing = false;
        this.toastr.info(response.message || 'Photo analysis completed. Feature coming soon!');
      },
      error: (error) => {
        this.isAnalyzing = false;
        this.toastr.error('Failed to analyze photos. Please try again.');
        console.error('Photo analysis error:', error);
      }
    });
  }

  updateMember(){
    if(!this.member) return;
    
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
      hideAge: this.member.hideAge || false,
      hideDistance: this.member.hideDistance || false,
      enableDiscovery: this.member.enableDiscovery !== undefined ? this.member.enableDiscovery : true,
      smartPhotosEnabled: this.smartPhotos
    };
    
    this.membersService.updateMember(updateData as any).subscribe({
      next: _ => {
        this.toastr.success('Profile updated successfully');
        this.editForm?.reset(this.member);
        this.loadMember(); // Reload to get updated data
      },
      error: err => {
        this.toastr.error('Failed to update profile: ' + (err.error || 'Unknown error'));
      }
    });
  }

  addPrompt(){
    if(!this.member) return;
    if(!this.member.prompts) this.member.prompts = [];
    if(this.member.prompts.length < 3) {
      this.member.prompts.push({ question: '', answer: '' });
    }
  }

  removePrompt(index: number){
    if(this.member?.prompts) {
      this.member.prompts.splice(index, 1);
    }
  }

  openPassionsModal(){
    this.showPassionsModal = true;
  }

  closePassionsModal(){
    this.showPassionsModal = false;
  }

  addPassion(passion: string){
    if(!this.member) return;
    if(!this.member.passions) this.member.passions = [];
    if(this.member.passions.length < 5 && !this.member.passions.includes(passion)) {
      this.member.passions.push(passion);
    }
  }

  removePassion(passion: string){
    if(this.member?.passions) {
      const index = this.member.passions.indexOf(passion);
      if(index > -1) {
        this.member.passions.splice(index, 1);
      }
    }
  }

  openLanguagesModal(){
    this.showLanguagesModal = true;
  }

  closeLanguagesModal(){
    this.showLanguagesModal = false;
  }

  addLanguage(language: string){
    if(!this.member) return;
    if(!this.member.languages) this.member.languages = [];
    if(!this.member.languages.includes(language)) {
      this.member.languages.push(language);
    }
  }

  removeLanguage(language: string){
    if(this.member?.languages) {
      const index = this.member.languages.indexOf(language);
      if(index > -1) {
        this.member.languages.splice(index, 1);
      }
    }
  }

  openSpotifyAnthemModal(){
    this.showSpotifyAnthemModal = true;
  }

  closeSpotifyAnthemModal(){
    this.showSpotifyAnthemModal = false;
  }

  connectSpotify(){
    // TODO: Implement Spotify OAuth connection
    this.toastr.info('Spotify connection coming soon!');
  }

  logout(){
    this.accountService.logout();
    this.router.navigateByUrl('/');
  }

  calculateProfileCompletion(): number {
    if(!this.member) return 0;
    let completed = 0;
    let total = 0;
    
    // Basic fields
    total += 3;
    if(this.member.introduction) completed++;
    if(this.member.lookingFor) completed++;
    if(this.member.city) completed++;
    
    // New fields (each worth 3%)
    const fields = [
      'height', 'relationshipGoal', 'zodiac', 'education', 'familyPlans',
      'personalityType', 'communicationStyle', 'loveStyle', 'pets', 'drinking',
      'smoking', 'workout', 'dietaryPreference', 'sleepingHabits', 'jobTitle',
      'company', 'school'
    ];
    
    fields.forEach(field => {
      total += 3;
      if((this.member as any)[field]) completed += 3;
    });
    
    // Languages, Passions, Prompts
    total += 3;
    if(this.member.languages && this.member.languages.length > 0) completed += 3;
    
    total += 15;
    if(this.member.passions && this.member.passions.length >= 3) completed += 15;
    
    total += 3;
    if(this.member.prompts && this.member.prompts.length > 0) completed += 3;
    
    return Math.round((completed / total) * 100);
  }
}
