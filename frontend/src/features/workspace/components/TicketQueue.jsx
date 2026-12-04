import { useCallback, useState } from "react";
import { ListFilter, Ticket as TicketIcon } from "lucide-react";
import { getTickets } from "../../../services/supportApi";
import ResourceState from "./ResourceState";
import StatusBadge from "./StatusBadge";
import WorkspaceCard from "./WorkspaceCard";
import { formatDate } from "./formatters";
import useApiResource from "../hooks/useApiResource";

const PRIORITIES = ["all", "urgent", "high", "medium", "low"];
const STATUSES = ["all", "open", "in_progress", "unresolved", "resolved"];

export default function TicketQueue({
  filters = {},
  density = "comfortable",
  selectedTicketId,
  onTicketSelect,
}) {
  const [priority, setPriority] = useState(filters.priority || "all");
  const [statusFilter, setStatusFilter] = useState(
    filters.ticketStatus || filters.status || "all"
  );

  const loadTickets = useCallback(async () => {
    const response = await getTickets({
      priority: priority === "all" ? undefined : priority,
      status:
        statusFilter === "all" || statusFilter === "unresolved"
          ? undefined
          : statusFilter,
    });
    return response.tickets;
  }, [priority, statusFilter]);
  const { data: tickets, status, error, retry } = useApiResource(loadTickets);
  const visibleTickets = (tickets || [])
    .filter(
      (ticket) =>
        !filters.customerCode ||
        ticket.customerId?.customerCode === filters.customerCode
    )
    .filter((ticket) => !filters.category || ticket.category === filters.category)
    .filter((ticket) =>
      statusFilter === "unresolved"
        ? ["open", "in_progress"].includes(ticket.status)
        : statusFilter === "all" || ticket.status === statusFilter
    )
    .slice(0, density === "compact" ? 5 : 10);

  return (
    <WorkspaceCard
      id="ticket-queue"
      title="Recent support tickets"
      description="Select a ticket to open its resolution panel"
      icon={TicketIcon}
      density={density}
      action={
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-500">
          {status === "succeeded" ? visibleTickets.length : "—"}
        </span>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <ListFilter size={14} className="text-slate-400" aria-hidden="true" />
        <FilterSelect
          label="Priority"
          value={priority}
          options={PRIORITIES}
          onChange={setPriority}
        />
        <FilterSelect
          label="Status"
          value={statusFilter}
          options={STATUSES}
          onChange={setStatusFilter}
        />
      </div>

      {status === "failed" || status === "loading" || status === "idle" || status === "empty" ? (
        <ResourceState
          status={status}
          error={error}
          onRetry={retry}
          emptyTitle="No support tickets"
          emptyMessage="Tickets will appear here when customers need help."
        />
      ) : visibleTickets.length === 0 ? (
        <ResourceState
          status="empty"
          emptyTitle="No matching tickets"
          emptyMessage="Try changing the status or priority filter."
        />
      ) : (
        <div className="divide-y divide-slate-100">
          {visibleTickets.map((ticket) => (
            <button
              key={ticket._id}
              type="button"
              onClick={() => onTicketSelect?.(ticket._id)}
              aria-pressed={selectedTicketId === ticket._id}
              className={`flex w-full min-w-0 items-start justify-between gap-3 rounded-xl px-2.5 py-3 text-left transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${selectedTicketId === ticket._id ? "bg-blue-50/70" : ""}`}
            >
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-xs font-bold text-ink">{ticket.subject}</span>
                  <StatusBadge value={ticket.priority} />
                </span>
                <span className="mt-1 block truncate text-[11px] text-muted">
                  {ticket.ticketCode} · {ticket.customerId?.customerCode || "Customer"}
                </span>
                <span className="mt-1 block truncate text-[11px] text-slate-400">
                  {formatDate(ticket.createdAt)}
                  {ticket.assignedAgent?.name ? ` · ${ticket.assignedAgent.name}` : ""}
                </span>
              </span>
              <span className="shrink-0 pt-0.5">
                <StatusBadge value={ticket.status} />
              </span>
            </button>
          ))}
        </div>
      )}
    </WorkspaceCard>
  );
}

function FilterSelect({ label, value, options, onChange }) {
  return (
    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
      <span className="sr-only">{label}</span>
      <select
        aria-label={`Filter tickets by ${label.toLowerCase()}`}
        className="max-w-32 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600 outline-none focus:border-brand focus:ring-2 focus:ring-blue-100"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option === "all" ? `All ${label.toLowerCase()}` : option.replaceAll("_", " ")}
          </option>
        ))}
      </select>
    </label>
  );
}
