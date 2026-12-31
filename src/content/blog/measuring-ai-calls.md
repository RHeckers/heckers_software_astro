---
title: "Measuring AI Calls: Tokens, Cost and Traces with OpenTelemetry and LiteLLM"
description: "What does each AI feature in your app cost, per call, per model and per user? How to measure tokens in and out, cached and reasoning tokens, cost and latency with OpenTelemetry and a LiteLLM proxy, with every step tested."
pubDate: "2026-12-31"
heroImage: "../../assets/blog-images/measuring-ai-calls.png"
categories: ["AI"]
---

The bill from a model provider tells you what you spent per month, per API key. It doesn't tell you which feature spent it, which user, or whether last week's prompt change doubled the cost of every call. To answer those questions you have to measure each call yourself: how many tokens went in, how many came out, what that cost, how long it took, and who it was for.

This is the first part of a short series on measuring AI in your applications. This part is about measuring the calls you already make: tokens, cost, latency, traces and logs. The second part uses that setup to benchmark models and tools against each other. The third looks at decision models, a newer kind of model that returns scores for fixed questions instead of text, and how to measure those against an LLM.

Everything below runs on a laptop without an API key, and every claim comes with the test that checks it. How that works without real model calls is explained further down. The project is linked at the end.

## What there is to measure

A model reads and writes tokens: pieces of text of a few characters each. "Charged twice" is three tokens for OpenAI's cl100k tokenizer; every model family splits text a little differently. Providers bill per token, at different prices for different kinds:

| Kind | What it is | How it's billed |
|---|---|---|
| Input tokens | Everything you send: system prompt, conversation, the question | Input price |
| Cached input tokens | The part of the input the provider has seen recently and kept, usually a long fixed prefix like a system prompt | A fraction of the input price, often 10% |
| Output tokens | Everything the model writes | Output price, often 4 to 5 times the input price |
| Reasoning tokens | What a reasoning model "thinks" before it answers. You don't see this text, but it is part of the output | Output price |

The cost of one call is each count times its price, added up. On top of cost, you want latency: how long a call takes, and for streamed answers, how long until the first words appear.

Then there is the question of *who* and *what*. A token count is only useful when you know which feature made the call and for which user. That knowledge lives in your app. The provider never sees it.

## The setup

![The app sends calls through the LiteLLM proxy to the model providers; metrics go to Prometheus, spans from both to a trace backend, and the proxy writes a cost log](../../assets/blog-images/measuring-setup.png)

Four pieces, each explained in the sections below:

- **The app** uses the OpenAI SDK for every model and OpenTelemetry to record what it does.
- **The LiteLLM proxy** sits between the app and the providers. It knows every model's price, calculates the cost of each call and logs it.
- **The model providers** do the actual work. They report the token counts.
- **The backends** store what was measured: Prometheus for metrics, a trace backend for traces, and a plain log file for the cost per call.

OpenTelemetry (OTel) is the open standard for this kind of measurement. It defines three things your code can emit: traces, metrics and logs. A trace is the story of one request through your system, made up of spans. A span is one step in that story, with a start, an end and a set of attributes: key-value pairs such as `gen_ai.usage.input_tokens = 2221`. A metric is a number aggregated over many requests, such as "total input tokens for the model smart". OpenTelemetry also defines the wire format, OTLP, so any backend that speaks it can receive the data: Jaeger, Grafana Tempo, Honeycomb, Datadog and many more.

For AI calls, OpenTelemetry has <a href="https://opentelemetry.io/docs/specs/semconv/gen-ai/" target="_blank">GenAI semantic conventions</a>: agreed names for the attributes and metrics, so `gen_ai.usage.input_tokens` means the same thing in every tool. They are still marked as in development, so names can change.

### Running it without spending money

The demo doesn't call a real provider. It calls a small fake provider that speaks the OpenAI API format and answers with canned text, but reports usage the way OpenAI does: real token counts of the text, cached tokens for a repeated long system prompt, and hidden reasoning tokens for the "reasoning" model. Everything between your code and the provider is real: the OpenAI SDK, the instrumentation, the proxy, its cost calculation, the traces, the metrics and the logs. The numbers in this article come from that setup. They show how the measuring works, not what a particular model costs.

