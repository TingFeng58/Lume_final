// Admin Dashboard JavaScript

document.addEventListener('DOMContentLoaded', function() {
    // Initialize admin dashboard
    initAdminDashboard();
    
    // Initialize photo upload functionality
    initPhotoUpload();
    
    // Initialize moderation actions
    initModerationActions();
    
    // Initialize user management
    initUserManagement();
});

// Initialize Admin Dashboard
function initAdminDashboard() {
    // Tab navigation
    const tabLinks = document.querySelectorAll('.admin-sidebar .nav-link');
    const tabPanes = document.querySelectorAll('.tab-pane');
    
    tabLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            
            // Remove active class from all links and panes
            tabLinks.forEach(l => l.classList.remove('active'));
            tabPanes.forEach(p => p.classList.remove('show', 'active'));
            
            // Add active class to clicked link
            this.classList.add('active');
            
            // Show corresponding tab pane
            const targetId = this.getAttribute('href').substring(1);
            const targetPane = document.getElementById(targetId);
            if (targetPane) {
                targetPane.classList.add('show', 'active');
            }
        });
    });
    
    // Update notification badges
    updateNotificationBadges();
    
    // Initialize real-time updates
    initRealTimeUpdates();
}

// Initialize Photo Upload Functionality
function initPhotoUpload() {
    const uploadInputs = document.querySelectorAll('.photo-upload-input');
    
    uploadInputs.forEach(input => {
        input.addEventListener('change', function(e) {
            const files = e.target.files;
            if (files.length > 0) {
                handlePhotoUpload(files);
            }
        });
    });
}

// Handle Photo Upload
function handlePhotoUpload(files) {
    const progressBar = document.querySelector('.upload-progress');
    const progressBarInner = progressBar.querySelector('.progress-bar');
    const progressText = progressBar.querySelector('small');
    
    // Show progress bar
    progressBar.style.display = 'block';
    
    // Simulate upload progress
    let progress = 0;
    const interval = setInterval(() => {
        progress += Math.random() * 20;
        if (progress >= 100) {
            progress = 100;
            clearInterval(interval);
            
            // Upload complete
            setTimeout(() => {
                progressBar.style.display = 'none';
                showNotification('Photo uploaded successfully! Waiting for admin approval.', 'success');
                
                // Add photo to grid (simulated)
                addPhotoToGrid(files[0]);
            }, 500);
        }
        
        progressBarInner.style.width = progress + '%';
        progressText.textContent = `Uploading photo... ${Math.round(progress)}%`;
    }, 200);
}

// Add Photo to Grid
function addPhotoToGrid(file) {
    const photoGrid = document.querySelector('.photo-grid');
    const reader = new FileReader();
    
    reader.onload = function(e) {
        const photoCard = createPhotoCard(e.target.result, 'pending');
        photoGrid.insertBefore(photoCard, photoGrid.querySelector('.photo-upload-card'));
        
        // Update photo count
        updatePhotoCount();
    };
    
    reader.readAsDataURL(file);
}

// Create Photo Card
function createPhotoCard(imageSrc, status) {
    const card = document.createElement('div');
    card.className = 'photo-card';
    card.innerHTML = `
        <div class="photo-card-image">
            <img src="${imageSrc}" alt="Uploaded Photo" class="profile-photo">
            <div class="photo-overlay">
                <div class="photo-status ${status}">
                    <i class="fas fa-clock"></i>
                    <span>Pending Review</span>
                </div>
                <div class="photo-actions">
                    <button class="btn btn-light btn-sm" title="Set as Main">
                        <i class="fas fa-star"></i>
                    </button>
                    <button class="btn btn-danger btn-sm" title="Remove">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        </div>
    `;
    
    return card;
}

// Update Photo Count
function updatePhotoCount() {
    const photoCards = document.querySelectorAll('.photo-card, .main-photo-card');
    const countBadge = document.querySelector('.section-title .badge');
    if (countBadge) {
        countBadge.textContent = `${photoCards.length}/6`;
    }
}

// Initialize Moderation Actions
function initModerationActions() {
    // Photo moderation buttons
    document.addEventListener('click', function(e) {
        if (e.target.closest('.photo-actions .btn-success')) {
            approvePhoto(e.target.closest('.photo-moderation-card'));
        } else if (e.target.closest('.photo-actions .btn-danger')) {
            rejectPhoto(e.target.closest('.photo-moderation-card'));
        } else if (e.target.closest('.photo-actions .btn-info')) {
            viewPhoto(e.target.closest('.photo-moderation-card'));
        }
    });
    
    // User management buttons
    document.addEventListener('click', function(e) {
        if (e.target.closest('.btn-outline-warning')) {
            suspendUser(e.target.closest('tr'));
        } else if (e.target.closest('.btn-outline-danger')) {
            banUser(e.target.closest('tr'));
        } else if (e.target.closest('.btn-outline-success')) {
            activateUser(e.target.closest('tr'));
        }
    });
}

