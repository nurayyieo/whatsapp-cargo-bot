const KAZAKH_CHARS = /[әғқңөұүһіӘҒҚҢӨҰҮҺІ]/;

const kkWords = [
  'қабылдады', 'қабылданды', 'алынды', 'жіберді', 'жөнелтті', 'берілді',
  'қорап', 'жәшік', 'дана', 'жүк', 'есеп', 'өшіру', 'өшір', 'дұрыс'
];

const ruWords = [
  'приняли', 'принято', 'получили', 'получено', 'отправили', 'выдали',
  'коробка', 'коробок', 'ящик', 'паллет', 'груз', 'отчет', 'удалить', 'верно'
];

function countMatches(text, words) {
  const lower = (text || '').toLowerCase();
  return words.reduce((sum, word) => (lower.includes(word) ? sum + 1 : sum), 0);
}

function detectLanguage(text) {
  if (!text || typeof text !== 'string') return 'ru';

  if (KAZAKH_CHARS.test(text)) return 'kk';

  const kkScore = countMatches(text, kkWords);
  const ruScore = countMatches(text, ruWords);

  if (kkScore > ruScore) return 'kk';
  return 'ru';
}

function actionLabel(action, lang) {
  const labels = {
    ru: {
      accepted: 'Принято',
      sent: 'Отправлено',
      unknown: 'Не определено',
    },
    kk: {
      accepted: 'Қабылданды',
      sent: 'Жіберілді',
      unknown: 'Анықталмады',
    },
  };
  return (labels[lang] || labels.ru)[action] || (labels[lang] || labels.ru).unknown;
}

const messages = {
  ru: {
    saved: '✅ Запись сохранена.\nID: {id}\nДействие: {action}\nКоличество: {quantity} {unit}\nТовар: {item}',
    savedVoice: '🎙️ Распознано: "{text}"\n\n✅ Запись сохранена.\nID: {id}\nДействие: {action}\nКоличество: {quantity} {unit}\nТовар: {item}\n\nВсё верно? Если нужно удалить запись, напишите: /delete {id}',
    parseFailed: '⚠️ Не смог понять грузовую операцию. Напишите, например: "Приняли 10 коробок кабеля" или "Отправили 5 паллет плитки".',
    voiceParseFailed: '🎙️ Распознано: "{text}"\n\n⚠️ Не смог понять грузовую операцию. Отправьте сообщение ещё раз более чётко или напишите текстом.',
    voiceNotRecognized: '⚠️ Не удалось распознать голосовое сообщение. Попробуйте сказать короче и чётче или отправьте текстом.',
    mediaDownloadFailed: '⚠️ Не удалось скачать голосовое сообщение. Возможно, файл уже недоступен в WhatsApp.',
    deleted: '✅ Запись ID {id} удалена из отчётов.',
    deleteNotFound: '⚠️ Активная запись ID {id} не найдена.',
    deleteUsage: 'Команда удаления: /delete ID\nНапример: /delete 15',
    unknownCommand: 'Неизвестная команда. Напишите /help.',
    help: 'Команды:\n/report — отчёт за сегодня\n/report ru — отчёт на русском\n/report kk — есеп қазақ тілінде\n/delete ID — удалить запись из отчёта\n/help — справка\n\nПример записи: Приняли 10 коробок кабеля',
    groupNotConfigured: 'Бот ещё не настроен: не указан WHATSAPP_GROUP_ID.',
  },
  kk: {
    saved: '✅ Жазба сақталды.\nID: {id}\nӘрекет: {action}\nСаны: {quantity} {unit}\nТауар: {item}',
    savedVoice: '🎙️ Танылған мәтін: "{text}"\n\n✅ Жазба сақталды.\nID: {id}\nӘрекет: {action}\nСаны: {quantity} {unit}\nТауар: {item}\n\nБәрі дұрыс па? Жазбаны өшіру керек болса, жазыңыз: /delete {id}',
    parseFailed: '⚠️ Жүк операциясын түсіну мүмкін болмады. Мысалы: "Қабылдады 10 қорап кабель" немесе "Жіберді 5 паллет плитка" деп жазыңыз.',
    voiceParseFailed: '🎙️ Танылған мәтін: "{text}"\n\n⚠️ Жүк операциясын түсіну мүмкін болмады. Хабарламаны анық айтып қайта жіберіңіз немесе мәтінмен жазыңыз.',
    voiceNotRecognized: '⚠️ Дауыстық хабарламаны тану мүмкін болмады. Қысқа әрі анық айтып көріңіз немесе мәтінмен жіберіңіз.',
    mediaDownloadFailed: '⚠️ Дауыстық хабарламаны жүктеу мүмкін болмады. Файл WhatsApp-та қолжетімсіз болуы мүмкін.',
    deleted: '✅ ID {id} жазбасы есептен өшірілді.',
    deleteNotFound: '⚠️ ID {id} бойынша белсенді жазба табылмады.',
    deleteUsage: 'Өшіру командасы: /delete ID\nМысалы: /delete 15',
    unknownCommand: 'Белгісіз команда. /help деп жазыңыз.',
    help: 'Командалар:\n/report — бүгінгі есеп\n/report ru — отчёт на русском\n/report kk — есеп қазақ тілінде\n/delete ID — жазбаны есептен өшіру\n/help — көмек\n\nЖазба үлгісі: Қабылдады 10 қорап кабель',
    groupNotConfigured: 'Бот әлі бапталмаған: WHATSAPP_GROUP_ID көрсетілмеген.',
  },
};

function formatMessage(lang, key, variables = {}) {
  const selected = messages[lang] || messages.ru;
  const template = selected[key] || messages.ru[key] || '';
  return Object.entries(variables).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value ?? '')),
    template
  );
}

module.exports = {
  detectLanguage,
  actionLabel,
  formatMessage,
};
