const path = require('path');
const fs = require('fs-extra');
const { DateTime } = require('luxon');
const { transcribeAudio } = require('../../services/sttService');
const { saveCargoFromText } = require('../../services/cargoService');
const { insertVoiceTranscription } = require('../../database');
const { actionLabel, formatMessage } = require('../../utils/language');
const { getLogger } = require('../../utils/logger');

function looksLikeVoiceMessage(msg) {
  return msg.hasMedia && (msg.type === 'ptt' || msg.type === 'audio');
}

function extensionFromMime(mimetype) {
  if (!mimetype) return '.ogg';
  if (mimetype.includes('ogg')) return '.ogg';
  if (mimetype.includes('mpeg')) return '.mp3';
  if (mimetype.includes('mp4')) return '.m4a';
  if (mimetype.includes('wav')) return '.wav';
  return '.audio';
}

function safeMessageId(messageId) {
  return String(messageId || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '_');
}

async function saveMediaToFile(media, context, config) {
  const today = DateTime.now().setZone(config.report.timezone).toISODate();
  const dir = path.join(config.audio.dir, today);
  await fs.ensureDir(dir);

  const ext = extensionFromMime(media.mimetype);
  const filePath = path.join(dir, `${safeMessageId(context.messageId)}${ext}`);
  await fs.writeFile(filePath, Buffer.from(media.data, 'base64'));
  return filePath;
}

async function saveTranscriptionRecord({ context, audioPath, sttResult, eventId, config }) {
  const nowUtc = DateTime.utc();
  const nowLocal = nowUtc.setZone(config.report.timezone);

  return insertVoiceTranscription({
    eventId,
    messageId: context.messageId,
    chatId: context.chatId,
    authorId: context.authorId,
    audioPath,
    language: sttResult.language,
    text: sttResult.text,
    confidence: sttResult.confidence,
    rawJson: sttResult,
    createdAtUtc: nowUtc.toISO(),
    createdAtLocal: nowLocal.toISO(),
  });
}

async function handleVoiceMessage(client, msg, config, buildMessageContext) {
  const logger = getLogger();
  const context = await buildMessageContext(msg);

  logger.info(`Получено голосовое сообщение: messageId=${context.messageId}`);

  const media = await msg.downloadMedia();
  if (!media) {
    await msg.reply(formatMessage(config.report.defaultLanguage || 'ru', 'mediaDownloadFailed'));
    logger.warn(`Не удалось скачать voice media: messageId=${context.messageId}`);
    return;
  }

  if (!String(media.mimetype || '').startsWith('audio/')) {
    logger.info(`Медиа не является аудио: mimetype=${media.mimetype}`);
    return;
  }

  const audioPath = await saveMediaToFile(media, context, config);
  let sttResult;

  try {
    sttResult = await transcribeAudio(audioPath, config);
  } catch (error) {
    logger.error(`STT критическая ошибка: ${error.message}`);
    await msg.reply(formatMessage(config.report.defaultLanguage || 'ru', 'voiceNotRecognized'));
    return;
  }

  if (!sttResult.success) {
    await saveTranscriptionRecord({ context, audioPath, sttResult, eventId: null, config });
    await msg.reply(formatMessage(sttResult.language || config.report.defaultLanguage || 'ru', 'voiceNotRecognized'));
    logger.info(`Голосовое не распознано: messageId=${context.messageId}`);
    return;
  }

  const cargoResult = await saveCargoFromText({
    text: sttResult.text,
    message: context,
    source: 'voice',
    config,
    recognizedText: sttResult.text,
  });

  await saveTranscriptionRecord({
    context,
    audioPath,
    sttResult,
    eventId: cargoResult.success ? cargoResult.id : null,
    config,
  });

  if (!cargoResult.success) {
    await msg.reply(formatMessage(sttResult.language, 'voiceParseFailed', { text: sttResult.text }));
    logger.info(`STT текст не распознан как грузовая операция: "${sttResult.text}"`);
    return;
  }

  await msg.reply(formatMessage(cargoResult.parsed.language, 'savedVoice', {
    text: sttResult.text,
    id: cargoResult.id,
    action: actionLabel(cargoResult.parsed.action, cargoResult.parsed.language),
    quantity: cargoResult.parsed.quantity,
    unit: cargoResult.parsed.unit,
    item: cargoResult.parsed.item,
  }));

  logger.info(`Сохранена голосовая запись: id=${cargoResult.id}, text="${sttResult.text}"`);
}

module.exports = {
  looksLikeVoiceMessage,
  handleVoiceMessage,
};
