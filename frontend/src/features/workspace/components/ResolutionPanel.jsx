import { useCallback, useState } from "react";
import { Check, ClipboardCheck } from "lucide-react";
import {
  getCustomerTickets,
  getTickets,
  getApiErrorMessage,
  updateTicket,
} from "../../../services/supportApi";
import ResourceState from "./ResourceState";
import StatusBadge from "./StatusBadge";
import WorkspaceCard from "./WorkspaceCard";
import useApiResource from "../hooks/useApiResource";

const NEXT_STATUSES = {
  open: ["in_progress"],
  in_progress: ["open", "resolved"],
  resolved: ["in_progress"],
};

export default function ResolutionPanel({
  customerCode,
  ticketId,
  filters = {},
  density = "comfortable",
  onTicketUpdated,
}) {
  const priorityFilter = filters.priority;
  const statusFilter = filters.status;
  const [updatedRecord, setUpdatedRecord] = useState(null);
  const [formState, setFormState] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadTicket = useCallback(async () => {
    if (customerCode && !ticketId) {
      const response = await getCustomerTickets(customerCode);
      return response.tickets[0] || null;
    }

    const response = await getTickets({
      priority: priorityFilter,
      status: statusFilter,
    });
    if (ticketId) {
      return response.tickets.find((ticket) => ticket._id === ticketId) || null;
    }
    return response.tickets[0] || null;
  }, [customerCode, priorityFilter, statusFilter, ticketId]);
  const { data: ticket, status, error, retry } = useApiResource(loadTicket);
  const selectedTicket = updatedRecord && updatedRecord.ticketId === ticket?._id
    ? updatedRecord.ticket
    : ticket;
  const activeFormState = formState?.ticketId === selectedTicket?._id ? formState : null;
  const nextStatus = activeFormState?.status || selectedTicket?.status || "";
  const resolutionNotes = activeFormState?.resolutionNotes ?? selectedTicket?.resolutionNotes ?? "";

  async function handleSubmit(event) {
    event.preventDefault();
    if (!selectedTicket) return;

    setSaving(true);
    setSaveError("");
    try {
      const response = await updateTicket(selectedTicket._id, {
        status: nextStatus,
        resolutionNotes,
      });
      setUpdatedRecord({ ticketId: response.ticket._id, ticket: response.ticket });
      setFormState({
        ticketId: response.ticket._id,
        status: response.ticket.status,
        resolutionNotes: response.ticket.resolutionNotes || "",
      });
      onTicketUpdated?.(response.ticket);
    } catch (requestError) {
      setSaveError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  const loadState = status === "failed" || status === "loading" || status === "idle" || status === "empty";

  return (
    <WorkspaceCard
      id="resolution-panel"
      title="Resolution panel"
      description="Update the selected ticket"
      icon={ClipboardCheck}
      density={density}
      action={selectedTicket ? <StatusBadge value={selectedTicket.status} /> : null}
    >
      {loadState || !selectedTicket ? (
        <ResourceState
          status={status === "succeeded" ? "empty" : status}
          error={error}
          onRetry={retry}
          emptyTitle="Select a ticket"
          emptyMessage="Choose a ticket from the queue to review and update it."
        />
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="rounded-xl bg-slate-50 px-3.5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-ink">{selectedTicket.subject}</p>
              <span className="text-[10px] font-semibold text-slate-400">{selectedTicket.ticketCode}</span>
            </div>
            <p className="mt-1.5 text-xs leading-5 text-slate-600">{selectedTicket.description}</p>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Ticket status</span>
            <select
              className="form-input py-2.5"
              value={nextStatus}
              onChange={(event) => setFormState({
                ticketId: selectedTicket._id,
                status: event.target.value,
                resolutionNotes,
              })}
            >
              {[selectedTicket.status, ...NEXT_STATUSES[selectedTicket.status]].map((option) => (
                <option key={option} value={option}>
                  {option.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Resolution notes</span>
            <textarea
              className="form-input min-h-24 resize-y py-2.5"
              maxLength={3000}
              value={resolutionNotes}
              onChange={(event) => setFormState({
                ticketId: selectedTicket._id,
                status: nextStatus,
                resolutionNotes: event.target.value,
              })}
              placeholder="Add a concise update for the support record…"
            />
          </label>

          {saveError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
              {saveError}
            </p>
          )}

          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] text-muted">
              {selectedTicket.assignedAgent?.name
                ? `Assigned to ${selectedTicket.assignedAgent.name}`
                : "No assigned agent"}
            </p>
            <button className="primary-button px-3 py-2 text-xs" type="submit" disabled={saving}>
              <Check size={14} />
              {saving ? "Saving…" : "Save update"}
            </button>
          </div>
        </form>
      )}
    </WorkspaceCard>
  );
}
