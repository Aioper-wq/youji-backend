# 游记 API

湖北省逐鹿科技有限公司「游记」的后端服务。产品定位为“探索 · 记录 · 成就”。当前已完成身份账户、探索发现、完成探索成就闭环、社区社交、聊天实时通信及第六阶段 Media & Tencent COS Foundation。

当前已实现：

- Auth、User、Family、Explorer
- Place、Task、TaskQuestion、ExplorationSeries
- TripTask：加入行程、设置日期、延期、开始、完成与状态事件
- Record、RecordAnswer、RecordNote、RecordMedia：私有探索本源数据与完成时题目快照
- TicketStub、TicketFolder：结构化数字票根与按用户累计的票根夹等级
- SeriesProgress：支持 `COUNT`、`UNIQUE_PLACE_COUNT`、`DESIGNATED_PLACE_LIST`、`CATEGORY_COUNT`
- Badge、BadgeRule、UserBadge：服务端授予，内置幂等的基础官方徽章 Seed
- CommunityPost、CommunityMedia：从 Record/Ticket/Badge/Series 生成独立社区副本，支持 `PUBLIC`、`FRIENDS`、`PRIVATE` 服务端可见性与社区媒体水印标记
- FriendRequest、Friend、Block：单一规范化好友关系、好友申请、拉黑及其社区互动限制
- CommunityLike、CommunityComment：点赞/取消点赞幂等，一级评论及一层回复、软删除
- Favorite：Task、Place、Series、CommunityPost 的通用收藏基础
- Profile：仅返回安全公开资料、关系状态、可见社区动态和基础成就统计
- Chat：好友一对一私聊、家庭核心群聊、消息游标分页、本地隐藏、撤回、未读数和 Socket.IO 实时事件
- Media：私有 COS 原图、服务端对象键、限时签名 URL、缩略图、图片元数据、聊天图片和头像

当前未实现：Mall、Order、Payment、AI、通知推送、视频转码、社区审核后台与推荐算法。Record 是私有本源数据；CommunityPost 始终是发布时创建的独立副本。

## 完成探索闭环

`POST /api/v1/trips/:id/complete` 仅允许 `IN_PROGRESS` 行程完成。服务端在一个 PostgreSQL 事务中校验权限、探索者、任务、地点和必答题，并创建 Record、答案/手记/媒体元数据、TicketStub、票根夹、系列进度、徽章和 COMPLETE 事件。`trip_task_id`、`record_id`、`ticket_number` 等关键约束确保重复请求不会重复生成核心数据。

完成探索后，图片通过 Media API 申请上传、校验完成，再以 `media_id` 关联到 Record。数据库只保存对象键和元数据，原图二进制始终保存在私有 COS Bucket。

## Media 与腾讯云 COS

所有媒体对象默认存放于私有 Bucket。应用不会将 `SecretId`、`SecretKey`、临时签名、原图二进制或永久公开 URL 写入 PostgreSQL、日志或 Git。

### 必填环境变量

在本机 `.env` 或服务器环境中填写以下变量，示例值仅存在于 `.env.example`：

```text
TENCENT_CLOUD_SECRET_ID=
TENCENT_CLOUD_SECRET_KEY=
COS_REGION=
COS_PRIVATE_BUCKET=
COS_SIGNED_URL_EXPIRES=600
COS_UPLOAD_INTENT_EXPIRES=900
MEDIA_IMAGE_MAX_BYTES=20971520
```

普通接口与单元测试不要求 COS 凭据；调用媒体上传、完成或签名读取接口时，缺少配置会明确返回服务不可用。

### 安全上传流程

```text
App -> POST /api/v1/media/upload-intent
    -> 服务端鉴权、验证 target_id / MIME / 文件大小，生成 object_key 和限时 PUT 签名
App -> 使用签名直接 PUT 到私有 COS
App -> POST /api/v1/media/:id/complete
    -> 服务端 HEAD + 下载验证大小、Content-Type、图片 magic bytes 与尺寸
    -> 服务端生成缩略图并将 MediaAsset 标为 READY
App -> 以 media_id 关联 Record、头像或 IMAGE 消息
```

