<script setup lang="ts">
  import { CloseOutlined } from '@vicons/antd';
  import { emptyFilter, normalizeFilter, mergeFilterDraft, clearFilterConditions, kindOptions, type FileFilter, type FilterPreset } from '../../fileFilter';
  const props=defineProps<{modelValue:FileFilter;show:boolean;loading:boolean;presets:FilterPreset[]}>();
  const emit=defineEmits<{'update:show':[boolean];apply:[FileFilter];savePreset:[name:string,filter:FileFilter];deletePreset:[id:string]}>();
  const draft=ref<FileFilter>(emptyFilter());
  let previous=normalizeFilter(props.modelValue);
  const message=useMessage();
  const presetName=ref('');
  const presetId=ref<string|null>(null);
  const expanded=ref<string[]>([]);
  const qualityOptions=[{label:'标清',value:1},{label:'高清',value:2},{label:'超清',value:3},{label:'1080P',value:4},{label:'4K',value:5},{label:'原画',value:100}];
  const units=[{label:'MB',value:'MB'},{label:'GB',value:'GB'}];
  const stars=[{label:'全部',value:'all'},{label:'已星标',value:'yes'},{label:'未星标',value:'no'}];
  const sizeShortcuts=[{label:'≥ 1 GB',min:1,max:null},{label:'≥ 2 GB',min:2,max:null},{label:'≥ 5 GB',min:5,max:null},{label:'≥ 10 GB',min:10,max:null}];
  const dirty=computed(()=>JSON.stringify(normalizeFilter(draft.value))!==JSON.stringify(normalizeFilter(props.modelValue)));
  function expandActive(f:FileFilter){
    expanded.value=[
      ...(f.kinds.length?['kind']:[]),...(f.suffixes?['suffix']:[]),
      ...(f.minMinutes!==null||f.maxMinutes!==null?['duration']:[]),
      ...(f.uploadedFrom||f.uploadedTo||f.modifiedFrom||f.modifiedTo?['dates']:[]),
      ...(f.star!=='all'||f.label||f.officialLabelId?['metadata']:[]),...(f.officialDateFrom||f.officialDateTo?['officialDates']:[]),...(f.recursive||f.keepFolders||!f.preferOfficial?['advanced']:[])
    ];
  }
  watch(()=>props.show,show=>{if(show){previous=normalizeFilter(props.modelValue);draft.value=normalizeFilter(previous);expandActive(previous);presetId.value=null;presetName.value='';}},{immediate:true});
  watch(()=>props.modelValue,value=>{
    const next=normalizeFilter(value);
    if(props.show)draft.value=mergeFilterDraft(draft.value,previous,next);
    previous=next;
  },{deep:true});
  function validated():FileFilter|null{
    const f=normalizeFilter(draft.value);
    const valid=(a:number|null,b:number|null)=>a===null||b===null||a<=b;
    if(!valid(f.minSize,f.maxSize)||!valid(f.minMinutes,f.maxMinutes)||(f.uploadedFrom&&f.uploadedTo&&f.uploadedFrom>f.uploadedTo)||(f.modifiedFrom&&f.modifiedTo&&f.modifiedFrom>f.modifiedTo)||(f.officialDateFrom&&f.officialDateTo&&f.officialDateFrom>f.officialDateTo)){
      message.warning('最小值或起始日期不能大于最大值或结束日期');return null;
    }
    if(f.officialLabelId&&!/^\d+$/.test(f.officialLabelId)){message.warning('官方标签 ID 必须为数字');return null;}
    return f;
  }
  function apply(){const f=validated();if(!f)return;emit('apply',f);emit('update:show',false);}
  function usePreset(id:string|null){presetId.value=id;const p=props.presets.find(x=>x.id===id);if(p){draft.value=normalizeFilter(p.filter);expandActive(draft.value);}}
  function savePreset(){const f=validated();const name=presetName.value.trim();if(!f)return;if(!name){message.warning('请输入预设名称');return;}emit('savePreset',name,f);presetName.value='';}
  function chooseSize(min:number,max:number|null){draft.value.sizeUnit='GB';draft.value.minSize=min;draft.value.maxSize=max;}
</script>

