import ComplaintHistory from "./components/ComplaintHistory";
import CustomerProfile from "./components/CustomerProfile";
import DeliveryTracker from "./components/DeliveryTracker";
import OrderDetails from "./components/OrderDetails";
import PaymentHistory from "./components/PaymentHistory";
import RefundStatus from "./components/RefundStatus";
import ResolutionPanel from "./components/ResolutionPanel";
import TicketQueue from "./components/TicketQueue";

export const COMPONENT_REGISTRY = Object.freeze({
  CustomerProfile,
  OrderDetails,
  PaymentHistory,
  RefundStatus,
  DeliveryTracker,
  ComplaintHistory,
  TicketQueue,
  ResolutionPanel,
});

export const DEFAULT_WORKSPACE_LAYOUT = Object.freeze([
  { componentId: "CustomerProfile", desktopColumns: 4 },
  { componentId: "TicketQueue", desktopColumns: 8 },
  { componentId: "OrderDetails", desktopColumns: 6 },
  { componentId: "PaymentHistory", desktopColumns: 6 },
  { componentId: "RefundStatus", desktopColumns: 4 },
  { componentId: "DeliveryTracker", desktopColumns: 4 },
  { componentId: "ComplaintHistory", desktopColumns: 4 },
  { componentId: "ResolutionPanel", desktopColumns: 8 },
]);

export const DESKTOP_SPAN_CLASSES = Object.freeze({
  4: "md:col-span-2 xl:col-span-4",
  6: "md:col-span-2 xl:col-span-6",
  8: "md:col-span-2 xl:col-span-8",
  12: "md:col-span-2 xl:col-span-12",
});
