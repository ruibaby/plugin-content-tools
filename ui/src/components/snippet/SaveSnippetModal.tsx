import { contentSnippetApiClient, type ContentSnippet } from '@/api';
import { resolveFormKit } from '@/components/formKit';
import { getSnippetTextPreview } from '@/utils/snippet';
import { setSnippetCommandSnippets } from '@/utils/snippetCommand';
import {
  createSnippetSearchEntries,
  findSnippetSearchEntries,
  normalizeSnippetKeyword,
} from '@/utils/snippetSearch';
import { Dialog, Toast, VButton, VModal } from '@halo-dev/components';
import { utils } from '@halo-dev/ui-shared';
import { isAxiosError } from 'axios';
import { computed, defineComponent, onMounted, shallowRef } from 'vue';
import styles from './SaveSnippetModal.module.css';

interface SaveSnippetForm {
  displayName: string;
  description?: string;
}

export default defineComponent({
  name: 'SaveSnippetModal',
  props: {
    content: {
      type: String,
      required: true,
    },
  },
  emits: {
    close: () => true,
  },
  setup(props, { emit }) {
    const FormKit = resolveFormKit();

    const saving = shallowRef(false);
    const loadingSnippets = shallowRef(false);
    const snippetsLoaded = shallowRef(false);
    const snippets = shallowRef<ContentSnippet[]>([]);
    const displayName = shallowRef('');
    const form = shallowRef<{ submit(): void }>();
    const contentPreview = computed(() => getSnippetTextPreview(props.content, 140));
    const searchEntries = computed(() => createSnippetSearchEntries(snippets.value));
    const matchingSnippets = computed(() => {
      if (!displayName.value.trim()) {
        return [];
      }

      return findSnippetSearchEntries(searchEntries.value, displayName.value)
        .slice(0, 5)
        .map((entry) => entry.snippet);
    });

    async function fetchSnippets() {
      loadingSnippets.value = true;

      try {
        const { data } = await contentSnippetApiClient.contentSnippet.listContentSnippet({
          sort: ['metadata.creationTimestamp,desc'],
        });
        snippets.value = data.items;
        snippetsLoaded.value = true;
      } catch (error) {
        console.error('Failed to load snippets for selection save', error);
        Toast.error('加载已有片段失败，仍可保存为新片段');
      } finally {
        loadingSnippets.value = false;
      }
    }

    function syncSavedSnippet(saved: ContentSnippet) {
      if (!snippetsLoaded.value) {
        return;
      }

      const exists = snippets.value.some((item) => item.metadata.name === saved.metadata.name);
      snippets.value = exists
        ? snippets.value.map((item) => (item.metadata.name === saved.metadata.name ? saved : item))
        : [saved, ...snippets.value];
      setSnippetCommandSnippets(snippets.value);
    }

    function requestReplace(snippet: ContentSnippet) {
      if (saving.value) {
        return;
      }

      Dialog.warning({
        title: '替换内容片段',
        description: `确定用当前选区替换「${snippet.spec.displayName}」吗？原名称和描述会保留，已插入文章中的内容不受影响。`,
        confirmText: '替换',
        cancelText: '取消',
        onConfirm: async () => {
          if (saving.value) {
            return;
          }

          saving.value = true;

          try {
            const { data: saved } =
              await contentSnippetApiClient.contentSnippet.updateContentSnippet({
                name: snippet.metadata.name,
                contentSnippet: {
                  ...snippet,
                  spec: {
                    ...snippet.spec,
                    content: props.content,
                  },
                },
              });

            syncSavedSnippet(saved);
            Toast.success('内容片段已替换');
            emit('close');
          } catch (error) {
            console.error('Failed to replace content snippet from selection', error);
            if (isAxiosError(error) && error.response?.status === 409) {
              Toast.error('内容片段已被其他窗口修改，请关闭后重试');
            } else {
              Toast.error('替换内容片段失败，请重试');
            }
          } finally {
            saving.value = false;
          }
        },
      });
    }

    async function handleSubmit(data: SaveSnippetForm) {
      if (saving.value || loadingSnippets.value) {
        return;
      }

      const normalizedName = normalizeSnippetKeyword(data.displayName);
      const exactMatches = searchEntries.value.filter(
        (entry) => entry.normalizedName === normalizedName
      );

      if (exactMatches.length > 1) {
        Toast.warning('存在多个同名片段，请点击下方要替换的片段');
        return;
      }

      if (exactMatches.length === 1) {
        requestReplace(exactMatches[0].snippet);
        return;
      }

      saving.value = true;

      try {
        const { data: saved } = await contentSnippetApiClient.contentSnippet.createContentSnippet({
          contentSnippet: {
            apiVersion: 'content-tools.halo.run/v1alpha1',
            kind: 'ContentSnippet',
            metadata: {
              name: utils.id.uuid(),
            },
            spec: {
              displayName: data.displayName.trim(),
              description: data.description?.trim() || undefined,
              content: props.content,
            },
          },
        });

        syncSavedSnippet(saved);
        Toast.success('已保存为内容片段');
        emit('close');
      } catch (error) {
        console.error('Failed to save content snippet from selection', error);
        Toast.error('保存内容片段失败，请重试');
      } finally {
        saving.value = false;
      }
    }

    onMounted(fetchSnippets);

    return () => (
      <VModal
        title="保存为内容片段"
        ariaLabel="保存为内容片段"
        width={560}
        mountToBody
        onClose={() => emit('close')}
        v-slots={{
          footer: () => (
            <div class={styles.footer}>
              <VButton
                class={styles.footerButton}
                disabled={saving.value}
                onClick={() => emit('close')}
              >
                取消
              </VButton>
              <VButton
                class={styles.footerButton}
                color="primary"
                loading={saving.value}
                disabled={saving.value || loadingSnippets.value}
                onClick={() => form.value?.submit()}
              >
                保存片段
              </VButton>
            </div>
          ),
        }}
      >
        <div class={styles.previewBox}>
          <div class={styles.previewLabel}>选中内容</div>
          <p class={styles.previewContent}>{contentPreview.value}</p>
        </div>

        <FormKit
          type="form"
          name="save-content-snippet-form"
          actions={false}
          disabled={saving.value}
          onNode={(node: { submit(): void }) => {
            form.value = node;
          }}
          onSubmit={handleSubmit}
        >
          <FormKit
            type="text"
            name="displayName"
            label="片段名称"
            placeholder="输入名称，支持中文、全拼或拼音首字母"
            validation="required:trim|length:1,100"
            validationMessages={{
              required: '请输入片段名称',
              length: '片段名称不能超过 100 个字符',
            }}
            maxlength={100}
            modelValue={displayName.value}
            onUpdate:modelValue={(value: string) => {
              displayName.value = value;
            }}
          />

          {displayName.value.trim() &&
            (loadingSnippets.value || matchingSnippets.value.length > 0) && (
              <div class={styles.matchingList}>
                <div class={styles.matchingHeader}>替换已有片段</div>
                {loadingSnippets.value ? (
                  <p class={styles.matchingLoading}>正在加载已有片段…</p>
                ) : (
                  matchingSnippets.value.map((snippet) => (
                    <button
                      key={snippet.metadata.name}
                      type="button"
                      class={styles.matchingItem}
                      aria-label={`用当前选区替换「${snippet.spec.displayName}」`}
                      onClick={() => requestReplace(snippet)}
                    >
                      <span class={styles.matchingBody}>
                        <span class={styles.matchingTitle}>{snippet.spec.displayName}</span>
                        <span class={styles.matchingDescription}>
                          {snippet.spec.description ||
                            getSnippetTextPreview(snippet.spec.content, 60)}
                        </span>
                      </span>
                      <span class={styles.matchingAction}>替换</span>
                    </button>
                  ))
                )}
              </div>
            )}

          <FormKit
            type="textarea"
            name="description"
            label="片段描述（可选）"
            placeholder="说明片段的用途，方便搜索和识别"
            validation="length:0,500"
            validationMessages={{
              length: '片段描述不能超过 500 个字符',
            }}
            maxlength={500}
            rows="3"
          />
        </FormKit>

        <p class={styles.note}>保存的是选中内容的当前快照，不会删除或替换文章中的原内容。</p>
      </VModal>
    );
  },
});
