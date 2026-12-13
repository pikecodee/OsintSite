const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Подключение к Vercel Postgres. Переменная DATABASE_URL берется из окружения.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// --- API ЭНДПОИНТЫ ---

// Регистрация
app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;
    try {
        // ВНИМАНИЕ: В реальном проекте пароль нужно хешировать!
        const result = await pool.query(
            'INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username, role',
            [username, password] 
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: 'Ошибка регистрации. Возможно, ник занят.' });
    }
});

// Вход
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const result = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
        if (result.rows.length === 0) return res.status(401).json({ error: 'Неверный ник или пароль' });
        
        const user = result.rows[0];
        if (user.is_banned) return res.status(403).json({ error: 'Вы забанены' });
        // В реальном проекте здесь нужно сравнивать хеши паролей!
        if (user.password_hash !== password) return res.status(401).json({ error: 'Неверный ник или пароль' });
        
        res.json({ id: user.id, username: user.username, role: user.role });
    } catch (err) {
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

// Получить все темы
app.get('/api/topics', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT t.*, u.username as author_name,
                   (SELECT COUNT(*) FROM reactions r WHERE r.topic_id = t.id) as reaction_count
            FROM topics t
            LEFT JOIN users u ON t.author_id = u.id
            ORDER BY t.created_at DESC
        `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: 'Ошибка загрузки тем' });
    }
});

// Создать тему (только для админов, разработчиков, осинтеров)
app.post('/api/topics', async (req, res) => {
    const { title, content, userId } = req.body;
    try {
        const userRes = await pool.query('SELECT role FROM users WHERE id = $1', [userId]);
        const role = userRes.rows[0]?.role;
        
        if (!['admin', 'web_dev', 'osinter'].includes(role)) {
            return res.status(403).json({ error: 'Нет прав на создание темы' });
        }
        
        const result = await pool.query(
            'INSERT INTO topics (title, content, author_id) VALUES ($1, $2, $3) RETURNING *',
            [title, content, userId]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: 'Ошибка создания темы' });
    }
});

// Поставить реакцию (только для юзеров)
app.post('/api/reactions', async (req, res) => {
    const { topicId, userId, reactionType } = req.body;
    try {
        const userRes = await pool.query('SELECT role FROM users WHERE id = $1', [userId]);
        if (userRes.rows[0]?.role !== 'user') {
            return res.status(403).json({ error: 'Только пользователи могут ставить реакции' });
        }
        
        await pool.query(
            'INSERT INTO reactions (topic_id, user_id, reaction_type) VALUES ($1, $2, $3) ON CONFLICT (topic_id, user_id) DO UPDATE SET reaction_type = $3',
            [topicId, userId, reactionType]
        );
        res.status(200).json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Ошибка реакции' });
    }
});

// Админ: Получить всех пользователей
app.get('/api/admin/users', async (req, res) => {
    const { adminId, adminPassword } = req.query;
    if (adminPassword !== '132333') return res.status(403).json({ error: 'Неверный пароль' });
    // (В реальном проекте нужно проверять роль adminId)
    
    const result = await pool.query('SELECT id, username, role, is_banned FROM users');
    res.json(result.rows);
});

// Админ: Изменить роль
app.put('/api/admin/role', async (req, res) => {
    const { adminPassword, targetUserId, newRole } = req.body;
    if (adminPassword !== '132333') return res.status(403).json({ error: 'Неверный пароль' });
    
    await pool.query('UPDATE users SET role = $1 WHERE id = $2', [newRole, targetUserId]);
    res.json({ success: true });
});

// Админ: Забанить/Разбанить
app.put('/api/admin/ban', async (req, res) => {
    const { adminPassword, targetUserId, isBanned } = req.body;
    if (adminPassword !== '132333') return res.status(403).json({ error: 'Неверный пароль' });
    
    await pool.query('UPDATE users SET is_banned = $1 WHERE id = $2', [isBanned, targetUserId]);
    res.json({ success: true });
});

module.exports = app;