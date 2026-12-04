const asyncHandler = require("../middleware/async.middleware");
const { detectIntent } = require("../services/intent.service");

const detect = asyncHandler(async (req, res) => {
  const result = await detectIntent(
    req.validatedIntent.prompt,
    req.validatedIntent.currentCustomerCode
  );
  return res.status(200).json(result);
});

module.exports = { detect };
