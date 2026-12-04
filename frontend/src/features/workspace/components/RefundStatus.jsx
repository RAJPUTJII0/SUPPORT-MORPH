import { useCallback } from "react";
import { RotateCcw } from "lucide-react";
import { getCustomerPayments } from "../../../services/supportApi";
import ResourceState from "./ResourceState";
import StatusBadge from "./StatusBadge";
import WorkspaceCard from "./WorkspaceCard";
import { formatDate, formatMinorUnits } from "./formatters";
import useApiResource from "../hooks/useApiResource";

export default function RefundStatus({
  customerCode,
  filters = {},
  density = "comfortable",
}) {
  const loadPayments = useCallback(async () => {
    if (!customerCode) return null;
    const response = await getCustomerPayments(customerCode);
    return response.payments;
  }, [customerCode]);
  const { data: payments, status, error, retry } = useApiResource(loadPayments);
  const refunds = (payments || [])
    .filter((payment) => {
      const activeRefund = ["pending", "completed"].includes(payment.refundStatus);
      const hasRefundRecord = activeRefund;
      return filters.refundStatus
        ? payment.refundStatus === filters.refundStatus
        : filters.includeRefundHistory
          ? hasRefundRecord
          : activeRefund;
    })
    .slice(0, filters.includeRefundHistory ? undefined : density === "compact" ? 3 : 6);

  return (
    <WorkspaceCard
      id="refund-status"
      title="Refund status"
      description={filters.includeRefundHistory ? "Recorded refund history" : "Refunds linked to payments"}
      icon={RotateCcw}
      density={density}
    >
      {status === "failed" || status === "loading" || status === "idle" || status === "empty" ? (
        <ResourceState
          status={status}
          error={error}
          onRetry={retry}
          emptyTitle="No active refunds"
          emptyMessage={customerCode ? "No refund records need attention." : "Select a customer to check refunds."}
        />
      ) : refunds.length === 0 ? (
        <ResourceState
          status="empty"
          emptyTitle="No active refunds"
          emptyMessage="No pending or completed refunds were found."
        />
      ) : (
        <div className="space-y-3">
          {refunds.map((payment) => (
            <article key={payment._id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-ink">{payment.transactionCode}</p>
                <StatusBadge value={payment.refundStatus} />
              </div>
              <p className="mt-2 text-xs text-muted">
                {payment.orderId?.orderCode || "Order"} · Updated {formatDate(payment.updatedAt)}
              </p>
              <p className="mt-1 text-sm font-bold text-ink">{formatMinorUnits(payment.refundAmount)}</p>
            </article>
          ))}
        </div>
      )}
    </WorkspaceCard>
  );
}
