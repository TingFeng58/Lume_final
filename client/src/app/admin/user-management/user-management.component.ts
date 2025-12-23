import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../_services/admin.service';
import { BsModalRef, BsModalService, ModalModule } from 'ngx-bootstrap/modal';
import { RolesModalComponent } from '../../modals/roles-modal/roles-modal.component';
import { ToastrService } from 'ngx-toastr';

interface UserWithDetails {
  id: number;
  username: string;
  email: string;
  knownAs: string;
  isVerified: boolean;
  status: string;
  roles: string[];
  created: Date;
  photoUrl?: string;
}

@Component({
  selector: 'app-user-management',
  standalone: true,
  imports: [CommonModule, FormsModule, ModalModule],
  templateUrl: './user-management.component.html',
  styleUrl: './user-management.component.scss'
})
export class UserManagementComponent implements OnInit {
  users: UserWithDetails[] = [];
  filteredUsers: UserWithDetails[] = [];
  loading = true;
  bsModalRef: BsModalRef<RolesModalComponent> = new BsModalRef<RolesModalComponent>();
  availableRoles = ['Admin', 'Member'];
  
  // Filters
  searchTerm: string = '';
  statusFilter: string = '';
  roleFilter: string = '';

  private adminService: AdminService = inject(AdminService);
  private modalService: BsModalService = inject(BsModalService);
  private toastr: ToastrService = inject(ToastrService);

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers() {
    this.loading = true;
    this.adminService.getUsers(this.searchTerm || undefined, this.statusFilter || undefined, this.roleFilter || undefined).subscribe({
      next: users => {
        this.users = users;
        this.filteredUsers = users;
        this.loading = false;
      },
      error: error => {
        console.error('Error loading users:', error);
        this.toastr.error('Failed to load users');
        this.loading = false;
      }
    });
  }

  applyFilters() {
    this.loadUsers();
  }

  openRolesModal(user: UserWithDetails) {
    const config = {
      class: 'modal-dialog-centered',
      initialState: {
        username: user.username,
        availableRoles: this.availableRoles,
        selectedRoles: [...user.roles]
      }
    };
    this.bsModalRef = this.modalService.show(RolesModalComponent, config);
    this.bsModalRef.onHide?.subscribe({
      next: () => {
        const selectedRoles = this.bsModalRef.content?.selectedRoles;
        if (!this.arrayEqual(selectedRoles!, user.roles)) {
          this.adminService.updatedUserRoles(user.username, selectedRoles!).subscribe({
            next: roles => {
              user.roles = roles;
              this.toastr.success('User roles updated');
            },
            error: () => this.toastr.error('Failed to update roles')
          });
        }
      }
    });
  }

  toggleVerification(user: UserWithDetails) {
    this.adminService.toggleUserVerification(user.username).subscribe({
      next: result => {
        user.isVerified = result.isVerified;
        this.toastr.success(`User ${result.isVerified ? 'verified' : 'unverified'}`);
      },
      error: () => this.toastr.error('Failed to update verification status')
    });
  }

  // New inline dropdown methods
  changeRole(user: UserWithDetails, newRole: string) {
    const newRoles = [newRole];
    if (JSON.stringify(newRoles.sort()) === JSON.stringify(user.roles.sort())) return;
    
    this.adminService.updatedUserRoles(user.username, newRoles).subscribe({
      next: roles => {
        user.roles = roles;
        this.toastr.success(`Role changed to ${newRole}`);
      },
      error: () => this.toastr.error('Failed to change role')
    });
  }

  setVerification(user: UserWithDetails, verified: boolean) {
    if (user.isVerified === verified) return;
    
    this.adminService.toggleUserVerification(user.username).subscribe({
      next: result => {
        user.isVerified = result.isVerified;
        this.toastr.success(`User ${result.isVerified ? 'verified' : 'unverified'}`);
      },
      error: () => this.toastr.error('Failed to update verification')
    });
  }

  setStatus(user: UserWithDetails, status: string) {
    if (user.status === status) return;
    
    if (status === 'Active') {
      this.adminService.activateUser(user.username).subscribe({
        next: result => {
          user.status = result.status;
          this.toastr.success('User activated');
        },
        error: () => this.toastr.error('Failed to activate user')
      });
    } else if (status === 'Suspended') {
      this.adminService.suspendUser(user.username).subscribe({
        next: result => {
          user.status = result.status;
          this.toastr.success('User suspended');
        },
        error: () => this.toastr.error('Failed to suspend user')
      });
    } else if (status === 'Banned') {
      if (!confirm(`Are you sure you want to ban ${user.username}?`)) return;
      this.adminService.banUser(user.username).subscribe({
        next: result => {
          user.status = result.status;
          this.toastr.success('User banned');
        },
        error: () => this.toastr.error('Failed to ban user')
      });
    }
  }

  suspendUser(user: UserWithDetails) {
    if (!confirm(`Are you sure you want to suspend ${user.username}?`)) return;

    this.adminService.suspendUser(user.username).subscribe({
      next: result => {
        user.status = result.status;
        this.toastr.success('User suspended');
      },
      error: () => this.toastr.error('Failed to suspend user')
    });
  }

  banUser(user: UserWithDetails) {
    if (!confirm(`Are you sure you want to ban ${user.username}? This action cannot be undone.`)) return;

    this.adminService.banUser(user.username).subscribe({
      next: result => {
        user.status = result.status;
        this.toastr.success('User banned');
      },
      error: () => this.toastr.error('Failed to ban user')
    });
  }

  activateUser(user: UserWithDetails) {
    if (!confirm(`Are you sure you want to activate ${user.username}?`)) return;

    this.adminService.activateUser(user.username).subscribe({
      next: result => {
        user.status = result.status;
        this.toastr.success('User activated');
      },
      error: () => this.toastr.error('Failed to activate user')
    });
  }

  getStatusBadgeClass(status: string): string {
    switch (status.toLowerCase()) {
      case 'active':
        return 'bg-success';
      case 'suspended':
        return 'bg-warning';
      case 'banned':
        return 'bg-danger';
      default:
        return 'bg-secondary';
    }
  }

  private arrayEqual(arr1: any[], arr2: any[]) {
    return JSON.stringify(arr1.sort()) === JSON.stringify(arr2.sort());
  }

  getDisplayRoles(roles: string[]): string[] {
    // Filter out "Moderator" role from display, show only "Admin" and "Member"
    return roles.filter(role => role.toLowerCase() !== 'moderator');
  }
}
