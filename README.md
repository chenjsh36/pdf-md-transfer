# pdf-markdown-tool

PDF ↔ Markdown 双向转换工具（Node.js / TypeScript）：

- **PDF → Markdown**：解析本地 PDF 文案，自动忽略水印（浅色 / 倾斜 / 跨页重复文字），输出 Markdown。
- **Markdown → PDF**：将 Markdown 渲染为 PDF（基础排版），并叠加可配置的半透明旋转文字水印（支持中文）。

## 安装

```bash
npm install
```

> 首次运行会：
> - 下载 Puppeteer 所需的 Chromium（约百 MB）；
> - 首次遇到中文水印/内容时下载 Noto Sans CJK 字体并缓存到 `assets/`。

> 环境注意：请确保使用 **arm64 架构的 Node**（Apple Silicon Mac 上常见坑：用 x64 Node 时 Puppeteer 会下载 x64 版 Chrome，在 Rosetta 下启动会卡死）。若已安装其他 Chrome，可设置 `PUPPETEER_EXECUTABLE_PATH` 指向它。

## 使用

```bash
# PDF -> Markdown（自动忽略水印）
npm start -- pdf2md ./in.pdf -o ./out.md --config config.example.json

# Markdown -> PDF（自动添加水印）
npm start -- md2pdf ./in.md -o ./out.pdf --config config.example.json

# 不带 -o 时，pdf2md 结果直接打印到 stdout；md2pdf 默认输出 <input>.pdf
```

## 自测

```bash
npm run sample     # 生成带中文水印的样例 sample.pdf
npm run test:e2e   # 端到端验证：水印被忽略、正文被保留、回写 PDF 成功
```

## 配置（config.example.json）

```jsonc
{
  "pdf2md": {
    "ignoreWatermark": true,
    "watermarkStrategies": ["rotation", "color", "repeat"], // 三类水印策略，可单独开关
    "colorThreshold": 0.85,        // 填充亮度高于此值视为浅色水印（越接近白越大）
    "rotationThresholdDeg": 5,     // 文字旋转偏离水平超过此角度视为对角水印
    "repeatMinPagesRatio": 0.8     // 文本出现在 >= 此比例页面数时视为重复水印
  },
  "md2pdf": {
    "pageSize": "A4",
    "margin": "20mm",
    "theme": "github",
    "watermark": {
      "enabled": true,
      "text": "CONFIDENTIAL",  // 可为中文，如 "机密"
      "opacity": 0.15,
      "angle": 45,
      "fontSize": 48,
      "color": "#999999",
      "density": "tile"         // "tile" 平铺 或 "single" 居中单条
    }
  }
}
```

## 原理

- **忽略水印**：基于 `pdfjs-dist`，逐页遍历 operator list 还原每个文字项的填充色/亮度，结合 `getTextContent()` 的 `transform` 矩阵算出旋转角；再叠加跨页重复文本统计，按三种可配置策略过滤水印文字。中文 PDF 已配置 `cMapUrl` / `standardFontDataUrl`。
- **添加水印**：`markdown-it` 转 HTML 后由 Puppeteer 无头 Chrome 打印为 PDF，再用 `pdf-lib` 在每页叠加半透明、旋转的文字层（CJK 自动嵌入字体）。
- **基础排版**：还原标题层级、段落、列表、代码块、引用、表格等；加粗/斜体等字符级样式简化未做细粒度还原。

## 已知边界

- 水印阈值需按文档调参；浅色但未跨页且无旋转的单页水印依赖 `color` 策略（ExtGState 透明度的解析为尽力而为）。
- 中文渲染依赖系统中文字体（Mac 的 PingFang SC）或嵌入的 Noto 字体。
- 复杂多栏 / 精确版式还原不在「基础排版」范围内。
