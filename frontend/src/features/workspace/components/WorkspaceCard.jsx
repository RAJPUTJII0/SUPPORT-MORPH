export default function WorkspaceCard({
  id,
  title,
  description,
  icon: Icon,
  density = "comfortable",
  action,
  children,
}) {
  const compact = density === "compact";

  return (
    <section
      id={id}
      className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/[0.025]"
      data-density={density}
    >
      <header className={`flex items-start justify-between gap-3 ${compact ? "px-4 pt-4" : "px-5 pt-5"}`}>
        <div className="flex min-w-0 items-start gap-3">
          {Icon && (
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-brand">
              <Icon size={17} aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-ink">{title}</h2>
            {description && <p className="mt-1 text-xs leading-5 text-muted">{description}</p>}
          </div>
        </div>
        {action && (
          <div className="shrink-0">
            {action}
          </div>
        )}
      </header>
      <div className={`min-w-0 flex-1 ${compact ? "p-4 pt-3" : "p-5 pt-4"}`}>{children}</div>
    </section>
  );
}
