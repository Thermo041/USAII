import mongoose from "mongoose";

export async function connectDatabase(uri) {
  mongoose.connection.on("error", (error) => {
    console.error("MongoDB connection error:", error.message);
  });

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  console.log("Connected to MongoDB Atlas");
}