// Approve Photo
function approvePhoto(photoCard) {
    if (confirm('Are you sure you want to approve this photo?')) {
        const statusElement = photoCard.querySelector('.photo-status');
        statusElement.className = 'photo-status approved';
        statusElement.innerHTML = '<i class="fas fa-check-circle"></i><span>Approved</span>';
        
        showNotification('Photo approved successfully!', 'success');
        updateStats();
    }
}

// Reject Photo
function rejectPhoto(photoCard) {
    const reason = prompt('Please provide a reason for rejection:');
    if (reason) {
        const statusElement = photoCard.querySelector('.photo-status');
        statusElement.className = 'photo-status rejected';
        statusElement.innerHTML = '<i class="fas fa-times-circle"></i><span>Rejected</span>';
        
        showNotification('Photo rejected successfully!', 'warning');
        updateStats();
    }
}

// View Photo
function viewPhoto(photoCard) {
    const imageSrc = photoCard.querySelector('img').src;
    const userName = photoCard.querySelector('.user-info h6').textContent;
    
    // Create modal to view photo
    const modal = createPhotoModal(imageSrc, userName);
    document.body.appendChild(modal);
    
    // Show modal
    const bsModal = new bootstrap.Modal(modal);
    bsModal.show();
    
    // Remove modal after hiding
    modal.addEventListener('hidden.bs.modal', function() {
        document.body.removeChild(modal);
    });
}

// Create Photo Modal
function createPhotoModal(imageSrc, userName) {
    const modal = document.createElement('div');
    modal.className = 'modal fade';
    modal.innerHTML = `
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">Photo Review - ${userName}</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body text-center">
                    <img src="${imageSrc}" alt="Photo Review" class="img-fluid rounded" style="max-height: 500px;">
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                    <button type="button" class="btn btn-success">Approve</button>
                    <button type="button" class="btn btn-danger">Reject</button>
                </div>
            </div>
        </div>
    `;
    
    return modal;
}

// Suspend User
function suspendUser(userRow) {
    if (confirm('Are you sure you want to suspend this user?')) {
        const statusCell = userRow.querySelector('td:nth-child(4)');
        statusCell.innerHTML = '<span class="badge bg-warning">Suspended</span>';
        
        showNotification('User suspended successfully!', 'warning');
        updateStats();
    }
}

// Ban User
function banUser(userRow) {
    if (confirm('Are you sure you want to ban this user? This action cannot be undone.')) {
        const statusCell = userRow.querySelector('td:nth-child(4)');
        statusCell.innerHTML = '<span class="badge bg-danger">Banned</span>';
        
        showNotification('User banned successfully!', 'danger');
        updateStats();
    }
}

// Activate User
function activateUser(userRow) {
    if (confirm('Are you sure you want to activate this user?')) {
        const statusCell = userRow.querySelector('td:nth-child(4)');
        statusCell.innerHTML = '<span class="badge bg-success">Active</span>';
        
        showNotification('User activated successfully!', 'success');
        updateStats();
    }
}

// Initialize User Management
function initUserManagement() {
    // Search functionality
    const searchInput = document.querySelector('input[placeholder="Search users..."]');
    if (searchInput) {
        searchInput.addEventListener('input', function(e) {
            const searchTerm = e.target.value.toLowerCase();
            const userRows = document.querySelectorAll('tbody tr');
            
            userRows.forEach(row => {
                const userName = row.querySelector('h6').textContent.toLowerCase();
                const userEmail = row.querySelector('td:nth-child(2)').textContent.toLowerCase();
                
                if (userName.includes(searchTerm) || userEmail.includes(searchTerm)) {
                    row.style.display = '';
                } else {
                    row.style.display = 'none';
                }
            });
        });
    }
    
    // Filter functionality
    const filterSelects = document.querySelectorAll('.form-select');
    filterSelects.forEach(select => {
        select.addEventListener('change', function() {
            applyFilters();
        });
    });
}

