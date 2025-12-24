import { Routes } from '@angular/router';
import { MemberListComponent } from './members/member-list/member-list.component';
import { MemberDetailComponent } from './members/member-detail/member-detail.component';
import { ListsComponent } from './lists/lists.component';
import { MessagesComponent } from './messages/messages.component';
import { authGuard } from './_guards/auth.guard';
import { NotFoundComponent } from './errors/not-found/not-found.component';
import { ServerErrorComponent } from './errors/server-error/server-error.component';
import { MemberEditComponent } from './members/member-edit/member-edit.component';
import { preventUnsavedChangesGuard } from './_guards/prevent-unsaved-changes.guard';
import { memberDetailedResolver } from './_resolvers/member-detailed.resolver';
import { AdminPanelComponent } from './admin/admin-panel/admin-panel.component';
import { AdminLayoutComponent } from './admin/admin-layout/admin-layout.component';
import { UserManagementPageComponent } from './admin/user-management-page/user-management-page.component';
import { PhotoManagementPageComponent } from './admin/photo-management-page/photo-management-page.component';
import { ReportsPageComponent } from './admin/reports-page/reports-page.component';
import { adminGuard } from './_guards/admin.guard';
import { MainLayoutComponent } from './layout/main-layout.component';
import { LoginComponent } from './login/login.component';
import { SuspensionNoticeComponent } from './suspension-notice/suspension-notice.component';
import { ForgotPasswordComponent } from './forgot-password/forgot-password.component';
import { ResetPasswordComponent } from './reset-password/reset-password.component';
import { VerifyEmailComponent } from './verify-email/verify-email.component';
import { VerifyEmailPendingComponent } from './verify-email-pending/verify-email-pending.component';
import { CommunityGuidelinesComponent } from './pages/community-guidelines/community-guidelines.component';
import { SafetyPolicyComponent } from './pages/safety-policy/safety-policy.component';

import { VerificationRequestsComponent } from './admin/verification-requests/verification-requests.component';

export const routes: Routes = [
    { path: 'login', component: LoginComponent },
    { path: 'forgot-password', component: ForgotPasswordComponent },
    // Reset password route - must be before catch-all to handle query params
    { path: 'reset-password', component: ResetPasswordComponent },
    { path: 'verify-email', component: VerifyEmailComponent },
    { path: 'verify-email-pending', component: VerifyEmailPendingComponent },
    { path: 'suspended', component: SuspensionNoticeComponent },
    {
        path: 'admin',
        runGuardsAndResolvers: 'always',
        canActivate: [authGuard, adminGuard],
        component: AdminLayoutComponent,
        children: [
            { path: '', component: AdminPanelComponent, pathMatch: 'full' },
            { path: 'users', component: UserManagementPageComponent, canActivate: [adminGuard] },
            { path: 'photos', component: PhotoManagementPageComponent, canActivate: [adminGuard] },
            { path: 'reports', component: ReportsPageComponent, canActivate: [adminGuard] },
            { path: 'verifications', component: VerificationRequestsComponent, canActivate: [adminGuard] }
        ]
    },
    {
        path: '',
        runGuardsAndResolvers: 'always',
        canActivate: [authGuard],
        component: MainLayoutComponent,
        children: [
            { path: '', redirectTo: 'members', pathMatch: 'full' },
            { path: 'members', component: MemberListComponent },
            { path: 'members/:username', component: MemberDetailComponent, resolve: { member: memberDetailedResolver } },
            { path: 'member/edit', component: MemberEditComponent, canDeactivate: [preventUnsavedChangesGuard] },
            { path: 'lists', component: ListsComponent },
            { path: 'messages', component: MessagesComponent },
            { path: 'community-guidelines', component: CommunityGuidelinesComponent },
            { path: 'safety-policy', component: SafetyPolicyComponent }
        ]
    },
    { path: 'not-found', component: NotFoundComponent },
    { path: 'server-error', component: ServerErrorComponent },
    // Catch-all route - must be last, but exclude reset-password with query params
    { path: '**', redirectTo: 'login', pathMatch: 'full' }
];