The prices are example prices too, set in the proxy configuration. For real prices, LiteLLM keeps a price list for the major providers' models, and you can override it.

The trace backend in the demo is a small OTLP receiver written for the tests, which keeps spans in memory so tests can check what arrived. In a real setup, you point the same configuration at Jaeger or another backend.

## The proxy: one endpoint for every model

LiteLLM is an open-source gateway for language models. You run its proxy as a small server, list your models in a config file, and your app talks to the proxy with the OpenAI API format, whichever provider is behind it. That alone makes switching models a config change. For measuring, it matters for another reason: the proxy sees every call, from every app and script, and knows what each one costs.

This is the model list, with the example prices:

```yaml
model_list:
  - model_name: fast
    litellm_params:
      model: openai/fast-1
      api_base: http://127.0.0.1:9100/v1
      api_key: fake-key
      input_cost_per_token: 0.0000002 # $0.20 per 1M
      output_cost_per_token: 0.0000008 # $0.80 per 1M
  - model_name: smart
    litellm_params:
      model: openai/smart-1
      api_base: http://127.0.0.1:9100/v1
      api_key: fake-key
      input_cost_per_token: 0.000003 # $3 per 1M
      cache_read_input_token_cost: 0.0000003 # $0.30 per 1M, a 90% discount on cached input
      output_cost_per_token: 0.000015 # $15 per 1M
  - model_name: reasoning
    litellm_params:
      model: openai/reasoning-1
      api_base: http://127.0.0.1:9100/v1
      api_key: fake-key
      input_cost_per_token: 0.000002 # $2 per 1M
      output_cost_per_token: 0.000008 # $8 per 1M, reasoning tokens included
```

`model_name` is what the app asks for. `litellm_params.model` is the real model behind it, with the provider in front (`openai/` here, because the fake provider speaks the OpenAI format). With a real provider, you'd put the real model name there and an API key, and leave the prices out to use LiteLLM's price list.

The rest of the config switches on what this article is about:

```yaml
litellm_settings:
  # otel: spans for every call, to the OTLP endpoint in OTEL_ENDPOINT. cost_log: one JSON line per call (cost_log.py).
  callbacks: ["otel", "cost_log.cost_log"]
  # Without this, LiteLLM puts prompts and answers on its spans.
  turn_off_message_logging: true
```

`otel` makes the proxy send its own spans to an OTLP endpoint, which the environment variables `OTEL_EXPORTER=otlp_http` and `OTEL_ENDPOINT` point at. `cost_log.cost_log` is a small logging callback, shown later. And the last line matters more than it looks, as the privacy section shows.

## The cost of every call

The proxy calculates the cost of each call and returns it in a response header, `x-litellm-response-cost`. The app reads it with the OpenAI SDK's `.withResponse()`, which gives you the HTTP response next to the parsed data. This wrapper is how every feature in the demo calls a model:

```js
export function chat(feature, userId, request) {
  return tracer.startActiveSpan(`feature ${feature}`, async (span) => {
    span.setAttributes({ 'app.feature': feature, 'user.id': userId });
    try {
      const { data, response } = await client.chat.completions
        .create({ ...request, user: userId, metadata: { feature } })
        .withResponse();
      const usd = Number(response.headers.get('x-litellm-response-cost') ?? 0);
      const labels = { 'app.feature': feature, 'gen_ai.request.model': request.model };
      cost.add(usd, labels);
      calls.add(1, labels);
      span.setAttribute('app.cost.usd', usd);
      return { text: data.choices[0].message.content, usage: data.usage, usd };
    } catch (error) {
      span.recordException(error);
      span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
      throw error;
    } finally {
      span.end();
    }
  });
}
```