// Apply Filters
function applyFilters() {
    const roleFilter = document.querySelector('select:first-of-type').value;
    const statusFilter = document.querySelector('select:nth-of-type(2)').value;
    const userRows = document.querySelectorAll('tbody tr');
    
    userRows.forEach(row => {
        const userRole = row.querySelector('td:nth-child(3) .badge').textContent;
        const userStatus = row.querySelector('td:nth-child(4) .badge').textContent;
        
        const roleMatch = roleFilter === 'All Roles' || userRole === roleFilter;
        const statusMatch = statusFilter === 'All Status' || userStatus === statusFilter;
        
        if (roleMatch && statusMatch) {
            row.style.display = '';
        } else {
            row.style.display = 'none';
        }
    });
}

// Update Stats
function updateStats() {
    // Simulate stats update
    const statNumbers = document.querySelectorAll('.stat-content h3');
    statNumbers.forEach(stat => {
        const currentValue = parseInt(stat.textContent.replace(',', ''));
        const newValue = currentValue + Math.floor(Math.random() * 5);
        stat.textContent = newValue.toLocaleString();
    });
}

// Update Notification Badges
function updateNotificationBadges() {
    // Simulate real-time badge updates
    setInterval(() => {
        const badges = document.querySelectorAll('.badge');
        badges.forEach(badge => {
            if (badge.textContent.includes('Pending') || badge.textContent.includes('Reports')) {
                const currentCount = parseInt(badge.textContent.match(/\d+/)[0]);
                const newCount = Math.max(0, currentCount + Math.floor(Math.random() * 3) - 1);
                badge.textContent = badge.textContent.replace(/\d+/, newCount);
            }
        });
    }, 30000); // Update every 30 seconds
}

// Initialize Real-time Updates
function initRealTimeUpdates() {
    // Simulate real-time activity updates
    setInterval(() => {
        const activityContainer = document.querySelector('.card-body');
        if (activityContainer) {
            const activities = [
                {
                    icon: 'fas fa-image',
                    color: 'bg-warning',
                    title: 'New photo uploaded',
                    description: 'User uploaded a new photo',
                    time: 'Just now'
                },
                {
                    icon: 'fas fa-user-plus',
                    color: 'bg-success',
                    title: 'New user registered',
                    description: 'New user joined the platform',
                    time: '2 minutes ago'
                },
                {
                    icon: 'fas fa-flag',
                    color: 'bg-danger',
                    title: 'User reported',
                    description: 'Inappropriate content reported',
                    time: '5 minutes ago'
                }
            ];
            
            const randomActivity = activities[Math.floor(Math.random() * activities.length)];
            addActivityItem(activityContainer, randomActivity);
        }
    }, 60000); // Add activity every minute
}

// Add Activity Item
function addActivityItem(container, activity) {
    const activityItem = document.createElement('div');
    activityItem.className = 'activity-item';
    activityItem.innerHTML = `
        <div class="activity-icon ${activity.color}">
            <i class="${activity.icon}"></i>
        </div>
        <div class="activity-content">
            <h6>${activity.title}</h6>
            <p>${activity.description}</p>
            <small class="text-muted">${activity.time}</small>
        </div>
    `;
    
    container.insertBefore(activityItem, container.firstChild);
    
    // Remove old activities if too many
    const allActivities = container.querySelectorAll('.activity-item');
    if (allActivities.length > 5) {
        container.removeChild(allActivities[allActivities.length - 1]);
    }
}

// Show Notification
function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `alert alert-${type} alert-dismissible fade show position-fixed`;
    notification.style.cssText = 'top: 100px; right: 20px; z-index: 9999; min-width: 300px;';
    notification.innerHTML = `
        ${message}
        <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    `;
    
    document.body.appendChild(notification);
    
    // Auto remove after 5 seconds
    setTimeout(() => {
        if (notification.parentNode) {
            notification.remove();
        }
    }, 5000);
}

// Export Data Function
function exportData() {
    // Simulate data export
    showNotification('Exporting data...', 'info');
    
    setTimeout(() => {
        showNotification('Data exported successfully!', 'success');
    }, 2000);
}

// Print Reports Function
function printReports() {
    // Update print date
    const printDate = new Date().toLocaleString();
    document.getElementById('printDate').textContent = printDate;
    
    // Show print header and footer
    document.querySelector('.print-header').style.display = 'block';
    document.querySelector('.print-footer').style.display = 'block';
    
    // Update report statistics
    const totalReports = document.querySelectorAll('#reportsTable tbody tr').length;
    const pendingReports = document.querySelectorAll('#reportsTable .badge.bg-warning').length;
    const resolvedReports = document.querySelectorAll('#reportsTable .badge.bg-success').length;
    
    document.getElementById('totalReports').textContent = totalReports;
    document.getElementById('pendingReports').textContent = pendingReports;
    document.getElementById('resolvedReports').textContent = resolvedReports;
    
    // Print the page
    window.print();
    
    // Hide print elements after printing
    setTimeout(() => {
        document.querySelector('.print-header').style.display = 'none';
        document.querySelector('.print-footer').style.display = 'none';
    }, 1000);
}

