import { resolveFormKit } from '@/components/formKit';
import { getCategoryNamesByDisplayNames } from '@/utils/category';
import { extractImageReferences, isImageFile } from '@/utils/image';
import { convertPostContentToHTML } from '@/utils/markdown';
import { readMatter } from '@/utils/matter';
import { getTagNamesByDisplayNames } from '@/utils/tag';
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
import { computed, defineComponent, reactive, ref, withDirectives } from 'vue';
import { useQueue } from 'vue-reactive-queue';
import MingcuteCheckCircleFill from '~icons/mingcute/check-circle-fill';
import MingcuteCloseCircleLine from '~icons/mingcute/close-circle-line';
import MingcuteLoading3Fill from '~icons/mingcute/loading-3-fill';
import MingcuteMarkdownLine from '~icons/mingcute/markdown-line';
import MingcuteTimeLine from '~icons/mingcute/time-line';
import styles from './ImportTab.module.css';

export default defineComponent({
  name: 'MarkdownImport',
  setup() {
    const FormKit = resolveFormKit();

    const fileInput = ref<HTMLInputElement | null>(null);
    const folderInput = ref<HTMLInputElement | null>(null);
    const imageInput = ref<HTMLInputElement | null>(null);
    const convertToHtml = ref(false);
    const publishAfterImport = ref(true);

    const { tasks, add, stats, clear, resume, retry, pause } = useQueue<File>({
      concurrency: 3,
      immediate: false,
      onFinished() {
        pause();
      },
    });

    const imageFiles = reactive<File[]>([]);

    const isBusy = computed(() => {
      return stats.value.running > 0;
    });

    async function readFileContent(file: File): Promise<string> {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target?.result as string);
        reader.onerror = (e) => reject(e);
        reader.readAsText(file);
      });
    }

    function onFilesSelected(event: Event) {
      const files = (event.target as HTMLInputElement).files;
      if (!files || files.length === 0) return;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.type === 'text/markdown' || file.name.endsWith('.md')) {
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

        if (file.type === 'text/markdown' || file.name.endsWith('.md')) {
          if (!existingFileNames.has(file.name)) {
            add(async () => await processItem(file), file);
            existingFileNames.add(file.name);
          }
        } else if (isImageFile(file)) {
          imageFiles.push(file);
        }
      }

      if (folderInput.value) folderInput.value.value = '';
    }

    function onImageFolderSelected(event: Event) {
      const files = (event.target as HTMLInputElement).files;
      if (!files || files.length === 0) return;

      imageFiles.length = 0;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (isImageFile(file)) {
          imageFiles.push(file);
        }
      }

      if (imageInput.value) imageInput.value.value = '';
    }

    function findMatchingImageFile(imagePath: string): File | undefined {
      const fileName = imagePath.split('/').pop() || imagePath;

      return imageFiles.find((file) => {
        return (
          file.name === fileName || file.name.endsWith(fileName) || fileName.endsWith(file.name)
        );
      });
    }

    async function uploadImageFile(imageFile: File): Promise<Attachment> {
      try {
        const imageBlob = await imageFile.arrayBuffer();
        const { data } = await consoleApiClient.storage.attachment.uploadAttachmentForConsole({
          file: new File([imageBlob], imageFile.name, { type: imageFile.type }),
        });

        return data;
      } catch (error) {
        console.error('Failed to upload image:', error);
        throw error;
      }
    }

    async function processMarkdownImages(markdownContent: string): Promise<string> {
      if (imageFiles.length === 0) {
        return markdownContent;
      }

      const imageReferences = extractImageReferences(markdownContent);
      let processedContent = markdownContent;

      for (const imagePath of imageReferences) {
        let matchedImageFile = findMatchingImageFile(imagePath);

        // if not found, try to decode the image path
        if (!matchedImageFile) {
          matchedImageFile = findMatchingImageFile(decodeURIComponent(imagePath));
        }

        if (matchedImageFile) {
          try {
            const attachment = await uploadImageFile(matchedImageFile);

            const escapedImagePath = imagePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const regex = new RegExp(`!\\[([^\\]]*)\\]\\(${escapedImagePath}\\)`, 'g');
            processedContent = processedContent.replace(
              regex,
              `![$1](${attachment.status?.permalink})`
            );
          } catch (error) {
            console.warn(`Failed to upload image ${imagePath}:`, error);
          }
        }
      }

      return processedContent;
    }

    async function processItem(file: File): Promise<void> {
      const raw = await readFileContent(file);
      await createPost(file, raw);
    }

    function handleRetryAll() {
      if (isBusy.value) return;

      tasks.value
        .filter((item) => item.status === 'rejected')
        .forEach((item) => {
          retry(item.id);
        });
    }

    async function createPost(file: File, raw: string) {
      const processedRaw = await processMarkdownImages(raw);

      const fileName = file.name.replace(/\.md$/, '');

      const parsedMatter = readMatter(processedRaw);

      const matterData = parsedMatter.data as {
        title: string;
        slug: string;
        description: string;
        excerpt: string;
        categories?: string[] | string;
        tags?: string[] | string;
      };

      const html = convertPostContentToHTML({
        raw: parsedMatter.content,
        content: '',
        rawType: 'markdown',
      });

      const finalExcerpt = matterData.excerpt || matterData.description;

      if (typeof matterData.categories === 'string') {
        matterData.categories = [matterData.categories];
      }

      if (typeof matterData.tags === 'string') {
        matterData.tags = [matterData.tags];
      }

      const categoryNames = await getCategoryNamesByDisplayNames(matterData.categories);
      const tagNames = await getTagNamesByDisplayNames(matterData.tags);

      const postToCreate: PostRequest = {
        post: {
          spec: {
            title: matterData.title || fileName,
            slug: matterData.slug || fileName.toLowerCase().replace(/\s+/g, '-'),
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
              autoGenerate: !finalExcerpt,
              raw: finalExcerpt,
            },
            categories: categoryNames,
            tags: tagNames,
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
          raw: convertToHtml.value ? html : parsedMatter.content,
          content: html,
          rawType: convertToHtml.value ? 'html' : 'markdown',
        },
      };

      const { data } = await consoleApiClient.content.post.draftPost({
        postRequest: postToCreate,
      });

      if (publishAfterImport.value) {
        await consoleApiClient.content.post.publishPost({
          name: data.metadata.name,
        });
      }
    }

    function handleClearImages() {
      imageFiles.length = 0;
    }

    const showAlert = useSessionStorage('plugin:content-tools:markdown-import-alert', true);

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
                      导入 Markdown 文件支持同时导入关联图片，你可以选择同时包含了 Markdown
                      文件和图片的文件夹。
                    </li>
                    <li>
                      {'图片会上传到管理端附件配置中的存储策略，请提前在 '}
                      <a class={styles.alertLink} href="/console/settings?tab=attachment">
                        附件配置
                      </a>
                      {' 中设置。'}
                    </li>
                    <li>
                      支持解析 Markdown 的 Front Matter 数据，包括
                      title、slug、description、excerpt、categories、tags。
                    </li>
                    <li>由于平台的差异，可能无法支持部分 Markdown 语法。</li>
                  </ul>
                ),
              }}
            />
          </div>
        )}
        <VSpace wrap>
          <VButton disabled={isBusy.value} onClick={() => fileInput.value?.click()}>
            选择 Markdown 文件
          </VButton>
          <VButton disabled={isBusy.value} onClick={() => folderInput.value?.click()}>
            选择 Markdown 文件夹
          </VButton>
          <VButton disabled={isBusy.value} onClick={() => imageInput.value?.click()}>
            选择图片文件夹
          </VButton>
          {tasks.value.length > 0 && (
            <VButton disabled={isBusy.value} onClick={clear}>
              清空文件
            </VButton>
          )}
          {imageFiles.length > 0 && (
            <VButton disabled={isBusy.value} onClick={handleClearImages}>
              清空图片
            </VButton>
          )}

          <input
            ref={fileInput}
            type="file"
            accept=".md"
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
          <input
            ref={imageInput}
            type="file"
            {...{ webkitdirectory: '' }}
            style="display: none"
            onChange={onImageFolderSelected}
          />
        </VSpace>

        <div class={styles.checkboxGroup}>
          <FormKit
            type="checkbox"
            label="转为富文本格式"
            disabled={isBusy.value}
            help="可能出现格式不兼容的问题，建议谨慎使用"
            modelValue={convertToHtml.value}
            onUpdate:modelValue={(value: boolean) => {
              convertToHtml.value = value;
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
                {imageFiles.length > 0 && (
                  <span class={styles.imageCount}>
                    {'图片: '}
                    <b>{imageFiles.length}</b>
                  </span>
                )}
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
                                <MingcuteMarkdownLine class={styles.taskIconInfo} />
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
          <VEmpty size="sm" title="尚未选择文件" message="选择 Markdown 文件或文件夹后开始导入" />
        )}
      </div>
    );
  },
});
