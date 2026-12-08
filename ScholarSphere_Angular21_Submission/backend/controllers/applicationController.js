const path = require("path");
const fs = require("fs");
const asyncHandler = require("express-async-handler");
const Application = require("../models/Application");
const Scholarship = require("../models/Scholarship");
const { notifyUser, notifyAllAdmins } = require("../utils/notify");
const { sendEmail } = require("../utils/sendEmail");

// @route   POST /api/applications
// @desc    Submit an application to a scholarship, with document uploads
// @access  Private/Student
const applyForScholarship = asyncHandler(async (req, res) => {
  const { scholarshipId, additionalNotes, documentNames } = req.body;

  if (!scholarshipId) {
    res.status(400);
    throw new Error("scholarshipId is required");
  }

  const scholarship = await Scholarship.findById(scholarshipId);
  if (!scholarship) {
    res.status(404);
    throw new Error("Scholarship not found");
  }

  if (scholarship.status !== "active") {
    res.status(400);
    throw new Error("This scholarship is not currently accepting applications");
  }

  const now = new Date();
  if (now < scholarship.applicationStartDate) {
    res.status(400);
    throw new Error("Applications for this scholarship have not opened yet");
  }
  if (now > scholarship.applicationDeadline) {
    res.status(400);
    throw new Error("The application deadline for this scholarship has passed");
  }

  if (scholarship.filledSlots >= scholarship.totalSlots) {
    res.status(400);
    throw new Error("This scholarship has no remaining slots");
  }

  const existing = await Application.findOne({
    student: req.user._id,
    scholarship: scholarshipId,
  });
  if (existing) {
    res.status(400);
    throw new Error("You have already applied for this scholarship");
  }

  // Parse the parallel document-name labels the client sent (JSON array string),
  // falling back to each file's original name if labels weren't provided.
  let labels = [];
  if (documentNames) {
    try {
      labels = JSON.parse(documentNames);
    } catch {
      labels = [];
    }
  }

  const documents = (req.files || []).map((file, index) => ({
    name: labels[index] || file.originalname,
    filePath: path.relative(path.join(__dirname, ".."), file.path),
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
  }));

  const application = await Application.create({
    student: req.user._id,
    scholarship: scholarshipId,
    additionalNotes: additionalNotes || "",
    documents,
  });

  // Best-effort: never let a notification failure block the response.
  // The applicant just successfully submitted - that must always succeed.
  notifyAllAdmins({
    type: "application-submitted",
    title: "New Scholarship Application",
    message: `${req.user.name} applied for "${scholarship.title}"`,
    relatedApplication: application._id,
    relatedScholarship: scholarship._id,
  });

  res.status(201).json({
    success: true,
    message: "Application submitted successfully",
    application,
  });
});

// @route   GET /api/applications/my
// @desc    Get the logged-in student's own applications
// @access  Private/Student
const getMyApplications = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 10 } = req.query;

  const filter = { student: req.user._id };
  if (status) filter.status = status;

  const pageNum = Math.max(Number(page), 1);
  const limitNum = Math.min(Math.max(Number(limit), 1), 50);
  const skip = (pageNum - 1) * limitNum;

  const [applications, total] = await Promise.all([
    Application.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate("scholarship", "title provider amount applicationDeadline status"),
    Application.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    count: applications.length,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
    applications,
  });
});

// @route   GET /api/applications/:id
// @desc    Get a single application's details.
//          Students can only view their own; admins can view any.
// @access  Private
const getApplicationById = asyncHandler(async (req, res) => {
  const application = await Application.findById(req.params.id)
    .populate("scholarship")
    .populate("student", "name email phone")
    .populate("reviewedBy", "name email");

  if (!application) {
    res.status(404);
    throw new Error("Application not found");
  }

  const isOwner = String(application.student._id) === String(req.user._id);
  const isAdmin = req.user.role === "admin";

  if (!isOwner && !isAdmin) {
    res.status(403);
    throw new Error("You are not authorized to view this application");
  }

  res.status(200).json({ success: true, application });
});

// @route   DELETE /api/applications/:id
// @desc    Withdraw an application (only allowed while still "pending")
// @access  Private/Student (own application only)
const withdrawApplication = asyncHandler(async (req, res) => {
  const application = await Application.findById(req.params.id);

  if (!application) {
    res.status(404);
    throw new Error("Application not found");
  }

  if (String(application.student) !== String(req.user._id)) {
    res.status(403);
    throw new Error("You can only withdraw your own applications");
  }

  if (application.status !== "pending") {
    res.status(400);
    throw new Error(
      `Cannot withdraw an application that is already ${application.status}`
    );
  }

  // Clean up uploaded files from disk to avoid orphaned storage
  application.documents.forEach((doc) => {
    const fullPath = path.join(__dirname, "..", doc.filePath);
    fs.unlink(fullPath, () => {}); // best-effort; ignore errors (e.g. already missing)
  });

  await application.deleteOne();

  res.status(200).json({
    success: true,
    message: "Application withdrawn successfully",
  });
});