`POST /api/v1/media/upload-intent` 仅接受 `image/jpeg`、`image/png`、`image/webp`，默认最大 20 MB。服务端生成 `record/`、`chat/`、`avatar/` 对象键，客户端不能指定 Bucket、对象键或覆盖其他用户对象。`COMMUNITY` 对象键只允许服务端在发布 Record 时生成。

主要 Media API：

- `POST /api/v1/media/upload-intent`：申请限时 COS PUT 签名
- `POST /api/v1/media/:id/complete`：校验 COS 对象、读取真实元数据并生成缩略图
- `GET /api/v1/media/:id/url?variant=original|thumbnail`：再次鉴权后生成短期 GET 签名 URL
- `DELETE /api/v1/media/:id`：仅删除未被 Record、Community、Message、Avatar 引用的本人媒体
- `GET /api/v1/records/:id/media`：获取有权限 Record 的短期原图与缩略图 URL
- `POST /api/v1/records/:id/media/:mediaId`：关联已完成的本人 Record 图片

未完成的 `PENDING` 上传意图在过期后可由 `MediaService.cleanupExpiredPending()` 删除 COS 孤儿对象并标记删除。生产环境应将该方法接入 BullMQ 定时任务；本阶段没有启用独立定时队列。

### 社区图片隔离

发布带图片的 Record 时，原图 `record/...` 会从私有 COS 下载、复制为独立 `community/...` 对象、压缩为 JPEG、剥离 EXIF、生成缩略图，并强制添加右下角 `游记 · ID <公开 user_id>` 水印。绝不覆盖 Record 原图。媒体处理失败只会将 CommunityPost 隐藏，不影响 Record、Ticket 或原始图片；删除社区帖子只标记/清理社区副本，绝不删除源 RecordMedia。

## 社区与隐私边界

`POST /api/v1/community/posts` 可以将当前用户有权限访问的 Record、Ticket，或其本人已获得的 Badge、已发布 Series 创建为 CommunityPost。Record 来源媒体会由服务端创建不同的 `community/...` COS 对象与独立 CommunityMedia 行，并强制 `watermark_required=true`；客户端不能提交社区对象键或伪造媒体元数据。

社区读取、个人主页动态、点赞、评论和收藏均由后端验证 `PUBLIC`、`FRIENDS`、`PRIVATE` 以及双向拉黑关系。社区 API 不返回家庭 Record、私有 RecordMedia、手机号、邮箱、密码散列或登录令牌。删除 CommunityPost 只会软删除该帖及其 CommunityMedia，不会删除或修改 Record、Ticket、Badge。

主要社区接口：

- `POST` / `GET` / `PATCH` / `DELETE` `/api/v1/community/posts`
- `POST` / `DELETE` `/api/v1/community/posts/:id/like`
- `POST` / `GET` `/api/v1/community/posts/:id/comments`，`DELETE /api/v1/community/comments/:id`
- `POST` / `GET` `/api/v1/friends/requests`，接受、拒绝、好友列表及删除好友
- `POST` / `DELETE` `/api/v1/blocks/:userId`
- `POST` / `DELETE` / `GET` `/api/v1/favorites`
- `GET /api/v1/users/:userId/profile` 与 `GET /api/v1/users/:userId/posts`

## Chat 与实时通信

聊天数据以 PostgreSQL 为本源。Redis 继续用于登录会话等辅助能力，不承载聊天历史。V1 只支持已接受好友的 `DIRECT` 私聊及当前家庭的唯一 `FAMILY` 群聊；不支持陌生人私聊、自由建群、语音视频或 Push。

### HTTP API

所有接口使用 Access Token Bearer 鉴权并自动进入 Swagger：

