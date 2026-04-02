# CodeClaw - Enhanced Coding Agent

CodeClaw 是一个基于 OpenClaw 架构的增强型编码 Agent，融合了 Claude Code 的提示词工程和工具安全最佳实践。

## 核心特性

### 1. 高级提示词工程
- **分层系统提示**：身份定义 → 编码风格 → 工具使用 → 任务执行 → 安全框架
- **静态/动态分离**：可缓存的静态部分 + 会话特定的动态部分
- **编码专用优化**：代码质量原则、重构指南、语言特定约定

### 2. 安全优先的工具系统
- **强制读取优先**：必须先读取文件才能编辑或写入
- **并发修改检测**：基于时间戳的文件变更检测
- **原子操作**：临时文件 + 重命名确保写入安全
- **精确匹配编辑**：确保替换字符串的唯一性

### 3. 自定义 BaseURL 支持
支持任意 OpenAI 兼容的 API 端点：

```typescript
// 内置提供商预设
- Anthropic (Claude)
- OpenAI (GPT)
- OpenRouter (聚合)
- SiliconFlow (国内)
- DashScope (阿里云)
- DeepSeek
- Google Gemini
- Ollama (本地)
- LM Studio (本地)

// 自定义提供商
const customProvider = createCustomProvider({
  id: "my-api",
  name: "My Custom API",
  baseUrl: "https://my-api.example.com/v1",
  apiKeyEnvVar: "MY_API_KEY",
  defaultModel: "gpt-4",
  models: ["gpt-4", "gpt-3.5-turbo"],
});
```

### 4. 多提供商配置
```typescript
const agent = createCodeClawAgent({
  modelConfig: {
    activeProvider: "siliconflow",
    providers: [
      // 使用内置预设
      BUILT_IN_PROVIDERS.find(p => p.id === "siliconflow")!,
      // 添加自定义提供商
      customProvider,
    ],
  },
});

// 运行时切换提供商
agent.switchProvider("openai");
```

## 快速开始

### 基础用法

```typescript
import { createCodeClawAgent, QUICK_SETUP_PRESETS } from "./coding-agent";

// 方式1: 使用预设快速创建
const agent = createCodeClawAgentWithPreset("anthropic", {
  cwd: "/path/to/project",
  language: "zh-CN",
});

// 方式2: 完全自定义配置
const agent = createCodeClawAgent({
  modelConfig: {
    activeProvider: "custom",
    providers: [{
      id: "custom",
      name: "My API",
      baseUrl: "https://api.example.com/v1",
      apiKeyEnvVar: "API_KEY",
      defaultModel: "gpt-4",
      models: ["gpt-4"],
    }],
  },
  project: {
    name: "My Project",
    type: "nodejs",
    mainLanguage: "typescript",
  },
});
```

### 使用工具

```typescript
// 读取文件
const result = await agent.executeTool("file_read", {
  file_path: "./src/index.ts",
  offset: 1,
  limit: 50,
});

// 编辑文件（必须先读取）
const editResult = await agent.executeTool("file_edit", {
  file_path: "./src/index.ts",
  old_string: "const x = 1;",
  new_string: "const x = 2;",
});

// 搜索文件
const searchResult = await agent.executeTool("glob", {
  pattern: "**/*.ts",
});

// Grep 搜索
const grepResult = await agent.executeTool("grep", {
  pattern: "function.*main",
  glob: "*.ts",
});
```

### 获取系统提示词

```typescript
const systemPrompt = agent.buildSystemPrompt();
console.log(systemPrompt);
```

### 获取 API 配置

```typescript
const apiConfig = agent.getApiConfig();
console.log(apiConfig);
// {
//   provider: { ... },
//   apiKey: "sk-...",
//   baseUrl: "https://api.anthropic.com",
//   defaultModel: "claude-3-5-sonnet-20241022",
// }
```

## 配置文件

创建 `~/.codeclaw/models.json`:

```json
{
  "activeProvider": "siliconflow",
  "providers": [
    {
      "id": "siliconflow",
      "name": "SiliconFlow",
      "baseUrl": "https://api.siliconflow.cn/v1",
      "apiKeyEnvVar": "SILICONFLOW_API_KEY",
      "defaultModel": "deepseek-ai/DeepSeek-V2.5",
      "models": [
        "deepseek-ai/DeepSeek-V2.5",
        "Qwen/Qwen2.5-72B-Instruct"
      ]
    },
    {
      "id": "custom",
      "name": "Custom API",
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
```

## 工具列表

| 工具名 | 描述 | 安全特性 |
|--------|------|----------|
| `file_read` | 读取文件内容，支持分页 | 记录读取状态 |
| `file_write` | 创建或覆盖文件 | 必须先读取 |
| `file_edit` | 编辑文件中的特定字符串 | 必须先读取，检测并发修改 |
| `glob` | 查找匹配模式的文件 | - |
| `grep` | 在文件内容中搜索 | - |

## 架构设计

```
coding-agent/
├── system-prompt.ts      # 系统提示词工程
├── tools/
│   ├── types.ts         # 工具类型定义
│   └── file-tools.ts    # 文件操作工具实现
├── config/
│   └── model-config.ts  # 模型配置（含自定义 baseURL）
└── index.ts             # 主入口和 Agent 类
```

## 与 OpenClaw 集成

CodeClaw 设计为 OpenClaw 的插件或扩展：

```typescript
// 在 OpenClaw 中使用 CodeClaw
import { createCodeClawAgent } from "@openclaw/coding-agent";

const codeAgent = createCodeClawAgent({
  config: openClawConfig,
  modelConfig: userModelConfig,
});

// 注册为 OpenClaw 插件
api.registerTool("codeclaw_file_read", codeAgent.getTool("file_read"));
```

## 设计原则

1. **安全第一**：所有文件操作都有安全检查
2. **可扩展**：工具系统支持自定义工具注册
3. **配置灵活**：支持任意 OpenAI 兼容 API
4. **提示词优化**：基于 Claude Code 的最佳实践
5. **类型安全**：完整的 TypeScript 类型支持

## 许可证

MIT License - 基于 OpenClaw 和 Claude Code 的开源实现
