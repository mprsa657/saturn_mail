// --- Saturn Mail Client Engine ---

// 1. Safe LocalStorage Wrappers
function safeGetItem(key) {
    try {
        return localStorage.getItem(key);
    } catch (e) {
        console.warn("Storage read restricted by browser:", e);
        return null;
    }
}

function safeSetItem(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch (e) {
        console.warn("Storage write restricted by browser:", e);
    }
}

// 2. Data Retrieval Helper Functions
function getUsers() {
    const data = safeGetItem('saturn_users');
    return data ? JSON.parse(data) : ['team']; // 'team' is default admin user
}

function saveUsers(users) {
    safeSetItem('saturn_users', JSON.stringify(users));
}

function getEmails() {
    const data = safeGetItem('saturn_emails');
    return data ? JSON.parse(data) : [];
}

function saveEmails(emails) {
    safeSetItem('saturn_emails', JSON.stringify(emails));
}

// Seed Welcome Email for new users
function seedWelcomeEmail(username) {
    const emails = getEmails();
    const welcomeMail = {
        id: 'welcome_' + Math.random().toString(36).substring(2, 9),
        from: 'team@saturn.nova',
        to: `${username}@saturn.nova`,
        subject: '🪐 Welcome to Saturn Mail!',
        body: `Hello ${username}!\n\nWelcome to Saturn Mail. Your cosmic email box is successfully established. \n\nAll messages in Saturn Mail are securely routed through local browser storage, allowing you to test sending and receiving offline.\n\nHere's how to test your app:\n1. Log out of this account.\n2. Create a new user (e.g. "amit") using the same password "saturn234".\n3. Log back in as yourself ("${username}") and send a mail to "amit@saturn.nova".\n4. Log in as "amit" to find your message waiting in their inbox!\n\nHave a safe space travel!\n\nBest regards,\nThe Saturn Mail Team`,
        timestamp: new Date().toISOString(),
        read: false,
        starred: false,
        trash: false
    };
    emails.push(welcomeMail);
    saveEmails(emails);
}

// 3. UI State Variables
let currentUser = null;       // Currently logged-in username (without @saturn.com)
let activeFolder = 'inbox';   // 'inbox', 'sent', 'starred', 'trash'
let selectedEmailId = null;
let searchQuery = '';

// DOM Elements
const authScreen = document.getElementById('auth-screen');
const dashboardScreen = document.getElementById('dashboard-screen');
const authError = document.getElementById('auth-error');

const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const formLogin = document.getElementById('form-login');
const formRegister = document.getElementById('form-register');

const loginUsername = document.getElementById('login-username');
const registerUsername = document.getElementById('register-username');

const activeUserDisplay = document.getElementById('active-user-display');
const currentFolderTitle = document.getElementById('current-folder-title');
const emailCountTag = document.getElementById('email-count-tag');
const emailListContainer = document.getElementById('email-list-container');

const viewerEmptyState = document.getElementById('viewer-empty-state');
const viewerContent = document.getElementById('viewer-content');
const viewSubject = document.getElementById('view-subject');
const viewFrom = document.getElementById('view-from');
const viewTo = document.getElementById('view-to');
const viewDate = document.getElementById('view-date');
const viewBody = document.getElementById('view-body');

// Buttons
const btnCompose = document.getElementById('btn-compose');
const btnLogout = document.getElementById('btn-logout');
const btnViewerStar = document.getElementById('btn-viewer-star');
const btnViewerDelete = document.getElementById('btn-viewer-delete');

// Compose Modal Elements
const composeModal = document.getElementById('compose-modal');
const btnCloseCompose = document.getElementById('btn-close-compose');
const btnDiscard = document.getElementById('btn-discard');
const formCompose = document.getElementById('form-compose');
const composeTo = document.getElementById('compose-to');
const composeSubject = document.getElementById('compose-subject');
const composeBody = document.getElementById('compose-body');
const composeError = document.getElementById('compose-error');
const searchInput = document.getElementById('search-input');

// --- ================= USER AUTHENTICATION ================= ---

