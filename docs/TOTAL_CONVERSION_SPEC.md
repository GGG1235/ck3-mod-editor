# CK3 超大型总转换 Mod 跨平台与离线开发规范

本文档定义在本仓库（`ck3-mod-editor`）中新建、维护 **《潮痕纪 · 沉钟之海（Tidefall）》** 量级 Crusader Kings III 总转换 Mod 的工程规范，重点覆盖 **macOS 离线无游戏开发** 与 **有 CK3 环境实机验收** 的两阶段协作流程。

---

## 1. 适用范围与开发模式划分

| 开发模式 | 环境条件 | 可完成度 | 核心能力与边界 |
| --- | --- | --- | --- |
| **模式一：纯离线开发** | 仅 macOS / Linux / Windows，无 CK3 安装、无原版参考文件 | 约 75%～85% | 可完成全部原创脚本、剧情与状态穷举、程序化地图、原创 2D/3D 资产（`.dds` / `.mesh` / `.asset`）、双语本地化与静态断链校验；无法精确生成原版兼容层，也无法做引擎建局与模拟验收。 |
| **模式二：带原版文本参考快照的离线开发** | 无完整 CK3 安装，但拥有同版本游戏导出的**只读纯文本参考快照** | 约 90%+ | 在模式一基础上，可完成原版引用核对、兼容补丁生成（如 `compat-<ver>.json` SHA-256 基线校验）与独立族群引用反查；仅保留实机建局、模拟与画面抽检到有游戏环境集中执行。 |
| **模式三：完整实机验收** | 安装目标版本 CK3（macOS 原生版或 Windows 版） | 100% | 在独立 `-userdir` 下执行图形建局、`error.log` / 静态诊断对比、多年 Observer 自动存档模拟、专项场景模拟与游戏内镜头视觉抽检。 |

> **原则**：无游戏环境产出的构建物一律视为 **Alpha / 待实机验收版**，不得宣称“已兼容实机”或“零运行时错误”。

---

## 2. 项目目录与源码 / 产物隔离规范

每个总转换 Mod 必须独立置于 `projects/<mod_id>/` 下（`<mod_id>` 使用小写字母、数字、下划线或连字符），不得直接把 Mod 源码混入编辑器 `src/`：

```text
projects/<mod_id>/
├── .gitignore                 # 必须忽略 work/ 及本地产物
├── README.md                  # 世界观、功能说明、版本验证记录与已知问题
├── <ModName>.png              # 预览地势图 / 宣传图（可选）
├── Landmarks.png              # 编辑器读回生成的 3D 模型预览图（可选）
├── art/                       # 原创原画、图标图集与美术源图
├── docs/                      # 设定集、风土志、家谱、状态文案等文档（可选）
├── tools/                     # 跨平台生成器、兼容脚本与校验工具
│   ├── compat-<ck3_ver>.json  # 原版脚本 SHA-256 兼容基线（仅存校验值与规则）
│   ├── adapt.py               # 基于原版参考生成的兼容层合并脚本
│   ├── build.cjs              # 原创脚本与资产装配入口
│   ├── release.py             # 统一生成、校验与打包入口
│   └── verify-*.py / *.cjs    # 离线与实机校验脚本
└── work/                      # 【严禁提交 Git】所有构建产物、测试副本、存档与日志
    ├── user/mod/              # 手工编辑或原创输出的 Mod 源副本
    ├── ready/mod/             # 合并兼容层后的待打包 Mod
    ├── <run_id>/              # 独立 -userdir 模拟与建局快照（每轮新建目录）
    └── <Mod>-<ver>-local.zip  # 本机安装包
```

### Git 入库红线（`.gitignore` 强制排除）
- **严禁提交**：由本机 CK3 游戏目录派生的兼容文件、任何完整原版文件拷贝、打包压缩包（`.zip`）、模拟存档与日志（`work/`）、`.appdata/`、`.npm-cache/`、`dist/`、`dist-electron/`、`node_modules/`、`*.bak`、`*.log`。
- **允许提交**：100% 原创脚本/生成器源码、原创美术原图、兼容规则与 SHA-256 清单（如 `compat-1.21.2.json`）、文档与自动化测试。

