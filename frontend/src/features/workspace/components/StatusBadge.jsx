const STATUS_STYLES = {
  open: "bg-amber-50 text-amber-700 ring-amber-600/10",
  in_progress: "bg-blue-50 text-blue-700 ring-blue-600/10",
  resolved: "bg-emerald-50 text-emerald-700 ring-emerald-600/10",
  pending: "bg-amber-50 text-amber-700 ring-amber-600/10",
  failed: "bg-red-50 text-red-700 ring-red-600/10",
  successful: "bg-emerald-50 text-emerald-700 ring-emerald-600/10",
  completed: "bg-emerald-50 text-emerald-700 ring-emerald-600/10",
  delayed: "bg-red-50 text-red-700 ring-red-600/10",
  shipped: "bg-blue-50 text-blue-700 ring-blue-600/10",
  delivered: "bg-emerald-50 text-emerald-700 ring-emerald-600/10",
  processing: "bg-slate-100 text-slate-600 ring-slate-500/10",
  urgent: "bg-red-50 text-red-700 ring-red-600/10",
  high: "bg-orange-50 text-orange-700 ring-orange-600/10",
  medium: "bg-amber-50 text-amber-700 ring-amber-600/10",
  low: "bg-slate-100 text-slate-600 ring-slate-500/10",
  not_initiated: "bg-slate-100 text-slate-600 ring-slate-500/10",
  not_required: "bg-slate-100 text-slate-600 ring-slate-500/10",
};

function formatLabel(value = "") {
  return value.replaceAll("_", " ");
}

export default function StatusBadge({ value }) {
  const normalized = value || "unknown";
  const classes = STATUS_STYLES[normalized] || "bg-slate-100 text-slate-600 ring-slate-500/10";

  return (
    <span className={`inline-flex max-w-full items-center rounded-full px-2.5 py-1 text-[10px] font-bold capitalize ring-1 ring-inset ${classes}`}>
      {formatLabel(normalized)}
    </span>
  );
}
