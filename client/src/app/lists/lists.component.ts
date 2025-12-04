import { Component, inject, OnInit } from '@angular/core';
import { Member } from '../_models/member';
import { MembersService } from '../_services/members.service';
import { FormsModule } from '@angular/forms';
import { MemberCardComponent } from '../members/member-card/member-card.component';
import { ButtonsModule } from 'ngx-bootstrap/buttons';
import { Pagination } from '../_models/pagination';
import { PaginationModule } from 'ngx-bootstrap/pagination';

@Component({
  selector: 'app-lists',
  standalone: true,
  imports: [FormsModule, MemberCardComponent, ButtonsModule, PaginationModule],
  templateUrl: './lists.component.html',
  styleUrl: './lists.component.scss'
})
export class ListsComponent implements OnInit{
  members: Member[] | undefined;
  mutualMembers: Member[] | undefined;
  predicate = 'liked';
  activeTab: 'liked' | 'likedBy' | 'mutual' = 'mutual'; // Default to mutual matches
  pageNumber = 1;
  mutualPageNumber = 1;
  pageSize = 12;
  pagination: Pagination | undefined;
  mutualPagination: Pagination | undefined;

  private memberService: MembersService = inject(MembersService);

  constructor() {}

  ngOnInit(){
    this.loadMutualMatches();
    this.loadLikes();
  }

  loadLikes(){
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

  loadMutualMatches(){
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

  setActiveTab(tab: 'liked' | 'likedBy' | 'mutual'){
    this.activeTab = tab;
    if(tab === 'mutual'){
      this.mutualPageNumber = 1; // Reset to page 1 when switching to mutual tab
      this.loadMutualMatches();
    } else {
      this.predicate = tab;
      this.pageNumber = 1; // Reset to page 1 when switching to other tabs
      this.loadLikes();
    }
  }

  pageChanged(event: any){
    if(this.activeTab === 'mutual'){
      if(this.mutualPageNumber != event.page){
        this.mutualPageNumber = event.page;
        this.loadMutualMatches();
      }
    } else {
      if(this.pageNumber != event.page){
        this.pageNumber = event.page;
        this.loadLikes();
      }
    }
  }
}
