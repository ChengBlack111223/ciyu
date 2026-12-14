<p align="center">
  <img src="src/logo.svg" width="64" height="64" alt="">
</p>

<h1 align="center">词屿 · Ciyu</h1>

<p align="center">从一篇英文短文里摘下生词，带着原句复习，再听原声开口读。</p>

<p align="center">
  <a href="https://github.com/ChengBlack111223/ciyu/releases/download/v2.0.0/Ciyu-2.0.0-Windows-x64.zip"><strong>下载 Windows 版</strong></a>
  &nbsp; · &nbsp;
  <a href="https://github.com/ChengBlack111223/ciyu/releases/download/v2.0.0/Ciyu-2.0.0-Web.zip"><strong>下载网页版</strong></a>
  &nbsp; · &nbsp;
  <a href="https://github.com/ChengBlack111223/ciyu/releases/latest">全部版本文件</a>
  &nbsp; · &nbsp;
  <a href="src/README.md">使用手册</a>
</p>

![词屿今日学习首页，包含词书进度、每日文章、练习室和学习日历](docs/home.png)

## 快速开始

| 版本 | 打开方式 |
| --- | --- |
| [Windows x64 · 约 159 MB](https://github.com/ChengBlack111223/ciyu/releases/download/v2.0.0/Ciyu-2.0.0-Windows-x64.zip) | 解压后双击 **词屿.exe**。包含四种英美合成声线，需要 .NET Framework 4.8 和 Edge WebView2。 |
| [网页版 · 约 86 MB](https://github.com/ChengBlack111223/ciyu/releases/download/v2.0.0/Ciyu-2.0.0-Web.zip) | 解压后用新版 Chrome 或 Edge 打开 **词屿网页版.html**。无需服务器。 |

压缩包内有 **词屿上手指南.html**。打开后可以试听四种声线，做一轮 `record` 和 `lives` 的真人听辨题。Windows 程序免安装，当前版本未签名。可用 [SHA-256 清单](https://github.com/ChengBlack111223/ciyu/releases/download/v2.0.0/SHA256SUMS.txt) 核对下载文件。

从旧版升级时，建议先在「设置」导出 JSON 备份并退出旧版。Windows 版沿用当前用户的学习记录，旧版的「很熟」仍保留原定复习日期。

## 从阅读到复习

1. **选一本词书。** 内置 12 本，覆盖中高考、大学英语、考研、留学考试和日常主题。也可以导入自己的词表。
2. **读一篇感兴趣的文章。** 首页按词书每天推荐 1–3 篇。默认包含两篇联网更新的英语百科节选和一段 VOA Learning English 往期节目，也能按关键词联网找文。
3. **点词，加到今天。** 点 `computers` 可以查到 `computer`，也能连选短语。阅读加学保留原句，额外加入当天的队列。
4. **先回忆，再翻卡。** 按空格查看释义、拆词提示和例句。内置词书去重后共 14,957 词，每词至少三条例句，至少一条附中文。
5. **听示范，跟着读。** 支持逐句循环、听写、单词与整句跟读、录音对比和本机英文转写。转写可帮助发现漏读和错词，重音与节奏需要听回放自评。

| 阅读摘词 | 原声精听 |
| --- | --- |
| ![阅读文章时点击单词查看释义](src/preview/read.webp) | ![VOA 原声双语字幕与逐词高亮](src/preview/radio.webp) |

## 复习规则

| 快捷键 | 选择 | 后续安排 |
| --- | --- | --- |
| `1` | 遗忘 | 当天穿插重现，记入错词本 |
| `2` | 模糊 | 当天穿插重现 |
| `3` | 认识 | 普通词进入间隔复习，重学词需连续两次认识 |
| `4` | 熟悉 | 跨词书永久免学，停止自动出题 |

对同一个词再次选「遗忘」或「模糊」会重新计数。退出或跨天仍保留重学进度。误按时可按 `Z` 撤销，也能从「单词本 → 熟悉免学」恢复。复习间隔按答题、逾期情况与目标保持率调整，属于学习策略估算。

## 数据和隐私

- 无需注册。Windows 学习记录保存在 `%LOCALAPPDATA%\Ciyu\progress.json`。网页版使用当前浏览器存储。两个版本可通过 JSON 备份迁移，进度不会自动云同步。
- 主动录音时才请求麦克风。录音只用于本机回放与识别，离开本题后清除。
- 在线查词、发音、阅读、例句和翻译会把相关查询发送给第三方服务。词典可能缺音或暂时不可用，请以播放时显示的来源为准。设置中可独立调整发音来源和阅读更新。

## 从源码构建

直接使用 [完整源码包 · 约 188 MB](https://github.com/ChengBlack111223/ciyu/releases/download/v2.0.0/Ciyu-2.0.0-Source.zip) 时，解压后在 `Ciyu` 目录运行下面的 npm 和 Node.js 命令即可。使用 Git 克隆或 GitHub 自动生成的源码压缩包时，先在仓库根目录恢复模型、媒体与词库。

```sh
python tools/restore.py
cd src
npm ci
node build.cjs
node guide.cjs
node desktop.cjs
```

最后一条用于 Windows x64 桌面版。网页构建输出 `index.html`，指南为 `guide.html`，桌面程序为 `Ciyu.exe`。发布环境使用 Node.js 26，资源恢复脚本需要 Python 3.10 或更新版本。

[构建、校验和打包](docs/DEVELOPMENT.md) · [版本验收记录](src/verification.txt) · [学习计划算法](src/engine.js)

## 来源与使用范围

词屿面向个人、非商业英语学习。部分构词数据采用 CC BY-NC-SA 4.0，文字、录音、字体、模型与组件保留各自的授权条件。词典和媒体机构未为本项目背书。

详见 [数据与声音来源](src/credits.txt)、[完整署名与许可](src/Notices.txt) 和 [许可说明](docs/RIGHTS.md)。
