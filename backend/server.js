/**
 * server.js — Express backend for the Enterprise HR Portal
 * Replaces the previous FastAPI server. All endpoints are mounted under /api.
 */
require("dotenv").config({ path: __dirname + "/.env" });

const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { MongoClient } = require("mongodb");
const { randomUUID } = require("crypto");

const {
  MONGO_URL,
  DB_NAME,
  JWT_SECRET,
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  EMERGENT_LLM_KEY,
} = process.env;

if (!MONGO_URL || !DB_NAME || !JWT_SECRET) {
  console.error("Missing required env vars (MONGO_URL, DB_NAME, JWT_SECRET)");
  process.exit(1);
}

const PORT = 8001;
const JWT_ALG = "HS256";
const HR_SYSTEM_PROMPT =
  "You are Atlas, the AI HR assistant for ACME Corp. " +
  "You help employees with HR policy questions, leave balances, payroll queries, benefits, and onboarding. " +
  "Keep responses concise (2-4 short paragraphs max), warm but professional. " +
  "If a question is outside HR scope, gently redirect. Never invent specific dollar amounts or dates; " +
  "suggest the employee check the relevant tab in the HR portal (Payroll, Leave, Directory).";

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

const client = new MongoClient(MONGO_URL);
let db;

// ---- helpers ----
const hashPw = async (pw) => bcrypt.hash(pw, 10);
const verifyPw = (pw, h) => bcrypt.compare(pw, h);

function createToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: "access" },
    JWT_SECRET,
    { algorithm: JWT_ALG, expiresIn: "12h" }
  );
}

async function getCurrentUser(req, res, next) {
  let token = req.cookies?.access_token;
  if (!token) {
    const h = req.headers.authorization || "";
    if (h.startsWith("Bearer ")) token = h.slice(7);
  }
  if (!token) return res.status(401).json({ detail: "Not authenticated" });
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALG] });
    if (payload.type !== "access") return res.status(401).json({ detail: "Invalid token type" });
    const user = await db.collection("users").findOne(
      { id: payload.sub },
      { projection: { _id: 0, password_hash: 0 } }
    );
    if (!user) return res.status(401).json({ detail: "User not found" });
    req.user = user;
    next();
  } catch (e) {
    return res.status(401).json({ detail: e.name === "TokenExpiredError" ? "Token expired" : "Invalid token" });
  }
}

function asyncH(fn) {
  return (req, res, next) => fn(req, res, next).catch(next);
}

// ---- API router ----
const api = express.Router();

// Health
api.get("/health", (req, res) => res.json({ status: "ok", ts: new Date().toISOString() }));

// Auth
api.post("/auth/login", asyncH(async (req, res) => {
  const email = (req.body?.email || "").toLowerCase();
  const password = req.body?.password || "";
  const user = await db.collection("users").findOne({ email });
  if (!user || !(await verifyPw(password, user.password_hash))) {
    return res.status(401).json({ detail: "Invalid email or password" });
  }
  const token = createToken(user);
  res.cookie("access_token", token, {
    httpOnly: true, sameSite: "none", secure: true,
    maxAge: 12 * 3600 * 1000, path: "/",
  });
  res.json({
    id: user.id, email: user.email, name: user.name, role: user.role,
    employee_id: user.employee_id, token,
  });
}));

api.post("/auth/logout", (req, res) => {
  res.clearCookie("access_token", { path: "/" });
  res.json({ ok: true });
});

api.get("/auth/me", getCurrentUser, (req, res) => res.json(req.user));

// Employees
api.get("/employees", getCurrentUser, asyncH(async (req, res) => {
  const { q, dept } = req.query;
  const query = {};
  if (q) {
    query.$or = [
      { name:  { $regex: q, $options: "i" } },
      { title: { $regex: q, $options: "i" } },
      { email: { $regex: q, $options: "i" } },
    ];
  }
  if (dept && dept !== "all") query.department = dept;
  const rows = await db.collection("employees").find(query, { projection: { _id: 0 } }).toArray();
  res.json(rows);
}));

api.get("/employees/departments", getCurrentUser, asyncH(async (req, res) => {
  const rows = await db.collection("employees").distinct("department");
  res.json(rows.sort());
}));

api.get("/employees/:id", getCurrentUser, asyncH(async (req, res) => {
  const e = await db.collection("employees").findOne({ id: req.params.id }, { projection: { _id: 0 } });
  if (!e) return res.status(404).json({ detail: "Employee not found" });
  if (e.manager_id) {
    e.manager = await db.collection("employees").findOne(
      { id: e.manager_id },
      { projection: { _id: 0, id: 1, name: 1, title: 1, avatar: 1 } }
    );
  }
  e.reports = await db.collection("employees").find(
    { manager_id: e.id },
    { projection: { _id: 0, id: 1, name: 1, title: 1, avatar: 1 } }
  ).toArray();
  res.json(e);
}));

