#!/usr/bin/env node

/**
 * Twitter Monitor - Cloud Native Edition
 * 专为 1Panel 优化的 Twitter 监控程序
 * 完全使用环境变量配置，支持健康检查
 */

import axios from 'axios';
import nodemailer from 'nodemailer';
import cron from 'node-cron';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ==================== 配置管理 ====================

/**
 * 从环境变量加载配置
 */
function loadConfig() {
  const config = {
    twitter: {
      bearerToken: process.env.TWITTER_BEARER_TOKEN || '',
      users: (process.env.TWITTER_USERS || '').split(',').map(u => u.trim()).filter(Boolean),
      maxTweets: parseInt(process.env.MAX_TWEETS) || 5,
      timeout: parseInt(process.env.API_TIMEOUT) || 30000
    },
    email: {
      from: process.env.EMAIL_FROM || '',
      password: process.env.EMAIL_PASSWORD || '',
      to: process.env.EMAIL_TO || '',
      sendErrors: process.env.SEND_ERROR_EMAILS !== 'false',
      silencePeriod: parseInt(process.env.ERROR_SILENCE_PERIOD) || 3600
    },
    schedule: {
      enabled: process.env.SCHEDULE_ENABLED !== 'false',
      cron: process.env.SCHEDULE_CRON || '0 */2 * * *',
      runOnStart: process.env.RUN_ON_START === 'true'
    },
    advanced: {
      retryTimes: parseInt(process.env.RETRY_TIMES) || 3,
      retryDelay: parseInt(process.env.RETRY_DELAY) || 5000,
      logLevel: process.env.LOG_LEVEL || 'INFO',
      healthPort: parseInt(process.env.HEALTH_PORT) || 3000
    }
  };

  // 验证必填配置
  validateConfig(config);

  return config;
}

/**
 * 验证配置
 */
function validateConfig(config) {
  const errors = [];

  if (!config.twitter.bearerToken) {
    errors.push('TWITTER_BEARER_TOKEN is required');
  }

  if (config.twitter.users.length === 0) {
    errors.push('TWITTER_USERS is required (comma-separated usernames)');
  }

  if (!config.email.from) {
    errors.push('EMAIL_FROM is required');
  }

  if (!config.email.password) {
    errors.push('EMAIL_PASSWORD is required');
  }

  if (!config.email.to) {
    errors.push('EMAIL_TO is required');
  }

  if (errors.length > 0) {
    console.error('❌ Configuration validation failed:');
    errors.forEach(err => console.error(`   - ${err}`));
    console.error('\n💡 Please set the required environment variables in 1Panel.');
    process.exit(1);
  }
}

// ==================== 日志系统 ====================

class Logger {
  constructor(level = 'INFO') {
    this.level = level;
    this.levels = { ERROR: 0, WARN: 1, INFO: 2, DEBUG: 3 };
    this.logDir = path.join(process.cwd(), 'logs');
    this.logFile = path.join(this.logDir, 'monitor.log');

    // 创建日志目录
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  log(level, message, meta = {}) {
    if (this.levels[level] > this.levels[this.level]) return;

    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level,
      message,
      ...meta
    };

    // 控制台输出（带颜色）
    const colors = {
      ERROR: '\x1b[31m',
      WARN: '\x1b[33m',
      INFO: '\x1b[36m',
      DEBUG: '\x1b[90m'
    };
    const reset = '\x1b[0m';
    console.log(`${colors[level]}[${timestamp}] [${level}]${reset} ${message}`);

    // 文件输出（JSON格式）
    try {
      fs.appendFileSync(this.logFile, JSON.stringify(logEntry) + '\n');
    } catch (error) {
      console.error('Failed to write log:', error.message);
    }
  }

  error(message, meta) { this.log('ERROR', message, meta); }
  warn(message, meta) { this.log('WARN', message, meta); }
  info(message, meta) { this.log('INFO', message, meta); }
  debug(message, meta) { this.log('DEBUG', message, meta); }
}

// ==================== Twitter 监控核心 ====================

class TwitterMonitor {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.stateFile = path.join(process.cwd(), 'data', 'state.json');
    this.errorCache = {}; // 错误去重缓存
    this.lastCheckTime = null;
    this.nextCheckTime = null;

