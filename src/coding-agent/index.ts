/**
 * CodeClaw - Enhanced Coding Agent for OpenClaw
 * 
 * A fusion of Claude Code's prompt engineering and tool safety
 * with OpenClaw's extensible architecture.
 * 
 * Features:
 * - Advanced coding-focused system prompts
 * - Safe file operations (read-before-write enforcement)
 * - Custom baseURL support for any API provider
 * - Multi-provider model configuration
 */

import type { OpenClawConfig } from "../config/config.js";
import {
  buildSystemPrompt,
  buildDynamicSystemPromptPart,
  STATIC_SYSTEM_PROMPT_PART,
  type BuildSystemPromptOptions,
} from "./system-prompt.js";
import type { ToolDefinition, ToolContext, ToolOutput } from "./tools/types.js";
import {
  FileReadTool,
  FileWriteTool,
  FileEditTool,
  GlobTool,
  GrepTool,
} from "./tools/file-tools.js";
import {
  mergeModelConfig,
  validateModelConfig,
  getProviderApiKey,
  buildRequestUrl,
  type CodeClawModelConfig,
  type ModelProviderConfig,
  QUICK_SETUP_PRESETS,
  generateExampleConfig,
} from "./config/model-config.js";

// =============================================================================
// EXPORTS
// =============================================================================

export {
  // System prompts
  buildSystemPrompt,
  buildDynamicSystemPromptPart,
  STATIC_SYSTEM_PROMPT_PART,
  type BuildSystemPromptOptions,
  
  // Tools
  FileReadTool,
  FileWriteTool,
  FileEditTool,
  GlobTool,
  GrepTool,
  type ToolDefinition,
  type ToolContext,
  type ToolOutput,
  
  // Model configuration
  mergeModelConfig,
  validateModelConfig,
  getProviderApiKey,
  buildRequestUrl,
  type CodeClawModelConfig,
  type ModelProviderConfig,
  QUICK_SETUP_PRESETS,
  generateExampleConfig,
};

// =============================================================================
// CODECLAW AGENT CLASS
// =============================================================================

export interface CodeClawAgentOptions {
  /** OpenClaw configuration */
  config?: OpenClawConfig;
  /** Model configuration with custom baseURL support */
  modelConfig?: Partial<CodeClawModelConfig>;
  /** Current working directory */
  cwd?: string;
  /** Custom instructions to append to system prompt */
  customInstructions?: string;
  /** Language preference */
  language?: string;
  /** Project information */
  project?: {
    name?: string;
    type?: string;
    mainLanguage?: string;
  };
}

export class CodeClawAgent {
  private config: CodeClawModelConfig;
  private toolContext: ToolContext;
  private tools: Map<string, ToolDefinition>;
  
  constructor(private options: CodeClawAgentOptions = {}) {
    // Initialize model configuration
    this.config = mergeModelConfig(options.modelConfig);
    
    // Validate configuration
    const validation = validateModelConfig(this.config);
    if (!validation.valid) {
      throw new Error(
        `Invalid CodeClaw configuration:\n${validation.errors.join("\n")}`
      );
    }
    
    // Initialize tool context
    this.toolContext = {
      cwd: options.cwd ?? process.cwd(),
      env: process.env,
      readFileState: new Map(),
    };
    
    // Register built-in tools
    this.tools = new Map();
    this.registerTool(FileReadTool);
    this.registerTool(FileWriteTool);
    this.registerTool(FileEditTool);
    this.registerTool(GlobTool);
    this.registerTool(GrepTool);
  }
  
  /**
   * Register a tool
   */
  registerTool(tool: ToolDefinition): void {
    this.tools.set(tool.name, tool);
  }
  
  /**
   * Get a registered tool
   */
  getTool(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }
  
  /**
   * List all registered tools
   */
  listTools(): ToolDefinition[] {
    return Array.from(this.tools.values());
  }
  
  /**
   * Get the active provider configuration
   */
  getActiveProvider(): ModelProviderConfig {
    const provider = this.config.providers.find(
      p => p.id === this.config.activeProvider
    );
    if (!provider) {
      throw new Error(`Active provider "${this.config.activeProvider}" not found`);
    }
    return provider;
  }
  
  /**
   * Switch to a different provider
   */
  switchProvider(providerId: string): void {
    const provider = this.config.providers.find(p => p.id === providerId);
    if (!provider) {
      throw new Error(`Provider "${providerId}" not found`);
    }
    this.config.activeProvider = providerId;
  }
  
  /**
   * Get API configuration for the active provider
   */
  getApiConfig(): {
    provider: ModelProviderConfig;
    apiKey: string | undefined;
    baseUrl: string;
    defaultModel: string;
    headers?: Record<string, string>;
  } {
    const provider = this.getActiveProvider();
    const apiKey = getProviderApiKey(provider);
    
    return {
      provider,
      apiKey,
      baseUrl: provider.baseUrl,
      defaultModel: provider.defaultModel,
      headers: provider.headers,
    };
  }
  