// @route   GET /api/applications
// @desc    List all applications (optionally filtered by scholarship/status/student)
// @access  Private/Admin
const getAllApplications = asyncHandler(async (req, res) => {
  const { scholarship, status, page = 1, limit = 10 } = req.query;

  const filter = {};
  if (scholarship) filter.scholarship = scholarship;
  if (status) filter.status = status;

  const pageNum = Math.max(Number(page), 1);
  const limitNum = Math.min(Math.max(Number(limit), 1), 50);
  const skip = (pageNum - 1) * limitNum;

  const [applications, total] = await Promise.all([
    Application.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate("student", "name email")
      .populate("scholarship", "title provider amount"),
    Application.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    count: applications.length,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
    applications,
  });
});

// @route   GET /api/applications/:id/documents/:docIndex
// @desc    Securely download/view a single uploaded document.
//          Only the owning student or an admin may access it - documents
//          are never served from a public static folder to prevent one
//          student from guessing another's file URL.
// @access  Private
const downloadDocument = asyncHandler(async (req, res) => {
  const application = await Application.findById(req.params.id);

  if (!application) {
    res.status(404);
    throw new Error("Application not found");
  }

  const isOwner = String(application.student) === String(req.user._id);
  const isAdmin = req.user.role === "admin";
  if (!isOwner && !isAdmin) {
    res.status(403);
    throw new Error("You are not authorized to access this document");
  }

  const doc = application.documents[Number(req.params.docIndex)];
  if (!doc) {
    res.status(404);
    throw new Error("Document not found");
  }

  const fullPath = path.join(__dirname, "..", doc.filePath);
  if (!fs.existsSync(fullPath)) {
    res.status(404);
    throw new Error("File no longer exists on the server");
  }

  res.download(fullPath, doc.originalName);
});

// @route   PATCH /api/applications/:id/status
// @desc    Move an application through the review workflow:
//            pending -> under-review -> approved | rejected
//            pending -> approved | rejected (direct decision also allowed)
//          Once an application is "approved" or "rejected" it is final -
//          this keeps the filledSlots counter trustworthy (no silent
//          re-approvals that would double-count a slot).
// @access  Private/Admin
const updateApplicationStatus = asyncHandler(async (req, res) => {
  const { status, reviewNotes } = req.body;
  const VALID_STATUSES = ["under-review", "approved", "rejected"];

  if (!VALID_STATUSES.includes(status)) {
    res.status(400);
    throw new Error("Status must be under-review, approved, or rejected");
  }

  const application = await Application.findById(req.params.id);
  if (!application) {
    res.status(404);
    throw new Error("Application not found");
  }

  if (["approved", "rejected"].includes(application.status)) {
    res.status(400);
    throw new Error(
      `This application has already been ${application.status} and cannot be changed`
    );
  }

  // Approving reserves a slot. Use an atomic conditional update
  // (findOneAndUpdate with a guard on filledSlots < totalSlots) rather than
  // "read filledSlots, check, then write" - the latter has a race window
  // where two concurrent approvals could both pass the check and overfill
  // the scholarship. This works safely even without MongoDB transactions.
  if (status === "approved") {
    const scholarship = await Scholarship.findOneAndUpdate(
      {
        _id: application.scholarship,
        $expr: { $lt: ["$filledSlots", "$totalSlots"] },
      },
      { $inc: { filledSlots: 1 } },
      { new: true }
    );

    if (!scholarship) {
      res.status(400);
      throw new Error(
        "No remaining slots for this scholarship - cannot approve"
      );
    }

    // Auto-close the scholarship once every slot is filled so it stops
    // accepting new applications.
    if (scholarship.filledSlots >= scholarship.totalSlots) {
      scholarship.status = "closed";
      await scholarship.save();
    }
  }

  application.status = status;
  application.reviewedBy = req.user._id;
  application.reviewNotes = reviewNotes || "";
  application.reviewedAt = new Date();
  await application.save();

  // Look up the student + scholarship title for the notification/email
  // without blocking the response on it being perfect - best effort only.
  const populated = await application.populate([
    { path: "student", select: "name email" },
    { path: "scholarship", select: "title" },
  ]);

  const statusLabel = {
    "under-review": "is now under review",
    approved: "has been approved",
    rejected: "was not approved",
  }[status];

  const notificationMessage = `Your application for "${populated.scholarship.title}" ${statusLabel}.${
    reviewNotes ? ` Note: ${reviewNotes}` : ""
  }`;

  notifyUser(populated.student._id, {
    type: "status-update",
    title: "Application Status Updated",
    message: notificationMessage,
    relatedApplication: application._id,
    relatedScholarship: populated.scholarship._id,
  });

  sendEmail({
    to: populated.student.email,
    subject: `Update on your "${populated.scholarship.title}" application`,
    text: notificationMessage,
  });

  res.status(200).json({
    success: true,
    message: `Application marked as ${status}`,
    application,
  });
});

module.exports = {
  applyForScholarship,
  getMyApplications,
  getApplicationById,
  withdrawApplication,
  getAllApplications,
  downloadDocument,
  updateApplicationStatus,
};
