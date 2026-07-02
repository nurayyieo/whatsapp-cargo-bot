const fs = require('fs-extra');
const { loadConfig } = require('./src/config');
const { createLogger } = require('./src/utils/logger');
const { initDatabase, closeDatabase } = require('./src/database');
const { createWhatsAppClient } = require('./src/bot/client');
const { handleMessage } = require('./src/bot/handlers/messageHandler');
const { startScheduler } = require('./src/bot/scheduler');

async function main() {
  const config = loadConfig();
  const logger = createLogger(config);

  await fs.ensureDir(config.audio.dir);
  await fs.ensureDir(config.audio.wavDir);

  await initDatabase(config);
  logger.info('SQLite база данных готова.');

  const client = createWhatsAppClient(config);

client.on('message', async (msg) => {
  // Временная проверка: показывает ID чата/группы
  console.log('MESSAGE FROM:', msg.from, '| BODY:', msg.body);

  await handleMessage(client, msg, config);
});

  client.on('ready', () => {
    startScheduler(client, config);
  });

  process.on('SIGINT', async () => {
    logger.info('Получен SIGINT. Завершение работы...');
    await closeDatabase();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    logger.info('Получен SIGTERM. Завершение работы...');
    await closeDatabase();
    process.exit(0);
  });

  process.on('unhandledRejection', (reason) => {
    logger.error(`Unhandled Rejection: ${reason?.stack || reason}`);
  });

  process.on('uncaughtException', (error) => {
    logger.error(`Uncaught Exception: ${error.stack || error.message}`);
  });

  await client.initialize();
}

main().catch((error) => {
  console.error('Критическая ошибка запуска:', error);
  process.exit(1);
});