  /**
   * Build the system prompt for the agent
   */
  buildSystemPrompt(): string {
    return buildSystemPrompt({
      config: this.options.config,
      cwd: this.toolContext.cwd,
      date: new Date().toISOString(),
      os: process.platform,
      shell: process.env.SHELL,
      language: this.options.language,
      projectName: this.options.project?.name,
      projectType: this.options.project?.type,
      mainLanguage: this.options.project?.mainLanguage,
      customInstructions: this.options.customInstructions,
    });
  }
  
  /**
   * Execute a tool
   */
  async executeTool(
    toolName: string,
    input: Record<string, unknown>
  ): Promise<ToolOutput> {
    const tool = this.tools.get(toolName);
    if (!tool) {
      return {
        type: "error",
        error: `Tool "${toolName}" not found`,
        errorCode: 404,
      };
    }
    
    // Validate input
    const parseResult = tool.inputSchema.safeParse(input);
    if (!parseResult.success) {
      return {
        type: "error",
        error: `Invalid input: ${parseResult.error.message}`,
        errorCode: 400,
      };
    }
    
    // Run custom validation if provided
    if (tool.validateInput) {
      const validation = await tool.validateInput(parseResult.data, this.toolContext);
      if (!validation.result) {
        return {
          type: "error",
          error: validation.message || "Validation failed",
          errorCode: 400,
        };
      }
    }
    
    // Execute the tool
    try {
      return await tool.execute(parseResult.data, this.toolContext);
    } catch (error) {
      return {
        type: "error",
        error: `Tool execution failed: ${String(error)}`,
        errorCode: 500,
      };
    }
  }
  
  /**
   * Get tool definitions for API (e.g., for Anthropic function calling)
   */
  getToolDefinitionsForApi(): Array<{
    name: string;
    description: string;
    input_schema: Record<string, unknown>;
  }> {
    return this.listTools().map(tool => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.inputSchema.shape ? 
        zodToJsonSchema(tool.inputSchema) : 
        { type: "object", properties: {} },
    }));
  }
  
  /**
   * Update the current working directory
   */
  setCwd(cwd: string): void {
    this.toolContext.cwd = cwd;
  }
  
  /**
   * Get the current configuration
   */
  getConfig(): CodeClawModelConfig {
    return { ...this.config };
  }
}

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

/**
 * Simple Zod to JSON Schema converter for API compatibility
 */
function zodToJsonSchema(schema: unknown): Record<string, unknown> {
  // This is a simplified version - in production, use zod-to-json-schema package
  if (typeof schema === "object" && schema !== null) {
    const s = schema as { shape?: Record<string, unknown>; description?: string };
    if (s.shape) {
      const properties: Record<string, unknown> = {};
      const required: string[] = [];
      
      for (const [key, value] of Object.entries(s.shape)) {
        const v = value as { _def?: { typeName?: string }; description?: string; isOptional?: () => boolean };
        const typeName = v._def?.typeName;
        
        let type = "string";
        if (typeName === "ZodNumber") type = "number";
        if (typeName === "ZodBoolean") type = "boolean";
        if (typeName === "ZodArray") type = "array";
        if (typeName === "ZodObject") type = "object";
        
        properties[key] = {
          type,
          description: v.description,
        };
        
        if (!v.isOptional || !v.isOptional()) {
          required.push(key);
        }
      }
      
      return {
        type: "object",
        properties,
        required,
      };
    }
  }
  
  return { type: "object" };
}

// =============================================================================
// FACTORY FUNCTION
// =============================================================================

/**
 * Create a new CodeClaw agent with the given options
 */
export function createCodeClawAgent(options?: CodeClawAgentOptions): CodeClawAgent {
  return new CodeClawAgent(options);
}

/**
 * Quick setup with a preset provider
 */
export function createCodeClawAgentWithPreset(
  presetId: keyof typeof QUICK_SETUP_PRESETS,
  options?: Omit<CodeClawAgentOptions, "modelConfig">
): CodeClawAgent {
  const preset = QUICK_SETUP_PRESETS[presetId];
  if (!preset) {
    throw new Error(`Unknown preset: ${presetId}`);
  }
  
  return new CodeClawAgent({
    ...options,
    modelConfig: {
      activeProvider: preset.id!,
      providers: [preset as ModelProviderConfig],
    },
  });
}

// =============================================================================
// VERSION
// =============================================================================

export const CODECLAW_VERSION = "1.0.0";
export const CODECLAW_NAME = "CodeClaw";
