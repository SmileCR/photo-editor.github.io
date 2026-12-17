# AI Brush: результати локальних тестів

Дата прогону: 2026-06-06. Production-код, SAM 2.1 ONNX і модельні файли не змінювалися.

## Методика та середовище

- Ізольована локальна копія застосунку: `%TEMP%\photo-editor-qa-run-20260606\site`; зображення локально, не завантажувалися на віддалений сервер.
- Windows desktop, Chromium; точну версію браузера та фізичну модель комп'ютера не зафіксовано.
- Background removal: ISNet `model.onnx`; AI Brush: SAM 2.1 Hiera Tiny Q4F16, ONNX Runtime Web 1.22.0, WASM, 1 thread, proxy enabled.
- Збережено 6 оригіналів, 6 auto PNG, 6 AI Brush PNG та 19 скриншотів: `originals/`, `auto/`, `brush/`, `screenshots/`.
- Оцінка якості — візуальна, без ground-truth alpha та формальних метрик IoU. Тому результати не є benchmark-оцінкою моделей.

## Результати по фото

| Фото | Перевірена категорія | Спостереження за авто-маскою | AI Brush / збережений доказ |
|---|---|---|---|
| `long_hair.jpg` | Довге волосся, портрет | Основний силует відокремлено; навколо волосся видно світлий/кольоровий fringe та дрібні фонові фрагменти. Не є matting-якістю окремих волосин. | `brush/long_hair.png`; [auto](screenshots/long_hair_auto.png), [preview](screenshots/long_hair_add_preview.png), [applied](screenshots/long_hair_ai_applied.png). Add preview застосований; повторний тест pointer-координат відхилений і не включений у результат. |
| `short_hair.jpg` | Коротке волосся | Силует портрета візуально чистіший за складні краї; дрібні пасма не оцінювалися окремим ground truth. | `brush/short_hair.png`; [auto](screenshots/short_hair_auto.png), [preview](screenshots/short_hair_ai_preview.png), [applied](screenshots/short_hair_ai_applied.png). |
| `curly_hair.jpg` | Кучеряве волосся | Великі контури виділено, але дрібні локони та напівпрозорі волосини не можна підтвердити як збережені. | `brush/curly_hair.png`; [auto](screenshots/curly_hair_auto.png), [preview](screenshots/curly_hair_ai_preview.png), [applied](screenshots/curly_hair_ai_applied.png). |
| `cat_fur.jpg` | Хутро, схожі кольори суб'єкта й фону | Найгірший із прогнаних випадків: частина фону біля шерсті лишається, а тонка межа хутра неоднозначна. AI Brush допомагає локально, але не відновлює автоматично реальні волоски. | `brush/cat_fur.png`; [auto](screenshots/cat_fur_auto.png), [preview](screenshots/cat_fur_ai_preview.png), [applied](screenshots/cat_fur_ai_applied.png). Зміна маски в одному brush-result — 18 031 піксель. |
| `glass_bottle.jpg` | Темний відбивний флакон | На темному контрастному тлі форма відділяється добре. Це темне скло, а не контрольований тест прозорого предмета на складному фоні; рефракцію/прозорість не виміряно. | `brush/glass_bottle.png`; [auto](screenshots/glass_bottle_auto.png), [preview](screenshots/glass_bottle_ai_preview.png), [applied](screenshots/glass_bottle_ai_applied.png). |
| `person_holding_objects.jpg` | Люди з предметом/коробом, складна сцена | Основні фігури відокремлені, але видно дрібні залишки фону біля тонких предметів і нижніх контурів. | `brush/person_holding_objects.png`; [auto](screenshots/person_holding_objects_auto.png), [preview](screenshots/person_holding_objects_ai_preview.png), [Erase preview](screenshots/person_holding_objects_erase_preview.png), [applied](screenshots/person_holding_objects_ai_applied.png). |

У всіх шести застосованих AI Brush результатах порівняння alpha показало **0 змінених пікселів поза ROI**. Apply зберігав показаний preview; Reject не змінював маску. Це інваріант локального merge у цих прогонах, не повна перевірка всіх zoom/pan та pointer-ввідних сценаріїв.

## SAM: швидкість, повторне використання та паралельність

| Операція | Виміряно |
|---|---:|
| Ініціалізація першої SAM session разом із першим encoder | ~11,7 s |
| Encoder для нового зображення | ~10,7 s |
| Decoder одного запиту | ~220–233 ms |
| Повторний запит на тому самому фото з кешованим embedding | ~271 ms |
| Два decoder-запити через `Promise.all` | ~439 ms сумарно |

Embedding повторно використовується для того самого активного фото — повторний запит не запускав encoder. Два паралельні decoder-запити не дали прискорення відносно послідовних; кількість вимірювань мала, тож це не throughput benchmark. Під час перемикання фото inference завершився для початкової цілі; Apply залишався заблокованим, доки цільове фото знову не вибрали. WASM inference після скасування UI не переривається, лише відкидається результат.

