import { useState } from "react";
import { motion } from "framer-motion";
import { useAuth } from "../packages/auth/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { ArrowRight, ShieldCheck } from "lucide-react";

export default function Login() {
  const { login, error } = useAuth();
  const [email, setEmail] = useState("admin@acme.com");
  const [password, setPassword] = useState("admin123");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    await login(email, password);
    setBusy(false);
  };

  return (
    <div className="min-h-screen w-full flex grid-bg">
      {/* Left: branding */}
      <div className="hidden lg:flex w-1/2 relative overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1711034724148-804e4fdf576f?crop=entropy&cs=srgb&fm=jpg&w=1600&q=80')",
          }}
        />
        <div className="absolute inset-0 bg-[#F9F8F6]/60 backdrop-blur-[1px]" />
        <div className="relative z-10 p-12 flex flex-col justify-between w-full">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-md bg-[#D96C4A] grid place-items-center text-white font-heading font-bold">
              A
            </div>
            <span className="font-heading font-semibold text-[#2C2C2A]">ACME · People</span>
          </div>
          <div>
            <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#5E7A6B] mb-3">
              Enterprise HR Portal
            </div>
            <h1 className="font-heading text-5xl font-bold leading-[1.05] text-[#2C2C2A] max-w-md">
              Four independently <em className="not-italic text-[#D96C4A]">deployed</em> apps. One quiet workspace.
            </h1>
            <p className="text-[#6B6A65] mt-4 max-w-md">
              Directory · Leave · Payroll · AI HR Assistant — stitched together by a thin shell over Module Federation.
            </p>
            <div className="mt-8 flex items-center gap-3 text-sm text-[#5E7A6B]">
              <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
              SSO-ready · SOC 2 · GDPR
            </div>
          </div>
        </div>
      </div>

      {/* Right: form */}
      <div className="flex-1 flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-white border border-[#E5E3DB] rounded-xl p-8"
        >
          <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#5E7A6B]">
            Sign in
          </div>
          <h2 className="font-heading text-3xl font-bold mt-2">Welcome back.</h2>
          <p className="text-sm text-[#6B6A65] mt-2">
            Use your work email. Demo: <span className="font-mono">admin@acme.com / admin123</span>
          </p>

          <form onSubmit={submit} className="mt-8 space-y-5" data-testid="login-form">
            <div>
              <Label htmlFor="email" className="text-sm">Work email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 bg-white border-[#E5E3DB] focus-visible:ring-[#5E7A6B]/30"
                data-testid="login-email-input"
                required
              />
            </div>
            <div>
              <Label htmlFor="password" className="text-sm">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 bg-white border-[#E5E3DB] focus-visible:ring-[#5E7A6B]/30"
                data-testid="login-password-input"
                required
              />
            </div>

            {error && (
              <div className="text-sm text-[#D3524E] bg-[#FBE4E2] border border-[#F2C5C2] rounded-md px-3 py-2" data-testid="login-error">
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={busy}
              className="w-full bg-[#D96C4A] hover:bg-[#C05A3B] text-white active:scale-[0.98] transition-transform h-11"
              data-testid="login-submit-button"
            >
              {busy ? "Signing in…" : (<>Sign in <ArrowRight className="w-4 h-4 ml-2" strokeWidth={1.8} /></>)}
            </Button>

            <div className="text-xs text-[#6B6A65] text-center pt-2">
              Try as employee: <span className="font-mono">priya@acme.com / employee123</span>
            </div>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
