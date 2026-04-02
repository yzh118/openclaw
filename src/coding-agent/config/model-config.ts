/**
 * CodeClaw Model Configuration with Custom BaseURL Support
 * 
 * Enhanced configuration system supporting:
 * - Custom baseURL for any API provider
 * - Multiple provider configurations
 * - Easy switching between providers
 */

import type { OpenClawConfig } from "../../config/config.js";

// =============================================================================
// TYPES
// =============================================================================

export interface ModelProviderConfig {
  /** Provider identifier (e.g., 'openai', 'anthropic', 'custom') */
  id: string;
  /** Display name for the provider */
  name: string;
  /** Base URL for the API (supports custom endpoints) */
  baseUrl: string;
  /** API key (can be from env var) */
  apiKey?: string;
  /** Environment variable name for API key */
  apiKeyEnvVar?: string;
  /** Default model for this provider */
  defaultModel: string;
  /** Available models */
  models: string[];
  /** Additional headers to send with requests */
  headers?: Record<string, string>;
  /** Request timeout in milliseconds */
  timeout?: number;
  /** Whether to verify SSL certificates */
  verifySsl?: boolean;
}

export interface CodeClawModelConfig {
  /** Active provider ID */
  activeProvider: string;
  /** Provider configurations */
  providers: ModelProviderConfig[];
  /** Default parameters for all requests */
  defaultParams?: {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
  };
  /** Request retry configuration */
  retry?: {
    maxRetries: number;
    backoffMultiplier: number;
    initialDelayMs: number;
  };
}

// =============================================================================
// BUILT-IN PROVIDER PRESETS
// =============================================================================

export const BUILT_IN_PROVIDERS: ModelProviderConfig[] = [
  {
    id: "anthropic",
    name: "Anthropic",
    baseUrl: "https://api.anthropic.com",
    apiKeyEnvVar: "ANTHROPIC_API_KEY",
    defaultModel: "claude-3-5-sonnet-20241022",
    models: [
      "claude-3-5-sonnet-20241022",
      "claude-3-opus-20240229",
      "claude-3-sonnet-20240229",
      "claude-3-haiku-20240307",
    ],
    timeout: 120000,
  },
  {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    apiKeyEnvVar: "OPENAI_API_KEY",
    defaultModel: "gpt-4o",
    models: [
      "gpt-4o",
      "gpt-4o-mini",
      "gpt-4-turbo",
      "gpt-4",
      "gpt-3.5-turbo",
    ],
    timeout: 120000,
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    apiKeyEnvVar: "OPENROUTER_API_KEY",
    defaultModel: "anthropic/claude-3.5-sonnet",
    models: [
      "anthropic/claude-3.5-sonnet",
      "anthropic/claude-3-opus",
      "openai/gpt-4o",
      "google/gemini-pro",
    ],
    timeout: 120000,
  },
  {
    id: "siliconflow",
    name: "SiliconFlow",
    baseUrl: "https://api.siliconflow.cn/v1",
    apiKeyEnvVar: "SILICONFLOW_API_KEY",
    defaultModel: "deepseek-ai/DeepSeek-V2.5",
    models: [
      "deepseek-ai/DeepSeek-V2.5",
      "Qwen/Qwen2.5-72B-Instruct",
      "meta-llama/Meta-Llama-3.1-70B-Instruct",
    ],
    timeout: 120000,
  },
  {
    id: "dashscope",
    name: "DashScope (阿里云)",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    apiKeyEnvVar: "DASHSCOPE_API_KEY",
    defaultModel: "qwen-max",
    models: [
      "qwen-max",
      "qwen-plus",
      "qwen-turbo",
      "deepseek-v3",
      "deepseek-r1",
    ],
    timeout: 120000,
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com",
    apiKeyEnvVar: "DEEPSEEK_API_KEY",
    defaultModel: "deepseek-chat",
    models: ["deepseek-chat", "deepseek-reasoner"],
    timeout: 120000,
  },
  {
    id: "gemini",
    name: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    apiKeyEnvVar: "GEMINI_API_KEY",
    defaultModel: "gemini-1.5-pro",
    models: [
      "gemini-1.5-pro",
      "gemini-1.5-flash",
      "gemini-1.0-pro",
    ],
    timeout: 120000,
  },
];

