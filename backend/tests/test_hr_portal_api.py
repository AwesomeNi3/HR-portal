"""Backend API tests for the Enterprise HR Portal (Node + Express)."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://hr-microfrontend.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN = {"email": "admin@acme.com", "password": "admin123"}
EMPLOYEE = {"email": "priya@acme.com", "password": "employee123"}


# ---------- shared fixtures ----------
@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/login", json=ADMIN, timeout=15)
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text}"
    data = r.json()
    assert "token" in data and isinstance(data["token"], str) and len(data["token"]) > 20
    return data["token"]


@pytest.fixture(scope="module")
def employee_token():
    r = requests.post(f"{API}/auth/login", json=EMPLOYEE, timeout=15)
    assert r.status_code == 200, f"employee login failed: {r.status_code} {r.text}"
    return r.json()["token"]


def H(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


# ---------- Health ----------
def test_health():
    r = requests.get(f"{API}/health", timeout=10)
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


# ---------- Auth ----------
class TestAuth:
    def test_login_admin_success(self):
        r = requests.post(f"{API}/auth/login", json=ADMIN, timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d["email"] == ADMIN["email"]
        assert d["role"] == "admin"
        assert d["token"]

    def test_login_wrong_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN["email"], "password": "bad"}, timeout=15)
        assert r.status_code == 401
        assert "detail" in r.json()

    def test_login_unknown_email(self):
        r = requests.post(f"{API}/auth/login", json={"email": "nobody@acme.com", "password": "x"}, timeout=15)
        assert r.status_code == 401

    def test_me_returns_current_user(self, admin_token):
        r = requests.get(f"{API}/auth/me", headers=H(admin_token), timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["email"] == ADMIN["email"]
        assert d["role"] == "admin"
        assert "password_hash" not in d

    def test_me_without_token_401(self):
        r = requests.get(f"{API}/auth/me", timeout=10)
        assert r.status_code == 401


# ---------- Employees ----------
class TestEmployees:
    def test_list_employees_count_12(self, admin_token):
        r = requests.get(f"{API}/employees", headers=H(admin_token), timeout=10)
        assert r.status_code == 200
        rows = r.json()
        assert isinstance(rows, list)
        assert len(rows) == 12, f"expected 12 seeded employees, got {len(rows)}"
        for e in rows:
            assert "_id" not in e
            assert {"id", "name", "title", "department"}.issubset(e.keys())

    def test_search_query_filter(self, admin_token):
        r = requests.get(f"{API}/employees", headers=H(admin_token), params={"q": "Priya"}, timeout=10)
        assert r.status_code == 200
        rows = r.json()
        assert any("Priya" in e["name"] for e in rows)
        assert len(rows) >= 1

    def test_department_filter(self, admin_token):
        r = requests.get(f"{API}/employees", headers=H(admin_token), params={"dept": "Engineering"}, timeout=10)
        assert r.status_code == 200
        rows = r.json()
        assert len(rows) >= 1
        assert all(e["department"] == "Engineering" for e in rows)

    def test_departments_sorted_list(self, admin_token):
        r = requests.get(f"{API}/employees/departments", headers=H(admin_token), timeout=10)
        assert r.status_code == 200
        depts = r.json()
        assert isinstance(depts, list) and len(depts) >= 1
        assert depts == sorted(depts)

    def test_employee_detail_with_manager_reports(self, admin_token):
        # find an employee with manager (non-lead) — emp-003 is Priya, reports to Daniel
        r = requests.get(f"{API}/employees/emp-003", headers=H(admin_token), timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["id"] == "emp-003"
        assert d.get("manager") is not None
        assert "reports" in d and isinstance(d["reports"], list)

    def test_employee_detail_lead_has_reports(self, admin_token):
        r = requests.get(f"{API}/employees/emp-002", headers=H(admin_token), timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert isinstance(d["reports"], list)
        assert len(d["reports"]) >= 1  # Daniel leads Engineering

    def test_employee_detail_404(self, admin_token):
        r = requests.get(f"{API}/employees/does-not-exist", headers=H(admin_token), timeout=10)
        assert r.status_code == 404

    def test_employees_requires_auth(self):
        r = requests.get(f"{API}/employees", timeout=10)
        assert r.status_code == 401


# ---------- Leave ----------
class TestLeave:
    def test_balance(self, employee_token):
        r = requests.get(f"{API}/leave/balance", headers=H(employee_token), timeout=10)
        assert r.status_code == 200
        d = r.json()
        for k in ("vacation", "sick", "personal"):
            assert k in d and isinstance(d[k], (int, float))

    def test_requests_mine(self, employee_token):
        r = requests.get(f"{API}/leave/requests", headers=H(employee_token), params={"scope": "mine"}, timeout=10)
        assert r.status_code == 200
        rows = r.json()
        assert isinstance(rows, list)
        # seed has 3 demo for employee
        assert len(rows) >= 3
        assert all(row["user_id"] == "user-emp-003" for row in rows)

    def test_requests_all_admin(self, admin_token):
        r = requests.get(f"{API}/leave/requests", headers=H(admin_token), params={"scope": "all"}, timeout=10)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_create_leave_request_persists(self, employee_token):
        payload = {
            "leave_type": "vacation",
            "start_date": "2026-04-10",
            "end_date": "2026-04-12",
            "reason": f"TEST_{uuid.uuid4().hex[:6]}",
        }
        r = requests.post(f"{API}/leave/requests", headers=H(employee_token), json=payload, timeout=10)
        assert r.status_code == 200
        created = r.json()
        assert created["status"] == "pending"
        assert created["leave_type"] == "vacation"
        # verify via GET
        r2 = requests.get(f"{API}/leave/requests", headers=H(employee_token), params={"scope": "mine"}, timeout=10)
        assert any(x["id"] == created["id"] for x in r2.json())
        return created["id"]

    def test_create_leave_missing_fields_400(self, employee_token):
        r = requests.post(f"{API}/leave/requests", headers=H(employee_token), json={"leave_type": "sick"}, timeout=10)
        assert r.status_code == 400

    def test_decision_admin_approves(self, employee_token, admin_token):
        # create one then approve
        create = requests.post(
            f"{API}/leave/requests",
            headers=H(employee_token),
            json={"leave_type": "personal", "start_date": "2026-05-01", "end_date": "2026-05-01", "reason": "TEST_approve"},
            timeout=10,
        ).json()
        rid = create["id"]
        r = requests.post(
            f"{API}/leave/requests/{rid}/decision",
            headers=H(admin_token),
            json={"status": "approved"},
            timeout=10,
        )
        assert r.status_code == 200
        assert r.json()["status"] == "approved"
        # verify persisted
        listing = requests.get(f"{API}/leave/requests", headers=H(employee_token), timeout=10).json()
        match = [x for x in listing if x["id"] == rid][0]
        assert match["status"] == "approved"

    def test_decision_non_admin_403(self, employee_token):
        # create then try approve as employee
        create = requests.post(
            f"{API}/leave/requests",
            headers=H(employee_token),
            json={"leave_type": "sick", "start_date": "2026-06-01", "end_date": "2026-06-01", "reason": "TEST_403"},
            timeout=10,
        ).json()
        r = requests.post(
            f"{API}/leave/requests/{create['id']}/decision",
            headers=H(employee_token),
            json={"status": "approved"},
            timeout=10,
        )
        assert r.status_code == 403


# ---------- Payroll ----------
class TestPayroll:
    def test_payslips_count_6_admin(self, admin_token):
        r = requests.get(f"{API}/payroll/payslips", headers=H(admin_token), timeout=10)
        assert r.status_code == 200
        rows = r.json()
        assert isinstance(rows, list)
        assert len(rows) == 6
        for p in rows:
            for k in ("gross", "tax", "net"):
                assert k in p

    def test_summary_admin(self, admin_token):
        r = requests.get(f"{API}/payroll/summary", headers=H(admin_token), timeout=10)
        assert r.status_code == 200
        d = r.json()
        for k in ("ytd_gross", "ytd_net", "ytd_tax", "trend"):
            assert k in d
        assert isinstance(d["trend"], list) and len(d["trend"]) == 6
        assert d["ytd_gross"] > 0


# ---------- Chat ----------
class TestChat:
    def test_chat_message_and_history(self, employee_token):
        session_id = f"sess-{uuid.uuid4().hex[:8]}"
        r = requests.post(
            f"{API}/chat/message",
            headers=H(employee_token),
            json={"session_id": session_id, "message": "Hi Atlas, what's my leave balance?"},
            timeout=60,
        )
        assert r.status_code == 200, f"chat failed: {r.status_code} {r.text}"
        reply = r.json().get("reply", "")
        assert isinstance(reply, str) and len(reply) > 0

        h = requests.get(
            f"{API}/chat/history",
            headers=H(employee_token),
            params={"session_id": session_id},
            timeout=10,
        )
        assert h.status_code == 200
        hist = h.json()
        roles = [m["role"] for m in hist]
        assert "user" in roles and "assistant" in roles

    def test_chat_bad_payload_400(self, employee_token):
        r = requests.post(f"{API}/chat/message", headers=H(employee_token), json={"message": "hi"}, timeout=10)
        assert r.status_code == 400


# ---------- Auth gate on protected endpoints ----------
@pytest.mark.parametrize("path", [
    "/employees", "/employees/departments", "/leave/balance",
    "/leave/requests", "/payroll/payslips", "/payroll/summary",
    "/chat/history?session_id=x",
])
def test_protected_endpoints_require_auth(path):
    r = requests.get(f"{API}{path}", timeout=10)
    assert r.status_code == 401