- `GET /api/v1/conversations`：会话列表，包含最后一条当前用户可见消息、未读数及好友/家庭安全快照
- `POST /api/v1/conversations/direct/:userId`：创建或获取好友私聊，幂等
- `GET /api/v1/conversations/:id`：读取会话
- `GET` / `POST /api/v1/conversations/:id/messages`：游标分页读取及发送消息
- `POST /api/v1/conversations/:id/read`：标记已读到指定 `message_id`
- `GET /api/v1/families/current/conversation`：创建或获取当前家庭群聊
- `DELETE /api/v1/messages/:id`：仅隐藏当前用户本地副本
- `POST /api/v1/messages/:id/recall`：发送者两分钟内撤回自己的非系统消息

`TEXT` 只接受非空纯文本，最长 2000 字符，拒绝 HTML 标签。`IMAGE` 只接收已完成且属于发送者、目标会话匹配的 `media_id`，服务端构建消息快照；接收方仍需通过 `GET /api/v1/media/:id/url` 重新验证 ConversationMember 权限后才能获得短期图片 URL。`TASK_CARD`、`RECORD_CARD`、`TICKET_CARD`、`BADGE_CARD`、`SERIES_CARD` 只接收 `type + target_id`，服务端验证源数据权限并保存发送时快照。聊天卡片不会授予接收者访问 Record 等私有源数据的权限。

`SYSTEM` 只能由服务端创建。家庭成员加入、移除和家庭行程创建、改期、延期、取消、开始、完成后，会在核心业务完成后尽力写入系统消息；聊天写入失败不会回滚家庭、行程、Record 或 Ticket 事务。

### Socket.IO

Socket.IO namespace 为 `http://localhost:3000/chat`。连接可在 `handshake.auth.token` 传入原始 Access Token，也可传入 `Bearer <token>`；兼容标准 `Authorization: Bearer <token>` 请求头。服务端验证 JWT 的 issuer/audience、Redis 登录会话和用户状态，失败时在握手阶段拒绝，不接受客户端提供的 `user_id`。

客户端事件：

| 事件                | Payload                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------- |
| `chat:join`         | `{ "conversation_id": "conversation_..." }`                                                  |
| `chat:leave`        | `{ "conversation_id": "conversation_..." }`                                                  |
| `message:send`      | `{ "conversation_id": "conversation_...", "message": { "type": "TEXT", "content": "..." } }` |
| `conversation:read` | `{ "conversation_id": "conversation_...", "read": { "message_id": "message_..." } }`         |

服务端事件：

| 事件                   | Payload                                                  |
| ---------------------- | -------------------------------------------------------- |
| `message:new`          | `{ "type", "conversation_id", "message" }`               |
| `message:recalled`     | `{ "type", "conversation_id", "message" }`               |
| `conversation:read`    | `{ "type", "conversation_id", "user_id", "message_id" }` |
| `conversation:updated` | `{ "type", "conversation_id", "updated_at" }`            |
| `error`                | `{ "error": { "status_code", "message" } }`              |

每个会话使用服务端房间 `conversation:{conversation_id}`。手动加入和重连自动恢复房间都会查询当前 `ConversationMember` 权限；家庭成员离开后，其已有 Socket 会被移出该家庭房间。HTTP 和 Socket 发送、已读逻辑都复用同一 `ChatService`。当前实时事件仅支持单实例 Nest 进程；横向扩容时需接入 Socket.IO Redis Adapter，不能假设本地事件总线跨实例可用。

## 开发与部署方式

```text
Mac 本地开发 → Git 提交 → GitHub（唯一正式代码仓库） → 腾讯云服务器 git pull → Docker 运行
```

腾讯云服务器仅用于部署与运行，不能作为代码的唯一存储位置。当前预留 GitHub Actions 自动部署空间，但不在本阶段启用。

## 技术栈

