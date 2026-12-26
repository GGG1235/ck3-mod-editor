# CK3 可视化 Mod 编辑器（Windows）

面向 **Crusader Kings III (1.21.2)** 的 **Windows 桌面可视化 Mod 编辑器**，基于 **Electron + React + Vite + TypeScript + Tailwind CSS + Three.js** 构建，采用严格的项目目录级环境隔离，零原生 C++ 附加模块。

不仅支持常规内容（特质 / 决议 / 事件 / 修正 / 双语本地化），也内置了面向 **超大型总转换 Mod** 的头衔树、剧本与历史、交互式省份地图画笔、3D `.mesh` 预览与 `.obj` 导出、`.asset` 实体、人物 DNA 滑块以及跨 Mod / Steam 创意工坊冲突断链检测。

---

## 功能概览

### 基础编辑
- **Mod 工作台与描述符管理**
  - 自动读取并管理 `C:\Users\<用户名>\Documents\Paradox Interactive\Crusader Kings III\mod`
  - 新建 Mod 向导自动识别 CK3 安装版本号（如 `1.21.2`），生成标准目录、`<id>/descriptor.mod` 及 `<id>.mod`（统一正斜杠 `path="mod/<id>"`）
  - 可视化配置 `replace_path`（含总转换常用预设与自定义路径）及 `dependencies`
- **特质编辑器 (`common/traits`)**：支持从原版克隆、六维/健康/生育/恐怖度/虔诚/威望、标签与互斥特质、`.dds` 图标选择器、中英内联本地化、实时 Clausewitz 脚本预览
- **决议编辑器 (`common/decisions`)**：支持原版插图预览、major/sort_order/cooldown/花费、`is_shown` / `is_valid` / `effect` 代码片段辅助
- **事件编辑器 (`events`)**：命名空间、立绘、`trigger` / `immediate`、动态增删改选项，以及交互式 **SVG 事件流向图**（自动解析 `trigger_event` 跳转关系）
- **修正编辑器 (`common/modifiers`)**：支持原版修正属性自动补全、图标选择、内联本地化
- **双语本地化管理 (`localization/`)**：`l_simp_chinese` / `l_english` 并排编辑、缺失筛选、快捷插入 `#P` / `#N` / `#high` / `[ROOT.Char.GetFirstName]`；保存时强制写入 **UTF-8 BOM (`EF BB BF`)**，确保 CK3 正常加载
- **族群与文化** 支持按族群或文化 ID 选择定义，编辑基因模板、区间、肤色等颜色坐标和权重。表单保留重复权重、脚本变量和未编辑字段。占比仅统计当前权重组，不展开继承模板。
- **源码与原版浏览器** 索引整个 `game/`，可按分类、路径或文本内容搜索并翻页。支持同路径原版逐行对比（含未保存编辑），脚本语法检查，以及族群引用、基因和数值范围诊断。二进制资源按原始字节复制。
- **文件保护** 源码页保存前检查文件是否被外部修改和脚本是否有错误。覆盖前保留同目录下的 `.bak`，每次覆盖更新这份备份。保存使用临时文件替换，切换页面、Mod 或关闭窗口时会提醒未保存的修改。

### 只修改一个文化的外观

以 CK3 1.21.2 的 `han` 为例，多个文化会引用同一个 `asian_han_chinese` 族群。直接修改该族群会影响其他引用它的文化。

1. 在工作台选择或创建目标 Mod，打开「族群与文化」，选择原版 `01_ethnicities_asian_han_chinese.txt`。
2. 输入未占用的 ID，例如 `my_han`，点击「另存为独立族群」。编辑器会新建 `common/ethnicities/zz_my_han.txt`。调整所需的权重、区间或颜色后保存。
3. 点击「查找原版引用」，选择 `common/culture/cultures/00_chinese.txt`。优先「打开已有副本」，没有副本时点「复制到当前 Mod」。
4. 选择文化 `han`，在对应的 `asian_han_chinese` 行点击「使用新族群」。用「对比原版」检查改动，再点「保存文件」。如果已经关闭创建提示，也可手动填写新族群 ID。
5. 执行冲突检测。文化文件仍是整份覆盖，其他 Mod 若修改同一路径，需手动合并改动。最终外观需在游戏中检查新生成的人物。

### 超大型总转换工坊
- **头衔树编辑器 (`common/landed_titles`)**：6 级（`h_ / e_ / k_ / d_ / c_ / b_`）折叠树、RGB 色块预览、搜索、增删子节点，保留未知脚本块（`extraRaw`）
- **剧本与历史编辑器 (`common/bookmarks` & `history/`)**：
  - 剧本 (`bookmarks`)：编辑开局日期、可选人物、位置与难度
  - 历史人物 (`history/characters`)：支持搜索与分页加载超大文件
  - 头衔历史 (`history/titles`)：时间线式编辑 `holder` / `liege` / `government`
