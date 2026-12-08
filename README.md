# Git 命令图鉴

**在线浏览：`https://zest-h.github.io/Gitcmd-Study/`** 

**使用：** 直接下载`git-cmd.html`就好啦，手机电脑都支持。

**打开方式：** 在桌面浏览器中直接打开 [git-cmd.html](./git-cmd.html)。这个 HTML 文件自带样式、脚本和目录数据，可以单独复制给别人，也可以放到静态网站空间。不用安装依赖、启动服务或连接账号。站内搜索不使用网络；只有点击在线官方手册链接才会离开本页。页面不会读取你的仓库或运行任何示例命令。发布到 GitHub Pages 等静态托管时，仓库根目录的 `index.html` 会自动跳到 `git-cmd.html`（这个入口页由 `scripts/build.py` 一并生成）。

## 找到并使用命令

- **按顺序学**：开始使用 → 查看状态和差异 → 暂存与提交 → 分支与合并 → 远端协作 → 撤销与恢复 → 历史整理与排错 → 多工作区与交付。各章内按编辑设定的常用程度排列。「误操作？撤销与恢复」是独立的快捷入口。
- **按意图找**：可以输入命令名、命令前缀、参数、卡片中的中文说明或常用别名。试试 `取消 git add`、`撤销提交`、`改上一次提交说明`、`git diff --staged`。精确匹配优先；有歧义的操作分别标识适用条件，不自动替你执行。这里是短语检索，不是对任意自然语言的 AI 推理。
- **键盘**：`/` 聚焦搜索；`↑` / `↓` 选择建议；`Tab` 补全为建议命令；选择建议后按 `Enter` 打开对应卡片；不选择时按 `Enter` 看全部结果；`Esc` 收起建议。命令卡、章节、搜索结果及索引条目都可通过页内 URL 保存位置，支持浏览器后退。
- **复制前先看示例**：按钮仅复制示例本身，没有提示符、标题或解说。先把文件名、分支、标签、提交引用或远端名换成你仓库里的值。可能丢失未提交修改、改写共享历史或发布隐私的用法，在代码框旁附具体提醒。浏览器不允许自动写剪贴板时，会尝试兼容方式；仍失败则选中命令供手动复制。

## 「完全版」的覆盖范围

基准是 **Git 2.56.1.windows.2**。155 个索引条目逐项对应这条命令输出的前八个命令分组：

```sh
git help --all --no-external-commands --no-aliases
```

学习卡片按独立用法拆分，所以用法数与命令数不同。完整索引包含常用、进阶、底层命令及官方列出的界面/辅助程序，不把外部扩展（如 Git LFS）、个人别名、文件格式、协议说明算作子命令。`gitk`、`scalar` 等保留其独立程序名。被列入官方索引不代表所有发行版都安装了所需组件。

每个索引条目有中文用途和 `git-scm.com/docs` 官方手册入口。可搜索选项主要来自基准安装包 **147 份对应的本地 HTML 手册**的参数标题和用法摘要；另外 8 个条目未随该安装包提供 HTML，仍可按名称和中文用途查找。不是每一种参数组合都有教程卡。在线手册随 Git 官方更新，查看细节时可对照自己安装的版本。

## 修改和重新生成

运行网站本身只需要浏览器。以下工具仅供维护者使用：Python 3.9+、Node.js 22+、Git；浏览器集成测试使用已经安装的 Chrome、Edge 或 Chromium。不需要第三方包。

- `data/categories.json`：学习顺序、章节说明和提示。
- `data/core.json`、`data/advanced.json`：命令标题、完整示例、用途、别名、常用度和警示。`rank` 越小，在本章内越靠前；它是编辑优先级，不是伪造的使用量统计。
- `data/summaries.json`：官方索引的中文释义；`data/official.json`：从安装版 Git 与随附手册生成的版本快照。
- `src/page.html`、`src/style.css`、`src/search.js`、`src/app.js`：页面结构、样式、索引算法和界面交互。只改源文件，不直接编辑生成的 `git-cmd.html`。

在本项目目录执行：

```sh
python -B scripts/build.py
python -B scripts/build.py --check
node --test tests/search.cjs
python -B tests/git_examples.py
node tests/browser.cjs
```

切换索引基准版本时，再运行 `python -B scripts/sync_index.py`，根据提示补齐新命令中文释义，再重新构建；`python -B scripts/sync_index.py --check` 会与**当前安装**的 Git 清单和手册对比。日常重建使用随项目提供的快照，不依赖恰好安装指定 Git 版本。

Git 行为测试只在项目内生成的临时仓库中执行选定示例；不改工作仓库、全局 Git 配置或远端。浏览器测试使用独立临时配置文件，通过 `file://` 检查页面，不启用网站服务器，不写入用户的系统剪贴板。如果找不到已安装浏览器，可用 `CHROMIUM` 环境变量指定其可执行文件位置。测试会在项目根下创建 `.atlas-browser-*`、`.atlas-fixture-*` 临时目录，正常结束即删除，异常中断可能残留；已由 `.gitignore` 排除。

## 数据来源与许可

- `data/official.json` 是基准版本 **Git 2.56.1.windows.2** 的命令清单快照：命令名、分组和英文一行描述取自该版本 `git help --all --no-external-commands --no-aliases` 的输出，参数标题与用法摘要取自已安装的随包 HTML 手册；由 `scripts/sync_index.py` 离线生成，不访问网络。命令名、英文描述与参数说明的版权归 Git 项目所有，Git 及其文档以 **GPL-2.0** 发布。
- 页面结构、样式、检索算法，以及全部中文释义和示例命令（`data/summaries.json`、`data/core.json`、`data/advanced.json`、`src/`、`scripts/`）为本项目原创内容。
- 卡片里的「官方文档」链接指向 `git-scm.com`，点击后离开本站，内容与可用性由 Git 官方维护；本站只做链接，不镜像官方手册正文。
- 再分发本仓库或其构建产物（`git-cmd.html`）时，请保留以上来源说明，并遵守 Git 官方文档的许可。
- 本仓库的原创内容（`src/`、`scripts/`、`data/categories.json`、`data/core.json`、`data/advanced.json`、`data/summaries.json`）以 **PolyForm Noncommercial License 1.0.0** 授权，版权人 zest，全文见 [`LICENSE`](./LICENSE)：允许非商业用途的使用、修改和再分发，必须随附许可条款；**不得用于商业目的**。这不是 OSI 定义的开源许可，GitHub 会把它归为自定义许可。
- `data/official.json` 中来自 Git 官方文档的命令名与英文描述按上游 **GPL-2.0** 保留，本项目无权重新授权；分发这些内容时请遵守 GPL-2.0。
