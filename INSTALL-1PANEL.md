# 1Panel 部署指南

本文档详细说明如何在 **1Panel** 中部署 Twitter Monitor。

---

## 🎯 前提条件

- ✅ VPS 已安装 1Panel
- ✅ 有 SSH 访问权限（用于上传代码和构建镜像）
- ✅ 已获取 Twitter Bearer Token
- ✅ 已获取 Gmail 应用密码

---

## 📋 完整部署流程

### 第一步：上传代码到 VPS

#### 方式 1：使用 1Panel 文件管理器（推荐）

1. 在本地电脑打包项目：
   ```bash
   # Windows PowerShell
   cd C:\Users\Administrator\Desktop\twitter-monitor-simple
   tar -czf twitter-monitor.tar.gz *
   ```

2. 登录 **1Panel** → **文件** → 上传 `twitter-monitor.tar.gz` 到 `/opt/`

3. 在 1Panel 终端解压：
   ```bash
   cd /opt
   mkdir twitter-monitor-simple
   tar -xzf twitter-monitor.tar.gz -C twitter-monitor-simple
   cd twitter-monitor-simple
   ```

#### 方式 2：使用 SCP（命令行）

```bash
# 在本地电脑执行
scp -r C:\Users\Administrator\Desktop\twitter-monitor-simple root@your-vps-ip:/opt/
```

#### 方式 3：使用 Git（如果代码在 GitHub）

```bash
# SSH 登录 VPS
ssh root@your-vps-ip

# 克隆项目
cd /opt
git clone https://github.com/your-repo/twitter-monitor-simple.git
```

---

### 第二步：构建 Docker 镜像

SSH 登录 VPS 或使用 1Panel 终端执行：

```bash
cd /opt/twitter-monitor-simple

# 构建镜像（标签为 latest）
docker build -t twitter-monitor:latest .

# 等待构建完成（约 30-60 秒）
# 看到 "Successfully built" 表示成功

# 验证镜像
docker images | grep twitter-monitor
```

输出示例：
```
twitter-monitor   latest   abc123def456   2 minutes ago   150MB
```

---

### 第三步：创建数据目录

在 VPS 上创建数据和日志目录：

```bash
cd /opt/twitter-monitor-simple
mkdir -p data logs
chmod 755 data logs
```

---

### 第四步：在 1Panel 创建容器

#### 1. 进入容器管理

- 登录 **1Panel** 面板
- 左侧菜单选择 **容器** → **容器**
- 点击右上角 **创建容器** 按钮

#### 2. 填写基本信息

```
容器名称: twitter-monitor
镜像名称: twitter-monitor:latest
重启策略: always（总是重启）
```

#### 3. 配置卷映射（重要！）

点击 **添加卷** 按钮，添加两个卷：

| 主机路径 | 容器路径 | 说明 |
|---------|---------|------|
| `/opt/twitter-monitor-simple/data` | `/app/data` | 状态文件持久化 |
| `/opt/twitter-monitor-simple/logs` | `/app/logs` | 日志文件持久化 |

#### 4. 配置环境变量（必填）

点击 **添加环境变量** 按钮，逐个添加以下变量：

**必填变量：**

| 变量名 | 值 | 说明 |
|-------|-----|------|
| `TWITTER_BEARER_TOKEN` | `AAAAAAAAAxxxxx` | 你的 Twitter Bearer Token |
| `TWITTER_USERS` | `naki2012,elonmusk` | 监控的用户（逗号分隔） |
| `EMAIL_FROM` | `your-email@gmail.com` | 发件邮箱 |
| `EMAIL_PASSWORD` | `abcdefghijklmnop` | Gmail 16位应用密码 |
| `EMAIL_TO` | `receiver@gmail.com` | 收件邮箱 |

**推荐添加的变量：**

| 变量名 | 值 | 说明 |
|-------|-----|------|
| `SCHEDULE_CRON` | `0 */2 * * *` | 每2小时执行 |
| `RUN_ON_START` | `true` | 启动时立即执行一次 |
| `SEND_ERROR_EMAILS` | `true` | 发送错误邮件 |
| `ERROR_SILENCE_PERIOD` | `3600` | 错误静默期（秒） |
| `LOG_LEVEL` | `INFO` | 日志级别 |
| `TZ` | `Asia/Shanghai` | 时区 |

#### 5. 配置端口映射（可选）

如果需要访问健康检查端点，添加端口映射：

| 主机端口 | 容器端口 | 协议 |
|---------|---------|------|
| `3000` | `3000` | TCP |

> 💡 **提示**：仅用于调试，生产环境可以不映射端口。

#### 6. 创建并启动

