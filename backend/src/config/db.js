const mongoose = require("mongoose");

async function connectDB() {
  const { MONGODB_URI: mongoUri } = process.env;

  if (!mongoUri) {
    throw new Error("MONGODB_URI is required.");
  }

  if (!/^mongodb(?:\+srv)?:\/\//.test(mongoUri)) {
    throw new Error('MONGODB_URI must start with "mongodb://" or "mongodb+srv://".');
  }

  await mongoose.connect(mongoUri);
  console.log("MongoDB connected.");
}

module.exports = connectDB;