Three things happen around the call. A span named after the feature records which feature and which user it was for. The cost goes onto that span and into two counters, `app.ai.cost` and `app.ai.calls`, labelled with the feature and the model. And the request itself carries the user (`user`, a standard OpenAI field) and the feature (`metadata`), so the proxy knows them too.

The features are small functions on top of that wrapper. A ticket label goes to the cheap model; a summary goes to the strong model, with a long support policy as system prompt every time:

```js
export const summarizeTicket = (ticket, userId) =>
  chat('summarize-ticket', userId, {
    model: 'smart',
    messages: [
      { role: 'system', content: POLICY },
      { role: 'user', content: `Summarise this ticket for the support agent.\n\n${ticket}` },
    ],
  });
```

The tests check the cost against the prices by hand. For a plain call, it is input tokens times the input price plus output tokens times the output price:

```js
test('cost is input tokens times the input price plus output tokens times the output price', async () => {
  const { usage, usd } = await classifyTicket(TICKET, 'sara');
  close(usd, usage.prompt_tokens * PRICE.fast.input + usage.completion_tokens * PRICE.fast.output);
});
```

Reasoning tokens are part of the output, and billed as output. The reply plan is one sentence of 19 tokens, but the call costs 95 output tokens:

```js
test('reasoning tokens are part of the output tokens, and billed as output', async () => {
  const { text, usage, usd } = await planReply(TICKET, 'sara');
  assert.equal(usage.completion_tokens_details.reasoning_tokens, 76);
  assert.equal(usage.completion_tokens, 95); // 19 tokens of answer + 76 of reasoning nobody sees
  assert.equal(text.length < 100, true);
  close(usd, usage.prompt_tokens * PRICE.reasoning.input + usage.completion_tokens * PRICE.reasoning.output);
});
```

So the answer you see is 19 tokens, but you pay for 95. If you estimated this call's cost by counting the tokens in the answer, you'd come out at a fifth of the real cost. The exact ratio here comes from the fake provider, which reasons four tokens for every token of answer. With real reasoning models it varies per model, per setting and per question, from a little to many times the answer. That's why the token counts the provider reports are the only reliable source, and why reasoning tokens deserve a metric of their own.

Prompt caching works the other way. The policy prompt is over 2,000 tokens, the same on every summary. The second time, the provider serves most of it from its cache, and the proxy bills those tokens at the cache price:

```js
test('cached input tokens are billed at the cache price, and the second call is much cheaper', async () => {
  const first = await summarizeTicket(TICKET, 'sara');
  const second = await summarizeTicket(TICKET, 'mark');
  assert.equal(first.usage.prompt_tokens_details.cached_tokens, 0);
  const cached = second.usage.prompt_tokens_details.cached_tokens;
  assert.equal(cached, 2176);
  close(first.usd, first.usage.prompt_tokens * PRICE.smart.input + first.usage.completion_tokens * PRICE.smart.output);
  close(
    second.usd,
    (second.usage.prompt_tokens - cached) * PRICE.smart.input + cached * PRICE.smart.cachedInput + second.usage.completion_tokens * PRICE.smart.output,
  );
  assert.equal(Math.round((1 - second.usd / first.usd) * 100), 81);
});
```

The same summary is 81% cheaper the second time. That number follows from the example prices and the fake provider's cache, which copies OpenAI's documented behaviour; it shows how to measure the saving, not what a particular model will save you. Real caches have their own minimum lengths, prices and lifetimes. Caching rewards keeping the fixed part of a prompt at the start and the same on every call: put the ticket after the policy, not inside it.

## Tracing the app

The tracing setup is one file, loaded before the app starts with `node --import ./src/telemetry.mjs`:

```js
// The app is an ES module, so instrumentations need Node's loader hook to patch `openai` when it is imported.
register('@opentelemetry/instrumentation/hook.mjs', import.meta.url);

export const sdk = new NodeSDK({
  serviceName: 'support-app',
  spanProcessors: [
    new BatchSpanProcessor({ exporter: new OTLPTraceExporter({ url: `${process.env.OTLP_ENDPOINT ?? 'http://127.0.0.1:4318'}/v1/traces` }) }),
  ],
  metricReaders: [new PrometheusExporter({ port: Number(process.env.METRICS_PORT ?? 9464) })],
  logRecordProcessors: [],
  instrumentations: [new OpenAIInstrumentation(), new UndiciInstrumentation()],
});
sdk.start();
```

