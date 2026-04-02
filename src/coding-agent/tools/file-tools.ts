/**
 * CodeClaw File Operation Tools
 * 
 * Implementation based on Claude Code's safety-first approach:
 * - Read-before-write enforcement
 * - Concurrent modification detection
 * - Atomic operations
 */

import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { ToolDefinition, ToolContext, ToolOutput } from "./types.js";
import { glob as fastGlob } from "fast-glob";
import { execSync } from "node:child_process";

// =============================================================================
// FILE READ TOOL
// =============================================================================

const FileReadSchema = z.object({
  file_path: z.string().describe("Absolute path to the file to read"),
  offset: z.number().optional().describe("Line number to start reading from (1-indexed)"),
  limit: z.number().optional().describe("Maximum number of lines to read"),
});

export const FileReadTool: ToolDefinition<typeof FileReadSchema> = {
  name: "file_read",
  description: "Read the contents of a file. Use offset and limit for pagination.",
  inputSchema: FileReadSchema,
  searchHint: "read file contents",
  maxResultSizeChars: 100_000,
  strict: true,
  
  async execute(input, context): Promise<ToolOutput> {
    const fullPath = path.resolve(context.cwd, input.file_path);
    
    try {
      // Check if file exists
      const stats = await fs.promises.stat(fullPath);
      if (!stats.isFile()) {
        return { type: "error", error: `Path is not a file: ${input.file_path}` };
      }
      
      // Read file content
      const content = await fs.promises.readFile(fullPath, "utf-8");
      const lines = content.split("\n");
      
      // Apply pagination
      const offset = input.offset ? Math.max(1, input.offset) : 1;
      const limit = input.limit ? Math.min(input.limit, 500) : lines.length;
      const startIndex = offset - 1;
      const endIndex = Math.min(startIndex + limit, lines.length);
      
      const selectedLines = lines.slice(startIndex, endIndex);
      const result = selectedLines.join("\n");
      
      // Update read file state for safety tracking
      context.readFileState.set(fullPath, {
        timestamp: stats.mtimeMs,
        isPartialView: input.offset !== undefined || input.limit !== undefined,
      });
      
      // Add line numbers if partial view
      const formattedResult = (input.offset !== undefined || input.limit !== undefined)
        ? selectedLines.map((line, idx) => `${(offset + idx).toString().padStart(4)}→${line}`).join("\n")
        : result;
      
      return {
        type: "success",
        content: formattedResult,
        metadata: {
          totalLines: lines.length,
          displayedLines: selectedLines.length,
          startLine: offset,
          endLine: endIndex,
          fileSize: stats.size,
        },
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return { type: "error", error: `File not found: ${input.file_path}` };
      }
      return { type: "error", error: `Failed to read file: ${String(error)}` };
    }
  },
};

// =============================================================================
// FILE WRITE TOOL
// =============================================================================

const FileWriteSchema = z.object({
  file_path: z.string().describe("Absolute path where to write the file"),
  content: z.string().describe("Content to write to the file"),
});

export const FileWriteTool: ToolDefinition<typeof FileWriteSchema> = {
  name: "file_write",
  description: "Create a new file or overwrite an existing file. IMPORTANT: Must read the file first if it exists.",
  inputSchema: FileWriteSchema,
  searchHint: "create or overwrite files",
  maxResultSizeChars: 100_000,
  strict: true,
  
  validateInput(input, context) {
    const fullPath = path.resolve(context.cwd, input.file_path);
    
    // Safety check: File must have been read first if it exists
    if (fs.existsSync(fullPath)) {
      const readTimestamp = context.readFileState.get(fullPath);
      if (!readTimestamp || readTimestamp.isPartialView) {
        return {
          result: false,
          message: `File has not been read yet. You MUST read the file before writing to it. Use file_read first.`,
        };
      }
      
      // Check for concurrent modifications
      try {
        const stats = fs.statSync(fullPath);
        const lastWriteTime = Math.floor(stats.mtimeMs);
        if (lastWriteTime > readTimestamp.timestamp) {
          return {
            result: false,
            message: `File has been modified since you read it. Please re-read the file before writing.`,
          };
        }
      } catch {
        // If we can't stat, proceed with caution
      }
    }
    
    return { result: true };
  },
  
  async execute(input, context): Promise<ToolOutput> {
    const fullPath = path.resolve(context.cwd, input.file_path);
    
    try {
      // Ensure directory exists
      const dir = path.dirname(fullPath);
      await fs.promises.mkdir(dir, { recursive: true });
      
      // Write file atomically (write to temp then rename)
      const tempPath = `${fullPath}.tmp`;
      await fs.promises.writeFile(tempPath, input.content, "utf-8");
      await fs.promises.rename(tempPath, fullPath);
      
      // Update read state
      const stats = await fs.promises.stat(fullPath);
      context.readFileState.set(fullPath, { timestamp: stats.mtimeMs });
      
      const isNew = !fs.existsSync(fullPath);
      return {
        type: "success",
        content: `File ${isNew ? "created" : "updated"} successfully: ${input.file_path}`,
        metadata: { filePath: fullPath, size: input.content.length },
      };
    } catch (error) {
      return { type: "error", error: `Failed to write file: ${String(error)}` };
    }
  },
};

