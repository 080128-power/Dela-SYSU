# Dela M2 本地使用与服务端更新说明

## 双账户验收

在启用了 M2 的逸友区服务上，两个测试账号分别验证自己的中大学生邮箱。打开 Dela 侧栏的「校园答疑」。

1. 甲选择课程并提问，可附 PNG、JPG 或 WebP 图片。
2. 乙搜索题目并写回答。甲可以追问，乙可以补充或编辑自己的回答。
3. 甲采纳乙的回答，可再点一次「有帮助」。乙打开「贡献值账本」查看记录，也可在已连接同一身份的桌宠面板查看余额。
4. 甲取消采纳，乙刷新账本查看扣回记录。重复提交同一请求、反复取消重做、发布问题和点赞都不会重复发放积分。

默认发放值为采纳 20、有帮助 3、优质认证 10。每日按北京时间最多 60，同一对账号每天最多 30。24 小时内反向互评仍可在社区展示，服务端拦截关联奖励并记录审核线索。撤回、删除及注销会按原入账额撤销关联贡献值。M1 的本机试用余额保存在原处，正式余额来自验证账号的服务端账本。

## 数据与回退

- 服务端复用原有账号、会话、社区数据库和附件传输。答疑使用独立的分类、问题、回答、追问、图片、评价、举报与积分表。
- 旧库首次启动 M2 会先把一致性快照写入同目录的 `yiyou.sqlite.before-qa.sqlite`，再事务建表。升级前也应保留由运营者核验的独立备份。
- 普通回退可先停写，再从原来的服务源码或镜像启动旧版。旧版继续访问原账号和帖子，答疑数据在当前数据库中保留。
- 如需回到升级前的数据状态，先停止服务，把当前数据库与其 WAL、SHM 整体保存，再将备份复制为 `yiyou.sqlite`。在单独目录验证后再切换。恢复快照会回到备份时的数据。

## 服务端更新准备

社区服务源码位于 `Dela-Mobile/desktop/community-server`，Docker 构建还需要同一根目录下的 `src/shared/community.ts`。使用原有数据卷、SMTP、管理令牌和反向代理配置。社区服务镜像版本为 `0.4.0`。在授权部署前，先在独立目录和独立数据卷验证，确认旧帖兼容、HTTPS、验证码和跨账号积分流程。

本地源码试用需 Node 24.22.x。在 `Dela-Mobile/desktop` 安装工作区依赖并准备 `community-server/.env`，然后执行以下命令。

```powershell
node --env-file=community-server/.env community-server/server.ts
```

在 `Dela-SYSU-v3` 运行 `pnpm dev` 后，从「校园答疑 → 连接与身份」连接本机地址。已有服务配置可参考 `.env.example`。真实验证码需要可用的 SMTP，本次 Windows 验收使用了隔离的发信接收器。

## API

| 方法与路径                                                     | 功能                                             |
| -------------------------------------------------------------- | ------------------------------------------------ |
| GET `/v1/qa/categories`、`/v1/qa/questions`                    | 公开分类、按关键词、学科、课程、标签和状态筛选   |
| GET `/v1/qa/questions/:id`                                     | 问题及分页回答，携带会话时返回本人评价状态       |
| POST `/v1/qa/questions`                                        | 发布问题，可附最多 3 张 5 MB 的图片              |
| PATCH / DELETE `/v1/qa/questions/:id`                          | 编辑或删除自己的问题                             |
| POST `/v1/qa/questions/:id/answers`、`/notes`                  | 回答、追问或补充                                 |
| PATCH / DELETE `/v1/qa/answers/:id`，DELETE `/v1/qa/notes/:id` | 编辑自己的回答或删除自己的内容                   |
| PUT `/v1/qa/questions/:id/accept`                              | 由提问者采纳、更换或取消                         |
| PUT `/v1/qa/answers/:id/vote`                                  | 设置有帮助或点赞的当前状态                       |
| POST `/v1/qa/reports`                                          | 举报，按举报人和对象去重                         |
| GET `/v1/qa/wallet`                                            | 当前账号的服务端余额与分页流水                   |
| GET `/v1/attachments/:id`                                      | 沿用原接口下载问题附图                           |
| GET `/v1/qa/admin/reports`、`/audit`、`/rules`                 | 管理员读取举报、审核记录和当前规则               |
| POST `/v1/qa/admin/actions`                                    | 更新分类、规则、优质认证、审核结论、删内容或纠错 |

管理接口使用原有 `X-Community-Admin` 请求头。运营者可以通过 `action` 选择操作，变更须保留原因和审核记录。举报不会自动隐藏内容。

| action    | 请求中可操作的字段                                                   |
| --------- | -------------------------------------------------------------------- |
| `subject` | `id`、`name`、`active`                                               |
| `course`  | `id`、`subjectId`、`name`、`active`                                  |
| `rules`   | `accepted`、`helpful`、`featured`、`dailyCap`、`pairedCap`           |
| `feature` | `answerId`、`featured`、`reason`                                     |
| `review`  | `reportId`、`state`（`dismissed` 或 `resolved`）、`reason`           |
| `remove`  | `targetType`（`question`、`answer` 或 `note`）、`targetId`、`reason` |
| `correct` | `userId`、`requestId`（UUID）、`amount`、`reason`                    |

## 下一里程碑

M3 将使用同一个服务端账本连接等级、喂食、玩耍、商店、道具、皮肤及动画。兑换和养成变更将在服务端以事务保存，沿用真实答疑账户。
