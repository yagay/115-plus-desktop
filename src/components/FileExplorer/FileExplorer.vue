<template>
  <NEl class="flex flex-col text-(--text-color-2)">
    <!-- 工具栏 -->
    <ExplorerToolbar
      v-if="toolbarActions.length > 0"
      v-model:search-keyword="searchKeyword"
      :show="toolbarActions"
      :enable-search="props.enableSearch"
      :filter-count="filterCount"
      :filter-open="filterOpen"
      @filter="filterOpen = !filterOpen"
      :view-mode="viewMode"
      :loading="loading"
      :has-selection="selectedItems.size > 0"
      :can-go-up="canGoUp"
      :is-searching="isSearching"
      @up="goUp"
      @refresh="handleRefresh"
      @toggle-view="toggleViewMode"
      @new-folder="newFolderModalShow = true"
      @upload-file="handleUploadFiles"
      @upload-folder="handleUploadFolder"
      @batch-download="handleBatchDownload"
      @batch-copy="handleBatchCopy"
      @batch-move="handleBatchMove"
      @batch-rename="handleBatchRename"
      @batch-delete="handleBatchDelete"
      @search="handleSearch"
    />

    <!-- 面包屑 -->
    <ExplorerBreadcrumb
      :path="path"
      :loading="loading"
      :favorited="currentFolderFavorited"
      :favorite-disabled="favoriteDisabled"
      :show-favorites="props.showFavorites"
      :favorites-open="!favoritesCollapsed"
      @navigate="handleToFolder"
      @toggle-favorite="toggleFavorite"
      @toggle-favorites="toggleFavoritesPanel"
    />

    <!-- Compact quick filters: independent from sort and advanced draft. -->
    <div v-if="props.enableFilter && !props.onlyFolder" class="flex items-center flex-wrap gap-1 px-3 py-1.5 border-b border-(--border-color) shrink-0">
      <NButton size="small" :type="filterConfig.kinds.length===0?'primary':'default'" :secondary="filterConfig.kinds.length===0" quaternary @click="chooseKind('all',$event)">全部</NButton>
      <NButton v-for="k in kindOptions" :key="k.value" size="small" :type="filterConfig.kinds.includes(k.value)?'primary':'default'" :secondary="filterConfig.kinds.includes(k.value)" quaternary :title="'Ctrl 或 Shift 点击多选'" @click="chooseKind(k.value,$event)">{{k.label}}</NButton>
      <div class="flex-1"/>
      <NDropdown :options="presetOptions" @select="handlePreset">
        <NButton size="small" quaternary>预设 ▾</NButton>
      </NDropdown>
      <NDropdown :options="sortMenuOptions" @select="handleSortMenu">
        <NButton size="small" quaternary :disabled="isSearching">排序：{{sortLabel}} ▾</NButton>
      </NDropdown>
      <NButton size="small" quaternary @click="openIndex">本地索引</NButton>
    </div>
    <div v-if="activeChips.length" class="flex items-center flex-wrap gap-1 px-3 py-1 border-b border-(--border-color) shrink-0">
      <NTag v-for="chip in activeChips" :key="chip.key" size="small" closable :title="chip.label" @close="applyFilter({...filterConfig,...chip.patch})"><span class="inline-block max-w-52 truncate align-bottom">{{chip.label}}</span></NTag>
      <NButton size="tiny" quaternary @click="applyFilter(clearFilterConditions(filterConfig))">清除全部</NButton>
    </div>

    <!-- 主区域 -->
    <div class="flex flex-1 overflow-hidden min-h-0">
      <ExplorerView
        :items="filteredItems"
        :empty-description="managedMode ? (filterScanning ? '正在读取一页数据' : filterNotice || (hasMoreResults ? '本批暂无匹配项，可加载更多' : '没有符合条件的文件')) : '当前文件夹为空'"
        :view-mode="viewMode"
        :loading="loading && !filterScanning"
        :selected-items="selectedItems"
        :sort-config="sortConfig"
        :show-checkbox="props.showCheckbox"
        :columns="props.columns"
        :sort-disabled="isSearching"
        :has-more="managedMode && hasMoreResults && !filterScanning && !filterNotice && (pagination.page || 1) >= totalPages"
        @load-more="loadMoreAtEnd"
        @click-item="handleItemClick"
        @dblclick-item="handleItemDblClick"
        @contextmenu-item="handleItemContextMenu"
        @contextmenu-bg="handleBgContextMenu"
        @sort="setSort"
        @clear-selection="clearSelection"
        @check-item="handleCheckItem"
        @toggle-select-all="handleToggleSelectAll"
      />
      <ExplorerFilter v-if="props.enableFilter && !props.onlyFolder" v-model:show="filterOpen" :model-value="filterConfig" :loading="loading" :presets="filterPresets" @apply="applyFilter" @save-preset="saveFilterPreset" @delete-preset="deleteFilterPreset"/>
      <ExplorerFavorites
        v-if="props.showFavorites && !filterOpen"
        v-model:collapsed="favoritesCollapsed"
        :current-cid="params.cid || '0'"
        @navigate="handleNavigateToFavorite"
      />
    </div>

    <!-- 状态栏 -->
    <ExplorerStatusbar
      :total-count="pagination.itemCount || 0"
      :selected-count="selectedItems.size"
      :current-page="pagination.page || 1"
      :total-pages="totalPages"
      :page-size="pagination.pageSize || 50"
      @update:current-page="handlePageChange"
      @update:page-size="handlePageSizeChange"
    >
      <template #extra>
        <div v-if="managedMode" class="flex items-center gap-1 flex-wrap text-xs">
          <span v-if="filterScanning">正在读取下一批 · 已读取 {{scanCount}} 项<span v-if="scanExpected!==null"> / {{scanExpected}}</span></span>
          <span v-else-if="filterResultCount!==null">已加载匹配 {{filterResultCount}} / {{filterSourceCount}} 项<span v-if="filterPartial">（尚有未加载数据 · {{scanPages}} 批）</span></span>
          <NText v-if="filterEngine" :type="filterEngine==='fallback'?'warning':'default'" depth="3">{{filterEngine==='official'?'官方接口＋本地核验':filterEngine==='fallback'?'已回退本地筛选':'本地筛选'}}</NText>
          <NButton v-if="filterScanning" size="tiny" quaternary @click="cancelFilterScan">停止</NButton>
          <NText v-if="filterNotice" type="warning">{{filterNotice}}</NText>
          <NButton v-if="hasMoreResults" size="small" secondary :loading="filterScanning" @click="loadMoreAtEnd">加载更多</NButton>
          <NButton v-if="filterNotice && !filterScanning && filterConfig.preferOfficial" size="tiny" quaternary @click="switchToLocalVerification">本地核验</NButton>
        </div>
      </template>
    </ExplorerStatusbar>

    <NModal v-model:show="indexOpen" preset="card" title="本地目录索引" class="w-[520px] max-w-[90vw]" :mask-closable="!indexBusy">
      <div class="flex flex-col gap-3">
        <NCheckbox v-model:checked="indexRecursive" :disabled="indexBusy">包含子目录</NCheckbox>
        <div class="flex flex-wrap gap-2">
          <NButton size="small" type="primary" :disabled="loading || indexBusy" @click="buildIndex">建立／更新索引</NButton>
          <NButton v-if="indexBusy" size="small" @click="cancelIndex">取消扫描</NButton>
          <NButton size="small" :disabled="indexBusy" @click="readIndex">查看统计</NButton>
          <NButton size="small" :disabled="indexBusy" type="error" quaternary @click="clearIndex">清除本账号本地索引</NButton>
        </div>
        <NText v-if="indexBusy" depth="3">已扫描 {{indexProgress}} 项</NText>
        <NText v-else-if="indexReport" depth="3">{{indexReport.folders}} 个文件夹 · {{indexReport.files}} 个文件 · {{(indexReport.bytes/1073741824).toFixed(2)}} GB · SHA1 重复组 {{indexReport.duplicateGroups}}<span v-if="indexReport.emptyFolders!==null"> · 空文件夹 {{indexReport.emptyFolders}}</span> · {{new Date(indexReport.updatedAt*1000).toLocaleString()}}</NText>
        <NText v-else depth="3">尚未建立当前目录索引。</NText>
        <NText depth="3" class="text-xs">索引仅保存在本机，手动更新；不会删除115云端文件。</NText>
      </div>
    </NModal>

    <!-- 右键菜单 -->
    <ExplorerContextMenu
      v-if="contextMenuActions.length > 0"
      :visible="contextMenuState.visible"
      :x="contextMenuState.x"
      :y="contextMenuState.y"
      :target-item="contextMenuState.targetItem"
      :selected-count="selectedItems.size"
      :show="contextMenuActions"
      @close="closeContextMenu"
      @open="handleOpen"
      @reload="handleRefresh"
      @download="handleDownload"
      @upload-file="handleUploadFiles"
      @copy="handleContextCopy"
      @move="handleContextMove"
      @rename="renameModalShow = true"
      @batch-rename="handleBatchRename"
      @detail="handleDetail"
      @delete="handleContextDelete"
    />

    <!-- 弹窗 -->
    <DetailModal v-model:show="detailModalShow" :file-detail-data />
    <FolderModal
      v-model:show="folderModalShow"
      :type="folderModalType"
      :ids
      @success="() => getFileList()"
    />
    <RenameModal
      v-model:show="renameModalShow"
      :file-id="contextMenuState.targetItem?.fid || ''"
      :file-name="contextMenuState.targetItem?.fn || ''"
      @success="() => getFileList()"
    />
    <BatchRenameModal
      v-model:show="batchRenameModalShow"
      :files="batchRenameFiles"
      @success="() => getFileList()"
    />
    <NewFolderModal
      v-model:show="newFolderModalShow"
      :pid="params.cid || '0'"
      @success="() => getFileList()"
    />
  </NEl>
