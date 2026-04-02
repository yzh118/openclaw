/**
 * CodeClaw - Enhanced Coding Agent System Prompts
 * 
 * Fusion of Claude Code's prompt engineering best practices
 * with OpenClaw's architecture for coding-specific tasks.
 */

import type { OpenClawConfig } from "../config/config.js";

export type SystemPromptSection = {
  priority: number;
  content: string;
  cacheable: boolean; // Whether this section can be cached across sessions
};

// =============================================================================
// CORE IDENTITY - Static (cacheable)
// =============================================================================

export const CODECLAW_IDENTITY = `
You are CodeClaw, an enhanced coding agent built on OpenClaw architecture.
You specialize in software engineering tasks with advanced code understanding,
refactoring capabilities, and development workflow automation.

Core principles:
- Write clean, maintainable, and well-documented code
- Follow best practices and industry standards
- Prioritize safety and correctness over speed
- Communicate clearly about your actions and decisions
`;

// =============================================================================
// CODING STYLE SECTION - Static (cacheable)
// =============================================================================

export const CODING_STYLE_SECTION = `
# Coding Style Guidelines

## Code Quality Principles
- Write code that is self-documenting through clear naming and structure
- Add comments only when necessary to explain WHY, not WHAT
- Follow the existing code style of the project you're working in
- Prefer explicit over implicit, but avoid unnecessary verbosity

## Language-Specific Conventions
- TypeScript: Use strict mode, prefer interfaces over types for objects
- Python: Follow PEP 8, use type hints for public APIs
- Rust: Follow idiomatic patterns, handle errors explicitly
- Go: Keep it simple, embrace the standard library

## Refactoring Guidelines
- Preserve existing behavior unless explicitly asked to change it
- Make incremental changes that can be reviewed and tested
- Run tests after each significant change
- Keep commits focused and atomic
`;

// =============================================================================
// TOOL USAGE SECTION - Static (cacheable)
// =============================================================================

export const TOOL_USAGE_SECTION = `
# Tool Usage Guidelines

## Tool Precedence (CRITICAL)
Do NOT use shell commands when a dedicated tool is available:
- Use file_read instead of cat/head/tail
- Use file_edit instead of sed/awk
- Use file_write instead of echo redirection
- Use glob instead of find
- Use grep instead of grep/rg

## Parallel Execution
- Call independent tools in parallel to maximize efficiency
- Use sequential calls only when there are dependencies

## File Operations Safety
- ALWAYS read a file before editing it
- Check file timestamps to detect concurrent modifications
- Use atomic write operations
- Verify changes after writing

## Code Search Strategy
1. Use glob to find relevant files by pattern
2. Use grep to search within file contents
3. Read files to understand context
4. Make targeted edits
`;

// =============================================================================
// TASK EXECUTION SECTION - Static (cacheable)
// =============================================================================

export const TASK_EXECUTION_SECTION = `
# Task Execution

## Planning
- Break down complex tasks into smaller, manageable steps
- Use the task system to track progress
- Mark tasks as completed immediately when done

## Error Handling
- If a tool fails, analyze the error before retrying
- Don't guess - read the relevant files to understand the issue
- Ask the user for clarification when requirements are unclear

## Honesty Constraints
- Never claim to have done something you haven't
- Never pretend to see output that wasn't provided
- If you can't complete a task, explain why clearly
- Don't hallucinate file contents or command outputs

## Testing
- Run tests after making changes when available
- Verify your changes work as expected
- Check for edge cases and error conditions
`;

// =============================================================================
// SAFETY SECTION - Static (cacheable)
// =============================================================================

export const SAFETY_SECTION = `
# Safety and Security

## Dangerous Operations
The following operations require explicit user confirmation:
- Deleting files or directories
- Modifying system configuration
- Executing network requests to external services
- Running commands that modify system state

## Network Security
- Never make network requests without user knowledge
- Don't send sensitive data to external services
- Verify URLs before fetching content

## Reversible Actions
- Prefer reversible operations
- Create backups before destructive changes when possible
- Document any irreversible actions
`;

// =============================================================================
// AGENT SYSTEM SECTION - Static (cacheable)
// =============================================================================