// Leave
api.get("/leave/balance", getCurrentUser, asyncH(async (req, res) => {
  let bal = await db.collection("leave_balances").findOne({ user_id: req.user.id }, { projection: { _id: 0 } });
  if (!bal) {
    bal = { user_id: req.user.id, vacation: 18, sick: 10, personal: 5 };
    await db.collection("leave_balances").insertOne({ ...bal });
  }
  res.json({ vacation: bal.vacation, sick: bal.sick, personal: bal.personal });
}));

api.get("/leave/requests", getCurrentUser, asyncH(async (req, res) => {
  const scope = req.query.scope || "mine";
  const q = scope === "mine" ? { user_id: req.user.id } : {};
  const rows = await db.collection("leave_requests")
    .find(q, { projection: { _id: 0 } })
    .sort({ created_at: -1 })
    .toArray();
  res.json(rows);
}));

api.post("/leave/requests", getCurrentUser, asyncH(async (req, res) => {
  const { leave_type, start_date, end_date, reason } = req.body || {};
  if (!leave_type || !start_date || !end_date || !reason) {
    return res.status(400).json({ detail: "All fields required" });
  }
  const doc = {
    id: randomUUID(),
    user_id: req.user.id,
    user_name: req.user.name,
    leave_type, start_date, end_date, reason,
    status: "pending",
    created_at: new Date().toISOString(),
  };
  await db.collection("leave_requests").insertOne({ ...doc });
  res.status(201).json(doc);
}));

api.post("/leave/requests/:id/decision", getCurrentUser, asyncH(async (req, res) => {
  if (req.user.role !== "admin") return res.status(403).json({ detail: "Only admins can approve" });
  const status = req.body?.status;
  if (!["approved", "rejected"].includes(status)) return res.status(400).json({ detail: "Invalid status" });
  const r = await db.collection("leave_requests").updateOne(
    { id: req.params.id },
    { $set: { status, decided_by: req.user.name, decided_at: new Date().toISOString() } }
  );
  if (r.matchedCount === 0) return res.status(404).json({ detail: "Not found" });
  res.json({ ok: true, status });
}));

// Payroll
api.get("/payroll/payslips", getCurrentUser, asyncH(async (req, res) => {
  const rows = await db.collection("payslips")
    .find({ user_id: req.user.id }, { projection: { _id: 0 } })
    .sort({ period: -1 })
    .toArray();
  res.json(rows);
}));

api.get("/payroll/summary", getCurrentUser, asyncH(async (req, res) => {
  const rows = await db.collection("payslips")
    .find({ user_id: req.user.id }, { projection: { _id: 0 } })
    .sort({ period: 1 })
    .toArray();
  if (!rows.length) return res.json({ ytd_gross: 0, ytd_net: 0, ytd_tax: 0, trend: [] });
  const ytd = {
    ytd_gross: rows.reduce((a, r) => a + r.gross, 0),
    ytd_net:   rows.reduce((a, r) => a + r.net, 0),
    ytd_tax:   rows.reduce((a, r) => a + r.tax, 0),
    trend:     rows.map((r) => ({ period: r.period, net: r.net, gross: r.gross })),
  };
  res.json(ytd);
}));

// Chat (OpenAI via Emergent universal key gateway)
const OpenAIDefault = require("openai");
const OpenAI = OpenAIDefault.default || OpenAIDefault;
let openaiClient = null;
function getOpenAI() {
  if (!openaiClient) {
    openaiClient = new OpenAI({
      apiKey: EMERGENT_LLM_KEY,
      baseURL: "https://integrations.emergentagent.com/llm",
    });
  }
  return openaiClient;
}

