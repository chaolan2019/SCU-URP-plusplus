# URP++ 开发与发布指南

本文件是 URP++ 仓库的工程执行规范。适用于人工开发者与代码代理。
README 面向用户，`src/README.md` 说明源码结构，本文件负责约束开发、测试、合并和发布。

## 1. 项目边界

URP++ 是四川大学 URP 教务系统的 Tampermonkey 用户脚本项目，包含：

- `urppp.user.js`：主脚本，负责 UI 美化、清爽模式、隐私显示、课表导出与插件宿主。
- `urpppp.user.js`：可选辅助脚本，负责登录与评教自动化，具有更高的账号和误操作风险。
- `.store-prep/repo/urpppp.plugin.js`：辅助插件的「商店插件形态」，与 `urpppp.user.js` 同源，不带 UserScript 元数据块；构建产物，随仓库提交（CI 的 build:check 依赖它）。
- `src/`：唯一可编辑源码目录。
- 根目录两个 `*.user.js`：由构建生成、需要提交的安装制品。
- 商店仓库 `URP-plusplus-Repository`（独立 Git 仓库）：`catalog.json`、官方主题 CSS、辅助插件产物。主插件从这里拉取商店列表。

主脚本更新地址直接指向远端 `main/urppp.user.js`。因此：

> `main` 是生产分发源，只允许进入已经构建、测试、真实验收且版本信息完整的代码。

不要在 `main` 上试错，不要把未完成实验合并到 `main`，不要在正式版本发布后原地修改同版本制品。

## 2. 当前架构

```text
src/
├── assist/                     # 辅助脚本：配置、存储、OCR、登录、评教、会话保持
├── core/                       # 共享纯函数：转义、版本、颜色、HTTP、GM、签名归一化
├── features/                   # 功能模块，可脱离页面单测
│   ├── clean-mode/             # 清爽模式（数据、渲染、UI、控制器）
│   ├── schedule-export/        # 课表导出（原生 PDF / ICS / JSON / 图片）
│   ├── score-analysis/         # 成绩分析（图表、数据、渲染）
│   ├── plugin-manager/         # 插件宿主：注册协议 + 数据/动作 API
│   ├── interactive-calendar/   # 交互校历
│   ├── navigation/             # 顶栏、侧栏、面包屑
│   ├── settings/               # 设置面板、主题、隐私、JSON 设置
│   ├── table-beautify/         # 表格、分页、通知卡片美化
│   ├── dashboard/              # 仪表盘
│   ├── plan-enhance/           # 培养方案增强
│   ├── layer-guard/            # 浮层层级守卫
│   ├── confirm-dialog/         # 确认框
│   └── drawer-offset-sync/     # 抽屉偏移同步
├── metadata/                   # 用户脚本头部 metadata
├── styles/                     # 构建时内联的 CSS 与皮肤引擎
└── userscripts/                # 浏览器入口与页面生命周期编排
tools/
├── build.mjs                   # esbuild 构建三份产物
├── prepare-release.mjs         # 发布准备：版本同步、changelog 提升、重建、校验
├── sign-catalog.mjs            # 商店 catalog Ed25519 签名
└── verify-catalog.mjs          # 商店 catalog 签名校验（含运行时字段模拟）
.store-prep/                    # 商店发布材料（本地暂存，不入库）
tests/                          # Node 测试 + Playwright 浏览器回归
```

模块化仍在进行中。`src/userscripts/urppp.entry.js`（约 1 万行）和 `src/styles/internal.css` 体积较大；新功能应优先落在 `src/core/`、`src/features/` 或独立样式文件，避免继续扩大入口文件。

## 3. 不可破坏的工程约束

1. 只修改 `src/` 中的源码，根目录用户脚本必须通过 `npm run build` 生成。
2. 主脚本版本必须在以下位置一致：
   - `package.json`
   - `package-lock.json` 顶层及 `packages[""]`
   - `src/metadata/urppp.json`
   - `src/userscripts/urppp.entry.js` 的 `URPPP_VERSION`
   - `README.md` 首屏版本
   - `CHANGELOG.md` 最新正式版本
   - 生成脚本的 `@version`
