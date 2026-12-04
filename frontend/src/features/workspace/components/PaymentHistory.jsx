import { useCallback } from "react";
import { CreditCard } from "lucide-react";
import { getCustomerPayments } from "../../../services/supportApi";
import ResourceState from "./ResourceState";
import StatusBadge from "./StatusBadge";
import WorkspaceCard from "./WorkspaceCard";
import { formatDate, formatMinorUnits } from "./formatters";
import useApiResource from "../hooks/useApiResource";

export default function PaymentHistory({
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
  const matchingPayments = (payments || [])
    .filter((payment) => !filters.paymentStatus || payment.paymentStatus === filters.paymentStatus)
    .slice(0, density === "compact" ? 3 : 6);

  return (
    <WorkspaceCard
      id="payment-history"
      title="Payment history"
      description="Recent transactions"
      icon={CreditCard}
      density={density}
    >
      {status === "failed" || status === "loading" || status === "idle" || status === "empty" ? (
        <ResourceState
          status={status}
          error={error}
          onRetry={retry}
          emptyTitle="No payment records"
          emptyMessage={customerCode ? "Payments will appear here when available." : "Select a customer to view payments."}
        />
      ) : matchingPayments.length === 0 ? (
        <ResourceState
          status="empty"
          emptyTitle="No matching payments"
          emptyMessage="Try clearing the payment status filter."
        />
      ) : (
        <div className="divide-y divide-slate-100">
          {matchingPayments.map((payment) => (
            <article key={payment._id} className="flex min-w-0 items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-bold text-ink">{payment.transactionCode}</p>
                  <StatusBadge value={payment.paymentStatus} />
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  {payment.orderId?.orderCode || "Order"} · {formatDate(payment.createdAt)}
                </p>
                {payment.failureReason && (
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-red-600">{payment.failureReason}</p>
                )}
                {payment.amountDeducted && (
                  <p className="mt-1 text-[11px] font-semibold text-amber-700">Amount was deducted</p>
                )}
              </div>
              <span className="shrink-0 text-xs font-bold text-ink">
                {formatMinorUnits(payment.amount)}
              </span>
            </article>
          ))}
        </div>
      )}
    </WorkspaceCard>
  );
}
