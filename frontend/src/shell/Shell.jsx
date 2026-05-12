/**
 * shell/Shell.jsx
 * The "Shell App". In a real Next.js + Module-Federation setup this
 * file would dynamically import each remote via:
 *   const EmployeeApp = dynamic(() => import('employee/App'), { ssr:false });
 * Here we simulate that with React.lazy() + Suspense.
 */
import { Suspense, lazy, useEffect, useState } from "react";
import { Routes, Route, NavLink, Navigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "../packages/auth/AuthContext";
import bus, { EVENTS } from "../packages/event-bus";
import { Bell, Users, CalendarDays, Wallet, Bot, LogOut, ChevronDown } from "lucide-react";
import { Toaster, toast } from "sonner";

// Simulated "remote" imports (lazy = code-split = independently deployable bundles)
const EmployeeApp = lazy(() => import("../mfe/employee/App"));
const LeaveApp    = lazy(() => import("../mfe/leave/App"));
const PayrollApp  = lazy(() => import("../mfe/payroll/App"));
const ChatbotApp  = lazy(() => import("../mfe/chatbot/App"));

const NAV = [
  { to: "/directory", label: "Directory", icon: Users,        testid: "nav-directory" },
  { to: "/leave",     label: "Leave",     icon: CalendarDays, testid: "nav-leave" },
  { to: "/payroll",   label: "Payroll",   icon: Wallet,       testid: "nav-payroll" },
  { to: "/assistant", label: "HR Assistant", icon: Bot,       testid: "nav-assistant" },
];

function NotificationBell() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const off = bus.on(EVENTS.NOTIFY, (n) => {
      setItems((prev) => [{ ...n, ts: Date.now() }, ...prev].slice(0, 8));
      if (n?.title) toast(n.title, { description: n.description });
    });
    return off;
  }, []);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative h-9 w-9 grid place-items-center rounded-md border border-[#E5E3DB] bg-white hover:bg-[#F2F0EB] transition-colors"
        data-testid="notification-bell"
      >
        <Bell className="w-4 h-4 text-[#2C2C2A]" strokeWidth={1.5} />
        {items.length > 0 && (
          <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-[#D96C4A] text-white text-[10px] font-semibold grid place-items-center">
            {items.length}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="absolute right-0 mt-2 w-80 bg-white border border-[#E5E3DB] rounded-lg shadow-lg z-50"
          >
            <div className="px-4 py-3 border-b border-[#E5E3DB] text-xs uppercase tracking-[0.2em] font-semibold text-[#5E7A6B]">
              Activity (event-bus)
            </div>
            {items.length === 0 ? (
              <div className="p-6 text-sm text-[#6B6A65]">Nothing yet. Submit a leave or chat with HR.</div>
            ) : (
              <ul className="max-h-80 overflow-auto divide-y divide-[#E5E3DB]">
                {items.map((it, i) => (
                  <li key={i} className="px-4 py-3">
                    <div className="text-sm font-medium text-[#2C2C2A]">{it.title}</div>
                    {it.description && <div className="text-xs text-[#6B6A65] mt-0.5">{it.description}</div>}
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ProfileMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  if (!user) return null;
  const initials = user.name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-md border border-[#E5E3DB] bg-white hover:bg-[#F2F0EB] transition-colors"
        data-testid="profile-menu-trigger"
      >
        <div className="h-7 w-7 rounded-md bg-[#5E7A6B] text-white grid place-items-center font-heading font-semibold text-xs">
          {initials}
        </div>
        <div className="text-sm font-medium hidden sm:block">{user.name.split(" ")[0]}</div>
        <ChevronDown className="w-4 h-4 text-[#6B6A65]" strokeWidth={1.5} />
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-60 bg-white border border-[#E5E3DB] rounded-lg shadow-lg z-50">
          <div className="px-4 py-3 border-b border-[#E5E3DB]">
            <div className="text-sm font-semibold">{user.name}</div>
            <div className="text-xs text-[#6B6A65]">{user.email}</div>
            <div className="text-[10px] uppercase tracking-widest text-[#5E7A6B] mt-1 font-semibold">{user.role}</div>
          </div>
          <button
            onClick={logout}
            className="w-full text-left px-4 py-3 text-sm hover:bg-[#F2F0EB] flex items-center gap-2 text-[#2C2C2A]"
            data-testid="logout-button"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.5} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function MfeFallback({ name }) {
  return (
    <div className="p-12 text-center">
      <div className="inline-flex items-center gap-2 text-sm text-[#6B6A65]">
        <span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" />
        <span className="ml-2">Loading <span className="font-mono">{name}</span> remote…</span>
      </div>
    </div>
  );
}

export default function Shell() {
  const location = useLocation();
  return (
    <div className="min-h-screen bg-[#F9F8F6]">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-[#E5E3DB]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-md bg-[#D96C4A] grid place-items-center text-white font-heading font-bold">A</div>
            <div className="font-heading font-semibold">ACME · People</div>
            <span className="hidden md:inline text-[10px] uppercase tracking-[0.22em] text-[#5E7A6B] font-semibold ml-2 px-2 py-0.5 bg-[#F2F0EB] border border-[#E5E3DB] rounded">
              Shell · 4 remotes
            </span>
          </div>
          <nav className="hidden md:flex items-center gap-1">
            {NAV.map(({ to, label, icon: Icon, testid }) => (
              <NavLink
                key={to}
                to={to}
                data-testid={testid}
                className={({ isActive }) =>
                  `inline-flex items-center gap-2 px-3 h-9 rounded-md text-sm font-medium transition-colors ${
                    isActive ? "bg-[#F2F0EB] text-[#2C2C2A]" : "text-[#6B6A65] hover:text-[#2C2C2A] hover:bg-[#F2F0EB]"
                  }`
                }
              >
                <Icon className="w-4 h-4" strokeWidth={1.5} />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <ProfileMenu />
          </div>
        </div>
        {/* mobile nav */}
        <nav className="md:hidden flex overflow-x-auto px-4 pb-3 gap-1">
          {NAV.map(({ to, label, icon: Icon, testid }) => (
            <NavLink
              key={to}
              to={to}
              data-testid={`${testid}-mobile`}
              className={({ isActive }) =>
                `shrink-0 inline-flex items-center gap-2 px-3 h-9 rounded-md text-sm font-medium transition-colors ${
                  isActive ? "bg-[#F2F0EB] text-[#2C2C2A]" : "text-[#6B6A65] hover:bg-[#F2F0EB]"
                }`
              }
            >
              <Icon className="w-4 h-4" strokeWidth={1.5} />
              {label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <Routes>
              <Route path="/" element={<Navigate to="/directory" replace />} />
              <Route path="/directory/*" element={
                <Suspense fallback={<MfeFallback name="employee/App" />}><EmployeeApp /></Suspense>
              } />
              <Route path="/leave/*" element={
                <Suspense fallback={<MfeFallback name="leave/App" />}><LeaveApp /></Suspense>
              } />
              <Route path="/payroll/*" element={
                <Suspense fallback={<MfeFallback name="payroll/App" />}><PayrollApp /></Suspense>
              } />
              <Route path="/assistant/*" element={
                <Suspense fallback={<MfeFallback name="chatbot/App" />}><ChatbotApp /></Suspense>
              } />
              <Route path="*" element={<Navigate to="/directory" replace />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="border-t border-[#E5E3DB] mt-12">
        <div className="max-w-7xl mx-auto px-6 py-8 text-xs text-[#6B6A65] flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div>
            <span className="font-mono">turborepo</span> · <span className="font-mono">module-federation</span> · <span className="font-mono">event-bus</span> · <span className="font-mono">React 18</span>
          </div>
          <div>© ACME People. Each MFE deploys independently.</div>
        </div>
      </footer>

      <Toaster position="top-right" richColors />
    </div>
  );
}
