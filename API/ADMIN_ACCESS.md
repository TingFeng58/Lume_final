# Admin Dashboard Access Guide

## Admin Account Credentials

**Username:** `admin`  
**Password:** `Julaw888`

## How to Access the Admin Dashboard

### Step 1: Login
1. Start your application (both API and Angular client)
2. Navigate to the login page
3. Enter the admin credentials:
   - **Username:** `admin`
   - **Password:** `Julaw888`
4. Click Login

### Step 2: Navigate to Admin Panel
After logging in, you can access the admin dashboard in two ways:

**Option A: Direct URL**
- Navigate to: `http://localhost:4200/admin` (or your Angular dev server URL)

**Option B: Navigation Menu**
- Look for an "Admin" link in your navigation menu (if implemented)
- Click on it to access the admin panel

## Admin Dashboard Features

The admin dashboard includes the following sections:

1. **Dashboard**
   - View recent activity by all users
   - See statistics and overview

2. **User Management**
   - Edit user roles (default: normal user)
   - Change user status from normal to verified
   - Suspend, ban, or activate user accounts

3. **Photo Moderation**
   - Approve or reject photos uploaded by users
   - View pending photos for review

4. **Reports**
   - View reports sent by users
   - Take actions like suspending user accounts
   - Print/export reports

5. **Settings**
   - Configure admin settings
   - Manage application preferences

## Admin Roles

The admin account has both **Admin** and **Moderator** roles, which grants full access to all admin features.

## Troubleshooting

### If you can't access the admin panel:

1. **Check if admin user exists:**
   - The admin user is created automatically when the database is seeded
   - If the database was cleared, restart the API server to re-seed data

2. **Verify you're logged in:**
   - Make sure you're logged in with the admin account
   - Check that your JWT token includes the Admin role

3. **Check browser console:**
   - Open browser DevTools (F12)
   - Look for any errors in the Console tab
   - Check Network tab for failed API requests

4. **Verify API is running:**
   - Ensure the API server is running on `https://localhost:5001`
   - Check that admin endpoints are accessible

### Creating Additional Admin Users

If you need to create additional admin users, you can:
1. Use the User Management section in the admin dashboard
2. Or modify `API/Data/Seed.cs` to add more admin users
3. Or use the API directly to create users with Admin role

## Security Note

⚠️ **Important:** Change the default admin password in production! The password `Julaw888` is only for development purposes.

