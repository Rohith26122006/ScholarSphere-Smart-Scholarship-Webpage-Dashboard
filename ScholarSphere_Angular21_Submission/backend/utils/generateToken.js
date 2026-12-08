const jwt = require("jsonwebtoken");

/**
 * Signs a JWT containing the user's id and role.
 */
const generateToken = (userId, role) => {
  return jwt.sign({ id: userId, role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || "7d",
  });
};

/**
 * Sends the JWT both as an httpOnly cookie (secure default) and in the
 * JSON body (so clients that prefer header-based auth can store it too).
 *
 * rememberMe is optional and purely additive:
 * - undefined (not passed, e.g. register/reset-password auto-login) -> exact
 *   original behavior: fixed-length cookie via COOKIE_EXPIRE_DAYS.
 * - true -> a longer-lived cookie (30 days).
 * - false -> a session cookie (no "expires", clears when the browser closes).
 */
const sendTokenResponse = (user, statusCode, res, rememberMe) => {
  const token = generateToken(user._id, user.role);

  const cookieOptions = {
    httpOnly: true, // prevents JS access to the cookie -> mitigates XSS token theft
    secure: process.env.NODE_ENV === "production", // HTTPS only in production
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  };

  if (rememberMe === false) {
    // No `expires` -> browser treats it as a session cookie.
  } else if (rememberMe === true) {
    cookieOptions.expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  } else {
    const cookieExpireDays = Number(process.env.COOKIE_EXPIRE_DAYS) || 7;
    cookieOptions.expires = new Date(Date.now() + cookieExpireDays * 24 * 60 * 60 * 1000);
  }

  res
    .status(statusCode)
    .cookie("token", token, cookieOptions)
    .json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified,
        phone: user.phone,
        profileImage: user.profileImage,
      },
    });
};

module.exports = { generateToken, sendTokenResponse };
