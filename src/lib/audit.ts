type AuditEvent = {
  action: string;
  table_name: string;
  source?: string;
  actor_id?: string | null;
  actor_email?: string | null;
  request_id?: string;
  details?: Record<string, unknown>;
};

export async function writeAuditEvent(event: AuditEvent) {
  try {
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!key) throw new Error("Auditoría sin clave de servicio");
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/audit_events`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(event),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (error) {
    console.error("AUDIT_WRITE_FAILED", event.action, event.source, error instanceof Error ? error.message : "error");
  }
}


// A crawler burst must not create hundreds of synchronous POSTs to PostgREST.
// Each public request keeps its event and its own request ID in the batch.
let publicPending: { event: AuditEvent; done: () => void }[] = [];
let flushing = false;
let scheduled: ReturnType<typeof setTimeout> | undefined;
export function enqueuePublicAudit(event: AuditEvent): Promise<void> {
  if (publicPending.length >= 2048) { console.warn("AUDIT_PUBLIC_QUEUE_LIMIT"); return Promise.resolve(); }
  return new Promise(resolve => {
    publicPending.push({event, done: resolve});
    if (!flushing && !scheduled) scheduled = setTimeout(() => { scheduled = undefined; void flushPublicAudit(); }, 40);
  });
}
async function flushPublicAudit() {
  if (flushing) return;
  flushing = true;
  try {
    while (publicPending.length) {
      const batch = publicPending.splice(0, 64);
      try {
        const key = process.env.SUPABASE_SECRET_KEY;
        if (!key) throw new Error("Auditoría sin clave de servicio");
        const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/audit_events`, {
          method: "POST",
          headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify(batch.map(item => item.event)),
          cache: "no-store", signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
      } catch (error) { console.error("AUDIT_PUBLIC_BATCH_FAILED", batch.length, error instanceof Error ? error.message : "error"); }
      finally { batch.forEach(item => item.done()); }
    }
  } finally { flushing = false; }
}
