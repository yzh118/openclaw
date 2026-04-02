/**
 * CodeClaw Tool System Types
 * 
 * Fusion of Claude Code's tool patterns with OpenClaw's architecture
 */

import type { z } from "zod";

// =============================================================================
// BASE TOOL TYPES
// =============================================================================

export type ToolInputSchema = z.ZodObject<Record<string, z.ZodTypeAny>>;

export type ToolOutput = 
  | { type: "success"; content: string; metadata?: Record<string, unknown> }
  | { type: "error"; error: string; errorCode?: number }
  | { type: "partial"; content: string; isComplete: boolean };

export interface ToolContext {
  cwd: string;
  env: NodeJS.ProcessEnv;
  abortSignal?: AbortSignal;
  readFileState: Map<string, { timestamp: number; isPartialView?: boolean }>;
}

export interface ToolDefinition<Input extends ToolInputSchema = ToolInputSchema> {
  name: string;
  description: string;
  inputSchema: Input;
  searchHint?: string;
  maxResultSizeChars?: number;
  strict?: boolean;
  validateInput?: (
    input: z.infer<Input>,
    context: ToolContext
  ) => Promise<{ result: boolean; message?: string }> | { result: boolean; message?: string };
  execute: (input: z.infer<Input>, context: ToolContext) => Promise<ToolOutput> | ToolOutput;
}

// =============================================================================
// FILE OPERATION TOOLS
// =============================================================================

export interface FileReadInput {
  file_path: string;
  offset?: number;
  limit?: number;
}

export interface FileWriteInput {
  file_path: string;
  content: string;
}

export interface FileEditInput {
  file_path: string;
  old_string: string;
  new_string: string;
}

export interface GlobInput {
  pattern: string;
  path?: string;
}

export interface GrepInput {
  pattern: string;
  path?: string;
  glob?: string;
  output_mode?: "content" | "files_with_matches" | "count";
}

// =============================================================================
// CODE ANALYSIS TOOLS
// =============================================================================

export interface CodeAnalyzeInput {
  file_path: string;
  analysis_type: "complexity" | "dependencies" | "security" | "performance";
}

export interface CodeRefactorInput {
  file_path: string;
  refactor_type: "extract_function" | "rename" | "simplify" | "optimize";
  target: string;
  new_name?: string;
}

// =============================================================================
// SHELL TOOLS
// =============================================================================

export interface BashInput {
  command: string;
  timeout?: number;
  require_approval?: boolean;
}

// =============================================================================
// WEB TOOLS
// =============================================================================

export interface WebSearchInput {
  query: string;
  num_results?: number;
}

export interface WebFetchInput {
  url: string;
  max_length?: number;
}

// =============================================================================
// TOOL REGISTRY
// =============================================================================

export type ToolName = 
  | "file_read"
  | "file_write"
  | "file_edit"
  | "glob"
  | "grep"
  | "bash"
  | "web_search"
  | "web_fetch"
  | "code_analyze"
  | "code_refactor";

export interface ToolRegistry {
  register(tool: ToolDefinition): void;
  get(name: string): ToolDefinition | undefined;
  list(): ToolDefinition[];
  unregister(name: string): void;
}
