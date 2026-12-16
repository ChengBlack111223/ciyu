# 构建、校验和打包

[项目首页](../README.md) · [目录和测试说明](../src/README.md#从源码构建) · [发布检查记录](../src/verification.txt)

## 取得源码

| 来源 | 进入应用源码目录前的准备 |
| --- | --- |
| [Ciyu-2.4.0-Source.zip](https://github.com/ChengBlack111223/ciyu/releases/download/v2.4.0/Ciyu-2.4.0-Source.zip) | 解压，进入 `Ciyu`。完整快照已包含语料、声音、模型和运行库。 |
| Git 克隆或 GitHub 自动生成的 Source code | 在仓库根目录执行 `python tools/restore.py`，然后进入 `src`。 |

要复现 2.4.0，请使用 [v2.4.0 标签](https://github.com/ChengBlack111223/ciyu/tree/v2.4.0) 对应的仓库内容，或直接解压上表中的完整源码包。

资源恢复脚本使用 Python 3.10+ 标准库。它根据 [resources.json](../tools/resources.json) 下载固定版本的完整源码包，校验整个包和各文件的 SHA-256，只写入缺失的资源。已有文件若内容不同，脚本会停下并列出文件名。可以先把自己的版本移到其他位置，再按需恢复。已经有源码包时可离线执行以下两条命令。

```sh
python tools/restore.py --archive Ciyu-2.4.0-Source.zip
python tools/restore.py --check
```

`--check` 仅核验受管理的资源，不修改文件。源码和资源快照共同组成 `src/srcfiles.json` 列出的构建输入。实际用户的学习档案不在清单里。`migration-v1.json` 使用刻意构造的示例数据测试旧版本兼容性。

## 生成应用

以下命令在 `src` 或完整快照的 `Ciyu` 目录运行。发布构建使用 Windows x64、Node.js 26 和 npm 11。安装依赖时需要访问 npm 软件源。

```sh
npm ci
node build.cjs
node guide.cjs
node desktop.cjs
```

- `build.cjs` 生成 `index.html` 和桌面内嵌页、识别工作线程、语音词典及许可汇编。单文件网页可直接用 Chrome 或 Edge 打开。
- `guide.cjs` 根据使用说明、截图与录音生成 `guide.html`。更换 Windows 声线模型时可以先运行 `node guide-voices.cjs` 重新生成示范音频。
- `desktop.cjs` 调用 Windows 自带的 .NET Framework 64 位 C# 编译器，生成 `Ciyu.exe`。此步仅适用于 Windows。运行程序需要 .NET Framework 4.8 及 Edge WebView2。

常规构建直接使用已经整理好的数据。`broadcast-lab` 和词库预处理脚本仅供维护参考，重新生成上游语料还需要额外数据源和工具。

## 测试

```sh
node qa.cjs
node guide.test.cjs
```

完整测试需要 Windows、Chrome 或 Edge、.NET Framework 及系统英文语音。测试浏览器使用独立环境和模拟音源。`node desktop.cjs --test` 可生成 `CiyuCheck.exe` 以单独验证桌面功能，详见[运行说明](../src/README.md#验收与打包)。

在应用目录运行 `node courses.test.cjs` 可以单独检查词书。测试从生成的 HTML 读取词库，核对原 12 本书的顺序和新增 16 本的词量，随后用隔离浏览器检查书架、跨书收藏、专业含义、文章摘词和两种批改的模拟请求。应用新增词库来自 `course-data.json`，独立于原始 `lexicon.json`。运行时无需下载词表或语言模型。

## 生成发行包

在 Git 仓库中完成构建后，在仓库根目录创建空的 `dist` 目录，再从仓库根目录运行下面的命令。脚本不会替换同名包。

```sh
python src/packaging.py dist/Ciyu-2.4.0-Source.zip
python tools/bundle.py
```

也可直接执行 `python tools/bundle.py` 单独生成两个用户包和校验文件。Windows 包的指南会把网页版入口指向 GitHub 发行附件。网页包的指南直接打开同目录的单文件网页。

完整源码包按 `srcfiles.json` 明确选取文件。归档时间、编译时间和 .NET 模块标识可能使本地重建的 ZIP 或 EXE 与发布件哈希不同。核验发布的 2.4.0 文件时，请用[对应的发布清单](https://github.com/ChengBlack111223/ciyu/releases/download/v2.4.0/SHA256SUMS.txt)校验实际下载的压缩包。

在 Windows PowerShell 中，可在下载目录运行以下命令查看文件摘要。

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\Ciyu-2.4.0-Windows-x64.zip
```