// Switch Auth Tabs
tabLogin.addEventListener('click', () => {
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    formLogin.classList.remove('hidden');
    formRegister.classList.add('hidden');
    authError.classList.add('hidden');
});

tabRegister.addEventListener('click', () => {
    tabRegister.classList.add('active');
    tabLogin.classList.remove('active');
    formRegister.classList.remove('hidden');
    formLogin.classList.add('hidden');
    authError.classList.add('hidden');
});

// Handle Registration
formRegister.addEventListener('submit', (e) => {
    e.preventDefault();
    authError.classList.add('hidden');

    let username = registerUsername.value.trim().toLowerCase();
    
    // Validate username (letters/numbers/underscores only)
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        showAuthError("Username can only contain letters, numbers, and underscores.");
        return;
    }

    const users = getUsers();
    if (users.includes(username)) {
        showAuthError(`Username '${username}@saturn.nova' is already registered.`);
        return;
    }

    // Save User
    users.push(username);
    saveUsers(users);

    // Seed Welcome Email
    seedWelcomeEmail(username);

    // Log In
    loginUser(username);
    registerUsername.value = '';
});

// Handle Login
formLogin.addEventListener('submit', (e) => {
    e.preventDefault();
    authError.classList.add('hidden');

    let username = loginUsername.value.trim().toLowerCase();
    const password = document.getElementById('login-password').value;

    const users = getUsers();
    if (!users.includes(username)) {
        showAuthError(`Username '${username}@saturn.nova' does not exist.`);
        return;
    }

    if (password !== 'saturn234') {
        showAuthError("Incorrect password. Please use 'saturn234'.");
        return;
    }

    loginUser(username);
    loginUsername.value = '';
});

function showAuthError(msg) {
    authError.textContent = msg;
    authError.classList.remove('hidden');
}

function loginUser(username) {
    currentUser = username;
    safeSetItem('saturn_current_user', username);
    
    // Switch Screen
    authScreen.classList.add('hidden');
    dashboardScreen.classList.remove('hidden');
    activeUserDisplay.textContent = `${username}@saturn.nova`;
    
    activeFolder = 'inbox';
    selectedEmailId = null;
    searchQuery = '';
    searchInput.value = '';
    
    updateActiveNavHighlight();
    loadMailDashboard();
}

// Log Out
btnLogout.addEventListener('click', () => {
    currentUser = null;
    localStorage.removeItem('saturn_current_user');
    
    authScreen.classList.remove('hidden');
    dashboardScreen.classList.add('hidden');
    
    // Clear forms
    formLogin.reset();
    formRegister.reset();
    document.getElementById('login-password').value = 'saturn234';
});


// --- ================= MAIL FLOW CONTROLLER ================= ---

function loadMailDashboard() {
    renderFoldersCount();
    renderEmailList();
    renderEmailViewer();
}

// Update Badges Count on Sidebar
function renderFoldersCount() {
    const emails = getEmails();
    const userEmail = `${currentUser}@saturn.nova`;
    
    // Inbox unread count
    const unreadInbox = emails.filter(e => e.to === userEmail && !e.read && !e.trash).length;
    const badgeInbox = document.getElementById('badge-inbox');
    if (unreadInbox > 0) {
        badgeInbox.textContent = unreadInbox;
        badgeInbox.classList.remove('hidden');
    } else {
        badgeInbox.classList.add('hidden');
    }

    // Starred count
    const starredCount = emails.filter(e => (e.from === userEmail || e.to === userEmail) && e.starred && !e.trash).length;
    const badgeStarred = document.getElementById('badge-starred');
    if (starredCount > 0) {
        badgeStarred.textContent = starredCount;
        badgeStarred.classList.remove('hidden');
    } else {
        badgeStarred.classList.add('hidden');
    }
}

