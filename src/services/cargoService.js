const { DateTime } = require('luxon');
const { insertCargoEvent } = require('../database');
const { detectLanguage } = require('../utils/language');

// Unicode-безопасная граница слова для русского/казахского текста.
// Обычный \b плохо работает с кириллицей в JavaScript.
function wordPattern(word) {
  return new RegExp(`(^|[^\\p{L}\\p{N}_])${word}([^\\p{L}\\p{N}_]|$)`, 'iu');
}

const ACTION_PATTERNS = {
  accepted: [
    wordPattern('принял'),
    wordPattern('приняла'),
    wordPattern('приняли'),
    wordPattern('принято'),
    wordPattern('получил'),
    wordPattern('получила'),
    wordPattern('получили'),
    wordPattern('получено'),
    wordPattern('поступило'),
    wordPattern('поступили'),

    wordPattern('қабылдады'),
    wordPattern('қабылданды'),
    wordPattern('алынды'),
    wordPattern('келді'),
  ],
  sent: [
    wordPattern('отправил'),
    wordPattern('отправила'),
    wordPattern('отправили'),
    wordPattern('отправлено'),
    wordPattern('выдал'),
    wordPattern('выдала'),
    wordPattern('выдали'),
    wordPattern('выдано'),
    wordPattern('ушло'),

    wordPattern('жіберді'),
    wordPattern('жөнелтті'),
    wordPattern('берді'),
    wordPattern('берілді'),
    wordPattern('шықты'),
  ],
};

const NUMBER_WORDS = {
  ru: {
    один: 1,
    одна: 1,
    одну: 1,
    два: 2,
    две: 2,
    три: 3,
    четыре: 4,
    пять: 5,
    шесть: 6,
    семь: 7,
    восемь: 8,
    девять: 9,
    десять: 10,
    двадцать: 20,
    тридцать: 30,
    сорок: 40,
    пятьдесят: 50,
    сто: 100,
  },
  kk: {
    бір: 1,
    екі: 2,
    үш: 3,
    төрт: 4,
    бес: 5,
    алты: 6,
    жеті: 7,
    сегіз: 8,
    тоғыз: 9,
    он: 10,
    жиырма: 20,
    отыз: 30,
    қырық: 40,
    елу: 50,
    жүз: 100,
  },
};

const UNIT_WORDS = [
  'коробок',
  'коробка',
  'коробки',
  'қорап',

  'паллет',
  'паллета',
  'паллеты',
  'паллетов',

  'ящик',
  'ящика',
  'ящиков',
  'жәшік',

  'мешок',
  'мешка',
  'мешков',
  'қап',

  'метр',
  'метра',
  'метров',
  'м',

  'штук',
  'штука',
  'штуки',
  'шт',
  'дана',

  'тонна',
  'тонны',
  'тонн',
  'т',

  'килограмм',
  'килограмма',
  'килограммов',
  'кг',

  'литр',
  'литра',
  'литров',
  'л',

  'рулон',
  'рулона',
  'рулонов',

  'пакет',
  'пакета',
  'пакетов',
];

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/ё/giu, 'е')
    .replace(/[,;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findAction(text) {
  for (const [action, patterns] of Object.entries(ACTION_PATTERNS)) {
    if (patterns.some((pattern) => pattern.test(text))) {
      return action;
    }
  }

  return 'unknown';
}

function findNumberWord(text, lang) {
  const words = NUMBER_WORDS[lang] || NUMBER_WORDS.ru;
  const lower = text.toLowerCase();

  for (const [word, value] of Object.entries(words)) {
    const pattern = wordPattern(word);
    const match = lower.match(pattern);

    if (match) {
      const index = match.index + (match[1] ? match[1].length : 0);
      return {
        raw: word,
        value,
        index,
      };
    }
  }

  return null;
}

function findQuantity(text, lang) {
  const numericMatch = text.match(/\d+(?:[.,]\d+)?/u);

  if (numericMatch) {
    return {
      raw: numericMatch[0],
      value: Number(numericMatch[0].replace(',', '.')),
      index: numericMatch.index,
    };
  }

  return findNumberWord(text, lang);
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractUnitAndItem(textAfterQuantity, lang) {
  const cleanTail = normalizeText(textAfterQuantity).replace(/^[-–—:]+\s*/u, '');

  const unitPattern = new RegExp(
    `^(${UNIT_WORDS.map(escapeRegex).join('|')})(?=$|\\s|[^\\p{L}\\p{N}_])`,
    'iu'
  );

  const unitMatch = cleanTail.match(unitPattern);

  let unit = lang === 'kk' ? 'дана' : 'шт';
  let item = cleanTail;

  if (unitMatch) {
    unit = unitMatch[1];
    item = cleanTail.slice(unitMatch[0].length).trim();
  }

  item = item
    .replace(/^[-–—:]+\s*/u, '')
    .replace(/^(кабель|кабеля)$/iu, 'кабель')
    .replace(/\s+/g, ' ')
    .trim();

  if (!item) {
    item = lang === 'kk' ? 'көрсетілмеген' : 'не указано';
  }

  return { unit, item };
}

function parseCargoMessage(text) {
  const originalText = String(text || '').trim();
  const normalizedText = normalizeText(originalText);
  const lang = detectLanguage(normalizedText);

  const action = findAction(normalizedText);
  const quantity = findQuantity(normalizedText, lang);

  if (action === 'unknown' || !quantity || Number.isNaN(quantity.value)) {
    return {
      success: false,
      language: lang,
      originalText,
      normalizedText,
      reason: action === 'unknown' ? 'action_not_found' : 'quantity_not_found',
    };
  }

  const afterQuantity = normalizedText.slice(quantity.index + quantity.raw.length);
  const { unit, item } = extractUnitAndItem(afterQuantity, lang);

  return {
    success: true,
    language: lang,
    originalText,
    normalizedText,
    action,
    quantity: quantity.value,
    unit,
    item,
  };
}

async function saveCargoFromText({ text, message, source, config, recognizedText = null }) {
  const parsed = parseCargoMessage(text);

  if (!parsed.success) {
    return {
      success: false,
      parsed,
    };
  }

  const nowUtc = DateTime.utc();
  const nowLocal = nowUtc.setZone(config.report.timezone);

  const event = {
    messageId: message.messageId,
    chatId: message.chatId,
    authorId: message.authorId,
    authorName: message.authorName,
    source,
    language: parsed.language,
    originalText: parsed.originalText,
    recognizedText,
    action: parsed.action,
    quantity: parsed.quantity,
    unit: parsed.unit,
    item: parsed.item,
    createdAtUtc: nowUtc.toISO(),
    createdAtLocal: nowLocal.toISO(),
    dateLocal: nowLocal.toISODate(),
    timeLocal: nowLocal.toFormat('HH:mm'),
    timezone: config.report.timezone,
  };

  const id = await insertCargoEvent(event);

  return {
    success: true,
    id,
    parsed,
    event,
  };
}

module.exports = {
  parseCargoMessage,
  saveCargoFromText,
};