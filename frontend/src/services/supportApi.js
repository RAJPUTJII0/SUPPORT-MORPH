import api from "./api";

function toQueryString(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  const query = params.toString();
  return query ? `?${query}` : "";
}

export async function getCustomers(search = "") {
  const { data } = await api.get("/customers", {
    params: search ? { search } : undefined,
  });
  return data;
}

export async function getCustomer(customerCode) {
  const { data } = await api.get(`/customers/${encodeURIComponent(customerCode)}`);
  return data;
}

export async function getCustomerOrders(customerCode) {
  const { data } = await api.get(
    `/customers/${encodeURIComponent(customerCode)}/orders`
  );
  return data;
}

export async function getCustomerPayments(customerCode) {
  const { data } = await api.get(
    `/customers/${encodeURIComponent(customerCode)}/payments`
  );
  return data;
}

export async function getCustomerTickets(customerCode) {
  const { data } = await api.get(
    `/customers/${encodeURIComponent(customerCode)}/tickets`
  );
  return data;
}

export async function getTickets(filters = {}) {
  const { data } = await api.get(`/tickets${toQueryString(filters)}`);
  return data;
}

export async function createTicket(ticket) {
  const { data } = await api.post("/tickets", ticket);
  return data;
}

export async function updateTicket(ticketId, updates) {
  const { data } = await api.patch(`/tickets/${encodeURIComponent(ticketId)}`, updates);
  return data;
}

export async function getDashboardStats() {
  const { data } = await api.get("/dashboard/stats");
  return data;
}

export async function detectIntent(prompt, currentCustomerCode = null) {
  const { data } = await api.post("/intent/detect", {
    prompt,
    currentCustomerCode,
  });
  return data;
}

export async function generateWorkspace(
  prompt,
  currentCustomerCode = null,
  currentIntents = [],
  currentRequirements = null
) {
  const { data } = await api.post(
    "/workspace/generate",
    {
      prompt,
      currentCustomerCode,
      currentIntents,
      ...(currentRequirements ? { currentRequirements } : {}),
    },
    { timeout: 35000 }
  );
  return data;
}

export async function getPreferences() {
  const { data } = await api.get("/preferences");
  return data.preferences;
}

export async function updatePreference(action, componentId) {
  const body = componentId ? { action, componentId } : { action };
  const { data } = await api.patch("/preferences", body);
  return data.preferences;
}

export async function submitFeedback(helpful, componentId) {
  const body = componentId ? { helpful, componentId } : { helpful };
  const { data } = await api.post("/feedback", body);
  return data;
}

export function getApiErrorMessage(error) {
  return (
    error.response?.data?.error?.message ||
    "Could not load support data. Check your connection and try again."
  );
}