// Render Email list inside Middle Panel
function renderEmailList() {
    emailListContainer.innerHTML = '';
    const emails = getEmails();
    const userEmail = `${currentUser}@saturn.nova`;

    // 1. Filter based on active folder
    let filtered = [];
    if (activeFolder === 'inbox') {
        filtered = emails.filter(e => e.to === userEmail && !e.trash);
    } else if (activeFolder === 'sent') {
        filtered = emails.filter(e => e.from === userEmail && !e.trash);
    } else if (activeFolder === 'starred') {
        filtered = emails.filter(e => (e.from === userEmail || e.to === userEmail) && e.starred && !e.trash);
    } else if (activeFolder === 'trash') {
        filtered = emails.filter(e => (e.from === userEmail || e.to === userEmail) && e.trash);
    }

    // 2. Filter based on search query
    if (searchQuery) {
        const query = searchQuery.toLowerCase();
        filtered = filtered.filter(e => 
            e.from.toLowerCase().includes(query) || 
            e.to.toLowerCase().includes(query) || 
            e.subject.toLowerCase().includes(query) || 
            e.body.toLowerCase().includes(query)
        );
    }

    // 3. Sort by date (newest first)
    filtered.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    // Update Counter Tag
    currentFolderTitle.textContent = activeFolder;
    emailCountTag.textContent = `${filtered.length} message${filtered.length === 1 ? '' : 's'}`;

    if (filtered.length === 0) {
        emailListContainer.innerHTML = `
            <div class="empty-list-message">
                <span class="empty-list-icon">📭</span>
                <p>No messages found in ${activeFolder}.</p>
            </div>
        `;
        return;
    }

    // 4. Render Email Cards
    filtered.forEach(email => {
        const isUnread = (activeFolder === 'inbox' && !email.read);
        const card = document.createElement('div');
        card.className = `email-item ${isUnread ? 'unread' : ''} ${email.id === selectedEmailId ? 'active' : ''}`;
        
        // Format Date
        const dateObj = new Date(email.timestamp);
        let timeStr = dateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        
        // Show timestamp if today
        if (dateObj.toDateString() === new Date().toDateString()) {
            timeStr = dateObj.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
        }

        const displaySender = activeFolder === 'sent' ? `To: ${email.to.split('@')[0]}` : email.from.split('@')[0];

        card.innerHTML = `
            <div class="email-item-header">
                <span class="item-sender">${displaySender}</span>
                <span class="item-date">${timeStr}</span>
            </div>
            <div class="item-subject-row">
                <button class="item-star-btn ${email.starred ? 'starred' : ''}">★</button>
                <span class="item-subject">${email.subject || '(No Subject)'}</span>
            </div>
            <div class="item-snippet">${email.body || '(Empty body)'}</div>
        `;

        // Star toggle click event
        card.querySelector('.item-star-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleEmailStar(email.id);
        });

        // Email select click event
        card.addEventListener('click', () => {
            selectEmail(email.id);
        });

        emailListContainer.appendChild(card);
    });
}

// Select email and update viewer
function selectEmail(id) {
    selectedEmailId = id;
    
    // Mark as read in storage
    const emails = getEmails();
    const idx = emails.findIndex(e => e.id === id);
    if (idx !== -1 && emails[idx].to === `${currentUser}@saturn.nova` && !emails[idx].read) {
        emails[idx].read = true;
        saveEmails(emails);
    }

    loadMailDashboard();
}

// Render selected email inside viewer
function renderEmailViewer() {
    if (!selectedEmailId) {
        viewerEmptyState.classList.remove('hidden');
        viewerContent.classList.add('hidden');
        return;
    }

    const emails = getEmails();
    const email = emails.find(e => e.id === selectedEmailId);

    if (!email) {
        selectedEmailId = null;
        viewerEmptyState.classList.remove('hidden');
        viewerContent.classList.add('hidden');
        return;
    }

    viewerEmptyState.classList.add('hidden');
    viewerContent.classList.remove('hidden');

    viewSubject.textContent = email.subject || '(No Subject)';
    viewFrom.textContent = email.from;
    viewTo.textContent = email.to;
    viewBody.textContent = email.body;
    
    const dateObj = new Date(email.timestamp);
    viewDate.textContent = dateObj.toLocaleString(undefined, { 
        dateStyle: 'medium', 
        timeStyle: 'short' 
    });

    // Toggle Action text
    btnViewerStar.textContent = email.starred ? '⭐ Unstar' : '☆ Star';
    btnViewerDelete.textContent = email.trash ? '🗑️ Delete Permanently' : '🗑️ Delete';
}

