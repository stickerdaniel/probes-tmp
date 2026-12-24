const off = {
  shadows: "*, *::before, *::after { box-shadow: none !important; text-shadow: none !important }",
  "rounded corners": "*, *::before, *::after { border-radius: 0 !important }",
  "logo masks": "*, *::before, *::after { mask-image: none !important; -webkit-mask-image: none !important }",
  filters: "*, *::before, *::after { filter: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important }",
  motion: "*, *::before, *::after { animation: none !important; transition: none !important }",
  sidebar: "[data-slot=sidebar], [data-slot=sidebar-gap], [data-slot=sidebar-container], [data-slot=sidebar-edge] { display: none !important }",
  "scroll area": "[data-location], [data-slot^=scroll-area] { overflow: visible !important }",
};

export type Variant = { readonly name: string; readonly css: string };

export const asItIs: Variant = { name: "as it is", css: "" };

export const everything: Variant = { name: "all of them off", css: Object.values(off).join("\n") };

export const single: ReadonlyArray<Variant> = Object.entries(off).map(([name, css]) => ({ name: `no ${name}`, css }));

const panel = "[data-slot=sidebar-inset]";

export const shadow: ReadonlyArray<Variant> = [
  { name: "no shadow on the panel", css: `${panel} { box-shadow: none !important }` },
  { name: "a shadow on the panel alone", css: `:not(${panel}), *::before, *::after { box-shadow: none !important; text-shadow: none !important }` },
  { name: "a ring in place of the shadow", css: `${panel} { box-shadow: 0 0 0 1px rgb(0 0 0 / 0.08) !important }` },
  { name: "the panel in its own layer", css: `${panel} { will-change: transform }` },
  { name: "the content in its own layer", css: "[data-slot=sidebar-panel] { will-change: transform }" },
];

export const inTheApp: ReadonlyArray<Variant> = [asItIs, everything, ...single.filter(({ name }) => name === "no shadows"), ...shadow.filter(({ name }) => !name.includes("alone"))];
