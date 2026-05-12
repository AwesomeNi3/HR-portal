/**
 * packages/event-bus
 * ------------------------------------------------------------------
 * Pub/sub singleton used by every micro-frontend to communicate
 * without importing each other. This is the file that, in a real
 * Module-Federation setup, would live in a shared workspace package
 * (`workspace:*`) and be hoisted to a singleton at runtime.
 *
 * Used by:
 *   - shell    : auth:* and notification:show
 *   - leave    : emits leave:submitted -> shell shows toast
 *   - chatbot  : emits chat:message-sent -> shell shows unread badge
 */

class EventBus {
  constructor() {
    this.listeners = new Map(); // event -> Set<callback>
  }

  on(event, cb) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(cb);
    return () => this.off(event, cb);
  }

  off(event, cb) {
    const set = this.listeners.get(event);
    if (set) set.delete(cb);
  }

  emit(event, payload) {
    const set = this.listeners.get(event);
    if (!set) return;
    set.forEach((cb) => {
      try { cb(payload); } catch (e) { /* swallow */ }
    });
  }
}

// Cross-MFE singleton (in a real MF setup, exposed as 'event-bus/bus')
const bus = new EventBus();

export const EVENTS = {
  AUTH_LOGIN: "auth:login",
  AUTH_LOGOUT: "auth:logout",
  NOTIFY: "notification:show",
  LEAVE_SUBMITTED: "leave:submitted",
  LEAVE_DECIDED: "leave:decided",
  CHAT_OPENED: "chat:opened",
};

export default bus;
