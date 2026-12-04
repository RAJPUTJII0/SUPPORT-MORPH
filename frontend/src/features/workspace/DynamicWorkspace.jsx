import {
  ChevronDown,
  Eye,
  EyeOff,
  Pin,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  getApiErrorMessage,
  getPreferences,
  submitFeedback,
  updatePreference,
} from "../../services/supportApi";
import { loadDashboardData, selectTicket } from "./workspaceSlice";
import {
  COMPONENT_REGISTRY,
  DEFAULT_WORKSPACE_LAYOUT,
} from "./componentRegistry";
import {
  buildContextualNavigation,
  buildRequirementLabels,
  buildSuggestedWorkflow,
} from "./workspaceNavigation";

const GRID_SPAN_CLASSES = Object.freeze({
  4: "md:col-span-1 xl:col-span-4",
  6: "md:col-span-2 xl:col-span-6",
  8: "md:col-span-2 xl:col-span-8",
  12: "md:col-span-2 xl:col-span-12",
});
const DENSITIES = new Set(["compact", "expanded"]);

function getReferenceId(reference) {
  if (typeof reference === "string") return reference;
  return reference?._id || reference?.id || null;
}

function getDefaultComponents() {
  return DEFAULT_WORKSPACE_LAYOUT.map(({ componentId, desktopColumns }) => ({
    componentId,
    priority: null,
    gridSpan: desktopColumns,
    density: "compact",
    filters: {},
  }));
}

function getComponentLabel(componentId) {
  return componentId
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/^./, (letter) => letter.toUpperCase());
}

