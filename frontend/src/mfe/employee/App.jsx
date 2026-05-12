/**
 * mfe/employee/App.jsx
 * Independently deployable Employee Directory remote.
 */
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import api from "../../packages/api-client";
import { PageHeader, Panel, Pill } from "../../packages/ui-kit/Section";
import { Input } from "../../components/ui/input";
import { Button } from "../../components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "../../components/ui/select";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from "../../components/ui/sheet";
import { Search, MapPin, Mail, Phone, X } from "lucide-react";

export default function EmployeeApp() {
  const [employees, setEmployees] = useState([]);
  const [depts, setDepts] = useState([]);
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("all");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    api.get("/employees/departments").then((r) => setDepts(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      api.get("/employees", { params: { q: q || undefined, dept } })
        .then((r) => setEmployees(r.data))
        .catch(() => {});
    }, 180);
    return () => clearTimeout(t);
  }, [q, dept]);

  const grouped = useMemo(() => {
    const map = new Map();
    employees.forEach((e) => {
      if (!map.has(e.department)) map.set(e.department, []);
      map.get(e.department).push(e);
    });
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [employees]);

  return (
    <div>
      <PageHeader
        eyebrow="MFE · employee/App"
        title="People Directory"
        subtitle="A unified view of everyone at ACME. Filter, search, and dig into individual profiles. Loaded independently from the shell."
      />

      <div className="flex flex-col md:flex-row gap-3 mb-8">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B6A65]" strokeWidth={1.5} />
          <Input
            placeholder="Search name, title, email…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-9 bg-white border-[#E5E3DB] h-11"
            data-testid="directory-search-input"
          />
        </div>
        <Select value={dept} onValueChange={setDept}>
          <SelectTrigger className="w-full md:w-56 bg-white border-[#E5E3DB] h-11" data-testid="directory-dept-trigger">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All departments</SelectItem>
            {depts.map((d) => (
              <SelectItem key={d} value={d}>{d}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {grouped.map(([deptName, list], gi) => (
        <section key={deptName} className="mb-10" data-testid={`dept-${deptName.toLowerCase()}`}>
          <div className="flex items-baseline gap-3 mb-4">
            <h3 className="font-heading text-xl font-semibold">{deptName}</h3>
            <span className="text-xs text-[#6B6A65]">{list.length} {list.length === 1 ? "person" : "people"}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {list.map((e, i) => (
              <motion.button
                key={e.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: (gi * 0.05) + (i * 0.03) }}
                onClick={() => setSelected(e)}
                className="text-left bg-white border border-[#E5E3DB] rounded-lg p-5 hover:-translate-y-0.5 hover:shadow-sm transition-all"
                data-testid={`employee-card-${e.id}`}
              >
                <div className="flex items-start gap-4">
                  <img
                    src={e.avatar}
                    alt={e.name}
                    className="h-12 w-12 rounded-md object-cover border border-[#E5E3DB]"
                    onError={(ev) => (ev.currentTarget.style.display = "none")}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-heading font-semibold text-[#2C2C2A] truncate">{e.name}</div>
                    <div className="text-sm text-[#6B6A65] truncate">{e.title}</div>
                    <div className="mt-2 flex items-center gap-2 text-xs text-[#5E7A6B]">
                      <MapPin className="w-3 h-3" strokeWidth={1.6} /> {e.location}
                    </div>
                  </div>
                </div>
              </motion.button>
            ))}
          </div>
        </section>
      ))}

      {employees.length === 0 && (
        <Panel><div className="text-sm text-[#6B6A65]">No employees match your filters.</div></Panel>
      )}

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent side="right" className="bg-white w-full sm:max-w-md border-l border-[#E5E3DB] overflow-y-auto">
          {selected && <EmployeeDetail emp={selected} onClose={() => setSelected(null)} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function EmployeeDetail({ emp, onClose }) {
  const [detail, setDetail] = useState(null);
  useEffect(() => {
    api.get(`/employees/${emp.id}`).then((r) => setDetail(r.data)).catch(() => setDetail(emp));
  }, [emp.id]);
  const d = detail || emp;
  return (
    <div>
      <SheetHeader>
        <SheetTitle className="font-heading text-2xl">{d.name}</SheetTitle>
        <SheetDescription className="text-[#6B6A65]">{d.title} · {d.department}</SheetDescription>
      </SheetHeader>

      <div className="mt-6 flex items-center gap-4">
        <img src={d.avatar} alt={d.name} className="h-20 w-20 rounded-lg object-cover border border-[#E5E3DB]" />
        <div className="space-y-2 text-sm">
          <div className="flex items-center gap-2 text-[#2C2C2A]"><Mail className="w-4 h-4" strokeWidth={1.5}/>{d.email}</div>
          <div className="flex items-center gap-2 text-[#2C2C2A]"><Phone className="w-4 h-4" strokeWidth={1.5}/>{d.phone}</div>
          <div className="flex items-center gap-2 text-[#2C2C2A]"><MapPin className="w-4 h-4" strokeWidth={1.5}/>{d.location}</div>
        </div>
      </div>

      <div className="mt-6">
        <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#5E7A6B] mb-2">About</div>
        <p className="text-sm text-[#2C2C2A] leading-relaxed">{d.bio}</p>
      </div>

      {d.skills && (
        <div className="mt-6">
          <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#5E7A6B] mb-2">Skills</div>
          <div className="flex flex-wrap gap-2">
            {d.skills.map((s) => <Pill key={s} tone="neutral">{s}</Pill>)}
          </div>
        </div>
      )}

      {d.manager && (
        <div className="mt-6">
          <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#5E7A6B] mb-2">Reports to</div>
          <div className="flex items-center gap-3 p-3 bg-[#F9F8F6] border border-[#E5E3DB] rounded-md">
            <img src={d.manager.avatar} className="h-9 w-9 rounded-md object-cover" alt="" />
            <div>
              <div className="text-sm font-medium">{d.manager.name}</div>
              <div className="text-xs text-[#6B6A65]">{d.manager.title}</div>
            </div>
          </div>
        </div>
      )}

      {d.reports && d.reports.length > 0 && (
        <div className="mt-6">
          <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#5E7A6B] mb-2">Direct reports</div>
          <div className="grid grid-cols-1 gap-2">
            {d.reports.map((r) => (
              <div key={r.id} className="flex items-center gap-3 p-3 bg-white border border-[#E5E3DB] rounded-md">
                <img src={r.avatar} className="h-8 w-8 rounded-md object-cover" alt="" />
                <div>
                  <div className="text-sm font-medium">{r.name}</div>
                  <div className="text-xs text-[#6B6A65]">{r.title}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Button onClick={onClose} className="mt-8 w-full bg-[#F2F0EB] hover:bg-[#E5E3DB] text-[#2C2C2A] border border-[#E5E3DB]" data-testid="employee-close-btn">
        <X className="w-4 h-4 mr-2" strokeWidth={1.5}/> Close
      </Button>
    </div>
  );
}
