const express = require("express");
const {
  getCustomer,
  getCustomerOrders,
  getCustomerPayments,
  getCustomerTickets,
  listCustomers,
} = require("../controllers/customers.controller");
const requireAuth = require("../middleware/auth.middleware");
const {
  validateCustomerCode,
  validateCustomerSearch,
} = require("../middleware/business-validation.middleware");

const router = express.Router();

router.use(requireAuth);
router.get("/", validateCustomerSearch, listCustomers);
router.get("/:customerCode/orders", validateCustomerCode, getCustomerOrders);
router.get("/:customerCode/payments", validateCustomerCode, getCustomerPayments);
router.get("/:customerCode/tickets", validateCustomerCode, getCustomerTickets);
router.get("/:customerCode", validateCustomerCode, getCustomer);

module.exports = router;