export default function DynamicWorkspace({
  layoutConfiguration,
  loading = false,
  onReset,
  onRefresh,
}) {
  const dispatch = useDispatch();
  const [preferences, setPreferences] = useState(null);
  const [preferenceBusy, setPreferenceBusy] = useState(false);
  const [preferenceError, setPreferenceError] = useState("");
  const [preferenceMessage, setPreferenceMessage] = useState("");
  const [sessionHiddenState, setSessionHiddenState] = useState({
    layoutConfiguration: null,
    componentIds: [],
  });
  const {
    selectedCustomerCode,
    selectedTicketId,
    recentTickets,
  } = useSelector((state) => state.workspace);
  const selectedTicket = recentTickets.find(
    (ticket) => ticket._id === selectedTicketId
  );
  const selectedOrderId = getReferenceId(selectedTicket?.orderId);
  const configuredComponents =
    layoutConfiguration?.components || getDefaultComponents();
  const hiddenComponentIds = new Set(preferences?.hiddenComponents || []);
  const explicitlyRequestedIds = new Set(
    layoutConfiguration?.requirements?.requestedComponentIds || []
  );
  const sessionHiddenComponentIds =
    sessionHiddenState.layoutConfiguration === layoutConfiguration
      ? sessionHiddenState.componentIds
      : [];
  const sessionHiddenIds = new Set(sessionHiddenComponentIds);
  const components = configuredComponents.filter(
    (component) =>
      !sessionHiddenIds.has(component.componentId) &&
      (!layoutConfiguration ||
        !hiddenComponentIds.has(component.componentId) ||
        explicitlyRequestedIds.has(component.componentId))
  );
  const contextualNavigation = buildContextualNavigation(components);
  const suggestedWorkflow = layoutConfiguration
    ? buildSuggestedWorkflow(components)
    : [];
  const requirementLabels = buildRequirementLabels(
    layoutConfiguration?.requirements
  );
  const customerCode = layoutConfiguration
    ? layoutConfiguration.customerCode
    : selectedCustomerCode;
  const componentIds = components.map((component) => component.componentId);
  const hasDuplicateComponents = new Set(componentIds).size !== componentIds.length;
  const invalidComponent = components.find(
    ({ componentId, gridSpan, density }) =>
      !COMPONENT_REGISTRY[componentId] ||
      !GRID_SPAN_CLASSES[gridSpan] ||
      !DENSITIES.has(density)
  );

  useEffect(() => {
    let active = true;
    getPreferences()
      .then((loadedPreferences) => {
        if (active) setPreferences(loadedPreferences);
      })
      .catch((error) => {
        if (active) setPreferenceError(getApiErrorMessage(error));
      });

    return () => {
      active = false;
    };
  }, []);

  async function handlePreferenceAction(action, componentId) {
    setPreferenceBusy(true);
    setPreferenceError("");
    setPreferenceMessage("");
    try {
      const updatedPreferences = await updatePreference(action, componentId);
      setPreferences(updatedPreferences);
      if (action === "hide") {
        setSessionHiddenState((current) => {
          const currentIds =
            current.layoutConfiguration === layoutConfiguration
              ? current.componentIds
              : [];
          return {
            layoutConfiguration,
            componentIds: currentIds.includes(componentId)
              ? currentIds
              : [...currentIds, componentId],
          };
        });
      } else if (action === "show") {
        setSessionHiddenState((current) => ({
          layoutConfiguration,
          componentIds:
            current.layoutConfiguration === layoutConfiguration
              ? current.componentIds.filter((id) => id !== componentId)
              : [],
        }));
      }
      const label = componentId ? getComponentLabel(componentId) : "Personalization";
      setPreferenceMessage(
        action === "reset"
          ? "Personalization reset. Neutral scores and cleared pins affect future generated workspaces."
          : action === "hide"
            ? `${label} hidden from this workspace. Other preference changes apply to the next generated workspace.`
            : `${label} preference saved. Scores and pins affect the next generated workspace.`
      );
    } catch (error) {
      setPreferenceError(getApiErrorMessage(error));
    } finally {
      setPreferenceBusy(false);
    }
  }

  async function handleFeedback(helpful, componentId) {
    setPreferenceBusy(true);
    setPreferenceError("");
    setPreferenceMessage("");
    try {
      const response = await submitFeedback(helpful, componentId);
      setPreferences(response.preferences);
      setPreferenceMessage(
        componentId
          ? `${getComponentLabel(componentId)} feedback saved for future priority scores.`
          : "Workspace feedback saved. It does not change individual component scores."
      );
    } catch (error) {
      setPreferenceError(getApiErrorMessage(error));
    } finally {
      setPreferenceBusy(false);
    }
  }

  if (hasDuplicateComponents || invalidComponent) {
    return (
      <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
        The workspace configuration contains an unsupported or duplicate component.
      </p>
    );
  }

  return (
    <section className="mt-8 scroll-mt-24" aria-busy={loading}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-ink">Support workspace</h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
              {layoutConfiguration ? "Adaptive view" : "Default view"}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            Components are selected from the registry and ranked by data relevance, intent, urgency, explicit priority, and saved preference.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handlePreferenceAction("reset")}
            disabled={preferenceBusy}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RotateCcw size={14} />
            Reset personalization
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-white hover:text-brand"
          >
            Refresh queue
            <ChevronDown size={14} className="rotate-[-90deg]" />
          </button>
          <button
            type="button"
            onClick={onReset}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RotateCcw size={14} />
            Reset dashboard
          </button>
        </div>
      </div>

      {loading && (
        <p className="mb-3 rounded-xl bg-blue-50 px-3 py-2 text-xs font-medium text-brand" role="status">
          Reconfiguring the workspace…
        </p>
      )}

      {preferenceError && (
        <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
          {preferenceError}
        </p>
      )}
      {preferenceMessage && (
        <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800" role="status">
          {preferenceMessage}
        </p>
      )}

      {layoutConfiguration && (
        <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50/70 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles size={15} className="text-brand" aria-hidden="true" />
            {layoutConfiguration.intents.length ? (
              layoutConfiguration.intents.map((intent) => (
                <span
                  key={intent}
                  className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-brand"
                >
                  {intent.replaceAll("_", " ")}
                </span>
              ))
            ) : requirementLabels.length > 0 ? (
              requirementLabels.map((label) => (
                <span
                  key={label}
                  className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-brand"
                >
                  {label}
                </span>
              ))
            ) : (
              <span className="text-xs font-semibold text-slate-600">
                {layoutConfiguration.clarificationRequired
                  ? "Needs clarification"
                  : "Workspace request"}
              </span>
            )}
            <span className="ml-auto text-[11px] font-medium text-slate-600">
              {layoutConfiguration.detectionMode === "gemini" ? "Gemini" : "Keyword fallback"}
              {" · "}Urgency {layoutConfiguration.urgency}
              {" · "}Customer {customerCode || "not selected"}
            </span>
          </div>
          {layoutConfiguration.clarificationRequired ? (
            <p className="mt-2 text-xs leading-5 text-amber-800" role="status">
              {layoutConfiguration.clarificationQuestion}
            </p>
          ) : (
            <p className="mt-2 text-[11px] leading-5 text-slate-600">
              Highest relevance is used when intents overlap. Scores are ordered from highest to lowest; higher scores receive wider cards.
            </p>
          )}
        </div>
      )}

      {contextualNavigation.length > 0 && (
        <nav
          className="mb-4 flex flex-wrap items-center gap-2"
          aria-label="Contextual workspace navigation"
        >
          <span className="mr-1 text-[11px] font-semibold text-slate-500">Jump to</span>
          {contextualNavigation.map(({ componentId, label, sectionId }) => (
            <a
              key={componentId}
              href={`#${sectionId}`}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-blue-200 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {label}
            </a>
          ))}
        </nav>
      )}

      {suggestedWorkflow.length > 0 && (
        <section className="mb-4 rounded-xl border border-slate-200 bg-white p-3" aria-label="Suggested workflow">
          <h3 className="text-[11px] font-bold text-slate-700">Suggested workflow</h3>
          <ol className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5">
            {suggestedWorkflow.map((step, index) => (
              <li key={step} className="text-[11px] leading-5 text-slate-600">
                <span className="mr-1 font-bold text-brand">{index + 1}.</span>
                {step}
              </li>
            ))}
          </ol>
        </section>
      )}

      {layoutConfiguration && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
          <span className="mr-1 text-xs font-semibold text-slate-600">Was this workspace helpful?</span>
          <button
            type="button"
            aria-pressed={preferences?.workspaceFeedback === true}
            onClick={() => handleFeedback(true)}
            disabled={preferenceBusy}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${preferences?.workspaceFeedback === true ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600 hover:bg-emerald-50"}`}
          >
            <ThumbsUp size={13} />
            Helpful
          </button>
          <button
            type="button"
            aria-pressed={preferences?.workspaceFeedback === false}
            onClick={() => handleFeedback(false)}
            disabled={preferenceBusy}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${preferences?.workspaceFeedback === false ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600 hover:bg-amber-50"}`}
          >
            <ThumbsDown size={13} />
            Not helpful
          </button>
          {preferences?.hiddenComponents?.length > 0 && (
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold text-slate-400">Hidden</span>
              {preferences.hiddenComponents.map((componentId) => (
                <button
                  key={componentId}
                  type="button"
                  onClick={() => handlePreferenceAction("show", componentId)}
                  disabled={preferenceBusy}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-200 disabled:opacity-60"
                  aria-label={`Show ${getComponentLabel(componentId)}`}
                >
                  <Eye size={12} />
                  {getComponentLabel(componentId)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {components.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-muted">
          No panels match yet. Clarify the request or reset the dashboard to return to the default workspace.
        </p>
      ) : (
        <div
          className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12"
          aria-label="Customer support workspace"
        >
          {components.map((layoutItem) => {
            const Component = COMPONENT_REGISTRY[layoutItem.componentId];
            return (
              <div
                key={`${layoutItem.componentId}:${JSON.stringify(layoutItem.filters || {})}`}
                className={`col-span-1 min-w-0 ${GRID_SPAN_CLASSES[layoutItem.gridSpan]}`}
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  {layoutItem.priority !== null && (
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                      Priority {layoutItem.priority}
                    </span>
                  )}
                  {layoutConfiguration && preferences && (
                    <div className="flex flex-wrap items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => handleFeedback(true, layoutItem.componentId)}
                        disabled={preferenceBusy}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-semibold text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-60"
                        aria-label={`Mark ${getComponentLabel(layoutItem.componentId)} useful`}
                      >
                        <ThumbsUp size={12} />
                        Useful
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFeedback(false, layoutItem.componentId)}
                        disabled={preferenceBusy}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-semibold text-slate-500 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-60"
                        aria-label={`Mark ${getComponentLabel(layoutItem.componentId)} unnecessary`}
                      >
                        <ThumbsDown size={12} />
                        Not useful
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handlePreferenceAction(
                            preferences.pinnedComponents.includes(layoutItem.componentId)
                              ? "unpin"
                              : "pin",
                            layoutItem.componentId
                          )
                        }
                        disabled={preferenceBusy}
                        aria-pressed={preferences.pinnedComponents.includes(layoutItem.componentId)}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-semibold text-slate-500 hover:bg-blue-50 hover:text-brand disabled:opacity-60"
                      >
                        <Pin size={12} />
                        {preferences.pinnedComponents.includes(layoutItem.componentId)
                          ? "Unpin"
                          : "Pin"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handlePreferenceAction("hide", layoutItem.componentId)
                        }
                        disabled={preferenceBusy}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-ink disabled:opacity-60"
                        aria-label={`Hide ${getComponentLabel(layoutItem.componentId)}`}
                      >
                        <EyeOff size={12} />
                        Hide
                      </button>
                    </div>
                  )}
                </div>
                <Component
                  customerCode={customerCode}
                  orderId={selectedOrderId}
                  ticketId={selectedTicketId}
                  selectedTicketId={selectedTicketId}
                  filters={layoutItem.filters || {}}
                  density={layoutItem.density}
                  onTicketSelect={(ticketId) => dispatch(selectTicket(ticketId))}
                  onTicketUpdated={() => dispatch(loadDashboardData())}
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
