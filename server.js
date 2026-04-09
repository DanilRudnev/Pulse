const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const initSqlJs = require("sql.js");
const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const PORT = process.env.PORT || 3000;
const ADMIN_CODE = "ADMIN-0000";
const DB_PATH = path.join(__dirname, "pulse.db");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const uploadsDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir);
app.use("/uploads", express.static(uploadsDir));

const upload = multer({
  storage: multer.diskStorage({
    destination: (_, __, cb) => cb(null, uploadsDir),
    filename: (_, file, cb) => cb(null, uuidv4() + path.extname(file.originalname)),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    const ok = /jpeg|jpg|png|gif|webp/.test(path.extname(file.originalname).toLowerCase());
    cb(ok ? null : new Error("Only images"), ok);
  },
});

let db;
const onlineUsers = new Map();

function saveDb() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

setInterval(() => { if (db) saveDb(); }, 10000);

function run(sql, params = []) { db.run(sql, params); saveDb(); }

function get(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  if (stmt.step()) { const r = stmt.getAsObject(); stmt.free(); return r; }
  stmt.free();
  return null;
}

function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

const chatKeyFn = (a, b) => [a, b].sort().join("_");
const genCode = () => {
  const c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let r = "";
  for (let i = 0; i < 8; i++) r += c[Math.floor(Math.random() * c.length)];
  return r;
};
const broadcastOnline = () => io.emit("online_users", [...onlineUsers.keys()]);
const userPublic = u => { if (!u) return null; const { password_hash, ...rest } = u; return rest; };

async function start() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    db = new SQL.Database(fs.readFileSync(DB_PATH));
  } else {
    db = new SQL.Database();
  }

  db.run(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, code TEXT UNIQUE NOT NULL,
    password_hash TEXT, photo TEXT, bio TEXT DEFAULT '',
    verified INTEGER DEFAULT 0, is_admin INTEGER DEFAULT 0,
    created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS friends (
    id TEXT PRIMARY KEY, from_id TEXT NOT NULL, to_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL,
    UNIQUE(from_id, to_id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY, chat_key TEXT NOT NULL, from_id TEXT NOT NULL,
    to_id TEXT NOT NULL, text TEXT NOT NULL, ts INTEGER NOT NULL, read INTEGER DEFAULT 0
  )`);
  db.run("CREATE INDEX IF NOT EXISTS idx_msg_chat ON messages(chat_key, ts)");
  db.run("CREATE INDEX IF NOT EXISTS idx_fr_users ON friends(from_id, to_id)");

  if (!get("SELECT id FROM users WHERE id = ?", ["admin-root"])) {
    run(`INSERT INTO users (id,name,code,photo,bio,verified,is_admin,created_at,last_seen)
      VALUES (?,?,?,NULL,'System Administrator',1,1,?,?)`,
      ["admin-root", "Admin", ADMIN_CODE, Date.now(), Date.now()]);
  }
  saveDb();

  // ═══ REST API ═══

  app.post("/api/register", (req, res) => {
    const { name, password } = req.body;
    if (!name || name.trim().length < 2) return res.status(400).json({ error: "Имя не менее 2 символов" });
    const id = uuidv4(), code = genCode(), hash = password ? bcrypt.hashSync(password, 10) : null, now = Date.now();
    try {
      run(`INSERT INTO users (id,name,code,password_hash,photo,bio,verified,is_admin,created_at,last_seen)
        VALUES (?,?,?,?,NULL,'',0,0,?,?)`, [id, name.trim(), code, hash, now, now]);
      res.json({ user: userPublic(get("SELECT * FROM users WHERE id = ?", [id])), code });
    } catch (e) { res.status(500).json({ error: "Ошибка регистрации" }); }
  });

  app.post("/api/login", (req, res) => {
    const { code, password } = req.body;
    if (!code) return res.status(400).json({ error: "Введите код" });
    const user = get("SELECT * FROM users WHERE code = ?", [code.trim().toUpperCase()]);
    if (!user) return res.status(401).json({ error: "Неверный код" });
    if (user.password_hash && password && !bcrypt.compareSync(password, user.password_hash))
      return res.status(401).json({ error: "Неверный пароль" });
    run("UPDATE users SET last_seen = ? WHERE id = ?", [Date.now(), user.id]);
    res.json({ user: userPublic(user) });
  });

  app.get("/api/users", (_, res) => res.json(all("SELECT * FROM users").map(userPublic)));

  app.get("/api/users/:id", (req, res) => {
    const u = get("SELECT * FROM users WHERE id = ?", [req.params.id]);
    u ? res.json(userPublic(u)) : res.status(404).json({ error: "Не найден" });
  });

  app.put("/api/users/:id", (req, res) => {
    const { name, bio, photo } = req.body;
    const u = get("SELECT * FROM users WHERE id = ?", [req.params.id]);
    if (!u) return res.status(404).json({ error: "Не найден" });
    run("UPDATE users SET name=?, bio=?, photo=? WHERE id=?",
      [name || u.name, bio ?? u.bio, photo ?? u.photo, u.id]);
    res.json(userPublic(get("SELECT * FROM users WHERE id = ?", [u.id])));
  });

  app.post("/api/upload-avatar", upload.single("avatar"), (req, res) => {
    if (!req.file) return res.status(400).json({ error: "Нет файла" });
    res.json({ url: `/uploads/${req.file.filename}` });
  });

  // ─── Friends ───
  app.get("/api/friends/:userId", (req, res) => {
    const uid = req.params.userId;
    const friends = all(
      `SELECT f.*, CASE WHEN f.from_id = ? THEN f.to_id ELSE f.from_id END as friend_id
       FROM friends f WHERE (f.from_id = ? OR f.to_id = ?) AND f.status = 'accepted'`,
      [uid, uid, uid]);
    const pending = all(
      `SELECT f.*, u.name as from_name, u.photo as from_photo, u.verified as from_verified
       FROM friends f JOIN users u ON u.id = f.from_id WHERE f.to_id = ? AND f.status = 'pending'`,
      [uid]);
    const sent = all(
      `SELECT f.*, u.name as to_name, u.photo as to_photo
       FROM friends f JOIN users u ON u.id = f.to_id WHERE f.from_id = ? AND f.status = 'pending'`,
      [uid]);
    res.json({ friends, pending, sent });
  });

  app.post("/api/friends/request", (req, res) => {
    const { fromId, toId } = req.body;
    if (fromId === toId) return res.status(400).json({ error: "Нельзя добавить себя" });
    if (get("SELECT * FROM friends WHERE (from_id=? AND to_id=?) OR (from_id=? AND to_id=?)",
      [fromId, toId, toId, fromId]))
      return res.status(400).json({ error: "Запрос уже существует" });
    run("INSERT INTO friends (id,from_id,to_id,status,created_at) VALUES (?,?,?,'pending',?)",
      [uuidv4(), fromId, toId, Date.now()]);
    const socks = onlineUsers.get(toId);
    if (socks) socks.forEach(sid => io.to(sid).emit("friend_request", { fromId }));
    res.json({ ok: true });
  });

  app.post("/api/friends/accept", (req, res) => {
    run("UPDATE friends SET status = 'accepted' WHERE id = ?", [req.body.friendshipId]);
    const f = get("SELECT * FROM friends WHERE id = ?", [req.body.friendshipId]);
    if (f) [f.from_id, f.to_id].forEach(uid => {
      const s = onlineUsers.get(uid);
      if (s) s.forEach(sid => io.to(sid).emit("friend_accepted", {}));
    });
    res.json({ ok: true });
  });

  app.post("/api/friends/decline", (req, res) => {
    run("DELETE FROM friends WHERE id = ?", [req.body.friendshipId]);
    res.json({ ok: true });
  });

  app.post("/api/friends/remove", (req, res) => {
    const { userId, friendId } = req.body;
    run("DELETE FROM friends WHERE (from_id=? AND to_id=?) OR (from_id=? AND to_id=?)",
      [userId, friendId, friendId, userId]);
    res.json({ ok: true });
  });

  // ─── Messages ───
  app.get("/api/messages/:chatKey", (req, res) => {
    res.json(all("SELECT * FROM messages WHERE chat_key = ? ORDER BY ts ASC", [req.params.chatKey]));
  });

  // ─── Admin ───
  app.post("/api/admin/verify", (req, res) => {
    run("UPDATE users SET verified = ? WHERE id = ?", [req.body.verified ? 1 : 0, req.body.userId]);
    res.json({ ok: true });
  });

  app.get("/api/admin/stats", (_, res) => {
    res.json({
      total: get("SELECT COUNT(*) as c FROM users").c,
      online: onlineUsers.size,
      verified: get("SELECT COUNT(*) as c FROM users WHERE verified = 1").c,
      totalMessages: get("SELECT COUNT(*) as c FROM messages").c,
    });
  });

  // ═══ SOCKET.IO ═══
  io.on("connection", (socket) => {
    let userId = null;

    socket.on("auth", id => {
      userId = id;
      if (!onlineUsers.has(id)) onlineUsers.set(id, new Set());
      onlineUsers.get(id).add(socket.id);
      run("UPDATE users SET last_seen = ? WHERE id = ?", [Date.now(), id]);
      broadcastOnline();
    });

    socket.on("send_message", data => {
      const { fromId, toId, text } = data;
      if (!text?.trim()) return;
      const msg = {
        id: uuidv4(), chat_key: chatKeyFn(fromId, toId),
        from_id: fromId, to_id: toId, text: text.trim(),
        ts: Date.now(), read: 0,
      };
      run("INSERT INTO messages (id,chat_key,from_id,to_id,text,ts,read) VALUES (?,?,?,?,?,?,?)",
        [msg.id, msg.chat_key, msg.from_id, msg.to_id, msg.text, msg.ts, msg.read]);
      [fromId, toId].forEach(uid => {
        const s = onlineUsers.get(uid);
        if (s) s.forEach(sid => io.to(sid).emit("new_message", msg));
      });
    });

    socket.on("typing", ({ fromId, toId }) => {
      const s = onlineUsers.get(toId);
      if (s) s.forEach(sid => io.to(sid).emit("user_typing", { userId: fromId }));
    });

    socket.on("mark_read", ({ chatKey, userId: uid }) => {
      run("UPDATE messages SET read = 1 WHERE chat_key = ? AND to_id = ? AND read = 0", [chatKey, uid]);
    });

    socket.on("disconnect", () => {
      if (userId && onlineUsers.has(userId)) {
        onlineUsers.get(userId).delete(socket.id);
        if (onlineUsers.get(userId).size === 0) {
          onlineUsers.delete(userId);
          run("UPDATE users SET last_seen = ? WHERE id = ?", [Date.now(), userId]);
        }
        broadcastOnline();
      }
    });
  });

  server.listen(PORT, () => {
    console.log(`\n  ⚡ Pulse Messenger запущен`);
    console.log(`  🌐 http://localhost:${PORT}`);
    console.log(`  🔑 Админ-код: ${ADMIN_CODE}\n`);
  });
}

start().catch(console.error);
