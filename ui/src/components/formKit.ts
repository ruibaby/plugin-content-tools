import { resolveComponent, type FunctionalComponent } from 'vue';

export function resolveFormKit(): FunctionalComponent<Record<string, unknown>> {
  return resolveComponent('FormKit') as FunctionalComponent<Record<string, unknown>>;
}
