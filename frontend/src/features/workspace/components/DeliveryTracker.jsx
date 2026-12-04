import { useCallback } from "react";
import { CalendarClock, Truck } from "lucide-react";
import { getCustomerOrders } from "../../../services/supportApi";
import ResourceState from "./ResourceState";
import StatusBadge from "./StatusBadge";
import WorkspaceCard from "./WorkspaceCard";
import { formatDate } from "./formatters";
import useApiResource from "../hooks/useApiResource";

const DELIVERY_PROGRESS = {
  processing: 24,
  shipped: 68,
  delayed: 52,
  delivered: 100,
};

export default function DeliveryTracker({
  customerCode,
  orderId,
  filters = {},
  density = "comfortable",
}) {
  const loadOrders = useCallback(async () => {
    if (!customerCode) return null;
    const response = await getCustomerOrders(customerCode);
    return response.orders;
  }, [customerCode]);
  const { data: orders, status, error, retry } = useApiResource(loadOrders);
  const matchingOrders = (orders || [])
    .filter((order) => !orderId || order._id === orderId || order.orderCode === orderId)
    .filter((order) => !filters.deliveryStatus || order.deliveryStatus === filters.deliveryStatus)
    .slice(0, density === "compact" ? 2 : 4);

  return (
    <WorkspaceCard
      id="delivery-tracker"
      title="Delivery tracker"
      description="Order delivery progress"
      icon={Truck}
      density={density}
    >
      {status === "failed" || status === "loading" || status === "idle" || status === "empty" ? (
        <ResourceState
          status={status}
          error={error}
          onRetry={retry}
          emptyTitle="No delivery records"
          emptyMessage={customerCode ? "No matching delivery information is available." : "Select a customer to track delivery."}
        />
      ) : matchingOrders.length === 0 ? (
        <ResourceState
          status="empty"
          emptyTitle="No matching deliveries"
          emptyMessage="Try another order or clear the delivery filter."
        />
      ) : (
        <div className="space-y-4">
          {matchingOrders.map((order) => (
            <article key={order._id} className="rounded-xl border border-slate-100 p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-ink">{order.orderCode}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
                    <CalendarClock size={12} />
                    Expected {formatDate(order.expectedDeliveryDate)}
                  </p>
                </div>
                <StatusBadge value={order.deliveryStatus} />
              </div>
              <div
                className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-label={`Delivery progress for ${order.orderCode}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={DELIVERY_PROGRESS[order.deliveryStatus] || 0}
              >
                <div
                  className={`h-full rounded-full ${order.deliveryStatus === "delayed" ? "bg-amber-500" : "bg-brand"}`}
                  style={{ width: `${DELIVERY_PROGRESS[order.deliveryStatus] || 0}%` }}
                />
              </div>
            </article>
          ))}
        </div>
      )}
    </WorkspaceCard>
  );
}
