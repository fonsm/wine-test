// The graphics gallery, loaded as its own file when the editor shows it: the first load of the
// editor stays small (see BUNDLE_BUDGETS in scripts/policy.mjs).
import { lazy, Suspense, type ComponentProps } from 'react';

const GraphicsPanel = lazy(() => import('./GraphicsPanel'));

export function LazyGraphicsPanel(props: ComponentProps<typeof GraphicsPanel>) {
  return (
    <Suspense fallback={null}>
      <GraphicsPanel {...props} />
    </Suspense>
  );
}
