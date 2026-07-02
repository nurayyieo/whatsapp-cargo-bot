const fs = require('fs-extra');
const path = require('path');
const YAML = require('yaml');
require('dotenv').config();

const ROOT_DIR = path.resolve(__dirname, '..');

function resolveFromRoot(value) {
  if (!value) return value;
  return path.isAbsolute(value) ? value : path.join(ROOT_DIR, value);
}

function loadConfig() {
  const configPath = path.join(ROOT_DIR, 'config', 'config.yaml');

  if (!fs.existsSync(configPath)) {
    throw new Error(`Файл конфигурации не найден: ${configPath}`);
  }

  const raw = fs.readFileSync(configPath, 'utf8');
  const config = YAML.parse(raw);

  config.rootDir = ROOT_DIR;

  config.bot.groupId = process.env.WHATSAPP_GROUP_ID || config.bot.groupId || '';
  config.stt.pythonPath = process.env.PYTHON_PATH || config.stt.pythonPath || 'python';

  config.database.path = resolveFromRoot(config.database.path);
  config.stt.scriptPath = resolveFromRoot(config.stt.scriptPath);
  config.stt.models.ru = resolveFromRoot(config.stt.models.ru);
  config.stt.models.kk = resolveFromRoot(config.stt.models.kk);
  config.audio.dir = resolveFromRoot(config.audio.dir);
  config.audio.wavDir = resolveFromRoot(config.audio.wavDir);
  config.logging.dir = resolveFromRoot(config.logging.dir);

  return config;
}

module.exports = {
  ROOT_DIR,
  loadConfig,
};