// Star action
function toggleEmailStar(id) {
    const emails = getEmails();
    const idx = emails.findIndex(e => e.id === id);
    if (idx !== -1) {
        emails[idx].starred = !emails[idx].starred;
        saveEmails(emails);
        loadMailDashboard();
    }
}

// Viewer Star Button binding
btnViewerStar.addEventListener('click', () => {
    if (selectedEmailId) toggleEmailStar(selectedEmailId);
});

// Delete action
btnViewerDelete.addEventListener('click', () => {
    if (!selectedEmailId) return;

    const emails = getEmails();
    const idx = emails.findIndex(e => e.id === selectedEmailId);
    
    if (idx !== -1) {
        if (!emails[idx].trash) {
            // Move to Trash
            emails[idx].trash = true;
            saveEmails(emails);
        } else {
            // Delete Permanently if already in Trash
            emails.splice(idx, 1);
            saveEmails(emails);
        }
        selectedEmailId = null;
        loadMailDashboard();
    }
});


// --- ================= COMPOSE MAIL WORKFLOW ================= ---

// Compose Modal Toggle
btnCompose.addEventListener('click', () => {
    composeError.classList.add('hidden');
    formCompose.reset();
    composeModal.classList.remove('hidden');
});

btnCloseCompose.addEventListener('click', () => {
    composeModal.classList.add('hidden');
});

btnDiscard.addEventListener('click', () => {
    composeModal.classList.add('hidden');
});

// Compose Mail Submit
formCompose.addEventListener('submit', (e) => {
    e.preventDefault();
    composeError.classList.add('hidden');

    let toValue = composeTo.value.trim().toLowerCase();
    
    // Format recipient
    let recipientUsername = toValue;
    if (toValue.endsWith('@saturn.nova')) {
        recipientUsername = toValue.substring(0, toValue.length - 12);
    }
    
    const users = getUsers();
    if (!users.includes(recipientUsername)) {
        composeError.textContent = `fatal: recipient '${recipientUsername}@saturn.nova' does not exist. Make sure the user is registered first!`;
        composeError.classList.remove('hidden');
        return;
    }

    // Create Email Object
    const emails = getEmails();
    const newMail = {
        id: 'mail_' + Math.random().toString(36).substring(2, 9),
        from: `${currentUser}@saturn.nova`,
        to: `${recipientUsername}@saturn.nova`,
        subject: composeSubject.value.trim() || '(No Subject)',
        body: composeBody.value,
        timestamp: new Date().toISOString(),
        read: false,
        starred: false,
        trash: false
    };

    emails.push(newMail);
    saveEmails(emails);

    // Close Modal and Refresh
    composeModal.classList.add('hidden');
    loadMailDashboard();
});


// --- ================= UI EVENT BINDINGS ================= ---

// Folder Navigation click handlers
document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        item.classList.add('active');
        
        activeFolder = item.dataset.folder;
        selectedEmailId = null; // Reset selection
        loadMailDashboard();
    });
});

function updateActiveNavHighlight() {
    document.querySelectorAll('.nav-item').forEach(n => {
        n.classList.remove('active');
        if (n.dataset.folder === activeFolder) {
            n.classList.add('active');
        }
    });
}

// Live Search trigger
searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderEmailList();
});


// --- ================= APPLICATION BOOTSTRAP ================= ---
function initApp() {
    // Check if user is already logged in (persistence)
    const loggedUser = safeGetItem('saturn_current_user');
    
    if (loggedUser) {
        loginUser(loggedUser);
    } else {
        authScreen.classList.remove('hidden');
        dashboardScreen.classList.add('hidden');
    }
}

window.addEventListener('DOMContentLoaded', initApp);
