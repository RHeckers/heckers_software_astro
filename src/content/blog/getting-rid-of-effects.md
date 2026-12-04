---
title: "Getting Rid of Effects: computed, linkedSignal and the Other Tools That Replace Them"
description: "Most effects in Angular code copy one signal into another, reset something, or send a request when a value changes. Each of those has a better tool: computed, linkedSignal, resource, debounced, or plain event handlers. Six real-world examples, each tested before and after, with the bugs the effect versions had, and the cases where an effect is the right tool."
pubDate: "2026-11-27"
heroImage: "../../assets/blog-images/getting-rid-of-effects.png"
categories: ["Angular"]
---

In a codebase that has moved to signals, `effect()` tends to pile up. An effect that copies a filtered list into a second signal. An effect that resets the page number. An effect that fills a form when data arrives. An effect that sends an email when a status changes.

They work, mostly. But most of them hide a small bug that nobody notices until it shows up in production: a stale value, a request too many, an email sent twice.

In [an earlier article](https://www.heckerssoftware.com/blog/fetching-by-id-without-an-effect/) I removed the effect that always bothered me most: the one that fetches data when a route id changes. That one is replaced by `resource()`. This article covers the rest. Six examples from the kind of order-management screen most business applications have, each with the effect version, the bug it has, and the version without the effect.

I built every example in Angular 22.3 and tested both versions against a fake backend that records every request. The tests are part of the code, so every claim below is something I saw happen, not something I expect to happen. Where it helps, a GIF shows both versions side by side, driven by the same buttons.

## Why effects are the last resort

The Angular documentation is direct about it: effects are "the last API you reach for", meant for syncing signals to APIs that are not signals. Copying state from one signal to another is on its list of things not to do. Most Angular GDEs and others in the community who write about signals give the same advice: keep effects for third-party APIs and a few other specific cases, and model everything else another way. There are two reasons behind that advice.

### Effects are imperative

An effect is a set of instructions: when this changes, go and change that. A signal that is written by an effect has no definition of its own. To find out what it holds, you read its declaration, which only tells you the type and a starting value, and then you search the class for every place that writes to it. One effect sets it, a method resets it, and the actual rule is spread across the file.

`computed` and `linkedSignal` are declarative. The declaration *is* the rule: the matches are the orders filtered by the query, the page is 1 whenever the status changes. You read one line and you know what the value is at any moment, without tracing who writes it and when. Angular keeps it up to date, so there is no code path that can forget to.

That also makes declarative code easier to change. Adding a second filter to the matches means changing one computation. In the effect version, you change the effect and then check every other place that writes the same signal.

### Effects run later

The second reason is timing. A `computed` or `linkedSignal` is pulled: the moment you read it, it checks its dependencies and recalculates if needed. An effect is pushed, later: when a signal it reads changes, Angular schedules it, and it runs during the next change detection. Until then, whatever the effect writes is out of date.

That gap between "the source changed" and "the copy is updated" is where most of the bugs in this article come from. Code that reads the copy in between gets an old value. Code that reacts to the source and to the copy does its work twice. And the order in which effects run starts to matter.

### Value or action

Before replacing an effect, I ask one question about it: is it computing a *value*, or is it doing something in *response to an action*?

- A value that depends on other values is `computed`. If the user can also change it, it is `linkedSignal`. If it comes from the server, it is `resource`.
- Something that happens because the user did something belongs in the handler for what they did.
- Only when a signal must be pushed into something outside Angular's signals (storage, a third-party library, the DOM) does an effect remain.

The six examples below walk through the first two. The last section of the article covers the third: the cases where an effect is the right tool.

## 1. A value derived from other values: computed

A search box above a list of orders. The matches depend on the query and on the orders. The effect version keeps them in a second signal:

```ts
@Component({ /* ... */ })
export class OrderSearch {
  readonly orders = input.required<Order[]>();
  readonly query = signal('');
  readonly matches = signal<Order[]>([]);
  readonly opened = signal<Order | undefined>(undefined);

  constructor() {
    effect(() => {
      const query = this.query().toLowerCase();
      this.matches.set(this.orders().filter((o) => o.customer.toLowerCase().includes(query)));
    });
  }

  search(query: string) {
    this.query.set(query);
    this.opened.set(this.matches()[0]);
  }
}
```

`search()` is what happens when the user presses Enter: set the query, then open the first match. It looks correct, and the list on the screen is correct too. But the order it opens is wrong.

When `search()` reads `this.matches()`, the effect has not run yet. It is scheduled, and it runs during the next change detection. So the handler opens the first match of the *previous* query. Search for "glob", and it opens Acme. Search for "hoo", and it opens Globex, the match from the search before.

![Searching for "glob" and then "hoo" in both versions. The effect version shows the right list but opens the first match of the previous search; the computed version opens the right order.](../../assets/blog-images/effects-search.gif)

The fix is to stop storing the matches and derive them:

```ts
readonly matches = computed(() => {
  const query = this.query().toLowerCase();
  return this.orders().filter((o) => o.customer.toLowerCase().includes(query));
});
```

Now `this.matches()` in the handler is calculated from the current query at the moment it is read. The test for this is one line: after `search('glob')`, the opened order is Globex. With the effect, it is Acme.

This is the difference between imperative and declarative in its smallest form. The effect version describes *how* to keep `matches` up to date. The `computed` version says *what* `matches` is, in the place where `matches` is declared.

This also covers inputs. The `orders` here is a signal input, and `computed` reads it like any other signal. Everything that used to live in `ngOnChanges` or in an input setter that updated a field is a `computed` now.

Two smaller benefits come with it. A `computed` is lazy: if nothing reads it, it does not run. And it is correct from the first read: before the first change detection, the effect version had an empty `matches`, even with orders present.

## 2. A value that resets when something changes: linkedSignal

A paged list of orders with a status filter. When the user changes the status, the page should go back to 1. The page is state the user changes (with a Next button), so `computed` is not an option. The effect version:

```ts
@Component({ /* ... */ })
export class OrderPages {
  readonly #api = inject(OrdersApi);
  readonly status = signal<OrderStatus>('open');
  readonly page = signal(1);

  readonly orders = resource({
    params: () => ({ status: this.status(), page: this.page() }),
    loader: ({ params }) => this.#api.list(params),
    defaultValue: [],
  });

  constructor() {
    effect(() => {
      this.status();
      this.page.set(1);
    });
  }
}
```

On the screen, this works. Go to page 3, switch to shipped, and you see page 1 of shipped orders. But look at the requests: the app first asks the server for page 3 of shipped orders, and then for page 1. The resource saw the new status before the effect reset the page.

![Going to page 3 of open orders and switching to shipped. The effect version sends a request for page 3 of shipped orders before the one for page 1; the linkedSignal version sends only the one for page 1.](../../assets/blog-images/effects-pagination.gif)

It gets stranger. When I moved the effect above the resource in the class, the extra request was gone: the effect was created first, so it ran first. The behavior of this component depended on the order of its fields. Nobody reviewing a pull request that moves a field would expect that to change the network traffic.

`linkedSignal` is a writable signal whose value is reset by a computation whenever its source changes:

```ts
readonly page = linkedSignal({ source: this.status, computation: () => 1 });
```

The page is still writable: the Next button calls `page.set(page() + 1)` as before. But when the status changes, the page *is* 1, in the same moment, for every reader. The reset rule also moved: it was an instruction in the constructor, and now it is part of the declaration of `page`. Anyone who reads that line sees that the page belongs to the status. The test shows one request, for page 1 of shipped orders, and `page()` returns 1 directly after `status.set('shipped')`, before any change detection.

Use this for every "when X changes, reset Y": the selected tab when the entity changes, the scroll position when the filter changes, an expanded row when the list is replaced.

## 3. A value that survives a change if it can: linkedSignal with previous

The list of orders has a selection. When the list is refreshed, the selected order should stay selected if it is still in the list, and fall back to the first order if it is not. This is the effect version, and it needs `untracked` to avoid running whenever the selection itself changes:

```ts
readonly orders = resource({ loader: () => this.#api.list({ status: 'open', page: 1 }), defaultValue: [] });
readonly selected = signal<Order | undefined>(undefined);

constructor() {
  effect(() => {
    const orders = this.orders.value();
    const current = untracked(this.selected);
    this.selected.set(orders.find((o) => o.id === current?.id) ?? orders[0]);
  });
}
```

`untracked` inside an effect is worth a second look: it often means the effect is calculating a new value from the previous one. That is exactly what the full form of `linkedSignal` gives you:

```ts
readonly selected = linkedSignal<Order[], Order | undefined>({
  source: this.orders.value,
  computation: (orders, previous) => orders.find((o) => o.id === previous?.value?.id) ?? orders[0],
});
```

The `computation` receives the new source and the previous state: the previous source and the previous value. The previous value is whatever the signal held last, including what the user selected. The effect described the steps (read the list, peek at the selection without tracking it, write a new one); the `linkedSignal` describes the result: the selection is the previously selected order if the list still has it, otherwise the first one.

Both versions keep the selection across a refresh, and both fall back to the first order when the selected one was removed on the server. The difference shows when the list changes locally. A "Delete" button that removes the selected order with `orders.update(...)` and then reads `selected()` in the same handler gets the order it just removed from the effect version. The linkedSignal version returns the next order immediately.

## 4. An editable copy of server data: resource and linkedSignal

An edit form for one order. The order id comes in as an input, the order is loaded, and the form starts with its values. This is a very common pattern, with two effects folded into one:

```ts
@Component({ /* ... */ })
export class EditOrder {
  readonly #api = inject(OrdersApi);
  readonly orderId = input.required<number>();
  readonly draft = signal<Order>(EMPTY);
  readonly orderForm = form(this.draft, (path) => {
    required(path.customer);
    min(path.total, 0);
  });

  constructor() {
    effect(() => {
      const id = this.orderId();
      this.#api.get(id).then((order) => this.draft.set(order));
    });
  }
}
```

The bug is a race. Open order 1001, and before it has loaded, open order 1002. If the server answers 1001 last, the form shows order 1001 while the component thinks it is editing 1002. In my test, I made the server slow for 1001, and that is what happened: `orderId` was 1002, the form said Acme from order 1001. Save now, and you write the wrong data.

The loading part is the effect I wrote about in the [fetching by id article](https://www.heckerssoftware.com/blog/fetching-by-id-without-an-effect/): it is a `resource`. A resource only accepts the answer for the params it currently has, and it gives the loader an `abortSignal` if you want to cancel the old request as well. The copying part is a `linkedSignal`:

```ts
@Component({ /* ... */ })
export class EditOrder {
  readonly #api = inject(OrdersApi);
  readonly orderId = input.required<number>();

  readonly order = resource({
    params: () => this.orderId(),
    loader: ({ params }) => this.#api.get(params),
  });

  readonly draft = linkedSignal(() => this.order.value() ?? EMPTY);
  readonly orderForm = form(this.draft, (path) => {
    required(path.customer);
    min(path.total, 0);
  });

  async save() {
    this.order.set(await this.#api.save(this.draft()));
  }
}
```

The short form of `linkedSignal` takes just a computation: the draft is the loaded order until the user edits it, and it becomes the loaded order again whenever that changes. Because `draft` is writable, it works as the model for a [Signal Forms](https://www.heckerssoftware.com/blog/signal-forms-in-angular-v22-one-source-of-truth/) `form()`, which writes the user's edits into it.

Saving puts the saved order back into the resource with `order.set(...)`. That changes the source of the draft, so the form shows exactly what the server stored, without a reload.

One behavior to be aware of: the draft is reset every time `order.value()` changes. That includes `order.reload()`. I tested it: type something, reload the order, and the unsaved text is gone. For an edit form that is usually what you want (the server data changed, so start from that). If you need to keep edits across a background refresh, use the `source` and `computation` form and decide in the computation, based on `previous`, whether to keep the draft.

If the order lives in a global store instead of in the component, a plain resource loses the shared copy. The fetching by id article has a pattern for that, where the resource decides when to load and the store keeps the data.

## 5. A value that settles after a while: debounced

A search field that queries the server, but not on every keystroke. The effect version uses a timer and a second signal:

```ts
readonly query = signal('');
readonly settledQuery = signal('');

readonly results = resource({
  params: () => this.settledQuery() || undefined,
  loader: ({ params }) => this.#api.search(params),
  defaultValue: [],
});

constructor() {
  effect((onCleanup) => {
    const query = this.query();
    const timer = setTimeout(() => this.settledQuery.set(query), 300);
    onCleanup(() => clearTimeout(timer));
  });
}
```

This one works correctly. Typing "acme" sends one request, for "acme". Its problem is a smaller one: while the user types, nothing knows that a search is coming. `results.isLoading()` is false, so the screen shows the old results and no "Searching…" text until the timer fires and the request starts.

Angular 22 adds `debounced()` for this. It is still experimental, so check that you are fine with that before using it in production code:

```ts
readonly query = signal('');
readonly settledQuery = debounced(this.query, 300);

readonly results = resource({
  params: ({ chain }) => chain(this.settledQuery) || undefined,
  loader: ({ params }) => this.#api.search(params),
  defaultValue: [],
});
```

`debounced()` returns a resource. While the source keeps changing, its status is `loading` and its value is the last settled one. `chain()` passes that status on to the results resource: until the query has settled, the results resource is loading too. In the test, `results.isLoading()` was true while typing and the template showed "Searching…". The request count was the same: one request, for "acme".

If you prefer stable APIs only, RxJS does the timing just as well, and still without an effect:

```ts
readonly settledQuery = toSignal(toObservable(this.query).pipe(debounceTime(300)), { initialValue: '' });
```

This version behaves like the effect version: one request, and no loading state while typing.

## 6. Something that happens because of an action: the event handler

When an order is marked as shipped, the customer gets an email. The effect version watches the status:

```ts
@Component({ /* ... */ })
export class ShipOrder {
  readonly #api = inject(OrdersApi);
  readonly orderId = input.required<number>();
  readonly order = resource({ params: () => this.orderId(), loader: ({ params }) => this.#api.get(params) });

  constructor() {
    effect(() => {
      const order = this.order.value();
      if (order?.status === 'shipped') this.#api.emailShippingConfirmation(order.id);
    });
  }

  async markShipped() {
    const order = this.order.value()!;
    this.order.set(await this.#api.save({ ...order, status: 'shipped' }));
  }
}
```

Mark order 1001 as shipped, and the customer gets one email. So far so good. Now open order 1002, which was shipped last week: another email. Go back to 1001: a third one.

![Marking order 1001 as shipped, then opening order 1002 and going back to 1001. The effect version sends three emails; the version that sends from the action sends one.](../../assets/blog-images/effects-ship.gif)

The effect does not know *why* the status is shipped. It sees a state, and it cannot tell "the user just shipped this" apart from "this order was loaded and happens to be shipped". This is the most expensive kind of effect bug, because it reaches customers, and because it is invisible in the UI.

The email is a consequence of an action, so it belongs in the code that performs the action:

```ts
async markShipped() {
  const order = this.order.value()!;
  this.order.set(await this.#api.save({ ...order, status: 'shipped' }));
  await this.#api.emailShippingConfirmation(order.id);
}
```

This is the one example that does not become declarative, and it should not. Sending an email is an action, and actions are imperative by nature. The goal is not to remove imperative code, but to put it where the action happens: in a handler that runs once, for a reason you can read in the code, instead of in an effect that guesses the reason from the state.

In a real application, the server should send this email as part of shipping the order. But the principle is the same on the client: analytics events, toasts, navigation after a save, emitting an output. If it happens because the user clicked something, it goes in the click handler or in the store method the handler calls. Not in an effect that watches the result.

## A cheat sheet

| The effect...                                              | Replace it with                                    |
| ---------------------------------------------------------- | -------------------------------------------------- |
| calculates a value and `set`s it on another signal          | `computed`                                         |
| resets a writable signal when another one changes           | `linkedSignal`                                     |
| uses `untracked` to read the old value and keep it if valid | `linkedSignal` with `source` and `computation`     |
| loads data when an id or filter changes                     | `resource` or `httpResource`                       |
| fills a form or draft from loaded data                      | `linkedSignal` from the resource's value           |
| uses `setTimeout` to wait for input to settle               | `debounced` (experimental), or RxJS `debounceTime` |
| sends a request, email, event or toast when a value changes | the event handler or store method behind the change |
| writes to storage, a browser API, a third-party library or the DOM | keep it (see the next section)            |

To find candidates in an existing codebase, search for `effect(` and look at what is inside. A `.set(` or `.update(` on another signal is almost always one of the first five rows. An `if` with an API call is almost always the seventh.

## One more reason: tests

The effect versions were also harder to test. An effect needs an injection context, and it only runs during change detection or a `TestBed.tick()`. A test that sets a signal and checks the copy straight away fails, so tests for effects fill up with flushes and waits, and those flushes hide exactly the window where the bugs in this article live. In my tests, the effect bugs only showed up when the test read the value between the write and the next change detection, which is what an event handler does all the time.

The `computed` and `linkedSignal` versions are synchronous. Set the source, read the result, and the test checks what a handler in the browser would see.

## When an effect is the right tool

None of this means effects are wrong. It means they are for a specific job, and the valid ones have the same shape: the signal is the source of truth, and the effect pushes its value into something that is not a signal. A good effect:

- writes *out*, to something outside Angular's signals, and does not `set` other signals;
- is harmless when it runs again, because Angular decides when it runs, not you;
- cleans up after itself with `onCleanup` when it opens or starts something;
- uses `afterRenderEffect` instead of `effect` when it needs the rendered DOM.

These are the valid cases, each with an example. I added all of them to the example project, with a test.

### Syncing to browser storage

Persisting a preference to `localStorage` or `sessionStorage`:

```ts
@Injectable({ providedIn: 'root' })
export class OrderListPreferences {
  // read() parses the stored JSON, or returns undefined.
  readonly status = signal<OrderStatus>(read('orders.status') ?? 'open');

  constructor() {
    effect(() => localStorage.setItem('orders.status', JSON.stringify(this.status())));
  }
}
```

Note the direction. Reading happens once, when the signal is created. After that, the effect only writes. Nothing in the app reads `localStorage` to get the current status, so it does not matter that the write happens a moment later.

### Browser APIs outside the template

The template controls the component's own DOM, not the browser tab. The tab title is set through the `Title` service, which knows nothing about signals:

```ts
@Component({ selector: 'app-order-title', template: `` })
export class OrderTitle {
  readonly #title = inject(Title);
  readonly order = input.required<Order>();

  constructor() {
    effect(() => this.#title.setTitle(`Order #${this.order().id} · ${this.order().customer}`));
  }
}
```

The same goes for meta tags, the favicon badge with the number of open orders, or the `history` API.

### Third-party libraries

A charting library, a map, a rich-text editor: anything with its own imperative API. When it renders into an element of your template, it needs the DOM to exist first, so it belongs in `afterRenderEffect`, which runs after Angular has updated the DOM:

```ts
@Component({ selector: 'app-revenue-chart', template: `<canvas #canvas></canvas>` })
export class RevenueChart {
  readonly values = input.required<number[]>();
  readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  chart?: LegacyChart;

  constructor() {
    afterRenderEffect({
      write: () => {
        this.chart ??= new LegacyChart(this.canvas().nativeElement);
        this.chart.setData(this.values());
      },
    });
  }
}
```

Give it a phase. Without one, the callback runs in the `mixedReadWrite` phase, which the Angular docs warn can cause extra layout work. This effect only writes to the chart, so `write` is the right phase.

### DOM behavior a template cannot express

Bindings cover attributes, classes, styles and events, but not calls like `focus()`, `scrollIntoView()` or `showModal()`. Focusing the note field when the user opens it:

```ts
@Component({
  selector: 'app-order-note',
  template: `
    @if (editing()) { <textarea #note></textarea> } @else { <button (click)="editing.set(true)">Add note</button> }
  `,
})
export class OrderNote {
  readonly editing = signal(false);
  readonly note = viewChild<ElementRef<HTMLTextAreaElement>>('note');

  constructor() {
    afterRenderEffect({
      write: () => this.note()?.nativeElement.focus(),
    });
  }
}
```

The textarea only exists after Angular rendered the `@if`, which is exactly when `afterRenderEffect` runs. The Angular docs also point out that `ResizeObserver`, `IntersectionObserver` and `MutationObserver` are often a better fit than an effect for DOM work, so check those first.

### Connections that follow a signal

Something that has to be opened for the current value and closed for the previous one: a WebSocket channel, a subscription in a third-party SDK, a polling timer. The effect opens it, and `onCleanup` closes it before the next run and when the component is destroyed:

```ts
@Component({ selector: 'app-order-live', template: `` })
export class OrderLive {
  readonly orderId = input.required<number>();

  constructor() {
    effect((onCleanup) => {
      const updates = new LiveUpdates(`orders/${this.orderId()}`);
      onCleanup(() => updates.close());
    });
  }
}
```

In the test, switching from order 1001 to 1002 closed the connection for 1001, and destroying the component closed the one for 1002. If the connection produces values that you show on the screen, look at a `resource` with a `stream` loader first: then the values are signals again, with a status, and no effect is needed.

### Logging while you debug

An effect that only reads is always safe:

```ts
export function logChanges(label: string, source: () => unknown) {
  if (isDevMode()) effect(() => console.debug(label, source()));
}
```

Call it in a constructor, and every change to that signal shows up in the console. It never changes state, so it cannot cause any of the bugs in this article. Remove it, or keep it behind `isDevMode()`, before it reaches production.

## Wrapping up

Most effects are not side effects. They are values that were modelled as actions, or actions that were modelled as values. Once you ask which one it is, the replacement is usually obvious: `computed` for a value, `linkedSignal` for a value the user can override, `resource` for a value from the server, and the event handler for an action.

What you get in return is code that states what each value is, instead of code that describes how to keep it up to date. That is easier to read, easier to change, and it does not have a timing window for bugs to hide in. The effects that remain are the ones that sync Angular's state to the outside world: storage, browser APIs, third-party libraries and the DOM. Those are exactly what effects are for.

If your team is in the middle of moving a large codebase to signals and you want a second pair of eyes on where the effects are hiding, I run architecture reviews and workshops for teams working in large Angular and Nx workspaces. [Get in touch](https://heckerssoftware.com/#contactForm) and we can look at it together.