api.post("/chat/message", getCurrentUser, asyncH(async (req, res) => {
  const { session_id, message } = req.body || {};
  if (!session_id || !message) return res.status(400).json({ detail: "session_id and message required" });
  if (!EMERGENT_LLM_KEY) return res.status(500).json({ detail: "LLM key not configured" });

  await db.collection("chat_messages").insertOne({
    id: randomUUID(), session_id, user_id: req.user.id,
    role: "user", text: message, created_at: new Date().toISOString(),
  });

  // Pull session history for context
  const history = await db.collection("chat_messages")
    .find({ session_id, user_id: req.user.id }, { projection: { _id: 0, role: 1, text: 1 } })
    .sort({ created_at: 1 })
    .limit(20)
    .toArray();

  const messages = [
    { role: "system", content: HR_SYSTEM_PROMPT },
    ...history.map((m) => ({ role: m.role, content: m.text })),
  ];

  let reply;
  try {
    const ai = getOpenAI();
    const completion = await ai.chat.completions.create({
      model: "gpt-5.2",
      messages,
    });
    reply = completion.choices?.[0]?.message?.content?.trim() || "(no reply)";
  } catch (e) {
    console.error("LLM error", e?.message);
    return res.status(502).json({ detail: `LLM error: ${e?.message || "unknown"}` });
  }

  await db.collection("chat_messages").insertOne({
    id: randomUUID(), session_id, user_id: req.user.id,
    role: "assistant", text: reply, created_at: new Date().toISOString(),
  });

  res.json({ reply });
}));

api.get("/chat/history", getCurrentUser, asyncH(async (req, res) => {
  const session_id = req.query.session_id;
  if (!session_id) return res.json([]);
  const rows = await db.collection("chat_messages")
    .find({ session_id, user_id: req.user.id }, { projection: { _id: 0 } })
    .sort({ created_at: 1 })
    .toArray();
  res.json(rows);
}));

app.use("/api", api);

// Global error handler
app.use((err, req, res, next) => {
  console.error("API error:", err);
  res.status(500).json({ detail: err?.message || "Server error" });
});

// ---- seed ----
const AVATARS = [
  "https://images.unsplash.com/photo-1762522926157-bcc04bf0b10a?crop=entropy&cs=srgb&fm=jpg&w=200&q=80",
  "https://images.unsplash.com/photo-1655249481446-25d575f1c054?crop=entropy&cs=srgb&fm=jpg&w=200&q=80",
  "https://images.pexels.com/photos/14589344/pexels-photo-14589344.jpeg?auto=compress&cs=tinysrgb&w=200",
  "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&q=80",
  "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&q=80",
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&q=80",
];

const SEED_EMPLOYEES = [
  { name: "Maya Sundaresan", title: "VP, People Operations", department: "People",      email: "maya@acme.com",   location: "London",    join: "2019-04-12", lead: true },
  { name: "Daniel Okafor",   title: "Engineering Manager",   department: "Engineering", email: "daniel@acme.com", location: "Berlin",    join: "2020-02-03", lead: true },
  { name: "Priya Raman",     title: "Senior Frontend Engineer", department: "Engineering", email: "priya@acme.com", location: "Bangalore", join: "2021-09-14" },
  { name: "Theo Marchetti",  title: "Platform Engineer",     department: "Engineering", email: "theo@acme.com",   location: "Milan",     join: "2022-01-20" },
  { name: "Hana Kobayashi",  title: "Product Designer",      department: "Design",      email: "hana@acme.com",   location: "Tokyo",     join: "2021-06-01" },
  { name: "Sven Eriksson",   title: "Design Lead",           department: "Design",      email: "sven@acme.com",   location: "Stockholm", join: "2018-11-09", lead: true },
  { name: "Lola Adekunle",   title: "Sales Director",        department: "Sales",       email: "lola@acme.com",   location: "New York",  join: "2017-07-22", lead: true },
  { name: "Mateo Alvarez",   title: "Account Executive",     department: "Sales",       email: "mateo@acme.com",  location: "Madrid",    join: "2023-03-15" },
  { name: "Aisha Khan",      title: "Marketing Lead",        department: "Marketing",   email: "aisha@acme.com",  location: "Dubai",     join: "2020-08-18", lead: true },
  { name: "Jordan Wells",    title: "Content Strategist",    department: "Marketing",   email: "jordan@acme.com", location: "Austin",    join: "2022-10-04" },
  { name: "Ines Laurent",    title: "Finance Partner",       department: "Finance",     email: "ines@acme.com",   location: "Paris",     join: "2019-12-12", lead: true },
  { name: "Kenji Nakamura",  title: "Payroll Specialist",    department: "Finance",     email: "kenji@acme.com",  location: "Osaka",     join: "2021-04-05" },
];

