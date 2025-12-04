// Settings Page JavaScript

document.addEventListener('DOMContentLoaded', function() {
    // Navigation functionality
    const navItems = document.querySelectorAll('.settings-nav .nav-item');
    const settingsSections = document.querySelectorAll('.settings-section');

    navItems.forEach(item => {
        item.addEventListener('click', function() {
            const target = this.getAttribute('data-target');
            
            // Remove active class from all nav items and sections
            navItems.forEach(nav => nav.classList.remove('active'));
            settingsSections.forEach(section => section.classList.remove('active'));
            
            // Add active class to clicked nav item and target section
            this.classList.add('active');
            document.getElementById(target).classList.add('active');
        });
    });

    // Theme switching functionality
    const themeOptions = document.querySelectorAll('.theme-option');
    themeOptions.forEach(option => {
        option.addEventListener('click', function() {
            themeOptions.forEach(opt => opt.classList.remove('active'));
            this.classList.add('active');
            
            const theme = this.querySelector('span').textContent.toLowerCase();
            applyTheme(theme);
        });
    });

    // Color scheme switching
    const colorOptions = document.querySelectorAll('.color-option');
    colorOptions.forEach(option => {
        option.addEventListener('click', function() {
            colorOptions.forEach(opt => opt.classList.remove('active'));
            this.classList.add('active');
            
            // Apply the selected color scheme
            const computedStyle = window.getComputedStyle(this);
            const background = computedStyle.background;
            applyColorScheme(background);
        });
    });

    // Text size switching
    const textSizeRadios = document.querySelectorAll('input[name="textSize"]');
    textSizeRadios.forEach(radio => {
        radio.addEventListener('change', function() {
            if (this.checked) {
                const size = this.id.replace('text', '').toLowerCase();
                applyTextSize(size);
            }
        });
    });

    // Distance unit switching
    const distanceUnitRadios = document.querySelectorAll('input[name="distanceUnit"]');
    distanceUnitRadios.forEach(radio => {
        radio.addEventListener('change', function() {
            if (this.checked) {
                const unit = this.id;
                applyDistanceUnit(unit);
            }
        });
    });

    // Discovery distance unit switching
    const discoveryDistanceUnit = document.getElementById('distanceUnit');
    const maxDistanceSelect = document.getElementById('maxDistance');
    
    if (discoveryDistanceUnit && maxDistanceSelect) {
        discoveryDistanceUnit.addEventListener('change', function() {
            updateDistanceOptions(this.value);
        });
    }

    // Time format switching
    const timeFormatRadios = document.querySelectorAll('input[name="timeFormat"]');
    timeFormatRadios.forEach(radio => {
        radio.addEventListener('change', function() {
            if (this.checked) {
                const format = this.id;
                applyTimeFormat(format);
            }
        });
    });

    // Delete account modal functionality
    const confirmDeleteCheckbox = document.getElementById('confirmDelete');
    const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');
    
    if (confirmDeleteCheckbox && confirmDeleteBtn) {
        confirmDeleteCheckbox.addEventListener('change', function() {
            confirmDeleteBtn.disabled = !this.checked;
        });
    }

    // Form validation and submission
    const forms = document.querySelectorAll('form');
    forms.forEach(form => {
        form.addEventListener('submit', function(e) {
            e.preventDefault();
            saveSettings(this);
        });
    });

    // Password change functionality
    const changePasswordBtn = document.querySelector('.btn-primary');
    if (changePasswordBtn && changePasswordBtn.textContent.includes('Change Password')) {
        changePasswordBtn.addEventListener('click', function(e) {
            e.preventDefault();
            changePassword();
        });
    }

    // Unblock user functionality
    const unblockButtons = document.querySelectorAll('.btn-outline-danger');
    unblockButtons.forEach(button => {
        if (button.textContent.includes('Unblock')) {
            button.addEventListener('click', function(e) {
                e.preventDefault();
                unblockUser(this);
            });
        }
    });

    // Settings save functionality
    const switches = document.querySelectorAll('.form-check-input[type="checkbox"]');
    switches.forEach(switchInput => {
        switchInput.addEventListener('change', function() {
            saveSetting(this.id, this.checked);
        });
    });

    // Select elements change handling
    const selects = document.querySelectorAll('.form-select');
    selects.forEach(select => {
        select.addEventListener('change', function() {
            saveSetting(this.id || this.name, this.value);
        });
    });

    // Input elements change handling
    const inputs = document.querySelectorAll('.form-control');
    inputs.forEach(input => {
        input.addEventListener('blur', function() {
            saveSetting(this.id || this.name, this.value);
        });
    });
});

