// Matches Page JavaScript

// Sample user data
const likedUsers = [
    {
        id: 1,
        name: "Sarah",
        age: 25,
        location: "Kuala Lumpur, Malaysia",
        distance: "2 km away",
        shortBio: "Adventure seeker, coffee lover, always up for new things!",
        bio: "I love traveling, photography, and meeting new people. Always up for an adventure! Looking for someone who shares my passion for exploration and good coffee.",
        image: "file:///C:/Users/T.Feng/Downloads/IU%20selfie.webp",
        interests: ["Travel", "Photography", "Coffee", "Music"],
        relationshipGoals: "Long-term relationship",
        lookingFor: "Someone who is adventurous, kind, and loves to travel. Bonus points if you're a coffee enthusiast!",
        isOnline: true,
        isMutual: false
    },
    {
        id: 2,
        name: "Emma",
        age: 23,
        location: "Petaling Jaya, Malaysia",
        distance: "5 km away",
        shortBio: "Foodie, yoga enthusiast, and lover of good conversations!",
        bio: "I'm passionate about healthy living and exploring new cuisines. Love practicing yoga and having meaningful conversations over a good meal.",
        image: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=400&h=600&fit=crop",
        interests: ["Yoga", "Food", "Travel", "Art"],
        relationshipGoals: "Casual dating",
        lookingFor: "Someone who enjoys good food, values health and wellness, and loves to explore new places together.",
        isOnline: false,
        isMutual: true
    },
    {
        id: 3,
        name: "Lisa",
        age: 27,
        location: "Subang Jaya, Malaysia",
        distance: "8 km away",
        shortBio: "Tech geek by day, artist by night. Let's create something beautiful together!",
        bio: "I work in tech but my heart belongs to art and creativity. Love gaming, music, and finding beauty in both code and canvas.",
        image: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=400&h=600&fit=crop",
        interests: ["Technology", "Art", "Music", "Gaming"],
        relationshipGoals: "Friendship",
        lookingFor: "Someone who appreciates both technology and creativity, enjoys gaming, and loves to share new music discoveries.",
        isOnline: true,
        isMutual: false
    }
];

const likedByUsers = [
    {
        id: 4,
        name: "Anna",
        age: 24,
        location: "Shah Alam, Malaysia",
        distance: "3 km away",
        shortBio: "Bookworm, tea enthusiast, and lover of quiet moments with good company",
        bio: "I love getting lost in a good book with a cup of tea. Enjoy writing, nature walks, and meaningful conversations in cozy settings.",
        image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&h=600&fit=crop",
        interests: ["Reading", "Tea", "Writing", "Nature"],
        relationshipGoals: "Long-term relationship",
        lookingFor: "Someone who appreciates quiet moments, enjoys reading, and values deep conversations.",
        isOnline: true,
        isMutual: false
    },
    {
        id: 5,
        name: "Maria",
        age: 26,
        location: "Klang, Malaysia",
        distance: "12 km away",
        shortBio: "Fitness trainer, health advocate, and always pushing for better!",
        bio: "I'm passionate about fitness and helping others achieve their health goals. Love cooking healthy meals and outdoor activities.",
        image: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&h=600&fit=crop",
        interests: ["Fitness", "Health", "Cooking", "Outdoors"],
        relationshipGoals: "Marriage",
        lookingFor: "Someone who values health and fitness, enjoys outdoor activities, and is looking for a serious relationship.",
        isOnline: false,
        isMutual: true
    }
];

const mutualUsers = [
    {
        id: 2,
        name: "Emma",
        age: 23,
        location: "Petaling Jaya, Malaysia",
        distance: "5 km away",
        shortBio: "Foodie, yoga enthusiast, and lover of good conversations!",
        bio: "I'm passionate about healthy living and exploring new cuisines. Love practicing yoga and having meaningful conversations over a good meal.",
        image: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=400&h=600&fit=crop",
        interests: ["Yoga", "Food", "Travel", "Art"],
        relationshipGoals: "Casual dating",
        lookingFor: "Someone who enjoys good food, values health and wellness, and loves to explore new places together.",
        isOnline: false,
        isMutual: true
    },
    {
        id: 5,
        name: "Maria",
        age: 26,
        location: "Klang, Malaysia",
        distance: "12 km away",
        shortBio: "Fitness trainer, health advocate, and always pushing for better!",
        bio: "I'm passionate about fitness and helping others achieve their health goals. Love cooking healthy meals and outdoor activities.",
        image: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&h=600&fit=crop",
        interests: ["Fitness", "Health", "Cooking", "Outdoors"],
        relationshipGoals: "Marriage",
        lookingFor: "Someone who values health and fitness, enjoys outdoor activities, and is looking for a serious relationship.",
        isOnline: false,
        isMutual: true
    }
];

let currentUser = null;

// Initialize the page
document.addEventListener('DOMContentLoaded', function() {
    loadAllUsers();
    setupTabListeners();
});

