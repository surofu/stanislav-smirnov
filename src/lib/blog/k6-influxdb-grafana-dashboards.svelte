<script lang="ts" module>
	import { resolve } from '$app/paths';
	import { CodeBlock, PostImage } from '$lib';
	import type { PostMeta } from '$lib/types';

	export const metadata: PostMeta = {
		title: 'Прикрутил Grafana к k6: от одного графика до дашборда',
		description: 'Из теста в терминале получил графики, на которых видно, где API начинает тормозить',
		image: 'k6-influxdb-grafana-dashboards/preview.avif',
		tags: ['K6', 'Grafana', 'InfluxDB', 'Нагрузочное тестирование'],
		keywords: [
			'k6 grafana dashboard',
			'k6 influxdb',
			'xk6-output-influxdb-v3',
			'визуализация нагрузочных тестов',
			'influxdb v3 grafana'
		],
		date: '2026-12-18',
		published: true
	};
</script>

<p>
	В <a href={resolve('/blog/k6-load-testing')}>прошлом посте</a> я настроил нагрузочные тесты на k6:
	сценарии, веса действий, пороги. Результат было удобно смотреть в консоли, но хочется видеть, как
	ведёт себя API во времени&nbsp;- где выросла задержка, как выглядит нагрузка на графике, а не только в
	summary после прогона. Для этого я добавил связку InfluxDB + Grafana.
</p>

<h2>Подготовка: Docker Compose</h2>

<p>
	Начну с добавления сервисов. Оба сервиса поднимаются рядом с приложением в одном <code>docker-compose.yaml</code>. InfluxDB 3
	запускается в режиме serve с локальным файловым хранилищем, Grafana — с отдельным volume
	для данных и примонтированным плагином источника данных.
</p>

<CodeBlock filename="docker-compose.yaml" lang="yaml">
	{`influxdb:
  image: influxdb:3.12.4-core
  container_name: openstory_influxdb
  command:
    - influxdb3
    - serve
    - --node-id=node0
    - --object-store=file
    - --data-dir=/var/lib/influxdb3/data
  ports:
    - "8181:8181"
  volumes:
    - influxdb_data:/var/lib/influxdb3
  networks:
    - openstory_network

grafana:
  image: grafana/grafana:13.4.0-slim
  container_name: openstory_grafana
  ports:
    - "3000:3000"
  volumes:
    - grafana_data:/var/lib/grafana
    - ./influxdb-plugin:/var/lib/grafana/plugins/influxdb:ro
  networks:
    - openstory_network`}
</CodeBlock>

<h2>Настройка InfluxDB</h2>

<p>
	После запуска нужно создать admin-токен и базу для метрик k6. Токен понадобится и для Grafana, и
	для самого k6.
</p>

<CodeBlock filename="Terminal" lang="bash">
	{`docker compose exec influxdb influxdb3 create token --admin

docker compose exec influxdb influxdb3 create database k6 --token <TOKEN>`}
</CodeBlock>

<h2>Плагин InfluxDB для Grafana</h2>

<p>
	Обычно плагин ставится прямо из интерфейса Grafana, но у меня этот путь был недоступен, поэтому я
	скачал его вручную и примонтировал в контейнер. Версию лучше брать актуальную из релизов
	репозитория плагина.
</p>

<CodeBlock filename="Terminal" lang="bash">
	{`wget https://github.com/grafana/grafana-influxdb-datasource/releases/download/v13.2.0/influxdb-13.2.0.linux_amd64.zip

unzip influxdb-13.2.0.linux_amd64.zip -d influxdb-plugin`}
</CodeBlock>

<p>
	Дальше директория <code>influxdb-plugin</code> монтируется в Grafana как volume (это уже есть в
	<code>docker-compose.yaml</code> выше):
	<code>./influxdb-plugin:/var/lib/grafana/plugins/influxdb:ro</code>.
</p>

<h2>Настройка Grafana</h2>

<h3>Проброс порта по SSH</h3>

<p>Панель Grafana я не открывал наружу, а пробросил порт по SSH:</p>

<CodeBlock filename="Terminal" lang="bash">
	ssh -L 3000:localhost:3000 user@12.345.678.910
</CodeBlock>

<p>
	После этого интерфейс доступен локально на <code>localhost:3000</code>. Стандартный логин и пароль
	— admin, при первом входе Grafana попросит сменить пароль.
</p>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/001_grafana-login.avif"
	alt="Страница входа в Grafana"
	caption="Grafana после проброса порта по SSH"
/>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/002_grafana-welcome.avif"
	alt="Стартовый экран Grafana"
	caption="Стартовый экран после первого входа"
/>

<h3>Подключение источника данных</h3>

<p>
	Дальше подключаем InfluxDB как источник данных: <code
		>Connections → Data sources → Add data source</code
	>, выбираем InfluxDB и заполняем URL, базу <code>k6</code> и токен.
</p>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/003_grafana-influxdb-datasource.avif"
	alt="Выбор InfluxDB в списке источников данных Grafana"
	caption="Добавление источника данных InfluxDB"
