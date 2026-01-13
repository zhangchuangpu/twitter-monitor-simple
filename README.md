# Twitter Monitor - Cloud Native Edition

🐦 极简、可靠的 Twitter 推文监控工具，完美适配 **1Panel** 部署。

使用环境变量配置，支持健康检查，专为容器化部署优化。

---

## ✨ 特性

- ✅ **环境变量配置** - 完全通过 1Panel 界面配置，无需 SSH
- ✅ **智能错误处理** - 错误去重、分类、静默期，不会刷屏
- ✅ **健康检查** - 内置 HTTP 端点，支持 Docker 健康检查
- ✅ **邮件通知** - 美化的 HTML 邮件，汇总推文
- ✅ **定时任务** - 灵活的 Cron 表达式配置
- ✅ **状态持久化** - 容器重启后继续工作
- ✅ **JSON 日志** - 结构化日志，便于分析
- ✅ **优雅关闭** - 正确处理系统信号
- ✅ **超轻量** - 仅 ~60MB 内存占用

---

## 📦 快速开始

### 方式一：1Panel 部署（推荐）⭐

这是**最简单**的部署方式，完全在 1Panel 图形界面操作。

#### 步骤 1：上传代码到 VPS

```bash
# 在本地电脑打包
cd C:\Users\Administrator\Desktop\twitter-monitor-simple
tar -czf twitter-monitor.tar.gz *

# 上传到 VPS（使用 1Panel 文件管理器或 SCP）
# 解压到 /opt/twitter-monitor-simple
```

或者使用 Git：

```bash
# SSH 登录 VPS
ssh root@your-vps-ip

# 克隆或创建目录
mkdir -p /opt/twitter-monitor-simple
cd /opt/twitter-monitor-simple

# 上传文件...
```

#### 步骤 2：构建 Docker 镜像

在 VPS 上执行：

```bash
cd /opt/twitter-monitor-simple

# 构建镜像
docker build -t twitter-monitor:latest .

# 验证镜像
docker images | grep twitter-monitor
```

#### 步骤 3：在 1Panel 创建容器

1. 登录 **1Panel** 面板
2. 进入 **容器** → **创建容器**
3. 填写以下信息：

```yaml
容器名称: twitter-monitor
镜像: twitter-monitor:latest
重启策略: always（总是重启）

# 卷映射（数据持久化）
卷映射:
  - 主机路径: /opt/twitter-monitor-simple/data
    容器路径: /app/data
  - 主机路径: /opt/twitter-monitor-simple/logs
    容器路径: /app/logs

# 环境变量（必填）
环境变量:
  TWITTER_BEARER_TOKEN=你的Twitter_Bearer_Token
  TWITTER_USERS=naki2012,elonmusk
  EMAIL_FROM=your-email@gmail.com
  EMAIL_PASSWORD=your-gmail-app-password
  EMAIL_TO=receiver@gmail.com
  SCHEDULE_CRON=0 */2 * * *
  RUN_ON_START=true
  SEND_ERROR_EMAILS=true
  ERROR_SILENCE_PERIOD=3600
  TZ=Asia/Shanghai

# 端口映射（可选，仅用于健康检查）
端口映射:
  - 主机端口: 3000
    容器端口: 3000
    协议: TCP
```

4. 点击 **创建** 启动容器

#### 步骤 4：验证运行状态

**方式 1：在 1Panel 查看日志**
- 进入 **容器** → 找到 `twitter-monitor`
- 点击 **日志** 查看运行状态

**方式 2：访问健康检查端点**
```bash
curl http://your-vps-ip:3000/health
```

返回示例：
```json
{
  "status": "healthy",
  "uptime": 3600,
  "lastCheck": "2024-01-13T10:30:00Z",
  "monitoredUsers": ["naki2012", "elonmusk"],
  "trackedUsers": ["naki2012"]
}
```

---

### 方式二：Docker Compose 部署

如果你熟悉命令行，可以使用 Docker Compose。

#### 步骤 1：配置环境变量

```bash
cd /opt/twitter-monitor-simple

# 复制示例文件
cp .env.example .env

# 编辑配置
vim .env
```

#### 步骤 2：启动

```bash
docker compose up -d
```

#### 步骤 3：查看日志

```bash
docker compose logs -f
```

---

## ⚙️ 配置说明

### 必填环境变量

| 环境变量 | 说明 | 示例 |
|---------|------|------|
| `TWITTER_BEARER_TOKEN` | Twitter API Bearer Token | `AAAA...` |
| `TWITTER_USERS` | 监控的用户名（逗号分隔） | `naki2012,elonmusk` |
| `EMAIL_FROM` | 发件邮箱（Gmail） | `your@gmail.com` |
| `EMAIL_PASSWORD` | Gmail 应用密码 | `16位应用密码` |
| `EMAIL_TO` | 收件邮箱 | `receiver@gmail.com` |

