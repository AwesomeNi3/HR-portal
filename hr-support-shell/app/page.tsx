import LeaveManagementApp from "./components/LeaveManagementApp";

export default function Home() {
  return (
    <main className="min-h-screen p-8">
      <h1 className="text-2xl font-bold mb-6">HR Support Portal</h1>
      <LeaveManagementApp />
    </main>
  );
}
