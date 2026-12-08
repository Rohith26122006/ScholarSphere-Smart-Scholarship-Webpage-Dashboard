const jwt = require("jsonwebtoken");
const asyncHandler = require("express-async-handler");
const User = require("../models/User");

/**
 * Verifies a JWT (from cookie or Authorization header) and attaches
 * the authenticated user to req.user. Must run before any protected route.
 */
const protect = asyncHandler(async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    token = req.headers.authorization.split(" ")[1];
  } else if (req.cookies?.token) {
    token = req.cookies.token;
  }

  if (!token) {
    res.status(401);
    throw new Error("Not authorized - no token provided");
  }

  const decoded = jwt.verify(token, process.env.JWT_SECRET);

  const user = await User.findById(decoded.id);
  if (!user) {
    res.status(401);
    throw new Error("Not authorized - user no longer exists");
  }

  if (!user.isActive) {
    res.status(403);
    throw new Error("This account has been deactivated");
  }

  // Invalidate tokens issued before a password change
  if (user.changedPasswordAfter(decoded.iat)) {
    res.status(401);
    throw new Error("Password was recently changed. Please log in again");
  }

  req.user = user;
  next();
});

/**
 * Restricts access to specific roles.
 * Usage: authorize("admin") or authorize("admin", "student")
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403);
      throw new Error(
        `Role '${req.user?.role}' is not authorized to access this resource`
      );
    }
    next();
  };
};

/**
 * Like `protect`, but never blocks the request. If a valid token is present,
 * req.user is attached (useful for public routes that show extra data to
 * admins, e.g. draft scholarships). If no/invalid token, the request just
 * proceeds with req.user left undefined.
 */
const optionalAuth = asyncHandler(async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    token = req.headers.authorization.split(" ")[1];
  } else if (req.cookies?.token) {
    token = req.cookies.token;
  }

  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (user && user.isActive) {
      req.user = user;
    }
  } catch {
    // Invalid/expired token on an optional route - just proceed as a guest
  }

  next();
});

module.exports = { protect, authorize, optionalAuth };
