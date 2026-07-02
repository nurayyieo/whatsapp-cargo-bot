const { DateTime } = require('luxon');
const { saveCargoFromText } = require('../../services/cargoService');
const { generateDailyReport, getTodayLocal } = require('../../services/reportService');
const { softDeleteCargoEvent } = require('../../database');
const { actionLabel, detectLanguage, formatMessage } = require('../../utils/language');
const { getLogger } = require('../../utils/logger');
const { handleVoiceMessage, looksLikeVoiceMessage } = require('./voiceHandler');

async function buildMessageContext(msg) {
  let contactName = null;
  let authorId = msg.author || msg.from;

  try {
    const contact = await msg.getContact();
    contactName = contact.pushname || contact.name || contact.shortName || contact.number || null;
    authorId = contact.id?._serialized || authorId;
  } catch (_) {
    // Если WhatsApp не отдал контакт, оставляем технический ID.
  }

  return {
    messageId: msg.id?._serialized || msg.id?.id || null,
    chatId: msg.from,
    authorId,
    authorName: contactName,
  };
}

function isTargetGroupMessage(msg, config) {
  if (!config.bot.groupId) return false;
  return msg.from === config.bot.groupId;
}

function parseReportLanguage(body, fallback) {
  const normalized = body.toLowerCase().trim();
  if (normalized.includes(' kk') || normalized.includes(' kz') || normalized.includes(' қазақ')) return 'kk';
  if (normalized.includes(' ru') || normalized.includes(' рус')) return 'ru';
  return fallback || detectLanguage(body);
}

async function handleCommand(client, msg, config) {
  const logger = getLogger();
  const body = (msg.body || '').trim();
  const lang = parseReportLanguage(body, config.report.defaultLanguage || 'ru');
  const context = await buildMessageContext(msg);

  if (/^\/help\b/iu.test(body)) {
    await msg.reply(formatMessage(lang, 'help'));
    return;
  }

  if (/^\/report\b/iu.test(body)) {
    const dateLocal = getTodayLocal(config);
    const report = await generateDailyReport({ dateLocal, lang, config });
    await client.sendMessage(config.bot.groupId, report);
    logger.info(`Ручной отчёт отправлен: date=${dateLocal}, lang=${lang}`);
    return;
  }

  if (/^\/delete\b/iu.test(body)) {
    const match = body.match(/^\/delete\s+(\d+)/iu);
    if (!match) {
      await msg.reply(formatMessage(lang, 'deleteUsage'));
      return;
    }

    const id = Number(match[1]);
    const changes = await softDeleteCargoEvent(
      id,
      context.authorName || context.authorId,
      'deleted_by_whatsapp_command',
      config.report.timezone
    );

    if (changes > 0) {
      await msg.reply(formatMessage(lang, 'deleted', { id }));
      logger.info(`Запись удалена: id=${id}, by=${context.authorName || context.authorId}`);
    } else {
      await msg.reply(formatMessage(lang, 'deleteNotFound', { id }));
    }
    return;
  }

  await msg.reply(formatMessage(lang, 'unknownCommand'));
}

async function handleTextCargoMessage(msg, config) {
  const logger = getLogger();
  const text = (msg.body || '').trim();
  const context = await buildMessageContext(msg);
  const result = await saveCargoFromText({
    text,
    message: context,
    source: 'text',
    config,
  });

  if (!result.success) {
    await msg.reply(formatMessage(result.parsed.language, 'parseFailed'));
    logger.info(`Текст не распознан как грузовая операция: "${text}"`);
    return;
  }

  await msg.reply(formatMessage(result.parsed.language, 'saved', {
    id: result.id,
    action: actionLabel(result.parsed.action, result.parsed.language),
    quantity: result.parsed.quantity,
    unit: result.parsed.unit,
    item: result.parsed.item,
  }));

  logger.info(`Сохранена текстовая запись: id=${result.id}, text="${text}"`);
}

async function handleMessage(client, msg, config) {
  const logger = getLogger();

  try {
    if (config.bot.ignoreOwnMessages && msg.fromMe) return;

    if (!isTargetGroupMessage(msg, config)) {
      return;
    }

    const body = (msg.body || '').trim();

    if (body.startsWith('/')) {
      await handleCommand(client, msg, config);
      return;
    }

    if (looksLikeVoiceMessage(msg)) {
      await handleVoiceMessage(client, msg, config, buildMessageContext);
      return;
    }

    if (body) {
      await handleTextCargoMessage(msg, config);
      return;
    }

    logger.info(`Сообщение пропущено: type=${msg.type}, hasMedia=${msg.hasMedia}`);
  } catch (error) {
    logger.error(`Ошибка обработки сообщения: ${error.message}`);
    try {
      const lang = detectLanguage(msg.body || '');
      await msg.reply(lang === 'kk' ? '⚠️ Қате пайда болды. Кейінірек қайталап көріңіз.' : '⚠️ Произошла ошибка. Попробуйте ещё раз.');
    } catch (_) {
      // Не падаем, если даже ответить не удалось.
    }
  }
}

module.exports = {
  handleMessage,
  buildMessageContext,
};
