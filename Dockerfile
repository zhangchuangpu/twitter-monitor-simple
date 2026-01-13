FROM node:18-alpine

# 设置工作目录
WORKDIR /app

# 设置时区
ENV TZ=Asia/Shanghai

# 复制依赖文件
COPY package*.json ./

# 安装依赖（生产环境）
RUN npm install --production && \
    npm cache clean --force

# 复制主程序
COPY monitor.js ./

# 创建数据和日志目录
RUN mkdir -p /app/data /app/logs && \
    chmod 755 /app/data /app/logs

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget -q --spider http://localhost:3000/health || exit 1

# 暴露健康检查端口（可选，默认不需要暴露）
EXPOSE 3000

# 启动程序
CMD ["node", "monitor.js"]
