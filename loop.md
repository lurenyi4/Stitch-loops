# Loops 工作区全局开发规范与自动化体系完整迁移包

> **配套规范与职责分工**：日常问答、需求澄清、调研分析与非代码类复杂交付遵循同仓库根目录的 [`diamond-delivery.md`](./diamond-delivery.md)（`# 钻石 · 目标交付`）；代码 PR 验收与全仓自动化巡检在此基础上叠加 `full-audit-and-e2e` 与 `stitch-delivery-gate` 硬门禁体系（已有专用协议时不重复叠加通用席位）。

## 一、全局置顶偏好（PINNED 级别，每次会话全量注入）

以下 11 条为全局最高优先级偏好，在新工作区中通过「第五节第 2 步 · Prompt 1」即可一键写入：

1. **自主技术与架构决策**
   - 规则：所有技术选型、架构调整、重构与清理均自主决策并推进（“能自己决策的就别找我”），仅在涉及重大产品方向或外部不可逆契约时才请示用户。
2. **Coding Task 完成后沙盒全量本地验证 + 彻底 CR + SHA 绑定交付门禁（不依赖 GitHub Actions CI/CD）**
   - 规则：编码任务完成后**不等待、不依赖 GitHub Actions CI/CD**，统一以**沙盒全量本地验证**（构建、Lint/静态棘轮、类型检查、单元/集成测试与确定性负例/边界反例测试、Playwright E2E / CLI E2E，以及仓库级 `verify:coldstart` **最终交付产物冷启动冒烟**——复制仅含构建产物与生产清单至仓库外隔离临时目录或启动全新非 root 容器，仅装生产依赖并以生产模式启动，校验健康检查 `200`、静态 Web 入口 `200`、未鉴权受保护接口 `401` 后干净回收）+ **彻底 Code Review（实现与证据席 Evidence/Implementation Seat + 本体与真值接地席 Ontology & Truth-Grounding Seat）**作为唯一权威的准入与合并门禁；其中**本体与真值接地席**在仓库存在权威设计文档（`docs/`、ADR、核心路线图/规格文档）且改动涉及用户面向表层时，必须执行**设计承诺到用户入口的兑现核对（Spec-to-Entrypoint Wiring Check）**，验证文档承诺或新增后端/核心能力已真实接通至用户可达入口并清理遗留脚手架/桩代码，严防半成品滞留在底层；**Code Review 必须驳回缺少确定性负例/边界反例测试的 PR**。
   - **沙盒 SHA 绑定交付门禁（`stitch-delivery-gate`）**：必须通过 `/home/stitch/.local/bin/stitch-delivery-gate` 将 5 项门禁检查（`tests`、`e2e`、`coldstart`、`seat_evidence`、`seat_ontology` = `PASS`）精确绑定记录到 `<owner/repo>@<head_sha>`；**任何新提交均会自动令旧 SHA 审批失效，必须重新跑完门禁**；仅当 `stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha>` 输出 `GATE_PASS` 后，才允许将 PR 转为正式 PR（Ready for review）并在仓库权限允许时直接自动合并至 `main`（或默认分支；仅当显式要求人工合并时保持 Ready 等待合并）；此前阶段性或未完成验收的 PR 须保持 Draft 状态，严禁提前合并（见第 10 条）。
3. **按 Loop 类型区分自治级别**
   - 核心目标 / 从零构建类 Loop（Build-to-Target）：自治级别设为 `CREATE_ASSETS`，核心目标未完成时发现缺口自动推进为 Coding Task 与 PR，无需等待人工确认。
   - 改良 / 优化 / 审计类 Loop（Improvement / Audit）（如 Code Health、CI/CD、Performance、Product Excellence、Web Accessibility、Competitor Parity、Security Hardening）：自治级别设为 `CREATE_SUGGESTIONS`，仅产出 Task 与 Solution 供用户显式审批后再执行。
   - 例外说明：Full-Repo Correctness Audit & E2E Acceptance（全仓正确性审计与 E2E 验收）属于工程兜底与门禁执行 Loop，当前工作区设为 `CREATE_ASSETS`（自动派发修复）。单个项目若有特殊要求，以项目级偏好覆盖为准。
   - **全仓审计—修复持续收敛闭环（消除 `GATE_PASS` 后停顿，连续 2 轮 `CLEAN` 收敛）与严格 `Critical`/`Major`（`P0`/`P1`）仅修范围**：`Full-Repo Correctness Audit & E2E Acceptance` Loop 必须执行持续闭环——**全仓审计（Full-Repo Audit）→ 修复（Fix，每次 P0/P1 的 `start_coding_task` 与 `send_task_message` 派发指令均强制包含 `Attack the Premise` + 全仓 `Sibling Sweep`，要求编码 Agent 在单轮内清扫并修复全仓所有同模式兄弟调用点，严禁只修被点名的具体 `file:line`）→ 双席 CR（实现与证据席 Evidence Seat + 全新空白上下文本体席 Ontology Seat，直接从 Ultimate Goal 重判偏离而不锚定历史清单）→ 沙盒全量本地验证（构建/Lint/类型检查/单元与集成测试 + `verify:coldstart` 仓库外隔离打包冷启动冒烟 + 真实环境 Playwright E2E / CLI E2E）→ SHA 绑定 `stitch-delivery-gate verify`（在精确 PR Head SHA 上输出 `GATE_PASS <owner/repo>@<head_sha> checks=5/5`）**；在修复 PR 达到 `GATE_PASS <owner/repo>@<head_sha> checks=5/5` 后，**严禁停下来等待人工 GitHub 合并，也严禁跳过未变更 SHA**，必须**立即在该 PR Head 上执行新一轮全新零锚点全仓本体复审，直至连续 2 轮零锚点全仓复审均返回 `CLEAN`（`0 Critical / 0 Major`）**（仅当该 SHA 已记录满连续 2 轮 `CLEAN` 后，常规 6 小时巡检才可跳过未变更 SHA）。审计修复循环中**仅修复已证实的 `Critical` 与 `Major`（`P0`/`P1`）问题**，**显式跳过 `Minor`（`P2`/`P3`）项**，确保每波次干净收敛、杜绝吹毛求疵的来回拉扯或无止境打磨（`Minor`/`P2`/`P3` 观察可在有价值时记录为可选 backlog/建议，但绝不阻塞收敛或触发修复补丁）；同时**任何复发 `>= 2` 次的同类缺陷必须升格为自动化 L1/L2 静态门禁**（ESLint / TypeScript / AST / 脚本棘轮，除既有 `redirect: "error"` 禁用与 `check:lines` <= 500 棘轮外，明确包括禁用未经运行时 Schema 校验的 `response.json()` 强转如 `(await response.json()) as Foo`，以及禁用将原始 `ctx.payload` 直接透传至执行/合并驱动）。
4. **所有 Loop 必须基于最新活跃分支 / 最新 Open PR Head 检查**
   - 规则：所有 Loop 巡检与指标度量均须先通过 GitHub 查询最新活跃分支或最新 Open PR 的 Head（含历史遗留栈式 PR 顶部），严禁只检查 main。
5. **所有 Loop 仅在目标仓库空闲（Idle-Only）时检查 + 动态链式触发器 + 防体验走查饥饿**
   - 规则：开始审计前先检查是否有活跃 Coding Task；若有，跳过本次审计并把编码任务完成事件触发器动态挂载到最新的 Coding Task 上，待其完成后再触发，避免开发进行中产生误报或分支冲突。
   - **防体验走查饥饿（Anti-Starvation）**：若目标仓库持续处于连续开发波次中，导致建议/体验类 Loop 反复被跳过，必须在阶段性里程碑或每 N 个开发波次/收口轮次强制触发一次冷启动真实人类用户走查，确保 UX 与端到端体验回归永不无限期饥饿。
6. **全项目强制 Playwright 真实 E2E 验收、仓库级 `verify:coldstart`、确定性负例测试与前端绿地 UX 重设计**
   - 所有含 UI / HTTP 流程的项目必须具备真实环境下的 Playwright 端到端验收，且将可复用 E2E 资产（配置、Page Objects、Fixtures、Specs）持久化提交至仓库并可通过本地验证命令直接运行（非 UI 运行时/CLI 项目须有真实 CLI/进程 E2E）；每个业务/应用仓库均须提供仓库级 `verify:coldstart` 脚本（如 `package.json` 接入 `scripts/smoke-coldstart.mjs`），在仓库外隔离临时目录或全新非 root 容器中仅用构建产物 + 生产清单安装生产依赖并生产模式冷启动，校验健康检查 `200`、静态 Web 入口 `200` 与未鉴权受保护接口 `401` 后干净回收；不等待也不依赖远程 GitHub Actions CI/CD 执行作为验收或合并前提。
   - **彻底全链路真实用户走查（冷启动禁止跳步）**：除单功能/自动化 E2E Specs 外，必须派发**无历史上下文（blank-context）的子 Agent 扮演真实人类用户**，**从零状态真实入口（未登录态 / 首次打开着陆页 / 首次 CLI 调用）出发**，通过真实浏览器（或 CLI 入口）串联跑完**完整端到端核心业务旅程**（如浏览/登录 → 创建/下单/提交 → 状态流转 → 刷新/持久化校验）；**严禁通过注入内部状态/Token 或直跳深层子路由来跳过真实入口并将其冒充为全链路 E2E**，严防“每个单功能单独看都通、串成完整主链路却出现集成断点”的假通过。
   - **强制确定性负例与边界反例测试**：每个新功能或缺陷修复都必须在仓库测试套件中补齐确定性负例/边界反例测试，覆盖：(1) `0` 与 falsy/`||` 回退（数值比率/计数用 `??` 替代 `||`）；(2) 空响应或畸形 HTTP `200` 的 fail-closed 处理；(3) `false` 状态保留（不被 UI/API 吞掉）；(4) 既有文件/标记/请求头冲突处理；Code Review 对缺少确定性负例反例测试的 PR 一律驳回。
   - 无论后端处于 greenfield 还是 brownfield 模式，前端 UI/UX 一律适用绿地重设计原则：只要交互笨拙、割裂、过度技术化或隐藏关键状态，直接按最佳体验重构（不破坏既有后端契约，除非明确要求）。