The two instrumentations do the work. An instrumentation is a package that hooks into a library and records spans and metrics for it, without changes to your code. `OpenAIInstrumentation` wraps the OpenAI SDK: every call becomes a span with the GenAI attributes, and the token counts go into GenAI metrics. `UndiciInstrumentation` wraps Node's HTTP client and adds a `traceparent` header to outgoing requests. That header is the W3C standard way to pass a trace on to another service, and LiteLLM picks it up.

The spans go out in batches over OTLP. The metrics are served on port 9464 for Prometheus, the most common open-source metrics database, which collects metrics by fetching (scraping) such an endpoint every few seconds.

Three details are easy to get wrong here. The first two have a test in the project; the third comes from the instrumentation's documentation:

- The app is an ES module (`import` instead of `require`). Instrumentations patch libraries as they load, and for ES modules that needs Node's loader hook, the `register(...)` line. Without it, you get no OpenAI spans and no error.
- In this version of the OpenTelemetry Node SDK (0.303), metric readers go in `metricReaders`, a list. Older examples use `metricReader`, singular. That option is ignored: the Prometheus endpoint comes up, but it never gets your metrics and only answers that it failed to export them. Nothing else tells you.
- `@opentelemetry/instrumentation-openai` 0.25 <a href="https://www.npmjs.com/package/@opentelemetry/instrumentation-openai" target="_blank">supports the `openai` package from 4.19 up to, not including, 7</a>. The demo uses `openai` 6.49. If you're on version 7, check the instrumentation's supported range before you rely on it.

## One trace from the app into the proxy

With both sides sending spans, one call is one trace, from the feature in the app to the call the proxy makes to the provider:

