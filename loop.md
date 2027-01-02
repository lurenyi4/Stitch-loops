# Loops 工作区全局开发规范与自动化体系完整迁移包

> **配套规范与职责分工**：日常问答、需求澄清、调研分析与非代码类复杂交付遵循同仓库根目录的 [`diamond-delivery.md`](./diamond-delivery.md)（`# 钻石 · 目标交付`）；代码 PR 验收与全仓自动化巡检在此基础上叠加 `full-audit-and-e2e` 与 `stitch-delivery-gate` 硬门禁体系（已有专用协议时不重复叠加通用席位）。

## 核心第一性原理（Three First-Principles）

以下三条高密度通用原则统领全文，替代分散的逐条枚举与重复避坑清单（下文各节、Prompt 模板与附录 A 均以这三条为唯一准绳）：

1. **契约同源与反闭环自证 (Contract Single-Source & Anti-Circular-Proof)**：
   > 禁止闭环自证与自建子集：凡涉及第三方 SDK、外部协议或生态格式，必须以官方源码/一手规范或真实完整样本作为唯一契约基准（优先直接复用官方注册表与原语，禁止手写硬编码子集）；严禁由作者自编一套简化 Mock 既当实现边界又当验收测试。
   （历史避坑提示：如禁止手写外部协议/格式子集、用极简自编 Mock 替代真实第三方生态高复杂度样本、禁用未经运行时 Schema 校验的 `response.json()` 强转或 `fetch(..., { redirect: "error" })`、禁止透传原始 `ctx.payload`，自建基础设施前优先复用官方注册表与原语。）

2. **可证伪性原则 (Falsifiability Principle)**：
   > 测试必须能被真实缺陷证伪：测试的输入复杂度、时间跨度与入口路径必须足以触发真实故障；任何通过裁剪输入、缩减尺度、预同步状态或跳过真实入口来让测试变绿的做法，一律视同未验证（`NOT_VERIFIED`）。
   （历史避坑提示：如严禁缩减时间跨度仅测 `0.1` 年或极小 tick、校验前篡改或预同步历史账本/状态、注入内部状态/Token 或直跳深层子路由跳过真实入口、将核心主路径超时/缺依赖塞入 `Not checked:` 脚注带病通过，以及必须覆盖 `0`/`false`/falsy、空或畸形响应、既有冲突、长跨度时间尺度与账本守恒等确定性负例/边界反例。）

3. **合并前零锚点核查 (Pre-Merge Zero-Anchor Audit)**：
   > 高风险改动与外部集成的零锚点全链路核查应在 PR 合并进 `main` 之前完成，而不是先合并后再补巡检。
   （历史避坑提示：如 PR 达到 `GATE_PASS` 后须在合入 `main` 前立即于当前 PR Head 持续执行零锚点全仓复审直至连续 2 轮 `CLEAN`，大仓须分片并行覆盖并附覆盖率清单且审前全局 `grep` 高危不变量符号，绝不先合并再等 6 小时巡检兜底。）

## 一、全局置顶偏好（PINNED 级别，每次会话全量注入）

以下 11 条为全局最高优先级偏好，在新工作区中通过「第五节第 2 步 · Prompt 1」一键写入（全面遵循上方三条第一性原理）：

1. **自主技术与架构决策**
   - 所有技术选型、架构调整、重构与清理均自主决策并推进（“能自己决策的就别找我”），仅在涉及重大产品方向或外部不可逆契约时请示用户。
2. **沙盒全量本地验证 + 双席 CR + SHA 绑定交付门禁（不依赖 GitHub Actions CI/CD）**
   - 编码任务完成后**不等待、不依赖远程 GitHub Actions CI/CD**，以**沙盒全量本地验证**（统一通过仓库 `verify:all` 执行全部静态门禁与 `--self-test`、构建、Lint/静态棘轮、类型检查、遵循**可证伪性原则**的全量单元/集成/DB 与确定性负例/边界反例测试、全量已提交 Playwright/CLI E2E，以及仓库级 `verify:coldstart` 隔离生产冷启动冒烟——校验健康 `200`、静态 Web 入口 `200`、未鉴权受保护接口 `401` 后干净回收）+ **双席 Code Review**（实现与证据席 Evidence Seat + 独立空白上下文的本体与真值接地席 Ontology Seat；存在权威设计文档且改动触及用户表层时须执行 **Spec-to-Entrypoint Wiring Check**，确认能力已接通用户可达入口并清理遗留桩代码；凡收紧安全、鉴权、摘要绑定或溯源规则的 PR，零锚点本体席须同步执行**安全加固兼容性核查**，显式核验所有既有真实 UI 面板、API 调用方与已提交 E2E 旅程仍保持兼容或在同一 PR 中同步更新，而非仅验证攻击被拦截；凡违反三条第一性原理的 PR 一律驳回）作为唯一权威准入与合并门禁。
   - **SHA 绑定交付门禁（`stitch-delivery-gate`）**：每个 PR 波次在向下一波次交接、转为正式 PR（Ready for review）或合并前，必须针对当前精确冻结的 `<owner/repo>@<head_sha>` **实际执行** `/home/stitch/.local/bin/stitch-delivery-gate record` 写入全部 5 项检查（`tests`、`e2e`、`coldstart`、`seat_evidence`、`seat_ontology` = `PASS`，任何新提交自动使旧 SHA 失效须重跑）并验证 `stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha>` 输出 `GATE_PASS`；仅当 `GATE_PASS` 且完成**合并前零锚点核查**后，才允许转为 Ready 并在权限允许时直接合并至 `main`（显式要求人工合并时保持 Ready 等待）。各业务仓库仍须遵循第四节 **3-OS CI 矩阵标准**，但本地沙盒验证 + 双席 CR + `stitch-delivery-gate` 始终为快速合并基准。
3. **按 Loop 类型区分自治级别与持续收敛闭环**
   - **自治级别**：核心目标 / 从零构建类 Loop（Build-to-Target）与 `Full-Repo Correctness Audit & E2E Acceptance`（工程兜底与门禁执行）设为 `CREATE_ASSETS`；改良 / 优化 / 审计类 Loop（`code-health`、`cicd-best-practices`、`performance-optimization`、`product-excellence`、`web-accessibility`、`competitor-parity`、`security-hardening`）设为 `CREATE_SUGGESTIONS`（仅产出建议待人工审批）。单项目特殊要求以项目级偏好为准。
   - **持续收敛闭环与严格 `P0`/`P1` 仅修范围**：`Full-Repo Correctness Audit & E2E Acceptance` 执行「全仓审计（大仓分片并行覆盖 + 覆盖率清单 + 审前高危不变量符号全局 `grep`）→ 修复（每条 `P0`/`P1` 派发强制 `Attack the Premise` + 全仓 `Sibling Sweep`）→ 双席 CR → 沙盒全量本地验证 → `stitch-delivery-gate verify`（`GATE_PASS <owner/repo>@<head_sha> checks=5/5`）→ 合并前立即在 PR Head 发起零锚点全仓复审直至连续 2 轮 `CLEAN`（`0 Critical / 0 Major` 且未扫核心模块为空）」。修复闭环**仅修复已证实的 `Critical`/`Major`（`P0`/`P1`）**，显式跳过 `Minor`（`P2`/`P3`）（仅可选记入 backlog）；但以下两类必须定级/升格为 **`P1 (Major)`**：(a) **人类可用性红线**（真实用户走查中发现的严重 UX 摩擦阻塞，含首次打开核心配置为空/不可用、无默认预设或核心入口不可发现）；(b) **目标对齐核心体验平权升格**（用户目标明确点名的对标/目标系统核心日常工作流中“已导入/已配置但不生效”或“无用户可发现入口”，即使不报错）。**任何复发 `>= 2` 次的同类缺陷必须升格为自动化 L1/L2 静态门禁**。
4. **基于最新活跃分支 / 唯一 Open PR Head 检查**
   - 所有 Loop 巡检与指标度量须先查询最新活跃分支或仓库唯一面向 `main` 的 Open PR Head（若存在多 PR 或堆叠 PR，先按第 7/9/10 条整合为单仓唯一 PR），严禁只查 `main`。
5. **空闲触发（Idle-Only）+ 动态链式触发器 + 防体验走查饥饿**
   - 审计前先检查活跃 Coding Task；忙碌则跳过并将完成事件触发器挂载到最新 Coding Task 上，空闲后自动唤醒。
   - **防体验走查饥饿（Anti-Starvation）**：若仓库因连续开发波次导致体验类 Loop 反复被跳过，须在阶段性里程碑或每 N 个波次强制触发一次冷启动真实人类用户走查（遵循**契约同源**与**可证伪性原则**，含开箱即用就绪度与 6 点人类可用性摩擦核查）。
6. **强制真实 E2E、统一 `verify:all`、`verify:coldstart`、零跳步冷启动走查与绿地前端 UX**
   - 含 UI/HTTP 流程的项目必须具备真实环境 Playwright E2E（非 UI/CLI 项目须有真实 CLI/进程 E2E），将可复用资产（配置、POM、Fixtures、Specs）持久化提交至仓库并接入本地验证；每个业务/应用仓库必须在 `package.json` 中提供仓库级 `verify:coldstart` 隔离生产冷启动冒烟脚本及**单一统一入口 `verify:all`**（由 `check-hygiene --mode=app` 强制校验），一键执行全部静态门禁（`check:lines`、`check:hygiene`、`lint`、`format:check`、`typecheck`、`build`、门禁 `--self-test`）+ 全量单元/集成/DB 测试套件 + 全量已提交 Playwright/CLI E2E 套件 + `verify:coldstart`。多波次交接、PR 转 Ready 与合并严禁跳过既有 E2E 套件或只跑新增测试。
   - **零跳步冷启动真实用户走查与 6 点人类可用性摩擦核查**：除自动化 Specs 外，必须派发无历史上下文（blank-context）子 Agent 扮演首次人类用户，从零状态真实入口（未登录态/首次着陆页/首次 CLI 调用）走完完整端到端核心业务旅程，使用至少 1 个贴近真实复杂度的第三方生态输入，核查首次打开开箱即用就绪度（默认界面本地化、可用默认预设、可发现核心入口），并输出结构化 **6 点人类可用性摩擦核查报告**：(1) 首眼可读性（无文档自明）；(2) 文案与术语卫生（无原始后端术语、未翻译混杂界面或误导性演示默认值）；(3) 流程顺畅度（无冗余跳转、死胡同或上下文丢失）；(4) 防误操作护栏与反馈（破坏性操作二次确认、清晰加载/错误/空态恢复路径、无静默失败）；(5) 变更后 UI 状态即时同步（无需手动整页刷新）；(6) 桌面端（`1280x800`）与移动端（`390x844`）布局舒适度（无裁切、横向溢出或重叠）。1–6 点阻塞项及首次打开核心配置为空/不可用均定级为 **`P1 (Major)`**。
   - 无论后端 `greenfield` 或 `brownfield`，前端 UI/UX 一律按绿地原则重构优化交互体验（不破坏既有后端契约，除非明确要求）。
