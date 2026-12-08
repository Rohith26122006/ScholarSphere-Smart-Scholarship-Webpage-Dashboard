const asyncHandler = require("express-async-handler");
const SavedSearch = require("../models/SavedSearch");

const MAX_SAVED_SEARCHES = 10;

// @route   GET /api/saved-searches
// @desc    List the logged-in student's saved searches
// @access  Private/Student
const getSavedSearches = asyncHandler(async (req, res) => {
  const searches = await SavedSearch.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.status(200).json({ success: true, searches });
});

// @route   POST /api/saved-searches
// @desc    Save a named search filter combination
// @access  Private/Student
const createSavedSearch = asyncHandler(async (req, res) => {
  const { name, filters } = req.body;

  if (!name || !name.trim()) {
    res.status(400);
    throw new Error("A name is required to save a search");
  }

  const count = await SavedSearch.countDocuments({ user: req.user._id });
  if (count >= MAX_SAVED_SEARCHES) {
    res.status(400);
    throw new Error(`You can save up to ${MAX_SAVED_SEARCHES} searches - delete one to add more`);
  }

  const savedSearch = await SavedSearch.create({
    user: req.user._id,
    name: name.trim(),
    filters: {
      search: filters?.search || "",
      categories: Array.isArray(filters?.categories) ? filters.categories : [],
      sort: filters?.sort || "deadline-asc",
      minAmount: filters?.minAmount ?? null,
      maxAmount: filters?.maxAmount ?? null,
    },
  });

  res.status(201).json({ success: true, message: "Search saved", savedSearch });
});

// @route   DELETE /api/saved-searches/:id
// @desc    Delete a saved search
// @access  Private/Student (own only)
const deleteSavedSearch = asyncHandler(async (req, res) => {
  const search = await SavedSearch.findById(req.params.id);

  if (!search) {
    res.status(404);
    throw new Error("Saved search not found");
  }
  if (String(search.user) !== String(req.user._id)) {
    res.status(403);
    throw new Error("You cannot delete another user's saved search");
  }

  await search.deleteOne();
  res.status(200).json({ success: true, message: "Saved search deleted" });
});

module.exports = { getSavedSearches, createSavedSearch, deleteSavedSearch };
