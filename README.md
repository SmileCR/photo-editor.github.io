# Виріз

Фоторедактор, що прибирає фон прямо в браузері. Фото нікуди не надсилаються.
Пензель, обробка краю, фони, кадр і шаблони, корекція кольору, ZIP-експорт.

## Публікація
Settings → Pages → Source: **GitHub Actions**, далі push у гілку `main`.

## Обмеження
Перше відкриття завантажує модель (~170 МБ). На слабких телефонах може не вистачити пам’яті.

## Сторонні компоненти
- ONNX Runtime Web, ліцензія MIT
- Модель збільшення Real-ESRGAN general x4v3 (SRVGGNetCompact, BSD-3-Clause), ONNX-версія з Hugging Face; хеш перевіряється під час збірки
- AI-пензель: MobileSAM (Apache-2.0), ONNX-експорт Acly (MIT); хеші перевіряються під час збірки
- Модель ISNet general-use ([DIS](https://github.com/xuebinqin/DIS), Apache-2.0), файл із релізів [rembg](https://github.com/danielgatis/rembg)
