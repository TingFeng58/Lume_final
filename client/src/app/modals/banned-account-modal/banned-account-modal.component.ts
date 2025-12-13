import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BsModalRef, BsModalService, ModalModule } from 'ngx-bootstrap/modal';
import { Router } from '@angular/router';

@Component({
  selector: 'app-banned-account-modal',
  standalone: true,
  imports: [CommonModule, ModalModule],
  templateUrl: './banned-account-modal.component.html',
  styleUrl: './banned-account-modal.component.scss'
})
export class BannedAccountModalComponent {
  message: string = 'Your account has been banned. Please contact support for more information.';
  title: string = 'Account Banned';

  private router = inject(Router);
  public modalRef = inject(BsModalRef);

  // ngx-bootstrap modal passes initialState directly to component properties
  // These will be set by the modal service when showing the modal

  close() {
    this.modalRef.hide();
    // Redirect to login page
    this.router.navigateByUrl('/login');
  }
}