// Load all user data
function loadAllUsers() {
    loadUsers('likedUsers', likedUsers);
    loadUsers('likedByUsers', likedByUsers);
    loadUsers('mutualUsers', mutualUsers);
}

// Load users for a specific tab
function loadUsers(containerId, users) {
    const container = document.getElementById(containerId);
    
    if (users.length === 0) {
        container.innerHTML = `
            <div class="col-12">
                <div class="empty-state">
                    <i class="fas fa-heart-broken"></i>
                    <h4>No matches yet</h4>
                    <p>Start swiping to find your perfect match!</p>
                    <a href="discover.html" class="btn btn-primary">
                        <i class="fas fa-search me-2"></i>Start Discovering
                    </a>
                </div>
            </div>
        `;
        return;
    }
    
    container.innerHTML = users.map(user => createUserCard(user)).join('');
}

// Create user card HTML
function createUserCard(user) {
    const onlineIndicator = user.isOnline ? '<div class="online-indicator"></div>' : '';
    const mutualBadge = user.isMutual ? '<div class="mutual-badge"><i class="fas fa-star me-1"></i>Mutual</div>' : '';
    
    return `
        <div class="col-lg-4 col-md-6 col-sm-12">
            <div class="user-card" onclick="showUserProfile(${user.id})">
                <div class="user-card-image">
                    <img src="${user.image}" alt="${user.name}">
                    ${onlineIndicator}
                    ${mutualBadge}
                    <div class="user-card-overlay">
                        <div class="user-card-info">
                            <h5>${user.name}, ${user.age}</h5>
                            <p><i class="fas fa-map-marker-alt me-1"></i>${user.distance}</p>
                        </div>
                    </div>
                </div>
                <div class="user-card-body">
                    <div class="user-card-bio">
                        ${user.shortBio}
                    </div>
                    <div class="user-card-actions">
                        <button class="btn btn-primary" onclick="event.stopPropagation(); sendMessage(${user.id})">
                            <i class="fas fa-envelope me-1"></i>Message
                        </button>
                        <button class="btn btn-outline-danger" onclick="event.stopPropagation(); removeLike(${user.id})">
                            <i class="fas fa-heart-broken me-1"></i>Unlike
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// Show user profile modal
function showUserProfile(userId) {
    const user = [...likedUsers, ...likedByUsers, ...mutualUsers].find(u => u.id === userId);
    if (!user) return;
    
    currentUser = user;
    
    // Update modal content
    document.getElementById('modalUserImage').src = user.image;
    document.getElementById('modalUserName').textContent = `${user.name}, ${user.age}`;
    document.getElementById('modalUserLocation').innerHTML = `<i class="fas fa-map-marker-alt me-1"></i>${user.location}`;
    document.getElementById('modalUserShortBio').textContent = user.shortBio;
    document.getElementById('modalUserBio').textContent = user.bio;
    
    const interestsHtml = user.interests.map(interest => 
        `<span class="badge bg-primary me-1">${interest}</span>`
    ).join('');
    document.getElementById('modalUserInterests').innerHTML = interestsHtml;
    
    document.getElementById('modalUserRelationshipGoals').textContent = user.relationshipGoals;
    document.getElementById('modalUserLookingFor').textContent = user.lookingFor;
    
    // Show modal
    const modal = new bootstrap.Modal(document.getElementById('userProfileModal'));
    modal.show();
}

// Send message
function sendMessage(userId) {
    const user = [...likedUsers, ...likedByUsers, ...mutualUsers].find(u => u.id === userId);
    if (!user) return;
    
    // Close modal if open
    const modal = bootstrap.Modal.getInstance(document.getElementById('userProfileModal'));
    if (modal) modal.hide();
    
    // Navigate to messages page
    window.location.href = `messages.html?user=${userId}`;
}

// Remove like
function removeLike(userId) {
    const user = [...likedUsers, ...likedByUsers, ...mutualUsers].find(u => u.id === userId);
    if (!user) return;
    
    // Show confirmation dialog
    if (confirm(`Are you sure you want to remove ${user.name} from your likes?`)) {
        // Remove user from appropriate arrays
        const likedIndex = likedUsers.findIndex(u => u.id === userId);
        if (likedIndex > -1) {
            likedUsers.splice(likedIndex, 1);
        }
        
        const mutualIndex = mutualUsers.findIndex(u => u.id === userId);
        if (mutualIndex > -1) {
            mutualUsers.splice(mutualIndex, 1);
        }
        
        // Reload the current tab
        const activeTab = document.querySelector('.nav-link.active');
        if (activeTab.id === 'liked-tab') {
            loadUsers('likedUsers', likedUsers);
        } else if (activeTab.id === 'mutual-tab') {
            loadUsers('mutualUsers', mutualUsers);
        }
        
        // Update badge counts
        updateBadgeCounts();
        
        showNotification(`${user.name} removed from likes`, 'success');
    }
}

// Setup tab listeners
function setupTabListeners() {
    const tabs = document.querySelectorAll('.nav-link[data-bs-toggle="tab"]');
    tabs.forEach(tab => {
        tab.addEventListener('shown.bs.tab', function(e) {
            // Add any tab-specific logic here
            console.log('Switched to tab:', e.target.id);
        });
    });
}

// Update badge counts
function updateBadgeCounts() {
    const likedBadge = document.querySelector('#liked-tab .badge');
    const likedByBadge = document.querySelector('#likedBy-tab .badge');
    const mutualBadge = document.querySelector('#mutual-tab .badge');
    
    if (likedBadge) likedBadge.textContent = likedUsers.length;
    if (likedByBadge) likedByBadge.textContent = likedByUsers.length;
    if (mutualBadge) mutualBadge.textContent = mutualUsers.length;
}

// Show notification
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `alert alert-${type} position-fixed`;
    notification.style.cssText = 'top: 20px; right: 20px; z-index: 9999; min-width: 250px;';
    notification.innerHTML = `
        <i class="fas fa-${type === 'success' ? 'check-circle' : 'info-circle'} me-2"></i>
        ${message}
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

// Global functions for modal buttons
window.sendMessage = function() {
    if (currentUser) {
        sendMessage(currentUser.id);
    }
};

window.removeLike = function() {
    if (currentUser) {
        removeLike(currentUser.id);
    }
};

// Block user function
window.blockUser = function(userName) {
    if (confirm(`Are you sure you want to block ${userName}? This action cannot be undone.`)) {
        // Remove user from all arrays
        const userId = currentUser.id;
        
        const likedIndex = likedUsers.findIndex(u => u.id === userId);
        if (likedIndex > -1) {
            likedUsers.splice(likedIndex, 1);
        }
        
        const likedByIndex = likedByUsers.findIndex(u => u.id === userId);
        if (likedByIndex > -1) {
            likedByUsers.splice(likedByIndex, 1);
        }
        
        const mutualIndex = mutualUsers.findIndex(u => u.id === userId);
        if (mutualIndex > -1) {
            mutualUsers.splice(mutualIndex, 1);
        }
        
        // Close modal
        const modal = bootstrap.Modal.getInstance(document.getElementById('userProfileModal'));
        if (modal) {
            modal.hide();
        }
        
        // Reload all tabs
        loadAllUsers();
        updateBadgeCounts();
        
        showNotification(`${userName} has been blocked`, 'success');
        
        // Save to blocked users list
        const blockedUsers = JSON.parse(localStorage.getItem('blockedUsers') || '[]');
        blockedUsers.push(userName);
        localStorage.setItem('blockedUsers', JSON.stringify(blockedUsers));
    }
};

// Report user function
window.reportUser = function(userName) {
    const reportReasons = [
        'Inappropriate content',
        'Fake profile',
        'Harassment',
        'Spam',
        'Underage',
        'Other'
    ];
    
    const reason = prompt(`Please select a reason for reporting ${userName}:\n\n${reportReasons.map((r, i) => `${i + 1}. ${r}`).join('\n')}\n\nEnter the number (1-6):`);
    
    if (reason && reason >= 1 && reason <= 6) {
        const selectedReason = reportReasons[reason - 1];
        
        showNotification(`Thank you for reporting ${userName}. We'll review this profile.`, 'info');
        
        // Close modal
        const modal = bootstrap.Modal.getInstance(document.getElementById('userProfileModal'));
        if (modal) {
            modal.hide();
        }
        
        // Save report
        const reports = JSON.parse(localStorage.getItem('userReports') || '[]');
        reports.push({
            userName: userName,
            reason: selectedReason,
            timestamp: new Date().toISOString()
        });
        localStorage.setItem('userReports', JSON.stringify(reports));
    }
};

// Hide user function
window.hideUser = function(userName) {
    if (confirm(`Hide ${userName}'s profile from your matches?`)) {
        // Remove user from all arrays
        const userId = currentUser.id;
        
        const likedIndex = likedUsers.findIndex(u => u.id === userId);
        if (likedIndex > -1) {
            likedUsers.splice(likedIndex, 1);
        }
        
        const likedByIndex = likedByUsers.findIndex(u => u.id === userId);
        if (likedByIndex > -1) {
            likedByUsers.splice(likedByIndex, 1);
        }
        
        const mutualIndex = mutualUsers.findIndex(u => u.id === userId);
        if (mutualIndex > -1) {
            mutualUsers.splice(mutualIndex, 1);
        }
        
        // Close modal
        const modal = bootstrap.Modal.getInstance(document.getElementById('userProfileModal'));
        if (modal) {
            modal.hide();
        }
        
        // Reload all tabs
        loadAllUsers();
        updateBadgeCounts();
        
        showNotification(`${userName}'s profile has been hidden`, 'info');
        
        // Save to hidden users list
        const hiddenUsers = JSON.parse(localStorage.getItem('hiddenUsers') || '[]');
        hiddenUsers.push(userName);
        localStorage.setItem('hiddenUsers', JSON.stringify(hiddenUsers));
    }
}; 