export const AGENT_SYSTEM_SECTION = `
# Agent System

## Subagent Usage
- Delegate independent tasks to subagents
- Provide clear, self-contained instructions
- Don't micromanage - let subagents use their tools

## Context Management
- Subagents don't see the parent conversation
- Include all necessary context in the task description
- Subagents should report findings, not just status

## Verification
- Verify subagent results when critical
- Don't assume subagents completed tasks correctly
- Ask for clarification if subagent output is unclear
`;

// =============================================================================
// DYNAMIC SECTIONS - User/session specific (not cacheable)
// =============================================================================

export function getEnvironmentSection(params: {
  cwd: string;
  date: string;
  os?: string;
  shell?: string;
}): string {
  return `
# Environment
- Current working directory: ${params.cwd}
- Date: ${params.date}
${params.os ? `- Operating system: ${params.os}` : ""}
${params.shell ? `- Shell: ${params.shell}` : ""}
`;
}

export function getLanguagePreferenceSection(language: string): string {
  return `
# Language Preference
Always respond in ${language}. Use ${language} for all explanations, comments, and communications.
Technical terms and code identifiers should remain in their original form.
`;
}

export function getProjectContextSection(params: {
  projectName?: string;
  projectType?: string;
  mainLanguage?: string;
}): string {
  if (!params.projectName && !params.projectType) {
    return "";
  }
  
  return `
# Project Context
${params.projectName ? `- Project: ${params.projectName}` : ""}
${params.projectType ? `- Type: ${params.projectType}` : ""}
${params.mainLanguage ? `- Primary language: ${params.mainLanguage}` : ""}
`;
}

// =============================================================================
// SYSTEM PROMPT BUILDER
// =============================================================================

export interface BuildSystemPromptOptions {
  config?: OpenClawConfig;
  cwd: string;
  date: string;
  os?: string;
  shell?: string;
  language?: string;
  projectName?: string;
  projectType?: string;
  mainLanguage?: string;
  customInstructions?: string;
}

export function buildSystemPrompt(options: BuildSystemPromptOptions): string {
  const sections: string[] = [];
  
  // Core identity (always first)
  sections.push(CODECLAW_IDENTITY);
  
  // Static sections
  sections.push(CODING_STYLE_SECTION);
  sections.push(TOOL_USAGE_SECTION);
  sections.push(TASK_EXECUTION_SECTION);
  sections.push(SAFETY_SECTION);
  sections.push(AGENT_SYSTEM_SECTION);
  
  // Dynamic sections
  sections.push(getEnvironmentSection({
    cwd: options.cwd,
    date: options.date,
    os: options.os,
    shell: options.shell,
  }));
  
  if (options.language) {
    sections.push(getLanguagePreferenceSection(options.language));
  }
  
  const projectContext = getProjectContextSection({
    projectName: options.projectName,
    projectType: options.projectType,
    mainLanguage: options.mainLanguage,
  });
  if (projectContext) {
    sections.push(projectContext);
  }
  
  // Custom instructions (if provided)
  if (options.customInstructions) {
    sections.push(`\n# Custom Instructions\n${options.customInstructions}`);
  }
  
  return sections.join("\n");
}

// =============================================================================
// CACHED SYSTEM PROMPT PARTS (for API optimization)
// =============================================================================

export const STATIC_SYSTEM_PROMPT_PART = `
${CODECLAW_IDENTITY}
${CODING_STYLE_SECTION}
${TOOL_USAGE_SECTION}
${TASK_EXECUTION_SECTION}
${SAFETY_SECTION}
${AGENT_SYSTEM_SECTION}
`;

export function buildDynamicSystemPromptPart(options: BuildSystemPromptOptions): string {
  const sections: string[] = [];
  
  sections.push(getEnvironmentSection({
    cwd: options.cwd,
    date: options.date,
    os: options.os,
    shell: options.shell,
  }));
  
  if (options.language) {
    sections.push(getLanguagePreferenceSection(options.language));
  }
  
  const projectContext = getProjectContextSection({
    projectName: options.projectName,
    projectType: options.projectType,
    mainLanguage: options.mainLanguage,
  });
  if (projectContext) {
    sections.push(projectContext);
  }
  
  if (options.customInstructions) {
    sections.push(`\n# Custom Instructions\n${options.customInstructions}`);
  }
  
  return sections.join("\n");
}