3. 辅助脚本版本必须在 metadata、运行时常量、README_.md 和生成制品中一致。
4. `npm run build:check` 必须证明三份产物未过期：`urppp.user.js`、`urpppp.user.js`、`.store-prep/repo/urpppp.plugin.js`。
5. 生成制品保持单文件、无字符串加密、无动态 eval 加载，并小于 Greasy Fork 的 2 MiB 限制。构建使用 esbuild 压缩（移除空白、缩短标识符），不保证源码可读性；许可证与文件头 banner 保留。
6. 商店相关的签名实现只有一份：`src/core/signature.js`。主插件与 `tools/sign-catalog.mjs` 必须共用，不得各自维护归一化逻辑。
7. `.store-prep/repo/urpppp.plugin.js` 与商店仓库 `plugins/urpppp.plugin.js` 必须逐字节一致；发布辅助插件时同步更新两处。
8. 不提交账号、密码、Cookie、教务响应数据、真实学号姓名、访问令牌、签名私钥或临时调试文件。
9. 不删除或覆盖与当前任务无关的工作树改动。

## 4. 分支模型

### 4.1 分支命名

- `main`：生产与发布分支。
- `feat/<topic>`：向后兼容的新功能。
- `fix/<topic>`：缺陷修复。
- `refactor/<topic>`：不改变用户行为的结构调整。
- `chore/<topic>`：工程、依赖、CI、仓库卫生。
- `docs/<topic>`：文档补充与重排。
- `experiment/<topic>`：长期验证，不直接发布。
- `release/vX.Y.Z`：整合多个已经验证的改动。
- `hotfix/vX.Y.Z`：线上严重缺陷的最小修复。

### 4.2 开始开发

```bash
git switch main
git fetch origin
git pull --ff-only
git switch -c fix/example-topic
```

必须从最新远端 `main` 开分支。实验分支如果长期存在，应定期同步 `main`；实验结论稳定后，优先从最新 `main` 建干净分支，再迁移最终改动。

### 4.3 提交规范

使用短小、可解释的 Conventional Commit 风格：

```text
feat: add schedule export option
fix: isolate styles during native PDF export
refactor: extract schedule layout module
test: cover release metadata consistency
docs: update development workflow
chore: update build tooling
release: v1.6.0
```

一次提交只解决一个逻辑问题。不要把生成制品、临时截图、无关重构和功能修复混为一个不可审查的大提交。

## 5. 开发流程

### 5.1 先定义验收标准

开发前写清：

- 用户可见变化。
- 涉及页面、主题和设备尺寸。
- 正常路径、失败路径和恢复路径。
- 是否触及账号、隐私、自动提交或外部服务。
- 是否触及商店 catalog、签名或插件协议。
- 如何判断功能已经完成。

### 5.2 实现原则

- 优先沿用现有模块和辅助函数。
- 新增可纯函数化的逻辑时，从入口文件提取到 `src/core/` 或 `src/features/` 并编写行为测试。
- 不为一次性需求建立无收益抽象。
- 不依赖硬编码延时保证正确性；延时只能用于兼容站点异步渲染，并且必须有次数上限。
- 所有用户输入、服务器文本和远端文本在进入 `innerHTML` 前必须转义。
- 外部请求必须有超时、错误处理和明确的隐私说明。
- 改动签名、catalog 字段或插件协议时，同步检查主插件、签名工具与商店仓库三处。

### 5.3 DOM 与生命周期规则

教务系统包含 PJAX、jQuery、Bootstrap、Chosen、FullCalendar 和大量异步 DOM 写入。处理它们时：

- 事件绑定必须有单次绑定标记或可执行的解绑函数。
- `MutationObserver` 必须限定最小根节点和必要的 `attributeFilter`。
- 页面根节点可能被 PJAX 替换；观察器需要检测旧根是否仍连接，并在新根上重绑。
- `setInterval` 必须有明确停止条件；重试型 `setTimeout` 必须有次数上限。
- 高频事件使用节流、debounce 或 `requestAnimationFrame`，避免在每次鼠标移动或 DOM 变更时全页扫描。
- 修改 `history`、`window`、页面 jQuery、全局函数或原生导出函数时，必须保存原值并设计恢复路径。
- 临时隔离或导出事务必须使用单一 settle/cleanup 路径，成功、异常和超时都要恢复。
- 不用吞异常掩盖状态损坏；可预期兼容失败可以降级，同时保留带前缀的诊断日志。