/>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/004_grafana-influxdb-config.avif"
	alt="Настройка подключения InfluxDB в Grafana"
	caption="URL, база k6 и токен администратора"
	aspectRatio="599/941"
/>

<h2>K6 с поддержкой InfluxDB</h2>

<h3>Установка xk6</h3>

<p>
	Чтобы k6 умел писать метрики в InfluxDB, обычного бинарника недостаточно — нужен билд с
	расширением <code>xk6-output-influxdb-v3</code>. Сначала ставим <code>xk6</code> через Go:
</p>

<CodeBlock filename="Terminal" lang="bash">
	{`go install go.k6.io/xk6/cmd/xk6@latest

# добавить xk6 в PATH
export PATH=$(go env GOPATH)/bin:$PATH`}
</CodeBlock>

<h3>Сборка бинарника</h3>

<p>Затем собираем k6:</p>

<CodeBlock filename="Terminal" lang="bash">
	xk6 build --with github.com/li-zhixin/xk6-output-influxdb-v3@latest
</CodeBlock>

<p>
	В текущей директории появится бинарник <code>./k6</code>, который умеет отправлять результат в
	InfluxDB через output <code>xk6-influxdb</code>.
</p>

<h2>Тестовый запуск</h2>

<h3>Сценарий для проверки</h3>

<p>
	Для проверки достаточно небольшого сценария. Он просто ходит в каталог постов и проверяет, что API
	отвечает 200.
</p>

<CodeBlock filename="main.js" lang="js">
	{`import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = 'http://localhost:8080';

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
};

export default function () {
  const res = http.get(\`\${BASE_URL}/api/posts?page=0&size=50\`, {
    tags: { action: 'catalog' },
  });

  check(res, {
    'status is 200': (r) => r.status === 200,
  });

  sleep(1);
}`}
</CodeBlock>

<h3>Отправка метрик в InfluxDB</h3>

<p>Перед запуском передаём параметры подключения к InfluxDB через переменные окружения:</p>

<CodeBlock filename="Terminal" lang="bash">
	{`export K6_INFLUXDB_DATABASE=k6
export K6_INFLUXDB_TOKEN='<TOKEN>'
export K6_INFLUXDB_ADDR=http://localhost:8181

./k6 run -o xk6-influxdb main.js`}
</CodeBlock>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/005_k6-run-terminal.avif"
	alt="Вывод k6 в терминале при запуске с output в InfluxDB"
	caption="k6 выполняет тест и отправляет метрики в InfluxDB"
	aspectRatio="763/384"
/>

<h2>Первый дашборд</h2>

<h3>Запрос в Explore</h3>

<p>
	Когда данные появились в базе, можно собрать первую панель. В Grafana я открыл
	<code>Explore</code>, выбрал источник InfluxDB и написал SQL-запрос для метрики длительности
	HTTP-запросов. На этом этапе уже видно, как меняется время ответа по ходу теста.
</p>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/006_grafana-explore-query.avif"
	alt="Запрос метрики http_req_duration в Grafana Explore"
	caption="Проверка данных в Explore перед созданием дашборда"
/>

<h3>Настройка панели</h3>

<p>
	Из Explore панель добавляется кнопкой <code>Add → Add to dashboard</code>. Я назвал запрос
	<code>Catalog</code>, а дашборд — <code>HTTP Request Duration (ms)</code>. Для наглядности поменял
	несколько настроек визуализации:
</p>

<ul>
	<li>единица измерения — <code>milliseconds (ms)</code>;</li>
	<li>пороги — 500 ms (жёлтый) и 1000 ms (красный);</li>
	<li>интерполяция линии — <code>Step after</code>.</li>
</ul>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/007_grafana-panel-settings.avif"
	alt="Настройки панели Grafana с единицами измерения и порогами"
	caption="Настройка единиц измерения и порогов для панели"
/>

<h2>Итог: первый дашборд</h2>

<p>
	В итоге получился рабочий контур наблюдения за нагрузочными тестами: k6 гоняет сценарий, InfluxDB
	складывает метрики, а Grafana показывает, что происходило во время прогона. Уже на таком простом
	графике видно гораздо больше, чем в одном summary в конце теста.
</p>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/008_grafana-dashboard.avif"
	alt="Готовый дашборд Grafana с графиком длительности HTTP-запросов"
	caption="Первый самодельный дашборд HTTP Request Duration (ms)"
/>

<h2>Продолжение: подключаю готовый дашборд</h2>

<p>
	Собирать панели руками полезно хотя бы один раз — так лучше понимаешь, откуда берутся цифры и что
	именно рисует Grafana. Но когда хочется быстро посмотреть на тест под разными углами, собирать всё
	с нуля уже лениво. Поэтому следующим шагом я взял готовый дашборд и подогнал его под свою связку.
</p>

<h3>Скачал дашборд и поправил JSON</h3>

