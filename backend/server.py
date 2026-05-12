from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import logging
import uuid
import bcrypt
import jwt
from datetime import datetime, timezone, timedelta
from typing import List, Optional

from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

# ---- Setup ----
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALG = "HS256"
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="Enterprise HR Portal API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s :: %(message)s")
log = logging.getLogger("hr-portal")

# ---- Auth helpers ----
def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def verify_pw(pw: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), h.encode())
    except Exception:
        return False

def create_access_token(uid: str, email: str, role: str) -> str:
    payload = {
        "sub": uid, "email": email, "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=12),
        "type": "access",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# ---- Schemas ----
class LoginIn(BaseModel):
    email: EmailStr
    password: str

class ChatIn(BaseModel):
    session_id: str
    message: str

class LeaveRequestIn(BaseModel):
    leave_type: str = Field(..., description="vacation|sick|personal")
    start_date: str
    end_date: str
    reason: str

class ApproveIn(BaseModel):
    status: str  # approved|rejected

# ---- Auth endpoints ----
@api.post("/auth/login")
async def login(body: LoginIn, response: Response):
    email = body.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_pw(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user["id"], user["email"], user["role"])
    response.set_cookie(
        "access_token", token, httponly=True, samesite="none", secure=True,
        max_age=12 * 3600, path="/",
    )
    return {
        "id": user["id"], "email": user["email"], "name": user["name"],
        "role": user["role"], "employee_id": user.get("employee_id"),
        "token": token,
    }

@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}

@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user

# ---- Employees ----
@api.get("/employees")
async def list_employees(q: Optional[str] = None, dept: Optional[str] = None,
                         user: dict = Depends(get_current_user)):
    query = {}
    if q:
        query["$or"] = [
            {"name": {"$regex": q, "$options": "i"}},
            {"title": {"$regex": q, "$options": "i"}},
            {"email": {"$regex": q, "$options": "i"}},
        ]
    if dept and dept != "all":
        query["department"] = dept
    rows = await db.employees.find(query, {"_id": 0}).to_list(500)
    return rows

@api.get("/employees/departments")
async def departments(user: dict = Depends(get_current_user)):
    rows = await db.employees.distinct("department")
    return sorted(rows)

@api.get("/employees/{emp_id}")
async def employee_detail(emp_id: str, user: dict = Depends(get_current_user)):
    e = await db.employees.find_one({"id": emp_id}, {"_id": 0})
    if not e:
        raise HTTPException(status_code=404, detail="Employee not found")
    # find manager
    if e.get("manager_id"):
        mgr = await db.employees.find_one({"id": e["manager_id"]}, {"_id": 0, "id": 1, "name": 1, "title": 1, "avatar": 1})
        e["manager"] = mgr
    reports = await db.employees.find({"manager_id": emp_id}, {"_id": 0, "id": 1, "name": 1, "title": 1, "avatar": 1}).to_list(50)
    e["reports"] = reports
    return e

# ---- Leave ----
@api.get("/leave/balance")
async def leave_balance(user: dict = Depends(get_current_user)):
    bal = await db.leave_balances.find_one({"user_id": user["id"]}, {"_id": 0})
    if not bal:
        bal = {"user_id": user["id"], "vacation": 18, "sick": 10, "personal": 5}
        await db.leave_balances.insert_one(dict(bal))
    return {k: bal[k] for k in ("vacation", "sick", "personal")}

@api.get("/leave/requests")
async def list_leave_requests(scope: str = "mine", user: dict = Depends(get_current_user)):
    query = {}
    if scope == "mine":
        query["user_id"] = user["id"]
    rows = await db.leave_requests.find(query, {"_id": 0}).sort("created_at", -1).to_list(200)
    return rows

@api.post("/leave/requests")
async def create_leave_request(body: LeaveRequestIn, user: dict = Depends(get_current_user)):
    req = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "user_name": user["name"],
        "leave_type": body.leave_type,
        "start_date": body.start_date,
        "end_date": body.end_date,
        "reason": body.reason,
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.leave_requests.insert_one(dict(req))
    req.pop("_id", None)
    return req

