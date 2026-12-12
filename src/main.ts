import { createApp } from 'vue';
import App from './App.vue';
import '@/styles/tailwind.css';

import router from './router';
import store from './store';
import { useUserStore } from './store/user';
import { useSettingStore } from './store/setting';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { delay } from 'es-toolkit';
import { invoke } from '@tauri-apps/api/core';
import { installFrontendDiagnostics,recordDiagnostic,flushDiagnostics } from '@/utils/diagnostics';

installFrontendDiagnostics();recordDiagnostic('frontend_start');
const app = createApp(App);
app.config.errorHandler=()=>recordDiagnostic('frontend_vue_error');

app.use(store);

// 等待 store 初始化完成后再加载路由
async function bootstrap() {
  const userStore = useUserStore();
  const settingStore = useSettingStore();

  // 等待所有 store 加载完成
  await Promise.all([userStore.$tauri.start(), settingStore.$tauri.start()]);

  app.use(router);

  app.mount('#app');

  // 前端渲染完成后再显示窗口，避免白屏闪烁
  await delay(400);
  await getCurrentWindow().show();
  recordDiagnostic('frontend_ready');
}

bootstrap().catch(async()=>{
 recordDiagnostic('frontend_boot_error');void flushDiagnostics();
 const root=document.getElementById('app')||document.body;root.replaceChildren();
 const title=document.createElement('h2');title.textContent='115+ 启动失败';root.appendChild(title);
 const info=document.createElement('p');info.textContent='可先导出诊断日志，再重启客户端。';root.appendChild(info);
 const save=document.createElement('button');save.textContent='另存为诊断日志';save.onclick=async()=>{save.disabled=true;try{const path=await invoke<string|null>('diagnostic_save',{previous:true});if(path)info.textContent='已保存：'+path;}catch{info.textContent='保存失败，请尝试打开诊断目录。';}finally{save.disabled=false;}};root.appendChild(save);
 const folder=document.createElement('button');folder.textContent='打开诊断目录';folder.onclick=()=>{void invoke('diagnostic_open_folder',{raw:false}).catch(()=>{info.textContent='日志目录不可用。';});};root.appendChild(folder);await getCurrentWindow().show().catch(()=>{});
});
