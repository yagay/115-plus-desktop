<template>
  <div class="w-full h-full">
    <div class="bg-[#1a1a1a] h-screen w-screen overflow-hidden">
      <div
        ref="videoContainer"
        class="relative w-full h-full bg-black overflow-hidden flex justify-center items-center"
        @pointermove="handleMouseMove"
        @mouseleave="hideControlsDelayed"
      >
        <video
          ref="videoRef"
          v-motion
          :animate="videoRotationAnimate"
          :transition="{ duration: 0.3 }"
          class="w-full h-full object-contain cursor-pointer"
          :class="{ 'cursor-none!': !controlsVisible && playing }"
          :style="{ filter: 'brightness(' + videoBrightness + ')', objectFit: fitMode, touchAction: 'none', userSelect: 'none' }"
          @pointerdown="gestures.down"
          @pointermove="gestures.move"
          @pointerup="gestures.up"
          @pointercancel="gestures.lost"
          @lostpointercapture="gestures.lost"
          @wheel="gestures.wheel"
          @auxclick="gestures.auxiliary"
          @dragstart.prevent
          @mousedown.middle.prevent
        ></video>
        <!-- 视频加载中 -->
        <AnimatePresence>
          <div
            v-if="showLoading"
            key="loading"
            v-motion
            :animate="{ opacity: 1 }"
            :initial="{ opacity: 0 }"
            :exit="{ opacity: 0 }"
            :transition="{ duration: 0.3 }"
            class="absolute inset-0 flex flex-col justify-center items-center gap-4 bg-black/50 text-white z-10 pointer-events-none"
          >
            <NSpin size="large" />
            <span class="text-sm">加载中...</span>
          </div>
        </AnimatePresence>
        <!-- 视频标题 -->
        <AnimatePresence>
          <div
            v-if="controlsVisible && file"
            key="title"
            v-motion
            :animate="{ opacity: 1, y: 0 }"
            :initial="{ opacity: 0, y: -20 }"
            :exit="{ opacity: 0, y: -20 }"
            class="absolute top-0 left-0 w-full px-4 py-3 bg-linear-to-b from-black/80 to-transparent z-20 pointer-events-none"
          >
            <NEllipsis class="text-white text-sm font-medium">
              {{ file.fn }}
            </NEllipsis>
          </div>
        </AnimatePresence>
        <div v-if="showInfo" class="absolute top-12 left-4 z-20 text-xs text-white bg-black/60 px-2 py-1 rounded pointer-events-none">{{ videoInfo }} · {{ playbackOrder }}<span v-if="loopA!==null && loopB!==null"> · A-B {{ Math.floor(loopA) }}–{{ Math.floor(loopB) }}s</span></div>
        <NButton v-if="miniMode" class="absolute top-4 left-4 z-30" size="tiny" @click="toggleMiniMode">恢复窗口</NButton>
        <NButton v-if="locked" class="absolute top-4 right-4 z-30" size="small" @click="locked=false">解除锁定</NButton>
        <!-- 居中提示 -->
        <CenterIndicator ref="centerIndicatorRef" />
        <!-- 字幕显示层 -->
        <SubtitleLayer
          ref="subtitleLayerRef"
          :subtitle-list="subtitleList"
          :current-sid="currentSubtitleSid"
          :enabled="subtitleEnabled"
          :current-time="currentTime"
          :video-element="videoRef"
        />
        <!-- 视频控制条 -->
        <AnimatePresence>
          <div
            v-if="controlsVisible"
            key="controls"
            ref="controlsRef"
            v-motion
            :animate="{ opacity: 1, y: 0 }"
            :initial="{ opacity: 0, y: 20 }"
            :exit="{ opacity: 0, y: 20 }"
            class="absolute bottom-0 left-0 w-full px-4 py-2 bg-linear-to-t from-black/90 to-transparent z-20 box-border"
          >
            <div class="flex justify-end"><NDropdown :options="moreOptions" @select="handleMore"><NButton size="tiny" quaternary class="text-white!">更多 ⋯</NButton></NDropdown></div>
            <ControlBar
              v-model:playing="playing"
              v-model:muted="muted"
              v-model:volume-level="volumeLevel"
              v-model:rate="rate"
              v-model:current-resolution="currentResolution"
              v-model:current-subtitle-value="currentSubtitleValue"
              v-model:video-list-show="videoListShow"
              :current-time="gestures.previewTime.value ?? currentTime"
              :duration="duration"
              :progress="gestures.previewTime.value === null ? progress : (gestures.previewTime.value / duration) * 100"
              :is-fullscreen="isFullscreen"
              :has-previous-video="hasPreviousVideo"
              :has-next-video="hasNextVideo"
              :resolutions="resolutions"
              :subtitle-list="subtitleList"
              :video-list-length="videoList.length"
              @previous-video="handlePreviousVideo"
              @next-video="handleNextVideo"
              @toggle-fullscreen="toggleFullscreen"
              @change-resolution="changeResolution"
              @change-playback-speed="changePlaybackSpeed"
              @rotate-video="rotateVideo"
              @seek="seek"
              @toggle-play="centerIndicatorRef?.show(playing ? 'play' : 'pause')"
              @toggle-mute="centerIndicatorRef?.show(muted ? 'mute' : 'volume', volumeLevel)"
              @change-volume="
                (v: number) => centerIndicatorRef?.show(v === 0 ? 'mute' : 'volume', v)
              "
            />
          </div>
        </AnimatePresence>
      </div>
    </div>
    <NModal v-model:show="speedDialog" preset="dialog" title="自定义播放倍速" positive-text="应用" negative-text="取消" @positive-click="applyCustomSpeed"><NInputNumber v-model:value="customSpeed" :min="0.25" :max="5" :step="0.05" /></NModal>
    <VideoListDrawer
      v-model:show="videoListShow"
      v-model:pick-code="pickCode"
      :video-list
      @update:pick-code="handleChangeVideo"
      @reorder="reorderPlaylist"
    />
  </div>