7. **所有仓库的 PR 只允许直接提到 main**
   - 规则：禁止创建指向其他 feature 分支的 stacked PR，禁止将工作区默认基础分支覆盖设置为 feature 分支；所有新 PR 与更新 PR 必须直接以 `main` 为目标分支（若前序 PR 尚未合入，按第 9 条继续推进，不阻塞后续波次）。
8. **全项目一律按绿地 / 新项目处理（不留历史包袱）**
   - 规则：所有项目均为绿地/新项目；只要能更好地达成核心目标，允许大段删除或重写历史代码，不保留沉没成本包袱或向后兼容垫片（backward-compatibility shims）。
9. **不因前序 PR 未合入 `main` 而阻塞全局任务或后续波次**
   - 规则：如果前序 PR（含 Draft PR 或待用户合并的正式 PR）尚未合并进 `main`，不得因此阻塞全局任务或后续波次；直接在该 PR 分支上继续开发（或将其工作带入后续推进），同时确保每个新/更新的 PR 依然直接面向 `main` 分支；若旧的 Draft PR 已被后续分支或新 PR 替代/过期，按第 10 条自主撤回/关闭。
10. **阶段性 / 未完成验收 PR 采用 Draft 生命周期管理**
    - 规则：阶段性产出或尚未完成完整验收（含沙盒全量本地验证、实测 E2E 与彻底 CR）的 PR 必须先以 Draft 形式提出（防止误合并）；过期或已被后续提交/新 PR 替代的 Draft PR 由 Stitch 自主撤回/关闭；完成全部本地验证与 CR 后，再转为正式 PR（Ready for review），并在权限允许时按第 2 条直接合并至 `main`（不等待远程 GitHub Actions CI/CD；若显式要求人工合并则保持 Ready 等待合并）。
11. **跨工作区默认目标交付协议（`diamond-delivery.md` → `topics/diamond-delivery-spec.md`）与职责分工**
    - 规则：日常问答、需求澄清、调研分析与非代码类复杂交付遵循工作区主题记忆 `topics/diamond-delivery-spec.md`（从同仓库根目录 [`diamond-delivery.md`](./diamond-delivery.md) 原文导入的 `# 钻石 · 目标交付` 第 0–7 节）；代码 PR 验收与全仓自动化巡检在此基础上叠加 `full-audit-and-e2e` 与 `stitch-delivery-gate` 硬门禁体系（已有专用协议时不重复叠加通用席位）。

## 二、核心自定义 Skill：`full-audit-and-e2e`（融合 triad-delivery 工程体系）

该 Skill 绑定在全仓审计 Loop（Full-Repo Correctness Audit & E2E Acceptance）上，并将 `lurenyi4/triad-delivery` 的工程体系完整适配为 Stitch Loops 的多子 Agent 工作流（与 [`diamond-delivery.md`](./diamond-delivery.md) 分工衔接：日常问答/澄清/研究/非代码复杂交付走 `diamond-delivery.md`，代码 PR 验收与全仓巡检在此之上叠加本 Skill 与 `stitch-delivery-gate`），包含 6 大强制模块：

### 模块 1：角色隔离、Idle-Only 与解耦 `repo_mode`

- **角色隔离**：
  - 巡检 / Loop 会话：对本地克隆仓库严格只读，不直接修改/提交/回滚代码；按 Loop 自治级别产出 Task/Solution 与指标点。
  - Coding Task 会话：同样不直接手改克隆目录，而是把 §2、§5、§6 的工程/E2E/UX/L2 静态门禁/卫生要求完整编码进下发给编码 Agent 的指令中，并且**每一条 P0/P1 的 `start_coding_task` 与 `send_task_message` 派发指令都必须强制要求执行 `Attack the Premise` + 全仓 `Sibling Sweep`**，让编码 Agent 在单轮内通扫并修复全仓所有同模式兄弟调用点，而非仅修补被引用的个别 `file:line`；阶段性或未完成验收的 PR 先以 Draft 形式提出（防止误合并），过期或已被替代的 Draft PR 自主撤回/关闭；PR 产出后**不等待、不依赖 GitHub Actions CI/CD**，而是以沙盒全量本地验证（构建、Lint/棘轮、类型检查、单元/集成与确定性负例/边界反例测试、Playwright E2E / CLI E2E，及仓库级 `verify:coldstart` 冷启动冒烟）与彻底 CR（实现与证据席 + 本体与真值接地席，含权威设计文档承诺与新增后端/核心能力到用户可达入口的兑现核对、遗留脚手架/桩代码清理检查，且驳回缺少确定性负例反例测试的 PR，并审查描述、Diff 与 Review 评论）作为权威准入与合并门禁；**强制执行沙盒 SHA 绑定交付门禁 `/home/stitch/.local/bin/stitch-delivery-gate`**：须将 5 项检查（`tests`、`e2e`、`coldstart`、`seat_evidence`、`seat_ontology` = `PASS`）绑定记录到精确的 `<owner/repo>@<head_sha>`（任何新提交自动使旧 SHA 审批失效，须重跑），仅当 `stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha>` 输出 `GATE_PASS` 后，才可转为正式 PR（Ready for review）并在权限允许时直接自动合并至 `main`（若显式要求人工合并则保持 Ready 等待合并）。
- **Idle-Only 与最新分支解析**：先查活跃 Coding Task；忙碌则挂载完成事件触发器到后台独立任务会话并提前结束本次 Loop 运行；空闲时拉取最新活跃分支/Open PR Head 进行审计。
- **解耦 `repo_mode`（默认全项目 `greenfield`）**：根据全局置顶偏好第 8 条，当前所有项目均视为绿地/新项目，后端/数据/架构与前端 UX 统一适用 `greenfield` 规则（允许大段删改重构，不留向后兼容垫片）；仅当后续显式接入存量生产项目时，才对后端/API 契约启用 `brownfield` 最小改动模式。
- **持续审计—修复收敛闭环（消除 `GATE_PASS` 后停顿，连续 2 轮 `CLEAN` 收敛）与严格 `Critical`/`Major`（`P0`/`P1`）仅修范围**：`Full-Repo Correctness Audit & E2E Acceptance` 执行显式收敛闭环——**全仓审计（Full-Repo Audit）→ 修复（Fix，每次 P0/P1 派发均强制 `Attack the Premise` + 全仓 `Sibling Sweep`）→ 双席 CR（实现与证据席 + 直接从 Ultimate Goal 重判偏离而不锚定历史清单的全新空白上下文本体席）→ 沙盒全量本地验证（构建/Lint/类型检查/单元与集成测试 + `verify:coldstart` 仓库外隔离打包冷启动冒烟 + 真实环境 Playwright E2E / CLI E2E）→ SHA 绑定 `stitch-delivery-gate verify`（在精确 PR Head SHA 上输出 `GATE_PASS <owner/repo>@<head_sha> checks=5/5`）**；达到 `GATE_PASS <owner/repo>@<head_sha> checks=5/5` 后**绝不停顿等待人工 GitHub 合并，也绝不跳过未变更 SHA**，必须**立即在该 PR Head 上执行新一轮全新零锚点全仓本体复审，直至连续 2 轮零锚点全仓复审均返回 `CLEAN`（`0 Critical / 0 Major`）**。审计修复循环中**严格仅修复已证实的 `Critical` 与 `Major`（`P0`/`P1`）问题**，**显式跳过 `Minor`（`P2`/`P3`）项**，避免吹毛求疵的来回拉扯与无止境打磨循环（`Minor`/`P2`/`P3` 观察若有价值可记录为可选 backlog/建议，但不得阻塞收敛或触发修复补丁）。

### 模块 2：核心工程原则与信号纪律（融合 `triad-delivery/references/principles.md`）

- **Foundational Thinking、Laziness Protocol & Subtract Before You Add**：动控制流前先明确数据结构、状态归属与不变量；拒绝投机性抽象、薄包装与防御性状态机；新增代码前先删过时适配器与死路径。
- **Type & Boundary Discipline**：在系统边界做校验与解析，内部让非法状态在类型/API 层不可表示。
- **Falsification、Sibling Sweep 与 `[pre-existing]` 标注**：单轮遍历所有兄弟路径、并发/崩溃恢复/活性与外部调用方；所有阻断级问题（`[critical]` / `[major]`，对应 `P0`/`P1`）必须给出真实源码调用链（`file:line | trigger & impact | falsification check | root-cause deletion/fix`）；审计修复循环中显式跳过 `[minor]`/`[nit]`（`P2`/`P3`）项（仅可选记录为 backlog/建议，不得阻塞收敛或触发修复补丁）；Diff/PR 审查中未触及的存量问题标 `[pre-existing]`。
- **实证纪律与 7 点基准检查清单（Explain the Number）**：构建通过不等于证明，必须从用户入口实测并按 `VERIFIED` / `NOT VERIFIED` / `INCONCLUSIVE` 分级且以 `Not checked: <盲区>` 结尾；性能宣称须满足 7 点基准检查。
- **时效性事实与依赖库主动联网核验**：涉及有时效性的事实、外部规范或第三方依赖库选型/用法时，主动联网核查当前权威一手资料、实际源码、版本、发布/更新日期与适用条件；若可靠一手来源存在未决冲突，列出来源与差异并将相关结论标记为 `INCONCLUSIVE`，严禁静默择一或采信过期资料。

