import { Toast } from '@halo-dev/components';
import {
  BubbleItem,
  getHTMLFromFragment,
  type BubbleItemComponentProps,
} from '@halo-dev/richtext-editor';
import {
  defineAsyncComponent,
  defineComponent,
  shallowRef,
  type Component,
  type PropType,
} from 'vue';
import MingcuteSave2Line from '~icons/mingcute/save-2-line';

const SaveSnippetModal = defineAsyncComponent(() => import('./SaveSnippetModal'));

export default defineComponent({
  name: 'SaveSnippetBubbleItem',
  props: {
    editor: {
      type: Object as PropType<BubbleItemComponentProps['editor']>,
      required: true,
    },
    isActive: {
      type: Function as PropType<BubbleItemComponentProps['isActive']>,
    },
    visible: {
      type: Function as PropType<BubbleItemComponentProps['visible']>,
    },
    icon: {
      type: Object as PropType<Component>,
    },
    iconStyle: {
      type: String,
    },
    title: {
      type: String,
    },
    shortcutId: {
      type: String,
    },
    action: {
      type: Function as PropType<BubbleItemComponentProps['action']>,
    },
  },
  setup(props) {
    const snippetContent = shallowRef<string>();

    function handleOpen() {
      const { selection } = props.editor.state;

      if (
        selection.empty ||
        !props.editor.state.doc.textBetween(selection.from, selection.to).trim()
      ) {
        Toast.warning('请先选择要保存的内容');
        return;
      }

      snippetContent.value = getHTMLFromFragment(selection.content().content, props.editor.schema);
    }

    return () => {
      const content = snippetContent.value;

      return (
        <>
          <BubbleItem
            editor={props.editor}
            icon={MingcuteSave2Line}
            title="保存为片段"
            action={handleOpen}
          />
          {content ? (
            <SaveSnippetModal
              content={content}
              onClose={() => {
                snippetContent.value = undefined;
              }}
            />
          ) : null}
        </>
      );
    };
  },
});