---

## 3. 跨平台工具链、编码与路径规范

为保证同一套 Mod 源码可在 macOS 与 Windows 上无痛切换：

### 3.1 文件编码与行尾
- **本地化 `.yml`**：**必须**以 **UTF-8 BOM (`EF BB BF`)** 开头，首行声明 `l_simp_chinese:` 或 `l_english:`；缺失 BOM 会导致 CK3 静默忽略整个文件。
- **脚本 `.txt` / `.mod` / `descriptor.mod`**：使用 UTF-8（推荐无 BOM 或与现有编辑器约定一致，保持工具链统一），行尾在 Git 源码中统一使用 `LF`（若 Windows 工具链需要，由工具或编辑器输出时处理）。
- **`map_data/definition.csv`**：分号分隔（`id;r;g;b;NAME;x;`），不要使用逗号分隔。

### 3.2 `.mod` 与 `descriptor.mod` 规范
- 外部 `<id>.mod` 的 `path` **必须**使用正斜杠：`path="mod/<id>"`，禁止写入 Windows 反斜杠 `\` 或本机绝对路径。
- 必须明确填写：
  - `name`、`version`、`supported_version`（精确锁定目标 CK3 主次版本，如 `1.21.2`）
  - `tags = { ... }`
  - `replace_path = "..."`（总转换 Mod 必须显式列出要屏蔽的原版目录，如 `common/landed_titles`、`history/characters`、`history/titles`、`history/provinces`、`common/bookmarks`、`map_data` 等）
  - `dependencies = { ... }`（如有前置依赖）

### 3.3 跨平台脚本要求
- 生成器与校验器统一使用 **Node.js (`.cjs` / `.mjs`)** 与 **Python 3.10+**（运行参数统一 `python3 -X utf8 -B` 或 `python -X utf8 -B`，依赖仅限 NumPy、SciPy、Pillow 等跨平台库）。
- **禁止**在公共工具链中硬编码 Windows 盘符（如 `E:\Steam\...`）、反斜杠路径拼接或直接依赖 `cmd.exe` / PowerShell / `.bat` / `.ps1`。
  - 所有路径统一通过 `path.join` / `pathlib.Path` 拼接。
  - CK3 安装路径、原版文本参考快照路径、输出 Mod 目录统一从环境变量或编辑器 `settings.json` 读取（例如 `CK3_GAME_DIR`、`CK3_MODS_DIR`）。
  - Windows 专用的图片打包脚本（如参考项目中的 `pack-icons.ps1`）在新增工具中应优先用 Python Pillow 实现，或提供跨平台等效脚本。
- **macOS 注意事项**：
  - macOS 文件系统默认可能大小写不敏感，但 Linux/部分工具链大小写敏感；所有脚本引用路径与实际文件名**必须严格一致**（推荐全小写）。
  - 默认 CK3 Mod 目录：
    - macOS：`~/Documents/Paradox Interactive/Crusader Kings III/mod`
    - Windows：`%USERPROFILE%\Documents\Paradox Interactive\Crusader Kings III\mod`

---

## 4. 原版纯文本参考快照规范（Mac 无游戏提效方案）

在没有完整安装 CK3 的 Mac 上开发总转换 Mod，强烈建议从已安装同版本游戏的机器导出**只读纯文本参考快照**，放在仓库外部（例如 `~/ck3-ref/1.21.2/`），并通过环境变量指向它：

### 推荐导出子集（剔除占空间的 `gfx/`、`sound/`、`music/`、`dlc/` 大资源）
- `launcher/launcher-settings.json`（用于精确校验 `rawVersion`）
- `game/common/`（全部 `.txt` / `.info` 脚本定义）
- `game/events/`
- `game/history/`
- `game/map_data/`（仅 `.txt`、`.csv`、`.heightmap` 文本配置）
- `game/localization/`（至少 `simp_chinese/` 与 `english/`）

### 使用与合规要求
1. 参考快照**仅供本地只读检索、断链校验与兼容层生成**，严禁提交到任何公开或私有 Git 仓库，也不得随源码包分发。
2. 若在**完全没有参考快照**的纯离线模式下开发，必须在 `projects/<mod_id>/README.md` 中维护「**待原版对齐清单**」，明确标出所有引用原版头衔、人物、文化、传统、宗教图标、建筑背景、服装与事件接口的条目。

---

## 5. 各核心子系统制作与校验规范

### 5.1 地图系统（`map_data/`）
- `provinces.png`：关闭抗锯齿（硬边像素），每个省份使用**全局唯一 RGB**，禁止半透明或渐变过渡。
- `definition.csv`：与 `provinces.png` 中出现的所有省份 RGB 一一对应，零重复 ID、零重复 RGB。
- 必须同步维护 `heightmap.png`（16-bit 灰度）、`rivers.png`、`default.map`（陆地 / 海区 / 不可通行区编号范围）、`adjacencies.csv` 与 `climate.txt`。
- 陆地省份与 `common/landed_titles` 中男爵领 `province = <id>` 一一映射，无孤儿省份、无重复占用。

### 5.2 头衔树、历史与剧本
- 所有自定义 ID 必须使用统一 Mod 前缀（例如 `tf_`），避免与原版或第三方 Mod 冲突。
- **六级头衔树**（`h_ / e_ / k_ / d_ / c_ / b_`）：检查 `capital`、`province`、颜色 RGB 合法性，以及保留未编辑扩展字段（`extraRaw`）。
- **历史人物 / 头衔 / 省份**：所有日期块格式严格合法（`YYYY.M.D = { ... }`），人物 `father`/`mother`/`dynasty`、`history/titles` 的 `holder`/`liege`、`history/provinces` 的 `culture`/`religion`/`rite` 均须通过引用完整性检查。
- **剧本 (`common/bookmarks`)**：每个可选角色的 `history_id`、`title`、`culture`、`religion`、`government` 与历史文件完全一致；确保共用世界时各书签日期与初始统治者无冲突。

### 5.3 文化、独立族群、宗教、兵种与地标
- **禁止直接覆写原版共享族群（`ethnicities`）**来只改单个文化的外观；应另存为独立族群 ID（如 `zz_<prefix>_<id>`）并在对应文化中切换引用。
- 自定义兵种与地标建筑须明确填写 AI 招募/建造倾向条件与触发门槛，避免 AI 死守基础建筑或无限破产。
- 宗教、信仰与礼派分支需校验圣地省份有效性与图标存在性。

### 5.4 事件、决议与双语本地化
- 每个事件文件顶部必须声明唯一 `namespace = <ns>`，事件 ID 统一使用 `<ns>.<NNNN>` 格式。
- 所有 `trigger_event` 目标必须在同文件或跨文件索引中真实存在，避免孤立/断链事件。
- 复杂主线剧情（类似七钟主线）必须附带**离线状态机穷举测试**（如 `story-check.cjs`），覆盖全部选择组合、角色继承承接与无地/有地分支。
- **双语本地化**：`l_simp_chinese` 与 `l_english` 的 key 集合应保持 100% 对齐，无未关闭引号、无错误颜色标签（`#P` / `#N` / `#high` / `#!`），全部文件通过 UTF-8 BOM 检查。

