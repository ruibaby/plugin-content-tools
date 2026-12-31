import { VCard, VLoading, VPageHeader, VPageShell, VTabbar } from '@halo-dev/components';
import { useLocalStorage } from '@vueuse/core';
import { defineAsyncComponent, defineComponent } from 'vue';
import MingcuteFileImportLine from '~icons/mingcute/file-import-line';
import styles from './PostImport.module.css';

const tabs = [
  {
    id: 'markdown',
    label: 'Markdown 导入',
    component: defineAsyncComponent({
      loader: () => import('./tabs/MarkdownImport'),
      loadingComponent: VLoading,
    }),
  },
  {
    id: 'word',
    label: 'Word（.docx） 导入',
    component: defineAsyncComponent({
      loader: () => import('./tabs/WordImport'),
      loadingComponent: VLoading,
    }),
  },
  {
    id: 'json',
    label: 'JSON 导入',
    component: defineAsyncComponent({
      loader: () => import('./tabs/JsonImport'),
      loadingComponent: VLoading,
    }),
  },
];

export default defineComponent({
  name: 'PostImport',
  setup() {
    const activeTab = useLocalStorage<string>('plugin:content-tools:import-active-tab', 'markdown');

    return () => (
      <VPageShell
        v-slots={{
          header: () => (
            <VPageHeader
              title="文章导入"
              v-slots={{
                icon: () => <MingcuteFileImportLine />,
              }}
            />
          ),
        }}
      >
        <VCard
          flush
          class={styles.card}
          v-slots={{
            header: () => (
              <VTabbar
                activeId={activeTab.value}
                onUpdate:activeId={(value: string | number) => {
                  activeTab.value = String(value);
                }}
                items={tabs.map((item) => ({ id: item.id, label: item.label }))}
                class={styles.tabs}
                variant="outline"
                flush
              />
            ),
          }}
        >
          <div class={styles.content}>
            {tabs.map((tab) => {
              if (activeTab.value !== tab.id) {
                return null;
              }

              const TabComponent = tab.component;
              return <TabComponent key={tab.id} />;
            })}
          </div>
        </VCard>
      </VPageShell>
    );
  },
});
