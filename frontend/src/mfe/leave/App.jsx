/**
 * mfe/leave/App.jsx
 * Leave Management remote — balance, calendar visualization, request form, approval queue.
 */
import { useEffect, useMemo, useState } from "react";
import api from "../../packages/api-client";
import bus, { EVENTS } from "../../packages/event-bus";
import { useAuth } from "../../packages/auth/AuthContext";
import { PageHeader, StatCard, Panel, Pill } from "../../packages/ui-kit/Section";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../../components/ui/dialog";
import { Calendar } from "../../components/ui/calendar";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "../../components/ui/table";
import { Plus, Check, X as XIcon } from "lucide-react";

const TYPE_COLORS = {
  vacation: "#D96C4A",
  sick:     "#E89B3F",
  personal: "#5E7A6B",
};

export default function LeaveApp() {
  const { user } = useAuth();
  const [balance, setBalance] = useState({ vacation: 0, sick: 0, personal: 0 });
  const [requests, setRequests] = useState([]);
  const [allRequests, setAllRequests] = useState([]);
  const [open, setOpen] = useState(false);

  const isAdmin = user?.role === "admin";

  const load = async () => {
    const [b, mine] = await Promise.all([
      api.get("/leave/balance"),
      api.get("/leave/requests", { params: { scope: "mine" } }),
    ]);
    setBalance(b.data);
    setRequests(mine.data);
    if (isAdmin) {
      const all = await api.get("/leave/requests", { params: { scope: "all" } });
      setAllRequests(all.data);
    }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [isAdmin]);

  const decide = async (id, status) => {
    await api.post(`/leave/requests/${id}/decision`, { status });
    bus.emit(EVENTS.LEAVE_DECIDED, { id, status });
    bus.emit(EVENTS.NOTIFY, { title: `Request ${status}`, description: "Approval queue updated", tone: status === "approved" ? "success" : "error" });
    load();
  };

  const calendarDots = useMemo(() => {
    const map = {};
    requests.forEach((r) => {
      const start = new Date(r.start_date);
      const end = new Date(r.end_date);
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const k = d.toISOString().slice(0, 10);
        map[k] = TYPE_COLORS[r.leave_type] || "#5E7A6B";
      }
    });
    return map;
  }, [requests]);

  return (
    <div>
      <PageHeader
        eyebrow="MFE · leave/App"
        title="Leave Management"
        subtitle="Track balances, request time off, and (if you're a manager) approve incoming requests. Notifications bubble up via the event-bus."
        action={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="bg-[#D96C4A] hover:bg-[#C05A3B] text-white h-10" data-testid="leave-new-request-btn">
                <Plus className="w-4 h-4 mr-1.5" strokeWidth={1.8}/> Request leave
              </Button>
            </DialogTrigger>
            <NewLeaveDialog onClose={() => setOpen(false)} onSubmitted={() => { setOpen(false); load(); }} />
          </Dialog>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <StatCard label="Vacation"  value={`${balance.vacation} days`}  hint="Annual paid time off"  accent="#D96C4A"/>
        <StatCard label="Sick"      value={`${balance.sick} days`}      hint="Including dependent care" accent="#E89B3F"/>
        <StatCard label="Personal"  value={`${balance.personal} days`}  hint="No reason required"   accent="#5E7A6B"/>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Panel title="Calendar" className="lg:col-span-2">
          <Calendar
            mode="single"
            modifiers={{ booked: (date) => !!calendarDots[date.toISOString().slice(0, 10)] }}
            modifiersStyles={{
              booked: { fontWeight: 700, color: "#2C2C2A", background: "rgba(217,108,74,0.10)", borderRadius: 6 },
            }}
            className="rounded-md border border-[#E5E3DB] p-3"
          />
          <div className="mt-4 flex flex-wrap gap-3 text-xs text-[#6B6A65]">
            {Object.entries(TYPE_COLORS).map(([k, c]) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: c }} /> {k}
              </span>
            ))}
          </div>
        </Panel>

        <Panel title={isAdmin ? "Approval queue" : "Your history"}>
          <div className="space-y-3 max-h-[380px] overflow-auto pr-1">
            {(isAdmin ? allRequests : requests).map((r) => (
              <div key={r.id} className="border border-[#E5E3DB] rounded-md p-3 bg-[#F9F8F6]" data-testid={`leave-row-${r.id}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium text-sm">
                    {isAdmin && <span className="text-[#6B6A65] mr-1">{r.user_name}:</span>}
                    <span className="capitalize">{r.leave_type}</span>
                  </div>
                  <Pill tone={r.status === "approved" ? "success" : r.status === "rejected" ? "error" : "warning"}>
                    {r.status}
                  </Pill>
                </div>
                <div className="text-xs text-[#6B6A65] mt-1">{r.start_date} → {r.end_date}</div>
                <div className="text-xs text-[#2C2C2A] mt-1 italic">"{r.reason}"</div>
                {isAdmin && r.status === "pending" && (
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" onClick={() => decide(r.id, "approved")} className="bg-[#4A7C59] hover:bg-[#3F6B4D] text-white h-8" data-testid={`approve-${r.id}`}>
                      <Check className="w-3 h-3 mr-1" strokeWidth={2}/> Approve
                    </Button>
                    <Button size="sm" onClick={() => decide(r.id, "rejected")} variant="outline" className="border-[#E5E3DB] h-8" data-testid={`reject-${r.id}`}>
                      <XIcon className="w-3 h-3 mr-1" strokeWidth={2}/> Reject
                    </Button>
                  </div>
                )}
              </div>
            ))}
            {(isAdmin ? allRequests : requests).length === 0 && (
              <div className="text-sm text-[#6B6A65]">No requests yet.</div>
            )}
          </div>
        </Panel>
      </div>

      <Panel title="All my requests" className="mt-6">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Type</TableHead><TableHead>Start</TableHead><TableHead>End</TableHead>
              <TableHead>Reason</TableHead><TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="capitalize">{r.leave_type}</TableCell>
                <TableCell>{r.start_date}</TableCell>
                <TableCell>{r.end_date}</TableCell>
                <TableCell className="text-[#6B6A65] max-w-xs truncate">{r.reason}</TableCell>
                <TableCell><Pill tone={r.status === "approved" ? "success" : r.status === "rejected" ? "error" : "warning"}>{r.status}</Pill></TableCell>
              </TableRow>
            ))}
            {requests.length === 0 && (
              <TableRow><TableCell colSpan={5} className="text-sm text-[#6B6A65]">Nothing yet.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </Panel>
    </div>
  );
}

function NewLeaveDialog({ onSubmitted }) {
  const [leave_type, setType] = useState("vacation");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/leave/requests", { leave_type, start_date: start, end_date: end, reason });
      bus.emit(EVENTS.LEAVE_SUBMITTED, { leave_type, start, end });
      bus.emit(EVENTS.NOTIFY, { title: "Leave request submitted", description: `${leave_type} · ${start} → ${end}`, tone: "success" });
      onSubmitted?.();
    } finally { setBusy(false); }
  };
  return (
    <DialogContent className="bg-white border border-[#E5E3DB]">
      <DialogHeader>
        <DialogTitle className="font-heading text-2xl">New leave request</DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4 mt-2" data-testid="leave-form">
        <div>
          <Label>Type</Label>
          <Select value={leave_type} onValueChange={setType}>
            <SelectTrigger className="bg-white border-[#E5E3DB]" data-testid="leave-type-trigger"><SelectValue/></SelectTrigger>
            <SelectContent>
              <SelectItem value="vacation">Vacation</SelectItem>
              <SelectItem value="sick">Sick</SelectItem>
              <SelectItem value="personal">Personal</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Start date</Label>
            <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} required className="bg-white border-[#E5E3DB]" data-testid="leave-start-input"/>
          </div>
          <div>
            <Label>End date</Label>
            <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} required className="bg-white border-[#E5E3DB]" data-testid="leave-end-input"/>
          </div>
        </div>
        <div>
          <Label>Reason</Label>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} required className="bg-white border-[#E5E3DB]" data-testid="leave-reason-input"/>
        </div>
        <Button type="submit" disabled={busy} className="w-full bg-[#D96C4A] hover:bg-[#C05A3B] text-white" data-testid="leave-submit-btn">
          {busy ? "Submitting…" : "Submit request"}
        </Button>
      </form>
    </DialogContent>
  );
}