</template>

<script setup lang="ts">
  import Hls from 'hls.js';
  import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
  import { LogicalSize, PhysicalSize } from '@tauri-apps/api/dpi';
  import { emit, listen } from '@tauri-apps/api/event';
  import type { MyFile } from '@/api/types/file';
  import { saveVideoHistory, videoHistory, videoPlayUrl, videoSubtitle } from '@/api/video';
  import { fileList } from '@/api/file';
  import { recordDiagnostic } from '@/utils/diagnostics';
  import type { SubtitleItem } from '@/api/types/video';
  import { type SelectOption } from 'naive-ui';
  import CustomLoader from './customLoader';
  import type { VideoURL } from '@/api/types/video';
  import CenterIndicator from './components/CenterIndicator/CenterIndicator.vue';
  import ControlBar from './components/ControlBar/ControlBar.vue';
  import VideoListDrawer from './components/VideoListDrawer/VideoListDrawer.vue';
  import SubtitleLayer from './components/SubtitleLayer/SubtitleLayer.vue';
  import { useSettingStore } from '@/store/setting';
  import { vMotion } from 'motion-v';
  import { usePlayerGestures, defaultPlayerGestures } from '@/composables/usePlayerGestures';

  const settingStore = useSettingStore();
  const message = useMessage();
  const videoContainer = ref<HTMLElement | null>(null);
  const videoRef = ref<HTMLVideoElement | null>(null);
  const controlsRef = ref<HTMLElement | null>(null);
  const isHovered = useElementHover(controlsRef);
  const { playing, currentTime, duration, volume, muted, rate, seeking, waiting, ended } =
    useMediaControls(videoRef);

  // 加载遮罩延迟 300ms 显示（类似 YouTube，避免快速缓冲闪烁，同时给居中提示留出展示时间）
  const showLoading = ref(false);
  const { start: startLoadingTimer, stop: stopLoadingTimer } = useTimeoutFn(
    () => {
      showLoading.value = true;
    },
    300,
    { immediate: false },
  );
  watch(
    () => waiting.value || seeking.value,
    (isLoading) => {
      if (isLoading) {
        startLoadingTimer();
      } else {
        stopLoadingTimer();
        showLoading.value = false;
      }
    },
  );

  const gestureSettings = computed(() => ({ ...defaultPlayerGestures(), ...settingStore.playerGestureSetting }));
  const videoBrightness = ref(gestureSettings.value.rememberBrightness ? gestureSettings.value.brightness : 1);
  watch(() => gestureSettings.value.rememberBrightness, (remember) => {
    if (remember) settingStore.playerGestureSetting.brightness = videoBrightness.value;
  });
  const firstLoaded = ref(true);
  let playbackVersion=0;
  let playlistVersion=0;
  let activePickCode='';
  let loadingSource=false;
  let sourceRefreshAttempted=false;
  let miniSize:PhysicalSize|null=null;
  const miniMode=ref(false);
  const prefetched=new Map<string,{at:number;urls:VideoURL[]}>();
  let prefetching='';
  const prefetchAttempts=new Map<string,number>();
  let savedAt=0;
  let lastSaved=-1;
  const fitMode=ref<'contain'|'cover'|'fill'|'none'>('contain');
  const playbackOrder=ref<'sequence'|'loop'|'single'|'random'>('sequence');
  const locked=ref(false);
  const loopA=ref<number|null>(null);
  const loopB=ref<number|null>(null);
  const alwaysOnTop=ref(false);
  const showInfo=ref(false);
  const speedDialog=ref(false);
  const customSpeed=ref<number|null>(1);
  const manualHidden=ref(false);
  const videoInfo=computed(()=>videoRef.value ? `${videoRef.value.videoWidth} × ${videoRef.value.videoHeight} · ${rate.value}× · ${Math.round(volume.value*100)}%` : '');
  const moreOptions=computed(()=>[
    {label:'画面：适应',key:'contain'},{label:'画面：填满',key:'cover'},{label:'画面：拉伸',key:'fill'},{label:'画面：原始尺寸',key:'none'},
    {label:'顺序播放',key:'sequence'},{label:'列表循环',key:'loop'},{label:'单集循环',key:'single'},{label:'随机播放',key:'random'},
    {label:'设置 A 点',key:'a'},{label:'设置 B 点',key:'b'},{label:'取消 A-B 循环',key:'clearAB'},
    {label:alwaysOnTop.value?'取消置顶':'窗口置顶',key:'top'},
    {label:miniMode.value?'恢复窗口':'迷你播放器',key:'mini'},
    {label:showInfo.value?'隐藏播放信息':'播放信息',key:'info'},
    {label:'自定义倍速',key:'speed'}, {label:'锁定手势',key:'lock'},
  ]);
  const controlsVisible = ref(true);
  const { start: startControlsHideTimer, stop: stopControlsHideTimer } = useTimeoutFn(() => {
    controlsVisible.value = false;
  }, 3000);
  const isFullscreen = ref(false);
  const resolutions = ref<SelectOption[]>([]);
  const currentResolution = ref<number>(0);
  let hls: Hls | null = null;
  const file = ref<MyFile | null>(null);
  const pickCode = ref('');
  const videoList = ref<MyFile[]>([]);
  const videoUrlList = ref<VideoURL[]>([]);
  const historyTime = ref(0);
  const videoListShow = ref(false);

  // 视频旋转相关（使用 motion-v 动画库）
  // rotation 持续累加（0, 90, 180, ...），motion 始终正向插值，无需 wrap-around hack
  const rotation = ref(0);
  const videoRotationAnimate = computed(() => {
    const deg = rotation.value;
    if (deg === 0) return { rotate: 0, scale: 1 };

    const effectiveDeg = ((deg % 360) + 360) % 360;
    const isVertical = effectiveDeg % 180 !== 0;
    const container = videoContainer.value;
    const video = videoRef.value;

    if (!isVertical || !container) {
      return { rotate: deg, scale: 1 };
    }

    const cW = container.clientWidth;
    const cH = container.clientHeight;

    let scaleVal: number;
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      const vW = video.videoWidth;
      const vH = video.videoHeight;
      const fitScale = Math.min(cW / vW, cH / vH);
      const renderedW = vW * fitScale;
      const renderedH = vH * fitScale;
      scaleVal = Math.min(cW / renderedH, cH / renderedW);
    } else {
      scaleVal = cH / cW;
    }

    return { rotate: deg, scale: scaleVal };
  });

  const rotateVideo = () => {
    rotation.value += 90;
  };

  // 居中提示
  const centerIndicatorRef = useTemplateRef('centerIndicatorRef');

  // 字幕相关
  const subtitleLayerRef = useTemplateRef('subtitleLayerRef');
  const subtitleList = ref<SubtitleItem[]>([]);
  const currentSubtitleSid = ref<string>();
  const subtitleEnabled = ref(false);

  // HLS 错误恢复相关
  const MAX_RECOVERY_ATTEMPTS = 3;
  let networkRecoveryAttempts = 0;
  let mediaRecoveryAttempts = 0;

  // 播放进度百分比
  const progress = computed(() => {
    return (currentTime.value / duration.value) * 100 || 0;
  });

  // 当前视频索引
  const currentVideoIndex = computed(() => {
    return videoList.value.findIndex((item) => item.pc === file.value?.pc);
  });

  // 是否有上一个/下一个视频
  const hasPreviousVideo = computed(() => currentVideoIndex.value > 0 || playbackOrder.value==='loop' && videoList.value.length>1);
  const hasNextVideo = computed(
    () => videoList.value.length > 0 && (currentVideoIndex.value < videoList.value.length - 1 || playbackOrder.value==='loop' || playbackOrder.value==='random' && videoList.value.length>1),
  );

  // 当前 Tauri 窗口实例
  const appWindow = getCurrentWebviewWindow();

  // 音量百分比
  const volumeLevel = computed({
    get: () => Math.round(volume.value * 100),
    set: (val: number) => {
      volume.value = val / 100;
    },
  });

  const unlisten = listen('set-video-list', async (event) => {
    const payload=event.payload as MyFile | {file:MyFile; playlist:MyFile[]|null} | null;
    if(!payload)return;
    const incoming='file' in payload?payload.file:payload;
    if(!incoming?.pc)return;
    const provided='file' in payload?payload.playlist:null;
    playlistVersion++;
    videoList.value=provided?.length ? provided : [incoming];
    void switchVideo(incoming);
    if(!provided?.length) void getFileList(incoming);
  });

  let unlistenCloseRequested: (() => void) | null = null;

  onMounted(async () => {
    emit('get-video-list');
    volume.value = settingStore.videoPlayerSetting.defaultVolume;

    // 监听 Tauri 窗口关闭事件，确保资源正确清理
    unlistenCloseRequested = await appWindow.onCloseRequested(async () => {
      await saveProgress(true);
      playbackVersion++; playlistVersion++;
      pauseHistorySave();
      gestures.cancel();
      destroyHls();
    });
  });

  onBeforeUnmount(() => {
    playbackVersion++; playlistVersion++;
    void saveProgress(true);
    destroyHls();
    // 清理事件监听器，忽略资源已失效的错误
    unlisten.then((f) => f()).catch(() => {});
    if (unlistenCloseRequested) {
      try {
        unlistenCloseRequested();
      } catch {
        // 资源可能已失效
      }
      unlistenCloseRequested = null;
    }
  });

  // 销毁 HLS 实例
  const destroyHls = () => {
    if (hls) {
      hls.destroy();
      hls = null;
    }
    networkRecoveryAttempts = 0;
    mediaRecoveryAttempts = 0;
  };

  async function saveProgress(force=false) {
    const pc=activePickCode, time=Math.floor(currentTime.value);
    if(!pc || loadingSource || !settingStore.videoPlayerSetting.isHistory || time<=0) return;
    if(!force && (time===lastSaved || Date.now()-savedAt<10000)) return;
    lastSaved=time; savedAt=Date.now();
    try { await saveVideoHistory({pick_code:pc,time}); } catch { /* history failure never blocks playback */ }
  }

  async function switchVideo(next:MyFile) {
    recordDiagnostic('player_switch',undefined,'playback');
    void saveProgress(true);
    gestures.cancel();
    pauseHistorySave();
    const version=++playbackVersion;
    loadingSource=true;
    sourceRefreshAttempted=false;
    activePickCode='';
    file.value=next;
    pickCode.value=next.pc;
    loopA.value=null; loopB.value=null;
    historyTime.value=0; videoUrlList.value=[]; resolutions.value=[];
    subtitleList.value=[]; currentSubtitleSid.value=undefined; subtitleEnabled.value=false;
    playing.value=false;
    destroyHls();
    waiting.value=true;
    const pc=next.pc;
    const history=settingStore.videoPlayerSetting.isHistory ? videoHistory({pick_code:pc}).send().catch(()=>null) : Promise.resolve(null);
    const subtitles=videoSubtitle({pick_code:pc}).send().catch(()=>null);
    try {
      const cached=prefetched.get(pc);prefetched.delete(pc);
      const urls=cached && Date.now()-cached.at<90000 ? cached.urls : (await videoPlayUrl({pick_code:pc})).data.video_url;
      const h=await history;
      if(version!==playbackVersion)return;
      historyTime.value=h?.data.time||0;
      videoUrlList.value=urls||[];
      resolutions.value=videoUrlList.value.map(item=>({label:item.title,value:item.definition_n}));
      if(!videoUrlList.value.length)throw new Error('无可用的视频源');
      const highest=videoUrlList.value.reduce((x,y)=>x.definition_n>y.definition_n?x:y);
      const preferred=settingStore.videoPlayerSetting.defaultQuality;
      const selected=videoUrlList.value.find(item=>item.definition_n===preferred)||highest;
      currentResolution.value=selected.definition_n;
      activePickCode=pc;lastSaved=-1;savedAt=0;
      loadVideo(selected.url,historyTime.value,settingStore.videoPlayerSetting.autoPlay);
      appWindow.setTitle(next.fn).catch(()=>{});
      const sub=await subtitles;
      if(version!==playbackVersion)return;
      subtitleList.value=sub?.data.list||[];
      currentSubtitleSid.value=sub?.data.autoload?.sid||subtitleList.value[0]?.sid;
      subtitleEnabled.value=!!currentSubtitleSid.value && settingStore.subtitleStyleSetting.defaultEnabled;
      await nextTick();
      if(version===playbackVersion && subtitleEnabled.value) subtitleLayerRef.value?.loadSubtitle();
    } catch {
      if(version===playbackVersion) { recordDiagnostic('player_source_error');loadingSource=false; waiting.value=false; message.error('视频加载失败，请重新选择视频重试'); }
    }
  }
  const handleChangeVideo=async(value:string)=>{
    const next=videoList.value.find(item=>item.pc===value);
    if(next && next.pc!==activePickCode) await switchVideo(next);
  };

  // 切换字幕
  const changeSubtitle = (sid?: string) => {
    if (!sid) {
      subtitleEnabled.value = false;
      currentSubtitleSid.value = undefined;
    } else {
      currentSubtitleSid.value = sid;
      subtitleEnabled.value = true;
    }
  };

  const currentSubtitleValue = computed({
    get: () =>
      subtitleEnabled.value && currentSubtitleSid.value ? currentSubtitleSid.value : '__off__',
    set: (val: string) => {
      if (val === '__off__') {
        changeSubtitle();
      } else {
        changeSubtitle(val);
      }
    },
  });

  // 定时保存播放历史
  const { pause: pauseHistorySave, resume: resumeHistorySave } = useIntervalFn(
    () => { void saveProgress(); },10000,{immediate:false});
  watch(playing,(val)=>{if(val)resumeHistorySave();else {pauseHistorySave();void saveProgress(true);}});
  watch(currentTime,(time)=>{
    if(settingStore.videoPlayerSetting.preloadNext && !loadingSource && playing.value && Number.isFinite(duration.value) && duration.value>0 && time/duration.value>0.75 && playbackOrder.value!=='random' && playbackOrder.value!=='single') void prefetchNext();
    if(loopA.value!==null && loopB.value!==null && time>=loopB.value && !seeking.value && !loadingSource) seek(loopA.value);
  });

  // 播放结束时保存历史并尝试播放下一个
  watch(ended, (val) => {
    if (!val || !file.value || loadingSource || activePickCode!==file.value.pc) return;
    if (settingStore.videoPlayerSetting.isHistory) {
      saveVideoHistory({
        pick_code: file.value.pc,
        watch_end: 1,
      }).send();
    }
    // 自动播放下一个视频
    if(playbackOrder.value==='single'){seek(0);playing.value=true;return;}
    if (hasNextVideo.value && settingStore.videoPlayerSetting.autoPlay) void handleNextVideo();
  });

  // 持久化音量设置
  watchDebounced(volume,(val)=>{settingStore.videoPlayerSetting.defaultVolume=val;},{debounce:400,maxWait:1500});

  // 迭代式获取文件列表，避免递归调用栈溢出
  const getFileList=async(selected:MyFile)=>{
    const version=++playlistVersion;
    let offset=0; const limit=1000;const items=new Map<string,MyFile>();
    try {
      while(version===playlistVersion){
        const res=await fileList({cid:selected.pid,show_dir:0,offset,type:4,limit,cur:1});
        if(version!==playlistVersion)return;
        let added=0;
        for(const item of res.data)if(item.pc && !items.has(item.pc)){items.set(item.pc,item);added++;}
        offset+=res.data.length;
        if(offset>=Number(res.count))break;
        if(!added || !res.data.length)throw new Error('视频列表分页异常');
      }
      if(version===playlistVersion){if(!items.has(selected.pc))items.set(selected.pc,selected);videoList.value=[...items.values()];}
    }catch{if(version===playlistVersion)message.warning('视频列表未完整加载');}
  };

  async function prefetchNext(){
    const next=videoList.value[currentVideoIndex.value+1];
    if(!next?.pc||prefetching===next.pc||prefetched.has(next.pc)||Date.now()-(prefetchAttempts.get(next.pc)||0)<120000)return;
    const pc=next.pc;prefetching=pc;prefetchAttempts.set(pc,Date.now());
    if(prefetchAttempts.size>100){const first=prefetchAttempts.keys().next().value;if(first!==undefined)prefetchAttempts.delete(first);}
    try{const res=await videoPlayUrl({pick_code:pc});if(res.data.video_url?.length){prefetched.clear();prefetched.set(pc,{at:Date.now(),urls:res.data.video_url});}}
    catch{/* optional preloading must never block current playback */}
    finally{if(prefetching===pc)prefetching='';}
  }
  async function refreshPlaybackSource(instance:Hls,version:number){
    const pc=activePickCode;
    if(!pc||sourceRefreshAttempted||hls!==instance||version!==playbackVersion){loadingSource=false;waiting.value=false;message.error('视频网络恢复失败，请重新选择视频');return;}
    sourceRefreshAttempted=true;
    const time=currentTime.value,wasPlaying=playing.value;
    try{
      const res=await videoPlayUrl({pick_code:pc});
      if(hls!==instance||version!==playbackVersion)return;
      const urls=res.data.video_url||[];
      if(!urls.length)throw new Error('no source');
      const selected=urls.find(item=>item.definition_n===currentResolution.value)||urls.reduce((x,y)=>x.definition_n>y.definition_n?x:y);
      videoUrlList.value=urls;resolutions.value=urls.map(item=>({label:item.title,value:item.definition_n}));
      currentResolution.value=selected.definition_n;
      loadVideo(selected.url,time,wasPlaying);
    }catch{if(version===playbackVersion && hls===instance){loadingSource=false;waiting.value=false;recordDiagnostic('player_refresh_error',undefined,'playback');message.error('播放地址刷新失败');}}
  }

  // 加载视频
  const loadVideo = (url: string, seekTime?: number, shouldPlay=playing.value) => {
    if (!videoRef.value) return;

    waiting.value = true;
    loadingSource=true;
    const version=playbackVersion;
    destroyHls();

    if (!Hls.isSupported()) {
      // Tauri WebView 下一般不需要原生 HLS 回退，提示用户
      message.error('当前环境不支持 HLS 视频播放');
      waiting.value = false; loadingSource=false;
      return;
    }

    hls = new Hls({
      loader: CustomLoader,
      debug: false,
      enableWorker: false,
      // 优化分片加载
      maxBufferLength: 30,
      maxMaxBufferLength: 60,
      maxBufferSize: 60 * 1000 * 1000, // 60 MB
      maxBufferHole: 0.5,
      startPosition: seekTime ?? historyTime.value ?? -1,
      // 配置 HLS.js 内置重试机制
      fragLoadPolicy: {
        default: {
          maxTimeToFirstByteMs: 15000,
          maxLoadTimeMs: 30000,
          timeoutRetry: { maxNumRetry: 3, retryDelayMs: 1000, maxRetryDelayMs: 8000 },
          errorRetry: { maxNumRetry: 3, retryDelayMs: 1000, maxRetryDelayMs: 8000 },
        },
      },
      manifestLoadPolicy: {
        default: {
          maxTimeToFirstByteMs: 15000,
          maxLoadTimeMs: 30000,
          timeoutRetry: { maxNumRetry: 3, retryDelayMs: 1000, maxRetryDelayMs: 8000 },
          errorRetry: { maxNumRetry: 3, retryDelayMs: 1000, maxRetryDelayMs: 8000 },
        },
      },
    });

    const instance=hls;
    instance.loadSource(url);
    instance.attachMedia(videoRef.value);

    instance.on(Hls.Events.MANIFEST_PARSED, () => {
      if(hls!==instance || version!==playbackVersion)return;
      waiting.value = false;
      loadingSource=false;

      // 设置播放速率
      if (videoRef.value) {
        videoRef.value.playbackRate = firstLoaded.value
          ? settingStore.videoPlayerSetting.defaultRate
          : rate.value;
        firstLoaded.value = false;
      }

      // 自动播放
      playing.value=shouldPlay;
      if(shouldPlay)resumeHistorySave();
    });

    instance.on(Hls.Events.ERROR, (_event, data) => {
      if(hls!==instance||version!==playbackVersion)return;
      recordDiagnostic('player_hls_error',data.fatal?1:0,'playback');
      console.warn('[HLS Error]', data.type, data.details, data.fatal);
      if (!data.fatal) return;

      switch (data.type) {
        case Hls.ErrorTypes.NETWORK_ERROR:
          if (networkRecoveryAttempts < MAX_RECOVERY_ATTEMPTS) {
            networkRecoveryAttempts++;
            message.warning(
              `网络错误（${data.details}），正在第 ${networkRecoveryAttempts} 次重试...`,
            );
            instance.startLoad();
          } else {
            recordDiagnostic('player_network_error');void refreshPlaybackSource(instance,version);
          }
          break;
        case Hls.ErrorTypes.MEDIA_ERROR:
          if (mediaRecoveryAttempts < MAX_RECOVERY_ATTEMPTS) {
            mediaRecoveryAttempts++;
            message.warning(`媒体错误，正在第 ${mediaRecoveryAttempts} 次恢复...`);
            instance.recoverMediaError();
          } else {
            message.error('媒体错误，恢复失败');
            waiting.value = false; loadingSource=false;
          }
          break;
        default:
          message.error('无法加载视频');
          waiting.value = false; loadingSource=false;
          break;
      }
    });
  };

  // 跳转到指定时间
  const seek = (time: number) => {
    if (!videoRef.value || !duration.value) return;
    videoRef.value.currentTime = Math.max(0, Math.min(time, duration.value));
  };

  // 控制条显示/隐藏
  const showControls = () => {
    controlsVisible.value = true;
    stopControlsHideTimer();
  };

  const hideControlsDelayed = () => {
    stopControlsHideTimer();
    if (isHovered.value || gestures.active.value || locked.value) return;
    startControlsHideTimer();
  };

  const handleMouseMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || gestures.active.value || event.buttons || locked.value || speedDialog.value) return;
    if(manualHidden.value){ if(Math.hypot(event.movementX,event.movementY)<12)return; manualHidden.value=false; }
    showControls();
    hideControlsDelayed();
  };

  // 当鼠标离开控制条区域时，重新启动自动隐藏计时
  watch(isHovered, (hovering) => {
    if (!hovering) {
      hideControlsDelayed();
    }
  });

  // 键盘快捷键（带累加跳转）
  const keyPressInterval = 300;
  const arrowLeftCount = ref(0);
  const arrowRightCount = ref(0);
  const skipSeconds = computed(()=>gestureSettings.value.skipSeconds);

  const { start: resetArrowLeftCount } = useTimeoutFn(() => {
    if (arrowLeftCount.value > 0) {
      centerIndicatorRef.value?.show('backward', skipSeconds.value * arrowLeftCount.value);
      seek(currentTime.value - skipSeconds.value * arrowLeftCount.value);
      arrowLeftCount.value = 0;
    }
  }, keyPressInterval);

  const { start: resetArrowRightCount } = useTimeoutFn(() => {
    if (arrowRightCount.value > 0) {
      centerIndicatorRef.value?.show('forward', skipSeconds.value * arrowRightCount.value);
      seek(currentTime.value + skipSeconds.value * arrowRightCount.value);
      arrowRightCount.value = 0;
    }
  }, keyPressInterval);

  const {
    escape,
    arrowLeft,
    arrowRight,
    arrowUp,
    arrowDown,
    space,
    m: mKey,
  } = useMagicKeys({
    passive: false,
    onEventFired(e) {
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
        e.preventDefault();
      }
    },
  });

  // Esc 退出全屏
  watch(escape!, (pressed) => {
    if (pressed && isFullscreen.value) toggleFullscreen();
  });

  // 空格切换播放/暂停
  watch(space!, (pressed) => {
    if (pressed && videoRef.value) {
      playing.value = !playing.value;
      centerIndicatorRef.value?.show(playing.value ? 'play' : 'pause');
    }
  });

  // 左方向键后退
  watch(arrowLeft!, (pressed) => {
    if (pressed && videoRef.value) {
      arrowLeftCount.value++;
      resetArrowLeftCount();
    }
  });

  // 右方向键前进
  watch(arrowRight!, (pressed) => {
    if (pressed && videoRef.value) {
      arrowRightCount.value++;
      resetArrowRightCount();
    }
  });

  // 上方向键增加音量
  watch(arrowUp!, (pressed) => {
    if (pressed) {
      const newVol = Math.min(volumeLevel.value + 5, 100);
      changeVolume(newVol);
      centerIndicatorRef.value?.show('volume', newVol);
    }
  });

  // 下方向键减小音量
  watch(arrowDown!, (pressed) => {
    if (pressed) {
      const newVol = Math.max(volumeLevel.value - 5, 0);
      changeVolume(newVol);
      centerIndicatorRef.value?.show(newVol === 0 ? 'mute' : 'volume', newVol);
    }
  });

  // M 键静音切换
  watch(mKey!, (pressed) => {
    if (pressed) {
      toggleMute();
      centerIndicatorRef.value?.show(muted.value ? 'mute' : 'volume', volumeLevel.value);
    }
  });

  // 调整音量
  const changeVolume = (val: number) => {
    volumeLevel.value = val;
    muted.value = val === 0;
  };

  // 静音切换
  const toggleMute = () => {
    muted.value = !muted.value;
  };

  // 切换分辨率（保持当前进度和播放状态）
  const changeResolution=(value:number)=>{
    gestures.cancel();
    const resolution=videoUrlList.value.find(res=>res.definition_n===value);
    if(resolution){sourceRefreshAttempted=false;loadVideo(resolution.url,currentTime.value,playing.value);}
  };

  // 切换播放速度
  const changePlaybackSpeed = (speed: number) => {
    if (videoRef.value) {
      rate.value = speed;
      videoRef.value.playbackRate = speed;
      centerIndicatorRef.value?.show('speed', speed);
    }
  };

  // 全屏切换（使用 Tauri 窗口 API）
  const toggleFullscreen = async () => {
    try {
      const isCurrentlyFullscreen = await appWindow.isFullscreen();
      await appWindow.setFullscreen(!isCurrentlyFullscreen);
      isFullscreen.value = !isCurrentlyFullscreen;
      // 全屏切换后重新显示控件并启动隐藏计时，避免窗口尺寸变化导致控件状态异常
      showControls();
      hideControlsDelayed();
    } catch (err) {
      console.error('全屏切换失败:', err);
      message.error('无法切换全屏模式');
    }
  };

  const gestures = usePlayerGestures({
    settings: () => gestureSettings.value,
    bounds: () => videoContainer.value?.getBoundingClientRect(),
    ready: () => !!videoRef.value && !!file.value && !locked.value && !loadingSource,
    time: () => currentTime.value,
    duration: () => duration.value,
    volume: () => volumeLevel.value,
    brightness: () => videoBrightness.value,
    rate: () => videoRef.value?.playbackRate ?? rate.value,
    playing: () => playing.value,
    setVolume: changeVolume,
    setBrightness: (value) => {
      videoBrightness.value = value;
      if (gestureSettings.value.rememberBrightness) settingStore.playerGestureSetting.brightness = value;
    },
    setRate: (value) => {
      if (videoRef.value) {
        rate.value = value;
        videoRef.value.playbackRate = value;
      }
    },
    seek,
    togglePlay: () => {
      playing.value = !playing.value;
      if (gestureSettings.value.hints) centerIndicatorRef.value?.show(playing.value ? 'play' : 'pause');
    },
    toggleControls: () => {
      if (controlsVisible.value) { stopControlsHideTimer(); controlsVisible.value = false; manualHidden.value=true; }
      else { manualHidden.value=false; showControls(); hideControlsDelayed(); }
    },
    fullscreen: () => { void toggleFullscreen(); },
    hint: (kind, value) => centerIndicatorRef.value?.show(kind, value),
  });
  watch(() => [gestureSettings.value.mouse, gestureSettings.value.touch], () => gestures.cancel());
  watch(() => file.value?.pc, () => gestures.cancel(), {flush:'sync'});

  function reorderPlaylist(items:MyFile[]){const current=file.value;const list=[...items];if(current&&!list.some(item=>item.pc===current.pc))list.unshift(current);videoList.value=list;playlistVersion++;}
  const handleNextVideo=async()=>{
    if(!hasNextVideo.value)return;
    let index=currentVideoIndex.value+1;
    if(playbackOrder.value==='random' && videoList.value.length>1) {
      const candidates=videoList.value.filter(item=>item.pc!==file.value?.pc);
      const next=candidates[Math.floor(Math.random()*candidates.length)];
      if(next)await switchVideo(next);
      return;
    }
    if(index>=videoList.value.length)index=0;
    const next=videoList.value[index];
    if(next)await switchVideo(next);
  };
  const handlePreviousVideo=async()=>{
    if(!hasPreviousVideo.value)return;
    const index=currentVideoIndex.value>0?currentVideoIndex.value-1:videoList.value.length-1;
    const next=videoList.value[index];if(next)await switchVideo(next);
  };
  async function toggleMiniMode(){
    if(isFullscreen.value){message.warning('请先退出全屏');return;}
    try{
      if(!miniMode.value){
        miniSize=await appWindow.innerSize();
        await appWindow.setMinSize(new LogicalSize(360,220));
        await appWindow.setSize(new LogicalSize(540,330));
        await appWindow.setAlwaysOnTop(true);alwaysOnTop.value=true;miniMode.value=true;
        controlsVisible.value=false;
      }else{
        await appWindow.setMinSize(new LogicalSize(1280,720));
        if(miniSize)await appWindow.setSize(miniSize);else await appWindow.setSize(new LogicalSize(1280,720));
        miniMode.value=false;showControls();
      }
    }catch{message.warning('迷你窗口切换失败');}
  }
  function applyCustomSpeed(){const value=customSpeed.value;if(value===null||!Number.isFinite(value)||value<0.25||value>5){message.warning('无效倍速');return false;}changePlaybackSpeed(value);return true;}
  function handleMore(key:string) {
    switch(key){
      case 'contain':case 'cover':case 'fill':case 'none':fitMode.value=key;break;
      case 'sequence':case 'loop':case 'single':case 'random':playbackOrder.value=key;break;
      case 'a':loopA.value=currentTime.value;loopB.value=null;message.info('已设置 A 点');break;
      case 'b':if(loopA.value!==null && currentTime.value>loopA.value+0.5){loopB.value=currentTime.value;message.success('A-B 循环已开启');}else message.warning('请先设置早于 B 点的 A 点');break;
      case 'clearAB':loopA.value=null;loopB.value=null;break;
      case 'top':void appWindow.setAlwaysOnTop(!alwaysOnTop.value).then(()=>{alwaysOnTop.value=!alwaysOnTop.value;}).catch(()=>message.warning('窗口置顶失败'));break;
      case 'mini':void toggleMiniMode();break;
      case 'info':showInfo.value=!showInfo.value;break;
      case 'lock':gestures.cancel();locked.value=true;controlsVisible.value=false;break;
      case 'speed':customSpeed.value=rate.value;speedDialog.value=true;break;
    }
  }
</script>
