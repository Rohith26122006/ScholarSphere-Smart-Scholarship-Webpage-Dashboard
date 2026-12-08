const crypto = require("crypto");

/**
 * Generates a 6-digit numeric OTP plus its SHA-256 hash (the hash is what
 * gets stored - never the plain OTP - so a database leak alone can't be
 * used to verify as a user).
 */
const generateOtp = () => {
  const otp = Math.floor(100000 + Math.random() * 900000).toString(); // always 6 digits
  const hashedOtp = crypto.createHash("sha256").update(otp).digest("hex");
  return { otp, hashedOtp };
};

/**
 * Generates a random reset token plus its SHA-256 hash, mirroring the OTP
 * pattern above - the raw token is emailed to the user, only the hash is
 * ever persisted.
 */
const generateResetToken = () => {
  const token = crypto.randomBytes(32).toString("hex");
  const hashedToken = crypto.createHash("sha256").update(token).digest("hex");
  return { token, hashedToken };
};

const hashValue = (value) => crypto.createHash("sha256").update(value).digest("hex");

module.exports = { generateOtp, generateResetToken, hashValue };
