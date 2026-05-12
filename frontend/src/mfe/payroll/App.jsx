/**
 * mfe/payroll/App.jsx
 * Payroll remote — current payslip card, history table, salary breakdown chart.
 */
import { useEffect, useState } from "react";
import api from "../../packages/api-client";
import { PageHeader, StatCard, Panel, Pill } from "../../packages/ui-kit/Section";
import { Button } from "../../components/ui/button";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "../../components/ui/table";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import { Download } from "lucide-react";

const fmt = (n, c = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: c, maximumFractionDigits: 0 }).format(n);

const PIE_COLORS = ["#D96C4A", "#5E7A6B", "#E89B3F", "#A67C52"];

export default function PayrollApp() {
  const [payslips, setPayslips] = useState([]);
  const [summary, setSummary] = useState({ ytd_gross: 0, ytd_net: 0, ytd_tax: 0, trend: [] });

  useEffect(() => {
    Promise.all([api.get("/payroll/payslips"), api.get("/payroll/summary")])
      .then(([p, s]) => { setPayslips(p.data); setSummary(s.data); });
  }, []);

  const latest = payslips[0];
  const breakdown = latest
    ? [
        { name: "Net pay",   value: latest.net },
        { name: "Tax",       value: latest.tax },
        { name: "Pension",   value: latest.pension },
        { name: "Benefits",  value: latest.benefits },
      ]
    : [];

  return (
    <div>
      <PageHeader
        eyebrow="MFE · payroll/App"
        title="Payroll"
        subtitle="A clean view of your compensation, deductions, and history. Independently deployed; same design tokens."
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <StatCard label="YTD gross" value={fmt(summary.ytd_gross)} hint="Year to date" accent="#D96C4A"/>
        <StatCard label="YTD net"   value={fmt(summary.ytd_net)}   hint="After deductions" accent="#5E7A6B"/>
        <StatCard label="YTD tax"   value={fmt(summary.ytd_tax)}   hint="Federal + state" accent="#E89B3F"/>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {latest && (
          <Panel
            className="lg:col-span-1 tracing-top"
            title={`Latest payslip · ${latest.period}`}
            action={<Button variant="outline" className="border-[#E5E3DB] hover:bg-[#F2F0EB] h-9" data-testid="download-payslip-btn"><Download className="w-4 h-4 mr-1.5" strokeWidth={1.6}/>PDF</Button>}
          >
            <div className="space-y-3">
              <Row label="Gross"     value={fmt(latest.gross)} />
              <Row label="Tax"       value={`- ${fmt(latest.tax)}`} subtle />
              <Row label="Pension"   value={`- ${fmt(latest.pension)}`} subtle />
              <Row label="Benefits"  value={`- ${fmt(latest.benefits)}`} subtle />
              <div className="border-t border-[#E5E3DB] pt-3 flex items-end justify-between">
                <div>
                  <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#5E7A6B]">Net pay</div>
                  <div className="font-heading text-3xl font-bold mt-1">{fmt(latest.net)}</div>
                </div>
                <Pill tone="success">Paid</Pill>
              </div>
            </div>
          </Panel>
        )}

        <Panel className="lg:col-span-2" title="Net pay trend">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E3DB"/>
                <XAxis dataKey="period" stroke="#6B6A65" tick={{ fontSize: 12 }}/>
                <YAxis stroke="#6B6A65" tick={{ fontSize: 12 }} tickFormatter={(v)=>`$${v/1000}k`}/>
                <Tooltip contentStyle={{ background: "#2C2C2A", color: "#fff", border: "none", borderRadius: 6, fontSize: 12 }} />
                <Bar dataKey="net" radius={[4,4,0,0]} fill="#D96C4A" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        <Panel title="Latest breakdown">
          <div className="h-56">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={breakdown} dataKey="value" innerRadius={50} outerRadius={80} paddingAngle={2}>
                  {breakdown.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Legend wrapperStyle={{ fontSize: 12 }}/>
                <Tooltip contentStyle={{ background: "#2C2C2A", color: "#fff", border: "none", borderRadius: 6, fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Payslip history" className="lg:col-span-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead><TableHead>Gross</TableHead><TableHead>Tax</TableHead><TableHead>Net</TableHead><TableHead>Issued</TableHead><TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payslips.map((p) => (
                <TableRow key={p.id} data-testid={`payslip-row-${p.period}`}>
                  <TableCell className="font-medium">{p.period}</TableCell>
                  <TableCell>{fmt(p.gross)}</TableCell>
                  <TableCell className="text-[#6B6A65]">{fmt(p.tax)}</TableCell>
                  <TableCell className="font-semibold">{fmt(p.net)}</TableCell>
                  <TableCell className="text-[#6B6A65]">{p.issued_at}</TableCell>
                  <TableCell><Button size="sm" variant="ghost" className="text-[#5E7A6B] hover:bg-[#F2F0EB] h-8"><Download className="w-3.5 h-3.5"/></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      </div>
    </div>
  );
}

const Row = ({ label, value, subtle }) => (
  <div className="flex items-baseline justify-between">
    <span className={`text-sm ${subtle ? "text-[#6B6A65]" : "text-[#2C2C2A]"}`}>{label}</span>
    <span className={`font-medium ${subtle ? "text-[#6B6A65]" : "text-[#2C2C2A]"}`}>{value}</span>
  </div>
);