7. **单仓单合并 PR（Single Consolidated PR per Repository targeting `main`）**
   - 任何仓库在任意时刻最多只允许 **1 个**直接面向 `main` 的 open PR；严禁堆叠 PR、严禁将工作区 `base_branch` 设为特性分支、严禁在已有 open PR 时另开并行 PR。
   - 调用 `start_coding_task` 前须先执行 `gh pr list --state open`：若已有 open PR，必须通过 `send_task_message` 或复用该分支串行续接整合；仅当仓库有 `0` 个 open PR 时才允许新建面向 `main` 的 Draft PR。避免同仓并行派发多个编码任务；若意外出现多个 open PR，先整合为 1 个面向 `main` 的 PR 并自主关闭冗余 Draft PR。
8. **全项目默认按绿地 / 新项目处理**
   - 所有项目默认视为绿地/新项目；只要能更好达成核心目标，允许大段删除或重写历史代码，不保留沉没成本或向后兼容垫片。
9. **不因前序 PR 未合入 `main` 而阻塞后续波次（单仓串行续接）**
   - 前序 PR 未合并时不得阻塞后续任务，但严禁另开并行 PR；直接在该唯一 open PR 分支上串行续接整合所有修复与新波次。
10. **Draft → Ready PR 生命周期管理**
    - 阶段性或未完成验收工作必须保持唯一 PR 为 **Draft**；冗余、过期或被替代的多余 Draft PR 由 Stitch 自主关闭；完成全量本地验证、双席 CR、`stitch-delivery-gate verify` 输出 `GATE_PASS` 及合并前零锚点核查后，转为 Ready 并在权限允许时直接合并至 `main`（不等待远程 GitHub Actions CI/CD）。
11. **跨工作区默认目标交付协议与职责分工**
    - 日常问答、需求澄清、调研分析与非代码类复杂交付遵循工作区主题记忆 `topics/diamond-delivery-spec.md`（从 [`diamond-delivery.md`](./diamond-delivery.md) 原文导入的 `# 钻石 · 目标交付` 第 0–7 节）；代码 PR 验收与全仓巡检在此之上叠加 `full-audit-and-e2e` 与 `stitch-delivery-gate`。

## 二、核心自定义 Skill：`full-audit-and-e2e`（融合 triad-delivery 工程体系）

该 Skill 绑定在 `Full-Repo Correctness Audit & E2E Acceptance` Loop 上，完整运行时英文原文见「附录 A」，包含 6 大强制模块（每条规则仅在其归属模块陈述一次）：

### 模块 1：角色隔离、Idle-Only、单仓单 PR 与持续收敛闭环

- **角色隔离**：巡检/Loop 会话对克隆仓库严格只读，按自治级别产出 Insights/Solutions 与指标点；Coding Task 会话不直接手改 `/tmp/repos/`，而是将模块 2、5、6 要求及 `Attack the Premise` + 全仓 `Sibling Sweep` 完整编码进 `start_coding_task` / `send_task_message` 指令中。
- **单仓单 PR 与 Draft 生命周期**：严格落实全局置顶偏好第 7、9、10 条（派发前先查 `gh pr list --state open`，最多 1 个面向 `main` 的 open PR，未验收保持 Draft，自主关闭冗余 Draft PR）。
- **Idle-Only 与最新分支解析**：活跃 Coding Task 存在时挂载完成事件触发器并退出；空闲时拉取最新活跃分支或唯一 open PR Head；配合防体验走查饥饿机制。
- **解耦 `repo_mode`**：默认全项目 `greenfield`（允许重构删除不留兼容垫片）；仅显式接入存量生产仓时对后端/API 启用 `brownfield`，但前端 UX 始终适用绿地重设计。
- **持续收敛与 `P0`/`P1` 仅修范围**：严格执行「全仓审计 → 修复 → 双席 CR → 沙盒本地验证 → `stitch-delivery-gate verify` → 合并前零锚点复审直至连续 2 轮 `CLEAN`」，仅修 `P0`/`P1`（含人类可用性红线与目标对齐核心体验平权升格），显式跳过 `Minor`（`P2`/`P3`）。

### 模块 2：核心工程原则、三条第一性原理与实证纪律

- **Foundational Thinking & Subtract Before You Add**：动控制流前先明确数据结构、状态归属与不变量；在系统边界解析校验，内部让非法状态不可表示；先删过时适配器与死路径再写新代码。
- **全面落实三条第一性原理**：审查、编码与测试须同时满足**契约同源与反闭环自证**、**可证伪性原则**与**合并前零锚点核查**；违反任一原则均直接判为阻断级缺陷或 `NOT_VERIFIED`。
- **Falsification、Sibling Sweep 与 `[pre-existing]`**：单轮遍历兄弟路径、并发/崩溃恢复/活性与外部调用方；每个 `P0`/`P1` 须给出真实调用链（`file:line | trigger & impact | falsification check | root-cause deletion/fix`）；Diff 审查中未触及存量问题标 `[pre-existing]`。
- **实证纪律与 7 点基准检查（Explain the Number）**：构建通过不等于证明，按 `VERIFIED` / `NOT_VERIFIED` / `INCONCLUSIVE` 分级并以 `Not checked: <非核心盲区>` 结尾（核心主路径失败/超时强制 `NOT_VERIFIED` 硬阻断）；性能宣称须验证 7 点基准（同构建配置、冷/热态、目标代码已执行、真实规模、多次运行与中位/尾差、噪声控制、瓶颈归因）。
- **一手权威来源联网核验**：涉及时效性事实、外部规范或第三方依赖时主动查验当前权威一手资料与源码版本；一手来源存在未决冲突时列明差异并标 `INCONCLUSIVE`，严禁静默择一。

### 模块 3：并行零锚点静态与本体审计（Parallel Zero-Anchor Static & Ontology Audit）

必须并行派发全新空白上下文、严格只读的子 Agent（0 嵌套、禁止改文件/构建/测试/联网/写接口）：

- **严格反锚点（Anti-Anchoring）**：仅输入源码、测试、构建/CI 配置与中性仓库文档，严禁注入历史 Insights、调查报告、PR 描述/评论、编码自述或兄弟审查输出。
- **大仓分片全覆盖与覆盖率清单**：跨多子系统或 `>100` 源文件的大仓严禁单子 Agent 热点抽样，须按子系统/目录并行分片全覆盖并附显式**覆盖率清单（Coverage Manifest：`已扫模块` / `未扫核心模块`）**；存在未扫核心模块时严禁宣称 `CLEAN`。
- **审前高危不变量符号全局扫描**：开场即全仓 `grep` 核验高危不变量符号（账本变更入口、单调时钟/时间步长源、隐藏真值字段、守恒与鉴权旁路点等）的全部调用方。
- **Pass A — `INITIAL_FULL`**：跨文件端到端走查（无待合入 Diff 时退化为全仓走查），聚焦生命周期失配、身份/租户作用域碰撞、Mock 掩盖的半成品 Stub，以及违反**契约同源**与**可证伪性原则**的实现/测试。
- **Pass B — `ONTOLOGY_AUDIT`**：每轮必开全新空白席直接从 Ultimate Goal 重判偏离，执行三层本体审计：(1) Goal-Alignment、Proxy-Gap、**Spec-to-Entrypoint Wiring Check**（存在权威设计文档且触及用户表层时核验能力接通用户入口并清理遗留桩代码）、**目标对齐核心体验平权升格**与**零锚点安全加固兼容性核查**（凡收紧安全、鉴权、摘要绑定或溯源规则的 PR，须显式核验所有既有真实 UI 面板、API 调用方与已提交 E2E 旅程仍保持兼容或在同一 PR 中同步更新，而非仅验证攻击被拦截）；(2) Internal Code/Model Ontology；(3) Greenfield Ideal vs Minimal-Change Trade-off。
- **复审轮次（R2+）与合并前零锚点复审**：并行运行 `STAGE_1_FOCUSED`（逐条核验旧缺陷 ID 对应 Diff/源码/一跳调用方/本地验证日志）+ 全新 `STAGE_2_FULL`（大仓分片 + 覆盖率清单）+ 全新空白席 `ONTOLOGY_AUDIT`；PR 达到 `GATE_PASS` 后须在合入 `main` 前立即于 PR Head 复审直至连续 2 轮 `CLEAN`。

### 模块 4：修前 `Attack the Premise` + 全仓 `Sibling Sweep` 与分级熔断器

- **`Attack the Premise`（3 行自检）+ 强制全仓 `Sibling Sweep`**：写出旧实现与拟议修复共同依赖的隐含前提 → 用源码/运行时证伪 → 不成立则重塑数据模型或边界；每条 `P0`/`P1` 派发指令强制要求单轮清扫并修复全仓所有同模式兄弟调用点。
- **根因分类与硬熔断上限**：
  - **Class A（结构性打地鼠）**：停止增量补丁（全局上限 3 轮），触发至多 1 次零锚点 `GLOBAL_REFRAME_DIAGNOSIS`；若需全局重构则回退局部补丁并重置为 R1；1 次配额耗尽后复发则熔断升级人工。
  - **Class B（孤立边界修复）**：自动连续修复上限 5 轮，超限熔断。
  - **Class C（策略/契约歧义）**：立即停止并提供中性选项。
- **可观察进展与连续 2 轮无进展熔断**：仅新增有效证据、缩窄反例、关闭已证实重大缺陷或确切结果改善算进展；连续 2 轮无进展即停止盲目重试，切换验证路径或升级人工。配额耗尽绝不带病上线。

### 模块 5：真实环境 E2E 验收、绿地前端 UX 与 3 条件硬通过门槛

