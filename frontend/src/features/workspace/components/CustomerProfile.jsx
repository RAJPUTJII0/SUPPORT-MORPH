import { useCallback } from "react";
import { Mail, MapPin, Phone, UserRound } from "lucide-react";
import { getCustomer } from "../../../services/supportApi";
import ResourceState from "./ResourceState";
import WorkspaceCard from "./WorkspaceCard";
import useApiResource from "../hooks/useApiResource";

export default function CustomerProfile({ customerCode, density = "comfortable" }) {
  const loadCustomer = useCallback(async () => {
    if (!customerCode) return null;
    const response = await getCustomer(customerCode);
    return response.customer;
  }, [customerCode]);
  const { data: customer, status, error, retry } = useApiResource(loadCustomer);

  return (
    <WorkspaceCard
      id="customer-profile"
      title="Customer profile"
      description="Contact and account details"
      icon={UserRound}
      density={density}
    >
      {status !== "succeeded" ? (
        <ResourceState
          status={status}
          error={error}
          onRetry={retry}
          emptyTitle="Select a customer"
          emptyMessage="Search for a customer to see their profile."
        />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-bold text-brand">
              {customer.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">{customer.name}</p>
              <p className="mt-0.5 text-xs font-medium text-muted">{customer.customerCode}</p>
            </div>
          </div>
          <div className={`space-y-3 border-t border-slate-100 pt-4 ${density === "compact" ? "text-xs" : "text-sm"}`}>
            <Detail icon={Mail} value={customer.email} />
            <Detail icon={Phone} value={customer.phone} />
            <Detail icon={MapPin} value={customer.address} />
          </div>
        </div>
      )}
    </WorkspaceCard>
  );
}

function Detail({ icon: Icon, value }) {
  return (
    <div className="flex min-w-0 items-start gap-2.5 text-slate-600">
      <Icon className="mt-0.5 shrink-0 text-slate-400" size={15} aria-hidden="true" />
      <span className="min-w-0 break-words leading-5">{value}</span>
    </div>
  );
}
