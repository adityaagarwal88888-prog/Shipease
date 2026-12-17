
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

const createDriver = async () => {
  try {
    const name = await ask("Driver name: ");
    const email = (await ask("Driver email: ")).trim().toLowerCase();
    const password = await ask("Driver password (minimum 8 characters): ");
    const phone = await ask("Driver phone: ");

    if (!name.trim() || !email || password.length < 8) {
      throw new Error("Invalid details. Password must be at least 8 characters.");
    }

    await mongoose.connect(process.env.MONGO_URI);

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      throw new Error("This email is already registered.");
    }

    const driver = await User.create({
      name: name.trim(),
      email,
      password,
      phone: phone.trim(),
      role: "driver"
    });

    console.log("Driver account created:", driver.email);
  } catch (error) {
    console.error("Driver creation failed:", error.message);
  } finally {
    await mongoose.disconnect().catch(() => {});
    rl.close();
  }
};

createDriver();
