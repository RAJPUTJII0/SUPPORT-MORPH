const express = require("express");
const {
  createTicket,
  listTickets,
  updateTicket,
} = require("../controllers/tickets.controller");
const requireAuth = require("../middleware/auth.middleware");
const {
  validateCreateTicket,
  validateTicketFilters,
  validateTicketId,
  validateTicketPatch,
} = require("../middleware/business-validation.middleware");

const router = express.Router();

router.use(requireAuth);
router.get("/", validateTicketFilters, listTickets);
router.post("/", validateCreateTicket, createTicket);
router.patch("/:id", validateTicketId, validateTicketPatch, updateTicket);

module.exports = router;
