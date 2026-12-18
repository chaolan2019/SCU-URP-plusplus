<div align="center">
  <img src="./docs/scu-urppp-logo.png" alt="SCU URP++" width="780" height="60">

  <p><strong>四川大学 URP 教务系统油猴脚本</strong></p>
  <p>全站 UI 美化 · 清爽工作台 · 成绩与培养方案 · 选课与考表 · 主题商店</p>

  <p>
    <a href="https://github.com/chaolan2019/SCU-URP-plusplus/stargazers"><img src="https://img.shields.io/github/stars/chaolan2019/SCU-URP-plusplus?style=flat-square&amp;logo=github&amp;label=Stars" alt="GitHub Stars"></a>
    <a href="https://github.com/chaolan2019/SCU-URP-plusplus/releases/latest"><img src="https://img.shields.io/github/v/release/chaolan2019/SCU-URP-plusplus?style=flat-square&amp;logo=github&amp;label=Release" alt="Latest Release"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/github/license/chaolan2019/SCU-URP-plusplus?style=flat-square&amp;label=License&amp;cacheSeconds=300" alt="License"></a>
    <a href="https://github.com/chaolan2019/SCU-URP-plusplus/commits/main"><img src="https://img.shields.io/github/last-commit/chaolan2019/SCU-URP-plusplus?style=flat-square&amp;logo=github&amp;label=Last%20commit" alt="Last Commit"></a>
  </p>

  <p><strong>主脚本 v2.4.1</strong> · 辅助插件 v1.5.4 · 作者：<code>Chao_Lan, Hanako</code></p>

  <p>
    <a href="#功能">功能</a> ·
    <a href="#安装">安装</a> ·
    <a href="#使用速览">使用速览</a> ·
    <a href="#主题商店与投稿">主题商店与投稿</a> ·
    <a href="#开发">开发</a> ·
    <a href="#注意">注意</a> ·
    <a href="#许可">许可</a>
  </p>

  <p><sub>可选辅助插件提供登录与评教功能，详情与风险说明见 <a href="./README_.md">README_.md</a>。</sub></p>
</div>

---

## 效果展示

![主站美化 · 桌面端](./docs/Main-Page.jpg)

![清爽模式 · 液态玻璃](./docs/Clean-Mode-Liquid-Glass.jpg)

![清爽模式 · 移动端](./docs/Clean-Mode-Mobile.jpg)

更多截图见 [效果展示全集](./docs/SCREENSHOTS.md)。

---

## 功能

### 主题与界面

- **多种界面风格**：类Apple、编辑杂志、极简扁平、自然有机、新野兽派、新拟物、液态玻璃，以及主题商店中的第三方主题。
- **液态玻璃**：透明玻璃卡片、晶透强折射与边缘色散、配套光学引擎插件，支持亮暗模式与预设动态壁纸。
- **主题商店**：`设置 → 主题选择 → 主题商店`，支持主题下载、热更新、多仓库源、Ed25519 签名校验与本地导入；安装带配套插件的主题时会提示一并安装。
- **优雅退场与进场**：主题切换可选真实光学水波动画；清爽模式、设置面板、商店二级页、校历弹窗等使用物理弹簧动效，并响应系统“减弱动态效果”。
- **自定义背景**：支持图片 / 视频直链或本地文件；提供图片裁切、模糊遮罩、颜色遮罩、暗色压暗，以及「流光折纸」「晴空花萼」「暮峡层岚」三款动态壁纸预设。
- **区域自适应字色**：按壁纸局部明暗自动调整直接显示在背景上的文字与图标，不影响实色卡片、侧栏和弹窗。
- **配色与主题管理**：简约白 / 深邃暗 / 动态配色，跟随系统、浅色动态；种子色 2D 调色板与预设方案；主题卡片可拖拽排序、恢复默认。

### 清爽模式

- **一屏工作台**：首页提供清爽入口，也可在设置中默认进入；桌面和移动端自适应，桌面完整展示 12 节课表，移动端使用底栏布局。
- **首帧更快**：课表、成绩、个人资料、教室目录等持久缓存，进入时先显示旧数据再后台刷新；加载遮罩等待首帧稳定后再撤除。
- **清爽尺寸**：默认按视口等比缩放并锁定基准，切换标签或打开成绩分析不跳动；可在系统设置中关闭自适应后手动调节界面、顶栏和移动端底栏尺寸。
- **卡片与细节**：个人资料、课表（切周局部刷新）、成绩总览、服务入口；课程详情直接显示课程号、课序号、学分、课程属性、类别、考试类型与当前周课程。
- **服务板块**：空闲教室、考表、现在去哪自习，以及随教务系统「可申请业务」动态变化的申请入口。

### 学习与教务

