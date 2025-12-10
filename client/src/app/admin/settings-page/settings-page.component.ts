import { Component } from '@angular/core';
import { SettingsComponent } from '../settings/settings.component';

@Component({
  selector: 'app-settings-page',
  standalone: true,
  imports: [SettingsComponent],
  template: '<app-settings></app-settings>'
})
export class SettingsPageComponent {}