- 点击 **确定** 创建容器
- 等待容器启动（约 5-10 秒）
- 容器状态变为 **运行中** 表示成功

---

### 第五步：验证运行状态

#### 方式 1：查看 1Panel 日志

1. 在容器列表中找到 `twitter-monitor`
2. 点击右侧 **操作** → **日志**
3. 查看输出，应该看到：

```
🐦 Twitter Monitor - Cloud Native Edition
========================================

Configuration loaded successfully
Health server running on port 3000
Cron job scheduled: 0 */2 * * *
Running initial check on startup...
=== Starting Twitter check cycle ===
Checking @naki2012...
Twitter Monitor started successfully! 🚀
```

#### 方式 2：检查容器状态

```bash
# SSH 登录 VPS
docker ps | grep twitter-monitor
```

输出示例：
```
abc123  twitter-monitor:latest  "node monitor.js"  Up 2 minutes (healthy)  twitter-monitor
```

注意 `(healthy)` 表示健康检查通过。

#### 方式 3：访问健康检查端点

```bash
# 在 VPS 上执行
curl http://localhost:3000/health

# 或从外部访问（如果映射了端口）
curl http://your-vps-ip:3000/health
```

返回示例：
```json
{
  "status": "healthy",
  "uptime": 120,
  "lastCheck": "2024-01-13T10:30:00Z",
  "monitoredUsers": ["naki2012", "elonmusk"],
  "trackedUsers": ["naki2012"]
}
```

#### 方式 4：检查邮箱

如果 `RUN_ON_START=true`，启动后会立即检查一次，如果有新推文会收到邮件。

---

## 🔧 配置修改

### 如何修改环境变量

1. 在 1Panel 容器列表中找到 `twitter-monitor`
2. 点击右侧 **操作** → **编辑**
3. 找到 **环境变量** 部分
4. 修改需要的变量值
5. 点击 **保存**
6. 容器会自动重启并应用新配置

**常见修改：**

- **添加监控用户**：修改 `TWITTER_USERS` 为 `naki2012,elonmusk,OpenAI`
- **修改检查频率**：修改 `SCHEDULE_CRON` 为 `0 */1 * * *`（每小时）
- **关闭错误邮件**：修改 `SEND_ERROR_EMAILS` 为 `false`

---

## 📊 监控和维护

### 1. 查看日志

**实时日志（1Panel 界面）：**
- 容器 → twitter-monitor → 日志 → 实时日志

**历史日志（SSH）：**
```bash
# JSON 格式日志（程序生成）
tail -f /opt/twitter-monitor-simple/logs/monitor.log

# Docker 日志
docker logs -f twitter-monitor

# 查看最近 100 行
docker logs --tail 100 twitter-monitor
```

### 2. 重启容器

**在 1Panel 界面：**
- 容器 → twitter-monitor → 操作 → 重启

**或使用命令：**
```bash
docker restart twitter-monitor
```

### 3. 停止/启动容器

```bash
# 停止
docker stop twitter-monitor

# 启动
docker start twitter-monitor
```

### 4. 检查资源占用

**在 1Panel 界面：**
- 容器 → twitter-monitor → 查看 CPU 和内存占用

**或使用命令：**
```bash
docker stats twitter-monitor
```

### 5. 备份数据

```bash
# 备份状态文件
cp -r /opt/twitter-monitor-simple/data /opt/twitter-monitor-simple/data.backup.$(date +%Y%m%d)

# 备份日志
cp -r /opt/twitter-monitor-simple/logs /opt/twitter-monitor-simple/logs.backup.$(date +%Y%m%d)
```

---

## 🚨 故障排查

### 问题 1：容器启动后立即退出

**查看日志：**
```bash
docker logs twitter-monitor
```

**常见原因：**
- ❌ 必填环境变量未设置
- ❌ Bearer Token 或邮箱配置错误

**解决方法：**
- 检查环境变量是否完整
- 确认 Token 和密码正确

---

### 问题 2：容器运行但收不到邮件

**检查步骤：**

1. **查看容器日志是否有新推文：**
   ```bash
   docker logs twitter-monitor | grep "new tweet"
   ```

2. **检查邮件配置：**
   ```bash
   docker logs twitter-monitor | grep "email"
   ```

3. **进入容器测试邮件：**
   ```bash
   docker exec -it twitter-monitor sh

   # 测试邮件发送（需要安装测试工具）
   node -e "
   const nodemailer = require('nodemailer');
   const transport = nodemailer.createTransport({
     service: 'gmail',
     auth: {
       user: process.env.EMAIL_FROM,
       pass: process.env.EMAIL_PASSWORD
     }
   });
   transport.sendMail({
     from: process.env.EMAIL_FROM,
     to: process.env.EMAIL_TO,
     subject: 'Test from Twitter Monitor',
     text: 'This is a test email'
   }).then(() => console.log('✅ Email sent')).catch(console.error);
   "
   ```