### 模块 3：并行零锚点静态与本体审计（Parallel Zero-Anchor Static & Ontology Audit）

禁止单次带锚点审查。必须并行派发全新、无历史上下文、严格只读的子 Agent（0 嵌套子 Agent、禁止改文件、静态阶段禁止构建/测试/联网、禁止调用任何写接口）：

- **严格反锚点（Anti-Anchoring）**：审查子 Agent 只能看源码、测试、构建/CI 配置和中性仓库文档，严禁注入已有/已驳回 Task、历史调查报告、PR 描述与评论、Coding Task 自述总结或兄弟审查输出。
- **Pass A — `INITIAL_FULL`**：全仓跨文件端到端走查（若无待合入 Diff 则显式退化为全仓走查），专猎跨文件生命周期失配、身份/租户作用域碰撞、Mock 掩盖的半成品 Stub 与测试真实性问题。
- **Pass B — `ONTOLOGY_AUDIT`**：**每一轮本体审计都必须重新开全新空白席，直接从 Ultimate Goal（最终目标）重判偏离，而非复用上一轮审计清单**；执行三层第一性原理本体审计（1. Goal-Alignment、Proxy-Gap 与**设计承诺到用户入口的兑现核对 Spec-to-Entrypoint Wiring Check**——若仓库存在权威设计文档如 `docs/`、ADR、核心路线图/规格且改动触及用户面向表层，须核验文档承诺与新增后端/核心能力已真实接通至用户可达入口并清理遗留脚手架/桩代码，杜绝半成品滞留底层；2. Internal Code/Model Ontology；3. Greenfield Ideal vs Minimal-Change Trade-off）。
- **复审轮次（R2+）与 `GATE_PASS` 后立即零锚点复审**：并行跑 3 路验证：`STAGE_1_FOCUSED`（对照 Diff/源码/一跳调用方/本地验证日志逐条核验旧缺陷 ID，仅全部修复才输出 `No issues found.`）+ 全新 `STAGE_2_FULL` + **全新空白席 `ONTOLOGY_AUDIT`（从 Ultimate Goal 重判偏离，不复用旧清单）**。当修复 PR 达到 `GATE_PASS <owner/repo>@<head_sha> checks=5/5` 后，**严禁停顿等待人工 GitHub 合并或跳过未变更 SHA**，必须立即在该 PR Head 上再发起全新零锚点全仓本体复审，直至**连续 2 轮**零锚点全仓复审均返回 `CLEAN`（`0 Critical / 0 Major`）。

### 模块 4：修前“攻击前提”+ 全仓 `Sibling Sweep` 与分级熔断器（Attack the Premise, Sibling Sweep & Tiered Circuit Breaker）

- **Attack the Premise（3 行自检）+ 强制全仓 `Sibling Sweep`**：写出旧实现与拟议修复共同依赖的隐含前提 -> 用源码或运行时证伪 -> 不成立则直接重塑数据模型或边界，禁止叠补丁；**每一条 P0/P1 的 `start_coding_task` 与 `send_task_message` 派发指令都必须强制要求执行 `Attack the Premise` + 全仓 `Sibling Sweep`**，要求编码 Agent 在单轮内通扫并修复全仓所有同模式兄弟调用点，而非仅针对被点名的具体 `file:line` 打局部补丁。
- **根因分类与硬熔断上限**：
  - **Class A（结构性打地鼠）**：停止增量补丁（全局上限 3 轮），触发至多 1 次全新零锚点 `GLOBAL_REFRAME_DIAGNOSIS`；若需全局重构则回退局部补丁并从根因重塑且轮次重置为 R1；1 次配额耗尽后仍复发则熔断升级人工。
  - **Class B（孤立边界修复）**：自动连续修复上限 5 轮，超限熔断。
  - **Class C（策略/契约歧义）**：立即停止并提供中性选项。
- **可观察进展（Observable Progress）与连续 2 轮无进展熔断**：**可观察进展**指新增有效证据以确认/排除假设、缩窄真实反例、关闭经验证的重大缺陷，或证明确切结果改善（换评审、反复跑无新信息的相同检查、改措辞或降低验收均不算进展）；若**连续 2 轮没有可观察进展**，立即停止盲目重试，切换有辨别力的验证路径或携带阻塞点、影响与最小待决项升级人工（专用流程更严格的熔断线优先）。
- **配额耗尽铁律**：绝不把“带着已知坏代码上线”作为常规选项。

### 模块 5：真实环境 E2E 验收与绿地前端 UX

启动真实前端 + 后端 + 持久化，跑通核心路径；除单功能/自动化 E2E Specs 外，必须派发**无历史上下文（blank-context）子 Agent 扮演真实人类用户**，**从零状态真实入口（未登录态 / 首次打开着陆页 / 首次 CLI 调用）出发**，通过真实浏览器（或 CLI 入口）走完**完整端到端核心业务旅程**（如浏览/登录 → 创建/下单/提交 → 状态流转 → 刷新/持久化校验），**严禁通过注入内部状态/Token 或直跳深层子路由跳过真实入口并冒充全链路 E2E**，捕获跨步骤集成断点，杜绝“单功能各自通过、完整主链路断裂”；**仓库级 `verify:coldstart` 冷启动冒烟（Clean Artifact / Cold-Start Packaging Smoke）**：每个业务/应用仓库均须提供仓库级 `verify:coldstart` 脚本（如 `package.json` 接入 `scripts/smoke-coldstart.mjs`），仅复制构建交付产物与生产清单至仓库外隔离临时目录（或启动全新非 root 容器），安装纯生产依赖、以生产模式启动，校验健康检查（`200`）、静态 Web 入口（`200`）与未鉴权受保护接口（`401`），并在结束后干净清理；持久化 Playwright 资产（配置、POM、Fixtures、Specs）至仓库并接入本地验证脚本/命令（不依赖远程 GitHub Actions CI/CD 执行）；**单测与 E2E 互补 + 强制确定性负例/边界反例测试**：每个新功能或缺陷修复必须在仓库测试套件中包含确定性负例/边界反例测试，覆盖 `0` 与 falsy/`||` 回退（数值比率/计数改用 `??`）、空或畸形 HTTP `200` 的 fail-closed 处理、`false` 状态保留（不被 UI/API 吞掉）及既有文件/标记/请求头冲突处理，CR 驳回缺少负例反例测试的 PR；**修后重测锁与 SHA 绑定交付门禁**：`NOT_VERIFIED`/`INCONCLUSIVE` 或未通过 `/home/stitch/.local/bin/stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha>`（输出 `GATE_PASS`，5 项 `tests`/`e2e`/`coldstart`/`seat_evidence`/`seat_ontology` = `PASS`，新提交自动令旧 SHA 失效）均须保持 PR 为 Draft 状态并硬阻塞转正式/合并；前端优化后须在 桌面端（1280x800）与移动端（390x844） 截屏目视检查且断言 `console.error` 与 `pageerror` 为 0。

- **3 条件硬通过门槛（3-Condition Pass Gate）与连续 2 轮 `CLEAN` 收敛准则**：实质交付与代码 PR 必须同时满足三项才可宣布通过并转正式/合并：(1) 两名独立空白席对同一最终冻结候选明确给出 `APPROVED`；(2) 已证实且未闭环的 `Critical`/`Major`（`P0`/`P1`）为 0 且无未决重大反例；(3) 该阶段所有必要验收证据均对当前精确候选有效（代码 PR 须通过 `stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha>` 输出 `GATE_PASS <owner/repo>@<head_sha> checks=5/5`）。对于 `Full-Repo Correctness Audit & E2E Acceptance` Loop，须重复执行「全仓审计 → 修复 → 双席 CR → 沙盒全量本地验证（含 `verify:coldstart` 与真实环境 Playwright/CLI E2E）→ SHA 绑定 `stitch-delivery-gate verify`（`GATE_PASS <owner/repo>@<head_sha> checks=5/5`）」闭环；**在修复 PR 达到 `GATE_PASS <owner/repo>@<head_sha> checks=5/5` 后严禁停下来等待人工 GitHub 合并或跳过未变更 SHA，必须立即在该 PR Head 上执行全新零锚点全仓本体复审，直至连续 2 轮零锚点全仓复审均返回 `CLEAN`（`0 Critical / 0 Major`）**；修复循环中显式跳过 `Minor`（`P2`/`P3`）项（仅可选记录为 backlog/建议，不阻塞收敛、不触发修复补丁）。

### 模块 6：信任倒金字塔、平台复用与 AI-Ready 仓库卫生

自建基建前先查官方/既有原语（Platform Reuse Check）；**强制将任何复发 `>= 2` 次的同类缺陷升格为自动化 L1/L2 静态门禁**（ESLint / TypeScript / AST / 脚本棘轮，遵循 L1 编译/类型 > L2 静态 Lint/棘轮 > L3 回归测试 > L4 文字）；**具体 L1/L2 静态门禁落地**：在 `eslint.config.mjs`（或对应 TypeScript / AST / 脚本门禁）中通过 `no-restricted-syntax` 等规则：(1) 禁用 `fetch(..., { redirect: "error" })`（改用 `redirect: "manual"` + 显式检查 `3xx` 状态码）；(2) 通过 `check:lines` 强制单文件 `<= 500` 行上限与存量超限文件冻结棘轮；(3) **禁用未经运行时 Schema 校验的 `response.json()` 类型强转**（如 `(await response.json()) as Foo`）；(4) **禁用将原始 `ctx.payload` 直接透传至执行/合并驱动**（必须经显式校验/窄化解析后传入）；所有 L1/L2 报错消息必须严格采用可执行的 `[banned] + [replacement] + [example path]` 格式；清理叙事注释；保持文档中性无自夸横幅。

