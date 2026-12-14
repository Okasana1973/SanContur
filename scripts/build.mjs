import { mkdir, copyFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const destination = path.join(root, 'output', 'sankontur-site');
const files = ['index.html', 'privacy.html', 'styles.css', 'app.js', 'site-config.js', '.nojekyll', 'assets/favicon.svg', 'assets/inspection.jpg', 'assets/interior.jpg', 'assets/garden.jpg'];
await mkdir(path.join(destination, 'assets'), { recursive: true });
for (const file of files) await copyFile(path.join(root, file), path.join(destination, file));
await writeFile(path.join(destination, 'ПЕРЕД-ПУБЛИКАЦИЕЙ.txt'), `САНКОНТУР — ПРЕДВАРИТЕЛЬНАЯ ВЕРСИЯ

Для просмотра откройте index.html в браузере.

Перед публикацией:
1. Заполните телефон, email и реквизиты в site-config.js.
2. Подключите обработчик заявок (inquiryEndpoint). Сейчас форма ничего не отправляет.
3. Дополните privacy.html под выбранную схему обработки данных.
4. Уточните условия гарантии и добавьте согласованные цены.
5. Выберите подходящий статический хостинг с учётом ограничений GitHub Pages на коммерческое использование.

Фотографии сгенерированы. Все адреса ресурсов относительные.
Сборка и сторонние библиотеки для просмотра не нужны.
`, 'utf8');
console.log(`Готовые файлы: ${destination}`);