![A trace of a reply plan: the feature span, the GenAI span and the HTTP request in the app, and the proxy's request and model call spans below them](../../assets/blog-images/trace-app-to-proxy.png)

The test walks that trace from the proxy's model call back up to the root:

```js
test('one trace runs from the feature, through the OpenAI SDK and HTTP, into the proxy and its upstream call', async () => {
  const [feature] = await waitForSpans((s) => s.name === 'feature plan-reply', 1);
  const trace = await waitForSpans((s) => s.traceId === feature.traceId, 5);
  const parentOf = (span) => trace.find((s) => s.spanId === span.parentId);
  const proxyCall = trace.find((s) => s.service === 'litellm-proxy' && s.name === 'chat reasoning-1');
  const chain = [];
  for (let s = proxyCall; s; s = parentOf(s)) chain.unshift(`${s.service}: ${s.name}`);
  assert.deepEqual(chain, [
    'support-app: feature plan-reply',
    'support-app: chat reasoning',
    'support-app: POST',
    'litellm-proxy: Received Proxy Server Request',
    'litellm-proxy: chat reasoning-1',
  ]);
});
```

A trace like this answers questions that numbers alone can't. A slow reply plan: is it the model, the proxy, or your own code before the call? A cost spike: which feature, which user, which request? You click from the feature span down to the model call and see.

The GenAI span in the app carries the token counts, with the cached and reasoning tokens as their own attributes:

```js
test('the GenAI span in the app has the token counts, including cached and reasoning tokens', async () => {
  const chats = await waitForSpans((s) => s.service === 'support-app' && s.name.startsWith('chat '), 4);
  const usage = chats.map((s) => [s.name, attrs(s, 'gen_ai.usage.')]);
  assert.deepEqual(usage, [
    ['chat fast', { 'gen_ai.usage.input_tokens': 34, 'gen_ai.usage.output_tokens': 1 }],
    ['chat smart', { 'gen_ai.usage.input_tokens': 2221, 'gen_ai.usage.output_tokens': 40 }],
    ['chat smart', { 'gen_ai.usage.input_tokens': 2221, 'gen_ai.usage.output_tokens': 40, 'gen_ai.usage.cache_read.input_tokens': 2176 }],
    ['chat reasoning', { 'gen_ai.usage.input_tokens': 28, 'gen_ai.usage.output_tokens': 95, 'gen_ai.usage.reasoning.output_tokens': 76 }],
  ]);
});
```

Cost isn't part of the GenAI conventions; it depends on your prices, not on the call. That's why the feature span carries it as `app.cost.usd`, and the test checks it matches what the proxy put on its own span (`gen_ai.cost.total_cost`, a LiteLLM attribute).

## Metrics: per model from the conventions, per feature from you

Traces show single requests. For totals and trends, such as tokens per hour or cost per feature this week, you want metrics. The OpenAI instrumentation records the GenAI metrics: counters for input, output, cached and reasoning tokens, and histograms for the duration of a call. A counter only goes up; a histogram records how values are spread, so you can ask for the median or the slowest 5%.

```js
test('the GenAI token counters add up tokens per model, with cached and reasoning tokens as separate counters', () => {
  assert.equal(value('gen_ai_client_inference_usage_input_tokens_total', { gen_ai_request_model: 'smart' }), 2 * 2221);
  assert.equal(value('gen_ai_client_inference_usage_cache_read_input_tokens_total', { gen_ai_request_model: 'smart' }), 2176);
  assert.equal(value('gen_ai_client_inference_usage_output_tokens_total', { gen_ai_request_model: 'reasoning' }), 95);
  assert.equal(value('gen_ai_client_inference_usage_reasoning_output_tokens_total', { gen_ai_request_model: 'reasoning' }), 76);
});
```

These metrics know the model, but not your feature or your user:

```js
test('the GenAI metrics know the model, not the feature or the user', () => {
  const genAi = metrics.split('\n').filter((l) => l.startsWith('gen_ai_'));
  assert.ok(genAi.length > 0);
  assert.equal(genAi.some((l) => l.includes('feature') || l.includes('sara')), false);
});
```

That's why the wrapper adds its own counter with the feature as a label. "Which feature costs the most" is then a query on `app_ai_cost_total`, grouped by `app_feature`.

The user is deliberately not a label on any metric. Every distinct label value creates a separate series in the metrics database, and a label with thousands of user ids makes it slow and expensive. Per-user numbers belong in traces and logs, where each request is a record anyway.

## Streaming changes where the numbers are

When an answer is streamed word by word, two things change, and both are easy to miss.

First, the OpenAI API only sends token usage in a stream when you ask for it, with `stream_options: { include_usage: true }`. Without that, the app never sees the tokens, and the GenAI span has no token counts at all. Second, the cost header can't hold the cost, because the headers go out before the answer is written:

```js
test('a stream without include_usage: no usage, no cost header, and no tokens on the app span', async () => {
  const { data: stream, response } = await client.chat.completions
    .create({ model: 'fast', stream: true, messages: [{ role: 'user', content: 'Label: charged twice' }] })
    .withResponse();
  let usage;
  for await (const chunk of stream) usage = chunk.usage ?? usage;
  assert.equal(usage, undefined);
  assert.equal(response.headers.get('x-litellm-response-cost'), null);
  const [span] = await waitForSpans((s) => s.service === 'support-app' && s.name === 'chat fast', 1);
  assert.equal('gen_ai.usage.input_tokens' in span.attributes, false);
});
```

The proxy still counted that call, tokens and cost, in its log. That's a good argument for measuring at the proxy and not only in the app. With `include_usage`, the last chunk carries the usage, and LiteLLM adds the cost to it as `usage.cost`. The streaming wrapper in the project reads it from there:

```js
test('with include_usage, the last chunk has the usage, and LiteLLM adds the cost to it', async () => {
  const chunks = [];
  const { text, usage, usd } = await streamSummary('I was charged twice for March.', 'sara', (t) => chunks.push(t));
  assert.ok(chunks.length > 10);
  assert.equal(chunks.join(''), text);
  assert.equal(usage.completion_tokens, 40);
  assert.equal(usd, usage.cost);
  assert.ok(usd > 0);
});
```

Streaming also adds a metric that matters for how fast your app feels: `gen_ai.client.inference.time_to_first_chunk`, the time until the first words arrive.

## Logging: one line per call

Traces are often sampled and kept for days; metrics lose the detail of each request. For cost, you often want both detail and history: every call, with who and what, kept as long as your invoices. A log line per call does that.

LiteLLM lets you add a callback: a Python class it calls after every request. This one writes a JSON line with what matters for cost:

```python
class CostLog(CustomLogger):
    def write(self, kwargs, status):
        payload = kwargs.get("standard_logging_object")
        if not payload:
            return
        os.makedirs(os.path.dirname(LOG_PATH) or ".", exist_ok=True)
        with open(LOG_PATH, "a") as f:
            f.write(json.dumps(line(payload, status)) + "\n")

    async def async_log_success_event(self, kwargs, response_obj, start_time, end_time):
        self.write(kwargs, "ok")

    async def async_log_failure_event(self, kwargs, response_obj, start_time, end_time):
        self.write(kwargs, "error")
```

`standard_logging_object` is LiteLLM's summary of a call, with the tokens, the cost, the user and the metadata the app sent. One line from the demo:

```json
{"time": "2026-12-31T12:44:37.342983+00:00", "status": "ok", "trace_id": "f777acb60a1a213347317c264e7b4bb2", "call_id": "f80173e9-cd1a-4580-8894-568b6998fd1d", "model": "reasoning", "provider_model": "openai/reasoning-1", "user": "sara", "feature": "plan-reply", "input_tokens": 32, "cached_input_tokens": 0, "output_tokens": 95, "reasoning_tokens": 76, "cost_usd": 0.000824, "duration_ms": 217, "error": null}
```

The `trace_id` is the id of the app's trace, which the proxy received through `traceparent`. A line that looks wrong leads straight to its trace:

```js
test('every line carries the trace id of the request, so a line leads to its trace', async () => {
  const [feature] = await waitForSpans((s) => s.name === 'feature plan-reply', 1);
  assert.equal(lines.find((l) => l.feature === 'plan-reply').trace_id, feature.traceId);
});
```

Failed calls get a line too, with no cost. That matters when you count errors per feature: a call to a retired model shows up as `ProxyModelNotFoundError`, with the feature and the user that made it.

In production you'd send these lines to wherever your logs go, or use one of LiteLLM's built-in logging integrations. A file keeps the demo simple and shows the idea.

### Adding it up

A short script reads the log and adds it up per feature, per model and per user. This is its output after the demo: four support agents, twenty tickets, each ticket labelled, summarised and given a reply plan.

```text
per feature
┌──────────────────┬───────┬────────┬───────┬────────┬────────┬───────────┬────────┐
│ (index)          │ calls │ errors │ input │ cached │ output │ reasoning │ usd    │
├──────────────────┼───────┼────────┼───────┼────────┼────────┼───────────┼────────┤
│ classify-ticket  │ 20    │ 0      │ 760   │ 0      │ 20     │ 0         │ 0.0002 │
│ summarize-ticket │ 15    │ 0      │ 33375 │ 30464  │ 600    │ 0         │ 0.0269 │
│ plan-reply       │ 20    │ 0      │ 640   │ 0      │ 1900   │ 1520      │ 0.0165 │
│ stream-summary   │ 5     │ 0      │ 11125 │ 10880  │ 200    │ 0         │ 0.007  │
└──────────────────┴───────┴────────┴───────┴────────┴────────┴───────────┴────────┘

per user
┌─────────┬───────┬────────┬───────┬────────┬────────┬───────────┬────────┐
│ (index) │ calls │ errors │ input │ cached │ output │ reasoning │ usd    │
├─────────┼───────┼────────┼───────┼────────┼────────┼───────────┼────────┤
│ sara    │ 15    │ 0      │ 11475 │ 8704   │ 680    │ 380       │ 0.017  │
│ mark    │ 15    │ 0      │ 11475 │ 10880  │ 680    │ 380       │ 0.0112 │
│ lisa    │ 15    │ 0      │ 11475 │ 10880  │ 680    │ 380       │ 0.0112 │
│ tom     │ 15    │ 0      │ 11475 │ 10880  │ 680    │ 380       │ 0.0112 │
└─────────┴───────┴────────┴───────┴────────┴────────┴───────────┴────────┘
```

The amounts are tiny because the example prices and the tickets are small. The shape is what matters, and even this small run shows three things you'd want to know about a real app:

- The summary is where the money goes. It uses a fraction of the calls and almost all of the input tokens, and only the cache keeps it cheap. A change that breaks the cache, such as a timestamp at the top of the system prompt, would show up here first.
- 1,520 of the reply plan's 1,900 output tokens are reasoning. Four out of five tokens you pay for in that feature are never shown to anyone. The ratio comes from the fake provider, but the point stands for real reasoning models: their hidden tokens can be most of the bill for a feature. Whether that is worth it is exactly the kind of question part two measures.
- Sara looks 50% more expensive than her colleagues, for the same work. She was first: her summary filled the cache, and everyone after her got the discount. Per-user cost is useful, but read it knowing that shared caches move cost between users.

## Privacy: what ends up in your traces

Prompts and answers often contain what users typed: names, addresses, account numbers. Once they're on a span, they're in your trace backend, and probably kept longer and seen by more people than your application data.

The OpenAI instrumentation in the app records no content by default. LiteLLM's OpenTelemetry integration did, in this setup. Without `turn_off_message_logging: true`, the proxy spans carried the full system prompt, the user's message and the answer:

```js
test('without turn_off_message_logging, LiteLLM puts the full prompt and answer on its spans', async () => {
  const [span] = await waitForSpans((s) => s.service === 'litellm-proxy' && s.name === 'chat smart-1', 1);
  assert.match(span.attributes['gen_ai.input.messages'], /NL91ABNA0417164300/);
  assert.match(span.attributes['gen_ai.input.messages'], /Follow this policy/);
  assert.ok('gen_ai.output.messages' in span.attributes);
});
```

That IBAN came straight from the user's message into the trace. With the setting on, the tests check that no prompt or answer text appears on the proxy's spans or in the cost log. Turn it on before you connect a trace backend, not after.

## What I couldn't run here

LiteLLM can also enforce budgets: a maximum spend per API key, team or end user, after which requests are refused. That's the step from measuring cost to controlling it. Budgets need a Postgres database, because LiteLLM keeps the spend there; <a href="https://docs.litellm.ai/docs/proxy/docker_quick_start" target="_blank">without one, a configured budget is not enforced</a> and requests keep going through. My test setup couldn't run that database, so budgets are not tested here. If you run LiteLLM in production, run it with the database and set budgets from the start.

## Run it yourself

The project needs Node 22 and Python 3 (tested with Node 22.23 and Python 3.13):

```bash
npm ci
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
npm test         # starts the fake provider, an OTLP receiver and the proxy; 25 tests
npm run demo     # twenty tickets, then the cost report and one trace as a tree
```

To use a real provider, replace a model's `api_base` and `api_key` in `proxy/config.yaml` with the provider's, and remove the example prices. To see the traces in Jaeger, start it and point `OTLP_ENDPOINT` (the app) and `OTEL_ENDPOINT` (the proxy) at its OTLP port.

## What's next

Measuring your own calls is the base for everything that follows. The next part uses this setup to compare models: the same task on several models, with quality, cost, latency and their spread measured side by side, so "should we switch to the cheaper model?" gets an answer based on numbers.

If you want help measuring what the AI in your application costs, or a hands-on session with your team, <a href="https://heckerssoftware.com/services/workshops#ai" target="_blank">have a look at my AI workshops</a> or <a href="https://heckerssoftware.com/#contactForm" target="_blank">get in touch</a>.
