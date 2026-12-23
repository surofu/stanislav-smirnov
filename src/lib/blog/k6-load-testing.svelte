<script lang="ts" module>
	import { CodeBlock } from '$lib';
	import type { PostMeta } from '$lib/types';

	export const metadata: PostMeta = {
		title: 'K6: нагрузочный тест, похожий на реальных пользователей',
		description:
			'Как я тестирую OpenStory через k6: взвешенные сценарии вместо одиночных запросов, отдельный auth-поток, нюансы rate limiting и результаты трёх прогонов.',
		image: 'k6-load-testing/process.avif',
		tags: ['K6', 'Нагрузочное тестирование', 'Backend'],
		keywords: [
			'k6 нагрузочное тестирование',
			'load testing api',
			'k6 сценарии',
			'ramping vus',
			'тестирование spring boot api'
		],
		date: '2026-12-08',
		published: true
	};
</script>

<p>
	Обычно я проверял API по-самому простому: отдельно дергал каталог, отдельно логин, отдельно
	создание поста. Это помогает найти грубые ошибки, но плохо показывает реальную картину.
	В живом приложении поведение не линейное: ленту читают гораздо чаще, чем ставят лайки, а
	комментарии и новые посты появляются совсем редко.
</p>

<p>
	Для этого я сделал тестовый проект <strong>OpenStory</strong> — небольшой бэкенд социальной сети,
	который собрал специально как полигон для изучения k6. Мне нужен был инструмент, который умеет
	имитировать реальное поведение пользователей. Остановился на
	<a href="https://k6.io/" target="_blank" rel="noopener">k6</a>: сценарии пишутся на JavaScript,
	можно поднимать виртуальных пользователей по этапам и параллельно гонять несколько потоков с
	разной нагрузкой.
</p>

<h2>Что тестируем</h2>

<p>
	Основной сценарий — обычное поведение пользователя: открыть каталог, зайти в пост, почитать
	комментарии, иногда открыть профиль, изредка лайкнуть или написать что-то своё. Отдельно вынесен
	лёгкий auth-сценарий: логин, <code>/users/me</code>, refresh токена, logout. Его нельзя мешать с
	основным потоком, потому что logout инвалидирует токены.
</p>

<h3>Веса действий</h3>

<p>
	Распределение действий задаётся весами. В моём случае чтение каталога встречается в 110 раз чаще,
	чем создание поста:
</p>

<CodeBlock filename="k6/main.js" lang="js">
	{`const ACTIONS = [
  { name: 'catalog',        weight: 44 },   // GET /api/posts
  { name: 'post_details',   weight: 24 },   // GET /api/posts/{id}
  { name: 'comments',       weight: 12 },   // GET /api/posts/{id}/comments
  { name: 'user_profile',   weight: 7 },    // GET /api/users/{id}
  { name: 'user_posts',     weight: 4 },    // GET /api/users/{id}/posts
  { name: 'me',             weight: 2.5 },  // GET /api/users/me
  { name: 'like',           weight: 2.5 },  // POST /api/posts/{id}/likes
  { name: 'unlike',         weight: 1.5 },  // DELETE /api/posts/{id}/likes
  { name: 'add_comment',    weight: 1 },    // POST /api/posts/{id}/comments
  { name: 'delete_comment', weight: 0.25 },  // DELETE /api/posts/{postId}/comments/{commentId}
  { name: 'create_post',    weight: 0.2 },   // POST /api/posts
  { name: 'delete_post',    weight: 0.05 },  // DELETE /api/posts/{id}
];`}
</CodeBlock>

<CodeBlock filename="k6/main.js" lang="js">
{`import http from 'k6/http';
import { sleep } from 'k6';

export const options = {
  iterations: 10,
};

export default function () {
  http.get('https://quickpizza.grafana.com');

  sleep(1);
}`}
</CodeBlock>

<h3>Паузы между запросами</h3>

<p>
	На каждом шаге виртуальный пользователь выбирает действие по весу, делает запрос и ждёт небольшую
	паузу (<code>0.5–2</code> секунды). Так нагрузка получается ближе к поведению людей, а не к
	бесконечному циклу без задержек.
</p>

<h2>Сценарии и пороги</h2>

<h3>Профиль нагрузки</h3>

<p>
	В k6 удобно описывать не только «сколько запросов слать», но и профиль нагрузки во времени. Для
	основного потока я использую <code>ramping-vus</code> — плавный разгон, полка и спад. Auth-поток
	идёт отдельно с фиксированной частотой.
</p>

<CodeBlock filename="k6/main.js" lang="js">
	{`export const options = {
  scenarios: {
    browse: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 100 },
        { duration: '2m',  target: 100 },
        { duration: '30s', target: 0 }
      ]
    },
    auth: {
      executor: 'constant-arrival-rate',
      rate: 2,
      timeUnit: '1m',
      duration: '3m',
      preAllocatedVUs: 1,
      maxVUs: 1
    }
  },
  thresholds: {
    checks: ['rate>0.99'],
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500', 'p(99)<1000']
  }
};`}
</CodeBlock>

