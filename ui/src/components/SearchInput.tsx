import { resolveFormKit } from '@/components/formKit';
import { IconCloseCircle } from '@halo-dev/components';
import { utils } from '@halo-dev/ui-shared';
import { computed, defineComponent } from 'vue';
import styles from './SearchInput.module.css';

export default defineComponent({
  name: 'SearchInput',
  props: {
    id: {
      type: String,
      default: () => `search-input-${utils.id.uuid()}`,
    },
    modelValue: {
      type: String,
      required: true,
    },
    placeholder: {
      type: String,
      default: '搜索',
    },
    outerClass: {
      type: String,
      default: styles.outerClass,
    },
  },
  emits: {
    'update:modelValue': (_value: string) => true,
  },
  setup(props, { emit }) {
    const FormKit = resolveFormKit();

    const value = computed({
      get: () => props.modelValue,
      set: (nextValue: string) => emit('update:modelValue', nextValue),
    });

    return () => (
      <FormKit
        id={props.id}
        type="text"
        name="keyword"
        outerClass={props.outerClass}
        placeholder={props.placeholder}
        ignore
        modelValue={value.value}
        onUpdate:modelValue={(nextValue: string) => {
          value.value = nextValue;
        }}
        v-slots={
          props.modelValue
            ? {
                suffix: () => (
                  <button
                    type="button"
                    aria-label="清除搜索"
                    class={styles.clearButton}
                    onClick={() => {
                      value.value = '';
                    }}
                  >
                    <IconCloseCircle aria-hidden="true" class={styles.clearIcon} />
                  </button>
                ),
              }
            : {}
        }
      />
    );
  },
});