    // 加载状态
    this.loadState();
  }

  /**
   * 加载状态文件
   */
  loadState() {
    try {
      const dataDir = path.dirname(this.stateFile);
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }

      if (fs.existsSync(this.stateFile)) {
        this.state = JSON.parse(fs.readFileSync(this.stateFile, 'utf-8'));
        this.logger.info('State loaded successfully', { users: Object.keys(this.state.lastIds || {}) });
      } else {
        this.state = { lastIds: {} };
        this.logger.info('Initialized new state file');
      }
    } catch (error) {
      this.logger.error('Failed to load state', { error: error.message });
      this.state = { lastIds: {} };
    }
  }

  /**
   * 保存状态文件
   */
  saveState() {
    try {
      fs.writeFileSync(this.stateFile, JSON.stringify(this.state, null, 2));
      this.logger.debug('State saved successfully');
      return true;
    } catch (error) {
      this.logger.error('Failed to save state', { error: error.message });
      return false;
    }
  }

  /**
   * 带重试的 API 请求
   */
  async fetchWithRetry(url, options, retries = null) {
    retries = retries ?? this.config.advanced.retryTimes;

    try {
      const response = await axios.get(url, {
        ...options,
        timeout: this.config.twitter.timeout
      });
      return response.data;
    } catch (error) {
      const status = error.response?.status;

      // 可重试的错误：429 (限流) 和 5xx (服务器错误)
      if (retries > 0 && (status === 429 || status >= 500)) {
        const waitTime = status === 429 ? 60000 : this.config.advanced.retryDelay;
        this.logger.warn(`API error ${status}, retrying in ${waitTime}ms...`, { retriesLeft: retries });

        await this.sleep(waitTime);
        return this.fetchWithRetry(url, options, retries - 1);
      }

      throw error;
    }
  }

  /**
   * 检查单个用户的推文
   */
  async checkUser(username) {
    this.logger.info(`Checking @${username}...`);

    try {
      // 1. 获取用户信息
      const userRes = await this.fetchWithRetry(
        `https://api.twitter.com/2/users/by/username/${username}`,
        {
          headers: {
            Authorization: `Bearer ${this.config.twitter.bearerToken}`
          }
        }
      );

      if (!userRes.data) {
        this.logger.warn(`User @${username} not found`);
        return [];
      }

      const userId = userRes.data.id;

      // 2. 获取用户推文
      const tweetsRes = await this.fetchWithRetry(
        `https://api.twitter.com/2/users/${userId}/tweets?max_results=${this.config.twitter.maxTweets}&tweet.fields=created_at,text&exclude=replies,retweets`,
        {
          headers: {
            Authorization: `Bearer ${this.config.twitter.bearerToken}`
          }
        }
      );

      const tweets = tweetsRes.data || [];
      const lastId = this.state.lastIds[username];
      const newTweets = [];

      // 3. 找出新推文
      for (const tweet of tweets) {
        if (tweet.id === lastId) break;
        newTweets.push({
          ...tweet,
          username
        });
      }

      if (newTweets.length > 0) {
        this.logger.info(`Found ${newTweets.length} new tweet(s) from @${username}`);
        // 更新状态
        this.state.lastIds[username] = tweets[0].id;
      } else {
        this.logger.debug(`No new tweets from @${username}`);
      }

      return newTweets;

    } catch (error) {
      await this.handleError(username, error);
      return [];
    }
  }

  /**
   * 发送邮件通知
   */
  async sendEmail(tweets) {
    if (tweets.length === 0) return;

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: this.config.email.from,
        pass: this.config.email.password
      }
    });

    // 生成邮件内容
    const tweetList = tweets.map(tweet => `
      <div style="margin-bottom: 20px; padding: 15px; border-left: 4px solid #1DA1F2; background: #f8f9fa;">
        <h4 style="margin: 0 0 10px 0; color: #1DA1F2;">@${tweet.username}</h4>
        <p style="margin: 0 0 10px 0; color: #333;">${tweet.text}</p>
        <p style="margin: 0; font-size: 12px; color: #657786;">
          <a href="https://twitter.com/${tweet.username}/status/${tweet.id}"
             style="color: #1DA1F2; text-decoration: none;">
            View on Twitter →
          </a>
        </p>
      </div>
    `).join('');

    const mailOptions = {
      from: this.config.email.from,
      to: this.config.email.to,
      subject: `🐦 [Twitter Monitor] ${tweets.length} New Tweet${tweets.length > 1 ? 's' : ''}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333; border-bottom: 2px solid #1DA1F2; padding-bottom: 10px;">
            New Tweets Detected
          </h2>
          <p style="color: #666;">Found ${tweets.length} new tweet${tweets.length > 1 ? 's' : ''}:</p>
          ${tweetList}
          <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;" />
          <p style="font-size: 12px; color: #999; text-align: center;">
            Sent by Twitter Monitor | ${new Date().toLocaleString()}
          </p>
        </div>
      `
    };

    try {
      await transporter.sendMail(mailOptions);
      this.logger.info(`Email sent successfully with ${tweets.length} tweet(s)`);
    } catch (error) {
      this.logger.error('Failed to send email', { error: error.message });
    }
  }

  /**
   * 发送错误邮件（带去重）
   */
  async sendErrorEmail(username, errorType, error) {
    if (!this.config.email.sendErrors) {
      this.logger.debug('Error emails disabled, skipping');
      return;
    }

    // 错误去重：相同错误在静默期内只发一次
    const errorKey = `${username}_${error.response?.status || 'unknown'}`;
    const now = Date.now();
    const silencePeriod = this.config.email.silencePeriod * 1000; // 转换为毫秒

    if (this.errorCache[errorKey] && (now - this.errorCache[errorKey]) < silencePeriod) {
      this.logger.debug('Error within silence period, skipping email', { errorKey });
      return;
    }

    this.errorCache[errorKey] = now;

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: this.config.email.from,
        pass: this.config.email.password
      }
    });

    const mailOptions = {
      from: this.config.email.from,
      to: this.config.email.to,
      subject: `🚨 [Twitter Monitor Error] ${errorType}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #e74c3c;">Monitoring Error</h2>
          <p><strong>User:</strong> @${username}</p>
          <p><strong>Type:</strong> ${errorType}</p>
          <p><strong>Message:</strong> ${error.message}</p>
          <p><strong>Status:</strong> ${error.response?.status || 'N/A'}</p>
          <pre style="background: #f5f5f5; padding: 10px; border-radius: 4px; overflow-x: auto;">${error.stack || 'No stack trace'}</pre>
          <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;" />
          <p style="font-size: 12px; color: #999;">
            💡 Tip: Similar errors will be silenced for ${this.config.email.silencePeriod} seconds
          </p>
        </div>
      `
    };

    try {
      await transporter.sendMail(mailOptions);
      this.logger.info('Error email sent', { errorType });
    } catch (err) {
      this.logger.error('Failed to send error email', { error: err.message });
    }
  }

  /**
   * 错误处理
   */
  async handleError(username, error) {
    const status = error.response?.status;
    let errorType = 'Unknown Error';

    switch (status) {
      case 400:
        errorType = 'Bad Request (Check username or API parameters)';
        break;
      case 401:
        errorType = 'Unauthorized (Invalid Bearer Token)';
        break;
      case 403:
        errorType = 'Forbidden (API access denied)';
        break;
      case 404:
        errorType = 'User Not Found';
        break;
      case 429:
        errorType = 'Rate Limit Exceeded';
        break;
      case 500:
      case 502:
      case 503:
        errorType = 'Twitter API Server Error';
        break;
      default:
        if (error.code === 'ECONNABORTED') {
          errorType = 'Request Timeout';
        } else if (error.code === 'ENOTFOUND') {
          errorType = 'Network Error (DNS resolution failed)';
        } else {
          errorType = `Error ${status || error.code}`;
        }
    }

    this.logger.error(`Error checking @${username}: ${errorType}`, {
      status,
      message: error.message
    });

    await this.sendErrorEmail(username, errorType, error);
  }

  /**
   * 主运行逻辑
   */
  async run() {
    this.lastCheckTime = new Date().toISOString();
    this.logger.info('=== Starting Twitter check cycle ===', {
      users: this.config.twitter.users,
      time: this.lastCheckTime
    });

    const allNewTweets = [];

    for (const username of this.config.twitter.users) {
      const newTweets = await this.checkUser(username);
      if (newTweets.length > 0) {
        allNewTweets.push(...newTweets);
      }

      // API 保护：每个用户之间间隔 30 秒
      if (this.config.twitter.users.length > 1) {
        this.logger.debug('Waiting 30s before next user check...');
        await this.sleep(30000);
      }
    }

    // 保存状态
    this.saveState();

    // 发送汇总邮件
    if (allNewTweets.length > 0) {
      await this.sendEmail(allNewTweets);
    }

    this.logger.info('=== Check cycle completed ===', {
      totalNewTweets: allNewTweets.length
    });
  }

  /**
   * 辅助函数：延迟
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 获取状态信息
   */
  getStatus() {
    return {
      healthy: true,
      lastCheck: this.lastCheckTime,
      nextCheck: this.nextCheckTime,
      monitoredUsers: this.config.twitter.users,
      trackedUsers: Object.keys(this.state.lastIds)
    };
  }
}

