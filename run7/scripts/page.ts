import { allowEngineFront, engine } from "$lib/shell.ts";
import { Effect } from "effect";

const plans = [
  { action: "start", right: true, delay: 0 },
  { action: "start", right: false, delay: 0 },
  { action: "present", right: true, delay: 2_000 },
  { action: "present", right: true, delay: 10_000 },
  { action: "present", right: true, delay: 60_000 },
  { action: "present", right: false, delay: 2_000 },
  { action: "present", right: false, delay: 10_000 },
  { action: "present", right: false, delay: 60_000 },
  { action: "present", right: "before the pipe", delay: 2_000 },
] as const;

const integration = "__INTEGRATION__";
const log: Array<Record<string, unknown>> = [];
let attempt: string | undefined;

const send = (request: Record<string, unknown>, before: () => Promise<unknown> = () => Promise.resolve()) =>
  Effect.runPromise(
    Effect.scoped(Effect.flatMap(engine, (client) => Effect.andThen(Effect.promise(before), client["account connect"](request as never)))).pipe(
      Effect.match({ onFailure: (error) => ({ error }), onSuccess: (state) => state }),
    ),
  ).then((answer) => {
    if ("attempt" in answer) attempt = answer.attempt;
    return answer;
  });

const act = async (index: number, event: MouseEvent) => {
  const plan = plans[index];
  if (plan === undefined) return;
  const pressed = performance.now();
  const passed = () => Math.round(performance.now() - pressed);
  const entry: Record<string, unknown> = { index, ...plan, pointer: event instanceof PointerEvent ? event.pointerType : "none", trusted: event.isTrusted, detail: event.detail };
  log.push(entry);
  if (plan.right === "before the pipe") await allowEngineFront();
  entry.answer = await send(plan.action === "start" ? { integration } : { form: "present", attempt }, async () => {
    if (plan.right === true) await allowEngineFront();
    entry.allowed = passed();
    await new Promise((resolve) => setTimeout(resolve, plan.delay - passed()));
    entry.sent = passed();
  });
  entry.answered = passed();
};

Object.assign(window, {
  front: {
    log,
    focus: (index: number) => {
      document.querySelector<HTMLElement>(`[data-front="${index}"]`)?.focus();
      return document.hasFocus() && document.activeElement instanceof HTMLElement && document.activeElement.dataset.front === String(index);
    },
    follow: () => send({ form: "follow", attempt }),
    cancel: () => send({ form: "cancel", attempt }),
    join: () => send({ integration }),
    places: () => ({ ratio: devicePixelRatio, buttons: [...document.querySelectorAll("[data-front]")].map((button) => (({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(button.getBoundingClientRect())) }),
  },
});

const panel = document.createElement("div");
panel.style.cssText = "position:fixed;right:12px;top:60px;z-index:2147483647;display:grid;gap:6px;background:white;color:black";
plans.forEach((plan, index) => {
  const button = document.createElement("button");
  button.dataset.front = String(index);
  button.textContent = `${plan.action} ${plan.right} ${plan.delay}`;
  button.style.cssText = "width:150px;height:36px;border:1px solid black";
  button.addEventListener("click", (event) => void act(index, event));
  panel.append(button);
});
document.documentElement.append(panel);