**常见原因：**
- Gmail 应用密码错误（必须是 16 位应用密码，不是账号密码）
- 邮箱未开启「不够安全的应用」访问权限
- 被 Gmail 拦截为垃圾邮件

---

### 问题 3：Twitter API 错误

**400 Bad Request：**
- 检查 `TWITTER_USERS` 是否正确（不含 `@` 符号）
- 确认用户名存在且账户公开

**401 Unauthorized：**
- Bearer Token 无效或过期
- 重新生成 Token 并更新环境变量

**429 Rate Limit：**
- API 调用频率超限
- 程序会自动等待 60 秒后重试
- 建议增加 `SCHEDULE_CRON` 间隔（如改为每 4 小时）

---

### 问题 4：健康检查失败

**查看容器状态：**
```bash
docker ps -a | grep twitter-monitor
```

如果显示 `(unhealthy)`，检查：

1. **健康检查端口是否正常：**
   ```bash
   docker exec twitter-monitor wget -q --spider http://localhost:3000/health
   echo $?  # 输出 0 表示成功
   ```

2. **检查程序是否运行：**
   ```bash
   docker exec twitter-monitor ps aux
   ```

3. **查看详细日志：**
   ```bash
   docker logs twitter-monitor
   ```

---

### 问题 5：数据丢失

**原因：** 卷映射配置错误或数据目录被删除

**检查卷映射：**
```bash
docker inspect twitter-monitor | grep Mounts -A 20
```

应该看到：
```json
"Mounts": [
  {
    "Source": "/opt/twitter-monitor-simple/data",
    "Destination": "/app/data"
  },
  {
    "Source": "/opt/twitter-monitor-simple/logs",
    "Destination": "/app/logs"
  }
]
```

**恢复数据：**
```bash
# 如果有备份
cp -r /opt/twitter-monitor-simple/data.backup/* /opt/twitter-monitor-simple/data/

# 重启容器
docker restart twitter-monitor
```

---

## 🔄 更新程序

### 更新步骤

1. **停止容器：**
   ```bash
   docker stop twitter-monitor
   ```

2. **备份数据：**
   ```bash
   cp -r /opt/twitter-monitor-simple/data /opt/twitter-monitor-simple/data.backup
   ```

3. **更新代码：**
   ```bash
   cd /opt/twitter-monitor-simple
   # 上传新的 monitor.js 或其他文件
   ```

4. **重新构建镜像：**
   ```bash
   docker build -t twitter-monitor:latest .
   ```

5. **启动容器：**
   ```bash
   docker start twitter-monitor
   ```

6. **验证：**
   ```bash
   docker logs -f twitter-monitor
   ```

---

## 📖 高级配置

### 1. 配置健康检查告警

在 1Panel 中设置容器告警：

1. 容器 → twitter-monitor → 设置
2. 启用 **健康检查告警**
3. 配置告警通知（邮件/Webhook）

### 2. 集成 Prometheus

如果使用 Prometheus 监控：

```yaml
scrape_configs:
  - job_name: 'twitter-monitor'
    static_configs:
      - targets: ['your-vps-ip:3000']
    metrics_path: '/metrics'
```

### 3. 配置日志轮转

```bash
# 创建 logrotate 配置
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

## ✅ 完整配置检查清单

部署完成后，确认以下项目：

- [ ] 容器状态为 **运行中**
- [ ] 容器健康检查为 **(healthy)**
- [ ] 日志中显示 "Twitter Monitor started successfully"
- [ ] 健康检查端点返回正常（`curl http://localhost:3000/health`）
- [ ] 数据目录存在（`ls -la /opt/twitter-monitor-simple/data`）
- [ ] 日志文件正在写入（`tail -f /opt/twitter-monitor-simple/logs/monitor.log`）
- [ ] 如果 `RUN_ON_START=true`，启动后已执行检查
- [ ] 如果有新推文，已收到邮件通知

---

## 🎉 大功告成！

现在你的 Twitter Monitor 已经在 1Panel 中完美运行了！

**后续操作：**
- 通过 1Panel 界面随时修改配置
- 定期查看日志确认运行正常
- 根据需要调整检查频率
- 添加或删除监控用户

**需要帮助？**
- 查看主文档：`README.md`
- 查看日志：`docker logs twitter-monitor`
- 检查健康状态：`curl http://localhost:3000/health`

---

**祝你使用愉快！** 🚀