// ==================== 健康检查服务器 ====================

class HealthServer {
  constructor(port, monitor, logger) {
    this.app = express();
    this.port = port;
    this.monitor = monitor;
    this.logger = logger;
    this.startTime = new Date();

    this.setupRoutes();
  }

  setupRoutes() {
    // 健康检查端点
    this.app.get('/health', (req, res) => {
      const status = this.monitor.getStatus();
      res.json({
        status: 'healthy',
        uptime: Math.floor((Date.now() - this.startTime.getTime()) / 1000),
        ...status
      });
    });

    // 指标端点
    this.app.get('/metrics', (req, res) => {
      const status = this.monitor.getStatus();
      res.json({
        uptime_seconds: Math.floor((Date.now() - this.startTime.getTime()) / 1000),
        monitored_users: status.monitoredUsers.length,
        tracked_users: status.trackedUsers.length,
        last_check: status.lastCheck,
        next_check: status.nextCheck
      });
    });

    // 根路径
    this.app.get('/', (req, res) => {
      res.json({
        service: 'Twitter Monitor',
        version: '2.0.0',
        status: 'running',
        endpoints: {
          health: '/health',
          metrics: '/metrics'
        }
      });
    });
  }

  start() {
    this.server = this.app.listen(this.port, '0.0.0.0', () => {
      this.logger.info(`Health server running on port ${this.port}`);
    });
  }

