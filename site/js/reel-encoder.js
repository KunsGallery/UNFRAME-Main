// Frame-by-frame video for the reel studio. Each frame is drawn at an exact time (frame / fps),
// encoded to H.264 with WebCodecs and muxed into an MP4 with AAC audio (Opus where the browser has
// no AAC encoder, as in Firefox), so the result never drops frames on a slow computer and the cuts
// land on the music exactly. Browsers without WebCodecs or an H.264 encoder keep the real-time
// MediaRecorder path in virtual-reel.js.
export const REEL_FPS=30,REEL_RATES=[30,60],AUDIO_FRAME=1024;
// A keyframe every two seconds.
export const keyframeEvery=(fps=REEL_FPS)=>fps*2;
const MUXER_URL=new URL('../assets/vendor/mp4-muxer-5.2.2/mp4-muxer.esm.js',import.meta.url).href;
// High profile first (best quality per bit), then Main and Baseline. Level 4.0 covers 1080p at 30
// frames a second, level 4.2 at 60.
export const videoCodecs=(fps=REEL_FPS)=>{const level=fps>30?'2a':'28';return [`avc1.6400${level}`,`avc1.4d00${level}`,`avc1.42e0${level}`];};
// AAC plays everywhere; Opus in MP4 is the fallback for browsers without an AAC encoder.
const AUDIO_CODECS=[{codec:'mp4a.40.2',mux:'aac'},{codec:'opus',mux:'opus'}];
export const frameCount=(length,fps=REEL_FPS)=>Math.max(1,Math.round(length*fps));
export const frameTime=(index,fps=REEL_FPS)=>index/fps;
export const videoBitrate=(width,height,fps=REEL_FPS)=>(Math.max(width,height)>=1920?10_000_000:6_000_000)*(fps>30?1.6:1);
// Splits `length` samples into encoder-sized blocks: [{offset,size}].
export function audioBlocks(length,size=AUDIO_FRAME){
 const blocks=[];for(let offset=0;offset<length;offset+=size)blocks.push({offset,size:Math.min(size,length-offset)});
 return blocks;
}
// The encoder settings this browser can use at `fps` (or at 30 if it cannot encode 60), or null to
// fall back to MediaRecorder: {video,audio,fps,audioMux}.
export async function encoderPlan(width,height,audio,fps=REEL_FPS){
 if(!window.VideoEncoder||!window.VideoFrame)return null;
 let video=null;
 for(const rate of [...new Set([fps,REEL_FPS])]){
  for(const codec of videoCodecs(rate)){
   const config={codec,width,height,bitrate:videoBitrate(width,height,rate),framerate:rate,avc:{format:'avc'}};
   try{if((await VideoEncoder.isConfigSupported(config)).supported){video=config;break;}}catch{}
  }
  if(video)break;
 }
 if(!video)return null;
 const rate=video.framerate;
 if(!audio)return {video,audio:null,fps:rate,audioMux:null};
 if(!window.AudioEncoder||!window.AudioData)return null;
 for(const {codec,mux} of AUDIO_CODECS){
  const config={codec,sampleRate:audio.sampleRate,numberOfChannels:audio.numberOfChannels,bitrate:192000};
  try{if((await AudioEncoder.isConfigSupported(config)).supported)return {video,audio:config,fps:rate,audioMux:mux};}catch{}
 }
 return null;
}
// Lets the page breathe (progress bar, cancel button) without relying on timers, which a
// background tab slows to once a second.
const breathe=()=>new Promise(resolve=>{const channel=new MessageChannel();channel.port1.onmessage=()=>resolve();channel.port2.postMessage(0);});
// plan: from encoderPlan. draw(time) paints the frame for that time into `canvas`.
// audioBuffer: the mixed soundtrack (AudioBuffer) or null. Returns an MP4 Blob.
export async function encodeReel({plan,canvas,length,draw,audioBuffer=null,onProgress=()=>{},isCancelled=()=>false}){
 const {Muxer,ArrayBufferTarget}=await import(MUXER_URL);
 const {width,height}=plan.video,fps=plan.fps||REEL_FPS;
 const muxer=new Muxer({target:new ArrayBufferTarget(),fastStart:'in-memory',firstTimestampBehavior:'offset',
  video:{codec:'avc',width,height,frameRate:fps},
  ...(plan.audio&&audioBuffer?{audio:{codec:plan.audioMux||'aac',numberOfChannels:plan.audio.numberOfChannels,sampleRate:plan.audio.sampleRate}}:{})});
 let failure=null;const fail=error=>{failure??=error;};
 const video=new VideoEncoder({output:(chunk,meta)=>muxer.addVideoChunk(chunk,meta),error:fail});
 video.configure(plan.video);
 const total=frameCount(length,fps),keyEvery=keyframeEvery(fps);let audio=null;
 try{
  for(let i=0;i<total;i++){
   if(failure)throw failure;if(isCancelled())throw new Error('취소했습니다.');
   const time=frameTime(i,fps);draw(time);
   const frame=new VideoFrame(canvas,{timestamp:Math.round(time*1e6),duration:Math.round(1e6/fps)});
   video.encode(frame,{keyFrame:i%keyEvery===0});frame.close();
   // Keep the encoder queue short so memory stays flat at 1080p.
   while(video.encodeQueueSize>4){await new Promise(resolve=>video.addEventListener('dequeue',resolve,{once:true}));if(failure)throw failure;}
   onProgress(time,'video');if(i%(fps>30?6:3)===0)await breathe();
  }
  await video.flush();if(failure)throw failure;
  if(plan.audio&&audioBuffer){
   audio=new AudioEncoder({output:(chunk,meta)=>muxer.addAudioChunk(chunk,meta),error:fail});
   audio.configure(plan.audio);
   const channels=plan.audio.numberOfChannels,rate=audioBuffer.sampleRate,data=Array.from({length:channels},(_,c)=>audioBuffer.getChannelData(Math.min(c,audioBuffer.numberOfChannels-1)));
   for(const {offset,size} of audioBlocks(audioBuffer.length)){
    if(failure)throw failure;if(isCancelled())throw new Error('취소했습니다.');
    const planar=new Float32Array(size*channels);for(let c=0;c<channels;c++)planar.set(data[c].subarray(offset,offset+size),c*size);
    const block=new AudioData({format:'f32-planar',sampleRate:rate,numberOfFrames:size,numberOfChannels:channels,timestamp:Math.round(offset/rate*1e6),data:planar});
    audio.encode(block);block.close();
    if(audio.encodeQueueSize>16)await new Promise(resolve=>audio.addEventListener('dequeue',resolve,{once:true}));
   }
   await audio.flush();if(failure)throw failure;
  }
  muxer.finalize();
  return new Blob([muxer.target.buffer],{type:'video/mp4'});
 }finally{if(video.state!=='closed')video.close();if(audio&&audio.state!=='closed')audio.close();}
}
