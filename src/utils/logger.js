const fs = require('fs-extra');
const path = require('path');
const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');

let logger;

function createLogger(config) {
  const logDir = config.logging.dir;
  fs.ensureDirSync(logDir);

  logger = winston.createLogger({
    level: config.logging.level || 'info',
    format: winston.format.combine(
      winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      winston.format.errors({ stack: true }),
      winston.format.printf((info) => {
        const stack = info.stack ? `\n${info.stack}` : '';
        return `${info.timestamp} [${info.level.toUpperCase()}] ${info.message}${stack}`;
      })
    ),
    transports: [
      new winston.transports.Console(),
      new DailyRotateFile({
        filename: path.join(logDir, 'bot-%DATE%.log'),
        datePattern: 'YYYY-MM-DD',
        maxFiles: '14d',
        zippedArchive: true,
      }),
      new DailyRotateFile({
        filename: path.join(logDir, 'errors-%DATE%.log'),
        datePattern: 'YYYY-MM-DD',
        level: 'error',
        maxFiles: '30d',
        zippedArchive: true,
      }),
    ],
  });

  return logger;
}

function getLogger() {
  if (!logger) {
    throw new Error('Logger не инициализирован. Сначала вызовите createLogger(config).');
  }
  return logger;
}

module.exports = {
  createLogger,
  getLogger,
};