### 5.4 样式规则

- 颜色、圆角和阴影优先使用主题变量。
- `!important` 只用于压过 ACE 内联样式或站点脚本回写；不要把它当默认写法。
- 修改表格的宽度、布局、边框合并、单元格 padding、行高前，必须验证原生业务表格和课表。
- 课程卡片样式不得改变课表单元格、表格几何或原生 PDF 捕获样式。
- UI 修改至少检查简约白、深邃暗，以及本次涉及的全部界面风格。
- 支持 `prefers-reduced-motion`，避免动画改变稳定布局尺寸。
- 独立主题（flat / organic / brutal / neu）的样式由商店下发，主插件只保留 `brutal` 调色板变量接口；不要把商店主题样式重新内建回 `src/styles/`。

### 5.5 浮层、动画与验签约束（P3 实践沉淀）

- **复用型浮窗（toast/confirm）的动画必须用 JS inline style 驱动**：`display/opacity/transform/transition/pointer-events` 全部写在元素上，配合 `requestAnimationFrame` 触发过渡；不要依赖 CSS class 的 transition/keyframes/WAAPI fill:forwards——复用实例时残留动画与类切换时序会互相覆盖（实测会二次不显示、被旧动画压在 opacity:0）。
- 浮窗显示时必须同步 `pointer-events:auto`，隐藏时恢复 `none`；基础样式里带 `pointer-events:none` 的话，JS 只改 opacity 不改它会出现“看得见点不了”。
- 浮窗宽度对齐设置面板：`position:fixed; left:18px; width:min(460px, calc(100vw - 36px)); right:auto`，不要 `left+right` 双约束横跨视口。
- 教务系统是 http，页面内 `crypto.subtle` 不可用；涉及加解密/验签一律用纯 JS 实现（`pure-crypto.js`），并以 RFC 向量 + 签名 catalog 做双测。
- 商店签名输入只包含条目自身字段：`signature`、`_srcPub`、`_srcUrl` 三个传输期字段必须排除（`src/core/signature.js`）。漏掉任何一个都会让官方签名永远验不过，表现为所有主题/插件下载被拦截。
- 官方 catalog 使用 Ed25519 签名，私钥存放在主仓库 `.store-prep/catalog.signing-key`（本地，不入库）；更换私钥必须重签全部条目并确认 `tools/verify-catalog.mjs` 通过。
- GM 迁移逻辑判断“是否已下载/已存在”只认**值非空**，键残留空串不算存在，避免删除后刷新复活。
- 清爽模式持久缓存带数据结构版本（`CLEAN_CACHE_SCHEMA`）。解析出的数据形状变化（新增字段、改字段含义）必须 +1，否则旧缓存会被当成有效数据继续渲染，新字段永远不出现；版本号没变时尤其隐蔽，用户会以为功能没生效。
- 清爽模式顶栏高度参与占位计算（桌面 60px / 移动端 52px）；全屏 fixed 弹窗 top 必须从顶栏下方开始，层级调高不代表可以忽略占位。

## 6. 测试与验收

### 6.1 本地自动检查

安装依赖：

```bash
npm ci
```

开发中执行针对性测试；交付前必须执行：

```bash
npm run build
npm run check
npm run test:browser
git diff --check
git status --short
```

`npm run check` 当前等价于：

- `npm test`：Node 单元与契约测试（约 200 项，覆盖各 feature 模块、metadata 一致性、workflow 安全、签名归一化）。
- `npm run build:check`：重新构建并逐字节核对三份产物是否最新。
- `node --check urppp.user.js` 与 `node --check urpppp.user.js`：产物语法检查。