// Theme application function
function applyTheme(theme) {
    const root = document.documentElement;
    
    switch(theme) {
        case 'light':
            root.style.setProperty('--bg-color', '#ffffff');
            root.style.setProperty('--text-color', '#2c3e50');
            root.style.setProperty('--card-bg', '#f8faff');
            break;
        case 'dark':
            root.style.setProperty('--bg-color', '#1a1a1a');
            root.style.setProperty('--text-color', '#ffffff');
            root.style.setProperty('--card-bg', '#2c2c2c');
            break;
        case 'auto':
            // Auto theme based on system preference
            if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
                applyTheme('dark');
            } else {
                applyTheme('light');
            }
            break;
    }
    
    saveSetting('theme', theme);
}

// Color scheme application function
function applyColorScheme(background) {
    const root = document.documentElement;
    root.style.setProperty('--primary-gradient', background);
    saveSetting('colorScheme', background);
}

// Text size application function
function applyTextSize(size) {
    const root = document.documentElement;
    const sizes = {
        small: '0.875rem',
        medium: '1rem',
        large: '1.125rem'
    };
    
    root.style.setProperty('--base-font-size', sizes[size]);
    saveSetting('textSize', size);
}

// Distance unit application function
function applyDistanceUnit(unit) {
    saveSetting('distanceUnit', unit);
    // Update distance displays throughout the app
    updateDistanceDisplays(unit);
}

// Time format application function
function applyTimeFormat(format) {
    saveSetting('timeFormat', format);
    // Update time displays throughout the app
    updateTimeDisplays(format);
}

// Save setting to localStorage
function saveSetting(key, value) {
    try {
        localStorage.setItem(`lume_setting_${key}`, JSON.stringify(value));
        showSaveNotification();
    } catch (error) {
        console.error('Error saving setting:', error);
    }
}

// Load settings from localStorage
function loadSettings() {
    const settings = {};
    
    // Load all saved settings
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('lume_setting_')) {
            const settingKey = key.replace('lume_setting_', '');
            try {
                settings[settingKey] = JSON.parse(localStorage.getItem(key));
            } catch (error) {
                console.error('Error loading setting:', error);
            }
        }
    }
    
    // Apply loaded settings
    applyLoadedSettings(settings);
}

// Apply loaded settings to the UI
function applyLoadedSettings(settings) {
    // Apply theme
    if (settings.theme) {
        const themeOption = document.querySelector(`.theme-option span:contains('${settings.theme}')`);
        if (themeOption) {
            themeOption.closest('.theme-option').click();
        }
    }
    
    // Apply color scheme
    if (settings.colorScheme) {
        applyColorScheme(settings.colorScheme);
    }
    
    // Apply text size
    if (settings.textSize) {
        const radio = document.getElementById(`text${settings.textSize.charAt(0).toUpperCase() + settings.textSize.slice(1)}`);
        if (radio) {
            radio.checked = true;
            applyTextSize(settings.textSize);
        }
    }
    
    // Apply distance unit
    if (settings.distanceUnit) {
        const radio = document.getElementById(settings.distanceUnit);
        if (radio) {
            radio.checked = true;
            applyDistanceUnit(settings.distanceUnit);
        }
    }
    
    // Apply time format
    if (settings.timeFormat) {
        const radio = document.getElementById(settings.timeFormat);
        if (radio) {
            radio.checked = true;
            applyTimeFormat(settings.timeFormat);
        }
    }
    
    // Apply switch states
    Object.keys(settings).forEach(key => {
        if (typeof settings[key] === 'boolean') {
            const checkbox = document.getElementById(key);
            if (checkbox && checkbox.type === 'checkbox') {
                checkbox.checked = settings[key];
            }
        }
    });
}

// Save settings function
function saveSettings(form) {
    const formData = new FormData(form);
    const settings = {};
    
    for (let [key, value] of formData.entries()) {
        settings[key] = value;
    }
    
    // Save to localStorage
    Object.keys(settings).forEach(key => {
        saveSetting(key, settings[key]);
    });
    
    showSaveNotification();
}

