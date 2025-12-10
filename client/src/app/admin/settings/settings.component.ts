import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../_services/admin.service';
import { AdminSettings } from '../../_models/adminSettings';
import { ToastrService } from 'ngx-toastr';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss'
})
export class SettingsComponent implements OnInit {
  settings: AdminSettings = {
    photoReviewTimeLimitHours: 24,
    batchProcessingSize: 25,
    aiModerationEnabled: true,
    aiAutoApproveEnabled: true,
    aiConfidenceThreshold: 85,
    emailNotificationsEnabled: true,
    dashboardNotificationsEnabled: true,
    aiAlertsEnabled: true,
    dataRetentionDays: 90,
    backupFrequency: 'Weekly'
  };
  
  loading = false;
  saving = false;

  private adminService = inject(AdminService);
  private toastr = inject(ToastrService);

  ngOnInit(): void {
    this.loadSettings();
  }

  loadSettings() {
    this.loading = true;
    this.adminService.getSettings().subscribe({
      next: (settings) => {
        this.settings = settings;
        this.loading = false;
      },
      error: (error) => {
        this.toastr.error('Failed to load settings');
        console.error('Load settings error:', error);
        this.loading = false;
      }
    });
  }

  saveSettings() {
    this.saving = true;
    this.adminService.updateSettings(this.settings).subscribe({
      next: (settings) => {
        this.settings = settings;
        this.toastr.success('Settings saved successfully');
        this.saving = false;
      },
      error: (error) => {
        this.toastr.error('Failed to save settings');
        console.error('Save settings error:', error);
        this.saving = false;
      }
    });
  }

  onAiModerationChange() {
    if (!this.settings.aiModerationEnabled) {
      this.settings.aiAutoApproveEnabled = false;
      this.toastr.warning('AI moderation disabled. Manual review required for all photos.');
    } else {
      this.toastr.success('AI moderation enabled. Photos will be pre-screened by AI.');
    }
  }

  onAiAutoApproveChange() {
    if (this.settings.aiAutoApproveEnabled) {
      this.toastr.success('Auto-approve enabled for high-confidence AI results.');
    } else {
      this.toastr.info('Auto-approve disabled. All photos require manual review.');
    }
  }
}