// =============================================================================
// DEFAULT CONFIGURATION
// =============================================================================

export const DEFAULT_CODECLAW_MODEL_CONFIG: CodeClawModelConfig = {
  activeProvider: "anthropic",
  providers: BUILT_IN_PROVIDERS,
  defaultParams: {
    temperature: 0.7,
    maxTokens: 4096,
    topP: 1.0,
  },
  retry: {
    maxRetries: 3,
    backoffMultiplier: 2,
    initialDelayMs: 1000,
  },
};

// =============================================================================
// CONFIGURATION HELPERS
// =============================================================================

/**
 * Create a custom provider configuration
 */
export function createCustomProvider(config: {
  id: string;
  name: string;
  baseUrl: string;
  apiKey?: string;
  apiKeyEnvVar?: string;
  defaultModel: string;
  models: string[];
  headers?: Record<string, string>;
}): ModelProviderConfig {
  return {
    ...config,
    timeout: 120000,
    verifySsl: true,
  };
}

/**
 * Get API key for a provider
 */
export function getProviderApiKey(provider: ModelProviderConfig): string | undefined {
  // 1. Check explicit apiKey
  if (provider.apiKey) {
    return provider.apiKey;
  }
  
  // 2. Check environment variable
  if (provider.apiKeyEnvVar) {
    return process.env[provider.apiKeyEnvVar];
  }
  
  return undefined;
}

/**
 * Resolve the effective base URL (handles trailing slashes)
 */
export function resolveBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/$/, "");
}

/**
 * Build request URL for a provider
 */
export function buildRequestUrl(provider: ModelProviderConfig, endpoint: string): string {
  const base = resolveBaseUrl(provider.baseUrl);
  const path = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  return `${base}${path}`;
}

// =============================================================================
// CONFIGURATION MERGING
// =============================================================================

/**
 * Merge user config with defaults
 */
export function mergeModelConfig(
  userConfig?: Partial<CodeClawModelConfig>
): CodeClawModelConfig {
  if (!userConfig) {
    return DEFAULT_CODECLAW_MODEL_CONFIG;
  }
  
  return {
    activeProvider: userConfig.activeProvider ?? DEFAULT_CODECLAW_MODEL_CONFIG.activeProvider,
    providers: mergeProviders(
      DEFAULT_CODECLAW_MODEL_CONFIG.providers,
      userConfig.providers ?? []
    ),
    defaultParams: {
      ...DEFAULT_CODECLAW_MODEL_CONFIG.defaultParams,
      ...userConfig.defaultParams,
    },
    retry: {
      ...DEFAULT_CODECLAW_MODEL_CONFIG.retry,
      ...userConfig.retry,
    },
  };
}

function mergeProviders(
  defaults: ModelProviderConfig[],
  userProviders: ModelProviderConfig[]
): ModelProviderConfig[] {
  const merged = new Map<string, ModelProviderConfig>();
  
  // Add defaults
  for (const provider of defaults) {
    merged.set(provider.id, provider);
  }
  
  // Override/add user providers
  for (const provider of userProviders) {
    const existing = merged.get(provider.id);
    if (existing) {
      merged.set(provider.id, { ...existing, ...provider });
    } else {
      merged.set(provider.id, provider);
    }
  }
  
  return Array.from(merged.values());
}

// =============================================================================
// VALIDATION
// =============================================================================

export interface ConfigValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateModelConfig(config: CodeClawModelConfig): ConfigValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  
  // Check active provider exists
  const activeProvider = config.providers.find(p => p.id === config.activeProvider);
  if (!activeProvider) {
    errors.push(`Active provider "${config.activeProvider}" not found in providers list`);
  }
  
  // Validate each provider
  for (const provider of config.providers) {
    if (!provider.baseUrl) {
      errors.push(`Provider "${provider.id}" is missing baseUrl`);
    }
    
    if (!provider.defaultModel) {
      errors.push(`Provider "${provider.id}" is missing defaultModel`);
    }
    
    if (provider.models.length === 0) {
      warnings.push(`Provider "${provider.id}" has no models configured`);
    }
    
    // Check if API key is available
    const apiKey = getProviderApiKey(provider);
    if (!apiKey && provider.apiKeyEnvVar) {
      warnings.push(
        `Provider "${provider.id}": API key environment variable "${provider.apiKeyEnvVar}" is not set`
      );
    }
  }
  
  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// =============================================================================
