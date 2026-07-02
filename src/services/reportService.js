const { DateTime } = require('luxon');
const { getCargoEventsByDate } = require('../database');
const { actionLabel } = require('../utils/language');

function formatNumber(value) {
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toFixed(2)));
}

function groupStats(events, action) {
  const selected = events.filter((event) => event.action === action);
  const byUnit = new Map();

  for (const event of selected) {
    const key = event.unit || 'шт';
    byUnit.set(key, (byUnit.get(key) || 0) + Number(event.quantity || 0));
  }

  if (selected.length === 0) return { count: 0, text: '0' };

  const quantities = [...byUnit.entries()]
    .map(([unit, total]) => `${formatNumber(total)} ${unit}`)
    .join(', ');

  return { count: selected.length, text: quantities };
}

function formatDateHuman(dateLocal, lang) {
  const dt = DateTime.fromISO(dateLocal, { zone: 'Asia/Almaty' });
  return dt.setLocale(lang === 'kk' ? 'kk' : 'ru').toFormat('dd.MM.yyyy');
}

async function generateDailyReport({ dateLocal, lang = 'ru', config }) {
  const events = await getCargoEventsByDate(dateLocal, false);
  const accepted = groupStats(events, 'accepted');
  const sent = groupStats(events, 'sent');
  const dateText = formatDateHuman(dateLocal, lang);

  if (lang === 'kk') {
    const lines = [];
    lines.push(`📦 Күнделікті жүк есебі`);
    lines.push(`📅 Күні: ${dateText}`);
    lines.push('');

    if (events.length === 0) {
      lines.push('Бүгін белсенді жазбалар жоқ.');
    } else {
      lines.push('Жазбалар:');
      for (const event of events) {
        lines.push(
          `${event.id}) [${event.time_local}] ${actionLabel(event.action, 'kk')}: ` +
          `${formatNumber(Number(event.quantity))} ${event.unit} ${event.item} — ${event.author_name || event.author_id || 'белгісіз'}`
        );
      }
    }

    lines.push('');
    lines.push('Итог статистика:');
    lines.push(`Қабылданды: ${accepted.text} (${accepted.count} жазба)`);
    lines.push(`Жіберілді: ${sent.text} (${sent.count} жазба)`);

    if (config.report.askAfterReport) {
      lines.push('');
      lines.push('Бәрі дұрыс па? Бір нәрсені өшіру керек пе? Өшіру үшін: /delete ID');
    }

    return lines.join('\n');
  }

  const lines = [];
  lines.push('📦 Ежедневный отчёт по грузам');
  lines.push(`📅 Дата: ${dateText}`);
  lines.push('');

  if (events.length === 0) {
    lines.push('За сегодня активных записей нет.');
  } else {
    lines.push('Записи:');
    for (const event of events) {
      lines.push(
        `${event.id}) [${event.time_local}] ${actionLabel(event.action, 'ru')}: ` +
        `${formatNumber(Number(event.quantity))} ${event.unit} ${event.item} — ${event.author_name || event.author_id || 'неизвестно'}`
      );
    }
  }

  lines.push('');
  lines.push('Итоговая статистика:');
  lines.push(`Принято: ${accepted.text} (${accepted.count} записей)`);
  lines.push(`Отправлено: ${sent.text} (${sent.count} записей)`);

  if (config.report.askAfterReport) {
    lines.push('');
    lines.push('Всё верно? Нужно что-то удалить? Для удаления: /delete ID');
  }

  return lines.join('\n');
}

function getTodayLocal(config) {
  return DateTime.now().setZone(config.report.timezone).toISODate();
}

module.exports = {
  generateDailyReport,
  getTodayLocal,
};