Повне видалення фону ISNet для кадрів близько 960 px завширшки: приблизно 8,9–9,7 s на кадр у цьому desktop Chromium запуску.

## RAM, великі фото та Undo

На синтетичному 4000×4000 (16 MP) кадрі обробка зайняла близько 18,1 s. `performance.memory` показував близько 407 MB після автообробки та 434 MB після двох brush-операцій. Це heap-оцінка сторінки, не фізичний RAM, не вимір ізольованої пам'яті WASM worker і не GPU memory; метрика може змінюватися від garbage collection та інших частин сторінки.

Alpha snapshot для 16 MP займає близько 16 MB (1 byte/pixel); поточний ліміт історії на цьому розмірі — один стан. Формула ліміту залишає бюджет 96 MiB та обмежує історію максимум 15 станами. Отже, великі фото зберігають працездатність за рахунок дуже короткого Undo.

### Delta-based Undo/Redo — оцінка, не реалізація

Груба sparse-оцінка: індекс пікселя 4 bytes + old/new alpha по 1 byte = щонайменше ~6 bytes на змінений піксель, без metadata/alignment.

| Приклад із тестів | Повний snapshot | Delta-оцінка | Орієнтовне зменшення |
|---|---:|---:|---:|
| `long_hair`: 280 змінених пікселів | 1 228 800 bytes | ~1 680 bytes | ~730× |
| `cat_fur`: 18 031 змінений піксель | 1 106 880 bytes | ~108 KB | ~10× |

Це нижня оцінка для розрідженої зміни. Великі/щільні операції можуть зробити delta неефективною; серійне кодування індексів могло б зменшити розмір, але ускладнює код.

**Складність:** snapshot — проста повна копія і надійний відкат. Delta вимагає зберігати точні old/new значення, застосовувати зміни у правильному напрямку, трактувати кілька операцій над тими самими пікселями, очищати Redo після нової операції, узгоджувати зміни розміру/видалення фото та керувати бюджетом/компактизацією. Для RGB Color Decontamination потрібен окремий формат дельти для трьох каналів або повний canvas snapshot. Delta не впроваджено.

## Manual Brush, Edge Refinement, Halo Removal

- У браузерному прогоні перевірено круглу/квадратну форму, жорсткість, Restore/Erase, обрізання на межах, окремий Undo на штрих та скасування незавершеного штриха. Це не фізичний mouse/touch тест.
- Undo/Redo відновили alpha після Manual Brush та Edge Refinement; Edge Refinement змінив 19 944 alpha-пікселі.
- Halo Removal змінив RGB у 15 155 пікселях, alpha не змінилася; Undo/Redo відновили RGB-стан.
- Edge-aware filter не може відрізнити тонке волосся від схожого за кольором фону без надійного trimap/семантичної моделі. Він може стерти волосся, зберегти halo або змінити фон біля краю; гарантовано усунути ці обмеження без matting-моделі неможливо.
- Halo Removal оцінює старий фон із прозорих сусідів і коригує RGB за локальним припущенням змішування. Якщо ці сусіди не є репрезентативним фоном, колір об'єкта може зсунутися. Тест не доводить універсальну якість.

## WebGPU, пристрої та pointer-ввід

- WebGPU API був доступний, але `requestAdapter()` повернув `null`. SAM на WebGPU не запускався; production WASM fallback не змінювався.
- Фізичні Android/iOS пристрої, мобільний Chrome/Safari, touch pressure та multi-touch не тестувалися.
- Автоматизований screen-pointer ввід мав зміщення між заданою координатою і фактичним `clientX/clientY`. Помилковий preview відхилено; цей ввід не зараховувався як валідний тест координат. Потрібна повторна перевірка мишкою/сенсором на реальному браузері або усунення проблеми координат у тестовій автоматизації.
- `performance.memory` не дозволяє робити висновки про фізичну RAM або GPU-піки.

## Що реально працює та що лишилося

**Підтверджено у цьому локальному прогоні:** запуск WASM-моделей, encoder reuse для того самого фото, SAM preview та локальне злиття у ROI, Add/Erase, Apply/Reject, зміна активного фото під час inference, базові Manual Brush операції, Undo/Redo для alpha та RGB-корекцій.

**Працює з обмеженнями:** шерсть/волосся та сцени з подібними кольорами; halo/edge-фільтри; пам'ять Undo на великих фото; throughput паралельних запитів.

**Не підтверджено або недоступно:** прозорі/напівпрозорі об'єкти на складному фоні, мобільні браузери й фізичний touch, WebGPU inference, абсолютна process/GPU memory, повне переривання WASM inference. Поточний ONNX decoder не має `mask_input`.

**Рекомендації:** додати дозвільно перевірені приклади справжнього прозорого скла/тканини та точні сторінки джерел; повторити pointer/touch і memory тести на фізичних телефонах; залишити WASM production path; не міняти snapshot history, доки delta прототип не виміряно на щільних і RGB-операціях.
