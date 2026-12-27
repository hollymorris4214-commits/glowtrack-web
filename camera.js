/* The manual route works without a network or camera. */
const scan = (() => {
  const box=document.querySelector('#scanner'), video=box.querySelector('video');
  const message=box.querySelector('#camera'), form=box.querySelector('form');
  let session,library;
  function loadReader(){
    if(!library)library=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js';
      script.integrity='sha384-BzBxP10ZE72aitqj5UMmUsbKFliP/DZqA8Wq+BNNhlIJDGoEd1tpkMYXOg9+n6sB';
      script.crossOrigin='anonymous';
      script.onload=resolve;
      script.onerror=()=>{ library=null; reject(Error('Offline')); };
      document.head.append(script);
    });
    return library;
  }
  function stop(){
    const s=session;
    session=null;
    clearTimeout(s?.timer);
    s?.reader?.reset();
    video.srcObject?.getTracks().forEach(t=>t.stop());
    video.srcObject=null;
    box.close();
  }
  box.oncancel=e=>{e.preventDefault();stop()};
  box.querySelector('#stop').onclick=stop;
  window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&session)stop()});
  return async (label,receive)=>{
    const s=session={};
    form.reset();
    box.querySelector('h2').textContent=label;
    box.showModal();
    message.textContent='Point the camera at the barcode.';
    const apply=value=>{
      if(session!==s||!Records.code(value))return;
      stop();
      receive(Records.code(value));
    };
    form.onsubmit=e=>{e.preventDefault();apply(form.elements.barcode.value)};
    try{
      let detector;
      try{
        const supported=await window.BarcodeDetector?.getSupportedFormats();
        if(supported?.includes('ean_13'))detector=new BarcodeDetector({formats:supported.filter(f=>/^(ean|upc|code_|itf)/.test(f))});
      }catch{}
      if(!detector)await loadReader();
      if(s!==session)return;
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
      if(s!==session){stream.getTracks().forEach(t=>t.stop());return}
      video.srcObject=stream;
      if(!detector){
        s.reader=new ZXing.BrowserMultiFormatReader();
        await s.reader.decodeFromStream(stream,video,result=>{if(result?.text)apply(result.text)});
        if(session!==s)s.reader.reset();
        return;
      }
      await video.play();
      async function detect(){
        if(session!==s)return;
        try{const [hit]=await detector.detect(video);if(hit)apply(hit.rawValue)}catch{}
        if(session===s)s.timer=setTimeout(detect,350);
      }
      detect();
    }catch{
      if(session===s){
        video.srcObject?.getTracks().forEach(t=>t.stop());
        message.textContent='Camera unavailable. Check camera permission and your connection, or type the code below.';
      }
    }
  };
})();
