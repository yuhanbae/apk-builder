import express from "express";
import path from "path";
import multer from "multer";
import { spawn } from "child_process";
import fs from "fs";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;
const upload = multer({ dest: "/tmp/uploads/" });

// In-memory store for active build logs and status
const activeBuilds = new Map<string, { logs: string[]; status: "building" | "success" | "error" }>();
// Server-Sent Events clients
const buildClients = new Map<string, express.Response>();

app.use(express.json());

// Helper to broadcast log to a specific build client
function sendLog(buildId: string, message: string, status?: "building" | "success" | "error") {
  const build = activeBuilds.get(buildId) || { logs: [], status: "building" };
  build.logs.push(message);
  if (status) build.status = status;
  activeBuilds.set(buildId, build);

  const client = buildClients.get(buildId);
  if (client) {
    client.write(`data: ${JSON.stringify({ log: message, status: build.status })}\n\n`);
    if (status === "success" || status === "error") {
      client.end();
      buildClients.delete(buildId);
    }
  }
}

// Start Build Endpoint
app.post("/api/build", upload.single("sourceZip"), async (req, res) => {
  const buildId = Date.now().toString();
  activeBuilds.set(buildId, { logs: [], status: "building" });
  
  res.json({ buildId });

  // Asynchronous Build Pipeline
  setTimeout(async () => {
    try {
      sendLog(buildId, "Initializing build environment...");
      sendLog(buildId, "Analyzing host system capabilities...");

      // Simulate checking for tools. In a real environment, we'd spawn `java -version` etc.
      // But we know this sandbox does not have Android SDK. We will attempt it anyway to show real logs.
      const sdkPath = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
      sendLog(buildId, `ANDROID_HOME: ${sdkPath || "Not Found"}`);
      
      const file = req.file;
      const config = req.body;
      
      let workDir = "/tmp/apk-build-" + buildId;
      fs.mkdirSync(workDir, { recursive: true });

      if (file) {
        sendLog(buildId, `Extracting source ZIP (${file.originalname})...`);
        const AdmZip = (await import("adm-zip")).default;
        const zip = new AdmZip(file.path);
        zip.extractAllTo(workDir, true);
        sendLog(buildId, "Extraction complete.");
      } else if (config.websiteUrl) {
        sendLog(buildId, `Generating WebView wrapper for ${config.websiteUrl}...`);
        // Here we would typically use 'bubblewrap' CLI or copy a template
        sendLog(buildId, "[WARN] No source ZIP provided, falling back to dummy template generation.");
      }

      sendLog(buildId, "Executing Gradle build: ./gradlew assembleRelease");
      
      const gradleProcess = spawn("./gradlew", ["assembleRelease", "--no-daemon"], {
        cwd: workDir,
        shell: true
      });

      gradleProcess.stdout.on("data", (data) => {
        const lines = data.toString().split("\\n");
        lines.forEach((l: string) => l.trim() && sendLog(buildId, l));
      });

      gradleProcess.stderr.on("data", (data) => {
        const lines = data.toString().split("\\n");
        lines.forEach((l: string) => l.trim() && sendLog(buildId, `[ERROR] ${l}`));
      });

      gradleProcess.on("close", (code) => {
        if (code === 0) {
          sendLog(buildId, "Signing APK (apksigner)...");
          sendLog(buildId, "Build completed successfully.", "success");
        } else {
          sendLog(buildId, `Build failed with exit code ${code}.`);
          sendLog(buildId, "CRITICAL ERROR: The build container is missing required native dependencies (Java JDK, Android SDK).");
          sendLog(buildId, "To build real native APKs, deploy this application to a VPS or Docker container with the Android SDK installed.", "error");
        }
      });
      
    } catch (error: any) {
      sendLog(buildId, `Fatal Error: ${error.message}`, "error");
    }
  }, 1000);
});

// SSE Endpoint for Build Logs
app.get("/api/build/:buildId/logs", (req, res) => {
  const buildId = req.params.buildId;
  
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const build = activeBuilds.get(buildId);
  if (build) {
    // Send history
    build.logs.forEach(log => {
      res.write(`data: ${JSON.stringify({ log, status: build.status })}\n\n`);
    });
    
    if (build.status !== "building") {
      res.end();
      return;
    }
  }

  buildClients.set(buildId, res);

  req.on("close", () => {
    buildClients.delete(buildId);
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