// Change password function
function changePassword() {
    const currentPassword = document.querySelector('input[type="password"]').value;
    const newPassword = document.querySelectorAll('input[type="password"]')[1].value;
    const confirmPassword = document.querySelectorAll('input[type="password"]')[2].value;
    
    if (!currentPassword || !newPassword || !confirmPassword) {
        showNotification('Please fill in all password fields', 'error');
        return;
    }
    
    if (newPassword !== confirmPassword) {
        showNotification('New passwords do not match', 'error');
        return;
    }
    
    if (newPassword.length < 8) {
        showNotification('Password must be at least 8 characters long', 'error');
        return;
    }
    
    // Simulate password change
    showNotification('Password changed successfully', 'success');
    
    // Clear password fields
    document.querySelectorAll('input[type="password"]').forEach(input => {
        input.value = '';
    });
}

// Unblock user function
function unblockUser(button) {
    const contactCard = button.closest('.blocked-contact');
    const userName = contactCard.querySelector('h6').textContent;
    
    if (confirm(`Are you sure you want to unblock ${userName}?`)) {
        contactCard.style.animation = 'slideOut 0.3s ease-out';
        setTimeout(() => {
            contactCard.remove();
            showNotification(`${userName} has been unblocked`, 'success');
        }, 300);
    }
}

// Show save notification
function showSaveNotification() {
    showNotification('Settings saved successfully', 'success');
}

// Show notification function
function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <div class="notification-content">
            <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
            <span>${message}</span>
        </div>
    `;
    
    // Add styles
    notification.style.cssText = `
        position: fixed;
        top: 100px;
        right: 20px;
        background: ${type === 'success' ? '#d4edda' : type === 'error' ? '#f8d7da' : '#d1ecf1'};
        color: ${type === 'success' ? '#155724' : type === 'error' ? '#721c24' : '#0c5460'};
        padding: 1rem 1.5rem;
        border-radius: 10px;
        box-shadow: 0 4px 15px rgba(0,0,0,0.1);
        z-index: 9999;
        animation: slideInRight 0.3s ease-out;
        max-width: 300px;
    `;
    
    // Add to page
    document.body.appendChild(notification);
    
    // Remove after 3 seconds
    setTimeout(() => {
        notification.style.animation = 'slideOutRight 0.3s ease-out';
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }, 3000);
}

// Update distance displays throughout the app
function updateDistanceDisplays(unit) {
    // This would update distance displays in other parts of the app
    console.log(`Distance unit changed to: ${unit}`);
}

// Update time displays throughout the app
function updateTimeDisplays(format) {
    // This would update time displays in other parts of the app
    console.log(`Time format changed to: ${format}`);
}

// Update distance options based on selected unit
function updateDistanceOptions(unit) {
    const maxDistanceSelect = document.getElementById('maxDistance');
    if (!maxDistanceSelect) return;
    
    const currentValue = maxDistanceSelect.value;
    const options = maxDistanceSelect.options;
    
    if (unit === 'km') {
        // Convert miles to km and update options
        const kmOptions = [
            { value: '1', text: '1 km' },
            { value: '5', text: '5 km' },
            { value: '10', text: '10 km' },
            { value: '25', text: '25 km' },
            { value: '50', text: '50 km' },
            { value: '100', text: '100 km' },
            { value: 'global', text: 'Global' }
        ];
        
        options.length = 0;
        kmOptions.forEach(option => {
            const newOption = new Option(option.text, option.value);
            options.add(newOption);
        });
    } else {
        // Convert km to miles and update options
        const mileOptions = [
            { value: '1', text: '1 mile' },
            { value: '5', text: '5 miles' },
            { value: '10', text: '10 miles' },
            { value: '25', text: '25 miles' },
            { value: '50', text: '50 miles' },
            { value: '100', text: '100 miles' },
            { value: 'global', text: 'Global' }
        ];
        
        options.length = 0;
        mileOptions.forEach(option => {
            const newOption = new Option(option.text, option.value);
            options.add(newOption);
        });
    }
    
    // Try to maintain similar distance value
    if (currentValue !== 'global') {
        maxDistanceSelect.value = currentValue;
    }
    
    saveSetting('distanceUnit', unit);
}

// Add CSS animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOutRight {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(100%);
            opacity: 0;
        }
    }
    
    @keyframes slideOut {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(-100%);
            opacity: 0;
        }
    }
    
    .notification-content {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    
    .notification-content i {
        font-size: 1.2rem;
    }
`;
document.head.appendChild(style);

// Load settings when page loads
loadSettings(); 