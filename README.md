# WhatsApp Cargo Bot

Автоматизированная система учёта грузов на базе WhatsApp-бота с распознаванием голосовых сообщений на русском и казахском языках.

## Что умеет бот

- Принимает текстовые сообщения о движении грузов в одной WhatsApp-группе.
- Принимает голосовые сообщения и распознаёт их локально через Vosk.
- Поддерживает русский и казахский язык.
- Отвечает на языке сообщения: русский или қазақша.
- Сохраняет события в SQLite.
- Формирует ежедневный отчёт в 18:00 по времени Астаны (`Asia/Almaty`).
- Поддерживает ручной отчёт через `/report`.
- Позволяет удалить запись из отчёта через `/delete ID`.
- Логирует действия в `data/logs/`.

## Архитектура

```text
WhatsApp Group
   ↓
whatsapp-web.js client
   ↓
messageHandler.js
   ├── text → cargoService.js → SQLite
   ├── voice → voiceHandler.js → sttService.js → Vosk → cargoService.js → SQLite
   └── commands → reportService.js / delete
   ↓
scheduler.js → ежедневный отчёт в группу
```

## Структура проекта

```text
├── index.js
├── package.json
├── requirements.txt
├── .env.example
├── config/
│   └── config.yaml
├── models/
│   └── README.md
├── scripts/
│   ├── transcribe_vosk.py
│   └── test_parse.js
├── src/
│   ├── config.js
│   ├── bot/
│   │   ├── client.js
│   │   ├── scheduler.js
│   │   └── handlers/
│   │       ├── messageHandler.js
│   │       └── voiceHandler.js
│   ├── services/
│   │   ├── sttService.js
│   │   ├── cargoService.js
│   │   └── reportService.js
│   ├── database/
│   │   ├── index.js
│   │   └── schema.sql
│   └── utils/
│       ├── language.js
│       └── logger.js
└── data/
    ├── cargo.db
    ├── audio/
    └── logs/
```

## Установка

### 1. Установите Node.js

Нужен Node.js 18+.

### 2. Установите зависимости Node.js

```bash
npm install
```

### 3. Установите Python-зависимости для Vosk

```bash
python -m pip install -r requirements.txt
```

Если команда `python` не работает, используйте `py`:

```bash
py -m pip install -r requirements.txt
```

### 4. Скачайте модели Vosk

В папку `models/` распакуйте:

```text
models/vosk-model-kz-0.42/
models/vosk-model-ru-0.42/
```

Папка должна выглядеть так:

```text
models/vosk-model-kz-0.42/am
models/vosk-model-kz-0.42/conf
models/vosk-model-kz-0.42/graph
```

Аналогично для русской модели.

### 5. Настройте `.env`

```bash
cp .env.example .env
```

Откройте `.env` и укажите:

```env
WHATSAPP_GROUP_ID=120363xxxxxxxx@g.us
PYTHON_PATH=python
```

Если ID группы неизвестен, можно сначала запустить бота без `WHATSAPP_GROUP_ID`. После сканирования QR-кода бот выведет в лог список групп и их ID.

### 6. Настройте `config/config.yaml`

Главные параметры:

```yaml
report:
  schedule: "0 18 * * *"
  timezone: "Asia/Almaty"
  defaultLanguage: "ru"

stt:
  provider: "vosk"
  autoDetectLanguage: true
  models:
    ru: "models/vosk-model-ru-0.42"
    kk: "models/vosk-model-kz-0.42"
```

## Запуск

```bash
npm start
```

При первом запуске появится QR-код. Отсканируйте его через WhatsApp:

```text
WhatsApp → Настройки → Связанные устройства → Привязать устройство
```

## Команды в WhatsApp-группе

```text
/report       — отчёт за сегодня на языке по умолчанию
/report ru    — отчёт на русском
/report kk    — есеп қазақ тілінде
/delete ID    — удалить запись из активного отчёта
/help         — справка
```

## Примеры сообщений

```text
Приняли 10 коробок кабеля
Отправили 5 паллет плитки
Получено 200 метров трубы
Выдали 3 ящика болтов
Қабылдады 10 қорап кабель
Жіберді 5 паллет плитка
```

## Как тестировать без WhatsApp

Проверка парсинга:

```bash
npm run test:parse
```

Проверка Vosk напрямую:

```bash
python scripts/transcribe_vosk.py --model models/vosk-model-kz-0.42 --audio data/audio/test.wav
```

Важно: файл должен быть WAV mono PCM 16-bit 16000 Hz. В рабочем боте конвертация выполняется автоматически через FFmpeg.

## Логика отчёта

Отчёт содержит:

- дату по времени Астаны;
- все активные записи за день;
- время записи;
- ID записи;
- действие;
- количество;
- товар;
- автора;
- итоговую статистику по принятым и отправленным грузам;
- вопрос: `Всё верно? Нужно что-то удалить?`.

## Что делать, если голос распознаётся плохо

1. Использовать большие модели `vosk-model-kz-0.42` и `vosk-model-ru-0.42`.
2. Говорить коротко: `Қабылдады 10 қорап кабель`.
3. Избегать шума и длинных фраз.
4. Добавить типовые слова вашей компании в парсер: названия товаров, единицы измерения, синонимы действий.
5. При частых ошибках сохранять реальные аудио и тексты, затем дообучать отдельную модель или улучшать словарь/грамматику.

## Производственные замечания

- `whatsapp-web.js` работает через WhatsApp Web, поэтому стабильность зависит от активной сессии WhatsApp.
- Для постоянной работы лучше запускать проект на VPS или отдельном компьютере через PM2.
- SQLite подходит для MVP и небольшой группы. При росте нагрузки лучше перейти на PostgreSQL.
