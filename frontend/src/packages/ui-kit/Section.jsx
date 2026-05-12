/**
 * packages/ui-kit
 * Shared layout primitives consumed by every MFE. Keeps the design
 * system consistent across "independently deployed" apps.
 */
import { motion } from "framer-motion";

export const PageHeader = ({ eyebrow, title, subtitle, action }) => (
  <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between border-b border-[#E5E3DB] pb-6 mb-8">
    <div>
      {eyebrow && (
        <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#5E7A6B] mb-2">
          {eyebrow}
        </div>
      )}
      <h1 className="font-heading text-3xl sm:text-4xl font-bold leading-tight">{title}</h1>
      {subtitle && (
        <p className="text-base text-[#6B6A65] mt-2 max-w-2xl">{subtitle}</p>
      )}
    </div>
    {action && <div>{action}</div>}
  </div>
);

export const StatCard = ({ label, value, hint, accent }) => (
  <motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.4 }}
    className="bg-white border border-[#E5E3DB] rounded-lg p-6 hover:-translate-y-0.5 hover:shadow-sm transition-all"
    data-testid={`stat-card-${(label || "").toLowerCase().replace(/\s+/g, "-")}`}
  >
    <div className="text-xs uppercase tracking-[0.2em] font-semibold text-[#5E7A6B]">{label}</div>
    <div className="font-heading text-3xl font-bold mt-3 text-[#2C2C2A]">{value}</div>
    {hint && <div className="text-sm text-[#6B6A65] mt-2">{hint}</div>}
    {accent && (
      <div className="mt-4 h-1 w-12 rounded-full" style={{ background: accent }} />
    )}
  </motion.div>
);

export const Panel = ({ title, action, children, className = "" }) => (
  <section className={`bg-white border border-[#E5E3DB] rounded-lg ${className}`}>
    {(title || action) && (
      <header className="flex items-center justify-between px-6 py-4 border-b border-[#E5E3DB]">
        {title && <h3 className="font-heading text-lg font-semibold">{title}</h3>}
        {action}
      </header>
    )}
    <div className="p-6">{children}</div>
  </section>
);

export const Pill = ({ tone = "neutral", children }) => {
  const tones = {
    neutral: "bg-[#F2F0EB] text-[#2C2C2A] border-[#E5E3DB]",
    success: "bg-[#E9F0EA] text-[#3F6B4D] border-[#CFE0D3]",
    warning: "bg-[#FBEFD8] text-[#8A5B12] border-[#F1DDB1]",
    error: "bg-[#FBE4E2] text-[#9A302C] border-[#F2C5C2]",
    accent: "bg-[#FBE6DC] text-[#A6432A] border-[#F2C8B5]",
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border ${tones[tone]}`}>
      {children}
    </span>
  );
};