`npm run test:browser` 使用 Playwright 和脱敏 fixture 验证 DOM、PJAX/观察器生命周期、PDF 隔离恢复、清爽模式、成绩分析与移动端布局。`npm run test:visual` 覆盖六套课表皮肤、暗色桌面和移动端代表状态；快照必须人工审查。视觉快照具有操作系统和字体依赖，未生成并复跑固定 Ubuntu 基线前，不得把视觉任务作为 CI 像素门禁。详细 fixture 规则和 Linux 基线命令见 `tests/browser/README.md`。

字符串契约测试只能防止结构被意外删除，不能替代真实 DOM 行为测试。新模块应优先测试输入输出、异常和边界条件。

商店签名相关改动额外执行：

```bash
node tools/verify-catalog.mjs
```

### 6.2 真实教务环境验收

涉及 UI、路由、导出或自动化的变更必须在登录后的真实网站验证。

基础检查：

- 正常刷新与硬刷新。
- 从首页进入目标页，以及目标页直接刷新。
- 连续执行两次，确认没有重复绑定和残留状态。
- 设置窗口打开、关闭和导出期间的行为。
- 控制台没有新增异常。
- 操作完成后页面布局、主题和滚动位置可恢复。

PDF 专项检查：

- 与未安装插件时的原生 PDF 对照。
- 无主题背景、圆角、阴影和表格排版残留。
- 未安排课程、实验课等附加表格完整。
- 成功、失败、取消、超时后均恢复页面。
- 连续导出结果一致。

商店专项检查：

- 主题商店能拉到官方 catalog，卡片样式完整。
- 已下载主题能正常切换、检查更新、卸载。
- 官方主题下载不被签名校验拦截（`tools/verify-catalog.mjs` 通过是必要条件，不是充分条件）。
- 自建源条目签名失败时被拦截，未签名源提示自担风险。

辅助脚本专项检查：

- 默认不向未配置的 OCR 服务发送请求。
- OCR 请求只包含验证码图片，不包含账号密码。
- 自动登录达到失败上限后停止自动提交。
- 自动评教保存属于不可逆操作，必须保留明显开关、等待时间和停止入口。

## 7. Changelog 与版本策略

`CHANGELOG.md` 只写用户可感知变化，不复制 Git 提交记录。开发期间写入 `[Unreleased]`，发布时转为正式版本段落。

判定标准：用户打开脚本、浏览页面、使用设置或商店时能看到或遇到的变化，才写。

必须写：

- 新增功能、入口、按钮、选项。
- 行为、交互、布局、配色、文案变化。
- 缺陷修复（包括用户看到的报错、卡顿、错位、加载异常）。
- 兼容性变化、风险提示、默认值调整。

不要写：

- 依赖升级、CI/workflow、构建工具、测试、脚本文件。
- 内部重构、模块拆分、函数改名、代码整理。
- 开发流程、仓库卫生、文档格式。
- 用户感知不到的性能微调（除非有可观察的差异）。

拿不准时问一句：用户会在界面上看到这条吗？看不到就不写。

版本遵循 SemVer：

- `PATCH`：向后兼容的缺陷修复、视觉修正和性能修正。
- `MINOR`：向后兼容的新功能或明显能力扩展。
- `MAJOR`：破坏配置、数据格式或用户工作流兼容性的变化。

同一版本发布后内容不可原地重写。线上问题使用新的 PATCH 版本解决。

## 8. 发布流程

发布分支必须包含源码、测试、生成制品、版本信息和 changelog。

### 8.1 发布前同步点

1. 确定 `X.Y.Z`，并确认 `CHANGELOG.md` 的 `[Unreleased]` 已包含本次用户可感知变化。
2. 执行发布准备工具：

```bash
npm run release:prepare -- X.Y.Z
```

如果本次包含辅助插件的用户可见改动，同时指定其独立版本：

```bash
npm run release:prepare -- X.Y.Z --assist A.B.C
```

该工具会校验版本递增、把 `[Unreleased]` 提升为带日期的正式版本、同步 package/lockfile/metadata/运行时常量/README、重新构建三份产物并执行 `npm run check`。传入 `--assist` 时同步辅助插件版本。任一步失败时会恢复全部被修改文件。

3. 再执行：

```bash
git diff --check
git status --short
```

