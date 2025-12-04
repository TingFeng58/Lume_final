// Discover Page JavaScript

let currentCardIndex = 0;
let isDragging = false;
let startX = 0;
let startY = 0;
let currentX = 0;
let currentY = 0;

// Sample user data
const users = [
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
        lookingFor: "Someone who is adventurous, kind, and loves to travel. Bonus points if you're a coffee enthusiast!"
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
        lookingFor: "Someone who enjoys good food, values health and wellness, and loves to explore new places together."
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
        lookingFor: "Someone who appreciates both technology and creativity, enjoys gaming, and loves to share new music discoveries."
    }
];

// Initialize the page
document.addEventListener('DOMContentLoaded', function() {
    loadNextCard();
    setupSwipeHandlers();
});

// Load the next card
function loadNextCard() {
    if (currentCardIndex >= users.length) {
        showNoMoreCards();
        return;
    }

    const user = users[currentCardIndex];
    const card = document.getElementById('currentCard');
    
    card.innerHTML = `
        <div class="card-image">
            <img src="${user.image}" alt="${user.name}">
            <div class="card-overlay">
                <div class="user-info">
                    <h3>${user.name}, ${user.age}</h3>
                    <p><i class="fas fa-map-marker-alt me-1"></i>${user.distance}</p>
                    <p class="bio">${user.shortBio}</p>
                </div>
                <div class="card-actions">
                    <button class="btn btn-light btn-circle" onclick="showInfo()">
                        <i class="fas fa-info"></i>
                    </button>
                </div>
            </div>
        </div>
    `;
}

// Show no more cards message
function showNoMoreCards() {
    const container = document.querySelector('.swipe-container');
    container.innerHTML = `
        <div class="text-center">
            <i class="fas fa-heart-broken fa-5x text-muted mb-4"></i>
            <h3>No more profiles to show</h3>
            <p class="text-muted">Try adjusting your filters or check back later!</p>
            <button class="btn btn-primary" onclick="resetCards()">
                <i class="fas fa-refresh me-2"></i>Refresh
            </button>
        </div>
    `;
}

// Reset cards
function resetCards() {
    currentCardIndex = 0;
    location.reload();
}

// Swipe right (like)
function swipeRight() {
    const card = document.getElementById('currentCard');
    card.classList.add('swipe-right');
    
    setTimeout(() => {
        currentCardIndex++;
        card.classList.remove('swipe-right');
        loadNextCard();
        showLikeNotification();
    }, 500);
}

// Swipe left (dislike)
function swipeLeft() {
    const card = document.getElementById('currentCard');
    card.classList.add('swipe-left');
    
    setTimeout(() => {
        currentCardIndex++;
        card.classList.remove('swipe-left');
        loadNextCard();
    }, 500);
}

// Super like
function superLike() {
    const card = document.getElementById('currentCard');
    card.style.transform = 'scale(1.1)';
    card.style.boxShadow = '0 20px 40px rgba(255, 193, 7, 0.3)';
    
    setTimeout(() => {
        card.style.transform = 'scale(1)';
        card.style.boxShadow = '0 15px 35px rgba(0, 0, 0, 0.1)';
        swipeRight();
        showSuperLikeNotification();
    }, 300);
}

// Show user info modal
function showInfo() {
    const user = users[currentCardIndex];
    const modal = new bootstrap.Modal(document.getElementById('userInfoModal'));
    
    // Update modal content
    const modalTitle = document.querySelector('#userInfoModal .modal-title');
    
    modalTitle.textContent = `${user.name}'s Profile`;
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
    
    modal.show();
}

// Setup swipe handlers
function setupSwipeHandlers() {
    const card = document.getElementById('currentCard');
    
    card.addEventListener('mousedown', startDrag);
    card.addEventListener('touchstart', startDrag);
    
    document.addEventListener('mousemove', drag);
    document.addEventListener('touchmove', drag);
    
    document.addEventListener('mouseup', endDrag);
    document.addEventListener('touchend', endDrag);
}

// Start dragging
function startDrag(e) {
    isDragging = true;
    const touch = e.touches ? e.touches[0] : e;
    startX = touch.clientX;
    startY = touch.clientY;
    currentX = startX;
    currentY = startY;
}

// Drag
function drag(e) {
    if (!isDragging) return;
    
    e.preventDefault();
    const touch = e.touches ? e.touches[0] : e;
    currentX = touch.clientX;
    currentY = touch.clientY;
    
    const deltaX = currentX - startX;
    const deltaY = currentY - startY;
    
    const card = document.getElementById('currentCard');
    const rotation = deltaX * 0.1;
    const scale = 1 - Math.abs(deltaX) * 0.001;
    
    card.style.transform = `translateX(${deltaX}px) translateY(${deltaY}px) rotate(${rotation}deg) scale(${scale})`;
    
    // Show like/dislike indicator
    if (deltaX > 50) {
        showLikeIndicator();
    } else if (deltaX < -50) {
        showDislikeIndicator();
    } else {
        hideIndicators();
    }
}