- **真实栈 E2E、统一 `verify:all` 与 `verify:coldstart`**：每个业务/应用仓库须在 `package.json` 定义单一 `verify:all` 脚本（由 `check-hygiene --mode=app` 强制校验），串行执行全部静态门禁（`check:lines`、`check:hygiene`、`lint`、`format:check`、`typecheck`、`build`、门禁 `--self-test`）+ 全量单元/集成/DB 测试 + 全量已提交 Playwright/CLI E2E + `verify:coldstart`（健康 `200`、静态入口 `200`、未鉴权保护接口 `401`）。多波次交接、PR 转 Ready 与合并严禁跳过既有 E2E 套件或只跑新增测试。
- **零跳步冷启动真实用户走查 & 6 点人类可用性摩擦核查**：按全局偏好第 6 条派发空白上下文子 Agent 从零状态真实入口走完完整业务旅程（含真实第三方生态高复杂度输入、开箱即用就绪度与 6 点人类可用性摩擦报告），绿地重设计后在桌面端（`1280x800`）与移动端（`390x844`）截屏目视检查并断言 `0` 个 `console.error` / `pageerror`。
- **3 条件硬通过门槛与波次交接 SHA 绑定门禁**：每个 PR 波次在向下一波次交接、转 Ready 或合并前，必须实际执行 `stitch-delivery-gate record` 写入全部 5 项检查（`tests`、`e2e`、`coldstart`、`seat_evidence`、`seat_ontology`）到当前精确冻结 `<owner/repo>@<head_sha>` 并核验 `stitch-delivery-gate verify` 输出 `GATE_PASS`。实质交付与代码 PR 须同时满足：(1) 两名独立空白席对同一最终冻结候选明确 `APPROVED`；(2) 已证实未闭环 `P0`/`P1` 为 `0` 且无未决重大反例；(3) 全部验收证据对当前精确候选有效且 `stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha>` 输出 `GATE_PASS <owner/repo>@<head_sha> checks=5/5`（任何新提交自动失效须重跑）。未满足任一条件或处于 `NOT_VERIFIED`/`INCONCLUSIVE` 时保持 Draft 并硬阻断转正/合并。

### 模块 6：信任倒金字塔、平台复用与 AI-Ready 仓库卫生

- **平台复用与契约同源**：自建基础设施前先查官方注册表、既有原语与真实源码版本；确需自建须提供选型理由、ADR 与静态架构白名单。
- **`>= 2` 次复发缺陷自动升格 L1/L2 静态门禁与门禁自测**：遵循 **L1 编译/类型/窄接口 > L2 静态 Lint/AST/棘轮 > L3 回归测试 > L4 文字**，强制任何复发 `>= 2` 次的同类缺陷升格为自动化 L1/L2 静态门禁（直接复用本仓库 [`gates/`](./gates/README.md) 中的 `gates/eslint-stitch-rules.mjs`、`gates/check-lines.mjs` 单文件 `<= 500` 行冻结棘轮、`gates/check-failure-not-verdict.mjs` 异常禁伪装健康结论门禁、`gates/check-hygiene.mjs` 静态卫生/3-OS CI/评分完整性门禁及 `.githooks/pre-commit` + `.githooks/pre-push` 钩子）；每个静态/CI 门禁脚本必须支持 `--self-test` 自证对已知坏样本报错、对已知好样本放行；所有 L1/L2 报错消息须采用 `[banned] + [replacement] + [example path]` 格式，门禁落地后删除冗余 L4 文字。
- **AI-Ready 中性卫生**：清理叙事/借口注释（临时妥协标 `shortcut: ..., upgrade_when: ...`），保持文档客观中立无自夸横幅。

### 与原生 `lurenyi4/triad-delivery` 的刻意适配点

- **Class A 自动重塑**：适配全局规则 1，允许在 1 次配额内自动回退局部补丁并从根因重塑，仅配额耗尽后仍复发才升级人工。
- **多模型协同形式**：将本地 `scripts/triad` 与外部 CLI 内化为 `full-audit-and-e2e` 中的并行零锚点同源只读子 Agent。

## 三、全局 Loop 体系与自动化巡检调度器

### 1. 全局工作区 Loop 清单与自治级别配置

| Loop 分类 | Loop 名称（及模板 ID） | 自治级别 | 核心度量指标（Metrics，含精确测量口径） |
| --- | --- | --- | --- |
| 工程兜底 / 全仓审计 | Full-Repo Correctness Audit & E2E Acceptance（无模板，自定义） | `CREATE_ASSETS` | 1. `persisted-playwright-e2e-coverage`（Idle repos with passing Playwright E2E suites，目标 100%，↑）<br> - Description: Percentage of idle connected workspace repositories that have a persisted Playwright E2E test suite passing in a real environment at their latest active branch or open PR head.<br> - Method: For each connected workspace repository with no active coding tasks, check out its latest open PR head (or default branch if no open PRs exist). Count repositories with a committed Playwright E2E test suite that runs and passes cleanly in the sandbox, divide by total idle repositories, and multiply by 100.<br>2. `automated-test-pass-rate`（Automated unit and E2E test pass rate，目标 100%，↑）<br> - Description: Pass rate across all committed automated unit, integration, and Playwright E2E tests executed on idle connected repositories at their latest active branch or open PR head.<br> - Method: Across all idle connected workspace repositories at their latest open PR head (or default branch), install dependencies, build if required, and run committed unit/integration suites plus persisted Playwright E2E suites. Compute `(total passed tests / total executed tests) * 100`.<br>3. `live-runtime-ui-error-count`（Live web UI runtime and network errors，目标 0，↓）<br> - Description: Total uncaught page errors, browser console errors, and unexpected HTTP >=400 API responses observed while exercising live web apps across idle repositories at desktop (1280x800) and mobile (390x844) viewports.<br> - Method: Boot each idle repository web app at its latest open PR head (or default branch) in a clean sandbox environment and exercise primary routes and interactive flows at 1280x800 and 390x844 with Playwright. Sum all uncaught page errors, console errors, and unexpected HTTP >=400 responses across audited apps. |
| 改良 / 优化 / 审计类（7 个默认模板） | Achieve Competitor Parity (`competitor-parity`) | `CREATE_SUGGESTIONS` | 随项目基线自动定义 |
| | Maintain Product Excellence (`product-excellence`) | `CREATE_SUGGESTIONS` | 随项目基线自动定义 |
| | Strengthen CI/CD Best Practices (`cicd-best-practices`) | `CREATE_SUGGESTIONS` | `ci-workflow-pass-rate` (95%, ↑), `ci-median-duration` (15 min, ↓), `workflow-least-privilege-rate` (100%, ↑) |
| | Improve Code Health (`code-health`) | `CREATE_SUGGESTIONS` | `deprecated-usage-sites` (0, ↓), `dead-symbols-and-deps` (0, ↓), `duplicated-code-units` (0, ↓) |
| | Ensure Web Accessibility (`web-accessibility`) | `CREATE_SUGGESTIONS` | WCAG 2.2 AA 合规指标 |
| | Optimize System Performance (`performance-optimization`) | `CREATE_SUGGESTIONS` | 延迟/吞吐/内存瓶颈指标 |
| | Harden Application Security (`security-hardening`) | `CREATE_SUGGESTIONS` | 漏洞与权限边界指标 |
| 项目级 Core-Objective Loops | 按新工作区接入的具体业务项目按需创建 | 默认 `CREATE_ASSETS`（特定项目若需人工把关可设为 `CREATE_SUGGESTIONS`） | 围绕项目核心交付目标设定 1–3 个可重复测量指标 |

### 2. 自动化全仓巡检调度器（Automated Workspace Patrol Scheduler）

在新工作区通过独立常驻后台任务会话托管以下调度闭环：

- **定时与事件触发**：每 6 小时扫描一次（Cron：`0 */6 * * * UTC`）。有活跃 Coding Task 时跳过并挂载完成事件触发器；空闲时回读最新 `skills/full-audit-and-e2e.md`，比对最新活跃分支 / 唯一 Open PR Head SHA 与已审计 SHA 账本（含连续 `CLEAN` 计数）。仅当当前 SHA 已记录满连续 2 轮 `CLEAN` 时，常规 6 小时巡检才跳过未变更 SHA；活跃收敛闭环中严禁跳过。
- **防体验走查饥饿**：跟踪因连续开发波次被跳过的仓库，在阶段性里程碑或每 N 个波次强制触发一次冷启动真实人类用户走查（含真实生态高复杂度输入、开箱即用就绪度与 6 点人类可用性摩擦报告）。
- **闭环动作**：严格按 `full-audit-and-e2e` 与三条第一性原理执行审计、指标记录、仅修 `P0`/`P1` 去重派发（含单仓单合并 PR 预检、`Attack the Premise` + `Sibling Sweep`、双席 CR、本地验证与 `stitch-delivery-gate verify` `GATE_PASS`），并在 PR 合入 `main` 前持续零锚点复审直至连续 2 轮 `CLEAN`。仅实际执行了审计时汇报摘要，无新提交且均已满连续 2 轮 `CLEAN` 时静默。

## 四、跨仓库实战硬规范（全局通用）

- **强制 3-OS GitHub Actions CI 矩阵标准**：所有业务仓库 CI 工作流须配置 3-OS 矩阵（`ubuntu-latest`、`macos-latest`、`windows-latest`，`fail-fast: false`），覆盖可移植 build、lint、typecheck、单元/集成测试与冷启动/E2E，并落实跨平台 Runner 要求：
  - 统一显式声明 `shell: bash`；
  - SHA-256 仓库禁用 `actions/checkout@v4`，改用原生 `git clone --depth 1 --branch "$BRANCH"`（或 `git init --object-format=sha256` + `git config core.autocrlf false` + `git fetch`）配合最小只读权限；
  - Playwright 系统依赖 `--with-deps` 仅在 Linux 启用（`runner.os == 'Linux'`）；
  - Linux 容器专用的 `docker` / `services: postgres` 任务保留在 `ubuntu-latest`；
  - **保留本地快速合并基准**：3-OS CI 矩阵用于跨平台持续回归，不改变“沙盒本地验证 + 双席 CR + `stitch-delivery-gate`”的快速合并基准（不等待远程 CI）。
