<script setup lang="ts">
import { invoke } from '@tauri-apps/api/core';
import { flushDiagnostics, pendingDiagnosticCount } from '@/utils/diagnostics';
type Status={directory:string|null;persistent:boolean;sessionEvents:number;retainedFiles:number};
const show=defineModel<boolean>('show',{default:false});
const status=ref<Status|null>(null),previous=ref(true),busy=ref(false),preview=ref(''),error=ref(''),saved=ref(''),pending=ref(0);
const message=useMessage();
async function run(action:()=>Promise<void>){if(busy.value)return;busy.value=true;error.value='';try{await flushDiagnostics();pending.value=pendingDiagnosticCount();await action();}catch{error.value='操作失败，请尝试打开日志目录或使用预览手动复制。';}finally{busy.value=false;}}
async function refresh(){await run(async()=>{status.value=await invoke<Status>('diagnostic_status');});}
async function loadPreview(){await run(async()=>{preview.value=await invoke<string>('diagnostic_export',{previous:previous.value});});}
async function save(){await run(async()=>{const path=await invoke<string|null>('diagnostic_save',{previous:previous.value});if(path){saved.value=path;message.success('日志已保存');}});}
async function copy(){await run(async()=>{preview.value=await invoke<string>('diagnostic_export',{previous:previous.value});try{await navigator.clipboard.writeText(preview.value);message.success('日志已复制');}catch{error.value='剪贴板不可用，请在下方选中文本复制，或使用另存为。';}});}
async function openFolder(raw=false){await run(async()=>{await invoke('diagnostic_open_folder',{raw});});}
watch(show,value=>{if(value){preview.value='';saved.value='';status.value=null;void refresh();}});watch(previous,()=>{preview.value='';});
</script>
<template>
<NModal v-model:show="show" preset="card" title="日志与诊断" class="w-[720px] max-w-[94vw]">
 <div class="flex flex-col gap-3">
  <NAlert v-if="status" :type="status.persistent?'success':'warning'" :title="status.persistent?'磁盘日志正在记录':'磁盘日志不可用，当前使用内存缓冲'">当前会话缓冲 {{status.sessionEvents}} 条 · 已保留 {{status.retainedFiles}} 个日志文件<div v-if="status.directory" class="break-all text-xs mt-1 select-text">{{status.directory}}</div></NAlert>
  <NText v-if="pending>0" type="warning">有 {{pending}} 条前端事件等待写入。</NText>
  <NCheckbox v-model:checked="previous" :disabled="busy">包含之前的会话（建议用于崩溃排查）</NCheckbox>
  <div class="flex flex-wrap gap-2"><NButton type="primary" :loading="busy" @click="save">另存为 JSON 日志</NButton><NButton :disabled="busy" @click="loadPreview">预览日志</NButton><NButton :disabled="busy" @click="copy">复制日志</NButton><NButton :disabled="busy" @click="()=>openFolder()">打开诊断目录</NButton><NButton :disabled="busy" quaternary @click="refresh">刷新状态</NButton></div>
  <NAlert v-if="saved" type="success" title="已保存"><div class="break-all select-text">{{saved}}</div></NAlert><NAlert v-if="error" type="warning">{{error}}</NAlert>
  <NInput v-if="preview" :value="preview" type="textarea" readonly :autosize="{minRows:8,maxRows:18}" class="font-mono text-xs"/>
  <NText depth="3" class="text-xs">诊断日志自动保存并轮转，不包含账号、文件名、链接或登录凭证。原始程序日志可能含隐私，不会随报告导出。</NText>
  <NButton size="small" quaternary :disabled="busy" @click="()=>openFolder(true)">打开原始程序日志目录（仅本地排查）</NButton>
 </div>
</NModal>
</template>
