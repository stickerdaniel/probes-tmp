(function() {
	// ../../node_modules/.bun/@tauri-apps+api@2.13.0/node_modules/@tauri-apps/api/mocks.js
	function mockInternals() {
		var _a, _b;
		window.__TAURI_INTERNALS__ = (_a = window.__TAURI_INTERNALS__) !== null && _a !== void 0 ? _a : {};
		window.__TAURI_EVENT_PLUGIN_INTERNALS__ = (_b = window.__TAURI_EVENT_PLUGIN_INTERNALS__) !== null && _b !== void 0 ? _b : {};
	}
	/**
	* Intercepts all IPC requests with the given mock handler.
	*
	* This function can be used when testing tauri frontend applications or when running the frontend in a Node.js context during static site generation.
	*
	* # Examples
	*
	* Testing setup using Vitest:
	* ```ts
	* import { mockIPC, clearMocks } from "@tauri-apps/api/mocks"
	* import { invoke } from "@tauri-apps/api/core"
	*
	* afterEach(() => {
	*    clearMocks()
	* })
	*
	* test("mocked command", () => {
	*  mockIPC((cmd, payload) => {
	*   switch (cmd) {
	*     case "add":
	*       return (payload.a as number) + (payload.b as number);
	*     default:
	*       break;
	*     }
	*  });
	*
	*  expect(invoke('add', { a: 12, b: 15 })).resolves.toBe(27);
	* })
	* ```
	*
	* The callback function can also return a Promise:
	* ```js
	* import { mockIPC, clearMocks } from "@tauri-apps/api/mocks"
	* import { invoke } from "@tauri-apps/api/core"
	*
	* afterEach(() => {
	*    clearMocks()
	* })
	*
	* test("mocked command", () => {
	*  mockIPC((cmd, payload) => {
	*   if(cmd === "get_data") {
	*    return fetch("https://example.com/data.json")
	*      .then((response) => response.json())
	*   }
	*  });
	*
	*  expect(invoke('get_data')).resolves.toBe({ foo: 'bar' });
	* })
	* ```
	*
	* `listen` can also be mocked with direct calls to the `emit` function. This functionality is opt-in via the `shouldMockEvents` option:
	* ```js
	* import { mockIPC, clearMocks } from "@tauri-apps/api/mocks"
	* import { emit, listen } from "@tauri-apps/api/event"
	*
	* afterEach(() => {
	*    clearMocks()
	* })
	*
	* test("mocked event", () => {
	*  mockIPC(() => {}, { shouldMockEvents: true }); // enable event mocking
	*
	*  const eventHandler = vi.fn();
	*  listen('test-event', eventHandler); // typically in component setup or similar
	*
	*  emit('test-event', { foo: 'bar' });
	*  expect(eventHandler).toHaveBeenCalledWith({
	*    event: 'test-event',
	*    id: expect.any(Number),
	*    payload: { foo: 'bar' }
	*  });
	* })
	* ```
	* `emitTo` is currently **not** supported by this mock implementation.
	*
	* @since 1.0.0
	*/
	function mockIPC(cb, options) {
		mockInternals();
		function isEventPluginInvoke(cmd) {
			return cmd.startsWith("plugin:event|");
		}
		function handleEventPlugin(cmd, args) {
			switch (cmd) {
				case "plugin:event|listen": return handleListen(args);
				case "plugin:event|emit": return handleEmit(args);
				case "plugin:event|unlisten": return handleRemoveListener(args);
			}
		}
		const listeners = /* @__PURE__ */ new Map();
		function handleListen(args) {
			if (!listeners.has(args.event)) listeners.set(args.event, []);
			listeners.get(args.event).push(args.handler);
			return args.handler;
		}
		function handleEmit(args) {
			const eventListeners = listeners.get(args.event) || [];
			for (const handler of [...eventListeners]) runCallback(handler, {
				...args,
				id: handler
			});
			return null;
		}
		function handleRemoveListener(args) {
			const eventListeners = listeners.get(args.event);
			if (eventListeners) {
				const index = eventListeners.indexOf(args.eventId);
				if (index !== -1) eventListeners.splice(index, 1);
			}
		}
		async function invoke(cmd, args, _options) {
			if ((options === null || options === void 0 ? void 0 : options.shouldMockEvents) && isEventPluginInvoke(cmd)) return handleEventPlugin(cmd, args);
			return cb(cmd, args);
		}
		const callbacks = /* @__PURE__ */ new Map();
		function registerCallback(callback, once = false) {
			const identifier = window.crypto.getRandomValues(/* @__PURE__ */ new Uint32Array(1))[0];
			callbacks.set(identifier, (data) => {
				if (once) unregisterCallback(identifier);
				return callback && callback(data);
			});
			return identifier;
		}
		function unregisterCallback(id) {
			callbacks.delete(id);
		}
		function runCallback(id, data) {
			const callback = callbacks.get(id);
			if (callback) callback(data);
			else console.warn(`[TAURI] Couldn't find callback id ${id}. This might happen when the app is reloaded while Rust is running an asynchronous operation.`);
		}
		function unregisterListener(event, id) {
			unregisterCallback(id);
		}
		window.__TAURI_INTERNALS__.invoke = invoke;
		window.__TAURI_INTERNALS__.transformCallback = registerCallback;
		window.__TAURI_INTERNALS__.unregisterCallback = unregisterCallback;
		window.__TAURI_INTERNALS__.runCallback = runCallback;
		window.__TAURI_INTERNALS__.callbacks = callbacks;
		window.__TAURI_EVENT_PLUGIN_INTERNALS__.unregisterListener = unregisterListener;
	}
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Pipeable.js
	/**
	* The `Pipeable` module defines the shared interface and implementation helpers
	* for values that support Effect-style method chaining with `.pipe(...)`.
	*
	* A `Pipeable` value can pass itself through a sequence of unary functions from
	* left to right, so code can be written as `value.pipe(f, g, h)` instead of
	* deeply nesting calls. This is the method form used by many Effect data types
	* to compose transformations, validations, and effectful operations while
	* keeping the original value as the starting point of the pipeline.
	*
	* @stability stable
	* @since 2.0.0
	*/
	/**
	* Applies a `pipe` method's variadic arguments to an initial value from left
	* to right.
	*
	* **When to use**
	*
	* Use to implement a custom `.pipe(...)` method from JavaScript's `arguments`
	* object.
	*
	* **Details**
	*
	* This helper is intended for implementing `Pipeable.pipe` methods that
	* receive JavaScript's `arguments` object. With no functions it returns the
	* original value; otherwise it feeds each result into the next function.
	*
	* **Example** (Implementing a pipe method)
	*
	* ```ts import.meta.vitest
	* import { Pipeable } from "effect"
	*
	* class NumberBox {
	*   constructor(readonly value: number) {}
	*
	*   pipe(..._fns: ReadonlyArray<(value: number) => number>): number {
	*     return Pipeable.pipeArguments(this.value, arguments) as number
	*   }
	* }
	*
	* const result = new NumberBox(5).pipe(
	*   (n) => n + 2,
	*   (n) => n * 3
	* )
	* result // => 21
	* ```
	*
	* @stability stable
	* @category combinators
	* @since 2.0.0
	*/
	var pipeArguments = (self, args) => {
		let ret = self;
		for (let i = 0; i < args.length; i++) ret = args[i](ret);
		return ret;
	};
	/**
	* Reusable prototype that implements `Pipeable.pipe`.
	*
	* **When to use**
	*
	* Use when classes or object prototypes can reuse this value when they need the
	* standard pipe implementation backed by `pipeArguments`.
	*
	* @stability stable
	* @category prototypes
	* @since 3.15.0
	*/
	var Prototype$1 = { pipe() {
		return pipeArguments(this, arguments);
	} };
	/**
	* Provides a base constructor whose instances implement the standard `Pipeable.pipe`
	* method.
	*
	* **When to use**
	*
	* Use when you need to define a class that supports Effect-style method
	* chaining through `.pipe(...)`.
	*
	* @stability stable
	* @category constructors
	* @since 3.15.0
	*/
	var Class$1 = /*#__PURE__*/ function() {
		function PipeableBase() {}
		PipeableBase.prototype = Prototype$1;
		return PipeableBase;
	}();
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Function.js
	/**
	* Creates a function that can be called in data-first style or data-last
	* (`pipe`-friendly) style.
	*
	* **When to use**
	*
	* Use to expose one implementation through both direct and `pipe`-friendly
	* call styles.
	*
	* **Details**
	*
	* Pass either the arity of the uncurried function or a predicate that decides
	* whether the current call is data-first. Arity is the common case. Use a
	* predicate when optional arguments make arity ambiguous.
	*
	* **Example** (Selecting data-first or data-last style by arity)
	*
	* ```ts import.meta.vitest
	* import { Function, pipe } from "effect"
	*
	* const sum = Function.dual<
	*   (that: number) => (self: number) => number,
	*   (self: number, that: number) => number
	* >(2, (self, that) => self + that)
	*
	* sum(2, 3) // => 5
	* pipe(2, sum(3)) // => 5
	* ```
	*
	* **Example** (Defining overloads with call signatures)
	*
	* ```ts import.meta.vitest
	* import { Function, pipe } from "effect"
	*
	* const sum: {
	*   (that: number): (self: number) => number
	*   (self: number, that: number): number
	* } = Function.dual(2, (self: number, that: number): number => self + that)
	*
	* sum(2, 3) // => 5
	* pipe(2, sum(3)) // => 5
	* ```
	*
	* **Example** (Selecting data-first or data-last style with a predicate)
	*
	* ```ts import.meta.vitest
	* import { Function, pipe } from "effect"
	*
	* const sum = Function.dual<
	*   (that: number) => (self: number) => number,
	*   (self: number, that: number) => number
	* >(
	*   (args) => args.length === 2,
	*   (self, that) => self + that
	* )
	*
	* sum(2, 3) // => 5
	* pipe(2, sum(3)) // => 5
	* ```
	*
	* @stability stable
	* @category combinators
	* @since 2.0.0
	*/
	var dual = function(arity, body) {
		switch (arity) {
			case 0:
			case 1: throw new RangeError(`Invalid arity ${arity}`);
			case 2: return function(a, b) {
				if (arguments.length >= 2) return body(a, b);
				return function(self) {
					return body(self, a);
				};
			};
			case 3: return function(a, b, c) {
				if (arguments.length >= 3) return body(a, b, c);
				return function(self) {
					return body(self, a, b);
				};
			};
		}
		return function() {
			if (typeof arity === "function" ? arity(arguments) : arguments.length >= arity) return body.apply(this, arguments);
			const args = Array.prototype.slice.call(arguments);
			return (self) => body(self, ...args);
		};
	};
	/**
	* Returns its input argument unchanged.
	*
	* **When to use**
	*
	* Use to return a value unchanged where a function is required.
	*
	* **Example** (Returning the same value)
	*
	* ```ts import.meta.vitest
	* import { identity } from "effect"
	*
	* identity(5) // => 5
	* ```
	*
	* @stability stable
	* @category combinators
	* @since 2.0.0
	*/
	var identity = (a) => a;
	/**
	* Creates a zero-argument function that always returns the provided value.
	*
	* **When to use**
	*
	* Use when you need a thunk or callback that returns the same value on every
	* invocation.
	*
	* **Example** (Creating a constant thunk)
	*
	* ```ts import.meta.vitest
	* import { Function } from "effect"
	*
	* const constNull = Function.constant(null)
	*
	* constNull() // => null
	* constNull() // => null
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var constant = (value) => () => value;
	/**
	* Returns no meaningful value when called.
	*
	* **When to use**
	*
	* Use when you need a thunk that is called only for its effect and has no
	* meaningful return value.
	*
	* **Example** (Returning void from a thunk)
	*
	* ```ts import.meta.vitest
	* import { Function } from "effect"
	*
	* Function.constVoid() // => undefined
	* ```
	*
	* @stability stable
	* @category constants
	* @since 2.0.0
	*/
	var constVoid = /* @__PURE__ */ constant(void 0);
	/**
	* Creates a memoized function whose input is an object, caching results by
	* object identity.
	*
	* **When to use**
	*
	* Use to reuse the result of a synchronous computation whose output is stable
	* for a given object reference.
	*
	* **Details**
	*
	* Each memoized wrapper owns a private `WeakMap` keyed by object identity.
	*
	* **Gotchas**
	*
	* `undefined` is reserved to represent a cache miss and is therefore not
	* supported as a return value.
	*
	* Structurally equal objects do not share cache entries. If the same object is
	* mutated after its first call, later calls still return the cached result for
	* that reference.
	*
	* @stability stable
	* @category caching
	* @since 4.0.0
	*/
	function memoize(f) {
		const cache = /* @__PURE__ */ new WeakMap();
		return (a) => {
			const cached = cache.get(a);
			if (cached !== void 0) return cached;
			const result = f(a);
			cache.set(a, result);
			return result;
		};
	}
	/**
	* Creates a memoized idempotent object transformation that caches both inputs
	* and their outputs by object identity.
	*
	* **When to use**
	*
	* Use when an object transformation is idempotent and its output can be safely
	* reused as a fixed point.
	*
	* **Details**
	*
	* After computing an input, the returned function caches both the input and
	* the output. Calling it with either reference returns the output without
	* invoking the supplied function again.
	*
	* **Gotchas**
	*
	* The returned function treats each computed output as a fixed point. If
	* applying the supplied function to an output would produce an observably
	* different value, this memoization changes that behavior.
	*
	* @see {@link memoize} for memoizing functions without an idempotence requirement
	* @stability stable
	* @category caching
	* @since 4.0.0
	*/
	function memoizeIdempotent(f) {
		const cache = /* @__PURE__ */ new WeakMap();
		return (a) => {
			const cached = cache.get(a);
			if (cached !== void 0) return cached;
			const result = f(a);
			cache.set(a, result);
			if (result !== a) cache.set(result, result);
			return result;
		};
	}
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/equal.js
	var errorSiteKeys = [
		"line",
		"column",
		"sourceURL",
		"originalLine",
		"originalColumn"
	];
	var ownKeys = (obj) => {
		const names = Object.getOwnPropertyNames(obj);
		const syms = Object.getOwnPropertySymbols(obj);
		return syms.length > 0 ? [...names, ...syms] : names;
	};
	/** @internal */
	var getAllObjectKeys = (obj) => {
		const own = ownKeys(obj);
		const proto = Object.getPrototypeOf(obj);
		if (proto === Object.prototype || proto === null) return own;
		const keys = new Set(own);
		if (obj instanceof Error) {
			keys.delete("stack");
			for (const key of errorSiteKeys) if (!Object.prototype.propertyIsEnumerable.call(obj, key)) keys.delete(key);
		}
		let current = proto;
		while (current !== null && current !== Object.prototype) {
			for (const key of ownKeys(current)) keys.add(key);
			current = Object.getPrototypeOf(current);
		}
		if (typeof obj.constructor === "function" && proto === obj.constructor.prototype) keys.delete("constructor");
		return keys;
	};
	/** @internal */
	var byReferenceInstances = /*#__PURE__*/ new WeakSet();
	/** @internal */
	var objectKind = (u) => Array.isArray(u) ? 5 : ArrayBuffer.isView(u) ? u instanceof DataView ? 7 : 6 : Object.getPrototypeOf(u) === Object.prototype ? 0 : u instanceof Date ? 1 : u instanceof RegExp ? 2 : u instanceof Map ? 3 : u instanceof Set ? 4 : u instanceof ArrayBuffer ? 8 : typeof SharedArrayBuffer !== "undefined" && u instanceof SharedArrayBuffer ? 9 : 0;
	/**
	* Returns `undefined` for detached buffers, which can no longer be read.
	*
	* @internal
	*/
	var toBytes = (u, kind) => {
		try {
			return kind === 7 ? new Uint8Array(u.buffer, u.byteOffset, u.byteLength) : new Uint8Array(u);
		} catch {
			return;
		}
	};
	/**
	* Back-edge count used to avoid caching entry-point-dependent hashes and
	* comparisons.
	*
	* @internal
	*/
	var backEdges = 0;
	/** @internal */
	var addBackEdge = () => {
		backEdges++;
	};
	/** @internal */
	var hashCache = /*#__PURE__*/ new WeakMap();
	/** @internal */
	var mix = (h) => {
		h ^= h >>> 16;
		h = Math.imul(h, 0x85ebca6b);
		h ^= h >>> 13;
		h = Math.imul(h, 0xc2b2ae35);
		return h ^ h >>> 16;
	};
	/**
	* Data-first `Hash.combine` used by `Hash.ts` and runtime data types so
	* hashing does not pull in `Function.dual`.
	*
	* @internal
	*/
	var combine$1 = (self, b) => mix(Math.imul(self, 0x9e3779b1) + Math.imul(b, 0x85ebca6b));
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/predicate.js
	/**
	* Data-first `Predicate.hasProperty`.
	*
	* The guards of the runtime data types call this directly, so bundles that only
	* run an effect do not carry `Function.dual` for the curried form.
	*
	* @internal
	*/
	var hasProperty$1 = (self, property) => (typeof self === "object" && self !== null || typeof self === "function") && property in self;
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Hash.js
	/**
	* Computes Effect hash values and defines the interface for objects that want
	* to provide their own hash implementation. Hashes are small numeric
	* fingerprints used by Effect data structures to bucket values quickly; they
	* are not cryptographic digests and they are not proof that two values are
	* equal. The module also includes helpers for primitive, structure, array, and
	* reference-based hashes, plus functions for combining and optimizing numeric
	* hash values.
	*
	* @stability stable
	* @since 2.0.0
	*/
	/**
	* Defines the unique identifier used to identify objects that implement the Hash interface.
	*
	* **When to use**
	*
	* Use as the computed property key for the method that supplies a custom hash
	* value on a `Hash` implementor.
	*
	* @see {@link Hash} for the interface implemented with this symbol
	* @see {@link isHash} for checking whether a value implements `Hash`
	* @see {@link hash} for computing hash values
	*
	* @stability stable
	* @category symbols
	* @since 2.0.0
	*/
	var symbol$1 = "~effect/Hash";
	/**
	* Computes a hash value for any given value.
	*
	* **When to use**
	*
	* Use to compute an Effect hash for primitives, collections, and hashable
	* objects.
	*
	* **Details**
	*
	* This function can hash primitives (numbers, strings, booleans, etc.) as well as
	* objects, arrays, and other complex data structures. It automatically handles
	* different types and provides a consistent hash value for equivalent inputs.
	*
	* **Gotchas**
	*
	* Objects being hashed must be treated as immutable after their first hash
	* computation. Hash results are cached, so mutating an object after hashing will
	* lead to stale cached values and broken hash-based operations. For mutable
	* objects, implement a custom `Hash` interface that hashes the object reference
	* rather than its content.
	*
	* **Example** (Hashing different values)
	*
	* ```ts import.meta.vitest
	* import { Hash } from "effect"
	*
	* Hash.hash(42) === Hash.hash(42) // => true
	* Hash.hash("hello") === Hash.hash("hello") // => true
	* Hash.hash([1, 2, 3]) === Hash.hash([1, 2, 3]) // => true
	* ```
	*
	* @stability stable
	* @category hashing
	* @since 2.0.0
	*/
	var hash = (self) => {
		switch (typeof self) {
			case "number": return number$1(self);
			case "bigint": return string$1(self.toString(10));
			case "string": return string$1(self);
			case "function":
			case "object": {
				if (self === null) break;
				const kind = objectKind(self);
				if (kind === 1) {
					if (Number.isNaN(self.getTime())) return string$1("Invalid Date");
					return string$1(self.toISOString());
				} else if (kind === 2) return string$1(self.toString());
				else {
					if (byReferenceInstances.has(self)) return random(self);
					const cached = hashCache.get(self);
					if (cached !== void 0) return cached;
					if (visitedObjects.has(self)) {
						addBackEdge();
						return string$1("[Circular]");
					}
					visitedObjects.add(self);
					const seen = backEdges;
					let h;
					try {
						if (isHash(self)) h = self[symbol$1]();
						else if (typeof self === "function") h = random(self);
						else if (kind >= 7) {
							const bytes = toBytes(self, kind);
							h = bytes === void 0 ? random(self) : hashIndexed(bytes);
						} else if (kind >= 5) h = hashIndexed(self);
						else if (kind === 3) h = hashUnordered(mapSeed, self, hashMapEntry);
						else if (kind === 4) h = hashUnordered(setSeed, self, hashSetElement);
						else h = structure(self);
					} finally {
						visitedObjects.delete(self);
					}
					if (seen === backEdges) hashCache.set(self, h);
					return h;
				}
			}
		}
		return optimize(mix(string$1(String(self))));
	};
	/**
	* Generates a random hash value for an object and caches it.
	*
	* **When to use**
	*
	* Use to hash an object by reference identity instead of structural content.
	*
	* **Details**
	*
	* This function creates a random hash value for objects that don't have their own
	* hash implementation. The hash value is cached using a WeakMap, so the same object
	* will always return the same hash value during its lifetime.
	*
	* **Example** (Hashing objects by reference)
	*
	* ```ts import.meta.vitest
	* import { Hash } from "effect"
	*
	* const obj1 = { a: 1 }
	* const obj2 = { a: 1 }
	*
	* Hash.random(obj1) === Hash.random(obj1) // => true
	*
	* typeof Hash.random(obj2) // => "number"
	* ```
	*
	* @stability stable
	* @category hashing
	* @since 2.0.0
	*/
	var random = (self) => {
		let h = randomHashCache.get(self);
		if (h === void 0) randomHashCache.set(self, h = optimize(Math.random() * 4294967296 | 0));
		return h;
	};
	/**
	* Combines two hash values into a single hash value.
	*
	* **When to use**
	*
	* Use to build a hash for a composite value by folding together hash values for
	* its parts.
	*
	* **Details**
	*
	* Supports direct and pipeable usage. Argument order affects the result.
	*
	* **Example** (Combining hash values)
	*
	* ```ts import.meta.vitest
	* import { Hash, pipe } from "effect"
	*
	* const hash1 = Hash.hash("hello")
	* const hash2 = Hash.hash("world")
	*
	* const combined = Hash.combine(hash2)(hash1)
	* combined === pipe(hash1, Hash.combine(hash2)) // => true
	* ```
	*
	* @see {@link hash} for computing hash values from arbitrary inputs
	* @see {@link structureKeys} for hashing selected object fields without manual combination
	*
	* @stability stable
	* @category hashing
	* @since 2.0.0
	*/
	var combine = /*#__PURE__*/ dual(2, combine$1);
	/**
	* Applies bit manipulation techniques to optimize a hash value.
	*
	* **When to use**
	*
	* Use to improve the bit distribution of a raw numeric hash value.
	*
	* **Details**
	*
	* This function takes a hash value and applies bitwise operations to improve
	* the distribution of hash values, reducing the likelihood of collisions.
	*
	* **Example** (Optimizing a hash value)
	*
	* ```ts import.meta.vitest
	* import { Hash } from "effect"
	*
	* Hash.optimize(1234567890) // => 160826066
	* ```
	*
	* @stability stable
	* @category hashing
	* @since 2.0.0
	*/
	var optimize = (n) => n & 0xbfffffff | n >>> 1 & 0x40000000;
	/**
	* Checks whether a value implements the Hash interface.
	*
	* **When to use**
	*
	* Use to detect whether an unknown value provides a custom hash implementation.
	*
	* **Details**
	*
	* This function determines whether a given value has a function under the Hash
	* symbol, indicating that it can provide its own hash value implementation.
	* Data that merely carries the key, such as parsed JSON, is hashed as data.
	*
	* **Example** (Checking for Hash support)
	*
	* ```ts import.meta.vitest
	* import { Hash } from "effect"
	*
	* class MyHashable implements Hash.Hash {
	*   [Hash.symbol]() {
	*     return 42
	*   }
	* }
	*
	* Hash.isHash(new MyHashable()) // => true
	* Hash.isHash({}) // => false
	* Hash.isHash("string") // => false
	* ```
	*
	* @stability stable
	* @category guards
	* @since 2.0.0
	*/
	var isHash = (u) => hasProperty$1(u, "~effect/Hash") && typeof u["~effect/Hash"] === "function";
	var float64 = /*#__PURE__*/ new DataView(/*#__PURE__*/ new ArrayBuffer(8));
	/**
	* Computes a hash value for a number.
	*
	* **When to use**
	*
	* Use to hash a JavaScript number with Effect's numeric hash semantics.
	*
	* **Details**
	*
	* Int32 values hash to themselves. Other numbers hash from their IEEE-754 bits,
	* with a canonical representation for `NaN`.
	*
	* **Example** (Hashing numbers)
	*
	* ```ts import.meta.vitest
	* import { Hash } from "effect"
	*
	* Number.isInteger(Hash.number(42)) // => true
	* Number.isInteger(Hash.number(3.14)) // => true
	* Hash.number(NaN) === Hash.number(NaN) // => true
	* Hash.number(Infinity) === Hash.number(Infinity) // => true
	* Hash.number(100) === Hash.number(100) // => true
	* ```
	*
	* @stability stable
	* @category hashing
	* @since 2.0.0
	*/
	var number$1 = (n) => {
		const h = n | 0;
		if (h === n) return optimize(h);
		float64.setFloat64(0, n !== n ? NaN : n);
		return optimize(combine$1(float64.getInt32(0), float64.getInt32(4)));
	};
	/**
	* Computes a hash value for a string using the djb2 algorithm.
	*
	* **When to use**
	*
	* Use when you need a string field to contribute to a custom structural hash
	* implementation.
	*
	* **Details**
	*
	* This function implements a variation of the djb2 hash algorithm, which is
	* known for its good distribution properties and speed. It processes each
	* character of the string to produce a consistent hash value.
	*
	* **Example** (Hashing strings)
	*
	* ```ts import.meta.vitest
	* import { Hash } from "effect"
	*
	* Hash.string("hello") // => 181380007
	* Hash.string("world") // => 164394279
	* Hash.string("") // => 5381
	* Hash.string("test") === Hash.string("test") // => true
	* ```
	*
	* @stability stable
	* @category hashing
	* @since 2.0.0
	*/
	var string$1 = (str) => {
		let h = 5381, i = str.length;
		while (i) h = h * 33 ^ str.charCodeAt(--i);
		return optimize(h);
	};
	/**
	* Computes a hash value for an object using only the specified keys.
	*
	* **When to use**
	*
	* Use to hash an object by a selected set of property keys.
	*
	* **Details**
	*
	* This function allows you to hash an object by considering only specific keys,
	* which is useful when you want to create a hash based on a subset of an object's
	* properties.
	*
	* **Example** (Hashing selected object keys)
	*
	* ```ts import.meta.vitest
	* import { Hash } from "effect"
	*
	* const person = { name: "John", age: 30, city: "New York" }
	*
	* const hash1 = Hash.structureKeys(person, ["name", "age"])
	* const hash2 = Hash.structureKeys(person, ["name", "city"])
	*
	* hash1 // => -731887653
	* hash2 // => 148523102
	*
	* const person2 = { name: "John", age: 30, city: "Boston" }
	* const hash3 = Hash.structureKeys(person2, ["name", "age"])
	* hash1 === hash3 // => true
	* ```
	*
	* @stability stable
	* @category hashing
	* @since 2.0.0
	*/
	var structureKeys = (o, keys) => hashUnordered(12289, keys, (key) => combine$1(hash(key), hash(o[key])));
	/**
	* Computes a structural hash for an object using Effect's object key collection.
	*
	* **When to use**
	*
	* Use to hash an object from all structural keys collected by Effect.
	*
	* **Details**
	*
	* The hash is based on the object's structural keys and their values, including
	* symbol keys and relevant prototype keys for non-plain objects.
	*
	* **Example** (Hashing object structures)
	*
	* ```ts import.meta.vitest
	* import { Hash } from "effect"
	*
	* const obj1 = { name: "John", age: 30 }
	* const obj2 = { name: "Jane", age: 25 }
	* const obj3 = { name: "John", age: 30 }
	*
	* Hash.structure(obj1) // => -731887653
	* Hash.structure(obj2) // => -222100417
	* Hash.structure(obj3) // => -731887653
	* Hash.structure(obj1) === Hash.structure(obj3) // => true
	* ```
	*
	* @stability stable
	* @category hashing
	* @since 2.0.0
	*/
	var structure = (o) => structureKeys(o, getAllObjectKeys(o));
	var hashUnordered = (seed, iter, f) => {
		let h = seed;
		for (const element of iter) h ^= f(element);
		return optimize(h);
	};
	/**
	* Computes a hash value for an iterable by hashing all of its elements.
	*
	* **When to use**
	*
	* Use to hash the values yielded by an iterable with Effect hash semantics.
	*
	* **Details**
	*
	* Folds element hashes with {@link combine}, so order and length affect the
	* result.
	*
	* **Gotchas**
	*
	* A hash is not an equality proof. Distinct inputs can still share a hash.
	*
	* **Example** (Hashing arrays)
	*
	* ```ts import.meta.vitest
	* import { Hash } from "effect"
	*
	* const arr1 = [1, 2, 3]
	* const arr2 = [1, 2, 3]
	* const arr3 = [3, 2, 1]
	*
	* Hash.array(arr1) === Hash.array(arr2) // => true
	* Hash.array(arr1) === Hash.array(arr3) // => false
	* ```
	*
	* @see {@link hash} for the general-purpose hash dispatcher
	*
	* @stability stable
	* @category hashing
	* @since 2.0.0
	*/
	var array = (arr) => {
		let h = 6151;
		for (const element of arr) h = combine$1(h, hash(element));
		return optimize(h);
	};
	var hashIndexed = (arr) => {
		let h = 6151;
		for (let i = 0; i < arr.length; i++) h = combine$1(h, hash(arr[i]));
		return optimize(h);
	};
	var mapSeed = /*#__PURE__*/ string$1("Map");
	var setSeed = /*#__PURE__*/ string$1("Set");
	var hashMapEntry = ([k, v]) => combine$1(hash(k), hash(v));
	var hashSetElement = (element) => combine$1(setSeed, hash(element));
	var randomHashCache = /*#__PURE__*/ new WeakMap();
	var visitedObjects = /*#__PURE__*/ new WeakSet();
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Equal.js
	/**
	* Defines the unique string identifier for the `Equal` interface.
	*
	* **When to use**
	*
	* Use when you implement custom equality and need the computed property key for
	* the equality method.
	*
	* **Details**
	*
	* This is a pure constant with no allocation or side effects.
	*
	* **Example** (Implementing Equal on a class)
	*
	* ```ts import.meta.vitest
	* import { Equal, Hash } from "effect"
	*
	* class UserId implements Equal.Equal {
	*   constructor(readonly id: string) {}
	*
	*   [Equal.symbol](that: Equal.Equal): boolean {
	*     return that instanceof UserId && this.id === that.id
	*   }
	*
	*   [Hash.symbol](): number {
	*     return Hash.string(this.id)
	*   }
	* }
	*
	* Equal.equals(new UserId("1"), new UserId("1")) // => true
	* Equal.equals(new UserId("1"), new UserId("2")) // => false
	* ```
	*
	* @see {@link Equal} — the interface that uses this symbol
	* @see {@link isEqual} — type guard for `Equal` implementors
	* @stability stable
	* @category symbols
	* @since 2.0.0
	*/
	var symbol = "~effect/Equal";
	function equals$1() {
		if (arguments.length === 1) return (self) => compareBoth(self, arguments[0]);
		return compareBoth(arguments[0], arguments[1]);
	}
	function compareBoth(self, that) {
		if (self == null || that == null) return self === that;
		const selfType = typeof self;
		if (selfType !== "object" && selfType !== "function") return self === that || self !== self && that !== that;
		if (self === that) {
			if (pathLeft.length > 0 && !hashCache.has(self)) hash(self);
			return true;
		}
		if (selfType !== typeof that || byReferenceInstances.has(self) || byReferenceInstances.has(that)) return false;
		return compareObjects(self, that);
	}
	function compareObjects(self, that) {
		const depth = pathLeft.length;
		const prev = seen.get(self);
		if (prev === that) return true;
		let known;
		if (!depth || prev !== void 0) {
			known = results.get(self);
			const cached = known?.get(that);
			if (cached !== void 0) return cached;
		}
		let revisited = false;
		for (let i = depth; i-- > 0;) {
			const sameLeft = pathLeft[i] === self;
			if (sameLeft || pathRight[i] === that) {
				addBackEdge();
				if (sameLeft && pathRight[i] === that) return true;
				revisited = true;
			}
		}
		if (revisited && hash(self) !== hash(that)) return false;
		const seenBack = backEdges;
		pathLeft.push(self);
		pathRight.push(that);
		let result;
		try {
			result = compareStructure(self, that);
		} finally {
			pathLeft.pop();
			pathRight.pop();
			if (!depth) seen.clear();
		}
		if (seenBack !== backEdges) return result && hash(self) === hash(that);
		if (depth && prev === void 0) {
			if (result) seen.set(self, that);
		} else {
			if (!known) results.set(self, known = /* @__PURE__ */ new WeakMap());
			known.set(that, result);
		}
		return result;
	}
	var pathLeft = [];
	var pathRight = [];
	var seen = /*#__PURE__*/ new Map();
	var results = /*#__PURE__*/ new WeakMap();
	function compareStructure(self, that) {
		const selfHash = hashCache.get(self);
		if (selfHash !== void 0 && selfHash !== (hashCache.get(that) ?? selfHash)) return false;
		const kind = objectKind(self);
		if (kind === 1 || kind === 2) {
			if (objectKind(that) !== kind) return false;
			if (kind === 2) return self.toString() === that.toString();
			if (hash(self) !== hash(that)) return false;
			const a = self.getTime();
			const b = that.getTime();
			return a === b || a !== a && b !== b;
		}
		const bothEquals = isEqual(self);
		if (bothEquals !== isEqual(that) || typeof self === "function" && !bothEquals) return false;
		if ((bothEquals || isHash(self) || isHash(that)) && hash(self) !== hash(that)) return false;
		if (bothEquals) return self[symbol](that);
		if (kind !== objectKind(that)) return false;
		if (kind >= 7) {
			const selfBytes = toBytes(self, kind);
			const thatBytes = toBytes(that, kind);
			return selfBytes !== void 0 && thatBytes !== void 0 && compareTypedArrays(selfBytes, thatBytes);
		} else if (kind === 5) return compareArrays(self, that);
		else if (kind === 6) return self.byteLength === that.byteLength && compareTypedArrays(self, that);
		else if (kind === 3) return self.size === that.size && compareHashed(self, that, entryHash, equalEntries);
		else if (kind === 4) return self.size === that.size && compareHashed(self, that, hash, compareBoth);
		return compareRecords(self, that);
	}
	function compareArrays(self, that) {
		if (self.length !== that.length) return false;
		for (let i = 0; i < self.length; i++) if (!compareBoth(self[i], that[i])) return false;
		return true;
	}
	function compareTypedArrays(self, that) {
		if (self.length !== that.length) return false;
		for (let i = 0; i < self.length; i++) if (self[i] !== that[i]) return false;
		return true;
	}
	function compareRecords(self, that) {
		const selfKeys = getAllObjectKeys(self);
		const thatKeys = getAllObjectKeys(that);
		const thatIsSet = thatKeys instanceof Set;
		if ((selfKeys instanceof Set ? selfKeys.size : selfKeys.length) !== (thatIsSet ? thatKeys.size : thatKeys.length)) return false;
		for (const key of selfKeys) if (!(thatIsSet ? thatKeys.has(key) : Object.hasOwn(that, key)) || !compareBoth(self[key], that[key])) return false;
		return true;
	}
	function compareHashed(self, that, hashOf, equivalent) {
		const groups = /* @__PURE__ */ new Map();
		let remaining = 0;
		for (const item of that) {
			const h = hashOf(item);
			const group = groups.get(h);
			if (group) group.push(item);
			else groups.set(h, [item]);
			remaining++;
		}
		outer: for (const item of self) {
			const group = groups.get(hashOf(item));
			if (group) {
				for (let i = 0; i < group.length; i++) if (equivalent(item, group[i])) {
					group[i] = group[group.length - 1];
					group.pop();
					remaining--;
					continue outer;
				}
			}
			return false;
		}
		return remaining === 0;
	}
	var entryHash = (entry) => hash(entry[0]);
	var equalEntries = (self, that) => compareBoth(self[0], that[0]) && compareBoth(self[1], that[1]);
	/**
	* Checks whether a value implements the {@link Equal} interface.
	*
	* **When to use**
	*
	* Use when you need generic utility code to distinguish `Equal` implementors
	* from plain values before calling `[Equal.symbol]` directly.
	*
	* **Details**
	*
	* - Pure function, no side effects.
	* - Returns `true` if and only if `u` has a function keyed by {@link symbol}.
	*   Data that merely carries the key, such as parsed JSON, is not `Equal`.
	* - Acts as a TypeScript type guard, narrowing the input to {@link Equal}.
	*
	* **Example** (Checking Equal values)
	*
	* ```ts import.meta.vitest
	* import { Equal, Hash } from "effect"
	*
	* class Token implements Equal.Equal {
	*   constructor(readonly value: string) {}
	*   [Equal.symbol](that: Equal.Equal): boolean {
	*     return that instanceof Token && this.value === that.value
	*   }
	*   [Hash.symbol](): number {
	*     return Hash.string(this.value)
	*   }
	* }
	*
	* Equal.isEqual(new Token("abc")) // => true
	* Equal.isEqual({ x: 1 }) // => false
	* Equal.isEqual(42) // => false
	* ```
	*
	* @see {@link Equal} — the interface being checked
	* @see {@link symbol} — the property key that signals `Equal` support
	* @stability stable
	* @category guards
	* @since 2.0.0
	*/
	var isEqual = (u) => hasProperty$1(u, "~effect/Equal") && typeof u["~effect/Equal"] === "function";
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/record.js
	/**
	* Lists own enumerable string and symbol keys without reading property values.
	* Use this when discovering struct fields; explicitly selected fields are read
	* independently of their enumerability.
	*
	* @internal
	*/
	function ownEnumerableKeys(self) {
		const keys = Object.keys(self);
		for (const key of Object.getOwnPropertySymbols(self)) if (Object.prototype.propertyIsEnumerable.call(self, key)) keys.push(key);
		return keys;
	}
	/** @internal */
	function assignProperty(self, key, value) {
		if (key === "__proto__") Object.defineProperty(self, key, {
			value,
			writable: true,
			enumerable: true,
			configurable: true
		});
		else self[key] = value;
	}
	/** @internal */
	function assignProperties(self, source) {
		if (!Object.hasOwn(source, "__proto__")) {
			Object.assign(self, source);
			return;
		}
		for (const key of ownEnumerableKeys(source)) assignProperty(self, key, source[key]);
	}
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Predicate.js
	/**
	* Defines runtime checks for values.
	*
	* A `Predicate<A>` returns `true` or `false` for an `A`. A
	* `Refinement<A, B>` is a predicate that also narrows the TypeScript type when
	* it succeeds. This module includes guards for common JavaScript values,
	* property and tag checks, tuple and struct checks, boolean combinators, and
	* helpers for composing predicates and refinements.
	*
	* @stability stable
	* @since 2.0.0
	*/
	/**
	* Checks whether a value is a `string`.
	*
	* **When to use**
	*
	* Use when you need a `Predicate` guard to narrow an `unknown` value to a
	* string.
	*
	* **Details**
	*
	* Uses `typeof input === "string"`.
	*
	* **Example** (Guarding strings)
	*
	* ```ts import.meta.vitest
	* import { Predicate } from "effect"
	*
	* const data: unknown = "hi"
	*
	* if (Predicate.isString(data)) {
	*   data.toUpperCase() // => "HI"
	* }
	* ```
	*
	* @see {@link isNumber}
	* @see {@link isBoolean}
	* @see {@link Refinement}
	* @stability stable
	* @category guards
	* @since 2.0.0
	*/
	function isString$1(input) {
		return typeof input === "string";
	}
	/**
	* Checks whether a value is a `number`.
	*
	* **When to use**
	*
	* Use when you need a `Predicate` guard to narrow an `unknown` value to a
	* number.
	*
	* **Details**
	*
	* Uses `typeof input === "number"` and does not exclude `NaN` or `Infinity`.
	*
	* **Example** (Guarding numbers)
	*
	* ```ts import.meta.vitest
	* import { Predicate } from "effect"
	*
	* const data: unknown = 42
	*
	* if (Predicate.isNumber(data)) {
	*   data + 1 // => 43
	* }
	* ```
	*
	* @see {@link isBigInt}
	* @see {@link isString}
	* @stability stable
	* @category guards
	* @since 2.0.0
	*/
	function isNumber(input) {
		return typeof input === "number";
	}
	/**
	* Checks whether a value is a `function`.
	*
	* **When to use**
	*
	* Use when you need a `Predicate` guard to narrow an `unknown` value to a
	* callable function.
	*
	* **Details**
	*
	* Uses `typeof input === "function"`.
	*
	* **Example** (Guarding functions)
	*
	* ```ts import.meta.vitest
	* import { Predicate } from "effect"
	*
	* const data: unknown = () => 1
	*
	* if (Predicate.isFunction(data)) {
	*   data() // => 1
	* }
	* ```
	*
	* @see {@link isObjectKeyword}
	* @stability stable
	* @category guards
	* @since 2.0.0
	*/
	function isFunction(input) {
		return typeof input === "function";
	}
	/**
	* Checks whether a value is not `null` and not `undefined`.
	*
	* **When to use**
	*
	* Use when you need a `Predicate` refinement that filters out nullish values
	* but keeps other falsy ones.
	*
	* **Details**
	*
	* Uses `input != null`.
	*
	* **Example** (Filtering non-nullish values)
	*
	* ```ts import.meta.vitest
	* import { Predicate } from "effect"
	*
	* const values = [0, null, "", undefined]
	* const present = values.filter(Predicate.isNotNullish) // => [0, ""]
	* ```
	*
	* @see {@link isNullish}
	* @see {@link isNotNull}
	* @see {@link isNotUndefined}
	* @stability stable
	* @category guards
	* @since 4.0.0
	*/
	function isNotNullish(input) {
		return input != null;
	}
	/**
	* Type guard that always returns `true`.
	*
	* **When to use**
	*
	* Use when you need a `Predicate` that always accepts, e.g. as a placeholder.
	*
	* **Example** (Matching every value)
	*
	* ```ts import.meta.vitest
	* import { Predicate } from "effect"
	*
	* Predicate.isUnknown(123) // => true
	* ```
	*
	* @see {@link isNever}
	* @stability stable
	* @category guards
	* @since 2.0.0
	*/
	function isUnknown(_) {
		return true;
	}
	/**
	* Checks whether a value is an `object` in the JavaScript sense (objects, arrays, functions).
	*
	* **When to use**
	*
	* Use when you need a `Predicate` guard that accepts arrays and functions as
	* well as objects.
	*
	* **Details**
	*
	* Returns `true` for arrays and functions, and `false` for `null`.
	*
	* **Example** (Checking object keywords)
	*
	* ```ts import.meta.vitest
	* import { Predicate } from "effect"
	*
	* Predicate.isObjectKeyword(() => 1) // => true
	* Predicate.isObjectKeyword(null) // => false
	* ```
	*
	* @see {@link isObject}
	* @see {@link isObjectOrArray}
	* @stability stable
	* @category guards
	* @since 4.0.0
	*/
	function isObjectKeyword(input) {
		return typeof input === "object" && input !== null || isFunction(input);
	}
	/**
	* Checks whether a value has a given property key.
	*
	* **When to use**
	*
	* Use when you need a `Predicate` guard for property access on `unknown`
	* values with a simple structural object check.
	*
	* **Details**
	*
	* Uses the `in` operator and `isObjectKeyword`. This does not check property
	* value types.
	*
	* **Example** (Guarding object properties)
	*
	* ```ts import.meta.vitest
	* import { Predicate } from "effect"
	*
	* const hasName = Predicate.hasProperty("name")
	* const data: unknown = { name: "Ada" }
	*
	* if (hasName(data)) {
	*   data.name // => "Ada"
	* }
	* ```
	*
	* @see {@link isTagged}
	* @see {@link isObjectKeyword}
	* @stability stable
	* @category guards
	* @since 2.0.0
	*/
	var hasProperty = /*#__PURE__*/ dual(2, hasProperty$1);
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Redactable.js
	/**
	* Defines the symbol used to identify objects that implement the {@link Redactable}
	* protocol.
	*
	* **When to use**
	*
	* Use as the property key when implementing the `Redactable` protocol.
	*
	* **Details**
	*
	* Add a method under this key to make an object redactable. The method receives
	* the current `Context` and must return the replacement value. The symbol is
	* registered globally via `Symbol.for("~effect/Redactable")`, so it is
	* identical across multiple copies of the library at runtime.
	*
	* **Example** (Masking an API key)
	*
	* ```ts import.meta.vitest
	* import { Context, Redactable } from "effect"
	*
	* class ApiKey {
	*   constructor(readonly raw: string) {}
	*
	*   [Redactable.symbolRedactable](_ctx: Context.Context<never>) {
	*     return this.raw.slice(0, 4) + "..."
	*   }
	* }
	*
	* Redactable.redact(new ApiKey("secret-key")) // => "secr..."
	* ```
	*
	* @see {@link Redactable} for the interface this symbol belongs to
	* @see {@link isRedactable} to check whether a value has this symbol
	* @stability stable
	* @category symbols
	* @since 3.10.0
	*/
	var symbolRedactable = /*#__PURE__*/ Symbol.for("~effect/Redactable");
	/**
	* Type guard that checks whether a value implements the {@link Redactable}
	* interface.
	*
	* **When to use**
	*
	* Use to narrow an unknown value before calling redaction-specific helpers.
	*
	* @see {@link Redactable} for the interface being checked
	* @see {@link redact} to apply redaction if the value is redactable
	* @stability stable
	* @category guards
	* @since 3.10.0
	*/
	var isRedactable = (u) => hasProperty(u, symbolRedactable);
	/**
	* Returns a redacted value if it implements {@link Redactable}, otherwise returns it
	* unchanged.
	*
	* **When to use**
	*
	* Use as the general-purpose entry point for redaction when the input may
	* or may not implement the redaction protocol.
	*
	* **Details**
	*
	* This function calls {@link isRedactable} and, when it returns `true`,
	* delegates to {@link getRedacted}.
	*
	* **Gotchas**
	*
	* Redaction is not recursive. Nested redactable values inside the returned
	* object are not automatically redacted.
	*
	* @see {@link isRedactable} to check before redacting
	* @see {@link getRedacted} for the lower-level variant for known redactables
	* @stability stable
	* @category destructors
	* @since 3.10.0
	*/
	function redact$2(u) {
		if (isRedactable(u)) return getRedacted(u);
		return u;
	}
	/**
	* Returns the result of calling `[symbolRedactable]` on a value that is
	* already known to be {@link Redactable}.
	*
	* **When to use**
	*
	* Use when you need to read the redacted representation from a value already
	* verified as `Redactable`.
	*
	* **Details**
	*
	* This function reads the current fiber's `Context` from the global fiber
	* reference and passes it to the redaction method.
	*
	* **Gotchas**
	*
	* If no fiber is active, an empty `Context` is passed to the redaction method.
	*
	* @see {@link redact} for the higher-level variant that handles non-redactable values
	* @see {@link isRedactable} for the type guard to verify before calling this
	* @stability stable
	* @category destructors
	* @since 4.0.0
	*/
	function getRedacted(redactable) {
		return redactable[symbolRedactable](globalThis["~effect/Fiber/currentFiber"]?.context ?? emptyContext$1);
	}
	/** @internal */
	var currentFiberTypeId = "~effect/Fiber/currentFiber";
	var emptyMap = /*#__PURE__*/ new Map();
	var emptyContext$1 = {
		"~effect/Context": {},
		base: emptyMap,
		depth: 0,
		mapUnsafe: emptyMap,
		pipe() {
			return pipeArguments(this, arguments);
		}
	};
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Formatter.js
	/**
	* Formats JavaScript values into readable strings.
	*
	* `format` is intended for logs, diagnostics, and error messages. It handles
	* primitives, objects, arrays, dates, regular expressions, maps, sets, class
	* instances, errors, circular references, and redactable values. `formatJson`
	* wraps JSON formatting with redaction and circular-reference handling, and the
	* module also includes helpers for property keys, paths, and dates.
	*
	* @stability stable
	* @since 4.0.0
	*/
	/**
	* Converts any JavaScript value into a human-readable string.
	*
	* **When to use**
	*
	* Use when you need to format arbitrary JavaScript values for debugging,
	* logging, or error messages.
	*
	* **Details**
	*
	* - Output is **not** valid JSON; use {@link formatJson} when you need
	*   parseable JSON.
	* - Handles `BigInt`, `Symbol`, `Set`, `Map`, `Date`, `RegExp`, and class
	*   instances that `JSON.stringify` cannot represent.
	* - Circular references are shown as `"[Circular]"` instead of throwing.
	* - Failures while inspecting a value are rendered as diagnostic placeholders instead of throwing.
	* - Primitives: stringified naturally (`null`, `undefined`, `123`, `true`).
	*   Strings are JSON-quoted.
	* - Objects with a custom `toString` (not `Object.prototype.toString`):
	*   `toString()` is called unless `ignoreToString` is `true`.
	* - Errors with a `cause`: formatted as `"<message> (cause: <cause>)"`.
	* - Iterables (`Set`, `Map`, etc.): formatted as
	*   `ClassName([...elements])`.
	* - Class instances: wrapped as `ClassName({...})`.
	* - When listing object properties, includes own string and symbol keys,
	*   including non-enumerable ones. Inherited properties are not listed.
	* - `Redactable` values are automatically redacted.
	* - Arrays/objects with 0–1 entries are inline; larger ones are
	*   pretty-printed when `space` is set.
	* - `space` — indentation unit (number of spaces, or a string like
	*   `"\t"`). Defaults to `0` (compact).
	* - `ignoreToString` — skip calling `toString()`. Defaults to `false`.
	*
	* **Example** (Formatting compact output)
	*
	* ```ts import.meta.vitest
	* import { Formatter } from "effect"
	*
	* Formatter.format({ a: 1, b: [2, 3] }) // => "{\"a\":1,\"b\":[2,3]}"
	* ```
	*
	* **Example** (Pretty-printed output)
	*
	* ```ts import.meta.vitest
	* import { Formatter } from "effect"
	*
	* const output = Formatter.format({ a: 1, b: [2, 3] }, { space: 2 })
	* output // => "{\n  \"a\": 1,\n  \"b\": [\n    2,\n    3\n  ]\n}"
	* ```
	*
	* **Example** (Handling circular references)
	*
	* ```ts import.meta.vitest
	* import { Formatter } from "effect"
	*
	* const obj: any = { name: "loop" }
	* obj.self = obj
	* Formatter.format(obj) // => "{\"name\":\"loop\",\"self\":[Circular]}"
	* ```
	*
	* @see {@link formatJson}
	* @see {@link Formatter}
	* @stability stable
	* @category formatting
	* @since 2.0.0
	*/
	function format$1(input, options) {
		const space = options?.space ?? 0;
		const ancestors = /* @__PURE__ */ new WeakSet();
		const gap = !space ? "" : typeof space === "number" ? " ".repeat(space) : space;
		const ind = (d) => gap.repeat(d);
		const wrap = (v, body) => {
			const ctor = v?.constructor;
			return ctor && ctor !== Object.prototype.constructor && ctor.name ? `${ctor.name}(${body})` : body;
		};
		const ownKeys = (o) => {
			try {
				return Reflect.ownKeys(o);
			} catch {
				return ["[ownKeys threw]"];
			}
		};
		function recur(v, d = 0) {
			try {
				return recurUnsafe(v, d);
			} catch {
				if (typeof v === "object" && v !== null || typeof v === "function") ancestors.delete(v);
				return "[inspection threw]";
			}
		}
		function recurUnsafe(v, d = 0) {
			if (typeof v === "string") return JSON.stringify(v);
			if (typeof v === "number" || v == null || typeof v === "boolean" || typeof v === "symbol") return String(v);
			if (typeof v === "bigint") return String(v) + "n";
			if (typeof v === "object" || typeof v === "function") {
				if (ancestors.has(v)) return CIRCULAR;
				ancestors.add(v);
				let output;
				if (symbolRedactable in v) output = recur(getRedacted(v), d);
				else if (Array.isArray(v)) output = !gap || v.length <= 1 ? `[${v.map((x) => recur(x, d)).join(",")}]` : `[\n${ind(d + 1)}${v.map((x) => recur(x, d + 1)).join(",\n" + ind(d + 1))}\n${ind(d)}]`;
				else if (v instanceof Date) output = formatDate(v);
				else if (!options?.ignoreToString && hasProperty$1(v, "toString") && typeof v["toString"] === "function" && v["toString"] !== Object.prototype.toString && v["toString"] !== Array.prototype.toString) {
					const s = safeToString(v);
					output = v instanceof Error && v.cause !== void 0 ? `${s} (cause: ${recur(v.cause, d)})` : s;
				} else if (Symbol.iterator in v) output = `${v.constructor.name}(${recur(Array.from(v), d)})`;
				else {
					const keys = ownKeys(v);
					if (!gap || keys.length <= 1) {
						const body = `{${keys.map((k) => `${formatPropertyKey(k)}:${recur(safeGet(v, k), d)}`).join(",")}}`;
						output = wrap(v, body);
					} else {
						const body = `{\n${keys.map((k) => `${ind(d + 1)}${formatPropertyKey(k)}: ${recur(safeGet(v, k), d + 1)}`).join(",\n")}\n${ind(d)}}`;
						output = wrap(v, body);
					}
				}
				ancestors.delete(v);
				return output;
			}
			return String(v);
		}
		return recur(input, 0);
	}
	var CIRCULAR = "[Circular]";
	/**
	* @internal
	*/
	function formatPropertyKey(name) {
		return typeof name === "string" ? JSON.stringify(name) : String(name);
	}
	/**
	* Formats a `Date` as an ISO 8601 string, returning `"Invalid Date"` for
	* invalid dates instead of throwing.
	*
	* @internal
	*/
	function formatDate(date) {
		try {
			return date.toISOString();
		} catch {
			return "Invalid Date";
		}
	}
	function safeToString(input) {
		try {
			const s = input.toString();
			return typeof s === "string" ? s : String(s);
		} catch {
			return "[toString threw]";
		}
	}
	function safeGet(input, key) {
		try {
			return input[key];
		} catch {
			return "[property access threw]";
		}
	}
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Inspectable.js
	/**
	* Controls how values appear in logs and debugging output.
	*
	* Effect data types use `Inspectable` to provide stable string, JSON, and
	* Node.js inspection output. This keeps custom values readable in logs, REPLs,
	* test failures, and diagnostics. This module defines the Node inspect symbol,
	* the `Inspectable` interface, safe conversion helpers, and shared prototype or
	* class implementations for custom values.
	*
	* @stability stable
	* @since 2.0.0
	*/
	/**
	* Defines the symbol used by Node.js for custom object inspection.
	*
	* **When to use**
	*
	* Use to implement Node.js custom inspection for a value.
	*
	* **Details**
	*
	* This symbol is recognized by Node.js's `util.inspect()` function and the REPL
	* for custom object representation. When an object has a method with this symbol,
	* it will be called to determine how the object should be displayed.
	*
	* **Example** (Defining custom Node inspection)
	*
	* ```ts import.meta.vitest
	* import { Inspectable } from "effect"
	*
	* class CustomObject {
	*   constructor(private value: string) {}
	*
	*   [Inspectable.NodeInspectSymbol]() {
	*     return `CustomObject(${this.value})`
	*   }
	* }
	*
	* const obj = new CustomObject("hello")
	* obj[Inspectable.NodeInspectSymbol]() // => "CustomObject(hello)"
	* ```
	*
	* @stability stable
	* @category symbols
	* @since 2.0.0
	*/
	var NodeInspectSymbol = /*#__PURE__*/ Symbol.for("nodejs.util.inspect.custom");
	/**
	* Converts a value to its structured inspection representation.
	*
	* **When to use**
	*
	* Use when you need the structured representation of an inspectable value
	* without risking unhandled errors.
	*
	* **Details**
	*
	* This function applies redaction before extracting data from objects that
	* implement `toJSON`, recursively processes arrays, and handles errors
	* gracefully. Plain objects are returned unchanged, so the result is not
	* guaranteed to be accepted by `JSON.stringify`; it may still contain values
	* such as `BigInt`, functions, or circular references.
	*
	* @see {@link toStringUnknown} for converting unknown values to strings
	*
	* @stability stable
	* @category converting
	* @since 4.0.0
	*/
	var toJson = (input) => {
		try {
			input = redact$2(input);
			if (hasProperty(input, "toJSON") && isFunction(input["toJSON"]) && input["toJSON"].length === 0) return input.toJSON();
			else if (Array.isArray(input)) return input.map(toJson);
			return input;
		} catch {
			return "[toJSON threw]";
		}
	};
	/**
	* A base prototype object that implements the {@link Inspectable} interface.
	*
	* **When to use**
	*
	* Use as a prototype for plain objects that should share standard inspectable behavior.
	*
	* **Details**
	*
	* This object provides default implementations for the {@link Inspectable} methods.
	* It can be used as a prototype for objects that want to be inspectable,
	* or as a mixin to add inspection capabilities to existing objects.
	*
	* **Example** (Using the base inspectable prototype)
	*
	* ```ts import.meta.vitest
	* import { Inspectable } from "effect"
	*
	* // Use as prototype
	* const myObject = Object.create(Inspectable.BaseProto)
	* myObject.name = "example"
	* myObject.value = 42
	*
	* myObject.toString() // => "\"[toJSON threw]\""
	*
	* // Or extend in a constructor
	* function MyClass(this: any, name: string) {
	*   this.name = name
	* }
	* MyClass.prototype = Object.create(Inspectable.BaseProto)
	* MyClass.prototype.constructor = MyClass
	* ```
	*
	* @stability stable
	* @category prototypes
	* @since 2.0.0
	*/
	var BaseProto = {
		toJSON() {
			return toJson(this);
		},
		[NodeInspectSymbol]() {
			return this.toJSON();
		},
		toString() {
			return format$1(this.toJSON());
		}
	};
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/stackTraceLimit.js
	/**
	* Check if `Error.stackTraceLimit` is writable.
	* Returns `false` if the property is frozen, non-writable, or `Error` is non-extensible.
	*
	* @internal
	*/
	var isStackTraceLimitWritable = () => {
		const desc = Object.getOwnPropertyDescriptor(Error, "stackTraceLimit");
		if (desc === void 0) return Object.isExtensible(Error);
		return Object.hasOwn(desc, "writable") ? desc.writable === true : desc.set !== void 0;
	};
	var canWriteStackTraceLimit = /*#__PURE__*/ isStackTraceLimitWritable();
	/**
	* Get the current `Error.stackTraceLimit` value.
	* Returns `undefined` if the property doesn't exist.
	*
	* @internal
	*/
	var getStackTraceLimit = () => Error.stackTraceLimit;
	/**
	* Safely set `Error.stackTraceLimit` if possible, otherwise no-op.
	*
	* Accepts `undefined` so a value read via {@link getStackTraceLimit} can be
	* restored faithfully.
	*
	* @internal
	*/
	var setStackTraceLimit = (value) => {
		if (canWriteStackTraceLimit) Error.stackTraceLimit = value;
	};
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Utils.js
	/**
	* Yields its wrapped value exactly once, then completes with the value sent
	* back in.
	*
	* **When to use**
	*
	* Use to implement `[Symbol.iterator]()` on Effect-like types so they can be
	* `yield*`-ed inside generator functions, such as `Effect.gen` and
	* `Option.gen`.
	*
	* **Details**
	*
	* The first call to `next()` returns a fresh `{ value: self, done: false }`.
	* Every subsequent call returns `{ value: a, done: true }` where `a` is the
	* argument passed to `next()`. To keep `yield*` cheap, the completion result
	* is the iterator itself rather than a new object, so only the iterator and
	* the single yielded result are allocated per `yield*`.
	*
	* **Example** (Yielding a wrapped value in a generator)
	*
	* ```ts import.meta.vitest
	* import { Utils } from "effect"
	*
	* const gen = new Utils.SingleShotGen<string, number>("hello")
	*
	* gen.next(0).value // => "hello"
	*
	* gen.next(42).value // => 42
	* ```
	*
	* @see {@link Gen} for the type-level signature that relies on `SingleShotGen`
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var SingleShotGen = class {
		constructor(self) {
			this.value = self;
			this.done = false;
		}
		/**
		* Yields the stored value once, then completes with the value sent back in.
		*
		* **When to use**
		*
		* Use to advance a `SingleShotGen` through its single yield and completion
		* step.
		*
		* @since 2.0.0
		*/
		next(a) {
			if (this.done) {
				this.value = a;
				return this;
			}
			this.done = true;
			return {
				value: this.value,
				done: false
			};
		}
	};
	var pickInternalCall = () => {
		const InternalTypeId = "~effect/Utils/internal";
		const standard = { [InternalTypeId]: (body) => {
			return body();
		} };
		const forced = { [InternalTypeId]: (body) => {
			try {
				return body();
			} finally {}
		} };
		const limit = getStackTraceLimit();
		if (limit === 0) return forced[InternalTypeId];
		setStackTraceLimit(2);
		const error = standard[InternalTypeId](() => /* @__PURE__ */ new Error());
		setStackTraceLimit(limit);
		return error.stack?.includes(InternalTypeId) === true ? standard[InternalTypeId] : forced[InternalTypeId];
	};
	/** @internal */
	var internalCall = /*#__PURE__*/ pickInternalCall();
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/core.js
	/** @internal */
	var EffectTypeId = `~effect/Effect`;
	/** @internal */
	var ExitTypeId = `~effect/Exit`;
	var effectVariance = {
		_A: identity,
		_E: identity,
		_R: identity
	};
	/** @internal */
	var identifier = `${EffectTypeId}/identifier`;
	/** @internal */
	var args = `${EffectTypeId}/args`;
	/** @internal */
	var evaluate = `${EffectTypeId}/evaluate`;
	/** @internal */
	var contA = `${EffectTypeId}/successCont`;
	/** @internal */
	var contE = `${EffectTypeId}/failureCont`;
	/** @internal */
	var contAll = `${EffectTypeId}/ensureCont`;
	/** @internal */
	var Yield = /*#__PURE__*/ Symbol.for("effect/Effect/Yield");
	/** @internal */
	var PipeInspectableProto = {
		pipe() {
			return pipeArguments(this, arguments);
		},
		toJSON() {
			return { ...this };
		},
		toString() {
			return format$1(this.toJSON(), {
				ignoreToString: true,
				space: 2
			});
		},
		[NodeInspectSymbol]() {
			return this.toJSON();
		}
	};
	/** @internal */
	var EffectProto = {
		[EffectTypeId]: effectVariance,
		...PipeInspectableProto,
		[Symbol.iterator]() {
			return new SingleShotGen(this);
		}
	};
	/** @internal */
	var isExit = (u) => hasProperty$1(u, ExitTypeId);
	/** @internal */
	var CauseTypeId = "~effect/Cause";
	/** @internal */
	var CauseReasonTypeId = "~effect/Cause/Reason";
	/** @internal */
	var isCause = (self) => hasProperty$1(self, CauseTypeId);
	/** @internal */
	var CauseImpl = class {
		constructor(failures) {
			this[CauseTypeId] = CauseTypeId;
			this.reasons = failures;
		}
		pipe() {
			return pipeArguments(this, arguments);
		}
		toJSON() {
			return {
				_id: "Cause",
				reasons: this.reasons.map((f) => f.toJSON())
			};
		}
		toString() {
			return `Cause(${format$1(this.reasons)})`;
		}
		[NodeInspectSymbol]() {
			return this.toJSON();
		}
		[symbol](that) {
			return isCause(that) && this.reasons.length === that.reasons.length && this.reasons.every((e, i) => equals$1(e, that.reasons[i]));
		}
		[symbol$1]() {
			return array(this.reasons);
		}
	};
	var annotationsMap = /*#__PURE__*/ new WeakMap();
	var annotateReasonMap = (reason, annotations, options) => {
		if (annotations.size === 0) return reason;
		const overwrite = options?.overwrite === true;
		const newAnnotations = new Map(reason.annotations);
		for (const [key, value] of annotations) if (overwrite || !newAnnotations.has(key)) newAnnotations.set(key, value);
		if (!overwrite && newAnnotations.size === reason.annotations.size) return reason;
		const self = Object.assign(Object.create(Object.getPrototypeOf(reason)), reason);
		self.annotations = newAnnotations;
		return self;
	};
	/** @internal */
	var ReasonBase = class {
		constructor(_tag, annotations, originalError) {
			if (annotations !== constEmptyAnnotations && typeof originalError === "object" && originalError !== null && annotations.size > 0) {
				const prevAnnotations = annotationsMap.get(originalError);
				if (prevAnnotations) annotations = new Map([...prevAnnotations, ...annotations]);
				annotationsMap.set(originalError, annotations);
			}
			this[CauseReasonTypeId] = CauseReasonTypeId;
			this.annotations = annotations;
			this._tag = _tag;
		}
		annotate(annotations, options) {
			return annotateReasonMap(this, annotations.mapUnsafe, options);
		}
		pipe() {
			return pipeArguments(this, arguments);
		}
		[NodeInspectSymbol]() {
			return this.toString();
		}
	};
	/** @internal */
	var constEmptyAnnotations = /*#__PURE__*/ new Map();
	/** @internal */
	var Fail = class extends ReasonBase {
		constructor(error, annotations = constEmptyAnnotations) {
			super("Fail", annotations, error);
			this.error = error;
		}
		toString() {
			return `Fail(${format$1(this.error)})`;
		}
		toJSON() {
			return {
				_tag: "Fail",
				error: this.error
			};
		}
		[symbol](that) {
			return isFailReason$1(that) && equals$1(this.error, that.error) && equals$1(this.annotations, that.annotations);
		}
		[symbol$1]() {
			const error = hash(this.error);
			return combine$1(combine$1(hash(this.annotations), error), string$1(this._tag));
		}
	};
	/** @internal */
	var causeFromReasons = (reasons) => new CauseImpl(reasons);
	var dedupeReasons = (self, that) => {
		const buckets = /* @__PURE__ */ new Map();
		const out = [];
		for (const reason of self.concat(that)) {
			const hash$2 = hash(reason);
			const bucket = buckets.get(hash$2);
			if (bucket === void 0) buckets.set(hash$2, [reason]);
			else if (bucket.some((previous) => equals$1(previous, reason))) continue;
			else bucket.push(reason);
			out.push(reason);
		}
		return out;
	};
	/** @internal */
	var causeCombine = /*#__PURE__*/ dual(2, (self, that) => {
		if (self.reasons.length === 0) return that;
		else if (that.reasons.length === 0) return self;
		const reasons = dedupeReasons(self.reasons, that.reasons);
		return reasons.length === self.reasons.length && reasons.every((reason, i) => reason === self.reasons[i]) ? self : new CauseImpl(reasons);
	});
	/**
	* Appends the interrupts from `interrupts` that `self` does not contain yet.
	* Unlike `causeCombine`, it never calls hash or equality methods, which can be
	* user-defined, random, or throwing.
	*
	* @internal
	*/
	var causeAddInterrupts = (self, interrupts) => {
		const reasons = self.reasons.slice();
		for (const reason of interrupts.reasons) if (isInterruptReason(reason) && !reasons.some((r) => isInterruptReason(r) && r.fiberId === reason.fiberId && r.annotations === reason.annotations)) reasons.push(reason);
		return reasons.length === self.reasons.length ? self : new CauseImpl(reasons);
	};
	/** @internal */
	var causeFail = (error) => new CauseImpl([new Fail(error)]);
	/** @internal */
	var Die = class extends ReasonBase {
		constructor(defect, annotations = constEmptyAnnotations) {
			super("Die", annotations, defect);
			this.defect = defect;
		}
		toString() {
			return `Die(${format$1(this.defect)})`;
		}
		toJSON() {
			return {
				_tag: "Die",
				defect: this.defect
			};
		}
		[symbol](that) {
			return isDieReason(that) && equals$1(this.defect, that.defect) && equals$1(this.annotations, that.annotations);
		}
		[symbol$1]() {
			const defect = hash(this.defect);
			return combine$1(combine$1(hash(this.annotations), defect), string$1(this._tag));
		}
	};
	/** @internal */
	var causeDie = (defect) => new CauseImpl([new Die(defect)]);
	/**
	* Data-first `causeAnnotate` taking a plain annotation map, so the fiber
	* runtime does not pull in `Function.dual` or wrap maps in a `Context`.
	*
	* @internal
	*/
	var causeAnnotateMap = (self, annotations, options) => {
		if (annotations.size === 0) return self;
		return new CauseImpl(self.reasons.map((f) => annotateReasonMap(f, annotations, options)));
	};
	/** @internal */
	var isFailReason$1 = (self) => self._tag === "Fail";
	/** @internal */
	var isDieReason = (self) => self._tag === "Die";
	/** @internal */
	var isInterruptReason = (self) => self._tag === "Interrupt";
	function defaultEvaluate(_fiber) {
		return exitDie(`Effect.evaluate: Not implemented`);
	}
	/** @internal */
	var makePrimitiveProto = (options) => ({
		...EffectProto,
		toJSON() {
			return {
				_id: "Effect",
				op: this[identifier],
				..."~effect/Effect/args" in this ? { args: this[args] } : void 0
			};
		},
		[identifier]: options.op,
		[evaluate]: options["~effect/Effect/evaluate"] ?? defaultEvaluate,
		[contA]: options[contA],
		[contE]: options[contE],
		[contAll]: options[contAll]
	});
	/** @internal */
	var makePrimitive = (options) => {
		const Proto = makePrimitiveProto(options);
		const PrimitiveImpl = function(value) {
			this[args] = value;
		};
		PrimitiveImpl.prototype = Proto;
		return function(value) {
			return new PrimitiveImpl(value);
		};
	};
	/** @internal */
	var makeExit = (options) => {
		const opHash = string$1(options.op);
		const Proto = {
			[ExitTypeId]: ExitTypeId,
			_tag: options.op,
			get [options.prop]() {
				return this[args];
			},
			...EffectProto,
			[identifier]: options.op,
			[evaluate]: options[evaluate],
			toString() {
				return `${options.op}(${format$1(this[args])})`;
			},
			toJSON() {
				return {
					_id: "Exit",
					_tag: options.op,
					[options.prop]: this[args]
				};
			},
			[symbol](that) {
				return isExit(that) && that._tag === this._tag && equals$1(this["~effect/Effect/args"], that["~effect/Effect/args"]);
			},
			[symbol$1]() {
				return combine$1(opHash, hash(this[args]));
			}
		};
		const ExitPrimitive = function(value) {
			this[args] = value;
		};
		ExitPrimitive.prototype = Proto;
		return function(value) {
			return new ExitPrimitive(value);
		};
	};
	/** @internal */
	var exitSucceed = /*#__PURE__*/ makeExit({
		op: "Success",
		prop: "value",
		[evaluate](fiber) {
			const cont = fiber.getCont(contA);
			return cont ? cont[contA](this[args], fiber, this) : fiber.yieldWith(this);
		}
	});
	/** @internal */
	var StackTraceKey = "effect/Cause/StackTrace";
	/** @internal */
	var InterruptorStackTrace = { key: "effect/Cause/InterruptorStackTrace" };
	var needsStackFrame = (cause) => {
		for (let i = 0; i < cause.reasons.length; i++) if (!cause.reasons[i].annotations.has("effect/Cause/StackTrace")) return true;
		return false;
	};
	/** @internal */
	var exitFailCause = /*#__PURE__*/ makeExit({
		op: "Failure",
		prop: "cause",
		[evaluate](fiber) {
			let cause = this[args];
			let annotated = false;
			if (fiber.cache.stackFrame && needsStackFrame(cause)) {
				cause = causeAnnotateMap(cause, /* @__PURE__ */ new Map([[StackTraceKey, fiber.cache.stackFrame]]));
				annotated = true;
			}
			let cont = fiber.getCont(contE);
			const interruptedCause = fiber._interruptedCause;
			if (interruptedCause && fiber.interruptible) {
				let skippedHandler = false;
				while (cont && fiber.interruptible) {
					skippedHandler ||= identifier in cont;
					cont = fiber.getCont(contE);
				}
				if (skippedHandler) cause = causeFromReasons(cause.reasons.filter((reason) => reason._tag !== "Fail"));
				cause = causeAddInterrupts(cause, interruptedCause);
				annotated = true;
			}
			return cont ? cont[contE](cause, fiber, annotated ? void 0 : this) : fiber.yieldWith(annotated ? exitFailCause(cause) : this);
		}
	});
	/** @internal */
	var exitFail = (e) => exitFailCause(causeFail(e));
	/** @internal */
	var exitDie = (defect) => exitFailCause(causeDie(defect));
	/** @internal */
	var withFiber = /*#__PURE__*/ makePrimitive({
		op: "WithFiber",
		[evaluate](fiber) {
			return this[args](fiber);
		}
	});
	/** @internal */
	var YieldableError = /*#__PURE__*/ function() {
		class YieldableError extends globalThis.Error {}
		const proto = /*#__PURE__*/ makePrimitiveProto({
			op: "YieldableError",
			[evaluate]() {
				return exitFail(this);
			}
		});
		delete proto.toString;
		Object.assign(YieldableError.prototype, proto);
		return YieldableError;
	}();
	/** @internal */
	var Error$3 = /*#__PURE__*/ function() {
		const plainArgsSymbol = /*#__PURE__*/ Symbol.for("effect/Data/Error/plainArgs");
		return class Base extends YieldableError {
			constructor(args) {
				super(args?.message, args?.cause ? { cause: args.cause } : void 0);
				if (args) {
					assignProperties(this, args);
					Object.defineProperty(this, plainArgsSymbol, {
						value: args,
						enumerable: false
					});
				}
			}
			toJSON() {
				return {
					...this[plainArgsSymbol],
					...this
				};
			}
		};
	}();
	/** @internal */
	var TaggedError$2 = (tag) => {
		class Base extends Error$3 {
			_tag = tag;
		}
		Base.prototype.name = tag;
		return Base;
	};
	/** @internal */
	var DoneTypeId = "~effect/Cause/Done";
	/** @internal */
	var isDone = (u) => hasProperty$1(u, DoneTypeId);
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/fiberCachedKeys.js
	/**
	* Reading cached services by key lets bundlers drop unused service constructors.
	*/
	/** @internal */
	var SchedulerKey = "effect/Scheduler";
	/** @internal */
	var MaxOpsBeforeYieldKey = "effect/Scheduler/MaxOpsBeforeYield";
	/** @internal */
	var PreventSchedulerYieldKey = "effect/Scheduler/PreventSchedulerYield";
	/** @internal */
	var TracerKey = "effect/Tracer";
	/** @internal */
	var ParentSpanKey = "effect/Tracer/ParentSpan";
	/** @internal */
	var TracerEnabledKey = "effect/References/TracerEnabled";
	/** @internal */
	var CurrentStackFrameKey = "effect/References/CurrentStackFrame";
	/** @internal */
	var CurrentLogLevelKey = "effect/References/CurrentLogLevel";
	/** @internal */
	var MinimumLogLevelKey = "effect/References/MinimumLogLevel";
	/** @internal */
	var FiberRuntimeMetricsKey = "effect/Metric/FiberRuntimeMetrics";
	/** @internal */
	var SupervisorKey = "effect/Supervisor";
	/**
	* Pre-register runtime keys so cache invalidation survives tree-shaking of
	* their service constructors. `fiberCached: true` registers additional keys.
	*
	* @internal
	*/
	var fiberCachedKeys = /*#__PURE__*/ new Set([
		SchedulerKey,
		TracerKey,
		TracerEnabledKey,
		ParentSpanKey,
		CurrentLogLevelKey,
		MinimumLogLevelKey,
		CurrentStackFrameKey,
		FiberRuntimeMetricsKey,
		SupervisorKey,
		MaxOpsBeforeYieldKey,
		PreventSchedulerYieldKey
	]);
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/option.js
	/**
	* @since 2.0.0
	*/
	var TypeId$16 = "~effect/Option";
	var CommonProto$1 = {
		[TypeId$16]: { _A: (_) => _ },
		...PipeInspectableProto,
		[Symbol.iterator]() {
			return new SingleShotGen(this);
		}
	};
	var SomeProto = /*#__PURE__*/ Object.defineProperty(/*#__PURE__*/ Object.assign(/*#__PURE__*/ Object.create(CommonProto$1), {
		_tag: "Some",
		_op: "Some",
		[symbol](that) {
			return isOption(that) && isSome$1(that) && equals$1(this.value, that.value);
		},
		[symbol$1]() {
			return combine(hash(this._tag))(hash(this.value));
		},
		toString() {
			return `some(${format$1(this.value)})`;
		},
		toJSON() {
			return {
				_id: "Option",
				_tag: this._tag,
				value: toJson(this.value)
			};
		}
	}), "valueOrUndefined", { get() {
		return this.value;
	} });
	var NoneHash = /*#__PURE__*/ hash("None");
	var NoneProto = /*#__PURE__*/ Object.assign(/*#__PURE__*/ Object.create(CommonProto$1), {
		_tag: "None",
		_op: "None",
		valueOrUndefined: void 0,
		[symbol](that) {
			return isOption(that) && isNone$1(that);
		},
		[symbol$1]() {
			return NoneHash;
		},
		toString() {
			return `none()`;
		},
		toJSON() {
			return {
				_id: "Option",
				_tag: this._tag
			};
		}
	});
	/** @internal */
	var isOption = (input) => hasProperty(input, TypeId$16);
	/** @internal */
	var isNone$1 = (fa) => fa._tag === "None";
	/** @internal */
	var isSome$1 = (fa) => fa._tag === "Some";
	/** @internal */
	var none$1 = /*#__PURE__*/ Object.create(NoneProto);
	/** @internal */
	var SomeImpl = function(value) {
		this.value = value;
	};
	SomeImpl.prototype = SomeProto;
	/** @internal */
	var some$1 = (value) => new SomeImpl(value);
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/result.js
	var TypeId$15 = "~effect/Result";
	var CommonProto = {
		[TypeId$15]: {
			/* v8 ignore next 2 */
			_A: (_) => _,
			_E: (_) => _
		},
		...PipeInspectableProto,
		[Symbol.iterator]() {
			return new SingleShotGen(this);
		}
	};
	var SuccessProto = /*#__PURE__*/ Object.assign(/*#__PURE__*/ Object.create(CommonProto), {
		_tag: "Success",
		_op: "Success",
		[symbol](that) {
			return isResult(that) && isSuccess$2(that) && equals$1(this.success, that.success);
		},
		[symbol$1]() {
			return combine(hash(this._tag))(hash(this.success));
		},
		toString() {
			return `success(${format$1(this.success)})`;
		},
		toJSON() {
			return {
				_id: "Result",
				_tag: this._tag,
				success: toJson(this.success)
			};
		}
	});
	var FailureProto = /*#__PURE__*/ Object.assign(/*#__PURE__*/ Object.create(CommonProto), {
		_tag: "Failure",
		_op: "Failure",
		[symbol](that) {
			return isResult(that) && isFailure$1(that) && equals$1(this.failure, that.failure);
		},
		[symbol$1]() {
			return combine(hash(this._tag))(hash(this.failure));
		},
		toString() {
			return `failure(${format$1(this.failure)})`;
		},
		toJSON() {
			return {
				_id: "Result",
				_tag: this._tag,
				failure: toJson(this.failure)
			};
		}
	});
	/** @internal */
	var isResult = (input) => hasProperty(input, TypeId$15);
	/** @internal */
	var isFailure$1 = (result) => result._tag === "Failure";
	/** @internal */
	var isSuccess$2 = (result) => result._tag === "Success";
	/** @internal */
	var FailureImpl = function(failure) {
		this.failure = failure;
	};
	FailureImpl.prototype = FailureProto;
	/** @internal */
	var fail$5 = (failure) => new FailureImpl(failure);
	/** @internal */
	var SuccessImpl = function(success) {
		this.success = success;
	};
	SuccessImpl.prototype = SuccessProto;
	/** @internal */
	var succeed$5 = (success) => new SuccessImpl(success);
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Order.js
	/**
	* Defines comparison functions for ordered values.
	*
	* An `Order<A>` compares two `A` values and returns whether the first is less
	* than, equal to, or greater than the second. Orders are used for sorting,
	* choosing minimum or maximum values, checking ranges, and building ordered data
	* structures. This module includes built-in orders, constructors for custom
	* orders, tools for reversing and combining comparisons, tuple and struct
	* helpers, comparison predicates, clamping, and reducer support.
	*
	* @stability stable
	* @since 2.0.0
	*/
	/**
	* Creates a new `Order` instance from a comparison function.
	*
	* **When to use**
	*
	* Use when you need a sorting rule not covered by the built-in orders or input
	* mapping helpers, and you can provide a total comparison.
	*
	* **Details**
	*
	* Uses reference equality (`===`) as a shortcut: if `self === that`, it returns
	* `0` without calling the comparison function. The comparison function should
	* return `-1`, `0`, or `1`, and the returned order satisfies total ordering
	* laws when the comparison function does.
	*
	* **Example** (Creating an Order)
	*
	* ```ts import.meta.vitest
	* import { Order } from "effect"
	*
	* const byAge = Order.make<{ name: string; age: number }>((self, that) => {
	*   if (self.age < that.age) return -1
	*   if (self.age > that.age) return 1
	*   return 0
	* })
	*
	* byAge({ name: "Alice", age: 30 }, { name: "Bob", age: 25 }) // => 1
	* byAge({ name: "Alice", age: 25 }, { name: "Bob", age: 30 }) // => -1
	* ```
	*
	* @see {@link mapInput} to transform an order by mapping the input type
	* @see {@link combine} to combine multiple orders
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	function make$11(compare) {
		return (self, that) => self === that ? 0 : compare(self, that);
	}
	/**
	* Order instance for strings that compares them lexicographically using JavaScript's `<` operator.
	*
	* **When to use**
	*
	* Use when you need lexicographic string ordering.
	*
	* **Details**
	*
	* Uses lexicographic dictionary ordering. The empty string is less than any
	* non-empty string, and comparisons are case-sensitive.
	*
	* **Example** (Ordering strings)
	*
	* ```ts import.meta.vitest
	* import { Order } from "effect"
	*
	* Order.String("apple", "banana") // => -1
	* Order.String("banana", "apple") // => 1
	* Order.String("apple", "apple") // => 0
	* ```
	*
	* @see {@link mapInput} to compare objects by a string property
	* @see {@link Struct} to combine with other orders for struct comparison
	* @stability stable
	* @category instances
	* @since 4.0.0
	*/
	var String$5 = /*#__PURE__*/ make$11((self, that) => self < that ? -1 : 1);
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Option.js
	/**
	* Creates an `Option` representing the absence of a value.
	*
	* **When to use**
	*
	* Use to represent a missing or uninitialized value, such as returning "no
	* result" from a function.
	*
	* **Details**
	*
	* - Returns `Option<never>`, which is a subtype of `Option<A>` for any `A`
	* - Always returns the same singleton instance
	*
	* **Example** (Creating an empty Option)
	*
	* ```ts import.meta.vitest
	* import { Option } from "effect"
	*
	* //      ┌─── Option<never>
	* //      ▼
	* const noValue = Option.none() // => Option.none()
	* ```
	*
	* @see {@link some} for the opposite operation.
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var none = () => none$1;
	/**
	* Wraps the given value into an `Option` to represent its presence.
	*
	* **When to use**
	*
	* Use to wrap a known present value as `Option`
	* - Returning a successful result from a partial function
	*
	* **Details**
	*
	* - Always returns `Some<A>`
	* - Does not filter `null` or `undefined`; use {@link fromNullishOr} for that
	*
	* **Example** (Wrapping a value)
	*
	* ```ts import.meta.vitest
	* import { Option } from "effect"
	*
	* //      ┌─── Option<number>
	* //      ▼
	* const value = Option.some(1) // => Option.some(1)
	* ```
	*
	* @see {@link none} for the opposite operation.
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var some = some$1;
	var TypeId$14 = "~effect/Context";
	var FlattenAfterBaseHits = 8;
	var makeFlat = (cacheRoot, base, maxDepth) => {
		const self = Object.create(Proto$5);
		self.cacheRoot = cacheRoot ?? {};
		self.base = base;
		self.depth = 0;
		self.maxDepth = maxDepth;
		return self;
	};
	var makeOverlay = (cacheRoot, base, overlay, depth, maxDepth) => {
		const self = Object.create(OverlayProto);
		self.cacheRoot = cacheRoot ?? {};
		self.base = base;
		self.overlay = overlay;
		self.depth = depth;
		self._flat = void 0;
		self.baseHits = 0;
		self.maxDepth = maxDepth;
		return self;
	};
	var applyOverlays = (map, overlay) => {
		if (!overlay) return;
		applyOverlays(map, overlay.parent);
		map.set(overlay.key, overlay.value);
	};
	var replaceOverlay = (overlay, key, value) => {
		let target = overlay;
		while (target !== void 0 && target.key !== key) target = target.parent;
		if (target === void 0) return void 0;
		const replaced = {
			key,
			value,
			parent: target.parent
		};
		let head;
		let tail;
		for (let node = overlay; node !== target; node = node.parent) {
			const copy = {
				key: node.key,
				value: node.value,
				parent: replaced
			};
			if (tail === void 0) head = copy;
			else tail.parent = copy;
			tail = copy;
		}
		return head ?? replaced;
	};
	var flatten = (self) => {
		if (self._flat) return self._flat;
		if (!self.overlay) return self._flat = self.base;
		const map = new Map(self.base);
		applyOverlays(map, self.overlay);
		return self._flat = map;
	};
	var copyMap = (self) => {
		const map = new Map(self._flat ?? self.base);
		if (!self._flat) applyOverlays(map, self.overlay);
		return map;
	};
	var notFound = /*#__PURE__*/ Symbol();
	var lookup = (self, key) => {
		const impl = self;
		if (impl.overlay !== void 0) return overlayLookup(impl, key);
		const value = impl.base.get(key);
		return value === void 0 && !impl.base.has(key) ? notFound : value;
	};
	var overlayLookup = (self, key) => {
		for (let overlay = self.overlay; overlay; overlay = overlay.parent) if (overlay.key === key) return overlay.value;
		const value = self.base.get(key);
		if (value === void 0 && !self.base.has(key)) return notFound;
		if (++self.baseHits >= self.base.size && self.baseHits >= FlattenAfterBaseHits) {
			self.base = self.mapUnsafe;
			self.overlay = void 0;
			self.depth = 0;
		}
		return value;
	};
	/**
	* Creates a `Context` from an existing service map.
	*
	* **When to use**
	*
	* Use when constructing a low-level `Context` from a trusted map whose lifecycle
	* you control.
	*
	* **Details**
	*
	* `options.maxDepth` sets how many distinct services `add` or `merge` keep as
	* overlays before the context is rebased into a flat map (default `8`).
	* Re-adding an overlaid service replaces it and does not count toward the
	* limit. Lower values make lookups cheaper, higher values make additions to a
	* large base cheaper. Invalid values fall back to the default.
	*
	* Contexts derived with `add`, `pick`, `omit`, and `merge` keep the setting
	* (`merge` from its first non-empty argument). `make`, `empty`, and `mergeAll`
	* use the default. Layers are combined with `mergeAll`, so apply it to the
	* final context rather than inside a layer.
	*
	* **Gotchas**
	*
	* Excessively large `maxDepth` values can cause stack overflow when overlays
	* are materialized or rebased. Choose a modest value.
	*
	* The provided map is retained without copying and must not be mutated after
	* construction. Prefer `empty`, `make`, `add`, or `merge` for normal Context
	* construction.
	*
	* **Example** (Creating a context from a map)
	*
	* ```ts import.meta.vitest
	* import { Context } from "effect"
	*
	* // Create a context from a Map (unsafe)
	* const map = new Map([
	*   ["Logger", { log: (_msg: string) => {} }]
	* ])
	*
	* const context = Context.makeUnsafe(map)
	* context.mapUnsafe.size // => 1
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var makeUnsafe$2 = (mapUnsafe, options) => {
		const maxDepth = options?.maxDepth;
		return makeFlat(void 0, mapUnsafe, Number.isInteger(maxDepth) && maxDepth >= 0 ? maxDepth : 8);
	};
	var Proto$5 = {
		get mapUnsafe() {
			return this.base;
		},
		...PipeInspectableProto,
		[TypeId$14]: { _Services: identity },
		toJSON() {
			return {
				_id: "Context",
				services: Array.from(this.mapUnsafe, ([key, value]) => ({
					key,
					value
				}))
			};
		},
		[symbol](that) {
			if (!isContext(that)) return false;
			const self = this.mapUnsafe;
			const other = that.mapUnsafe;
			if (self.size !== other.size) return false;
			for (const [key, value] of self) if (!other.has(key) || !equals$1(value, other.get(key))) return false;
			return true;
		},
		[symbol$1]() {
			return number$1(this.mapUnsafe.size);
		}
	};
	var OverlayProto = /*#__PURE__*/ Object.create(Proto$5, { mapUnsafe: {
		get() {
			return flatten(this);
		},
		enumerable: true,
		configurable: true
	} });
	/** @internal */
	var hasSameCache = (self, that) => self.cacheRoot === that.cacheRoot;
	/**
	* Checks whether the provided argument is a `Context`.
	*
	* **When to use**
	*
	* Use to narrow an unknown value before passing it to APIs that require a
	* `Context`.
	*
	* **Details**
	*
	* This checks the runtime `Context` marker and does not inspect which services
	* the context contains.
	*
	* **Gotchas**
	*
	* This guard only proves that the value is a `Context`; it does not prove that
	* any specific service is present.
	*
	* **Example** (Checking for contexts)
	*
	* ```ts import.meta.vitest
	* import { Context } from "effect"
	* Context.isContext(Context.empty()) // => true
	* ```
	*
	* @see {@link isKey} for checking service keys
	* @see {@link isReference} for checking references with defaults
	*
	* @stability stable
	* @category guards
	* @since 2.0.0
	*/
	var isContext = (u) => hasProperty$1(u, TypeId$14);
	/**
	* Returns an empty `Context`.
	*
	* **Example** (Creating an empty context)
	*
	* ```ts import.meta.vitest
	* import { Context } from "effect"
	* Context.empty().mapUnsafe.size // => 0
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var empty$2 = () => emptyContext;
	var emptyContext = /*#__PURE__*/ makeUnsafe$2(/*#__PURE__*/ new Map());
	/**
	* Adds a service by key to a given `Context` using a string key.
	*
	* @stability stable
	* @category combining
	* @since 4.0.0
	*/
	var addUnsafe = (self, key, service) => {
		const impl = self;
		const cacheRoot = fiberCachedKeys.has(key) ? void 0 : impl.cacheRoot;
		const overlay = replaceOverlay(impl.overlay, key, service);
		if (overlay !== void 0) return makeOverlay(cacheRoot, impl.base, overlay, impl.depth, impl.maxDepth);
		if (impl.depth >= impl.maxDepth) {
			const map = copyMap(impl);
			map.set(key, service);
			return makeFlat(cacheRoot, map, impl.maxDepth);
		}
		return makeOverlay(cacheRoot, impl.base, {
			key,
			value: service,
			parent: impl.overlay
		}, impl.depth + 1, impl.maxDepth);
	};
	/** @internal */
	var getOrUndefinedUnsafe = (self, key) => {
		const value = lookup(self, key);
		return value === notFound ? void 0 : value;
	};
	var defaultValueCacheKey = "~effect/Context/defaultValue";
	var getDefaultValue = (ref) => {
		if (defaultValueCacheKey in ref) return ref[defaultValueCacheKey];
		return ref[defaultValueCacheKey] = ref.defaultValue();
	};
	/**
	* Reads a reference, falling back to its cached default.
	*
	* @internal
	*/
	var getReferenceUnsafe = (self, ref) => {
		const value = lookup(self, ref.key);
		return value === notFound ? getDefaultValue(ref) : value;
	};
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/array.js
	/**
	* @since 2.0.0
	*/
	/** @internal */
	var isArrayNonEmpty$1 = (self) => self.length > 0;
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Result.js
	/**
	* Creates a `Result` holding a `Success` value.
	*
	* **Details**
	*
	* - Use when you have a value and want to lift it into the `Result` type
	* - The error type `E` defaults to `never`
	*
	* **Example** (Wrapping a value)
	*
	* ```ts import.meta.vitest
	* import { Result } from "effect"
	*
	* Result.succeed(42) // => Result.succeed(42)
	* ```
	*
	* @see {@link fail} to create a Failure
	* @see {@link void_ void} for a pre-built `Success<void>`
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var succeed$4 = succeed$5;
	/**
	* Creates a `Result` holding a `Failure` value.
	*
	* **When to use**
	*
	* Use to represent a failed `Result` with a typed failure value.
	*
	* **Details**
	*
	* - The success type `A` defaults to `never`
	*
	* **Example** (Creating a failure)
	*
	* ```ts import.meta.vitest
	* import { Result } from "effect"
	*
	* Result.fail("Something went wrong") // => Result.fail("Something went wrong")
	* ```
	*
	* @see {@link succeed} to create a Success
	* @see {@link mapError} to transform the error
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var fail$4 = fail$5;
	/**
	* Checks whether a `Result` is a `Failure`.
	*
	* **When to use**
	*
	* Use to narrow a known `Result` to the `Failure` variant.
	*
	* **Details**
	*
	* - Acts as a TypeScript type guard, narrowing to `Failure<A, E>`
	* - After narrowing, you can access `.failure` to read the error value
	*
	* **Example** (Narrowing to failure)
	*
	* ```ts import.meta.vitest
	* import { Result } from "effect"
	*
	* const result = Result.fail("oops")
	*
	* if (Result.isFailure(result)) {
	*   result.failure // => "oops"
	* }
	* ```
	*
	* @see {@link isSuccess} for the opposite check
	* @see {@link isResult} to check if a value is any Result
	*
	* @stability stable
	* @category guards
	* @since 4.0.0
	*/
	var isFailure = isFailure$1;
	/**
	* Checks whether a `Result` is a `Success`.
	*
	* **When to use**
	*
	* Use to narrow a known `Result` to the `Success` variant.
	*
	* **Details**
	*
	* - Acts as a TypeScript type guard, narrowing to `Success<A, E>`
	* - After narrowing, you can access `.success` to read the value
	*
	* **Example** (Narrowing to success)
	*
	* ```ts import.meta.vitest
	* import { Result } from "effect"
	*
	* const result = Result.succeed(42)
	*
	* if (Result.isSuccess(result)) {
	*   result.success // => 42
	* }
	* ```
	*
	* @see {@link isFailure} for the opposite check
	* @see {@link isResult} to check if a value is any Result
	*
	* @stability stable
	* @category guards
	* @since 4.0.0
	*/
	var isSuccess$1 = isSuccess$2;
	/**
	* Transforms the success channel of a `Result`, leaving the failure channel unchanged.
	*
	* **When to use**
	*
	* Use to apply a transformation to the success value of a `Result` while
	* preserving any existing failure.
	*
	* **Details**
	*
	* - If the result is a `Success`, applies `f` to the value and returns a new `Success`
	* - If the result is a `Failure`, returns it as-is
	* - Use {@link flatMap} if `f` returns a `Result` (to avoid nested Results)
	*
	* **Example** (Doubling the success value)
	*
	* ```ts import.meta.vitest
	* import { pipe, Result } from "effect"
	*
	* pipe(
	*   Result.succeed(3),
	*   Result.map((n) => n * 2)
	* ) // => Result.succeed(6)
	* ```
	*
	* @see {@link mapError} to transform only the error value
	* @see {@link mapBoth} to transform both channels
	* @see {@link flatMap} when `f` returns a `Result`
	*
	* @stability stable
	* @category mapping
	* @since 2.0.0
	*/
	var map$3 = /*#__PURE__*/ dual(2, (self, f) => isSuccess$1(self) ? succeed$4(f(self.success)) : self);
	globalThis.Array.isArray;
	/**
	* Checks whether a mutable `Array` is non-empty, narrowing the type to
	* `NonEmptyArray`.
	*
	* **When to use**
	*
	* Use when you need the narrowed value to remain a mutable `Array` after proving
	* it has at least one element.
	*
	* **Example** (Checking for a non-empty array)
	*
	* ```ts import.meta.vitest
	* import { Array } from "effect"
	*
	* Array.isArrayNonEmpty([]) // => false
	* Array.isArrayNonEmpty([1, 2, 3]) // => true
	* ```
	*
	* @see {@link isReadonlyArrayNonEmpty} — readonly variant
	* @see {@link isArrayEmpty} — opposite check
	*
	* @stability stable
	* @category guards
	* @since 4.0.0
	*/
	var isArrayNonEmpty = isArrayNonEmpty$1;
	/**
	* Checks whether a `ReadonlyArray` is non-empty, narrowing the type to
	* `NonEmptyReadonlyArray`.
	*
	* **When to use**
	*
	* Use when you need to prove a readonly array has at least one element without
	* requiring mutable array methods afterward.
	*
	* **Example** (Checking for a non-empty readonly array)
	*
	* ```ts import.meta.vitest
	* import { Array } from "effect"
	*
	* Array.isReadonlyArrayNonEmpty([]) // => false
	* Array.isReadonlyArrayNonEmpty([1, 2, 3]) // => true
	* ```
	*
	* @see {@link isArrayNonEmpty} — mutable variant
	* @see {@link isReadonlyArrayEmpty} — opposite check
	*
	* @stability stable
	* @category guards
	* @since 4.0.0
	*/
	var isReadonlyArrayNonEmpty = isArrayNonEmpty$1;
	/**
	* Creates an empty array.
	*
	* **When to use**
	*
	* Use to create a typed empty array without allocating placeholder elements.
	*
	* **Example** (Creating an empty array)
	*
	* ```ts import.meta.vitest
	* import { Array } from "effect"
	*
	* Array.empty<number>() // => []
	* ```
	*
	* @see {@link of} — create a single-element array
	* @see {@link make} — create from multiple values
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var empty$1 = () => [];
	/**
	* Transforms each element using a function, returning a new array.
	*
	* **When to use**
	*
	* Use to transform each element independently while preserving the array shape.
	*
	* **Details**
	*
	* The function receives `(element, index)`. The return type preserves
	* `NonEmptyArray`.
	*
	* **Example** (Doubling values)
	*
	* ```ts import.meta.vitest
	* import { Array } from "effect"
	*
	* Array.map([1, 2, 3], (x) => x * 2) // => [2, 4, 6]
	* ```
	*
	* @see {@link flatMap} — map and flatten
	*
	* @stability stable
	* @category mapping
	* @since 2.0.0
	*/
	var map$2 = /*#__PURE__*/ dual(2, (self, f) => self.map(f));
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Duration.js
	var TypeId$13 = "~effect/Duration";
	var bigint0$1 = /*#__PURE__*/ BigInt(0);
	var bigint1$1 = /*#__PURE__*/ BigInt(1);
	var bigint2 = /*#__PURE__*/ BigInt(2);
	var bigint10$1 = /*#__PURE__*/ BigInt(10);
	var bigint1e3 = /*#__PURE__*/ BigInt(1e3);
	var bigint1e6 = /*#__PURE__*/ BigInt(1e6);
	var bigint1e9 = /*#__PURE__*/ BigInt(1e9);
	var bigintNanosPerMinute = /*#__PURE__*/ BigInt(6e10);
	var bigintNanosPerHour = /*#__PURE__*/ BigInt(36e11);
	var bigintNanosPerDay = /*#__PURE__*/ BigInt(864e11);
	var bigintNanosPerWeek = /*#__PURE__*/ BigInt(6048e11);
	var roundTiesAwayFromZero = (input) => BigInt(Math.sign(input) * Math.round(Math.abs(input)));
	var roundMillisToNanos = (millis) => Number.isInteger(millis) ? BigInt(millis) * bigint1e6 : roundTiesAwayFromZero(millis * 1e6);
	var fromNanosNumber = (nanos) => make$9(Number.isFinite(nanos) ? roundTiesAwayFromZero(nanos) : nanos);
	var parseNanos = (input, scale) => {
		const decimalIndex = input.indexOf(".");
		if (decimalIndex === -1) return BigInt(input) * scale;
		const isNegative = input[0] === "-";
		const fractional = input.slice(decimalIndex + 1);
		const fractionalScale = bigint10$1 ** BigInt(fractional.length);
		const scaled = (BigInt(input.slice(isNegative ? 1 : 0, decimalIndex)) * fractionalScale + BigInt(fractional)) * scale;
		return divideTiesAwayFromZero(isNegative ? -scaled : scaled, fractionalScale);
	};
	var divideTiesAwayFromZero = (numerator, denominator) => {
		const absolute = numerator < bigint0$1 ? -numerator : numerator;
		const rounded = absolute / denominator + (absolute % denominator * bigint2 >= denominator ? bigint1$1 : bigint0$1);
		return numerator < bigint0$1 ? -rounded : rounded;
	};
	var fromMillisString = (input, scale) => {
		const millis = Number(input) * scale;
		if (!Number.isFinite(millis)) return make$9(millis);
		const nanos = parseNanos(input, BigInt(scale) * bigint1e6);
		return make$9(Number.isInteger(millis) && BigInt(millis) * bigint1e6 === nanos ? millis : nanos);
	};
	var DURATION_REGEXP = /^(-?\d+(?:\.\d+)?)\s+(nanos?|micros?|millis?|seconds?|minutes?|hours?|days?|weeks?)$/;
	/**
	* Decodes a `Duration.Input` into a `Duration`.
	*
	* **When to use**
	*
	* Use when the input has already been validated or comes from a trusted source
	* and throwing is acceptable for invalid duration syntax.
	*
	* **Gotchas**
	*
	* If the input is not a valid `Duration.Input`, it throws an error.
	*
	* **Example** (Decoding duration inputs)
	*
	* ```ts import.meta.vitest
	* import { Duration } from "effect"
	*
	* Duration.fromInputUnsafe(1000) // => Duration.millis(1000)
	* Duration.fromInputUnsafe("5 seconds") // => Duration.seconds(5)
	* Duration.fromInputUnsafe("Infinity") // => Duration.infinity
	* Duration.fromInputUnsafe([2, 500_000_000]) // => Duration.nanos(2_500_000_000n)
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var fromInputUnsafe = (input) => {
		switch (typeof input) {
			case "number": return millis(input);
			case "bigint": return nanos(input);
			case "string": {
				if (input === "Infinity") return infinity;
				if (input === "-Infinity") return negativeInfinity;
				const match = DURATION_REGEXP.exec(input);
				if (!match) break;
				const [_, valueStr, unit] = match;
				if (unit === "nano" || unit === "nanos") return nanos(parseNanos(valueStr, bigint1$1));
				if (unit === "micro" || unit === "micros") return nanos(parseNanos(valueStr, bigint1e3));
				switch (unit) {
					case "milli":
					case "millis": return fromMillisString(valueStr, 1);
					case "second":
					case "seconds": return fromMillisString(valueStr, 1e3);
					case "minute":
					case "minutes": return fromMillisString(valueStr, 6e4);
					case "hour":
					case "hours": return fromMillisString(valueStr, 36e5);
					case "day":
					case "days": return fromMillisString(valueStr, 864e5);
					case "week":
					case "weeks": return fromMillisString(valueStr, 6048e5);
				}
				break;
			}
			case "object": {
				if (input === null) break;
				if (TypeId$13 in input) return input;
				if (Array.isArray(input)) {
					if (input.length !== 2 || !input.every(isNumber)) return invalid$1(input);
					if (Number.isNaN(input[0]) || Number.isNaN(input[1])) return zero$1;
					if (input[0] === -1e400 || input[1] === -1e400) return negativeInfinity;
					if (input[0] === 1e400 || input[1] === 1e400) return infinity;
					const nanos = input[0] * 1e9 + input[1];
					return Number.isFinite(nanos) && Number.isInteger(input[0]) && Number.isInteger(input[1]) ? make$9(BigInt(input[0]) * bigint1e9 + BigInt(input[1])) : fromNanosNumber(nanos);
				}
				const obj = input;
				let millis = 0;
				if (obj.weeks) millis += obj.weeks * 6048e5;
				if (obj.days) millis += obj.days * 864e5;
				if (obj.hours) millis += obj.hours * 36e5;
				if (obj.minutes) millis += obj.minutes * 6e4;
				if (obj.seconds) millis += obj.seconds * 1e3;
				if (obj.milliseconds) millis += obj.milliseconds;
				if (!obj.microseconds && !obj.nanoseconds) {
					if (!Number.isFinite(millis)) return make$9(millis);
					const exact = sumObjectNanos(obj);
					return exact === void 0 || BigInt(millis) * bigint1e6 === exact ? make$9(millis) : make$9(exact);
				}
				const nanos = millis * 1e6 + (obj.microseconds ?? 0) * 1e3 + (obj.nanoseconds ?? 0);
				const exact = Number.isFinite(nanos) ? sumObjectNanos(obj) : void 0;
				return exact === void 0 ? fromNanosNumber(nanos) : make$9(exact);
			}
		}
		return invalid$1(input);
	};
	var isIntegerOrUnset = (n) => !n || Number.isInteger(n);
	var sumObjectNanos = (obj) => {
		if (!isIntegerOrUnset(obj.weeks) || !isIntegerOrUnset(obj.days) || !isIntegerOrUnset(obj.hours) || !isIntegerOrUnset(obj.minutes) || !isIntegerOrUnset(obj.seconds) || !isIntegerOrUnset(obj.milliseconds) || !isIntegerOrUnset(obj.microseconds) || !isIntegerOrUnset(obj.nanoseconds)) return void 0;
		let nanos = bigint0$1;
		if (obj.weeks) nanos += BigInt(obj.weeks) * bigintNanosPerWeek;
		if (obj.days) nanos += BigInt(obj.days) * bigintNanosPerDay;
		if (obj.hours) nanos += BigInt(obj.hours) * bigintNanosPerHour;
		if (obj.minutes) nanos += BigInt(obj.minutes) * bigintNanosPerMinute;
		if (obj.seconds) nanos += BigInt(obj.seconds) * bigint1e9;
		if (obj.milliseconds) nanos += BigInt(obj.milliseconds) * bigint1e6;
		if (obj.microseconds) nanos += BigInt(obj.microseconds) * bigint1e3;
		if (obj.nanoseconds) nanos += BigInt(obj.nanoseconds);
		return nanos;
	};
	var invalid$1 = (input) => {
		throw new Error(`Invalid Input: ${input}`);
	};
	var zeroDurationValue = {
		_tag: "Millis",
		millis: 0
	};
	var infinityDurationValue = { _tag: "Infinity" };
	var negativeInfinityDurationValue = { _tag: "NegativeInfinity" };
	var DurationProto = {
		[TypeId$13]: TypeId$13,
		[symbol$1]() {
			switch (this.value._tag) {
				case "Millis": return hash(roundMillisToNanos(this.value.millis));
				case "Nanos": return hash(this.value.nanos);
				default: return structure(this.value);
			}
		},
		[symbol](that) {
			return isDuration(that) && equals(this, that);
		},
		toString() {
			switch (this.value._tag) {
				case "Infinity": return "Infinity";
				case "NegativeInfinity": return "-Infinity";
				case "Nanos": return `${this.value.nanos} nanos`;
				case "Millis": return `${this.value.millis} millis`;
			}
		},
		toJSON() {
			switch (this.value._tag) {
				case "Millis": return {
					_id: "Duration",
					_tag: "Millis",
					millis: this.value.millis
				};
				case "Nanos": return {
					_id: "Duration",
					_tag: "Nanos",
					nanos: String(this.value.nanos)
				};
				case "Infinity": return {
					_id: "Duration",
					_tag: "Infinity"
				};
				case "NegativeInfinity": return {
					_id: "Duration",
					_tag: "NegativeInfinity"
				};
			}
		},
		[NodeInspectSymbol]() {
			return this.toJSON();
		},
		pipe() {
			return pipeArguments(this, arguments);
		}
	};
	var make$9 = (input) => {
		const duration = Object.create(DurationProto);
		if (typeof input === "number") {
			if (isNaN(input) || input === 0 || Object.is(input, -0)) duration.value = zeroDurationValue;
			else if (!Number.isFinite(input)) duration.value = input > 0 ? infinityDurationValue : negativeInfinityDurationValue;
			else if (!Number.isInteger(input)) duration.value = {
				_tag: "Nanos",
				nanos: roundMillisToNanos(input)
			};
			else duration.value = {
				_tag: "Millis",
				millis: input
			};
		} else if (input === bigint0$1) duration.value = zeroDurationValue;
		else duration.value = {
			_tag: "Nanos",
			nanos: input
		};
		return duration;
	};
	/**
	* Checks whether a value is a Duration.
	*
	* **Example** (Checking for durations)
	*
	* ```ts import.meta.vitest
	* import { Duration } from "effect"
	*
	* Duration.isDuration(Duration.seconds(1)) // => true
	* Duration.isDuration(1000) // => false
	* ```
	*
	* @stability stable
	* @category guards
	* @since 2.0.0
	*/
	var isDuration = (u) => hasProperty(u, TypeId$13);
	/**
	* A Duration representing zero time.
	*
	* **Example** (Referencing the zero duration)
	*
	* ```ts import.meta.vitest
	* import { Duration } from "effect"
	*
	* Duration.toMillis(Duration.zero) // => 0
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var zero$1 = /*#__PURE__*/ make$9(0);
	/**
	* A Duration representing infinite time.
	*
	* **Example** (Referencing infinite duration)
	*
	* ```ts import.meta.vitest
	* import { Duration } from "effect"
	*
	* Duration.toMillis(Duration.infinity) // => Infinity
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var infinity = /*#__PURE__*/ make$9(1e400);
	/**
	* A Duration representing negative infinite time.
	*
	* **Example** (Referencing negative infinite duration)
	*
	* ```ts import.meta.vitest
	* import { Duration } from "effect"
	*
	* Duration.toMillis(Duration.negativeInfinity) // => -Infinity
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var negativeInfinity = /*#__PURE__*/ make$9(-1e400);
	/**
	* Creates a Duration from nanoseconds.
	*
	* **Example** (Creating durations from nanoseconds)
	*
	* ```ts import.meta.vitest
	* import { Duration } from "effect"
	*
	* Duration.nanos(500_000_000n) // => Duration.nanos(500_000_000n)
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var nanos = (nanos) => make$9(nanos);
	/**
	* Creates a Duration from milliseconds.
	*
	* **Example** (Creating durations from milliseconds)
	*
	* ```ts import.meta.vitest
	* import { Duration } from "effect"
	*
	* Duration.toMillis(Duration.millis(1000)) // => 1000
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var millis = (millis) => make$9(millis);
	/**
	* Gets the duration in nanoseconds as a bigint.
	*
	* **When to use**
	*
	* Use when the duration is known to be finite and you need the nanosecond value
	* as a `bigint`.
	*
	* **Details**
	*
	* Millisecond-backed fractional durations are rounded to the nearest
	* nanosecond, with ties away from zero.
	*
	* **Gotchas**
	*
	* If the duration is infinite, it throws an error.
	*
	* **Example** (Reading nanoseconds unsafely)
	*
	* ```ts import.meta.vitest
	* import { Duration } from "effect"
	*
	* Duration.toNanosUnsafe(Duration.seconds(2)) // => 2_000_000_000n
	*
	* // Duration.toNanosUnsafe(Duration.infinity)
	* // throws Error: "Cannot convert infinite duration to nanos"
	* ```
	*
	* @stability stable
	* @category getters
	* @since 4.0.0
	*/
	var toNanosUnsafe = (input) => {
		const self = fromInputUnsafe(input);
		switch (self.value._tag) {
			case "Infinity":
			case "NegativeInfinity": throw new Error("Cannot convert infinite duration to nanos");
			case "Nanos": return self.value.nanos;
			case "Millis": return roundMillisToNanos(self.value.millis);
		}
	};
	/**
	* Pattern matches on two `Duration`s, providing handlers that receive both values.
	*
	* **Example** (Pattern matching on duration pairs)
	*
	* ```ts import.meta.vitest
	* import { Duration } from "effect"
	*
	* Duration.matchPair(Duration.seconds(3), Duration.seconds(2), {
	*   onMillis: (a, b) => a + b,
	*   onNanos: (a, b) => Number(a + b),
	*   onInfinity: () => Infinity
	* }) // => 5000
	* ```
	*
	* @stability stable
	* @category pattern matching
	* @since 4.0.0
	*/
	var matchPair = /*#__PURE__*/ dual(3, (self, that, options) => {
		if (self.value._tag === "Infinity" || self.value._tag === "NegativeInfinity" || that.value._tag === "Infinity" || that.value._tag === "NegativeInfinity") return options.onInfinity(self, that);
		if (self.value._tag === "Millis") return that.value._tag === "Millis" ? options.onMillis(self.value.millis, that.value.millis) : options.onNanos(toNanosUnsafe(self), that.value.nanos);
		else return options.onNanos(self.value.nanos, toNanosUnsafe(that));
	});
	/**
	* Provides an `Equivalence` instance for comparing `Duration` values.
	*
	* **Example** (Comparing durations for equivalence)
	*
	* ```ts import.meta.vitest
	* import { Duration } from "effect"
	*
	* Duration.Equivalence(Duration.seconds(5), Duration.millis(5000)) // => true
	* ```
	*
	* @stability stable
	* @category instances
	* @since 2.0.0
	*/
	var Equivalence$3 = (self, that) => matchPair(self, that, {
		onMillis: (self, that) => self === that,
		onNanos: (self, that) => self === that,
		onInfinity: (self, that) => self.value._tag === that.value._tag
	});
	/**
	* Checks whether two Durations are equal.
	*
	* **Example** (Checking duration equality)
	*
	* ```ts import.meta.vitest
	* import { Duration } from "effect"
	*
	* Duration.equals(Duration.seconds(5), Duration.millis(5000)) // => true
	* ```
	*
	* @stability stable
	* @category predicates
	* @since 2.0.0
	*/
	var equals = /*#__PURE__*/ dual(2, (self, that) => Equivalence$3(self, that));
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Scheduler.js
	var defaultScheduler;
	/**
	* The scheduler of fibers whose context provides none. `Scheduler` resolves to
	* the same instance, so a fiber and `Context.get` agree on the scheduler in use.
	*
	* @internal
	*/
	var getDefaultScheduler = () => defaultScheduler ??= new MixedScheduler();
	var setMicrotask = (f) => {
		let cancelled = false;
		Promise.resolve().then(() => {
			if (!cancelled) f();
		});
		return () => {
			cancelled = true;
		};
	};
	var postTask = (scheduler, f) => {
		let cancelled = false;
		scheduler.postTask(() => {
			if (cancelled) return;
			try {
				f();
			} catch (error) {
				setTimeout(() => {
					throw error;
				}, 0);
			}
		});
		return () => {
			cancelled = true;
		};
	};
	var setTimer = typeof globalThis.setImmediate === "function" ? (f) => {
		const timer = globalThis.setImmediate(f);
		return () => globalThis.clearImmediate(timer);
	} : (f) => {
		const scheduler = globalThis.scheduler;
		if (typeof scheduler?.postTask === "function") return postTask(scheduler, f);
		const timer = setTimeout(f, 0);
		return () => clearTimeout(timer);
	};
	var setImmediate = (f) => {
		try {
			return setTimer(f);
		} catch {
			return setMicrotask(f);
		}
	};
	/**
	* Provides a scheduler implementation that batches queued tasks and dispatches them by
	* priority.
	*
	* **When to use**
	*
	* Use when you need the default runtime scheduler directly, including a
	* scheduler that batches queued work by priority and preserves FIFO order within
	* each priority.
	*
	* **Details**
	*
	* `MixedScheduler` supports synchronous and asynchronous execution modes, uses
	* operation counts to decide when fibers should yield, and is the default
	* scheduler implementation.
	*
	* **Gotchas**
	*
	* On Cloudflare Workers, request-owned scheduler timers can be discarded,
	* leaving shared fibers suspended. Use `new MixedScheduler("sync")` for the
	* whole application; see `HttpRouter.toWebHandler` for a recipe.
	* Sync mode does not yield to the event loop: CPU-heavy work delays other
	* requests, and I/O-polling loops can exhaust the CPU limit. It does not fix
	* request-owned timers (such as `Effect.sleep`) or request-bound async contexts.
	*
	* @stability stable
	* @category models
	* @since 2.0.0
	*/
	var MixedScheduler = class {
		executionMode;
		setImmediate;
		constructor(executionMode = "async", setImmediateFn) {
			this.executionMode = executionMode;
			this.setImmediate = setImmediateFn ?? (executionMode === "sync" ? setMicrotask : setImmediate);
		}
		/**
		* Returns whether the fiber has reached its operation budget and should yield.
		*
		* **When to use**
		*
		* Use to decide whether a fiber should yield after consuming its current
		* operation budget.
		*
		* @since 2.0.0
		*/
		shouldYield(fiber) {
			return fiber.currentOpCount >= fiber.cache.maxOpsBeforeYield;
		}
		/**
		* Creates a dispatcher that schedules work through this scheduler.
		*
		* **When to use**
		*
		* Use when you need a standalone dispatcher from a scheduler instance, for
		* example in tests that enqueue tasks and then flush them deterministically.
		*
		* @since 4.0.0
		*/
		makeDispatcher() {
			return new MixedSchedulerDispatcher(this.setImmediate);
		}
	};
	var MixedSchedulerDispatcher = class {
		buckets = [];
		running = void 0;
		setImmediate;
		constructor(setImmediateFn) {
			this.setImmediate = setImmediateFn;
		}
		/**
		* @since 2.0.0
		*/
		scheduleTask(task, priority) {
			const buckets = this.buckets;
			let index = 0;
			while (index < buckets.length && buckets[index][0] < priority) index++;
			if (index === buckets.length) buckets.push([priority, [task]]);
			else if (buckets[index][0] === priority) buckets[index][1].push(task);
			else buckets.splice(index, 0, [priority, [task]]);
			this.running ??= this.setImmediate(this.afterScheduled);
		}
		/**
		* @since 2.0.0
		*/
		afterScheduled = () => {
			this.running = void 0;
			this.runTasks();
		};
		/**
		* @since 2.0.0
		*/
		runTasks() {
			const buckets = this.buckets;
			this.buckets = [];
			for (let i = 0; i < buckets.length; i++) {
				const toRun = buckets[i][1];
				for (let j = 0; j < toRun.length; j++) toRun[j]();
			}
		}
		/**
		* @since 2.0.0
		*/
		flush() {
			while (this.buckets.length > 0) {
				this.running?.();
				this.running = void 0;
				this.runTasks();
			}
		}
	};
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/effect.js
	/** @internal */
	var Interrupt = class extends ReasonBase {
		constructor(fiberId, annotations = constEmptyAnnotations) {
			super("Interrupt", annotations, "Interrupted");
			this.fiberId = fiberId;
		}
		toString() {
			return `Interrupt(${this.fiberId})`;
		}
		toJSON() {
			return {
				_tag: "Interrupt",
				fiberId: this.fiberId
			};
		}
		[symbol](that) {
			return isInterruptReason(that) && this.fiberId === that.fiberId && this.annotations === that.annotations;
		}
		[symbol$1]() {
			return string$1(`${this._tag}:${this.fiberId}`);
		}
	};
	/** @internal */
	var causeInterrupt = (fiberId) => new CauseImpl([new Interrupt(fiberId)]);
	/** @internal */
	var hasFails = (self) => self.reasons.some(isFailReason$1);
	/** @internal */
	var hasDies = (self) => self.reasons.some(isDieReason);
	/**
	* Defects take precedence over typed failures when causes are combined: if
	* the cause contains a `Die`, every `Fail` becomes a `Die`. `Done` signals
	* stay typed so pulls still complete.
	*
	* @internal
	*/
	var causeElectDefects = (self) => hasDies(self) && hasFails(self) ? causeFromReasons(self.reasons.map((reason) => reason._tag === "Fail" && !isDone(reason.error) ? new Die(reason.error, reason.annotations) : reason)) : self;
	/** @internal */
	var hasInterrupts = (self) => self.reasons.some(isInterruptReason);
	/** @internal */
	var causeMap = /*#__PURE__*/ dual(2, (self, f) => {
		let hasFail = false;
		const failures = self.reasons.map((failure) => {
			if (isFailReason$1(failure)) {
				hasFail = true;
				return new Fail(f(failure.error), failure.annotations);
			}
			return failure;
		});
		return hasFail ? causeFromReasons(failures) : self;
	});
	/** @internal */
	var FiberTypeId = "~effect/Fiber";
	var fiberVariance = {
		_A: identity,
		_E: identity
	};
	var nextFiberId = 0;
	var AsyncResource = /*#__PURE__*/ (() => {
		try {
			return globalThis.process?.getBuiltinModule?.("node:async_hooks")?.AsyncResource;
		} catch {
			return;
		}
	})();
	var captureAsyncContext = () => AsyncResource === void 0 ? void 0 : new AsyncResource("effect/Fiber");
	/** @internal */
	var getCurrentFiber = () => globalThis[currentFiberTypeId];
	/** @internal */
	var FiberImpl = class {
		constructor(context, interruptible = true, parent) {
			this.setContext(context);
			this.id = ++nextFiberId;
			this.currentOpCount = 0;
			this.interruptible = interruptible;
			this._stack = [];
			this._observers = void 0;
			this._exit = void 0;
			this._children = void 0;
			this._interruptedCause = void 0;
			this._yielded = void 0;
			this._autoYielded = false;
			this._running = false;
			this._deferredInterrupt = false;
			this._parent = void 0;
			this._asyncContext = void 0;
			this.cache.runtimeMetrics?.recordFiberStart(this.context);
			this.supervisor = this.cache.supervisor;
			this.supervisor?.onStart(this, parent);
		}
		get [FiberTypeId]() {
			return fiberVariance;
		}
		get currentDispatcher() {
			return this._dispatcher ??= this.cache.scheduler.makeDispatcher();
		}
		getRef(ref) {
			return getReferenceUnsafe(this.context, ref);
		}
		addObserver(cb) {
			if (this._exit) {
				cb(this._exit);
				return constVoid;
			}
			(this._observers ??= []).push(cb);
			return () => this.removeObserver(cb);
		}
		removeObserver(cb) {
			if (this._exit || this._observers === void 0) return;
			const index = this._observers.indexOf(cb);
			if (index >= 0) this._observers.splice(index, 1);
		}
		interruptUnsafe(fiberId, annotations) {
			if (this._exit) return;
			let cause = causeInterrupt(fiberId);
			if (this.cache.stackFrame) cause = causeAnnotateMap(cause, /* @__PURE__ */ new Map([[StackTraceKey, this.cache.stackFrame]]));
			if (annotations) cause = causeAnnotateMap(cause, annotations.mapUnsafe);
			this._interruptedCause = this._interruptedCause ? causeAddInterrupts(this._interruptedCause, cause) : cause;
			if (this.interruptible) {
				if (this._running) this._deferredInterrupt = true;
				else this.evaluate(failCause$1(this._interruptedCause));
			}
		}
		pollUnsafe() {
			return this._exit;
		}
		evaluate(effect) {
			if (this._exit) return;
			else if (this._asyncContext !== void 0) {
				const asyncContext = this._asyncContext;
				this._asyncContext = void 0;
				let entered = false;
				try {
					return asyncContext.runInAsyncScope(() => {
						entered = true;
						return this.evaluate(effect);
					});
				} catch (error) {
					if (entered) throw error;
				} finally {
					asyncContext.emitDestroy();
				}
				return this.evaluate(effect);
			} else if (this._yielded !== void 0) {
				const yielded = this._yielded;
				this._yielded = void 0;
				yielded();
			}
			const exit = this.runLoop(effect);
			if (exit === Yield) {
				this._asyncContext = captureAsyncContext();
				return;
			}
			const interruptChildren = fiberMiddleware.interruptChildren && fiberMiddleware.interruptChildren(this, exit);
			if (interruptChildren !== void 0) {
				this.interruptible = false;
				return this.evaluate(interruptChildren);
			}
			this._exit = exit;
			this.cache.runtimeMetrics?.recordFiberEnd(this.context, exit);
			if (this._parent) {
				this._parent._children?.delete(this);
				this._parent = void 0;
			}
			this.supervisor?.onEnd(this, exit);
			if (this._observers !== void 0) {
				const observers = this._observers;
				this._observers = void 0;
				for (let i = 0; i < observers.length; i++) observers[i](exit);
			}
			this._children = void 0;
			this.context = empty$2();
			const cache = this.cache;
			if (cache.span !== void 0 || cache.stackFrame !== void 0) this.cache = {
				...cache,
				span: void 0,
				stackFrame: void 0
			};
		}
		runLoop(effect) {
			const prevFiber = globalThis[currentFiberTypeId];
			globalThis[currentFiberTypeId] = this;
			const prevRunning = this._running;
			this._running = true;
			let yielding = false;
			let resuming = this._autoYielded;
			this._autoYielded = false;
			let current = effect;
			this.currentOpCount = resuming ? 1 : 0;
			try {
				while (true) try {
					if (this._deferredInterrupt) {
						this._deferredInterrupt = false;
						current = failCause$1(this._interruptedCause);
					}
					this.currentOpCount++;
					const cache = this.cache;
					if (!resuming && !yielding && !cache.preventYield && cache.scheduler.shouldYield(this)) {
						yielding = true;
						current = this.yieldNow(current, 0, true);
					} else {
						resuming = false;
						current = cache.tracerContext ? cache.tracerContext(current, this) : current[evaluate](this);
					}
					if (current === Yield) {
						const yielded = this._yielded;
						if ("~effect/Exit" in yielded) {
							this._deferredInterrupt = false;
							this._yielded = void 0;
							return yielded;
						} else if (this._deferredInterrupt) {
							this._yielded = void 0;
							yielded();
							continue;
						}
						return Yield;
					}
				} catch (error) {
					if (!hasProperty$1(current, "~effect/Effect/evaluate")) {
						this._stack.length = 0;
						return exitDie(`Fiber.runLoop: Not a valid effect: ${String(current)}`);
					}
					current = exitDie(error);
				}
			} finally {
				this._running = prevRunning;
				globalThis[currentFiberTypeId] = prevFiber;
			}
		}
		getCont(symbol) {
			if (this._deferredInterrupt) {
				this._deferredInterrupt = false;
				return deferredInterruptCont;
			}
			while (true) {
				const op = this._stack.pop();
				if (!op) return void 0;
				const all = op[contAll];
				if (all !== void 0) {
					const cont = all.call(op, this);
					if (cont) {
						cont[symbol] = cont;
						return cont;
					}
				}
				if (op[symbol]) return op;
			}
		}
		succeedWith(value) {
			if ((++this.currentOpCount & maxInlineSteps - 1) === 0) return exitSucceed(value);
			const cont = this.getCont(contA);
			return cont ? cont[contA](value, this) : this.yieldWith(exitSucceed(value));
		}
		yieldWith(value) {
			this._yielded = value;
			return Yield;
		}
		yieldNow(effect, priority = 0, automatic = false, dispatcher = this.currentDispatcher) {
			let resumed = false;
			dispatcher.scheduleTask(() => {
				if (resumed) return;
				this._autoYielded = automatic;
				this.evaluate(effect);
			}, priority);
			return this.yieldWith(() => {
				resumed = true;
			});
		}
		children() {
			return this._children ??= /* @__PURE__ */ new Set();
		}
		pipe() {
			return pipeArguments(this, arguments);
		}
		setContext(context) {
			const previous = this.context;
			this.context = context;
			if (previous !== void 0 && hasSameCache(previous, context)) return;
			const root = context.cacheRoot;
			const cache = root._fiberCache ??= deriveFiberContextCache(previous, context) ?? makeFiberContextCache(context);
			if (this.cache?.scheduler !== cache.scheduler) this._dispatcher = void 0;
			this.cache = cache;
		}
		get currentSpanLocal() {
			const span = this.cache.span;
			return span?._tag === "Span" ? span : void 0;
		}
	};
	var deriveFiberContextCache = (previous, context) => {
		const overlay = context.overlay;
		const cache = previous?.cacheRoot._fiberCache;
		if (cache === void 0 || overlay === void 0 || overlay.parent !== previous.overlay || context.base !== previous.base) return;
		if (overlay.key === "effect/Tracer/ParentSpan") return {
			...cache,
			span: overlay.value
		};
		if (overlay.key === "effect/References/CurrentStackFrame") return {
			...cache,
			stackFrame: overlay.value
		};
	};
	var makeFiberContextCache = (context) => {
		const get = (key) => getOrUndefinedUnsafe(context, key);
		const currentTracer = get(TracerKey);
		return {
			scheduler: get("effect/Scheduler") ?? getDefaultScheduler(),
			tracer: currentTracer,
			tracerContext: currentTracer?.["context"],
			tracerEnabled: get("effect/References/TracerEnabled") ?? true,
			span: get(ParentSpanKey),
			logLevel: get("effect/References/CurrentLogLevel") ?? "Info",
			minimumLogLevel: get("effect/References/MinimumLogLevel") ?? "Info",
			stackFrame: get(CurrentStackFrameKey),
			runtimeMetrics: get(FiberRuntimeMetricsKey),
			supervisor: get(SupervisorKey),
			maxOpsBeforeYield: get("effect/Scheduler/MaxOpsBeforeYield") ?? 2048,
			preventYield: get("effect/Scheduler/PreventSchedulerYield") ?? false
		};
	};
	var deferredInterruptCont = {
		[contA](_value, fiber) {
			return failCause$1(fiber._interruptedCause);
		},
		[contE](_cause, fiber) {
			return failCause$1(fiber._interruptedCause);
		}
	};
	var maxInlineSteps = 32;
	var fiberMiddleware = { interruptChildren: void 0 };
	var fiberStackAnnotations = (fiber) => {
		if (!fiber.cache.stackFrame) return void 0;
		const annotations = /* @__PURE__ */ new Map();
		annotations.set(InterruptorStackTrace.key, fiber.cache.stackFrame);
		return makeUnsafe$2(annotations);
	};
	/** @internal */
	var fiberAwaitAll = (self) => suspend$1(() => {
		const fibers = Array.from(self);
		return callbackNoSignal((resume) => {
			const exits = [];
			let cancel = void 0;
			function loop() {
				while (exits.length < fibers.length) {
					const fiber = fibers[exits.length];
					if (fiber._exit) {
						exits.push(fiber._exit);
						continue;
					}
					cancel = fiber.addObserver((exit) => {
						exits.push(exit);
						loop();
					});
					return;
				}
				resume(succeed$3(exits));
			}
			loop();
			return sync(() => cancel?.());
		}, fibers);
	});
	/** @internal */
	var fiberInterruptAll = (fibers) => withFiber((parent) => {
		const annotations = fiberStackAnnotations(parent);
		let fiberArr = empty$1();
		for (const fiber of fibers) {
			fiber.interruptUnsafe(parent.id, annotations);
			fiberArr.push(fiber);
		}
		return asVoid(fiberAwaitAll(fiberArr));
	});
	/** @internal */
	var succeed$3 = exitSucceed;
	/** @internal */
	var failCause$1 = exitFailCause;
	/** @internal */
	var fail$3 = exitFail;
	/** @internal */
	var sync = /*#__PURE__*/ makePrimitive({
		op: "Sync",
		[evaluate](fiber) {
			const value = (0, this[args])();
			const cont = fiber.getCont(contA);
			return cont ? cont[contA](value, fiber) : fiber.yieldWith(exitSucceed(value));
		}
	});
	/** @internal */
	var suspend$1 = /*#__PURE__*/ makePrimitive({
		op: "Suspend",
		[evaluate](_fiber) {
			return (0, this[args])();
		}
	});
	/** @internal */
	var failCauseSync$1 = (evaluate) => suspend$1(() => failCause$1(evaluate()));
	/** @internal */
	var die$2 = (defect) => exitDie(defect);
	/** @internal */
	var void_$1 = /*#__PURE__*/ succeed$3(void 0);
	var callbackOptions = /*#__PURE__*/ function() {
		const Proto = /*#__PURE__*/ makePrimitiveProto({
			op: "Async",
			[evaluate](fiber) {
				let resumed = false;
				let yielded = false;
				const controller = this.withSignal ? new AbortController() : void 0;
				const onCancel = this.register.call(fiber.cache.scheduler, (effect) => {
					if (resumed) return;
					resumed = true;
					if (yielded) fiber.evaluate(effect);
					else yielded = effect;
				}, controller?.signal);
				if (yielded !== false) return yielded;
				yielded = true;
				fiber.supervisor?.onBlock(fiber, this.blockedOn);
				fiber.yieldWith(() => {
					resumed = true;
					fiber.supervisor?.onUnblock(fiber);
				});
				const cancel = controller === void 0 ? onCancel : suspend$1(() => {
					controller.abort();
					return onCancel ?? exitVoid;
				});
				if (cancel !== void 0) fiber._stack.push(asyncFinalizer(cancel));
				return Yield;
			}
		});
		const AsyncImpl = function(register, withSignal, blockedOn) {
			this.register = register;
			this.withSignal = withSignal;
			this.blockedOn = blockedOn;
		};
		AsyncImpl.prototype = Proto;
		return function(register, withSignal, blockedOn) {
			return new AsyncImpl(register, withSignal, blockedOn);
		};
	}();
	var asyncFinalizer = /*#__PURE__*/ makePrimitive({
		op: "AsyncFinalizer",
		[contAll](fiber) {
			if (fiber.interruptible) {
				fiber.interruptible = false;
				fiber._stack.push(setInterruptibleTrue);
			}
		},
		[contE](cause, _fiber) {
			return hasInterrupts(cause) ? new ContImpl(combineFinalizerCause(exitFailCause(cause), this[args]), returnPayload, failCause$1(cause)) : failCause$1(cause);
		}
	});
	/**
	* `callback` for a register that never reads the AbortSignal. Internal waits
	* use it because reading `length` from a fresh closure, as `callback` does to
	* decide whether to create a signal, is slow in JavaScriptCore.
	*
	* @internal
	*/
	var callbackNoSignal = (register, blockedOn) => callbackOptions(register, false, blockedOn);
	var fnBody = (bodyOrOptions, pipeables) => typeof bodyOrOptions === "function" ? bodyOrOptions : pipeables.shift().bind(bodyOrOptions.self);
	var defineFunctionLength = (length, fn) => Object.defineProperty(fn, "length", {
		value: length,
		configurable: true
	});
	/** @internal */
	var fnUntracedEager$1 = (bodyOrOptions, ...pipeables) => {
		const body = fnBody(bodyOrOptions, pipeables);
		return defineFunctionLength(body.length, pipeables.length === 0 ? function() {
			return fromIteratorEagerUnsafe(() => body.apply(this, arguments));
		} : function(...args) {
			let effect = fromIteratorEagerUnsafe(() => body.apply(this, args));
			for (const pipeable of pipeables) effect = pipeable(effect, ...args);
			return effect;
		});
	};
	var fromIteratorEagerUnsafe = (evaluate) => {
		try {
			const iterator = evaluate();
			let value = void 0;
			while (true) {
				const state = iterator.next(value);
				if (state.done) return succeed$3(state.value);
				const primitive = state.value;
				if (primitive && primitive._tag === "Success") {
					value = primitive.value;
					continue;
				} else if (primitive && primitive._tag === "Failure") return state.value;
				else {
					let isFirstExecution = true;
					return suspend$1(() => {
						if (isFirstExecution) {
							isFirstExecution = false;
							return flatMap$1(state.value, (value) => fromIteratorUnsafe(iterator, value));
						} else return suspend$1(() => fromIteratorUnsafe(evaluate()));
					});
				}
			}
		} catch (error) {
			return die$2(error);
		}
	};
	var fromIteratorUnsafe = /*#__PURE__*/ function() {
		const Proto = /*#__PURE__*/ makePrimitiveProto({
			op: "Iterator",
			[contA](value, fiber) {
				const iter = this.iterator;
				while (true) {
					const state = iter.next(value);
					if (state.done) return fiber.succeedWith(state.value);
					if (!effectIsExit(state.value)) {
						fiber._stack.push(this);
						return state.value;
					} else if (state.value._tag === "Failure") return state.value;
					value = state.value.value;
				}
			},
			[evaluate](fiber) {
				return this[contA](this.initial, fiber);
			}
		});
		const IteratorImpl = function(iterator, initial) {
			this.iterator = iterator;
			this.initial = initial;
		};
		IteratorImpl.prototype = Proto;
		return function(iterator, initial) {
			return new IteratorImpl(iterator, initial);
		};
	}();
	var evaluateCont = function(fiber) {
		fiber._stack.push(this);
		return this[args];
	};
	var OnSuccessProto = /*#__PURE__*/ makePrimitiveProto({
		op: "OnSuccess",
		[evaluate]: evaluateCont
	});
	var ContImpl = function(self, cont, payload) {
		this[args] = self;
		this[contA] = cont;
		this.payload = payload;
	};
	ContImpl.prototype = OnSuccessProto;
	var returnPayload = function() {
		return this.payload;
	};
	var continuationMarksStack = /*#__PURE__*/ (() => {
		const limit = /*#__PURE__*/ getStackTraceLimit();
		if (limit === 0) return false;
		const marker = "~effect/Effect/stackProbe";
		const probe = { [marker]: function stackProbe() {
			return /* @__PURE__ */ new Error();
		} };
		setStackTraceLimit(1);
		const error = /*#__PURE__*/ probe[marker]();
		setStackTraceLimit(limit);
		return error.stack?.includes("[as " + marker + "]") === true;
	})();
	var mapCont = function(value, fiber) {
		const f = this.payload;
		return fiber.succeedWith(continuationMarksStack ? f(value) : internalCall(() => f(value)));
	};
	var andThenCont = function(value) {
		return (0, this.payload)(value);
	};
	/** @internal */
	var asVoid = (self) => new ContImpl(self, returnPayload, exitVoid);
	/** @internal */
	var flatMap$1 = /*#__PURE__*/ dual(2, (self, f) => new ContImpl(self, andThenCont, f));
	/** @internal */
	var effectIsExit = (effect) => effect[ExitTypeId] !== void 0;
	/** @internal */
	var flatMapEager$1 = /*#__PURE__*/ dual(2, (self, f) => {
		if (effectIsExit(self)) return self._tag === "Success" ? f(self.value) : self;
		return flatMap$1(self, f);
	});
	/** @internal */
	var map$1 = /*#__PURE__*/ dual(2, (self, f) => new ContImpl(self, mapCont, f));
	/** @internal */
	var mapEager$1 = /*#__PURE__*/ dual(2, (self, f) => effectIsExit(self) ? exitMap(self, f) : map$1(self, f));
	/** @internal */
	var exitIsSuccess = (self) => self._tag === "Success";
	/** @internal */
	var exitVoid = /*#__PURE__*/ exitSucceed(void 0);
	/** @internal */
	var exitMap = /*#__PURE__*/ dual(2, (self, f) => self._tag === "Success" ? exitSucceed(f(self.value)) : self);
	/** @internal */
	var catchCause$1 = /*#__PURE__*/ dual(2, (self, f) => catchCauseUnary(self, f.length !== 1 ? (cause) => f(cause) : f));
	var catchCauseUnary = (self, f) => new OnFailureImpl(self, f);
	var OnFailureProto = /*#__PURE__*/ makePrimitiveProto({
		op: "OnFailure",
		[evaluate]: evaluateCont
	});
	var OnFailureImpl = function(self, f) {
		this[args] = self;
		this[contE] = f;
	};
	OnFailureImpl.prototype = OnFailureProto;
	var OnSuccessAndFailureProto = /*#__PURE__*/ makePrimitiveProto({
		op: "OnSuccessAndFailure",
		[evaluate]: evaluateCont
	});
	var OnSuccessAndFailureImpl = function(self, onSuccess, onFailure) {
		this[args] = self;
		this[contA] = onSuccess;
		this[contE] = onFailure;
	};
	OnSuccessAndFailureImpl.prototype = OnSuccessAndFailureProto;
	/** @internal */
	var exit$1 = (self) => effectIsExit(self) ? exitSucceed(self) : exitPrimitive(self);
	var exitPrimitive = /*#__PURE__*/ makePrimitive({
		op: "Exit",
		[evaluate](fiber) {
			fiber._stack.push(this);
			return this[args];
		},
		[contA](value, fiber, exit) {
			return fiber.succeedWith(exit ?? exitSucceed(value));
		},
		[contE](cause, fiber, exit) {
			return fiber.succeedWith(exit ?? exitFailCause(cause));
		}
	});
	var combineFinalizerCause = (exit_, finalizer) => exitIsSuccess(exit_) ? finalizer : catchCauseUnary(finalizer, (cause) => failCause$1(causeElectDefects(causeCombine(exit_.cause, cause))));
	/** @internal */
	var uninterruptible = (self) => withFiber((fiber) => {
		if (!fiber.interruptible) return self;
		fiber.interruptible = false;
		fiber._stack.push(setInterruptibleTrue);
		return self;
	});
	var setInterruptibleTrue = /*#__PURE__*/ (/* @__PURE__ */ makePrimitive({
		op: "SetInterruptible",
		[contAll](fiber) {
			fiber.interruptible = this[args];
			if (fiber._interruptedCause && fiber.interruptible) return () => failCause$1(fiber._interruptedCause);
		}
	}))(true);
	Array.prototype[Symbol.iterator];
	/** @internal */
	var resolveConcurrency = (concurrency) => concurrency === "unbounded" ? Number.POSITIVE_INFINITY : Math.max(1, concurrency ?? 1);
	/** @internal */
	var iterateEager = () => (options) => {
		const onItem = options.onItem;
		const step = options.step;
		const resumeSequential = (state, items, index, end, effect) => flatMap$1(exit$1(effect), (itemExit) => step(state, items[index], itemExit, index) ?? runSequential(state, items, index + 1, end) ?? void_$1);
		const runSequential = (state, items, index = 0, end = items.length) => {
			for (; index < end; index++) {
				const item = items[index];
				const effect = onItem(state, item, index);
				if (!effectIsExit(effect)) return resumeSequential(state, items, index, end, effect);
				const terminal = step(state, item, effect, index);
				if (terminal) return terminal._tag === "Failure" ? terminal : void 0;
			}
		};
		return runSequential;
	};
	var iterateConcurrentImpl = (options) => {
		const onItem = options.onItem;
		const step = options.step;
		return (state, items, opts) => {
			let index = 0;
			const end = opts.end ?? items.length;
			const concurrency = opts.concurrency;
			let done = false;
			let parentFiber;
			let fibers;
			let resume;
			let terminal;
			let effect;
			const failDefect = (error) => {
				const defect = exitDie(error);
				terminal = defect;
				done = true;
				return fibers && fibers.size > 0 ? flatMap$1(uninterruptible(fiberInterruptAll(Array.from(fibers))), () => terminal ?? defect) : defect;
			};
			const go = () => {
				let paused = false;
				for (; !terminal && index < end; index++) {
					const item = items[index];
					const eff = effect ?? onItem(state, item, index);
					if (effectIsExit(eff)) {
						terminal = step(state, item, eff, index);
						if (terminal) break;
					} else if (!parentFiber) {
						fibers = /* @__PURE__ */ new Set();
						return callbackNoSignal((cb) => {
							parentFiber = getCurrentFiber();
							effect = eff;
							resume = cb;
							let result;
							try {
								result = go();
							} catch (error) {
								return cb(failDefect(error));
							}
							if (result) return cb(result);
							return suspend$1(() => {
								terminal ??= exitVoid;
								return flatMap$1(fibers ? fiberInterruptAll(fibers) : void_$1, () => terminal?._tag === "Failure" ? terminal : void_$1);
							});
						}, fibers);
					} else {
						effect = void 0;
						const fiber = forkUnsafe(parentFiber, eff, true, true, "inherit");
						if (fiber._exit) {
							terminal = step(state, item, fiber._exit, index);
							if (terminal) break;
							continue;
						}
						fibers.add(fiber);
						const currentIndex = index;
						fiber.addObserver((exit) => {
							fibers.delete(fiber);
							try {
								if (terminal) {
									if (exit._tag === "Failure") {
										const reasons = exit.cause.reasons.filter((reason) => reason._tag !== "Interrupt");
										if (reasons.length > 0) {
											const cause = causeFromReasons(reasons);
											terminal = exitFailCause(terminal._tag === "Failure" ? causeElectDefects(causeCombine(terminal.cause, cause)) : cause);
										}
									}
								} else {
									const result = step(state, item, exit, currentIndex);
									if (result) {
										terminal = result;
										go();
									}
								}
								if (paused) {
									const eff = go();
									if (eff) resume(eff);
								} else if (done && fibers.size === 0) resume(terminal ?? void_$1);
							} catch (error) {
								resume(failDefect(error));
							}
						});
						if (fibers.size < concurrency) continue;
						paused = true;
						index++;
						return;
					}
				}
				done = true;
				if (terminal) {
					if (fibers && fibers.size > 0) {
						const annotations = fiberStackAnnotations(parentFiber);
						fibers.forEach((f) => f.interruptUnsafe(parentFiber.id, annotations));
						return;
					}
					if (resume || terminal._tag === "Failure") return terminal;
				} else if (resume) {
					if (!fibers) return exitVoid;
					else if (fibers.size === 0) resume(void_$1);
				}
			};
			return go();
		};
	};
	/** @internal */
	var iterateConcurrent = () => (options) => iterateConcurrentImpl(options);
	/** @internal */
	var forkUnsafe = (parent, effect, immediate = false, daemon = false, uninterruptible = false) => {
		const parentRuntime = parent;
		const interruptible = uninterruptible === "inherit" ? parentRuntime.interruptible : !uninterruptible;
		const child = new FiberImpl(parentRuntime.context, interruptible, parentRuntime);
		if (!daemon) {
			parentRuntime.children().add(child);
			child._parent = parentRuntime;
		}
		if (immediate) child.evaluate(effect);
		else {
			child._asyncContext = captureAsyncContext();
			child.yieldNow(effect, 0, false, parentRuntime.currentDispatcher);
		}
		return child;
	};
	var runFiber = (context, effect, options) => {
		const fiber = new FiberImpl(context, options?.uninterruptible !== true);
		fiber.evaluate(effect);
		if (!fiber._exit) {
			const signal = options?.signal;
			if (signal) {
				if (signal.aborted) fiber.interruptUnsafe();
				else {
					const abort = () => fiber.interruptUnsafe();
					signal.addEventListener("abort", abort, { once: true });
					fiber.addObserver(() => signal.removeEventListener("abort", abort));
				}
			}
			options?.onFiberStart?.(fiber);
		}
		return fiber;
	};
	/** @internal */
	var runForkWith = (context) => (effect, options) => runFiber(options?.scheduler ? addUnsafe(context, SchedulerKey, options.scheduler) : context, effect, options);
	/** @internal */
	var runSyncExitWith = (context) => {
		const runFork = runForkWith(context);
		return (effect) => {
			if (effectIsExit(effect)) return effect;
			const scheduler = new MixedScheduler("sync");
			const fiber = runFork(effect, { scheduler });
			fiber._dispatcher?.flush();
			return fiber._exit ?? exitDie(new AsyncFiberError(fiber));
		};
	};
	/** @internal */
	var runSyncExit$1 = /*#__PURE__*/ runSyncExitWith(/*#__PURE__*/ empty$2());
	/** @internal */
	var AsyncFiberErrorTypeId = "~effect/Cause/AsyncFiberError";
	/** @internal */
	var AsyncFiberError = class extends (/*#__PURE__*/ TaggedError$2("AsyncFiberError")) {
		[AsyncFiberErrorTypeId] = AsyncFiberErrorTypeId;
		constructor(fiber) {
			super({
				message: "An asynchronous Effect was executed with Effect.runSync",
				fiber
			});
		}
	};
	var colors = {
		bold: "1",
		red: "31",
		green: "32",
		yellow: "33",
		blue: "34",
		cyan: "36",
		white: "37",
		gray: "90",
		black: "30",
		bgBrightRed: "101"
	};
	colors.gray, colors.blue, colors.green, colors.yellow, colors.red, colors.bgBrightRed, colors.black;
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Cause.js
	/**
	* Narrows a `Reason` to `Fail`.
	*
	* **When to use**
	*
	* Use as a predicate for `Array.filter` to pick out typed `Fail` reasons when
	* iterating over `cause.reasons`.
	*
	* **Example** (Filtering fail reasons)
	*
	* ```ts import.meta.vitest
	* import { Cause } from "effect"
	*
	* const cause = Cause.fail("error")
	* const fails = cause.reasons.filter(Cause.isFailReason)
	* fails[0].error // => "error"
	* ```
	*
	* @see {@link isDieReason} — narrow to `Die`
	* @see {@link isInterruptReason} — narrow to `Interrupt`
	*
	* @stability stable
	* @category guards
	* @since 4.0.0
	*/
	var isFailReason = isFailReason$1;
	/**
	* Creates a `Cause` containing a single `Die` reason with the
	* given defect.
	*
	* **When to use**
	*
	* Use to construct a cause from an untyped defect or unexpected thrown value.
	*
	* **Example** (Creating a die cause)
	*
	* ```ts import.meta.vitest
	* import { Cause } from "effect"
	*
	* Cause.die("Unexpected") // => Cause.fromReasons([Cause.makeDieReason("Unexpected")])
	* ```
	*
	* @see {@link fail} — for typed errors
	* @see {@link interrupt} — for fiber interruptions
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var die$1 = causeDie;
	/**
	* Transforms the typed error values inside a `Cause` using the
	* provided function. Only `Fail` reasons are affected; `Die` and `Interrupt`
	* reasons pass through unchanged.
	*
	* **When to use**
	*
	* Use to transform expected typed failures while preserving defects and
	* interruptions unchanged.
	*
	* **Details**
	*
	* If at least one `Fail` reason exists, this returns a new `Cause`
	* containing the mapped failures. If the cause has no `Fail` reasons, the
	* original cause is returned unchanged.
	*
	* **Example** (Mapping errors to uppercase)
	*
	* ```ts import.meta.vitest
	* import { Cause } from "effect"
	*
	* const cause = Cause.fail("error")
	* const mapped = Cause.map(cause, (e) => e.toUpperCase())
	* const reason = mapped.reasons[0]
	* if (Cause.isFailReason(reason)) {
	*   reason.error // => "ERROR"
	* }
	* ```
	*
	* @stability stable
	* @category mapping
	* @since 2.0.0
	*/
	var map = causeMap;
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Exit.js
	/**
	* Creates a successful Exit containing the given value.
	*
	* **When to use**
	*
	* Use when you need an Exit that contains a known success value.
	*
	* **Details**
	*
	* Returns a `Success<A>` with the provided value. Does not perform any
	* computation.
	*
	* **Example** (Creating a successful Exit)
	*
	* ```ts import.meta.vitest
	* import { Exit } from "effect"
	*
	* Exit.succeed(42) // => Exit.succeed(42)
	* ```
	*
	* @see {@link fail} to create a failed Exit
	* @see {@link void_ void} for a pre-allocated success with no value
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var succeed$2 = exitSucceed;
	/**
	* Creates a failed Exit from a Cause.
	*
	* **When to use**
	*
	* Use when you already have a `Cause<E>` and want to wrap it in an Exit
	* for advanced error handling where you need full control over the Cause
	* structure.
	*
	* **Details**
	*
	* Returns a `Failure<never, E>`. If you only have an error value, use
	* {@link fail} instead.
	*
	* **Example** (Creating a failed Exit from a Cause)
	*
	* ```ts import.meta.vitest
	* import { Cause, Exit } from "effect"
	*
	* Exit.failCause(Cause.fail("Something went wrong")) // => Exit.fail("Something went wrong")
	* ```
	*
	* @see {@link fail} to create a Failure from a plain error value
	* @see {@link die} to create a Failure from a defect
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var failCause = exitFailCause;
	/**
	* Creates a failed Exit from a typed error value.
	*
	* **When to use**
	*
	* Use when you need to represent an expected typed failure as an `Exit`.
	*
	* **Details**
	*
	* The error is wrapped in a `Cause.Fail` internally.
	*
	* Returns a `Failure<never, E>`.
	*
	* **Example** (Creating a failed Exit)
	*
	* ```ts import.meta.vitest
	* import { Exit } from "effect"
	*
	* Exit.fail("Something went wrong") // => Exit.fail("Something went wrong")
	* ```
	*
	* @see {@link succeed} to create a successful Exit
	* @see {@link die} to create a Failure from an unexpected defect
	* @see {@link failCause} to create a Failure from a full Cause
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var fail$2 = exitFail;
	var void_ = exitVoid;
	/**
	* Checks whether an Exit is a Success.
	*
	* **When to use**
	*
	* Use as a type guard to narrow `Exit<A, E>` to `Success<A, E>` and access the
	* `value` property.
	*
	* **Example** (Narrowing to success)
	*
	* ```ts import.meta.vitest
	* import { Exit } from "effect"
	*
	* const exit = Exit.succeed(42)
	*
	* if (Exit.isSuccess(exit)) {
	*   exit.value // => 42
	* }
	* ```
	*
	* @see {@link isFailure} for the opposite check
	* @see {@link match} for exhaustive pattern matching
	*
	* @stability stable
	* @category guards
	* @since 2.0.0
	*/
	var isSuccess = exitIsSuccess;
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/dateTime.js
	/** @internal */
	var TypeId$12 = "~effect/DateTime";
	/** @internal */
	var TimeZoneTypeId = "~effect/DateTime/TimeZone";
	var Proto$4 = {
		[TypeId$12]: TypeId$12,
		pipe() {
			return pipeArguments(this, arguments);
		},
		[NodeInspectSymbol]() {
			return this.toString();
		},
		toJSON() {
			return toDateUtc$1(this).toJSON();
		}
	};
	var ProtoUtc = {
		...Proto$4,
		_tag: "Utc",
		[symbol$1]() {
			return number$1(this.epochMilliseconds);
		},
		[symbol](that) {
			return isDateTime$1(that) && that._tag === "Utc" && this.epochMilliseconds === that.epochMilliseconds;
		},
		toString() {
			return `DateTime.Utc(${toDateUtc$1(this).toJSON()})`;
		}
	};
	var ProtoZoned = {
		...Proto$4,
		_tag: "Zoned",
		[symbol$1]() {
			return combine(number$1(this.epochMilliseconds))(hash(this.zone));
		},
		[symbol](that) {
			return isDateTime$1(that) && that._tag === "Zoned" && this.epochMilliseconds === that.epochMilliseconds && equals$1(this.zone, that.zone);
		},
		toString() {
			return `DateTime.Zoned(${formatIsoZoned(this)})`;
		}
	};
	var ProtoTimeZone = {
		[TimeZoneTypeId]: TimeZoneTypeId,
		[NodeInspectSymbol]() {
			return this.toString();
		}
	};
	({ ...ProtoTimeZone });
	({ ...ProtoTimeZone });
	var cacheSlot = {
		value: void 0,
		enumerable: false,
		writable: true
	};
	var sealedCaches = /*#__PURE__*/ new WeakMap();
	var cacheAccessor = (key, slots) => ({
		get() {
			return Object.isExtensible(this) ? void 0 : sealedCaches.get(this)?.[key];
		},
		set(value) {
			if (Object.isExtensible(this)) {
				for (const slot of slots) Object.defineProperty(this, slot, cacheSlot);
				this[key] = value;
			} else {
				let caches = sealedCaches.get(this);
				if (caches === void 0) {
					caches = {};
					sealedCaches.set(this, caches);
				}
				caches[key] = value;
			}
		}
	});
	var zonedSlots = [
		"partsUtc",
		"adjustedEpochMilliseconds",
		"partsAdjusted"
	];
	Object.defineProperty(ProtoUtc, "partsUtc", cacheAccessor("partsUtc", ["partsUtc"]));
	Object.defineProperties(ProtoZoned, {
		partsUtc: cacheAccessor("partsUtc", zonedSlots),
		adjustedEpochMilliseconds: cacheAccessor("adjustedEpochMilliseconds", zonedSlots),
		partsAdjusted: cacheAccessor("partsAdjusted", zonedSlots)
	});
	/** @internal */
	var isDateTime$1 = (u) => hasProperty(u, TypeId$12);
	/** @internal */
	var toDateUtc$1 = (self) => new Date(self.epochMilliseconds);
	/** @internal */
	var toDate = (self) => {
		if (self._tag === "Utc") return new Date(self.epochMilliseconds);
		else if (self.zone._tag === "Offset") return new Date(self.epochMilliseconds + self.zone.offset);
		else if (self.adjustedEpochMilliseconds !== void 0) return new Date(self.adjustedEpochMilliseconds);
		let bc = false;
		const parts = self.zone.format.formatToParts(self.epochMilliseconds).filter((_) => {
			if (_.type === "era") {
				bc = _.value === "BC";
				return false;
			}
			return _.type !== "literal";
		});
		const year = Number(parts[2].value);
		const date = /* @__PURE__ */ new Date(0);
		date.setUTCFullYear(bc ? 1 - year : year, Number(parts[0].value) - 1, Number(parts[1].value));
		date.setUTCHours(Number(parts[3].value), Number(parts[4].value), Number(parts[5].value), parts[6]?.type === "fractionalSecond" ? Number(parts[6].value) : (self.epochMilliseconds % 1e3 + 1e3) % 1e3);
		self.adjustedEpochMilliseconds = date.getTime();
		return date;
	};
	/** @internal */
	var zonedOffset = (self) => {
		return toDate(self).getTime() - toEpochMillis$1(self);
	};
	var offsetToString = (offset) => {
		const abs = Math.abs(offset);
		let hours = Math.floor(abs / 36e5);
		let minutes = Math.round(abs % 36e5 / 6e4);
		if (minutes === 60) {
			hours += 1;
			minutes = 0;
		}
		return `${offset < 0 ? "-" : "+"}${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
	};
	/** @internal */
	var zonedOffsetIso = (self) => offsetToString(zonedOffset(self));
	/** @internal */
	var toEpochMillis$1 = (self) => self.epochMilliseconds;
	/** @internal */
	var formatIsoOffset = (self) => {
		const date = toDate(self);
		return self._tag === "Utc" ? date.toISOString() : `${date.toISOString().slice(0, -1)}${zonedOffsetIso(self)}`;
	};
	/** @internal */
	var formatIsoZoned = (self) => self.zone._tag === "Offset" ? formatIsoOffset(self) : `${formatIsoOffset(self)}[${self.zone.id}]`;
	globalThis.String;
	/**
	* Creates an `Effect` that always succeeds with a given value.
	*
	* **When to use**
	*
	* Use when an effect should complete successfully with a specific value without any errors
	* or external dependencies.
	*
	* **Example** (Creating a successful effect)
	*
	* ```ts import.meta.vitest
	* import { Effect } from "effect"
	*
	* // Creating an effect that represents a successful scenario
	* //
	* //      ┌─── Effect<number, never, never>
	* //      ▼
	* const success = Effect.succeed(42)
	* Effect.runSync(success) // => 42
	* ```
	*
	* @see {@link fail} to create an effect that represents a failure.
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var succeed$1 = succeed$3;
	/**
	* Creates an `Effect` lazily, delaying construction until it is needed.
	*
	* **When to use**
	*
	* Use when you need to defer the evaluation of an effect until it is required.
	*
	* **Details**
	*
	* `suspend` takes a thunk that represents an effect and delays creating it
	* until the suspended effect is evaluated. This is useful for optimizing
	* expensive computations, managing circular dependencies such as recursive
	* functions, and helping TypeScript unify return types when branches construct
	* different effects. Any side effects or scoped captures inside the thunk are
	* re-executed on each invocation.
	*
	* **Gotchas**
	*
	* If the thunk throws, the thrown value is treated as a defect, not as a typed
	* failure. Use `Effect.try` when a throw should become a typed failure.
	*
	* **Example** (Lazily evaluating side effects)
	*
	* ```ts import.meta.vitest
	* import { Effect } from "effect"
	*
	* let i = 0
	*
	* const bad = Effect.succeed(i++)
	*
	* const good = Effect.suspend(() => Effect.succeed(i++))
	*
	* Effect.runSync(bad) // => 0
	* Effect.runSync(bad) // => 0
	*
	* Effect.runSync(good) // => 1
	* Effect.runSync(good) // => 2
	* ```
	*
	* **Example** (Suspending recursive Fibonacci evaluation)
	*
	* ```ts import.meta.vitest
	* import { Effect } from "effect"
	*
	* const blowsUp = (n: number): Effect.Effect<number> =>
	*   n < 2
	*     ? Effect.succeed(1)
	*     : Effect.zipWith(blowsUp(n - 1), blowsUp(n - 2), (a, b) => a + b)
	*
	* // console.log(Effect.runSync(blowsUp(32)))
	* // crash: JavaScript heap out of memory
	*
	* const allGood = (n: number): Effect.Effect<number> =>
	*   n < 2
	*     ? Effect.succeed(1)
	*     : Effect.zipWith(
	*         Effect.suspend(() => allGood(n - 1)),
	*         Effect.suspend(() => allGood(n - 2)),
	*         (a, b) => a + b
	*       )
	*
	* Effect.runSync(allGood(16)) // => 1597
	* ```
	*
	* **Example** (Helping TypeScript infer recursive effect types)
	*
	* ```ts import.meta.vitest
	* import { Effect } from "effect"
	*
	* //   Without suspend, TypeScript may struggle with type inference.
	* //   Inferred type:
	* //     (a: number, b: number) =>
	* //       Effect<never, Error, never> | Effect<number, never, never>
	* const withoutSuspend = (a: number, b: number) =>
	*   b === 0
	*     ? Effect.fail(new Error("Cannot divide by zero"))
	*     : Effect.succeed(a / b)
	*
	* //   Using suspend to unify return types.
	* //   Inferred type:
	* //     (a: number, b: number) => Effect<number, Error, never>
	* const withSuspend = (a: number, b: number) =>
	*   Effect.suspend(() =>
	*     b === 0
	*       ? Effect.fail(new Error("Cannot divide by zero"))
	*       : Effect.succeed(a / b)
	*   )
	*
	* Effect.runSync(withSuspend(6, 2)) // => 3
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var suspend = suspend$1;
	/**
	* Creates an `Effect` that represents a recoverable error.
	*
	* **When to use**
	*
	* Use to explicitly signal a recoverable error in an `Effect`.
	*
	* **Details**
	*
	* The error keeps propagating unless it is handled. You can handle tagged
	* errors with functions like {@link catchTag} or {@link catchTags}.
	*
	* **Example** (Creating a failed effect)
	*
	* ```ts import.meta.vitest
	* import { Data, Effect } from "effect"
	*
	* class OperationFailedError extends Data.TaggedError("OperationFailedError")<{}> {}
	*
	* //      ┌─── Effect<never, OperationFailedError, never>
	* //      ▼
	* const failure = Effect.fail(
	*   new OperationFailedError()
	* )
	* Effect.runSync(Effect.flip(failure))._tag // => "OperationFailedError"
	* ```
	*
	* @see {@link succeed} to create an effect that represents a successful value.
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var fail$1 = fail$3;
	/**
	* Creates an `Effect` that represents a failure with a `Cause` computed lazily.
	*
	* **When to use**
	*
	* Use to defer computing a full `Cause` until the effect is run.
	*
	* **Details**
	*
	* The cause-producing function is evaluated each time the effect is executed.
	*
	* **Example** (Lazily creating a Cause)
	*
	* ```ts import.meta.vitest
	* import { Cause, Effect } from "effect"
	*
	* const program = Effect.failCauseSync(() =>
	*   Cause.fail("Error computed at runtime")
	* )
	*
	* Effect.runSync(Effect.flip(program)) // => "Error computed at runtime"
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var failCauseSync = failCauseSync$1;
	/**
	* Creates an effect that terminates a fiber with a specified error.
	*
	* **When to use**
	*
	* Use when you need an `Effect` to report an unrecoverable defect instead of a
	* typed error.
	*
	* **Details**
	*
	* The `die` function is used to signal a defect, which represents a critical
	* and unexpected error in the code. When invoked, it produces an effect that
	* does not handle the error and instead terminates the fiber.
	*
	* The error channel of the resulting effect is of type `never`, indicating that
	* it cannot recover from this failure.
	*
	* **Example** (Failing on division by zero)
	*
	* ```ts import.meta.vitest
	* import { Effect, Exit } from "effect"
	*
	* const defect = new Error("Cannot divide by zero")
	* const divide = (a: number, b: number) =>
	*   b === 0
	*     ? Effect.die(defect)
	*     : Effect.succeed(a / b)
	*
	* //      ┌─── Effect<number, never, never>
	* //      ▼
	* const program = divide(1, 0)
	*
	* Effect.runSyncExit(program) // => Exit.die(defect)
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var die = die$2;
	/**
	* Chains effects to produce new `Effect` instances, useful for combining
	* operations that depend on previous results.
	*
	* **When to use**
	*
	* Use when you need to chain multiple effects, ensuring that each
	* step produces a new `Effect` while flattening any nested effects that may
	* occur.
	*
	* **Details**
	*
	* `flatMap` lets you sequence effects so that the result of one effect can be
	* used in the next step. It is similar to `flatMap` used with arrays but works
	* specifically with `Effect` instances, allowing you to avoid deeply nested
	* effect structures.
	*
	* Since effects are immutable, `flatMap` always returns a new effect instead of
	* changing the original one.
	*
	* **Example** (Choosing flatMap syntax variants)
	*
	* ```ts import.meta.vitest
	* import { Effect, pipe } from "effect"
	* const output: Array<unknown> = []
	*
	* const myEffect = Effect.succeed(1)
	* const transformation = (n: number) => Effect.succeed(n + 1)
	*
	* const flatMappedWithPipe = pipe(myEffect, Effect.flatMap(transformation))
	* const flatMappedWithDataFirst = Effect.flatMap(myEffect, transformation)
	* const flatMappedWithMethod = myEffect.pipe(Effect.flatMap(transformation))
	*
	* void output.push(Effect.runSync(Effect.all([
	*   flatMappedWithPipe,
	*   flatMappedWithDataFirst,
	*   flatMappedWithMethod
	* ])))
	* output // => [[2, 2, 2]]
	* ```
	*
	* **Example** (Sequencing dependent effects)
	*
	* ```ts import.meta.vitest
	* import { Data, Effect, pipe } from "effect"
	*
	* class DiscountRateError extends Data.TaggedError("DiscountRateError")<{}> {}
	*
	* // Function to apply a discount safely to a transaction amount
	* const applyDiscount = (
	*   total: number,
	*   discountRate: number
	* ): Effect.Effect<number, DiscountRateError> =>
	*   discountRate === 0
	*     ? Effect.fail(new DiscountRateError())
	*     : Effect.succeed(total - (total * discountRate) / 100)
	*
	* // Simulated asynchronous task to fetch a transaction amount from database
	* const fetchTransactionAmount = Effect.promise(() => Promise.resolve(100))
	*
	* // Chaining the fetch and discount application using `flatMap`
	* const finalAmount = pipe(
	*   fetchTransactionAmount,
	*   Effect.flatMap((amount) => applyDiscount(amount, 5))
	* )
	*
	* await Effect.runPromise(finalAmount) // => 95
	* ```
	*
	* @see {@link tap} for a version that ignores the result of the effect.
	* @stability stable
	* @category sequencing
	* @since 2.0.0
	*/
	var flatMap = flatMap$1;
	/**
	* Transforms an effect to encapsulate both failure and success using the `Exit`
	* data type.
	*
	* **When to use**
	*
	* Use when you need to inspect the full outcome, including typed failures, defects,
	* and interruptions.
	*
	* **Details**
	*
	* `exit` wraps an effect's success or failure inside an `Exit` type, allowing
	* you to handle both cases explicitly.
	*
	* If the running fiber is interrupted in an interruptible region, `exit`
	* does not turn that interruption into an `Exit` value.
	*
	* **Example** (Capturing completion as Exit)
	*
	* ```ts import.meta.vitest
	* import { Effect, Exit } from "effect"
	*
	* const success = Effect.succeed(42)
	* const failure = Effect.fail("Something went wrong")
	*
	* const program1 = Effect.exit(success)
	* const program2 = Effect.exit(failure)
	*
	* Effect.runSync(program1) // => Exit.succeed(42)
	*
	* Effect.runSync(program2) // => Exit.fail("Something went wrong")
	* ```
	*
	* @see {@link catchCause} for fiber interruption versus interruption in a cause
	* @see {@link option} for a version that uses `Option` instead.
	* @see {@link result} for a version that uses `Result` instead.
	*
	* @stability stable
	* @category error handling
	* @since 2.0.0
	*/
	var exit = exit$1;
	/**
	* Runs a recovery effect with the full cause of failure.
	*
	* **When to use**
	*
	* Use when you need to recover from an `Effect` by inspecting the full `Cause`,
	* including recoverable failures, defects, and interruptions, instead of only
	* the typed error value.
	*
	* **Details**
	*
	* The handler can recover from an interruption in the cause, such as one from
	* `Effect.interrupt` or from joining an interrupted fiber.
	*
	* Interruption of the fiber running `catchCause` is different. In an
	* interruptible region, the handler is skipped and the fiber runs its cleanup
	* before exiting. A handler in an uninterruptible region can handle an
	* interruption delivered in an inner interruptible region. A pending request
	* alone neither invokes that handler nor adds an interruption to an unrelated
	* failure while the fiber remains uninterruptible.
	*
	* Defects are unexpected errors that typically shouldn't be recovered from, as
	* they often indicate serious issues. However, in some cases, such as
	* dynamically loaded plugins, controlled recovery might be needed.
	*
	* **Example** (Recovering from full failure causes)
	*
	* ```ts import.meta.vitest
	* import { Cause, Effect } from "effect"
	* const output: Array<unknown> = []
	*
	* // An effect that might fail in different ways
	* const program = Effect.die("Something went wrong")
	*
	* // Recover from any cause (including defects)
	* const recovered = Effect.catchCause(program, (cause) => {
	*   if (Cause.hasDies(cause)) {
	*     return Effect.sync(() => { output.push("Caught defect") }).pipe(
	*       Effect.as("Recovered from defect")
	*     )
	*   }
	*   return Effect.succeed("Unknown error")
	* })
	*
	* void output.push(Effect.runSync(recovered))
	* output // => ["Caught defect", "Recovered from defect"]
	* ```
	*
	* @stability stable
	* @category error handling
	* @since 4.0.0
	*/
	var catchCause = catchCause$1;
	/**
	* Runs an effect synchronously and captures the outcome safely as an `Exit` type, which
	* represents the outcome (success or failure) of the effect.
	*
	* **When to use**
	*
	* Use to find out whether an effect succeeded or failed,
	* including any defects, without dealing with asynchronous operations.
	*
	* **Details**
	*
	* The `Exit` type represents the result of the effect. Successful effects are
	* wrapped in `Success`, and failed effects are wrapped in `Failure` with a
	* `Cause`.
	*
	* If the effect contains asynchronous operations, `runSyncExit` will
	* return an `Failure` with a `Die` cause, indicating that the effect cannot be
	* resolved synchronously.
	*
	* **Example** (Observing synchronous results as Exit)
	*
	* ```ts import.meta.vitest
	* import { Effect, Exit } from "effect"
	*
	* Effect.runSyncExit(Effect.succeed(1)) // => Exit.succeed(1)
	*
	* Effect.runSyncExit(Effect.fail("my error")) // => Exit.fail("my error")
	* ```
	*
	* **Example** (Capturing async work as a Die cause)
	*
	* ```ts import.meta.vitest
	* import { Cause, Effect, Exit } from "effect"
	*
	* const exit = Effect.runSyncExit(Effect.promise(() => Promise.resolve(1)))
	* const isAsyncDie = Exit.isFailure(exit) && Exit.hasDies(exit) && exit.cause.reasons.some(
	*   (reason) => Cause.isDieReason(reason) && Cause.isAsyncFiberError(reason.defect)
	* )
	*
	* isAsyncDie // => true
	* ```
	*
	* @see {@link runSync} for a version that throws on failure.
	*
	* @stability stable
	* @category running
	* @since 2.0.0
	*/
	var runSyncExit = runSyncExit$1;
	/**
	* Applies `map` eagerly when an effect is already resolved.
	*
	* **When to use**
	*
	* Use when an already-resolved effect should apply a success transformation
	* immediately while pending effects still use regular mapping.
	*
	* **Details**
	*
	* Success effects apply the mapping function immediately. Failure effects pass
	* through unchanged, and pending effects fall back to regular `map` behavior.
	*
	* **Example** (Mapping already completed effects)
	*
	* ```ts import.meta.vitest
	* import { Effect } from "effect"
	*
	* // For resolved effects, the mapping is applied immediately
	* const resolved = Effect.succeed(5)
	* const mapped = Effect.mapEager(resolved, (n) => n * 2) // Applied eagerly
	*
	* // For pending effects, behaves like regular map
	* const pending = Effect.delay(Effect.succeed(5), 0)
	* const mappedPending = Effect.mapEager(pending, (n) => n * 2) // Uses regular map
	*
	* await Effect.runPromise(Effect.all([mapped, mappedPending])) // => [10, 10]
	* ```
	*
	* @stability stable
	* @category mapping
	* @since 4.0.0
	*/
	var mapEager = mapEager$1;
	/**
	* Applies `flatMap` eagerly when an effect is already resolved.
	*
	* **When to use**
	*
	* Use when an already-resolved successful effect should bind immediately to the
	* next effect while pending effects still use regular flat mapping.
	*
	* **Details**
	*
	* Success effects apply the flatMap function immediately. Failure effects pass
	* through unchanged, and pending effects fall back to regular `flatMap`
	* behavior.
	*
	* **Example** (Flat mapping eagerly when possible)
	*
	* ```ts import.meta.vitest
	* import { Effect } from "effect"
	*
	* // For resolved effects, the flatMap is applied immediately
	* const resolved = Effect.succeed(5)
	* const flatMapped = Effect.flatMapEager(resolved, (n) => Effect.succeed(n * 2)) // Applied eagerly
	*
	* // For pending effects, behaves like regular flatMap
	* const pending = Effect.delay(Effect.succeed(5), 0)
	* const flatMappedPending = Effect.flatMapEager(
	*   pending,
	*   (n) => Effect.succeed(n * 2)
	* ) // Uses regular flatMap
	*
	* await Effect.runPromise(Effect.all([flatMapped, flatMappedPending])) // => [10, 10]
	* ```
	*
	* @stability stable
	* @category sequencing
	* @since 4.0.0
	*/
	var flatMapEager = flatMapEager$1;
	/**
	* Creates untraced function effects with eager evaluation optimization.
	*
	* **Details**
	*
	* Executes generator functions eagerly when all yielded effects are synchronous,
	* stopping at the first async effect and deferring to normal execution.
	* Additional arguments after the generator body act like `pipe` transforms, and
	* `{ self }` before the body binds `this`, as with {@link fnUntraced}.
	*
	* **Example** (Defining eager untraced effect functions)
	*
	* ```ts import.meta.vitest
	* import { Effect } from "effect"
	*
	* const computation = Effect.fnUntracedEager(function*() {
	*   yield* Effect.succeed(1)
	*   yield* Effect.succeed(2)
	*   return "computed eagerly"
	* })
	*
	* const effect = computation() // Executed immediately if all effects are sync
	* Effect.runSync(effect) // => "computed eagerly"
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var fnUntracedEager = fnUntracedEager$1;
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/BigDecimal.js
	/**
	* Decimal numbers and arithmetic for cases where JavaScript `number` rounding
	* is not precise enough. A `BigDecimal` stores digits as a `bigint` plus a
	* decimal scale, which lets the module parse, compare, add, subtract, multiply,
	* divide, round, and format decimal values such as money, quantities, and
	* measurements.
	*
	* Parsed scales are limited to ±10,000, and operations that align scales throw
	* a `RangeError` when the scales differ by more than 20,000.
	*
	* @stability stable
	* @since 2.0.0
	*/
	var TypeId$11 = "~effect/BigDecimal";
	var BigDecimalProto = {
		[TypeId$11]: TypeId$11,
		[symbol$1]() {
			const normalized = normalize(this);
			return combine(string$1(String(normalized.value)), number$1(normalized.scale));
		},
		[symbol](that) {
			return isBigDecimal(that) && compare(this, that) === 0;
		},
		toString() {
			return `BigDecimal(${format(this)})`;
		},
		toJSON() {
			return {
				_id: "BigDecimal",
				value: String(this.value),
				scale: this.scale
			};
		},
		[NodeInspectSymbol]() {
			return this.toJSON();
		},
		pipe() {
			return pipeArguments(this, arguments);
		}
	};
	/**
	* Checks whether a given value is a `BigDecimal`.
	*
	* **When to use**
	*
	* Use to validate unknown input and narrow it to `BigDecimal`.
	*
	* **Example** (Checking BigDecimal values)
	*
	* ```ts import.meta.vitest
	* import { BigDecimal } from "effect"
	*
	* const decimal = BigDecimal.fromNumber(123.45)
	* BigDecimal.isBigDecimal(decimal) // => false
	* BigDecimal.isBigDecimal(BigDecimal.fromStringUnsafe("123.45")) // => true
	* BigDecimal.isBigDecimal(123.45) // => false
	* BigDecimal.isBigDecimal("123.45") // => false
	* ```
	*
	* @stability stable
	* @category guards
	* @since 2.0.0
	*/
	var isBigDecimal = (u) => hasProperty(u, TypeId$11);
	/**
	* Creates a `BigDecimal` from a `bigint` value and a safe integer scale.
	*
	* **When to use**
	*
	* Use to construct a decimal directly from its unscaled integer value and
	* decimal scale.
	*
	* **Gotchas**
	*
	* Throws a `RangeError` if `scale` is not a safe integer.
	*
	* **Example** (Creating decimals from bigint and scale)
	*
	* ```ts import.meta.vitest
	* import { BigDecimal } from "effect"
	*
	* // Create 123.45 (12345 with scale 2)
	* const decimal = BigDecimal.make(12345n, 2)
	* decimal // => BigDecimal.fromStringUnsafe("123.45")
	*
	* // Create 42 (42 with scale 0)
	* const integer = BigDecimal.make(42n, 0)
	* integer // => BigDecimal.fromBigInt(42n)
	* ```
	*
	* @see {@link fromBigInt} for constructing an integer decimal from a `bigint`
	*
	* @stability stable
	* @category constructors
	* @since 2.0.0
	*/
	var make$7 = (value, scale) => {
		if (!Number.isSafeInteger(scale)) throw new RangeError(`Scale must be a safe integer, got ${scale}`);
		const o = Object.create(BigDecimalProto);
		o.value = value;
		o.scale = scale;
		return o;
	};
	var makeNormalized = (value, scale) => {
		const o = make$7(value, scale);
		o.normalized = o;
		return o;
	};
	var bigint0 = /*#__PURE__*/ BigInt(0);
	var bigint1 = /*#__PURE__*/ BigInt(1);
	var bigint10 = /*#__PURE__*/ BigInt(10);
	var zero = /*#__PURE__*/ makeNormalized(bigint0, 0);
	/**
	* Normalizes a given `BigDecimal` by removing trailing zeros.
	*
	* **When to use**
	*
	* Use to canonicalize decimals that have equivalent values but different
	* internal scales.
	*
	* **Example** (Normalizing trailing zeros)
	*
	* ```ts import.meta.vitest
	* import { BigDecimal } from "effect"
	*
	* const decimal = BigDecimal.normalize(BigDecimal.fromStringUnsafe("123.00000"))
	* const decimalStorage = [decimal.value, decimal.scale] // => [123n, 0]
	*
	* const largeDecimal = BigDecimal.normalize(BigDecimal.fromStringUnsafe("12300000"))
	* const largeDecimalStorage = [largeDecimal.value, largeDecimal.scale] // => [123n, -5]
	* ```
	*
	* @see {@link format} for rendering normalized decimals as strings
	*
	* @stability stable
	* @category scaling
	* @since 2.0.0
	*/
	var normalize = (self) => {
		if (self.normalized === void 0) {
			if (self.value === bigint0) self.normalized = zero;
			else {
				const digits = `${self.value}`;
				const zeros = trailingZeros(digits);
				self.normalized = makeNormalized(BigInt(digits.slice(0, digits.length - zeros)), self.scale - zeros);
			}
		}
		return self.normalized;
	};
	var trailingZeros = (digits) => {
		let end = digits.length;
		while (digits[end - 1] === "0") end--;
		return digits.length - end;
	};
	var MAX_COMPARISON_SCALE_ALIGNMENT = 100;
	var comparisonPowersOfTen = [bigint1];
	var compareBigInt = (self, that) => self === that ? 0 : self < that ? -1 : 1;
	var compareMagnitude = (self, that) => {
		const selfDigits = `${self.value < bigint0 ? -self.value : self.value}`;
		const thatDigits = `${that.value < bigint0 ? -that.value : that.value}`;
		const exponentDifference = BigInt(selfDigits.length - thatDigits.length) - BigInt(self.scale) + BigInt(that.scale);
		if (exponentDifference !== bigint0) return exponentDifference < bigint0 ? -1 : 1;
		const length = Math.max(selfDigits.length, thatDigits.length);
		return String$5(selfDigits.padEnd(length, "0"), thatDigits.padEnd(length, "0"));
	};
	var compare = (self, that) => {
		if (self.scale === that.scale) return compareBigInt(self.value, that.value);
		const selfSign = sign(self);
		const thatSign = sign(that);
		if (selfSign !== thatSign) return selfSign < thatSign ? -1 : 1;
		if (selfSign === 0) return 0;
		const scaleDifference = self.scale - that.scale;
		const absoluteScaleDifference = Math.abs(scaleDifference);
		if (absoluteScaleDifference > MAX_COMPARISON_SCALE_ALIGNMENT) return selfSign === -1 ? compareMagnitude(that, self) : compareMagnitude(self, that);
		const powerOfTen = comparisonPowersOfTen[absoluteScaleDifference] ??= bigint10 ** BigInt(absoluteScaleDifference);
		return scaleDifference > 0 ? compareBigInt(self.value, that.value * powerOfTen) : compareBigInt(self.value * powerOfTen, that.value);
	};
	/**
	* Determines the sign of a given `BigDecimal`.
	*
	* **When to use**
	*
	* Use to classify a `BigDecimal` as negative, zero, or positive.
	*
	* **Example** (Reading decimal signs)
	*
	* ```ts import.meta.vitest
	* import { BigDecimal } from "effect"
	*
	* BigDecimal.sign(BigDecimal.fromStringUnsafe("-5")) // => -1
	* BigDecimal.sign(BigDecimal.fromStringUnsafe("0")) // => 0
	* BigDecimal.sign(BigDecimal.fromStringUnsafe("5")) // => 1
	* ```
	*
	* @stability stable
	* @category math
	* @since 2.0.0
	*/
	var sign = (n) => n.value === bigint0 ? 0 : n.value < bigint0 ? -1 : 1;
	/**
	* Formats a `BigDecimal` as a string.
	*
	* **When to use**
	*
	* Use to render a `BigDecimal` as plain decimal text when possible.
	*
	* **Details**
	*
	* The value is normalized before formatting. Scientific notation is used when
	* the absolute value of the normalized scale is at least `16`; otherwise plain
	* decimal notation is used.
	*
	* **Example** (Formatting decimals)
	*
	* ```ts import.meta.vitest
	* import { BigDecimal } from "effect"
	*
	* BigDecimal.format(BigDecimal.fromStringUnsafe("-5")) // => "-5"
	* BigDecimal.format(BigDecimal.fromStringUnsafe("123.456")) // => "123.456"
	* BigDecimal.format(BigDecimal.fromStringUnsafe("-0.00000123")) // => "-0.00000123"
	* ```
	*
	* @see {@link toExponential} for always rendering scientific notation
	*
	* @stability stable
	* @category converting
	* @since 2.0.0
	*/
	var format = (n) => {
		const normalized = normalize(n);
		if (Math.abs(normalized.scale) >= 16) return toExponential(normalized);
		const negative = normalized.value < bigint0;
		const absolute = `${negative ? -normalized.value : normalized.value}`;
		const digits = normalized.scale > 0 ? absolute.padStart(normalized.scale + 1, "0") : absolute.padEnd(absolute.length - normalized.scale, "0");
		const point = digits.length - normalized.scale;
		const complete = normalized.scale > 0 ? `${digits.slice(0, point)}.${digits.slice(point)}` : digits;
		return negative ? `-${complete}` : complete;
	};
	/**
	* Formats a given `BigDecimal` as a `string` in scientific notation.
	*
	* **When to use**
	*
	* Use to render a `BigDecimal` in scientific notation.
	*
	* **Example** (Formatting decimals exponentially)
	*
	* ```ts import.meta.vitest
	* import { BigDecimal } from "effect"
	*
	* BigDecimal.toExponential(BigDecimal.make(123456n, -5)) // => "1.23456e+10"
	* ```
	*
	* @see {@link format} for plain decimal formatting when possible
	*
	* @stability stable
	* @category converting
	* @since 3.11.0
	*/
	var toExponential = (n) => {
		if (isZero(n)) return "0e+0";
		const normalized = normalize(n);
		const digits = `${normalized.value}`;
		const point = normalized.value < bigint0 ? 2 : 1;
		const head = digits.slice(0, point);
		const tail = digits.slice(point);
		const exp = tail.length - normalized.scale;
		return `${head}${tail === "" ? "" : `.${tail}`}e${exp >= 0 ? "+" : ""}${exp}`;
	};
	/**
	* Checks whether a given `BigDecimal` is `0`.
	*
	* **When to use**
	*
	* Use to test whether a `BigDecimal` is exactly zero.
	*
	* **Example** (Checking zero decimals)
	*
	* ```ts import.meta.vitest
	* import { BigDecimal } from "effect"
	*
	* BigDecimal.isZero(BigDecimal.fromStringUnsafe("0")) // => true
	* BigDecimal.isZero(BigDecimal.fromStringUnsafe("1")) // => false
	* ```
	*
	* @stability stable
	* @category predicates
	* @since 2.0.0
	*/
	var isZero = (n) => n.value === bigint0;
	var typedArrayPrototype = /*#__PURE__*/ Object.getPrototypeOf(Uint8Array.prototype);
	(/*#__PURE__*/ Object.getOwnPropertyDescriptor(typedArrayPrototype, "buffer")).get;
	(/*#__PURE__*/ Object.getOwnPropertyDescriptor(typedArrayPrototype, "byteOffset")).get;
	(/*#__PURE__*/ Object.getOwnPropertyDescriptor(typedArrayPrototype, "byteLength")).get;
	var alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	var codes = /*#__PURE__*/ (/* @__PURE__ */ new Uint8Array(123)).fill(255);
	for (let i = 0; i < 64; i++) codes[/*#__PURE__*/ alphabet.charCodeAt(i)] = i;
	codes[/*#__PURE__*/ "=".charCodeAt(0)] = 0;
	({ ...BaseProto });
	({ ...BaseProto });
	({ ...PipeInspectableProto });
	BaseProto.toString, BaseProto[NodeInspectSymbol];
	({ ...PipeInspectableProto });
	/** @internal */
	var SENTINELS_ANNOTATION_KEY = "~sentinels";
	/** @internal */
	var CONSTRUCTOR_ANNOTATION_KEY = "~constructor";
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/schema/parser.js
	/** @internal */
	var missing = /*#__PURE__*/ Symbol.for("effect/schema/parser/missing");
	/** @internal */
	var succeed = succeed$2;
	/** @internal */
	var missingExit = /*#__PURE__*/ succeed(missing);
	/** @internal */
	var sameExit = /*#__PURE__*/ Object.assign(/*#__PURE__*/ succeed(missing), { [missing]: true });
	/** @internal */
	var isSameExit = (result) => result[missing] === true;
	/** @internal */
	var toOption = (value) => value === missing ? none() : some(value);
	/** @internal */
	var fromOptionExit = (option) => option._tag === "None" ? missingExit : succeed(option.value);
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/SchemaIssue.js
	/**
	* Describes problems found while decoding, encoding, or checking data with
	* schemas.
	*
	* An `Issue` records what failed and, for nested data, where the failure
	* happened. The Schema system uses these values for missing keys, unexpected
	* keys, invalid types, invalid values, failed filters, failed transformations,
	* and alternatives that did not match. This module also formats issues.
	*
	* @stability stable
	* @since 4.0.0
	*/
	var TypeId$6 = "~effect/SchemaIssue/Issue";
	/**
	* Returns `true` if the given value is an {@link Issue}.
	*
	* **When to use**
	*
	* Use when you need to narrow an `unknown` value to `Issue` in error-handling
	* code, such as distinguishing an `Issue` from other error types in a catch-all
	* handler.
	*
	* **Details**
	*
	* - Checks for the internal `TypeId` brand on the value.
	*
	* **Example** (Type-guarding an unknown error)
	*
	* ```ts import.meta.vitest
	* import { SchemaIssue } from "effect"
	*
	* const issue = new SchemaIssue.MissingKey(undefined)
	* SchemaIssue.isIssue(issue) // => true
	* SchemaIssue.isIssue("not an issue") // => false
	* ```
	*
	* @see {@link Issue}
	*
	* @stability stable
	* @category guards
	* @since 4.0.0
	*/
	function isIssue(u) {
		return hasProperty(u, TypeId$6) && u[TypeId$6] === TypeId$6;
	}
	var IssueNodeImpl = class {
		[TypeId$6] = TypeId$6;
		constructor(input, options) {
			if (options?.reportInput === true && input !== missing) this.input = input;
		}
	};
	/**
	* Constructs a schema issue for a failed refinement check.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Filter$1 = class extends IssueNodeImpl {
		_tag = "Filter";
		/**
		* The filter that failed.
		*/
		filter;
		/**
		* The issue that occurred.
		*/
		issue;
		constructor(filter, issue, input, options) {
			super(input, options);
			this.filter = filter;
			this.issue = issue;
		}
	};
	/**
	* Constructs a schema issue for a failed transformation.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Encoding = class extends IssueNodeImpl {
		_tag = "Encoding";
		/**
		* The schema that caused the issue.
		*/
		ast;
		/**
		* The issue that occurred.
		*/
		issue;
		constructor(ast, issue, input, options) {
			super(input, options);
			this.ast = ast;
			this.issue = issue;
		}
	};
	/**
	* Constructs a schema issue that points to a nested location.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Pointer = class extends IssueNodeImpl {
		_tag = "Pointer";
		/**
		* The path to the location in the input that caused the issue.
		*/
		path;
		/**
		* The issue that occurred.
		*/
		issue;
		constructor(path, issue) {
			super();
			this.path = path;
			this.issue = issue;
		}
	};
	/**
	* Constructs a schema issue for a missing key or tuple index.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var MissingKey = class extends IssueNodeImpl {
		_tag = "MissingKey";
		/**
		* The metadata for the issue.
		*/
		annotations;
		constructor(annotations) {
			super();
			this.annotations = annotations;
		}
	};
	/**
	* Constructs a schema issue for an unexpected key or tuple index.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var UnexpectedKey = class extends IssueNodeImpl {
		_tag = "UnexpectedKey";
		/**
		* The schema that caused the issue.
		*/
		ast;
		constructor(ast, input, options) {
			super(input, options);
			this.ast = ast;
		}
	};
	/**
	* Constructs a schema issue that groups multiple child issues.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Composite = class extends IssueNodeImpl {
		_tag = "Composite";
		/**
		* The schema that caused the issue.
		*/
		ast;
		/**
		* The issues that occurred.
		*/
		issues;
		constructor(ast, issues, input, options) {
			super(input, options);
			this.ast = ast;
			this.issues = issues;
		}
	};
	/**
	* Constructs a schema issue for an input with an invalid runtime type.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var InvalidType = class extends IssueNodeImpl {
		_tag = "InvalidType";
		/**
		* The schema that caused the issue.
		*/
		ast;
		constructor(ast, input, options) {
			super(input, options);
			this.ast = ast;
		}
	};
	/**
	* Constructs a schema issue for a value that violates a constraint.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var InvalidValue = class extends IssueNodeImpl {
		_tag = "InvalidValue";
		/**
		* The metadata for the issue.
		*/
		annotations;
		constructor(annotations, input, options) {
			super(input, options);
			this.annotations = annotations;
		}
	};
	/**
	* Constructs a schema issue for a value that matches no union member.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var AnyOf = class extends IssueNodeImpl {
		_tag = "AnyOf";
		/**
		* The schema that caused the issue.
		*/
		ast;
		/**
		* The issues that occurred.
		*/
		issues;
		constructor(ast, issues, input, options) {
			super(input, options);
			this.ast = ast;
			this.issues = issues;
		}
	};
	/**
	* Constructs a schema issue for a value that matches multiple union members.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var OneOf = class extends IssueNodeImpl {
		_tag = "OneOf";
		/**
		* The schema that caused the issue.
		*/
		ast;
		/**
		* The schemas that were successful.
		*/
		successes;
		constructor(ast, successes, input, options) {
			super(input, options);
			this.ast = ast;
			this.successes = successes;
		}
	};
	function makeFilterIssue(entry, input, options) {
		if (isIssue(entry)) return entry;
		if (typeof entry === "string") return new InvalidValue({ message: entry }, input, options);
		const inner = typeof entry.issue === "string" ? new InvalidValue({ message: entry.issue }, input, options) : entry.issue;
		return new Pointer(entry.path, inner);
	}
	/** @internal */
	function makeSingle(out, input, options) {
		if (out === void 0) return;
		if (typeof out === "boolean") return out ? void 0 : new InvalidValue(void 0, input, options);
		return makeFilterIssue(out, input, options);
	}
	/** @internal */
	function normalizeFilterOutput(ast, out, input, options) {
		if (Array.isArray(out)) {
			if (!isReadonlyArrayNonEmpty(out)) return;
			return out.length === 1 ? makeFilterIssue(out[0], input, options) : new Composite(ast, map$2(out, (entry) => makeFilterIssue(entry, input, options)), input, options);
		}
		return makeSingle(out, input, options);
	}
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/schema/cause.js
	/** @internal */
	function getSchemaIssue(cause) {
		let issue;
		for (const reason of cause.reasons) {
			if (!isFailReason(reason) || !isIssue(reason.error)) return;
			issue ??= reason.error;
		}
		return issue;
	}
	/** @internal */
	function getSchemaIssueOrThrow(cause, message) {
		const issue = getSchemaIssue(cause);
		if (issue === void 0) throw new Error(message, { cause });
		return issue;
	}
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/SchemaGetter.js
	var makeGetter = (fields) => Object.assign(Object.create(Prototype$1), fields);
	var passthrough_$1 = /*#__PURE__*/ makeGetter({ _tag: "Passthrough" });
	function passthrough$1() {
		return passthrough_$1;
	}
	/**
	* Creates a getter that applies a pure function to present values.
	*
	* **When to use**
	*
	* Use when you need a schema getter for a pure, infallible transformation
	* between types.
	* - Building encode/decode pairs for `Schema.decodeTo`.
	*
	* **Details**
	*
	* - This is the most commonly used constructor.
	* - Transforms `Some(e)` to `Some(f(e))` and leaves `None` unchanged.
	* - Skips `None` inputs — only called when a value is present.
	* - Never fails.
	*
	* **Example** (Transforming strings to numbers)
	*
	* ```ts import.meta.vitest
	* import { Schema, SchemaGetter } from "effect"
	*
	* const NumberFromString = Schema.String.pipe(
	*   Schema.decodeTo(Schema.Number, {
	*     decode: SchemaGetter.transform((s) => Number(s)),
	*     encode: SchemaGetter.transform((n) => String(n))
	*   })
	* )
	* Schema.decodeSync(NumberFromString)("42") // => 42
	* ```
	*
	* @see {@link transformEffect} when the transformation returns an `Effect`
	* @see {@link transformOptional} when you need to handle `None` inputs
	* @see {@link passthrough} when no transformation is needed
	*
	* @stability stable
	* @category transforming
	* @since 4.0.0
	*/
	function transform$1(f) {
		return makeGetter({
			_tag: "Transform",
			transform: f
		});
	}
	/**
	* Coerces any value to a `number` using the global `Number()` constructor.
	*
	* **When to use**
	*
	* Use when you need a schema getter to coerce a present encoded value to a
	* number with `Number()`.
	*
	* **Details**
	*
	* The getter is pure, never fails, and delegates to `globalThis.Number`. It may
	* produce `NaN` for non-numeric inputs.
	*
	* **Example** (Coercing to a number)
	*
	* ```ts import.meta.vitest
	* import { Effect, Option, SchemaGetter } from "effect"
	*
	* const toNumber = SchemaGetter.Number<string>()
	* Effect.runSync(SchemaGetter.run(toNumber, Option.some("42"), {})) // => Option.some(42)
	* ```
	*
	* @see {@link transformEffect} for effectful or validated number parsing
	*
	* @stability stable
	* @category converting
	* @since 4.0.0
	*/
	function Number$3() {
		return transform$1(globalThis.Number);
	}
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/SchemaTransformation.js
	/**
	* Constructs schema middleware from its decode and encode functions.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Middleware = class extends Class$1 {
		_tag = "Middleware";
		decode;
		encode;
		constructor(decode, encode) {
			super();
			this.decode = decode;
			this.encode = encode;
		}
		flip() {
			return new Middleware(this.encode, this.decode);
		}
	};
	var TypeId$5 = "~effect/SchemaTransformation/Transformation";
	/**
	* Constructs a bidirectional schema transformation from its decode and encode getters.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Transformation = class extends Class$1 {
		[TypeId$5] = TypeId$5;
		_tag = "Transformation";
		decode;
		encode;
		constructor(decode, encode) {
			super();
			this.decode = decode;
			this.encode = encode;
		}
		flip() {
			return new Transformation(this.encode, this.decode);
		}
	};
	/**
	* Returns `true` if `u` is a `Transformation` instance.
	*
	* **When to use**
	*
	* Use to check whether a value is already a schema transformation before
	* wrapping it.
	*
	* **Details**
	*
	* - Pure predicate, no side effects.
	* - Acts as a TypeScript type guard.
	*
	* **Example** (Checking a value)
	*
	* ```ts import.meta.vitest
	* import { SchemaTransformation } from "effect"
	*
	* SchemaTransformation.isTransformation(SchemaTransformation.trim()) // => true
	* SchemaTransformation.isTransformation({ decode: null, encode: null }) // => false
	* ```
	*
	* @see {@link Transformation}
	* @see {@link makeTransformation}
	*
	* @stability stable
	* @category guards
	* @since 4.0.0
	*/
	function isTransformation(u) {
		return hasProperty(u, TypeId$5) && u[TypeId$5] === TypeId$5;
	}
	/**
	* Constructs a `Transformation` from an object with `decode` and `encode`
	* `Getter`s. If the input is already a `Transformation`, returns it as-is.
	*
	* **When to use**
	*
	* Use when you already have schema getter instances and want to pair them into
	* a schema transformation.
	* - You want idempotent wrapping (won't double-wrap).
	*
	* **Details**
	*
	* - Returns the input unchanged if it is already a `Transformation`.
	*
	* **Example** (Wrapping existing getters)
	*
	* ```ts import.meta.vitest
	* import { SchemaGetter, SchemaTransformation } from "effect"
	*
	* const t = SchemaTransformation.makeTransformation({
	*   decode: SchemaGetter.transform<number, string>((s) => Number(s)),
	*   encode: SchemaGetter.transform<string, number>((n) => String(n))
	* })
	* t._tag // => "Transformation"
	* ```
	*
	* @see {@link transform} — simpler constructor from pure functions
	* @see {@link transformEffect} — constructor from effectful functions
	* @see {@link Transformation}
	*
	* @stability stable
	* @category constructors
	* @since 3.10.0
	*/
	var makeTransformation = (options) => {
		if (isTransformation(options)) return options;
		return new Transformation(options.decode, options.encode);
	};
	var passthrough_ = /*#__PURE__*/ new Transformation(/*#__PURE__*/ passthrough$1(), /*#__PURE__*/ passthrough$1());
	function passthrough() {
		return passthrough_;
	}
	/**
	* Decodes a `string` into a `number` and encodes a `number` back to a
	* `string`.
	*
	* **When to use**
	*
	* Use when you need a schema transformation to parse numeric strings from APIs,
	* form data, or URL parameters.
	*
	* **Details**
	*
	* Decoding coerces the string to a number like `Number(s)`. Encoding coerces
	* the number to a string like `String(n)`, except that negative zero is
	* preserved as `"-0"`. This does not validate that the result is finite;
	* combine with `Schema.Finite` or `Schema.Int` for stricter checks.
	*
	* **Example** (Converting a string to a number)
	*
	* ```ts import.meta.vitest
	* import { Schema, SchemaTransformation } from "effect"
	*
	* const schema = Schema.String.pipe(
	*   Schema.decodeTo(Schema.Number, SchemaTransformation.numberFromString)
	* )
	* Schema.decodeSync(schema)("42") // => 42
	* ```
	*
	* @see {@link bigintFromString}
	* @see {@link transform}
	*
	* @stability stable
	* @category converting
	* @since 4.0.0
	*/
	var numberFromString = /*#__PURE__*/ new Transformation(/*#__PURE__*/ Number$3(), /*#__PURE__*/ transform$1((n) => Object.is(n, -0) ? "-0" : globalThis.String(n)));
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/SchemaAST.js
	/**
	* Represents Effect schemas as runtime trees.
	*
	* Every `Schema` has an AST made from nodes for declarations, primitives,
	* literals, arrays, objects, unions, suspended schemas, checks, annotations,
	* encoding links, and parsing context. Most users work with the higher-level
	* `Schema` module. Use `SchemaAST` when you need to inspect schema nodes, build
	* ASTs programmatically, change encoded or decoded views, collect issues, or
	* run low-level schema checks.
	*
	* @stability stable
	* @since 4.0.0
	*/
	function makeGuard(tag) {
		return (ast) => ast._tag === tag;
	}
	/**
	* Narrows an {@link AST} to {@link Declaration}.
	*
	* **When to use**
	*
	* Use to recognize declaration AST nodes before running declaration-specific
	* handling.
	*
	* @see {@link Declaration} for the AST node type narrowed by this guard
	*
	* @stability stable
	* @category guards
	* @since 3.10.0
	*/
	var isDeclaration = /*#__PURE__*/ makeGuard("Declaration");
	/**
	* Narrows an {@link AST} to {@link Never}.
	*
	* **When to use**
	*
	* Use to detect the AST node for a schema that can never match before handling
	* other schema variants.
	*
	* @see {@link Never} for the AST node type narrowed by this guard
	* @see {@link never} for the singleton `Never` AST instance
	*
	* @stability stable
	* @category guards
	* @since 4.0.0
	*/
	var isNever = /*#__PURE__*/ makeGuard("Never");
	/**
	* Narrows an {@link AST} to {@link Literal}.
	*
	* **When to use**
	*
	* Use to recognize exact string, number, boolean, or bigint literal AST nodes.
	*
	* @see {@link Literal} for the AST node type narrowed by this guard
	* @see {@link LiteralValue} for the values stored by literal nodes
	*
	* @stability stable
	* @category guards
	* @since 3.10.0
	*/
	var isLiteral = /*#__PURE__*/ makeGuard("Literal");
	/**
	* Narrows an {@link AST} to {@link UniqueSymbol}.
	*
	* @stability stable
	* @category guards
	* @since 3.10.0
	*/
	var isUniqueSymbol = /*#__PURE__*/ makeGuard("UniqueSymbol");
	/**
	* Narrows an {@link AST} to {@link Arrays}.
	*
	* **When to use**
	*
	* Use to recognize array-like AST nodes before reading their element, rest, or
	* mutability metadata.
	*
	* @see {@link Arrays} for the AST node type narrowed by this guard
	*
	* @stability stable
	* @category guards
	* @since 4.0.0
	*/
	var isArrays = /*#__PURE__*/ makeGuard("Arrays");
	/**
	* Narrows an {@link AST} to {@link Objects}.
	*
	* @stability stable
	* @category guards
	* @since 4.0.0
	*/
	var isObjects = /*#__PURE__*/ makeGuard("Objects");
	/**
	* Narrows an {@link AST} to {@link Suspend}.
	*
	* @stability stable
	* @category guards
	* @since 3.10.0
	*/
	var isSuspend = /*#__PURE__*/ makeGuard("Suspend");
	/**
	* Constructs a {@link Link}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Link = class {
		to;
		transformation;
		constructor(to, transformation) {
			this.to = to;
			this.transformation = transformation;
		}
	};
	/** @internal */
	var defaultParseOptions = {};
	/**
	* Constructs a {@link Context}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Context = class {
		isOptional;
		isMutable;
		/** Used for constructor default values (e.g. `withConstructorDefault` API) */
		constructorDefault;
		annotations;
		constructor(isOptional, isMutable, constructorDefault = void 0, annotations = void 0) {
			this.isOptional = isOptional;
			this.isMutable = isMutable;
			this.constructorDefault = constructorDefault;
			this.annotations = annotations;
		}
	};
	var TypeId$4 = "~effect/Schema";
	var ASTNodeImpl = class {
		[TypeId$4] = TypeId$4;
		annotations;
		checks;
		encoding;
		context;
		constructor(annotations = void 0, checks = void 0, encoding = void 0, context = void 0) {
			this.annotations = annotations;
			this.checks = checks;
			this.encoding = encoding;
			this.context = context;
		}
		toString() {
			return `<${this._tag}>`;
		}
	};
	function flipChecks(ast) {
		return ast.checks === ast.encodingChecks ? ast : copy(ast, {
			checks: ast.encodingChecks,
			encodingChecks: ast.checks,
			encoding: void 0
		});
	}
	/**
	* Constructs a {@link Declaration}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Declaration = class extends ASTNodeImpl {
		_tag = "Declaration";
		typeParameters;
		run;
		encodingChecks;
		/**
		* Parser factory {@link flip} swaps in, so a declaration can behave
		* differently when encoding. `undefined` reuses `run`.
		*/
		encodingRun;
		constructor(typeParameters, run, annotations, checks, encoding, context, encodingChecks, encodingRun) {
			super(annotations, checks, encoding, context);
			this.typeParameters = typeParameters;
			this.run = run;
			this.encodingChecks = encodingChecks;
			this.encodingRun = encodingRun;
		}
		/** @internal */
		getParser() {
			let run;
			return (input, options) => {
				if (input === missing) return missingExit;
				run ??= this.run(this.typeParameters);
				try {
					return run(input, this, options);
				} catch (error) {
					return die(error);
				}
			};
		}
		/** @internal */
		recur(recur) {
			const typeParameters = mapOrSame(this.typeParameters, recur);
			return typeParameters === this.typeParameters ? this : copy(this, {
				typeParameters,
				encoding: void 0
			});
		}
		/** @internal */
		flip(recur) {
			const out = flipChecks(this.recur(recur));
			return this.run === this.encodingRun ? out : copy(out, {
				run: this.encodingRun ?? this.run,
				encodingRun: this.run,
				encoding: void 0
			});
		}
		/** @internal */
		getExpected() {
			const expected = this.annotations?.expected;
			if (typeof expected === "string") return expected;
			return "<Declaration>";
		}
	};
	/**
	* Constructs a {@link Unknown}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Unknown = class extends ASTNodeImpl {
		_tag = "Unknown";
		/** @internal */
		getParser() {
			return fromRefinement(this, isUnknown);
		}
		/** @internal */
		getExpected() {
			return "unknown";
		}
	};
	/**
	* Provides the singleton {@link Unknown} AST instance.
	*
	* **When to use**
	*
	* Use when you need the reusable AST singleton for a schema node that accepts
	* every value while keeping parsed values opaque.
	*
	* @see {@link any} for the singleton that accepts every value as `any`
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var unknown = /*#__PURE__*/ new Unknown();
	/**
	* Constructs a {@link Literal}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Literal$1 = class extends ASTNodeImpl {
		_tag = "Literal";
		literal;
		constructor(literal, annotations, checks, encoding, context) {
			super(annotations, checks, encoding, context);
			if (typeof literal === "number" && !globalThis.Number.isFinite(literal)) throw new Error(`A numeric literal must be finite, got ${format$1(literal)}`);
			this.literal = literal;
		}
		/** @internal */
		getParser() {
			return fromConst(this, this.literal);
		}
		/** @internal */
		matchPart(s, _options) {
			return s === globalThis.String(this.literal) ? this.literal : void 0;
		}
		/** @internal */
		toCodecJson() {
			return typeof this.literal === "bigint" ? literalToString(this) : this;
		}
		/** @internal */
		toCodecStringTree() {
			return typeof this.literal === "string" ? this : literalToString(this);
		}
		/** @internal */
		getExpected() {
			return typeof this.literal === "string" ? JSON.stringify(this.literal) : globalThis.String(this.literal);
		}
	};
	function literalToString(ast) {
		const literalAsString = globalThis.String(ast.literal);
		return replaceEncoding(ast, [new Link(new Literal$1(literalAsString), new Transformation(transform$1(() => ast.literal), transform$1(() => literalAsString)))]);
	}
	/**
	* Constructs a {@link String}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var String$2 = class extends ASTNodeImpl {
		_tag = "String";
		/** @internal */
		getParser() {
			return fromRefinement(this, isString$1);
		}
		/** @internal */
		matchPart(s, options) {
			const checks = this.checks;
			return checks && !options.disableChecks && collectIssues(checks, s, void 0, this, options) ? void 0 : s;
		}
		/** @internal */
		getExpected() {
			return "string";
		}
	};
	/**
	* Provides the singleton {@link String} AST instance.
	*
	* **When to use**
	*
	* Use as the shared `SchemaAST` node for unconstrained JavaScript strings.
	*
	* @see {@link String} for the AST node class
	* @see {@link isString} for narrowing an AST to a string node
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var string = /*#__PURE__*/ new String$2();
	/**
	* Constructs a {@link Number}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Number$2 = class extends ASTNodeImpl {
		_tag = "Number";
		/** @internal */
		getParser() {
			return fromRefinement(this, isNumber);
		}
		/** @internal */
		matchKey(s, options) {
			return this._match(isStringNumberRegExp, s, options);
		}
		/** @internal */
		matchPart(s, options) {
			return this._match(isStringFiniteRegExp, s, options);
		}
		_match(regexp, s, options) {
			if (!regexp.test(s)) return void 0;
			const value = globalThis.Number(s);
			if (options.disableChecks || !this.checks) return value;
			return collectIssues(this.checks, value, void 0, this, options) ? void 0 : value;
		}
		/** @internal */
		toCodecJson() {
			if (this.checks && (hasCheck(this.checks, "effect/schema/isFinite") || hasCheck(this.checks, "effect/schema/isInt"))) return this;
			return replaceEncoding(this, [numberToJson]);
		}
		/** @internal */
		toCodecStringTree() {
			if (this.toCodecJson() === this) return replaceEncoding(this, [finiteToString]);
			return replaceEncoding(this, [numberToString]);
		}
		/** @internal */
		getExpected() {
			return "number";
		}
	};
	function hasCheck(checks, id) {
		return checks.some((check) => check.annotations?.representation?.id === id || check._tag === "FilterGroup" && hasCheck(check.checks, id));
	}
	/**
	* Provides the singleton {@link Number} AST instance.
	*
	* **When to use**
	*
	* Use when you need the canonical `SchemaAST` node for schemas that accept any
	* JavaScript number value.
	*
	* @see {@link Number} for the AST node class and serialization behavior
	* @see {@link Literal} for exact finite numeric literal AST nodes
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var number = /*#__PURE__*/ new Number$2();
	/**
	* Constructs a {@link Arrays}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Arrays = class extends ASTNodeImpl {
		_tag = "Arrays";
		isMutable;
		elements;
		rest;
		encodingChecks;
		constructor(isMutable, elements, rest, annotations, checks, encoding, context, encodingChecks) {
			super(annotations, checks, encoding, context);
			this.isMutable = isMutable;
			this.elements = elements;
			this.rest = rest;
			this.encodingChecks = encodingChecks;
			let hasOptional = false;
			for (let i = 0; i < elements.length; i++) if (isOptional(elements[i])) hasOptional = true;
			else if (hasOptional) throw new Error("A required element cannot follow an optional element. ts(1257)");
			if (hasOptional && rest.length > 1) throw new Error("A required element cannot follow an optional element. ts(1257)");
			for (let i = 1; i < rest.length; i++) if (isOptional(rest[i])) throw new Error("An optional element cannot follow a rest element. ts(1266)");
		}
		/** @internal */
		getParser(compile, compileField = compile) {
			const ast = this;
			let elements;
			let rest;
			let itemRefinement;
			const elementLen = ast.elements.length;
			const tailLen = Math.max(0, ast.rest.length - 1);
			function getParser(tailThreshold, index) {
				if (index < elementLen) return elements[index];
				else if (index >= tailThreshold) return rest[index - tailThreshold + 1];
				return rest[0];
			}
			const finish = (state) => {
				const { input, len, options } = state;
				if (ast.rest.length === 0 && len > elementLen) for (let i = elementLen; i < len; i++) {
					const unexpected = new UnexpectedKey(ast, input[i], options);
					const failure = addIssue(state, ast, new Pointer([i], unexpected));
					if (failure) return failure;
				}
				if (state.issues) return fail$1(new Composite(ast, state.issues, input, options));
				return succeed(state.output);
			};
			const parse = (input, options) => {
				const len = input.length;
				const concurrency = options.concurrency === void 0 ? 1 : resolveConcurrency(options.concurrency);
				const output = [];
				const refinement = concurrency === 1 ? itemRefinement : void 0;
				let start = 0;
				let item;
				if (refinement !== void 0) {
					while (start < len && refinement(item = input[start])) output[start++] = item;
					if (start === len) return succeed(output);
				}
				const state = {
					ast,
					getParser,
					input,
					len,
					tailThreshold: Math.max(elementLen, len - tailLen),
					output,
					issues: void 0,
					options
				};
				if (refinement !== void 0) {
					const exit = rest[0].parser(item, options);
					const terminal = stepArray(state, item, exit, start++);
					if (terminal) return terminal;
				}
				const end = ast.rest.length === 0 ? elementLen : Math.max(len, elementLen + tailLen);
				const eff = concurrency === 1 ? parseArray(state, input, start, end) : parseArrayConcurrent(state, input, {
					concurrency,
					end
				});
				if (!eff) return finish(state);
				if (effectIsExit(eff)) return flatMapEager(eff, () => finish(state));
				let first = true;
				return suspend(() => {
					if (!first) return parse(input, options);
					first = false;
					return flatMap(eff, () => finish(state));
				});
			};
			return (input, options) => {
				if (input === missing) return missingExit;
				try {
					if (!Array.isArray(input)) return fail$1(new InvalidType(ast, input, options));
					if (!elements) {
						elements = ast.elements.map((ast) => ({
							ast,
							parser: compileField(ast)
						}));
						rest = ast.rest.map((ast) => ({
							ast,
							parser: compileField(ast)
						}));
						if (elementLen === 0 && rest.length === 1) itemRefinement = refinements.get(rest[0].parser);
					}
					return parse(input, options);
				} catch (error) {
					return die(error);
				}
			};
		}
		/** @internal */
		recur(recur) {
			const elements = mapOrSame(this.elements, recur);
			const rest = mapOrSame(this.rest, recur);
			return elements === this.elements && rest === this.rest ? this : new Arrays(this.isMutable, elements, rest, this.annotations, this.checks, void 0, this.context, this.encodingChecks);
		}
		/** @internal */
		flip(recur) {
			return flipChecks(this.recur(recur));
		}
		/** @internal */
		getExpected() {
			return "array";
		}
	};
	/** @internal */
	function stepArray(s, item, exit, i) {
		if (exit._tag === "Failure") return wrapPropertyKeyIssue(s, s.ast, i, exit);
		const value = isSameExit(exit) ? item : exit[args];
		if (value !== missing) s.output[i] = value;
		else {
			const p = s.getParser(s.tailThreshold, i);
			if (isOptional(p.ast)) return;
			return addIssue(s, s.ast, new Pointer([i], new MissingKey(p.ast.context?.annotations)));
		}
	}
	var parseArrayOptions = {
		onItem(s, item, i) {
			const value = i < s.len ? item : missing;
			return s.getParser(s.tailThreshold, i).parser(value, s.options);
		},
		step: stepArray
	};
	/** @internal */
	var parseArray = /*#__PURE__*/ iterateEager()(parseArrayOptions);
	var parseArrayConcurrent = /*#__PURE__*/ iterateConcurrent()(parseArrayOptions);
	var wrapPropertyKeyIssue = (s, ast, key, exit) => {
		if (exit.cause.reasons.length === 0) return exit;
		const issue = getSchemaIssue(exit.cause);
		if (issue === void 0) return failCause(map(exit.cause, (issue) => new Composite(ast, [new Pointer([key], issue)], s.input, s.options)));
		return addIssue(s, ast, new Pointer([key], issue));
	};
	var addIssue = (s, ast, issue) => {
		if (s.options.errors !== "all") return fail$2(new Composite(ast, [issue], s.input, s.options));
		if (s.issues) s.issues.push(issue);
		else s.issues = [issue];
	};
	/**
	* floating point or integer, with optional exponent
	*
	* The mantissa alternation keeps rejection linear: `\d*\.?\d+` retries
	* every split of a long digit run.
	* @internal
	*/
	var FINITE_PATTERN = "[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:[Ee][+-]?\\d+)?";
	/**
	* Returns the object keys that match the index signature parameter schema.
	* @internal
	*/
	function getIndexSignatureKeys(input, parameter, options = defaultParseOptions) {
		let stringKeys;
		let symbolKeys;
		function go(parameter) {
			switch (parameter._tag) {
				case "String":
				case "TemplateLiteral": return (stringKeys ??= Object.keys(input)).filter((k) => parameter.matchPart(k, options) !== void 0);
				case "Number": return (stringKeys ??= Object.keys(input)).filter((k) => parameter.matchKey(k, options) !== void 0);
				case "Symbol": return (symbolKeys ??= Object.getOwnPropertySymbols(input)).filter((k) => Object.prototype.propertyIsEnumerable.call(input, k) && parameter.matchKey(k, options) !== void 0);
				case "Union": return [...new Set(parameter.types.flatMap(go))];
				default: return [];
			}
		}
		return go(parameterFromPropertyKey(toEncoded(parameter)));
	}
	/**
	* Constructs a {@link PropertySignature}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var PropertySignature = class {
		name;
		type;
		constructor(name, type) {
			this.name = name;
			this.type = type;
		}
	};
	function isIndexSignatureParameterSide(ast) {
		switch (ast._tag) {
			case "String":
			case "Number":
			case "Symbol":
			case "TemplateLiteral": return true;
			case "Union": return ast.types.every(isIndexSignatureParameterSide);
			default: return false;
		}
	}
	function isIndexSignatureParameterEncodedSide(ast) {
		const encoded = getLastEncoding(ast);
		switch (encoded._tag) {
			case "String":
			case "Number":
			case "Symbol":
			case "TemplateLiteral": return true;
			case "Union": return encoded.types.every(isIndexSignatureParameterEncodedSide);
			default: return false;
		}
	}
	function isIndexSignatureParameter(ast) {
		return isIndexSignatureParameterSide(ast) && isIndexSignatureParameterEncodedSide(ast);
	}
	/**
	* Constructs a {@link IndexSignature}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var IndexSignature = class {
		parameter;
		type;
		constructor(parameter, type) {
			if (!isIndexSignatureParameter(parameter)) throw new Error(`Invalid index signature parameter ${parameter._tag}`);
			this.parameter = parameter;
			this.type = type;
			if (isOptional(type) || type.encoding !== void 0 && isOptional(toEncoded(type))) throw new Error("Cannot use `Schema.optionalKey` or `Schema.optional` with index signatures. Index signatures already allow keys to be absent; use `Schema.UndefinedOr` to allow `undefined` values.");
		}
	};
	/**
	* Constructs a {@link Objects}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Objects = class extends ASTNodeImpl {
		_tag = "Objects";
		propertySignatures;
		indexSignatures;
		encodingChecks;
		constructor(propertySignatures, indexSignatures, annotations, checks, encoding, context, encodingChecks) {
			super(annotations, checks, encoding, context);
			this.propertySignatures = propertySignatures;
			this.indexSignatures = indexSignatures;
			this.encodingChecks = encodingChecks;
		}
		/** @internal */
		getParser(compile, compileField = compile) {
			const ast = this;
			const hasProperties = ast.propertySignatures.length;
			const indexCount = ast.indexSignatures.length;
			if (!hasProperties && !indexCount) return fromRefinement(ast, isNotNullish);
			let properties;
			let indexes;
			const compileMembers = () => {
				if (!properties) {
					properties = ast.propertySignatures.map((ps) => ({
						parser: compileField(ps.type),
						name: ps.name,
						type: ps.type,
						ownOnly: requiresOwnProperty(ps.name)
					}));
					indexes = indexCount ? ast.indexSignatures.map((is) => ({
						is,
						parserKey: compile(parameterFromPropertyKey(is.parameter)),
						parserValue: compileField(is.type)
					})) : void 0;
				}
				return properties;
			};
			const makeFallback = () => {
				const expectedKeys = new Set(ast.propertySignatures.map((ps) => typeof ps.name === "number" ? globalThis.String(ps.name) : ps.name));
				const finishIndex = (s, key, k2, inputValue, exitValue) => {
					if (exitValue._tag === "Failure") return wrapPropertyKeyIssue(s, ast, key, exitValue) ?? void_;
					const value = isSameExit(exitValue) ? inputValue : exitValue[args];
					if (k2 !== missing && value !== missing) {
						if (hasProperties && (expectedKeys.has(key) || expectedKeys.has(typeof k2 === "number" ? globalThis.String(k2) : k2))) return void_;
						assignProperty(s.out, k2, value);
					}
					return void_;
				};
				const parseIndex = (s, key, index, exitKey) => {
					if (!exitKey) {
						const eff = index.parserKey(key, s.options);
						if (!effectIsExit(eff)) return flatMap(exit(eff), (exit) => parseIndex(s, key, index, exit));
						exitKey = eff;
					}
					if (exitKey._tag === "Failure") return wrapPropertyKeyIssue(s, ast, key, exitKey) ?? void_;
					const k2 = isSameExit(exitKey) ? key : exitKey[args];
					const inputValue = s.input[key];
					const result = index.parserValue(inputValue, s.options);
					return effectIsExit(result) ? finishIndex(s, key, k2, inputValue, result) : flatMap(exit(result), (exit) => finishIndex(s, key, k2, inputValue, exit));
				};
				const parseStringIndex = (s, key, index) => {
					const inputValue = s.input[key];
					const result = index.parserValue(inputValue, s.options);
					return effectIsExit(result) ? finishIndex(s, key, key, inputValue, result) : flatMap(exit(result), (exit) => finishIndex(s, key, key, inputValue, exit));
				};
				const parseIndexes = indexCount ? iterateConcurrent()({
					onItem: (s, [key, index]) => index.is.parameter === string ? parseStringIndex(s, key, index) : parseIndex(s, key, index),
					step: (_s, _item, exit) => exit._tag === "Failure" ? exit : void 0
				}) : void 0;
				return fnUntracedEager(function* (input, options) {
					if (input === missing) return missing;
					if (!(typeof input === "object" && input !== null && !Array.isArray(input))) return yield* fail$1(new InvalidType(ast, input, options));
					compileMembers();
					const record = input;
					const out = {};
					const state = {
						ast,
						input: record,
						out,
						issues: void 0,
						options
					};
					const onExcessPropertyError = options.onExcessProperty === "error";
					const concurrency = options.concurrency === void 0 ? 1 : resolveConcurrency(options.concurrency);
					const indexKeys = indexCount && onExcessPropertyError ? ast.indexSignatures.map((index) => getIndexSignatureKeys(record, index.parameter, options)) : void 0;
					if (onExcessPropertyError) {
						const coveredKeys = indexKeys ? new Set(expectedKeys) : expectedKeys;
						if (indexKeys) for (const keys of indexKeys) for (const key of keys) coveredKeys.add(key);
						const inputKeys = ownEnumerableKeys(record);
						for (let i = 0; i < inputKeys.length; i++) {
							const key = inputKeys[i];
							if (!coveredKeys.has(key)) {
								const unexpected = new UnexpectedKey(ast, record[key], options);
								const failure = addIssue(state, ast, new Pointer([key], unexpected));
								if (failure) return yield* failure;
							}
						}
					}
					if (hasProperties) {
						const eff = concurrency === 1 ? parseProperties(state, properties) : parsePropertiesConcurrent(state, properties, { concurrency });
						if (eff) yield* eff;
					}
					if (indexCount && concurrency === 1) for (let i = 0; i < indexCount; i++) {
						const index = indexes[i];
						const parse = index.is.parameter === string ? parseStringIndex : parseIndex;
						const keys = indexKeys?.[i] ?? (index.is.parameter === string ? Object.keys(record) : getIndexSignatureKeys(record, index.is.parameter, options));
						for (let j = 0; j < keys.length; j++) {
							const eff = parse(state, keys[j], index);
							if (!effectIsExit(eff)) yield* eff;
							else if (eff._tag === "Failure") return yield* eff;
						}
					}
					else if (parseIndexes) {
						const keyPairs = empty$1();
						for (let i = 0; i < indexCount; i++) {
							const index = indexes[i];
							const keys = indexKeys?.[i] ?? (index.is.parameter === string ? Object.keys(record) : getIndexSignatureKeys(record, index.is.parameter, options));
							for (let j = 0; j < keys.length; j++) keyPairs.push([keys[j], index]);
						}
						const eff = parseIndexes(state, keyPairs, { concurrency });
						if (eff) yield* eff;
					}
					if (state.issues) return yield* fail$1(new Composite(ast, state.issues, input, options));
					return out;
				});
			};
			if (indexCount) return makeFallback();
			let fallback;
			const resume = (snapshot, index, pending) => {
				const property = properties[index];
				return flatMap(exit(pending), (exit) => {
					const state = {
						...snapshot,
						out: { ...snapshot.out }
					};
					const terminal = stepProperty(state, property, exit);
					if (terminal) return terminal;
					const done = () => succeed(state.out);
					const eff = parseProperties(state, properties.slice(index + 1));
					return eff ? flatMapEager(eff, done) : done();
				});
			};
			return (input, options) => {
				if (input === missing) return missingExit;
				if (options.errors === "all" || options.onExcessProperty !== void 0 || options.concurrency !== void 0 && resolveConcurrency(options.concurrency) !== 1) return (fallback ??= makeFallback())(input, options);
				if (!(typeof input === "object" && input !== null && !Array.isArray(input))) return fail$1(new InvalidType(ast, input, options));
				const props = compileMembers();
				const record = input;
				const out = {};
				const state = {
					ast,
					input: record,
					out,
					issues: void 0,
					options
				};
				try {
					for (let index = 0; index < props.length; index++) {
						const property = props[index];
						const name = property.name;
						const hasKey = property.ownOnly ? Object.hasOwn(record, name) : name in record;
						const value = hasKey ? record[name] : missing;
						const exit = property.parser(value, options);
						if (!effectIsExit(exit)) return resume(state, index, exit);
						if (isSameExit(exit)) {
							if (hasKey) assignProperty(out, name, value);
							continue;
						}
						const terminal = stepProperty(state, property, exit);
						if (terminal) return terminal;
					}
				} catch (error) {
					return die(error);
				}
				return succeed(out);
			};
		}
		/** @internal */
		recur(recur, recurParameter = recur) {
			const props = mapOrSame(this.propertySignatures, (ps) => {
				const t = recur(ps.type);
				return t === ps.type ? ps : new PropertySignature(ps.name, t);
			});
			const indexes = mapOrSame(this.indexSignatures, (is) => {
				const p = recurParameter(is.parameter);
				const t = recur(is.type);
				return p === is.parameter && t === is.type ? is : new IndexSignature(p, t);
			});
			return props === this.propertySignatures && indexes === this.indexSignatures ? this : copy(this, {
				propertySignatures: props,
				indexSignatures: indexes,
				encoding: void 0
			});
		}
		/** @internal */
		flip(recur) {
			return flipChecks(this.recur(recur));
		}
		/** @internal */
		getExpected() {
			if (this.propertySignatures.length === 0 && this.indexSignatures.length === 0) return "object | array";
			return "object";
		}
	};
	/** @internal */
	function stepProperty(s, p, exit) {
		if (exit._tag === "Failure") return wrapPropertyKeyIssue(s, s.ast, p.name, exit);
		if (isSameExit(exit)) return;
		const value = exit[args];
		if (value !== missing) {
			assignProperty(s.out, p.name, value);
			return;
		}
		delete s.out[p.name];
		if (!isOptional(p.type)) return addIssue(s, s.ast, new Pointer([p.name], new MissingKey(p.type.context?.annotations)));
	}
	var parsePropertiesOptions = {
		onItem(s, p) {
			if (!(p.ownOnly ? Object.hasOwn(s.input, p.name) : p.name in s.input)) return p.parser(missing, s.options);
			const value = s.input[p.name];
			assignProperty(s.out, p.name, value);
			return p.parser(value, s.options);
		},
		step: stepProperty
	};
	/** @internal */
	var parseProperties = /*#__PURE__*/ iterateEager()(parsePropertiesOptions);
	var parsePropertiesConcurrent = /*#__PURE__*/ iterateConcurrent()(parsePropertiesOptions);
	function combineChecks(a, b) {
		if (!a) return b;
		if (!b) return a;
		return [...a, ...b];
	}
	/** @internal */
	function struct(fields, checks, annotations) {
		return new Objects(ownEnumerableKeys(fields).map((key) => {
			return new PropertySignature(key, fields[key].ast);
		}), [], annotations, checks);
	}
	/** @internal */
	var toCandidate = /*#__PURE__*/ memoizeIdempotent((ast) => {
		while (true) {
			if (isSuspend(ast)) return unknown;
			const encoding = ast.encoding;
			if (!encoding) return ast.recur?.(toCandidate, identity) ?? ast;
			if (encoding.some((link) => link.transformation._tag === "Middleware" && link.transformation.decode !== identity)) return unknown;
			ast = encoding[encoding.length - 1].to;
		}
	});
	function getCandidateTypes(ast) {
		switch (ast._tag) {
			case "Null": return ["null"];
			case "Undefined": return ["undefined"];
			case "String":
			case "TemplateLiteral": return ["string"];
			case "Number": return ["number"];
			case "Boolean": return ["boolean"];
			case "Symbol":
			case "UniqueSymbol": return ["symbol"];
			case "BigInt": return ["bigint"];
			case "Arrays": return ["array"];
			case "ObjectKeyword": return [
				"object",
				"array",
				"function"
			];
			case "Objects": return ast.propertySignatures.length || ast.indexSignatures.length ? ["object"] : [
				"string",
				"number",
				"boolean",
				"symbol",
				"bigint",
				"object",
				"array",
				"function"
			];
			case "Enum": return Array.from(new Set(ast.enums.map(([, v]) => typeof v)));
			case "Literal": return [typeof ast.literal];
			case "Union": return Array.from(new Set(ast.types.flatMap(getCandidateTypes)));
			default: return [
				"null",
				"undefined",
				"string",
				"number",
				"boolean",
				"symbol",
				"bigint",
				"object",
				"array",
				"function"
			];
		}
	}
	/** @internal */
	function collectSentinels(ast) {
		switch (ast._tag) {
			default: return [];
			case "Declaration": {
				const s = ast.annotations?.[SENTINELS_ANNOTATION_KEY];
				return Array.isArray(s) ? s : [];
			}
			case "Objects": return ast.propertySignatures.flatMap((ps) => {
				const type = ps.type;
				if (!isOptional(type)) {
					if (isLiteral(type)) return [{
						key: ps.name,
						literal: type.literal
					}];
					if (isUniqueSymbol(type)) return [{
						key: ps.name,
						literal: type.symbol
					}];
				}
				return [];
			});
			case "Arrays": return ast.elements.flatMap((e, i) => {
				if (!isOptional(e)) {
					if (isLiteral(e)) return [{
						key: i,
						literal: e.literal
					}];
					if (isUniqueSymbol(e)) return [{
						key: i,
						literal: e.symbol
					}];
				}
				return [];
			});
			case "Union": {
				if (ast.types.length === 0) return [];
				const members = ast.types.map((type) => collectSentinels(toCandidate(type)));
				return members[0].filter((s) => members.every((sentinels) => sentinels.some((o) => o.key === s.key && o.literal === s.literal)));
			}
			case "Suspend": return collectSentinels(ast.thunk());
		}
	}
	var candidateIndexCache = /*#__PURE__*/ new WeakMap();
	var emptyCandidates = /*#__PURE__*/ Object.freeze([]);
	var getRuntimeType = (input) => input === null ? "null" : Array.isArray(input) ? "array" : typeof input;
	var objectPrototypeKeys = /*#__PURE__*/ new Set(Reflect.ownKeys(Object.prototype)).add("__proto__");
	/**
	* Fields named after `Object.prototype` members must be own properties.
	*
	* @internal
	*/
	var requiresOwnProperty = (key) => objectPrototypeKeys.has(typeof key === "number" ? globalThis.String(key) : key);
	var hasPropertySignature = (input, key) => Object.hasOwn(input, key) || key in input && !requiresOwnProperty(key);
	/** @internal */
	function getCandidateIndex(types) {
		let index = candidateIndexCache.get(types);
		if (index) return index;
		let bySentinel;
		let sentinelCandidateCount = 0;
		let otherwise;
		let literalCandidates;
		let onlyLiterals = true;
		const literalOf = [];
		for (let i = 0; i < types.length; i++) {
			const encoded = toCandidate(types[i]);
			if (isNever(encoded)) continue;
			if (isLiteral(encoded) || isUniqueSymbol(encoded)) {
				literalCandidates ??= /* @__PURE__ */ new Map();
				const literal = isLiteral(encoded) ? encoded.literal : encoded.symbol;
				literalOf[i] = literal;
				let arr = literalCandidates.get(literal);
				if (!arr) literalCandidates.set(literal, arr = []);
				arr.push(i);
			} else onlyLiterals = false;
			const sentinels = collectSentinels(encoded);
			if (sentinels.length) {
				bySentinel ??= /* @__PURE__ */ new Map();
				sentinelCandidateCount++;
				for (const { key, literal } of sentinels) {
					let entry = bySentinel.get(key);
					if (!entry) bySentinel.set(key, entry = [/* @__PURE__ */ new Map(), /* @__PURE__ */ new Set()]);
					entry[1].add(i);
					let indexes = entry[0].get(literal);
					if (!indexes) entry[0].set(literal, indexes = /* @__PURE__ */ new Set());
					indexes.add(i);
				}
			} else {
				otherwise ??= {};
				const candidateTypes = getCandidateTypes(encoded);
				for (const t of candidateTypes) (otherwise[t] ??= []).push(i);
			}
		}
		const fallbacks = {};
		const getFallback = (type) => fallbacks[type] ??= Object.freeze(otherwise?.[type] ?? emptyCandidates);
		if (onlyLiterals && literalCandidates) {
			literalCandidates.forEach(Object.freeze);
			index = (input) => literalCandidates.get(input) ?? emptyCandidates;
		} else if (bySentinel?.size === 1 && !otherwise) {
			const [key, [byValue]] = bySentinel.entries().next().value;
			const candidates = /* @__PURE__ */ new Map();
			for (const [literal, indexes] of byValue) candidates.set(literal, Object.freeze(Array.from(indexes)));
			const all = Object.freeze(types.map((_, i) => i));
			index = (input, isConstructor) => {
				if (isObjectKeyword(input)) {
					const value = hasPropertySignature(input, key) ? input[key] : void 0;
					if (value !== void 0) return candidates.get(value) ?? emptyCandidates;
					if (isConstructor) return all;
				}
				return emptyCandidates;
			};
		} else if (bySentinel) {
			let commonSentinel;
			for (const entry of bySentinel) if ((!commonSentinel || entry[1][0].size > commonSentinel[1][0].size) && entry[1][1].size === sentinelCandidateCount) commonSentinel = entry;
			index = (input, isConstructor) => {
				const runtimeType = getRuntimeType(input);
				if (!isObjectKeyword(input)) return getFallback(runtimeType);
				const selected = new Set(otherwise?.[runtimeType]);
				let directKey;
				if (commonSentinel) {
					const [key, [byValue]] = commonSentinel;
					const hasKey = hasPropertySignature(input, key);
					const value = hasKey ? input[key] : void 0;
					if (hasKey && (!isConstructor || value !== void 0)) {
						const match = byValue.get(value);
						if (!match) return getFallback(runtimeType);
						for (const i of match) selected.add(i);
						directKey = key;
					}
				}
				if (directKey === void 0) for (const [key, [byValue, all]] of bySentinel) {
					const hasKey = hasPropertySignature(input, key);
					const value = hasKey ? input[key] : void 0;
					if (hasKey && (!isConstructor || value !== void 0)) {
						const match = byValue.get(value);
						if (match) for (const i of match) selected.add(i);
					} else if (isConstructor) for (const i of all) selected.add(i);
				}
				for (const [key, [byValue, all]] of bySentinel) {
					if (key === directKey) continue;
					const hasKey = hasPropertySignature(input, key);
					const value = hasKey ? input[key] : void 0;
					if (hasKey && (!isConstructor || value !== void 0)) {
						const match = byValue.get(value);
						for (const i of selected) if (all.has(i) && !match?.has(i)) selected.delete(i);
					}
				}
				return Array.from(selected).sort((a, b) => a - b);
			};
		} else index = (input) => {
			const fallback = getFallback(getRuntimeType(input));
			return literalCandidates ? fallback.filter((i) => literalOf[i] === void 0 || literalOf[i] === input) : fallback;
		};
		candidateIndexCache.set(types, index);
		return index;
	}
	/**
	* Constructs a {@link Union}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Union$1 = class extends ASTNodeImpl {
		_tag = "Union";
		types;
		options;
		encodingChecks;
		constructor(types, options, annotations, checks, encoding, context, encodingChecks) {
			super(annotations, checks, encoding, context);
			this.types = types;
			this.options = options;
			this.encodingChecks = encodingChecks;
		}
		/** @internal */
		getParser(compile, compileField) {
			const ast = this;
			const isConstructor = compileField !== void 0;
			const parsers = [];
			const parser = (i) => parsers[i] ??= compile(ast.types[i]);
			let index;
			return (input, options) => {
				if (input === missing) return missingExit;
				const candidates = (index ??= getCandidateIndex(ast.types))(input, isConstructor);
				if (candidates.length === 0) return fail$1(new AnyOf(ast, [], input, options));
				if (candidates.length === 1) {
					const result = parser(candidates[0])(input, options);
					if (result._tag === "Success") return result;
					return effectIsExit(result) ? failSingleUnionCandidate(ast, result.cause, input, options) : catchSingleUnionCandidate(ast, result, input, options);
				}
				return parseUnionCandidates(ast, parser, candidates, input, options);
			};
		}
		/** @internal */
		recur(recur) {
			const types = mapOrSame(this.types, recur);
			return types === this.types ? this : copy(this, {
				types,
				encoding: void 0
			});
		}
		/** @internal */
		flip(recur) {
			return flipChecks(this.recur(recur));
		}
		/** @internal */
		matchPart(s, options) {
			for (const type of this.types) {
				const out = type.matchPart(s, options);
				if (out !== void 0) return out;
			}
		}
		/** @internal */
		getExpected(getExpected) {
			const expected = this.annotations?.expected;
			if (typeof expected === "string") return expected;
			if (this.types.length === 0) return "never";
			const types = this.types.map((type) => {
				const encoded = toEncoded(type);
				switch (encoded._tag) {
					case "Arrays": {
						const literals = encoded.elements.filter(isLiteral);
						if (literals.length > 0) return `${formatIsMutable(encoded.isMutable)}[ ${literals.map((e) => getExpected(e) + formatIsOptional(e.context?.isOptional)).join(", ")}, ... ]`;
						break;
					}
					case "Objects": {
						const literals = encoded.propertySignatures.filter((ps) => isLiteral(ps.type));
						if (literals.length > 0) return `{ ${literals.map((ps) => `${formatIsMutable(ps.type.context?.isMutable)}${formatPropertyKey(ps.name)}${formatIsOptional(ps.type.context?.isOptional)}: ${getExpected(ps.type)}`).join(", ")}, ... }`;
						break;
					}
				}
				return getExpected(encoded);
			});
			return Array.from(new Set(types)).join(" | ");
		}
	};
	function failSingleUnionCandidate(ast, cause, input, options) {
		const issue = getSchemaIssue(cause);
		if (!issue) return failCause(cause);
		return fail$2(new AnyOf(ast, [issue], input, options));
	}
	function catchSingleUnionCandidate(ast, result, input, options) {
		return catchCause(result, (cause) => failSingleUnionCandidate(ast, cause, input, options));
	}
	function parseUnionCandidates(ast, parser, candidates, input, options) {
		const state = {
			ast,
			parser,
			input,
			out: void 0,
			successes: ast.options?.mode === "oneOf" ? [] : void 0,
			issues: void 0,
			options
		};
		const eff = parseUnion(state, candidates);
		if (!eff) {
			if (state.out) return state.out;
			return fail$1(new AnyOf(ast, state.issues ?? [], input, options));
		}
		if (effectIsExit(eff)) return resumeUnion(eff, state);
		let first = true;
		return suspend(() => {
			if (!first) return parseUnionCandidates(ast, parser, candidates, input, options);
			first = false;
			return resumeUnion(eff, state);
		});
	}
	function resumeUnion(eff, state) {
		return flatMapEager(eff, (_) => {
			if (state.out) return isSameExit(state.out) ? succeed$1(state.input) : state.out;
			return fail$1(new AnyOf(state.ast, state.issues ?? [], state.input, state.options));
		});
	}
	var parseUnion = /*#__PURE__*/ iterateEager()({
		onItem(s, i) {
			return s.parser(i)(s.input, s.options);
		},
		step(s, i, exit) {
			if (exit._tag === "Failure") {
				const issue = getSchemaIssue(exit.cause);
				if (issue === void 0) return exit;
				if (s.issues) s.issues.push(issue);
				else s.issues = [issue];
			} else {
				if (s.out && s.successes) {
					s.successes.push(s.ast.types[i]);
					return fail$2(new OneOf(s.ast, s.successes, s.input, s.options));
				}
				s.out = exit;
				if (s.successes) s.successes.push(s.ast.types[i]);
				else return void_;
			}
		}
	});
	var nonFiniteLiterals = /*#__PURE__*/ new Union$1([
		/*#__PURE__*/ new Literal$1("Infinity"),
		/*#__PURE__*/ new Literal$1("-Infinity"),
		/*#__PURE__*/ new Literal$1("NaN")
	]);
	function formatIsMutable(isMutable) {
		return isMutable ? "" : "readonly ";
	}
	function formatIsOptional(isOptional) {
		return isOptional ? "?" : "";
	}
	function memoizeThunk(thunk) {
		let ast;
		return () => ast ??= thunk();
	}
	/**
	* Constructs a {@link Filter}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Filter = class extends Class$1 {
		_tag = "Filter";
		run;
		annotations;
		/**
		* Whether the parsing process should be aborted after this check has failed.
		*/
		aborted;
		constructor(run, annotations = void 0, aborted = false) {
			super();
			this.run = run;
			this.annotations = annotations;
			this.aborted = aborted;
		}
		annotate(annotations) {
			return new Filter(this.run, {
				...this.annotations,
				...annotations
			}, this.aborted);
		}
		abort() {
			return new Filter(this.run, this.annotations, true);
		}
		and(other, annotations) {
			return new FilterGroup([this, other], annotations);
		}
	};
	/**
	* Constructs a {@link FilterGroup}.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var FilterGroup = class extends Class$1 {
		_tag = "FilterGroup";
		checks;
		annotations;
		constructor(checks, annotations = void 0) {
			super();
			this.checks = checks;
			this.annotations = annotations;
		}
		annotate(annotations) {
			return new FilterGroup(this.checks, {
				...this.annotations,
				...annotations
			});
		}
		and(other, annotations) {
			return new FilterGroup([this, other], annotations);
		}
	};
	/** @internal */
	function makeFilter$1(filter, annotations, aborted = false) {
		return new Filter((input, ast, options) => normalizeFilterOutput(ast, filter(input, ast, options), input, options), annotations, aborted);
	}
	/** @internal */
	function isFinite(annotations) {
		return makeFilter$1((n) => globalThis.Number.isFinite(n), {
			expected: "a finite number",
			representation: {
				id: "effect/schema/isFinite",
				payload: null
			},
			toJsonSchema: () => ({ type: "number" }),
			arbitraryConstraint: { number: "finite" },
			...annotations
		});
	}
	var numberToJson = /*#__PURE__*/ new Link(/*#__PURE__*/ new Union$1([/* @__PURE__ */ appendChecks(number, [/*#__PURE__*/ isFinite()]), nonFiniteLiterals]), /*#__PURE__*/ new Transformation(/*#__PURE__*/ Number$3(), /*#__PURE__*/ transform$1((n) => globalThis.Number.isFinite(n) ? n : globalThis.String(n))));
	/**
	* Creates a {@link Filter} that validates strings by running `RegExp.test`.
	*
	* **When to use**
	*
	* Use when string validation should be represented as a schema `Filter` backed
	* by a regular expression.
	*
	* **Details**
	*
	* The filter can be used with `Schema.check` or attached directly to a
	* `String` AST node through checks. The regular expression is cloned and its
	* `lastIndex` is reset before each test, so global and sticky expressions are
	* deterministic and the provided regular expression is not mutated. The
	* regular expression source is stored in annotations for serialization and
	* arbitrary generation.
	*
	* **Gotchas**
	*
	* Arbitrary metadata preserves both `regExp.source` and `regExp.flags`.
	* Implementations that cannot consume all flags may still use the source as a
	* generation hint because the Schema filter validates every generated value.
	* JSON Schema has no way to carry JavaScript regular-expression flags. Unless
	* annotations provide `toJsonSchema`, the RegExp constraint is omitted from
	* JSON Schema export.
	*
	* **Example** (Validating an email pattern)
	*
	* ```ts import.meta.vitest
	* import { SchemaAST } from "effect"
	*
	* const emailFilter = SchemaAST.isPattern(/^[^@]+@[^@]+$/)
	* emailFilter.run("alice@example.com", SchemaAST.string, {}) // => undefined
	* emailFilter.run("invalid", SchemaAST.string, {})?._tag // => "InvalidValue"
	* ```
	*
	* @see {@link Filter}
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	function isPattern$1(regExp, annotations) {
		const copy = new globalThis.RegExp(regExp);
		const payload = {
			source: copy.source,
			flags: copy.flags
		};
		return makeFilter$1((s) => {
			copy.lastIndex = 0;
			return copy.test(s);
		}, {
			expected: `a string matching the RegExp ${payload.source}`,
			representation: {
				id: "effect/schema/isPattern",
				payload
			},
			toJsonSchema: () => [{}, true],
			arbitraryConstraint: { patterns: [payload] },
			...annotations
		});
	}
	var bodyOwners = /*#__PURE__*/ new WeakMap();
	function copy(ast, changes) {
		return Object.assign(Object.create(Object.getPrototypeOf(ast)), ast, changes);
	}
	function copyBody(ast, changes) {
		const out = copy(ast, changes);
		bodyOwners.set(out, getContextOwner(ast));
		return out;
	}
	/** @internal */
	function getContextOwner(ast) {
		const existing = bodyOwners.get(ast);
		if (existing !== void 0) return existing;
		if (ast.encoding === void 0) return ast;
		const owner = copy(ast, { encoding: void 0 });
		bodyOwners.set(ast, owner);
		return owner;
	}
	/** @internal */
	function replaceEncoding(ast, encoding) {
		return ast.encoding === encoding ? ast : copyBody(ast, { encoding });
	}
	/** @internal */
	function replaceContext(ast, context) {
		if (ast.context === context) return ast;
		const owner = getContextOwner(ast);
		if (owner.context === context && owner.encoding === ast.encoding) return owner;
		return copyBody(ast, { context });
	}
	/** @internal */
	function getLastEncoding(ast) {
		return ast.encoding ? getLastEncoding(ast.encoding[ast.encoding.length - 1].to) : ast;
	}
	/** @internal */
	function annotate(ast, annotations) {
		if (ast.checks) return replaceChecks(ast, mapLast(ast.checks, (check) => check.annotate(annotations)));
		return copy(ast, { annotations: {
			...ast.annotations,
			...annotations
		} });
	}
	/** @internal */
	function replaceChecks(ast, checks) {
		if (ast._tag === "Suspend" && checks) throw new Error("Cannot add checks to Suspend");
		if (ast.checks === checks) return ast;
		return copy(ast, { checks });
	}
	/** @internal */
	function appendChecks(ast, checks) {
		return replaceChecks(ast, combineChecks(ast.checks, checks));
	}
	/** @internal */
	function mapLink(link, f) {
		const to = f(link.to);
		return to === link.to ? link : new Link(to, link.transformation);
	}
	function mapLast(items, f) {
		const last = items[items.length - 1];
		const out = f(last);
		if (last === out) return items;
		const copy = [...items];
		copy[copy.length - 1] = out;
		return copy;
	}
	function updateLastLink(encoding, f) {
		return mapLast(encoding, (link) => mapLink(link, f));
	}
	/** @internal */
	function applyToSelfOrLastLinkEncodingIdempotent(f, options) {
		function out(ast) {
			if (ast.encoding) {
				const last = ast.encoding[ast.encoding.length - 1];
				return options?.stopAt?.(last) ? ast : replaceEncoding(ast, updateLastLink(ast.encoding, out));
			}
			return f(ast);
		}
		return memoizeIdempotent(out);
	}
	function appendTransformation(from, transformation, to) {
		const link = new Link(from, transformation);
		return replaceEncoding(to, to.encoding ? [...to.encoding, link] : [link]);
	}
	function mapOrSame(as, f) {
		let out;
		for (let i = 0; i < as.length; i++) {
			const a = as[i];
			const fa = f(a);
			if (out) out[i] = fa;
			else if (fa !== a) {
				out = new Array(as.length);
				for (let j = 0; j < i; j++) out[j] = as[j];
				out[i] = fa;
			}
		}
		return out ?? as;
	}
	function updateContext(ast, optional = isOptional(ast), mutable = isMutable(ast), constructorDefault = ast.context?.constructorDefault, annotations = ast.context?.annotations) {
		return replaceContext(ast, new Context(optional, mutable, constructorDefault, annotations));
	}
	/** @internal */
	function annotateKey(ast, annotations) {
		return updateContext(ast, void 0, void 0, void 0, ast.context ? {
			...ast.context.annotations,
			...annotations
		} : annotations);
	}
	/** @internal */
	function withConstructorDefault$1(ast, defaultValue) {
		return updateContext(ast, void 0, void 0, defaultValue);
	}
	/**
	* Attaches a `Transformation` to the `to` AST, making it decode from the
	* `from` AST and encode back to it.
	*
	* **Details**
	*
	* This is the low-level primitive behind `Schema.decodeTo`. It appends a
	* {@link Link} to the `to` node's encoding chain.
	*
	* - Returns a new AST with the same type as `to`.
	*
	* @see {@link Link}
	* @see {@link Encoding}
	* @see {@link flip}
	* @stability stable
	* @category transforming
	* @since 4.0.0
	*/
	function decodeTo$1(from, to, transformation) {
		return appendTransformation(from, transformation, to);
	}
	/**
	* Returns `true` if the AST node represents an optional property.
	*
	* **Details**
	*
	* Checks `ast.context?.isOptional`. Defaults to `false` when no
	* {@link Context} is set.
	*
	* @see `Schema.optionalKey`
	* @see {@link Context}
	* @stability stable
	* @category predicates
	* @since 4.0.0
	*/
	function isOptional(ast) {
		return ast.context?.isOptional ?? false;
	}
	/** @internal */
	function isMutable(ast) {
		return ast.context?.isMutable ?? false;
	}
	function isStructuralCheck(check) {
		return check.annotations?.["~structural"] === true || check._tag === "FilterGroup" && check.checks.every(isStructuralCheck);
	}
	function extractStructuralChecks(checks) {
		function extract(check) {
			if (isStructuralCheck(check)) return [check];
			return check._tag === "FilterGroup" ? check.checks.flatMap(extract) : [];
		}
		const out = checks.flatMap(extract);
		return isArrayNonEmpty(out) ? out : void 0;
	}
	function everyNode(root, predicate, proven) {
		const nodes = /* @__PURE__ */ new Set([root]);
		for (const ast of nodes) {
			if (proven?.has(ast)) continue;
			if (!predicate(ast)) return false;
			if (!isSuspend(ast) && "recur" in ast) ast.recur(visit);
		}
		if (proven) for (const ast of nodes) proven.add(ast);
		return true;
		function visit(child) {
			nodes.add(child);
			return child;
		}
	}
	var preservesShape = /*#__PURE__*/ new WeakSet();
	function projectChecks(ast, checks) {
		const structural = isArrays(ast) || isObjects(ast) || isDeclaration(ast) && ast.typeParameters.length > 0;
		if (structural && checks.every(isStructuralCheck) || everyNode(ast, (node) => !node.encoding && !isSuspend(node), preservesShape)) return checks;
		if (structural) return extractStructuralChecks(checks);
	}
	function hasDirectionalParser(ast) {
		return isDeclaration(ast) && ast.encodingRun !== void 0 && ast.encodingRun !== ast.run;
	}
	function canReuse(root, edge) {
		function same(ast) {
			if (isSuspend(ast)) return ast.thunk === edge;
			return !hasDirectionalParser(ast) && !("encodingChecks" in ast && ast.checks && projectChecks(ast, ast.checks) !== ast.checks);
		}
		return everyNode(root, same);
	}
	var types = /*#__PURE__*/ new WeakMap();
	var reversed = /*#__PURE__*/ new WeakMap();
	var encoded = /*#__PURE__*/ new WeakSet();
	var reprojected = /*#__PURE__*/ new WeakSet();
	var flippedFrom = /*#__PURE__*/ new WeakMap();
	var flippedThunks = /*#__PURE__*/ new WeakMap();
	/**
	* Strips all encoding transformations from an AST, returning the decoded
	* (type-level) representation.
	*
	* **Details**
	*
	* - Memoized: same input reference → same output reference.
	* - Recursively walks into composite nodes ({@link Arrays}, {@link Objects},
	*   {@link Union}, {@link Suspend}).
	*
	* **Example** (Getting the type AST)
	*
	* ```ts import.meta.vitest
	* import { Schema, SchemaAST } from "effect"
	*
	* const schema = Schema.NumberFromString
	* const typeAst = SchemaAST.toType(schema.ast)
	* typeAst._tag // => "Number"
	* ```
	*
	* @see {@link toEncoded}
	* @see {@link flip}
	* @stability stable
	* @category transforming
	* @since 4.0.0
	*/
	var toType = (ast) => flippedFrom.has(ast) ? toFlippedType(ast) : stripEncoding(ast);
	var toFlippedType = /*#__PURE__*/ memoize((ast) => {
		const source = flippedFrom.get(ast);
		if (source && encoded.has(source)) return source;
		const out = stripEncoding(ast);
		if (source) encoded.add(out);
		return out;
	});
	function stripEncoding(ast) {
		const cached = types.get(ast);
		if (cached) return cached;
		const source = flippedFrom.get(ast);
		const wasProjected = source && types.get(source) === source;
		const out = source && reversed.get(source) || projectType(ast);
		if (wasProjected) reversed.set(source, out);
		types.set(ast, out);
		if (out !== ast) types.set(out, out);
		return out;
	}
	function projectOwner(ast, project) {
		const owner = getContextOwner(ast);
		if (owner !== ast) {
			const out = project(owner);
			return out === owner && !ast.encoding ? ast : replaceContext(out, ast.context);
		}
	}
	function projectType(ast) {
		const owned = projectOwner(ast, stripEncoding);
		if (owned) return owned;
		if (isSuspend(ast)) return flippedThunks.get(ast.thunk)?.project(ast) ?? ast.recur(stripEncoding);
		const type = "recur" in ast ? ast.recur(stripEncoding) : ast;
		if ("encodingChecks" in type && type.encodingChecks) return copy(type, {
			encodingChecks: void 0,
			checks: combineChecks(projectChecks(ast, type.encodingChecks), type.checks)
		});
		return type === ast && hasDirectionalParser(type) && flippedFrom.has(ast) ? copy(type, {}) : type;
	}
	/**
	* Returns the encoded (wire-format) AST by flipping and then stripping
	* encodings.
	*
	* **Details**
	*
	* Equivalent to `toType(flip(ast))`. This gives you the AST that describes
	* the shape of the serialized/encoded data.
	*
	* - Memoized: same input reference → same output reference.
	*
	* **Example** (Getting the encoded AST)
	*
	* ```ts import.meta.vitest
	* import { Schema, SchemaAST } from "effect"
	*
	* const schema = Schema.NumberFromString
	* const encodedAst = SchemaAST.toEncoded(schema.ast)
	* encodedAst._tag // => "String"
	* ```
	*
	* @see {@link toType}
	* @see {@link flip}
	* @stability stable
	* @category transforming
	* @since 4.0.0
	*/
	var toEncoded = (ast) => toType(flip(ast));
	function flipEncoding(ast, encoding) {
		let from = replaceEncoding(ast, void 0);
		const reversed = encoding.map((link) => {
			const out = new Link(flip(from), link.transformation.flip());
			from = link.to;
			return out;
		}).reverse();
		const to = flip(from);
		return replaceEncoding(to, to.encoding ? [...to.encoding, ...reversed] : reversed);
	}
	/**
	* Swaps the decode and encode directions of an AST's {@link Encoding} chain.
	*
	* **Details**
	*
	* After flipping, what was decoding becomes encoding and vice versa. This is
	* the core operation behind `Schema.encodeEffect` — encoding a value is decoding
	* with a flipped SchemaAST.
	*
	* - Memoized: same input reference → same output reference.
	* - Recursively walks composite nodes.
	*
	* @see {@link toType}
	* @see {@link toEncoded}
	* @stability stable
	* @category transforming
	* @since 4.0.0
	*/
	var flip = /*#__PURE__*/ memoize((ast) => {
		const out = flipAST(ast);
		if (out !== ast) flippedFrom.set(out, ast);
		return out;
	});
	function flipAST(ast) {
		if (ast.encoding) return flipEncoding(ast, ast.encoding);
		const owned = projectOwner(ast, flip);
		if (owned) return owned;
		if (isSuspend(ast)) {
			const previous = flippedThunks.get(ast.thunk);
			if (previous) return copy(ast, { thunk: previous.source.thunk });
			const flipped = ast.recur(flip);
			flippedThunks.set(flipped.thunk, {
				source: ast,
				project(node) {
					const thunk = memoizeThunk(() => reverseBody(ast.thunk(), thunk));
					return copy(node, { thunk });
				}
			});
			return flipped;
		}
		return "flip" in ast ? ast.flip(flip) : ast;
	}
	function reverseBody(body, edge) {
		if (types.get(body) !== body) return stripEncoding(flip(body));
		const existing = reversed.get(body);
		if (existing) return existing;
		if (canReuse(body, edge)) {
			reversed.set(body, body);
			return body;
		}
		const out = stripEncoding(flip(body));
		if (reprojected.has(body) && !reversed.has(out)) reversed.set(out, body);
		reprojected.add(out);
		return out;
	}
	function fromConst(ast, value) {
		const succeed$6 = value === 0 ? sameExit : succeed(value);
		return (input, options) => {
			if (input === missing) return missingExit;
			if (input === value) return succeed$6;
			return fail$1(new InvalidType(ast, input, options));
		};
	}
	var refinements = /*#__PURE__*/ new WeakMap();
	function fromRefinement(ast, refinement) {
		const parser = (input, options) => {
			if (input === missing) return missingExit;
			if (refinement(input)) return sameExit;
			return fail$1(new InvalidType(ast, input, options));
		};
		refinements.set(parser, refinement);
		return parser;
	}
	/** @internal */
	var parameterFromPropertyKey = /*#__PURE__*/ applyToSelfOrLastLinkEncodingIdempotent((ast) => {
		switch (ast._tag) {
			default: return ast;
			case "Number": return ast.toCodecStringTree();
			case "Union": return ast.recur(parameterFromPropertyKey);
		}
	});
	var isStringFiniteRegExp = /*#__PURE__*/ new globalThis.RegExp(`^${FINITE_PATTERN}$`);
	var isStringNumberRegExp = /*#__PURE__*/ new globalThis.RegExp(`^(?:${FINITE_PATTERN}|Infinity|-Infinity|NaN)$`);
	/** @internal */
	function isStringFinite(annotations) {
		return isPattern$1(isStringFiniteRegExp, {
			expected: "a string representing a finite number",
			representation: {
				id: "effect/schema/isStringFinite",
				payload: null
			},
			toJsonSchema: () => ({ pattern: isStringFiniteRegExp.source }),
			...annotations
		});
	}
	var finiteString = /*#__PURE__*/ appendChecks(string, [/*#__PURE__*/ isStringFinite()]);
	var finiteToString = /*#__PURE__*/ new Link(finiteString, numberFromString);
	var numberToString = /*#__PURE__*/ new Link(/*#__PURE__*/ new Union$1([finiteString, nonFiniteLiterals]), numberFromString);
	/** @internal */
	function collectIssues(checks, value, issues, ast, options) {
		for (let i = 0; i < checks.length; i++) {
			const check = checks[i];
			if (check._tag === "FilterGroup") {
				issues = collectIssues(check.checks, value, issues, ast, options);
				if (issues && (options.errors !== "all" || issues[issues.length - 1].filter.aborted)) return issues;
			} else {
				const issue = check.run(value, ast, options);
				if (issue) {
					const filter = new Filter$1(check, issue, value, options);
					if (issues) issues.push(filter);
					else issues = [filter];
					if (options.errors !== "all" || check.aborted) return issues;
				}
			}
		}
		return issues;
	}
	/** @internal */
	function getConstructorDescriptor(ast) {
		if (!isDeclaration(ast)) return void 0;
		const getDescriptor = ast.annotations?.[CONSTRUCTOR_ANNOTATION_KEY];
		return isFunction(getDescriptor) ? getDescriptor(ast.typeParameters) : void 0;
	}
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/schema/interpreter.js
	var flatMapTransformation = (result, current, f) => isSameExit(result) ? f(current) : flatMapEager(result, f);
	function compileTransformation(transformation) {
		const apply = compileTransformationUnsafe(transformation);
		return (result, current, options) => {
			try {
				return apply(result, current, options);
			} catch (error) {
				return die(error);
			}
		};
	}
	function compileTransformationUnsafe(transformation) {
		if (transformation._tag === "Middleware") return (result, current, options) => {
			return fromOptionalEffect(isSameExit(result) ? transformation.decode(succeed(toOption(current)), options) : transformation.decode(mapEager(result, toOption), options));
		};
		const getter = transformation.decode;
		switch (getter._tag) {
			case "Passthrough": return (result, current) => isSameExit(result) ? succeed(current) : result;
			case "Transform": {
				const transform = (value) => value === missing ? missingExit : succeed(getter.transform(value));
				return (result, current) => flatMapTransformation(result, current, transform);
			}
			case "TransformOptional": {
				const transform = (value) => fromOptionExit(getter.transform(toOption(value)));
				return (result, current) => flatMapTransformation(result, current, transform);
			}
			case "TransformEffect": return (result, current, options) => flatMapTransformation(result, current, (value) => value === missing ? missingExit : getter.transform(value, options));
			case "TransformOptionalEffect": return (result, current, options) => flatMapTransformation(result, current, (value) => fromOptionalEffect(getter.transform(toOption(value), options)));
		}
	}
	var fromOptionalEffect = (effect) => flatMapEager(effect, fromOptionExit);
	/** @internal */
	var wrapEncoding = (ast, input, options, effect) => catchCause(effect, (cause) => failCauseSync(() => map(cause, (issue) => new Encoding(ast, issue, input, options))));
	function makeConstructorParser(descriptor, compile) {
		const transform = compileTransformation(descriptor.link.transformation);
		let sourceParser;
		return (input, options) => {
			if (input === missing) return missingExit;
			if (descriptor.isConstructed(input)) return sameExit;
			const result = (sourceParser ??= compile(descriptor.link.to))(input, options);
			return transform(result, input, options);
		};
	}
	function withDefault(ast, parser) {
		const defaultValue = ast.context.constructorDefault;
		return (input, options) => {
			if (input !== missing && input !== void 0) return parser(input, options);
			const result = defaultValue;
			if (effectIsExit(result) && result._tag === "Success") {
				const local = parser(result[args], options);
				return isSameExit(local) ? result : local;
			}
			return flatMapEager(wrapEncoding(ast, input, options, result), (value) => {
				const local = parser(value, options);
				return isSameExit(local) ? succeed(value) : local;
			});
		};
	}
	/** @internal */
	function compileField(ast, compile) {
		const parser = compile(ast);
		return ast.context?.constructorDefault === void 0 ? parser : withDefault(ast, parser);
	}
	/** @internal */
	function compile(ast, compile, compileField, base, specialize) {
		if (ast._tag === "Declaration") for (const parameter of ast.typeParameters) compile(parameter);
		const descriptor = compileField ? getConstructorDescriptor(ast) : void 0;
		const parser = descriptor ? makeConstructorParser(descriptor, compile) : base ?? ast.getParser(compile, compileField);
		const checks = ast.checks;
		const links = ast.encoding;
		const transformations = links?.map((link) => compileTransformation(link.transformation));
		const encodingChecks = ast.encodingChecks;
		if (!links && !checks && !encodingChecks) return parser;
		let encodingParsers;
		const parseChecks = (input, options) => {
			let result = parser(input, options);
			try {
				if (encodingChecks && !options.disableChecks) {
					if (effectIsExit(result)) {
						if (result._tag === "Success") {
							const output = isSameExit(result) ? input : result[args];
							if (input !== missing && output !== missing) {
								const issues = collectIssues(encodingChecks, input, void 0, ast, options);
								if (issues) result = fail$1(new Composite(ast, issues, input, options));
							}
						}
					} else result = flatMap(result, (value) => {
						if (input !== missing && value !== missing) {
							const issues = collectIssues(encodingChecks, input, void 0, ast, options);
							if (issues) return fail$1(new Composite(ast, issues, input, options));
						}
						return succeed$1(value);
					});
				}
				if (checks && !options.disableChecks) {
					if (effectIsExit(result)) {
						if (result._tag === "Success") {
							const value = isSameExit(result) ? input : result[args];
							if (value === missing) return result;
							const issues = collectIssues(checks, value, void 0, ast, options);
							if (issues) result = fail$1(new Composite(ast, issues, value, options));
						}
					} else result = flatMap(result, (value) => {
						if (value !== missing) {
							const issues = collectIssues(checks, value, void 0, ast, options);
							if (issues) return fail$1(new Composite(ast, issues, value, options));
						}
						return succeed$1(value);
					});
				}
				return result;
			} catch (error) {
				return die(error);
			}
		};
		const parseLocal = specialize === void 0 ? parseChecks : specialize(parseChecks);
		if (!links) return parseLocal;
		return (input, options) => {
			const parsers = encodingParsers ??= links.map((link) => compile(link.to));
			let current = input;
			let result = parsers[parsers.length - 1](input, options);
			for (let i = links.length - 1; i >= 0; i--) {
				result = transformations[i](result, current, options);
				if (i !== 0) {
					const next = parsers[i - 1];
					if (result._tag === "Success") {
						current = result[args];
						result = next(current, options);
					} else result = flatMapEager(result, (value) => {
						const nextResult = next(value, options);
						return isSameExit(nextResult) ? succeed(value) : nextResult;
					});
				}
			}
			if (result._tag === "Success") {
				const value = result[args];
				const local = parseLocal(value, options);
				return isSameExit(local) ? result : local;
			}
			result = wrapEncoding(ast, input, options, result);
			return flatMapEager(result, (value) => {
				const local = parseLocal(value, options);
				return isSameExit(local) ? succeed(value) : local;
			});
		};
	}
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/schema/compilerRegistry.js
	/** @internal */
	var invalid = /*#__PURE__*/ Symbol();
	var cache = /*#__PURE__*/ new WeakMap();
	var compiler;
	/** @internal */
	var compilerAdaptersEnabled = false;
	var decodeChild = (ast) => compilerAdaptersEnabled ? lazyParser(resolve, ast, "parser") : resolve(ast).parser;
	var makeChild = (ast) => compilerAdaptersEnabled ? lazyParser(resolve, ast, "makeEffect") : resolve(ast).makeEffect;
	var makeField = (ast) => compileField(ast, makeChild);
	var InterpretedEntry = class {
		ast;
		constructor(ast) {
			this.ast = ast;
		}
		get decodeEffect() {
			return this.cachedDecodeEffect ??= compile(this.ast, decodeChild);
		}
		get parser() {
			return this.decodeEffect;
		}
		get makeEffect() {
			return this.cachedMakeEffect ??= compile(this.ast, makeChild, makeField);
		}
	};
	var CompilerEntry = class extends InterpretedEntry {
		compiled;
		resolve;
		constructor(ast, compiled, resolve) {
			super(ast);
			this.compiled = compiled;
			this.resolve = resolve;
		}
		save(key, value) {
			Object.defineProperty(this, key, { value });
			return value;
		}
		operation(key) {
			const compiled = this.compiled;
			return typeof compiled === "function" ? compiled(this.ast, this.resolve, key) : compiled?.[key];
		}
		get is() {
			return this.save("is", this.operation("is"));
		}
		get decode() {
			return this.save("decode", this.operation("decode"));
		}
		get make() {
			return this.save("make", this.operation("make"));
		}
		get compiledMakeEffect() {
			return this.save("compiledMakeEffect", this.operation("makeEffect"));
		}
		get decodeEffect() {
			return this.save("decodeEffect", this.operation("decodeEffect") ?? compile(this.ast, (ast) => lazyParser(this.resolve, ast, "parser")));
		}
		get parser() {
			const decode = this.decode;
			return decode === void 0 ? this.decodeEffect : this.save("parser", withDecode(decode, () => this.decodeEffect));
		}
		get makeEffect() {
			const makeEffect = this.compiledMakeEffect;
			if (makeEffect !== void 0) return this.save("makeEffect", makeEffect);
			const child = (ast) => lazyParser(this.resolve, ast, "makeEffect");
			return this.save("makeEffect", compile(this.ast, child, (ast) => compileField(ast, child)));
		}
	};
	/** @internal */
	function withDecode(fastDecode, decodeEffect) {
		let detailed;
		return (input, options) => {
			if (input !== missing) try {
				const value = fastDecode(input, options);
				if (value !== invalid) return value === input ? sameExit : succeed(value);
			} catch (error) {
				return die(error);
			}
			return (detailed ??= decodeEffect())(input, options);
		};
	}
	/** @internal */
	function lazyParser(resolve, ast, operation) {
		const entry = resolve(ast);
		if (entry.compiled === void 0 || Object.hasOwn(entry, operation)) return entry[operation];
		let parser;
		return (input, options) => (parser ??= entry[operation])(input, options);
	}
	/** @internal */
	function resolve(ast) {
		const cached = cache.get(ast);
		if (cached !== void 0) return cached;
		const entry = compiler === void 0 ? new InterpretedEntry(ast) : new CompilerEntry(ast, compiler(ast, resolve), resolve);
		cache.set(ast, entry);
		return entry;
	}
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/SchemaParser.js
	/**
	* Runs schemas against real values.
	*
	* Schema parsers construct values from schema input, check whether a value
	* matches a schema, decode encoded input, and encode decoded values back to
	* their external form. This module exposes those operations through several
	* result styles, including `Effect`, `Promise`, `Exit`, `Option`, `Result`, and
	* synchronous functions that throw. It also contains the lower-level runner that
	* walks a schema AST and reports schema failures as `SchemaIssue.Issue` values.
	*
	* @stability stable
	* @since 4.0.0
	*/
	/**
	* Creates an effectful maker for the schema's decoded type side.
	*
	* **When to use**
	*
	* Use to construct decoded schema values in `Effect` while preserving
	* construction failures as `SchemaIssue.Issue` values in the error channel.
	*
	* **Details**
	*
	* The returned function accepts constructor input, applies constructor defaults,
	* runs type-side validation unless checks are disabled, and fails with a
	* `SchemaIssue.Issue` when construction fails.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	function makeEffect(schema) {
		const ast = schema.ast;
		let entry;
		return (input, options) => constructEffect(entry ??= resolve(toType(ast)), input, constructorParseOptions(options));
	}
	/**
	* Creates a synchronous maker that returns `Option.some` with the constructed
	* value on success, or `Option.none` when construction fails with schema issues.
	*
	* **When to use**
	*
	* Use when you need to validate schema constructor input and only care whether
	* construction succeeds, without exposing `SchemaIssue.Issue` details.
	*
	* **Gotchas**
	*
	* Only causes made entirely of schema issues are converted to `Option.none`.
	* Causes that contain defects, interruptions, or asynchronous work at this
	* synchronous boundary throw an `Error` whose cause is the underlying `Cause`.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	function makeOption(schema) {
		const parser = makeEffect(schema);
		return (input, options) => exitToOption(runSyncExit(parser(input, options)));
	}
	/**
	* Creates a synchronous maker for the schema's decoded type side.
	*
	* **When to use**
	*
	* Use to construct decoded schema values synchronously when invalid input
	* should throw an `Error` whose cause is `SchemaIssue.Issue`.
	*
	* **Details**
	*
	* The returned function constructs a value from constructor input and throws an
	* `Error` with the `SchemaIssue.Issue` in its `cause` when construction fails.
	* Schema validation failures use the generic message `"Schema validation failed"`.
	* Format the `cause` explicitly with `SchemaIssue.makeFormatterDefault()` when
	* human-readable details are needed.
	*
	* **Gotchas**
	*
	* Causes that contain defects, interruptions, or asynchronous work at this
	* synchronous boundary throw an `Error` whose cause is the underlying `Cause`,
	* instead of being converted to a schema validation error.
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	function make$2(schema) {
		return makeConstructorSync(toType(schema.ast));
	}
	/**
	* Creates a type guard that checks whether an input satisfies the schema's decoded
	* type side.
	*
	* **When to use**
	*
	* Use to build a type guard for checking the decoded side of a schema without
	* exposing issue details.
	*
	* **Details**
	*
	* The guard returns `true` on successful validation and `false` when validation
	* fails only with schema issues, without exposing issue details.
	*
	* **Gotchas**
	*
	* Only causes made entirely of schema issues are converted to `false`. Causes
	* that contain defects, interruptions, or asynchronous work at this synchronous
	* boundary throw an `Error` whose cause is the underlying `Cause`.
	*
	* @stability stable
	* @category guards
	* @since 3.10.0
	*/
	function is$1(schema) {
		return _is(schema.ast);
	}
	function makeIs(ast) {
		if (!compilerAdaptersEnabled) {
			const parser = asExit(run(ast));
			return (input) => {
				const exit = parser(input, defaultParseOptions);
				if (isSuccess(exit)) return true;
				getSchemaIssueOrThrow(exit.cause, "Type guard adapter can only return false for schema issues");
				return false;
			};
		}
		const entry = resolve(ast);
		const guard = entry.is;
		if (guard !== void 0) return (input) => {
			try {
				return guard(input, defaultParseOptions);
			} catch (error) {
				getSchemaIssueOrThrow(die$1(error), "Type guard adapter can only return false for schema issues");
				return false;
			}
		};
		const parser = entry.parser;
		return (input) => {
			const exit = runSyncExit(parserResult(parser(input, defaultParseOptions), input));
			if (isSuccess(exit)) return true;
			getSchemaIssueOrThrow(exit.cause, "Type guard adapter can only return false for schema issues");
			return false;
		};
	}
	/** @internal */
	function _is(ast) {
		const typeAST = toType(ast);
		let guard = (input) => {
			guard = makeIs(typeAST);
			return guard(input);
		};
		return (input) => {
			return guard(input);
		};
	}
	var getValue = (value) => {
		if (value === missing) return fail$1(new InvalidValue());
		return succeed$1(value);
	};
	/** @internal */
	function run(ast) {
		return runWithCompiler(normalCompiler, ast);
	}
	function parserResult(result, input) {
		if (isSameExit(result)) return succeed$1(input);
		if (!effectIsExit(result)) return flatMapEager(result, getValue);
		return result["~effect/Effect/args"] === missing ? getValue(missing) : result;
	}
	function runWithCompiler(compiler, ast) {
		let parser;
		return (input, options) => {
			return parserResult((parser ??= compiler(ast))(input, options ?? defaultParseOptions), input);
		};
	}
	function asExit(parser) {
		return (input, options) => runSyncExit(parser(input, options));
	}
	function exitToOption(exit) {
		if (isSuccess(exit)) return some(exit.value);
		getSchemaIssueOrThrow(exit.cause, "Option adapter can only return none for schema issues");
		return none();
	}
	function runSync(effect, message) {
		const exit = runSyncExit(effect);
		if (isSuccess(exit)) return exit.value;
		const issue = getSchemaIssueOrThrow(exit.cause, message);
		throw new Error("Schema validation failed", { cause: issue });
	}
	var constructorDefectMessage = "Constructor adapter can only throw schema issues";
	function throwConstructorDefect(error) {
		throw new Error(constructorDefectMessage, { cause: die$1(error) });
	}
	function makeConstructorSync(ast) {
		let entry;
		return (input, options) => constructSync(entry ??= resolve(ast), input, options);
	}
	function constructorParseOptions(options) {
		return options?.disableChecks ? {
			...options.parseOptions,
			disableChecks: true
		} : options?.parseOptions ?? defaultParseOptions;
	}
	function constructEffect(entry, input, options) {
		return parserResult(entry.makeEffect(input, options), input);
	}
	function constructSync(entry, input, options) {
		const parseOptions = constructorParseOptions(options);
		const make = compilerAdaptersEnabled ? entry.make : void 0;
		if (make !== void 0 && input !== missing) {
			let output;
			try {
				output = make(input, parseOptions);
			} catch (error) {
				throwConstructorDefect(error);
			}
			if (output !== invalid && output !== missing) return output;
		}
		return runSync(constructEffect(entry, input, parseOptions), constructorDefectMessage);
	}
	/**
	* Constructs a class instance from its type-side declaration.
	*
	* When the declaration has no compiled constructor, the fields are validated first
	* and the instance is built outside the parser, so stacks captured by the
	* class constructor keep the caller's frames.
	*
	* @internal
	*/
	function makeClassSync(ast, input, options, construct) {
		const entry = resolve(ast);
		const descriptor = getConstructorDescriptor(ast);
		if (descriptor === void 0 || entry.make !== void 0 || entry.compiledMakeEffect !== void 0) return constructSync(entry, input, options);
		if (descriptor.isConstructed(input)) return input;
		const fields = constructSync((entry.resolve ?? resolve)(descriptor.link.to), input, options);
		try {
			return construct(fields);
		} catch (error) {
			throwConstructorDefect(error);
		}
	}
	var normalCompiler = (ast) => resolve(ast).parser;
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/internal/schema/make.js
	/** @internal */
	var TypeId$3 = "~effect/Schema/Schema";
	var RebuildOptions = /*#__PURE__*/ Symbol();
	var SchemaProto = {
		[TypeId$3]: TypeId$3,
		get make() {
			const value = make$2(this);
			Object.defineProperty(this, "make", {
				value,
				enumerable: true
			});
			return value;
		},
		get makeEffect() {
			const value = makeEffect(this);
			Object.defineProperty(this, "makeEffect", {
				value,
				enumerable: true
			});
			return value;
		},
		get makeOption() {
			const value = makeOption(this);
			Object.defineProperty(this, "makeOption", {
				value,
				enumerable: true
			});
			return value;
		},
		pipe() {
			return pipeArguments(this, arguments);
		},
		annotate(annotations) {
			return this.rebuild(annotate(this.ast, annotations));
		},
		annotateKey(annotations) {
			return this.rebuild(annotateKey(this.ast, annotations));
		},
		check(...checks) {
			return this.rebuild(appendChecks(this.ast, checks));
		},
		rebuild(ast) {
			return make$1(ast, this[RebuildOptions]);
		}
	};
	/** @internal */
	function make$1(ast, options) {
		function Schema() {}
		const self = Object.setPrototypeOf(Schema, SchemaProto);
		if (options && (Object.hasOwn(options, "name") || Object.hasOwn(options, "length") || Object.hasOwn(options, "__proto__"))) Object.defineProperties(self, Object.getOwnPropertyDescriptors({ ...options }));
		else Object.assign(self, options);
		self[RebuildOptions] = options;
		self.ast = ast;
		return self;
	}
	({ ...BaseProto });
	({ ...BaseProto });
	({ ...BaseProto });
	({ ...BaseProto });
	({ ...BaseProto });
	({ ...BaseProto });
	({ ...BaseProto });
	({ ...BaseProto });
	// ../../node_modules/.bun/effect@4.2.0/node_modules/effect/dist/Schema.js
	var TypeId = TypeId$3;
	/**
	* Creates a type guard function that checks if a value conforms to a given
	* schema.
	*
	* **Details**
	*
	* This function returns a predicate that performs a type-safe check, narrowing
	* the type of the input value if the check passes. The predicate returns `false`
	* for schema mismatches.
	*
	* **Gotchas**
	*
	* Only causes made entirely of schema issues are converted to `false`. Causes
	* that contain defects, interruptions, or other non-schema reasons throw
	* instead.
	*
	* **Example** (Defining a basic type guard)
	*
	* ```ts import.meta.vitest
	* import { Schema } from "effect"
	*
	* const isString = Schema.is(Schema.String)
	*
	* isString("hello") // => true
	* isString(42) // => false
	*
	* // Type narrowing in action
	* const value: unknown = "hello"
	* if (isString(value)) {
	*   // value is now typed as string
	*   value.toUpperCase() // => "HELLO"
	* }
	* ```
	*
	* @stability stable
	* @category guards
	* @since 3.10.0
	*/
	var is = is$1;
	/**
	* Creates a schema from an AST (Abstract Syntax Tree) node.
	*
	* **Details**
	*
	* This is the fundamental constructor for all schemas in the Effect Schema
	* library. It takes an AST node and wraps it in a fully-typed schema that
	* preserves all type information and provides the complete schema API.
	*
	* The `make` function is used internally to create all primitive schemas like
	* `String`, `Number`, `Boolean`, etc., as well as more complex schemas. It's
	* the bridge between the untyped AST representation and the strongly-typed
	* schema.
	*
	* @stability stable
	* @category constructors
	* @since 3.10.0
	*/
	var make = make$1;
	/**
	* Checks whether a value is a `Schema`.
	*
	* @stability stable
	* @category guards
	* @since 3.10.0
	*/
	function isSchema(u) {
		return hasProperty(u, TypeId) && u[TypeId] === TypeId;
	}
	/**
	* Creates a schema for a single literal value (string, number, bigint, boolean, or null).
	*
	* **Example** (Defining a string literal)
	*
	* ```ts import.meta.vitest
	* import { Schema } from "effect"
	*
	* const schema = Schema.Literal("hello")
	* // Type: Schema.Literal<"hello">
	* Schema.decodeSync(schema)("hello") // => "hello"
	* ```
	*
	* @see {@link Literals} for a schema that represents a union of literals.
	* @see {@link tag} for a schema that represents a literal value that can be
	* used as a discriminator field in tagged unions and has a constructor default.
	* @stability stable
	* @category constructors
	* @since 3.10.0
	*/
	function Literal(literal) {
		const out = make(new Literal$1(literal), {
			literal,
			transform(to) {
				return out.pipe(decodeTo(Literal(to), {
					decode: transform$1(() => to),
					encode: transform$1(() => literal)
				}));
			}
		});
		return out;
	}
	/**
	* Schema for `string` values. Validates that the input is `typeof` `"string"`.
	*
	* @stability stable
	* @category schemas
	* @since 4.0.0
	*/
	var String$1 = /*#__PURE__*/ make(string);
	function makeStruct(ast, fields) {
		return make(ast, {
			fields,
			mapFields(f, options) {
				const fields = f(this.fields);
				return makeStruct(struct(fields, options?.unsafePreserveChecks ? this.ast.checks : void 0), fields);
			}
		});
	}
	/**
	* Defines a struct schema from a map of field schemas.
	*
	* **Details**
	*
	* Each field value is a schema. Use {@link optionalKey} or {@link optional} to
	* mark fields as optional, and {@link mutableKey} to mark them as mutable.
	* Field definitions are discovered from own enumerable string and symbol
	* properties of `fields`. Non-enumerable and inherited definitions are ignored.
	*
	* The resulting schema's `Type` is a readonly object type with the fields'
	* decoded types. The `Encoded` form mirrors the field schemas' encoded types.
	* Declared fields on the input may be non-enumerable or inherited and are copied
	* to own properties in the output. The `__proto__` field is accepted only when
	* it is an own property.
	* Parsing does not guarantee that output keys retain their input order.
	*
	* **Example** (Defining a basic struct)
	*
	* ```ts import.meta.vitest
	* import { Schema } from "effect"
	*
	* const Person = Schema.Struct({
	*   name: Schema.String,
	*   age: Schema.Number,
	*   email: Schema.optionalKey(Schema.String)
	* })
	*
	* // { readonly name: string; readonly age: number; readonly email?: string }
	* type Person = typeof Person.Type
	*
	* Schema.decodeUnknownSync(Person)({ name: "Alice", age: 30 }) // => { name: "Alice", age: 30 }
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 3.10.0
	*/
	function Struct(fields) {
		return makeStruct(struct(fields, void 0), fields);
	}
	function decodeTo(to, transformation) {
		return (from) => {
			return make(decodeTo$1(from.ast, to.ast, transformation ? makeTransformation(transformation) : passthrough()), {
				from,
				to
			});
		};
	}
	/**
	* Attaches a constructor default value to a schema field.
	*
	* **Details**
	*
	* Constructor defaults are applied only during `make*`, not during decoding or
	* encoding. Failures are represented directly as `SchemaIssue.Issue` values.
	*
	* **Example** (Defining an optional field with a static default)
	*
	* ```ts import.meta.vitest
	* import { Effect, Schema } from "effect"
	*
	* const MySchema = Schema.Struct({
	*   name: Schema.String.pipe(
	*     Schema.optionalKey,
	*     Schema.withConstructorDefault(Effect.succeed("anonymous"))
	*   )
	* })
	*
	* MySchema.make({}).name // => "anonymous"
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 3.10.0
	*/
	function withConstructorDefault(defaultValue) {
		return (schema) => make(withConstructorDefault$1(schema.ast, defaultValue), { schema });
	}
	/**
	* Combines a {@link Literal} schema with {@link withConstructorDefault}, making it ideal
	* for discriminator fields in tagged unions. When constructing via `make`, the
	* `_tag` field can be omitted and will be filled automatically.
	*
	* **Example** (Defining a discriminated union tag)
	*
	* ```ts import.meta.vitest
	* import { Schema } from "effect"
	*
	* const A = Schema.Struct({ _tag: Schema.tag("A"), value: Schema.Number })
	*
	* // _tag is optional in make, auto-filled to "A"
	* const a = A.make({ value: 42 })
	* a // => { _tag: "A", value: 42 }
	* ```
	*
	* @see {@link tagDefaultOmit} to also omit the tag during encoding
	* @see {@link TaggedStruct} for a shorthand that adds `_tag` automatically
	* @stability stable
	* @category constructors
	* @since 3.10.0
	*/
	function tag(literal) {
		return Literal(literal).pipe(withConstructorDefault(succeed$1(literal)));
	}
	/**
	* Creates a struct schema with an automatically populated `_tag` field.
	*
	* **When to use**
	*
	* Use to define a tagged union case from a literal tag and a set of fields.
	*
	* **Details**
	*
	* When using the `make` method, the `_tag` field is optional and will be
	* added automatically. However, when decoding or encoding, the `_tag` field
	* must be present in the input.
	*
	* **Example** (Defining a tagged struct shorthand)
	*
	* ```ts import.meta.vitest
	* import { Schema } from "effect"
	*
	* // Defines a struct with a fixed `_tag` field
	* const tagged = Schema.TaggedStruct("A", {
	*   a: Schema.String
	* })
	*
	* // This is the same as writing:
	* const equivalent = Schema.Struct({
	*   _tag: Schema.tag("A"),
	*   a: Schema.String
	* })
	* void tagged
	* void equivalent
	* ```
	*
	* **Example** (Accessing the literal value of the tag)
	*
	* ```ts import.meta.vitest
	* import { Schema } from "effect"
	*
	* const tagged = Schema.TaggedStruct("A", {
	*   a: Schema.String
	* })
	*
	* tagged.fields._tag.schema.literal // => "A"
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 3.10.0
	*/
	function TaggedStruct(value, fields) {
		return Struct({
			_tag: tag(value),
			...fields
		});
	}
	/**
	* Validates that a string matches the specified regular expression pattern.
	*
	* **Details**
	*
	* JSON Schema:
	*
	* Unless annotations override `toJsonSchema`, JSON Schema receives a `pattern`
	* only when the JavaScript RegExp uses the Unicode flag and its other flags are
	* `d`, `g`, or `y`. Sticky patterns are anchored at the start of the string.
	*
	* Arbitrary:
	*
	* During arbitrary generation, this applies a `patterns`
	* constraint to ensure generated strings match the specified RegExp pattern.
	*
	* @stability stable
	* @category validation
	* @since 4.0.0
	*/
	function isPattern(regExp, annotations) {
		const source = regExp.source;
		const flags = regExp.flags;
		const canExport = /^[dg]*uy?$/.test(flags);
		return isPattern$1(regExp, {
			toJsonSchema: () => canExport ? { pattern: flags.endsWith("y") ? `^(?:${source})` : source } : [{}, true],
			...annotations
		});
	}
	globalThis.RegExp;
	globalThis.URL;
	globalThis.File;
	globalThis.URLSearchParams;
	globalThis.Uint8Array;
	var immerable = /*#__PURE__*/ globalThis.Symbol.for("immer-draftable");
	var payloadToken = {};
	function makeClass(Inherited, identifier, struct$1, annotations, proto) {
		const getClassSchema = getClassSchemaFactory(struct$1, identifier, annotations);
		const ClassTypeId = getClassTypeId(identifier);
		const out = class extends Inherited {
			constructor(...[input, options]) {
				const payload = options?.["~payload"];
				const value = payload?.token === payloadToken ? payload.value : struct$1.make(input ?? {}, options);
				super(value, {
					...options,
					disableChecks: true,
					"~payload": {
						token: payloadToken,
						value
					}
				});
			}
			static [TypeId] = TypeId;
			get [ClassTypeId]() {
				return ClassTypeId;
			}
			static [immerable] = true;
			static identifier = identifier;
			static fields = struct$1.fields;
			static get ast() {
				return getClassSchema(this).ast;
			}
			static pipe() {
				return pipeArguments(this, arguments);
			}
			static rebuild(ast) {
				return getClassSchema(this).rebuild(ast);
			}
			static make(input, options) {
				return makeClassSync(toType(getClassSchema(this).ast), input ?? {}, options, (fields) => makeClassTrusted(this, fields));
			}
			static makeOption(input, options) {
				return makeOption(getClassSchema(this))(input ?? {}, options);
			}
			static makeEffect(input, options) {
				return getClassSchema(this).makeEffect(input ?? {}, options);
			}
			static annotate(annotations) {
				return this.rebuild(annotate(this.ast, annotations));
			}
			static annotateKey(annotations) {
				return this.rebuild(annotateKey(this.ast, annotations));
			}
			static check(...checks) {
				return this.rebuild(appendChecks(this.ast, checks));
			}
			static extend(identifier) {
				return (schema, annotations) => {
					const extension = isStruct(schema) ? schema : Struct(schema);
					const fields = {
						...struct$1.fields,
						...extension.fields
					};
					const ast = struct(fields, struct$1.ast.checks, { identifier });
					return makeClass(this, identifier, makeStruct(appendChecks(ast, extension.ast.checks), fields), annotations, proto);
				};
			}
			static mapFields(f, options) {
				return struct$1.mapFields(f, options);
			}
		};
		if (proto !== void 0) Object.assign(out.prototype, proto(identifier));
		return out;
	}
	/**
	* Constructs a class instance from fields that were already validated against
	* the class struct, without running the constructor's schema pass.
	*
	* @internal
	*/
	function makeClassTrusted(self, fields) {
		return new self(fields, { "~payload": {
			token: payloadToken,
			value: fields
		} });
	}
	function getClassTransformation(self) {
		return new Transformation(transform$1((input) => makeClassTrusted(self, input)), passthrough$1());
	}
	function getClassTypeId(identifier) {
		return `~effect/Schema/Class/${identifier}`;
	}
	function getClassSchemaFactory(from, identifier, annotations) {
		let memo;
		return (self) => {
			if (memo !== void 0) return memo;
			const ClassTypeId = getClassTypeId(identifier);
			const isClassValue = (input) => input instanceof self || hasProperty(input, ClassTypeId);
			const transformation = getClassTransformation(self);
			return memo = decodeTo(make(new Declaration([from.ast], () => (input, ast, options) => {
				return isClassValue(input) ? succeed$1(input) : fail$1(new InvalidType(ast, input, options));
			}, {
				identifier,
				[CONSTRUCTOR_ANNOTATION_KEY]: ([from]) => ({
					isConstructed: isClassValue,
					link: new Link(from, transformation)
				}),
				toCodec: ([from]) => new Link(from.ast, transformation),
				toEquivalence: ([from]) => from,
				toFormatter: ([from]) => (t) => `${self.identifier}(${from(t)})`,
				[SENTINELS_ANNOTATION_KEY]: collectSentinels(from.ast),
				...annotations
			})), transformation)(from);
		};
	}
	function isStruct(schema) {
		return isSchema(schema);
	}
	/**
	* Creates a schema-backed error class that can be used as a typed,
	* yieldable error in Effect programs. Combines {@link Class} validation with
	* the `YieldableError` interface so instances can be yielded directly inside
	* `Effect.gen`.
	*
	* **Example** (Schema-backed error)
	*
	* ```ts import.meta.vitest
	* import { Effect, Schema } from "effect"
	*
	* class NotFound extends Schema.Error<NotFound>("NotFound")({
	*   id: Schema.Number
	* }) {}
	*
	* const program = Effect.gen(function*() {
	*   yield* new NotFound({ id: 1 })
	* })
	* const error = await Effect.runPromise(Effect.flip(program))
	* error.id // => 1
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 4.0.0
	*/
	var Error$1 = (identifier) => (schema, annotations) => {
		return makeClass(Error$3, identifier, isStruct(schema) ? schema : Struct(schema), annotations, (identifier) => ({ name: identifier }));
	};
	/**
	* Defines a schema-backed yieldable error class with an automatically populated
	* `_tag` field.
	*
	* **When to use**
	*
	* Use to define typed errors that are schema validated, yielded in `Effect.gen`,
	* and matched as tagged union members.
	*
	* **Example** (Defining a tagged error class)
	*
	* ```ts import.meta.vitest
	* import { Effect, Schema } from "effect"
	*
	* class NotFound extends Schema.TaggedError<NotFound>()("NotFound", {
	*   id: Schema.Number
	* }) {}
	*
	* const program = Effect.gen(function*() {
	*   yield* new NotFound({ id: 42 })
	* })
	* const error = await Effect.runPromise(Effect.flip(program))
	* error._tag // => "NotFound"
	* error.id // => 42
	* ```
	*
	* @stability stable
	* @category constructors
	* @since 3.10.0
	*/
	var TaggedError = (identifier) => {
		return (tagValue, schema, annotations) => {
			const struct = isStruct(schema) ? schema.mapFields((fields) => ({
				_tag: tag(tagValue),
				...fields
			}), { unsafePreserveChecks: true }) : TaggedStruct(tagValue, schema);
			return Error$1(identifier ?? tagValue)(struct, annotations);
		};
	};
	// ../../packages/contracts/profile.ts
	var ProfileId = String$1.check(isPattern(/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/u));
	String$1.check(isPattern(/^[a-z2-7]{26}$/u));
	// ../../packages/core/grant.ts
	var idOf = (resource) => resource.kind === "account" ? resource.account : resource.connection;
	var authorized = Symbol("ownmcp/core/Authority");
	var unlisted = { _tag: "Unlisted" };
	var grantDenied = { _tag: "GrantDenied" };
	var isProfile = is(ProfileId);
	var profileOf = (profile) => isProfile(profile) ? succeed$4({
		_tag: "profile",
		profile
	}) : fail$4(grantDenied);
	var principalOf = (principal) => principal.entry === "desktop" ? succeed$4({ _tag: "desktop" }) : profileOf(principal.profile);
	var grants = (level, right, effect) => {
		if (level === "none" || right === "provision") return false;
		if (right === "retrieve") return true;
		return effect === "read" || level === "readWrite";
	};
	var entryOf = (grant, resource) => grant.entries.find((entry) => entry.kind === resource.kind && idOf(entry) === idOf(resource) && entry.integration === resource.integration);
	var resourceLevel = (grant, resource) => entryOf(grant, resource)?.level ?? (grant.selection.kind === "allAccounts" && resource.kind === "account" ? grant.selection.defaultLevel : "none");
	var covers = (grant, resource) => entryOf(grant, resource) !== void 0 || grant.selection.kind === "allAccounts" && resource.kind === "account";
	var excepts = (grant, resource, tool) => grant.newTools === "off" && !grant.known.includes(tool.name) || entryOf(grant, resource)?.exceptions.includes(tool.name) === true;
	var holderOf = (grant, resources, id, tool) => {
		const held = resources.filter((candidate) => idOf(candidate) === id && candidate.integration === tool.integration);
		const [only] = held;
		return only !== void 0 && held.length === 1 && covers(grant, only) && !excepts(grant, only, tool) ? only : void 0;
	};
	var levelFor = (grant, resources, id, tool) => {
		const holder = holderOf(grant, resources, id, tool);
		return holder === void 0 ? "none" : resourceLevel(grant, holder);
	};
	var listed = (grant, resources, tools) => tools.filter((tool) => resources.some((resource) => holderOf(grant, resources, idOf(resource), tool) !== void 0));
	var toolFor = (tools, resources, { tool, account }) => {
		const named = tools.filter(({ name }) => name === tool);
		return named.find(({ integration }) => resources.some((resource) => idOf(resource) === account && resource.integration === integration)) ?? named[0];
	};
	var checkGrant = (grant, resources, tools, call) => {
		const tool = toolFor(listed(grant, resources, tools), resources, call);
		if (tool === void 0) return fail$4(unlisted);
		if (!grants(levelFor(grant, resources, call.account, tool), "execute", tool.effect)) return fail$4(grantDenied);
		return map$3(principalOf(grant.principal), (principal) => ({
			[authorized]: tool.effect,
			principal,
			account: call.account,
			integration: tool.integration,
			tool: tool.name
		}));
	};
	TaggedError()("Expired", {});
	// e2e/ipc.ts
	var isListener = (value) => typeof value === "object" && value !== null && "onmessage" in value && typeof value.onmessage === "function";
	var channelOf = (payload, key) => typeof payload === "object" && payload !== null && key in payload ? Object.getOwnPropertyDescriptor(payload, key)?.value : void 0;
	var listenerOf = (payload, key = "listener") => {
		const value = channelOf(payload, key);
		return isListener(value) ? value : void 0;
	};
	var episodeOf = (payload) => {
		const value = channelOf(payload, "episode");
		return typeof value === "number" ? value : -1;
	};
	var answers = {
		"settings show": { autostart: true },
		"status show": { version: "0.1.0" },
		"client group": {
			id: "claude-desktop",
			label: "Claude Desktop",
			desktopControl: true
		}
	};
	var isSave = (payload) => typeof payload === "object" && payload !== null && "grant" in payload && "expectedRevision" in payload;
	var isCall = (payload) => typeof payload === "object" && payload !== null && "tool" in payload && "account" in payload && "input" in payload;
	var closed = (principal) => ({
		principal,
		selection: { kind: "namedAccounts" },
		newTools: "level",
		known: [],
		entries: []
	});
	var rowOf = (access, principal) => {
		if (typeof principal !== "object" || principal === null || !("entry" in principal)) return void 0;
		if (principal.entry === "desktop") return access.desktop ?? {
			grant: closed({ entry: "desktop" }),
			revision: "r0"
		};
		if (!("profile" in principal) || typeof principal.profile !== "string") return void 0;
		const { profile } = principal;
		const { grants, profiles, unreadableGrants } = window.ownmcpShell;
		const own = access.grant.principal;
		if (unreadableGrants.includes(profile)) return void 0;
		if (own.entry === "stdio" && profile === own.profile && grants[profile] === void 0) return {
			grant: access.grant,
			revision: access.revision
		};
		return profiles.some(({ id }) => id === profile) ? {
			grant: grants[profile] ?? closed({
				entry: "stdio",
				profile
			}),
			revision: "r0"
		} : void 0;
	};
	var unknownProfile = {
		_tag: "InputInvalid",
		details: [{
			origin: "core",
			text: "No client profile has this name on this device."
		}],
		paths: ["/principal"]
	};
	var unknownTool = (tool) => ({
		_tag: "InputInvalid",
		details: [{
			origin: "core",
			text: "No tool of this name is in catalog list."
		}, {
			origin: "caller",
			text: tool
		}],
		paths: ["/tool"]
	});
	var desktopView = () => {
		const { access, tools } = window.ownmcpShell;
		const grant = rowOf(access, { entry: "desktop" })?.grant ?? closed({ entry: "desktop" });
		const resources = access.accounts.map(({ selector, integration }) => ({
			kind: "account",
			account: selector,
			integration
		}));
		const current = tools.map(({ name, integration, effect }) => ({
			name,
			integration,
			effect
		}));
		const shown = listed(grant, resources, current);
		return {
			grant,
			resources,
			current,
			shown: tools.filter((tool) => shown.some(({ name, integration }) => name === tool.name && integration === tool.integration))
		};
	};
	var journalKey = "ownmcp-mock.journal";
	var journal = new Map(JSON.parse(sessionStorage.getItem(journalKey) ?? "[]"));
	var contentOf = ({ tool, account, input }) => JSON.stringify([
		tool,
		account,
		Object.entries(input).sort(([left], [right]) => left < right ? -1 : 1)
	]);
	var otherContent = {
		_tag: "InputInvalid",
		details: [{
			origin: "core",
			text: "The intent id already names a call with other content."
		}],
		reason: "intentConflict"
	};
	var written = (call) => {
		const { access, settling, results, writes } = window.ownmcpShell;
		const known = call.intentId === void 0 ? void 0 : journal.get(call.intentId);
		if (known !== void 0 && known.content !== contentOf(call)) return { refused: otherContent };
		if (known?.outcome === "committed") return { result: {
			duplicateOf: known.attemptId,
			outcome: known.outcome
		} };
		if (known !== void 0 && known.outcome !== "not_sent") return { refused: { _tag: known.outcome === "rejected" ? "AttemptRejected" : "OutcomeUnknown" } };
		const paused = access.accounts.some(({ selector, state }) => selector === call.account && state === "paused");
		const attempt = {
			attemptId: crypto.randomUUID(),
			outcome: paused ? "not_sent" : settling?.outcome ?? "committed",
			content: contentOf(call)
		};
		if (call.intentId !== void 0) journal.set(call.intentId, attempt);
		sessionStorage.setItem(journalKey, JSON.stringify([...journal]));
		if (paused) return { refused: { _tag: "AccountPaused" } };
		writes.push(call);
		return settling === null ? {
			result: results[call.tool] ?? {},
			attemptId: attempt.attemptId
		} : { refused: settling.error };
	};
	var called = (payload) => {
		if (!isCall(payload)) return void 0;
		window.ownmcpShell.calls.push(payload);
		const { grant, resources, current, shown } = desktopView();
		if (!shown.some(({ name }) => name === payload.tool)) return { refused: unknownTool(payload.tool) };
		if (window.ownmcpShell.failing !== null) return { refused: window.ownmcpShell.failing };
		if (isFailure(checkGrant(grant, resources, current, {
			tool: payload.tool,
			account: payload.account
		}))) return { refused: { _tag: "GrantDenied" } };
		return current.some(({ name, effect }) => name === payload.tool && effect === "write") ? written(payload) : { result: window.ownmcpShell.results[payload.tool] ?? {} };
	};
	var isReclaim = (payload) => typeof payload === "object" && payload !== null && "selections" in payload && Array.isArray(payload.selections);
	var mixedDestinations = {
		_tag: "InputInvalid",
		details: [{
			origin: "core",
			text: "The selections lie on more than one destination. Reclaim the selections of one destination per call."
		}],
		paths: ["/selections"]
	};
	var notReported = {
		apparent: { unknown: "notReported" },
		allocated: { unknown: "notReported" }
	};
	var shownStorage = () => {
		const { access, storage } = window.ownmcpShell;
		return storage.shown ?? {
			destinations: [],
			selections: [],
			accounts: access.accounts.map(({ selector }) => ({
				selector,
				...notReported
			})),
			other: notReported
		};
	};
	var reclaimed = (payload) => {
		if (!isReclaim(payload)) return void 0;
		const { storage, reclaims } = window.ownmcpShell;
		const shown = shownStorage();
		reclaims.push(payload);
		const [destination = null, ...others] = new Set(shown.selections.filter(({ id }) => payload.selections.includes(id)).map((selection) => selection.destination));
		if (others.length > 0) return { refused: mixedDestinations };
		const refused = destination === null ? void 0 : storage.refusals[destination];
		if (refused !== void 0) return { refused };
		const completed = payload.selections.filter((id) => storage.keeps[id] === void 0);
		window.ownmcpShell.storage = {
			...storage,
			shown: {
				...shown,
				selections: shown.selections.filter(({ id }) => !completed.includes(id))
			}
		};
		return {
			completed,
			remaining: payload.selections.filter((id) => storage.keeps[id] === "remaining"),
			skipped: payload.selections.flatMap((id) => {
				const reason = storage.keeps[id];
				return reason === void 0 || reason === "remaining" ? [] : [{
					id,
					reason
				}];
			}),
			capacity: {
				destination,
				available: 25e10
			}
		};
	};
	var unknownIntegration = (integration) => ({
		_tag: "InputInvalid",
		details: [{
			origin: "core",
			text: "No installed integration has this name on this device."
		}, {
			origin: "caller",
			text: integration
		}],
		paths: ["/integration"]
	});
	var switched = (account, answer, calls) => {
		if (typeof account !== "string") return void 0;
		const { access } = window.ownmcpShell;
		calls.push(account);
		if ("refused" in answer) return answer;
		window.ownmcpShell.access = {
			...access,
			accounts: access.accounts.map((held) => held.selector === account ? {
				...held,
				state: answer.state
			} : held)
		};
		return {
			account,
			state: answer.state
		};
	};
	var unknownAccount = (account) => ({
		_tag: "InputInvalid",
		details: [{
			origin: "core",
			text: "No account of this name is connected on this device."
		}, {
			origin: "caller",
			text: account
		}],
		paths: ["/account"]
	});
	var enrolled = (account) => window.ownmcpShell.access.accounts.some(({ selector, state }) => selector === account && (state === "active" || state === "paused" || state === "checkpoint" || state === "signedOut"));
	var limitedOf = (account) => enrolled(account) ? window.ownmcpShell.limits : { refused: unknownAccount(String(account)) };
	var shownLimits = (account) => {
		const held = limitedOf(account);
		if (!("rows" in held)) return held;
		if (held.unread !== null) return { refused: held.unread };
		return {
			account,
			limits: held.rows.map((row) => ({
				...row,
				effective: row.configured.limit,
				shared: false,
				spent: 0,
				remaining: row.configured.limit,
				scope: "install",
				resetAt: null
			}))
		};
	};
	var isLimitSetting = (payload) => typeof payload === "object" && payload !== null && "key" in payload && "limit" in payload && "expectedRevision" in payload;
	var setLimit = (payload) => {
		if (!isLimitSetting(payload)) return void 0;
		const { limits, limitSets } = window.ownmcpShell;
		limitSets.push(payload);
		const held = limitedOf(payload.account);
		if (held.refused !== null) return { refused: held.refused };
		const row = limits.rows.find(({ key, name }) => key === payload.key && name === (payload.name ?? null));
		if (row === void 0 || payload.limit > row.maximum) return { refused: {
			_tag: "InputInvalid",
			details: [{
				origin: "core",
				text: "The limit exceeds the maximum."
			}],
			paths: ["/limit"],
			read: "limit show"
		} };
		if (row.configured.revision !== payload.expectedRevision) return { refused: {
			_tag: "SettingsConflict",
			read: "limit show"
		} };
		if (row.configured.limit === payload.limit) return {
			status: "unchanged",
			revision: row.configured.revision
		};
		const revision = `${row.configured.revision}+`;
		window.ownmcpShell.limits = {
			...limits,
			rows: limits.rows.map((other) => other === row ? {
				...row,
				configured: {
					limit: payload.limit,
					revision
				}
			} : other)
		};
		const receipt = {
			change: crypto.randomUUID(),
			account: payload.account,
			action: "set",
			key: row.key,
			name: row.name,
			before: row.configured.revision,
			after: revision,
			principal: "owner",
			entry: "local",
			at: (/* @__PURE__ */ new Date()).toISOString(),
			history: "retained",
			reverses: null
		};
		return {
			status: "applied",
			revision,
			limit: payload.limit,
			receipt
		};
	};
	var shownSchedule = (account) => {
		if (!enrolled(account)) return { refused: unknownAccount(String(account)) };
		const { on, rules, closedDates, revision, from, unread } = window.ownmcpShell.schedule;
		if (unread !== null) return { refused: unread };
		return {
			account: String(account),
			on,
			closedDates,
			rules,
			revision,
			from,
			until: new Date(Date.parse(from) + 6048e5).toISOString()
		};
	};
	var changeSchedule = (setting) => {
		const { schedule, scheduleSets } = window.ownmcpShell;
		scheduleSets.push(setting);
		if (!enrolled(setting.account)) return { refused: unknownAccount(setting.account) };
		if (schedule.refused !== null) return { refused: schedule.refused };
		if (setting.expectedRevision !== schedule.revision) return { refused: {
			_tag: "SettingsConflict",
			read: "schedule show"
		} };
		const on = setting.action === "schedule set" && (setting.on ?? schedule.on);
		const rules = (setting.rules ?? schedule.rules).map(({ id = `r${schedule.rules.length + 1}`, rule }) => ({
			id,
			rule,
			revision: `${id}.1`,
			next: schedule.rules.find((held) => held.id === id)?.next ?? null
		}));
		const closedDates = setting.closedDates ?? schedule.closedDates;
		const revision = `${schedule.revision}+`;
		window.ownmcpShell.schedule = {
			...schedule,
			on,
			rules,
			closedDates,
			revision
		};
		const receipt = {
			change: crypto.randomUUID(),
			account: setting.account,
			action: setting.action === "schedule set" ? "replace" : "off",
			ruleId: null,
			before: schedule.revision,
			after: revision,
			principal: "local-user",
			entry: "local",
			at: (/* @__PURE__ */ new Date()).toISOString(),
			history: "unsupported",
			reverses: null
		};
		return {
			status: "applied",
			revision,
			schedule: {
				account: setting.account,
				on,
				closedDates,
				rules: rules.map(({ next: _next, ...entry }) => entry),
				revision
			},
			receipt
		};
	};
	var isScheduleChange = (payload) => typeof payload === "object" && payload !== null && "account" in payload && "expectedRevision" in payload;
	var isDeletion = (payload) => typeof payload === "object" && payload !== null && "account" in payload && "classes" in payload;
	var deletedData = (payload) => {
		if (!isDeletion(payload)) return void 0;
		const { access, deletion, deletions } = window.ownmcpShell;
		deletions.push(payload);
		const { account } = payload;
		const held = access.accounts.find(({ selector }) => selector === account);
		if (held === void 0) return { refused: unknownAccount(account) };
		if (held.state !== "disconnected" && held.state !== "deleting") return { refused: {
			_tag: "InputInvalid",
			details: [{
				origin: "core",
				text: "This account is connected. Disconnect it before you delete its data."
			}],
			paths: ["/account"]
		} };
		if ("refused" in deletion) return deletion;
		const { state } = deletion;
		window.ownmcpShell.access = {
			...access,
			accounts: access.accounts.flatMap((other) => other !== held ? [other] : state === "erased" ? [] : [{
				...other,
				state
			}])
		};
		return {
			account,
			...deletion
		};
	};
	var revisions = 1;
	var attempts = 0;
	var answerOf = (tag, payload) => {
		const access = window.ownmcpShell.access;
		switch (tag) {
			case "client access": {
				const row = rowOf(access, channelOf(payload, "principal"));
				return row === void 0 ? { refused: unknownProfile } : {
					grant: row.grant,
					revision: row.revision
				};
			}
			case "catalog list": return { tools: desktopView().shown };
			case "catalog call": return called(payload);
			case "storage show": {
				const { unread } = window.ownmcpShell.storage;
				return unread === null ? shownStorage() : { refused: unread };
			}
			case "storage reclaim": return reclaimed(payload);
			case "client list": return { profiles: window.ownmcpShell.profiles };
			case "account list": return window.ownmcpShell.accountsFailing === null ? { accounts: access.accounts.map((held) => ({
				...held,
				executionPlacement: "device",
				integrationInstalled: Object.hasOwn(access.integrations, held.integration)
			})) } : { refused: window.ownmcpShell.accountsFailing };
			case "account resume": return switched(channelOf(payload, "account"), window.ownmcpShell.resume, window.ownmcpShell.resumes);
			case "account pause": return switched(channelOf(payload, "account"), window.ownmcpShell.pause, window.ownmcpShell.pauses);
			case "account disconnect": return switched(channelOf(payload, "account"), window.ownmcpShell.disconnect, window.ownmcpShell.disconnects);
			case "limit show": return shownLimits(channelOf(payload, "account"));
			case "limit set": return setLimit(payload);
			case "schedule show": return shownSchedule(channelOf(payload, "account"));
			case "schedule set":
			case "schedule off": return isScheduleChange(payload) ? changeSchedule({
				action: tag,
				...payload
			}) : void 0;
			case "account delete-data": return deletedData(payload);
			case "integration actions": {
				const integration = channelOf(payload, "integration");
				if (typeof integration !== "string") return void 0;
				const offering = window.ownmcpShell.unreadableSites.includes(integration) ? void 0 : access.integrations[integration];
				return offering === void 0 ? { refused: unknownIntegration(integration) } : {
					integration,
					...offering
				};
			}
			case "client grant": {
				if (!isSave(payload)) return void 0;
				attempts += 1;
				if (window.ownmcpShell.refusing !== null) return { refused: window.ownmcpShell.refusing };
				const row = rowOf(access, payload.grant.principal);
				if (row === void 0) return { refused: unknownProfile };
				if (payload.expectedRevision !== row.revision) return { refused: {
					_tag: "SettingsConflict",
					read: "client access"
				} };
				window.ownmcpShell.saves.push(payload);
				revisions += 1;
				const saved = {
					grant: payload.grant,
					revision: `r${revisions}`
				};
				const { principal } = payload.grant;
				if (principal.entry === "stdio" && window.ownmcpShell.grants[principal.profile] !== void 0) window.ownmcpShell.grants = {
					...window.ownmcpShell.grants,
					[principal.profile]: payload.grant
				};
				else window.ownmcpShell.access = principal.entry === "desktop" ? {
					...access,
					desktop: saved
				} : {
					...access,
					...saved
				};
				return saved;
			}
			default: return answers[tag];
		}
	};
	var phases = /* @__PURE__ */ new Map();
	var subscribed = 0;
	var snapshot = {
		phase: "starting",
		since: Date.now(),
		episode: 0,
		version: "0.1.0"
	};
	var held = [];
	var restarts = [];
	var connections = /* @__PURE__ */ new Map();
	var opened = 0;
	var refused = 0;
	var reply = (body, connection) => {
		const engine = connections.get(connection);
		if (!(body instanceof Uint8Array) || engine === void 0) return;
		for (const line of new TextDecoder().decode(body).split("\n")) {
			if (line === "") continue;
			const request = JSON.parse(line);
			if (typeof request !== "object" || request === null || !("_tag" in request)) continue;
			const answer = (message) => setTimeout(() => connections.get(connection)?.onmessage(new TextEncoder().encode(`${JSON.stringify(message)}\n`).buffer));
			if (request._tag === "Ping") answer({ _tag: "Pong" });
			if (request._tag !== "Request" || !("id" in request) || !("tag" in request)) continue;
			const tag = String(request.tag);
			window.ownmcpShell.requests.push(tag);
			const value = answerOf(tag, "payload" in request ? request.payload : void 0);
			if (value === void 0) continue;
			const exit = typeof value === "object" && value !== null && "refused" in value ? {
				_tag: "Failure",
				cause: [{
					_tag: "Fail",
					error: value.refused
				}]
			} : {
				_tag: "Success",
				value
			};
			const send = () => answer({
				_tag: "Exit",
				requestId: request.id,
				exit
			});
			if (window.ownmcpShell.holding.includes(tag)) held = [...held, {
				tag,
				send
			}];
			else send();
		}
	};
	window.ownmcpShell = {
		answering: false,
		holding: [],
		links: [],
		access: {
			grant: {
				principal: {
					entry: "stdio",
					profile: "claude-desktop"
				},
				selection: {
					kind: "allAccounts",
					defaultLevel: "readWrite"
				},
				newTools: "level",
				known: [],
				entries: [{
					kind: "account",
					account: "alex-morgan-consulting",
					integration: "linkedin",
					level: "read",
					exceptions: ["send_message"]
				}]
			},
			revision: "r1",
			desktop: null,
			accounts: [{
				selector: "alex-morgan",
				label: "alex-morgan",
				integration: "linkedin",
				state: "active"
			}, {
				selector: "alex-morgan-consulting",
				label: "alex-morgan-consulting",
				integration: "linkedin",
				state: "active"
			}],
			integrations: { linkedin: {
				label: "LinkedIn",
				logo: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"black\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z\"/><rect width=\"4\" height=\"12\" x=\"2\" y=\"9\"/><circle cx=\"4\" cy=\"4\" r=\"2\"/></svg>",
				actions: [{
					name: "read_inbox",
					effect: "read",
					origins: ["https://www.linkedin.com"],
					group: "Messages",
					entities: [{
						id: "conversation",
						label: "Conversations"
					}]
				}, {
					name: "send_message",
					effect: "write",
					origins: ["https://www.linkedin.com"],
					group: "Messages",
					entities: [{
						id: "message",
						label: "Messages"
					}]
				}]
			} }
		},
		tools: [{
			name: "search_people",
			integration: "linkedin",
			description: "Finds people by name, company or title.",
			effect: "read",
			input: {
				type: "object",
				properties: {
					keywords: { type: "string" },
					location: { type: "string" },
					limit: {
						type: "integer",
						minimum: 1,
						maximum: 50
					}
				},
				additionalProperties: false
			}
		}, {
			name: "send_message",
			integration: "linkedin",
			description: "Sends a message to a conversation.",
			effect: "write",
			input: {
				type: "object",
				properties: {
					conversation: { type: "string" },
					text: {
						type: "string",
						minLength: 1
					}
				},
				required: ["conversation", "text"],
				additionalProperties: false
			}
		}],
		results: {
			search_people: { people: [{
				name: "Dana Whitfield",
				headline: "Product Designer at Northwind Labs, Berlin"
			}, {
				name: "Priya Raman",
				headline: "Senior Product Designer at Fabrikam Mobility, Berlin"
			}] },
			send_message: { id: "c-1-m2" }
		},
		profiles: [{
			id: "claude-desktop",
			label: "Claude Desktop",
			desktopControl: false
		}],
		grants: {},
		unreadableGrants: [],
		storage: {
			shown: null,
			unread: null,
			keeps: {},
			refusals: {}
		},
		failing: null,
		settling: null,
		accountsFailing: null,
		unreadableSites: [],
		resume: { state: "active" },
		pause: { state: "paused" },
		disconnect: { state: "disconnected" },
		limits: {
			rows: [
				{
					key: "class",
					name: "message",
					label: "Messages",
					window: "utcDay",
					configured: {
						limit: 20,
						revision: "message.1"
					},
					maximum: 50
				},
				{
					key: "class",
					name: "invite",
					label: "Connection requests",
					window: "utcWeek",
					configured: {
						limit: 100,
						revision: "invite.1"
					},
					maximum: 200
				},
				{
					key: "route",
					name: "send",
					label: "Sending",
					window: "minute",
					configured: {
						limit: 6,
						revision: "send.1"
					},
					maximum: 6
				},
				{
					key: "day",
					name: null,
					label: null,
					window: "day",
					configured: {
						limit: 2e3,
						revision: "day.1"
					},
					maximum: 2e3
				}
			],
			unread: null,
			refused: null
		},
		schedule: {
			on: true,
			rules: [],
			closedDates: [],
			revision: "schedule.0",
			from: "2026-12-24T09:30:00.000Z",
			unread: null,
			refused: null
		},
		deletion: {
			state: "erased",
			classes: [{
				name: "browser",
				result: "erased"
			}, {
				name: "mirror",
				result: "erased"
			}]
		},
		refusing: null,
		saves: [],
		resumes: [],
		pauses: [],
		disconnects: [],
		deletions: [],
		requests: [],
		calls: [],
		writes: [],
		reclaims: [],
		limitSets: [],
		scheduleSets: [],
		phase: (state) => {
			snapshot = state;
			for (const listener of phases.values()) listener.onmessage(state);
		},
		listeners: () => phases.size,
		restarts: () => restarts.map((restart) => restart.episode),
		answer: (index, accepted) => restarts[index]?.settle(accepted),
		held: () => held.length,
		refused: () => refused,
		attempts: () => attempts,
		release: (tag) => {
			const released = (other) => tag === void 0 || other === tag;
			const ready = held.filter((reply) => released(reply.tag));
			window.ownmcpShell.holding = window.ownmcpShell.holding.filter((other) => !released(other));
			held = held.filter((reply) => !released(reply.tag));
			for (const { send } of ready) send();
		}
	};
	mockIPC((command, payload) => {
		switch (command) {
			case "links":
				listenerOf(payload)?.onmessage([1, window.ownmcpShell.links]);
				return null;
			case "phases": {
				const listener = listenerOf(payload);
				if (listener === void 0) return 0;
				listener.onmessage(snapshot);
				subscribed += 1;
				phases.set(subscribed, listener);
				return subscribed;
			}
			case "restart": return new Promise((resolve, reject) => {
				restarts.push({
					episode: episodeOf(payload),
					settle: (accepted) => accepted ? resolve(null) : reject({ refused: "not_stopped" })
				});
			});
			case "phases_close":
				phases.delete(Number(channelOf(payload, "id")));
				return null;
			case "device_name": return "MacBook Pro";
			case "shown":
			case "links_applied":
			case "engine_front": return null;
			case "rpc_close":
				connections.delete(Number(channelOf(payload, "id")));
				return null;
			case "rpc_open": {
				const incoming = window.ownmcpShell.answering ? listenerOf(payload, "incoming") : void 0;
				if (incoming === void 0) {
					refused += 1;
					return Promise.reject("The engine is not ready.");
				}
				opened += 1;
				connections.set(opened, incoming);
				const id = opened;
				if (!window.ownmcpShell.holding.includes(command)) return id;
				return new Promise((resolve) => {
					held = [...held, {
						tag: command,
						send: () => resolve(id)
					}];
				});
			}
			default: return Promise.reject(`The shell has no command ${command}.`);
		}
	});
	var internals = window.__TAURI_INTERNALS__;
	var mocked = internals.invoke;
	internals.invoke = (command, payload, options) => {
		if (command !== "rpc_send") return mocked(command, payload, options);
		reply(payload, Number(options?.headers?.["ownmcp-connection"]));
		return Promise.resolve(null);
	};
})();