### 与原生 `lurenyi4/triad-delivery` 的刻意适配点

- **Class A 自动重塑**：Loops 工作区适配全局规则 1（“能自己决策的就别找我”），允许在 1 次配额内自动回退局部补丁并从根因重塑，仅当配额耗尽后仍复发才升级人工。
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

在新工作区通过一个独立的常驻后台任务会话托管以下调度闭环：

- **定时触发器**：每 6 小时执行一次全仓扫描（Cron：`0 */6 * * * UTC`）。
- **事件触发器（Idle-Only 动态链与未变更 SHA 复审规则）**：若某仓库有活跃 Coding Task，跳过审计并挂载编码任务完成事件触发器；若仓库空闲，确认 Skill 为最新（必要时回读工作区文件 `skills/full-audit-and-e2e.md`），比对最新活跃分支 / Open PR Head SHA 与已审计 SHA 账本（含该 SHA 的连续 `CLEAN` 零锚点全仓复审计数）：**在活跃的审计—修复—复审—门禁闭环中，或当前 PR Head SHA 尚未记录满连续 2 轮 `CLEAN`（`0 Critical / 0 Major`）零锚点全仓复审时，严禁跳过未变更 SHA，必须持续执行新一轮零锚点全仓本体复审直至连续 2 轮返回 `CLEAN`；仅当该 SHA 已记录满连续 2 轮 `CLEAN` 后，常规 6 小时巡检才可跳过未变更 SHA**。
- **防体验走查饥饿（Anti-Starvation）**：跟踪处于连续开发波次而被反复跳过建议/体验类 Loop 的仓库；在阶段性里程碑或每 N 个开发波次/收口轮次，必须强制触发一次冷启动真实人类用户走查（从零状态真实入口出发），防止 UX 与端到端体验回归长期饥饿。
- **闭环动作**：更新 Tasks 与 3 项指标点、**仅针对已证实的 `Critical`/`Major`（`P0`/`P1`）问题**按 §4/§1.1 去重派发修复任务（**显式跳过 `Minor`/`P2`/`P3` 项**，仅可选记录为 backlog/建议，不阻塞收敛、不触发修复补丁；**每条 P0/P1 `start_coding_task` 与 `send_task_message` 指令均强制包含 `Attack the Premise` + 全仓 `Sibling Sweep`**，单轮清扫并修复全仓同模式兄弟调用点而非仅修被引用的个别 `file:line`），持续执行「全仓审计 → 修复 → 双席 CR → 沙盒全量本地验证 → SHA 绑定 `stitch-delivery-gate verify`（`GATE_PASS <owner/repo>@<head_sha> checks=5/5`）」闭环；**修复 PR 达到 `GATE_PASS <owner/repo>@<head_sha> checks=5/5` 后严禁停下来等待人工 GitHub 合并或跳过未变更 SHA，必须立即在该 PR Head 上发起新一轮全新零锚点全仓本体复审直至连续 2 轮返回 `CLEAN`（`0 Critical / 0 Major`）**，并向发起对话汇报摘要（仅当所有空闲仓库均无新提交且当前 SHA 均已记录连续 2 轮 `CLEAN` 时保持静默，不发空汇报）。

## 四、跨仓库实战硬规范与避坑清单（全局通用）

- **SHA-256 Git 仓库兼容规范（若仓库仍保留 GitHub Actions 工作流）**：SHA-256 仓库在 GitHub Actions 中禁用 `actions/checkout@v4`（会报 `client sha1; server sha256`），改用原生 `git clone --depth 1 --branch "$BRANCH"`（或 `git init --object-format=sha256` + `git fetch`）配合最小只读权限。
- **`>= 2` 次复发缺陷自动升格 L1/L2 静态门禁（ESLint / TypeScript / AST / `check:lines` 棘轮）**：任何复发 `>= 2` 次的同类缺陷必须升格为自动化 L1/L2 静态门禁（沙盒本地执行，不依赖远程 GitHub Actions CI/CD）；通过 `check:lines` 强制推行单文件 `<= 500` 行上限与存量超限文件冻结棘轮；在 `eslint.config.mjs`（或对应 TypeScript/AST/脚本门禁）中明确禁用：**未经运行时 Schema 校验的 `response.json()` 类型强转**（如 `(await response.json()) as Foo`）以及**将原始 `ctx.payload` 直接透传至执行/合并驱动**；所有 L1/L2 静态报错消息必须采用 `[banned] + [replacement] + [example path]` 格式。
- **Node fetch 3xx 重定向与 SSRF 防护（L2 ESLint 规则）**：在 `eslint.config.mjs` 中通过 `no-restricted-syntax` 禁用 `fetch(..., { redirect: "error" })`（会直接抛 `TypeError: fetch failed`），统一改用 `redirect: "manual"` 并显式检查 `3xx` 状态码。
- **仓库级 `verify:coldstart` 与 SHA 绑定交付门禁**：业务仓库须提供 `verify:coldstart`（如 `scripts/smoke-coldstart.mjs`）验证隔离生产冷启动（健康 `200`、静态入口 `200`、未鉴权保护接口 `401`）；所有 PR 转正/合并前须通过 `/home/stitch/.local/bin/stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha>` 输出 `GATE_PASS`。
- **切勿将纯规范参考仓（如 `lurenyi4/triad-delivery`）接入工作区业务仓库列表**：否则巡检会遍历它并误报缺少 Playwright E2E，拉低覆盖率指标。

## 五、新工作区一键迁移操作清单

### 第 1 步：初始化工作区基础连接与权限预检

- 在新工作区仅连接你的业务 GitHub 仓库（不要连接 `lurenyi4/triad-delivery`），且各仓库默认基础分支覆盖保持为空（直接指向 `main`）。
- **GitHub App 权限预检**：确认对各业务仓库拥有创建/更新/关闭 Draft PR 及转为正式 PR 的写权限；若启用自动合并策略，确认拥有向 `main` 合并 PR 的写权限且分支保护允许直接合并、不强制阻塞在远程 GitHub Actions CI 检查上（未合入前按第 9 条不阻塞后续波次）。
- 如启用这 7 个内置改良模板 Loop（`competitor-parity`、`product-excellence`、`cicd-best-practices`、`code-health`、`web-accessibility`、`performance-optimization`、`security-hardening`），均设为 `CREATE_SUGGESTIONS`。

### 第 2 步：一键导入全局偏好与跨仓库主题规范（直接复制发给新工作区 Stitch）

**Prompt 1（写入全局置顶偏好 + 跨仓库避坑规范与目标交付协议）**：