- **`>= 2` 次复发缺陷升格 L1/L2 静态门禁与可执行 `gates/` 体系**：任何复发 `>= 2` 次的同类缺陷必须升格为沙盒本地可执行的 L1/L2 静态门禁（ESLint / TypeScript / AST / `check:lines` 单文件 `<= 500` 行冻结棘轮），报错消息统一采用 `[banned] + [replacement] + [example path]` 格式（具体历史禁用项见顶部第一性原理括注，不再重复枚举）。新工作区与业务仓库直接接入或镜像本仓库 [`gates/`](./gates/README.md) 零依赖可执行门禁模块（`gates/eslint-stitch-rules.mjs`、`gates/check-hygiene.mjs`、`gates/check-lines.mjs`、`gates/check-failure-not-verdict.mjs`）及 `.githooks/pre-commit` + `.githooks/pre-push`（拦截直推 `main` 并在提交/推送前自动执行 `--self-test`、静态门禁与测试），用 L1/L2 确定性门禁替代纯文字约束。
- **双向 AI 安全与引用接地（Bidirectional AI Safety & Citation Grounding）**：外部 LLM 交互强制输入 Nonce 围栏（input nonce-fencing）+ 输出感染守卫（output infection guard）+ 无引用声明自动降级人工审核（uncited-claim automatic demotion to human review）；发往外部 LLM 前须经可逆内存 `Pseudonymizer` 脱敏；对受限标识符（`snake_case`/CLI 参数/文件名）执行注入扫描。
- **写时授权卡点与受控撤销（Write-Time Authorization Chokepoint & Governed Undo）**：在持久化写入/外发派发时刻重新评估 kill-switch、策略与已获授权（earned grant），严禁信任过期前置检查，DB 不可读一律 fail-closed；受控撤销须具备原子 DB 认领（atomic DB claim）、职责分离（separation of duties）与真实回读核验（real readback verification）。
- **诚实溯源与零状态开箱诊断（Honest Provenance & Zero-State Onboarding）**：合成数据使用显式 `is_synthetic` 溯源列（禁用标签字符串约定）；未测量指标返回 `null` + `provenance`（严禁填 `0`）；通过 `gates/check-failure-not-verdict.mjs` 静态门禁禁止 `catch` 块将失败渲染为 `"healthy"`/`"clean"`/`"ok"` 结论；提供 `doctor --bundle`（真实依赖探测 + 凭据脱敏诊断包）。
- **门禁自测与评分完整性（Gate Self-Test & Grading Integrity）**：每个静态/CI 门禁脚本必须支持 `--self-test`（在扫仓前证明对已知坏样本报错、对已知好样本放行）；触发 `push` 至 `main` 的工作流严禁无条件设置 `cancel-in-progress: true`，且必需检查步骤严禁通过 `|| true` 或 `continue-on-error: true` 静默跳过核心断言（由 `gates/check-ci-policy.mjs` 的 `grading-integrity` 检查强制执行）。
- **强制统一 `verify:all` 与零跳过全量 E2E（Mandatory Unified `verify:all` & Zero-Skip Full E2E）**：每个业务/应用仓库必须在 `package.json` 定义单一 `verify:all` 脚本（由 `gates/check-hygiene.mjs --mode=app` 强制校验），依次执行全部静态门禁（`check:lines`、`check:hygiene`、`lint`、`format:check`、`typecheck`、`build`、门禁 `--self-test`）+ 全部单元/集成/DB 测试套件 + 全部已提交 Playwright/CLI E2E 套件 + `verify:coldstart`。多波次交接、PR 转 Ready 与合并严禁跳过既有 E2E 套件或只运行新增测试。
- **波次交接与转正前强制 `stitch-delivery-gate` 记录与核验（Mandatory `stitch-delivery-gate` Recording & Verification Before Handoff / Ready）**：每个 PR 波次在向下一波次交接、转 Ready 或合并前，必须针对当前精确冻结 `<owner/repo>@<head_sha>` 实际执行 `/home/stitch/.local/bin/stitch-delivery-gate record` 写入全部 5 项检查（`tests`、`e2e`、`coldstart`、`seat_evidence`、`seat_ontology`）并核验 `stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha>` 输出 `GATE_PASS`（不可跳过或仅口头声明）。
- **零锚点安全加固兼容性核查（Zero-Anchor Security-Hardening Compatibility Check）**：凡收紧安全、鉴权、摘要绑定（digest binding）或溯源规则的 PR，零锚点本体席（Zero-Anchor Ontology Seat）必须显式核验所有既有真实 UI 面板、API 调用方与已提交 E2E 旅程仍保持兼容（或已在同一 PR 中同步更新），严禁仅验证攻击被拦截而放行静默回归。
- **单仓单合并 PR**：最多 1 个面向 `main` 的 open PR，严禁堆叠 PR 或特征分支 `base_branch`，派发前先查 `gh pr list --state open`，冗余 Draft PR 自主关闭。
- **勿将纯规范参考仓（如 `lurenyi4/triad-delivery`）接入业务仓库列表**：避免巡检误报缺少 Playwright E2E 拉低指标。

### AI-Native 软件与混合控制面架构及 UX 标准（AI-Native Software & Hybrid Control Plane）

- **核心前提与两大反模式（Core Premise & Two Anti-Patterns）**：
  - AI-Native 软件将**人类意图（输入）**、**概率推理（编译器/规划器）**、**确定性系统内核（执行底座）**与**自适应混合控制面（UI + 直接操纵）**耦合为一体。
  - 严禁滑向两类极端反模式：(1) **传统软件 + AI 侧边栏**（拿掉 AI 后应用仍原封不动）；(2) **纯聊天套壳（Chat-Wrapper）**（把空间微调、批量对比与精确状态控制硬塞进对话流，违背人机带宽规律）。
- **五大架构支柱（Five Architectural Pillars）**：
  1. **意图优先 + 双向混合控制面（Intent-First + Bidirectional Hybrid Control Plane）**：自然语言将目标与约束编译为结构化计划/预览（`Preview / Diff`），以直接操纵控件呈现；用户在 UI 控件上的手动修改**必须**作为结构化上下文回写给 AI（UI-to-context writeback），确保 AI 永不猜测或静默覆盖人工编辑；用受控的原子化按需 UI 组件替代臃肿的静态设置页，并将 AI 推理与工具调用日志隔离进可展开的审计抽屉（audit drawer）。
  2. **状态、溯源与三层记忆——单一真值源（State, Provenance & 3-Layer Memory / Shared Ground Truth）**：将溯源（`actor`、`intent`、`source evidence`、`timestamp`、`Diff/Rollback`）作为一等公民；建立三层记忆——**工作上下文（Working Context）**、**情景轨迹（Episodic Trace，供可回放审计与评测）**、以及**人工策展的持久记忆（Durable Memory，区分用户显式声明与系统推断规则并具备冲突消解机制）**；人类 UI 与 AI 读取状态共享同一份真值源（配合敏感字段脱敏、折叠上下文及无头 CLI/MCP 入口）。
  3. **概率规划器 + 确定性护栏（Probabilistic Planner + Deterministic Guardrails）**：严禁用 Prompt 强制执行权限校验、Schema 约束、状态机跃迁或外部写入；构建**即便没有 AI 也安全**的确定性内核，配合异步优先、可恢复（async-first resumable）运行时以及在向用户呈现结果前的内部自检闭环。
  4. **校准自治与诚实归因（Calibrated Autonomy & Honest Attribution）**：按风险与可逆性分级门禁——可逆步骤自动执行并提供撤销（undo）；不可逆、高成本或外部变更一律挂起至**影响与证据决策卡（Impact & Evidence Decision Card）**待确认；执行诚实失败归因（区分模型能力边界 vs. 外部配额/网络故障 vs. 本地前置条件缺失）并提供直达恢复动作，同时严格隔离不可信数据与控制指令。
  5. **评测驱动演进飞轮（Eval-Driven Evolution Flywheel）**：可回放轨迹（replayable traces）→ 回归评测（regression evals）；人类纠偏一次 → 写入记忆；同类缺陷复发 `>= 2` 次 → 升格为确定性静态门禁 / 测试 / 安全默认值。
- **冷启动五步构建法（Five-Step Cold-Start Build Method）**：
  1. **定义核心对象与最终交付物**（而非先画菜单或页面树）。
  2. **构建脱离 AI 亦安全的确定性内核**（Schema、权限、状态跃迁与外部写入护栏）。
  3. **设计上下文感知、三层记忆与 UI-to-Context 双向回写**（共享单一真值源 + 脱敏与 CLI/MCP 入口）。
  4. **构建统一意图入口与按需混合决策/预览界面**（渐进式 Lite vs. Full Workbench、草稿/光标/焦点保持、`prefers-reduced-motion` 无障碍支持）。
  5. **接通冷启动零状态自检与诚实归因/恢复路径**（开箱即用校验、失败分类归因与一键恢复）。

## 五、新工作区一键迁移操作清单

### 第 1 步：初始化工作区基础连接与权限预检

- 仅连接业务 GitHub 仓库（勿连接 `lurenyi4/triad-delivery`），默认基础分支覆盖（`base_branch`）保持为空（直指 `main`）。
- **GitHub App 权限预检**：确认拥有创建/更新/关闭 Draft PR 与转正权限；启用自动合并时确认拥有向 `main` 合并权限且分支保护不阻塞在远程 CI 上。
- 7 个内置改良模板 Loop 均设为 `CREATE_SUGGESTIONS`。

### 第 2 步：一键导入全局偏好与跨仓库主题规范（直接复制发给新工作区 Stitch）

**Prompt 1（写入三条第一性原理 + 全局置顶偏好 + 跨仓库规范与目标交付协议）**：

