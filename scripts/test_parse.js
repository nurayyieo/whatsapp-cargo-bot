const { parseCargoMessage } = require('../src/services/cargoService');

const samples = [
  'Приняли 10 коробок кабеля',
  'Отправили 5 паллет плитки',
  'Получено 200 метров трубы',
  'Выдали 3 ящика болтов',
  'Қабылдады 10 қорап кабель',
  'Жіберді 5 паллет плитка',
  'Алынды 200 метр құбыр',
];

for (const sample of samples) {
  console.log('---');
  console.log(sample);
  console.log(parseCargoMessage(sample));
}
