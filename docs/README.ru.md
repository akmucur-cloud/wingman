<p align="center"><img src="banner.png" alt="Wingman" width="100%"></p>

<p align="center"><a href="../README.md">English</a> · <b>Русский</b> · <a href="README.tr.md">Türkçe</a> · <a href="README.zh.md">中文</a></p>

Claude Code останавливается, когда вы достигаете лимита. Wingman замечает это, передаёт ваш последний запрос следующей доступной бесплатной модели и возвращает работу Claude после сброса лимита.

<p align="center"><img src="window-ru.png" alt="Окно Wingman: состояние, список моделей и последние передачи" width="820"></p>

## Как это работает

| 1. Лимит достигнут | 2. Работу берёт другая модель | 3. Решаете вы |
|---|---|---|
| Wingman перехватывает ошибку лимита Claude Code. | Следующая готовая модель работает с **копией** проекта. Если она даёт сбой или исчерпала лимит, пробует следующая. | После сброса лимита Claude забирает работу, проверяет её и завершает в копии. Перед изменением исходных файлов он спрашивает вас. |

## Почему Wingman

- **Автоматически в обе стороны.** При лимите работа переходит к другой модели, после сброса возвращается к Claude.
- **Работа в копии.** Другие модели изменяют копию проекта и не могут запускать команды. Claude получает указание спросить вас, прежде чем менять исходные файлы.
- **19 моделей, готовых к настройке.** Свою можно добавить одной строкой.
- **Настоящее окно.** Состояние, выбор папок, добавление и проверка ключей API.
- **Навык `/wingman`.** Передайте задачу, не дожидаясь лимита, узнайте её состояние и попросите Claude проверить результат: `/wingman напиши тесты для utils.js`.
- **Четыре языка.** English, Русский, Türkçe, 中文.

## Установка

Нужны Windows и [Claude Code](https://code.claude.com). Больше ничего заранее устанавливать не требуется.

1. Скачайте **`Wingman-Setup.exe`** из раздела [**Releases**](https://github.com/akmucur-cloud/wingman/releases/latest) и откройте его.
2. Нажмите **Установить**. Короткий мастер спросит язык, папку проекта и один бесплатный ключ.
3. Перезапустите Claude Code.

Если в окне написано **АКТИВЕН**, всё готово. Установщик не подписан, поэтому Windows может показать предупреждение.

**[Пошаговое руководство с картинками](guide.ru.md)**

<details>
<summary><b>Установка из zip-архива</b></summary>
<br>

Установите [Node.js 20 или новее](https://nodejs.org), распакуйте весь `wingman.zip` и дважды щёлкните `install.cmd`. Для удаления запустите `uninstall.cmd`.
</details>

## Модели

| Что нужно | Модели |
|---|---|
| Установленный [OpenCode](https://opencode.ai) | DeepSeek, Muse Ember, Flint, HY4, MiMo, Nemotron, Iceman |
| [Antigravity CLI](https://antigravity.google) и аккаунт Google | Antigravity |
| Бесплатный ключ API | [Gemini](https://aistudio.google.com/app/apikey), [Groq](https://console.groq.com/keys), [NVIDIA](https://build.nvidia.com/settings/api-keys), [OpenRouter](https://openrouter.ai/settings/keys), [Z.ai](https://z.ai/manage-apikey/apikey-list), [Cohere](https://dashboard.cohere.com/api-keys), [SambaNova](https://cloud.sambanova.ai/apis), [Cloudflare](https://dash.cloudflare.com/profile/api-tokens) |
| [Ollama](https://ollama.com) на вашем компьютере | Локальные модели, по умолчанию выключены |

Бесплатные тарифы меняются и имеют свои лимиты. Чтобы избежать расходов, не добавляйте к этим аккаунтам способ оплаты.

<details>
<summary><b>Добавление ключа API</b></summary>
<br>

Нажмите **Ключи API...**, перейдите по ссылке **Получить ключ**, вставьте ключ и нажмите **Сохранить и проверить**.

<p align="center"><img src="keys-ru.png" alt="Окно ключей API" width="640"></p>
</details>

<details>
<summary><b>Добавление своей модели</b></summary>
<br>

Добавьте строку в список `providers` в файле `%USERPROFILE%\.wingman\app\providers.json`. Модели используются в порядке списка.

```json
{ "name": "my-model", "type": "openai-compatible", "baseUrl": "https://example.com/v1", "model": "model-name", "apiKeyEnv": "MY_MODEL_API_KEY" }
```

Типы: `opencode`, `agy`, `ollama`, `openai-compatible`.
</details>

## Конфиденциальность

> [!IMPORTANT]
> В выбранных папках Wingman отправляет конец разговора и файлы проекта, которые читает модель, внешним поставщикам, **не спрашивая каждый раз**. Бесплатные поставщики могут использовать их для обучения. Не выбирайте папки с конфиденциальными данными.

- Пока вы не выбрали папку, ничего не отправляется.
- Файлы, похожие на секретные, например `.env` и файлы ключей, не отправляются. Фильтр не может распознать всё.
- Ключи API хранятся без шифрования в переменных среды пользователя Windows.
- У Wingman нет собственного сервера, и он не собирает данные об использовании.

## Полезно знать

- Wingman — ранняя версия. Проверяйте каждый результат перед использованием.
- Модели не могут запускать ваш код, поэтому их изменения не протестированы.
- Пока действует лимит, работа идёт в фоне. Затем Claude продолжает в том же чате.
- Для автоматического возврата оставьте сеанс открытым, а флажок **Auto-continue when limits reset** в приложении Claude включённым. Иначе Claude примет работу с вашим следующим сообщением.
- Работает с Claude Code, а не с обычным чатом Claude.

## Лицензия

Распространяется по [лицензии MIT](../LICENSE).

---

<p align="center">
<picture><source media="(prefers-color-scheme: dark)" srcset="akmucurdev-dark.svg"><img src="akmucurdev-light.svg" alt="akmucurdev" width="220"></picture>
</p>

<p align="center"><sub>Wingman — независимый проект. Он не связан с Anthropic или поставщиками моделей и не одобрен ими.</sub></p>
