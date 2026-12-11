<template>
  <div class="p-4">
    <NSpace class="mb-4">
      <NButton type="primary" :loading="loading" @click="getTaskList">
        <template #icon>
          <NIcon>
            <ReloadOutlined />
          </NIcon>
        </template>
        刷新
      </NButton>
      <NInput v-model:value="keyword" clearable placeholder="搜索当前页任务" />
      <NSelect v-model:value="statusFilter" :options="statusOptions" class="w-32!" />
      <NCheckbox v-model:checked="autoRefresh">自动刷新</NCheckbox>
      <NSelect v-model:value="sortMode" :options="sortOptions" class="w-32!" />
      <NText depth="3">当前页 {{ visibleTasks.length }} / {{ data.length }}</NText>
    </NSpace>
    <NDataTable
      ref="tableRef"
      remote
      flex-height
      :columns
      :data="visibleTasks"
      :pagination="(pagination as PaginationProps)"
      :row-key="(row: Task) => row.info_hash"
      :loading
      class="h-[calc(100vh-141px)]"
      @update:page="handlePageChange"
    />
  </div>
</template>

<script setup lang="tsx">
  import { taskDelete, taskList } from '@/api/cloud';
  import type { Task } from '@/api/types/cloud';
  import { filesize } from 'filesize';
  import type { DataTableColumns, PaginationProps } from 'naive-ui';
  import { ReloadOutlined, CopyOutlined, DeleteOutlined, FolderOutlined } from '@vicons/antd';



  const router = useRouter();
  const message = useMessage();
  const dialog = useDialog();
  const { copy } = useClipboard();
  const data = ref<Task[]>([]);
  const loading = ref(false);
  const keyword=ref('');
  const statusFilter=ref<number>(99);
  const statusOptions=[{label:'全部状态',value:99},{label:'失败',value:-1},{label:'等待',value:0},{label:'下载中',value:1},{label:'已完成',value:2}];
  const autoRefresh=ref(true);
  const sortMode=ref('default');
  const sortOptions=[{label:'默认排序',value:'default'},{label:'最新添加',value:'new'},{label:'文件大小',value:'size'},{label:'任务状态',value:'status'}];
  const visibleTasks=computed(()=>{
    const rows=data.value.filter(row=>(statusFilter.value===99||row.status===statusFilter.value)&&
      (!keyword.value.trim()||[row.name,row.info_hash].some(s=>String(s||'').toLowerCase().includes(keyword.value.trim().toLowerCase()))));
    if(sortMode.value==='new')rows.sort((a,b)=>b.add_time-a.add_time);
    if(sortMode.value==='size')rows.sort((a,b)=>b.size-a.size);
    if(sortMode.value==='status')rows.sort((a,b)=>a.status-b.status);
    return rows;
  });
  let version=0;
  let active=true;
  let timer:ReturnType<typeof setInterval>|undefined;
  const pagination = reactive<PaginationProps>({
    page: 1,
    pageCount: 0,
  });
  const flag = ref<1 | 0>(0);
  const columns: DataTableColumns<Task> = [
    {
      title: '文件名',
      key: 'name',
      ellipsis: {
        tooltip: {
          width: 'trigger',
        },
      },
    },
    {
      title: '大小',
      key: 'size',
      width: 100,
      render(row) {
        return row.size ? filesize(row.size, { standard: 'jedec' }) : '';
      },
    },
    {
      title: '进度',
      key: 'percentDone',
      width: 300,
      render(row) {
        if (row.status === -1) {
          return <NText type="error">下载失败</NText>;
        } else if (row.status === 0) {
          return <NText type="warning">分配中</NText>;
        } else if (row.status === 1) {
          return <NProgress type="line" percentage={Math.floor(row.percentDone)} processing />;
        } else if (row.status === 2) {
          return <NText type="success">下载完成</NText>;
        }
      },
    },
    {
      title: '操作',
      key: 'action',
      width: 210,
      render: (row) => {
        return (
          <NSpace>
            {row.file_id ? (
              <NButton
                text
                type="primary"
                onClick={() =>
                  router.push({
                    name: 'Home',
                    query: {
                      fid: row.file_id,
                    },
                  })
                }
              >
                {{
                  icon: () => (
                    <NIcon>
                      <FolderOutlined />
                    </NIcon>
                  ),
                  default: () => '查看',
                }}
              </NButton>
            ) : null}
            <NButton
              text
              type="info"
              onClick={async () => {
                await copy(row.url);
                message.success('复制成功！');
              }}
            >
              {{
                icon: () => (
                  <NIcon>
                    <CopyOutlined />
                  </NIcon>
                ),
                default: () => '复制',
              }}
            </NButton>
            <NButton
              text
              type="error"
              onClick={() => {
                flag.value = 0;
                dialog.warning({
                  title: '是否确认删除该下载任务？',
                  content: () => (
                    <NCheckbox v-model:checked={flag.value} checked-value={1} unchecked-value={0}>
                      同时删除网盘源文件（请谨慎选择）
                    </NCheckbox>
                  ),
                  positiveText: '确定',
                  negativeText: '取消',
                  onPositiveClick: () => {
                    return handleDelete(row.info_hash, flag.value);
                  },
                });
              }}
            >
              {{
                icon: () => (
                  <NIcon>
                    <DeleteOutlined />
                  </NIcon>
                ),
                default: () => '删除',
              }}
            </NButton>
          </NSpace>
        );
      },
    },
  ];

  function activate() {
    active=true;
    if(!timer) {
      void getTaskList();
      timer=setInterval(()=>{if(active && autoRefresh.value && !loading.value && data.value.some(t=>t.status===0||t.status===1)) void getTaskList();},10000);
    }
  }
  function deactivate() {active=false;version++;loading.value=false;clearInterval(timer);timer=undefined;}
  onMounted(activate);
  onActivated(activate);
  onDeactivated(deactivate);
  onBeforeUnmount(deactivate);

  const getTaskList = async () => {
    const id=++version;
    try {
      loading.value = true;
      const res = await taskList({
        page: pagination.page!,
      });
      if(id!==version||!active)return;
      data.value = res.data.tasks;
      pagination.pageCount = res.data.page_count;
    } catch (error) {
      console.error('Error fetching task list:', error);
    } finally {
      if(id===version)loading.value = false;
    }
  };

  const handlePageChange = (page: number) => {
    pagination.page = page;
    getTaskList();
  };

  const handleDelete = async (info_hash: string, removeSource: 0|1) => {
    try {
      await taskDelete({
        info_hash,
        del_source_file: removeSource,
      });
      message.success('删除成功');
      getTaskList();
    } catch (error) {
      console.error('Error deleting task:', error);
    }
  };
</script>

<style scoped></style>
