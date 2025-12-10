# Account Settings Implementation Summary

## ✅ Completed Features

### 1. Email Verification (Gmail SMTP)
- **Backend**: 
  - Created `EmailService` with Gmail SMTP configuration
  - Endpoints: `POST /api/account/send-verification-email` and `POST /api/account/verify-email`
- **Frontend**: 
  - Email verification button and status display in settings
  - Shows verification status with checkmark icon

### 2. Google Authentication
- **Backend**:
  - Installed `Microsoft.AspNetCore.Authentication.Google` package
  - Configured Google OAuth in `IdentityServiceExtensions`
  - Added `GoogleId` and `GoogleEmail` fields to `AppUser`
  - Endpoints:
    - `POST /api/account/google-login` - Login/register with Google
    - `POST /api/account/link-google` - Link Google account to existing account
    - `GET /api/account/connected-accounts` - Get connected accounts info
    - `GET /api/account/google-client-id` - Get Google Client ID for frontend
- **Frontend**:
  - Google Sign-In JavaScript API integration
  - Google Sign-In button in settings
  - Shows connected Google account status

### 3. Discovery Preferences
- **Backend**:
  - Added `DiscoveryPreference` field to `AppUser` (default: "balanced")
  - Updated `UserRepository.GetMembersAsync` to handle sorting:
    - "balanced": Uses default algorithm (OrderBy)
    - "recent": Orders by `LastActive` descending (most recently active first)
- **Frontend**:
  - Radio buttons connected to backend
  - Automatically applies preference when changed

### 4. Enable Discovery Toggle
- **Backend**: Already implemented (filtering by `EnableDiscovery`)
- **Frontend**: Toggle switch connected to backend update

## 📋 Configuration Required

### 1. Gmail SMTP Settings
Update `API/appsettings.Development.json`:
```json
{
  "EmailSettings": {
    "SmtpServer": "smtp.gmail.com",
    "SmtpPort": "587",
    "SmtpUsername": "your-email@gmail.com",
    "SmtpPassword": "your-app-password",
    "FromEmail": "your-email@gmail.com",
    "FromName": "Dating App"
  }
}
```

**Note**: You need to create a Gmail App Password:
1. Go to Google Account settings
2. Security → 2-Step Verification → App passwords
3. Generate an app password for "Mail"
4. Use that password in `SmtpPassword`

### 2. Google OAuth Settings
Update `API/appsettings.Development.json`:
```json
{
  "GoogleOAuth": {
    "ClientId": "your-google-client-id.apps.googleusercontent.com",
    "ClientSecret": "your-google-client-secret"
  }
}
```

**To get Google OAuth credentials**:
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Enable Google+ API
4. Go to "Credentials" → "Create Credentials" → "OAuth 2.0 Client ID"
5. Configure consent screen
6. Create OAuth 2.0 Client ID for "Web application"
7. Add authorized redirect URIs:
   - `https://localhost:4200` (for development)
   - Your production URL (for production)
8. Copy Client ID and Client Secret to `appsettings.Development.json`

### 3. Base URL Configuration
Update `API/appsettings.Development.json`:
```json
{
  "AppSettings": {
    "BaseUrl": "https://localhost:4200"
  }
}
```

## 🗄️ Database Migrations

Two migrations were created:
1. `20251207154957_AddExtendedProfileFields` - Adds extended profile fields
2. `20251207171611_AddGoogleAuthAndDiscoveryPreference` - Adds Google auth and discovery preference fields

**Migration Status**: These migrations should have been applied automatically when you restarted the API server (via `Program.cs` → `MigrateAsync()`).

## 🧪 Testing

### Email Verification
1. Go to `/member/edit` (settings page)
2. Check if email is displayed
3. Click "Verify" button if email is not verified
4. Check email inbox for verification link
5. Click verification link or copy token to verify

### Google Authentication
1. Go to `/member/edit` (settings page)
2. In "Connected Accounts" section, you should see Google Sign-In button
3. Click the button to link Google account
4. After linking, it should show connected Google email with checkmark

### Discovery Preferences
1. Go to `/member/edit` (settings page)
2. In "CONTROL WHO YOU SEE" section:
   - Select "Balanced Recommendations" - uses default algorithm
   - Select "Recently Active" - prioritizes users by LastActive timestamp
3. Changes are saved automatically

### Enable Discovery
1. Go to `/member/edit` (settings page)
2. Toggle "Enable Discovery" switch
3. When OFF: Profile hidden from discovery (users you've already liked may still see you)
4. When ON: Profile visible in discovery

## 📝 Notes

- **Email Verification**: Requires Gmail SMTP configuration. If not configured, the service will skip sending emails but won't crash.
- **Google Authentication**: Requires Google OAuth credentials. If not configured, the Google Sign-In button won't appear.
- **Discovery Preferences**: Default is "balanced". Users can switch to "recent" to see most recently active users first.
- **Enable Discovery**: Default is `true`. When disabled, users are filtered out of discovery queries.

## 🔧 Troubleshooting

### Email not sending
- Check Gmail SMTP credentials in `appsettings.Development.json`
- Verify app password is correct
- Check API logs for SMTP errors

### Google Sign-In not working
- Verify Google Client ID and Secret are configured
- Check browser console for Google Sign-In errors
- Ensure Google Sign-In script is loaded (check Network tab)

### Discovery preference not working
- Verify migration was applied (check database schema)
- Check API logs for errors when updating preference
- Verify `DiscoveryPreference` field exists in `AspNetUsers` table


