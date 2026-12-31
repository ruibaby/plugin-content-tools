import type { ExportType, ImageExportMode } from '@/class/contentExporter';
import { resolveFormKit } from '@/components/formKit';
import type { ListedPost } from '@halo-dev/api-client';
import { Toast, VButton, VDropdownItem, VModal, VSpace } from '@halo-dev/components';
import { computed, defineComponent, ref, type PropType } from 'vue';

interface ExportForm {
  type: ExportType;
  includeImages: boolean;
  imageExportMode?: ImageExportMode;
}

const exportTypeOptions: { label: string; value: ExportType }[] = [
  { label: 'Markdown', value: 'markdown' },
  { label: 'HTML', value: 'html' },
  { label: 'PDF', value: 'pdf' },
  { label: 'JSON', value: 'json' },
];

const imageExportModeOptions: { label: string; value: ImageExportMode }[] = [
  { label: '文件', value: 'file' },
  { label: '内嵌', value: 'inline' },
];

export default defineComponent({
  name: 'PostExportDropdownItem',
  props: {
    post: {
      type: Object as PropType<ListedPost>,
      required: true,
    },
  },
  setup(props) {
    const FormKit = resolveFormKit();

    const display = ref(false);
    const exportType = ref<ExportType>('markdown');
    const imageExportMode = ref<ImageExportMode>('file');

    const modal = ref<InstanceType<typeof VModal> | null>(null);

    const exporting = ref(false);
    const form = ref<{ submit(): void }>();

    async function onSubmit(data: ExportForm) {
      const { ContentExporter } = await import('@/class/contentExporter');
      try {
        exporting.value = true;
        const imageExportMode = data.type === 'json' ? 'file' : (data.imageExportMode ?? 'file');
        await ContentExporter.export(
          props.post.post,
          data.type,
          data.includeImages,
          imageExportMode
        );
        modal.value?.close();
        Toast.success('导出成功');
      } catch (error) {
        console.error(error);
        Toast.error('导出失败，请重试');
      } finally {
        exporting.value = false;
      }
    }

    const imageExportModeHelp = computed(() => {
      if (exportType.value === 'json') {
        return 'JSON 导出包含图片时仅支持文件模式，文章数据和图片会一起打包为 ZIP 文件';
      }
      return imageExportMode.value === 'file'
        ? '导出为文件时，图片会以附件的形式导出，与文章压缩在一起'
        : '导出为内嵌时，图片会以 Base64 的形式嵌入到导出文件中';
    });

    const exportTypeHelp = computed(() => {
      if (exportType.value === 'json') {
        return '导出之后可以在工具 -> 文章导入 -> JSON 导入选项卡中导入文章，也可以在另外的 Halo 站点中导入';
      }
    });

    return () => (
      <>
        <VDropdownItem
          onClick={() => {
            display.value = true;
          }}
        >
          导出
        </VDropdownItem>
        {display.value && (
          <VModal
            ref={modal}
            centered={false}
            title="导出"
            mountToBody
            onClose={() => {
              display.value = false;
            }}
            v-slots={{
              footer: () => (
                <VSpace>
                  <VButton
                    color="primary"
                    loading={exporting.value}
                    onClick={() => {
                      form.value?.submit();
                    }}
                  >
                    导出
                  </VButton>
                  <VButton
                    onClick={() => {
                      modal.value?.close();
                    }}
                  >
                    取消
                  </VButton>
                </VSpace>
              ),
            }}
          >
            <FormKit
              id="post-export-form"
              type="form"
              name="post-export-form"
              onSubmit={onSubmit}
              onNode={(node: { submit(): void }) => {
                form.value = node;
              }}
              v-slots={{
                default: ({ value }: { value: ExportForm }) => (
                  <>
                    <FormKit
                      label="导出格式"
                      type="select"
                      name="type"
                      options={exportTypeOptions}
                      help={exportTypeHelp.value}
                      modelValue={exportType.value}
                      onUpdate:modelValue={(value: ExportType) => {
                        exportType.value = value;
                      }}
                    />
                    {value.type !== 'pdf' && (
                      <FormKit label="包含图片" type="checkbox" name="includeImages" />
                    )}
                    {value.type !== 'pdf' && value.includeImages && (
                      <FormKit
                        type="select"
                        label="图片导出方式"
                        name="imageExportMode"
                        options={imageExportModeOptions}
                        help={imageExportModeHelp.value}
                        disabled={exportType.value === 'json'}
                        modelValue={imageExportMode.value}
                        onUpdate:modelValue={(value: ImageExportMode) => {
                          imageExportMode.value = value;
                        }}
                      />
                    )}
                  </>
                ),
              }}
            />
          </VModal>
        )}
      </>
    );
  },
});
