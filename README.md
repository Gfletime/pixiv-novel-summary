<div align="center">
  <img src="docs/assets/icon.png" width="76" height="76" alt="页笺图标">
  <h1>页笺 · Pixiv 小说梗概</h1>
  <p>在 Pixiv 阅读时，看这一页发生了什么，也能一键回顾整篇故事。</p>
  <p><b>360 极速浏览器</b> · Windows · Manifest V3 · 默认本机摘读 · 可选中文 AI 梗概</p>
  <p>
    <a href="https://github.com/Gfletime/pixiv-novel-summary/releases/download/v1.0.2/Pixiv-Summary-360-v1.0.2.zip"><strong>下载 v1.0.2 安装包</strong></a>　·　
    <a href="https://gfletime.github.io/pixiv-novel-summary/">试试翻页</a>　·　
    <a href="INSTALL.md">详细指南</a>　·　
    <a href="https://github.com/Gfletime/pixiv-novel-summary/issues/new/choose">反馈问题</a>
  </p>
</div>

![页笺在样例《海岸来信》旁显示当前页的原文关键句](docs/assets/reader.png)

> **开箱即用的是原文摘读**，不需要密钥，也不会自动翻译。想把日文等原文概括成简体中文，请在设置中选择本机 AI 或自选接口。上图为自编样例，不含真实用户作品。

## 三步安装

1. 下载上方 ZIP，解压到一个以后不会移动的文件夹。也可以从 [Releases](https://github.com/Gfletime/pixiv-novel-summary/releases/latest) 下载 `Pixiv-Summary-360-v1.0.2.zip`。
2. 在 360 极速浏览器地址栏打开 `chrome://extensions/`，开启右上角的**开发者模式**，选择**加载已解压的扩展程序**。
3. 选中 **`pixiv-summary`** 文件夹（第一层就有 `manifest.json`）。用极速模式打开或刷新一篇 Pixiv 小说，在右侧找到「页笺」。

更新时请用新版文件替换原目录内容，在扩展管理页重新加载，再刷新小说页。卸载时在扩展管理页点「移除」。

## 两种阅读范围

| 需要什么 | 如何使用 |
| --- | --- |
| 回想刚刚读到哪儿 | 选「本页梗概」。随 Pixiv 的原生分页更新，不是每滚动一屏就刷新。识别不准时可以手选页码。 |
| 看整篇故事的来龙去脉 | 选「整篇总结」。覆盖当前作品 ID 下的全部分页，不会抓取同系列的其他作品。可能包含结局。 |

单页小说共用一次结果。AI 模式默认同时总结整篇；若只想读当前页，请**在保存前取消「打开小说时，同时自动总结整篇」**，需要时再点「整篇总结」。

## 选一种概括方式

| 模式 | 输出 | 需要准备什么 |
| --- | --- | --- |
| 原文摘读（默认） | 按情节顺序摘取原句，保留原语言 | 无 |
| 本机 AI | 简体中文剧情梗概 | 运行 [Ollama](https://ollama.com/download/windows) 并下载本地对话模型，如 `ollama pull qwen2.5:3b` |
| 自选 AI 接口 | 简体中文剧情梗概 | 兼容 Chat Completions 的地址、模型 ID 和可选密钥，服务商可能收费 |

点浮窗齿轮，选择一种 AI 模式，点击「测试总结」并确认授权域名。扩展会用一段自编故事生成示例梗概，不会拿你正在读的小说测试。确认结果后点「保存设置」。AI 可能误读细节，请以原文为准。

**输出被截断？** 在「输出上限（tokens）」中分别填写首次和重试上限，或留空采用模型默认值。`gemini-4-hydrogen` 默认首次 8192、重试 16384。长文会分段概括后合并，每段分别计量；想减少重复调用，可关闭「允许自动重试一次」。[查看上限范围和示例](INSTALL.md)

<details>
<summary>查看 AI 输出上限设置截图</summary>

![自选 AI 接口设置，包括首次和重试输出上限、自动重试开关及测试总结按钮](docs/assets/settings.png)

</details>

## 隐私和权限

- 扩展在 `www.pixiv.net` 上检测站内跳转，仅在小说作品页显示；只读取你可以正常访问的作品。默认不向 AI 发送小说，没有统计或广告脚本。
- 启用 AI 后，所选服务会收到待概括的正文或分段摘要。自选接口只在配置时申请对应站点的访问权限。请确认你有权发送相关内容，并了解服务商的数据处理方式。
- 密钥保存在浏览器扩展的本机存储中，**未经加密**。收起浮窗不会停止 AI；切回「原文摘读」并保存可清除配置及密钥。梗概只在当前页面内存中复用。
- 这是独立制作的非官方扩展，与 Pixiv、360 无隶属关系。请勿在公开 Issue 中上传密钥或小说全文。

## 测试与开发

扩展目录 [pixiv-summary/](pixiv-summary/) 可直接加载，无需编译。已在 Windows 的 360 极速浏览器 23.0.1137.0（Chromium 132）上验证公开双页作品的取文和翻页。AI 路径使用本机模拟接口测试，未对具体付费模型作兼容性承诺。

```powershell
# Node.js 22：分页、标记清理、关键句、长文本与接口处理
node --test tests/novel.test.cjs tests/ai.test.cjs

# 可选：360 浏览器集成测试，使用临时配置和虚构小说
npm install --no-save --package-lock=false playwright-core@1.59.1
node tests/browser.cjs

# Python 3.10+：构建并校验发行包
python tools/package.py
```

360 装在非默认路径时，先将 `BROWSER_PATH` 设置为浏览器可执行文件的完整路径。集成测试只在临时副本中预授权本机模拟接口，不涉及日常浏览器配置。项目网站由 [docs/](docs/) 下的静态文件组成。

**English** · Yejian is a Pixiv novel reading extension tested in 360 Extreme Browser for Windows. Load the unpacked `pixiv-summary` folder. Local excerpts preserve the original language. Optional Ollama or Chat Completions support produces Simplified Chinese summaries for the current page or the entire work, not the whole series.
