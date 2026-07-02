const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { getLogger } = require('../utils/logger');

function createWhatsAppClient(config) {
  const logger = getLogger();

  const client = new Client({
    authStrategy: new LocalAuth({ clientId: config.bot.sessionName }),
    puppeteer: {
      headless: config.whatsapp.puppeteer.headless,
      args: config.whatsapp.puppeteer.args || [],
    },
  });

  client.on('qr', (qr) => {
    logger.info('Получен QR-код для авторизации WhatsApp. Отсканируйте его телефоном.');
    qrcode.generate(qr, { small: true });
  });

  client.on('authenticated', () => {
    logger.info('WhatsApp авторизация выполнена.');
  });

  client.on('auth_failure', (message) => {
    logger.error(`Ошибка WhatsApp авторизации: ${message}`);
  });

  client.on('ready', async () => {
    logger.info('WhatsApp клиент готов к работе.');

    if (config.bot.printGroupsOnReady) {
      try {
        const chats = await client.getChats();
        const groups = chats.filter((chat) => chat.isGroup);

        logger.info('Список доступных WhatsApp-групп:');
        groups.forEach((group) => {
          logger.info(`GROUP: ${group.name} | ID: ${group.id._serialized}`);
        });

        if (!config.bot.groupId) {
          logger.warn('WHATSAPP_GROUP_ID не указан. Скопируйте ID нужной группы из списка выше в .env.');
        }
      } catch (error) {
        logger.error(`Не удалось получить список групп: ${error.message}`);
      }
    }
  });

  client.on('disconnected', (reason) => {
    logger.warn(`WhatsApp клиент отключён: ${reason}`);
  });

  return client;
}

module.exports = {
  createWhatsAppClient,
};
