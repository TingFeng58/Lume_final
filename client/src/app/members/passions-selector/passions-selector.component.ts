import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { COMMON_PASSIONS } from '../../_constants/profile-options';

@Component({
  selector: 'app-passions-selector',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './passions-selector.component.html',
  styleUrl: './passions-selector.component.scss'
})
export class PassionsSelectorComponent {
  @Input() selectedPassions: string[] = [];
  @Output() passionsChange = new EventEmitter<string[]>();
  @Output() close = new EventEmitter<void>();

  passions = COMMON_PASSIONS;
  tempSelected: string[] = [];

  ngOnInit() {
    this.tempSelected = [...this.selectedPassions];
  }

  togglePassion(passion: string) {
    const index = this.tempSelected.indexOf(passion);
    if(index > -1) {
      this.tempSelected.splice(index, 1);
    } else {
      if(this.tempSelected.length < 5) {
        this.tempSelected.push(passion);
      }
    }
  }

  isSelected(passion: string): boolean {
    return this.tempSelected.includes(passion);
  }

  canSelectMore(): boolean {
    return this.tempSelected.length < 5;
  }

  meetsMinimum(): boolean {
    return this.tempSelected.length >= 3;
  }

  save() {
    if(this.meetsMinimum()) {
      this.passionsChange.emit([...this.tempSelected]);
      this.close.emit();
    }
  }

  cancel() {
    this.close.emit();
  }
}