```text
请完成以下两项全局配置写入：

A. 写入三条核心第一性原理与 11 条全局置顶偏好（始终生效，全部标注为用户直接要求）：

【三条核心第一性原理】
1. 契约同源与反闭环自证 (Contract Single-Source & Anti-Circular-Proof)：
   禁止闭环自证与自建子集：凡涉及第三方 SDK、外部协议或生态格式，必须以官方源码/一手规范或真实完整样本作为唯一契约基准（优先直接复用官方注册表与原语，禁止手写硬编码子集）；严禁由作者自编一套简化 Mock 既当实现边界又当验收测试。（历史避坑提示：如禁止手写外部协议/格式子集、用极简自编 Mock 替代真实第三方生态高复杂度样本、禁用未校验的 response.json() 强转或 fetch redirect: "error"、禁止透传原始 ctx.payload，自建前优先复用官方注册表与原语。）
2. 可证伪性原则 (Falsifiability Principle)：
   测试必须能被真实缺陷证伪：测试的输入复杂度、时间跨度与入口路径必须足以触发真实故障；任何通过裁剪输入、缩减尺度、预同步状态或跳过真实入口来让测试变绿的做法，一律视同未验证（NOT_VERIFIED）。（历史避坑提示：如严禁缩减时间跨度仅测 0.1 年/极小 tick、校验前篡改或预同步历史账本/状态、注入内部状态/Token 或直跳深层子路由跳过真实入口、将核心主路径超时/缺依赖塞入 Not checked: 脚注带病通过，以及必须覆盖 0/false/falsy、空或畸形响应、既有冲突、长跨度时间尺度与账本守恒等确定性负例/边界反例。）
3. 合并前零锚点核查 (Pre-Merge Zero-Anchor Audit)：
   高风险改动与外部集成的零锚点全链路核查应在 PR 合并进 main 之前完成，而不是先合并后再补巡检。（历史避坑提示：如 PR 达到 GATE_PASS 后须在合入 main 前立即于当前 PR Head 持续执行零锚点全仓复审直至连续 2 轮 CLEAN，大仓须分片并行覆盖并附覆盖率清单且审前全局 grep 高危不变量符号。）

【11 条全局置顶偏好】
1. 所有技术与架构决策均自主决定并推进（"能自己决策的就别找我"），仅重大产品方向或外部不可逆契约请示用户。
2. 不等待、不依赖远程 GitHub Actions CI/CD，以沙盒全量本地验证（通过仓库单一 verify:all 执行全部静态门禁与 --self-test、构建、Lint/棘轮、类型检查、遵循可证伪性原则的全量单元/集成/DB 与确定性负例测试、全量已提交 Playwright/CLI E2E、仓库级 verify:coldstart 隔离生产冷启动冒烟校验健康 200/静态入口 200/未鉴权保护接口 401；多波次交接/转 Ready/合并严禁跳过既有 E2E 或只跑新增测试）+ 双席 CR（实现与证据席 + 独立空白上下文本体席，含设计文档到用户入口 Spec-to-Entrypoint Wiring Check 及安全加固兼容性核查——收紧安全/鉴权/摘要绑定/溯源规则时须核验既有真实 UI 面板、API 调用方与已提交 E2E 旅程仍兼容或同 PR 同步更新，驳回违反三条第一性原理的 PR）+ /home/stitch/.local/bin/stitch-delivery-gate（每个 PR 波次在交接或转 Ready/合并前必须实际执行 record 写入 tests/e2e/coldstart/seat_evidence/seat_ontology 全部 5 项到精确冻结 <owner/repo>@<head_sha> 并校验 verify 输出 GATE_PASS，新提交自动失效须重跑）作为权威准入与合并门禁；仅当 GATE_PASS 且完成合并前零锚点核查后，才转为 Ready 并在权限允许时直接合并至 main（显式要求人工合并时保持 Ready）。各仓仍遵循 3-OS CI 矩阵标准，但不改变本地快速合并基准。
3. 按 Loop 类型区分自治级别：核心目标类与 Full-Repo Correctness Audit & E2E Acceptance 设为 CREATE_ASSETS；7 个改良/优化/审计模板（Code Health、CI/CD、Performance、Product Excellence、Web Accessibility、Competitor Parity、Security Hardening）设为 CREATE_SUGGESTIONS。全仓审计执行持续收敛闭环（大仓分片并行审计+覆盖率清单+审前高危不变量符号全局 grep -> 修复强制 Attack the Premise + 全仓 Sibling Sweep -> 双席 CR -> 沙盒全量本地验证 -> stitch-delivery-gate verify GATE_PASS -> 合并前零锚点复审直至连续 2 轮 CLEAN）；仅修已证实 Critical/Major（P0/P1），显式跳过 Minor（P2/P3），但人类可用性红线（含首次打开核心配置为空/不可用、无默认预设或核心入口不可发现）与目标对齐核心体验平权缺口（目标明确点名的对标系统核心日常工作流“已导入/已配置但不生效”或“无用户可发现入口”）均定级/升格为 P1 (Major)；任何复发 >= 2 次的同类缺陷必须升格为自动化 L1/L2 静态门禁。
4. 所有 Loop 巡检与指标度量必须针对最新活跃分支或仓库唯一面向 main 的 Open PR Head，严禁只查 main。
5. 所有 Loop 仅在目标仓库空闲（无活跃编码任务）时检查，忙碌则挂载完成事件触发器；若连续开发波次导致体验类 Loop 反复跳过，须在阶段性里程碑或每 N 个波次强制触发一次冷启动真实人类用户走查（防体验走查饥饿）。
6. 含 UI/HTTP 流程项目须持久化 Playwright E2E 资产（非 UI/CLI 项目须有真实 CLI E2E）并提供仓库级 verify:coldstart；除自动化 Specs 外，必须派发无历史上下文子 Agent 从零状态真实入口走完完整核心业务旅程（含至少 1 个真实复杂度的第三方生态输入、首次打开开箱即用就绪度核查与 6 点人类可用性摩擦核查报告：1.首眼可读性无文档自明 / 2.文案与术语卫生 / 3.流程顺畅度 / 4.防误操作护栏与反馈 / 5.变更后 UI 状态即时同步 / 6.桌面 1280x800 与移动 390x844 布局舒适度，1–6 点阻塞项及首开不可用均定级 P1）；前端 UI/UX 一律按绿地原则优化重构。
7. 单仓单合并 PR（Single Consolidated PR per Repository targeting main）：任何仓库最多 1 个直接面向 main 的 open PR，严禁堆叠 PR、特性分支 base_branch 或并行第二 PR；调用 start_coding_task 前先执行 gh pr list --state open，已有 open PR 则通过 send_task_message 或原分支串行续接整合，仅 0 个 open PR 时新建面向 main 的 Draft PR；意外多 PR 须整合为 1 个并自主关闭冗余 Draft PR。
8. 所有项目默认按绿地/新项目处理，允许大段删改重构，不留沉没成本或向后兼容垫片。
9. 不因前序 PR 未合入 main 而阻塞后续波次，但严禁另开并行 PR，直接在该唯一 open PR 分支串行续接整合。
10. 阶段性或未验收工作保持唯一 PR 为 Draft，自主关闭冗余/过期 Draft PR；完成全量验证、双席 CR、GATE_PASS 与合并前零锚点核查后再转 Ready 并按第 2 条合并至 main。
11. 日常问答、需求澄清、调研分析与非代码类复杂交付遵循 topics/diamond-delivery-spec.md（来自 diamond-delivery.md 的 # 钻石 · 目标交付 第 0–7 节）；代码 PR 与全仓巡检叠加 full-audit-and-e2e 与 stitch-delivery-gate。

B. 写入跨仓库通用主题记忆与目标交付协议：

- 3-OS GitHub Actions CI 矩阵标准：所有业务仓库 CI 配置 ubuntu-latest、macos-latest、windows-latest（fail-fast: false），显式声明 shell: bash；SHA-256 仓库禁用 actions/checkout@v4，改用原生 git clone 或 git init --object-format=sha256 + git config core.autocrlf false + git fetch；Playwright --with-deps 仅在 runner.os == 'Linux' 启用；Linux 容器专用 docker / services: postgres 保留在 ubuntu-latest；保持本地沙盒验证 + 双席 CR + stitch-delivery-gate 作为快速合并基准。
- 复发 >= 2 次同类缺陷自动升格 L1/L2 静态门禁（ESLint / TypeScript / AST / check:lines 单文件 <= 500 行冻结棘轮），报错统一采用 [banned] + [replacement] + [example path] 格式。
- 业务仓库必须在 package.json 定义单一 verify:all 脚本（由 check-hygiene --mode=app 强制校验）串联全部静态门禁/--self-test/全量单测与 DB 测试/全量已提交 Playwright 或 CLI E2E/verify:coldstart，多波次交接与转 Ready/合并严禁跳过既有 E2E；每个 PR 波次交接及转正/合并前必须实际执行 /home/stitch/.local/bin/stitch-delivery-gate record（全部 5 项）并核验 verify 输出 GATE_PASS；安全/鉴权/摘要绑定/溯源加固 PR 须由零锚点本体席核验既有真实 UI 面板、API 调用方与已提交 E2E 兼容性。
- AI-Native 软件与混合控制面标准：耦合人类意图、概率规划器、确定性内核与自适应混合控制面（避免“传统软件 + AI 侧边栏”与“纯聊天套壳”反模式）；落实五大支柱（意图优先 + UI-to-context 双向回写与按需原子控件/审计抽屉；状态/一等溯源/三层记忆共享单一真值源 + CLI/MCP 入口；概率规划 + 无 AI 亦安全的确定性护栏与异步可恢复自检；按风险与可逆性校准自治 + Impact & Evidence Decision Card + 诚实失败归因与不可信数据隔离；可回放轨迹 -> 回归评测、一次纠偏 -> 记忆、>=2 次复发 -> 静态门禁/测试/默认值）与冷启动五步构建法（核心对象 -> 确定性内核 -> 上下文/三层记忆/UI 回写 -> 统一意图入口与渐进 Lite/Full Workbench + 草稿/光标/焦点保持 + prefers-reduced-motion -> 零状态自检与诚实归因恢复）。
- 将 Stitch-loops 根目录 diamond-delivery.md 原文（添加标准 YAML description frontmatter，逐字保留第 0–7 节）保存至 topics/diamond-delivery-spec.md。
```

> 发送 Prompt 1 时，请将同仓库根目录 `diamond-delivery.md` 的完整原文一并附在消息末尾（或直接让新工作区 Stitch 从 `Stitch-loops` 读取）。

### 第 3 步：创建全仓审计 Loop、指标与 `full-audit-and-e2e` 自定义 Skill

**Prompt 2（创建 Loop、3 项指标并立即绑定 `full-audit-and-e2e` Skill）**：

