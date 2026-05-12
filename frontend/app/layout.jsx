import "../src/index.css";

export const metadata = {
  title: "ACME People — Enterprise HR Portal",
  description:
    "A micro-frontend HR portal: Directory, Leave, Payroll and an AI HR Assistant — stitched together by a Next.js shell.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
