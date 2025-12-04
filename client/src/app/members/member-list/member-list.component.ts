import { Component, OnInit, inject } from '@angular/core';
import { Member } from '../../_models/member';
import { MembersService } from '../../_services/members.service';
import { Pagination } from '../../_models/pagination';
import { UserParams } from '../../_models/userParams';
import { User } from '../../_models/user';
import { AccountService } from '../../_services/account.service';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { CommonModule } from '@angular/common';
import { trigger, state, style, transition, animate } from '@angular/animations';

@Component({
  selector: 'app-member-list',
  standalone: true,
  imports: [CommonModule],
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
export class MemberListComponent implements OnInit{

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

  private membersService: MembersService = inject(MembersService);
  private accountService: AccountService = inject(AccountService);
  private router: Router = inject(Router);
  private toastr: ToastrService = inject(ToastrService);

  constructor(){
    this.userParams = this.membersService.getUserParams();
    this.accountService.currentUser$.subscribe(user => {
      this.currentUser = user;
    });
  }

  ngOnInit(): void {
    this.loadMembers();
  }

  loadMembers(){
    if(this.userParams){
      this.membersService.setUserParams(this.userParams);
      this.membersService.getMembers(this.userParams).subscribe({
        next: response => {
          if(response.result && response.pagination){
            this.members = response.result;
            this.pagination = response.pagination;
            if(this.members.length > 0){
              this.currentMember = this.members[0];
              this.currentIndex = 0;
            }
          }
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
        this.toastr.success('You have liked ' + member.knownAs);
      }
    });
  }

  nextMember(){
    this.currentIndex++;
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
      this.router.navigate(['/members', this.currentMember.userName], { queryParams: { tab: 'Messages' } });
    }
  }

  toggleProfileExpanded(){
    this.profileExpanded = !this.profileExpanded;
  }

  hideProfile(){
    this.nextMember();
  }

  nextPhoto(){
    // Cycle through photos if available
    // This would require photo management logic
  }

  getLocationText(): string {
    if(!this.currentMember) return '';
    const parts: string[] = [];
    if(this.currentMember.city) parts.push(this.currentMember.city);
    if(this.currentMember.country) parts.push(this.currentMember.country);
    return parts.length > 0 ? parts.join(', ') : 'Location not specified';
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
}
