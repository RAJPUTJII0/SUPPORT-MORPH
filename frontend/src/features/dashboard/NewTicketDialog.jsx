import { useState } from "react";
import { AlertCircle, LoaderCircle, X } from "lucide-react";
import { createTicket, getApiErrorMessage } from "../../services/supportApi";

const CATEGORIES = ["payment", "refund", "product", "delivery", "general"];
const PRIORITIES = ["low", "medium", "high", "urgent"];

export default function NewTicketDialog({
  open,
  initialCustomerCode = "",
  onClose,
  onCreated,
}) {
  const [customerCode, setCustomerCode] = useState(initialCustomerCode);
  const [orderCode, setOrderCode] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("general");
  const [priority, setPriority] = useState("medium");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await createTicket({
        customerCode,
        ...(orderCode.trim() ? { orderCode } : {}),
        subject,
        description,
        category,
        priority,
      });
      onCreated(response.ticket);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-5">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-ticket-title"
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand">Ticket management</p>
            <h2 id="new-ticket-title" className="mt-2 text-xl font-bold text-ink">Create a support ticket</h2>
            <p className="mt-1 text-sm text-muted">The current agent will be assigned automatically.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close new ticket form"
          >
            <X size={19} />
          </button>
        </div>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Customer code">
              <input
                className="form-input py-2.5"
                value={customerCode}
                onChange={(event) => setCustomerCode(event.target.value)}
                placeholder="C101"
                pattern="C[0-9]{3,}"
                title="Use a customer code such as C101."
                required
              />
            </Field>
            <Field label="Order code (optional)">
              <input
                className="form-input py-2.5"
                value={orderCode}
                onChange={(event) => setOrderCode(event.target.value)}
                placeholder="ORD-101"
              />
            </Field>
          </div>

          <Field label="Subject">
            <input
              className="form-input py-2.5"
              minLength={3}
              maxLength={160}
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              placeholder="A short summary of the issue"
              required
            />
          </Field>

          <Field label="Description">
            <textarea
              className="form-input min-h-24 resize-y py-2.5"
              minLength={5}
              maxLength={3000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Add the details the support team needs…"
              required
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category">
              <select className="form-input py-2.5" value={category} onChange={(event) => setCategory(event.target.value)}>
                {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </Field>
            <Field label="Priority">
              <select className="form-input py-2.5" value={priority} onChange={(event) => setPriority(event.target.value)}>
                {PRIORITIES.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </Field>
          </div>

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-700">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              {error}
            </p>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button type="button" onClick={onClose} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">
              Cancel
            </button>
            <button className="primary-button min-w-36" type="submit" disabled={saving}>
              {saving && <LoaderCircle size={16} className="animate-spin" />}
              {saving ? "Creating…" : "Create ticket"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-slate-700">{label}</span>
      {children}
    </label>
  );
}