- **交互地图编辑器 (`map_data/`)**：
  - 直接加载 Mod 或原版 `provinces.png` + `definition.csv`（像素级 Canvas 渲染，支持 9216×4608 大图）
  - 滚轮以光标为中心缩放、拖拽平移、悬停显示省份 ID/名称/RGB/头衔/文化/宗教
  - 省份画笔（查看/吸管、平移、1–24px 硬边涂色、15 步局部 Undo）、新建省份并自动分配唯一 RGB、右侧直接修改 `definition.csv` 与 `history/provinces`
- **3D 模型与人物基因工坊 (`gfx/models` & `common/dna_data`)**：
  - TypeScript 解析 Paradox 二进制 `@@b@` 模型。Three.js 视口支持旋转、平移、缩放、线框和贴图，优先匹配 `.asset` 中各材质的纹理，标记按文件名推测的贴图。DDS 解码支持 BC7。
  - 支持导出静态 Wavefront **`.obj`**，暂不支持生成或回写 `.mesh`，也不模拟游戏中的完整人物面部变形与着色。
  - `.asset` 实体（`pdxmesh` / `entity`）可视化编辑，按形状名和索引选择材质分块，分别修改纹理。
  - 人物 DNA 支持 0–255 基因滑块，保存时保留未编辑的肖像字段。结构化编辑会重新排版脚本，若需保留原始排版和注释请使用源码编辑。
- **冲突与断链检测** 检查文件覆盖、同名定义、`replace_path`、文化引用缺失族群，以及事件、头衔和剧本断链。优先按 `dlc_load.json` 的启用顺序分析，未启用的当前项目按末尾追加预览。无法读取有效列表时会明确提示，按已安装目录比较文件冲突，仅用原版和当前 Mod 检查族群引用。
- **快捷启动器**：顶部栏一键启动 CK3 正常模式、`-debug_mode` 调试模式、`-mapeditor` 官方地图编辑器

---

## 目录结构

```text
E:\ck3-mod-editor\
├── .npmrc                     # npm 缓存隔离配置 (./.npm-cache)
├── .gitignore                 # 忽略 node_modules、构建产物及本地隔离数据
├── index.html                 # Vite 入口 HTML
├── package.json               # 项目依赖与脚本
├── tsconfig.json              # 渲染进程 TypeScript 配置
├── tsconfig.electron.json     # Electron 主进程/核心库 TypeScript 配置
├── vite.config.ts             # Vite 构建与开发服务器配置
├── tailwind.config.js         # Tailwind CSS 深色皇室主题配置
├── postcss.config.js          # PostCSS 配置
├── start.bat                  # Windows 一键启动（缺失构建产物时自动先构建）
├── start-dev.bat              # Windows 开发模式启动（Vite 热更新 + Electron）
├── build-win.bat              # Windows 生产构建脚本
├── src\
│   ├── shared\                # 前后端共享类型与 IPC 通道契约
│   │   ├── types.ts
│   │   └── ipc.ts
│   ├── core\                  # 纯 TS 核心引擎（无原生依赖）
│   │   ├── index.ts
│   │   ├── clausewitz\        # Lexer / Parser / Serializer / Validator
│   │   ├── localization\      # UTF-8 BOM .yml 解析与序列化
│   │   ├── dds\               # DDS(DXT1/3/5/BGRA/DX10/BC7) → PNG 解码
│   │   ├── map\               # definition.csv 与唯一省份 RGB 分配
│   │   ├── models\            # 二进制 .mesh 解析 / .obj 导出 / .asset & DNA
│   │   ├── world\             # landed_titles / bookmarks / history
│   │   └── templates\         # 新建 Mod 与各类实体默认模板
│   ├── electron\              # Electron 主进程与后台服务（sandbox: true 安全）
│   │   ├── main.ts            # 窗口创建与 .appdata 环境隔离
│   │   ├── preload.ts         # 沙盒兼容 window.ck3Api 暴露
│   │   ├── ipcHandlers.ts     # 全部 54 个 IPC 处理器
│   │   ├── settings.ts        # 隔离配置与 CK3 路径检测
│   │   ├── modManager.ts      # Mod 增删改查与路径穿越防护
│   │   ├── ck3Indexer.ts      # 原版资产懒索引与 DDS LRU 缓存
│   │   ├── worldService.ts    # 头衔树 / 剧本 / 历史服务
│   │   ├── mapService.ts      # 地图打包 / 保存 / 省份历史更新
│   │   ├── modelService.ts    # .mesh / .obj / .asset / DNA 服务
│   │   ├── conflictAnalyzer.ts# 跨 Mod / 创意工坊冲突与断链扫描
│   │   └── fsUtils.ts         # 安全文件工具
│   └── renderer\              # React + Tailwind 深色皇室风格前端
│       ├── main.tsx
│       ├── index.css
│       ├── App.tsx
│       ├── components\        # Sidebar, TopBar, DdsIconPicker, EventFlowGraph, MeshViewport3D 等
│       ├── views\             # 全部编辑器页面
│       └── utils\             # CK3 预设常量与本地化同步工具
├── docs\
│   └── TOTAL_CONVERSION_SPEC.md # 超大型总转换 Mod 跨平台与离线开发规范
├── projects\
│   └── tidefall\              # 《潮痕纪 · 沉钟之海》0.11.2 总转换项目源码与工具链
└── tests\
    ├── appearance.test.ts     # 族群表单、原版检索、独立文化引用与写入保护
    ├── conflictAnalysis.test.ts # 覆盖顺序与族群断链
    ├── dnaRoundtrip.test.ts   # DNA 与多材质编辑
    ├── editor.test.ts         # 切换编辑页面和 Mod 的交互测试
    ├── meshTextures.test.ts   # 材质匹配和贴图解码
    ├── ck3Fixtures.ts         # 本机测试资源查找
    ├── core.test.ts           # 基础脚本、本地化、DDS 及真实 Mod 集成测试
    └── totalConversion.test.ts# 头衔/剧本/历史/地图/3D 模型/DNA 集成测试
```

