const asyncHandler = require("../middleware/async.middleware");
const componentIds = require("../constants/componentIds");
const Preference = require("../models/preference.model");

function getComponentScores(preference) {
  const storedScores = preference?.componentScores || new Map();
  const scoreEntries =
    storedScores instanceof Map
      ? storedScores
      : new Map(Object.entries(storedScores));

  return Object.fromEntries(
    componentIds.map((componentId) => [
      componentId,
      scoreEntries.get(componentId) ?? 50,
    ])
  );
}

function serializePreference(preference) {
  return {
    pinnedComponents: preference?.pinnedComponents || [],
    hiddenComponents: preference?.hiddenComponents || [],
    componentScores: getComponentScores(preference),
    workspaceFeedback: preference?.workspaceFeedback ?? null,
    workspaceFeedbackAt: preference?.workspaceFeedbackAt ?? null,
  };
}

async function getOrCreatePreference(userId) {
  return Preference.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId } },
    {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );
}

function ensureAllComponentScores(preference) {
  const scores = new Map(preference.componentScores || []);
  for (const componentId of componentIds) {
    if (!scores.has(componentId)) scores.set(componentId, 50);
  }
  preference.componentScores = scores;
}

const getPreferences = asyncHandler(async (req, res) => {
  const preference = await Preference.findOne({ userId: req.user.id });
  return res.status(200).json({ preferences: serializePreference(preference) });
});

const updatePreferences = asyncHandler(async (req, res) => {
  const preference = await getOrCreatePreference(req.user.id);
  const { action, componentId } = req.validatedPreferenceAction;

  if (action === "reset") {
    preference.pinnedComponents = [];
    preference.hiddenComponents = [];
    preference.componentScores = new Map(componentIds.map((id) => [id, 50]));
    preference.workspaceFeedback = null;
    preference.workspaceFeedbackAt = null;
  } else {
    const pinned = new Set(preference.pinnedComponents);
    const hidden = new Set(preference.hiddenComponents);

    if (action === "pin") {
      hidden.delete(componentId);
      pinned.add(componentId);
    } else if (action === "unpin") {
      pinned.delete(componentId);
    } else if (action === "hide") {
      pinned.delete(componentId);
      hidden.add(componentId);
    } else if (action === "show") {
      hidden.delete(componentId);
    }

    preference.pinnedComponents = [...pinned];
    preference.hiddenComponents = [...hidden];
  }

  ensureAllComponentScores(preference);
  await preference.save();
  return res.status(200).json({ preferences: serializePreference(preference) });
});

const recordFeedback = asyncHandler(async (req, res) => {
  const preference = await getOrCreatePreference(req.user.id);
  const { helpful, componentId } = req.validatedFeedback;

  if (componentId) {
    ensureAllComponentScores(preference);
    const currentScore = preference.componentScores.get(componentId) ?? 50;
    const nextScore = Math.max(0, Math.min(100, currentScore + (helpful ? 10 : -10)));
    preference.componentScores.set(componentId, nextScore);
    await preference.save();

    return res.status(200).json({
      preferences: serializePreference(preference),
      componentFeedback: { componentId, helpful, score: nextScore },
    });
  }

  preference.workspaceFeedback = helpful;
  preference.workspaceFeedbackAt = new Date();
  await preference.save();
  return res.status(200).json({
    preferences: serializePreference(preference),
  });
});

module.exports = {
  getPreferences,
  recordFeedback,
  updatePreferences,
};