### 5.5 2D `.dds` 与 3D `.mesh` / `.asset` / DNA
- `.dds` 纹理需能被本编辑器纯 TS 解码器（支持 BGRA32、DXT1/3/5、DX10、BC7）无报错读取并转为 PNG 预览。
- 程序化或导出生成的 Paradox 二进制 `@@b@` `.mesh` 文件**必须**经过编辑器 `parsePdxMeshBuffer` 回读验证（顶点数 > 0、三角形索引不越界、可导出合法 Wavefront `.obj`）。
- `.asset` 文件中的 `pdxmesh` / `entity` 必须按 `file`、形状名与索引准确绑定材质纹理（`diffuse`/`normal`/`specular`），避免同名形状互相覆盖。
- 修改 `common/dna_data` 时必须保留未编辑字段、嵌套肖像属性与原有基因格式。
- 离线预览图（如 `Landmarks.png`）应由编辑器解析器实际读回导出文件后渲染生成，确保文件本身可被读取而非仅渲染内存中间体。

### 5.6 版本兼容层（`compat-<ck3_ver>.json`）
- 凡修改或修补原版脚本的规则，**必须**在兼容清单中记录：
  - 目标 CK3 版本号（如 `1.21.2`）
  - 源原版文件相对路径与 SHA-256
  - 生成结果的 SHA-256