  stop() {
    if (this.server) {
      this.server.close();
      this.logger.info('Health server stopped');
    }
  }
}

// ==================== 主程序 ====================

async function main() {
  console.log('🐦 Twitter Monitor - Cloud Native Edition');
  console.log('========================================\n');

  // 加载配置
  const config = loadConfig();
  const logger = new Logger(config.advanced.logLevel);

  logger.info('Configuration loaded successfully', {
    users: config.twitter.users,
    schedule: config.schedule.cron,
    healthPort: config.advanced.healthPort
  });

  // 创建监控实例
  const monitor = new TwitterMonitor(config, logger);

  // 启动健康检查服务器
  const healthServer = new HealthServer(config.advanced.healthPort, monitor, logger);
  healthServer.start();

  // 设置定时任务
  let cronJob = null;
  if (config.schedule.enabled) {
    cronJob = cron.schedule(config.schedule.cron, async () => {
      try {
        await monitor.run();
      } catch (error) {
        logger.error('Unexpected error in scheduled task', { error: error.message });
      }
    });
    logger.info('Cron job scheduled', { cron: config.schedule.cron });
  } else {
    logger.warn('Scheduled monitoring is disabled');
  }

  // 启动时立即执行
  if (config.schedule.runOnStart) {
    logger.info('Running initial check on startup...');
    try {
      await monitor.run();
    } catch (error) {
      logger.error('Initial check failed', { error: error.message });
    }
  }

  // 优雅关闭
  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);

    if (cronJob) {
      cronJob.stop();
    }

    healthServer.stop();

    logger.info('Shutdown complete');
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  logger.info('Twitter Monitor started successfully! 🚀');
}

// 启动程序
main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
