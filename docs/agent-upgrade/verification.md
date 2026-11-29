# 变更与验收记录

## 修复版 3.1.0-sysu.5

| 范围 | 实现文件 | 验收 |
| --- | --- | --- |
| 定时任务 | `src/modules/automation/{data/schema,main/service,main/execute,view/AutomationTimeline}.ts[x]`、`src/core/agent/{pi,session/run,environment}.ts`、`src/app/renderer/workbench/WorkbenchShell.tsx` | 手动和定时执行真实调用现有循环，执行记录可打开会话；工具调用文本不能充当成功结果 |
| 课表 | `src/modules/todo/{contract,main/store,view/TodoView,view/TodoDetail}.ts[x]`、`src/sysu/timetable/index.ts` | 导入、显示、查看、移除课程同步反映在待办页 |

## 统一模型版 3.1.0-sysu.6

新增 `src/core/agent/model-gateway.ts` 与 `src/modules/settings/view/agent/ModelGatewayForm.tsx`。修改提供商读写、Pi 会话工厂、模型 IPC 和模型设置页。安装包在隔离的 Windows 用户目录验证了旧配置加密迁移、温度进入流式请求，以及定时任务和课表回归。

## 学习规划版 3.1.0-sysu.7

| 阶段 | 主要变更 | 验收重点 |
| --- | --- | --- |
| M0 | `docs/agent-upgrade` 审计、现状和实施计划 | 核对数据、运行时和页面入口 |
| M1 | `src/core/agent/model-gateway.ts`、凭据存储和模型设置 | 会话默认与保留选择，旧密钥迁移，流式输出 |
| M2 | `src/modules/memory`、本地 SQLite 与记忆中心 | 候选审核、分领域授权、来源历史、敏感内容拦截与导出 |
| M3 | `src/core/agent/specialists.ts`、现有 Pi 会话工厂 | 注册真实工具，校验输入输出，限制允许调用的工具，记录执行时间和状态。输入输出可按执行对话追查 |
| M4 | `src/modules/learning-planner/view/ProfileInterview.tsx` 与规划代理 | 三类学段建档、已确认的学习记忆带入、模型实际调用规划工具 |
| M5 | `src/modules/learning-planner/course-source.ts` 与中大课程适配 | 复用现有课程项目，建立七份 Markdown，用户手改触发冲突检查 |
| M6 | `src/modules/learning-planner/main/service.ts` | 新建、调整及完成待办需批准，调度可触发复盘，记录生成和审批 |
| M7 | `src/app/{modules,views}.ts`、助手和记忆界面、使用与升级文档 | 类型、静态检查、完整测试、Windows 成品启动和端到端测试 |

Windows 端到端试验使用本机模拟模型和独立用户数据。它走真实流式协议、Pi 工具循环、SQLite、IPC 和桌面页面。配置你常用的模型后仍需做一次真实联网任务测试；不同模型的工具调用质量与网页搜索覆盖范围由提供商决定。跨领域检索已接入学习规划助手，其他专业助手可通过注册接口接入。

## 最终测试结果

- `pnpm run typecheck`、`pnpm run lint` 和 `pnpm build:bundle` 通过。
- 完整测试 `pnpm test --maxWorkers 4 --testTimeout 15000` 通过，172 个测试文件，839 项测试。并发打包期间的默认时限运行出现超时和临时文件占用，限制同时运行的测试文件后通过。
- Windows 桌面端验证了三个学段的建档分支、从记忆带入学校、定时任务对话、已导入课表、七个 Markdown 文件、授权记忆范围、工具真实响应、文件与待办冲突拦截、审核写入、后台调度触发复盘和窄窗口布局。
- 以旧版任务表结构启动新版，迁移后仍能读取旧任务和执行结果。以旧版明文模型配置启动新版，已迁入系统加密凭据且可继续用原模型。
- 从测试安装器提取应用后，应用归档与桌面验收用归档的 SHA-256 一致。提取成品通过启动冒烟检查。

安装器 `Dela-SYSU-v3-3.1.0-sysu.7-win-x64.exe`，181,164,099 字节。Windows 签名检查为未签名。

SHA-256 `985e2ef99ad029a63521f1c8d69fde4dce66edf9ee5c282a748f7d606bdd79a7`
