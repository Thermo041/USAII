import "dotenv/config";
import express from "express";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connectDatabase } from "./src/config/database.js";
import sessionRoutes from "./src/routes/sessions.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "script-src": ["'self'"],
        "style-src": ["'self'", "https://fonts.googleapis.com"],
        "font-src": ["'self'", "https://fonts.gstatic.com"],
      },
    },
  }),
);
app.use(express.json({ limit: "100kb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok", service: "Benefits Navigator" });
});

app.use("/api/sessions", sessionRoutes);

app.use((error, _request, response, _next) => {
  console.error(error);
  response.status(error.status || 500).json({
    error:
      error.status && error.status < 500
        ? error.message
        : "Something went wrong. Please try again.",
  });
});

async function start() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required.");
  }

  await connectDatabase(process.env.MONGODB_URI);
  app.listen(port, () => {
    console.log(`Benefits Navigator running at http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error("Unable to start server:", error.message);
  process.exitCode = 1;
});
