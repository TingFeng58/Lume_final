import { Component, OnInit, AfterViewInit, inject } from '@angular/core';
import { CommonModule, DatePipe, TitleCasePipe, AsyncPipe } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, NavigationEnd, ActivatedRoute } from '@angular/router';
import { AccountService } from '../_services/account.service';
import { MembersService } from '../_services/members.service';
import { MessageService } from '../_services/message.service';
import { EmailService } from '../_services/email.service';
import { GoogleAuthService, GoogleUser } from '../_services/google-auth.service';
import { PresenceService } from '../_services/presence.service';
import { User } from '../_models/user';
import { Member } from '../_models/member';
import { Message } from '../_models/message';
import { Conversation } from '../_models/conversation';
import { filter, take } from 'rxjs/operators';
import { RouterOutlet } from '@angular/router';
import { BsDropdownModule } from 'ngx-bootstrap/dropdown';
import { TimeagoPipe } from '../_pipes/timeago.pipe';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { HasRoleDirective } from '../_directives/has-role.directive';
import { NotificationPreferences } from '../_models/notification-preferences';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, BsDropdownModule, TimeagoPipe, DatePipe, FormsModule, HasRoleDirective, TitleCasePipe, AsyncPipe],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.scss'
})
export class MainLayoutComponent implements OnInit, AfterViewInit {
  currentUser: User | null = null;
  likesCount = 0;
  selectedGoal: string | null = null;
  selectedInterests: string[] = [];
  currentRoute = '';
  showGoalSection = false;
  activeTab: 'matches' | 'messages' = 'matches';
  private isFiltering = false; // Flag to track filter operations
  private savedScrollPosition = 0; // Saved scroll position during filtering
  recentMatches: Member[] = [];
  recentMessages: Message[] = [];
  conversations: Conversation[] = [];
  filteredConversations: Conversation[] = [];
  conversationSearchQuery = '';
  loadingConversations = false;
  isSettingsPage = false;
  hasBio = false;
  keyboardShortcuts = false;
  previousRoute = '/members'; // Store previous route to navigate back

  // Settings properties
  enableDiscoverySettings = true;
  discoveryPreference: 'balanced' | 'recent' = 'balanced';
  member: Member | null = null;
  emailVerified = false;
  googleConnected = false;
  googleEmail: string | null = null;
  userEmail: string | null = null;
  hasPassword = false;
  private googleButtonInitialized = false;

  // Set Password Modal
  showSetPasswordModal = false;
  setPasswordNewPassword = '';
  setPasswordConfirm = '';

  // Set Email Modal
  showSetEmailModal = false;
  setEmailValue = '';

  // Notification preferences
  emailNotifications = {
    newMatches: true,
    messages: true
  };
  pushNotifications = {
    newMatches: true,
    messages: true
  };
  themePreference: 'system' | 'light' | 'dark' = 'system';
  showDeleteAccountModal = false;
  deleteAccountConfirmed = false;

  private accountService: AccountService = inject(AccountService);
  private membersService: MembersService = inject(MembersService);
  private messageService: MessageService = inject(MessageService);
  private emailService: EmailService = inject(EmailService);
  private googleAuthService: GoogleAuthService = inject(GoogleAuthService);
  public presenceService: PresenceService = inject(PresenceService);
  private router: Router = inject(Router);
  private route: ActivatedRoute = inject(ActivatedRoute);
  private toastr: ToastrService = inject(ToastrService);

