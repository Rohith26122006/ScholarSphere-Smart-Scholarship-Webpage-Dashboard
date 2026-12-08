/**
 * Usage: node utils/seedAdmin.js "Admin Name" "admin@example.com" "StrongPass123"
 * Creates (or updates) an admin account directly in the database.
 * This is intentionally a CLI-only tool - there is no public API route
 * that can create an admin, to prevent privilege escalation.
 */
const dotenv = require("dotenv");
dotenv.config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");

const run = async () => {
  const [, , name, email, password] = process.argv;

  if (!name || !email || !password) {
    console.error(
      'Usage: node utils/seedAdmin.js "Admin Name" "admin@example.com" "StrongPass123"'
    );
    process.exit(1);
  }

  await connectDB();

  let admin = await User.findOne({ email });

  if (admin) {
    admin.role = "admin";
    admin.name = name;
    admin.isVerified = true;
    await admin.save();
    console.log(`✅ Existing user promoted to admin: ${email}`);
  } else {
    admin = await User.create({
      name,
      email,
      password,
      role: "admin",
      isVerified: true,
    });
    console.log(`✅ Admin account created: ${email}`);
  }

  await mongoose.connection.close();
  process.exit(0);
};

run().catch((err) => {
  console.error("❌ Failed to seed admin:", err.message);
  process.exit(1);
});
