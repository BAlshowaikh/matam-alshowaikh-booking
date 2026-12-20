const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = __dirname;
const ENV_PATH = path.join(ROOT, ".env");

function loadEnv() {
  if (!fs.existsSync(ENV_PATH)) {
    throw new Error("Missing .env file. Copy .env.example to .env and configure it.");
  }
  const env = {};
  for (const line of fs.readFileSync(ENV_PATH, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match) env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return env;
}

const env = loadEnv();
const PORT = Number(env.PORT || 3000);
const SESSION_SECRET = env.SESSION_SECRET;
const SECURE_COOKIE = env.SECURE_COOKIE === "true";

if (!SESSION_SECRET) {
  throw new Error("SESSION_SECRET is required in .env");
}

function parseAccounts() {
  if (!env.ADMIN_ACCOUNTS_JSON) {
    throw new Error("ADMIN_ACCOUNTS_JSON is required");
  }
  const accounts = JSON.parse(env.ADMIN_ACCOUNTS_JSON);
  if (!Array.isArray(accounts) || !accounts.length) {
    throw new Error("ADMIN_ACCOUNTS_JSON must contain at least one account");
  }
  return accounts.map(account => ({
    username: String(account.username || ""),
    passwordHash: String(account.passwordHash || ""),
    role: String(account.role || "Administrator"),
    active: account.active !== false
  })).filter(account => account.username && account.passwordHash);
}

function verifyPassword(password, storedHash) {
  const [algorithm, salt, expectedHex] = String(storedHash).split("$");
  if (algorithm !== "scrypt" || !salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, Buffer.from(salt, "base64"), 64);
  const expected = Buffer.from(expectedHex, "base64");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("base64");
  const hash = crypto.scryptSync(password, Buffer.from(salt, "base64"), 64).toString("base64");
  return `scrypt$${salt}$${hash}`;
}

function saveAdminAccountsToEnv(accounts) {
  const serialized = JSON.stringify(accounts);
  const content = fs.readFileSync(ENV_PATH, "utf8");
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  let updated = false;
  const nextLines = lines.map(line => {
    if (/^\s*ADMIN_ACCOUNTS_JSON\s*=/.test(line)) {
      updated = true;
      return `ADMIN_ACCOUNTS_JSON=${serialized}`;
    }
    return line;
  });
  if (!updated) {
    nextLines.push(`ADMIN_ACCOUNTS_JSON=${serialized}`);
  }
  const tmpPath = `${ENV_PATH}.tmp`;
  fs.writeFileSync(tmpPath, nextLines.join(eol), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmpPath, ENV_PATH);
}

const ADMIN_ACCOUNTS = parseAccounts();

const sessions = new Map();
const attempts = new Map();
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function sendJson(res, status, value) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(JSON.stringify(value));
}

function parseCookies(req) {
  const cookies = {};
  for (const part of (req.headers.cookie || "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key) cookies[key] = decodeURIComponent(rest.join("="));
  }
  return cookies;
}

function signedSessionToken(token) {
  const signature = crypto.createHmac("sha256", SESSION_SECRET).update(token).digest("base64url");
  return `${token}.${signature}`;
}

function verifySessionToken(value) {
  const [token, signature] = String(value || "").split(".");
  if (!token || !signature) return null;
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(token).digest("base64url");
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(actualBuffer, expectedBuffer)) return null;
  return token;
}

function sessionCookie(token, maxAge) {
  const parts = [
    `admin_session=${encodeURIComponent(token)}`,
    "HttpOnly",
    "SameSite=Strict",
    "Path=/",
    `Max-Age=${maxAge}`
  ];
  if (SECURE_COOKIE) parts.push("Secure");
  return parts.join("; ");
}

function getSession(req) {
  const token = verifySessionToken(parseCookies(req).admin_session);
  const session = token && sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (token) sessions.delete(token);
    return null;
  }
  return session;
}

function getSessionEntry(req) {
  const token = verifySessionToken(parseCookies(req).admin_session);
  const session = token && sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (token) sessions.delete(token);
    return null;
  }
  return { token, session };
}

const pwAttempts = new Map();
function isPwRateLimited(ip) {
  const now = Date.now();
  const record = pwAttempts.get(ip);
  if (!record || record.resetAt < now) {
    pwAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return false;
  }
  record.count += 1;
  return record.count > 5;
}

