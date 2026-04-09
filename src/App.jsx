import { useState, useEffect, useRef, useCallback } from "react";

const ADMIN_CODE = "ADMIN-0000";

// ─── helpers ───
const uid = () => Math.random().toString(36).slice(2, 10);
const now = () => Date.now();
const fmt = (ts) => {
  const d = new Date(ts);
  const h = d.getHours().toString().padStart(2, "0");
  const m = d.getMinutes().toString().padStart(2, "0");
  return `${h}:${m}`;
};
const dayKey = () => new Date().toISOString().slice(0, 10);
const hashAvatar = (name) => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffffff;
  return `hsl(${h % 360}, 55%, 55%)`;
};

const generateCode = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = "";
  for (let i = 0; i < 8; i++) c += chars[Math.floor(Math.random() * chars.length)];
  return c;
};

// ─── storage wrapper ───
const S = {
  async get(k) { try { const r = await window.storage.get(k); return r ? JSON.parse(r.value) : null; } catch { return null; } },
  async set(k, v) { try { await window.storage.set(k, JSON.stringify(v)); } catch {} },
  async getS(k) { try { const r = await window.storage.get(k, true); return r ? JSON.parse(r.value) : null; } catch { return null; } },
  async setS(k, v) { try { await window.storage.set(k, JSON.stringify(v), true); } catch {} },
  async listS(p) { try { const r = await window.storage.list(p, true); return r?.keys || []; } catch { return []; } },
};

