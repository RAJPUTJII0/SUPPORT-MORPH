import { AlertCircle, Inbox, LoaderCircle, RefreshCw } from "lucide-react";

export default function ResourceState({
  status,
  error,
  emptyTitle = "Nothing to show yet",
  emptyMessage = "Try another customer or filter.",
  onRetry,
}) {
  if (status === "loading" || status === "idle") {
    return (
      <div className="flex min-h-28 items-center justify-center gap-2 text-sm text-muted" role="status">
        <LoaderCircle className="animate-spin text-brand" size={18} />
        Loading support data…
      </div>
    );
  }

  if (status === "failed") {
    return (
      <div className="flex min-h-28 flex-col items-center justify-center gap-2 text-center" role="alert">
        <AlertCircle className="text-red-500" size={20} />
        <p className="max-w-xs text-sm text-slate-600">{error}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline">
            <RefreshCw size={13} />
            Try again
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-28 flex-col items-center justify-center gap-2 text-center">
      <Inbox className="text-slate-300" size={22} />
      <p className="text-sm font-semibold text-slate-600">{emptyTitle}</p>
      <p className="max-w-xs text-xs leading-5 text-muted">{emptyMessage}</p>
    </div>
  );
}
