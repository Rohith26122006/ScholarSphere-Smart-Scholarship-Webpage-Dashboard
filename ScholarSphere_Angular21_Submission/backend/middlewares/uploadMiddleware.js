const multer = require("multer");
const path = require("path");
const fs = require("fs");

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
];
const MAX_FILE_SIZE_MB = 5;

// Documents are stored per-student so it's easy to browse/audit on disk:
// uploads/applications/<studentId>/<timestamp>-<originalname>
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const studentId = req.user?._id?.toString() || "unknown";
    const dir = path.join(__dirname, "..", "uploads", "applications", studentId);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_");
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    return cb(
      new Error("Only PDF, JPG, and PNG files are allowed"),
      false
    );
  }
  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_MB * 1024 * 1024,
    files: 10, // max number of documents per application
  },
});

module.exports = upload;