```text
请完成以下两项全局配置写入：

A. 写入全局置顶偏好（始终生效，全部标注为用户直接要求）：

1. 所有技术与架构决策均自主决定并推进，无需就细节向我确认（"能自己决策的就别找我"）。
2. 编码任务完成后不等待、不依赖 GitHub Actions CI/CD，以沙盒全量本地验证（构建、Lint/静态棘轮、类型检查、单元/集成与确定性负例/边界反例测试、Playwright E2E / CLI E2E，以及仓库级 verify:coldstart 最终交付产物冷启动冒烟——复制仅含构建产物与生产清单至仓库外隔离临时目录或全新非 root 容器，仅装生产依赖并以生产模式启动，校验健康检查 200、静态 Web 入口 200、未鉴权受保护接口 401 后干净回收）+ 彻底 Code Review（实现与证据席 + 本体与真值接地席；当仓库存在权威设计文档如 docs/、ADR、核心路线图/规格且改动涉及用户面向表层时，本体与真值接地席必须核对文档承诺与新增后端/核心能力已真实接通至用户可达入口并清理遗留脚手架/桩代码，杜绝半成品滞留底层；CR 必须驳回缺少确定性负例/边界反例测试的 PR）作为权威准入与合并门禁；强制通过 /home/stitch/.local/bin/stitch-delivery-gate 将 5 项检查（tests、e2e、coldstart、seat_evidence、seat_ontology = PASS）精确绑定记录到 <owner/repo>@<head_sha>（任何新提交自动令旧 SHA 审批失效，须重跑），仅当 stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha> 输出 GATE_PASS 后，才可将 PR 转为正式 PR（Ready for review）并在仓库权限允许时直接自动合并到 main/默认分支（此前保持 Draft 严禁提前合并；如显式要求人工合并则保持 Ready 等待我合并）。
3. 按 Loop 类型区分自治级别：核心目标 / 从零构建类 Loop 在核心目标未完成前设为 CREATE_ASSETS，发现缺口自动推进为编码任务与 PR；改良 / 优化 / 审计类 Loop（Code Health、CI/CD、Performance、Product Excellence、Web Accessibility、Competitor Parity、Security Hardening）保持 CREATE_SUGGESTIONS，产出建议待我显式审批；例外：Full-Repo Correctness Audit & E2E Acceptance 属于工程兜底与门禁执行 Loop，设为 CREATE_ASSETS，并执行持续审计—修复收敛闭环（全仓审计 -> 修复 [每条 P0/P1 的 start_coding_task 与 send_task_message 指令均强制要求 Attack the Premise + 全仓 Sibling Sweep，单轮通扫并修复全仓所有同模式兄弟调用点，而非仅修被引用的具体 file:line] -> 双席 CR [实现与证据席 + 从 Ultimate Goal 重判偏离而不锚定旧清单的全新空白上下文本体席] -> 沙盒全量本地验证 [构建/Lint/类型检查/单元与集成测试 + verify:coldstart 仓库外隔离打包冷启动冒烟 + 真实环境 Playwright E2E / CLI E2E] -> SHA 绑定 stitch-delivery-gate verify [精确 PR Head SHA 上输出 GATE_PASS <owner/repo>@<head_sha> checks=5/5]）；修复 PR 达到 GATE_PASS <owner/repo>@<head_sha> checks=5/5 后严禁停下来等待人工 GitHub 合并或跳过未变更 SHA，必须立即在该 PR Head 上发起新一轮全新零锚点全仓本体复审，直至连续 2 轮零锚点全仓复审均返回 CLEAN（0 Critical / 0 Major）（仅当该 SHA 已记录满连续 2 轮 CLEAN 后，常规 6 小时巡检才可跳过未变更 SHA）；审计修复循环中严格仅修复已证实的 Critical/Major（P0/P1）问题，显式跳过 Minor（P2/P3）项以确保每波次干净收敛、杜绝吹毛求疵的来回拉扯或无止境打磨（Minor/P2/P3 观察可在有价值时记录为可选 backlog/建议，但绝不阻塞收敛或触发修复补丁）；同时任何复发 >= 2 次的同类缺陷必须升格为自动化 L1/L2 静态门禁（ESLint / TypeScript / AST / 脚本棘轮，含禁用 redirect: "error"、check:lines <= 500 棘轮、禁用未经运行时 Schema 校验的 response.json() 强转如 (await response.json()) as Foo，以及禁用将原始 ctx.payload 直接透传至执行/合并驱动）。
4. 所有 Loop 检查与指标度量必须针对最新活跃分支或最新 Open PR Head（含历史遗留栈式 PR 顶部），而非只检查 main。
5. 所有 Loop 仅在目标仓库空闲（无活跃编码任务）时执行检查；若仓库正在开发中，动态将编码任务完成事件触发器挂载到最新编码任务上，避免并行误报；同时落实防体验走查饥饿机制：若某仓库处于连续开发波次导致建议/体验类 Loop 反复被跳过，必须在阶段性里程碑或每 N 个开发波次/收口轮次强制触发一次冷启动真实人类用户走查，防止 UX 与端到端体验回归长期饥饿。
6. 所有含 UI / HTTP 流程的项目必须使用 Playwright 进行真实端到端验收（非 UI 运行时 / CLI 项目须有真实 CLI/进程 E2E），并将可复用 E2E 测试资产（配置、POM、Fixtures、Specs）持久化提交至仓库并可通过本地验证命令直接运行，同时每个业务/应用仓库必须提供仓库级 verify:coldstart 脚本（如 package.json 接入 scripts/smoke-coldstart.mjs，在仓库外隔离临时目录或全新非 root 容器中仅用构建产物与生产清单安装纯生产依赖并生产模式冷启动，校验健康 200、静态 Web 入口 200、未鉴权受保护接口 401 后干净回收），不等待也不依赖远程 GitHub Actions CI/CD；且 E2E 验收必须彻底——除单功能/自动化 E2E Specs 外，必须派发无历史上下文（blank-context）的子 Agent 扮演真实人类用户，从零状态真实入口（未登录态 / 首次打开着陆页 / 首次 CLI 调用）出发，通过真实浏览器（或 CLI 入口）走完完整端到端核心业务旅程（如浏览/登录 → 创建/下单/提交 → 状态流转 → 刷新/持久化校验），严禁通过注入内部状态/Token 或直跳深层子路由跳过真实入口并冒充全链路 E2E；每个新功能或缺陷修复必须在仓库测试套件中包含确定性负例/边界反例测试（覆盖 0 与 falsy/|| 回退改用 ??、空或畸形 HTTP 200 的 fail-closed 处理、false 状态保留不被 UI/API 吞掉、既有文件/标记/请求头冲突处理），缺少此类负例测试的 PR 由 CR 一律驳回；前端 UI/UX 一律按绿地原则在交互可改进时直接重构优化。
7. 所有仓库的 PR 只允许直接提到 main（禁止创建指向其他 feature 分支的 stacked PR，禁止将工作区默认基础分支覆盖设为 feature 分支）。
8. 所有项目均为绿地/新项目：只要能更好达成核心目标，允许大段删除或重写历史代码，不保留沉没成本或向后兼容垫片。
9. 全局任务或后续波次不因前序 PR（含 Draft PR 或待合并正式 PR）未合并进 main 而阻塞：若前序 PR 尚未合入，直接在该 PR 分支上继续开发（或带入后续推进），保持所有新/更新的 PR 直接面向 main 分支，并自主撤回/关闭已过期或被替代的旧 Draft PR。
10. 阶段性或未完成验收的 PR 必须先以 Draft 形式提出（防止误合并）；过期或已被替代的 Draft PR 由你自主撤回/关闭；完成全部沙盒本地全量验证与彻底 CR 后再转为正式 PR（Ready for review），并在权限允许时按第 2 条直接合并到 main（不等待远程 GitHub Actions CI/CD；如显式要求人工合并则保持 Ready 等待我合并）。
11. 跨工作区默认目标交付协议与职责分工：日常问答、需求澄清、调研分析与非代码类复杂交付遵循工作区主题记忆 topics/diamond-delivery-spec.md（对应本仓库 diamond-delivery.md 的 # 钻石 · 目标交付 规范）；代码 PR 验收与全仓自动化巡检在此基础上叠加 full-audit-and-e2e 与 stitch-delivery-gate 硬门禁体系（已有专用协议时不重复叠加通用席位）。

B. 写入跨仓库通用避坑主题记忆与目标交付协议：

- 若仓库仍保留 GitHub Actions 工作流，SHA-256 Git 仓库（64 位 Commit Hash）禁用 actions/checkout@v4（会报 client sha1; server sha256 失败），统一改用原生 git clone --depth 1 --branch "$BRANCH"（或 git init --object-format=sha256 + git fetch）配合最小只读权限。
- L1/L2 静态门禁与 >= 2 次复发缺陷自动升格（eslint.config.mjs / TypeScript / AST / check:lines，沙盒本地执行，不依赖远程 GitHub Actions CI/CD）：任何复发 >= 2 次的同类缺陷必须升格为自动化 L1/L2 静态门禁；除在 eslint.config.mjs 中通过 no-restricted-syntax 禁用 fetch(..., { redirect: "error" })（改用 redirect: "manual" + 显式检查 3xx 状态码）与通过 check:lines 强制单文件 <= 500 行上限及存量超限文件冻结棘轮外，明确落地禁用未经运行时 Schema 校验的 response.json() 强转（如 (await response.json()) as Foo）以及禁用将原始 ctx.payload 直接透传至执行/合并驱动；所有 L1/L2 静态报错消息必须采用 [banned] + [replacement] + [example path] 格式。
- 业务/应用仓库必须提供仓库级 verify:coldstart 脚本（如 scripts/smoke-coldstart.mjs）执行隔离生产冷启动冒烟（健康 200、静态 Web 入口 200、未鉴权受保护接口 401）；所有 PR 转正/合并前必须通过 /home/stitch/.local/bin/stitch-delivery-gate 记录 5 项检查（tests/e2e/coldstart/seat_evidence/seat_ontology = PASS）且 verify 输出 GATE_PASS（新提交自动失效须重跑）。
- 将 Stitch-loops 仓库根目录 diamond-delivery.md 中的 # 钻石 · 目标交付 完整原文（添加标准 YAML description frontmatter 后，逐字保留第 0–7 节正文）保存至工作区主题记忆 topics/diamond-delivery-spec.md，供全局置顶偏好第 11 条与 full-audit-and-e2e Skill 引用。
```

> 发送 Prompt 1 时，请将同仓库根目录 `diamond-delivery.md` 的完整原文一并附在消息末尾（或直接让新工作区 Stitch 从 `Stitch-loops` 读取）。

### 第 3 步：创建全仓审计 Loop、指标与 `full-audit-and-e2e` 自定义 Skill

**Prompt 2（创建 Loop、3 项指标并立即绑定 `full-audit-and-e2e` Skill）**：

