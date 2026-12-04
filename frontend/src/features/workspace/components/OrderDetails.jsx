import { useCallback } from "react";
import { CalendarDays, Package } from "lucide-react";
import { getCustomerOrders } from "../../../services/supportApi";
import ResourceState from "./ResourceState";
import StatusBadge from "./StatusBadge";
import WorkspaceCard from "./WorkspaceCard";
import { formatDate, formatMinorUnits } from "./formatters";
import useApiResource from "../hooks/useApiResource";

export default function OrderDetails({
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
    .filter((order) => !filters.orderStatus || order.orderStatus === filters.orderStatus)
    .filter(
      (order) =>
        !filters.deliveryStatus || order.deliveryStatus === filters.deliveryStatus
    );
  const selectedOrder = matchingOrders.find(
    (order) => order._id === orderId || order.orderCode === orderId
  ) || matchingOrders[0];
  const visibleOrders = filters.orderHistory
    ? matchingOrders
    : selectedOrder
      ? [selectedOrder]
      : [];

  return (
    <WorkspaceCard
      id="order-details"
      title="Order details"
      description="Items, totals and order progress"
      icon={Package}
      density={density}
    >
      {status !== "succeeded" ? (
        <ResourceState
          status={status}
          error={error}
          onRetry={retry}
          emptyTitle="No orders to show"
          emptyMessage={customerCode ? "This customer has no matching orders." : "Select a customer to view orders."}
        />
      ) : visibleOrders.length === 0 ? (
        <ResourceState
          status="empty"
          emptyTitle={filters.orderHistory ? "No matching orders" : "Order not found"}
          emptyMessage={
            filters.orderHistory
              ? "This customer has no orders matching the selected filters."
              : "The selected order is not associated with this customer."
          }
        />
      ) : (
        <div className="space-y-4">
          {visibleOrders.map((order) => (
            <article key={order._id} className="space-y-3 border-b border-slate-100 pb-4 last:border-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-ink">{order.orderCode}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                    <CalendarDays size={13} />
                    Expected {formatDate(order.expectedDeliveryDate)}
                  </p>
                </div>
                <StatusBadge value={order.orderStatus} />
              </div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
                {order.items.map((item, index) => (
                  <div key={`${item.productName}-${index}`} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-700">{item.productName}</p>
                      <p className="mt-0.5 text-[11px] text-muted">Qty {item.quantity}</p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-ink">
                      {formatMinorUnits(item.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-muted">Delivery</span>
                <StatusBadge value={order.deliveryStatus} />
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-xs font-semibold text-slate-600">Order total</span>
                <span className="text-sm font-bold text-ink">{formatMinorUnits(order.totalAmount)}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </WorkspaceCard>
  );
}