---

## 环境隔离与默认路径

- **npm 缓存隔离**：通过 `.npmrc` 将缓存固定在项目内 `./.npm-cache`（含 Electron 二进制缓存）
- **应用数据隔离**：Electron `userData` 与 `settings.json` 固定在 `./.appdata`
- **默认 CK3 安装路径**：可在「环境与路径设置」中自由修改，默认指向 `E:\Steam\steamapps\common\Crusader Kings III`（并自动推导同盘创意工坊目录 `workshop\content\1158310`）
- **默认新建 Mod 目录**：自动解析当前用户的 `Documents\Paradox Interactive\Crusader Kings III\mod`，创建时自动补齐目录

---

## 快速开始

### 环境要求
- Windows 10 / 11
- Node.js >= 20（推荐使用 22 / 24 LTS）

### 安装依赖
```powershell
cd E:\ck3-mod-editor
npm install
```
> 若处于网络受限环境需要下载 Electron 二进制，可配合代理环境变量：
> `$env:ELECTRON_GET_USE_PROXY="true"; $env:GLOBAL_AGENT_HTTPS_PROXY="http://127.0.0.1:7890"`

### 启动与构建
- **直接启动（推荐）**：双击 **`start.bat`**（若尚未构建会自动先执行 `npm run build`）
- **开发模式**：双击 **`start-dev.bat`**（或执行 `npm run dev`）
- **仅生产构建**：双击 **`build-win.bat`**（或执行 `npm run build`）

### 开发与测试命令
```powershell
npm run typecheck   # TypeScript 双配置类型检查（渲染层 + Electron/Core）
npm test            # 运行单元测试与 CK3 资产集成测试（tests/*.test.ts）
npm run build       # 构建 Electron 主进程与 Vite 渲染层
npm start           # 启动已构建的桌面应用
```

> **提示** 应用更新后执行 `npm install` 和 `npm run build` 再启动。原版和创意工坊资源仅用于只读测试，缺失的样本会跳过。`tests/core.test.ts` 与 `tests/totalConversion.test.ts` 优先使用环境变量 `CK3_GAME_DIR`（指向安装目录内的 `game`）和 `CK3_WORKSHOP_DIR`（指向 `workshop/content/1158310`），未设置时读取本机配置及默认目录。原版浏览器集成测试使用应用设置中的安装路径。

---

> **总转换开发规范**：新建或跨平台维护（含 macOS 无游戏离线开发）大型总转换 Mod 前，请先阅读 [docs/TOTAL_CONVERSION_SPEC.md](docs/TOTAL_CONVERSION_SPEC.md)。

## 技术栈
- **桌面容器**：Electron 35（`contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`）
- **前端界面**：React 18、TypeScript 5.7、Vite 6、Tailwind CSS 3.4、Lucide Icons
- **3D 渲染**：Three.js（纯 JS/TS，无原生模块）
- **测试工具**：Node 内置 Test Runner + `tsx`

## License
本项目仅供学习与 CK3 Mod 制作交流使用。Crusader Kings III 及其游戏资产版权归 Paradox Interactive AB 所有。
