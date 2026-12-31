import ConverterManager, { type ConversionOption } from '@/class/converterManager';
import {
  consoleApiClient,
  coreApiClient,
  type ContentWrapper,
  type Post,
} from '@halo-dev/api-client';
import { Dialog, Toast } from '@halo-dev/components';
import { useRouteQuery } from '@vueuse/router';
import { defineComponent, onMounted, ref } from 'vue';
import styles from './ConverterEditor.module.css';

export default defineComponent({
  name: 'ConverterEditor',
  setup() {
    const converterManager = ConverterManager.getInstance();

    const converterOptions = ref<ConversionOption[]>([]);
    const name = useRouteQuery<string | undefined>('name');

    const post = ref<Post | undefined>();
    const content = ref<ContentWrapper | undefined>();

    onMounted(async () => {
      if (!name.value) {
        Toast.warning('当前没有创建文章，不能使用转换功能');
        return;
      }

      const { data: currentPost } = await coreApiClient.content.post.getPost({
        name: name.value,
      });

      post.value = currentPost;

      const { data: latestContent } = await consoleApiClient.content.post.fetchPostHeadContent({
        name: name.value,
      });

      content.value = latestContent;

      if (!content.value.rawType) {
        Toast.success('当前文章内容或者类型不存在');
        return;
      }

      converterOptions.value = converterManager.getConverterOptions(content.value.rawType);
    });

    async function handleConvert(option: ConversionOption) {
      Dialog.warning({
        title: option.label,
        description:
          '转换格式并不能保证完全兼容，建议转换之后检查内容是否完整，如果有问题，可以在版本历史中找到之前的版本。',
        onConfirm: async () => {
          if (!post.value) {
            return;
          }

          const { PostOperations } = await import('@/class/postOperations');

          await PostOperations.convertContent(post.value, option.toType);

          localStorage.removeItem('editor-provider-name');

          Toast.success('转换完成');

          setTimeout(() => {
            window.location.reload();
          }, 200);
        },
      });
    }

    return () => (
      <div class={styles.root}>
        <div class={styles.inner}>
          <div>
            <h2 class={styles.title}>内容格式转换器</h2>
            <p class={styles.description}>请选择你要转换的格式：</p>
            <ul class={styles.options}>
              {converterOptions.value.map((option) => (
                <li key={option.toType + option.fromType}>
                  <button class={styles.option} onClick={() => handleConvert(option)}>
                    {option.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  },
});