</template>

<script setup lang="ts">
  import ExplorerFilter from './components/ExplorerFilter/ExplorerFilter.vue';
  import { recordDiagnostic } from '@/utils/diagnostics';
  import { appendPage, createLane, DirectoryCache, sourceIdentity, canonicalQuery, errorCode, cooldownMs, type PagingLane } from './directoryPagingCoordinator';
  import { guardedDirectoryRequest } from './directoryRequestGuard';
  import { emptyFilter, normalizeFilter, activeFilterCount, filterChips, quickKindFilter, clearFilterConditions, kindOptions, matchesDisplayFile, sortFiltered, seededShuffle, planOfficialFilters, planOfficialSearch, requiresOfficialSearch, searchNeedsMetadata, fileKind, type FileFilter, type FileKind, type FilterPreset } from './fileFilter';
  import type { PaginationProps } from 'naive-ui';
  import { fileDetail, fileList, fileSearch, deleteFile } from '@/api/file';
  import type {
    FileDetail,
    FileListRequestParams,
    FileSearchRequestParams,
    MyFile,
    Path,
    SearchFile,
    SortField,
  } from '@/api/types/file';
  import type { ViewMode, SortConfig, ToolbarAction, ContextMenuAction, ListColumn } from './types';
  import { useExplorerShortcuts } from '@/composables/useExplorerShortcuts';
  import { useModalQuerySync } from '@/composables/useModalQuerySync';
  import { useSettingStore } from '@/store/setting';
  import { useUserStore } from '@/store/user';

  const dialog = useDialog();
  const message = useMessage();
  const settingStore = useSettingStore();
  const userStore = useUserStore();

  const allToolbarActions: ToolbarAction[] = [
    'up',
    'refresh',
    'newFolder',
    'upload',
    'download',
    'copy',
    'move',
    'rename',
    'delete',
    'viewToggle',
  ];

  const allContextMenuActions: ContextMenuAction[] = [
    'open',
    'reload',
    'download',
    'uploadFile',
    'copy',
    'move',
    'rename',
    'batchRename',
    'detail',
    'delete',
    'toggleFavorite',
  ];

  const props = withDefaults(
    defineProps<{
      showCheckbox?: boolean;
      onlyFolder?: boolean;
      toolbar?: boolean | ToolbarAction[];
      contextMenu?: boolean | ContextMenuAction[];
      columns?: ListColumn[];
      enableSearch?: boolean;
      enableFilter?: boolean;
      showFavorites?: boolean;
      /** 目录导航委托给外部处理（主页会写入路由，由 URL 变化驱动加载），默认直接本地跳转 */
      deferNavigation?: boolean;
    }>(),
    {
      showCheckbox: true,
      onlyFolder: false,
      toolbar: true,
      contextMenu: true,
      columns: () => ['size', 'type', 'createTime', 'modifyTime'],
      enableSearch: false,
      enableFilter: false,
      showFavorites: true,
      deferNavigation: false,
    },
  );

  const toolbarActions = computed(() => {
    if (props.toolbar === false) return [];
    const actions = props.toolbar === true ? allToolbarActions : props.toolbar;
    return props.enableFilter && !props.onlyFolder ? [...actions, 'filter' as const] : actions;
  });

  const contextMenuActions = computed(() => {
    if (props.contextMenu === false) return [];
    if (props.contextMenu === true) return allContextMenuActions;
    return props.contextMenu;
  });

  const emit = defineEmits<{
    download: [file: MyFile];
    'batch-download': [files: MyFile[]];
    'upload-file': [];
    'upload-folder': [];
    'open-file': [file: MyFile];
    'navigate-request': [cid: string];
  }>();

  const cid = defineModel<string>('cid', { default: '0' });
  const viewMode = defineModel<ViewMode>('viewMode', { default: 'list' });
  const sortConfig = defineModel<SortConfig>('sortConfig', {
    default: () => ({ field: 'user_utime', direction: 'desc' }),
  });
  const persistedFilter = defineModel<FileFilter>('filterConfig', { default: emptyFilter });
  // defineModel is controlled by the parent: updates are reflected on the next render.
  // Commit synchronously to a local ref before computing scan mode or cache keys.
  const filterConfig = ref<FileFilter>(normalizeFilter(persistedFilter.value));
  const filterOpen = ref(false);
  const activeChips=computed(()=>props.enableFilter && !props.onlyFolder ? filterChips(filterConfig.value) : []);
  const filterPresets=computed(()=>Array.isArray(userStore.homeFilterPresets)?userStore.homeFilterPresets:[]);
  const presetOptions=computed(()=>[...filterPresets.value.map(p=>({label:p.name,key:'preset:'+p.id})),{label:'管理／保存预设',key:'manage'}]);
  const filterCount = computed(() => props.enableFilter && !props.onlyFolder ? activeFilterCount(filterConfig.value) : 0);
  const filterScanning = ref(false);
  const filterPartial=ref(false);
  const scanPages=ref(0);
  const scanExpected=ref<number|null>(null);
  const scanCount = ref(0);
  const hasMoreResults=ref(false);
  const filterNotice = ref('');
  const filterResultCount=ref<number|null>(null);
  const filterSourceCount=ref<number|null>(null);
  const filterEngine=ref<'official'|'local'|'fallback'|null>(null);

  const filteredCache = shallowRef<MyFile[] | null>(null);
  type ListQuery=FileListRequestParams;
  type SearchQuery=Omit<FileSearchRequestParams,'cid'|'offset'|'limit'>;
  type FilterSession={key:string;account:string;root:string;recursive:boolean;lanes:PagingLane<ListQuery>[];search:PagingLane<SearchQuery>|null;hydrate:boolean;raw:Map<string,MyFile>;candidates:Map<string,MyFile>;path:Path[];at:number;pages:number;round:number;engine:'official'|'local';requiredSearch:boolean};
  const directoryCache=new DirectoryCache<FilterSession>(5,120000);
  let currentSession:FilterSession|null=null;
  const randomSort=ref(false);
  const sortNames:Record<SortField,string>={file_name:'文件名称',file_size:'文件大小',user_ptime:'上传时间',user_utime:'修改时间',file_type:'文件类型'};
  const sortLabel=computed(()=>randomSort.value?'随机':settingStore.generalSetting.customOrder===0?'记忆排序':sortNames[sortConfig.value.field]+(sortConfig.value.direction==='asc'?' ↑':' ↓'));
  const sortMenuOptions=computed(()=>[
    ...Object.entries(sortNames).map(([key,label])=>({label,key:'field:'+key,disabled:settingStore.generalSetting.customOrder===0})),
    {label:'升序',key:'asc',disabled:settingStore.generalSetting.customOrder===0}, {label:'降序',key:'desc',disabled:settingStore.generalSetting.customOrder===0},
    {label:'随机排序',key:'random'}, {label:'重新随机',key:'reshuffle',disabled:!randomSort.value}, {label:'恢复正常排序',key:'normal',disabled:!randomSort.value}
  ]);
  let shuffleSeed=Date.now();
  const localMode=computed(()=>!!filterCount.value||randomSort.value);
  // Main browser uses one incremental source even without active filters, so applying a
  // local-only condition reuses the already loaded page. Folder-picker keeps native paging.
  const managedMode=computed(()=>props.enableFilter&&!props.onlyFolder&&!isSearching.value);
  let activeListRequest:{abort:()=>void}|null=null;
  function cancelListRequest(){const previous=activeListRequest;activeListRequest=null;try{previous?.abort();}catch{}}
  function makeSession():FilterSession{
    const config=normalizeFilter(filterConfig.value),root=normalizeCid(params.cid),account=String(userStore.userInfo?.user_id||'');
    const order={custom_order:settingStore.generalSetting.customOrder,o:params.o,asc:params.asc};
    const plans=planOfficialFilters(config);
    const search=planOfficialSearch(config),hydrate=!!search&&searchNeedsMetadata(config);
    const queries=(!search||hydrate)?plans.map(p=>({...order,...p.query,cid:root})):[];
    const key=sourceIdentity(account,root,order,queries,search,hydrate);
    return {key,account,root,recursive:config.recursive,lanes:queries.map(q=>createLane(canonicalQuery(q),q)),search:search?createLane(canonicalQuery(search),search):null,hydrate,raw:new Map(),candidates:new Map(),path:[],at:Date.now(),pages:0,round:0,engine:search||plans.some(p=>p.code)||config.recursive?'official':'local',requiredSearch:requiresOfficialSearch(config)};
  }
  async function requestList(query:FileListRequestParams){
    const request=guardedDirectoryRequest(String(userStore.userInfo?.user_id||''),'list:'+canonicalQuery(query),()=>fileList(query));
    activeListRequest=request;
    try{return await request.promise;}finally{if(activeListRequest===request)activeListRequest=null;}
  }
  async function requestSearch(query:FileSearchRequestParams){
    const request=guardedDirectoryRequest(String(userStore.userInfo?.user_id||''),'search:'+canonicalQuery(query),()=>fileSearch(query));
    activeListRequest=request;
    try{return await request.promise;}finally{if(activeListRequest===request)activeListRequest=null;}
  }
  function applySnapshot(items: MyFile[],complete=true) {
    const config = filterConfig.value;
    filterSourceCount.value=items.length;
    const matches=items.filter(item=>matchesDisplayFile(item,config));
    filteredCache.value = randomSort.value ? seededShuffle(matches,shuffleSeed) : settingStore.generalSetting.customOrder !== 0
      ? sortFiltered(matches,sortConfig.value.field,sortConfig.value.direction==='asc',settingStore.generalSetting.customOrder!==2)
      : matches;
    filterResultCount.value=matches.length;
    if(complete||localMode.value){recordDiagnostic('filter_source_count',items.length);recordDiagnostic('filter_result_count',matches.length);}
    showFilteredPage(complete);
  }
  let requestVersion = 0;
  const indexOpen=ref(false);
  const indexRecursive=ref(false);
  const indexBusy=ref(false);
  const indexProgress=ref(0);
  type IndexReport={files:number;folders:number;bytes:number;duplicateGroups:number;emptyFolders:number|null;updatedAt:number};
  const indexReport=ref<IndexReport|null>(null);
  let indexVersion=0;
  let indexRequest:ReturnType<typeof fileList>|null=null;
  function cancelIndex(){indexVersion++;indexRequest?.abort();indexRequest=null;indexBusy.value=false;}
  async function readIndex(){
    const account=userStore.userInfo?.user_id;if(!account)return;
    const root=normalizeCid(params.cid),recursive=indexRecursive.value,version=indexVersion;
    try {const result=await invoke<IndexReport|null>('directory_index_report',{account:String(account),root,recursive});if(version===indexVersion)indexReport.value=result;}
    catch {message.warning('无法读取本地索引');}
  }
  async function buildIndex(){
    const account=userStore.userInfo?.user_id;if(!account){message.warning('请先登录');return;}
    const version=++indexVersion,root=normalizeCid(params.cid),recursive=indexRecursive.value;
    indexBusy.value=true;indexProgress.value=0;indexReport.value=null;
    const items=new Map<string,{id:string;parent:string;name:string;folder:boolean;size:number;sha1:string}>();
    const queue=[root],visited=new Set<string>();
    try {
      for(let i=0;i<queue.length;i++){
        const folder=queue[i]!;if(visited.has(folder))continue;visited.add(folder);
        let offset=0;const seen=new Set<string>();
        while(version===indexVersion){
          const method=fileList({cid:folder,show_dir:1,cur:1,limit:1000,offset});indexRequest=method;
          const res=await method;if(version!==indexVersion)return;
          let added=0;
          for(const f of res.data){if(seen.has(f.fid))continue;seen.add(f.fid);added++;
            const isFolder=String(f.fc)==='0';if(isFolder&&recursive)queue.push(f.fid);
            items.set(f.fid,{id:String(f.fid),parent:folder,name:f.fn,folder:isFolder,size:Math.max(0,Math.floor(Number(f.fs)||0)),sha1:f.sha1||''});
          }
          indexProgress.value=items.size;if(items.size>250000)throw new Error('索引数量超过安全上限');
          offset+=res.data.length;if(offset>=Number(res.count))break;
          if(!added||!res.data.length)throw new Error('分页异常');
        }
        if(version!==indexVersion)return;
      }
      const report=await invoke<IndexReport>('directory_index_replace',{account:String(account),root,recursive,items:[...items.values()]});
      if(version===indexVersion){indexReport.value=report;message.success('本地索引已更新');}
    }catch{if(version===indexVersion)message.error('索引未完成，原有索引未主动清除');}
    finally{if(version===indexVersion){indexBusy.value=false;indexRequest=null;}}
  }
  function clearIndex(){const account=userStore.userInfo?.user_id;if(!account)return;dialog.warning({title:'清除本账号本地索引？',content:'只清除本机索引，不删除115云端文件。',positiveText:'清除',negativeText:'取消',onPositiveClick:async()=>{await invoke('directory_index_clear',{account:String(account)});indexReport.value=null;}});}
  watch(()=>[cid.value,indexRecursive.value,userStore.userInfo?.user_id],()=>{cancelIndex();indexReport.value=null;if(indexOpen.value)void readIndex();});
  watch(indexOpen,open=>{if(!open&&indexBusy.value)cancelIndex();});
  onUnmounted(() => { requestVersion++; cancelListRequest(); cancelIndex(); currentSession=null;directoryCache.clear(); });

  // 收藏夹面板状态由使用方各自持有（主页 / 弹窗），避免同屏多个实例共享同一份状态互相干扰
  const favoritesCollapsed = defineModel<boolean>('favoritesCollapsed', { default: true });

  onMounted(() => {
    getFileList();
  });

  // ============ 状态 ============

  const loading = ref(false);
  const data = ref<MyFile[]>([]);
  const path = ref<Path[]>([]);
  const selectedItems = ref<Set<string>>(new Set());
  const lastClickedId = ref<string | null>(null);
  const forderTemp = ref(new Map<string, number>());

  // 搜索状态
  const searchKeyword = ref('');
  const isSearching = ref(false);

  // 搜索关键词变化时，清空则退出搜索
  watch(searchKeyword, (val) => {
    if (!val && isSearching.value) {
      exitSearchMode();
      getFileList();
    }
  });

  const pagination = reactive<PaginationProps>({
    page: 1,
    itemCount: 0,
    pageSize: 50,
  });

  const params = reactive<FileListRequestParams>({
    cid: cid.value,
    show_dir: 1,
    offset: 0,
    limit: pagination.pageSize,
    o: sortConfig.value.field,
    asc: sortConfig.value.direction === 'asc' ? 1 : 0,
    custom_order: settingStore.generalSetting.customOrder,
    nf: props.onlyFolder ? 1 : 0,
  });

  // 右键菜单
  const contextMenuState = ref({
    visible: false,
    x: 0,
    y: 0,
    targetItem: null as MyFile | null,
  });

  // 弹窗状态
  const detailModalShow = ref(false);
  const fileDetailData = ref<FileDetail | null>(null);
  const folderModalShow = ref(false);
  const folderModalType = ref<'copy' | 'move'>('copy');
  const renameModalShow = ref(false);
  const batchRenameModalShow = ref(false);
  const batchRenameFiles = ref<MyFile[]>([]);
  const newFolderModalShow = ref(false);
  const ids = ref('');

  // ============ 计算属性 ============

  const filteredItems = computed(() => data.value);
  // External persisted configuration changes (e.g. hydration) must refresh the active view.
  watch(persistedFilter,(value)=>{
    const next=normalizeFilter(value);
    if(JSON.stringify(next)===JSON.stringify(filterConfig.value))return;
    filterConfig.value=next;
    if(props.enableFilter && !props.onlyFolder){pagination.page=1;void getFileList(true);}
  },{deep:true});

  const totalPages = computed(() => Math.max(1,Math.ceil((pagination.itemCount||0)/(pagination.pageSize||50))));
  watch(()=>userStore.userInfo?.user_id,(next,previous)=>{
    if(next===previous)return;
    requestVersion++;cancelListRequest();currentSession=null;directoryCache.clear();
    data.value=[];filteredCache.value=null;clearSelection();hasMoreResults.value=false;filterScanning.value=false;loading.value=false;pagination.itemCount=0;
    if(next&&managedMode.value){pagination.page=1;void getFileList(false);}
  });

  const canGoUp = computed(() => params.cid !== '0');

  function goUp() {
    exitSearchMode();
    handleToFolder(path.value[path.value.length - 2]?.cid ?? '0');
  }

  // ============ 数据加载 ============

  /** 统一 cid 形式：接口根目录返回数字 0，空值同样按根目录处理，最终归一为字符串。 */
  const normalizeCid = (cid?: string | number) => String(cid || '0');

  function showFilteredPage(clear=true) {
    if (!filteredCache.value) return;
    const size = pagination.pageSize || 50;
    pagination.itemCount = filteredCache.value.length;
    pagination.page = Math.min(pagination.page || 1, Math.max(1, Math.ceil(filteredCache.value.length / size)));
    const offset = ((pagination.page || 1) - 1) * size;
    data.value = filteredCache.value.slice(offset, offset + size);
    if(clear){clearSelection();contextMenuState.value={visible:false,x:0,y:0,targetItem:null};}
  }

  function cancelFilterScan() {
    requestVersion++;
    cancelListRequest();
    recordDiagnostic('filter_cancel',scanCount.value);
    filterScanning.value = false;
    loading.value = false;
    filterPartial.value=true;
    filterNotice.value='已停止加载，保留已匹配结果。可继续加载。';
    hasMoreResults.value=!!currentSession&&!sessionDone(currentSession);
  }

  function toggleRandomSort(){randomSort.value=!randomSort.value;shuffleSeed=Date.now();pagination.page=1;void getFileList(true);}
  function chooseKind(kind:FileKind|'all',event:MouseEvent){applyFilter(quickKindFilter(filterConfig.value,kind,event.ctrlKey||event.metaKey||event.shiftKey));}
  function handlePreset(key:string){if(key==='manage'){filterOpen.value=true;return;}const preset=filterPresets.value.find(p=>'preset:'+p.id===key);if(preset)applyFilter(preset.filter);}
  function saveFilterPreset(name:string,filter:FileFilter){const current=filterPresets.value;const existing=current.find(p=>p.name===name);const preset:FilterPreset={id:existing?.id||crypto.randomUUID(),name,filter:normalizeFilter(filter)};if(existing){dialog.warning({title:'覆盖同名预设？',content:name,positiveText:'覆盖',negativeText:'取消',onPositiveClick:()=>{userStore.homeFilterPresets=filterPresets.value.map(p=>p.id===preset.id?preset:p);message.success('预设已更新');}});}else if(current.length>=30){message.warning('最多保存30个筛选预设');}else{userStore.homeFilterPresets=[...current,preset];message.success('预设已保存');}}
  function deleteFilterPreset(id:string){dialog.warning({title:'删除此筛选预设？',content:'不会删除任何网盘文件。',positiveText:'删除',negativeText:'取消',onPositiveClick:()=>{userStore.homeFilterPresets=filterPresets.value.filter(p=>p.id!==id);}});}
  function openIndex(){indexOpen.value=true;void readIndex();}
  function handleSortMenu(key:string){if(key==='random'){if(!randomSort.value)toggleRandomSort();return;}if(key==='reshuffle'){reshuffle();return;}if(key==='normal'){if(randomSort.value)toggleRandomSort();return;}if(key==='asc'||key==='desc'){setSort(sortConfig.value.field,key);return;}if(key.startsWith('field:')){const field=key.slice(6) as SortField;if(field in sortNames)setSort(field,sortConfig.value.field===field?sortConfig.value.direction:'asc');}}
  function reshuffle(){shuffleSeed=Date.now();if(filteredCache.value){filteredCache.value=seededShuffle(filteredCache.value,shuffleSeed);pagination.page=1;showFilteredPage();}else if(randomSort.value)void getFileList(true);}
  function applyFilter(value: FileFilter) {
    const next=normalizeFilter(value);
    filterConfig.value=next;
    persistedFilter.value=normalizeFilter(next);
    recordDiagnostic('filter_apply',activeFilterCount(next));
    if(isSearching.value)exitSearchMode();
    pagination.page = 1;
    clearSelection();
    contextMenuState.value = { visible:false,x:0,y:0,targetItem:null };
    void getFileList(true);
  }

  function sessionDone(s:FilterSession){return (!s.search||s.search.done)&&s.lanes.every(l=>l.done);}
  function publishSession(s:FilterSession){
    const rows=s.search?(s.hydrate?[...s.raw.values()].filter(item=>s.candidates.has(String(item.fid))):[...s.candidates.values()]):[...s.raw.values()];
    filterEngine.value=s.engine;filterPartial.value=!sessionDone(s);hasMoreResults.value=!sessionDone(s);
    scanPages.value=s.pages;scanCount.value=s.raw.size||s.candidates.size;
    scanExpected.value=s.search?s.search.total:s.lanes.length===1?s.lanes[0]!.total:null;
    if(s.path.length)path.value=s.path;
    applySnapshot(rows,sessionDone(s));
  }
  async function loadNextFilterPage(requestedPage?:number){
    const s=currentSession;if(!s||filterScanning.value||!managedMode.value||sessionDone(s))return;
    const version=++requestVersion;
    filterScanning.value=true;filterNotice.value='';loading.value=false;
    const live=()=>version===requestVersion&&currentSession===s&&managedMode.value;
    const started=Date.now();
    try{
      // One page per action. For multiple types/suffixes rotate branches, rather than
      // exhausting an entire category before showing the next one.
      const choices=[...(s.search&&!s.search.done?[{search:true,lane:s.search} as const]:[]),...s.lanes.filter(l=>!l.done).map(l=>({search:false,lane:l} as const))];
      const choice=choices[s.round%choices.length];if(!choice)return;
      if(s.raw.size+s.candidates.size>=250000)throw new Error('memory limit');
      if(choice.search){
        const lane=choice.lane;
        if(lane.offset>=10000)throw new Error('search offset cap');
        const res=await requestSearch({...lane.query,cid:s.root,offset:lane.offset,limit:Math.min(200,10000-lane.offset)});
        if(!live())return;
        const rows=res.data.map(searchFileToMyFile);
        // Physical offset includes every raw row, even rows excluded from current scope.
        appendPage(lane,{items:rows,count:Number(res.count),offset:res.offset===undefined?undefined:Number(res.offset)},s.candidates,10000);
        if(!s.recursive)for(const [id,item] of s.candidates){if(String(item.pid)!==s.root)s.candidates.delete(id);}
        recordDiagnostic('filter_page_count',rows.length);
      }else{
        const lane=choice.lane,res=await requestList({...lane.query,offset:lane.offset,limit:200});
        if(!live())return;
        if(s.recursive&&res.cur!==undefined&&Number(res.cur)!==0)throw new Error('recursive scope rejected');
        if(lane.offset===0&&Array.isArray(res.path)&&res.path.length)s.path=res.path.map(p=>({...p,cid:normalizeCid(p.cid)}));
        if(settingStore.generalSetting.customOrder===0&&res.order)sortConfig.value={field:res.order,direction:Number(res.is_asc)===1?'asc':'desc'};
        appendPage(lane,{items:res.data,count:Number(res.count),offset:res.offset===undefined?undefined:Number(res.offset)},s.raw);
        recordDiagnostic('filter_page_count',res.data.length);
      }
      if(!live())return;
      s.pages++;s.round++;s.at=Date.now();
      if(s.raw.size+s.candidates.size<=50000)directoryCache.put(s.key,s);
      publishSession(s);
      if(requestedPage!==undefined&&requestedPage<=Math.max(1,Math.ceil((filteredCache.value?.length||0)/(pagination.pageSize||50)))){pagination.page=requestedPage;showFilteredPage();}
      if(sessionDone(s))recordDiagnostic('filter_scan_complete',s.pages,'directory',Date.now()-started);
    }catch(error){
      if(!live())return;
      filterPartial.value=true;hasMoreResults.value=true;
      filterNotice.value=cooldownMs(errorCode(error))?'115暂时拒绝请求，请稍后继续。':s.requiredSearch?'官方标签或日期查询未完成，未忽略条件。':'本页读取失败，已保留结果；可继续或切换筛选方式。';
      recordDiagnostic('filter_scan_incomplete',s.pages,'directory',Date.now()-started);
    }finally{if(live()){filterScanning.value=false;loading.value=false;}}
  }
  function loadMoreAtEnd(){
    const atEnd=(pagination.page||1)>=totalPages.value;
    void loadNextFilterPage(atEnd?totalPages.value+1:undefined);
  }
  async function startManagedSession(reuseCache:boolean){
    const next=makeSession();
    if(reuseCache&&currentSession?.key===next.key){
      recordDiagnostic('filter_cache_hit',currentSession.raw.size||currentSession.candidates.size);
      publishSession(currentSession);loading.value=false;
      return; // Local-only edits must not restart or fetch another page.
    }
    requestVersion++;cancelListRequest();filterScanning.value=false;
    if(!reuseCache)directoryCache.clear();
    const cached=reuseCache?directoryCache.get(next.key):undefined;
    currentSession=cached||next;
    filterNotice.value='';filterResultCount.value=null;filterSourceCount.value=null;
    clearSelection();contextMenuState.value={visible:false,x:0,y:0,targetItem:null};pagination.page=1;
    if(!cached){data.value=[];filteredCache.value=null;pagination.itemCount=0;}
    recordDiagnostic(cached?'filter_cache_hit':'filter_scan_start',cached?(cached.raw.size||cached.candidates.size):activeFilterCount(filterConfig.value));
    if(!cached&&next.search)recordDiagnostic('filter_search_start');
    publishSession(currentSession);
    if(!cached||cached.pages===0)await loadNextFilterPage();
  }
  function switchToLocalVerification(){
    if(requiresOfficialSearch(filterConfig.value)){message.warning('标签 ID 和官方日期必须通过官方搜索');return;}
    applyFilter({...filterConfig.value,preferOfficial:false});
  }

  const getFileList = async (reuseCache = false) => {
    params.cid = normalizeCid(params.cid);
    if (params.cid) forderTemp.value.set(params.cid, pagination.page || 1);
    cid.value = params.cid;
    params.offset = ((pagination.page || 1) - 1) * (pagination.pageSize || 50);
    if(managedMode.value){await startManagedSession(reuseCache);return;}
    currentSession=null;hasMoreResults.value=false;
    const version = ++requestVersion;
    cancelListRequest();
    if (!reuseCache) directoryCache.clear();
    loading.value = true;
    filterScanning.value = false;
    filterPartial.value=false;scanPages.value=0;scanExpected.value=null;
    filterNotice.value = '';
    filterSourceCount.value=null;filterResultCount.value=null;filterEngine.value=null;
    filteredCache.value = null;
    clearSelection();
    contextMenuState.value = { visible:false,x:0,y:0,targetItem:null };
    try {
      const res = await requestList({ ...params });
      if (version !== requestVersion) return;
      data.value = res.data;
      pagination.itemCount = res.count;
      // 根目录项的 cid 是数字 0，统一成字符串，避免下游用真值判断时被丢弃
      path.value = res.path.map((item) => ({ ...item, cid: normalizeCid(item.cid) }));
      // 记忆排序时，根据接口返回的排序信息更新展示
      if (settingStore.generalSetting.customOrder === 0) {
        sortConfig.value = {
          field: res.order,
          direction: res.is_asc === 1 ? 'asc' : 'desc',
        };
      }
      clearSelection();
    } catch (error) {
      if (version === requestVersion) { recordDiagnostic('directory_load_error');data.value=[]; pagination.itemCount=0; message.error('文件列表加载失败，请刷新重试'); }
    } finally {
      if (version === requestVersion) loading.value = false;
    }
  };

  // ============ 搜索 ============

  /** 将 SearchFile 转换为 MyFile */
  function searchFileToMyFile(sf: SearchFile): MyFile {
    const file:MyFile = {
      fid: sf.file_id,
      fn: sf.file_name,
      fc: sf.file_category,
      pid: sf.parent_id,
      ico: sf.ico || '',
      fs: Number(sf.file_size) || 0,
      uppt: Number(sf.user_ptime) || 0,
      upt: Number(sf.user_utime) || 0,
      uet: Number(sf.user_utime) || 0,
      sha1: sf.sha1 || '',
      aid: sf.area_id,
      cm: 0,
      def: 0,
      def2: 0,
      fatr: '',
      fco: '',
      fdesc: '',
      fl: [],
      fta: '1',
      ftype: '',
      fuuid: 0,
      fvs: 0,
      ic: '',
      is_top: 0,
      ism: '0',
      isp: 0,
      ispl: 0,
      iss: 0,
      issct: 0,
      isv: 0,
      multitrack: 0,
      opt: 0,
      pc: sf.pick_code || '',
      play_long: 0,
      v_img: '',
    };
    if(fileKind(file)==='video')file.isv=1;
    return file;
  }

  function exitSearchMode() {
    isSearching.value = false;
    searchKeyword.value = '';
  }

  /** 执行搜索请求 */
  async function executeSearch(offset: number) {
    const version = ++requestVersion;
    cancelListRequest();currentSession=null;hasMoreResults.value=false;
    filterScanning.value = false;
    loading.value = true;
    clearSelection();
    data.value=[];
    try {
      const res = await requestSearch({
        search_value: searchKeyword.value,
        cid: params.cid,
        limit: pagination.pageSize || 50,
        offset,
      });
      if (version !== requestVersion) return;
      data.value = res.data.map(searchFileToMyFile);
      pagination.itemCount = res.count;
      path.value=[];
    } catch (error) {
      if (version === requestVersion) message.error('搜索失败，请重试');
    } finally {
      if (version === requestVersion) loading.value = false;
    }
  }

  async function handleSearch() {
    if (!searchKeyword.value) {
      exitSearchMode();
      getFileList();
      return;
    }
    isSearching.value = true;
    pagination.page = 1;
    await executeSearch(0);
  }

  async function handleSearchPage() {
    const offset = ((pagination.page || 1) - 1) * (pagination.pageSize || 50);
    await executeSearch(offset);
  }

  function handleRefresh() {
    if (isSearching.value) {
      handleSearch();
    } else {
      getFileList();
    }
  }

  // ============ 视图控制 ============

  function toggleViewMode() {
    viewMode.value = viewMode.value === 'grid' ? 'list' : 'grid';
  }

  function setSort(field: SortField, explicitDirection?:'asc'|'desc') {
    if (isSearching.value) return;

    // 记忆排序由 115 服务端控制：开放平台未提供排序接口，本地排序请求不会生效。
    if (settingStore.generalSetting.customOrder === 0) {
      message.warning(
        '记忆排序模式下无法手动调整排序：115 开放平台未提供排序接口，列表始终按其返回顺序展示。可在「设置 → 排序方式」中切换为「自定义排序」。',
        { duration: 5000 },
      );
      return;
    }

    const direction=explicitDirection ?? (sortConfig.value.field===field && sortConfig.value.direction==='asc'?'desc':'asc');
    const next:SortConfig={field,direction};
    sortConfig.value=next;
    params.o=field;
    params.asc=direction==='asc'?1:0;
    const wasRandom=randomSort.value;
    randomSort.value=false;
    if(managedMode.value){pagination.page=1;void getFileList(true);return;}
    if(filteredCache.value && (filterCount.value||wasRandom)){
      if(wasRandom&&!filterCount.value){void getFileList();return;}
      filteredCache.value=sortFiltered(filteredCache.value,field,direction==='asc',settingStore.generalSetting.customOrder!==2);
      pagination.page=1;showFilteredPage();
    }else void getFileList();

  }

  // ============ 收藏 ============

  /** 根目录与搜索模式下不提供收藏入口 */
  const favoriteDisabled = computed(() => (params.cid || '0') === '0' || isSearching.value);

  const currentFolderFavorited = computed(() => {
    const currentCid = params.cid || '0';
    return currentCid !== '0' && userStore.isFavorited(currentCid);
  });

  /** 收藏 / 取消收藏当前所在目录 */
  function toggleFavorite() {
    const currentCid = params.cid || '0';
    if (currentCid === '0' || isSearching.value) return;

    if (userStore.isFavorited(currentCid)) {
      userStore.removeFavorite(currentCid);
      message.success('已取消收藏');
      return;
    }

    const current = path.value[path.value.length - 1];
    const parent = path.value[path.value.length - 2];
    userStore.addFavorite(currentCid, current?.name || '未命名文件夹', String(parent?.cid || '0'));
    message.success('已添加到收藏夹');
  }

  /** 展开 / 收起收藏夹面板 */
  function toggleFavoritesPanel() {
    favoritesCollapsed.value = !favoritesCollapsed.value;
  }

  // ============ 选择 ============

  function toggleSelect(item: MyFile, multi = false) {
    if(loading.value)return;
    if (multi) {
      if (selectedItems.value.has(item.fid)) {
        selectedItems.value.delete(item.fid);
      } else {
        selectedItems.value.add(item.fid);
      }
      lastClickedId.value = item.fid;
    } else {
      const wasOnlySelected = selectedItems.value.has(item.fid) && selectedItems.value.size === 1;
      selectedItems.value.clear();
      if (!wasOnlySelected) {
        selectedItems.value.add(item.fid);
        lastClickedId.value = item.fid;
      } else {
        lastClickedId.value = null;
      }
    }
    selectedItems.value = new Set(selectedItems.value);
  }

  function rangeSelect(item: MyFile, additive = false) {
    if(loading.value)return;
    const list = filteredItems.value;
    const currentIndex = list.findIndex((i) => i.fid === item.fid);
    const anchorIndex = lastClickedId.value
      ? list.findIndex((i) => i.fid === lastClickedId.value)
      : -1;

    if (anchorIndex === -1 || currentIndex === -1) {
      toggleSelect(item, additive);
      return;
    }

    const start = Math.min(anchorIndex, currentIndex);
    const end = Math.max(anchorIndex, currentIndex);
    const rangeIds = list.slice(start, end + 1).map((i) => i.fid);

    if (additive) {
      const merged = new Set(selectedItems.value);
      for (const id of rangeIds) merged.add(id);
      selectedItems.value = merged;
    } else {
      selectedItems.value = new Set(rangeIds);
    }
  }

  function selectAll() {
    if(loading.value)return;
    selectedItems.value = new Set(filteredItems.value.map((i) => i.fid));
  }

  function clearSelection() {
    selectedItems.value = new Set();
    lastClickedId.value = null;
  }

  function getSelectedFiles(): MyFile[] {
    return filteredItems.value.filter((i) => selectedItems.value.has(i.fid));
  }

  // ============ 事件处理 ============

  function handleItemClick(item: MyFile, event: MouseEvent) {
    if (event.shiftKey) {
      rangeSelect(item, event.ctrlKey || event.metaKey);
    } else {
      toggleSelect(item, event.ctrlKey || event.metaKey);
    }
  }

  function handleCheckItem(item: MyFile, event: MouseEvent) {
    if (event.shiftKey) {
      rangeSelect(item, true);
    } else {
      toggleSelect(item, true);
    }
  }

  function handleToggleSelectAll() {
    const allChecked =
      filteredItems.value.length > 0 &&
      filteredItems.value.every((i) => selectedItems.value.has(i.fid));
    if (allChecked) {
      clearSelection();
    } else {
      selectAll();
    }
  }

  function handleItemDblClick(item: MyFile) {
    if(loading.value)return;
    contextMenuState.value.targetItem = item;
    handleOpen();
  }

  function handleItemContextMenu(item: MyFile, event: MouseEvent) {
    if(loading.value)return;
    if (!selectedItems.value.has(item.fid)) {
      toggleSelect(item, false);
    }
    contextMenuState.value = {
      visible: true,
      x: event.clientX,
      y: event.clientY,
      targetItem: item,
    };
  }

  function handleBgContextMenu(event: MouseEvent) {
    clearSelection();
    contextMenuState.value = {
      visible: true,
      x: event.clientX,
      y: event.clientY,
      targetItem: null,
    };
  }

  function closeContextMenu() {
    contextMenuState.value.visible = false;
  }

  // ============ 导航 ============

  /**
   * 统一的目录导航入口：
   * - 外部接管（主页路由）时只发出请求，由 URL 变化后再驱动加载；
   * - 其它场景（如弹窗内复用）直接本地跳转。
   */
  const requestFolderNavigation = (cid: string | number) => {
    exitSearchMode();
    const target = normalizeCid(cid);
    if (props.deferNavigation) {
      emit('navigate-request', target);
      return;
    }
    navigate(target);
  };

  const handleToFolder = (cid: string | number) => {
    requestFolderNavigation(cid);
  };

  function handleNavigateToFavorite(cid: string) {
    handleToFolder(cid);
  }

  const handlePageChange = (page: number) => {
    pagination.page = page;
    if(managedMode.value){showFilteredPage();return;}
    if (isSearching.value) {
      handleSearchPage();
    } else {
      getFileList();
    }
  };

  const handlePageSizeChange = (size: number) => {
    pagination.pageSize = size;
    params.limit = size;
    pagination.page = 1;
    if(managedMode.value){showFilteredPage();return;}
    if (isSearching.value) {
      handleSearch();
    } else {
      getFileList();
    }
  };

  // ============ 文件操作 ============

  const handleOpen = async () => {
    const file = contextMenuState.value.targetItem;
    if (!file) return;

    if (file.fc === '0') {
      requestFolderNavigation(file.fid);
    } else {
      emit('open-file', file);
    }
  };

  const handleDownload = () => {
    // 多选时对整个选区批量下载
    if (selectedItems.value.size > 1) {
      handleBatchDownload();
      return;
    }
    const file = contextMenuState.value.targetItem;
    if (!file) return;
    emit('download', file);
  };

  const handleBatchDownload = () => {
    const selectedFiles = getSelectedFiles();
    if (selectedFiles.length === 0) return;
    emit('batch-download', selectedFiles);
  };

  /** 右键菜单要操作的对象：多选时为整个选区，否则为当前右键项 */
  function contextMenuTargetIds(): string[] {
    if (selectedItems.value.size > 1) return Array.from(selectedItems.value);
    const item = contextMenuState.value.targetItem;
    return item ? [item.fid] : [];
  }

  const handleContextCopy = () => {
    const targets = contextMenuTargetIds();
    if (targets.length === 0) return;
    ids.value = targets.join(',');
    handleOpenFolderModal('copy');
  };

  const handleContextMove = () => {
    const targets = contextMenuTargetIds();
    if (targets.length === 0) return;
    ids.value = targets.join(',');
    handleOpenFolderModal('move');
  };

  const handleContextDelete = () => {
    const targets = contextMenuTargetIds();
    if (targets.length === 0) return;
    ids.value = targets.join(',');
    handleDelete();
  };

  const handleBatchCopy = () => {
    ids.value = Array.from(selectedItems.value).join(',');
    handleOpenFolderModal('copy');
  };

  const handleBatchMove = () => {
    ids.value = Array.from(selectedItems.value).join(',');
    handleOpenFolderModal('move');
  };

  const handleBatchRename = () => {
    batchRenameFiles.value = getSelectedFiles();
    if (batchRenameFiles.value.length === 0) return;
    batchRenameModalShow.value = true;
  };

  const handleBatchDelete = () => {
    ids.value = Array.from(selectedItems.value).join(',');
    handleDelete();
  };

  const handleOpenFolderModal = (type: 'copy' | 'move') => {
    folderModalType.value = type;
    folderModalShow.value = true;
  };

  const handleDelete = async () => {
    dialog.warning({
      title: '确认要删除选中的文件到回收站？',
      content: '删除的文件可在30天内从回收站还原，回收站仍占用网盘的空间容量哦，请及时清理。',
      positiveText: '确定',
      negativeText: '取消',
      draggable: true,
      onPositiveClick: async () => {
        await deleteFile({ file_ids: ids.value });
        message.success('删除成功');
        getFileList();
      },
    });
  };

  const handleDetail = async () => {
    if (!contextMenuState.value.targetItem) return;
    const res = await fileDetail({ file_id: contextMenuState.value.targetItem.fid });
    fileDetailData.value = res.data;
    detailModalShow.value = true;
  };

  // ============ 上传 ============

  const handleUploadFiles = () => {
    emit('upload-file');
  };

  const handleUploadFolder = () => {
    emit('upload-folder');
  };

  // ============ 路由联动 ============

  // 仅主页场景（deferNavigation）下让弹窗参与全局回退：
  // 打开弹窗会写入路由 query，侧键 / 快捷键回退时优先关闭最上层弹窗。
  const modalQueryEnabled = () => props.deferNavigation;

  useModalQuerySync(folderModalShow, 'folder', modalQueryEnabled);
  useModalQuerySync(newFolderModalShow, 'newFolder', modalQueryEnabled);
  useModalQuerySync(renameModalShow, 'rename', modalQueryEnabled);
  useModalQuerySync(batchRenameModalShow, 'batchRename', modalQueryEnabled);

  // ============ 键盘快捷键 ============

  // 页面上可能同时存在多个 FileExplorer 实例（例如 FolderModal 弹窗内复用的列表），
  // 快捷键只应由「最上层」实例响应；被弹窗遮挡的背景实例（如离线下载弹窗）同样不再响应。
  const shortcutToken = Symbol('file-explorer');
  const explorerShortcuts = useExplorerShortcuts();

  // 注册顺序即实例创建顺序：后打开的实例（例如弹窗内的列表）自动排在栈顶；
  // 卸载时由 scope 清理兜底注销。
  explorerShortcuts.register(shortcutToken);

  tryOnScopeDispose(() => {
    explorerShortcuts.unregister(shortcutToken);
  });

  /** 组件根 DOM（NEl 渲染出的 div）。 */
  const rootElement = (): HTMLElement | null => {
    const el = getCurrentInstance()?.proxy?.$el;
    return el instanceof HTMLElement ? el : null;
  };

  /** 当前实例是否被已打开的弹窗遮挡（自身位于弹窗内时不算被遮挡）。 */
  const isCoveredByModal = () => {
    const root = rootElement();
    if (!root) return false;
    if (root.closest('.n-modal-container')) return false;

    return document.querySelector('.n-modal-container') !== null;
  };

  /** 事件是否发生在输入类元素内，此类场景不拦截按键（如搜索框内的 Ctrl+A / Delete）。 */
  const isEditingText = (event: KeyboardEvent) => {
    const target = event.target;
    return (
      target instanceof HTMLElement &&
      target.closest('input, textarea, [contenteditable="true"]') !== null
    );
  };

  /** 快捷键是否应由当前实例处理：位于实例栈顶且未被弹窗遮挡。 */
  const shouldHandleShortcut = () => explorerShortcuts.isTop(shortcutToken) && !isCoveredByModal();

  // `dedupe` 让 vueuse 忽略按住按键产生的重复事件（避免 F5 连发请求、Delete 连弹确认框）。
  onKeyStroke(
    ['a', 'A'],
    (e) => {
      if (isEditingText(e) || !shouldHandleShortcut()) return;

      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        selectAll();
      }
    },
    { dedupe: true },
  );

  onKeyStroke(
    'Delete',
    (e) => {
      if (isEditingText(e) || !shouldHandleShortcut()) return;

      if (selectedItems.value.size > 0) {
        ids.value = Array.from(selectedItems.value).join(',');
        handleDelete();
      }
    },
    { dedupe: true },
  );

  onKeyStroke(
    'F5',
    (e) => {
      if (!shouldHandleShortcut()) return;

      e.preventDefault();
      getFileList();
    },
    { dedupe: true },
  );

  // ============ 对外暴露 ============

  /** 目录切换入口：cid 兼容数字（接口根目录为 0）与空值，统一按字符串处理。 */
  function navigate(cid?: string | number) {
    if (cid !== undefined && cid !== null) {
      exitSearchMode();
      params.cid = normalizeCid(cid);
      pagination.page = managedMode.value ? 1 : forderTemp.value.get(params.cid) || 1;
    }
    getFileList(true);
  }

  function refresh() {
    getFileList();
  }

  function getItems(): MyFile[] {
    return data.value;
  }

  function getFilteredItems(): MyFile[] | null { return localMode.value && managedMode.value ? filteredCache.value : null; }
  defineExpose({ navigate, refresh, getItems, getFilteredItems });
</script>
