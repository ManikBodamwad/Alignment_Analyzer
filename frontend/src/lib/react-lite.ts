/**
 * Lightweight Reactive JSX & Hooks Runtime for Enterprise SPA (.tsx)
 * Provides h(), Fragment, useState(), useEffect(), and mountApp() with zero external runtime dependencies.
 */

export type VNodeChild = VNode | string | number | boolean | null | undefined;

export interface VNode {
  tag: any;
  props: Record<string, any>;
  children: VNodeChild[];
}

export function Fragment(props: { children?: VNodeChild[] }): any {
  return props.children || [];
}
if (typeof window !== "undefined") {
  (window as any).Fragment = Fragment;
  (window as any).h = h;
}

export function h(
  tag: any,
  props: Record<string, any> | null,
  ...children: any[]
): VNode {
  const flatChildren: VNodeChild[] = [];
  const flatten = (arr: any[]) => {
    for (const item of arr) {
      if (Array.isArray(item)) {
        flatten(item);
      } else {
        flatChildren.push(item);
      }
    }
  };
  flatten(children);
  return {
    tag,
    props: props || {},
    children: flatChildren,
  };
}

let stateStore: any[] = [];
let stateCursor = 0;
let effectStore: { deps?: any[]; cleanup?: () => void }[] = [];
let effectCursor = 0;
let pendingEffects: (() => void)[] = [];
let rootComponent: (() => VNode) | null = null;
let rootContainer: HTMLElement | null = null;
let renderScheduled = false;

export function useState<T>(
  initialValue: T
): [T, (next: T | ((prev: T) => T)) => void] {
  const idx = stateCursor++;
  if (stateStore.length <= idx) {
    stateStore[idx] = initialValue;
  }
  const setState = (next: T | ((prev: T) => T)) => {
    const prev = stateStore[idx];
    const resolved = typeof next === "function" ? (next as any)(prev) : next;
    if (resolved !== prev) {
      stateStore[idx] = resolved;
      scheduleRender();
    }
  };
  return [stateStore[idx], setState];
}

export function useEffect(
  callback: () => void | (() => void),
  deps?: any[]
): void {
  const idx = effectCursor++;
  const prev = effectStore[idx];
  let changed = true;
  if (prev && deps && prev.deps) {
    changed =
      deps.length !== prev.deps.length ||
      deps.some((d, i) => d !== prev.deps![i]);
  }
  if (changed) {
    pendingEffects.push(() => {
      if (prev && typeof prev.cleanup === "function") {
        prev.cleanup();
      }
      const cleanup = callback();
      effectStore[idx] = {
        deps,
        cleanup: typeof cleanup === "function" ? cleanup : undefined,
      };
    });
  }
}

const SVG_NS = "http://www.w3.org/2000/svg";

const SVG_TAGS = new Set([
  "svg",
  "path",
  "circle",
  "rect",
  "line",
  "polyline",
  "polygon",
  "g",
  "text",
  "defs",
  "marker",
  "linearGradient",
  "stop",
]);

type ResolvedNode =
  | { kind: "text"; text: string }
  | {
      kind: "el";
      tag: string;
      props: Record<string, any>;
      children: ResolvedNode[];
      isSvg: boolean;
    };

function resolveVNodeChildren(items: any[], out: ResolvedNode[], isSvg: boolean): void {
  for (const item of items) {
    if (Array.isArray(item)) {
      resolveVNodeChildren(item, out, isSvg);
      continue;
    }
    if (item === null || item === undefined || typeof item === "boolean") {
      out.push({ kind: "text", text: "" });
      continue;
    }
    if (typeof item === "string" || typeof item === "number") {
      out.push({ kind: "text", text: String(item) });
      continue;
    }
    if (typeof item.tag === "function") {
      const rendered = item.tag({ ...item.props, children: item.children });
      resolveVNodeChildren(
        Array.isArray(rendered) ? rendered : [rendered],
        out,
        isSvg
      );
      continue;
    }
    const nextIsSvg = isSvg || SVG_TAGS.has(item.tag);
    const resolvedChildren: ResolvedNode[] = [];
    resolveVNodeChildren(item.children || [], resolvedChildren, nextIsSvg);
    out.push({
      kind: "el",
      tag: item.tag,
      props: item.props || {},
      children: resolvedChildren,
      isSvg: nextIsSvg,
    });
  }
}

function mapAttrName(k: string): string {
  if (k === "className") return "class";
  if (k === "colSpan") return "colspan";
  if (k === "rowSpan") return "rowspan";
  if (k === "htmlFor") return "for";
  return k;
}