// End dragging
function endDrag() {
    if (!isDragging) return;
    
    isDragging = false;
    const deltaX = currentX - startX;
    
    const card = document.getElementById('currentCard');
    card.style.transform = '';
    hideIndicators();
    
    if (Math.abs(deltaX) > 100) {
        if (deltaX > 0) {
            swipeRight();
        } else {
            swipeLeft();
        }
    }
}

// Show like indicator
function showLikeIndicator() {
    let indicator = document.querySelector('.like-indicator');
    if (!indicator) {
        indicator = document.createElement('div');
        indicator.className = 'like-indicator';
        indicator.innerHTML = '<i class="fas fa-heart"></i>';
        document.getElementById('currentCard').appendChild(indicator);
    }
    indicator.classList.add('show');
}

// Show dislike indicator
function showDislikeIndicator() {
    let indicator = document.querySelector('.dislike-indicator');
    if (!indicator) {
        indicator = document.createElement('div');
        indicator.className = 'dislike-indicator';
        indicator.innerHTML = '<i class="fas fa-times"></i>';
        document.getElementById('currentCard').appendChild(indicator);
    }
    indicator.classList.add('show');
}

// Hide indicators
function hideIndicators() {
    const indicators = document.querySelectorAll('.like-indicator, .dislike-indicator');
    indicators.forEach(indicator => indicator.classList.remove('show'));
}

// Show notifications
function showLikeNotification() {
    showNotification('Liked! 💕', 'success');
}

function showSuperLikeNotification() {
    showNotification('Super Liked! ⭐', 'warning');
}

function showNotification(message, type) {
    const notification = document.createElement('div');
    notification.className = `alert alert-${type} position-fixed`;
    notification.style.cssText = 'top: 20px; right: 20px; z-index: 9999; min-width: 200px;';
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

// Keyboard shortcuts
document.addEventListener('keydown', function(e) {
    switch(e.key) {
        case 'ArrowLeft':
            e.preventDefault();
            swipeLeft();
            break;
        case 'ArrowRight':
            e.preventDefault();
            swipeRight();
            break;
        case 'ArrowUp':
            e.preventDefault();
            superLike();
            break;
    }
});

// Block user function
function blockUser(userName) {
    if (confirm(`Are you sure you want to block ${userName}? This action cannot be undone.`)) {
        // Remove user from current view
        users.splice(currentCardIndex, 1);
        
        // Close modal
        const modal = bootstrap.Modal.getInstance(document.getElementById('userInfoModal'));
        if (modal) {
            modal.hide();
        }
        
        // Load next card
        loadNextCard();
        
        showNotification(`${userName} has been blocked`, 'success');
        
        // Save to blocked users list (in real app, this would go to backend)
        const blockedUsers = JSON.parse(localStorage.getItem('blockedUsers') || '[]');
        blockedUsers.push(userName);
        localStorage.setItem('blockedUsers', JSON.stringify(blockedUsers));
    }
}

// Report user function
function reportUser(userName) {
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
        
        // In a real app, this would send to backend
        showNotification(`Thank you for reporting ${userName}. We'll review this profile.`, 'info');
        
        // Close modal
        const modal = bootstrap.Modal.getInstance(document.getElementById('userInfoModal'));
        if (modal) {
            modal.hide();
        }
        
        // Remove from current view
        users.splice(currentCardIndex, 1);
        loadNextCard();
        
        // Save report (in real app, this would go to backend)
        const reports = JSON.parse(localStorage.getItem('userReports') || '[]');
        reports.push({
            userName: userName,
            reason: selectedReason,
            timestamp: new Date().toISOString()
        });
        localStorage.setItem('userReports', JSON.stringify(reports));
    }
}

// Hide user function
function hideUser(userName) {
    if (confirm(`Hide ${userName}'s profile from your discovery feed?`)) {
        // Remove user from current view
        users.splice(currentCardIndex, 1);
        
        // Close modal
        const modal = bootstrap.Modal.getInstance(document.getElementById('userInfoModal'));
        if (modal) {
            modal.hide();
        }
        
        // Load next card
        loadNextCard();
        
        showNotification(`${userName}'s profile has been hidden`, 'info');
        
        // Save to hidden users list
        const hiddenUsers = JSON.parse(localStorage.getItem('hiddenUsers') || '[]');
        hiddenUsers.push(userName);
        localStorage.setItem('hiddenUsers', JSON.stringify(hiddenUsers));
    }
} 