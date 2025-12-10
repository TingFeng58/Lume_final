import { Component } from '@angular/core';
import { ReportsComponent } from '../reports/reports.component';

@Component({
  selector: 'app-reports-page',
  standalone: true,
  imports: [ReportsComponent],
  template: '<app-reports></app-reports>'
})
export class ReportsPageComponent {}

