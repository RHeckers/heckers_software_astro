---
title: "Resource Snapshots: Combining, Mapping and Reusing Angular Resources Without Losing Their Status"
description: "A real page needs more than one resource: an order, its customer, some suggestions, a mapped view model. A computed over value() loses the loading and error state and throws when a request fails. Resource snapshots keep the status, and resourceFromSnapshots turns them back into a resource. Five helpers, each tested in Angular 22."
pubDate: "2026-12-06"
heroImage: "../../assets/blog-images/resource-snapshots.png"
categories: ["Angular"]
---

`resource()` gives you two things: a value, and a status that says what that value means right now. Loading, reloading, resolved, failed. That status is what makes a resource better than a signal you fill yourself, and it is exactly what disappears the moment you start combining resources.

A real page rarely needs one resource. An order page needs the order, the customer the order belongs to, and maybe a list of suggested products. The template wants a view model, not the raw DTO. And the suggestions are a nice-to-have that should not take the whole page down when that endpoint fails.

The usual way to build that is a `computed` over the values. It works until a request fails or takes a while, and then you find out that the status is gone. Angular 22 has a better building block for this: resource snapshots. This article shows what they are and builds five small helpers on top of them, each one for a problem that shows up on almost any order-management screen.

In earlier articles I replaced effects with resources: [fetching by id](https://www.heckerssoftware.com/blog/fetching-by-id-without-an-effect/), and [the rest of the usual effects](https://www.heckerssoftware.com/blog/getting-rid-of-effects/). This one is about what comes next, once a page has several of them.

Everything here runs on Angular 22.3. Every behavior I describe has a test, and the test is right there in the article, next to the claim it checks. Two GIFs show the most visible differences side by side.

## What a snapshot is

Every resource has a `snapshot` signal. Reading it gives you the current state as one object:

```ts
type ResourceSnapshot<T> =
  | { readonly status: 'idle'; readonly value: T }
  | { readonly status: 'loading' | 'reloading'; readonly value: T }
  | { readonly status: 'resolved' | 'local'; readonly value: T }
  | { readonly status: 'error'; readonly error: Error };
```

That is the whole idea. The status and the value travel together, and in the error case there is no value at all, only the error. TypeScript knows this: after checking `status !== 'error'`, it lets you read `value`.

The other half is `resourceFromSnapshots()`. It takes a function that returns a snapshot, and gives you a `Resource` back, with `value()`, `status()`, `error()`, `isLoading()` and `hasValue()`, all derived from the snapshot.

Put the two together and you can treat a resource like any other signal: read its snapshot, compute a new snapshot, and turn that back into a resource. That is the pattern behind every helper in this article.

One thing to know before you use it: `ResourceSnapshot` and the `snapshot` signal are stable (public API since 22.0), but `resourceFromSnapshots()` is still marked experimental. The helpers below put it in one file, so if its signature changes, that is the only file you touch.

## How the examples are tested

The examples load data from a fake backend. It answers after a configurable delay, can be told to fail per endpoint, and records every request it gets:

```ts
/** A fake backend with adjustable latency and failures, recording what it was asked. */
@Injectable({ providedIn: 'root' })
export class OrdersApi {
  readonly requests: string[] = [];
  latency: Record<string, number> = { order: 10, customer: 10, recommendations: 10, orders: 10 };
  failing = new Set<string>();

  #call<T>(kind: string, url: string, result: () => T): Promise<T> {
    this.requests.push(url);
    return new Promise((resolve, reject) =>
      setTimeout(() => (this.failing.has(kind) ? reject(new Error(`${url} failed`)) : resolve(structuredClone(result()))), this.latency[kind]),
    );
  }

  // order(id), customer(id), recommendations(orderId) and orders(status) all go through #call.
}
```

The tests are plain Vitest specs, run with `ng test`. They share a few helpers:

```ts
/** Resolves when every resource has finished loading: they register as pending work with Angular. */
export const settled = () => TestBed.inject(ApplicationRef).whenStable();

/** The fake backend: set `latency` per endpoint, add an endpoint to `failing`, read `requests` afterwards. */
export const backend = () => TestBed.inject(OrdersApi);

export function orderResource(id = signal(1001)) {
  return TestBed.runInInjectionContext(() => resource({ params: id, loader: ({ params }) => backend().order(params) }));
}

export function orderPage(id = 1001) {
  return TestBed.runInInjectionContext(() => orderPageResource(() => id));
}
```

`settled()` is what makes these tests short. A resource registers its loading work with Angular as pending, so `ApplicationRef.whenStable()` resolves once every resource is done, including a resource that only starts loading after another one finished. No fake timers, no fixed waits.

## Why a computed over value() is not enough

Say the template wants a view model with line amounts and a total. The obvious version:

```ts
// Before: a computed over value().
@Component({ selector: 'app-order-view-computed', template: `` })
export class OrderViewWithComputed {
  readonly #api = inject(OrdersApi);
  readonly orderId = input.required<number>();
  readonly order = resource({ params: this.orderId, loader: ({ params }) => this.#api.order(params) });
  readonly view = computed(() => {
    const order = this.order.value();
    return order && toOrderView(order);
  });
}
```

There are two problems with it.

First, `view` is just a value. While the order loads, it is `undefined`, and it is also `undefined` when no order is selected. The template cannot tell "loading" from "nothing", so it needs to read `order.isLoading()` and `order.error()` on the side, and every consumer of `view` has to know which resource it came from.

Second, `value()` throws when the resource is in the error state. That is by design: an error has no value. But it means the `computed` throws too, and so does every template binding that reads it. This test makes the order endpoint fail and reads `view` before and after the request:

```ts
it('computed over value(): undefined while loading, then it throws', async () => {
  backend().failing.add('order');
  const fixture = TestBed.createComponent(OrderViewWithComputed);
  fixture.componentRef.setInput('orderId', 1001);
  const component = fixture.componentInstance;
  expect(component.view()).toBeUndefined();

  await settled();
  expect(component.order.status()).toBe('error');
  expect(() => component.view()).toThrow();
});
```

While loading, `view()` is `undefined`, which looks exactly like "no order". Once the request fails, reading it throws.

The fix is not a try/catch. It is to map the snapshot instead of the value.

## 1. Mapping a resource: mapResource

```ts
export function mapResource<T, U>(source: Resource<T | undefined>, project: (value: T) => U): Resource<U | undefined> {
  return resourceFromSnapshots((): ResourceSnapshot<U | undefined> => {
    const snapshot = source.snapshot();
    if (snapshot.status === 'error') return snapshot;
    return { status: snapshot.status, value: snapshot.value === undefined ? undefined : project(snapshot.value) };
  });
}
```

An error passes through untouched. Every other status keeps its name, and only the value is projected. Now the view model is a resource in its own right:

```ts
// After: the view model is a resource too.
@Component({ selector: 'app-order-view-mapped', template: `` })
export class OrderViewMapped {
  readonly #api = inject(OrdersApi);
  readonly orderId = input.required<number>();
  readonly order = resource({ params: this.orderId, loader: ({ params }) => this.#api.order(params) });
  readonly view = mapResource(this.order, toOrderView);
}
```

The same failing order, through `mapResource`:

```ts
it('mapResource: a status and an error instead of a throw', async () => {
  backend().failing.add('order');
  const fixture = TestBed.createComponent(OrderViewMapped);
  fixture.componentRef.setInput('orderId', 1001);
  const component = fixture.componentInstance;
  expect(component.view.status()).toBe('loading');

  await settled();
  expect([component.view.status(), component.view.error()?.message, component.view.hasValue()]).toEqual(['error', '/orders/1001 failed', false]);
});
```

Nothing throws. The view model reports `loading`, then `error` with the original message, and `hasValue()` tells the template not to read the value.

The next test walks `mapResource` through loading, resolved, reloading and error. `reload()` puts the source in `reloading`, which keeps the old value, and the mapped resource follows:

```ts
it('maps the value and keeps the status: loading, resolved, reloading, error', async () => {
  const order = orderResource();
  const view = mapResource(order, toOrderView);
  expect([view.status(), view.value()]).toEqual(['loading', undefined]);

  await settled();
  expect([view.status(), view.value()?.total]).toEqual(['resolved', 120]);

  order.reload();
  expect([view.status(), view.value()?.total]).toEqual(['reloading', 120]);
  await settled();

  backend().failing.add('order');
  order.reload();
  await settled();
  expect([view.status(), view.error()?.message, view.hasValue()]).toEqual(['error', '/orders/1001 failed', false]);
});
```

Because the result is a real `Resource`, the other resource APIs accept it too. Here a customer resource chains off a mapped resource that only holds the customer id:

```ts
it('can be chained like any other resource', async () => {
  const customerId = mapResource(orderResource(), (order) => order.customerId);
  const customer = TestBed.runInInjectionContext(() =>
    resource({ params: ({ chain }) => chain(customerId), loader: ({ params }) => backend().customer(params!) }),
  );
  await settled();
  expect(customer.value()?.name).toBe('Acme');
});
```

## 2. Combining resources: combineResources

The order page needs the order and the customer. The customer id is on the order, so the customer resource chains off it:

```ts
export function orderPageResource(orderId: () => number) {
  const api = inject(OrdersApi);
  const order = resource({ params: orderId, loader: ({ params }) => api.order(params) });
  const customer = resource({
    params: ({ chain }) => chain(order)?.customerId,
    loader: ({ params }) => api.customer(params),
  });
  const recommendations = resource({ params: orderId, loader: ({ params }) => api.recommendations(params) });

  return {
    order,
    customer,
    recommendations,
    page: combineResources({ order: mapResource(order, toOrderView), customer }),
    suggestions: withFallback(recommendations, [] as Recommendation[]),
  };
}
```

`chain()` is the tool for *sequential* data: the customer cannot load before the order is there. It does not help with the other half of the problem: the template now has three resources, each with its own status. Render them one by one, and the page fills in piece by piece, with a loading text per block and the layout shifting as each one arrives.

`combineResources` turns several resources into one:

```ts
export function combineResources<T extends Record<string, Resource<unknown>>>(resources: T): Resource<ValuesOf<T> | undefined> {
  return resourceFromSnapshots((): ResourceSnapshot<ValuesOf<T> | undefined> => {
    const entries = Object.entries(resources).map(([key, resource]) => [key, resource.snapshot()] as const);
    const failed = entries.find(([, s]) => s.status === 'error');
    if (failed) return failed[1] as ResourceSnapshot<never>;

    const statuses = entries.map(([, s]) => s.status);
    const values = entries.map(([, s]) => (s.status === 'error' ? undefined : s.value));
    const complete = values.every((v) => v !== undefined);
    const value = complete ? (Object.fromEntries(entries.map(([k], i) => [k, values[i]])) as ValuesOf<T>) : undefined;

    const status: ResourceStatus = statuses.includes('loading')
      ? 'loading'
      : statuses.includes('idle')
        ? 'idle'
        : statuses.includes('reloading')
          ? 'reloading'
          : 'resolved';
    return { status, value: status === 'loading' || status === 'idle' ? undefined : value };
  });
}
```

The rules, in order:

- If any part failed, the whole thing failed, with that part's error.
- If any part is loading, the whole thing is loading, without a value.
- If any part is idle (it has no params yet), the whole thing is idle.
- If any part is reloading, the whole thing is reloading, and keeps its value.
- Otherwise it is resolved, and the value is an object with one property per part.

`ValuesOf<T>` is a small mapped type that takes the non-undefined value type of each resource, so `page.value()?.customer.name` is fully typed.

The test below makes the customer the slowest part and samples the combined status every 5 ms while the page loads. If the combined resource ever showed a half-loaded page, a third status would end up in the set:

```ts
it('goes from loading straight to resolved, with one value', async () => {
  backend().latency = { order: 20, customer: 40, recommendations: 5, orders: 10 };
  const data = orderPage(1001);

  const statuses = new Set([data.page.status()]);
  const sample = setInterval(() => statuses.add(data.page.status()), 5);
  await settled();
  clearInterval(sample);
  statuses.add(data.page.status());

  expect([...statuses]).toEqual(['loading', 'resolved']);
  expect(data.page.value()?.order.total).toBe(120);
  expect(data.page.value()?.customer.name).toBe('Acme');
  expect(backend().requests).toEqual(['/orders/1001', '/orders/1001/recommendations', '/customers/1']);
});
```

Only `loading` and `resolved`. The requests show the shape of the data: the order and the suggestions go out in parallel, the customer only after the order arrived. The template has one `@switch` on one status.

And when one part fails, the whole page fails, with that part's error:

```ts
it('fails when one part fails', async () => {
  backend().failing.add('customer');
  const data = orderPage(1001);
  await settled();
  expect([data.page.status(), data.page.error()?.message]).toEqual(['error', '/customers/1 failed']);
});
```

![Opening and reloading orders. On the left, three resources each render their own loading state, and the page fills in block by block; the failing suggestions show an error. On the right, one combined resource keeps the page together, the old order stays visible while the next one loads, and the suggestions fall back to an empty list.](../../assets/blog-images/resource-page.gif)

Not every part of a page deserves to fail it, though. If the customer cannot be loaded, the order page is broken. If the suggestions cannot be loaded, it is not. That is why the suggestions are not part of `page`, and why they get a fallback.

## 3. A part that may fail: withFallback

```ts
export function withFallback<T>(source: Resource<T>, fallback: NoInfer<T>): Resource<T> {
  return resourceFromSnapshots((): ResourceSnapshot<T> => {
    const snapshot = source.snapshot();
    return snapshot.status === 'error' ? { status: 'resolved', value: fallback } : snapshot;
  });
}
```

When the suggestions endpoint fails, `suggestions` resolves to an empty list, and the template shows "nothing today" instead of an error box:

```ts
it('shows the fallback when the suggestions fail; the error stays on the source', async () => {
  backend().failing.add('recommendations');
  const data = orderPage(1001);
  await settled();

  expect([data.suggestions.status(), data.suggestions.value()]).toEqual(['resolved', []]);
  expect(data.recommendations.error()?.message).toBe('/orders/1001/recommendations failed');
  expect(data.page.status()).toBe('resolved');
});
```

The suggestions resolve to `[]`, the page is unaffected, and the original error is still readable on `data.recommendations`.

This hides an error on purpose, so be deliberate about where you use it. The error is not lost: it is still on the source resource, so you can log it or show a small hint without letting it decide what the page looks like. Use it for parts that are optional by nature. Never use it for the main data of a page.

## 4. Keeping the old value while loading: keepPreviousValue

When the params of a resource change, its status becomes `loading` and its value is reset. That is correct (the old value belongs to the old params), but on screen it means the list disappears every time the user changes a filter, and comes back a moment later. Only `reloading`, which you get from `reload()` with the same params, keeps the value.

The Angular docs use this as their example of snapshot composition, and it is the one most people need first:

```ts
export function keepPreviousValue<T>(source: Resource<T>): Resource<T> {
  const snapshot = linkedSignal<ResourceSnapshot<T>, ResourceSnapshot<T>>({
    source: source.snapshot,
    computation: (current, previous) => {
      if (current.status === 'loading' && previous && previous.value.status !== 'error') {
        return { status: 'loading', value: previous.value.value };
      }
      return current;
    },
  });
  return resourceFromSnapshots(snapshot);
}
```

`linkedSignal` gives the computation access to the previous snapshot. While the new data loads, the status stays `loading` (so the template can show that it is updating) but the value is the one from before. After an error, there is nothing to keep, so a new load starts empty.

The tests for it use a small setup: a list of orders by status, wrapped once.

```ts
function ordersByStatus() {
  const status = signal<Order['status']>('open');
  const orders = TestBed.runInInjectionContext(() => resource({ params: status, loader: ({ params }) => backend().orders(params) }));
  return { status, orders, kept: keepPreviousValue(orders) };
}

const ids = (orders: Order[] | undefined) => orders?.map((o) => o.id);
```

Switching from open to shipped orders, the plain resource drops to `undefined`, while the wrapped one keeps the open orders until the shipped ones are there:

```ts
it('shows the old list while the list for the new status loads', async () => {
  const { status, orders, kept } = ordersByStatus();
  await settled();
  expect(ids(kept.value())).toEqual([1001, 1003, 1004, 1006, 1008]);

  status.set('shipped');
  expect([orders.status(), orders.value()]).toEqual(['loading', undefined]);
  expect([kept.status(), ids(kept.value())]).toEqual(['loading', [1001, 1003, 1004, 1006, 1008]]);

  await settled();
  expect(ids(kept.value())).toEqual([1002, 1005, 1007]);
});
```

After a failed load there is no value to keep, so the next load starts empty:

```ts
it('does not keep a value across an error', async () => {
  const { status, kept } = ordersByStatus();
  kept.status();
  await settled();

  backend().failing.add('orders');
  status.set('shipped');
  await settled();
  expect(kept.status()).toBe('error');

  backend().failing.clear();
  status.set('open');
  expect([kept.status(), kept.value()]).toEqual(['loading', undefined]);
});
```

![Switching between open and shipped orders. On the left, the list disappears while the new one loads; on the right, the old list stays visible, dimmed, until the new one is there.](../../assets/blog-images/resource-filter.gif)

### It only remembers what was read

This one shows up in tests. Here is the same switch as above, without reading `kept` first:

```ts
it('only remembers a value that was read', async () => {
  const { status, kept } = ordersByStatus();
  await settled();
  // Nothing reads kept before the switch.
  status.set('shipped');
  expect([kept.status(), kept.value()]).toEqual(['loading', undefined]);
});
```

During loading, the value is `undefined`, as if the helper did nothing.

The reason is that `linkedSignal`, like `computed`, is lazy. It only runs its computation when something reads it. If nothing read the resolved value, the linked signal never saw it, so there is no previous value to keep. In a template this never shows up, because the template reads the value on every render. But in a service or a test that only reads the resource after changing its params, it does. The only difference between this test and the first one is the `expect(ids(kept.value()))` before the switch: that read is what lets the helper keep the list.

### It also fixes reloads through chain()

`keepPreviousValue` turned out to matter for the combined order page too. Reloading the order puts it in `reloading`, which keeps its value. But the customer chains off the order, and `chain()` turns an upstream `reloading` into a downstream `loading`. This test shows each step:

```ts
it('loses its value when the order reloads: the chained customer goes back to loading', async () => {
  const data = orderPage(1001);
  await settled();

  data.order.reload();
  expect(data.order.status()).toBe('reloading');
  expect(data.customer.status()).toBe('loading');
  expect([data.page.status(), data.page.hasValue()]).toEqual(['loading', false]);

  await settled();
  expect(data.page.status()).toBe('resolved');
});
```

The order keeps its value while reloading, but the customer is back to `loading`, and so the combined page is `loading` without a value. Every reload blanked the page.

Wrapping the combined resource in `keepPreviousValue` keeps the page visible during that reload:

```ts
it('keeps its value during that reload when wrapped in keepPreviousValue', async () => {
  const data = orderPage(1001);
  const page = keepPreviousValue(data.page);
  await settled();
  expect(page.value()?.customer.name).toBe('Acme');

  data.order.reload();
  expect([page.status(), page.value()?.customer.name]).toEqual(['loading', 'Acme']);
});
```

That is what the right side of the order page GIF does when "Reload order" is clicked.

## 5. A store as a resource: resourceFromState

Not all data comes from a `resource()`. If you keep shared data in a store, as in the [fetching by id](https://www.heckerssoftware.com/blog/fetching-by-id-without-an-effect/) article, that store often keeps a value, a loading flag and an error next to each other, each as its own signal. That is how NgRx SignalStore exposes its state, and how most hand-written stores do it too. Together, those three signals are a snapshot in all but name:

```ts
/** The loading state many stores keep next to their value: one signal per field. */
export interface LoadState<T, TError = string> {
  value: Signal<T | undefined>;
  isLoading: Signal<boolean>;
  error: Signal<TError | undefined>;
}

/** A store's state, seen as a Resource: so templates, helpers and chain() can treat it like any other resource. */
export function resourceFromState<T>(state: LoadState<T, unknown>): Resource<T | undefined> {
  return resourceFromSnapshots((): ResourceSnapshot<T | undefined> => {
    const value = state.value();
    const error = state.error();
    if (error) return { status: 'error', error: error instanceof Error ? error : new Error(String(error)) };
    if (state.isLoading()) return { status: value === undefined ? 'loading' : 'reloading', value };
    return { status: value === undefined ? 'idle' : 'resolved', value };
  });
}
```

The helper reads the three signals inside `resourceFromSnapshots`, so the resource updates whenever any of them changes. A resource's error has to be an `Error`, so an error stored as a string is wrapped in one.

### The store

Here is a store in that shape. Its methods are void: they start the request and update the signals themselves, and they return nothing. That is a common design, because it keeps requests and streams inside the store and leaves components with signals only.

```ts
/** A store in a common shape: a signal per field, and void methods that handle the request themselves. */
@Injectable({ providedIn: 'root' })
export class OrderStore implements LoadState<Order> {
  readonly #api = inject(OrdersApi);
  readonly #pendingTasks = inject(PendingTasks);
  #id: number | undefined;

  readonly value = signal<Order | undefined>(undefined);
  readonly isLoading = signal(false);
  readonly error = signal<string | undefined>(undefined);

  load(id: number): void {
    if (id !== this.#id) this.value.set(undefined); // another order: not a refresh of the one we have
    this.#id = id;
    this.isLoading.set(true);
    this.error.set(undefined);

    const done = this.#pendingTasks.add(); // lets whenStable() and SSR wait for this request
    this.#api
      .order(id)
      .finally(done)
      .then(
        (order) => {
          if (id !== this.#id) return; // an answer for an order we already left
          this.value.set(order);
          this.isLoading.set(false);
        },
        (error: Error) => {
          if (id !== this.#id) return;
          this.error.set(error.message);
          this.isLoading.set(false);
        },
      );
  }
}
```

Three details in `load()` are not there for the resource, but the resource depends on them. I will come back to each one below. First, the store as a resource:

```ts
function storeAsResource() {
  const store = TestBed.inject(OrderStore);
  const order = resourceFromState(store);
  const customer = TestBed.runInInjectionContext(() =>
    resource({ params: ({ chain }) => chain(order)?.customerId, loader: ({ params }) => backend().customer(params) }),
  );
  return { store, order, customer };
}
```

`resourceFromState(store)` works because the store itself matches `LoadState`. The resource never calls the store's methods: it only reads its signals. So the methods being void does not matter:

```ts
it('follows the store, and chain() follows the resource', async () => {
  const { store, order, customer } = storeAsResource();
  expect([order.status(), customer.status()]).toEqual(['idle', 'idle']);

  store.load(1002);
  expect([order.status(), customer.status()]).toEqual(['loading', 'loading']);

  await settled();
  expect([order.status(), customer.value()?.name]).toEqual(['resolved', 'Globex']);
});
```

The resource follows the store from idle to loading to resolved, and a customer resource chained off it with `chain()` follows along. When the store reports an error, the string becomes an `Error` with the same message, and the chained customer fails with it:

```ts
it('turns a string error into an Error', async () => {
  const { store, order, customer } = storeAsResource();
  backend().failing.add('order');
  store.load(1003);
  await settled();
  expect([order.status(), order.error()?.message, order.error() instanceof Error]).toEqual(['error', '/orders/1003 failed', true]);
  expect(customer.status()).toBe('error');
});
```

So a store-backed order and a `resource()`-backed customer combine into one page like any other two resources.

### What starts the load?

A `resource()` decides for itself when to load: whenever its params change. A store with void methods does not. Something has to call `load()`, and the obvious place, "whenever the id changes", is exactly where an effect sneaks back in.

The clean options:

- Call it where the id changes: in the click handler that selects the order, or when navigating to the order's route. This is the same rule as for any action: put it in the handler of the event that causes it.
- Let the store take the id as a signal. NgRx's `rxMethod` does this, for example: you call it once with a signal, and it reacts to every new value. The effect still exists, but inside the store, the one layer that handles requests and streams anyway, and a `switchMap` drops answers for an id that is no longer current.
- If you want a `resource()` to be the trigger, so its loader calls the store, the method has to return something the loader can wait for. A `Promise<void>` is enough, and it still keeps the data out of the return value.

The tests in this article call `load()` directly, which is the first option.

### A different id is not a refresh

A store like this holds one order at a time. If `load(1001)` simply set `isLoading` while order 1002 was still in `value`, the resource would report `reloading` with order 1002 as its value: correct for a refresh, wrong for a different order. That is why `load()` clears the value when the id changes:

```ts
it('reloading the same order keeps it; another order starts empty', async () => {
  const { store, order } = storeAsResource();
  store.load(1002);
  await settled();

  store.load(1002);
  expect([order.status(), order.value()?.id]).toEqual(['reloading', 1002]);
  await settled();

  store.load(1001);
  expect([order.status(), order.value()]).toEqual(['loading', undefined]);
  await settled();
  expect(order.value()?.id).toBe(1001);
});
```

Loading the same order again is a `reloading` with the old value. Loading another order is a `loading` without one, just like a `resource()` whose params changed. If the store keeps several orders, keyed by id, the same rule applies per id.

The same id check protects against late answers. When the user switches from 1001 to 1002 and the answer for 1001 arrives last, `load()` ignores it:

```ts
it('ignores a late answer for an order that is no longer selected', async () => {
  const { store, order } = storeAsResource();
  backend().latency['order'] = 40; // the answer for 1001 is slow
  store.load(1001);
  backend().latency['order'] = 0;
  store.load(1002);
  await settled();
  expect(order.value()?.id).toBe(1002);
});
```

Without the two `if (id !== this.#id) return` lines, this test fails: the slow answer for 1001 overwrites order 1002. A `resource()` handles this for you. A store has to do it itself.

### Tell Angular the store is busy

A `resource()` registers its loading as pending work with Angular. That is what makes `whenStable()` wait for it, in tests, and during server-side rendering, where Angular waits for pending work before it sends the page. A void method that starts a request is invisible to Angular. Here is the same store without the `PendingTasks` lines:

```ts
/** The same store without PendingTasks. */
@Injectable({ providedIn: 'root' })
class StoreWithoutPendingTasks {
  readonly #api = inject(OrdersApi);
  readonly value = signal<Order | undefined>(undefined);
  readonly isLoading = signal(false);
  readonly error = signal<string | undefined>(undefined);

  load(id: number): void {
    this.isLoading.set(true);
    this.#api.order(id).then((order) => {
      this.value.set(order);
      this.isLoading.set(false);
    });
  }
}
```

```ts
describe('PendingTasks', () => {
  it('without it, whenStable() does not wait for the store', async () => {
    const store = TestBed.inject(StoreWithoutPendingTasks);
    store.load(1001);
    await settled();
    expect(store.isLoading()).toBe(true);
  });

  it('with it, whenStable() waits until the store has its data', async () => {
    const store = TestBed.inject(OrderStore);
    store.load(1001);
    await settled();
    expect([store.isLoading(), store.value()?.id]).toEqual([false, 1001]);
  });
});
```

Without `PendingTasks`, `whenStable()` resolves while the store is still loading. With `pendingTasks.add()` before the request and `done()` when it settles, it waits until the store has its data. If your store works with Observables, `finalize(done)` in the pipe does the same job.

## 6. Components that take a Resource

Once everything is a `Resource`, a component can take one as an input, and stop caring where the data comes from:

```ts
@Component({
  selector: 'app-order-summary',
  template: `
    @if (order().hasValue()) {
      <section [class.stale]="order().isLoading()">
        <h3>Order #{{ order().value()!.id }}</h3>
        <p class="total">Total {{ order().value()!.total }}</p>
      </section>
    } @else if (order().error(); as error) {
      <p class="error">{{ error.message }}</p>
    } @else if (order().isLoading()) {
      <p class="loading">Loading…</p>
    }
  `,
})
export class OrderSummary {
  readonly order = input.required<Resource<OrderView | undefined>>();
}
```

The parent passes a `resource()`, a `mapResource`, a `keepPreviousValue` or a store through `resourceFromState(store)`. The component handles all of them the same way.

This also makes the component easy to test. `resourceFromSnapshots` is built on a `computed`, so it needs no injection context and no backend. The test gives the component a resource built from a signal and walks it through every state:

```ts
import { resourceFromSnapshots, ResourceSnapshot, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { OrderView } from './order-page';
import { OrderSummary } from './order-summary';

const order: OrderView = { id: 1001, status: 'open', lines: [], total: 120 };

describe('OrderSummary', () => {
  it('renders every state, without a backend', async () => {
    const snapshot = signal<ResourceSnapshot<OrderView | undefined>>({ status: 'loading', value: undefined });
    const fixture = TestBed.createComponent(OrderSummary);
    fixture.componentRef.setInput('order', resourceFromSnapshots(snapshot));

    const rendered = async () => {
      await fixture.whenStable();
      const element: HTMLElement = fixture.nativeElement;
      return { text: element.textContent!.replace(/\s+/g, ' ').trim(), stale: !!element.querySelector('.stale') };
    };

    expect(await rendered()).toEqual({ text: 'Loading…', stale: false });

    snapshot.set({ status: 'resolved', value: order });
    expect(await rendered()).toEqual({ text: 'Order #1001Total 120', stale: false });

    snapshot.set({ status: 'reloading', value: order });
    expect(await rendered()).toEqual({ text: 'Order #1001Total 120', stale: true });

    snapshot.set({ status: 'error', error: new Error('The server is down') });
    expect(await rendered()).toEqual({ text: 'The server is down', stale: false });
  });
});
```

No `HttpTestingController`, no fake backend, no waiting for a request: set the snapshot, check the DOM. (The missing space in `Order #1001Total 120` is just the heading and the paragraph next to each other in `textContent`.)

The same trick works without a component. A resource from snapshots needs nothing but a signal:

```ts
it('needs no injection context', () => {
  const snapshot = signal<ResourceSnapshot<number | undefined>>({ status: 'loading', value: undefined });
  const counter = resourceFromSnapshots(snapshot);
  expect(counter.isLoading()).toBe(true);
  snapshot.set({ status: 'resolved', value: 3 });
  expect([counter.status(), counter.value(), counter.hasValue()]).toEqual(['resolved', 3, true]);
});
```

## What to keep in mind

A resource made by `resourceFromSnapshots` is a read-only `Resource`. It has no `reload()`, `set()` or `update()`. To reload, call it on the source. That is why `orderPageResource` returns the individual resources next to the combined ones: the page reads `page`, and the "Reload order" button calls `order.reload()`.

`resourceFromSnapshots` is experimental. Keeping it inside a handful of helpers in one file means a change in its API is a change in that file, not across your codebase.

And not every page needs this. One resource, read in one template, is fine with its own `status()`. `chain()` is enough when one request depends on another. `computed` is enough for a value that does not come from the server. The helpers earn their place when a page combines several sources, needs a view model that keeps the loading and error state, or has parts that are allowed to fail.

## Wrapping up

A resource is a value with a status, and the status is the part worth keeping. Snapshots make that status something you can compute with, the same way you compute with any other signal. Map it, combine it, give it a fallback, keep the previous value, or build one from a store, and it stays a resource all the way to the template.

If your team is moving data loading in a large Angular codebase from effects and subscriptions to resources and wants a second pair of eyes on the patterns, I run architecture reviews and workshops for teams working in large Angular and Nx workspaces. [Get in touch](https://heckerssoftware.com/#contactForm) and we can look at it together.
