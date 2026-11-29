# Dela 中大版贡献指南

Dela SYSU 基于 [Chang-Yo/Dela](https://github.com/Chang-Yo/Dela)，由中大版维护者独立适配。本指南适用于 [080128-power/Dela-SYSU](https://github.com/080128-power/Dela-SYSU)。当前公开发行包为 Windows x64 测试版。

## 如何参与

- 在[本仓库的 Issues](https://github.com/080128-power/Dela-SYSU/issues)报告问题或提出功能建议。请附应用版本、操作系统、复现步骤和实际结果。截图与日志请先脱敏。
- 文档纠错可以直接提交 PR。新增功能或调整架构时，先说明具体用例、影响范围及验证方式。
- 从最新的 `main` 创建工作分支，向本仓库的 `main` 提交 PR。修复缺陷时，关联对应 issue 或附能证明问题发生的复现记录。
- 安全问题请通过 [SECURITY.md](SECURITY.md) 中的渠道私下报告。请勿在公开 issue 中粘贴邮箱授权码、验证码、模型密钥或其他个人信息。

## 开发与验证

使用 [`.node-version`](.node-version) 指定的 Node.js 和 [`package.json`](package.json) 的 `packageManager` 指定的 pnpm。Windows 上的 Agent Bash 工具需要 Git for Windows。修改远程 helper 时还需 Go，其他桌面模块可复用仓库中的 helper 产物。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

按改动范围运行 `pnpm format:check`、`pnpm lint`、`pnpm build` 与 `pnpm test`。`pnpm check` 会依次执行这四项检查。界面改动可补充 `pnpm smoke:desktop`，打包改动可执行 `pnpm package:dir` 后用 `dist/win-unpacked/Dela-SYSU-v3.exe --smoke-test` 检查启动。

课表导入用脱敏文件核对重复导入和已有日程。邮箱、逸友区与账号空间优先使用本地测试服务或隔离测试账号。报告里请注明实际验证的平台、服务和结果。

## 架构

Electron 主进程托管 SQLite、文件系统和 Agent。React 渲染进程通过 preload 暴露的 IPC 契约访问这些能力。Pi Coding Agent 的接入位于 `src/core/agent/`。桌面工作台主要在本机运行，逸友区与账号空间通过独立服务提供可选的社区和同步能力。

| 目录           | 职责                                                                               |
| -------------- | ---------------------------------------------------------------------------------- |
| `src/app/`     | 应用外壳、进程入口与注册清单。`modules.ts` 注册主进程模块，`views.ts` 注册渲染视图 |
| `src/core/`    | Agent 内核、协议、工具和宿主端口                                                   |
| `src/modules/` | 通用功能，例如聊天、待办、邮箱、定时任务、学习规划和记忆                           |
| `src/sysu/`    | 中大适配，包括校园导航、课程空间、教务课表导入、学生邮箱预设、逸友区与账号空间     |
| `src/ui/`      | 共享组件与样式                                                                     |
| `helper/`      | 远程项目使用的 Go helper                                                           |

仓库保留上游的 `src/sjtu/` 实现和测试，供追踪上游变更。中大版启用的校园功能以 `src/app/modules.ts` 和 `src/app/views.ts` 中的中大模块注册为准。

### 改动落在哪里

| 改动                                     | 位置                                           |
| ---------------------------------------- | ---------------------------------------------- |
| 中大教务课表导入和课程展示               | `src/sysu/timetable/`                          |
| 中大课程工作区与学习规划的课程数据       | `src/sysu/courses/`                            |
| 中大校园导航、办事来源和学生邮箱预设     | `src/sysu/campus/`、`src/sysu/mail/view/`      |
| 逸友区帖子、校园答疑和贡献值的客户端接入 | `src/sysu/community/`                          |
| 邮箱验证码登录与账号空间同步             | `src/sysu/account/`                            |
| 通用功能的界面或业务                     | 对应的 `src/modules/<模块>/view/` 或 `main/`   |
| 新增中大专属功能                         | `src/sysu/<模块>/`，按需在主进程、渲染清单登记 |
| 通用 Agent 工具、共享界面组件            | `src/core/capabilities/` 或 `src/ui/`          |

### 设计原则

- 通用能力留在 `src/modules/`，中大专属的数据来源与适配留在 `src/sysu/`。通用模块需要中大数据时，通过已有模块入口登记提供方。可参考 `src/sysu/timetable/index.ts` 的待办日历注册，以及 `src/sysu/courses/index.ts` 的学习规划课程注册。
- `src/core/` 通过 `ports.ts` 接收宿主能力。领域模块通过 `index.ts`、`contract.ts` 或 `view/index.ts` 的公开入口协作。界面改动优先复用 `src/ui/` 的组件和设计变量。
- IPC 输入和输出定义在模块的 `contract.ts` 中，渲染侧通过 preload 调用主进程。数据库和凭据由主进程管理。涉及移动端或远程 helper 的共享协议调整，请先说明版本兼容方案。
- 本机数据表由所属模块的 `data/schema.ts` 管理。增加迁移时保留已有数据，并同时验证空库初始化和旧库升级。
- 账户凭据使用现有安全存储接口。使用模型服务或启用同步时，按实际数据流更新说明。不要提交本机配置、私有资料、日志或账号凭据。

## PR 要求

- 使用清楚的标题，例如 `docs(sysu): 修正中大版贡献指南`。一项改动尽量集中在一个提交。
- 说明改动原因、用户影响和实际执行的检查。界面变更可附上脱敏截图。参考[本仓库 PR 模板](.github/PULL_REQUEST_TEMPLATE.md)。
- 使用 AI 辅助时，提交者应理解改动并验证结果。代码约定见 [AGENTS.md](AGENTS.md)，中大功能目录以本指南的「架构」一节为准。请保留原作者和第三方许可证说明。

## 发布

维护者在 [GitHub Releases](https://github.com/080128-power/Dela-SYSU/releases) 和[官网下载中心](https://delasysu.cn/download/)提供测试安装包。上传前核对安装器和对应源码 ZIP 的 SHA256。按实际情况标注预发布与签名状态，并在[部署说明](docs/DEPLOYMENT-SYSU.md)中记录发布与回滚步骤。
