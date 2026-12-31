import { resolveFormKit } from '@/components/formKit';
import turndownService from '@/utils/turndown';
import { consoleApiClient, type Attachment, type PostRequest } from '@halo-dev/api-client';
import {
  VAlert,
  VButton,
  VCard,
  VEmpty,
  VEntity,
  VEntityContainer,
  VEntityField,
  VSpace,
  vTooltip,
} from '@halo-dev/components';
import { utils } from '@halo-dev/ui-shared';
import { useSessionStorage } from '@vueuse/core';
import mammoth from 'mammoth';
import { computed, defineComponent, ref, withDirectives } from 'vue';
import { useQueue } from 'vue-reactive-queue';
import MingcuteCheckCircleFill from '~icons/mingcute/check-circle-fill';
import MingcuteCloseCircleLine from '~icons/mingcute/close-circle-line';
import MingcuteDocumentLine from '~icons/mingcute/document-line';
import MingcuteLoading3Fill from '~icons/mingcute/loading-3-fill';
import MingcuteTimeLine from '~icons/mingcute/time-line';
import styles from './ImportTab.module.css';

export default defineComponent({
  name: 'WordImport',
  setup() {
    const FormKit = resolveFormKit();

    const fileInput = ref<HTMLInputElement | null>(null);
    const folderInput = ref<HTMLInputElement | null>(null);
    const convertToMarkdown = ref(false);
    const publishAfterImport = ref(true);

    const { tasks, add, stats, clear, resume, retry, pause } = useQueue<File>({
      concurrency: 3,
      immediate: false,
      onFinished() {
        pause();
      },
    });

    const isBusy = computed(() => {
      return stats.value.running > 0;
    });

    function isWordFile(file: File): boolean {
      const wordTypes = [
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
        'application/msword', // .doc
      ];
      return (
        wordTypes.includes(file.type) || file.name.endsWith('.docx') || file.name.endsWith('.doc')
      );
    }

    function onFilesSelected(event: Event) {
      const files = (event.target as HTMLInputElement).files;
      if (!files || files.length === 0) return;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (isWordFile(file)) {
          const isDuplicate = tasks.value.some(
            (item) => item.meta?.name === file.name && item.meta?.size === file.size
          );

          if (!isDuplicate) {
            add(async () => await processItem(file), file);
          }
        }
      }

      if (fileInput.value) fileInput.value.value = '';
    }

    function onFolderSelected(event: Event) {
      const files = (event.target as HTMLInputElement).files;
      if (!files || files.length === 0) return;

      const existingFileNames = new Set(tasks.value.map((item) => item.meta?.name));

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.webkitRelativePath) continue;

        if (isWordFile(file)) {
          if (!existingFileNames.has(file.name)) {
            add(async () => await processItem(file), file);
            existingFileNames.add(file.name);
          }
        }
      }

      if (folderInput.value) folderInput.value.value = '';
    }

    async function uploadImageBuffer(
      imageBuffer: ArrayBuffer,
      filename: string
    ): Promise<Attachment> {
      try {
        const blob = new Blob([imageBuffer]);
        const file = new File([blob], filename, { type: 'image/png' });

        const { data } = await consoleApiClient.storage.attachment.uploadAttachmentForConsole({
          file: file,
        });

        return data;
      } catch (error) {
        console.error('Failed to upload image:', error);
        throw error;
      }
    }

    async function processWordDocument(file: File): Promise<{ html: string }> {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = async (e) => {
          try {
            const arrayBuffer = e.target?.result as ArrayBuffer;

            const fileName = file.name.replace(/\.(docx?|DOC|DOCX)$/i, '');

            const options = {
              convertImage: mammoth.images.imgElement(async (image) => {
                try {
                  const imageBuffer = await image.read();
                  const filename = `${fileName}_${utils.id.uuid()}.png`;
                  const attachment = await uploadImageBuffer(imageBuffer, filename);
                  return {
                    src: attachment.status?.permalink || '',
                  };
                } catch (error) {
                  console.warn('Failed to upload image:', error);
                  return { src: '' };
                }
              }),
            };

            const result = await mammoth.convertToHtml({ arrayBuffer }, options);

            resolve({
              html: result.value,
            });
          } catch (error) {
            reject(error);
          }
        };

        reader.onerror = (e) => reject(e);
        reader.readAsArrayBuffer(file);
      });
    }

    async function processItem(file: File): Promise<void> {
      const { html } = await processWordDocument(file);
      await createPost(file, html);
    }

    function handleRetryAll() {
      if (isBusy.value) return;

      tasks.value
        .filter((item) => item.status === 'rejected')
        .forEach((item) => {
          retry(item.id);
        });
    }

    async function createPost(file: File, html: string) {
      const fileName = file.name.replace(/\.(docx?|DOC|DOCX)$/i, '');

      const postToCreate: PostRequest = {
        post: {
          spec: {
            title: fileName,
            slug: fileName.toLowerCase().replace(/\s+/g, '-'),
            template: '',
            cover: '',
            deleted: false,
            publish: false,
            publishTime: undefined,
            pinned: false,
            allowComment: true,
            visible: 'PUBLIC',
            priority: 0,
            excerpt: {
              autoGenerate: true,
              raw: '',
            },
            categories: [],
            tags: [],
            htmlMetas: [],
          },
          apiVersion: 'content.halo.run/v1alpha1',
          kind: 'Post',
          metadata: {
            name: utils.id.uuid(),
            annotations: {},
          },
        },
        content: {
          raw: html,
          content: html,
          rawType: 'html',
        },
      };

      if (convertToMarkdown.value) {
        const markdown = turndownService.turndown(html);
        postToCreate.content!.raw = markdown;
        postToCreate.content!.content = html;
        postToCreate.content!.rawType = 'markdown';
      }

      const { data } = await consoleApiClient.content.post.draftPost({
        postRequest: postToCreate,
      });

      if (publishAfterImport.value) {
        await consoleApiClient.content.post.publishPost({
          name: data.metadata.name,
        });
      }
    }

    const showAlert = useSessionStorage('plugin:content-tools:word-import-alert', true);

    return () => (
      <div class={styles.root}>
        {showAlert.value && (
          <div class={styles.alertWrapper}>
            <VAlert
              title="提示"
              onClose={() => {
                showAlert.value = false;
              }}
              v-slots={{
                description: () => (
                  <ul class={styles.alertList}>
                    <li>
                      由于 Word 文件的复杂性，可能无法完美解析内容格式，建议导入之后自行调整。
                    </li>
                    <li>支持同时导入 Word 文件中的图片资源，其他资源暂不支持。</li>
                    <li>
                      {'图片会上传到管理端附件配置中的存储策略，请提前在 '}
                      <a class={styles.alertLink} href="/console/settings?tab=attachment">
                        附件配置
                      </a>
                      {' 中设置。'}
                    </li>
                  </ul>
                ),
              }}
            />
          </div>
        )}
        <VSpace wrap>
          <VButton disabled={isBusy.value} onClick={() => fileInput.value?.click()}>
            选择 Word 文档
          </VButton>
          <VButton disabled={isBusy.value} onClick={() => folderInput.value?.click()}>
            选择 Word 文档文件夹
          </VButton>
          {tasks.value.length > 0 && (
            <VButton disabled={isBusy.value} onClick={clear}>
              清空文件
            </VButton>
          )}

          <input
            ref={fileInput}
            type="file"
            accept=".doc,.docx"
            multiple
            style="display: none"
            onChange={onFilesSelected}
          />
          <input
            ref={folderInput}
            type="file"
            {...{ directory: '', webkitdirectory: '' }}
            style="display: none"
            onChange={onFolderSelected}
          />
        </VSpace>

        <div class={styles.checkboxGroup}>
          <FormKit
            type="checkbox"
            label="转为 Markdown 格式"
            disabled={isBusy.value}
            help="可能出现格式不兼容的问题，建议谨慎使用"
            modelValue={convertToMarkdown.value}
            onUpdate:modelValue={(value: boolean) => {
              convertToMarkdown.value = value;
            }}
          />

          <FormKit
            type="checkbox"
            label="导入后发布文章"
            disabled={isBusy.value}
            help="取消选择时，导入的文章将保存为草稿"
            modelValue={publishAfterImport.value}
            onUpdate:modelValue={(value: boolean) => {
              publishAfterImport.value = value;
            }}
          />
        </div>

        {tasks.value.length > 0 ? (
          <div class={styles.tasksSection}>
            <div class={styles.summaryRow}>
              <div class={styles.stats}>
                <span>
                  {'总计: '}
                  <b class={styles.statValue}>{tasks.value.length}</b>
                </span>
                <span>
                  {'待处理: '}
                  <b class={styles.statValue}>{stats.value.pending}</b>
                </span>
                <span>
                  {'处理中: '}
                  <b class={styles.statValue}>{stats.value.running}</b>
                </span>
                <span>
                  {'成功: '}
                  <b class={styles.statValue}>{stats.value.completed}</b>
                </span>
                <span>
                  {'失败: '}
                  <b class={stats.value.failed > 0 ? styles.statValueDanger : styles.statValue}>
                    {stats.value.failed}
                  </b>
                </span>
              </div>
              <VSpace>
                {stats.value.failed > 0 && (
                  <VButton disabled={isBusy.value} size="sm" onClick={handleRetryAll}>
                    重试所有
                  </VButton>
                )}
                <VButton
                  color="primary"
                  loading={isBusy.value}
                  disabled={stats.value.pending === 0}
                  onClick={resume}
                >
                  开始导入
                </VButton>
              </VSpace>
            </div>

            <VCard variant="soft" flush>
              <VEntityContainer>
                {tasks.value.map((task) => (
                  <VEntity
                    key={task.id}
                    v-slots={{
                      start: () => (
                        <VEntityField
                          v-slots={{
                            description: () => (
                              <div class={styles.taskStart}>
                                <MingcuteDocumentLine class={styles.taskIconInfo} />
                                <span class={styles.taskName}>{task.meta?.name}</span>
                              </div>
                            ),
                          }}
                        />
                      ),
                      end: () => (
                        <VEntityField
                          v-slots={{
                            description: () => (
                              <>
                                {task.status === 'running' ? (
                                  <MingcuteLoading3Fill class={styles.spinner} />
                                ) : task.status === 'fulfilled' ? (
                                  <MingcuteCheckCircleFill class={styles.taskSuccess} />
                                ) : task.status === 'rejected' ? (
                                  <div class={styles.taskRetryRow}>
                                    {withDirectives(
                                      <MingcuteCloseCircleLine class={styles.taskErrorIcon} />,
                                      [[vTooltip, task.error?.toString()]]
                                    )}
                                    <VButton
                                      size="sm"
                                      disabled={isBusy.value}
                                      onClick={() => retry(task.id)}
                                    >
                                      重试
                                    </VButton>
                                  </div>
                                ) : (
                                  <MingcuteTimeLine class={styles.taskPendingIcon} />
                                )}
                              </>
                            ),
                          }}
                        />
                      ),
                    }}
                  />
                ))}
              </VEntityContainer>
            </VCard>
          </div>
        ) : (
          <VEmpty size="sm" title="尚未选择文件" message="选择 Word 文档或文件夹后开始导入" />
        )}
      </div>
    );
  },
});
