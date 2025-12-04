import { Component, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { NavComponent } from "./nav/nav.component";
import { AccountService } from './_services/account.service';
import { HomeComponent } from "./home/home.component";
import { NgxSpinnerModule } from 'ngx-spinner';
import { filter } from 'rxjs/operators';

@Component({
    selector: 'app-root',
    standalone: true,
    templateUrl: './app.component.html',
    styleUrl: './app.component.scss',
    imports: [CommonModule, RouterOutlet, NavComponent, HomeComponent, NgxSpinnerModule]
})
export class AppComponent implements OnInit{
  title = 'Dating App';
  showNav = true;

  private accountService: AccountService = inject(AccountService);
  private platformId: Object = inject(PLATFORM_ID);
  private router: Router = inject(Router);

  users!: any;

  constructor(){
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      // Hide nav on all authenticated pages (members, lists, messages, member/edit, admin)
      const url = event.url;
      const authenticatedRoutes = ['/members', '/lists', '/messages', '/member/edit', '/admin'];
      this.showNav = !authenticatedRoutes.some(route => url === route || url.startsWith(route + '/') || url.startsWith(route + '?'));
    });
  }

  ngOnInit(): void {
    this.setCurrentUser();
    // Check initial route
    const url = this.router.url;
    const authenticatedRoutes = ['/members', '/lists', '/messages', '/member/edit', '/admin'];
    this.showNav = !authenticatedRoutes.some(route => url === route || url.startsWith(route + '/') || url.startsWith(route + '?'));
  }

  setCurrentUser(){
    if (isPlatformBrowser(this.platformId)){
      const userString = localStorage.getItem("user");
      if(!userString) return;
      const user = JSON.parse(userString);
      this.accountService.setCurrentUser(user);
    }
  }
}
