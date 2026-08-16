import express from "express";
import path from "path";
import multer from "multer";
import { spawn, execSync } from "child_process";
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
      
      const file = req.file;
      const config = JSON.parse(req.body.config || "{}");
      
      let workDir = "/tmp/apk-build-" + buildId;
      fs.mkdirSync(workDir, { recursive: true });

      // Dynamic SDK Provisioning (Safe for container environments)
      const sdkDir = "/tmp/android-build-env";
      const javaHome = `${sdkDir}/jdk-17.0.2`;
      const androidHome = `${sdkDir}/android-sdk`;
      const gradleBin = `${sdkDir}/gradle-8.0/bin/gradle`;

      if (!fs.existsSync(gradleBin)) {
        sendLog(buildId, "First-time setup: Downloading Java JDK 17 (This will take a moment)...");
        execSync(`mkdir -p ${sdkDir} && cd ${sdkDir} && wget -q https://download.java.net/java/GA/jdk17.0.2/dfd4a8d0985749f896bed50d7138ee7f/8/GPL/openjdk-17.0.2_linux-x64_bin.tar.gz && tar xf openjdk-17.0.2_linux-x64_bin.tar.gz`, { stdio: 'ignore' });
        
        sendLog(buildId, "First-time setup: Downloading Android SDK & Command Line Tools...");
        execSync(`cd ${sdkDir} && wget -q https://dl.google.com/android/repository/commandlinetools-linux-10406996_latest.zip && unzip -q commandlinetools-linux-10406996_latest.zip`, { stdio: 'ignore' });
        
        sendLog(buildId, "First-time setup: Accepting Android licenses & downloading platform tools...");
        execSync(`export JAVA_HOME=${javaHome} && yes | ${sdkDir}/cmdline-tools/bin/sdkmanager --sdk_root=${androidHome} "platforms;android-34" "build-tools;34.0.0"`, { stdio: 'ignore' });

        sendLog(buildId, "First-time setup: Downloading Gradle 8.0...");
        execSync(`cd ${sdkDir} && wget -q https://services.gradle.org/distributions/gradle-8.0-bin.zip && unzip -q gradle-8.0-bin.zip`, { stdio: 'ignore' });
        sendLog(buildId, "Environment provisioning complete.");
      } else {
        sendLog(buildId, "Build environment ready (Cached).");
      }

      if (file) {
        sendLog(buildId, `Extracting source ZIP (${file.originalname})...`);
        const AdmZip = (await import("adm-zip")).default;
        const zip = new AdmZip(file.path);
        zip.extractAllTo(workDir, true);
        sendLog(buildId, "Extraction complete.");
      } else if (config.websiteUrl) {
        sendLog(buildId, `Generating native WebView Android wrapper for ${config.websiteUrl}...`);
        
        // Generate Android Project Structure
        fs.mkdirSync(`${workDir}/app/src/main/java/com/example/app`, { recursive: true });
        fs.mkdirSync(`${workDir}/app/src/main/res/values`, { recursive: true });
        
        fs.writeFileSync(`${workDir}/settings.gradle`, `rootProject.name = "WebViewApp"\ninclude ':app'`);
        fs.writeFileSync(`${workDir}/build.gradle`, `
buildscript {
    repositories { google(); mavenCentral() }
    dependencies { classpath 'com.android.tools.build:gradle:8.0.0' }
}
allprojects {
    repositories { google(); mavenCentral() }
}
        `);
        fs.writeFileSync(`${workDir}/app/build.gradle`, `
plugins { id 'com.android.application' }
android {
    namespace '${config.packageName || 'com.example.app'}'
    compileSdk 34
    defaultConfig {
        applicationId "${config.packageName || 'com.example.app'}"
        minSdk 24
        targetSdk 34
        versionCode ${config.versionCode || 1}
        versionName "${config.versionName || '1.0'}"
    }
    buildTypes {
        release {
            minifyEnabled false
        }
    }
}
        `);
        fs.writeFileSync(`${workDir}/app/src/main/AndroidManifest.xml`, `
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <application
        android:allowBackup="true"
        android:label="${config.appName || 'WebView App'}"
        android:theme="@android:style/Theme.NoTitleBar.Fullscreen">
        <activity android:name=".MainActivity" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
        `);
        fs.writeFileSync(`${workDir}/app/src/main/java/com/example/app/MainActivity.java`, `
package ${config.packageName || 'com.example.app'};
import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;

public class MainActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        webView.setWebViewClient(new WebViewClient());
        webView.loadUrl("${config.websiteUrl}");
        setContentView(webView);
    }
}
        `);
        sendLog(buildId, "Template generation complete.");
      }

      sendLog(buildId, "Executing Gradle build: gradle assembleDebug (generating pre-signed debug APK)...");
      
      let buildCommand = gradleBin;
      let buildArgs = ["assembleDebug", "--no-daemon", "--warning-mode", "none"];
      
      if (fs.existsSync(`${workDir}/gradlew`)) {
        fs.chmodSync(`${workDir}/gradlew`, "755");
        buildCommand = "./gradlew";
      }

      const gradleProcess = spawn(buildCommand, buildArgs, {
        cwd: workDir,
        env: { ...process.env, JAVA_HOME: javaHome, ANDROID_HOME: androidHome },
        shell: true
      });

      gradleProcess.stdout.on("data", (data) => {
        const lines = data.toString().split("\n");
        lines.forEach((l: string) => l.trim() && sendLog(buildId, l));
      });

      gradleProcess.stderr.on("data", (data) => {
        const lines = data.toString().split("\n");
        lines.forEach((l: string) => l.trim() && sendLog(buildId, `[DEBUG] ${l}`)); // Gradle often writes normal logs to stderr
      });

      gradleProcess.on("close", (code) => {
        if (code === 0) {
          sendLog(buildId, "Build completed successfully. APK is ready.", "success");
        } else {
          sendLog(buildId, `Build failed with exit code ${code}.`, "error");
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

// Download Endpoint for the APK
app.get("/api/build/:buildId/download", (req, res) => {
  const buildId = req.params.buildId;
  const apkPath = `/tmp/apk-build-${buildId}/app/build/outputs/apk/debug/app-debug.apk`;
  
  if (fs.existsSync(apkPath)) {
    res.download(apkPath, `app-debug-${buildId}.apk`);
  } else {
    res.status(404).json({ error: "APK not found or build failed" });
  }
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
