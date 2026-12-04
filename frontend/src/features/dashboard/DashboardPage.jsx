import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  CircleAlert,
  Command,
  Headphones,
  LifeBuoy,
  LoaderCircle,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  UsersRound,
  WalletCards,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { logout } from "../auth/authSlice";
import {
  clearCustomerSearchError,
  loadDashboardData,
  searchCustomers,
  selectCustomer,
  selectTicket,
  setCommandDraft,
} from "../workspace/workspaceSlice";
import { generateWorkspace } from "../../services/supportApi";
import DynamicWorkspace from "../workspace/DynamicWorkspace";
import NewTicketDialog from "./NewTicketDialog";
import { isGlobalUrgentWorkspace } from "../workspace/workspaceNavigation";

const NAV_ITEMS = [
  { label: "Overview", href: "#overview", icon: BarChart3 },
  { label: "Customers", href: "#customer-search", icon: UsersRound },
  { label: "Workspace", href: "#workspace", icon: Command },
  { label: "Ticket queue", href: "#ticket-queue", icon: Ticket },
];

export default function DashboardPage() {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const {
    selectedCustomerCode,
    commandDraft,
    stats,
    dashboardStatus,
    dashboardError,
    customers,
    searchStatus,
    searchError,
  } = useSelector((state) => state.workspace);
  const [searchText, setSearchText] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [commandFeedback, setCommandFeedback] = useState(null);
  const [workspaceConfiguration, setWorkspaceConfiguration] = useState(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [ticketDialogOpen, setTicketDialogOpen] = useState(false);
  const customerSelectionInitialized = useRef(false);

  useEffect(() => {
    dispatch(loadDashboardData());
    dispatch(searchCustomers(""));
  }, [dispatch]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      dispatch(searchCustomers(searchText.trim()));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [dispatch, searchText]);

  useEffect(() => {
    if (customerSelectionInitialized.current || customers.length === 0) return;
    customerSelectionInitialized.current = true;
    if (!selectedCustomerCode) dispatch(selectCustomer(customers[0].customerCode));
  }, [customers, dispatch, selectedCustomerCode]);

  async function handleCommandSubmit(event) {
    event.preventDefault();
    if (!commandDraft.trim()) {
      setCommandFeedback({
        message: "Enter a support request to detect its intent.",
      });
      return;
    }

    setCommandFeedback(null);
    setWorkspaceLoading(true);
    dispatch(selectTicket(null));
    try {
      const result = await generateWorkspace(
        commandDraft.trim(),
        selectedCustomerCode,
        workspaceConfiguration?.intents || [],
        workspaceConfiguration?.requirements || null
      );
      setWorkspaceConfiguration(result);

      if (result.customerCode) {
        dispatch(selectCustomer(result.customerCode));
        setSearchText(result.customerCode);
      } else if (isGlobalUrgentWorkspace(result)) {
        dispatch(selectCustomer(null));
        setSearchText("");
      }
    } catch (error) {
      const requestErrorMessage = error.response?.data?.error?.message;
      const isTimeout = ["ECONNABORTED", "ETIMEDOUT"].includes(error.code);
      const isNetworkError = !error.response && Boolean(error.request);
      setCommandFeedback({
        message: requestErrorMessage || (
          isTimeout
            ? "Workspace generation timed out while waiting for intent detection."
            : isNetworkError
              ? "Could not reach the workspace API. Check the backend connection."
              : "Workspace generation failed. Please try again."
        ),
      });
    } finally {
      setWorkspaceLoading(false);
    }
  }

  function handleResetDashboard() {
    setWorkspaceConfiguration(null);
    setCommandFeedback(null);
    dispatch(setCommandDraft(""));
    dispatch(selectTicket(null));
  }

  async function handleLogout() {
    setLogoutError("");
    try {
      await dispatch(logout()).unwrap();
    } catch (error) {
      setLogoutError(error || "Unable to sign out. Please try again.");
    }
  }

  function handleTicketCreated(ticket) {
    dispatch(selectCustomer(ticket.customerId.customerCode));
    dispatch(selectTicket(ticket._id));
    dispatch(loadDashboardData());
    setTicketDialogOpen(false);
  }

  const statCards = [
    { key: "customers", label: "Customers", icon: UsersRound, tone: "blue" },
    { key: "tickets", label: "Total tickets", icon: Ticket, tone: "violet" },
    { key: "openTickets", label: "Open tickets", icon: Headphones, tone: "amber" },
    { key: "urgentTickets", label: "Urgent", icon: CircleAlert, tone: "red" },
    { key: "failedPayments", label: "Failed payments", icon: WalletCards, tone: "orange" },
    { key: "pendingRefunds", label: "Pending refunds", icon: CheckCircle2, tone: "green" },
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[68px] max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="inline-flex shrink-0 items-center gap-2.5" aria-label="SupportMorph dashboard">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-white shadow-md shadow-blue-600/20">
              <LifeBuoy size={21} />
            </span>
            <span className="text-lg font-bold tracking-tight">SupportMorph</span>
          </Link>

          <div className="hidden items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-brand md:flex">
            <ShieldCheck size={14} />
            Secure support workspace
          </div>

          <div className="flex min-w-0 items-center gap-3">
            <div className="hidden min-w-0 text-right sm:block">
              <p className="truncate text-sm font-semibold text-ink">{user?.name}</p>
              <p className="truncate text-xs text-muted">{user?.email}</p>
            </div>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-100 text-xs font-bold text-sky-800" aria-hidden="true">
              {user?.name?.slice(0, 1).toUpperCase()}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
            >
              <LogOut size={16} />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1600px] lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="hidden border-r border-slate-200/80 bg-white lg:block">
          <nav className="sticky top-[68px] flex min-h-[calc(100vh-68px)] flex-col px-4 py-7" aria-label="Main navigation">
            <p className="px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Workspace</p>
            <div className="mt-3 space-y-1">
              {NAV_ITEMS.map(({ label, href, icon: Icon }, index) => (
                <a
                  key={href}
                  href={href}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${index === 0 ? "bg-blue-50 text-brand" : "text-slate-600 hover:bg-slate-50 hover:text-ink"}`}
                >
                  <Icon size={17} />
                  {label}
                </a>
              ))}
            </div>

            <div className="mt-auto rounded-2xl border border-slate-100 bg-slate-50 p-4">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-brand shadow-sm">
                <Sparkles size={17} />
              </span>
              <p className="mt-3 text-xs font-bold text-ink">Intent-led support</p>
              <p className="mt-1 text-[11px] leading-5 text-muted">
                Commands now select and arrange the support panels needed for the task.
              </p>
            </div>
          </nav>
        </aside>

        <main className="min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-9">
          <div className="mb-5 flex gap-2 overflow-x-auto pb-1 lg:hidden" aria-label="Mobile navigation">
            {NAV_ITEMS.map(({ label, href, icon: Icon }) => (
              <a key={href} href={href} className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600">
                <Icon size={14} />
                {label}
              </a>
            ))}
          </div>

          <section id="overview" className="scroll-mt-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand">Support overview</p>
                <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                  Good day, {user?.name?.split(" ")[0] || "Agent"}
                </h1>
                <p className="mt-1.5 text-sm text-muted">
                  Customer records and queue activity, all in one place.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTicketDialogOpen(true)}
                className="primary-button"
              >
                <Plus size={17} />
                New ticket
              </button>
            </div>

            {logoutError && (
              <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                {logoutError}
              </p>
            )}

            <section className="mt-6 rounded-2xl bg-gradient-to-r from-[#20365c] via-[#294d87] to-[#386de4] p-5 text-white shadow-lg shadow-blue-900/10 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-2xl">
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-blue-50">
                    <Sparkles size={12} />
                    Workspace command
                  </div>
                  <h2 className="mt-3 text-lg font-bold sm:text-xl">What can we help you resolve?</h2>
                  <p className="mt-1 text-xs leading-5 text-blue-100">
                    Describe the issue in English or Hinglish to build a focused support workspace.
                  </p>
                </div>
                <span className="hidden rounded-xl bg-white/10 p-3 text-blue-100 sm:block">
                  <Command size={22} />
                </span>
              </div>

              <form className="mt-4 flex flex-col gap-2 rounded-2xl bg-white p-2 sm:flex-row" onSubmit={handleCommandSubmit}>
                <label className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5">
                  <Sparkles className="shrink-0 text-brand" size={18} />
                  <span className="sr-only">Support command</span>
                  <input
                    className="min-w-0 flex-1 border-0 bg-transparent py-2 text-sm text-ink outline-none placeholder:text-slate-400 focus:ring-0"
                    value={commandDraft}
                    onChange={(event) => {
                      dispatch(setCommandDraft(event.target.value));
                      setCommandFeedback(null);
                    }}
                    disabled={workspaceLoading}
                    placeholder="e.g. Failed payment aur pending refund C101 ke liye"
                  />
                </label>
                <button
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-wait disabled:opacity-70"
                  type="submit"
                  disabled={workspaceLoading}
                >
                  {workspaceLoading ? "Building workspace…" : "Adapt workspace"}
                  {workspaceLoading ? (
                    <LoaderCircle className="animate-spin" size={16} />
                  ) : (
                    <Sparkles size={16} />
                  )}
                </button>
              </form>
              {commandFeedback && (
                <p
                  role="alert"
                  className="mt-3 flex items-start gap-2 text-xs leading-5 text-red-100"
                >
                  {commandFeedback.message}
                </p>
              )}
            </section>
          </section>

          <section id="customer-search" className="mt-7 scroll-mt-24">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-ink">Find a customer</h2>
                <p className="mt-1 text-xs text-muted">Search by customer code, name, or email.</p>
              </div>
              {selectedCustomerCode && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-brand">
                  <CheckCircle2 size={13} />
                  Active · {selectedCustomerCode}
                </span>
              )}
            </div>

            <div className="relative mt-3 max-w-2xl">
              <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 shadow-sm transition focus-within:border-brand focus-within:ring-4 focus-within:ring-blue-100">
                <Search className="shrink-0 text-slate-400" size={18} />
                <span className="sr-only">Search customers</span>
                <input
                  className="min-w-0 flex-1 border-0 bg-transparent py-3 text-sm text-ink outline-none placeholder:text-slate-400 focus:ring-0"
                  value={searchText}
                  onFocus={() => setSearchOpen(true)}
                  onBlur={() => window.setTimeout(() => setSearchOpen(false), 120)}
                  disabled={workspaceLoading}
                  onChange={(event) => {
                    setSearchText(event.target.value);
                    setSearchOpen(true);
                    dispatch(clearCustomerSearchError());
                  }}
                  placeholder="Search customers…"
                  role="combobox"
                  aria-expanded={searchOpen && Boolean(searchText.trim())}
                  aria-controls="customer-search-results"
                  aria-autocomplete="list"
                />
                {searchText && (
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setSearchText("");
                      setSearchOpen(false);
                      dispatch(searchCustomers(""));
                    }}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Clear customer search"
                  >
                    <X size={15} />
                  </button>
                )}
              </label>
              {searchOpen && searchText.trim() && (
                <div
                  id="customer-search-results"
                  role="listbox"
                  className="absolute left-0 right-0 top-full z-20 mt-2 max-h-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
                >
                  {searchStatus === "loading" && (
                    <p className="flex items-center gap-2 px-3 py-3 text-xs text-muted" role="status">
                      <LoaderCircle size={14} className="animate-spin text-brand" />
                      Searching customers…
                    </p>
                  )}
                  {searchStatus === "failed" && (
                    <p className="px-3 py-3 text-xs text-red-700" role="alert">{searchError}</p>
                  )}
                  {searchStatus === "succeeded" && customers.length === 0 && (
                    <p className="px-3 py-3 text-xs text-muted">No customers match that search.</p>
                  )}
                  {searchStatus === "succeeded" && customers.map((customer) => (
                    <button
                      key={customer._id}
                      type="button"
                      disabled={workspaceLoading}
                      role="option"
                      aria-selected={selectedCustomerCode === customer.customerCode}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        dispatch(selectCustomer(customer.customerCode));
                        dispatch(setCommandDraft(""));
                        setWorkspaceConfiguration(null);
                        setCommandFeedback(null);
                        setSearchText(`${customer.customerCode} · ${customer.name}`);
                        setSearchOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-50 aria-selected:bg-blue-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-bold text-ink">{customer.name}</span>
                        <span className="mt-0.5 block truncate text-[11px] text-muted">{customer.email}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">{customer.customerCode}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section id="overview-stats" className="mt-7 scroll-mt-24">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-ink">Support at a glance</h2>
                <p className="mt-1 text-xs text-muted">Live totals from your support records.</p>
              </div>
              {dashboardStatus === "failed" && (
                <button type="button" onClick={() => dispatch(loadDashboardData())} className="text-xs font-semibold text-brand hover:underline">
                  Retry
                </button>
              )}
            </div>
            {dashboardStatus === "failed" && (
              <p role="alert" className="mb-3 rounded-xl bg-red-50 px-3.5 py-3 text-xs text-red-700">{dashboardError}</p>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              {statCards.map(({ key, label, icon: Icon, tone }) => (
                <StatCard
                  key={key}
                  label={label}
                  value={stats?.[key]}
                  loading={dashboardStatus === "loading" || dashboardStatus === "idle"}
                  icon={Icon}
                  tone={tone}
                />
              ))}
            </div>
          </section>

          <div id="workspace" className="scroll-mt-24">
            <DynamicWorkspace
              layoutConfiguration={workspaceConfiguration}
              loading={workspaceLoading}
              onReset={handleResetDashboard}
              onRefresh={() => dispatch(loadDashboardData())}
            />
          </div>
        </main>
      </div>

      <NewTicketDialog
        key={selectedCustomerCode || "new-ticket"}
        open={ticketDialogOpen}
        initialCustomerCode={selectedCustomerCode || ""}
        onClose={() => setTicketDialogOpen(false)}
        onCreated={handleTicketCreated}
      />
    </div>
  );
}

function StatCard({ label, value, loading, icon: Icon, tone }) {
  const tones = {
    blue: "bg-blue-50 text-blue-700",
    violet: "bg-violet-50 text-violet-700",
    amber: "bg-amber-50 text-amber-700",
    red: "bg-red-50 text-red-700",
    orange: "bg-orange-50 text-orange-700",
    green: "bg-emerald-50 text-emerald-700",
  };

  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <span className={`grid h-8 w-8 place-items-center rounded-xl ${tones[tone]}`}>
        <Icon size={16} />
      </span>
      <p className="mt-4 text-[11px] font-medium text-muted">{label}</p>
      {loading ? (
        <span className="mt-1 block h-7 w-12 animate-pulse rounded-md bg-slate-100" aria-label={`Loading ${label}`} />
      ) : (
        <p className="mt-0.5 text-xl font-bold tracking-tight text-ink">{value ?? "—"}</p>
      )}
    </article>
  );
}
