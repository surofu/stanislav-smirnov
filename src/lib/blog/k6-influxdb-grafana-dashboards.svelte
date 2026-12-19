<script lang="ts" module>
	import { resolve } from '$app/paths';
	import { CodeBlock, PostImage } from '$lib';
	import type { PostMeta } from '$lib/types';

	export const metadata: PostMeta = {
		title: 'Строю дашборды результатов нагрузочного тестирования',
		description: 'Сделал первый дашборд Grafana + InfluxDB + K6, вот что получилось',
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

<h2>Docker Compose</h2>

<p>
	Начну с добавления сервисов. Оба сервиса поднимаются рядом с приложением в одном <code>docker-compose.yaml</code>. InfluxDB 3
	запускается в режиме <code>serve</code> с локальным файловым хранилищем, Grafana — с отдельным volume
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

<p>Панель Grafana я не открывал наружу, а пробросил порт по SSH:</p>

<CodeBlock filename="Terminal" lang="bash">
	ssh -L 3000:localhost:3000 user@12.345.678.910
</CodeBlock>

<p>
	После этого интерфейс доступен локально на <code>localhost:3000</code>. Стандартный логин и пароль
	— <code>admin</code> / <code>admin</code>, при первом входе Grafana попросит сменить пароль.
</p>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/grafana-login.avif"
	alt="Страница входа в Grafana"
	caption="Grafana после проброса порта по SSH"
/>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/grafana-welcome.avif"
	alt="Стартовый экран Grafana"
	caption="Стартовый экран после первого входа"
/>

<p>
	Дальше подключаем InfluxDB как источник данных: <code
		>Connections → Data sources → Add data source</code
	>, выбираем InfluxDB и заполняем URL, базу <code>k6</code> и токен.
</p>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/grafana-influxdb-datasource.avif"
	alt="Выбор InfluxDB в списке источников данных Grafana"
	caption="Добавление источника данных InfluxDB"
/>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/grafana-influxdb-config.avif"
	alt="Настройка подключения InfluxDB в Grafana"
	caption="URL, база k6 и токен администратора"
	aspectRatio="599/941"
/>

<h2>Сборка k6 с поддержкой InfluxDB v3</h2>

<p>
	Чтобы k6 умел писать метрики в InfluxDB, обычного бинарника недостаточно — нужен билд с
	расширением <code>xk6-output-influxdb-v3</code>. Сначала ставим <code>xk6</code> через Go:
</p>

<CodeBlock filename="Terminal" lang="bash">
	{`go install go.k6.io/xk6/cmd/xk6@latest

# добавить xk6 в PATH
export PATH=$(go env GOPATH)/bin:$PATH`}
</CodeBlock>

<p>Затем собираем k6:</p>

<CodeBlock filename="Terminal" lang="bash">
	xk6 build --with github.com/li-zhixin/xk6-output-influxdb-v3@latest
</CodeBlock>

<p>
	В текущей директории появится бинарник <code>./k6</code>, который умеет отправлять результат в
	InfluxDB через output <code>xk6-influxdb</code>.
</p>

<h2>Тестовый запуск</h2>

<p>
	Для проверки достаточно небольшого сценария. Он просто ходит в каталог постов и проверяет, что API
	отвечает <code>200</code>.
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

<p>Перед запуском передаём параметры подключения к InfluxDB через переменные окружения:</p>

<CodeBlock filename="Terminal" lang="bash">
	{`export K6_INFLUXDB_DATABASE=k6
export K6_INFLUXDB_TOKEN='<TOKEN>'
export K6_INFLUXDB_ADDR=http://localhost:8181

./k6 run -o xk6-influxdb main.js`}
</CodeBlock>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/k6-run-terminal.avif"
	alt="Вывод k6 в терминале при запуске с output в InfluxDB"
	caption="k6 выполняет тест и отправляет метрики в InfluxDB"
	aspectRatio="763/384"
/>

<h2>Первый дашборд</h2>

<p>
	Когда данные появились в базе, можно собрать первую панель. В Grafana я открыл
	<code>Explore</code>, выбрал источник InfluxDB и написал SQL-запрос для метрики длительности
	HTTP-запросов. На этом этапе уже видно, как меняется время ответа по ходу теста.
</p>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/grafana-explore-query.avif"
	alt="Запрос метрики http_req_duration в Grafana Explore"
	caption="Проверка данных в Explore перед созданием дашборда"
/>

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
	src="/images/blog/k6-influxdb-grafana-dashboards/grafana-panel-settings.avif"
	alt="Настройки панели Grafana с единицами измерения и порогами"
	caption="Настройка единиц измерения и порогов для панели"
/>

<h2>Итого</h2>

<p>
	В итоге получился рабочий контур наблюдения за нагрузочными тестами:
</p>

<PostImage
	src="/images/blog/k6-influxdb-grafana-dashboards/grafana-dashboard.avif"
	alt="Готовый дашборд Grafana с графиком длительности HTTP-запросов"
	caption="Готовый дашборд HTTP Request Duration (ms)"
/>

<p>
	Дальше буду разбирать больше метрик, собирать в дашборды под разные метрики.
	Также разберу как еще можно строить графики без запуска единого контейнера и html отчеты.
</p>