### 可选环境变量

| 环境变量 | 说明 | 默认值 |
|---------|------|--------|
| `MAX_TWEETS` | 每次检查推文数量 | `5` |
| `SCHEDULE_CRON` | Cron 表达式 | `0 */2 * * *` |
| `SCHEDULE_ENABLED` | 是否启用定时任务 | `true` |
| `RUN_ON_START` | 启动时立即执行 | `false` |
| `SEND_ERROR_EMAILS` | 是否发送错误邮件 | `true` |
| `ERROR_SILENCE_PERIOD` | 错误静默期（秒） | `3600` |
| `LOG_LEVEL` | 日志级别 | `INFO` |
| `HEALTH_PORT` | 健康检查端口 | `3000` |

### Cron 表达式示例

```bash
0 */2 * * *    # 每2小时执行一次
0 */1 * * *    # 每小时执行一次
*/30 * * * *   # 每30分钟执行一次
0 9 * * *      # 每天早上9点执行
0 0 * * 0      # 每周日凌晨执行
```

---

## 📝 使用教程

### 1. 如何获取 Twitter Bearer Token

1. 访问 [Twitter Developer Portal](https://developer.twitter.com/en/portal/projects)
2. 创建项目和应用
3. 在应用的 **Keys and tokens** 中生成 **Bearer Token**
4. 复制 Token（以 `AAAA` 开头）

### 2. 如何获取 Gmail 应用密码

1. 访问 [Google Account](https://myaccount.google.com/apppasswords)
2. 选择 **邮件** 和 **其他（自定义名称）**
3. 生成 16 位应用密码
4. 复制密码（无空格）

### 3. 修改配置

**在 1Panel 中修改：**
1. 进入 **容器** → 找到 `twitter-monitor`
2. 点击 **编辑**
3. 修改环境变量
4. 点击 **保存** → 自动重启

**或通过命令行：**
```bash
docker restart twitter-monitor
```

### 4. 查看日志

**方式 1：1Panel 界面**
- 容器 → twitter-monitor → 日志

**方式 2：查看日志文件**
```bash
# JSON 格式日志（便于分析）
tail -f /opt/twitter-monitor-simple/logs/monitor.log

# Docker 日志
docker logs -f twitter-monitor
```

### 5. 手动触发检查

```bash
# 进入容器
docker exec -it twitter-monitor sh

# 查看进程
ps aux

# 重启容器（会触发检查，如果 RUN_ON_START=true）
docker restart twitter-monitor
```

---

## 🔍 健康检查

程序内置 HTTP 健康检查服务器，用于监控运行状态。

### 可用端点

#### 1. `/health` - 健康状态
```bash
curl http://localhost:3000/health
```

返回：
```json
{
  "status": "healthy",
  "uptime": 3600,
  "lastCheck": "2024-01-13T10:30:00Z",
  "nextCheck": "2024-01-13T12:00:00Z",
  "monitoredUsers": ["naki2012", "elonmusk"],
  "trackedUsers": ["naki2012"]
}
```

#### 2. `/metrics` - 指标数据
```bash
curl http://localhost:3000/metrics
```

返回：
```json
{
  "uptime_seconds": 3600,
  "monitored_users": 2,
  "tracked_users": 1,
  "last_check": "2024-01-13T10:30:00Z",
  "next_check": "2024-01-13T12:00:00Z"
}
```

#### 3. `/` - 服务信息
```bash
curl http://localhost:3000/
```

返回：
```json
{
  "service": "Twitter Monitor",
  "version": "2.0.0",
  "status": "running",
  "endpoints": {
    "health": "/health",
    "metrics": "/metrics"
  }
}
```

---

## 🚨 常见问题

### 1. 容器启动失败

**检查环境变量：**
```bash
docker logs twitter-monitor
```

常见错误：
- `TWITTER_BEARER_TOKEN is required` - 未设置 Bearer Token
- `TWITTER_USERS is required` - 未设置监控用户
- `EMAIL_FROM is required` - 未设置邮箱配置

### 2. 收不到邮件

**检查 Gmail 设置：**
- 确认使用的是**应用密码**，不是账号密码
- 检查 Gmail 是否开启了「不够安全的应用」权限
- 查看容器日志是否有邮件发送错误

**测试邮件配置：**
```bash
# 进入容器测试
docker exec -it twitter-monitor node -e "
const nodemailer = require('nodemailer');
const transport = nodemailer.createTransport({
  service: 'gmail',
  auth: { user: 'your@gmail.com', pass: 'your-app-password' }
});
transport.sendMail({
  from: 'your@gmail.com',
  to: 'receiver@gmail.com',
  subject: 'Test',
  text: 'Test email'
}).then(() => console.log('✅ Success')).catch(console.error);
"
```

### 3. Twitter API 错误

**400 Bad Request：**
- 检查用户名是否正确（不含 `@`）
- 确认用户账户存在且公开

**401 Unauthorized：**
- Bearer Token 无效或过期
- 重新生成 Token

**429 Rate Limit：**
- API 调用频率超限
- 程序会自动重试，等待 60 秒

### 4. 频繁收到错误邮件

**调整配置：**
```bash
# 增加错误静默期（例如 2 小时）
ERROR_SILENCE_PERIOD=7200

# 或关闭错误邮件
SEND_ERROR_EMAILS=false
```

### 5. 数据丢失

**确保卷映射正确：**
```bash
# 检查数据目录
ls -la /opt/twitter-monitor-simple/data
ls -la /opt/twitter-monitor-simple/logs

# 容器内检查
docker exec twitter-monitor ls -la /app/data
```

---

## 📊 监控和维护

### 集成 1Panel 监控

1Panel 可以监控容器健康状态，配置方法：

1. 在容器设置中启用**健康检查**
2. 健康检查命令：
   ```bash
   wget -q --spider http://localhost:3000/health || exit 1
   ```
3. 配置告警规则（容器停止时通知）

### 日志轮转

程序使用追加写入日志，建议定期清理：

```bash
# 手动清理（保留最近 1000 行）
tail -n 1000 /opt/twitter-monitor-simple/logs/monitor.log > /tmp/monitor.log
mv /tmp/monitor.log /opt/twitter-monitor-simple/logs/monitor.log

# 或使用 logrotate（推荐）
cat > /etc/logrotate.d/twitter-monitor << EOF
/opt/twitter-monitor-simple/logs/*.log {
    daily
    rotate 7
    compress
    missingok
    notifempty
}
EOF
```

---

## 🔄 更新程序

### 更新步骤

```bash
# 1. 停止容器
docker stop twitter-monitor

# 2. 备份数据
cp -r /opt/twitter-monitor-simple/data /opt/twitter-monitor-simple/data.backup

# 3. 更新代码
cd /opt/twitter-monitor-simple
# 上传新的 monitor.js 或其他文件

# 4. 重新构建镜像
docker build -t twitter-monitor:latest .

# 5. 启动容器
docker start twitter-monitor

# 或在 1Panel 中直接重启容器
```

---

## 🛠️ 开发和调试

### 本地开发

```bash
# 安装依赖
npm install

# 设置环境变量
export TWITTER_BEARER_TOKEN=your_token
export TWITTER_USERS=naki2012
export EMAIL_FROM=your@gmail.com
export EMAIL_PASSWORD=your_password
export EMAIL_TO=receiver@gmail.com

# 运行程序
npm start

# 或开发模式（自动重启）
npm run dev
```

### 调试模式

```bash
# 设置调试日志
LOG_LEVEL=DEBUG

# 禁用定时任务，手动触发
SCHEDULE_ENABLED=false
RUN_ON_START=true
```

---

## 📄 技术栈

- **Node.js 18+** - 运行时
- **axios** - HTTP 客户端
- **nodemailer** - 邮件发送
- **node-cron** - 定时任务
- **express** - 健康检查服务器

---

## 📜 许可证

MIT License

---

## 🤝 支持

遇到问题？

1. 查看容器日志：`docker logs twitter-monitor`
2. 检查健康状态：`curl http://localhost:3000/health`
3. 查看详细日志：`tail -f /opt/twitter-monitor-simple/logs/monitor.log`

---

## 📚 附录

### A. 完整的 1Panel 配置示例

```yaml
容器名称: twitter-monitor
镜像名称: twitter-monitor:latest
重启策略: always

卷映射:
  - /opt/twitter-monitor-simple/data:/app/data
  - /opt/twitter-monitor-simple/logs:/app/logs

环境变量:
  TWITTER_BEARER_TOKEN: AAAAAAAAAAAAAAAAAAAAAxxxx
  TWITTER_USERS: naki2012,elonmusk,OpenAI
  EMAIL_FROM: myemail@gmail.com
  EMAIL_PASSWORD: abcdefghijklmnop
  EMAIL_TO: receiver@gmail.com
  SCHEDULE_CRON: 0 */2 * * *
  RUN_ON_START: true
  SEND_ERROR_EMAILS: true
  ERROR_SILENCE_PERIOD: 3600
  MAX_TWEETS: 5
  LOG_LEVEL: INFO
  HEALTH_PORT: 3000
  TZ: Asia/Shanghai

端口映射:
  - 3000:3000

健康检查:
  命令: wget -q --spider http://localhost:3000/health || exit 1
  间隔: 30s
  超时: 10s
  重试: 3
```

### B. 环境变量完整列表

查看 `.env.example` 文件获取完整的环境变量列表和说明。

---

**🎉 享受自动化的 Twitter 监控吧！**
