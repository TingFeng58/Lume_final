import { ResolveFn } from '@angular/router';
import { MembersService } from '../_services/members.service';
import { inject } from '@angular/core';
import { Member } from '../_models/member';
import { catchError, of } from 'rxjs';

export const memberDetailedResolver: ResolveFn<Member | null> = (route, state) => {
  const memberService = inject(MembersService);
  const username = route.paramMap.get('username');

  if (!username) {
    return of(null);
  }

  return memberService.getMember(username).pipe(
    catchError(error => {
      console.error('Error resolving member:', error);
      // Return null instead of navigating - let component handle it
      return of(null);
    })
  );
};