function applyProps(
  el: Element,
  prevProps: Record<string, any>,
  nextProps: Record<string, any>,
  isSvg: boolean
): void {
  const anyEl = el as any;
  const listeners: Record<string, EventListener> =
    anyEl.__rl_listeners || (anyEl.__rl_listeners = {});

  // Remove stale props from prevProps that are absent or falsy in nextProps
  for (const [k, oldV] of Object.entries(prevProps)) {
    if (k === "children" || k === "key") continue;
    const newV = nextProps[k];
    const isGone = newV === undefined || newV === null || newV === false;
    if (!isGone) continue;

    if (k.startsWith("on")) {
      const eventName = k.slice(2).toLowerCase();
      if (listeners[eventName]) {
        el.removeEventListener(eventName, listeners[eventName]);
        delete listeners[eventName];
      }
    } else if (k === "style") {
      if (!isSvg) (el as HTMLElement).style.cssText = "";
    } else if (k === "checked" || k === "disabled" || k === "selected") {
      anyEl[k] = false;
      el.removeAttribute(k);
    } else if (k === "value") {
      anyEl.value = "";
    } else if (oldV !== undefined && oldV !== null && oldV !== false) {
      el.removeAttribute(mapAttrName(k));
    }
  }

  // Apply active props in nextProps
  for (const [k, v] of Object.entries(nextProps)) {
    if (
      k === "children" ||
      k === "key" ||
      v === undefined ||
      v === null ||
      v === false
    ) {
      continue;
    }
    const prevV = prevProps[k];

    if (k === "className") {
      const s = String(v);
      if (prevV !== s) {
        if (isSvg) {
          el.setAttribute("class", s);
        } else {
          (el as HTMLElement).className = s;
        }
      }
    } else if (k === "style" && typeof v === "object") {
      if (!isSvg && prevV !== v) {
        const htmlStyle = (el as HTMLElement).style as any;
        if (prevV && typeof prevV === "object") {
          for (const oldStyleKey of Object.keys(prevV)) {
            if (!(oldStyleKey in v)) {
              htmlStyle[oldStyleKey] = "";
            }
          }
        }
        Object.assign(htmlStyle, v);
      }
    } else if (k.startsWith("on") && typeof v === "function") {
      const eventName = k.slice(2).toLowerCase();
      const existing = listeners[eventName];
      if (existing !== v) {
        if (existing) {
          el.removeEventListener(eventName, existing);
        }
        el.addEventListener(eventName, v);
        listeners[eventName] = v;
      }
    } else if (k === "checked" || k === "disabled" || k === "selected") {
      const boolVal = Boolean(v);
      if (anyEl[k] !== boolVal) {
        anyEl[k] = boolVal;
      }
      if (boolVal && prevV !== true) {
        el.setAttribute(k, "");
      }
    } else if (k === "value") {
      const strVal = String(v);
      if (anyEl.value !== strVal) {
        anyEl.value = strVal;
      }
    } else {
      const attr = mapAttrName(k);
      const strVal = v === true ? "" : String(v);
      if (prevV !== v) {
        el.setAttribute(attr, strVal);
      }
    }
  }

  anyEl.__rl_props = nextProps;
}

function createDomFromResolved(node: ResolvedNode): Node {
  if (node.kind === "text") {
    return document.createTextNode(node.text);
  }
  const el = node.isSvg
    ? document.createElementNS(SVG_NS, node.tag)
    : document.createElement(node.tag);

  for (const child of node.children) {
    el.appendChild(createDomFromResolved(child));
  }
  applyProps(el, {}, node.props, node.isSvg);
  return el;
}

function reconcileChildren(
  parent: Node,
  nextChildren: ResolvedNode[]
): void {
  const existing = parent.childNodes;
  const maxLen = Math.max(existing.length, nextChildren.length);
  for (let i = 0; i < nextChildren.length; i++) {
    const nextChild = nextChildren[i];
    const domChild = i < existing.length ? existing[i] : null;
    if (!domChild) {
      parent.appendChild(createDomFromResolved(nextChild));
      continue;
    }
    if (nextChild.kind === "text") {
      if (domChild.nodeType === Node.TEXT_NODE) {
        if (domChild.nodeValue !== nextChild.text) {
          domChild.nodeValue = nextChild.text;
        }
      } else {
        parent.replaceChild(createDomFromResolved(nextChild), domChild);
      }
      continue;
    }
    // Element match check (same tag + same namespace)
    if (domChild.nodeType === Node.ELEMENT_NODE) {
      const el = domChild as Element;
      const sameNs =
        (el.namespaceURI === SVG_NS) === nextChild.isSvg;
      if (sameNs && el.tagName.toLowerCase() === nextChild.tag.toLowerCase()) {
        // Reconcile children first so <select> keeps options up-to-date before .value check
        reconcileChildren(el, nextChild.children);
        const prevProps = ((el as any).__rl_props as Record<string, any>) || {};
        applyProps(el, prevProps, nextChild.props, nextChild.isSvg);
        continue;
      }
    }
    parent.replaceChild(createDomFromResolved(nextChild), domChild);
  }
  // Remove trailing extra old DOM nodes
  while (parent.childNodes.length > nextChildren.length && maxLen > nextChildren.length) {
    const last = parent.lastChild;
    if (!last) break;
    parent.removeChild(last);
  }
}

