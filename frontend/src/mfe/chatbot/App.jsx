/**
 * mfe/chatbot/App.jsx
 * AI HR Assistant remote — conversational UI powered by GPT-5.2 via backend.
 */
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import api from "../../packages/api-client";
import bus, { EVENTS } from "../../packages/event-bus";
import { PageHeader, Panel } from "../../packages/ui-kit/Section";
import { Button } from "../../components/ui/button";
import { Textarea } from "../../components/ui/textarea";
import { Send, Sparkles, Bot, User as UserIcon } from "lucide-react";

const SUGGESTED = [
  "How many vacation days do I have left?",
  "When will my next payslip arrive?",
  "What's the parental leave policy?",
  "How do I update my emergency contact?",
];

function sid() {
  let s = localStorage.getItem("hr_chat_session");
  if (!s) { s = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; localStorage.setItem("hr_chat_session", s); }
  return s;
}

export default function ChatbotApp() {
  const session_id = useRef(sid()).current;
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    api.get("/chat/history", { params: { session_id } })
      .then((r) => setMessages(r.data))
      .catch(() => {});
  }, [session_id]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const send = async (text) => {
    const msg = (text ?? input).trim();
    if (!msg || busy) return;
    setInput("");
    const optimistic = { id: `tmp-${Date.now()}`, role: "user", text: msg };
    setMessages((m) => [...m, optimistic]);
    setBusy(true);
    try {
      const { data } = await api.post("/chat/message", { session_id, message: msg });
      setMessages((m) => [...m, { id: `a-${Date.now()}`, role: "assistant", text: data.reply }]);
      bus.emit(EVENTS.NOTIFY, { title: "Atlas replied", description: data.reply.slice(0, 60) + "…", tone: "success" });
    } catch (e) {
      const detail = e?.response?.data?.detail;
      const msgText = typeof detail === "string" ? detail : "Sorry, I couldn't reach the model.";
      setMessages((m) => [...m, { id: `e-${Date.now()}`, role: "assistant", text: msgText, error: true }]);
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  };

  return (
    <div>
      <PageHeader
        eyebrow="MFE · chatbot/App"
        title="Atlas — your HR co-pilot"
        subtitle="Ask anything about policy, leave, payroll, or onboarding. Powered by GPT-5.2 and the same event-bus that drives the rest of the portal."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Panel className="lg:col-span-2 p-0 overflow-hidden">
          <div ref={scrollRef} className="h-[520px] overflow-y-auto p-6 bg-[#F9F8F6]">
            {messages.length === 0 && (
              <div className="text-center mt-16">
                <div className="inline-flex items-center justify-center h-14 w-14 rounded-xl bg-white border border-[#E5E3DB]">
                  <Sparkles className="w-6 h-6 text-[#D96C4A]" strokeWidth={1.5}/>
                </div>
                <h3 className="font-heading text-2xl font-semibold mt-4">How can I help today?</h3>
                <p className="text-[#6B6A65] mt-2 text-sm max-w-md mx-auto">
                  I'm Atlas — your HR assistant. Try a suggestion below or ask anything in your own words.
                </p>
              </div>
            )}
            <AnimatePresence initial={false}>
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex gap-3 mb-5 ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  data-testid={`chat-message-${m.role}`}
                >
                  {m.role === "assistant" && (
                    <div className="h-8 w-8 rounded-md bg-white border border-[#E5E3DB] grid place-items-center shrink-0">
                      <Bot className="w-4 h-4 text-[#5E7A6B]" strokeWidth={1.5}/>
                    </div>
                  )}
                  <div
                    className={`max-w-[80%] px-4 py-3 rounded-lg text-sm leading-relaxed whitespace-pre-wrap ${
                      m.role === "user"
                        ? "bg-[#D96C4A] text-white"
                        : m.error
                          ? "bg-[#FBE4E2] border border-[#F2C5C2] text-[#9A302C]"
                          : "bg-white border border-[#E5E3DB] text-[#2C2C2A]"
                    }`}
                  >
                    {m.text}
                  </div>
                  {m.role === "user" && (
                    <div className="h-8 w-8 rounded-md bg-[#5E7A6B] text-white grid place-items-center shrink-0">
                      <UserIcon className="w-4 h-4" strokeWidth={1.5}/>
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
            {busy && (
              <div className="flex gap-3 mb-5">
                <div className="h-8 w-8 rounded-md bg-white border border-[#E5E3DB] grid place-items-center"><Bot className="w-4 h-4 text-[#5E7A6B]" strokeWidth={1.5}/></div>
                <div className="bg-white border border-[#E5E3DB] rounded-lg px-4 py-3">
                  <span className="typing-dot"></span> <span className="typing-dot"></span> <span className="typing-dot"></span>
                </div>
              </div>
            )}
          </div>
          <div className="border-t border-[#E5E3DB] p-4 bg-white">
            <div className="flex gap-2">
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Message Atlas… (Enter to send · Shift+Enter for newline)"
                rows={1}
                className="resize-none bg-white border-[#E5E3DB] focus-visible:ring-[#5E7A6B]/30"
                data-testid="chat-input"
              />
              <Button onClick={() => send()} disabled={busy || !input.trim()} className="bg-[#D96C4A] hover:bg-[#C05A3B] text-white shrink-0" data-testid="chat-send-btn">
                <Send className="w-4 h-4" strokeWidth={1.8}/>
              </Button>
            </div>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Try asking">
            <div className="flex flex-col gap-2">
              {SUGGESTED.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  disabled={busy}
                  className="text-left text-sm px-3 py-2 rounded-md border border-[#E5E3DB] bg-white hover:bg-[#F2F0EB] transition-colors"
                  data-testid={`chat-suggestion-${s.slice(0,10).replace(/\s/g,"-").toLowerCase()}`}
                >
                  {s}
                </button>
              ))}
            </div>
          </Panel>
          <Panel title="About Atlas">
            <p className="text-sm text-[#6B6A65] leading-relaxed">
              Atlas runs on <span className="font-mono text-[#2C2C2A]">gpt-5.2</span> via the universal Emergent LLM key.
              Chat history is scoped to your session and never shared.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
