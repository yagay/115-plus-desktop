<script setup lang="ts">
  import { emptyFilter, normalizeFilter, kindOptions, filterSummary, type FileFilter } from '../../fileFilter';
  const props = defineProps<{ modelValue: FileFilter; show: boolean; loading: boolean }>();
  const emit = defineEmits<{ 'update:show': [boolean]; apply: [FileFilter] }>();
  const draft = ref<FileFilter>(emptyFilter());
  const message = useMessage();
  watch(() => props.show, (show) => {
    if (show) draft.value = normalizeFilter(props.modelValue);
  }, { immediate: true });
  const qualityOptions = [
    {label:'标清',value:1},{label:'高清',value:2},{label:'超清',value:3},
    {label:'1080P',value:4},{label:'4K',value:5},{label:'原画',value:100},
  ];
  const units = [{label:'MB',value:'MB'},{label:'GB',value:'GB'}];
  const stars = [{label:'全部',value:'all'},{label:'已星标',value:'yes'},{label:'未星标',value:'no'}];
  function apply() {
    const f = normalizeFilter(draft.value);
    const validRange = (a: number|null,b: number|null) => (a===null || Number.isFinite(a) && a>=0) && (b===null || Number.isFinite(b) && b>=0) && (a===null || b===null || a<=b);
    if (!validRange(f.minSize,f.maxSize) || !validRange(f.minMinutes,f.maxMinutes) ||
      (f.uploadedFrom && f.uploadedTo && f.uploadedFrom>f.uploadedTo) ||
      (f.modifiedFrom && f.modifiedTo && f.modifiedFrom>f.modifiedTo)) {
      message.warning('请检查筛选范围，最小值不能大于最大值。');
      return;
    }
    emit('apply', f);
    emit('update:show',false);
  }
</script>
<template>
  <NEl v-if="show" class="border-b border-(--border-color) bg-(--card-color) px-4 py-3 max-h-[45vh] overflow-auto">
    <div class="flex items-center justify-between mb-2">
      <NText strong>文件筛选</NText>
      <NButton size="small" quaternary @click="emit('update:show',false)">关闭</NButton>
    </div>
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-x-6 gap-y-3">
      <div>
        <NText depth="3">文件类型（多选，未选为全部）</NText>
        <NCheckboxGroup v-model:value="draft.kinds">
          <NSpace size="small"><NCheckbox v-for="k in kindOptions" :key="k.value" :value="k.value" :label="k.label" /></NSpace>
        </NCheckboxGroup>
      </div>
      <div>
        <NText depth="3">文件大小</NText>
        <div class="flex items-center gap-2">
          <NInputNumber v-model:value="draft.minSize" :min="0" placeholder="最小值" clearable size="small" class="flex-1"/>
          <span>至</span>
          <NInputNumber v-model:value="draft.maxSize" :min="0" placeholder="最大值" clearable size="small" class="flex-1"/>
          <NSelect v-model:value="draft.sizeUnit" :options="units" size="small" class="w-24!"/>
        </div>
      </div>
      <div>
        <NText depth="3">文件名称</NText>
        <div class="flex gap-2">
          <NInput v-model:value="draft.include" placeholder="包含关键词（空格分隔）" clearable size="small"/>
          <NInput v-model:value="draft.exclude" placeholder="排除关键词" clearable size="small"/>
        </div>
      </div>
      <div>
        <NText depth="3">文件后缀</NText>
        <NInput v-model:value="draft.suffixes" placeholder="例如 mp4, mkv, zip" clearable size="small"/>
      </div>
      <div>
        <NText depth="3">视频画质</NText>
        <NCheckboxGroup v-model:value="draft.qualities">
          <NSpace size="small"><NCheckbox v-for="q in qualityOptions" :key="q.value" :value="q.value" :label="q.label"/></NSpace>
        </NCheckboxGroup>
      </div>
      <div>
        <NText depth="3">音视频时长（分钟）</NText>
        <div class="flex items-center gap-2">
          <NInputNumber v-model:value="draft.minMinutes" :min="0" placeholder="最短" clearable size="small" class="flex-1"/>
          <span>至</span>
          <NInputNumber v-model:value="draft.maxMinutes" :min="0" placeholder="最长" clearable size="small" class="flex-1"/>
        </div>
      </div>
      <div>
        <NText depth="3">上传时间</NText>
        <div class="flex items-center gap-2">
          <input v-model="draft.uploadedFrom" type="date" class="flex-1 border border-(--border-color) rounded px-2 py-1 bg-transparent"/>
          <span>至</span>
          <input v-model="draft.uploadedTo" type="date" class="flex-1 border border-(--border-color) rounded px-2 py-1 bg-transparent"/>
        </div>
      </div>
      <div>
        <NText depth="3">修改时间</NText>
        <div class="flex items-center gap-2">
          <input v-model="draft.modifiedFrom" type="date" class="flex-1 border border-(--border-color) rounded px-2 py-1 bg-transparent"/>
          <span>至</span>
          <input v-model="draft.modifiedTo" type="date" class="flex-1 border border-(--border-color) rounded px-2 py-1 bg-transparent"/>
        </div>
      </div>
      <div>
        <NText depth="3">星标</NText>
        <NSelect v-model:value="draft.star" :options="stars" size="small"/>
      </div>
      <div>
        <NText depth="3">文件标签</NText>
        <NInput v-model:value="draft.label" placeholder="标签名称" clearable size="small"/>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-2 mt-3">
      <NCheckbox v-model:checked="draft.preferOfficial">优先使用115官方接口筛选</NCheckbox>
      <NCheckbox v-model:checked="draft.recursive">包含子文件夹（可能需要较多请求）</NCheckbox>
      <NCheckbox v-model:checked="draft.keepFolders" :disabled="draft.recursive">保留导航文件夹</NCheckbox>
      <div class="flex-1"/>
      <NButton size="small" @click="draft = emptyFilter()">重置</NButton>
      <NButton size="small" type="primary" @click="apply">应用筛选</NButton>
    </div>
    <NText v-if="filterSummary(draft).length" depth="3" class="text-xs">{{ filterSummary(draft).join(' · ') }}</NText>
    <div class="text-xs opacity-70 mt-1">官方接口优先处理单一类型、后缀或星标，其他条件由本地补充；多条件结果会再次核验。包含子目录或保留导航文件夹时采用完整目录扫描。大小条件不统计文件夹总大小。</div>
  </NEl>
</template>