- `adapt.py` 运行时一旦检测到任意源文件 SHA-256 与基线不符，**必须立即中止构建**，防止跨版本静默生成错误脚本。
- 若基于本机游戏生成了兼容补丁，打包输出应命名为 `*-local.zip`，并在文档中注明“仅供本机个人使用，请勿作为通用包分发”。

---

## 6. 两阶段准出验收清单（Checklist）

### 阶段 A：Mac 离线阶段（无 CK3 亦可完成并提交 PR / Push）
- [ ] `npm run typecheck` 通过（0 错误）
- [ ] `npm test` 全部通过（编辑器与核心解析回归无破坏）
- [ ] 跨平台生成器可从 clean `work/` 一键重建全部原创 Mod 内容
- [ ] 所有 `.yml` 文件通过 UTF-8 BOM 与双语 key 对齐检查
- [ ] 所有 `.mod` / `descriptor.mod` 路径为正斜杠，且无本机绝对路径泄漏
- [ ] Clausewitz 语法校验 0 错误；头衔、人物、省份、剧本、事件跨引用 0 断链
- [ ] 地图 `provinces.png` 与 `definition.csv` RGB 一一对应、无抗锯齿杂色
- [ ] 全部新增 `.dds` 与 `.mesh` 经编辑器解码/回读通过并生成离线预览
- [ ] 剧情状态机离线穷举脚本通过（若含主线分支）
- [ ] `git status` 检查确认无 `work/`、原版派生文件、`.zip` 或日志入库

### 阶段 B：有 CK3 环境实机验收阶段（macOS 原生 CK3 或 Windows）
- [ ] 准备全新独立 `-userdir` 测试副本（绝不污染日常存档与播放集）
- [ ] 使用 `-debug_mode` 图形模式加载全部书签完成建局并正常退出
- [ ] 核对建局 `error.log`：**缺失历史人物引用 = 0**、**缺失头衔引用 = 0**、**加载阶段脚本执行错误 = 0**
- [ ] 静态诊断与上一版基线对比（记录总行数、去重项数及新增项）
- [ ] 跑通多年 Observer 自动存档模拟（检查全部郡都有在世领主、无原版历史人物/头衔混入、AI 兵种/地标按预期发展）
- [ ] 对核心剧情与专项机制跑独立 AI 代选/验证脚本（注意区分测试注入脚本与正式打包产物，确保测试指令不进入正式包）
- [ ] 实机镜头抽检 3D 地标贴地、遮挡、缩放、UI 图标、人物 DNA 与双语富文本显示
- [ ] 将实测版本、存档年份、脚本错误数与已知问题更新到 `projects/<mod_id>/README.md`

---

## 7. Git 协作与跨平台交接规范

1. **分支与提交**：
   - 使用语义化提交前缀：`feat(<mod_id>): ...`、`fix(<mod_id>): ...`、`docs: ...`、`feat(editor): ...`、`fix(editor): ...`。
   - 编辑器改动与具体 Mod 内容尽量分 commit 提交（参考 `fd37a18` 与 `d115716` 的拆分方式），便于回溯与复用。
2. **从 Mac 交接到有游戏机器验收的标准步骤**：
   1. 在 Mac 上完成阶段 A 全部自检并推送分支（确保不含 `work/`）。
   2. 在装有目标版本 CK3 的机器上 `git pull`，确认本地编辑器 `settings.json` 已指向正确游戏安装路径。
   3. 执行 `npm run build:electron` 与 Mod 打包脚本（含 `adapt.py` 兼容层合并）。
   4. 按阶段 B 清单完成图形建局、静态诊断、Observer 模拟与实机抽检。
   5. 若发现引擎错误，优先修复生成器源码与 `compat-<ver>.json`（而非只改 `work/ready/mod/` 下的生成副本），补写回归测试后再提交推送。
