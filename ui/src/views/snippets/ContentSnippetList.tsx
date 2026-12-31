import type { ContentSnippet } from '@/api';
import { contentSnippetApiClient } from '@/api';
import SearchInput from '@/components/SearchInput';
import { getSnippetTextPreview } from '@/utils/snippet';
import {
  Dialog,
  IconAddCircle,
  Toast,
  VButton,
  VCard,
  VDropdownItem,
  VEmpty,
  VEntity,
  VEntityContainer,
  VEntityField,
  VListToolbar,
  VLoading,
  VPageHeader,
  VPageShell,
} from '@halo-dev/components';
import { utils } from '@halo-dev/ui-shared';
import { computed, defineComponent, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import MingcuteCopy2Line from '~icons/mingcute/copy-2-line';
import styles from './ContentSnippetList.module.css';

export default defineComponent({
  name: 'ContentSnippetList',
  setup() {
    const router = useRouter();

    const loading = ref(true);
    const snippets = ref<ContentSnippet[]>([]);
    const keyword = ref('');

    const filteredSnippets = computed(() => {
      const value = keyword.value.trim().toLowerCase();

      if (!value) {
        return snippets.value;
      }

      return snippets.value.filter((snippet) => {
        return [snippet.spec.displayName, snippet.spec.description]
          .filter((item): item is string => !!item)
          .some((item) => item.toLowerCase().includes(value));
      });
    });

    async function fetchSnippets() {
      loading.value = true;

      try {
        const { data } = await contentSnippetApiClient.contentSnippet.listContentSnippet({
          sort: ['metadata.creationTimestamp,desc'],
        });
        snippets.value = data.items;
      } catch (error) {
        console.error('Failed to fetch content snippets', error);
        Toast.error('加载内容片段失败');
      } finally {
        loading.value = false;
      }
    }

    function handleCreate() {
      router.push({ name: 'ContentSnippetCreate' });
    }

    function handleEdit(snippet: ContentSnippet) {
      router.push({
        name: 'ContentSnippetEdit',
        params: { name: snippet.metadata.name },
      });
    }

    function handleDelete(snippet: ContentSnippet) {
      Dialog.warning({
        title: '删除内容片段',
        description: `确定要删除「${snippet.spec.displayName}」吗？删除后无法恢复，已插入文章中的内容不会受到影响。`,
        confirmType: 'danger',
        confirmText: '删除',
        cancelText: '取消',
        onConfirm: async () => {
          try {
            await contentSnippetApiClient.contentSnippet.deleteContentSnippet({
              name: snippet.metadata.name,
            });
            Toast.success('删除成功');
            snippets.value = snippets.value.filter(
              (item) => item.metadata.name !== snippet.metadata.name
            );
          } catch (error) {
            console.error('Failed to delete content snippet', error);
            Toast.error('删除内容片段失败');
          }
        },
      });
    }

    onMounted(fetchSnippets);

    return () => (
      <VPageShell
        v-slots={{
          header: () => (
            <VPageHeader
              title="内容片段"
              v-slots={{
                icon: () => <MingcuteCopy2Line />,
                actions: () => (
                  <VButton
                    color="primary"
                    onClick={handleCreate}
                    v-slots={{ icon: () => <IconAddCircle /> }}
                  >
                    新建片段
                  </VButton>
                ),
              }}
            />
          ),
        }}
      >
        <VCard
          flush
          v-slots={{
            toolbar: () => (
              <VListToolbar
                refreshing={loading.value}
                onRefresh={fetchSnippets}
                v-slots={{
                  search: () => (
                    <SearchInput
                      id="content-snippet-search"
                      placeholder="搜索名称或描述"
                      modelValue={keyword.value}
                      onUpdate:modelValue={(value: string) => {
                        keyword.value = value;
                      }}
                    />
                  ),
                }}
              />
            ),
            ...(!loading.value
              ? {
                  footer: () => (
                    <div class={styles.footer}>
                      {keyword.value
                        ? `${filteredSnippets.value.length} 个匹配结果`
                        : `共 ${snippets.value.length} 个片段`}
                    </div>
                  ),
                }
              : {}),
          }}
        >
          {loading.value ? (
            <VLoading />
          ) : !filteredSnippets.value.length ? (
            <VEmpty
              title={keyword.value ? '没有匹配的内容片段' : '暂无内容片段'}
              message={
                keyword.value
                  ? '试试其他关键词，或清除当前搜索'
                  : '创建后，可在默认编辑器的工具栏或斜杠命令中快速插入'
              }
              v-slots={{
                actions: () => (
                  <>
                    {keyword.value ? (
                      <VButton
                        onClick={() => {
                          keyword.value = '';
                        }}
                      >
                        清除搜索
                      </VButton>
                    ) : (
                      <VButton color="primary" onClick={handleCreate}>
                        新建片段
                      </VButton>
                    )}
                  </>
                ),
              }}
            />
          ) : (
            <VEntityContainer>
              {filteredSnippets.value.map((snippet) => (
                <VEntity
                  key={snippet.metadata.name}
                  v-slots={{
                    start: () => (
                      <div class={styles.rowStart}>
                        <div class={styles.iconBox}>
                          <MingcuteCopy2Line class={styles.icon} />
                        </div>
                        <VEntityField
                          class={styles.field}
                          title={snippet.spec.displayName}
                          route={{
                            name: 'ContentSnippetEdit',
                            params: { name: snippet.metadata.name },
                          }}
                          v-slots={{
                            description: () => (
                              <div class={styles.descriptionWrapper}>
                                {snippet.spec.description && (
                                  <span class={styles.previewText} title={snippet.spec.description}>
                                    {snippet.spec.description}
                                  </span>
                                )}
                                <span
                                  class={styles.previewText}
                                  title={getSnippetTextPreview(snippet.spec.content)}
                                >
                                  {getSnippetTextPreview(snippet.spec.content) || '暂无内容预览'}
                                </span>
                              </div>
                            ),
                          }}
                        />
                      </div>
                    ),
                    end: () => (
                      <>
                        {snippet.metadata.creationTimestamp && (
                          <span class={styles.createdAt}>
                            {'创建于 '}
                            {utils.date.format(snippet.metadata.creationTimestamp, 'YYYY-MM-DD')}
                          </span>
                        )}
                      </>
                    ),
                    dropdownItems: () => (
                      <>
                        <VDropdownItem onClick={() => handleEdit(snippet)}>编辑</VDropdownItem>
                        <VDropdownItem type="danger" onClick={() => handleDelete(snippet)}>
                          删除
                        </VDropdownItem>
                      </>
                    ),
                  }}
                />
              ))}
            </VEntityContainer>
          )}
        </VCard>
      </VPageShell>
    );
  },
});
