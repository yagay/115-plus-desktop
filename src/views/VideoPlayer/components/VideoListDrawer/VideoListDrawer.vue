<template>
  <NDrawer v-model:show="show" :width="420" display-directive="show" :close-on-esc="false">
    <NDrawerContent closable :native-scrollbar="false" body-content-class="p-0! h-full!">
      <template #header>
        <div class="flex items-center gap-2">
          <span>视频列表 ({{ videoList.length }})</span>
          <NButton size="tiny" quaternary @click="scrollToCurrent">
            <template #icon>
              <NIcon><AimOutlined /></NIcon>
            </template>
            定位当前
          </NButton>
        </div>
      </template>
      <NEl tag="div" class="h-full flex flex-col">
        <div class="p-2 flex gap-2"><NInput v-model:value="keyword" clearable placeholder="搜索播放列表"/><NSelect v-model:value="sortMode" :options="sortOptions" class="w-28!"/><NButton size="small" @click="emit('reorder',visibleVideos)">应用播放顺序</NButton></div>
        <NVirtualList
          ref="virtualListRef"
          :items="visibleVideos"
          :item-size="42"
          key-field="pc"
          class="flex-1 min-h-0"
        >
          <template #default="{ item }: { item: MyFile }">
            <div
              class="flex items-center gap-3 px-3 py-2.5 cursor-pointer rounded-md mx-1 my-0.5 transition-colors"
              :class="
                item.pc === pickCode
                  ? 'bg-(--primary-color)/10! dark:bg-(--primary-color)/15! text-(--primary-color) font-medium'
                  : 'hover:bg-(--hover-color)'
              "
              @click="handleSelect(item.pc)"
            >
              <NIcon size="16" class="shrink-0">
                <PlayCircleOutlined v-if="item.pc === pickCode" />
                <VideoCameraOutlined v-else />
              </NIcon>
              <NEllipsis :tooltip="{ width: 300 }" class="text-sm flex-1">
                {{ item.fn }}
              </NEllipsis>
            </div>
          </template>
        </NVirtualList>
      </NEl>
    </NDrawerContent>
  </NDrawer>
</template>

<script setup lang="ts">
  import type { MyFile } from '@/api/types/file';
  import { PlayCircleOutlined, VideoCameraOutlined, AimOutlined } from '@vicons/antd';
  import type { VirtualListInst } from 'naive-ui';

  const show = defineModel('show', {
    type: Boolean,
    default: false,
  });

  const pickCode = defineModel('pickCode', {
    type: String,
    default: '',
  });

  const emit=defineEmits<{'reorder':[MyFile[]]}>();
  const props=defineProps<{
    videoList: MyFile[];
  }>();

  const keyword=ref('');
  const sortMode=ref('original');
  const sortOptions=[{label:'原顺序',value:'original'},{label:'名称',value:'name'},{label:'大小',value:'size'},{label:'时长',value:'duration'}];
  const visibleVideos=computed(()=>{
    const items=props.videoList.filter(item=>item.fn.toLowerCase().includes(keyword.value.trim().toLowerCase()));
    if(sortMode.value==='name')items.sort((a,b)=>a.fn.localeCompare(b.fn,undefined,{numeric:true}));
    if(sortMode.value==='size')items.sort((a,b)=>Number(b.fs)-Number(a.fs));
    if(sortMode.value==='duration')items.sort((a,b)=>Number(b.play_long)-Number(a.play_long));
    return items;
  });
  const virtualListRef = ref<VirtualListInst | null>(null);

  const handleSelect = (pc: string) => {
    pickCode.value = pc;
  };

  const scrollToCurrent = async () => {
    if(!visibleVideos.value.some(item=>item.pc===pickCode.value)){keyword.value='';await nextTick();}
    virtualListRef.value?.scrollTo({ key: pickCode.value, behavior: 'smooth' });
  };

  // 打开时自动滚动到当前播放项
  watch(show, (visible) => {
    if (!visible) return;
    nextTick(scrollToCurrent);
  });
</script>
