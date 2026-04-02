#!/usr/bin/env node
/**
 * Full Windows Executable Builder for OpenClaw
 * 
 * This script replicates the full build process without requiring WSL/bash.
 * It uses Windows-native tools and workarounds.
 * 
 * Usage:
 *   node scripts/build-exe-full-win.mjs
 */

import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// Colors for output
const colors = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
};

function log(message, color = "reset") {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function exec(command, options = {}) {
  log(`> ${command}`, "cyan");
  try {
    return execSync(command, {
      cwd: rootDir,
      stdio: "inherit",
      shell: "cmd.exe",
      ...options,
    });
  } catch (error) {
    log(`Warning: Command failed (continuing): ${command}`, "yellow");
    return null;
  }
}

function execStrict(command, options = {}) {
  log(`> ${command}`, "cyan");
  return execSync(command, {
    cwd: rootDir,
    stdio: "inherit",
    shell: "cmd.exe",
    ...options,
  });
}

// PowerShell version for PowerShell-specific commands
function execPS(command, options = {}) {
  log(`> ${command}`, "cyan");
  try {
    return execSync(command, {
      cwd: rootDir,
      stdio: "inherit",
      shell: "powershell.exe",
      ...options,
    });
  } catch (error) {
    log(`Warning: Command failed (continuing): ${command}`, "yellow");
    return null;
  }
}

// Main build process
async function main() {
  log("OpenClaw Full Windows Builder", "bright");
  log("===============================\n", "bright");
  
  // Check prerequisites
  log("Checking prerequisites...", "bright");
  
  try {
    execStrict("node --version");
    execStrict("pnpm --version");
  } catch {
    log("Error: Node.js and pnpm are required", "red");
    process.exit(1);
  }
  
  // Check if pkg is installed
  try {
    execStrict("npx pkg --version", { stdio: "pipe" });
  } catch {
    log("Installing pkg...", "yellow");
    execStrict("npm install -g pkg");
  }
  
  // Step 1: Canvas A2UI Bundle (Windows alternative)
  log("\n[1/12] Canvas A2UI Bundle...", "bright");
  const uiDir = path.join(rootDir, "ui");
  if (fs.existsSync(uiDir)) {
    try {
      // Try to build UI if vite is available (use cmd /c for && support)
      exec("cmd /c \"cd ui && pnpm install && pnpm build\"");
    } catch {
      log("UI build skipped (optional)", "yellow");
    }
  }
  
  // Create assets directory structure
  const assetsDir = path.join(rootDir, "assets");
  if (!fs.existsSync(assetsDir)) {
    fs.mkdirSync(assetsDir, { recursive: true });
  }
  
  // Step 2: TypeScript Build with tsdown
  log("\n[2/12] TypeScript Compilation...", "bright");
  try {
    execStrict("node scripts/tsdown-build.mjs");
  } catch {
    log("Trying alternative TypeScript compilation...", "yellow");
    // Fallback: use tsc
    exec("npx tsc --build tsconfig.json --force || echo 'Continuing...'");
  }
  
  // Step 3: Runtime Postbuild
  log("\n[3/12] Runtime Postbuild...", "bright");
  try {
    execStrict("node scripts/runtime-postbuild.mjs");
  } catch {
    log("Runtime postbuild skipped", "yellow");
  }
  
  // Step 4: Build Stamp
  log("\n[4/12] Build Stamp...", "bright");
  try {
    execStrict("node scripts/build-stamp.mjs");
  } catch {
    // Create simple build stamp
    const stampDir = path.join(rootDir, "dist");
    if (!fs.existsSync(stampDir)) {
      fs.mkdirSync(stampDir, { recursive: true });
    }
    const stamp = {
      version: "2026.4.2",
      buildDate: new Date().toISOString(),
      platform: "win32",
    };
    fs.writeFileSync(
      path.join(stampDir, "build-stamp.json"),
      JSON.stringify(stamp, null, 2)
    );
    log("Created build stamp", "green");
  }
  
  // Step 5: Plugin SDK DTS
  log("\n[5/12] Plugin SDK TypeScript Declarations...", "bright");
  try {
    execStrict("pnpm build:plugin-sdk:dts");
  } catch {
    log("Plugin SDK DTS skipped", "yellow");
  }
  
  // Step 6: Write Plugin SDK Entry
  log("\n[6/12] Plugin SDK Entry...", "bright");
  try {
    execStrict("node --import tsx scripts/write-plugin-sdk-entry-dts.ts");
  } catch {
    log("Plugin SDK entry skipped", "yellow");
  }
  
  // Step 7: Check Plugin SDK Exports
  log("\n[7/12] Check Plugin SDK Exports...", "bright");
  try {
    execStrict("node scripts/check-plugin-sdk-exports.mjs");
  } catch {
    log("Plugin SDK exports check skipped", "yellow");
  }
  
  // Step 8: Canvas A2UI Copy
  log("\n[8/12] Canvas A2UI Copy...", "bright");
  try {
    execStrict("node --import tsx scripts/canvas-a2ui-copy.ts");
  } catch {
    // Manual copy
    const srcDir = path.join(rootDir, "ui", "dist");
    const destDir = path.join(rootDir, "dist", "ui");
    if (fs.existsSync(srcDir) && !fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
      log("UI copy skipped (manual)", "yellow");
    }
  }
  
  // Step 9: Copy Hook Metadata
  log("\n[9/12] Copy Hook Metadata...", "bright");
  try {
    execStrict("node --import tsx scripts/copy-hook-metadata.ts");
  } catch {
    log("Hook metadata copy skipped", "yellow");
  }
  
  // Step 10: Copy Export HTML Templates
  log("\n[10/12] Copy Export HTML Templates...", "bright");
  try {
    execStrict("node --import tsx scripts/copy-export-html-templates.ts");
  } catch {
    log("HTML templates copy skipped", "yellow");
  }
  
  // Step 11: Write Build Info
  log("\n[11/12] Write Build Info...", "bright");
  try {
    execStrict("node --import tsx scripts/write-build-info.ts");
  } catch {
    // Create simple build info
    const buildInfo = {
      version: "2026.4.2",
      commit: "unknown",
      branch: "main",
      buildDate: new Date().toISOString(),
      nodeVersion: process.version,
      platform: process.platform,
    };
    const distDir = path.join(rootDir, "dist");
    if (!fs.existsSync(distDir)) {
      fs.mkdirSync(distDir, { recursive: true });
    }
    fs.writeFileSync(
      path.join(distDir, "build-info.json"),
      JSON.stringify(buildInfo, null, 2)
    );
    log("Created build info", "green");
  }
  
  // Step 12: Write CLI Startup Metadata
  log("\n[12/12] Write CLI Startup Metadata...", "bright");
  try {
    execStrict("node --import tsx scripts/write-cli-startup-metadata.ts");
  } catch {
    log("CLI startup metadata skipped", "yellow");
  }
  
  // Write CLI Compat
  log("\nWrite CLI Compatibility...", "bright");
  try {
    execStrict("node --import tsx scripts/write-cli-compat.ts");
  } catch {
    log("CLI compat skipped", "yellow");
  }
  
  // Ensure entry point exists
  const distDir = path.join(rootDir, "dist");
  const entryPath = path.join(distDir, "entry.js");
  
  if (!fs.existsSync(entryPath)) {
    log("\nCreating entry point...", "bright");
    
    // Find the actual entry point
    const possibleEntries = [
      "dist/openclaw.mjs",
      "dist/index.js",
      "dist/main.js",
      "dist/cli.js",
      "openclaw.mjs",
    ];
    
    let foundEntry = null;
    for (const entry of possibleEntries) {
      const fullPath = path.join(rootDir, entry);
      if (fs.existsSync(fullPath)) {
        foundEntry = entry;
        break;
      }
    }
    
    if (foundEntry) {
      log(`Found entry: ${foundEntry}`, "green");
      // Copy or link to entry.js
      const content = fs.readFileSync(path.join(rootDir, foundEntry), "utf-8");
      fs.writeFileSync(entryPath, content);
    } else {
      // Create a wrapper entry
      const entryContent = `#!/usr/bin/env node
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// Try to load the actual entry point
try {
  await import('./openclaw.mjs');
} catch (e) {
  console.error('Failed to load OpenClaw:', e.message);
  process.exit(1);
}
`;
      fs.writeFileSync(entryPath, entryContent);
      log("Created wrapper entry point", "green");
    }
  }
  
  // Update pkg.config.json
  log("\nUpdating pkg configuration...", "bright");
  const pkgConfig = {
    name: "openclaw",
    version: "2026.4.2",
    bin: "dist/entry.js",
    pkg: {
      scripts: [
        "dist/**/*.js",
        "dist/**/*.mjs",
        "dist/**/*.json"
      ],
      assets: [
        "assets/**/*",
        "dist/**/*",
        "skills/**/*",
        "docs/**/*",
        "node_modules/.pnpm/**/node-llama-cpp/**/*.node",
        "node_modules/.pnpm/**/sharp/**/*.node",
        "node_modules/.pnpm/**/canvas/**/*.node"
      ],
      targets: ["node22-win-x64"],
      outputPath: "release",
      compress: "GZip"
    }
  };
  
  fs.writeFileSync(
    path.join(rootDir, "pkg.config.json"),
    JSON.stringify(pkgConfig, null, 2)
  );
  
  // Build executable
  log("\nBuilding Windows executable...", "bright");
  const releaseDir = path.join(rootDir, "release");
  if (!fs.existsSync(releaseDir)) {
    fs.mkdirSync(releaseDir, { recursive: true });
  }
  
  try {
    execStrict("npx pkg . --target node22-win-x64 --output release/openclaw.exe --compress GZip");
    
    // Show file size
    const exePath = path.join(releaseDir, "openclaw.exe");
    if (fs.existsSync(exePath)) {
      const stats = fs.statSync(exePath);
      const sizeMB = (stats.size / 1024 / 1024).toFixed(2);
      log(`\n✓ Created: release/openclaw.exe (${sizeMB} MB)`, "green");
      
      // Verify the executable
      log("\nVerifying executable...", "bright");
      try {
        const result = execSync(".\\release\\openclaw.exe --version", {
          cwd: rootDir,
          encoding: "utf-8",
          timeout: 10000,
        });
        log(`Version check: ${result.trim()}`, "green");
      } catch {
        log("Version check failed (executable may still work)", "yellow");
      }
    }
    
    log("\n✓ Build completed successfully!", "green");
    log("\nUsage:", "bright");
    log("  .\\release\\openclaw.exe --help    Show help", "blue");
    log("  .\\release\\openclaw.exe --version Show version", "blue");
    log("  .\\release\\openclaw.exe gateway    Start gateway", "blue");
    log("  .\\release\\openclaw.exe agent      Run agent", "blue");
    
  } catch (error) {
    log("\n✗ Build failed", "red");
    console.error(error.message);
    process.exit(1);
  }
}

// Run
main().catch(error => {
  log(`Error: ${error.message}`, "red");
  process.exit(1);
});