// =============================================================================
// FILE EDIT TOOL
// =============================================================================

const FileEditSchema = z.object({
  file_path: z.string().describe("Absolute path to the file to edit"),
  old_string: z.string().describe("Exact string to find and replace"),
  new_string: z.string().describe("String to replace with"),
});

export const FileEditTool: ToolDefinition<typeof FileEditSchema> = {
  name: "file_edit",
  description: "Edit a file by replacing a specific string. IMPORTANT: Must read the file first.",
  inputSchema: FileEditSchema,
  searchHint: "edit file contents",
  maxResultSizeChars: 100_000,
  strict: true,
  
  validateInput(input, context) {
    const fullPath = path.resolve(context.cwd, input.file_path);
    
    // Safety check: File must have been read first
    const readTimestamp = context.readFileState.get(fullPath);
    if (!readTimestamp) {
      return {
        result: false,
        message: `File has not been read yet. You MUST read the file before editing it.`,
      };
    }
    
    // Check for concurrent modifications
    try {
      const stats = fs.statSync(fullPath);
      const lastWriteTime = Math.floor(stats.mtimeMs);
      if (lastWriteTime > readTimestamp.timestamp) {
        return {
          result: false,
          message: `File has been modified since you read it. Please re-read the file before editing.`,
        };
      }
    } catch {
      // If we can't stat, proceed with caution
    }
    
    return { result: true };
  },
  
  async execute(input, context): Promise<ToolOutput> {
    const fullPath = path.resolve(context.cwd, input.file_path);
    
    try {
      const content = await fs.promises.readFile(fullPath, "utf-8");
      
      // Find the string to replace
      const occurrences = content.split(input.old_string).length - 1;
      
      if (occurrences === 0) {
        return {
          type: "error",
          error: `Could not find the string to replace in ${input.file_path}. The content may have changed.`,
        };
      }
      
      if (occurrences > 1) {
        return {
          type: "error",
          error: `Found ${occurrences} occurrences of the string in ${input.file_path}. Please provide a more specific string that appears only once.`,
        };
      }
      
      // Perform the replacement
      const newContent = content.replace(input.old_string, input.new_string);
      
      // Write atomically
      const tempPath = `${fullPath}.tmp`;
      await fs.promises.writeFile(tempPath, newContent, "utf-8");
      await fs.promises.rename(tempPath, fullPath);
      
      // Update read state
      const stats = await fs.promises.stat(fullPath);
      context.readFileState.set(fullPath, { timestamp: stats.mtimeMs });
      
      return {
        type: "success",
        content: `File edited successfully: ${input.file_path}`,
        metadata: { filePath: fullPath, replacements: 1 },
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return { type: "error", error: `File not found: ${input.file_path}` };
      }
      return { type: "error", error: `Failed to edit file: ${String(error)}` };
    }
  },
};

// =============================================================================
// GLOB TOOL
// =============================================================================

const GlobSchema = z.object({
  pattern: z.string().describe("Glob pattern to match files (e.g., '**/*.ts')"),
  path: z.string().optional().describe("Directory to search in (defaults to current directory)"),
});

