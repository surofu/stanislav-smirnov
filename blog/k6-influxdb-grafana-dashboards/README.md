# k6 + InfluxDB 3 + Grafana

Готовый дашборд Grafana для результатов нагрузочного тестирования [k6](https://k6.io) с хранением в InfluxDB 3 Core (запросы на SQL).

| Компонент | Версия |
|---|---|
| InfluxDB | 3.12.4 Core |
| Grafana | 13.4.0 |
| k6 | 2.4.0 |

## Структура

```
.
├── docker-compose.yaml
├── grafana
│   ├── dashboards
│   │   └── dashboard.json          # дашборд (формат Classic)
│   └── provisioning
│       ├── dashboards
│       │   └── dashboards.yaml     # загрузка дашборда из файла
│       └── datasources
│           └── influxdb.yaml       # подключение к InfluxDB
└── k6
    └── script.js                   # пример теста
```

## Быстрый старт

Нужны Docker с Compose и [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/).

1. Запустите InfluxDB и Grafana:

   ```bash
   docker compose up -d
   ```

2. Запустите тест, указав свой сайт:

   ```bash
   k6 run -e SITE=https://example.com -e MODE=load \
     -o influxdb=http://localhost:8181/k6 k6/script.js
   ```

3. Откройте <http://localhost:3000> (логин `admin`, пароль `admin`), затем **Dashboards → k6 Load Testing Results**.

База `k6` создаётся при первой записи. Пока тест ни разу не запускался, панели показывают ошибку `database not found`.

### Если k6 не установлен

Тест можно запустить в контейнере:

```bash
docker run --rm --network "container:$(docker compose ps -q influxdb)" \
  -v "$PWD/k6:/scripts" grafana/k6:2.4.0 \
  run -e SITE=https://example.com -e MODE=load \
  -o influxdb=http://localhost:8181/k6 /scripts/script.js
```

## Дашборд

- **Virtual Users**, **Requests per Second**, **Errors Per Second**, **Checks Per Second**: общий ход теста.
- Для каждой выбранной метрики: mean, max, med, min, p90, p95, график по времени и распределение значений.

Вверху есть два списка:

- **Data source**: источник данных InfluxDB.
- **Metric**: метрики для детального просмотра, по умолчанию `http_req_duration` и `http_req_blocked`.

Дашборд можно использовать с любыми k6-скриптами. Панель **Checks Per Second** требует хотя бы одного вызова `check()`.

## Пример теста: аудит сайта по sitemap

`k6/script.js` читает `sitemap.xml` (включая sitemap index) и проверяет у страниц статус 200, наличие `<title>` и время ответа. Это пример: замените его своим тестом.

> Запускайте тесты только на своих сайтах или с разрешения владельца.

**Аудит** (режим по умолчанию) обходит каждую страницу один раз:

```bash
k6 run -e SITE=https://example.com k6/script.js
```

Проблемные страницы выводятся в консоль:

```
БИТАЯ 404 https://example.com/missing
МЕДЛЕННАЯ 1201 мс https://example.com/slow
БЕЗ TITLE https://example.com/notitle
```

**Нагрузка** открывает случайные страницы: 30 секунд разгона, затем `DURATION` под нагрузкой и 30 секунд спада.

```bash
k6 run -e SITE=https://example.com -e MODE=load -e VUS=30 -e DURATION=5m k6/script.js
```

Чтобы увидеть результаты в Grafana, добавьте `-o influxdb=http://localhost:8181/k6`.

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `SITE` | | Адрес сайта |
| `SITEMAP` | `SITE/sitemap.xml` | Другой адрес карты сайта; с ним `SITE` не обязателен |
| `MODE` | `audit` | `audit` или `load` |
| `SLOW_MS` | `1000` | Порог медленного ответа, мс |
| `LIMIT` | `500` | Максимум страниц |
| `VUS` | `3` для audit, `10` для load | В audit число параллельных запросов, в load число виртуальных пользователей |
| `DURATION` | `2m` | Длительность основной фазы в режиме load |

Тест считается проваленным, если ошибок 1% и больше или p95 времени ответа не ниже `SLOW_MS`.

## Важно

- Конфигурация рассчитана на локальный запуск: InfluxDB работает без авторизации, у Grafana пароль `admin`. Не открывайте эти сервисы в интернет без изменения настроек.
- Встроенный вывод `influxdb` в k6 объявлен устаревшим и будет удалён в k6 v3, поэтому k6 показывает предупреждение. Альтернатива для InfluxDB 3 — стороннее расширение [xk6-output-influxdb-v3](https://github.com/li-zhixin/xk6-output-influxdb-v3).
- Правки дашборда в интерфейсе не попадают в `dashboard.json` автоматически. Чтобы сохранить их в репозитории, экспортируйте дашборд: **Export → Export as code → Classic**.

## Остановка

```bash
docker compose down      # данные InfluxDB сохранятся
docker compose down -v   # удалить вместе с данными
```