// Export Reports Function
function exportReports() {
    showNotification('Exporting reports to CSV...', 'info');
    
    setTimeout(() => {
        showNotification('Reports exported successfully!', 'success');
    }, 2000);
}

// Review Report Function
function reviewReport(reportId) {
    showNotification(`Opening report ${reportId} for review...`, 'info');
    
    // Simulate opening report details
    setTimeout(() => {
        showNotification(`Report ${reportId} reviewed successfully!`, 'success');
    }, 1500);
}

// View Report Details Function
function viewReportDetails(reportId) {
    showNotification(`Loading details for report ${reportId}...`, 'info');
    
    // Simulate loading report details
    setTimeout(() => {
        showNotification(`Report ${reportId} details loaded!`, 'success');
    }, 1000);
}

// Ban User Function
function banUser(userId) {
    if (confirm(`Are you sure you want to ban user ${userId}?`)) {
        showNotification(`Banning user ${userId}...`, 'warning');
        
        setTimeout(() => {
            showNotification(`User ${userId} has been banned successfully!`, 'success');
        }, 1500);
    }
}

// Suspend User Function
function suspendUser(userId) {
    if (confirm(`Are you sure you want to suspend user ${userId}?`)) {
        showNotification(`Suspending user ${userId}...`, 'warning');
        
        setTimeout(() => {
            showNotification(`User ${userId} has been suspended successfully!`, 'success');
        }, 1500);
    }
}

// Add event listeners for quick actions
document.addEventListener('DOMContentLoaded', function() {
    const quickActionButtons = document.querySelectorAll('.quick-actions .btn');
    quickActionButtons.forEach(button => {
        button.addEventListener('click', function() {
            const action = this.textContent.trim();
            
            switch(action) {
                case 'Review Photos':
                    // Switch to photos tab
                    document.querySelector('a[href="#photos"]').click();
                    break;
                case 'Manage Users':
                    // Switch to users tab
                    document.querySelector('a[href="#users"]').click();
                    break;
                case 'View Reports':
                    // Switch to reports tab
                    document.querySelector('a[href="#reports"]').click();
                    break;
                case 'Export Data':
                    exportData();
                    break;
            }
        });
    });
    
    // Initialize AI settings
    initAISettings();
});

// Initialize AI Settings
function initAISettings() {
    // AI threshold slider
    const aiThreshold = document.getElementById('aiThreshold');
    const thresholdValue = document.getElementById('thresholdValue');
    
    if (aiThreshold && thresholdValue) {
        aiThreshold.addEventListener('input', function() {
            thresholdValue.textContent = this.value + '%';
        });
    }
    
    // AI moderation toggle
    const aiModeration = document.getElementById('aiModeration');
    const aiAutoApprove = document.getElementById('aiAutoApprove');
    
    if (aiModeration) {
        aiModeration.addEventListener('change', function() {
            if (!this.checked) {
                // If AI moderation is disabled, also disable auto-approve
                if (aiAutoApprove) {
                    aiAutoApprove.checked = false;
                }
                showNotification('AI moderation disabled. Manual review required for all photos.', 'warning');
            } else {
                showNotification('AI moderation enabled. Photos will be pre-screened by AI.', 'success');
            }
        });
    }
    
    if (aiAutoApprove) {
        aiAutoApprove.addEventListener('change', function() {
            if (this.checked) {
                showNotification('Auto-approve enabled for high-confidence AI results.', 'success');
            } else {
                showNotification('Auto-approve disabled. All photos require manual review.', 'info');
            }
        });
    }
}

// Keyboard shortcuts
document.addEventListener('keydown', function(e) {
    // Ctrl/Cmd + 1-5 for tab navigation
    if ((e.ctrlKey || e.metaKey) && e.key >= '1' && e.key <= '5') {
        e.preventDefault();
        const tabIndex = parseInt(e.key) - 1;
        const tabLinks = document.querySelectorAll('.admin-sidebar .nav-link');
        if (tabLinks[tabIndex]) {
            tabLinks[tabIndex].click();
        }
    }
    
    // Escape to close modals
    if (e.key === 'Escape') {
        const modals = document.querySelectorAll('.modal.show');
        modals.forEach(modal => {
            const bsModal = bootstrap.Modal.getInstance(modal);
            if (bsModal) {
                bsModal.hide();
            }
        });
    }
}); 