import type { ContentSnippet } from '@/api';
import { contentSnippetApiClient } from '@/api';
import SearchInput from '@/components/SearchInput';
import { getSnippetTextPreview, insertContentSnippet } from '@/utils/snippet';
import { refreshSnippetCommandSnippets, setSnippetCommandSnippets } from '@/utils/snippetCommand';
import { createSnippetSearchEntries, findSnippetSearchEntries } from '@/utils/snippetSearch';
import {
  Dialog,
  IconAddCircle,
  IconArrowRight,
  Toast,
  VButton,
  VEmpty,
  VLoading,
  VModal,
} from '@halo-dev/components';
import type { Editor, Range } from '@halo-dev/richtext-editor';
import {
  computed,
  defineComponent,
  nextTick,
  onMounted,
  ref,
  shallowRef,
  type PropType,
} from 'vue';
import MingcuteCopy2Line from '~icons/mingcute/copy-2-line';
import MingcuteDelete2Line from '~icons/mingcute/delete-2-line';
import MingcuteEdit2Line from '~icons/mingcute/edit-2-line';
import SnippetEditorModal from './SnippetEditorModal';
import styles from './SnippetPickerModal.module.css';

export default defineComponent({
  name: 'SnippetPickerModal',
  props: {
    editor: {
      type: Object as PropType<Editor>,
      required: true,
    },
    range: {
      type: Object as PropType<Range>,
      required: false,
      default: undefined,
    },
    initialKeyword: {
      type: String,
      required: false,
      default: '',
    },
  },
  emits: {
    close: () => true,
  },
  setup(props, { emit }) {
    const visible = ref(false);
    const loading = ref(true);
    const snippets = ref<ContentSnippet[]>([]);
    const snippetsLoaded = ref(false);
    const keyword = ref(props.initialKeyword);
    const snippetEditorVisible = shallowRef(false);
    const activeSnippet = shallowRef<ContentSnippet>();
    const searchEntries = computed(() => createSnippetSearchEntries(snippets.value));

    let dataRevision = 0;
    let fetchGeneration = 0;

    const filteredSnippets = computed(() => {
      const value = keyword.value.trim();

      if (!value) {
        return snippets.value;
      }

      const nameMatches = new Set(
        findSnippetSearchEntries(searchEntries.value, value).map(
          (entry) => entry.snippet.metadata.name
        )
      );
      const descriptionQuery = value.toLocaleLowerCase();

      return snippets.value.filter((snippet) => {
        return (
          nameMatches.has(snippet.metadata.name) ||
          snippet.spec.description?.toLocaleLowerCase().includes(descriptionQuery)
        );
      });
    });

    async function fetchSnippets() {
      const requestRevision = dataRevision;
      const requestGeneration = ++fetchGeneration;
      loading.value = true;

      try {
        const { data } = await contentSnippetApiClient.contentSnippet.listContentSnippet({
          sort: ['metadata.creationTimestamp,desc'],
        });

        if (requestGeneration !== fetchGeneration) {
          return;
        }

        if (requestRevision !== dataRevision) {
          void fetchSnippets();
          return;
        }

        snippets.value = data.items;
        snippetsLoaded.value = true;
        setSnippetCommandSnippets(data.items);
      } catch (error) {
        console.error('Failed to fetch content snippets', error);
        Toast.error('加载内容片段失败');
      } finally {
        if (requestGeneration === fetchGeneration) {
          loading.value = false;
        }
      }
    }

    function handleCreate() {
      activeSnippet.value = undefined;
      snippetEditorVisible.value = true;
    }

    function handleEdit(snippet: ContentSnippet) {
      activeSnippet.value = snippet;
      snippetEditorVisible.value = true;
    }

    function closeSnippetEditor() {
      snippetEditorVisible.value = false;
      activeSnippet.value = undefined;
      nextTick(() => document.getElementById('content-snippet-picker-search')?.focus());
    }

    function handleSaved(saved: ContentSnippet) {
      dataRevision += 1;

      const isNew = !activeSnippet.value;
      const exists = snippets.value.some((item) => item.metadata.name === saved.metadata.name);

      if (exists) {
        snippets.value = snippets.value.map((item) =>
          item.metadata.name === saved.metadata.name ? saved : item
        );
      } else {
        snippets.value = [saved, ...snippets.value];
      }

      if (snippetsLoaded.value) {
        setSnippetCommandSnippets(snippets.value);
      } else if (!loading.value) {
        void refreshSnippetCommandSnippets().catch((error) => {
          console.error('Failed to refresh content snippet commands', error);
        });
      }

      if (isNew) {
        keyword.value = '';
      }

      closeSnippetEditor();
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
            dataRevision += 1;
            snippets.value = snippets.value.filter(
              (item) => item.metadata.name !== snippet.metadata.name
            );
            if (snippetsLoaded.value) {
              setSnippetCommandSnippets(snippets.value);
            } else if (!loading.value) {
              void refreshSnippetCommandSnippets().catch((error) => {
                console.error('Failed to refresh content snippet commands', error);
              });
            }
          } catch (error) {
            console.error('Failed to delete content snippet', error);
            Toast.error('删除内容片段失败');
          }
        },
      });
    }

    function handleSelect(snippet: ContentSnippet) {
      const inserted = insertContentSnippet(props.editor, snippet, props.range);

      if (!inserted) {
        Toast.error('插入内容片段失败');
        return;
      }

      emit('close');
    }

    onMounted(() => {
      visible.value = true;
      fetchSnippets();
      nextTick(() => document.getElementById('content-snippet-picker-search')?.focus());
    });

    return () => {
      const editorVisible = snippetEditorVisible.value;

      return (
        <>
          <VModal
            visible={visible.value}
            onUpdate:visible={(value: boolean) => {
              visible.value = value;
            }}
            title="插入内容片段"
            ariaLabel="插入内容片段"
            width={640}
            mountToBody
            centered={false}
            onClose={() => emit('close')}
            v-slots={{
              footer: () => (
                <div class={styles.modalFooter}>
                  {!loading.value && snippets.value.length ? (
                    <span>
                      {keyword.value
                        ? `${filteredSnippets.value.length} 个匹配结果`
                        : `共 ${snippets.value.length} 个片段`}
                    </span>
                  ) : (
                    <span />
                  )}
                  <span class={styles.shortcut}>
                    <kbd class={styles.kbd}>Esc</kbd>
                    关闭
                  </span>
                </div>
              ),
            }}
          >
            <div class={styles.content}>
              <div class={styles.searchRow}>
                <SearchInput
                  id="content-snippet-picker-search"
                  placeholder="搜索名称或描述"
                  outerClass={styles.searchOuter}
                  class={styles.searchInput}
                  modelValue={keyword.value}
                  onUpdate:modelValue={(value: string) => {
                    keyword.value = value;
                  }}
                />
                <VButton
                  color="primary"
                  class={styles.createButton}
                  onClick={handleCreate}
                  v-slots={{ icon: () => <IconAddCircle /> }}
                >
                  新建片段
                </VButton>
              </div>

              {loading.value ? (
                <div class={styles.loading}>
                  <VLoading />
                </div>
              ) : !filteredSnippets.value.length ? (
                <VEmpty
                  title={keyword.value ? '没有匹配的内容片段' : '暂无内容片段'}
                  message={
                    keyword.value ? '试试其他关键词，或清除当前搜索' : '新建后即可插入到当前文章'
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
                <div class={styles.list}>
                  {filteredSnippets.value.map((snippet) => (
                    <div key={snippet.metadata.name} class={styles.item}>
                      <button
                        type="button"
                        class={styles.itemButton}
                        onClick={() => handleSelect(snippet)}
                      >
                        <span class={styles.itemIconBox}>
                          <MingcuteCopy2Line class={styles.icon} />
                        </span>
                        <span class={styles.itemBody}>
                          <span class={styles.itemTitle}>{snippet.spec.displayName}</span>
                          {snippet.spec.description && (
                            <span class={styles.itemDescription} title={snippet.spec.description}>
                              {snippet.spec.description}
                            </span>
                          )}
                          <span class={styles.itemPreview}>
                            <span class={styles.previewLabel}>摘要：</span>
                            {getSnippetTextPreview(snippet.spec.content, 100) || '暂无内容摘要'}
                          </span>
                        </span>
                        <IconArrowRight class={styles.itemArrow} />
                      </button>
                      <div class={styles.itemActions}>
                        <VButton
                          variant="ghost"
                          shape="circle"
                          size="sm"
                          label={`编辑「${snippet.spec.displayName}」`}
                          onClick={() => handleEdit(snippet)}
                          v-slots={{
                            icon: () => <MingcuteEdit2Line class={styles.icon} />,
                          }}
                        />
                        <VButton
                          color="danger"
                          variant="ghost"
                          shape="circle"
                          size="sm"
                          label={`删除「${snippet.spec.displayName}」`}
                          onClick={() => handleDelete(snippet)}
                          v-slots={{
                            icon: () => <MingcuteDelete2Line class={styles.icon} />,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </VModal>
          {editorVisible && (
            <SnippetEditorModal
              snippet={activeSnippet.value}
              onClose={closeSnippetEditor}
              onSaved={handleSaved}
            />
          )}
        </>
      );
    };
  },
});