4. 检查 diff 中没有旧版本残留和无关文件。
5. 在真实教务环境完成最终验收。
6. 提交：

```bash
git commit -m "release: vX.Y.Z"
```

### 8.2 合并与自动发布

- 通过 PR 合并到 `main`。
- PR 必须通过 `.github/workflows/validate.yml`。
- 不要在合并前手动创建正式 tag。
- 推送到 `main` 后，`.github/workflows/release.yml` 会读取主脚本 `@version`、运行检查、创建 `vX.Y.Z` tag 和 GitHub Release，并上传两个用户脚本。
- 若同名 tag 已存在，自动流程默认跳过，防止覆盖不可变版本。

### 8.3 商店与签名发布顺序

商店仓库的 catalog 签名与主插件的验签逻辑存在版本耦合：

- 修改验签归一化（`src/core/signature.js`）属于主插件行为变化，必须先发布主插件，再让商店 catalog 依赖新逻辑。
- 给官方 catalog 首次签名或更换私钥后，旧版本主插件可能因归一化差异拒绝安装；发布前确认当前线上主插件版本能通过 `tools/verify-catalog.mjs` 的等价逻辑。
- 商店仓库的改动独立提交、独立推送，不与主仓库发版混在同一个 PR。

### 8.4 发布后确认

按顺序核对：

1. 远端 `main` SHA 与本地一致。
2. GitHub Actions 的 validate/release 成功。
3. `raw.githubusercontent.com/.../urppp.user.js` 的 `@version` 正确。
4. README、CHANGELOG、metadata、package 和 lockfile 版本一致。
5. `vX.Y.Z` tag 指向发布提交。
6. GitHub Release 正文和附件正确。
7. Tampermonkey 更新检测能识别新版本。
8. 商店仓库 `catalog.json` 签名有效，主插件商店能正常拉取与安装。

完成后删除已合并开发分支。不要删除未合并实验分支或他人的工作。

## 9. Hotfix 流程

1. 从最新 `main` 创建 `hotfix/vX.Y.Z`。
2. 只做最小修复，不夹带重构。
3. 增加能覆盖事故原因的测试。
4. 完成真实页面回归。
5. 提升 PATCH 版本并更新 changelog。
6. 走正常 PR、CI 和自动 Release。

禁止强推覆盖已有 tag，禁止修改已经发布的同版本脚本。

## 10. 安全与隐私

- 主脚本和辅助脚本的权限分开维护，新增 `@grant`、`@connect` 或匹配域名必须解释原因。
- 账号密码只允许保存在脚本管理器存储中，不写日志、不进入 DOM 属性、不发送到 OCR 服务。
- 自定义 OCR 服务属于用户主动配置的外部服务，必须明确发送内容、超时和失败行为。
- 任何自动提交功能都要假设操作不可撤销，默认值必须保守。
- 更新检查只信任仓库配置的 HTTPS 地址，并对远端文本做解析和转义。
- 商店 catalog 签名私钥（`.store-prep/catalog.signing-key`）只保存在本地，不提交、不写入脚本、不通过聊天传输。
- 不引入来源不明的构建依赖；升级依赖后执行 `npm audit` 和完整构建检查。

## 11. 仓库卫生

- `node_modules/`、临时文件、个人分析文档和未采用设计稿不得提交。
- 用户截图若包含姓名、学号、课程或 Cookie，提交前必须脱敏。
- 生成制品必须提交；构建缓存和中间文件不得提交。
- `.store-prep/` 是商店发布材料暂存区：`repo/urpppp.plugin.js` 作为构建产物入库；签名私钥（`catalog.signing-key`）与临时脚本不入库。
- `scripts/` 下是历史一次性迁移脚本（部分仍带 Windows 路径），保留作参考，不作为常规构建入口。
- `AGENTS.md`、工作流、测试和发布工具属于工程基础设施，应随规则变化同步维护。
- 对未跟踪文件先确认归属，禁止因为“清理工作树”而直接删除。

## 12. Definition of Done

一个任务只有同时满足以下条件才算完成：

