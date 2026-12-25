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
- **源码与原版浏览器**：Mod 文件树编辑 + 实时 Clausewitz/YML 语法校验；只读浏览原版 `game/` 目录并一键复制到当前 Mod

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
  - 纯 TypeScript **Paradox 二进制 `@@b@` `.mesh` 解析器** + **Three.js WebGL 实时视口**（旋转/平移/缩放、实体/线框/贴图切换、自动检索并解码 `.dds` 漫反射贴图、骨骼/Locator 查看）
  - 支持一键导出 Wavefront **`.obj`**（便于导入 Blender 编辑）
  - `.asset` 实体（`pdxmesh` / `entity`）可视化编辑
  - 人物基因 DNA（`hair_color` / `skin_color` / `eye_color` 色盘与 0–255 滑块）
- **冲突与断链检测**：一键对比当前 Mod 与原版 `game/`、其他本地 Mod 及 Steam 创意工坊 Mod 的文件覆盖冲突，并检查内部断链（同命名空间 `trigger_event`、头衔 `capital`/`province`、剧本 `title`/`history_id`）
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
│   │   ├── dds\               # 纯 TS DDS(DXT1/3/5/BGRA/DX10) → PNG 解码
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
└── tests\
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

> **提示**：`tests/core.test.ts` 与 `tests/totalConversion.test.ts` 会只读校验本机安装的 CK3 原版文件（如 `E:\Steam\steamapps\common\Crusader Kings III\game`）及创意工坊目录，若你的游戏安装在其他盘符，请按需调整测试或设置页路径。

---

## 技术栈
- **桌面容器**：Electron 35（`contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`）
- **前端界面**：React 18、TypeScript 5.7、Vite 6、Tailwind CSS 3.4、Lucide Icons
- **3D 渲染**：Three.js（纯 JS/TS，无原生模块）
- **测试工具**：Node 内置 Test Runner + `tsx`

## License
本项目仅供学习与 CK3 Mod 制作交流使用。Crusader Kings III 及其游戏资产版权归 Paradox Interactive AB 所有。
