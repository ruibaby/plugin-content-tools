import type { ContentSnippet } from '@/api';
import { contentSnippetApiClient } from '@/api';
import { resolveFormKit } from '@/components/formKit';
import { consoleApiClient } from '@halo-dev/api-client';
import { Toast, VButton, VLoading, VModal, VSpace } from '@halo-dev/components';
import { ExtensionsKit, RichTextEditor, VueEditor } from '@halo-dev/richtext-editor';
import { utils } from '@halo-dev/ui-shared';
import { isAxiosError, type AxiosRequestConfig } from 'axios';
import {
  computed,
  defineComponent,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  type PropType,
} from 'vue';
import styles from './SnippetEditorModal.module.css';

interface SnippetEditorForm {
  displayName: string;
  description?: string;
}

export default defineComponent({
  name: 'SnippetEditorModal',
  props: {
    snippet: {
      type: Object as PropType<ContentSnippet>,
    },
  },
  emits: {
    close: () => true,
    saved: (_snippet: ContentSnippet) => true,
  },
  setup(props, { emit }) {
    const FormKit = resolveFormKit();

    const isEdit = computed(() => !!props.snippet);
    const saving = shallowRef(false);
    const form = shallowRef<{ submit(): void }>();
    const editor = shallowRef<VueEditor>();

    const canManageAttachments = computed(() =>
      utils.permission.has(['system:attachments:manage'])
    );

    const upload = canManageAttachments.value ? handleUpload : undefined;
    async function handleUpload(fileOrUrl: File | string, options?: AxiosRequestConfig) {
      if (!canManageAttachments.value) {
        return;
      }

      const { data } = await consoleApiClient.storage.attachment.uploadAttachmentForConsole(
        typeof fileOrUrl === 'string' ? { url: fileOrUrl } : { file: fileOrUrl },
        options
      );

      return data;
    }

    async function handleMatchAttachmentPermalinks(urls: string[]) {
      if (!canManageAttachments.value) {
        return [];
      }

      const { data } =
        await consoleApiClient.storage.attachment.matchAttachmentPermalinksForConsole({
          attachmentPermalinkMatchRequest: {
            urls,
          },
        });

      return (data.items || []).map((item) => ({
        url: item.url || '',
        matched: item.matched || false,
      }));
    }

    async function handleSubmit(data: SnippetEditorForm) {
      if (saving.value) {
        return;
      }

      const content = editor.value?.getHTML() || '';

      if (!editor.value || editor.value.isEmpty) {
        Toast.warning('请输入片段内容');
        return;
      }

      saving.value = true;

      try {
        const spec = {
          displayName: data.displayName.trim(),
          description: data.description?.trim() || undefined,
          content,
        };
        let saved: ContentSnippet;

        if (props.snippet) {
          const { data } = await contentSnippetApiClient.contentSnippet.updateContentSnippet({
            name: props.snippet.metadata.name,
            contentSnippet: {
              ...props.snippet,
              spec,
            },
          });
          saved = data;
        } else {
          const { data } = await contentSnippetApiClient.contentSnippet.createContentSnippet({
            contentSnippet: {
              apiVersion: 'content-tools.halo.run/v1alpha1',
              kind: 'ContentSnippet',
              metadata: {
                name: utils.id.uuid(),
              },
              spec,
            },
          });
          saved = data;
        }

        Toast.success(isEdit.value ? '内容片段已更新' : '内容片段已创建');
        emit('saved', saved);
      } catch (error) {
        console.error('Failed to save content snippet from picker', error);
        if (isAxiosError(error) && error.response?.status === 409) {
          Toast.error('内容片段已被其他窗口修改，请关闭后重新打开');
        } else {
          Toast.error('保存内容片段失败，请重试');
        }
      } finally {
        saving.value = false;
      }
    }

    onMounted(() => {
      editor.value = new VueEditor({
        content: props.snippet?.spec.content || '',
        editorProps: {
          attributes: {
            role: 'textbox',
            'aria-label': '片段内容',
            'aria-multiline': 'true',
          },
        },
        extensions: [
          ExtensionsKit.configure({
            image: {
              uploadImage: upload,
            },
            gallery: {
              uploadImage: upload,
            },
            video: {
              uploadVideo: upload,
            },
            audio: {
              uploadAudio: upload,
            },
            upload: {
              upload,
              matchAttachmentPermalinks: handleMatchAttachmentPermalinks,
            },
            placeholder: {
              placeholder: '输入片段内容',
            },
          }),
        ],
        parseOptions: {
          preserveWhitespace: true,
        },
      });
    });

    onBeforeUnmount(() => {
      editor.value?.destroy();
    });

    return () => {
      const currentEditor = editor.value;
      const title = isEdit.value ? '编辑内容片段' : '新建内容片段';

      return (
        <VModal
          title={title}
          ariaLabel={title}
          width={960}
          height="720px"
          bodyClass={[styles.modalBody]}
          mountToBody
          centered={false}
          onClose={() => emit('close')}
          v-slots={{
            footer: () => (
              <VSpace>
                <VButton
                  color="primary"
                  loading={saving.value}
                  disabled={saving.value || !currentEditor}
                  onClick={() => form.value?.submit()}
                >
                  保存片段
                </VButton>
                <VButton disabled={saving.value} onClick={() => emit('close')}>
                  取消
                </VButton>
              </VSpace>
            ),
          }}
        >
          <div class={styles.layout}>
            <div class={styles.formSection}>
              <FormKit
                type="form"
                name="content-snippet-editor-form"
                actions={false}
                disabled={saving.value}
                onNode={(node: { submit(): void }) => {
                  form.value = node;
                }}
                onSubmit={handleSubmit}
              >
                <div class={styles.formGrid}>
                  <FormKit
                    type="text"
                    name="displayName"
                    label="片段名称"
                    placeholder="输入一个容易识别的名称"
                    value={props.snippet?.spec.displayName || ''}
                    validation="required:trim|length:1,100"
                    validationMessages={{
                      required: '请输入片段名称',
                      length: '片段名称不能超过 100 个字符',
                    }}
                    maxlength={100}
                  />
                  <FormKit
                    type="text"
                    name="description"
                    label="片段描述（可选）"
                    placeholder="说明片段的用途，方便搜索和识别"
                    value={props.snippet?.spec.description || ''}
                    validation="length:0,500"
                    validationMessages={{
                      length: '片段描述不能超过 500 个字符',
                    }}
                    maxlength={500}
                  />
                </div>
              </FormKit>
            </div>

            <section class={styles.editorSection}>
              <div class={styles.editorHeader}>
                <h3 class={styles.editorTitle}>片段内容</h3>
                <p class={styles.editorHint}>保存后可在当前列表中直接插入</p>
              </div>
              <div class={styles.editorContainer}>
                {currentEditor ? (
                  <RichTextEditor editor={currentEditor} locale="zh-CN" />
                ) : (
                  <VLoading />
                )}
              </div>
            </section>
          </div>
        </VModal>
      );
    };
  },
});