- 需求和验收标准已满足。
- 正常、异常和恢复路径均处理。
- 新逻辑有与风险匹配的测试。
- `npm run check` 通过。
- 生成用户脚本与源码一致（三份产物）。
- 涉及商店的改动：`node tools/verify-catalog.mjs` 通过，catalog 签名与主插件归一化一致。
- 真实教务环境完成必要回归。
- 没有新增敏感信息、无限观察器或永久全局污染。
- changelog 已记录用户可感知变化。
- diff 中没有无关文件。
- 需要发布时，版本同步、PR、CI、tag、Release 和线上更新验证已闭环。

## 13. 两仓协作与任务节奏

### 13.1 工作区

- 主仓库固定使用 `URP++/`，商店仓库固定使用 `URP-plusplus-Repository/`（同目录下的独立 Git 仓库）。
- 默认单工作区，一个任务一个分支，完成后切回 `main`。不使用 `git worktree`；确实需要并行两个未完成实验时，在 `../URP++-wt-<topic>/` 建临时 worktree，用完删除。
- 工作目录里的 `URP++-plugin/`（URPPP-Agent）是另一个项目，不在这两个仓库的改动范围内。
- 商店仓库只保留一份工作副本；`URP-plusplus-Repository-github/` 视为重复 clone，不在这里提交。

### 13.2 任务与分支

- 主插件新功能：`feat/<topic>`，涉及 UI 的必须真机验收。
- 主插件缺陷：`fix/<topic>`，先写复现路径，能加测试就加。
- 主插件文案/样式微调：`fix/<topic>` 或 `chore/<topic>`，不改变行为的不升版本。
- 文档与仓库卫生：`docs/<topic>` 或 `chore/<topic>`。
- 商店主题新增/更新：`themes/<id>.css` + `catalog.json` 条目，直接提交商店仓库 `main`。
- 商店插件新增/更新：`plugins/<id>.js` + catalog 条目；若产物来自辅助插件源码，先从主仓库构建并同步 `.store-prep/repo/` 与商店仓库两处。
- catalog 或签名变更：改完立即 `node tools/sign-catalog.mjs` 重签、`node tools/verify-catalog.mjs` 校验，再提交。

### 13.3 节奏

- 每个任务独立分支、独立提交，改动 `src/` 的走 PR，验证通过后合并 `main`，不积压多个未合并分支。
- 主插件行为变化才升版本：PATCH 修缺陷，MINOR 加功能，MAJOR 破坏兼容。版本只通过 `npm run release:prepare -- X.Y.Z` 修改。
- 只改文档、注释、测试、CI、依赖且不影响脚本产物的改动，不升版本、不发版。
- 商店仓库内容变化独立提交、独立推送，不等主插件发版；但涉及验签、插件协议时，先发主插件，再更新商店。
- 发布后核对：CI 绿、tag 指向发布提交、raw 版本正确、商店 catalog 签名有效。

### 13.4 PR 流程（仅主仓库）

`main` 已开启分支保护：必需检查为 `validate`，禁止强推与删除分支，`enforce_admins` 关闭（仓库管理员可绕过）。

- 走 PR 的改动：`feat/`、`fix/`、`refactor/`，以及任何触碰 `src/` 或产物的提交。
- 直推 `main` 的改动：只动文档、注释、CI、依赖的 `chore/` `docs/`，以及发布提交。
- 发布提交（`release: vX.Y.Z`）不经过 PR：版本号与产物必须原子提交，绕开 CI 才不会出现「版本已 bump、CI 才发现产物过期」的卡死状态。
- 标准步骤：`git push -u origin <branch>` → `gh pr create --fill` → 等 `validate` 变绿 → 合并方式选 **Create a merge commit**（与现有历史一致）→ 删除远端分支 → 本地切回 `main` 并 `git pull --ff-only`。
- PR 标题用 Conventional Commit 风格；描述写清用户可见变化、验证方式、风险与回滚点。
- 产物文件（`urppp.user.js` / `urpppp.user.js` / `.store-prep/repo/urpppp.plugin.js`）在 PR 里是压缩后的整块 diff，审阅只看 `Files changed` 中的 `src/`、`tests/`、`tools/`。
- PR 只用于主仓库。商店仓库没有 CI，直接提交 `main`。