```text
请帮我创建一个新的 Loop，并绑定自定义 Skill：

1. 创建 Loop：

Title: Full-Repo Correctness Audit & E2E Acceptance
Autonomy Level: CREATE_ASSETS
Objective: Ensure end-to-end correctness, cross-file data-flow integrity, L1/L2/L3 hard-gate enforcement, and polished greenfield UX across all connected workspace repositories through unbiased zero-anchor full-repo audits, falsifiable local/Playwright/coldstart verification, and SHA-bound stitch-delivery-gate governance.
Description: Enforce the Three First-Principles—(1) Contract Single-Source & Anti-Circular-Proof, (2) Falsifiability Principle, and (3) Pre-Merge Zero-Anchor Audit—via sharded parallel zero-anchor full-repo static & ontology audits (with Coverage Manifests and upfront invariant symbol sweeps), continuous P0/P1-only remediation (mandating Attack the Premise + repo-wide Sibling Sweep in every P0/P1 dispatch, explicitly skipping Minor/P2/P3 while escalating Human Usability Redline and Goal-Alignment core-experience parity gaps to P1), Two-Seat Code Review, no-shortcut blank-context real-human-user E2E walkthroughs with realistic third-party ecosystem inputs and 6-Point Human Usability Friction Reports, repo-level verify:coldstart, >= 2x recurring defect promotion to L1/L2 static gates, Single Consolidated PR per repo targeting main, and SHA-bound stitch-delivery-gate (GATE_PASS <owner/repo>@<head_sha> checks=5/5) followed by pre-merge zero-anchor re-audits until 2 consecutive CLEAN rounds. Only audit idle repos at their latest active branch/PR head.

2. 为该 Loop 创建以下 3 个指标（创建后立即按当前已连接仓库实测并记录首点）：

- persisted-playwright-e2e-coverage：显示名 Idle repos with passing Playwright E2E suites，单位 %，方向 UP，目标 100
  Description: Percentage of idle connected workspace repositories that have a persisted Playwright E2E test suite passing in a real environment at their latest active branch or open PR head.
  Method: For each connected workspace repository with no active coding tasks, check out its latest open PR head (or default branch if no open PRs exist). Count repositories with a committed Playwright E2E test suite that runs and passes cleanly in the sandbox, divide by total idle repositories, and multiply by 100.
- automated-test-pass-rate：显示名 Automated unit and E2E test pass rate，单位 %，方向 UP，目标 100
  Description: Pass rate across all committed automated unit, integration, and Playwright E2E tests executed on idle connected repositories at their latest active branch or open PR head.
  Method: Across all idle connected workspace repositories at their latest open PR head (or default branch), install dependencies, build if required, and run committed unit/integration suites plus persisted Playwright E2E suites. Compute (total passed tests / total executed tests) * 100.
- live-runtime-ui-error-count：显示名 Live web UI runtime and network errors，无单位，方向 DOWN，目标 0
  Description: Total uncaught page errors, browser console errors, and unexpected HTTP >=400 API responses observed while exercising live web apps across idle repositories at desktop (1280x800) and mobile (390x844) viewports.
  Method: Boot each idle repository web app at its latest open PR head (or default branch) in a clean sandbox environment and exercise primary routes and interactive flows at 1280x800 and 390x844 with Playwright. Sum all uncaught page errors, console errors, and unexpected HTTP >=400 responses across audited apps.

3. 创建并绑定自定义 Skill full-audit-and-e2e：请将下方「附录 A」的完整 Skill 正文创建为工作区 Skill full-audit-and-e2e（我已确认完整正文，请直接保存，无需再次向我确认），自动把刚创建的 Loop ID 替换填入 metadata.goals 以及正文第 1.1 节的 <Goal ID> 占位符中，并同时在工作区文件系统同步保存一份 skills/full-audit-and-e2e.md 以便巡检任务读取最新版本。
```

> 发送 Prompt 2 时，请将下方「附录 A」完整代码块一并附在消息末尾。

### 第 4 步：启动自动化巡检调度器

**Prompt 3（启动独立后台巡检调度任务）**：

```text
请创建一个独立的常驻后台任务会话（作为本工作区的 Automated Workspace Patrol Scheduler），并执行以下配置：

1. 注册每 6 小时运行一次的定时触发器（0 */6 * * * UTC）。
2. 每次定时或事件唤醒时，检查所有已连接业务仓库、活跃编码任务及触发器：忙碌仓跳过并挂载编码任务完成事件触发器；同时跟踪连续开发波次跳过计数，在阶段性里程碑或每 N 个波次强制触发一次冷启动真实人类用户走查（含真实生态高复杂度输入、开箱即用就绪度与 6 点人类可用性摩擦核查，防体验走查饥饿）。
3. 对空闲且满足以下任一条件的仓库执行 full-audit-and-e2e（先确认读取最新 skills/full-audit-and-e2e.md）并记录 3 项指标：(a) 最新活跃分支 / 唯一 Open PR Head SHA 有新提交；(b) 处于活跃收敛闭环中或当前 PR Head SHA 尚未满连续 2 轮零锚点全仓复审 CLEAN（0 Critical / 0 Major 且覆盖率清单未扫核心模块为空；仅满连续 2 轮 CLEAN 后常规 6 小时巡检才跳过未变更 SHA）。全流程严格落实三条第一性原理（契约同源与反闭环自证、可证伪性原则、合并前零锚点核查）、大仓分片覆盖+审前不变量全局 grep、零跳步冷启动真实用户走查+6 点人类可用性摩擦报告、verify:coldstart、桌面 1280x800 与移动 390x844 截屏 0 报错及 L1/L2 门禁核查。
4. 审计后更新 Loop Insights 与已审计 SHA 账本；仅针对已证实 Critical/Major（P0/P1，含人类可用性红线与目标对齐核心体验平权升格）去重派发修复（显式跳过 Minor/P2/P3），强制单仓单合并 PR（派发前先查 gh pr list --state open，严禁堆叠或并行第二 PR，冗余 Draft PR 自主关闭）、每条 P0/P1 指令强制 Attack the Premise + 全仓 Sibling Sweep、Class A/B/C 熔断与复发 >= 2 次升格 L1/L2 静态门禁；不等待远程 GitHub Actions CI，通过沙盒全量本地验证、双席 CR、/home/stitch/.local/bin/stitch-delivery-gate verify（GATE_PASS <owner/repo>@<head_sha> checks=5/5）及合并前连续 2 轮零锚点全仓 CLEAN 后再转 Ready 并合并至 main。
5. 仅实际执行了审计或复审时向本对话汇报摘要；若所有空闲仓库均无新提交且已满连续 2 轮 CLEAN，保持静默。
```

## 附录 A：`full-audit-and-e2e` Stitch Loop 运行时 Skill 定义原文（供第 3 步 Prompt 2 附在末尾使用）

> 注：以下为 Stitch Loop 运行时 Skill 定义原文，包含供 Stitch 运行时使用的指令与占位符，直接随 Prompt 2 一并粘贴给新工作区 Stitch 即可。

```markdown
---
name: full-audit-and-e2e
description: Use when running unbiased full-repo correctness and ontology audits without anchoring on pre-baked checklists or prior review biases (while still measuring the Loop's own priority metrics), verifying end-to-end flows with Playwright, building reusable E2E test assets, or redesigning frontend UX under greenfield rules.
metadata:
  goals:
    - <替换为新工作区 Full-Repo Correctness Audit & E2E Acceptance 的 Goal ID>
---

# Full-Repo Correctness, Ontology Audit & E2E Acceptance

> **Companion Spec & Division of Labor**: Daily Q&A, requirement clarification, research, and non-code complex deliveries follow `~/memory/default/topics/diamond-delivery-spec.md` (imported from `diamond-delivery.md` in `Stitch-loops`, `# 钻石 · 目标交付`); code PR acceptance and full-repo patrols layer `full-audit-and-e2e` + `stitch-delivery-gate` on top without duplicating generic seats when a dedicated protocol already applies.

## Three First-Principles (Governing All Sections)

1. **Contract Single-Source & Anti-Circular-Proof (契约同源与反闭环自证)**:
   > Ban circular self-proof and hand-rolled subsets: whenever third-party SDKs, external protocols, or ecosystem formats are involved, use official source code/primary specs or complete real-world samples as the sole contract baseline (prefer reusing official registries and primitives directly; ban hand-coded hardcoded subsets); strictly forbid authoring a simplified mock that serves as both the implementation boundary and the acceptance test.
   *(Historical pitfall hints: e.g., never hand-code external protocol/format subsets, substitute minimal self-authored mocks for realistic high-complexity third-party ecosystem inputs, use unvalidated `response.json()` casts or `fetch(..., { redirect: "error" })`, or pass raw `ctx.payload` straight through; prefer official registries and primitives before building custom infra.)*

2. **Falsifiability Principle (可证伪性原则)**:
   > Tests must be falsifiable by real defects: test input complexity, time horizons, and entry paths must be sufficient to trigger real failures; any practice that turns tests green by trimming inputs, shrinking scales, pre-syncing state, or skipping real entrypoints is unconditionally treated as unverified (`NOT_VERIFIED`).
   *(Historical pitfall hints: e.g., never shrink time horizons to `0.1` years/tiny ticks, mutate or pre-sync historical ledgers/state before assertions, inject internal state/tokens or jump to deep sub-routes to skip real entrypoints, or tuck core-path timeouts/missing deps into a `Not checked:` footnote; deterministic negative/boundary tests must cover `0`/`false`/falsy, empty/malformed responses, existing collisions, long-timescale horizons, and ledger/conservation invariants.)*

3. **Pre-Merge Zero-Anchor Audit (合并前零锚点核查)**:
   > Zero-anchor full-chain verification for high-risk changes and external integrations must be completed before merging the PR into `main`, rather than merging first and running catch-up patrols afterward.
   *(Historical pitfall hints: e.g., after `GATE_PASS`, immediately run fresh zero-anchor full-repo re-audits on the PR head before merging into `main` until 2 consecutive `CLEAN` rounds pass; shard large repos with an explicit Coverage Manifest and run upfront invariant symbol sweeps rather than merging first and relying on a later 6h patrol.)*

## 1. Execution Model, Idle-Only & Repo Mode