function isRateLimited(ip) {
  const now = Date.now();
  const record = attempts.get(ip);
  if (!record || record.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return false;
  }
  record.count += 1;
  return record.count > 5;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 4096) {
        reject(new Error("Request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

function safeStaticPath(urlPath) {
  const pathname = decodeURIComponent(urlPath.split("?")[0]);
  const requested = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  if (requested === ".env" || requested.startsWith(".env.") ||
      requested === "server.js" || requested === "hash-password.js" ||
      requested === "package.json" || requested === ".gitignore" ||
      requested.startsWith(".git/")) {
    return null;
  }
  const resolved = path.resolve(ROOT, requested);
  if (!resolved.startsWith(ROOT + path.sep)) return null;
  return resolved;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/api/admin/login" && req.method === "POST") {
    const ip = req.socket.remoteAddress || "unknown";
    if (isRateLimited(ip)) {
      sendJson(res, 429, { error: "Too many login attempts" });
      return;
    }
    try {
      const body = await readJson(req);
      const account = ADMIN_ACCOUNTS.find(a =>
        a.active &&
        crypto.timingSafeEqual(
          crypto.createHash("sha256").update(String(body.username || "")).digest(),
          crypto.createHash("sha256").update(a.username).digest()
        )
      );
      if (!account || !verifyPassword(String(body.password || ""), account.passwordHash)) {
        sendJson(res, 401, { error: "Invalid credentials" });
        return;
      }
      const token = crypto.randomBytes(32).toString("base64url");
      sessions.set(token, {
        username: account.username,
        role: account.role,
        expiresAt: Date.now() + SESSION_TTL_MS
      });
      res.setHeader("Set-Cookie", sessionCookie(signedSessionToken(token), SESSION_TTL_MS / 1000));
      sendJson(res, 200, { authenticated: true, username: account.username, role: account.role });
    } catch {
      sendJson(res, 400, { error: "Invalid request" });
    }
    return;
  }

  if (url.pathname === "/api/admin/session" && req.method === "GET") {
    const session = getSession(req);
    sendJson(res, session ? 200 : 401, session
      ? { authenticated: true, username: session.username, role: session.role }
      : { authenticated: false });
    return;
  }

  if (url.pathname === "/api/admin/accounts" && req.method === "GET") {
    const session = getSession(req);
    if (!session) {
      sendJson(res, 401, { authenticated: false });
      return;
    }
    sendJson(res, 200, {
      accounts: ADMIN_ACCOUNTS.map(a => ({
        username: a.username,
        role: a.role,
        active: a.active
      }))
    });
    return;
  }

  if (url.pathname === "/api/admin/logout" && req.method === "POST") {
    const token = verifySessionToken(parseCookies(req).admin_session);
    if (token) sessions.delete(token);
    res.setHeader("Set-Cookie", sessionCookie("", 0));
    sendJson(res, 200, { authenticated: false });
    return;
  }

  if (url.pathname === "/api/admin/change-password" && req.method === "POST") {
    const entry = getSessionEntry(req);
    if (!entry) {
      sendJson(res, 401, { error: "Unauthorized" });
      return;
    }
    const ip = req.socket.remoteAddress || "unknown";
    if (isPwRateLimited(ip)) {
      sendJson(res, 429, { error: "Too many password change attempts" });
      return;
    }
    try {
      const body = await readJson(req);
      const currentPassword = String(body.currentPassword || "");
      const newPassword = String(body.newPassword || "");
      const confirmPassword = body.confirmPassword === undefined ? newPassword : String(body.confirmPassword || "");

      if (!currentPassword || !newPassword) {
        sendJson(res, 400, { error: "Current and new passwords are required" });
        return;
      }
      if (newPassword.length < 8) {
        sendJson(res, 400, { error: "New password must be at least 8 characters" });
        return;
      }
      if (newPassword.length > 256) {
        sendJson(res, 400, { error: "New password is too long" });
        return;
      }
      if (newPassword !== confirmPassword) {
        sendJson(res, 400, { error: "New passwords do not match" });
        return;
      }
      const account = ADMIN_ACCOUNTS.find(a =>
        a.active &&
        crypto.timingSafeEqual(
          crypto.createHash("sha256").update(entry.session.username).digest(),
          crypto.createHash("sha256").update(a.username).digest()
        )
      );
      if (!account || !verifyPassword(currentPassword, account.passwordHash)) {
        sendJson(res, 401, { error: "Current password is incorrect" });
        return;
      }
      if (newPassword === currentPassword) {
        sendJson(res, 400, { error: "New password must be different from current password" });
        return;
      }
      const previousHash = account.passwordHash;
      account.passwordHash = hashPassword(newPassword);
      try {
        saveAdminAccountsToEnv(ADMIN_ACCOUNTS);
      } catch {
        account.passwordHash = previousHash;
        sendJson(res, 500, { error: "Failed to save updated password" });
        return;
      }
      pwAttempts.delete(ip);
      for (const [token, s] of sessions.entries()) {
        if (s.username === account.username && token !== entry.token) {
          sessions.delete(token);
        }
      }
      sendJson(res, 200, { ok: true });
    } catch {
      sendJson(res, 400, { error: "Invalid request" });
    }
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  const filePath = safeStaticPath(url.pathname);
  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Cache-Control": "no-cache"
  });
  if (req.method === "HEAD") {
    res.end();
  } else {
    fs.createReadStream(filePath).pipe(res);
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Matam site running at http://127.0.0.1:${PORT}`);
});