<h3>Пороги</h3>

<p>
	Пороги здесь важнее красивого среднего значения. Среднее может выглядеть нормально, даже когда
	часть запросов уже тормозит. Поэтому я смотрю на <code>p(95)</code>/<code>p(99)</code>, процент
	ошибок и проверки статусов.
</p>

<h2>Нюансы перед запуском</h2>

<h3>Демо-данные и rate limiting</h3>

<p>
	Перед тестом в приложение нужно загрузить демо-данные: без пользователей и постов сценарию
	просто не на чем работать. Ещё один момент — rate limiting. В OpenStory лимиты считаются по IP,
	поэтому локальный прогон с одной машины быстро упрётся в потолок не из-за производительности API,
	а из-за защиты от спама.
</p>

<h3>Запуск прогона</h3>

<CodeBlock filename="Terminal" lang="bash">
	{`SQL_INIT_MODE=always \\
APP_RATE_LIMIT_ENABLED=false \\
APP_BCRYPT_STRENGTH=4 \\
APP_ACCESS_TOKEN_TTL=60m \\
./gradlew bootRun

STAGES=30s:20,2m:100,30s:0 k6 run k6/main.js`}
</CodeBlock>

<p>
	Для замера throughput на тестовом стенде я отключаю IP rate limiting. При этом персональные лимиты
	на действия пользователя всё равно остаются: например, на создание постов и комментариев. Это
	полезно помнить при чтении результатов — ошибки на write-операциях могут быть не падением сервиса,
	а срабатыванием бизнес-ограничений.
</p>

<h2>Результаты</h2>

<h3>Три прогона в цифрах</h3>

<p>
	Я прогнал три сценария с разным количеством виртуальных пользователей. Тесты шли 3 минуты: разгон,
	полка нагрузки и спад.
</p>

<div class="not-prose my-6 overflow-x-auto">
	<table class="w-full min-w-[560px] text-left text-sm">
		<thead>
			<tr class="border-b border-slate-200 text-secondary dark:border-slate-700">
				<th class="py-2 pr-4 font-medium">VU (разгон/полка)</th>
				<th class="py-2 pr-4 font-medium">Запросы</th>
				<th class="py-2 pr-4 font-medium">RPS</th>
				<th class="py-2 pr-4 font-medium">p(95)</th>
				<th class="py-2 pr-4 font-medium">p(99)</th>
				<th class="py-2 font-medium">Ошибки</th>
			</tr>
		</thead>
		<tbody class="text-secondary">
			<tr class="border-b border-slate-100 dark:border-slate-800">
				<td class="py-2 pr-4 text-primary">20 / 100</td>
				<td class="py-2 pr-4">7201</td>
				<td class="py-2 pr-4">38.42/s</td>
				<td class="py-2 pr-4">5.33 ms</td>
				<td class="py-2 pr-4">8.40 ms</td>
				<td class="py-2">0%</td>
			</tr>
			<tr class="border-b border-slate-100 dark:border-slate-800">
				<td class="py-2 pr-4 text-primary">60 / 300</td>
				<td class="py-2 pr-4">21607</td>
				<td class="py-2 pr-4">115.29/s</td>
				<td class="py-2 pr-4">5.78 ms</td>
				<td class="py-2 pr-4">9.66 ms</td>
				<td class="py-2">0%</td>
			</tr>
			<tr>
				<td class="py-2 pr-4 text-primary">100 / 500</td>
				<td class="py-2 pr-4">36172</td>
				<td class="py-2 pr-4">193.12/s</td>
				<td class="py-2 pr-4">6.14 ms</td>
				<td class="py-2 pr-4">10.21 ms</td>
				<td class="py-2">0.08%</td>
			</tr>
		</tbody>
	</table>
</div>

<h3>Что показал смешанный сценарий</h3>

<p>
	На первых двух прогонах ошибок не было вообще. На третьем появилась небольшая доля отказов
	(30 запросов из 36172), причём только на <code>POST /api/posts</code> и
	<code>POST /api/posts/{'{id}'}/comments</code>. Чтение, лайки, профили и каталог при этом
	продолжали проходить нормально, а задержки почти не выросли: p(95) остался в районе 6 мс.
</p>

<p>
	Для меня это хороший пример, почему важен реалистичный сценарий. Если бы я тестировал только
	создание постов, увидел бы одну картину. Если бы только чтение ленты — совсем другую. А смешанный
	прогон показал и запас по чтению, и место, где упираются write-операции под ограничениями.
</p>

<h2>Итого</h2>

<p>
	k6 удобен тем, что в нём можно описывать не абстрактный RPS, а поведение пользователей: что они
	делают чаще, что реже, как растёт нагрузка и какие проверки считаются успешными. Для API это даёт
	гораздо более честный тест, чем последовательный обстрел одного эндпоинта.
</p>
