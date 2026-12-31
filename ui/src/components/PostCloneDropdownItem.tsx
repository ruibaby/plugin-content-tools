import PostCloner from '@/class/postCloner';
import type { ListedPost } from '@halo-dev/api-client';
import { VDropdownItem } from '@halo-dev/components';
import { useQueryClient } from '@tanstack/vue-query';
import { defineComponent, type PropType } from 'vue';

export default defineComponent({
  name: 'PostCloneDropdownItem',
  props: {
    post: {
      type: Object as PropType<ListedPost>,
      required: true,
    },
  },
  setup(props) {
    const queryClient = useQueryClient();

    async function handleClone() {
      await PostCloner.clonePost(props.post.post);

      // It may be that the index creation operation cannot obtain the new list in time.
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['posts'] });
      }, 1000);
    }

    return () => <VDropdownItem onClick={handleClone}>克隆</VDropdownItem>;
  },
});
