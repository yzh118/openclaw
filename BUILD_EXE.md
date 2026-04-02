# OpenClaw 打包为可执行文件

本文档说明如何将 OpenClaw 打包为独立的可执行文件（exe），无需 Node.js 环境即可运行。

## 方案选择

### 方案 1: pkg（推荐）
使用 `vercel/pkg` 将 Node.js 应用打包为独立可执行文件。

**优点：**
- 支持 Windows、Linux、macOS
- 无需目标系统安装 Node.js
- 可压缩，体积较小
- 启动速度快

**缺点：**
- 打包后的文件较大（约 50-150MB）
- 某些原生模块可能不兼容

### 方案 2: Node.js SEA（Single Executable Application）
Node.js 20+ 官方支持的方案。

**优点：**
- 官方支持
- 更轻量

**缺点：**
- 需要 Node.js 20+
- 配置较复杂
- 不支持所有模块

### 方案 3: nexe
另一个 Node.js 打包工具。

**优点：**
- 配置简单

**缺点：**
- 维护不如 pkg 活跃

---

## 使用 pkg 打包（推荐方案）

### 1. 安装依赖

```bash
# 全局安装 pkg
npm install -g pkg

# 或在项目中安装
pnpm add -D pkg
```

### 2. 打包命令

```bash
# 打包所有平台
pnpm build:exe

# 仅打包 Windows
pnpm build:exe:win

# 仅打包 Linux
pnpm build:exe:linux

# 仅打包 macOS
pnpm build:exe:macos

# 打包并压缩
pnpm build:exe:compress
```

### 3. 手动打包

```bash
# Windows x64
npx pkg . --target node22-win-x64 --output release/openclaw-win.exe

# Linux x64
npx pkg . --target node22-linux-x64 --output release/openclaw-linux

# macOS x64
npx pkg . --target node22-macos-x64 --output release/openclaw-macos-x64

# macOS ARM64 (Apple Silicon)
npx pkg . --target node22-macos-arm64 --output release/openclaw-macos-arm64
```

### 4. 配置文件

`pkg.config.json`:

```json
{
  "name": "openclaw",
  "version": "2026.4.2",
  "bin": "dist/entry.js",
  "pkg": {
    "scripts": ["dist/**/*.js", "dist/**/*.mjs"],
    "assets": ["assets/**/*", "dist/**/*", "skills/**/*"],
    "targets": [
      "node22-win-x64",
      "node22-linux-x64",
      "node22-macos-x64",
      "node22-macos-arm64"
    ],
    "outputPath": "release",
    "compress": "GZip"
  }
}
```

---

## 打包流程

### 完整打包步骤

```bash
# 1. 确保已构建项目
pnpm build

# 2. 运行打包脚本
node scripts/build-exe.mjs

# 3. 查看输出
ls -lh release/
```

### 输出文件

打包完成后，`release/` 目录下会生成：

- `openclaw-win.exe` - Windows 可执行文件
- `openclaw-linux` - Linux 可执行文件
- `openclaw-macos-x64` - macOS Intel 可执行文件
- `openclaw-macos-arm64` - macOS Apple Silicon 可执行文件

---

## 使用打包后的文件

### Windows

```powershell
# 直接运行
.\openclaw-win.exe --help

# 启动 Gateway
.\openclaw-win.exe gateway --port 18789

# 发送消息
.\openclaw-win.exe message send --to +1234567890 --message "Hello"
```

### Linux/macOS

```bash
# 添加执行权限
chmod +x openclaw-linux

# 运行
./openclaw-linux --help
./openclaw-linux gateway --port 18789
```

---

## 创建 Windows 安装程序

### 使用 Inno Setup

1. 下载并安装 [Inno Setup](https://jrsoftware.org/isdl.php)

2. 运行打包脚本：

```bash
pnpm build:exe:win
```

3. 创建安装程序（需要 Inno Setup）：

```bash
node scripts/build-exe.mjs --installer
```

输出：`release/OpenClaw-Setup.exe`

### 安装程序特性

- 自动创建开始菜单快捷方式
- 可选创建桌面快捷方式
- 自动添加到 PATH（可选）
- 支持卸载

---

## 常见问题

### 1. 打包后文件太大

**原因：** pkg 会将 Node.js 运行时打包进去。

**解决方案：**
- 使用 `--compress GZip` 压缩
- 只打包需要的平台
- 使用 UPX 进一步压缩（仅限 Windows/Linux）

```bash
# 使用 UPX 压缩（Windows）
upx --best release/openclaw-win.exe
```

### 2. 原生模块报错

**原因：** 某些 npm 包包含原生 C++ 模块。

**解决方案：**
- 在目标平台上重新编译
- 使用 `pkg` 的 `scripts` 配置包含原生模块

```json
{
  "pkg": {
    "scripts": ["node_modules/better-sqlite3/**/*.node"]
  }
}
```

### 3. 动态 require 失败

**原因：** pkg 无法静态分析动态 require。

**解决方案：**
- 在 `pkg.scripts` 中显式包含

```json
{
  "pkg": {
    "scripts": ["src/**/*.js", "config/**/*.json"]
  }
}
```

### 4. 配置文件找不到

**原因：** 打包后路径发生变化。

**解决方案：**
- 使用 `process.pkg` 检测打包环境
- 调整配置文件路径

```javascript
const isPackaged = process.pkg !== undefined;
const configPath = isPackaged 
  ? path.join(path.dirname(process.execPath), 'config.json')
  : path.join(__dirname, 'config.json');
```

---

## 优化建议

### 1. 减小体积

```bash
# 1. 构建时排除不需要的文件
pnpm build

# 2. 删除不需要的资源
rm -rf dist/docs dist/tests

# 3. 压缩打包
pnpm build:exe:compress

# 4. 使用 UPX（可选）
upx --best release/openclaw-win.exe
```

### 2. 提高启动速度

- 避免在启动时加载大量模块
- 使用懒加载（dynamic import）
- 减少同步 I/O 操作

### 3. 代码签名（Windows/macOS）

**Windows:**
```bash
# 使用 signtool
signtool sign /f certificate.pfx /p password release/openclaw-win.exe
```

**macOS:**
```bash
# 使用 codesign
codesign --sign "Developer ID" --force release/openclaw-macos-x64
```

---

## 自动化构建

### GitHub Actions 示例

```yaml
name: Build Executables

on:
  push:
    tags:
      - 'v*'

jobs:
  build:
    strategy:
      matrix:
        os: [ubuntu-latest, windows-latest, macos-latest]
    runs-on: ${{ matrix.os }}
    
    steps:
      - uses: actions/checkout@v4
      
      - uses: pnpm/action-setup@v2
        with:
          version: 9
          
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: 'pnpm'
          
      - run: pnpm install
      - run: pnpm build
      - run: pnpm build:exe
      
      - uses: actions/upload-artifact@v4
        with:
          name: openclaw-${{ matrix.os }}
          path: release/*
```

---

## 参考

- [pkg 文档](https://github.com/vercel/pkg)
- [Node.js SEA](https://nodejs.org/api/single-executable-applications.html)
- [Inno Setup](https://jrsoftware.org/isinfo.php)