- **成绩分析**：可折叠分析面板，包含核心指标、学期趋势、分数段分布与课程构成；严格对齐川大 11 段绩点标准，等级制成绩自动折算百分制。
- **GPA 试算与目标反推**：GPA 沙盒可推演未出分课程；目标反推自动读取培养方案中的要求学分、已通过学分和剩余学分，计算需要达到的平均绩点与约合百分制分数，并在趋势图标出目标线。
- **培养方案**：课程号一键复制、课程号 / 课程名搜索定位与祖先链高亮、顶栏吸顶；学分缺口看板汇总要求、已通过、在修与仍缺学分，并可在本地识别美育、通识和跨学科课程（不修改教务方案）。
- **课表与导出**：支持本周 / 指定周次 PNG、ICS 日历及小爱课程导入兼容 JSON；PDF 使用教务原生导出；ICS 按课程所属校区匹配上下课作息。
- **考表**：在卡片内完成考风考纪测试，通过后按日期查看考试时间、课程、考场与座位，可导出 PNG 或 ICS；信息不完整或登录失效时保留教务原页入口。
- **选课增强**：
  - 时间筛选器支持多选，直接显示已选课程和勾选待提交课程，并跟随当前主题配色。
  - 自动显示全部课程已选人数，提供一键刷新，可关闭恢复为点击查看。
  - 支持「通识模块」课程类别汇总查询、考试类型筛选、学分筛选，以及可选的「自动排除余量 / 已选 < 1」过滤（默认关闭）。
- **找空教室**：按校区与节次找空闲教室，读取今日课表空档并跳过有课节次；支持收藏常用教室、点击结果查看楼栋占用网格。
- **互动校历**：清爽模式倒计时与首页校历面板，展示校历事件、法定节假日与学期进度。
- **出分提醒**：系统设置可选开启（默认关闭），进入清爽模式时检测新出分科目并提示科目名；成绩弹窗提供「可信证明」直达入口。

### 效率工具

- **配置备份与恢复**：系统设置可导出 / 导入 JSON，包含主题与配色、排序、清爽偏好、自定义 JSON 模板、商店源、插件参数及可选背景 / 隐私配置；不含登录凭据与本地视频。
- **隐私与身份**：支持一键隐私遮罩或按字段自定义显示内容；可自定义姓名与头像；开启「页面内修改」后可直接编辑探测到的首页与清爽模式数据。
- **JSON 导出**：默认兼容小爱课程导入结构；在 `系统设置 → JSON 导出格式` 可配置字段映射，只改变输出结构与字段名，不执行 JavaScript。
- **统一图标与菜单**：侧边栏、移动端抽屉、清爽模式侧边栏、顶栏与用户菜单使用自绘 SVG；服务与业务入口按业务智能配图。
- **持续在线**：支持全局预加载、自动 / 手动检查更新与三源（GitHub → Gitee → jsDelivr）自动回退；辅助插件可在 `设置 → 系统设置` 内直接装载。

---

## 安装