1. **Role Separation, Single Consolidated PR & Delivery Gate**:
   - **Patrol / Loop Sessions (`tasks/loop/...`)**: Strictly read-only on repositories (`clone_repository`, `gh_read_only`). Output Loop insights, solutions, and metric points via `system-workflow`. Respect Loop autonomy: `CREATE_SUGGESTIONS` for improvement/audit templates; `CREATE_ASSETS` for core-objective Loops and `<Goal ID>` (check active tasks and `~/memory/default/tasks/` first to avoid duplicates).
   - **Coding Task Sessions (`tasks/<id>`)**: Never edit, revert, or commit `/tmp/repos/` directly. Encode engineering, E2E, UX, L1/L2 static gate, and hygiene requirements from §2, §5, and §6 into `start_coding_task` / `send_task_message` prompts, and **mandate `Attack the Premise` + repo-wide `Sibling Sweep` in every P0/P1 dispatch** so all same-pattern sibling call sites across the repo are fixed in one pass.
   - **Single Consolidated PR per Repository targeting `main` (Pre-Dispatch Open-PR Check)**: Enforce **at most 1 open PR per repository targeting `main`** at any time—ban stacked PRs targeting feature branches, ban setting workspace `base_branch` to a feature branch, and ban opening a second parallel PR. Before calling `start_coding_task`, **MUST** run `gh pr list --state open`: if an open PR targeting `main` exists, **forbid opening a new PR** and continue on that sole PR branch (via `send_task_message` or branch continuation); only open a new **Draft PR** targeting `main` when the repository has **`0` open PRs**. Avoid concurrent coding tasks on the same repository; if multiple open PRs accidentally appear, consolidate them into 1 PR targeting `main` and autonomously close redundant, stale, or superseded Draft PRs. Keep the sole PR in **Draft** while staged or unverified.
   - **Local Verification, Two-Seat CR & SHA-Bound Delivery Gate (`/home/stitch/.local/bin/stitch-delivery-gate`)**: Do **not** wait for or rely on remote GitHub Actions CI/CD as an admission or merge gate. Use **full local sandbox verification** via the repository's mandatory single `verify:all` entrypoint (all static gates + `--self-test`, build, lint/`check:lines` ratchet, typecheck, ALL unit/integration/DB + falsifiable deterministic negative/boundary tests, ALL committed Playwright/CLI E2E suites, and repo-level `verify:coldstart`; skipping existing E2E suites or running only newly added tests is strictly forbidden) + **Two-Seat Code Review** (Evidence/Implementation Seat + isolated blank-context Ontology & Truth-Grounding Seat, inspecting `get_pull_request_description`, `get_pull_request_diff`, and `list_pr_review_comments`; when authoritative design docs exist and changes touch user-facing surfaces, the Ontology Seat must run a **Spec-to-Entrypoint Wiring Check** and verify legacy stubs are removed; whenever a PR tightens security, authorization, digest binding, or provenance rules, the Ontology Seat must also run a **Security-Hardening Compatibility Check** verifying all existing real UI panels, API callers, and committed E2E journeys remain compatible or are updated in the same PR; reject any PR violating the Three First-Principles). Every PR wave MUST actually execute `/home/stitch/.local/bin/stitch-delivery-gate record` for all 5 checks (`tests`, `e2e`, `coldstart`, `seat_evidence`, `seat_ontology` = `PASS`) on the exact frozen `<owner/repo>@<head_sha>` and verify `stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha>` outputs `GATE_PASS <owner/repo>@<head_sha> checks=5/5` before handing off to the next wave or marking Ready/merging (any new commit auto-invalidates prior SHA approvals). Only after `GATE_PASS` and **Pre-Merge Zero-Anchor Audit** converges may the PR be marked **Ready for review** and merged directly into `main` when permissions allow (or left Ready when explicit human merge is requested). Business repo GitHub Actions CI must still maintain the mandatory **3-OS CI matrix** (`ubuntu-latest`, `macos-latest`, `windows-latest`, `fail-fast: false`, `shell: bash`, SHA-256 `git config core.autocrlf false` without `actions/checkout@v4`, Linux-only Playwright `--with-deps` via `runner.os == 'Linux'`, and `ubuntu-latest` for Linux-container `docker`/`services: postgres` jobs), while local verification + Two-Seat CR + `stitch-delivery-gate` remain the fast merge basis.
2. **Idle-Only, Anti-Starvation & Latest-Branch Resolution**:
   - Check `list_tasks(filter='state = "ACTIVE"')` first. If an active coding task targets the repo, register `create_trigger(event={"type": "task_completed", "task_id": ...})` (targeting `target_session_tag="tasks/YYYYMMDD-..."` or `spawn_fresh_session=true` inside ephemeral loop runs) and defer until idle (`complete_insight_run(incomplete_reason=...)`).
   - **Anti-Starvation**: If continuous development waves repeatedly skip experience-oriented Loops, forcibly trigger a cold-start real-human-user walkthrough (§5) at phase milestones or every N waves.
   - When idle, resolve the latest active branch or sole open PR head targeting `main` via `gh_read_only` (consolidating any accidental stacked/multiple open PRs first) and clone `branch=<head_branch>`. Only skip unchanged SHAs on routine 6h patrols once `>= 2` consecutive `CLEAN` zero-anchor full-repo re-audits are recorded for that SHA; never skip during an active convergence cycle.
3. **Decoupled `repo_mode` (`greenfield` vs `brownfield`)**:
   - Default all projects to `greenfield` (optimal from-scratch design, no backward-compatibility shims); apply `brownfield` minimal-change rules only to explicitly designated legacy production backends/APIs. Frontend UI/UX **always** applies greenfield redesign rules.
4. **Continuous Convergence (`2 Consecutive CLEAN Rounds`) & Strict `P0`/`P1` Fix-Only Scope**:
   - Execute **Full-Repo Audit -> Fix -> Two-Seat CR -> Full Local Verification -> SHA-bound `stitch-delivery-gate verify` (`GATE_PASS <owner/repo>@<head_sha> checks=5/5`) -> Pre-Merge Zero-Anchor Re-Audit on PR head until `2` consecutive `CLEAN` rounds (`0 Critical / 0 Major` and `0` unscanned core modules)**. Never pause for manual merge or skip unchanged SHAs after `GATE_PASS` before completing 2 consecutive `CLEAN` rounds.
   - **Fix ONLY confirmed `Critical`/`Major` (`P0`/`P1`) issues**; explicitly skip `Minor` (`P2`/`P3`) items (optional backlog only, never blocking convergence or triggering patches). Escalate to **`P1 (Major)`**: (a) **Human Usability Redline**—severe UX friction blockers from real-user walkthroughs (including empty/unusable core config on first open, no default presets, or undiscoverable core entrypoints); (b) **Goal-Alignment Core-Experience Parity Escalation**—"imported/configured without taking effect" or "no discoverable user entrypoint" for core daily workflows of a benchmark/target system explicitly named in the user's Goal, even without throwing an error.

## 2. Core Principles & Signal Discipline

1. **Foundational Thinking & Subtract Before You Add**: Define core data shapes, state ownership, and invariants before altering control flow; parse/validate at boundaries so illegal states are unrepresentable internally; delete obsolete adapters and dead paths before adding new code.
2. **Falsification, Sibling Sweep & `[pre-existing]`**: Sweep all sibling paths (`create/update/start/stop/empty/rollback`), concurrency/crash-recovery/liveness, and external callers in one pass. Every `P0`/`P1` finding must trace a concrete source call chain (`file:line | trigger & impact | falsification check | root-cause deletion/fix`). Mark untouched legacy issues in diff reviews `[pre-existing]`.
3. **Empirical Proof & 7-Point Benchmark Checklist (Explain the Number)**: "Build passed" is not proof. Verify real built artifacts at the user entrypoint, classify strictly as `VERIFIED`, `NOT_VERIFIED`, or `INCONCLUSIVE`, and end with `Not checked: <non-core blind spots>` (core-path timeouts, missing deps, or env failures force `NOT_VERIFIED` under Principle 2). Perf claims must verify: (1) same build profile, (2) warm vs cold state, (3) target code executed, (4) realistic input scale, (5) multiple runs + median/tail variance, (6) noise controlled, (7) bottleneck explained.
4. **Live Primary Sources & Version Verification**: Actively verify time-sensitive facts, external specs, and third-party libraries against current primary sources and actual library source code (versions, release dates, applicability). If reliable primary sources conflict and cannot be resolved by authorized testing, report sources/discrepancies and mark `INCONCLUSIVE`.

## 3. Parallel Zero-Anchor Static & Ontology Audit

Never audit with a single anchored pass. Dispatch fresh, blank-context read-only subagents (`TypeName="self"`, `Model="inherit"`) in parallel (`0` nested subagents, no file edits, no builds/tests/network during static passes, no mutating APIs):

- **Strict Anti-Anchoring**: Inspect ONLY source code, tests, build/CI configs, and neutral repo docs (`README`, `AGENTS.md`, `docs/adr/`, neutral goal specs). Never inject `/tmp/existing-insights/`, `/tmp/dismissed-insights/`, prior investigation reports, PR descriptions/comments, coding task summaries, sibling review outputs, or pass banners.
- **Sharded Full-Repo Coverage & Coverage Manifest**: On large repos (multi-subsystem or `>100` source files), prohibit single-subagent hot-spot sampling; shard by subsystem/directory across parallel read-only subagents and emit an explicit **Coverage Manifest** (`已扫模块` / `未扫核心模块`). Never claim `CLEAN` while any core subsystem is unscanned.
- **Pre-Audit Invariant Symbol Sweep**: At audit opening, run repo-wide `grep` enumeration and caller verification on high-risk invariant symbols (ledger mutation entrypoints, monotonic clock/time-step sources, hidden ground-truth fields, conservation and auth bypass points) upfront.
- **Pass A — `INITIAL_FULL`**: State resolved branch, base ref, and scope (fall back to full-repo walkthrough if no pending diff). Trace cross-file entrypoints -> orchestrators -> persistence/external drivers; hunt lifecycle mismatches, identity/scope collisions, mock-masked stubs, and any violation of Principles 1 and 2 (Contract Single-Source & Falsifiability).
- **Pass B — `ONTOLOGY_AUDIT`**: Open a **fresh blank seat every round** re-evaluating drift directly from the Ultimate Goal across 3 layers: (1) Goal-Alignment, Proxy-Gap, **Spec-to-Entrypoint Wiring Check** (wiring documented commitments/backend capabilities to user-reachable entrypoints and cleaning legacy stubs), **Goal-Alignment Core-Experience Parity Escalation**, and **Zero-Anchor Security-Hardening Compatibility Check** (whenever a PR tightens security, authorization, digest binding, or provenance rules, explicitly verify that all existing real UI panels, API callers, and committed E2E journeys remain compatible or are updated in the same PR, rather than only verifying that attacks are blocked); (2) Internal Code/Model Ontology; (3) Greenfield Ideal vs Minimal-Change Trade-off.
- **Re-Audit Rounds (`R2+` & Pre-Merge Re-Audit)**: Run 3-way verification in parallel — `STAGE_1_FOCUSED` (verify each prior defect ID `VERIFIED_FIXED` vs `STILL_PRESENT` against diff/source/one-hop callers/local logs, isolated from `STAGE_2_FULL`), `STAGE_2_FULL` (fresh zero-anchor full check, sharded with Coverage Manifest on large repos), and a fresh blank-seat `ONTOLOGY_AUDIT` — continuing on the PR head before merge until 2 consecutive `CLEAN` rounds pass.

