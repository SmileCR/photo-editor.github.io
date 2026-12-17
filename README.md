# Виріз

Фоторедактор, що прибирає фон прямо в браузері. Фото нікуди не надсилаються.
Пензель, обробка краю, фони, кадр і шаблони, корекція кольору, ZIP-експорт.

## Публікація
Settings → Pages → Source: **GitHub Actions**, далі push у гілку `main`.

## Моделі й обмеження
- Швидке автоматичне видалення фону — ISNet general-use (~179 МБ).
- Для складних країв можна вибрати BEN2 Base (~223 МБ); на тестовому кадрі 640×360 інференс у браузері зайняв ~59 с, тому швидкий ISNet лишається стандартним варіантом.
- AI-пензель — SAM 2.1 Hiera Tiny Q4F16 (~33 МБ); ваги завантажуються лише під час першого використання пензля.
- Моделі запускаються локально в браузері. Фото не надсилаються й не використовуються для навчання.
- На слабких телефонах великі моделі можуть працювати повільно або потребувати забагато пам’яті.

## Сторонні компоненти
- ONNX Runtime Web, ліцензія MIT
- Модель збільшення Real-ESRGAN general x4v3 (SRVGGNetCompact, BSD-3-Clause), ONNX-версія з Hugging Face; хеш перевіряється під час збірки
- AI-пензель: [SAM 2.1 Hiera Tiny](https://huggingface.co/onnx-community/sam2.1-hiera-tiny-ONNX) (Apache-2.0), ONNX Q4F16-експорт `onnx-community`; хеші перевіряються під час збірки
- [BEN2 Base](https://huggingface.co/PramaLLC/BEN2) (MIT), ONNX-модель із Hugging Face; хеш перевіряється під час збірки
- Модель ISNet general-use ([DIS](https://github.com/xuebinqin/DIS), Apache-2.0), файл із релізів [rembg](https://github.com/danielgatis/rembg)
- Тексти ліцензій SAM 2 і BEN2 включаються в публікацію в `_site/licenses/`