// ─── Icons ───
const Icon = ({ type, size = 20 }) => {
  const s = { width: size, height: size, fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" };
  const paths = {
    send: <><path d="M22 2L11 13"/><path d="M22 2L15 22L11 13L2 9L22 2Z"/></>,
    search: <><circle cx="11" cy="11" r="8"/><path d="M21 21L16.65 16.65"/></>,
    user: <><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 008.92 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 8.92a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></>,
    back: <><path d="M19 12H5"/><path d="M12 19L5 12L12 5"/></>,
    plus: <><path d="M12 5v14"/><path d="M5 12h14"/></>,
    check: <><path d="M20 6L9 17L4 12"/></>,
    shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>,
    chat: <><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></>,
    logout: <><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></>,
    users: <><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></>,
    edit: <><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></>,
    verified: <><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/></>,
    copy: <><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></>,
    image: <><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></>,
  };
  return <svg viewBox="0 0 24 24" style={s}>{paths[type]}</svg>;
};

// ─── Styles ───
const font = `'DM Sans', 'Segoe UI', sans-serif`;
const fontMono = `'JetBrains Mono', 'Fira Code', monospace`;

const theme = {
  bg: "#0a0a0f",
  surface: "#12121a",
  card: "#1a1a26",
  cardHover: "#22222f",
  border: "#2a2a3a",
  borderLight: "#3a3a4f",
  text: "#e8e8f0",
  textMuted: "#8888a0",
  textDim: "#5555688",
  accent: "#6c5ce7",
  accentLight: "#a29bfe",
  accentDark: "#5a4bd1",
  green: "#00d2a0",
  greenDark: "#00b38a",
  red: "#ff6b6b",
  orange: "#ffa94d",
  gradient: "linear-gradient(135deg, #6c5ce7 0%, #a29bfe 50%, #74b9ff 100%)",
  gradientBtn: "linear-gradient(135deg, #6c5ce7, #8b7cf6)",
};

const css = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700&family=JetBrains+Mono:wght@400;500&display=swap');

* { margin:0; padding:0; box-sizing:border-box; }
::-webkit-scrollbar { width:5px; }
::-webkit-scrollbar-track { background:transparent; }
::-webkit-scrollbar-thumb { background:${theme.border}; border-radius:4px; }
::-webkit-scrollbar-thumb:hover { background:${theme.borderLight}; }

@keyframes fadeIn { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
@keyframes slideIn { from{opacity:0;transform:translateX(-16px)} to{opacity:1;transform:translateX(0)} }
@keyframes pulse { 0%,100%{opacity:.6} 50%{opacity:1} }
@keyframes scaleIn { from{opacity:0;transform:scale(.95)} to{opacity:1;transform:scale(1)} }
@keyframes msgIn { from{opacity:0;transform:translateY(12px) scale(.97)} to{opacity:1;transform:translateY(0) scale(1)} }
@keyframes shimmer { 0%{background-position:-200%} 100%{background-position:200%} }
@keyframes glow { 0%,100%{box-shadow:0 0 20px rgba(108,92,231,.15)} 50%{box-shadow:0 0 40px rgba(108,92,231,.3)} }

body { background:${theme.bg}; font-family:${font}; color:${theme.text}; }

input, textarea {
  font-family:${font}; background:${theme.surface}; color:${theme.text};
  border:1.5px solid ${theme.border}; border-radius:12px; padding:12px 16px;
  font-size:14px; outline:none; transition:all .2s;
}
input:focus, textarea:focus { border-color:${theme.accent}; box-shadow:0 0 0 3px rgba(108,92,231,.15); }
input::placeholder, textarea::placeholder { color:${theme.textMuted}; }
textarea { resize:none; }

.btn {
  padding:10px 22px; border-radius:12px; border:none; cursor:pointer; font-family:${font};
  font-size:14px; font-weight:600; transition:all .2s; display:inline-flex; align-items:center; gap:8px;
}
.btn-primary { background:${theme.gradientBtn}; color:#fff; }
.btn-primary:hover { filter:brightness(1.1); transform:translateY(-1px); box-shadow:0 4px 20px rgba(108,92,231,.35); }
.btn-ghost { background:transparent; color:${theme.textMuted}; border:1.5px solid ${theme.border}; }
.btn-ghost:hover { border-color:${theme.accent}; color:${theme.text}; background:rgba(108,92,231,.08); }
.btn-danger { background:${theme.red}; color:#fff; }
.btn-danger:hover { filter:brightness(1.1); }
.btn-sm { padding:6px 14px; font-size:12px; border-radius:10px; }

.badge-verified {
  display:inline-flex; align-items:center; justify-content:center; width:18px; height:18px;
  background:${theme.gradientBtn}; border-radius:50%; margin-left:4px; flex-shrink:0;
}
`;

// ─── Avatar Component ───
const Avatar = ({ name, photo, size = 44, online }) => (
  <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
    {photo ? (
      <img src={photo} alt="" style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover" }} />
    ) : (
      <div style={{
        width: size, height: size, borderRadius: "50%", background: hashAvatar(name || "?"),
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: size * 0.4, fontWeight: 700, color: "#fff", textTransform: "uppercase",
      }}>
        {(name || "?")[0]}
      </div>
    )}
    {online && (
      <div style={{
        position: "absolute", bottom: 1, right: 1, width: 12, height: 12,
        background: theme.green, borderRadius: "50%", border: `2.5px solid ${theme.surface}`,
      }} />
    )}
  </div>
);

// ─── VerifiedBadge ───
const VerifiedBadge = () => (
  <span className="badge-verified"><Icon type="check" size={11} /></span>
);

// ═══════════════════════════════════════
// ─── MAIN APP ───
// ═══════════════════════════════════════
export default function App() {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(null);
  const [page, setPage] = useState("auth"); // auth | main
  const [allUsers, setAllUsers] = useState({});
  const pollRef = useRef(null);

  // boot: load current user from local state marker
  useEffect(() => {
    (async () => {
      const sess = await S.get("session");
      if (sess?.userId) {
        const u = await S.getS("user:" + sess.userId);
        if (u) { setUser(u); setPage("main"); }
      }
      setReady(true);
    })();
  }, []);

  // poll shared data
  const refreshUsers = useCallback(async () => {
    const keys = await S.listS("user:");
    const obj = {};
    for (const k of keys) {
      const u = await S.getS(k);
      if (u) obj[u.id] = u;
    }
    setAllUsers(obj);
    // update own online ts
    if (user) {
      const updated = { ...user, lastSeen: now() };
      await S.setS("user:" + user.id, updated);
    }
  }, [user]);

  useEffect(() => {
    if (page === "main" && user) {
      refreshUsers();
      pollRef.current = setInterval(refreshUsers, 4000);
      return () => clearInterval(pollRef.current);
    }
  }, [page, user, refreshUsers]);

  const login = async (u) => {
    setUser(u);
    await S.set("session", { userId: u.id });
    await S.setS("user:" + u.id, { ...u, lastSeen: now() });
    setPage("main");
  };

  const logout = async () => {
    if (user) {
      const updated = { ...user, lastSeen: now() - 600000 };
      await S.setS("user:" + user.id, updated);
    }
    await S.set("session", null);
    setUser(null);
    setPage("auth");
  };

  if (!ready) return (
    <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: theme.bg }}>
      <style>{css}</style>
      <div style={{ textAlign: "center" }}>
        <div style={{ width: 48, height: 48, border: `3px solid ${theme.border}`, borderTopColor: theme.accent, borderRadius: "50%", animation: "pulse 1s infinite", margin: "0 auto 16px" }} />
        <div style={{ color: theme.textMuted, fontSize: 14 }}>Загрузка...</div>
      </div>
    </div>
  );

  return (
    <div style={{ height: "100vh", background: theme.bg, overflow: "hidden" }}>
      <style>{css}</style>
      {page === "auth" ? (
        <AuthPage onLogin={login} allUsers={allUsers} />
      ) : (
        <MainApp user={user} setUser={async (u) => { setUser(u); await S.setS("user:" + u.id, u); }}
          allUsers={allUsers} refreshUsers={refreshUsers} logout={logout} />
      )}
    </div>
  );
}

// ═══════════════════════════════════════
// ─── AUTH PAGE ───
// ═══════════════════════════════════════
function AuthPage({ onLogin }) {
  const [mode, setMode] = useState("login"); // login | register
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [regResult, setRegResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (!name.trim() || name.trim().length < 2) { setError("Имя должно быть не менее 2 символов"); return; }
    setLoading(true);
    const inviteCode = generateCode();
    const id = uid();
    const newUser = {
      id, name: name.trim(), code: inviteCode, photo: null, bio: "",
      createdAt: now(), lastSeen: now(), verified: false, isAdmin: false,
    };
    await S.setS("user:" + id, newUser);
    await S.setS("code:" + inviteCode, { userId: id });
    setRegResult({ user: newUser, code: inviteCode });
    setLoading(false);
  };

  const handleLogin = async () => {
    if (!code.trim()) { setError("Введите код"); return; }
    setLoading(true);
    const trimmed = code.trim().toUpperCase();
    // admin
    if (trimmed === ADMIN_CODE) {
      const adminId = "admin-root";
      let admin = await S.getS("user:" + adminId);
      if (!admin) {
        admin = { id: adminId, name: "Admin", code: ADMIN_CODE, photo: null, bio: "System Administrator", createdAt: now(), lastSeen: now(), verified: true, isAdmin: true };
        await S.setS("user:" + adminId, admin);
      }
      admin.lastSeen = now();
      await S.setS("user:" + adminId, admin);
      setLoading(false);
      onLogin(admin);
      return;
    }
    const ref = await S.getS("code:" + trimmed);
    if (!ref) { setError("Неверный код"); setLoading(false); return; }
    const u = await S.getS("user:" + ref.userId);
    if (!u) { setError("Пользователь не найден"); setLoading(false); return; }
    u.lastSeen = now();
    setLoading(false);
    onLogin(u);
  };

  const loginAfterReg = () => { if (regResult) onLogin(regResult.user); };

  return (
    <div style={{
      height: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: `radial-gradient(ellipse at 30% 20%, rgba(108,92,231,.12) 0%, transparent 50%),
                   radial-gradient(ellipse at 70% 80%, rgba(116,185,255,.08) 0%, transparent 50%),
                   ${theme.bg}`,
    }}>
      <div style={{
        width: 420, maxWidth: "92vw", animation: "scaleIn .4s ease",
      }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <div style={{
            width: 64, height: 64, borderRadius: 20, background: theme.gradient,
            display: "flex", alignItems: "center", justifyContent: "center",
            margin: "0 auto 16px", boxShadow: "0 8px 32px rgba(108,92,231,.3)",
            animation: "glow 3s ease-in-out infinite",
          }}>
            <Icon type="chat" size={30} />
          </div>
          <h1 style={{ fontSize: 28, fontWeight: 700, background: theme.gradient, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Pulse
          </h1>
          <p style={{ color: theme.textMuted, fontSize: 14, marginTop: 4 }}>Защищённый мессенджер</p>
        </div>

        {/* Card */}
        <div style={{
          background: theme.surface, borderRadius: 20, border: `1px solid ${theme.border}`,
          padding: 32, backdropFilter: "blur(20px)",
        }}>
          {regResult ? (
            <div style={{ textAlign: "center", animation: "fadeIn .4s ease" }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>🎉</div>
              <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 8 }}>Добро пожаловать, {regResult.user.name}!</h2>
              <p style={{ color: theme.textMuted, fontSize: 13, marginBottom: 20 }}>Сохраните ваш код для входа:</p>
              <div style={{
                background: theme.bg, borderRadius: 14, padding: "16px 20px", fontFamily: fontMono,
                fontSize: 22, fontWeight: 600, letterSpacing: 4, color: theme.accentLight,
                border: `1.5px dashed ${theme.accent}`, marginBottom: 20, position: "relative",
              }}>
                {regResult.code}
                <button onClick={() => navigator.clipboard?.writeText(regResult.code)}
                  style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)",
                    background: "none", border: "none", color: theme.textMuted, cursor: "pointer", padding: 4 }}>
                  <Icon type="copy" size={16} />
                </button>
              </div>
              <p style={{ color: theme.red, fontSize: 12, marginBottom: 24 }}>⚠ Код нельзя восстановить! Сохраните его.</p>
              <button className="btn btn-primary" style={{ width: "100%", justifyContent: "center", padding: "14px" }}
                onClick={loginAfterReg}>
                Войти в мессенджер
              </button>
            </div>
          ) : (
            <>
              {/* Tabs */}
              <div style={{ display: "flex", gap: 4, marginBottom: 28, background: theme.bg, borderRadius: 12, padding: 4 }}>
                {[["login", "Вход"], ["register", "Регистрация"]].map(([m, l]) => (
                  <button key={m} onClick={() => { setMode(m); setError(""); }}
                    style={{
                      flex: 1, padding: "10px", borderRadius: 10, border: "none", cursor: "pointer",
                      fontFamily: font, fontSize: 14, fontWeight: 600, transition: "all .2s",
                      background: mode === m ? theme.gradientBtn : "transparent",
                      color: mode === m ? "#fff" : theme.textMuted,
                    }}>
                    {l}
                  </button>
                ))}
              </div>

              {mode === "login" ? (
                <div style={{ animation: "fadeIn .3s ease" }}>
                  <label style={{ fontSize: 13, color: theme.textMuted, marginBottom: 8, display: "block" }}>Код доступа</label>
                  <input value={code} onChange={e => { setCode(e.target.value); setError(""); }}
                    placeholder="Введите ваш код"
                    onKeyDown={e => e.key === "Enter" && handleLogin()}
                    style={{ width: "100%", marginBottom: 8, fontFamily: fontMono, letterSpacing: 2, fontSize: 16, textAlign: "center" }} />
                  {error && <p style={{ color: theme.red, fontSize: 12, marginBottom: 8 }}>{error}</p>}
                  <button className="btn btn-primary" style={{ width: "100%", justifyContent: "center", padding: "14px", marginTop: 12 }}
                    onClick={handleLogin} disabled={loading}>
                    {loading ? "Загрузка..." : "Войти"}
                  </button>
                </div>
              ) : (
                <div style={{ animation: "fadeIn .3s ease" }}>
                  <label style={{ fontSize: 13, color: theme.textMuted, marginBottom: 8, display: "block" }}>Ваше имя</label>
                  <input value={name} onChange={e => { setName(e.target.value); setError(""); }}
                    placeholder="Как вас зовут?"
                    onKeyDown={e => e.key === "Enter" && handleRegister()}
                    style={{ width: "100%", marginBottom: 8 }} />
                  {error && <p style={{ color: theme.red, fontSize: 12, marginBottom: 8 }}>{error}</p>}
                  <button className="btn btn-primary" style={{ width: "100%", justifyContent: "center", padding: "14px", marginTop: 12 }}
                    onClick={handleRegister} disabled={loading}>
                    {loading ? "Создание..." : "Получить код"}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <p style={{ textAlign: "center", color: theme.textMuted, fontSize: 11, marginTop: 20, opacity: .6 }}>
          Админ: код ADMIN-0000
        </p>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════
// ─── MAIN APP (after login) ───
// ═══════════════════════════════════════
function MainApp({ user, setUser, allUsers, refreshUsers, logout }) {
  const [view, setView] = useState("chats"); // chats | chat | profile | admin | editProfile | newChat
  const [activeChat, setActiveChat] = useState(null); // recipientId
  const [chats, setChats] = useState({});
  const [search, setSearch] = useState("");

  // load chats from storage
  const loadChats = useCallback(async () => {
    const keys = await S.listS("msg:");
    const myChats = {};
    for (const k of keys) {
      const parts = k.replace("msg:", "").split("_");
      if (parts.includes(user.id)) {
        const otherId = parts.find(p => p !== user.id);
        if (otherId) {
          const msgs = await S.getS(k);
          if (msgs) myChats[otherId] = { key: k, messages: msgs };
        }
      }
    }
    setChats(myChats);
  }, [user.id]);

  useEffect(() => { loadChats(); const iv = setInterval(loadChats, 3000); return () => clearInterval(iv); }, [loadChats]);

  const chatKey = (a, b) => "msg:" + [a, b].sort().join("_");

  const sendMessage = async (recipientId, text) => {
    const key = chatKey(user.id, recipientId);
    const existing = await S.getS(key) || [];
    existing.push({ id: uid(), from: user.id, text, ts: now() });
    await S.setS(key, existing);
    await loadChats();
  };

  const openChat = (userId) => { setActiveChat(userId); setView("chat"); };

  const isOnline = (u) => u && (now() - (u.lastSeen || 0)) < 30000;

  // sorted chat list
  const chatList = Object.entries(chats)
    .map(([uid, c]) => ({ uid, lastMsg: c.messages[c.messages.length - 1], messages: c.messages }))
    .sort((a, b) => (b.lastMsg?.ts || 0) - (a.lastMsg?.ts || 0));

  const otherUsers = Object.values(allUsers).filter(u => u.id !== user.id && !chats[u.id]);
  const filteredOthers = otherUsers.filter(u => u.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", background: theme.bg }}>
      {/* ── Header ── */}
      <div style={{
        padding: "14px 20px", display: "flex", alignItems: "center", gap: 12,
        borderBottom: `1px solid ${theme.border}`, background: theme.surface, flexShrink: 0,
      }}>
        {(view === "chat" || view === "editProfile") && (
          <button onClick={() => setView(view === "editProfile" ? "profile" : "chats")}
            style={{ background: "none", border: "none", color: theme.textMuted, cursor: "pointer", padding: 4 }}>
            <Icon type="back" size={22} />
          </button>
        )}
        <div style={{ flex: 1 }}>
          {view === "chat" && activeChat && allUsers[activeChat] ? (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Avatar name={allUsers[activeChat].name} photo={allUsers[activeChat].photo} size={34} online={isOnline(allUsers[activeChat])} />
              <div>
                <div style={{ display: "flex", alignItems: "center", fontSize: 15, fontWeight: 600 }}>
                  {allUsers[activeChat].name}
                  {allUsers[activeChat].verified && <VerifiedBadge />}
                </div>
                <div style={{ fontSize: 11, color: isOnline(allUsers[activeChat]) ? theme.green : theme.textMuted }}>
                  {isOnline(allUsers[activeChat]) ? "онлайн" : "офлайн"}
                </div>
              </div>
            </div>
          ) : (
            <h2 style={{
              fontSize: 20, fontWeight: 700,
              background: theme.gradient, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
            }}>
              {view === "admin" ? "Админ-панель" : view === "profile" ? "Профиль" : view === "editProfile" ? "Редактировать" : view === "newChat" ? "Новый чат" : "Pulse"}
            </h2>
          )}
        </div>
      </div>

      {/* ── Content ── */}
      <div style={{ flex: 1, overflow: "auto" }}>
        {view === "chats" && (
          <ChatList chats={chatList} allUsers={allUsers} user={user} isOnline={isOnline}
            openChat={openChat} onNewChat={() => setView("newChat")} />
        )}
        {view === "newChat" && (
          <NewChatView users={filteredOthers} search={search} setSearch={setSearch}
            isOnline={isOnline} openChat={(id) => { openChat(id); }} />
        )}
        {view === "chat" && activeChat && (
          <ChatView user={user} recipientId={activeChat} messages={chats[activeChat]?.messages || []}
            allUsers={allUsers} sendMessage={sendMessage} />
        )}
        {view === "profile" && (
          <ProfileView user={user} onEdit={() => setView("editProfile")} />
        )}
        {view === "editProfile" && (
          <EditProfileView user={user} setUser={setUser} onDone={() => setView("profile")} />
        )}
        {view === "admin" && user.isAdmin && (
          <AdminView allUsers={allUsers} isOnline={isOnline} refreshUsers={refreshUsers} />
        )}
      </div>

      {/* ── Bottom Nav ── */}
      {view !== "chat" && view !== "editProfile" && (
        <div style={{
          display: "flex", borderTop: `1px solid ${theme.border}`, background: theme.surface,
          padding: "8px 0 12px", flexShrink: 0,
        }}>
          {[
            { id: "chats", icon: "chat", label: "Чаты" },
            { id: "profile", icon: "user", label: "Профиль" },
            ...(user.isAdmin ? [{ id: "admin", icon: "shield", label: "Админ" }] : []),
          ].map(t => (
            <button key={t.id} onClick={() => setView(t.id)}
              style={{
                flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
                background: "none", border: "none", cursor: "pointer", padding: "6px 0",
                color: (view === t.id || (t.id === "chats" && view === "newChat")) ? theme.accent : theme.textMuted,
                transition: "color .2s",
              }}>
              <Icon type={t.icon} size={22} />
              <span style={{ fontSize: 11, fontWeight: 500 }}>{t.label}</span>
            </button>
          ))}
          <button onClick={logout}
            style={{
              flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
              background: "none", border: "none", cursor: "pointer", padding: "6px 0", color: theme.textMuted,
            }}>
            <Icon type="logout" size={22} />
            <span style={{ fontSize: 11, fontWeight: 500 }}>Выход</span>
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Chat List ───
function ChatList({ chats, allUsers, user, isOnline, openChat, onNewChat }) {
  return (
    <div style={{ padding: "12px" }}>
      <button onClick={onNewChat} className="btn btn-ghost" style={{ width: "100%", justifyContent: "center", marginBottom: 12, padding: "12px" }}>
        <Icon type="plus" size={18} /> Новый чат
      </button>
      {chats.length === 0 && (
        <div style={{ textAlign: "center", padding: "60px 20px", color: theme.textMuted }}>
          <div style={{ fontSize: 48, marginBottom: 12, opacity: .5 }}>💬</div>
          <p style={{ fontSize: 15, fontWeight: 500 }}>Пока нет чатов</p>
          <p style={{ fontSize: 13, marginTop: 4 }}>Начните общение!</p>
        </div>
      )}
      {chats.map(({ uid: recipientId, lastMsg, messages }, i) => {
        const other = allUsers[recipientId];
        if (!other) return null;
        const unread = messages.filter(m => m.from !== user.id).length;
        return (
          <div key={recipientId} onClick={() => openChat(recipientId)}
            style={{
              display: "flex", alignItems: "center", gap: 14, padding: "14px 16px",
              borderRadius: 16, cursor: "pointer", transition: "all .2s",
              background: "transparent", marginBottom: 2,
              animation: `slideIn .3s ease ${i * 0.05}s both`,
            }}
            onMouseEnter={e => e.currentTarget.style.background = theme.card}
            onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
            <Avatar name={other.name} photo={other.photo} size={50} online={isOnline(other)} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 3 }}>
                <div style={{ display: "flex", alignItems: "center", fontWeight: 600, fontSize: 15 }}>
                  {other.name}
                  {other.verified && <VerifiedBadge />}
                </div>
                <span style={{ fontSize: 11, color: theme.textMuted }}>{lastMsg ? fmt(lastMsg.ts) : ""}</span>
              </div>
              <div style={{
                fontSize: 13, color: theme.textMuted, overflow: "hidden",
                textOverflow: "ellipsis", whiteSpace: "nowrap",
              }}>
                {lastMsg ? (lastMsg.from === user.id ? "Вы: " : "") + lastMsg.text : ""}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── New Chat ───
function NewChatView({ users, search, setSearch, isOnline, openChat }) {
  return (
    <div style={{ padding: "12px" }}>
      <div style={{ position: "relative", marginBottom: 12 }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Поиск пользователей..."
          style={{ width: "100%", paddingLeft: 42 }} />
        <div style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: theme.textMuted }}>
          <Icon type="search" size={18} />
        </div>
      </div>
      {users.length === 0 && (
        <div style={{ textAlign: "center", padding: "40px 20px", color: theme.textMuted }}>
          <p style={{ fontSize: 14 }}>Нет пользователей</p>
        </div>
      )}
      {users.map((u, i) => (
        <div key={u.id} onClick={() => openChat(u.id)}
          style={{
            display: "flex", alignItems: "center", gap: 14, padding: "12px 16px",
            borderRadius: 14, cursor: "pointer", transition: "background .2s",
            animation: `fadeIn .3s ease ${i * 0.04}s both`,
          }}
          onMouseEnter={e => e.currentTarget.style.background = theme.card}
          onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
          <Avatar name={u.name} photo={u.photo} size={44} online={isOnline(u)} />
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", fontWeight: 600, fontSize: 14 }}>
              {u.name}{u.verified && <VerifiedBadge />}
            </div>
            <div style={{ fontSize: 12, color: theme.textMuted }}>{u.bio || "Нет описания"}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Chat View ───
function ChatView({ user, recipientId, messages, allUsers, sendMessage }) {
  const [text, setText] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length]);

  const send = () => {
    if (!text.trim()) return;
    sendMessage(recipientId, text.trim());
    setText("");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {/* Messages */}
      <div style={{ flex: 1, overflow: "auto", padding: "16px 12px" }}>
        {messages.length === 0 && (
          <div style={{ textAlign: "center", padding: "60px 20px", color: theme.textMuted }}>
            <p style={{ fontSize: 14 }}>Начните разговор! 👋</p>
          </div>
        )}
        {messages.map((msg, i) => {
          const mine = msg.from === user.id;
          const sender = allUsers[msg.from];
          return (
            <div key={msg.id || i} style={{
              display: "flex", justifyContent: mine ? "flex-end" : "flex-start",
              marginBottom: 6, animation: `msgIn .3s ease ${Math.min(i * 0.03, 0.3)}s both`,
            }}>
              <div style={{
                maxWidth: "75%", padding: "10px 16px", borderRadius: mine ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                background: mine ? theme.gradientBtn : theme.card,
                color: mine ? "#fff" : theme.text, fontSize: 14, lineHeight: 1.5,
                boxShadow: mine ? "0 2px 12px rgba(108,92,231,.2)" : "none",
              }}>
                {!mine && sender && (
                  <div style={{ fontSize: 11, fontWeight: 600, color: theme.accentLight, marginBottom: 2, display: "flex", alignItems: "center" }}>
                    {sender.name}{sender.verified && <VerifiedBadge />}
                  </div>
                )}
                <div>{msg.text}</div>
                <div style={{ fontSize: 10, marginTop: 4, opacity: .6, textAlign: "right" }}>{fmt(msg.ts)}</div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div style={{
        padding: "12px 12px 16px", borderTop: `1px solid ${theme.border}`,
        display: "flex", gap: 10, alignItems: "flex-end", background: theme.surface,
      }}>
        <textarea value={text} onChange={e => setText(e.target.value)}
          placeholder="Сообщение..."
          rows={1}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          style={{
            flex: 1, borderRadius: 16, padding: "12px 16px", maxHeight: 120,
            resize: "none", fontSize: 14, lineHeight: 1.4,
          }} />
        <button onClick={send}
          style={{
            width: 44, height: 44, borderRadius: 14, border: "none", cursor: "pointer",
            background: text.trim() ? theme.gradientBtn : theme.card,
            color: text.trim() ? "#fff" : theme.textMuted, display: "flex",
            alignItems: "center", justifyContent: "center", transition: "all .2s", flexShrink: 0,
          }}>
          <Icon type="send" size={20} />
        </button>
      </div>
    </div>
  );
}

// ─── Profile View ───
function ProfileView({ user, onEdit }) {
  return (
    <div style={{ padding: "24px 16px", animation: "fadeIn .4s ease" }}>
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <div style={{ position: "relative", display: "inline-block" }}>
          <Avatar name={user.name} photo={user.photo} size={96} />
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 4, marginTop: 16 }}>
          <h2 style={{ fontSize: 24, fontWeight: 700 }}>{user.name}</h2>
          {user.verified && <VerifiedBadge />}
        </div>
        <p style={{ color: theme.textMuted, fontSize: 14, marginTop: 4 }}>{user.bio || "Нет описания"}</p>
      </div>

      <div style={{ background: theme.surface, borderRadius: 16, border: `1px solid ${theme.border}`, padding: 20, marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <span style={{ color: theme.textMuted, fontSize: 13 }}>Код доступа</span>
          <span style={{ fontFamily: fontMono, fontSize: 14, color: theme.accentLight, letterSpacing: 2 }}>{user.code}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <span style={{ color: theme.textMuted, fontSize: 13 }}>Статус</span>
          <span style={{ fontSize: 13, color: user.verified ? theme.green : theme.textMuted }}>
            {user.verified ? "✓ Подтверждён" : "Не подтверждён"}
          </span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ color: theme.textMuted, fontSize: 13 }}>Регистрация</span>
          <span style={{ fontSize: 13, color: theme.textMuted }}>{new Date(user.createdAt).toLocaleDateString("ru")}</span>
        </div>
      </div>

      <button className="btn btn-ghost" style={{ width: "100%", justifyContent: "center", padding: "14px" }} onClick={onEdit}>
        <Icon type="edit" size={16} /> Редактировать профиль
      </button>
    </div>
  );
}

// ─── Edit Profile ───
function EditProfileView({ user, setUser, onDone }) {
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio || "");
  const [photoUrl, setPhotoUrl] = useState(user.photo || "");

  const save = async () => {
    const updated = { ...user, name: name.trim() || user.name, bio: bio.trim(), photo: photoUrl.trim() || null };
    await setUser(updated);
    onDone();
  };

  return (
    <div style={{ padding: "24px 16px", animation: "fadeIn .3s ease" }}>
      <div style={{ textAlign: "center", marginBottom: 28 }}>
        <Avatar name={name} photo={photoUrl || null} size={80} />
      </div>

      <div style={{ marginBottom: 16 }}>
        <label style={{ fontSize: 13, color: theme.textMuted, marginBottom: 6, display: "block" }}>Имя</label>
        <input value={name} onChange={e => setName(e.target.value)} style={{ width: "100%" }} />
      </div>
      <div style={{ marginBottom: 16 }}>
        <label style={{ fontSize: 13, color: theme.textMuted, marginBottom: 6, display: "block" }}>Описание</label>
        <textarea value={bio} onChange={e => setBio(e.target.value)} rows={3} placeholder="Расскажите о себе..."
          style={{ width: "100%" }} />
      </div>
      <div style={{ marginBottom: 24 }}>
        <label style={{ fontSize: 13, color: theme.textMuted, marginBottom: 6, display: "block" }}>URL фото (ссылка)</label>
        <input value={photoUrl} onChange={e => setPhotoUrl(e.target.value)} placeholder="https://..." style={{ width: "100%" }} />
      </div>

      <button className="btn btn-primary" style={{ width: "100%", justifyContent: "center", padding: "14px" }} onClick={save}>
        Сохранить
      </button>
    </div>
  );
}

// ─── Admin View ───
function AdminView({ allUsers, isOnline, refreshUsers }) {
  const users = Object.values(allUsers);
  const onlineCount = users.filter(isOnline).length;

  const toggleVerify = async (u) => {
    const updated = { ...u, verified: !u.verified };
    await S.setS("user:" + u.id, updated);
    refreshUsers();
  };

  return (
    <div style={{ padding: "16px", animation: "fadeIn .4s ease" }}>
      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
        {[
          { label: "Всего", value: users.length, icon: "users", color: theme.accent },
          { label: "Онлайн", value: onlineCount, icon: "verified", color: theme.green },
        ].map(s => (
          <div key={s.label} style={{
            background: theme.surface, borderRadius: 16, border: `1px solid ${theme.border}`,
            padding: "20px 16px", textAlign: "center",
          }}>
            <div style={{ color: s.color, marginBottom: 8 }}><Icon type={s.icon} size={24} /></div>
            <div style={{ fontSize: 28, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 12, color: theme.textMuted }}>Пользователи</h3>
      {users.map((u, i) => (
        <div key={u.id} style={{
          display: "flex", alignItems: "center", gap: 12, padding: "12px 14px",
          background: theme.surface, borderRadius: 14, marginBottom: 6,
          border: `1px solid ${theme.border}`, animation: `fadeIn .3s ease ${i * 0.04}s both`,
        }}>
          <Avatar name={u.name} photo={u.photo} size={40} online={isOnline(u)} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", fontWeight: 600, fontSize: 14 }}>
              {u.name}{u.verified && <VerifiedBadge />}
              {u.isAdmin && <span style={{ fontSize: 10, background: theme.accent, color: "#fff", padding: "2px 8px", borderRadius: 6, marginLeft: 6 }}>ADMIN</span>}
            </div>
            <div style={{ fontSize: 11, color: theme.textMuted }}>
              {isOnline(u) ? <span style={{ color: theme.green }}>● онлайн</span> : "офлайн"}
              <span style={{ margin: "0 6px" }}>·</span>
              <span style={{ fontFamily: fontMono, fontSize: 10 }}>{u.code}</span>
            </div>
          </div>
          {!u.isAdmin && (
            <button className={`btn btn-sm ${u.verified ? "btn-danger" : "btn-primary"}`}
              onClick={() => toggleVerify(u)}>
              {u.verified ? "Снять ✓" : "Дать ✓"}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}