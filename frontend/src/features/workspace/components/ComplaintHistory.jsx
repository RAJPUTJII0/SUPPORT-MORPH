import { useCallback } from "react";
import { MessageSquareWarning } from "lucide-react";
import { getCustomerTickets } from "../../../services/supportApi";
import ResourceState from "./ResourceState";
import StatusBadge from "./StatusBadge";
import WorkspaceCard from "./WorkspaceCard";
import { formatDate } from "./formatters";
import useApiResource from "../hooks/useApiResource";

export default function ComplaintHistory({
  customerCode,
  ticketId,
  filters = {},
  density = "comfortable",
}) {
  const loadTickets = useCallback(async () => {
    if (!customerCode) return null;
    const response = await getCustomerTickets(customerCode);
    return response.tickets;
  }, [customerCode]);
  const { data: tickets, status, error, retry } = useApiResource(loadTickets);
  const ticketStatus = filters.ticketStatus || filters.status;
  const complaints = (tickets || [])
    .filter((ticket) => ["product", "delivery"].includes(ticket.category))
    .filter((ticket) => !filters.category || ticket.category === filters.category)
    .filter((ticket) => !ticketId || ticket._id === ticketId)
    .filter((ticket) =>
      ticketStatus === "unresolved"
        ? ["open", "in_progress"].includes(ticket.status)
        : !ticketStatus || ticket.status === ticketStatus
    )
    .slice(0, density === "compact" ? 3 : 6);

  return (
    <WorkspaceCard
      id="complaint-history"
      title="Complaint history"
      description="Product and delivery concerns"
      icon={MessageSquareWarning}
      density={density}
    >
      {status === "failed" || status === "loading" || status === "idle" || status === "empty" ? (
        <ResourceState
          status={status}
          error={error}
          onRetry={retry}
          emptyTitle="No complaint history"
          emptyMessage={customerCode ? "Product or delivery complaints will appear here." : "Select a customer to view complaint history."}
        />
      ) : complaints.length === 0 ? (
        <ResourceState
          status="empty"
          emptyTitle="No matching complaints"
          emptyMessage="There are no product or delivery tickets for this filter."
        />
      ) : (
        <div className="space-y-3">
          {complaints.map((ticket) => (
            <article key={ticket._id} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-ink">{ticket.subject}</p>
                <StatusBadge value={ticket.status} />
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted">{ticket.description}</p>
              <p className="mt-1.5 text-[11px] capitalize text-slate-400">
                {ticket.category} · {formatDate(ticket.createdAt)}
              </p>
            </article>
          ))}
        </div>
      )}
    </WorkspaceCard>
  );
}