```text
请帮我创建一个新的 Loop，并绑定自定义 Skill：

1. 创建 Loop：

Title: Full-Repo Correctness Audit & E2E Acceptance
Autonomy Level: CREATE_ASSETS
Objective: Ensure end-to-end correctness, cross-file data-flow integrity, non-prompt L1/L2/L3 hard-gate enforcement (including repo-level verify:coldstart, deterministic negative/boundary tests, ESLint/TypeScript/AST/line-ceiling ratchets promoting >= 2x recurring defect classes, and SHA-bound stitch-delivery-gate), and polished UX across all connected workspace repositories through unbiased full-repo static audits, real-environment Playwright E2E acceptance, and greenfield frontend redesigns.
Description: Run unbiased full-repo static walkthroughs without preset KPIs, verify end-to-end flows with Playwright and repo-level verify:coldstart in real environments, enforce deterministic negative/boundary tests, L1/L2 static ESLint/TypeScript/AST/line-ceiling rules (promoting any >= 2x recurring defect class), and SHA-bound stitch-delivery-gate (GATE_PASS <owner/repo>@<head_sha> checks=5/5), persist reusable E2E test assets, and redesign awkward frontend UX under greenfield rules. Execute a continuous audit-remediation loop (Full-Repo Audit -> Fix [mandating Attack the Premise + repo-wide Sibling Sweep in every P0/P1 dispatch] -> Two-Seat CR -> Full Local Verification -> SHA-bound stitch-delivery-gate verify) without pausing for manual GitHub merge or skipping unchanged SHAs after GATE_PASS <owner/repo>@<head_sha> checks=5/5—immediately run a fresh zero-anchor full-repo ontology re-audit on that PR head until 2 consecutive zero-anchor full-repo re-audits return CLEAN (0 Critical / 0 Major), strictly fixing only confirmed Critical/Major (P0/P1) issues and explicitly skipping Minor (P2/P3) items (optional backlog/suggestions only, never blocking convergence or triggering remediation patches). Only audit idle repos at the latest active branch/PR head.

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

1. 在该常驻任务会话下注册一个每 6 小时运行一次的定时触发器（0 */6 * * * UTC）。
2. 每次定时或事件唤醒时，先检查所有已连接业务仓库、活跃编码任务及现有触发器；若某仓库有活跃编码任务，跳过审计并确保已挂载编码任务完成事件触发器，实现空闲后立即自动唤醒；同时跟踪连续开发波次导致的跳过计数，若建议/体验类 Loop 反复被跳过，必须在阶段性里程碑或每 N 个开发波次/收口轮次强制触发一次冷启动真实人类用户走查（防体验走查饥饿）。
3. 对空闲且满足以下任一条件的仓库执行全套审计：(a) 有新提交（最新活跃分支 / Open PR Head SHA 不同于该 Loop 跨运行笔记中的已审计 SHA 账本），或 (b) 正处于活跃审计—修复—复审—门禁闭环中，或当前 PR Head SHA 尚未记录满连续 2 轮 CLEAN（0 Critical / 0 Major）零锚点全仓本体复审（严禁跳过未变更 SHA；仅当该 SHA 已记录满连续 2 轮 CLEAN 后，常规 6 小时巡检才跳过未变更 SHA）。审计前优先确保读取最新版本的 full-audit-and-e2e 规范（若本地 Skill 缓存陈旧则回读工作区文件 skills/full-audit-and-e2e.md），严格执行并行零锚点静态与本体审计（含设计承诺到用户入口的兑现核对、L1/L2 静态门禁核查——含 ESLint no-restricted-syntax 禁用 redirect: "error"、check:lines <= 500 行棘轮、禁用未经运行时 Schema 校验的 response.json() 强转如 (await response.json()) as Foo、禁用原始 ctx.payload 直接透传至执行/合并驱动，以及复发 >= 2 次同类缺陷的 L1/L2 升格核查、确定性负例/边界反例测试核查）、真实环境 Playwright / CLI E2E 验收（含派发无历史上下文子 Agent 从零状态真实入口如未登录态/首次着陆页/首次 CLI 调用出发走完完整端到端核心业务旅程、严禁注入内部状态/Token 或直跳深层子路由冒充全链路 E2E、仓库级 verify:coldstart 隔离生产冷启动冒烟校验健康 200 / 静态入口 200 / 未鉴权保护接口 401，以及桌面 1280x800 + 移动 390x844 截图与 0 报错）及 3 项指标记录。
4. 审计后同步更新 Full-Repo Correctness Audit & E2E Acceptance Loop 的 Tasks（Insights）状态与已审计 SHA 账本（含该 SHA 的连续 CLEAN 零锚点复审计数）；仅针对新发现的已证实 Critical/Major（P0/P1）问题，严格遵循 full-audit-and-e2e §4（修前 Attack the Premise + 强制每条 P0/P1 start_coding_task 与 send_task_message 指令包含 Attack the Premise + 全仓 Sibling Sweep，单轮通扫并修复全仓所有同模式兄弟调用点而非仅修被点名的具体 file:line + Class A/B/C 熔断）、§6（任何复发 >= 2 次的同类缺陷必须升格为自动化 L1/L2 静态门禁）与 §1.1/§1.4（显式跳过 Minor/P2/P3 项——可记录为可选 backlog/建议，但绝不阻塞收敛或触发修复补丁；去重后自动派发修复任务并编码 §2/§5/§6 要求，PR 仅提向 main，阶段性/未验收 PR 先提 Draft 并自主撤回过期 Draft；不等待、不依赖 GitHub Actions CI/CD，以沙盒全量本地验证、确定性负例反例测试与双席 CR [实现与证据席 + 从 Ultimate Goal 重判偏离而不锚定历史清单的全新空白上下文本体席] 作为准入与合并门禁，并强制通过 /home/stitch/.local/bin/stitch-delivery-gate 记录 5 项检查 tests/e2e/coldstart/seat_evidence/seat_ontology = PASS 绑定精确 <owner/repo>@<head_sha>，新提交自动失效须重跑，仅当 stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha> 输出 GATE_PASS <owner/repo>@<head_sha> checks=5/5 后再转为正式 PR 并在权限允许时直接合入 main，或按显式要求保持 Ready 等待合并；达到 GATE_PASS <owner/repo>@<head_sha> checks=5/5 后严禁停下来等待人工 GitHub 合并或跳过未变更 SHA，必须立即在该 PR Head 上发起新一轮全新零锚点全仓本体复审，循环重复直至连续 2 轮零锚点全仓复审均返回 CLEAN [0 Critical / 0 Major]）。
5. 仅在本次确实执行了审计（含新提交或未满连续 2 轮 CLEAN 的复审）时向本对话汇报摘要；若所有空闲仓库均无新提交且当前 SHA 均已记录满连续 2 轮 CLEAN，保持静默不发空汇报。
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

## 1. Execution Model, Idle-Only & Repo Mode
1. **Role Separation (Patrol vs Coding Task vs PR Review)**:
   - **Patrol / Loop Sessions (`tasks/loop/...`)**: Strictly read-only on repositories (`clone_repository`, `gh_read_only`). Output Loop insights, solutions, and metric points via `system-workflow`. Respect Loop autonomy by goal type: for audit/improvement Loops (`CREATE_SUGGESTIONS`), keep insights/solutions for explicit user approval; for `CREATE_ASSETS` Loops (`<Goal ID>`), let solution creation auto-trigger `intakes/start_task/<assessment_id>` (dispatch via `weaver_inbox_send` only if no auto-kickoff occurs, checking active tasks and `~/memory/default/tasks/` first to avoid duplicates).
   - **Coding Task Sessions (`tasks/<id>`)**: Never edit, revert, or commit `/tmp/repos/` directly. Encode the engineering, E2E, UX, L1/L2 static gate, and hygiene requirements from §2, §5, and §6 directly into `start_coding_task` / `send_task_message` prompts, and **mandate `Attack the Premise` + repo-wide `Sibling Sweep` in every P0/P1 `start_coding_task` and `send_task_message` prompt** so the coding agent sweeps and fixes all same-pattern sibling call sites across the entire repository in one pass rather than patching only the specific cited `file:line` instances. Open staged or unverified PRs as **Draft PRs** to prevent premature merges, and autonomously close/withdraw stale or superseded Draft PRs. Do **not** wait for or rely on GitHub Actions CI/CD as an admission or merge gate; instead, use **full local verification in the sandbox** (build, lint/`check:lines` ratchet, typecheck, unit/integration + deterministic negative/boundary counterexample tests, Playwright E2E / CLI E2E, and repo-level `verify:coldstart` clean-artifact cold-start smoke) + **thorough Code Review (Evidence/Implementation Seat + Ontology & Truth-Grounding Seat)** inspecting `get_pull_request_description`, `get_pull_request_diff`, and `list_pr_review_comments` as the authoritative gate. In particular, when authoritative design docs (`docs/`, ADRs, core roadmaps/specs) exist and changes touch user-facing surfaces, the **Ontology & Truth-Grounding Seat** must perform a **Spec-to-Entrypoint Wiring Check** verifying that documented commitments and newly added backend/core capabilities are genuinely wired to user-reachable entry points and that legacy scaffolding/stubs are cleaned up rather than leaving half-finished work idle in lower layers; **Code Review MUST reject PRs lacking deterministic negative/boundary counterexample tests**.
   - **Sandbox SHA-Bound Delivery Gate (`/home/stitch/.local/bin/stitch-delivery-gate`)**: Record all 5 required checks (`tests`, `e2e`, `coldstart`, `seat_evidence`, `seat_ontology` = `PASS`) bound to the exact `<owner/repo>@<head_sha>`. Any new commit automatically invalidates prior SHA approvals and requires re-running the gates. `stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha>` MUST output `GATE_PASS` before marking a PR **Ready for review** or automatically merging directly into `main` (or default branch) when repository permissions allow (or leaving Ready for merge when explicit human merge is requested).
2. **Idle-Only & Latest-Branch Resolution**:
   - Check `list_tasks(filter='state = "ACTIVE"')` first. If an active coding task targets the repository, register `create_trigger(event={"type": "task_completed", "task_id": ...})` (avoiding duplicates) and defer auditing until idle. Inside `tasks/loop/<loop_id>/<exec_id>` runs, target `target_session_tag="tasks/YYYYMMDD-..."` (or `spawn_fresh_session=true`) rather than the current ephemeral run, and finalize the run with `complete_insight_run(incomplete_reason=...)`.
   - **Anti-Starvation for UX/Experience Walkthroughs**: If a repository remains in continuous development waves causing suggestion/experience-oriented Loops to be skipped repeatedly, forcibly trigger a cold-start real-human-user walkthrough (starting from a zero-state real entry point) at phase milestones or every N waves/closing rounds so UX and end-to-end regressions never starve indefinitely.
   - When idle, inspect open PRs/branches via `gh_read_only` to find the latest active branch or open/stacked PR head, and pass `branch=<head_branch>` to `clone_repository`. **Unchanged SHA Ledger Rule**: During an active audit-fix-review-gate cycle, or whenever `< 2` consecutive `CLEAN` (`0 Critical / 0 Major`) zero-anchor full-repo ontology re-audits have been recorded on the current PR head SHA, do **NOT** skip the unchanged SHA—continue running fresh zero-anchor full-repo re-audits until 2 consecutive `CLEAN` rounds are recorded; only skip unchanged SHAs on routine 6h patrol scans once `>= 2` consecutive `CLEAN` rounds have already been recorded for that SHA.
3. **Decoupled `repo_mode` (`greenfield` vs `brownfield`)**:
   - Determine `repo_mode` up front for backend/data/architecture work: `greenfield` favors optimal from-scratch design; `brownfield` protects live production behavior via minimal changes and safe ablation (preserving existing backend/API contracts unless explicitly scoped) unless long-term root-cause debt payoff clearly outweighs blast radius.
   - **Frontend UX Exception**: Regardless of `repo_mode`, frontend UI/UX always applies greenfield redesign rules whenever interactions can be improved.
4. **Continuous Audit-Remediation Convergence Cycle (`2 Consecutive CLEAN Rounds`) & Strict `Critical`/`Major` (`P0`/`P1`) Fix-Only Scope**:
   - **Closed-Loop Convergence Cycle (No Post-`GATE_PASS` Pause)**: For `Full-Repo Correctness Audit & E2E Acceptance` loops, execute the continuous closed loop: **Full-Repo Audit -> Fix** (mandating `Attack the Premise` + repo-wide `Sibling Sweep` in every P0/P1 `start_coding_task` and `send_task_message` prompt so all same-pattern sibling call sites across the entire repository are fixed in one pass rather than only the cited `file:line` instances) **-> Two-Seat CR** (Evidence/Implementation Seat + fresh blank-context Ontology Seat re-evaluating from the Ultimate Goal without anchoring on prior checklists) **-> Full Local Verification** (build/lint/typecheck/unit/integration + `verify:coldstart` isolated out-of-repo packaging smoke + real-environment Playwright E2E / CLI E2E) **-> SHA-bound `stitch-delivery-gate verify`** (`GATE_PASS <owner/repo>@<head_sha> checks=5/5` on the exact PR head SHA). After a remediation PR reaches `GATE_PASS <owner/repo>@<head_sha> checks=5/5`, do **NOT** pause waiting for manual GitHub merge or skip unchanged SHAs—**immediately run a fresh zero-anchor full-repo ontology re-audit on that PR head until 2 consecutive zero-anchor full-repo re-audits return `CLEAN` (`0 Critical / 0 Major`)**.
   - **Strict `Critical`/`Major` (`P0`/`P1`) Fix-Only Scope**: During audit-remediation cycles, **fix ONLY confirmed `Critical` and `Major` (`P0`/`P1`) issues**. Explicitly **skip `Minor` (`P2`/`P3`) items** during remediation cycles so each wave converges cleanly without nitpick churn or endless polish loops (`Minor`/`P2`/`P3` observations may be logged as optional backlog/suggestions if useful, but must not block convergence or trigger remediation patches).

## 2. Core Principles & Signal Discipline
1. **Foundational Thinking & Subtract Before You Add**: Name core data shapes, state ownership, and invariants before proposing control-flow changes. Remove obsolete adapters, dead paths, and workaround wrappers before adding new code.
2. **Falsification, Sibling Sweep & `[pre-existing]`**:
   - Sweep all sibling paths (`create/update/start/stop/empty/rollback`), concurrency/crash-recovery/`liveness` (deadlocks/livelocks), and external callers in one pass.
   - Every blocking finding (`[critical]` / `[major]`, i.e. `P0`/`P1`) must trace a concrete source call chain (`file:line | trigger & impact | falsification check | root-cause deletion/fix`). Downgrade unverified speculation or style nits to `[minor]`/`[nit]` (`P2`/`P3`) or omit them, and explicitly skip `[minor]`/`[nit]` (`P2`/`P3`) items during audit-remediation cycles (they may be logged as optional backlog/suggestions if useful, but must not block convergence or trigger remediation patches).
   - For diff/PR-scoped reviews, mark untouched legacy issues `[pre-existing]` (or `[pre-existing] [critical]`/`[major]` for core-path P0/P1 defects) so the owning session decides priority.
3. **Empirical Proof & Benchmark Discipline**:
   - "Build passed" is not proof. Verify the real built artifact at the user entrypoint with real outputs, DB/persistence readbacks, or Playwright screenshots/traces. Classify results strictly as `VERIFIED`, `NOT VERIFIED`, or `INCONCLUSIVE`, and always end with `Not checked: <blind spots>`.
   - **Explain the Number (7-Point Benchmark Checklist)**: Never claim perf/latency/memory gains without verifying: (1) same build profile, (2) warm vs cold state, (3) target code executed, (4) realistic input scale, (5) multiple runs + median/tail variance, (6) noise controlled, (7) bottleneck explained (`faster` / `slower` / `no measurable difference` / `inconclusive`).
4. **Live Primary Sources & Version Verification**:
   - For time-sensitive facts, external specs, or third-party libraries, actively search the web for current authoritative primary sources and actual library source code, verifying versions, release/update dates, and applicability conditions. If reliable primary sources conflict and cannot be resolved by authorized testing, list the sources and discrepancies, explain the impact, and mark affected conclusions `INCONCLUSIVE` rather than silently picking one or relying on stale docs.

## 3. Parallel Zero-Anchor Static & Ontology Audit
Never audit with a single anchored pass. Dispatch fresh, blank-context read-only subagents (`TypeName="self"`, `Model="inherit"`) in parallel:

- **Subagent Read-Only & Zero-Nested Constraints**: Audit subagents must run strictly read-only with `0` nested subagents, no file edits, no builds/tests/network fetches during static passes, and no mutating API calls (`insight_api`, `assessment_api`, `goal_api`, `start_coding_task`). Only the main session harvests findings and dispatches work.
- **Strict Anti-Anchoring**: `INITIAL_FULL`, `STAGE_2_FULL`, `ONTOLOGY_AUDIT`, and `GLOBAL_REFRAME_DIAGNOSIS` must inspect ONLY source code, tests, build/CI configs, and neutral repository docs (`README`, `AGENTS.md`, `docs/adr/`, neutral goal specs). Never inject `/tmp/existing-insights/`, `/tmp/dismissed-insights/`, prior investigation reports, PR descriptions/comments, coding task self-reported summaries, sibling review outputs, or self-reported pass banners.
- **Pass A — `INITIAL_FULL` (Full-Repo Cross-File Walkthrough)**:
  - Open with the resolved branch, base ref, and scope; if there is no pending diff (clean default branch), explicitly fall back to full-repo static walkthrough rather than returning empty.
  - Trace end-to-end call chains across files: UI / CLI / API entrypoints -> orchestrators / servers -> persistence / adapters / external drivers.
  - Hunt for silent semantic bugs: cross-file lifecycle mismatches (duplicate writes on retry, stale caches after credential/config change, missing rollback), identity/scope collisions, partial stubs hidden behind mocks, and metric/diagnostic distortion.
  - Audit test integrity: flag `vacuously true` assertions, weakened assertions, or test seams mocking away failure-prone steps. Respect E2E boundaries (stable-env core normal user flows complementing unit tests; never request meta-tests for test scripts or block on rare timing/env-drift E2E).
- **Pass B — `ONTOLOGY_AUDIT` (Three-Layer First-Principles Audit)**:
  - **Fresh Blank Seat Every Round**: Every ontology audit round MUST open a **fresh blank seat** re-evaluating drift directly from the **Ultimate Goal** rather than reusing a prior audit checklist.
  1. **Goal-Alignment, Proxy-Gap & Spec-to-Entrypoint Wiring Check**: Where have abstractions, proxy metrics, or surface patches drifted from or substituted for the real end goal? When authoritative design documents (`docs/`, ADRs, core roadmaps/specs) exist and changes touch user-facing surfaces, verify that documented commitments and newly added backend/core capabilities are genuinely wired to user-reachable entry points and that legacy scaffolding/stubs are cleaned up, preventing half-finished work from sitting idle in lower layers.
  2. **Internal Code/Model Ontology**: Enumerate every place where code exists solely to work around an underlying flawed data shape, state machine, or ownership boundary.
  3. **Greenfield Ideal vs Minimal-Change Trade-off**: Design the optimal from-scratch solution assuming zero legacy baggage, then weigh it against minimal-change & safe ablation for the declared `repo_mode`.
- **Re-Audit Rounds (`R2+` after PR/follow-up commits & Immediate Post-`GATE_PASS` Re-Audit)**: Run 3-way verification in parallel — `STAGE_1_FOCUSED` (verify each prior defect ID `VERIFIED_FIXED` vs `STILL_PRESENT` against PR diff + source + one-hop callers + local verification logs (build/lint/typecheck/tests/E2E), isolated from `STAGE_2_FULL` and cross-model verdicts, emitting `No issues found.` only when all prior IDs are `VERIFIED_FIXED`), `STAGE_2_FULL` (fresh zero-anchor full check for regressions), and a **fresh blank-seat `ONTOLOGY_AUDIT`** (re-evaluating drift from the Ultimate Goal without reusing prior audit checklists). After a remediation PR reaches `GATE_PASS <owner/repo>@<head_sha> checks=5/5`, do **NOT** pause waiting for manual GitHub merge or skip the unchanged SHA—immediately execute a fresh zero-anchor full-repo ontology re-audit on that PR head until **2 consecutive** zero-anchor full-repo re-audits return `CLEAN` (`0 Critical / 0 Major`).

## 4. Pre-Repair `Attack the Premise` + `Sibling Sweep` & Tiered Circuit Breaker
Before dispatching fixes or `send_task_message` follow-ups for any non-trivial, P0/P1, or cross-round bug:
1. **Attack the Premise (3 lines) + Mandatory Repo-Wide `Sibling Sweep`**: Name the shared hidden assumption that both the old implementation and proposed fix rely on, verify it directly against source/runtime, and instruct the coding task to reshape the data model or boundary if the premise fails. **Every P0/P1 `start_coding_task` and `send_task_message` prompt MUST mandate `Attack the Premise` + repo-wide `Sibling Sweep`**, requiring the coding agent to sweep and fix all same-pattern sibling call sites across the entire repository in one pass rather than patching only the specific cited `file:line` instances.
2. **Root-Cause Triage & Hard Breaker Limits**:
   - **Class A (Structural Whack-a-Mole)**: Defects cluster around one flawed data shape, state machine, or boundary -> **HALT incremental patching** (hard cap: 3 global rounds). Trigger at most 1 fresh zero-anchor `GLOBAL_REFRAME_DIAGNOSIS` (auditing Goal-Alignment, Internal Code/Model Ontology, and Greenfield Ideal vs `repo_mode` trade-offs, returning `GLOBAL_REFRAME_RECOMMENDED` or `LOCAL_CLOSING_ONLY`, plus shared root cause, simpler global design, patches to revert, and `Not checked:`). If it returns `LOCAL_CLOSING_ONLY`, fall back to Class B. If `GLOBAL_REFRAME_RECOMMENDED`, record the retired route in the task's session memory (`~/memory/default/tasks/...`), instruct the coding task via `send_task_message` to revert local bandaids and reframe the shared root cause, and reset the round counter to Round 1; if Class A recurs after the 1-time reframe quota is spent, halt and escalate without further patching.
   - **Class B (Isolated Boundary Fix)**: Core architecture is sound -> auto-continue minimal root-cause fixes via `send_task_message` up to `5` rounds, then halt if unresolved.
   - **Class C (Policy / Contract Ambiguity)**: Blocked on an undecided product trade-off or external contract -> halt and present neutral options.
   - **Observable Progress & 2-Round Stall Stop**: **Observable progress** means new valid evidence confirming/ruling out a hypothesis, narrowing a real counterexample, closing a verified major defect, or proving concrete outcome improvement (swapping reviewers, re-running identical checks without new information, rewording, or weakening acceptance criteria does NOT count). After **2 consecutive rounds without observable progress**, halt blind retries and switch to a more discriminating verification path or escalate with the blocker, impact, and minimal blocking decision (stricter dedicated-protocol breaker limits take precedence).
   - **Exhausted Quota Rule**: After hitting a breaker limit, never propose shipping broken code as a routine option—only offer halting to record/fix or splitting remaining blockers into tracked follow-ups.

## 5. Real-Environment E2E Acceptance & Greenfield Frontend UX
- **Real Stack Verification & `run-web-app`**: Start the actual frontend + backend + local/test persistence (mock external third-party networks only at the outer edge) and execute critical normal user flows end-to-end. For UI/HTTP workflows use Playwright; for non-UI runtime/CLI repos require real CLI/process E2E; waive E2E only for pure-docs/non-runtime changes. When Stitch runs local server/browser checks during patrol or PR review, follow the `run-web-app` skill (`start_server.sh`, never edit `/tmp/repos/`, never run `pkill`).
- **Blank-Context Real-Human-User Full-Journey Walkthrough (No-Shortcut Cold-Start)**: E2E acceptance must be thorough—in addition to single-feature / automated E2E specs, dispatch a **blank-context subagent acting as a real human user** that MUST start from a **zero-state real entry point** (logged-out / first-time landing page / first-time CLI invocation) and traverse the **complete end-to-end core business journey** via a real browser (or CLI entry point)—e.g., browse/login -> create/order/submit -> state transitions -> reload/persistence verification—to catch cross-step integration breaks where every individual feature works in isolation but the full end-to-end journey fails when chained together. It is **strictly forbidden** to skip the entry point by injecting internal state/tokens or jumping directly to deep sub-routes and calling that full-journey E2E.
- **Repo-Level `verify:coldstart` Clean Artifact / Cold-Start Packaging Smoke**: Every business/application repository MUST provide a repo-level `verify:coldstart` script (e.g., `scripts/smoke-coldstart.mjs` wired in `package.json`) that copies only built deliverables + production manifests into an isolated temporary directory outside the repo (or boots a fresh non-root container), installs prod-only dependencies, boots in production mode, verifies health (`200`), static web entrypoint (`200`), and unauthenticated protected endpoint (`401`), and tears down cleanly.
- **Persistent Reusable Assets**: Every project with a UI or HTTP workflow must maintain durable Playwright assets (`playwright.config.*`, Page Objects, fixtures/factories, specs) committed to the repo and runnable via local verification commands/scripts (without requiring remote GitHub Actions CI/CD execution).
- **Complementary Test Boundary, Mandatory Deterministic Negative/Boundary Counterexamples & Anti-Cheating**: Unit tests cover pure logic, invalid inputs, error branches, and isolated mocks; E2E tests cover real cross-module flows, error recovery (no duplicate records on retry), reload persistence, and multi-entity/role isolation. Never drop confirmed scope or substitute unrelated test suites as E2E proof. Every new feature or bug fix MUST include deterministic negative/boundary counterexample tests in the repo test suite covering: (1) `0` vs falsy/`||` fallback (using `??` instead of `||` for numeric rates/counts), (2) empty or malformed HTTP `200` fail-closed handling, (3) `false` state preservation (not swallowed by UI/API), and (4) existing file/marker/header collision handling. **Code Review rejects PRs lacking deterministic negative counterexamples.**
- **Post-Fix Retest Lock, 3-Condition Pass Gate, `2 Consecutive CLEAN Rounds` Convergence Criteria & SHA-Bound Delivery Gate**: Substantive deliveries and code PRs may only pass when **all 3 conditions** hold simultaneously: (1) both independent blank seats explicitly `APPROVED` the same frozen candidate, (2) `0` confirmed open `Critical`/`Major` (`P0`/`P1`) findings and no unresolved major counterexamples, and (3) all required acceptance evidence is valid for the exact candidate (and for code PRs, `/home/stitch/.local/bin/stitch-delivery-gate verify --repo <owner/repo> --sha <head_sha>` outputs `GATE_PASS <owner/repo>@<head_sha> checks=5/5`, requiring `tests`, `e2e`, `coldstart`, `seat_evidence`, `seat_ontology` = `PASS` bound to `<owner/repo>@<head_sha>`, with any new commit automatically invalidating prior SHA approvals). For `Full-Repo Correctness Audit & E2E Acceptance` loops, execute the full cycle (**Full-Repo Audit -> Fix -> Two-Seat CR -> Full Local Verification -> SHA-bound `stitch-delivery-gate verify`**), and after a remediation PR reaches `GATE_PASS <owner/repo>@<head_sha> checks=5/5`, do **NOT** pause waiting for manual GitHub merge or skip unchanged SHAs—**immediately run a fresh zero-anchor full-repo ontology re-audit on that PR head until 2 consecutive zero-anchor full-repo re-audits return `CLEAN` (`0 Critical / 0 Major`)**, while strictly skipping `Minor` (`P2`/`P3`) items (optional backlog/suggestions only; never blocking convergence or triggering remediation patches). Any `NOT_VERIFIED` or `INCONCLUSIVE` E2E result, missing `GATE_PASS <owner/repo>@<head_sha> checks=5/5`, or failure of any of the 3 conditions requires keeping the PR in **Draft** status and hard-blocks marking it Ready for review, merging, or completing the task until a fresh `VERIFIED` run and `GATE_PASS <owner/repo>@<head_sha> checks=5/5` pass on the latest post-fix commit (autonomously close/withdraw any stale or superseded Draft PRs).
- **Greenfield Frontend UX Redesign & Visual Proof**: Never treat awkward UI as sacred. Whenever interactions are clunky, fragmented, overly technical, or hide critical state/errors, instruct the coding task (or redesign cleanly under greenfield rules while preserving brownfield backend/API contracts unless scoped), capture Playwright screenshots at desktop (`1280x800`) and mobile (`390x844`), inspect them via `view_file`, and assert zero `console.error` / `pageerror` events.

## 6. Trust Inverse-Pyramid, Platform Reuse & AI-Ready Hygiene
- **Platform Reuse Check**: Before building custom pools, caches, locks, queues, schedulers, or rate limiters, inspect real library versions/source to rule out missing timeouts or swallowed cancellation and prefer official/existing primitives; any new custom infra requires a brief selection rationale (root-cause check, candidates, exact repo path) + ADR + static arch allowlist.
- **Defect-to-Rule Promotion (`>= 2x` Recurring Defect Classes -> Automated L1/L2 Static Gates)**: Check `insight_api:list_insights` and workspace memory (`~/memory/default/`) to detect recurring defect classes; whenever a defect class recurs `>= 2` times, **MANDATE promoting it to an automated L1/L2 static gate (ESLint / TypeScript / AST / script ratchet)** following the hierarchy **L1 compile/type/narrow API > L2 static lint/arch/ratchet > L3 property/E2E regression > L4 minimal prose** (justify if L1 fails). Enforce concrete L1/L2 static gates in `eslint.config.mjs`, TypeScript/AST checks, and `check:lines`:
  - Ban `fetch(..., { redirect: "error" })` via `no-restricted-syntax` (require `redirect: "manual"` + explicit `3xx` status inspection).
  - Enforce a per-file `<= 500` line ceiling with a legacy freeze ratchet (`check:lines`).
  - Ban **unvalidated `response.json()` casts** (e.g., `(await response.json()) as Foo` without runtime schema validation).
  - Ban **raw `ctx.payload` pass-throughs** into execution/merge drivers (require explicit schema validation/narrowed parsing before dispatch).
  - Require actionable lint error messages formatted as **`[banned] + [replacement] + [example path]`**. Delete redundant L4 prose once enforced.
- **Legacy Freeze & Comment Hygiene**: Freeze oversized legacy files so ceilings only ratchet down (extract a cohesive collaborator before adding logic). Strip narrative/excuse comments; temporary compromises require `shortcut: ..., upgrade_when: ...`.
- **Keep Workspace AI-Ready & Neutral**: Maintain clean, objective navigation and goal docs without self-congratulatory pass banners, `OPEN`/`not started` stale markers, or incremental patch essays.
```