export const GlobTool: ToolDefinition<typeof GlobSchema> = {
  name: "glob",
  description: "Find files matching a glob pattern. Use this instead of shell commands like 'find' or 'ls'.",
  inputSchema: GlobSchema,
  searchHint: "find files by pattern",
  maxResultSizeChars: 100_000,
  strict: true,
  
  async execute(input, context): Promise<ToolOutput> {
    const searchPath = input.path ? path.resolve(context.cwd, input.path) : context.cwd;
    
    try {
      const files = await fastGlob(input.pattern, {
        cwd: searchPath,
        absolute: true,
        onlyFiles: true,
      });
      
      // Sort by modification time (most recent first)
      const filesWithStats = await Promise.all(
        files.map(async (file) => {
          try {
            const stats = await fs.promises.stat(file);
            return { file, mtime: stats.mtimeMs };
          } catch {
            return { file, mtime: 0 };
          }
        })
      );
      
      filesWithStats.sort((a, b) => b.mtime - a.mtime);
      
      const sortedFiles = filesWithStats.map(f => f.file);
      const result = sortedFiles.join("\n");
      
      return {
        type: "success",
        content: result || "No files found matching the pattern.",
        metadata: { count: files.length, pattern: input.pattern },
      };
    } catch (error) {
      return { type: "error", error: `Failed to glob files: ${String(error)}` };
    }
  },
};

// =============================================================================
// GREP TOOL
// =============================================================================

const GrepSchema = z.object({
  pattern: z.string().describe("Regular expression pattern to search for"),
  path: z.string().optional().describe("Directory to search in (defaults to current directory)"),
  glob: z.string().optional().describe("Glob pattern to filter files (e.g., '*.ts')"),
  output_mode: z.enum(["content", "files_with_matches", "count"]).optional()
    .describe("Output format: 'content' shows matching lines, 'files_with_matches' shows only filenames, 'count' shows match count"),
});

export const GrepTool: ToolDefinition<typeof GrepSchema> = {
  name: "grep",
  description: "Search for patterns in file contents. Use this instead of shell commands like 'grep' or 'rg'.",
  inputSchema: GrepSchema,
  searchHint: "search file contents",
  maxResultSizeChars: 100_000,
  strict: true,
  
  async execute(input, context): Promise<ToolOutput> {
    const searchPath = input.path ? path.resolve(context.cwd, input.path) : context.cwd;
    const outputMode = input.output_mode || "content";
    
    try {
      // Use ripgrep if available, fallback to native implementation
      let results: string[] = [];
      
      try {
        // Try using ripgrep for better performance
        const rgPattern = input.glob ? `--glob "${input.glob}"` : "";
        const rgOutput = execSync(
          `rg ${rgPattern} -n "${input.pattern.replace(/"/g, '\\"')}" "${searchPath}"`,
          { encoding: "utf-8", stdio: ["pipe", "pipe", "ignore"] }
        );
        results = rgOutput.trim().split("\n").filter(Boolean);
      } catch {
        // Fallback to native implementation
        const files = await fastGlob(input.glob || "**/*", {
          cwd: searchPath,
          absolute: true,
          onlyFiles: true,
        });
        
        const regex = new RegExp(input.pattern, "g");
        
        for (const file of files.slice(0, 100)) { // Limit files for performance
          try {
            const content = await fs.promises.readFile(file, "utf-8");
            const lines = content.split("\n");
            
            lines.forEach((line, index) => {
              if (regex.test(line)) {
                results.push(`${file}:${index + 1}:${line}`);
              }
            });
          } catch {
            // Skip files that can't be read
          }
        }
      }
      
      // Format output based on mode
      let output: string;
      switch (outputMode) {
        case "files_with_matches": {
          const files = [...new Set(results.map(r => r.split(":")[0]))];
          output = files.join("\n") || "No matches found.";
          break;
        }
        case "count": {
          output = `Found ${results.length} matches.`;
          break;
        }
        default: {
          output = results.slice(0, 100).join("\n") || "No matches found.";
          if (results.length > 100) {
            output += `\n... and ${results.length - 100} more matches.`;
          }
        }
      }
      
      return {
        type: "success",
        content: output,
        metadata: { count: results.length, pattern: input.pattern },
      };
    } catch (error) {
      return { type: "error", error: `Failed to search files: ${String(error)}` };
    }
  },
};