// CONFIGURATION FILE HELPERS
// =============================================================================

/**
 * Generate example configuration file content
 */
export function generateExampleConfig(): string {
  return `# CodeClaw Model Configuration
# Place this file at ~/.codeclaw/models.json or project-root/.codeclaw/models.json

{
  "activeProvider": "anthropic",
  "providers": [
    {
      "id": "anthropic",
      "name": "Anthropic",
      "baseUrl": "https://api.anthropic.com",
      "apiKeyEnvVar": "ANTHROPIC_API_KEY",
      "defaultModel": "claude-3-5-sonnet-20241022",
      "models": [
        "claude-3-5-sonnet-20241022",
        "claude-3-opus-20240229"
      ]
    },
    {
      "id": "custom-openai",
      "name": "My Custom OpenAI-compatible API",
      "baseUrl": "https://my-api.example.com/v1",
      "apiKeyEnvVar": "CUSTOM_API_KEY",
      "defaultModel": "gpt-4",
      "models": ["gpt-4", "gpt-3.5-turbo"],
      "headers": {
        "X-Custom-Header": "value"
      }
    }
  ],
  "defaultParams": {
    "temperature": 0.7,
    "maxTokens": 4096
  },
  "retry": {
    "maxRetries": 3,
    "backoffMultiplier": 2,
    "initialDelayMs": 1000
  }
}
`;
}

/**
 * Quick setup helpers for popular providers
 */
export const QUICK_SETUP_PRESETS: Record<string, Partial<ModelProviderConfig>> = {
  openai: {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    apiKeyEnvVar: "OPENAI_API_KEY",
    defaultModel: "gpt-4o",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo"],
  },
  anthropic: {
    id: "anthropic",
    name: "Anthropic",
    baseUrl: "https://api.anthropic.com",
    apiKeyEnvVar: "ANTHROPIC_API_KEY",
    defaultModel: "claude-3-5-sonnet-20241022",
    models: ["claude-3-5-sonnet-20241022", "claude-3-opus-20240229"],
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    apiKeyEnvVar: "OPENROUTER_API_KEY",
    defaultModel: "anthropic/claude-3.5-sonnet",
    models: ["anthropic/claude-3.5-sonnet", "openai/gpt-4o"],
  },
  siliconflow: {
    id: "siliconflow",
    name: "SiliconFlow",
    baseUrl: "https://api.siliconflow.cn/v1",
    apiKeyEnvVar: "SILICONFLOW_API_KEY",
    defaultModel: "deepseek-ai/DeepSeek-V2.5",
    models: ["deepseek-ai/DeepSeek-V2.5", "Qwen/Qwen2.5-72B-Instruct"],
  },
  dashscope: {
    id: "dashscope",
    name: "DashScope",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    apiKeyEnvVar: "DASHSCOPE_API_KEY",
    defaultModel: "qwen-max",
    models: ["qwen-max", "qwen-plus", "deepseek-v3"],
  },
  deepseek: {
    id: "deepseek",
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com",
    apiKeyEnvVar: "DEEPSEEK_API_KEY",
    defaultModel: "deepseek-chat",
    models: ["deepseek-chat", "deepseek-reasoner"],
  },
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    apiKeyEnvVar: "GEMINI_API_KEY",
    defaultModel: "gemini-1.5-pro",
    models: ["gemini-1.5-pro", "gemini-1.5-flash"],
  },
  ollama: {
    id: "ollama",
    name: "Ollama (Local)",
    baseUrl: "http://localhost:11434",
    defaultModel: "llama3.2",
    models: ["llama3.2", "qwen2.5", "deepseek-coder"],
  },
  lmstudio: {
    id: "lmstudio",
    name: "LM Studio (Local)",
    baseUrl: "http://localhost:1234/v1",
    defaultModel: "local-model",
    models: ["local-model"],
  },
};
