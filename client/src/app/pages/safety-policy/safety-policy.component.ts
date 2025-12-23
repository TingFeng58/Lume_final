import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-safety-policy',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './safety-policy.component.html',
  styleUrls: ['./safety-policy.component.scss']
})
export class SafetyPolicyComponent {
}