@api.post("/leave/requests/{req_id}/decision")
async def decide_leave(req_id: str, body: ApproveIn, user: dict = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Only admins can approve")
    if body.status not in ("approved", "rejected"):
        raise HTTPException(status_code=400, detail="Invalid status")
    res = await db.leave_requests.update_one(
        {"id": req_id},
        {"$set": {"status": body.status, "decided_by": user["name"],
                  "decided_at": datetime.now(timezone.utc).isoformat()}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return {"ok": True, "status": body.status}

# ---- Payroll ----
@api.get("/payroll/payslips")
async def payslips(user: dict = Depends(get_current_user)):
    rows = await db.payslips.find({"user_id": user["id"]}, {"_id": 0}).sort("period", -1).to_list(60)
    return rows

@api.get("/payroll/summary")
async def payroll_summary(user: dict = Depends(get_current_user)):
    rows = await db.payslips.find({"user_id": user["id"]}, {"_id": 0}).sort("period", 1).to_list(60)
    if not rows:
        return {"ytd_gross": 0, "ytd_net": 0, "ytd_tax": 0, "trend": []}
    ytd = {"ytd_gross": sum(r["gross"] for r in rows),
           "ytd_net": sum(r["net"] for r in rows),
           "ytd_tax": sum(r["tax"] for r in rows),
           "trend": [{"period": r["period"], "net": r["net"], "gross": r["gross"]} for r in rows]}
    return ytd

# ---- Chatbot ----
HR_SYSTEM_PROMPT = """You are Atlas, the AI HR assistant for ACME Corp.
You help employees with HR policy questions, leave balances, payroll queries, benefits, and onboarding.
Keep responses concise (2-4 short paragraphs max), warm but professional. 
If a question is outside HR scope, gently redirect. Never invent specific dollar amounts or dates;
suggest the employee check the relevant tab in the HR portal (Payroll, Leave, Directory)."""

@api.post("/chat/message")
async def chat_message(body: ChatIn, user: dict = Depends(get_current_user)):
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="LLM key not configured")
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
    except Exception as e:
        log.error("emergentintegrations import failed: %s", e)
        raise HTTPException(status_code=500, detail="LLM library unavailable")

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=body.session_id,
        system_message=HR_SYSTEM_PROMPT,
    ).with_model("openai", "gpt-5.2")

    # store user message
    await db.chat_messages.insert_one({
        "id": str(uuid.uuid4()), "session_id": body.session_id,
        "user_id": user["id"], "role": "user", "text": body.message,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    try:
        reply = await chat.send_message(UserMessage(text=body.message))
    except Exception as e:
        log.exception("LLM error")
        raise HTTPException(status_code=502, detail=f"LLM error: {e}")

    await db.chat_messages.insert_one({
        "id": str(uuid.uuid4()), "session_id": body.session_id,
        "user_id": user["id"], "role": "assistant", "text": reply,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    return {"reply": reply}

@api.get("/chat/history")
async def chat_history(session_id: str, user: dict = Depends(get_current_user)):
    rows = await db.chat_messages.find(
        {"session_id": session_id, "user_id": user["id"]},
        {"_id": 0},
    ).sort("created_at", 1).to_list(500)
    return rows

# ---- Health ----
@api.get("/health")
async def health():
    return {"status": "ok", "ts": datetime.now(timezone.utc).isoformat()}

# ---- Seed ----
AVATARS = [
    "https://images.unsplash.com/photo-1762522926157-bcc04bf0b10a?crop=entropy&cs=srgb&fm=jpg&w=200&q=80",
    "https://images.unsplash.com/photo-1655249481446-25d575f1c054?crop=entropy&cs=srgb&fm=jpg&w=200&q=80",
    "https://images.pexels.com/photos/14589344/pexels-photo-14589344.jpeg?auto=compress&cs=tinysrgb&w=200",
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&q=80",
    "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&q=80",
    "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&q=80",
]

SEED_EMPLOYEES = [
    {"name": "Maya Sundaresan", "title": "VP, People Operations", "department": "People", "email": "maya@acme.com", "manager_id": None, "location": "London", "join": "2019-04-12"},
    {"name": "Daniel Okafor", "title": "Engineering Manager", "department": "Engineering", "email": "daniel@acme.com", "manager_id": None, "location": "Berlin", "join": "2020-02-03"},
    {"name": "Priya Raman", "title": "Senior Frontend Engineer", "department": "Engineering", "email": "priya@acme.com", "location": "Bangalore", "join": "2021-09-14"},
    {"name": "Theo Marchetti", "title": "Platform Engineer", "department": "Engineering", "email": "theo@acme.com", "location": "Milan", "join": "2022-01-20"},
    {"name": "Hana Kobayashi", "title": "Product Designer", "department": "Design", "email": "hana@acme.com", "location": "Tokyo", "join": "2021-06-01"},
    {"name": "Sven Eriksson", "title": "Design Lead", "department": "Design", "email": "sven@acme.com", "manager_id": None, "location": "Stockholm", "join": "2018-11-09"},
    {"name": "Lola Adekunle", "title": "Sales Director", "department": "Sales", "email": "lola@acme.com", "manager_id": None, "location": "New York", "join": "2017-07-22"},
    {"name": "Mateo Alvarez", "title": "Account Executive", "department": "Sales", "email": "mateo@acme.com", "location": "Madrid", "join": "2023-03-15"},
    {"name": "Aisha Khan", "title": "Marketing Lead", "department": "Marketing", "email": "aisha@acme.com", "manager_id": None, "location": "Dubai", "join": "2020-08-18"},
    {"name": "Jordan Wells", "title": "Content Strategist", "department": "Marketing", "email": "jordan@acme.com", "location": "Austin", "join": "2022-10-04"},
    {"name": "Ines Laurent", "title": "Finance Partner", "department": "Finance", "email": "ines@acme.com", "manager_id": None, "location": "Paris", "join": "2019-12-12"},
    {"name": "Kenji Nakamura", "title": "Payroll Specialist", "department": "Finance", "email": "kenji@acme.com", "location": "Osaka", "join": "2021-04-05"},
]

async def seed():
    await db.users.create_index("email", unique=True)
    await db.employees.create_index("id", unique=True)

    # Admin user
    admin_email = os.environ["ADMIN_EMAIL"].lower()
    admin_pw = os.environ["ADMIN_PASSWORD"]
    admin_id = "user-admin-001"
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "id": admin_id, "email": admin_email, "name": "Maya Sundaresan",
            "role": "admin", "password_hash": hash_pw(admin_pw),
            "employee_id": "emp-001",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    else:
        # keep hash in sync with env
        if not verify_pw(admin_pw, existing["password_hash"]):
            await db.users.update_one({"email": admin_email},
                                      {"$set": {"password_hash": hash_pw(admin_pw)}})

    # Regular employee account
    emp_email = "priya@acme.com"
    if not await db.users.find_one({"email": emp_email}):
        await db.users.insert_one({
            "id": "user-emp-003", "email": emp_email, "name": "Priya Raman",
            "role": "employee", "password_hash": hash_pw("employee123"),
            "employee_id": "emp-003",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

    # Employees
    if await db.employees.count_documents({}) == 0:
        managers = {"People": None, "Engineering": None, "Design": None,
                    "Sales": None, "Marketing": None, "Finance": None}
        for idx, e in enumerate(SEED_EMPLOYEES, start=1):
            eid = f"emp-{idx:03d}"
            row = {
                "id": eid,
                "name": e["name"], "title": e["title"], "department": e["department"],
                "email": e["email"], "location": e["location"],
                "join_date": e["join"],
                "avatar": AVATARS[idx % len(AVATARS)],
                "phone": f"+1 555-{1000 + idx}",
                "bio": f"{e['title']} at ACME. Passionate about building great teams and shipping useful products.",
                "skills": ["Leadership", "Strategy"] if "Manager" in e["title"] or "Director" in e["title"] or "Lead" in e["title"] or "VP" in e["title"]
                           else ["Execution", "Collaboration"],
            }
            if e.get("manager_id") is None and managers[e["department"]] is None:
                managers[e["department"]] = eid
                row["manager_id"] = None
            else:
                row["manager_id"] = managers.get(e["department"])
            await db.employees.insert_one(row)

    # Leave balances
    for uid in ["user-admin-001", "user-emp-003"]:
        if not await db.leave_balances.find_one({"user_id": uid}):
            await db.leave_balances.insert_one(
                {"user_id": uid, "vacation": 18, "sick": 10, "personal": 5}
            )

    # Leave requests (a few demo)
    if await db.leave_requests.count_documents({}) == 0:
        demo = [
            {"user_id": "user-emp-003", "user_name": "Priya Raman", "leave_type": "vacation",
             "start_date": "2026-03-02", "end_date": "2026-03-06", "reason": "Family trip", "status": "approved"},
            {"user_id": "user-emp-003", "user_name": "Priya Raman", "leave_type": "sick",
             "start_date": "2026-01-18", "end_date": "2026-01-19", "reason": "Flu", "status": "approved"},
            {"user_id": "user-emp-003", "user_name": "Priya Raman", "leave_type": "personal",
             "start_date": "2026-02-21", "end_date": "2026-02-21", "reason": "Personal errand", "status": "pending"},
        ]
        for d in demo:
            d["id"] = str(uuid.uuid4())
            d["created_at"] = datetime.now(timezone.utc).isoformat()
            await db.leave_requests.insert_one(d)

    # Payslips: 6 months for both users
    if await db.payslips.count_documents({}) == 0:
        periods = ["2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02"]
        for uid, base in [("user-admin-001", 12500), ("user-emp-003", 7800)]:
            for i, p in enumerate(periods):
                gross = base + (i * 50)
                tax = round(gross * 0.27, 2)
                benefits = round(gross * 0.05, 2)
                pension = round(gross * 0.06, 2)
                net = round(gross - tax - benefits - pension, 2)
                await db.payslips.insert_one({
                    "id": str(uuid.uuid4()),
                    "user_id": uid,
                    "period": p,
                    "gross": gross,
                    "tax": tax,
                    "benefits": benefits,
                    "pension": pension,
                    "net": net,
                    "currency": "USD",
                    "issued_at": f"{p}-28",
                })

    log.info("Seed complete: %d employees, %d users",
             await db.employees.count_documents({}),
             await db.users.count_documents({}))

@app.on_event("startup")
async def on_startup():
    await seed()

@app.on_event("shutdown")
async def on_shutdown():
    client.close()

app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,  # we send token via Authorization header from frontend
    allow_methods=["*"],
    allow_headers=["*"],
)