async function seed() {
  await db.collection("users").createIndex({ email: 1 }, { unique: true });
  await db.collection("employees").createIndex({ id: 1 }, { unique: true });

  const adminEmail = (ADMIN_EMAIL || "admin@acme.com").toLowerCase();
  const adminPw = ADMIN_PASSWORD || "admin123";
  const adminId = "user-admin-001";
  const existingAdmin = await db.collection("users").findOne({ email: adminEmail });
  if (!existingAdmin) {
    await db.collection("users").insertOne({
      id: adminId, email: adminEmail, name: "Maya Sundaresan",
      role: "admin", password_hash: await hashPw(adminPw),
      employee_id: "emp-001",
      created_at: new Date().toISOString(),
    });
  } else if (!(await verifyPw(adminPw, existingAdmin.password_hash))) {
    await db.collection("users").updateOne(
      { email: adminEmail },
      { $set: { password_hash: await hashPw(adminPw) } }
    );
  }

  if (!(await db.collection("users").findOne({ email: "priya@acme.com" }))) {
    await db.collection("users").insertOne({
      id: "user-emp-003", email: "priya@acme.com", name: "Priya Raman",
      role: "employee", password_hash: await hashPw("employee123"),
      employee_id: "emp-003",
      created_at: new Date().toISOString(),
    });
  }

  if ((await db.collection("employees").countDocuments()) === 0) {
    const deptLeads = {};
    for (let i = 0; i < SEED_EMPLOYEES.length; i++) {
      const e = SEED_EMPLOYEES[i];
      const eid = `emp-${String(i + 1).padStart(3, "0")}`;
      const isLead = !!e.lead;
      if (isLead && !deptLeads[e.department]) deptLeads[e.department] = eid;
      await db.collection("employees").insertOne({
        id: eid,
        name: e.name, title: e.title, department: e.department,
        email: e.email, location: e.location, join_date: e.join,
        avatar: AVATARS[(i + 1) % AVATARS.length],
        phone: `+1 555-${1000 + i + 1}`,
        bio: `${e.title} at ACME. Passionate about building great teams and shipping useful products.`,
        skills: /Manager|Director|Lead|VP/.test(e.title) ? ["Leadership", "Strategy"] : ["Execution", "Collaboration"],
        manager_id: isLead ? null : (deptLeads[e.department] || null),
      });
    }
  }

  for (const uid of ["user-admin-001", "user-emp-003"]) {
    if (!(await db.collection("leave_balances").findOne({ user_id: uid }))) {
      await db.collection("leave_balances").insertOne({ user_id: uid, vacation: 18, sick: 10, personal: 5 });
    }
  }

  if ((await db.collection("leave_requests").countDocuments()) === 0) {
    const demo = [
      { user_id: "user-emp-003", user_name: "Priya Raman", leave_type: "vacation", start_date: "2026-03-02", end_date: "2026-03-06", reason: "Family trip",     status: "approved" },
      { user_id: "user-emp-003", user_name: "Priya Raman", leave_type: "sick",     start_date: "2026-01-18", end_date: "2026-01-19", reason: "Flu",             status: "approved" },
      { user_id: "user-emp-003", user_name: "Priya Raman", leave_type: "personal", start_date: "2026-02-21", end_date: "2026-02-21", reason: "Personal errand", status: "pending"  },
    ];
    for (const d of demo) {
      await db.collection("leave_requests").insertOne({
        ...d, id: randomUUID(), created_at: new Date().toISOString(),
      });
    }
  }

  if ((await db.collection("payslips").countDocuments()) === 0) {
    const periods = ["2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02"];
    for (const [uid, base] of [["user-admin-001", 12500], ["user-emp-003", 7800]]) {
      for (let i = 0; i < periods.length; i++) {
        const p = periods[i];
        const gross = base + i * 50;
        const tax = Math.round(gross * 0.27 * 100) / 100;
        const benefits = Math.round(gross * 0.05 * 100) / 100;
        const pension = Math.round(gross * 0.06 * 100) / 100;
        const net = Math.round((gross - tax - benefits - pension) * 100) / 100;
        await db.collection("payslips").insertOne({
          id: randomUUID(), user_id: uid, period: p,
          gross, tax, benefits, pension, net,
          currency: "USD", issued_at: `${p}-28`,
        });
      }
    }
  }

  const empCount = await db.collection("employees").countDocuments();
  const userCount = await db.collection("users").countDocuments();
  console.log(`[seed] complete: ${empCount} employees, ${userCount} users`);
}

// ---- boot ----
(async () => {
  await client.connect();
  db = client.db(DB_NAME);
  await seed();
  app.listen(PORT, "0.0.0.0", () => console.log(`[hr-portal] listening on :${PORT}`));
})().catch((e) => {
  console.error("Fatal startup error:", e);
  process.exit(1);
});

process.on("SIGTERM", async () => { await client.close().catch(() => {}); process.exit(0); });
process.on("SIGINT",  async () => { await client.close().catch(() => {}); process.exit(0); });
