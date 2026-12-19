<script setup lang="ts">
import { IconCloseCircle } from '@halo-dev/components';
import { utils } from '@halo-dev/ui-shared';
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    id?: string;
    modelValue: string;
    placeholder?: string;
    outerClass?: string;
  }>(),
  {
    id: () => `search-input-${utils.id.uuid()}`,
    placeholder: '搜索',
    outerClass: 'w-full sm:w-auto!',
  }
);

const emit = defineEmits<{
  (event: 'update:modelValue', value: string): void;
}>();

const value = computed({
  get: () => props.modelValue,
  set: (nextValue: string) => emit('update:modelValue', nextValue),
});
</script>

<template>
  <FormKit
    :id="id"
    v-model="value"
    type="text"
    name="keyword"
    :outer-class="outerClass"
    :placeholder="placeholder"
    ignore
  >
    <template v-if="modelValue" #suffix>
      <button
        type="button"
        aria-label="清除搜索"
        class=":uno: flex h-full cursor-pointer items-center bg-surface px-2 transition-all hover:bg-surface-subtle"
        @click="value = ''"
      >
        <IconCloseCircle
          aria-hidden="true"
          class=":uno: size-4 text-foreground-muted transition-colors hover:text-foreground-secondary"
        />
      </button>
    </template>
  </FormKit>
</template>