<template>
  <NEl v-if="show" class="flex flex-col shrink-0 w-[360px] max-w-[45%] min-h-0 border-l border-(--border-color) bg-(--card-color)">
    <div class="flex items-center justify-between px-3 py-2 border-b border-(--border-color) shrink-0">
      <NText strong>高级筛选</NText>
      <NButton quaternary circle size="small" aria-label="关闭高级筛选" @click="emit('update:show',false)"><template #icon><NIcon><CloseOutlined/></NIcon></template></NButton>
    </div>
    <NScrollbar class="flex-1 min-h-0" content-class="p-3">
      <div class="flex flex-col gap-4">
        <section class="flex flex-col gap-2">
          <NText strong>文件大小</NText>
          <div class="flex items-center gap-1">
            <NInputNumber v-model:value="draft.minSize" :min="0" :show-button="false" placeholder="最小值" clearable size="small" class="flex-1 min-w-0"/>
            <NText depth="3">至</NText>
            <NInputNumber v-model:value="draft.maxSize" :min="0" :show-button="false" placeholder="最大值" clearable size="small" class="flex-1 min-w-0"/>
            <NSelect v-model:value="draft.sizeUnit" :options="units" size="small" class="w-18! shrink-0"/>
          </div>
          <div class="flex flex-wrap gap-1">
            <NButton v-for="s in sizeShortcuts" :key="s.label" size="tiny" :type="draft.sizeUnit==='GB'&&draft.minSize===s.min&&draft.maxSize===s.max?'primary':'default'" secondary @click="chooseSize(s.min,s.max)">{{s.label}}</NButton>
          </div>
        </section>
        <section class="flex flex-col gap-2">
          <NText strong>文件名称</NText>
          <NInput v-model:value="draft.include" placeholder="包含关键词（空格分隔）" clearable size="small"/>
          <NInput v-model:value="draft.exclude" placeholder="排除关键词" clearable size="small"/>
        </section>
        <section class="flex flex-col gap-2">
          <NText strong>视频画质</NText>
          <NCheckboxGroup v-model:value="draft.qualities">
            <div class="grid grid-cols-3 gap-x-1 gap-y-2"><NCheckbox v-for="q in qualityOptions" :key="q.value" :value="q.value" :label="q.label"/></div>
          </NCheckboxGroup>
        </section>
        <NCollapse v-model:expanded-names="expanded">
          <NCollapseItem title="文件类型（多选）" name="kind">
            <NCheckboxGroup v-model:value="draft.kinds"><div class="grid grid-cols-3 gap-2"><NCheckbox v-for="k in kindOptions" :key="k.value" :value="k.value" :label="k.label"/></div></NCheckboxGroup>
          </NCollapseItem>
          <NCollapseItem title="文件后缀" name="suffix"><NInput v-model:value="draft.suffixes" placeholder="mp4, mkv, zip" clearable size="small"/></NCollapseItem>
          <NCollapseItem title="音视频时长（分钟）" name="duration">
            <div class="flex items-center gap-2"><NInputNumber v-model:value="draft.minMinutes" :min="0" :show-button="false" placeholder="最短" clearable size="small" class="flex-1 min-w-0"/><span>至</span><NInputNumber v-model:value="draft.maxMinutes" :min="0" :show-button="false" placeholder="最长" clearable size="small" class="flex-1 min-w-0"/></div>
          </NCollapseItem>
          <NCollapseItem title="上传与修改日期" name="dates">
            <div class="flex flex-col gap-2 text-sm">
              <NText depth="3">上传时间</NText>
              <input v-model="draft.uploadedFrom" aria-label="上传起始日期" type="date" class="border border-(--border-color) rounded px-2 py-1 bg-transparent"/>
              <input v-model="draft.uploadedTo" aria-label="上传结束日期" type="date" class="border border-(--border-color) rounded px-2 py-1 bg-transparent"/>
              <NText depth="3">修改时间</NText>
              <input v-model="draft.modifiedFrom" aria-label="修改起始日期" type="date" class="border border-(--border-color) rounded px-2 py-1 bg-transparent"/>
              <input v-model="draft.modifiedTo" aria-label="修改结束日期" type="date" class="border border-(--border-color) rounded px-2 py-1 bg-transparent"/>
            </div>
          </NCollapseItem>
          <NCollapseItem title="星标与标签" name="metadata">
            <div class="flex flex-col gap-2"><NSelect v-model:value="draft.star" :options="stars" size="small"/><NInput v-model:value="draft.label" placeholder="文件标签名称（本地匹配）" clearable size="small"/><NInput v-model:value="draft.officialLabelId" placeholder="官方标签 ID（可选）" clearable size="small"/><NText depth="3" class="text-xs">标签 ID 由115搜索接口处理；名称条件仍可组合。</NText></div>
          </NCollapseItem>
          <NCollapseItem title="官方搜索日期" name="officialDates">
            <div class="flex flex-col gap-2"><input v-model="draft.officialDateFrom" type="date" aria-label="官方搜索起始日期" class="border border-(--border-color) rounded px-2 py-1 bg-transparent"/><input v-model="draft.officialDateTo" type="date" aria-label="官方搜索结束日期" class="border border-(--border-color) rounded px-2 py-1 bg-transparent"/><NText depth="3" class="text-xs">日期以115搜索接口定义为准，不等同于单独的上传或修改时间。</NText></div>
          </NCollapseItem>
          <NCollapseItem title="高级选项" name="advanced">
            <div class="flex flex-col gap-2"><NCheckbox v-model:checked="draft.preferOfficial">优先使用115官方接口</NCheckbox><NCheckbox v-model:checked="draft.recursive">包含子文件夹</NCheckbox><NCheckbox v-model:checked="draft.keepFolders" :disabled="draft.recursive">保留导航文件夹</NCheckbox><NText depth="3" class="text-xs">子目录使用官方递归列表；按需分页，大小与画质等条件直接过滤已加载数据。仅按大小筛选时默认保留文件夹。</NText></div>
          </NCollapseItem>
          <NCollapseItem title="筛选预设" name="presets">
            <div class="flex flex-col gap-2">
              <NSelect :value="presetId" :options="presets.map(p=>({label:p.name,value:p.id}))" placeholder="选择已保存预设" clearable size="small" @update:value="usePreset"/>
              <NButton v-if="presetId" size="tiny" quaternary type="error" @click="emit('deletePreset',presetId);presetId=null">删除选中预设</NButton>
              <div class="flex gap-1"><NInput v-model:value="presetName" placeholder="预设名称" size="small" maxlength="40"/><NButton size="small" @click="savePreset">保存</NButton></div>
              <NText depth="3" class="text-xs">保存当前编辑的条件；应用后才会刷新文件列表。</NText>
            </div>
          </NCollapseItem>
        </NCollapse>
      </div>
    </NScrollbar>
    <div class="shrink-0 border-t border-(--border-color) p-3 flex flex-col gap-2">
      <NText v-if="dirty" depth="3" class="text-xs">有未应用的修改</NText>
      <div class="flex items-center gap-2">
        <NButton size="small" @click="draft=clearFilterConditions(draft)">重置</NButton>
        <div class="flex-1"/>
        <NButton size="small" type="primary" @click="apply">应用筛选</NButton>
      </div>
    </div>
  </NEl>
</template>
