<script lang="ts" setup>
import { VCard, VLoading, VPageHeader, VPageShell, VTabbar } from '@halo-dev/components';
import { useLocalStorage } from '@vueuse/core';
import { defineAsyncComponent } from 'vue';
import MingcuteFileImportLine from '~icons/mingcute/file-import-line';

const tabs = [
  {
    id: 'markdown',
    label: 'Markdown 导入',
    component: defineAsyncComponent({
      loader: () => import('./tabs/MarkdownImport.vue'),
      loadingComponent: VLoading,
    }),
  },
  {
    id: 'word',
    label: 'Word（.docx） 导入',
    component: defineAsyncComponent({
      loader: () => import('./tabs/WordImport.vue'),
      loadingComponent: VLoading,
    }),
  },
  {
    id: 'json',
    label: 'JSON 导入',
    component: defineAsyncComponent({
      loader: () => import('./tabs/JsonImport.vue'),
      loadingComponent: VLoading,
    }),
  },
];

const activeTab = useLocalStorage('plugin:content-tools:import-active-tab', 'markdown');
</script>
<template>
  <VPageShell>
    <template #header>
      <VPageHeader title="文章导入">
        <template #icon>
          <MingcuteFileImportLine />
        </template>
      </VPageHeader>
    </template>

    <VCard flush class=":uno: max-w-5xl">
      <template #header>
        <VTabbar
          v-model:active-id="activeTab"
          :items="tabs.map((item) => ({ id: item.id, label: item.label }))"
          class=":uno: w-full"
          variant="outline"
          flush
        ></VTabbar>
      </template>
      <div class=":uno: bg-surface">
        <template v-for="tab in tabs" :key="tab.id">
          <component :is="tab.component" v-if="activeTab === tab.id" />
        </template>
      </div>
    </VCard>
  </VPageShell>
</template>
