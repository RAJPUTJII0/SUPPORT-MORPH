import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import {
  getApiErrorMessage,
  getCustomers,
  getDashboardStats,
  getTickets,
} from "../../services/supportApi";

export const loadDashboardData = createAsyncThunk(
  "workspace/loadDashboardData",
  async (_, { rejectWithValue }) => {
    try {
      const [statsResponse, ticketsResponse] = await Promise.all([
        getDashboardStats(),
        getTickets(),
      ]);
      return {
        stats: statsResponse.stats,
        recentTickets: ticketsResponse.tickets,
      };
    } catch (error) {
      return rejectWithValue(getApiErrorMessage(error));
    }
  }
);

export const searchCustomers = createAsyncThunk(
  "workspace/searchCustomers",
  async (search, { rejectWithValue }) => {
    try {
      const response = await getCustomers(search);
      return { search, customers: response.customers };
    } catch (error) {
      return rejectWithValue(getApiErrorMessage(error));
    }
  }
);

const workspaceSlice = createSlice({
  name: "workspace",
  initialState: {
    selectedCustomerCode: null,
    selectedTicketId: null,
    commandDraft: "",
    stats: null,
    recentTickets: [],
    dashboardStatus: "idle",
    dashboardError: null,
    customers: [],
    customerSearch: "",
    searchStatus: "idle",
    searchError: null,
    searchRequestId: null,
  },
  reducers: {
    selectCustomer(state, action) {
      state.selectedCustomerCode = action.payload;
      state.selectedTicketId = null;
    },
    selectTicket(state, action) {
      state.selectedTicketId = action.payload;
    },
    setCommandDraft(state, action) {
      state.commandDraft = action.payload;
    },
    clearCustomerSearchError(state) {
      state.searchError = null;
    },
  },
  extraReducers(builder) {
    builder
      .addCase(loadDashboardData.pending, (state) => {
        state.dashboardStatus = "loading";
        state.dashboardError = null;
      })
      .addCase(loadDashboardData.fulfilled, (state, action) => {
        state.dashboardStatus = "succeeded";
        state.stats = action.payload.stats;
        state.recentTickets = action.payload.recentTickets;
      })
      .addCase(loadDashboardData.rejected, (state, action) => {
        state.dashboardStatus = "failed";
        state.dashboardError = action.payload;
      })
      .addCase(searchCustomers.pending, (state, action) => {
        state.searchStatus = "loading";
        state.searchError = null;
        state.searchRequestId = action.meta.requestId;
      })
      .addCase(searchCustomers.fulfilled, (state, action) => {
        if (state.searchRequestId !== action.meta.requestId) return;
        state.searchStatus = "succeeded";
        state.customerSearch = action.payload.search;
        state.customers = action.payload.customers;
      })
      .addCase(searchCustomers.rejected, (state, action) => {
        if (state.searchRequestId !== action.meta.requestId) return;
        state.searchStatus = "failed";
        state.searchError = action.payload;
      });
  },
});

export const {
  clearCustomerSearchError,
  selectCustomer,
  selectTicket,
  setCommandDraft,
} = workspaceSlice.actions;
export default workspaceSlice.reducer;
