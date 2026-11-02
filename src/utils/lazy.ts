import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/** `React.lazy` for a named export: the component's code downloads the first time it renders. */
export function lazyNamed<M extends Record<K, ComponentType<any>>, K extends keyof M>(load: () => Promise<M>, name: K): LazyExoticComponent<M[K]> {
  return lazy(() => load().then((m) => ({ default: m[name] })));
}