export function scheduleRender(): void {
  if (renderScheduled) return;
  renderScheduled = true;
  Promise.resolve().then(() => {
    renderScheduled = false;
    performRender();
  });
}

function performRender(): void {
  if (!rootComponent || !rootContainer) return;

  const prevActiveEl = document.activeElement as HTMLInputElement | null;
  let focusInfo: {
    tag: string;
    placeholder: string;
    type: string;
    selStart: number | null;
    selEnd: number | null;
  } | null = null;

  if (
    prevActiveEl &&
    rootContainer.contains(prevActiveEl) &&
    (prevActiveEl.tagName === "INPUT" || prevActiveEl.tagName === "TEXTAREA")
  ) {
    focusInfo = {
      tag: prevActiveEl.tagName,
      placeholder: prevActiveEl.getAttribute("placeholder") || "",
      type: prevActiveEl.getAttribute("type") || "",
      selStart: prevActiveEl.selectionStart,
      selEnd: prevActiveEl.selectionEnd,
    };
  }

  stateCursor = 0;
  effectCursor = 0;
  pendingEffects = [];

  try {
    const vnode = rootComponent();
    const nextNodes: ResolvedNode[] = [];
    resolveVNodeChildren([vnode], nextNodes, false);
    reconcileChildren(rootContainer, nextNodes);
  } catch (renderErr: any) {
    console.error("UI Render Error:", renderErr);
    rootContainer.innerHTML = `
      <div style="min-h-screen; display:flex; align-items:center; justify-content:center; padding:40px; background:#0a0e1a; color:#f8fafc; font-family:sans-serif; text-align:center;">
        <div style="background:#111827; border:1px solid #374151; border-radius:16px; padding:32px; max-width:540px; box-shadow:0 20px 25px -5px rgba(0,0,0,0.5);">
          <div style="width:40px; height:40px; margin:0 auto 12px; border-radius:50%; background:#eaf2fe; display:flex; align-items:center; justify-content:center; color:#0071e3;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          </div>
          <h2 style="font-size:18px; font-weight:800; margin-bottom:8px; color:#ffffff;">Diagnostic Workspace Recovered</h2>
          <p style="font-size:13px; color:#94a3b8; margin-bottom:20px;">${renderErr && renderErr.message ? renderErr.message : "An unexpected rendering event occurred."}</p>
          <button onclick="window.location.reload()" style="padding:10px 20px; background:#4f46e5; color:#ffffff; font-weight:700; border-radius:8px; cursor:pointer; border:none; font-size:13px;">
            Reload Workspace
          </button>
        </div>
      </div>
    `;
    return;
  }

  // Only restore focus if the DOM element had to be replaced (normal typing preserves focus in place)
  if (
    focusInfo &&
    (!document.activeElement || !rootContainer.contains(document.activeElement) || document.activeElement !== prevActiveEl)
  ) {
    const candidates = rootContainer.querySelectorAll(focusInfo.tag);
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i] as HTMLInputElement;
      if (
        (c.getAttribute("placeholder") || "") === focusInfo.placeholder &&
        (c.getAttribute("type") || "") === focusInfo.type
      ) {
        c.focus();
        try {
          if (focusInfo.selStart !== null && focusInfo.selEnd !== null) {
            c.setSelectionRange(focusInfo.selStart, focusInfo.selEnd);
          }
        } catch {
          // ignore for input types that do not support selectionRange
        }
        break;
      }
    }
  }

  const effectsToRun = [...pendingEffects];
  pendingEffects = [];
  for (const eff of effectsToRun) {
    eff();
  }
}

export function mountApp(
  component: () => VNode,
  container: HTMLElement
): void {
  rootComponent = component;
  rootContainer = container;
  performRender();
}

declare global {
  namespace JSX {
    interface IntrinsicElements {
      [elemName: string]: any;
    }
  }
}