- Node.js、TypeScript、NestJS
- Prisma、PostgreSQL
- Redis、BullMQ、Socket.IO
- Docker、Docker Compose、Nginx

## 本地开发（Mac）

### 1. 配置环境变量

```bash
cp .env.example .env
```

编辑本地 `.env`，填写 PostgreSQL、Redis、JWT 等真实开发环境值。`.env` 已被 Git 忽略，任何密码、Token、SSH 私钥、COS 密钥都不能提交。

### 2. 启动本地依赖

```bash
docker compose up -d postgres redis
npm install
npm run prisma:generate
npm run prisma:migrate:dev
npm run start:dev
```

本地接口前缀：`http://localhost:3000/api/v1`。

启动服务后，可在 `http://localhost:3000/api/v1/docs` 打开 Swagger 接口文档；受保护接口使用登录返回的 Access Token 进行 Bearer 认证。

### 3. 代码校验

每次提交前执行：

```bash
npm run typecheck
npm run build
npm run lint
npm run format:check
npm test
```

COS 凭据已配置的开发环境还应执行真实存储桶验收：

```bash
npm run test:integration:cos
```

该脚本使用一次限时 PUT 签名上传临时 PNG，验证 HEAD、签名 GET 和下载内容后立即删除 `temp/integration/` 对象。它不会输出密钥、签名 URL 或对象内容。

## Prisma migration

首次使用已有迁移时：

```bash
npm run prisma:migrate:dev
```

修改 `prisma/schema.prisma` 后，创建新的开发迁移：

```bash
npm run prisma:migrate:dev -- --name <migration_name>
```

生产环境仅执行已有迁移：

```bash
npm run prisma:migrate:deploy
```

不要手工修改已在生产环境执行过的 migration 文件。

## Docker 启动

完整容器启动（API、PostgreSQL、Redis、Nginx）：

```bash
docker compose up -d --build
docker compose ps
```

当前 Nginx 暴露端口为 `8080`。查看运行日志：

```bash
docker compose logs -f api
```

## Git 提交规范

开发只在本地 Mac 进行。完成代码、迁移和校验后再提交：

```bash
git status
git add <明确的文件或目录>
git commit -m "feat(auth): 完成登录能力"
```

推荐提交前缀：`feat`、`fix`、`refactor`、`test`、`docs`、`chore`。一次提交只处理一个完整目的；不得提交 `.env`、私钥、Token、数据库导出、构建产物或本地日志。

## GitHub 同步

GitHub 是唯一正式代码仓库。创建 GitHub 仓库并配置远程地址后：

```bash
git remote add origin <github-repository-url>
git push -u origin main
```

后续同步：

```bash
git push origin main
```

本项目正式远程仓库为 [Aioper-wq/youji-backend](https://github.com/Aioper-wq/youji-backend)。项目不会由脚本自动推送；每次推送必须由开发者在完成校验后明确执行。

## 腾讯云部署

首次部署前，在腾讯云服务器安装 Git 与 Docker Compose，并在服务器上准备部署目录：

```bash
git clone <github-repository-url> /opt/youji-api
cd /opt/youji-api
cp .env.example .env
```

仅在服务器本地编辑 `.env` 并填入生产凭据；不要复制或提交到 GitHub。完成配置后：

```bash
docker compose up -d --build
docker compose ps
```

常规发布顺序：先在 Mac 完成校验并推送 GitHub；再在服务器执行：

```bash
cd /opt/youji-api
git pull --ff-only origin main
docker compose up -d --build
docker compose logs -f api
```

镜像启动命令会运行 `prisma migrate deploy`。发布前应备份生产数据库，并确认迁移已在预发布环境验证。SSH 私钥只保存在本地开发机或服务器安全凭据系统中，不保存于项目目录。

> 用户媒体存储于腾讯云私有 COS，不写入 PostgreSQL 或服务器本地磁盘。生产 Bucket 保持私有读；所有客户端读取均通过服务端权限校验后生成限时签名 URL。
