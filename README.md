# 游记 API

湖北省逐鹿科技有限公司「游记」的后端服务。产品定位为“探索 · 记录 · 成就”。当前已完成身份账户底座，以及第二阶段的探索发现、系列定义和行程状态机。

当前已实现：

- Auth、User、Family、Explorer
- Place、Task、TaskQuestion、ExplorationSeries
- TripTask：加入行程、设置日期、延期、开始探索与状态事件

当前未实现：Record、Ticket、TicketFolder、Badge、Community、Chat、Mall、Order 及任何完成探索后的业务流程。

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

> 用户媒体的长期存储后续接入腾讯云 COS，不写入 PostgreSQL 或服务器本地磁盘。