## 4. Pre-Repair `Attack the Premise` + `Sibling Sweep` & Tiered Circuit Breaker

Before dispatching fixes or `send_task_message` follow-ups for any non-trivial, P0/P1, or cross-round bug:
1. **`Attack the Premise` (3 lines) + Mandatory Repo-Wide `Sibling Sweep`**: Name the shared hidden assumption behind both the old implementation and proposed fix, verify it against source/runtime, and reshape the data model or boundary if it fails. Mandate repo-wide `Sibling Sweep` in every P0/P1 dispatch.
2. **Root-Cause Triage & Hard Breaker Limits**:
   - **Class A (Structural Whack-a-Mole)**: Halt incremental patching (hard cap: 3 global rounds); trigger at most 1 fresh zero-anchor `GLOBAL_REFRAME_DIAGNOSIS` (`GLOBAL_REFRAME_RECOMMENDED` vs `LOCAL_CLOSING_ONLY`). If reframe is recommended, record the retired route in `~/memory/default/tasks/...`, revert local bandaids, reframe the shared root cause, and reset to R1; if Class A recurs after the 1-time quota, halt and escalate.
   - **Class B (Isolated Boundary Fix)**: Auto-continue minimal root-cause fixes up to `5` rounds, then halt if unresolved.
   - **Class C (Policy / Contract Ambiguity)**: Halt immediately and present neutral options.
   - **Observable Progress & 2-Round Stall Stop**: Observable progress requires new valid evidence confirming/ruling out a hypothesis, narrowing a real counterexample, closing a verified major defect, or concrete outcome improvement (swapping reviewers, re-running identical checks, rewording, or weakening criteria does NOT count). Halt blind retries after **2 consecutive rounds without observable progress** and switch verification path or escalate. Never propose shipping broken code as a routine option when a quota is exhausted.

## 5. Real-Environment E2E Acceptance & Greenfield Frontend UX

- **Real Stack Verification, Persistent Assets & `run-web-app`**: Boot the actual frontend + backend + persistence (mock external networks only at the outer edge). Persist reusable Playwright assets (`playwright.config.*`, Page Objects, fixtures, specs) for UI/HTTP repos or real CLI/process E2E for non-UI repos (waive E2E only for pure-docs changes). During patrol/PR review, follow `run-web-app` (`start_server.sh`, never edit `/tmp/repos/`, never run `pkill`).
- **AI-Native Software & Hybrid Control Plane UX Standard**: Greenfield AI-Native apps follow the **AI-Native Software & Hybrid Control Plane** standard (`loop.md §4`): avoid both "traditional app + AI sidebar" and pure "chat-wrapper" anti-patterns; enforce bidirectional UI-to-context writeback (manual control edits write back as structured context so AI never overwrites human edits), shared UI/AI ground truth with first-class provenance (`actor`, `intent`, `source evidence`, `timestamp`, `Diff/Rollback`) and 3-layer memory, deterministic kernel guardrails safe without AI, Impact & Evidence Decision Cards for irreversible/costly/external mutations, progressive Lite vs. Full Workbench surfaces with draft/cursor/focus preservation and `prefers-reduced-motion`, and honest failure attribution with direct recovery actions.
- **No-Shortcut Blank-Context Real-Human-User Walkthrough & 6-Point Human Usability Friction Report**: In addition to automated specs, dispatch a **blank-context subagent acting as a first-time real human user** starting from a **zero-state real entry point** (logged-out / first-open landing page / first CLI invocation) through the complete core business journey (browse/login -> create/submit -> state transitions -> reload/persistence), using **at least 1 realistic high-complexity third-party ecosystem input** (Principle 1) and verifying **first-run out-of-the-box readiness** (localized default UI, usable default presets/configs, discoverable core entrypoints). Output a structured **6-Point Human Usability Friction Report**:
  1. **First-Glance Clarity (Without Docs)**: Immediate clarity on screen purpose, primary action, and system state.
  2. **Copy & Terminology Hygiene**: Plain, consistent human-friendly copy (no raw backend jargon, untranslated mixed-language UI, or misleading hardcoded demo defaults).
  3. **Workflow Smoothness**: Smooth multi-step completion without redundant hops, dead-end detours, or lost context.
  4. **Guardrails & Feedback**: Explicit confirmations for destructive actions; clear loading/error/empty states with recovery paths (no silent failures).
  5. **Immediate Post-Mutation UI State Sync**: Immediate UI updates after mutations without manual full-page reload.
  6. **Desktop (`1280x800`) & Mobile (`390x844`) Layout Comfort**: Free of clipping, horizontal overflow, or overlapping controls/text.
  Any blocker on points 1–6 or empty/unusable core config on first open MUST be classified as **`P1 (Major)`** and fixed under greenfield frontend UX rules before marking `VERIFIED`.
- **Mandatory Unified `verify:all` & Zero-Skip Full E2E**: Every business/application repository MUST define a single `verify:all` script in `package.json` (enforced by `check-hygiene --mode=app`) executing all static gates (`check:lines`, `check:hygiene`, `lint`, `format:check`, `typecheck`, `build`, gate `--self-test`) + ALL unit/integration/DB suites + ALL committed Playwright/CLI E2E suites + `verify:coldstart`. Multi-wave handoffs, PR Ready promotion, and merging are strictly forbidden from skipping existing E2E suites or running only newly added tests.
- **Repo-Level `verify:coldstart`**: Every business/application repo MUST provide `verify:coldstart` (e.g., `scripts/smoke-coldstart.mjs`) copying only built deliverables + production manifests to an out-of-repo temp dir (or fresh non-root container), installing prod-only deps, booting in prod mode, verifying health (`200`), static web entrypoint (`200`), and unauthenticated protected endpoint (`401`), and tearing down cleanly.
- **3-Condition Pass Gate, Mandatory Wave-Handoff `stitch-delivery-gate` Recording & Visual Proof**: Every PR wave MUST actually execute `stitch-delivery-gate record` for all 5 checks (`tests`, `e2e`, `coldstart`, `seat_evidence`, `seat_ontology`) on the exact frozen `<owner/repo>@<head_sha>` and verify `stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha>` outputs `GATE_PASS <owner/repo>@<head_sha> checks=5/5` before handing off to the next wave or marking Ready/merging. Substantive deliveries and code PRs pass ONLY when all 3 hold simultaneously: (1) both independent blank seats explicitly `APPROVED` the same frozen candidate, (2) `0` confirmed open `P0`/`P1` findings and no unresolved major counterexamples, and (3) all acceptance evidence is valid for the exact candidate with `stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha>` outputting `GATE_PASS <owner/repo>@<head_sha> checks=5/5`. For frontend changes, capture Playwright screenshots at `1280x800` and `390x844`, inspect via `view_file`, and assert `0` `console.error` / `pageerror` events. Any failure or `NOT_VERIFIED`/`INCONCLUSIVE` keeps the PR in **Draft** and hard-blocks Ready/merge.

## 6. Trust Inverse-Pyramid, Platform Reuse & AI-Ready Hygiene

- **Platform Reuse Check**: Inspect official registries, primitives, and actual library source before building custom pools, caches, locks, queues, schedulers, or rate limiters; any custom infra requires a brief selection rationale + ADR + static arch allowlist.
- **Defect-to-Rule Promotion (`>= 2x` Recurring Defect Classes -> Automated L1/L2 Static Gates & Self-Test Integrity)**: Check `insight_api:list_insights` and `~/memory/default/`; whenever any defect class recurs `>= 2` times, promote it to an automated L1/L2 static gate following **L1 compile/type/narrow API > L2 static lint/AST/ratchet > L3 property/E2E regression > L4 minimal prose** (adopt or mirror the zero-dependency executable `gates/` suite from `Stitch-loops`: `gates/eslint-stitch-rules.mjs`, `gates/check-lines.mjs` `<= 500`-line ceiling + legacy freeze ratchet, `gates/check-failure-not-verdict.mjs` banning `catch` handlers from rendering failures as `"healthy"`/`"clean"` verdicts, `gates/check-hygiene.mjs` static hygiene + 3-OS CI + `grading-integrity` checker, and `.githooks/pre-commit` + `.githooks/pre-push` hooks blocking direct pushes to `main`; every static/CI gate script must support `--self-test` proving known-bad rejection and known-good acceptance, `push` to `main` never uses unconditional `cancel-in-progress: true`, and required checks cannot silently skip core assertions). Format every L1/L2 lint error as **`[banned] + [replacement] + [example path]`**, and delete redundant L4 prose once enforced.
- **Cross-Repo Security, Authorization & Honest Provenance Invariants**: Enforce (a) **Bidirectional AI Safety & Citation Grounding** (input nonce-fencing + output infection guard + uncited-claim auto-demotion to human review, reversible in-memory `Pseudonymizer` before external LLM egress, constrained-identifier `snake_case`/CLI/filename injection scanning); (b) **Write-Time Authorization Chokepoint & Governed Undo** (re-evaluate kill-switch/policy/earned grant at durable write/dispatch time with DB-unreadable = fail closed; governed undo with atomic DB claim, separation of duties, and real readback verification); and (c) **Honest Provenance & Zero-State Onboarding** (explicit `is_synthetic` provenance column rather than tag strings, `null` + `provenance` for unmeasured metrics rather than `0`, `check-failure-not-verdict` static gate, and `doctor --bundle` real dependency probing + credential-redacted diagnostic bundle).
- **Legacy Freeze & AI-Ready Neutral Hygiene**: Freeze oversized legacy files so ceilings only ratchet down. Strip narrative/excuse comments (`shortcut: ..., upgrade_when: ...` for temporary compromises). Keep workspace navigation and goal docs objective and free of self-congratulatory pass banners or stale status markers.
```
