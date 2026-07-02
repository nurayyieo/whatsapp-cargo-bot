const cron = require('node-cron');
const { DateTime } = require('luxon');
const { generateDailyReport } = require('../services/reportService');
const { getLogger } = require('../utils/logger');

function startScheduler(client, config) {
  const logger = getLogger();

  if (!config.bot.groupId) {
    logger.warn('Планировщик отчётов не запущен: WHATSAPP_GROUP_ID не указан.');
    return null;
  }

  const task = cron.schedule(
    config.report.schedule,
    async () => {
      try {
        const dateLocal = DateTime.now().setZone(config.report.timezone).toISODate();
        const lang = config.report.defaultLanguage || 'ru';
        const report = await generateDailyReport({ dateLocal, lang, config });
        await client.sendMessage(config.bot.groupId, report);
        logger.info(`Автоматический отчёт отправлен: date=${dateLocal}, lang=${lang}`);
      } catch (error) {
        logger.error(`Ошибка автоматического отчёта: ${error.message}`);
      }
    },
    {
      scheduled: true,
      timezone: config.report.timezone,
    }
  );

  logger.info(`Планировщик отчётов запущен: schedule="${config.report.schedule}", timezone=${config.report.timezone}`);
  return task;
}

module.exports = {
  startScheduler,
};