1. 浏览器安装 [Tampermonkey](https://www.tampermonkey.net/)（或 Violentmonkey）。
2. 安装主脚本，任选一个源点击安装（油猴会弹出安装确认）：

| 源 | 一键安装 | 适用网络 |
|---|---|---|
| **GitHub** | [点击安装](https://raw.githubusercontent.com/chaolan2019/SCU-URP-plusplus/main/urppp.user.js) | 海外直连 / 国内需代理 |
| **Gitee** | [点击安装](https://gitee.com/chaolan2026/SCU-URP-plusplus/raw/main/urppp.user.js) | 国内直连最快 |
| **jsDelivr** | [点击安装](https://cdn.jsdelivr.net/gh/chaolan2019/SCU-URP-plusplus@main/urppp.user.js) | 全球 CDN |

   也可在 Greasy Fork 搜索 **SCU URP++** 安装，或导入仓库中的 `urppp.user.js`。

3. 访问 [四川大学教务](http://zhjw.scu.edu.cn/login) 并硬刷新。
4. （可选）辅助插件：主脚本 `设置 → 系统设置 → 辅助插件` 中点击装载，或单独安装 `urpppp.user.js`（见 [README_.md](./README_.md)）。

> **装完没有效果？先检查这两项**
>
> 安装 Tampermonkey 并装好脚本后，如果打开教务页面没有任何变化：
> 1. 在浏览器工具栏**右键 Tampermonkey（油猴）扩展图标** → **管理扩展程序**；
> 2. 勾选 **允许用户脚本** 和 **允许访问文件网址（允许访问文件 URL）**；
> 3. 回到教务页面刷新。
>
> 这是 Chrome / Edge 新版扩展权限的要求；未开启时用户脚本不会正常运行。

脚本匹配域名：

- `http://zhjw.scu.edu.cn/*`
- `http://202.115.47.141/*`
- `https://id.scu.edu.cn/*`（配合辅助插件登录 / 二次验证）

---

## 使用速览

- **齿轮 / 顶栏主题圆点**：打开设置与切换配色；设置分为「主题设置 / 主题选择 / 系统设置 / 关于」四个选项卡。
- **主题设置**：切换配色、跟随系统、清爽模式偏好（默认进入、成绩分析展示）、类Apple边缘线条、自定义背景、种子色与动态配色。
- **主题选择**：切换界面风格、进入主题商店、调整主题卡片顺序、开关主题切换水波动画。
- **系统设置**：功能与更新、全局预加载、清爽模式尺寸、隐私模式、自定义姓名与头像、JSON 导出格式、配置备份与恢复、检查更新及辅助插件。
- **清爽模式**：桌面与移动端均可打开空闲教室、考表、现在去哪自习和申请类服务；课表标题旁的「导出」可导出 PNG / ICS / JSON；成绩卡可切换「成绩总览 / 成绩分析」或直接同屏显示。
- **新手引导**：首次安装并登录教务系统后会自动显示一次，介绍主题配置与切换、清爽模式、系统设置和辅助插件。之后可在浏览器控制台输入 `__urpppGuide()` 重新打开，`__urpppGuide.reset()` 可清除已读记录。

---

## 主题商店与投稿

欢迎向 URP++ 主题商店投稿主题或插件。

- 主题 / 插件仓库：[URP-plusplus-Repository](https://github.com/chaolan2019/URP-plusplus-Repository)
- 投稿指南与模板：[contribute/](https://github.com/chaolan2019/URP-plusplus-Repository/tree/main/contribute)
- 字段规范与开发约定：[DEV_GUIDELINES.md](https://github.com/chaolan2019/URP-plusplus-Repository/blob/main/DEV_GUIDELINES.md)

可直接向官方仓库提交 Pull Request，也可在 `设置 → 主题选择 → 主题商店 → 仓库源` 添加自建 catalog 地址，实现即装即用。

---

## 开发

根目录的 `urppp.user.js` 与 `urpppp.user.js` 是构建生成的单文件产物；源码位于 `src/`。

```bash
npm ci
npm test
npm run build
npm run check
```

`npm run check` 会运行测试、重新构建并核对根目录产物是否与源码同步。产物经 esbuild 压缩为单文件，不含字符串加密或动态加载；文件头 banner 与许可证声明保留。

```text
URP++/
├── src/                 # 模块化源码与各功能
├── tests/               # Node.js 单元测试与浏览器回归测试
├── tools/build.mjs      # 构建单文件 userscript
├── docs/                # Logo、图标与效果截图
├── urppp.user.js        # 主脚本安装产物
├── urpppp.user.js       # 辅助插件安装产物
├── README.md / README_.md
└── CHANGELOG.md
```

常见调试入口：`window.__urpppCleanMode`、`window.__urpppGuide`、`window.urppp`、`window.__urppppAssist`。

---

## 注意

1. 仅供个人学习与效率用途，请遵守学校教务使用规范。
2. 教务改版可能导致个别页面或接口失效；若影响正常操作，可暂时停用脚本并反馈。
3. 辅助插件涉及登录与评教等额外能力，风险与免责说明见 [README_.md](./README_.md)。
4. 开启「自动检测更新」后，首次跨域访问更新源时 Tampermonkey 可能弹出授权确认，允许一次后会记住；不需要自动检测时可在系统设置中关闭。如希望完全免提示，也可在脚本设置 → 连接中预授权 `github.com`、`raw.githubusercontent.com`、`cdn.jsdelivr.net`、`gitee.com` 等域名。

---

## 特别鸣谢

- **Agent 支持**：[HanaAgent](https://github.com/liliMozi/openhanako)（Build by [liliMozi](https://github.com/liliMozi)）
- **功能灵感来源**：陈一一的朵蜜、[scu-plus](https://github.com/The-Brotherhood-of-SCU/scu-plus)
- **本地 OCR 参考**：[scu_ocr_lite_dart](https://github.com/The-Brotherhood-of-SCU/scu_ocr_lite_dart)
- **美化风格支持**：[STYLEKIT](https://www.stylekit.top/zh)

## 打赏支持

如果你觉得 **SCU URP++** 对你有帮助，可以赏点Token费，蓝色大肥鱼和我会非常感谢你！

<div align="center">
  <table>
    <tr>
      <td align="center">
        <img src="./docs/AliPay.jpg" alt="支付宝打赏" width="160" height="240">
        <br>
        <sub>支付宝</sub>
      </td>
      <td align="center">
        <img src="./docs/WeChat.png" alt="微信打赏" width="160" height="240">
        <br>
        <sub>微信</sub>
      </td>
    </tr>
  </table>
</div>

> 打赏纯属自愿，无论如何都感谢你的使用与支持！

## 更新日志与许可

更新记录见 [CHANGELOG.md](./CHANGELOG.md)。

从 `v1.5.1` 起采用 [GNU GPL v3.0](./LICENSE)（`GPL-3.0-only`）；分发修改版本时须在相同许可证下提供对应源码并保留版权与许可证声明。`v1.5.0` 及更早版本保留原 MIT 许可。