<p>
	За основу взял дашборд из <a
		href="https://habr.com/ru/articles/1027558/"
		target="_blank"
		rel="noopener noreferrer">статьи на Хабре</a
	>. Скачал его в формате JSON — дальше его можно импортировать в Grafana.
</p>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/009_Скачиваю дашборд в формате JSON.avif"
	alt="Скачивание готового дашборда k6 для Grafana в формате JSON"
	caption="Скачал готовый дашборд в формате JSON"
/>

<p>
	Сразу после импорта он у меня не завёлся. Пришлось немного пройтись по JSON напильником. Первое,
	что сломалось, — интервалы. В дашборде встречались значения вроде <code>&gt;1s</code>, и Grafana с
	ними не подружилась. Я просто заменил их на <code>1s</code>.
</p>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/010_Изменяю интервал.avif"
	alt="Замена интервала >1s на 1s в JSON дашборда"
	caption="Меняю проблемный интервал >1s на 1s"
/>

<p>
	Второй момент — источник данных. В готовом дашборде он был завязан на переменную
	<code>{"${DS_K6}"}</code>, а у меня источник уже настроен отдельно. Поэтому я подставил свой uid
	источника данных прямо в JSON.
</p>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/011_Проставляю источник данных.avif"
	alt="Замена переменной источника данных DS_K6 на uid своего источника в Grafana"
	caption="Подставляю uid своего источника данных вместо DS_K6"
/>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/012_Проставляю источник данных.avif"
	alt="Повторная замена идентификатора источника данных в JSON дашборда"
	caption="Прошёлся по всем местам, где использовался старый источник"
/>

<h3>Импорт и доводка запросов</h3>

<p>
	После этого дашборд наконец импортнулся нормально.
</p>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/013_импорт дашборда.avif"
	alt="Окно импорта дашборда в Grafana"
	caption="Импортирую исправленный JSON в Grafana"
/>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/014_импорт дашборда.avif"
	alt="Настройки импорта дашборда в Grafana перед подтверждением"
	caption="Проверяю настройки перед импортом"
/>

<p>
	Но и на этом сюрпризы не закончились. После импорта часть панелей была пустой, поэтому я прошёлся
	по запросам и поправил SQL вручную. Заодно удалил переменную <code>$Measurment</code> — она тут
	только мешалась.
</p>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/015_После импорта.avif"
	alt="Дашборд Grafana сразу после импорта с пустыми или некорректными панелями"
	caption="Сразу после импорта дашборд выглядел так — ещё нужно было допилить запросы"
/>

<p>
	Зато после небольшой ручной доводки всё ожило. Вместо одной панели у меня появился нормальный
	дашборд с несколькими графиками: видно и нагрузку, и ответы, и как API ведёт себя по ходу теста.
</p>

<h2>Результат</h2>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/016_результат.avif"
	alt="Готовый импортированный дашборд Grafana с несколькими панелями по метрикам k6"
	caption="Результат после правок SQL и чистки переменных"
/>

<p>
	Вывод простой: готовые дашборды экономят время, но редко встают идеально с первого раза. Иногда
	быстрее пару минут поправить JSON и запросы, чем собирать десять панелей руками. А дальше уже можно
	спокойно разбираться с метриками и настраивать дашборд под свои сценарии.
</p>

<h2>Источники и документация</h2>

<ul>
	<li>
		<a href="https://habr.com/ru/articles/1027558/" target="_blank" rel="noopener noreferrer"
			>Нагрузочное тестирование «на минималках»: визуализируем k6 через встроенные дашборды, ИИ и
			Grafana</a
		> — статья на Хабре, из которой взят готовый дашборд.
	</li>
	<li>
		<a href="https://grafana.com/docs/k6/latest/" target="_blank" rel="noopener noreferrer"
			>Официальная документация k6</a
		>:
		<a
			href="https://grafana.com/docs/k6/latest/results-output/real-time/influxdb/"
			target="_blank"
			rel="noopener noreferrer">вывод метрик в InfluxDB</a
		>,
		<a
			href="https://grafana.com/docs/k6/latest/extensions/"
			target="_blank"
			rel="noopener noreferrer">расширения и сборка через xk6</a
		>.
	</li>
</ul>

<h2>Быстрый запуск за 3 минуты</h2>

<ul>
	<li>
		Клонируем готовый шаблон:
		<a
			href="https://github.com/surofu/k6-load-testing-starter"
			target="_blank"
			rel="noopener noreferrer">https://github.com/surofu/k6-load-testing-starter</a
		>
	</li>
	<li>Поднимаем стенд одной командой: <code>docker compose up -d</code></li>
	<li>Открываем <code>http://localhost:3000</code> (логин и пароль <code>admin</code>)</li>
</ul>

<p>
	Чтобы запустить тест, подставьте свой сайт вместо <code>example.com</code>:
</p>

<CodeBlock filename="Terminal" lang="bash">
	{`k6 run -e SITE=https://example.com \\
	-e MODE=load \\
	-o influxdb=http://localhost:8181/k6 \\
	k6/script.js`}
</CodeBlock>
