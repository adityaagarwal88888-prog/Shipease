
require("dotenv").config();

const readline = require("readline");
const mongoose = require("mongoose");
const User = require("../models/User");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const ask = (question) =>
  new Promise((resolve) => rl.question(question, resolve));

const createManager = async () => {
  try {
    const name = await ask("Manager name: ");
    const email = (await ask("Manager email: ")).trim().toLowerCase();
    const password = await ask("Manager password (minimum 8 characters): ");

    if (!name.trim() || !email || password.length < 8) {
      throw new Error("Please enter valid details. Password must be at least 8 characters.");
    }

    await mongoose.connect(process.env.MONGO_URI);

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      throw new Error("This email already exists. Choose a different email.");
    }

    const manager = await User.create({
      name: name.trim(),
      email,
      password,
      role: "manager"
    });

    console.log(`Manager account created successfully: ${manager.email}`);
  } catch (error) {
    console.error("Manager creation failed:", error.message);
  } finally {
    await mongoose.disconnect().catch(() => {});
    rl.close();
  }
};

createManager();
