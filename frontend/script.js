const BACKEND_URL = 'https://ТВОЙ_ПРОЕКТ.vercel.app'; // ЗАМЕНИ!

let currentUser = null;
let isAdminMode = false;

// --- УТИЛИТЫ ---
const $ = (sel) => document.querySelector(sel);
const modal = $('#modal-overlay');

function showModal(html) {
    $('#modal-content').innerHTML = html;
    modal.classList.add('active');
}
function closeModal() { modal.classList.remove('active'); }

// --- АУТЕНТИФИКАЦИЯ ---
$('#show-login').addEventListener('click', () => {
    showModal(`
        <h2>Вход</h2>
        <input type="text" id="login-username" placeholder="Ник">
        <input type="password" id="login-password" placeholder="Пароль">
        <button id="login-submit">Войти</button>
        <button onclick="closeModal()" style="background:#555; margin-top:10px;">Отмена</button>
    `);
    $('#login-submit').addEventListener('click', async () => {
        const username = $('#login-username').value;
        const password = $('#login-password').value;
        const res = await fetch(`${BACKEND_URL}/api/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();
        if (res.ok) {
            currentUser = data;
            localStorage.setItem('osint_user', JSON.stringify(data));
            updateUI();
            closeModal();
        } else {
            alert(data.error);
        }
    });
});

$('#show-register').addEventListener('click', () => {
    showModal(`
        <h2>Регистрация</h2>
        <input type="text" id="reg-username" placeholder="Ник">
        <input type="password" id="reg-password" placeholder="Пароль">
        <button id="reg-submit">Создать аккаунт</button>
        <button onclick="closeModal()" style="background:#555; margin-top:10px;">Отмена</button>
    `);
    $('#reg-submit').addEventListener('click', async () => {
        const username = $('#reg-username').value;
        const password = $('#reg-password').value;
        const res = await fetch(`${BACKEND_URL}/api/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();
        if (res.ok) {
            alert('Аккаунт создан! Теперь войдите.');
            closeModal();
        } else {
            alert(data.error);
        }
    });
});

$('#logout-btn').addEventListener('click', () => {
    currentUser = null;
    localStorage.removeItem('osint_user');
    updateUI();
});

// --- UI ЛОГИКА ---
function updateUI() {
    if (currentUser) {
        $('#auth-buttons').style.display = 'none';
        $('#user-info').style.display = 'block';
        $('#username-display').textContent = currentUser.username;
        $('#role-display').textContent = `(${currentUser.role})`;
        
        // Показываем кнопку создания темы для привилегированных ролей
        if (['admin', 'web_dev', 'osinter'].includes(currentUser.role)) {
            $('#create-topic-section').style.display = 'block';
        } else {
            $('#create-topic-section').style.display = 'none';
        }
        
        // Админ-панель
        if (currentUser.role === 'admin') {
            $('#admin-panel').style.display = 'block';
            loadAdminPanel();
        } else {
            $('#admin-panel').style.display = 'none';
        }
    } else {
        $('#auth-buttons').style.display = 'block';
        $('#user-info').style.display = 'none';
        $('#create-topic-section').style.display = 'none';
        $('#admin-panel').style.display = 'none';
    }
    loadTopics();
}

async function loadTopics() {
    const res = await fetch(`${BACKEND_URL}/api/topics`);
    const topics = await res.json();
    const container = $('#topics-list');
    container.innerHTML = '';
    topics.forEach(topic => {
        const card = document.createElement('div');
        card.className = 'topic-card';
        card.innerHTML = `
            <h3>${topic.title}</h3>
            <p>${topic.content}</p>
            <small>Автор: ${topic.author_name || 'Неизвестен'}</small>
            <div class="reactions">
                <button class="reaction-btn" onclick="react(${topic.id}, 'like')">👍 ${topic.reaction_count}</button>
            </div>
        `;
        container.appendChild(card);
    });
}

window.react = async (topicId, type) => {
    if (!currentUser || currentUser.role !== 'user') return alert('Только пользователи могут ставить реакции');
    await fetch(`${BACKEND_URL}/api/reactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topicId, userId: currentUser.id, reactionType: type })
    });
    loadTopics();
};

$('#create-topic-btn').addEventListener('click', async () => {
    const title = $('#topic-title').value;
    const content = $('#topic-content').value;
    await fetch(`${BACKEND_URL}/api/topics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content, userId: currentUser.id })
    });
    $('#topic-title').value = '';
    $('#topic-content').value = '';
    loadTopics();
});

// --- АДМИН-ПАНЕЛЬ ---
async function loadAdminPanel() {
    const res = await fetch(`${BACKEND_URL}/api/admin/users?adminPassword=132333`);
    const users = await res.json();
    const container = $('#admin-users-list');
    container.innerHTML = '';
    users.forEach(u => {
        const div = document.createElement('div');
        div.className = 'topic-card';
        div.innerHTML = `
            <p><b>${u.username}</b> (Роль: ${u.role}) ${u.is_banned ? '🚫' : ''}</p>
            <select onchange="changeRole(${u.id}, this.value)">
                <option value="user" ${u.role==='user'?'selected':''}>Юзер</option>
                <option value="admin" ${u.role==='admin'?'selected':''}>Админ</option>
                <option value="web_dev" ${u.role==='web_dev'?'selected':''}>Веб. Разработчик</option>
                <option value="osinter" ${u.role==='osinter'?'selected':''}>Осинтер</option>
            </select>
            <button onclick="toggleBan(${u.id}, ${!u.is_banned})" style="background:${u.is_banned?'#4CAF50':'#d32f2f'}">
                ${u.is_banned ? 'Разбанить' : 'Забанить'}
            </button>
        `;
        container.appendChild(div);
    });
}

window.changeRole = async (userId, newRole) => {
    await fetch(`${BACKEND_URL}/api/admin/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminPassword: '132333', targetUserId: userId, newRole })
    });
    loadAdminPanel();
};

window.toggleBan = async (userId, isBanned) => {
    await fetch(`${BACKEND_URL}/api/admin/ban`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminPassword: '132333', targetUserId: userId, isBanned })
    });
    loadAdminPanel();
};

// --- ИНИЦИАЛИЗАЦИЯ ---
const savedUser = localStorage.getItem('osint_user');
if (savedUser) {
    currentUser = JSON.parse(savedUser);
}
updateUI();