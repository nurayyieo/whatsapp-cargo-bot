const path = require('path');
const fs = require('fs-extra');
const { execFile } = require('child_process');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');
const { detectLanguage } = require('../utils/language');
const { getLogger } = require('../utils/logger');

ffmpeg.setFfmpegPath(ffmpegPath);

function convertToWav(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .audioChannels(1)
      .audioFrequency(16000)
      .audioCodec('pcm_s16le')
      .format('wav')
      .on('end', () => resolve(outputPath))
      .on('error', reject)
      .save(outputPath);
  });
}

function runPythonVosk({ pythonPath, scriptPath, modelPath, wavPath }) {
  return new Promise((resolve, reject) => {
    execFile(
  pythonPath,
  [scriptPath, '--model', modelPath, '--audio', wavPath],
  {
    timeout: 120000,
    maxBuffer: 1024 * 1024 * 20,
    env: {
      ...process.env,
      PYTHONIOENCODING: 'utf-8',
    },
  },
  (error, stdout, stderr) => {
        if (error) {
          error.message = `${error.message}\nSTDERR: ${stderr}`;
          return reject(error);
        }

        try {
          const parsed = JSON.parse(stdout.trim() || '{}');
          resolve(parsed);
        } catch (parseError) {
          parseError.message = `Не удалось разобрать JSON от STT: ${parseError.message}\nSTDOUT: ${stdout}\nSTDERR: ${stderr}`;
          reject(parseError);
        }
      }
    );
  });
}

function scoreTranscription(result, modelLang) {
  const text = (result.text || '').trim();
  if (!text) return -1;

  const detected = detectLanguage(text);
  const words = text.split(/\s+/u).filter(Boolean).length;
  const confidence = typeof result.confidence === 'number' ? result.confidence : 0;

  let score = confidence;
  score += Math.min(words / 40, 0.25);
  if (detected === modelLang) score += 0.20;

  return score;
}

async function transcribeAudio(inputPath, config) {
  const logger = getLogger();
  await fs.ensureDir(config.audio.wavDir);

  const wavPath = path.join(
    config.audio.wavDir,
    `${path.basename(inputPath, path.extname(inputPath))}.wav`
  );

  logger.info(`Конвертация аудио в WAV: ${inputPath}`);
  await convertToWav(inputPath, wavPath);

  const languages = config.stt.autoDetectLanguage ? ['kk', 'ru'] : [config.report.defaultLanguage || 'ru'];
  const alternatives = [];

  for (const lang of languages) {
    const modelPath = config.stt.models[lang];

    if (!(await fs.pathExists(modelPath))) {
      logger.warn(`STT-модель ${lang} не найдена: ${modelPath}`);
      continue;
    }

    logger.info(`Запуск Vosk STT: lang=${lang}, model=${modelPath}`);

    try {
      const result = await runPythonVosk({
        pythonPath: config.stt.pythonPath,
        scriptPath: config.stt.scriptPath,
        modelPath,
        wavPath,
      });

      const text = (result.text || '').trim();
      alternatives.push({
        language: lang,
        text,
        confidence: result.confidence ?? 0,
        score: scoreTranscription(result, lang),
        raw: result,
      });
    } catch (error) {
      logger.error(`Ошибка STT для языка ${lang}: ${error.message}`);
      alternatives.push({ language: lang, text: '', confidence: 0, score: -1, error: error.message });
    }
  }

  if (alternatives.length === 0) {
    throw new Error('Не найдены STT-модели. Проверьте папку models/ и пути в config.yaml.');
  }

  alternatives.sort((a, b) => b.score - a.score);
  const best = alternatives[0];

  if (!best.text || best.text.length < config.stt.minTextLength || best.confidence < config.stt.minConfidence) {
    return {
      success: false,
      provider: 'vosk',
      language: best.language,
      text: best.text || '',
      confidence: best.confidence || 0,
      alternatives,
      wavPath,
    };
  }

  return {
    success: true,
    provider: 'vosk',
    language: best.language,
    text: best.text,
    confidence: best.confidence || 0,
    alternatives,
    wavPath,
  };
}

module.exports = {
  transcribeAudio,
};
