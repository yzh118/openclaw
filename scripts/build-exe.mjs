#!/usr/bin/env node
/**
 * Build OpenClaw as standalone executable
 * 
 * Usage:
 *   node scripts/build-exe.mjs              # Build all platforms
 *   node scripts/build-exe.mjs --win        # Build Windows only
 *   node scripts/build-exe.mjs --linux      # Build Linux only
 *   node scripts/build-exe.mjs --macos      # Build macOS only
 *   node scripts/build-exe.mjs --compress   # Build with compression
 */

import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// Parse arguments
const args = process.argv.slice(2);
const buildWin = args.includes("--win") || args.length === 0;
const buildLinux = args.includes("--linux") || args.length === 0;
const buildMacos = args.includes("--macos") || args.length === 0;
const compress = args.includes("--compress");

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
  return execSync(command, {
    cwd: rootDir,
    stdio: "inherit",
    ...options,
  });
}

// Check if pkg is installed
function checkPkg() {
  try {
    execSync("npx pkg --version", { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

// Install pkg if needed
function ensurePkg() {
  if (!checkPkg()) {
    log("Installing pkg...", "yellow");
    exec("npm install -g pkg");
  }
}

// Build the project first
function buildProject() {
  log("Building OpenClaw...", "bright");
  
  // Check if dist exists
  const distDir = path.join(rootDir, "dist");
  if (!fs.existsSync(distDir)) {
    log("dist/ not found. Running build...", "yellow");
    exec("pnpm build");
  } else {
    log("dist/ already exists. Skipping build.", "green");
    log("Use 'pnpm build' to rebuild if needed.", "yellow");
  }
}

// Build executable for specific target
function buildTarget(target, outputName) {
  log(`\nBuilding ${target}...`, "bright");
  
  const releaseDir = path.join(rootDir, "release");
  if (!fs.existsSync(releaseDir)) {
    fs.mkdirSync(releaseDir, { recursive: true });
  }
  
  const compressFlag = compress ? "--compress GZip" : "";
  const command = `npx pkg . --target ${target} --output release/${outputName} ${compressFlag}`;
  
  try {
    exec(command);
    log(`✓ Built: release/${outputName}`, "green");
    
    // Show file size
    const outputPath = path.join(releaseDir, outputName);
    if (fs.existsSync(outputPath)) {
      const stats = fs.statSync(outputPath);
      const sizeMB = (stats.size / 1024 / 1024).toFixed(2);
      log(`  Size: ${sizeMB} MB`, "blue");
    }
    
    return true;
  } catch (error) {
    log(`✗ Failed to build ${target}`, "red");
    console.error(error.message);
    return false;
  }
}

// Main build process
async function main() {
  log("OpenClaw Executable Builder", "bright");
  log("===========================\n", "bright");
  
  // Ensure we're in the right directory
  if (!fs.existsSync(path.join(rootDir, "package.json"))) {
    log("Error: package.json not found. Are you in the right directory?", "red");
    process.exit(1);
  }
  
  // Install pkg if needed
  ensurePkg();
  
  // Build project
  buildProject();
  
  // Build for each platform
  const results = [];
  
  if (buildWin) {
    results.push(buildTarget("node22-win-x64", "openclaw-win.exe"));
  }
  
  if (buildLinux) {
    results.push(buildTarget("node22-linux-x64", "openclaw-linux"));
  }
  
  if (buildMacos) {
    results.push(buildTarget("node22-macos-x64", "openclaw-macos-x64"));
    results.push(buildTarget("node22-macos-arm64", "openclaw-macos-arm64"));
  }
  
  // Summary
  log("\n===========================", "bright");
  log("Build Summary", "bright");
  log("===========================", "bright");
  
  const successCount = results.filter(r => r).length;
  const totalCount = results.length;
  
  if (successCount === totalCount) {
    log(`✓ All ${totalCount} builds successful!`, "green");
  } else {
    log(`✗ ${successCount}/${totalCount} builds successful`, "yellow");
  }
  
  // List output files
  const releaseDir = path.join(rootDir, "release");
  if (fs.existsSync(releaseDir)) {
    log("\nOutput files:", "bright");
    const files = fs.readdirSync(releaseDir);
    for (const file of files) {
      const filePath = path.join(releaseDir, file);
      const stats = fs.statSync(filePath);
      const sizeMB = (stats.size / 1024 / 1024).toFixed(2);
      log(`  ${file} (${sizeMB} MB)`, "blue");
    }
  }
  
  log("\nDone!", "green");
}

// Run
main().catch(error => {
  log(`Error: ${error.message}`, "red");
  process.exit(1);
});
