import { contentSnippetApiClient, type ContentSnippet } from '@/api';
import { resolveFormKit } from '@/components/formKit';
import { consoleApiClient } from '@halo-dev/api-client';
import {
  IconSave,
  Toast,
  VButton,
  VCard,
  VLoading,
  VPageHeader,
  VPageShell,
} from '@halo-dev/components';
import { ExtensionsKit, RichTextEditor, VueEditor } from '@halo-dev/richtext-editor';
import { utils } from '@halo-dev/ui-shared';
import { isAxiosError, type AxiosRequestConfig } from 'axios';
import {
  computed,
  defineComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
} from 'vue';
import { useRoute, useRouter } from 'vue-router';
import MingcuteCopy2Line from '~icons/mingcute/copy-2-line';
import styles from './ContentSnippetEditor.module.css';

export default defineComponent({
  name: 'ContentSnippetEditor',
  setup() {
    const FormKit = resolveFormKit();
    const route = useRoute();
    const router = useRouter();

    const name = computed(() => route.params.name as string | undefined);
    const isEdit = computed(() => !!name.value);

    const loading = ref(false);
    const saving = ref(false);
    const form = ref({
      displayName: '',
      description: '',
    });

    const initialContent = ref('');
    const snippet = shallowRef<ContentSnippet>();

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

    async function fetchSnippet() {
      if (!name.value) {
        return;
      }

      loading.value = true;

      try {
        const { data } = await contentSnippetApiClient.contentSnippet.getContentSnippet({
          name: name.value,
        });
        snippet.value = data;
        form.value.displayName = data.spec.displayName;
        form.value.description = data.spec.description || '';
        initialContent.value = data.spec.content;
      } catch (error) {
        console.error('Failed to fetch content snippet', error);
        Toast.error('加载内容片段失败');
        router.push({ name: 'ContentSnippets' });
      } finally {
        loading.value = false;
      }
    }

    function handleBack() {
      router.push({ name: 'ContentSnippets' });
    }

    async function handleSave() {
      const displayName = form.value.displayName.trim();

      if (!displayName) {
        Toast.warning('请输入片段名称');
        document.getElementById('snippet-name')?.focus();
        return;
      }

      const currentSnippet = snippet.value;

      if (name.value && !currentSnippet) {
        Toast.error('内容片段尚未加载完成，请刷新后重试');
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
          displayName,
          description: form.value.description.trim() || undefined,
          content,
        };

        if (name.value && currentSnippet) {
          await contentSnippetApiClient.contentSnippet.updateContentSnippet({
            name: name.value,
            contentSnippet: {
              ...currentSnippet,
              spec,
            },
          });
        } else {
          await contentSnippetApiClient.contentSnippet.createContentSnippet({
            contentSnippet: {
              apiVersion: 'content-tools.halo.run/v1alpha1',
              kind: 'ContentSnippet',
              metadata: {
                name: utils.id.uuid(),
              },
              spec,
            },
          });
        }

        Toast.success('保存成功');
        router.push({ name: 'ContentSnippets' });
      } catch (error) {
        console.error('Failed to save content snippet', error);
        if (isAxiosError(error) && error.response?.status === 409) {
          Toast.error('内容片段已被其他窗口修改，请刷新页面后重试');
        } else {
          Toast.error('保存内容片段失败');
        }
      } finally {
        saving.value = false;
      }
    }

    onMounted(async () => {
      await fetchSnippet();

      editor.value = new VueEditor({
        content: initialContent.value,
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

      nextTick(() => {
        if (!isEdit.value) {
          document.getElementById('snippet-name')?.focus();
        }
      });
    });

    onBeforeUnmount(() => {
      editor.value?.destroy();
    });

    return () => {
      const currentEditor = editor.value;

      return (
        <VPageShell
          v-slots={{
            header: () => (
              <VPageHeader
                title={isEdit.value ? '编辑内容片段' : '新建内容片段'}
                v-slots={{
                  icon: () => <MingcuteCopy2Line />,
                  actions: () => (
                    <>
                      <VButton onClick={handleBack}>返回</VButton>
                      <VButton
                        color="primary"
                        loading={saving.value}
                        disabled={loading.value}
                        onClick={handleSave}
                        v-slots={{ icon: () => <IconSave /> }}
                      >
                        保存
                      </VButton>
                    </>
                  ),
                }}
              />
            ),
          }}
        >
          <VCard flush>
            <section class={styles.basicSection} aria-labelledby="snippet-basic-info">
              <h2 id="snippet-basic-info" class={styles.sectionTitle}>
                基本信息
              </h2>
              <div class={styles.formGrid}>
                <FormKit
                  id="snippet-name"
                  type="text"
                  name="displayName"
                  label="片段名称"
                  placeholder="输入一个容易识别的名称"
                  maxlength={100}
                  modelValue={form.value.displayName}
                  onUpdate:modelValue={(value: string) => {
                    form.value.displayName = value;
                  }}
                />
                <FormKit
                  id="snippet-description"
                  type="text"
                  name="description"
                  label="片段描述（可选）"
                  placeholder="说明片段的用途，方便搜索和识别"
                  maxlength={500}
                  modelValue={form.value.description}
                  onUpdate:modelValue={(value: string) => {
                    form.value.description = value;
                  }}
                />
              </div>
            </section>

            <section aria-labelledby="snippet-content">
              <div class={styles.contentHeader}>
                <h2 id="snippet-content" class={styles.sectionTitle}>
                  片段内容
                </h2>
                <p class={styles.hint}>保存后可在工具栏或斜杠命令中插入</p>
              </div>
              <div class={styles.editorContainer}>
                {loading.value ? (
                  <VLoading />
                ) : currentEditor ? (
                  <RichTextEditor editor={currentEditor} locale="zh-CN" />
                ) : null}
              </div>
            </section>
          </VCard>
        </VPageShell>
      );
    };
  },
});