  constructor() {
    this.accountService.currentUser$.subscribe(user => {
      this.currentUser = user;
      // Load content when user logs in
      if (user) {
        this.loadLikesCount();
        this.loadRecentContent();
        this.loadConversations();
      } else {
        // Clear content when user logs out
        this.likesCount = 0;
        this.recentMatches = [];
        this.recentMessages = [];
        this.conversations = [];
        this.filteredConversations = [];
      }
    });

    // Track current route for active navigation highlighting
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      const previousRoute = this.currentRoute;
      this.currentRoute = event.url;
      this.isSettingsPage = this.currentRoute.includes('/member/edit');

      // Hide goal section when navigating away from members page
      if (!this.isActiveRoute('/members')) {
        this.showGoalSection = false;
      }

      // Store previous route when navigating away from settings
      if (previousRoute.includes('/member/edit') && !this.isSettingsPage) {
        this.previousRoute = previousRoute;
      }

      // Store route when navigating to settings
      if (this.isSettingsPage && !previousRoute.includes('/member/edit')) {
        this.previousRoute = previousRoute;
        // Load settings data when navigating to settings page
        if (this.currentUser) {
          this.loadSettingsData();
          this.loadNotificationPreferences();
        }
      }

      this.setActiveTabFromRoute(event.url);
      if (this.currentUser && !this.isSettingsPage) {
        this.loadRecentContent();
        this.loadConversations();
      }
    });
  }

  ngOnInit(): void {
    this.currentRoute = this.router.url;
    this.isSettingsPage = this.currentRoute.includes('/member/edit');
    this.setActiveTabFromRoute(this.router.url);
    // Only load content if user is authenticated and not on settings page
    if (this.currentUser && !this.isSettingsPage) {
      this.loadLikesCount();
      this.loadRecentContent();
      this.loadConversations();
    }

    // Load settings data when on settings page
    if (this.isSettingsPage && this.currentUser) {
      this.loadSettingsData();
      this.loadNotificationPreferences();
    }

    // Load theme preference from localStorage or apply default
    this.loadThemePreference();

    // Read goal from query params on init and when they change
    this.route.queryParams.subscribe(params => {
      if (params['goal']) {
        this.selectedGoal = params['goal'];
        // Keep the filter section visible when a goal filter is active
        if (this.isActiveRoute('/members')) {
          this.showGoalSection = true;
        }
      } else {
        this.selectedGoal = null;
      }

      if (params['interests']) {
        this.selectedInterests = params['interests'].split(',').filter((i: string) => i.trim() !== '');
        // Keep the filter section visible when interest filters are active
        if (this.isActiveRoute('/members')) {
          this.showGoalSection = true;
        }
      }

      // Clear interests when goal is selected (mutually exclusive)
      if (this.selectedGoal) {
        this.selectedInterests = [];
      }
    });

    // Prevent scroll reset during filtering operations
    const sidebarElement = document.querySelector('.sidebar-column');
    if (sidebarElement) {
      let lastScrollTop = sidebarElement.scrollTop;
      sidebarElement.addEventListener('scroll', () => {
        // If we're filtering and scroll position changed unexpectedly, restore it
        if (this.isFiltering && this.savedScrollPosition > 0) {
          const currentScroll = sidebarElement.scrollTop;
          // If scroll jumped to top or very different position, restore
          if (Math.abs(currentScroll - this.savedScrollPosition) > 100) {
            setTimeout(() => {
              sidebarElement.scrollTop = this.savedScrollPosition;
            }, 0);
          }
        }
        lastScrollTop = sidebarElement.scrollTop;
      });
    }
  }

  ngAfterViewInit() {
    // Google Sign-In button initialization is handled in loadSettingsData and loadConnectedAccounts
    // This ensures it's initialized after data is loaded and DOM is ready
  }

  initializeGoogleSignIn() {
    // Wait for Google script to load, then initialize
    this.googleAuthService.isGoogleLoaded().pipe(take(1)).subscribe(loaded => {
      if (loaded && typeof window !== 'undefined' && (window as any).google) {
        // Get Google Client ID from backend
        this.googleAuthService.getGoogleClientId().subscribe({
          next: (response: any) => {
            const clientId = response.clientId;
            if (clientId) {
              this.googleAuthService.initializeGoogleSignIn(clientId, (response: any) => {
                this.handleGoogleSignIn(response);
              });
            }
          },
          error: () => {
            console.warn('Failed to get Google Client ID from backend');
          }
        });
      }
    });
  }

  initializeGoogleSignInButton() {
    // Don't initialize if already connected or already initialized
    if (this.googleConnected || this.googleButtonInitialized) {
      return;
    }

    // Check if we're on settings page
    if (!this.isSettingsPage) {
      return;
    }

    // Wait for Google script to load
    this.googleAuthService.isGoogleLoaded().pipe(take(1)).subscribe(loaded => {
      if (!loaded) {
        // If not loaded yet, wait a bit and try again (max 3 attempts)
        const attempts = (this as any)._googleInitAttempts || 0;
        if (attempts < 3) {
          (this as any)._googleInitAttempts = attempts + 1;
          setTimeout(() => {
            this.initializeGoogleSignInButton();
          }, 500);
        }
        return;
      }

      if (typeof window === 'undefined' || !(window as any).google) {
        return;
      }

      // Wait for DOM to be ready
      setTimeout(() => {
        const buttonElement = document.getElementById('google-signin-button');
        if (!buttonElement) {
          // Button element not found, try again after a short delay (max 3 attempts)
          const attempts = (this as any)._googleInitAttempts || 0;
          if (attempts < 3) {
            (this as any)._googleInitAttempts = attempts + 1;
            setTimeout(() => {
              this.initializeGoogleSignInButton();
            }, 300);
          }
          return;
        }

        // Clear any existing content
        buttonElement.innerHTML = '';

        // Get client ID from backend
        this.googleAuthService.getGoogleClientId().subscribe({
          next: (response: any) => {
            const clientId = response.clientId;
            if (clientId) {
              // Initialize Google Sign-In with callback
              this.googleAuthService.initializeGoogleSignIn(clientId, (response: any) => {
                this.handleGoogleSignIn(response);
              });

              // Render the button
              try {
                this.googleAuthService.renderButton('google-signin-button', {
                  type: 'standard',
                  theme: 'outline',
                  size: 'large',
                  text: 'signin_with',
                  width: 200
                });
                this.googleButtonInitialized = true;
              } catch (error) {
                console.error('Error rendering Google button:', error);
                buttonElement.innerHTML = '<button class="btn btn-sm btn-primary" style="padding: 0.5rem 1rem;">Link Google Account</button>';
              }
            } else {
              // Show manual link button if client ID not configured
              buttonElement.innerHTML = '<button class="btn btn-sm btn-primary" style="padding: 0.5rem 1rem;" onclick="alert(\'Google Client ID not configured. Please configure it in appsettings.Development.json\')">Link Google Account</button>';
            }
          },
          error: (error) => {
            console.error('Failed to get Google Client ID:', error);
            if (buttonElement) {
              buttonElement.innerHTML = '<button class="btn btn-sm btn-primary" style="padding: 0.5rem 1rem;">Link Google Account</button>';
            }
          }
        });
      }, 100);
    });
  }

  handleGoogleSignIn(response: any) {
    if (!response.credential) {
      this.toastr.error('Google sign-in failed');
      return;
    }

    // Decode the JWT token to get user info
    try {
      const payload = JSON.parse(atob(response.credential.split('.')[1]));
      const googleUser: GoogleUser = {
        googleId: payload.sub,
        email: payload.email,
        name: payload.name,
        imageUrl: payload.picture
      };

      if (this.currentUser) {
        // Link Google account to existing account
        this.googleAuthService.linkGoogleAccount(googleUser).subscribe({
          next: () => {
            this.dismissGoogleLinkModal();
            this.toastr.success('Google account linked successfully');
            this.loadConnectedAccounts();
          },
          error: (error) => {
            this.dismissGoogleLinkModal();
            this.toastr.error(error.error?.message || 'Failed to link Google account');
          }
        });
      } else {
        // Login with Google (shouldn't happen in settings page, but handle it)
        this.googleAuthService.googleLogin(googleUser).subscribe({
          next: (userDto: any) => {
            this.dismissGoogleLinkModal();
            this.accountService.setCurrentUser(userDto);
            this.toastr.success('Logged in with Google');
            this.router.navigateByUrl('/members');
          },
          error: (error) => {
            this.dismissGoogleLinkModal();
            this.toastr.error(error.error?.message || 'Failed to login with Google');
          }
        });
      }
    } catch (error) {
      this.dismissGoogleLinkModal();
      this.toastr.error('Failed to process Google sign-in');
      console.error('Google sign-in error:', error);
    }
  }

  private dismissGoogleLinkModal() {
    const modal = document.getElementById('temp-google-signin');
    if (modal) {
      modal.remove();
    }
    const overlay = document.getElementById('temp-google-overlay');
    if (overlay) {
      overlay.remove();
    }
  }

  loadSettingsData() {
    if (!this.currentUser) return;

    // Load member profile to get settings
    this.membersService.getMember(this.currentUser.username).pipe(take(1)).subscribe({
      next: (member: Member) => {
        this.member = member;
        this.enableDiscoverySettings = member.enableDiscovery ?? true;
        this.discoveryPreference = (member.discoveryPreference as 'balanced' | 'recent') || 'balanced';
        this.loadConnectedAccounts();
        // Initialize Google button after connected accounts are loaded
        setTimeout(() => {
          this.initializeGoogleSignInButton();
        }, 500);
      },
      error: () => {
        console.error('Failed to load member data');
      }
    });
  }

  loadNotificationPreferences() {
    this.membersService.getNotificationPreferences().pipe(take(1)).subscribe({
      next: (preferences: NotificationPreferences) => {
        this.emailNotifications = preferences.emailNotifications || this.emailNotifications;
        this.pushNotifications = preferences.pushNotifications || this.pushNotifications;
        this.themePreference = preferences.themePreference || 'system';
        this.applyTheme(this.themePreference);
      },
      error: () => {
        // Use defaults if loading fails
        console.error('Failed to load notification preferences');
      }
    });
  }

  updateNotificationPreferences() {
    const preferences: NotificationPreferences = {
      emailNotifications: this.emailNotifications,
      pushNotifications: this.pushNotifications,
      themePreference: this.themePreference
    };

    this.membersService.updateNotificationPreferences(preferences).subscribe({
      next: () => {
        this.toastr.success('Notification preferences updated');
      },
      error: (error) => {
        console.error('Error updating notification preferences:', error);
        const errorMessage = error?.error?.message || 'Failed to update notification preferences';
        this.toastr.error(errorMessage);
      }
    });
  }

  updateEmailNotification(type: 'newMatches' | 'messages') {
    this.emailNotifications[type] = !this.emailNotifications[type];
    this.updateNotificationPreferences();
  }

  updatePushNotification(type: 'newMatches' | 'messages') {
    this.pushNotifications[type] = !this.pushNotifications[type];
    this.updateNotificationPreferences();
  }

  updateThemePreference(theme: 'system' | 'light' | 'dark') {
    this.themePreference = theme;
    this.applyTheme(theme);
    this.updateNotificationPreferences();
  }

  loadThemePreference() {
    // Try to load from localStorage first
    const savedTheme = localStorage.getItem('themePreference') as 'system' | 'light' | 'dark' | null;
    if (savedTheme) {
      this.themePreference = savedTheme;
      this.applyTheme(savedTheme);
    } else {
      // Apply system default
      this.applyTheme('system');
    }
  }

  applyTheme(theme: 'system' | 'light' | 'dark') {
    const htmlElement = document.documentElement;

    // Remove existing theme classes
    htmlElement.classList.remove('light-theme', 'dark-theme');

    if (theme === 'system') {
      // Use system preference
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      if (prefersDark) {
        htmlElement.classList.add('dark-theme');
      } else {
        htmlElement.classList.add('light-theme');
      }
    } else if (theme === 'dark') {
      htmlElement.classList.add('dark-theme');
    } else {
      htmlElement.classList.add('light-theme');
    }

    // Save to localStorage
    localStorage.setItem('themePreference', theme);
  }

  loadConnectedAccounts() {
    // Reset initialization flag when loading accounts
    this.googleButtonInitialized = false;

    // Load connected accounts info from API
    this.googleAuthService.getConnectedAccounts().subscribe({
      next: (accounts: any) => {
        this.userEmail = accounts.email || null;
        this.emailVerified = accounts.emailConfirmed || false;
        this.googleConnected = accounts.hasGoogle || false;
        this.googleEmail = accounts.googleEmail || null;
        this.hasPassword = accounts.hasPassword || false;

        // Initialize Google button after accounts are loaded if not connected
        if (!this.googleConnected && this.isSettingsPage) {
          // Reset attempts counter
          (this as any)._googleInitAttempts = 0;
          setTimeout(() => {
            this.initializeGoogleSignInButton();
          }, 300);
        }
      },
      error: () => {
        // Fallback to member data if API call fails
        if (this.member) {
          this.userEmail = this.member.email || null;
          this.emailVerified = this.member.emailConfirmed || false;
          this.googleConnected = !!this.member.googleId;
          this.googleEmail = this.member.googleEmail || null;
        }

        // Still try to initialize button if not connected
        if (!this.googleConnected && this.isSettingsPage) {
          // Reset attempts counter
          (this as any)._googleInitAttempts = 0;
          setTimeout(() => {
            this.initializeGoogleSignInButton();
          }, 300);
        }
      }
    });
  }

  sendVerificationEmail() {
    this.emailService.sendVerificationEmail().subscribe({
      next: () => {
        this.toastr.success('Verification email sent! Please check your inbox.');
      },
      error: (error) => {
        this.toastr.error(error.error?.message || 'Failed to send verification email');
      }
    });
  }

  updateDiscoveryPreference() {
    if (!this.member) return;

    const updateData = {
      ...this.member,
      discoveryPreference: this.discoveryPreference
    };

    this.membersService.updateMember(updateData).subscribe({
      next: () => {
        this.toastr.success('Discovery preference updated');
        if (this.member) {
          this.member.discoveryPreference = this.discoveryPreference;
        }
      },
      error: (error) => {
        this.toastr.error('Failed to update discovery preference');
        // Revert UI change
        this.discoveryPreference = this.member?.discoveryPreference as 'balanced' | 'recent' || 'balanced';
      }
    });
  }

  updateEnableDiscovery() {
    if (!this.member) return;

    const updateData = {
      ...this.member,
      enableDiscovery: this.enableDiscoverySettings
    };

    this.membersService.updateMember(updateData).subscribe({
      next: () => {
        this.toastr.success('Discovery settings updated');
        if (this.member) {
          this.member.enableDiscovery = this.enableDiscoverySettings;
        }
      },
      error: (error) => {
        this.toastr.error('Failed to update discovery settings');
        // Revert UI change
        this.enableDiscoverySettings = this.member?.enableDiscovery ?? true;
      }
    });
  }

  linkGoogleAccount() {
    if (typeof window === 'undefined' || !(window as any).google) {
      this.toastr.warning('Google Sign-In is loading. Please wait a moment and try again.');
      return;
    }

    // Get the client ID and show the modal immediately
    this.googleAuthService.getGoogleClientId().subscribe({
      next: (response: any) => {
        const clientId = response.clientId;
        if (!clientId) {
          this.toastr.error('Google Sign-In is not configured');
          return;
        }

        // Initialize Google Sign-In with our callback
        try {
          (window as any).google.accounts.id.initialize({
            client_id: clientId,
            callback: (response: any) => this.handleGoogleSignIn(response),
            auto_select: false,
            cancel_on_tap_outside: false
          });

          // Show the modal immediately instead of waiting for One Tap
          this.showGoogleButtonFallback();
        } catch (error) {
          console.error('Google Sign-In error:', error);
          this.toastr.error('Failed to initialize Google Sign-In');
        }
      },
      error: (error) => {
        console.error('Failed to get Google Client ID:', error);
        this.toastr.error('Failed to connect to Google');
      }
    });
  }

  private showGoogleButtonFallback() {
    // Create a temporary container for Google button
    const existingContainer = document.getElementById('temp-google-signin');
    if (existingContainer) {
      existingContainer.remove();
    }

    const container = document.createElement('div');
    container.id = 'temp-google-signin';
    container.style.cssText = 'position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: 10000; background: white; padding: 2rem; border-radius: 12px; box-shadow: 0 10px 40px rgba(0,0,0,0.3); text-align: center; min-width: 320px;';
    container.innerHTML = `
      <h4 style="margin-bottom: 1rem; color: #333; font-size: 1.25rem;">Link Google Account</h4>
      <p style="color: #666; margin-bottom: 1.5rem; font-size: 0.9rem;">Click the button below to link your Google account</p>
      <div id="google-link-popup-btn" style="display: flex; justify-content: center; margin-bottom: 1rem;"></div>
      <button onclick="this.parentElement.remove()" style="padding: 0.5rem 1.5rem; border: 1px solid #ddd; border-radius: 20px; background: white; cursor: pointer; color: #666; font-size: 0.9rem; transition: all 0.2s;">Cancel</button>
    `;
    document.body.appendChild(container);

    // Add overlay backdrop
    const overlay = document.createElement('div');
    overlay.id = 'temp-google-overlay';
    overlay.style.cssText = 'position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); z-index: 9999;';
    overlay.onclick = () => {
      container.remove();
      overlay.remove();
    };
    document.body.insertBefore(overlay, container);

    // Render Google button in the popup
    setTimeout(() => {
      try {
        (window as any).google.accounts.id.renderButton(
          document.getElementById('google-link-popup-btn'),
          { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', width: 280 }
        );
      } catch (e) {
        console.error('Error rendering Google button:', e);
        container.remove();
        overlay.remove();
        this.toastr.error('Unable to show Google Sign-In');
      }
    }, 100);
  }

  unlinkGoogleAccount() {
    if (!this.hasPassword) {
      // User needs to set a password first
      this.openSetPasswordModal();
      return;
    }

    if (!confirm('Are you sure you want to unlink your Google account? You will still be able to login with your email and password.')) {
      return;
    }

    this.googleAuthService.unlinkGoogleAccount().subscribe({
      next: () => {
        this.toastr.success('Google account unlinked successfully');
        this.googleConnected = false;
        this.googleEmail = null;
        this.googleButtonInitialized = false;
        this.loadConnectedAccounts();
      },
      error: (error) => {
        const errorMessage = error.error?.message || 'Failed to unlink Google account';
        if (error.error?.code === 'NO_PASSWORD') {
          this.openSetPasswordModal();
        } else {
          this.toastr.error(errorMessage);
        }
      }
    });
  }

  openSetPasswordModal() {
    this.setPasswordNewPassword = '';
    this.setPasswordConfirm = '';
    this.showSetPasswordModal = true;
  }

  closeSetPasswordModal() {
    this.showSetPasswordModal = false;
    this.setPasswordNewPassword = '';
    this.setPasswordConfirm = '';
  }

  submitSetPassword() {
    if (!this.setPasswordNewPassword || !this.setPasswordConfirm) {
      this.toastr.error('Please fill in all fields');
      return;
    }

    if (this.setPasswordNewPassword !== this.setPasswordConfirm) {
      this.toastr.error('Passwords do not match');
      return;
    }

    if (this.setPasswordNewPassword.length < 8) {
      this.toastr.error('Password must be at least 8 characters');
      return;
    }

    this.googleAuthService.setPassword(this.setPasswordNewPassword, this.setPasswordConfirm).subscribe({
      next: () => {
        this.toastr.success('Password set successfully! You can now unlink Google if desired.');
        this.hasPassword = true;
        this.closeSetPasswordModal();
      },
      error: (error) => {
        const errorMessage = error.error?.message || 'Failed to set password';
        this.toastr.error(errorMessage);
      }
    });
  }

  openSetEmailModal() {
    this.setEmailValue = '';
    this.showSetEmailModal = true;
  }

  closeSetEmailModal() {
    this.showSetEmailModal = false;
    this.setEmailValue = '';
  }

  submitSetEmail() {
    if (!this.setEmailValue) {
      this.toastr.error('Please enter an email address');
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(this.setEmailValue)) {
      this.toastr.error('Please enter a valid email address');
      return;
    }

    // Update email via member update
    if (this.member) {
      const updateData = {
        ...this.member,
        email: this.setEmailValue
      };

      this.membersService.updateMember(updateData).subscribe({
        next: () => {
          this.toastr.success('Email updated! Please check your inbox for a verification email.');
          this.userEmail = this.setEmailValue;
          this.emailVerified = false;
          this.closeSetEmailModal();
          // Auto-send verification email
          this.sendVerificationEmail();
        },
        error: (error) => {
          // Parse error message - handle various error formats
          let errorMessage = 'Failed to update email. Please try again.';

          if (error.error) {
            // Check if error contains duplicate/already taken indication
            const errorText = typeof error.error === 'string'
              ? error.error.toLowerCase()
              : JSON.stringify(error.error).toLowerCase();

            if (errorText.includes('duplicate') ||
              errorText.includes('already') ||
              errorText.includes('taken') ||
              errorText.includes('exists') ||
              errorText.includes('in use')) {
              errorMessage = 'This email address is already registered. Please try a different email.';
            } else if (error.error.message) {
              errorMessage = error.error.message;
            } else if (typeof error.error === 'string' && error.error.length < 200) {
              errorMessage = error.error;
            }
          } else if (error.status === 400) {
            errorMessage = 'This email address is already registered. Please try a different email.';
          } else if (error.status === 409) {
            errorMessage = 'This email address is already in use. Please try a different email.';
          }

          this.toastr.error(errorMessage);
        }
      });
    }
  }

  setActiveTabFromRoute(url?: string) {
    const routeUrl = url || this.currentRoute;

    // Check for chat interface: /members/:username (with or without tab=Messages query param)
    const membersMatch = routeUrl.match(/^\/members\/([^\/\?]+)/);
    if (membersMatch) {
      // Check if it has tab=Messages query parameter
      if (routeUrl.includes('tab=Messages') || routeUrl.includes('tab=Messages&')) {
        this.activeTab = 'messages';
        return;
      }
      // If it's /members/:username, it's a chat interface - switch to messages tab
      this.activeTab = 'messages';
      return;
    }

    // Check for other routes
    if (routeUrl.includes('/lists')) {
      this.activeTab = 'matches';
    } else if (routeUrl.includes('/messages')) {
      this.activeTab = 'messages';
    } else if (routeUrl === '/members' || routeUrl.startsWith('/members?')) {
      // Discover page (/members without username) - keep current tab or default to matches
      // Don't change tab here, let user's current selection persist
      if (!this.activeTab) {
        this.activeTab = 'matches';
      }
    }
  }

  loadLikesCount() {
    if (!this.currentUser) return;

    this.membersService.getLikes('likedBy', 1, 1).subscribe({
      next: response => {
        if (response.pagination) {
          this.likesCount = response.pagination.totalItems;
        }
      },
      error: () => {
        // Silently handle errors (user might not be authenticated)
        this.likesCount = 0;
      }
    });
  }

  filterByGoal(goal: string, event?: Event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }

    // Set filtering flag and save scroll position
    this.isFiltering = true;
    const sidebarElement = document.querySelector('.sidebar-column') as HTMLElement;
    this.savedScrollPosition = sidebarElement ? sidebarElement.scrollTop : 0;

    this.selectedGoal = this.selectedGoal === goal ? null : goal;
    // Navigate to discover page with goal filter
    this.updateMembersQueryParams();

    // Restore scroll position aggressively
    this.restoreScrollPosition();
  }

  filterByInterest(interest: string, event?: Event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    // Disable interest filtering when a goal is selected
    if (this.selectedGoal) {
      return;
    }

    // Set filtering flag and save scroll position
    this.isFiltering = true;
    const sidebarElement = document.querySelector('.sidebar-column') as HTMLElement;
    this.savedScrollPosition = sidebarElement ? sidebarElement.scrollTop : 0;

    const index = this.selectedInterests.indexOf(interest);
    if (index > -1) {
      this.selectedInterests.splice(index, 1);
    } else {
      this.selectedInterests.push(interest);
    }
    this.updateMembersQueryParams();

    // Restore scroll position aggressively
    this.restoreScrollPosition();
  }

  private restoreScrollPosition() {
    const sidebarElement = document.querySelector('.sidebar-column') as HTMLElement;
    if (!sidebarElement || this.savedScrollPosition === 0) {
      this.isFiltering = false;
      return;
    }

    // Multiple restoration attempts to ensure it sticks
    const restore = () => {
      if (sidebarElement && this.isFiltering) {
        sidebarElement.scrollTop = this.savedScrollPosition;
      }
    };

    // Immediate restore
    setTimeout(restore, 0);

    // Restore after navigation
    setTimeout(restore, 50);

    // Restore after all async operations
    setTimeout(() => {
      restore();
      this.isFiltering = false;
    }, 300);

    // Final safety restore
    setTimeout(() => {
      if (sidebarElement) {
        sidebarElement.scrollTop = this.savedScrollPosition;
      }
    }, 500);
  }

  isInterestSelected(interest: string): boolean {
    return this.selectedInterests.includes(interest);
  }

  private updateMembersQueryParams() {
    const queryParams: any = {};
    if (this.selectedGoal) {
      queryParams.goal = this.selectedGoal;
      // Clear interests when goal is selected (mutually exclusive)
      this.selectedInterests = [];
    } else if (this.selectedInterests.length > 0) {
      // Only include interests if no goal is selected
      queryParams.interests = this.selectedInterests.join(',');
    }

    // Check if we're already on the members route
    const isOnMembersRoute = this.router.url.startsWith('/members');

    // If already on members route, use replaceUrl to avoid adding to history
    // This helps prevent scroll reset
    if (isOnMembersRoute) {
      // Use navigateByUrl with replaceUrl to update query params without full navigation
      const url = this.router.createUrlTree(['/members'], { queryParams });
      this.router.navigateByUrl(url, {
        replaceUrl: true
      });
    } else {
      // Navigate with query params
      this.router.navigate(['/members'], {
        queryParams,
        queryParamsHandling: 'merge'
      });
    }
  }

  navigateToMatches() {
    this.router.navigateByUrl('/lists');
  }

  navigateToDiscover() {
    this.router.navigateByUrl('/members');
  }

  handleCompassClick() {
    // Navigate to discover page if not already there
    if (!this.isActiveRoute('/members')) {
      this.navigateToDiscover();
      // Show goal section after navigation
      setTimeout(() => {
        this.showGoalSection = true;
      }, 100);
    } else {
      // Toggle goal section if already on members page
      const wasShowing = this.showGoalSection;
      this.showGoalSection = !this.showGoalSection;

      // If closing the filter section, scroll sidebar to top to show matches/messages
      if (wasShowing && !this.showGoalSection) {
        setTimeout(() => {
          const sidebarElement = document.querySelector('.sidebar-column') as HTMLElement;
          if (sidebarElement) {
            sidebarElement.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }, 100);
      }
    }
  }

  toggleGoalSection() {
    this.showGoalSection = !this.showGoalSection;
  }

  setActiveTab(tab: 'matches' | 'messages') {
    this.activeTab = tab;
    // Navigate to respective page
    if (tab === 'matches') {
      this.router.navigateByUrl('/lists');
    } else if (tab === 'messages') {
      this.router.navigateByUrl('/messages');
    }
    // Load content after navigation
    this.loadRecentContent();
  }

  loadRecentContent() {
    if (!this.currentUser) return;

    if (this.activeTab === 'matches') {
      this.loadRecentMatches();
    } else if (this.activeTab === 'messages') {
      this.loadRecentMessages();
    }
  }

  loadRecentMatches() {
    if (!this.currentUser) return;

    // Load mutual matches for recent matches
    this.membersService.getMutualLikes(1, 5).subscribe({
      next: response => {
        if (response.result) {
          this.recentMatches = response.result.slice(0, 5);
        }
      },
      error: () => {
        // Fallback to regular likes if mutual matches fails
        this.membersService.getLikes('liked', 1, 5).subscribe({
          next: response => {
            if (response.result) {
              this.recentMatches = response.result.slice(0, 5);
            }
          },
          error: () => {
            this.recentMatches = [];
          }
        });
      }
    });
  }

  loadRecentMessages() {
    if (!this.currentUser) return;

    this.messageService.getMessages(1, 5, 'Inbox').subscribe({
      next: response => {
        if (response.result) {
          this.recentMessages = response.result.slice(0, 5);
        }
      },
      error: () => {
        // Silently handle errors
        this.recentMessages = [];
      }
    });
  }

  navigateToMember(username: string) {
    this.router.navigate(['/members', username]);
  }

  navigateToMatchesPage() {
    this.router.navigateByUrl('/lists');
  }

  navigateToMessage(message: Message) {
    if (!message) return;

    const username = message.senderUsername === this.currentUser?.username
      ? message.recipientUsername
      : message.senderUsername;

    if (!username || username.trim() === '') {
      console.error('Cannot determine username for message navigation');
      this.router.navigateByUrl('/messages');
      return;
    }

    this.router.navigate(['/members', username], {
      queryParams: { tab: 'Messages' },
      queryParamsHandling: 'merge'
    }).catch(err => {
      console.error('Navigation error:', err);
      this.router.navigateByUrl('/messages');
    });
  }

  getMessagePhoto(message: Message): string {
    return message.senderUsername === this.currentUser?.username
      ? message.recipientPhotoUrl || ''
      : message.senderPhotoUrl || '';
  }

  getMessageName(message: Message): string {
    return message.senderUsername === this.currentUser?.username
      ? message.recipientUsername
      : message.senderUsername;
  }

  navigateToMessages() {
    this.router.navigateByUrl('/messages');
  }

  navigateToEditProfile() {
    // Store current route before navigating to settings
    if (!this.isSettingsPage) {
      this.previousRoute = this.currentRoute;
    }
    this.router.navigateByUrl('/member/edit');
  }

  navigateAwayFromSettings() {
    // Navigate back to previous route or default to discover page
    if (this.previousRoute && this.previousRoute !== '/member/edit') {
      this.router.navigateByUrl(this.previousRoute);
    } else {
      this.router.navigateByUrl('/members');
    }
  }

  logout() {
    this.accountService.logout();
    // After logout, user will be redirected by auth guard
    window.location.href = '/';
  }

  openDeleteAccountModal() {
    this.showDeleteAccountModal = true;
    this.deleteAccountConfirmed = false;
  }

  closeDeleteAccountModal() {
    this.showDeleteAccountModal = false;
    this.deleteAccountConfirmed = false;
  }

  confirmDeleteAccount() {
    if (!this.deleteAccountConfirmed) {
      this.toastr.warning('Please confirm that you understand this action is irreversible');
      return;
    }

    this.accountService.deleteAccount().subscribe({
      next: () => {
        this.toastr.success('Your account has been deleted successfully');
        this.closeDeleteAccountModal();
        this.accountService.logout();
        window.location.href = '/login';
      },
      error: (error) => {
        const errorMessage = error.error?.message || 'Failed to delete account. Please try again.';
        this.toastr.error(errorMessage);
      }
    });
  }

  isActiveRoute(route: string): boolean {
    if (route === '/members') {
      return this.currentRoute === '/members' || this.currentRoute.startsWith('/members?');
    }
    return this.currentRoute === route || this.currentRoute.startsWith(route + '/');
  }

  isAdmin(): boolean {
    return this.currentUser?.roles?.includes('Admin') || false;
  }

  navigateToAdmin() {
    this.router.navigateByUrl('/admin');
  }

  loadConversations() {
    if (!this.currentUser) return;

    this.loadingConversations = true;
    this.messageService.getConversations().subscribe({
      next: (conversations) => {
        this.conversations = conversations;
        this.filteredConversations = conversations;
        this.loadingConversations = false;
      },
      error: (err) => {
        console.error('Error loading conversations:', err);
        this.conversations = [];
        this.filteredConversations = [];
        this.loadingConversations = false;
      }
    });
  }

  filterConversations() {
    if (!this.conversationSearchQuery.trim()) {
      this.filteredConversations = this.conversations;
      return;
    }

    const query = this.conversationSearchQuery.toLowerCase();
    this.filteredConversations = this.conversations.filter(c =>
      c.otherUsername.toLowerCase().includes(query) ||
      c.lastMessageContent.toLowerCase().includes(query)
    );
  }

  navigateToConversation(username: string) {
    this.router.navigate(['/members', username], { queryParams: { tab: 'Messages' } });
  }
}


