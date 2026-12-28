(function(){"use strict";var di=Object.defineProperty,Tm=Object.getOwnPropertyDescriptor,Im=Object.getOwnPropertyNames,Em=Object.prototype.hasOwnProperty,Cm=(e=>typeof require<"u"?require:typeof Proxy<"u"?new Proxy(e,{get:(t,r)=>(typeof require<"u"?require:t)[r]}):e)(function(e){if(typeof require<"u")return require.apply(this,arguments);throw Error('Dynamic require of "'+e+'" is not supported')}),U=(e,t,r)=>()=>{if(r)throw r[0];try{return e&&(t=e(e=0)),t}catch(i){throw r=[i],i}},Gt=(e,t)=>{for(var r in t)di(e,r,{get:t[r],enumerable:!0})},zm=(e,t,r,i)=>{if(t&&typeof t=="object"||typeof t=="function")for(let n of Im(t))!Em.call(e,n)&&n!==r&&di(e,n,{get:()=>t[n],enumerable:!(i=Tm(t,n))||i.enumerable});return e},tr=e=>zm(di({},"__esModule",{value:!0}),e),Ft,st,pi,Ht,ci,Ua,Pa,hi=U(()=>{"use strict";Ft=new Map,st=[],pi=new WeakMap,Ht=(e,t,r)=>{if(t&&typeof t.init=="function"&&typeof t.createInferenceSessionHandler=="function"){let i=Ft.get(e);if(i===void 0)Ft.set(e,{backend:t,priority:r});else{if(i.priority>r)return;if(i.priority===r&&i.backend!==t)throw new Error(`cannot register backend "${e}" using priority ${r}`)}if(r>=0){let n=st.indexOf(e);n!==-1&&st.splice(n,1);for(let a=0;a<st.length;a++)if(Ft.get(st[a]).priority<=r){st.splice(a,0,e);return}st.push(e)}return}throw new TypeError("not a valid backend")},ci=async e=>{let t=Ft.get(e);if(!t)return"backend not found.";if(t.initialized)return t.backend;if(t.aborted)return t.error;{let r=!!t.initPromise;try{if(!r){let i=t.backend,n=pi.get(i);t.initPromise=n?n.then(async()=>i.init(e),async()=>i.init(e)):i.init(e),pi.set(i,t.initPromise)}return await t.initPromise,t.initialized=!0,t.backend}catch(i){return r||(t.error=`${i}`,t.aborted=!0),t.error}finally{delete t.initPromise}}},Ua=async e=>{let t=e.executionProviders||[],r=t.map(l=>typeof l=="string"?l:l.name),i=r.length===0?st:r,n,a=[],s=new Set;for(let l of i){let d=await ci(l);typeof d=="string"?a.push({name:l,err:d}):(n||(n=d),n===d&&s.add(l))}if(!n)throw new Error(`no available backend found. ERR: ${a.map(l=>`[${l.name}] ${l.err}`).join(", ")}`);for(let{name:l,err:d}of a)r.includes(l)&&console.warn(`removing requested execution provider "${l}" from session options because it is not available: ${d}`);let o=t.filter(l=>s.has(typeof l=="string"?l:l.name));return[n,new Proxy(e,{get:(l,d)=>d==="executionProviders"?o:Reflect.get(l,d)})]},Pa=async()=>{let e=[];for(let r of st){if(typeof Ft.get(r).backend.createLoraAdapterHandler!="function")continue;let i=await ci(r);if(typeof i!="string")return i;e.push({name:r,err:i})}let t=e.length===0?"":` ERR: ${e.map(r=>`[${r.name}] ${r.err}`).join(", ")}`;throw new Error(`no available backend supports LoRA adapters.${t}`)}}),Am=U(()=>{"use strict";hi()}),La,Om=U(()=>{"use strict";La="1.31.1"}),fi,Ae,qa=U(()=>{"use strict";Om(),fi="warning",Ae={wasm:{},webgl:{},webgpu:{},versions:{common:La},set logLevel(e){if(e!==void 0){if(typeof e!="string"||["verbose","info","warning","error","fatal"].indexOf(e)===-1)throw new Error(`Unsupported logging level: ${e}`);fi=e}},get logLevel(){return fi}},Object.defineProperty(Ae,"logLevel",{enumerable:!0})}),ye,Bm=U(()=>{"use strict";qa(),ye=Ae}),kr,mi,qe,Ne,St,kt,gi=U(()=>{"use strict";qa(),kr=(e,t)=>{(typeof Ae.trace>"u"?!Ae.wasm.trace:!Ae.trace)||console.timeStamp(`${e}::ORT::${t}`)},mi=(e,t)=>{let r=new Error().stack?.split(/\r\n|\r|\n/g)||[],i=!1;for(let n=0;n<r.length;n++){if(i&&!r[n].includes("TRACE_FUNC")){let a=`FUNC_${e}::${r[n].trim().split(" ")[1]}`;t&&(a+=`::${t}`),kr("CPU",a);return}r[n].includes("TRACE_FUNC")&&(i=!0)}},qe=e=>{(typeof Ae.trace>"u"?!Ae.wasm.trace:!Ae.trace)||mi("BEGIN",e)},Ne=e=>{(typeof Ae.trace>"u"?!Ae.wasm.trace:!Ae.trace)||mi("END",e)},St=e=>{(typeof Ae.trace>"u"?!Ae.wasm.trace:!Ae.trace)||console.time(`ORT::${e}`)},kt=e=>{(typeof Ae.trace>"u"?!Ae.wasm.trace:!Ae.trace)||console.timeEnd(`ORT::${e}`)}}),yi,Wa=U(()=>{"use strict";hi(),gi(),yi=class xm{constructor(t,r){this.backend=t,this.handler=r}static async create(t){if(qe(),typeof t!="string"&&!(t instanceof Uint8Array))throw new TypeError("Unexpected argument[0]: must be 'path' or 'buffer'.");let r=await Pa(),i=await r.createLoraAdapterHandler(t);return Ne(),new xm(r,i)}async release(){return this.handler.dispose()}}}),Va,Ga,Mm=U(()=>{"use strict";Va=(e,t)=>{let r=typeof document<"u"?document.createElement("canvas"):new OffscreenCanvas(1,1);r.width=e.dims[3],r.height=e.dims[2];let i=r.getContext("2d");if(i!=null){let n,a;t?.tensorLayout!==void 0&&t.tensorLayout==="NHWC"?(n=e.dims[2],a=e.dims[3]):(n=e.dims[3],a=e.dims[2]);let s=t?.format!==void 0?t.format:"RGB",o=t?.norm,l,d;o===void 0||o.mean===void 0?l=[255,255,255,255]:typeof o.mean=="number"?l=[o.mean,o.mean,o.mean,o.mean]:(l=[o.mean[0],o.mean[1],o.mean[2],0],o.mean[3]!==void 0&&(l[3]=o.mean[3])),o===void 0||o.bias===void 0?d=[0,0,0,0]:typeof o.bias=="number"?d=[o.bias,o.bias,o.bias,o.bias]:(d=[o.bias[0],o.bias[1],o.bias[2],0],o.bias[3]!==void 0&&(d[3]=o.bias[3]));let c=a*n,h=0,f=c,_=c*2,g=-1;s==="RGBA"?(h=0,f=c,_=c*2,g=c*3):s==="RGB"?(h=0,f=c,_=c*2):s==="RBG"&&(h=0,_=c,f=c*2);for(let $=0;$<a;$++)for(let k=0;k<n;k++){let b=(e.data[h++]-d[0])*l[0],w=(e.data[f++]-d[1])*l[1],v=(e.data[_++]-d[2])*l[2],T=g===-1?255:(e.data[g++]-d[3])*l[3];i.fillStyle="rgba("+b+","+w+","+v+","+T+")",i.fillRect(k,$,1,1)}if("toDataURL"in r)return r.toDataURL();throw new Error("toDataURL is not supported")}else throw new Error("Can not access image data")},Ga=(e,t)=>{let r=typeof document<"u"?document.createElement("canvas").getContext("2d"):new OffscreenCanvas(1,1).getContext("2d"),i;if(r!=null){let n,a,s;t?.tensorLayout!==void 0&&t.tensorLayout==="NHWC"?(n=e.dims[2],a=e.dims[1],s=e.dims[3]):(n=e.dims[3],a=e.dims[2],s=e.dims[1]);let o=t!==void 0&&t.format!==void 0?t.format:"RGB",l=t?.norm,d,c;l===void 0||l.mean===void 0?d=[255,255,255,255]:typeof l.mean=="number"?d=[l.mean,l.mean,l.mean,l.mean]:(d=[l.mean[0],l.mean[1],l.mean[2],255],l.mean[3]!==void 0&&(d[3]=l.mean[3])),l===void 0||l.bias===void 0?c=[0,0,0,0]:typeof l.bias=="number"?c=[l.bias,l.bias,l.bias,l.bias]:(c=[l.bias[0],l.bias[1],l.bias[2],0],l.bias[3]!==void 0&&(c[3]=l.bias[3]));let h=a*n;if(t!==void 0&&(t.format!==void 0&&s===4&&t.format!=="RGBA"||s===3&&t.format!=="RGB"&&t.format!=="BGR"))throw new Error("Tensor format doesn't match input tensor dims");let f=4,_=0,g=1,$=2,k=3,b=0,w=h,v=h*2,T=-1;o==="RGBA"?(b=0,w=h,v=h*2,T=h*3):o==="RGB"?(b=0,w=h,v=h*2):o==="RBG"&&(b=0,v=h,w=h*2),i=r.createImageData(n,a);for(let I=0;I<a*n;_+=f,g+=f,$+=f,k+=f,I++)i.data[_]=(e.data[b++]-c[0])*d[0],i.data[g]=(e.data[w++]-c[1])*d[1],i.data[$]=(e.data[v++]-c[2])*d[2],i.data[k]=T===-1?255:(e.data[T++]-c[3])*d[3]}else throw new Error("Can not access image data");return i}}),Tr,Fa,Ha,ja,Ka,Za,Rm=U(()=>{"use strict";wi(),Tr=(e,t)=>{if(e===void 0)throw new Error("Image buffer must be defined");if(t.height===void 0||t.width===void 0)throw new Error("Image height and width must be defined");if(t.tensorLayout==="NHWC")throw new Error("NHWC Tensor layout is not supported yet");let{height:r,width:i}=t,n=t.norm??{mean:255,bias:0},a,s;typeof n.mean=="number"?a=[n.mean,n.mean,n.mean,n.mean]:a=[n.mean[0],n.mean[1],n.mean[2],n.mean[3]??255],typeof n.bias=="number"?s=[n.bias,n.bias,n.bias,n.bias]:s=[n.bias[0],n.bias[1],n.bias[2],n.bias[3]??0];let o=t.format!==void 0?t.format:"RGBA",l=t.tensorFormat!==void 0&&t.tensorFormat!==void 0?t.tensorFormat:"RGB",d=r*i,c=l==="RGBA"?new Float32Array(d*4):new Float32Array(d*3),h=4,f=0,_=1,g=2,$=3,k=0,b=d,w=d*2,v=-1;o==="RGB"&&(h=3,f=0,_=1,g=2,$=-1),l==="RGBA"?v=d*3:l==="RBG"?(k=0,w=d,b=d*2):l==="BGR"&&(w=0,b=d,k=d*2);for(let T=0;T<d;T++,f+=h,g+=h,_+=h,$+=h)c[k++]=(e[f]+s[0])/a[0],c[b++]=(e[_]+s[1])/a[1],c[w++]=(e[g]+s[2])/a[2],v!==-1&&$!==-1&&(c[v++]=(e[$]+s[3])/a[3]);return l==="RGBA"?new De("float32",c,[1,4,r,i]):new De("float32",c,[1,3,r,i])},Fa=async(e,t)=>{let r=typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement,i=typeof ImageData<"u"&&e instanceof ImageData,n=typeof ImageBitmap<"u"&&e instanceof ImageBitmap,a=typeof e=="string",s,o=t??{},l=()=>{if(typeof document<"u")return document.createElement("canvas");if(typeof OffscreenCanvas<"u")return new OffscreenCanvas(1,1);throw new Error("Canvas is not supported")},d=c=>typeof HTMLCanvasElement<"u"&&c instanceof HTMLCanvasElement||c instanceof OffscreenCanvas?c.getContext("2d"):null;if(r){let c=l();c.width=e.width,c.height=e.height;let h=d(c);if(h!=null){let f=e.height,_=e.width;if(t!==void 0&&t.resizedHeight!==void 0&&t.resizedWidth!==void 0&&(f=t.resizedHeight,_=t.resizedWidth),t!==void 0){if(o=t,t.tensorFormat!==void 0)throw new Error("Image input config format must be RGBA for HTMLImageElement");o.tensorFormat="RGBA",o.height=f,o.width=_}else o.tensorFormat="RGBA",o.height=f,o.width=_;h.drawImage(e,0,0),s=h.getImageData(0,0,_,f).data}else throw new Error("Can not access image data")}else if(i){let c,h;if(t!==void 0&&t.resizedWidth!==void 0&&t.resizedHeight!==void 0?(c=t.resizedHeight,h=t.resizedWidth):(c=e.height,h=e.width),t!==void 0&&(o=t),o.format="RGBA",o.height=c,o.width=h,t!==void 0){let f=l();f.width=h,f.height=c;let _=d(f);if(_!=null)_.putImageData(e,0,0),s=_.getImageData(0,0,h,c).data;else throw new Error("Can not access image data")}else s=e.data}else if(n){if(t===void 0)throw new Error("Please provide image config with format for Imagebitmap");let c=l();c.width=e.width,c.height=e.height;let h=d(c);if(h!=null){let f=e.height,_=e.width;return h.drawImage(e,0,0,_,f),s=h.getImageData(0,0,_,f).data,o.height=f,o.width=_,Tr(s,o)}else throw new Error("Can not access image data")}else{if(a)return new Promise((c,h)=>{let f=l(),_=d(f);if(!e||!_)return h();let g=new Image;g.crossOrigin="Anonymous",g.src=e,g.onload=()=>{f.width=g.width,f.height=g.height,_.drawImage(g,0,0,f.width,f.height);let $=_.getImageData(0,0,f.width,f.height);o.height=f.height,o.width=f.width,c(Tr($.data,o))}});throw new Error("Input data provided is not supported - aborted tensor creation")}if(s!==void 0)return Tr(s,o);throw new Error("Input data provided is not supported - aborted tensor creation")},Ha=(e,t)=>{let{width:r,height:i,download:n,dispose:a}=t,s=[1,i,r,4];return new De({location:"texture",type:"float32",texture:e,dims:s,download:n,dispose:a})},ja=(e,t)=>{let{dataType:r,dims:i,download:n,dispose:a}=t;return new De({location:"gpu-buffer",type:r??"float32",gpuBuffer:e,dims:i,download:n,dispose:a})},Ka=(e,t)=>{let{dataType:r,dims:i,download:n,dispose:a}=t;return new De({location:"ml-tensor",type:r??"float32",mlTensor:e,dims:i,download:n,dispose:a})},Za=(e,t,r)=>new De({location:"cpu-pinned",type:e,data:t,dims:r??[t.length]})}),Tt,rr,_i,Qa,Nm=U(()=>{"use strict";Tt=new Map([["float32",Float32Array],["uint8",Uint8Array],["int8",Int8Array],["uint16",Uint16Array],["int16",Int16Array],["int32",Int32Array],["bool",Uint8Array],["float64",Float64Array],["uint32",Uint32Array],["int4",Uint8Array],["uint4",Uint8Array]]),rr=new Map([[Float32Array,"float32"],[Uint8Array,"uint8"],[Int8Array,"int8"],[Uint16Array,"uint16"],[Int16Array,"int16"],[Int32Array,"int32"],[Float64Array,"float64"],[Uint32Array,"uint32"]]),_i=!1,Qa=()=>{if(!_i){_i=!0;let e=typeof BigInt64Array<"u"&&BigInt64Array.from,t=typeof BigUint64Array<"u"&&BigUint64Array.from,r=globalThis.Float16Array,i=typeof r<"u"&&r.from;e&&(Tt.set("int64",BigInt64Array),rr.set(BigInt64Array,"int64")),t&&(Tt.set("uint64",BigUint64Array),rr.set(BigUint64Array,"uint64")),i?(Tt.set("float16",r),rr.set(r,"float16")):Tt.set("float16",Uint16Array)}}}),Xa,Ya,Dm=U(()=>{"use strict";wi(),Xa=e=>{let t=1;for(let r=0;r<e.length;r++){let i=e[r];if(typeof i!="number"||!Number.isSafeInteger(i))throw new TypeError(`dims[${r}] must be an integer, got: ${i}`);if(i<0)throw new RangeError(`dims[${r}] must be a non-negative integer, got: ${i}`);t*=i}return t},Ya=(e,t)=>{switch(e.location){case"cpu":return new De(e.type,e.data,t);case"cpu-pinned":return new De({location:"cpu-pinned",data:e.data,type:e.type,dims:t});case"texture":return new De({location:"texture",texture:e.texture,type:e.type,dims:t});case"gpu-buffer":return new De({location:"gpu-buffer",gpuBuffer:e.gpuBuffer,type:e.type,dims:t});case"ml-tensor":return new De({location:"ml-tensor",mlTensor:e.mlTensor,type:e.type,dims:t});default:throw new Error(`tensorReshape: tensor location ${e.location} is not supported`)}}}),De,wi=U(()=>{"use strict";Mm(),Rm(),Nm(),Dm(),De=class{constructor(e,t,r){Qa();let i,n;if(typeof e=="object"&&"location"in e)switch(this.dataLocation=e.location,i=e.type,n=e.dims,e.location){case"cpu-pinned":{let s=Tt.get(i);if(!s)throw new TypeError(`unsupported type "${i}" to create tensor from pinned buffer`);if(!(e.data instanceof s))throw new TypeError(`buffer should be of type ${s.name}`);this.cpuData=e.data;break}case"texture":{if(i!=="float32")throw new TypeError(`unsupported type "${i}" to create tensor from texture`);this.gpuTextureData=e.texture,this.downloader=e.download,this.disposer=e.dispose;break}case"gpu-buffer":{if(i!=="float32"&&i!=="float16"&&i!=="int32"&&i!=="int64"&&i!=="uint32"&&i!=="uint8"&&i!=="bool"&&i!=="uint4"&&i!=="int4")throw new TypeError(`unsupported type "${i}" to create tensor from gpu buffer`);this.gpuBufferData=e.gpuBuffer,this.downloader=e.download,this.disposer=e.dispose;break}case"ml-tensor":{if(i!=="float32"&&i!=="float16"&&i!=="int32"&&i!=="int64"&&i!=="uint32"&&i!=="uint64"&&i!=="int8"&&i!=="uint8"&&i!=="bool"&&i!=="uint4"&&i!=="int4")throw new TypeError(`unsupported type "${i}" to create tensor from MLTensor`);this.mlTensorData=e.mlTensor,this.downloader=e.download,this.disposer=e.dispose;break}default:throw new Error(`Tensor constructor: unsupported location '${this.dataLocation}'`)}else{let s,o;if(typeof e=="string")if(i=e,o=r,e==="string"){if(!Array.isArray(t))throw new TypeError("A string tensor's data must be a string array.");s=t}else{let l=Tt.get(e);if(l===void 0)throw new TypeError(`Unsupported tensor type: ${e}.`);if(Array.isArray(t)){if(e==="float16"&&l===Uint16Array||e==="uint4"||e==="int4")throw new TypeError(`Creating a ${e} tensor from number array is not supported. Please use ${l.name} as data.`);e==="uint64"||e==="int64"?s=l.from(t,BigInt):s=l.from(t)}else if(t instanceof l)s=t;else if(t instanceof Uint8ClampedArray)if(e==="uint8")s=Uint8Array.from(t);else throw new TypeError("A Uint8ClampedArray tensor's data must be type of uint8");else if(e==="float16"&&t instanceof Uint16Array&&l!==Uint16Array)s=new globalThis.Float16Array(t.buffer,t.byteOffset,t.length);else throw new TypeError(`A ${i} tensor's data must be type of ${l}`)}else if(o=t,Array.isArray(e)){if(e.length===0)throw new TypeError("Tensor type cannot be inferred from an empty array.");let l=typeof e[0];if(l==="string")i="string",s=e;else if(l==="boolean")i="bool",s=Uint8Array.from(e);else throw new TypeError(`Invalid element type of data array: ${l}.`)}else if(e instanceof Uint8ClampedArray)i="uint8",s=Uint8Array.from(e);else{let l=rr.get(e.constructor);if(l===void 0)throw new TypeError(`Unsupported type for tensor data: ${e.constructor}.`);i=l,s=e}if(o===void 0)o=[s.length];else if(!Array.isArray(o))throw new TypeError("A tensor's dims must be a number array");n=o,this.cpuData=s,this.dataLocation="cpu"}let a=Xa(n);if(this.cpuData&&a!==this.cpuData.length&&!((i==="uint4"||i==="int4")&&Math.ceil(a/2)===this.cpuData.length))throw new Error(`Tensor's size(${a}) does not match data length(${this.cpuData.length}).`);this.type=i,this.dims=n,this.size=a}static async fromImage(e,t){return Fa(e,t)}static fromTexture(e,t){return Ha(e,t)}static fromGpuBuffer(e,t){return ja(e,t)}static fromMLTensor(e,t){return Ka(e,t)}static fromPinnedBuffer(e,t,r){return Za(e,t,r)}toDataURL(e){return Va(this,e)}toImageData(e){return Ga(this,e)}get data(){if(this.ensureValid(),!this.cpuData)throw new Error("The data is not on CPU. Use `getData()` to download GPU data to CPU, or use `texture` or `gpuBuffer` property to access the GPU data directly.");return this.cpuData}get location(){return this.dataLocation}get texture(){if(this.ensureValid(),!this.gpuTextureData)throw new Error("The data is not stored as a WebGL texture.");return this.gpuTextureData}get gpuBuffer(){if(this.ensureValid(),!this.gpuBufferData)throw new Error("The data is not stored as a WebGPU buffer.");return this.gpuBufferData}get mlTensor(){if(this.ensureValid(),!this.mlTensorData)throw new Error("The data is not stored as a WebNN MLTensor.");return this.mlTensorData}async getData(e){switch(this.ensureValid(),this.dataLocation){case"cpu":case"cpu-pinned":return this.data;case"texture":case"gpu-buffer":case"ml-tensor":{if(!this.downloader)throw new Error("The current tensor is not created with a specified data downloader.");if(this.isDownloading)throw new Error("The current tensor is being downloaded.");try{this.isDownloading=!0;let t=await this.downloader();return this.downloader=void 0,this.dataLocation="cpu",this.cpuData=t,e&&this.disposer&&(this.disposer(),this.disposer=void 0),t}finally{this.isDownloading=!1}}default:throw new Error(`cannot get data from location: ${this.dataLocation}`)}}dispose(){if(this.isDownloading)throw new Error("The current tensor is being downloaded.");this.disposer&&(this.disposer(),this.disposer=void 0),this.cpuData=void 0,this.gpuTextureData=void 0,this.gpuBufferData=void 0,this.mlTensorData=void 0,this.downloader=void 0,this.isDownloading=void 0,this.dataLocation="none"}ensureValid(){if(this.dataLocation==="none")throw new Error("The tensor is disposed.")}reshape(e){if(this.ensureValid(),this.downloader||this.disposer)throw new Error("Cannot reshape a tensor that owns GPU resource.");return Ya(this,e)}}}),Ge,Ja=U(()=>{"use strict";wi(),Ge=De}),es,Um=U(()=>{"use strict";hi(),Wa(),Ja(),gi(),es=class Sm{constructor(t,r){this.handler=t,this.backend=r}async run(t,r,i){qe(),St("InferenceSession.run");let n={},a={};if(typeof t!="object"||t===null||t instanceof Ge||Array.isArray(t))throw new TypeError("'feeds' must be an object that use input names as keys and OnnxValue as corresponding values.");let s=!0;if(typeof r=="object"){if(r===null)throw new TypeError("Unexpected argument[1]: cannot be null.");if(r instanceof Ge)throw new TypeError("'fetches' cannot be a Tensor");if(Array.isArray(r)){if(r.length===0)throw new TypeError("'fetches' cannot be an empty array.");s=!1;for(let c of r){if(typeof c!="string")throw new TypeError("'fetches' must be a string array or an object.");if(this.outputNames.indexOf(c)===-1)throw new RangeError(`'fetches' contains invalid output name: ${c}.`);n[c]=null}if(typeof i=="object"&&i!==null)a=i;else if(typeof i<"u")throw new TypeError("'options' must be an object.")}else{let c=!1,h=Object.getOwnPropertyNames(r);for(let f of this.outputNames)if(h.indexOf(f)!==-1){let _=r[f];(_===null||_ instanceof Ge)&&(c=!0,s=!1,n[f]=_)}if(c){if(typeof i=="object"&&i!==null)a=i;else if(typeof i<"u")throw new TypeError("'options' must be an object.")}else a=r}}else if(typeof r<"u")throw new TypeError("Unexpected argument[1]: must be 'fetches' or 'options'.");for(let c of this.inputNames)if(typeof t[c]>"u")throw new Error(`input '${c}' is missing in 'feeds'.`);if(s)for(let c of this.outputNames)n[c]=null;let o;if(a.activeLoraAdapters!==void 0){if(!Array.isArray(a.activeLoraAdapters))throw new TypeError("'activeLoraAdapters' must be an array.");o=a.activeLoraAdapters.map(c=>{if(!(c instanceof yi))throw new TypeError("'activeLoraAdapters' must be an array of LoraAdapter objects.");if(c.backend!==this.backend)throw new Error("LoRA adapter was created by a different backend than the session.");return c.handler})}let l=await this.handler.run(t,n,a,o),d={};for(let c in l)if(Object.hasOwnProperty.call(l,c)){let h=l[c];h instanceof Ge?d[c]=h:d[c]=new Ge(h.type,h.data,h.dims)}return kt("InferenceSession.run"),Ne(),d}async release(){return this.handler.dispose()}static async create(t,r,i,n){qe(),St("InferenceSession.create");let a,s={};if(typeof t=="string"){if(a=t,typeof r=="object"&&r!==null)s=r;else if(typeof r<"u")throw new TypeError("'options' must be an object.")}else if(t instanceof Uint8Array){if(a=t,typeof r=="object"&&r!==null)s=r;else if(typeof r<"u")throw new TypeError("'options' must be an object.")}else if(t instanceof ArrayBuffer||typeof SharedArrayBuffer<"u"&&t instanceof SharedArrayBuffer){let c=t,h=0,f=t.byteLength;if(typeof r=="object"&&r!==null)s=r;else if(typeof r=="number"){if(h=r,!Number.isSafeInteger(h))throw new RangeError("'byteOffset' must be an integer.");if(h<0||h>=c.byteLength)throw new RangeError(`'byteOffset' is out of range [0, ${c.byteLength}).`);if(f=t.byteLength-h,typeof i=="number"){if(f=i,!Number.isSafeInteger(f))throw new RangeError("'byteLength' must be an integer.");if(f<=0||h+f>c.byteLength)throw new RangeError(`'byteLength' is out of range (0, ${c.byteLength-h}].`);if(typeof n=="object"&&n!==null)s=n;else if(typeof n<"u")throw new TypeError("'options' must be an object.")}else if(typeof i<"u")throw new TypeError("'byteLength' must be a number.")}else if(typeof r<"u")throw new TypeError("'options' must be an object.");a=new Uint8Array(c,h,f)}else throw new TypeError("Unexpected argument[0]: must be 'path' or 'buffer'.");let[o,l]=await Ua(s),d=await o.createInferenceSessionHandler(a,l);return kt("InferenceSession.create"),Ne(),new Sm(d,o)}startProfiling(){this.handler.startProfiling()}endProfiling(){this.handler.endProfiling()}get inputNames(){return this.handler.inputNames}get outputNames(){return this.handler.outputNames}get inputMetadata(){return this.handler.inputMetadata}get outputMetadata(){return this.handler.outputMetadata}}}),bi,Pm=U(()=>{"use strict";Um(),bi=es}),ts,Lm=U(()=>{"use strict";Wa(),ts=yi}),qm=U(()=>{"use strict"}),Wm=U(()=>{"use strict"}),Vm=U(()=>{"use strict"}),Gm=U(()=>{"use strict"}),Fm={};Gt(Fm,{InferenceSession:()=>bi,LoraAdapter:()=>ts,TRACE:()=>kr,TRACE_EVENT_BEGIN:()=>St,TRACE_EVENT_END:()=>kt,TRACE_FUNC_BEGIN:()=>qe,TRACE_FUNC_END:()=>Ne,Tensor:()=>Ge,env:()=>ye,registerBackend:()=>Ht});var Ue=U(()=>{"use strict";Am(),Bm(),Pm(),Lm(),Ja(),qm(),Wm(),gi(),Vm(),Gm()}),$i=U(()=>{"use strict"}),rs={};Gt(rs,{default:()=>is});var vi,xi,is,Hm=U(()=>{"use strict";Kc(),It(),Ci(),vi="ort-wasm-proxy-worker",xi=globalThis.self?.name===vi,xi&&(self.onmessage=e=>{let{type:t,in:r}=e.data;try{switch(t){case"init-wasm":Oi(r.wasm).then(()=>{Kn(r).then(()=>{postMessage({type:t})},i=>{postMessage({type:t,err:i})})},i=>{postMessage({type:t,err:i})});break;case"init-ep":{let{epName:i,env:n}=r;Zn(n,i).then(()=>{postMessage({type:t})},a=>{postMessage({type:t,err:a})});break}case"copy-from":{let{buffer:i}=r,n=jr(i);postMessage({type:t,out:n});break}case"create":{let{model:i,options:n}=r;Xn(i,n).then(a=>{postMessage({type:t,out:a})},a=>{postMessage({type:t,err:a})});break}case"release":Yn(r),postMessage({type:t});break;case"run":{let{sessionId:i,inputIndices:n,inputs:a,outputIndices:s,options:o}=r;ea(i,n,a,s,new Array(s.length).fill(null),o).then(l=>{l.some(d=>d[3]!=="cpu")?postMessage({type:t,err:"Proxy does not support non-cpu tensor location."}):postMessage({type:t,out:l},ra([...a,...l]))},l=>{postMessage({type:t,err:l})});break}case"end-profiling":ta(r),postMessage({type:t});break;default:}}catch(i){postMessage({type:t,err:i})}}),is=xi?null:e=>new Worker(e??Pe,{type:"module",name:vi})}),ns={};Gt(ns,{default:()=>ss});async function as(e={}){var t=e,r=!!globalThis.window,i=!!globalThis.WorkerGlobalScope,n=i&&self.name?.startsWith("em-pthread");t.mountExternalData=(u,p)=>{u.startsWith("./")&&(u=u.substring(2)),(t.jd||(t.jd=new Map)).set(u,p)},t.unmountExternalData=()=>{delete t.jd,delete t.ke,delete t.je,delete t.le},globalThis.SharedArrayBuffer??new WebAssembly.Memory({initial:0,maximum:0,shared:!0}).buffer.constructor;let a=u=>async(...p)=>{try{if(t.hd)throw Error("Session already started");let y=t.hd={Vd:p[0],errors:[]},m=await u(...p);if(t.hd!==y)throw Error("Session mismatch");t.pd?.flush();let S=y.errors;if(0<S.length){let C=await Promise.all(S);if(C=C.filter(A=>A),0<C.length)throw Error(C.join(`
`))}return m}finally{t.hd=null}};t.jsepInit=(u,p)=>{if(u==="webgpu"){[t.pd,t.Ld,t.Pd,t.rd,t.Od,t.ic,t.Qd,t.Sd,t.Md,t.Nd,t.Rd]=p;let y=t.pd;t.jsepRegisterBuffer=(m,S,C,A)=>y.registerBuffer(m,S,C,A),t.jsepGetBuffer=m=>y.getBuffer(m),t.jsepCreateDownloader=(m,S,C)=>y.createDownloader(m,S,C),t.jsepOnCreateSession=m=>{y.onCreateSession(m)},t.jsepOnReleaseSession=m=>{y.onReleaseSession(m)},t.jsepOnRunStart=m=>y.onRunStart(m),t.Td=(m,S)=>{y.upload(m,S)}}else if(u==="webnn"){let y=p[0];[t.ce,t.Cd,t.webnnEnsureTensor,t.Dd,t.webnnDownloadTensor,t.be,t.webnnEnableTraceEvent]=p.slice(1),t.webnnReleaseTensorId=t.Cd,t.webnnUploadTensor=t.Dd,t.webnnRegisterMLContext=t.be,t.webnnOnRunStart=m=>y.onRunStart(m),t.webnnOnRunEnd=y.onRunEnd.bind(y),t.webnnOnReleaseSession=m=>{y.onReleaseSession(m)},t.webnnCreateMLTensorDownloader=(m,S)=>y.createMLTensorDownloader(m,S),t.webnnRegisterMLTensor=(m,S,C,A)=>y.registerMLTensor(m,S,C,A),t.webnnCreateMLContext=m=>y.createMLContext(m),t.webnnRegisterGraphInput=y.registerGraphInput.bind(y),t.webnnIsGraphInput=y.isGraphInput.bind(y),t.webnnRegisterGraphOutput=y.registerGraphOutput.bind(y),t.webnnIsGraphOutput=y.isGraphOutput.bind(y),t.webnnCreateTemporaryTensor=y.createTemporaryTensor.bind(y),t.webnnIsGraphInputOutputTypeSupported=y.isGraphInputOutputTypeSupported.bind(y)}};let s=()=>{let u=p=>(...y)=>{let m=nt;return y=p(...y),nt!=m?new Promise((S,C)=>{ka={resolve:S,reject:C}}):y};(p=>{for(let y of p)t[y]=u(t[y])})("_OrtAppendExecutionProvider _OrtAppendExecutionProviderV2 _OrtCreateSession _OrtRun _OrtRunWithBinding _OrtBindInput".split(" ")),a!==void 0&&(t._OrtRun=a(t._OrtRun),t._OrtRunWithBinding=a(t._OrtRunWithBinding)),s=void 0};t.asyncInit=()=>{s?.()};var o,l,d=(u,p)=>{throw p},c=self.location.href,h="";if(r||i){try{h=new URL(".",c).href}catch{}i&&(l=u=>{var p=new XMLHttpRequest;return p.open("GET",u,!1),p.responseType="arraybuffer",p.send(null),new Uint8Array(p.response)}),o=async u=>{if(z(u))return new Promise((y,m)=>{var S=new XMLHttpRequest;S.open("GET",u,!0),S.responseType="arraybuffer",S.onload=()=>{S.status==200||S.status==0&&S.response?y(S.response):m(S.status)},S.onerror=m,S.send(null)});var p=await fetch(u,{credentials:"same-origin"});if(p.ok)return p.arrayBuffer();throw Error(p.status+" : "+p.url)}}var f,_,g,$,k,b,w=console.log.bind(console),v=console.error.bind(console),T=w,I=v,E=!1,z=u=>u.startsWith("file://");function x(){wt.buffer!=D.buffer&&F()}if(n){let u=function(p){try{var y=p.data,m=y.bd;if(m==="load"){let S=[];self.onmessage=C=>S.push(C),b=()=>{postMessage({bd:"loaded"});for(let C of S)u(C);self.onmessage=u};for(let C of y.Hd)t[C]&&!t[C].proxy||(t[C]=(...A)=>{postMessage({bd:"callHandler",Fd:C,args:A})},C=="print"&&(T=t[C]),C=="printErr"&&(I=t[C]));wt=y.Zd,F(),_=y.$d,Xe(),ui()}else if(m==="run"){(function(S){var C=(x(),W)[S+52>>>2>>>0];S=(x(),W)[S+56>>>2>>>0],Af(C,C-S),oe(C)})(y.ad),za(y.ad,0,0,1,0,0),zh(),va(y.ad),N||(kf(),N=!0);try{D0(y.Xd,y.nd)}catch(S){if(S!="unwind")throw S}}else y.target!=="setimmediate"&&(m==="checkMailbox"?N&&ti():m&&(I(`worker: received unknown command ${m}`),I(y)))}catch(S){throw Tf(),S}};var N=!1;self.onunhandledrejection=p=>{throw p.reason||p},self.onmessage=u}var D,H,Z,J,O,W,Y,L,se,ne,te,P=!1;function F(){var u=wt.buffer;t.HEAP8=D=new Int8Array(u),Z=new Int16Array(u),t.HEAPU8=H=new Uint8Array(u),J=new Uint16Array(u),t.HEAP32=O=new Int32Array(u),t.HEAPU32=W=new Uint32Array(u),Y=new Float32Array(u),L=new Float64Array(u),se=new BigInt64Array(u),ne=new BigUint64Array(u)}function j(){P=!0,n?b():ct.vb()}function V(u){throw I(u="Aborted("+u+")"),E=!0,u=new WebAssembly.RuntimeError(u+". Build with -sASSERTIONS for more info."),k?.(u),u}function Se(){return{a:{na:s_,jb:a_,g:U0,G:P0,f:L0,o:q0,h:W0,$:V0,b:G0,S:F0,Ja:Nh,n:H0,aa:Lh,_a:qh,Fa:Wh,Ha:Vh,$a:Gh,Ya:Fh,Ra:Hh,Xa:jh,la:Kh,Ga:Zh,Da:Qh,Za:Xh,Ea:Yh,eb:j0,ga:K0,ya:Z0,wa:X0,fa:J0,N:ey,I:ty,xa:ry,_:ly,za:dy,Ua:py,Ba:hy,Ka:fy,ua:my,ha:gy,Ta:va,bb:yy,Q:$y,r:Ty,c:ba,kb:Iy,y:Ey,M:Cy,D:zy,m:Ay,s:of,lb:Oy,J:By,R:My,j:Ry,u:Ny,q:Dy,k:Uy,Oa:Py,Pa:Ly,Qa:qy,Ma:pf,Na:cf,va:hf,gb:Vy,db:Fy,v:Hy,ba:jy,ia:Ky,cb:Gy,V:Zy,ab:Qy,Ca:Xy,F:Wy,U:Yy,ma:si,Aa:e_,ib:Jy,hb:t_,Va:yf,Wa:_f,Ia:ma,T:wf,La:bf,ka:$f,Sa:vf,ja:xf,nb:G_,oa:P_,ob:V_,pa:U_,H:I_,e:d_,t:u_,w:o_,B:$_,pb:R_,Z:M_,x:f_,qa:N_,X:L_,ca:B_,qb:O_,ea:c_,O:v_,sb:C_,ra:A_,tb:E_,L:k_,Y:D_,d:l_,A:h_,l:p_,mb:F_,p:g_,z:y_,C:m_,E:__,K:x_,sa:T_,P:q_,da:S_,W:W_,ub:b_,ta:w_,rb:z_,i:i_,a:wt,fb:br}}}async function Xe(){function u(m,S){var C=ct=m.exports;m={};for(let[A,M]of Object.entries(C))typeof M=="function"?(C=_y(M),m[A]=C):m[A]=M;return ct=m,ct=(function(){var A=ct,M=G=>ae=>G(ae)>>>0,q=G=>()=>G()>>>0;return(A=Object.assign({},A)).wb=M(A.wb),A.ec=q(A.ec),A.gc=M(A.gc),A.uc=M(A.uc),A.vc=q(A.vc),A.zc=M(A.zc),A})(),Eh.push(ct.hc),Sf=(m=ct).wb,kf=m.xb,t._OrtInit=m.yb,t._OrtGetLastError=m.zb,t._OrtCreateSessionOptions=m.Ab,t._OrtAppendExecutionProvider=m.Bb,t._OrtGetEpDevices=m.Cb,t._OrtEpDevice_EpName=m.Db,t._OrtAppendExecutionProviderV2=m.Eb,t._OrtAddFreeDimensionOverride=m.Fb,t._OrtAddSessionConfigEntry=m.Gb,t._OrtReleaseSessionOptions=m.Hb,t._OrtCreateSession=m.Ib,t._OrtReleaseSession=m.Jb,t._OrtGetInputOutputCount=m.Kb,t._OrtGetInputOutputMetadata=m.Lb,t._OrtFree=m.Mb,t._OrtCreateTensor=m.Nb,t._OrtGetTensorData=m.Ob,t._OrtReleaseTensor=m.Pb,t._OrtCreateLoraAdapter=m.Qb,t._OrtReleaseLoraAdapter=m.Rb,t._OrtCreateRunOptions=m.Sb,t._OrtAddRunConfigEntry=m.Tb,t._OrtRunOptionsAddActiveLoraAdapter=m.Ub,t._OrtReleaseRunOptions=m.Vb,t._OrtCreateBinding=m.Wb,t._OrtBindInput=m.Xb,t._OrtBindOutput=m.Yb,t._OrtClearBoundOutputs=m.Zb,t._OrtReleaseBinding=m._b,t._OrtRunWithBinding=m.$b,t._OrtRun=m.ac,t._OrtEndProfiling=m.bc,t._JsepOutput=m.cc,t._JsepGetNodeName=m.dc,oi=m.ec,at=t._free=m.fc,xr=t._malloc=m.gc,za=m.jc,Tf=m.kc,If=m.lc,Ef=m.mc,Aa=m.nc,Cf=m.oc,zf=m.pc,le=m.qc,Sr=m.rc,Af=m.sc,oe=m.tc,Oa=m.uc,ue=m.vc,Of=m.wc,Ba=m.xc,Bf=m.yc,Mf=m.zc,Rf=m.Ac,Ma=m.Bc,Nf=m.Cc,Df=m.Dc,Uf=m.Ec,Pf=m.Fc,Lf=m.Gc,qf=m.Hc,Wf=m.Ic,Vf=m.Jc,Gf=m.Kc,Ff=m.Lc,Hf=m.Mc,jf=m.Nc,Kf=m.Oc,Zf=m.Pc,Qf=m.Qc,Xf=m.Rc,Yf=m.Sc,Jf=m.Tc,em=m.Uc,tm=m.Vc,rm=m.Wc,im=m.Xc,nm=m.Yc,am=m._c,sm=m.$c,om=m.kd,um=m.ld,lm=m.qd,dm=m.vd,pm=m.wd,cm=m.xd,hm=m.yd,fm=m.zd,mm=m.Ad,gm=m.Bd,ym=m.Gd,_m=m.Jd,wm=m.fe,bm=m.ge,$m=m.he,vm=m.ie,_=S,ct}var p,y=Se();return t.instantiateWasm?new Promise(m=>{t.instantiateWasm(y,(S,C)=>{m(u(S,C))})}):n?u(new WebAssembly.Instance(_,Se()),_):(te??=t.locateFile?t.locateFile?t.locateFile("ort-wasm-simd-threaded.jsep.wasm",h):h+"ort-wasm-simd-threaded.jsep.wasm":new URL(""+new URL("ort-wasm-simd-threaded.jsep-Dt5UNR3U.wasm",self.location.href).href,self.location.href).href,p=await(async function(m){var S=te;if(!f&&!z(S))try{var C=fetch(S,{credentials:"same-origin"});return await WebAssembly.instantiateStreaming(C,m)}catch(A){I(`wasm streaming compile failed: ${A}`),I("falling back to ArrayBuffer instantiation")}return(async function(A,M){try{var q=await(async function(G){if(!f)try{var ae=await o(G);return new Uint8Array(ae)}catch{}if(G==te&&f)G=new Uint8Array(f);else{if(!l)throw"both async and sync fetching of the wasm failed";G=l(G)}return G})(A);return await WebAssembly.instantiate(q,M)}catch(G){I(`failed to asynchronously prepare wasm: ${G}`),V(G)}})(S,m)})(y),u(p.instance,p.module))}class Be{name="ExitStatus";constructor(p){this.message=`Program terminated with exit(${p})`,this.status=p}}var Ie=u=>{u.terminate(),u.onmessage=()=>{}},ke=[],rt=0,ve=null,xe=u=>{_t.length==0&&(Oh(),Ah(_t[0]));var p=_t.pop();if(!p)return 6;$r.push(p),qt[u.ad]=p,p.ad=u.ad;var y={bd:"run",Xd:u.Wd,nd:u.nd,ad:u.ad};return p.postMessage(y,u.ud),0},Me=0,_e=(u,p,...y)=>{var m,S=16*y.length,C=ue(),A=Oa(S),M=A>>>3;for(m of y)typeof m=="bigint"?((x(),se)[M++>>>0]=1n,(x(),se)[M++>>>0]=m):((x(),se)[M++>>>0]=0n,(x(),L)[M++>>>0]=m);return u=If(u,0,S,A,p),oe(C),u};function br(u){if(n)return _e(0,1,u);if(g=u,!(0<Me)){for(var p of $r)Ie(p);for(p of _t)Ie(p);_t=[],$r=[],qt={},E=!0}d(0,new Be(u))}function Ih(u){if(n)return _e(1,0,u);ma(u)}var ma=u=>{if(g=u,n)throw Ih(u),"unwind";br(u)},_t=[],$r=[],Eh=[],qt={},Ch=u=>{var p=u.ad;delete qt[p],_t.push(u),$r.splice($r.indexOf(u),1),u.ad=0,Ef(p)};function zh(){Eh.forEach(u=>u())}var Ah=u=>new Promise(p=>{u.onmessage=S=>{var C=S.data;if(S=C.bd,C.md&&C.md!=oi()){var A=qt[C.md];A?A.postMessage(C,C.ud):I(`Internal error! Worker sent a message "${S}" to target pthread ${C.md}, but that thread no longer exists!`)}else S==="checkMailbox"?ti():S==="spawnThread"?xe(C):S==="cleanupThread"?ei(()=>{Ch(qt[C.Yd])}):S==="loaded"?(u.loaded=!0,p(u)):C.target==="setimmediate"?u.postMessage(C):S==="uncaughtException"?u.onerror(C.error):S==="callHandler"?t[C.Fd](...C.args):S&&I(`worker sent an unknown command ${S}`)},u.onerror=S=>{throw I(`worker sent an error! ${S.filename}:${S.lineno}: ${S.message}`),S};var y,m=[];for(y of[])t.propertyIsEnumerable(y)&&m.push(y);u.postMessage({bd:"load",Hd:m,Zd:wt,$d:_})});function Oh(){var u=new Worker((()=>{let p=URL;return self.location.href>"file:"&&self.location.href<"file;"?new p("ort.bundle.min.mjs",self.location.href):new URL(self.location.href)})(),{type:"module",workerData:"em-pthread",name:"em-pthread"});_t.push(u)}var wt,D0=(u,p)=>{Me=0,u=Ma(u,p),0<Me?g=u:Aa(u)},Xr=[],Yr=0;function U0(u){var p=new ga(u>>>=0);return(x(),D)[p.cd+12>>>0]==0&&(Bh(p,!0),Yr--),Mh(p,!1),Xr.push(p),Mf(u)}var Jt=0,P0=()=>{le(0,0);var u=Xr.pop();Of(u.od),Jt=0};function Bh(u,p){p=p?1:0,(x(),D)[u.cd+12>>>0]=p}function Mh(u,p){p=p?1:0,(x(),D)[u.cd+13>>>0]=p}class ga{constructor(p){this.od=p,this.cd=p-24}}var ya=u=>{var p=Jt;if(!p)return Sr(0),0;var y=new ga(p);(x(),W)[y.cd+16>>>2>>>0]=p;var m=(x(),W)[y.cd+4>>>2>>>0];if(!m)return Sr(0),p;for(var S of u){if(S===0||S===m)break;if(Bf(S,m,y.cd+16))return Sr(S),p}return Sr(m),p};function L0(){return ya([])}function q0(u){return ya([u>>>0])}function W0(u,p,y,m){return ya([u>>>0,p>>>0,y>>>0,m>>>0])}var V0=()=>{var u=Xr.pop();u||V("no exception to throw");var p=u.od;throw(x(),D)[u.cd+13>>>0]==0&&(Xr.push(u),Mh(u,!0),Bh(u,!1),Yr++),Ba(p),Jt=p};function G0(u,p,y){var m=new ga(u>>>=0);throw p>>>=0,y>>>=0,(x(),W)[m.cd+16>>>2>>>0]=0,(x(),W)[m.cd+4>>>2>>>0]=p,(x(),W)[m.cd+8>>>2>>>0]=y,Ba(u),Yr++,Jt=u}var F0=()=>Yr;function Rh(u,p,y,m){return n?_e(2,1,u,p,y,m):Nh(u,p,y,m)}function Nh(u,p,y,m){if(u>>>=0,p>>>=0,y>>>=0,m>>>=0,!globalThis.SharedArrayBuffer)return 6;var S=[];return n&&S.length===0?Rh(u,p,y,m):(u={Wd:y,ad:u,nd:m,ud:S},n?(u.bd="spawnThread",postMessage(u,S),0):xe(u))}function H0(u){throw Jt||=u>>>0,Jt}var Dh=globalThis.TextDecoder&&new TextDecoder,Uh=(u,p,y,m)=>{if(y=p+y,m)return y;for(;u[p]&&!(p>=y);)++p;return p},Ph=(u,p=0,y,m)=>{if(16<(y=Uh(u,p>>>=0,y,m))-p&&u.buffer&&Dh)return Dh.decode(u.buffer instanceof ArrayBuffer?u.subarray(p,y):u.slice(p,y));for(m="";p<y;){var S=u[p++];if(128&S){var C=63&u[p++];if((224&S)==192)m+=String.fromCharCode((31&S)<<6|C);else{var A=63&u[p++];65536>(S=(240&S)==224?(15&S)<<12|C<<6|A:(7&S)<<18|C<<12|A<<6|63&u[p++])?m+=String.fromCharCode(S):(S-=65536,m+=String.fromCharCode(55296|S>>10,56320|1023&S))}}else m+=String.fromCharCode(S)}return m},Te=(u,p,y)=>(u>>>=0)?Ph((x(),H),u,p,y):"";function Lh(u,p,y){return n?_e(3,1,u,p,y):0}function qh(u,p){if(n)return _e(4,1,u,p)}function Wh(u,p){if(n)return _e(5,1,u,p)}function Vh(u,p,y){if(n)return _e(6,1,u,p,y)}function Gh(u,p,y){return n?_e(7,1,u,p,y):0}function Fh(u,p){if(n)return _e(8,1,u,p)}function Hh(u,p,y){if(n)return _e(9,1,u,p,y)}function jh(u,p,y,m){if(n)return _e(10,1,u,p,y,m)}function Kh(u,p,y,m){if(n)return _e(11,1,u,p,y,m)}function Zh(u,p,y,m){if(n)return _e(12,1,u,p,y,m)}function Qh(u){if(n)return _e(13,1,u)}function Xh(u,p){if(n)return _e(14,1,u,p)}function Yh(u,p,y){if(n)return _e(15,1,u,p,y)}var j0=()=>V(""),it=u=>{u>>>=0;for(var p="";;){var y=(x(),H)[u++>>>0];if(!y)return p;p+=String.fromCharCode(y)}},_a={},wa={},er=class extends Error{constructor(u){super(u),this.name="BindingError"}};function pt(u,p,y={}){return(function(m,S,C={}){var A=S.name;if(!m)throw new er(`type "${A}" must have a positive integer typeid pointer`);if(wa.hasOwnProperty(m)){if(C.Id)return;throw new er(`Cannot register type '${A}' twice`)}wa[m]=S,_a.hasOwnProperty(m)&&(S=_a[m],delete _a[m],S.forEach(M=>M()))})(u,p,y)}var Jh=(u,p,y)=>{switch(p){case 1:return y?m=>(x(),D)[m>>>0]:m=>(x(),H)[m>>>0];case 2:return y?m=>(x(),Z)[m>>>1>>>0]:m=>(x(),J)[m>>>1>>>0];case 4:return y?m=>(x(),O)[m>>>2>>>0]:m=>(x(),W)[m>>>2>>>0];case 8:return y?m=>(x(),se)[m>>>3>>>0]:m=>(x(),ne)[m>>>3>>>0];default:throw new TypeError(`invalid integer width (${p}): ${u}`)}};function K0(u,p,y,m,S){u>>>=0,y>>>=0,p=it(p>>>0);let C=A=>A;if(m=m===0n){let A=8*y;C=M=>BigInt.asUintN(A,M),S=C(S)}pt(u,{name:p,Zc:C,ed:(A,M)=>(typeof M=="number"&&(M=BigInt(M)),M),dd:Jh(p,y,!m),gd:null})}function Z0(u,p,y,m){pt(u>>>=0,{name:p=it(p>>>0),Zc:function(S){return!!S},ed:function(S,C){return C?y:m},dd:function(S){return this.Zc((x(),H)[S>>>0])},gd:null})}var ef=[],Wt=[0,1,,1,null,1,!0,1,!1,1];function ba(u){9<(u>>>=0)&&--Wt[u+1]===0&&(Wt[u]=void 0,ef.push(u))}var Ve=u=>{if(!u)throw new er(`Cannot use deleted val. handle = ${u}`);return Wt[u]},Ye=u=>{switch(u){case void 0:return 2;case null:return 4;case!0:return 6;case!1:return 8;default:let p=ef.pop()||Wt.length;return Wt[p]=u,Wt[p+1]=1,p}};function $a(u){return this.Zc((x(),W)[u>>>2>>>0])}var Q0={name:"emscripten::val",Zc:u=>{var p=Ve(u);return ba(u),p},ed:(u,p)=>Ye(p),dd:$a,gd:null};function X0(u){return pt(u>>>0,Q0)}var Y0=(u,p)=>{switch(p){case 4:return function(y){return this.Zc((x(),Y)[y>>>2>>>0])};case 8:return function(y){return this.Zc((x(),L)[y>>>3>>>0])};default:throw new TypeError(`invalid float width (${p}): ${u}`)}};function J0(u,p,y){y>>>=0,pt(u>>>=0,{name:p=it(p>>>0),Zc:m=>m,ed:(m,S)=>S,dd:Y0(p,y),gd:null})}function ey(u,p,y,m,S){u>>>=0,y>>>=0,p=it(p>>>0);let C=M=>M;if(m===0){var A=32-8*y;C=M=>M<<A>>>A,S=C(S)}pt(u,{name:p,Zc:C,ed:(M,q)=>q,dd:Jh(p,y,m!==0),gd:null})}function ty(u,p,y){function m(C){var A=(x(),W)[C>>>2>>>0];return C=(x(),W)[C+4>>>2>>>0],new S((x(),D).buffer,C,A)}var S=[Int8Array,Uint8Array,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array,Float64Array,BigInt64Array,BigUint64Array][p];pt(u>>>=0,{name:y=it(y>>>0),Zc:m,dd:m},{Id:!0})}var bt=(u,p,y)=>{var m=(x(),H);if(p>>>=0,0<y){var S=p;y=p+y-1;for(var C=0;C<u.length;++C){var A=u.codePointAt(C);if(127>=A){if(p>=y)break;m[p++>>>0]=A}else if(2047>=A){if(p+1>=y)break;m[p++>>>0]=192|A>>6,m[p++>>>0]=128|63&A}else if(65535>=A){if(p+2>=y)break;m[p++>>>0]=224|A>>12,m[p++>>>0]=128|A>>6&63,m[p++>>>0]=128|63&A}else{if(p+3>=y)break;m[p++>>>0]=240|A>>18,m[p++>>>0]=128|A>>12&63,m[p++>>>0]=128|A>>6&63,m[p++>>>0]=128|63&A,C++}}m[p>>>0]=0,u=p-S}else u=0;return u},Jr=u=>{for(var p=0,y=0;y<u.length;++y){var m=u.charCodeAt(y);127>=m?p++:2047>=m?p+=2:55296<=m&&57343>=m?(p+=4,++y):p+=3}return p};function ry(u,p){pt(u>>>=0,{name:p=it(p>>>0),Zc(y){var m=(x(),W)[y>>>2>>>0];return m=Te(y+4,m,!0),at(y),m},ed(y,m){m instanceof ArrayBuffer&&(m=new Uint8Array(m));var S=typeof m=="string";if(!(S||ArrayBuffer.isView(m)&&m.BYTES_PER_ELEMENT==1))throw new er("Cannot pass non-string to std::string");var C=S?Jr(m):m.length,A=xr(4+C+1),M=A+4;return(x(),W)[A>>>2>>>0]=C,S?bt(m,M,C+1):(x(),H).set(m,M>>>0),y!==null&&y.push(at,A),A},dd:$a,gd(y){at(y)}})}var tf=globalThis.TextDecoder?new TextDecoder("utf-16le"):void 0,iy=(u,p,y)=>{if(u>>>=1,16<(p=Uh((x(),J),u,p/2,y))-u&&tf)return tf.decode((x(),J).slice(u,p));for(y="";u<p;++u){var m=(x(),J)[u>>>0];y+=String.fromCharCode(m)}return y},ny=(u,p,y)=>{if(y??=2147483647,2>y)return 0;var m=p;y=(y-=2)<2*u.length?y/2:u.length;for(var S=0;S<y;++S){var C=u.charCodeAt(S);(x(),Z)[p>>>1>>>0]=C,p+=2}return(x(),Z)[p>>>1>>>0]=0,p-m},ay=u=>2*u.length,sy=(u,p,y)=>{var m="";u>>>=2;for(var S=0;!(S>=p/4);S++){var C=(x(),W)[u+S>>>0];if(!C&&!y)break;m+=String.fromCodePoint(C)}return m},oy=(u,p,y)=>{if(p>>>=0,y??=2147483647,4>y)return 0;var m=p;y=m+y-4;for(var S=0;S<u.length;++S){var C=u.codePointAt(S);if(65535<C&&S++,(x(),O)[p>>>2>>>0]=C,(p+=4)+4>y)break}return(x(),O)[p>>>2>>>0]=0,p-m},uy=u=>{for(var p=0,y=0;y<u.length;++y)65535<u.codePointAt(y)&&y++,p+=4;return p};function ly(u,p,y){if(u>>>=0,p>>>=0,y=it(y>>>=0),p===2)var m=iy,S=ny,C=ay;else m=sy,S=oy,C=uy;pt(u,{name:y,Zc:A=>{var M=(x(),W)[A>>>2>>>0];return M=m(A+4,M*p,!0),at(A),M},ed:(A,M)=>{if(typeof M!="string")throw new er(`Cannot pass non-string to C++ string type ${y}`);var q=C(M),G=xr(4+q+p);return(x(),W)[G>>>2>>>0]=q/p,S(M,G+4,q+p),A!==null&&A.push(at,G),G},dd:$a,gd(A){at(A)}})}function dy(u,p){pt(u>>>=0,{Kd:!0,name:p=it(p>>>0),Zc:()=>{},ed:()=>{}})}function py(u){za(u>>>0,!i,1,!r,131072,!1),zh()}var ei=u=>{if(!E)try{if(u(),!(0<Me))try{n?oi()&&Aa(g):ma(g)}catch(p){p instanceof Be||p=="unwind"||d(0,p)}}catch(p){p instanceof Be||p=="unwind"||d(0,p)}},cy=!Atomics.waitAsync||globalThis.navigator?.userAgent&&91>Number((navigator.userAgent.match(/Chrom(e|ium)\/([0-9]+)\./)||[])[2]);function va(u){u>>>=0,cy||(Atomics.waitAsync((x(),O),u>>>2,u).value.then(ti),u+=128,Atomics.store((x(),O),u>>>2,1))}var ti=()=>ei(()=>{var u=oi();u&&(va(u),zf())});function hy(u,p){(u>>>=0)==p>>>0?setTimeout(ti):n?postMessage({md:u,bd:"checkMailbox"}):(u=qt[u])&&u.postMessage({bd:"checkMailbox"})}var xa=[];function fy(u,p,y,m,S){for(p>>>=0,S>>>=0,xa.length=0,y=S>>>3,m=S+m>>>3;y<m;){var C;C=(x(),se)[y++>>>0]?(x(),se)[y++>>>0]:(x(),L)[y++>>>0],xa.push(C)}return(p?Ra[p]:n_[u])(...xa)}var my=()=>{Me=0};function gy(u){u>>>=0,n?postMessage({bd:"cleanupThread",Yd:u}):Ch(qt[u])}function yy(u){}var ri=u=>{try{u()}catch(p){V(p)}};function _y(u){var p=(...y)=>{ii.push(u);try{return u(...y)}finally{E||(ii.pop(),nt&&$t===1&&ii.length===0&&($t=0,Me+=1,ri(bm),typeof Fibers<"u"&&Fibers.ne()))}};return af.set(u,p),p}var $t=0,nt=null,rf=0,ii=[],Sa=new Map,nf=new Map,af=new Map,wy=0,ka=null,by=[],sf=u=>(function(p){if(!E){if($t===0){var y=!1,m=!1;p((S=0)=>{if(!E&&(rf=S,y=!0,m)){$t=2,ri(()=>$m(nt)),typeof MainLoop<"u"&&MainLoop.Ed&&MainLoop.resume(),S=!1;try{var C=(function(){var q=(x(),O)[nt+8>>>2>>>0];return q=nf.get(q),q=af.get(q),--Me,q()})()}catch(q){C=q,S=!0}var A=!1;if(!nt){var M=ka;M&&(ka=null,(S?M.reject:M.resolve)(C),A=!0)}if(S&&!A)throw C}}),m=!0,y||($t=1,nt=(function(){var S=xr(65548),C=S+12;if((x(),W)[S>>>2>>>0]=C,(x(),W)[S+4>>>2>>>0]=C+65536,C=ii[0],!Sa.has(C)){var A=wy++;Sa.set(C,A),nf.set(A,C)}return C=Sa.get(C),(x(),O)[S+8>>>2>>>0]=C,S})(),typeof MainLoop<"u"&&MainLoop.Ed&&MainLoop.pause(),ri(()=>wm(nt)))}else $t===2?($t=0,ri(vm),at(nt),nt=null,by.forEach(ei)):V(`invalid state: ${$t}`);return rf}})(p=>{u().then(p)});function $y(u){return u>>>=0,sf(async()=>{var p=await Ve(u);return Ye(p)})}var Ta=[],vy=u=>{var p=Ta.length;return Ta.push(u),p},xy=(u,p)=>{for(var y=Array(u),m=0;m<u;++m){var S=m,C=(x(),W)[p+4*m>>>2>>>0],A=wa[C];if(A===void 0)throw u=`parameter ${m}`,C=Sf(C),p=it(C),at(C),new er(`${u} has unknown type ${p}`);y[S]=A}return y},Sy=(u,p,y)=>{var m=[];return u=u(m,y),m.length&&((x(),W)[p>>>2>>>0]=Ye(m)),u},ky={},ni=u=>{var p=ky[u];return p===void 0?it(u):p};function Ty(u,p,y){var[m,...S]=xy(u,p>>>0);p=m.ed.bind(m);var C=S.map(q=>q.dd.bind(q));u--;var A={toValue:Ve};switch(u=C.map((q,G)=>{var ae=`argFromPtr${G}`;return A[ae]=q,`${ae}(args${G?"+"+8*G:""})`}),y){case 0:var M="toValue(handle)";break;case 2:M="new (toValue(handle))";break;case 3:M="";break;case 1:A.getStringOrSymbol=ni,M="toValue(handle)[getStringOrSymbol(methodName)]"}return M+=`(${u})`,m.Kd||(A.toReturnWire=p,A.emval_returnValue=Sy,M=`return emval_returnValue(toReturnWire, destructorsRef, ${M})`),M=`return function (handle, methodName, destructorsRef, args) {
  ${M}
  }`,y=new Function(Object.keys(A),M)(...Object.values(A)),M=`methodCaller<(${S.map(q=>q.name)}) => ${m.name}>`,vy(Object.defineProperty(y,"name",{value:M}))}function Iy(u,p){return p>>>=0,(u=Ve(u>>>0))==Ve(p)}function Ey(u){return(u>>>=0)?(u=ni(u),Ye(globalThis[u])):Ye(globalThis)}function Cy(u){return u=ni(u>>>0),Ye(t[u])}function zy(u,p){return p>>>=0,u=Ve(u>>>0),p=Ve(p),Ye(u[p])}function Ay(u){9<(u>>>=0)&&(Wt[u+1]+=1)}function of(u,p,y,m,S){return Ta[u>>>0](p>>>0,y>>>0,m>>>0,S>>>0)}function Oy(u,p,y,m,S){return of(u>>>0,p>>>0,y>>>0,m>>>0,S>>>0)}function By(){return Ye([])}function My(u){u=Ve(u>>>0);for(var p=Array(u.length),y=0;y<u.length;y++)p[y]=u[y];return Ye(p)}function Ry(u){return Ye(ni(u>>>0))}function Ny(){return Ye({})}function Dy(u){for(var p=Ve(u>>>=0);p.length;){var y=p.pop();p.pop()(y)}ba(u)}function Uy(u,p,y){p>>>=0,y>>>=0,u=Ve(u>>>0),p=Ve(p),y=Ve(y),u[p]=y}function Py(u,p){u=-9007199254740992>u||9007199254740992<u?NaN:Number(u),p>>>=0,u=new Date(1e3*u),(x(),O)[p>>>2>>>0]=u.getUTCSeconds(),(x(),O)[p+4>>>2>>>0]=u.getUTCMinutes(),(x(),O)[p+8>>>2>>>0]=u.getUTCHours(),(x(),O)[p+12>>>2>>>0]=u.getUTCDate(),(x(),O)[p+16>>>2>>>0]=u.getUTCMonth(),(x(),O)[p+20>>>2>>>0]=u.getUTCFullYear()-1900,(x(),O)[p+24>>>2>>>0]=u.getUTCDay(),u=(u.getTime()-Date.UTC(u.getUTCFullYear(),0,1,0,0,0,0))/864e5|0,(x(),O)[p+28>>>2>>>0]=u}var uf=u=>u%4==0&&(u%100!=0||u%400==0),lf=[0,31,60,91,121,152,182,213,244,274,305,335],df=[0,31,59,90,120,151,181,212,243,273,304,334];function Ly(u,p){u=-9007199254740992>u||9007199254740992<u?NaN:Number(u),p>>>=0,u=new Date(1e3*u),(x(),O)[p>>>2>>>0]=u.getSeconds(),(x(),O)[p+4>>>2>>>0]=u.getMinutes(),(x(),O)[p+8>>>2>>>0]=u.getHours(),(x(),O)[p+12>>>2>>>0]=u.getDate(),(x(),O)[p+16>>>2>>>0]=u.getMonth(),(x(),O)[p+20>>>2>>>0]=u.getFullYear()-1900,(x(),O)[p+24>>>2>>>0]=u.getDay();var y=(uf(u.getFullYear())?lf:df)[u.getMonth()]+u.getDate()-1|0;(x(),O)[p+28>>>2>>>0]=y,(x(),O)[p+36>>>2>>>0]=-60*u.getTimezoneOffset(),y=new Date(u.getFullYear(),6,1).getTimezoneOffset();var m=new Date(u.getFullYear(),0,1).getTimezoneOffset();u=0|(y!=m&&u.getTimezoneOffset()==Math.min(m,y)),(x(),O)[p+32>>>2>>>0]=u}function qy(u){u>>>=0;var p=new Date((x(),O)[u+20>>>2>>>0]+1900,(x(),O)[u+16>>>2>>>0],(x(),O)[u+12>>>2>>>0],(x(),O)[u+8>>>2>>>0],(x(),O)[u+4>>>2>>>0],(x(),O)[u>>>2>>>0],0),y=(x(),O)[u+32>>>2>>>0],m=p.getTimezoneOffset(),S=new Date(p.getFullYear(),6,1).getTimezoneOffset(),C=new Date(p.getFullYear(),0,1).getTimezoneOffset(),A=Math.min(C,S);return 0>y?(x(),O)[u+32>>>2>>>0]=+(S!=C&&A==m):0<y!=(A==m)&&(S=Math.max(C,S),p.setTime(p.getTime()+6e4*((0<y?A:S)-m))),(x(),O)[u+24>>>2>>>0]=p.getDay(),y=(uf(p.getFullYear())?lf:df)[p.getMonth()]+p.getDate()-1|0,(x(),O)[u+28>>>2>>>0]=y,(x(),O)[u>>>2>>>0]=p.getSeconds(),(x(),O)[u+4>>>2>>>0]=p.getMinutes(),(x(),O)[u+8>>>2>>>0]=p.getHours(),(x(),O)[u+12>>>2>>>0]=p.getDate(),(x(),O)[u+16>>>2>>>0]=p.getMonth(),(x(),O)[u+20>>>2>>>0]=p.getYear(),u=p.getTime(),BigInt(isNaN(u)?-1:u/1e3)}function pf(u,p,y,m,S,C,A){return n?_e(16,1,u,p,y,m,S,C,A):-52}function cf(u,p,y,m,S,C){if(n)return _e(17,1,u,p,y,m,S,C)}var vr={},Wy=()=>performance.timeOrigin+performance.now();function hf(u,p){if(n)return _e(18,1,u,p);if(vr[u]&&(clearTimeout(vr[u].id),delete vr[u]),!p)return 0;var y=setTimeout(()=>{delete vr[u],ei(()=>Cf(u,performance.timeOrigin+performance.now()))},p);return vr[u]={id:y,me:p},0}function Vy(u,p,y,m){u>>>=0,p>>>=0,y>>>=0,m>>>=0;var S=new Date().getFullYear(),C=new Date(S,0,1).getTimezoneOffset();S=new Date(S,6,1).getTimezoneOffset();var A=Math.max(C,S);(x(),W)[u>>>2>>>0]=60*A,(x(),O)[p>>>2>>>0]=+(C!=S),u=(p=M=>{var q=Math.abs(M);return`UTC${0<=M?"-":"+"}${String(Math.floor(q/60)).padStart(2,"0")}${String(q%60).padStart(2,"0")}`})(C),p=p(S),S<C?(bt(u,y,17),bt(p,m,17)):(bt(u,m,17),bt(p,y,17))}var Gy=()=>Date.now();function Fy(u,p,y){return y>>>=0,0<=u&&3>=u?(u===0?u=Date.now():u=performance.timeOrigin+performance.now(),u=Math.round(1e6*u),(x(),se)[y>>>3>>>0]=BigInt(u),0):28}var Ia=[],ff=(u,p)=>{Ia.length=0;for(var y;y=(x(),H)[u++>>>0];){var m=y!=105;p+=(m&=y!=112)&&p%8?4:0,Ia.push(y==112?(x(),W)[p>>>2>>>0]:y==106?(x(),se)[p>>>3>>>0]:y==105?(x(),O)[p>>>2>>>0]:(x(),L)[p>>>3>>>0]),p+=m?8:4}return Ia};function Hy(u,p,y){return u>>>=0,p=ff(p>>>0,y>>>0),Ra[u](...p)}function jy(u,p,y){return u>>>=0,p=ff(p>>>0,y>>>0),Ra[u](...p)}var Ky=()=>{};function Zy(u,p){return I(Te(u>>>0,p>>>0))}var Qy=()=>{throw Me+=1,"unwind"};function Xy(){return 4294901760}var Yy=()=>navigator.hardwareConcurrency,Vt={},ai=u=>{var p;return(p=/\bwasm-function\[\d+\]:(0x[0-9a-f]+)/.exec(u))?+p[1]:(p=/:(\d+):\d+(?:\)|$)/.exec(u))?2147483648|+p[1]:0},mf=u=>{for(var p of u)(u=ai(p))&&(Vt[u]=p)};function Jy(){var u=Error().stack.toString().split(`
`);return u[0]=="Error"&&u.shift(),mf(u),Vt.sd=ai(u[3]),Vt.Ud=u,Vt.sd}function si(u){if(!(u=Vt[u>>>0]))return 0;var p;if(p=/^\s+at .*\.wasm\.(.*) \(.*\)$/.exec(u))u=p[1];else if(p=/^\s+at (.*) \(.*\)$/.exec(u))u=p[1];else{if(!(p=/^(.+?)@/.exec(u)))return 0;u=p[1]}at(si.td??0),p=Jr(u)+1;var y=xr(p);return y&&bt(u,y,p),si.td=y,si.td}function e_(u){u>>>=0;var p=(x(),H).length;if(u<=p||4294901760<u)return!1;for(var y=1;4>=y;y*=2){var m=p*(1+.2/y);m=Math.min(m,u+100663296);e:{m=(Math.min(4294901760,65536*Math.ceil(Math.max(u,m)/65536))-wt.buffer.byteLength+65535)/65536|0;try{wt.grow(m),F();var S=1;break e}catch{}S=void 0}if(S)return!0}return!1}function t_(u,p,y){if(u>>>=0,p>>>=0,Vt.sd==u)var m=Vt.Ud;else(m=Error().stack.toString().split(`
`))[0]=="Error"&&m.shift(),mf(m);for(var S=3;m[S]&&ai(m[S])!=u;)++S;for(u=0;u<y&&m[u+S];++u)(x(),O)[p+4*u>>>2>>>0]=ai(m[u+S]);return u}var Ea,Ca={},gf=()=>{if(!Ea){var u,p={USER:"web_user",LOGNAME:"web_user",PATH:"/",PWD:"/",HOME:"/home/web_user",LANG:(globalThis.navigator?.language??"C").replace("-","_")+".UTF-8",_:"./this.program"};for(u in Ca)Ca[u]===void 0?delete p[u]:p[u]=Ca[u];var y=[];for(u in p)y.push(`${u}=${p[u]}`);Ea=y}return Ea};function yf(u,p){if(n)return _e(19,1,u,p);u>>>=0,p>>>=0;var y,m=0,S=0;for(y of gf()){var C=p+m;(x(),W)[u+S>>>2>>>0]=C,m+=bt(y,C,1/0)+1,S+=4}return 0}function _f(u,p){if(n)return _e(20,1,u,p);u>>>=0,p>>>=0;var y=gf();for(var m of((x(),W)[u>>>2>>>0]=y.length,u=0,y))u+=Jr(m)+1;return(x(),W)[p>>>2>>>0]=u,0}function wf(u){return n?_e(21,1,u):52}function bf(u,p,y,m,S){return n?_e(22,1,u,p,y,m,S):52}function $f(u,p,y,m){return n?_e(23,1,u,p,y,m):52}function vf(u,p,y,m){return n?_e(24,1,u,p,y,m):70}var r_=[null,[],[]];function xf(u,p,y,m){if(n)return _e(25,1,u,p,y,m);p>>>=0,y>>>=0,m>>>=0;for(var S=0,C=0;C<y;C++){var A=(x(),W)[p>>>2>>>0],M=(x(),W)[p+4>>>2>>>0];p+=8;for(var q=0;q<M;q++){var G=u,ae=(x(),H)[A+q>>>0],he=r_[G];ae===0||ae===10?((G===1?T:I)(Ph(he)),he.length=0):he.push(ae)}S+=M}return(x(),W)[m>>>2>>>0]=S,0}function i_(u){return u>>>0}n||(function(){for(var u=t.numThreads-1;u--;)Oh();ke.push(async()=>{var p=(async function(){if(!n)return Promise.all(_t.map(Ah))})();rt++,await p,--rt==0&&ve&&(p=ve,ve=null,p())})})(),n||(wt=new WebAssembly.Memory({initial:256,maximum:65536,shared:!0}),F()),t.wasmBinary&&(f=t.wasmBinary),t.stackSave=()=>ue(),t.stackRestore=u=>oe(u),t.stackAlloc=u=>Oa(u),t.setValue=function(u,p,y="i8"){switch(y.endsWith("*")&&(y="*"),y){case"i1":case"i8":(x(),D)[u>>>0]=p;break;case"i16":(x(),Z)[u>>>1>>>0]=p;break;case"i32":(x(),O)[u>>>2>>>0]=p;break;case"i64":(x(),se)[u>>>3>>>0]=BigInt(p);break;case"float":(x(),Y)[u>>>2>>>0]=p;break;case"double":(x(),L)[u>>>3>>>0]=p;break;case"*":(x(),W)[u>>>2>>>0]=p;break;default:V(`invalid type for setValue: ${y}`)}},t.getValue=function(u,p="i8"){switch(p.endsWith("*")&&(p="*"),p){case"i1":case"i8":return(x(),D)[u>>>0];case"i16":return(x(),Z)[u>>>1>>>0];case"i32":return(x(),O)[u>>>2>>>0];case"i64":return(x(),se)[u>>>3>>>0];case"float":return(x(),Y)[u>>>2>>>0];case"double":return(x(),L)[u>>>3>>>0];case"*":return(x(),W)[u>>>2>>>0];default:V(`invalid type for getValue: ${p}`)}},t.UTF8ToString=Te,t.stringToUTF8=bt,t.lengthBytesUTF8=Jr;var Sf,kf,oi,at,xr,za,Tf,If,Ef,Aa,Cf,zf,le,Sr,Af,oe,Oa,ue,Of,Ba,Bf,Mf,Rf,Ma,Nf,Df,Uf,Pf,Lf,qf,Wf,Vf,Gf,Ff,Hf,jf,Kf,Zf,Qf,Xf,Yf,Jf,em,tm,rm,im,nm,am,sm,om,um,lm,dm,pm,cm,hm,fm,mm,gm,ym,_m,wm,bm,$m,vm,ct,n_=[br,Ih,Rh,Lh,qh,Wh,Vh,Gh,Fh,Hh,jh,Kh,Zh,Qh,Xh,Yh,pf,cf,hf,yf,_f,wf,bf,$f,vf,xf],Ra={1124124:(u,p,y,m,S)=>{if(t===void 0||!t.jd)return 1;if((u=Te(Number(u>>>0))).startsWith("./")&&(u=u.substring(2)),!(u=t.jd.get(u)))return 2;if(p=Number(p>>>0),y=Number(y>>>0),m=Number(m>>>0),p+y>u.byteLength)return 3;try{let C=u.subarray(p,p+y);switch(S){case 0:(x(),H).set(C,m>>>0);break;case 1:t.ae?t.ae(m,C):t.Td(m,C);break;default:return 4}return 0}catch{return 4}},1124948:()=>typeof navigator<"u"&&navigator.de?1:0,1125020:(u,p,y)=>{t.Dd(u,(x(),H).subarray(p>>>0,p+y>>>0))},1125084:()=>t.ce(),1125126:u=>{t.Cd(u)},1125163:()=>{t.Md()},1125194:()=>{t.Nd()},1125223:()=>{t.Rd()},1125248:u=>t.Ld(u),1125281:u=>t.Pd(u),1125313:(u,p,y)=>{t.rd(Number(u),Number(p),Number(y),!0)},1125376:(u,p,y)=>{t.rd(Number(u),Number(p),Number(y))},1125433:()=>typeof wasmOffsetConverter<"u",1125490:u=>{t.ic("Abs",u,void 0)},1125541:u=>{t.ic("Neg",u,void 0)},1125592:u=>{t.ic("Floor",u,void 0)},1125645:u=>{t.ic("Ceil",u,void 0)},1125697:u=>{t.ic("Reciprocal",u,void 0)},1125755:u=>{t.ic("Sqrt",u,void 0)},1125807:u=>{t.ic("Exp",u,void 0)},1125858:u=>{t.ic("Erf",u,void 0)},1125909:u=>{t.ic("Sigmoid",u,void 0)},1125964:(u,p,y)=>{t.ic("HardSigmoid",u,{alpha:p,beta:y})},1126043:u=>{t.ic("HardSwish",u,void 0)},1126100:u=>{t.ic("Log",u,void 0)},1126151:u=>{t.ic("Sin",u,void 0)},1126202:u=>{t.ic("Cos",u,void 0)},1126253:u=>{t.ic("Tan",u,void 0)},1126304:u=>{t.ic("Asin",u,void 0)},1126356:u=>{t.ic("Acos",u,void 0)},1126408:u=>{t.ic("Atan",u,void 0)},1126460:u=>{t.ic("Sinh",u,void 0)},1126512:u=>{t.ic("Cosh",u,void 0)},1126564:u=>{t.ic("Asinh",u,void 0)},1126617:u=>{t.ic("Acosh",u,void 0)},1126670:u=>{t.ic("Atanh",u,void 0)},1126723:u=>{t.ic("Tanh",u,void 0)},1126775:u=>{t.ic("Not",u,void 0)},1126826:(u,p,y)=>{t.ic("Clip",u,{min:p,max:y})},1126895:u=>{t.ic("Clip",u,void 0)},1126947:(u,p)=>{t.ic("Elu",u,{alpha:p})},1127005:u=>{t.ic("Gelu",u,void 0)},1127057:u=>{t.ic("Relu",u,void 0)},1127109:(u,p)=>{t.ic("LeakyRelu",u,{alpha:p})},1127173:(u,p)=>{t.ic("ThresholdedRelu",u,{alpha:p})},1127243:(u,p)=>{t.ic("Cast",u,{to:p})},1127301:u=>{t.ic("Add",u,void 0)},1127352:u=>{t.ic("Sub",u,void 0)},1127403:u=>{t.ic("Mul",u,void 0)},1127454:u=>{t.ic("Div",u,void 0)},1127505:u=>{t.ic("Pow",u,void 0)},1127556:u=>{t.ic("Equal",u,void 0)},1127609:u=>{t.ic("Greater",u,void 0)},1127664:u=>{t.ic("GreaterOrEqual",u,void 0)},1127726:u=>{t.ic("Less",u,void 0)},1127778:u=>{t.ic("LessOrEqual",u,void 0)},1127837:(u,p,y,m,S)=>{t.ic("ReduceMean",u,{keepDims:!!p,noopWithEmptyAxes:!!y,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(S)>>>0)):[]})},1128012:(u,p,y,m,S)=>{t.ic("ReduceMax",u,{keepDims:!!p,noopWithEmptyAxes:!!y,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(S)>>>0)):[]})},1128186:(u,p,y,m,S)=>{t.ic("ReduceMin",u,{keepDims:!!p,noopWithEmptyAxes:!!y,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(S)>>>0)):[]})},1128360:(u,p,y,m,S)=>{t.ic("ReduceProd",u,{keepDims:!!p,noopWithEmptyAxes:!!y,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(S)>>>0)):[]})},1128535:(u,p,y,m,S)=>{t.ic("ReduceSum",u,{keepDims:!!p,noopWithEmptyAxes:!!y,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(S)>>>0)):[]})},1128709:(u,p,y,m,S)=>{t.ic("ReduceL1",u,{keepDims:!!p,noopWithEmptyAxes:!!y,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(S)>>>0)):[]})},1128882:(u,p,y,m,S)=>{t.ic("ReduceL2",u,{keepDims:!!p,noopWithEmptyAxes:!!y,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(S)>>>0)):[]})},1129055:(u,p,y,m,S)=>{t.ic("ReduceLogSum",u,{keepDims:!!p,noopWithEmptyAxes:!!y,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(S)>>>0)):[]})},1129232:(u,p,y,m,S)=>{t.ic("ReduceSumSquare",u,{keepDims:!!p,noopWithEmptyAxes:!!y,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(S)>>>0)):[]})},1129412:(u,p,y,m,S)=>{t.ic("ReduceLogSumExp",u,{keepDims:!!p,noopWithEmptyAxes:!!y,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(S)>>>0)):[]})},1129592:u=>{t.ic("Where",u,void 0)},1129645:(u,p,y)=>{t.ic("Transpose",u,{perm:p?Array.from((x(),O).subarray(Number(p)>>>0,Number(y)>>>0)):[]})},1129769:(u,p,y,m)=>{t.ic("DepthToSpace",u,{blocksize:p,mode:Te(y),format:m?"NHWC":"NCHW"})},1129902:(u,p,y,m)=>{t.ic("DepthToSpace",u,{blocksize:p,mode:Te(y),format:m?"NHWC":"NCHW"})},1130035:(u,p,y,m)=>{t.ic("DFT",u,{axis:p,inverse:y,onesided:m})},1130127:(u,p,y,m,S,C,A,M,q,G,ae,he,ge,we,vt)=>{t.ic("ConvTranspose",u,{format:q?"NHWC":"NCHW",autoPad:p,dilations:[y],group:m,kernelShape:[S],pads:[C,A],strides:[M],wIsConst:()=>!!(x(),D)[G>>>0],outputPadding:ae?Array.from((x(),O).subarray(Number(ae)>>>0,Number(he)>>>0)):[],outputShape:ge?Array.from((x(),O).subarray(Number(ge)>>>0,Number(we)>>>0)):[],activation:Te(vt)})},1130560:(u,p,y,m,S,C,A,M,q,G,ae,he,ge,we)=>{t.ic("ConvTranspose",u,{format:M?"NHWC":"NCHW",autoPad:p,dilations:Array.from((x(),O).subarray(Number(y)>>>0,(Number(y)>>>0)+2>>>0)),group:m,kernelShape:Array.from((x(),O).subarray(Number(S)>>>0,(Number(S)>>>0)+2>>>0)),pads:Array.from((x(),O).subarray(Number(C)>>>0,(Number(C)>>>0)+4>>>0)),strides:Array.from((x(),O).subarray(Number(A)>>>0,(Number(A)>>>0)+2>>>0)),wIsConst:()=>!!(x(),D)[q>>>0],outputPadding:G?Array.from((x(),O).subarray(Number(G)>>>0,Number(ae)>>>0)):[],outputShape:he?Array.from((x(),O).subarray(Number(he)>>>0,Number(ge)>>>0)):[],activation:Te(we)})},1131221:(u,p,y,m,S,C,A,M,q,G,ae,he,ge,we,vt)=>{t.ic("ConvTranspose",u,{format:q?"NHWC":"NCHW",autoPad:p,dilations:[y],group:m,kernelShape:[S],pads:[C,A],strides:[M],wIsConst:()=>!!(x(),D)[G>>>0],outputPadding:ae?Array.from((x(),O).subarray(Number(ae)>>>0,Number(he)>>>0)):[],outputShape:ge?Array.from((x(),O).subarray(Number(ge)>>>0,Number(we)>>>0)):[],activation:Te(vt)})},1131654:(u,p,y,m,S,C,A,M,q,G,ae,he,ge,we)=>{t.ic("ConvTranspose",u,{format:M?"NHWC":"NCHW",autoPad:p,dilations:Array.from((x(),O).subarray(Number(y)>>>0,(Number(y)>>>0)+2>>>0)),group:m,kernelShape:Array.from((x(),O).subarray(Number(S)>>>0,(Number(S)>>>0)+2>>>0)),pads:Array.from((x(),O).subarray(Number(C)>>>0,(Number(C)>>>0)+4>>>0)),strides:Array.from((x(),O).subarray(Number(A)>>>0,(Number(A)>>>0)+2>>>0)),wIsConst:()=>!!(x(),D)[q>>>0],outputPadding:G?Array.from((x(),O).subarray(Number(G)>>>0,Number(ae)>>>0)):[],outputShape:he?Array.from((x(),O).subarray(Number(he)>>>0,Number(ge)>>>0)):[],activation:Te(we)})},1132315:(u,p)=>{t.ic("GlobalAveragePool",u,{format:p?"NHWC":"NCHW"})},1132406:(u,p,y,m,S,C,A,M,q,G,ae,he,ge,we)=>{t.ic("AveragePool",u,{format:we?"NHWC":"NCHW",auto_pad:p,ceil_mode:y,count_include_pad:m,storage_order:S,dilations:C?Array.from((x(),O).subarray(Number(C)>>>0,Number(A)>>>0)):[],kernel_shape:M?Array.from((x(),O).subarray(Number(M)>>>0,Number(q)>>>0)):[],pads:G?Array.from((x(),O).subarray(Number(G)>>>0,Number(ae)>>>0)):[],strides:he?Array.from((x(),O).subarray(Number(he)>>>0,Number(ge)>>>0)):[]})},1132885:(u,p)=>{t.ic("GlobalAveragePool",u,{format:p?"NHWC":"NCHW"})},1132976:(u,p,y,m,S,C,A,M,q,G,ae,he,ge,we)=>{t.ic("AveragePool",u,{format:we?"NHWC":"NCHW",auto_pad:p,ceil_mode:y,count_include_pad:m,storage_order:S,dilations:C?Array.from((x(),O).subarray(Number(C)>>>0,Number(A)>>>0)):[],kernel_shape:M?Array.from((x(),O).subarray(Number(M)>>>0,Number(q)>>>0)):[],pads:G?Array.from((x(),O).subarray(Number(G)>>>0,Number(ae)>>>0)):[],strides:he?Array.from((x(),O).subarray(Number(he)>>>0,Number(ge)>>>0)):[]})},1133455:(u,p)=>{t.ic("GlobalMaxPool",u,{format:p?"NHWC":"NCHW"})},1133542:(u,p,y,m,S,C,A,M,q,G,ae,he,ge,we)=>{t.ic("MaxPool",u,{format:we?"NHWC":"NCHW",auto_pad:p,ceil_mode:y,count_include_pad:m,storage_order:S,dilations:C?Array.from((x(),O).subarray(Number(C)>>>0,Number(A)>>>0)):[],kernel_shape:M?Array.from((x(),O).subarray(Number(M)>>>0,Number(q)>>>0)):[],pads:G?Array.from((x(),O).subarray(Number(G)>>>0,Number(ae)>>>0)):[],strides:he?Array.from((x(),O).subarray(Number(he)>>>0,Number(ge)>>>0)):[]})},1134017:(u,p)=>{t.ic("GlobalMaxPool",u,{format:p?"NHWC":"NCHW"})},1134104:(u,p,y,m,S,C,A,M,q,G,ae,he,ge,we)=>{t.ic("MaxPool",u,{format:we?"NHWC":"NCHW",auto_pad:p,ceil_mode:y,count_include_pad:m,storage_order:S,dilations:C?Array.from((x(),O).subarray(Number(C)>>>0,Number(A)>>>0)):[],kernel_shape:M?Array.from((x(),O).subarray(Number(M)>>>0,Number(q)>>>0)):[],pads:G?Array.from((x(),O).subarray(Number(G)>>>0,Number(ae)>>>0)):[],strides:he?Array.from((x(),O).subarray(Number(he)>>>0,Number(ge)>>>0)):[]})},1134579:(u,p,y,m,S)=>{t.ic("Gemm",u,{alpha:p,beta:y,transA:m,transB:S})},1134683:u=>{t.ic("MatMul",u,void 0)},1134737:(u,p,y,m)=>{t.ic("ArgMax",u,{keepDims:!!p,selectLastIndex:!!y,axis:m})},1134845:(u,p,y,m)=>{t.ic("ArgMin",u,{keepDims:!!p,selectLastIndex:!!y,axis:m})},1134953:(u,p)=>{t.ic("Softmax",u,{axis:p})},1135016:(u,p)=>{t.ic("Concat",u,{axis:p})},1135076:(u,p,y,m,S)=>{t.ic("Split",u,{axis:p,numOutputs:y,splitSizes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(S)>>>0)):[]})},1135232:u=>{t.ic("Expand",u,void 0)},1135286:(u,p)=>{t.ic("Gather",u,{axis:Number(p)})},1135357:(u,p)=>{t.ic("GatherElements",u,{axis:Number(p)})},1135436:(u,p)=>{t.ic("GatherND",u,{batch_dims:Number(p)})},1135515:(u,p,y,m,S,C,A,M,q,G,ae)=>{t.ic("Resize",u,{antialias:p,axes:y?Array.from((x(),O).subarray(Number(y)>>>0,Number(m)>>>0)):[],coordinateTransformMode:Te(S),cubicCoeffA:C,excludeOutside:A,extrapolationValue:M,keepAspectRatioPolicy:Te(q),mode:Te(G),nearestMode:Te(ae)})},1135877:(u,p,y,m,S,C,A)=>{t.ic("Slice",u,{starts:p?Array.from((x(),O).subarray(Number(p)>>>0,Number(y)>>>0)):[],ends:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(S)>>>0)):[],axes:C?Array.from((x(),O).subarray(Number(C)>>>0,Number(A)>>>0)):[]})},1136141:u=>{t.ic("Tile",u,void 0)},1136193:(u,p,y)=>{t.ic("InstanceNormalization",u,{epsilon:p,format:y?"NHWC":"NCHW"})},1136307:(u,p,y)=>{t.ic("InstanceNormalization",u,{epsilon:p,format:y?"NHWC":"NCHW"})},1136421:u=>{t.ic("Range",u,void 0)},1136474:(u,p)=>{t.ic("Einsum",u,{equation:Te(p)})},1136555:(u,p,y,m,S)=>{t.ic("Pad",u,{mode:p,value:y,pads:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(S)>>>0)):[]})},1136698:(u,p,y,m,S,C)=>{t.ic("BatchNormalization",u,{epsilon:p,momentum:y,spatial:!!S,trainingMode:!!m,format:C?"NHWC":"NCHW"})},1136867:(u,p,y,m,S,C)=>{t.ic("BatchNormalization",u,{epsilon:p,momentum:y,spatial:!!S,trainingMode:!!m,format:C?"NHWC":"NCHW"})},1137036:(u,p,y)=>{t.ic("CumSum",u,{exclusive:Number(p),reverse:Number(y)})},1137133:(u,p,y)=>{t.ic("DequantizeLinear",u,{axis:p,blockSize:y})},1137223:(u,p,y,m,S)=>{t.ic("GridSample",u,{align_corners:p,mode:Te(y),padding_mode:Te(m),format:S?"NHWC":"NCHW"})},1137393:(u,p,y,m,S)=>{t.ic("GridSample",u,{align_corners:p,mode:Te(y),padding_mode:Te(m),format:S?"NHWC":"NCHW"})},1137563:(u,p)=>{t.ic("ScatterND",u,{reduction:Te(p)})},1137648:(u,p,y,m,S,C,A,M,q)=>{t.ic("Attention",u,{numHeads:p,isUnidirectional:y,maskFilterValue:m,scale:S,doRotary:C,qkvHiddenSizes:A?Array.from((x(),O).subarray(Number(M)>>>0,Number(M)+A>>>0)):[],pastPresentShareBuffer:!!q})},1137920:u=>{t.ic("BiasAdd",u,void 0)},1137975:u=>{t.ic("BiasSplitGelu",u,void 0)},1138036:u=>{t.ic("FastGelu",u,void 0)},1138092:(u,p,y,m,S,C,A,M,q,G,ae,he,ge,we,vt,Na)=>{t.ic("Conv",u,{format:he?"NHWC":"NCHW",auto_pad:p,dilations:y?Array.from((x(),O).subarray(Number(y)>>>0,Number(m)>>>0)):[],group:S,kernel_shape:C?Array.from((x(),O).subarray(Number(C)>>>0,Number(A)>>>0)):[],pads:M?Array.from((x(),O).subarray(Number(M)>>>0,Number(q)>>>0)):[],strides:G?Array.from((x(),O).subarray(Number(G)>>>0,Number(ae)>>>0)):[],w_is_const:()=>!!(x(),D)[Number(ge)>>>0],activation:Te(we),activation_params:vt?Array.from((x(),Y).subarray(Number(vt)>>>0,Number(Na)>>>0)):[]})},1138676:u=>{t.ic("Gelu",u,void 0)},1138728:(u,p,y,m,S,C,A,M,q)=>{t.ic("GroupQueryAttention",u,{numHeads:p,kvNumHeads:y,scale:m,softcap:S,doRotary:C,rotaryInterleaved:A,smoothSoftmax:M,localWindowSize:q})},1138945:(u,p,y,m)=>{t.ic("LayerNormalization",u,{axis:p,epsilon:y,simplified:!!m})},1139056:(u,p,y,m)=>{t.ic("LayerNormalization",u,{axis:p,epsilon:y,simplified:!!m})},1139167:(u,p,y,m,S,C)=>{t.ic("MatMulNBits",u,{k:p,n:y,accuracyLevel:m,bits:S,blockSize:C})},1139294:(u,p,y,m,S,C)=>{t.ic("MultiHeadAttention",u,{numHeads:p,isUnidirectional:y,maskFilterValue:m,scale:S,doRotary:C})},1139453:(u,p)=>{t.ic("QuickGelu",u,{alpha:p})},1139517:(u,p,y,m,S)=>{t.ic("RotaryEmbedding",u,{interleaved:!!p,numHeads:y,rotaryEmbeddingDim:m,scale:S})},1139656:(u,p,y)=>{t.ic("SkipLayerNormalization",u,{epsilon:p,simplified:!!y})},1139758:(u,p,y)=>{t.ic("SkipLayerNormalization",u,{epsilon:p,simplified:!!y})},1139860:(u,p,y,m)=>{t.ic("GatherBlockQuantized",u,{gatherAxis:p,quantizeAxis:y,blockSize:m})},1139981:u=>{t.Qd(u)},1140015:(u,p)=>t.Sd(Number(u),Number(p),t.hd.Vd,t.hd.errors)};function a_(u,p,y){return sf(async()=>{await t.Od(Number(u),Number(p),Number(y))})}function s_(){return typeof wasmOffsetConverter<"u"}function o_(u,p,y,m){var S=ue();try{return Gf(u,p,y,m)}catch(C){if(oe(S),C!==C+0)throw C;le(1,0)}}function u_(u,p,y){var m=ue();try{return Wf(u,p,y)}catch(S){if(oe(m),S!==S+0)throw S;le(1,0)}}function l_(u){var p=ue();try{Lf(u)}catch(y){if(oe(p),y!==y+0)throw y;le(1,0)}}function d_(u,p){var y=ue();try{return Ma(u,p)}catch(m){if(oe(y),m!==m+0)throw m;le(1,0)}}function p_(u,p,y){var m=ue();try{Rf(u,p,y)}catch(S){if(oe(m),S!==S+0)throw S;le(1,0)}}function c_(u,p,y,m){var S=ue();try{return Zf(u,p,y,m)}catch(C){if(oe(S),C!==C+0)throw C;le(1,0)}}function h_(u,p){var y=ue();try{Ff(u,p)}catch(m){if(oe(y),m!==m+0)throw m;le(1,0)}}function f_(u,p,y,m,S,C,A){var M=ue();try{return Vf(u,p,y,m,S,C,A)}catch(q){if(oe(M),q!==q+0)throw q;le(1,0)}}function m_(u,p,y,m,S,C){var A=ue();try{Nf(u,p,y,m,S,C)}catch(M){if(oe(A),M!==M+0)throw M;le(1,0)}}function g_(u,p,y,m){var S=ue();try{Uf(u,p,y,m)}catch(C){if(oe(S),C!==C+0)throw C;le(1,0)}}function y_(u,p,y,m,S){var C=ue();try{qf(u,p,y,m,S)}catch(A){if(oe(C),A!==A+0)throw A;le(1,0)}}function __(u,p,y,m,S,C,A){var M=ue();try{jf(u,p,y,m,S,C,A)}catch(q){if(oe(M),q!==q+0)throw q;le(1,0)}}function w_(u,p,y,m,S,C,A){var M=ue();try{Kf(u,p,y,m,S,C,A)}catch(q){if(oe(M),q!==q+0)throw q;le(1,0)}}function b_(u,p,y,m,S,C,A,M){var q=ue();try{Jf(u,p,y,m,S,C,A,M)}catch(G){if(oe(q),G!==G+0)throw G;le(1,0)}}function $_(u,p,y,m,S){var C=ue();try{return Hf(u,p,y,m,S)}catch(A){if(oe(C),A!==A+0)throw A;le(1,0)}}function v_(u,p,y){var m=ue();try{return Pf(u,p,y)}catch(S){if(oe(m),S!==S+0)throw S;le(1,0)}}function x_(u,p,y,m,S,C,A,M){var q=ue();try{em(u,p,y,m,S,C,A,M)}catch(G){if(oe(q),G!==G+0)throw G;le(1,0)}}function S_(u,p,y,m,S,C,A,M,q,G,ae,he){var ge=ue();try{Qf(u,p,y,m,S,C,A,M,q,G,ae,he)}catch(we){if(oe(ge),we!==we+0)throw we;le(1,0)}}function k_(u,p,y){var m=ue();try{return tm(u,p,y)}catch(S){if(oe(m),S!==S+0)throw S;return le(1,0),0n}}function T_(u,p,y,m,S,C,A,M,q){var G=ue();try{Df(u,p,y,m,S,C,A,M,q)}catch(ae){if(oe(G),ae!==ae+0)throw ae;le(1,0)}}function I_(u){var p=ue();try{return rm(u)}catch(y){if(oe(p),y!==y+0)throw y;le(1,0)}}function E_(u,p){var y=ue();try{return ym(u,p)}catch(m){if(oe(y),m!==m+0)throw m;return le(1,0),0n}}function C_(u,p,y,m){var S=ue();try{return im(u,p,y,m)}catch(C){if(oe(S),C!==C+0)throw C;le(1,0)}}function z_(u,p,y,m,S,C,A){var M=ue();try{_m(u,p,y,m,S,C,A)}catch(q){if(oe(M),q!==q+0)throw q;le(1,0)}}function A_(u){var p=ue();try{return nm(u)}catch(y){if(oe(p),y!==y+0)throw y;return le(1,0),0n}}function O_(u,p,y,m,S){var C=ue();try{return dm(u,p,y,m,S)}catch(A){if(oe(C),A!==A+0)throw A;le(1,0)}}function B_(u,p,y,m,S,C){var A=ue();try{return pm(u,p,y,m,S,C)}catch(M){if(oe(A),M!==M+0)throw M;le(1,0)}}function M_(u,p,y,m,S,C){var A=ue();try{return Xf(u,p,y,m,S,C)}catch(M){if(oe(A),M!==M+0)throw M;le(1,0)}}function R_(u,p,y,m,S,C){var A=ue();try{return cm(u,p,y,m,S,C)}catch(M){if(oe(A),M!==M+0)throw M;le(1,0)}}function N_(u,p,y,m,S,C,A,M){var q=ue();try{return Yf(u,p,y,m,S,C,A,M)}catch(G){if(oe(q),G!==G+0)throw G;le(1,0)}}function D_(u,p,y,m,S){var C=ue();try{return hm(u,p,y,m,S)}catch(A){if(oe(C),A!==A+0)throw A;return le(1,0),0n}}function U_(u,p,y,m){var S=ue();try{return fm(u,p,y,m)}catch(C){if(oe(S),C!==C+0)throw C;le(1,0)}}function P_(u,p,y,m){var S=ue();try{return mm(u,p,y,m)}catch(C){if(oe(S),C!==C+0)throw C;le(1,0)}}function L_(u,p,y,m,S,C,A,M,q,G,ae,he){var ge=ue();try{return gm(u,p,y,m,S,C,A,M,q,G,ae,he)}catch(we){if(oe(ge),we!==we+0)throw we;le(1,0)}}function q_(u,p,y,m,S,C,A,M,q,G,ae){var he=ue();try{um(u,p,y,m,S,C,A,M,q,G,ae)}catch(ge){if(oe(he),ge!==ge+0)throw ge;le(1,0)}}function W_(u,p,y,m,S,C,A,M,q,G,ae,he,ge,we,vt,Na){var H_=ue();try{lm(u,p,y,m,S,C,A,M,q,G,ae,he,ge,we,vt,Na)}catch(Da){if(oe(H_),Da!==Da+0)throw Da;le(1,0)}}function V_(u,p,y){var m=ue();try{return am(u,p,y)}catch(S){if(oe(m),S!==S+0)throw S;le(1,0)}}function G_(u,p,y){var m=ue();try{return sm(u,p,y)}catch(S){if(oe(m),S!==S+0)throw S;le(1,0)}}function F_(u,p,y,m){var S=ue();try{om(u,p,y,m)}catch(C){if(oe(S),C!==C+0)throw C;le(1,0)}}function ui(){if(0<rt)ve=ui;else if(n)$?.(t),j();else{for(var u=ke;0<u.length;)u.shift()(t);0<rt?ve=ui:(t.calledRun=!0,E||(j(),$?.(t)))}}return n||(ct=await Xe(),ui()),t.PTR_SIZE=4,P?t:new Promise((u,p)=>{$=u,k=p})}var ss,os,jm=U(()=>{"use strict";ss=as,os=globalThis.self?.name?.startsWith("em-pthread"),os&&as()}),Si,ki,us,Pe,ls,Ir,ds,ps,Ti,cs,Ii,hs,Ei,fs,Ci=U(()=>{"use strict";$i(),Si=typeof location>"u"?void 0:location.origin,ki=self.location.href>"file:"&&self.location.href<"file;",us=()=>{if(ki){let e=URL;return new URL(new e("ort.bundle.min.mjs",self.location.href).href,Si).href}return self.location.href},Pe=us(),ls=()=>{if(Pe&&!Pe.startsWith("blob:"))return Pe.substring(0,Pe.lastIndexOf("/")+1)},Ir=(e,t)=>{try{let r=t??Pe;return(r?new URL(e,r):new URL(e)).origin===Si}catch{return!1}},ds=(e,t)=>{let r=t??Pe;try{return(r?new URL(e,r):new URL(e)).href}catch{return}},ps=(e,t)=>`${t??"./"}${e}`,Ti=async e=>{let t=await(await fetch(e,{credentials:"same-origin"})).blob();return URL.createObjectURL(t)},cs=async e=>(await import(e)).default,Ii=(Hm(),tr(rs)).default,hs=async()=>{if(!Pe)throw new Error("Failed to load proxy worker: cannot determine the script source URL.");if(Ir(Pe))return[void 0,Ii()];let e=await Ti(Pe);return[e,Ii(e)]},Ei=(jm(),tr(ns)).default,fs=async(e,t,r,i)=>{let n=Ei&&!(e||t);if(n)if(Pe)n=Ir(Pe)||i&&!r;else if(i&&!r)n=!0;else throw new Error("cannot determine the script source URL.");if(n)return[void 0,Ei];{let a="ort-wasm-simd-threaded.jsep.mjs",s=e??ds(a,t),o=r&&s&&!Ir(s,t),l=o?await Ti(s):s??ps(a,t);return[o?l:void 0,await cs(l)]}}}),zi,Er,ir,Ai,ms,gs,ys,Oi,me,It=U(()=>{"use strict";Ci(),Er=!1,ir=!1,Ai=!1,ms=()=>{if(typeof SharedArrayBuffer>"u")return!1;try{return typeof MessageChannel<"u"&&new MessageChannel().port1.postMessage(new SharedArrayBuffer(1)),WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,5,4,1,3,1,1,10,11,1,9,0,65,0,254,16,2,0,26,11]))}catch{return!1}},gs=()=>{try{return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,10,30,1,28,0,65,0,253,15,253,12,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,253,186,1,26,11]))}catch{return!1}},ys=()=>{try{return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,19,1,17,0,65,1,253,15,65,2,253,15,65,3,253,15,253,147,2,11]))}catch{return!1}},Oi=async e=>{if(Er)return Promise.resolve();if(ir)throw new Error("multiple calls to 'initializeWebAssembly()' detected.");if(Ai)throw new Error("previous call to 'initializeWebAssembly()' failed.");ir=!0;let t=e.initTimeout,r=e.numThreads;if(e.simd!==!1){if(e.simd==="relaxed"){if(!ys())throw new Error("Relaxed WebAssembly SIMD is not supported in the current environment.")}else if(!gs())throw new Error("WebAssembly SIMD is not supported in the current environment.")}let i=ms();r>1&&!i&&(typeof self<"u"&&!self.crossOriginIsolated&&console.warn("env.wasm.numThreads is set to "+r+", but this will not work unless you enable crossOriginIsolated mode. See https://web.dev/cross-origin-isolation-guide/ for more info."),console.warn("WebAssembly multi-threading is not supported in the current environment. Falling back to single-threading."),e.numThreads=r=1);let n=e.wasmPaths,a=typeof n=="string"?n:void 0,s=n?.mjs,o=s?.href??s,l=n?.wasm,d=l?.href??l,c=e.wasmBinary,[h,f]=await fs(o,a,r>1,!!c||!!d),_=!1,g=[];if(t>0&&g.push(new Promise($=>{setTimeout(()=>{_=!0,$()},t)})),g.push(new Promise(($,k)=>{let b={numThreads:r};if(c)b.wasmBinary=c,b.locateFile=w=>w;else if(d||a)b.locateFile=w=>d??a+w;else if(o&&o.indexOf("blob:")!==0)b.locateFile=w=>new URL(w,o).href;else if(h){let w=ls();w&&(b.locateFile=v=>w+v)}f(b).then(w=>{ir=!1,Er=!0,zi=w,$(),h&&URL.revokeObjectURL(h)},w=>{ir=!1,Ai=!0,k(w)})})),await Promise.race(g),_)throw new Error(`WebAssembly backend initializing failed due to timeout: ${t}ms`)},me=()=>{if(Er&&zi)return zi;throw new Error("WebAssembly is not initialized yet.")}}),Fe,Cr,pe,Bi=U(()=>{"use strict";It(),Fe=(e,t)=>{let r=me(),i=r.lengthBytesUTF8(e)+1,n=r._malloc(i);return r.stringToUTF8(e,n,i),t.push(n),n},Cr=(e,t,r,i)=>{if(typeof e=="object"&&e!==null){if(r.has(e))throw new Error("Circular reference in options");r.add(e)}Object.entries(e).forEach(([n,a])=>{let s=t?t+n:n;if(typeof a=="object")Cr(a,s+".",r,i);else if(typeof a=="string"||typeof a=="number")i(s,a.toString());else if(typeof a=="boolean")i(s,a?"1":"0");else throw new Error(`Can't handle extra config type: ${typeof a}`)})},pe=e=>{let t=me(),r=t.stackSave();try{let i=t.PTR_SIZE,n=t.stackAlloc(2*i);t._OrtGetLastError(n,n+i);let a=Number(t.getValue(n,i===4?"i32":"i64")),s=t.getValue(n+i,"*"),o=s?t.UTF8ToString(s):"";throw new Error(`${e} ERROR_CODE: ${a}, ERROR_MESSAGE: ${o}`)}finally{t.stackRestore(r)}}}),_s,Km=U(()=>{"use strict";It(),Bi(),_s=(e,t)=>{let r=me(),i=0,n=[],a=e||{};try{if(e?.logSeverityLevel===void 0)a.logSeverityLevel=2;else if(typeof e.logSeverityLevel!="number"||!Number.isInteger(e.logSeverityLevel)||e.logSeverityLevel<0||e.logSeverityLevel>4)throw new Error(`log severity level is not valid: ${e.logSeverityLevel}`);if(e?.logVerbosityLevel===void 0)a.logVerbosityLevel=0;else if(typeof e.logVerbosityLevel!="number"||!Number.isInteger(e.logVerbosityLevel))throw new Error(`log verbosity level is not valid: ${e.logVerbosityLevel}`);e?.terminate===void 0&&(a.terminate=!1);let s=0;e?.tag!==void 0&&(s=Fe(e.tag,n)),i=r._OrtCreateRunOptions(a.logSeverityLevel,a.logVerbosityLevel,!!a.terminate,s),i===0&&pe("Can't create run options."),e?.extra!==void 0&&Cr(e.extra,"",new WeakSet,(o,l)=>{let d=Fe(o,n),c=Fe(l,n);r._OrtAddRunConfigEntry(i,d,c)!==0&&pe(`Can't set a run config entry: ${o} - ${l}.`)});for(let o of t)r._OrtRunOptionsAddActiveLoraAdapter(i,o)!==0&&pe("Can't add an active LoRA adapter.");return[i,n]}catch(s){throw i!==0&&r._OrtReleaseRunOptions(i),n.forEach(o=>r._free(o)),s}}}),ws,bs,$s,Et,vs,xs,Zm=U(()=>{"use strict";It(),Bi(),ws=e=>{switch(e){case"disabled":return 0;case"basic":return 1;case"extended":return 2;case"layout":return 3;case"all":return 99;default:throw new Error(`unsupported graph optimization level: ${e}`)}},bs=e=>{switch(e){case"sequential":return 0;case"parallel":return 1;default:throw new Error(`unsupported execution mode: ${e}`)}},$s=e=>{e.extra||(e.extra={}),e.extra.session||(e.extra.session={});let t=e.extra.session;t.use_ort_model_bytes_directly||(t.use_ort_model_bytes_directly="1"),e.executionProviders&&e.executionProviders.some(r=>(typeof r=="string"?r:r.name)==="webgpu")&&(e.enableMemPattern=!1)},Et=(e,t,r,i)=>{let n=Fe(t,i),a=Fe(r,i);me()._OrtAddSessionConfigEntry(e,n,a)!==0&&pe(`Can't set a session config entry: ${t} - ${r}.`)},vs=async(e,t,r)=>{let i=t.executionProviders;for(let n of i){let a=typeof n=="string"?n:n.name,s=[],o;switch(a){case"webnn":if(a="WEBNN",Et(e,"session.disable_quant_qdq","1",r),Et(e,"session.disable_qdq_constant_folding","1",r),typeof n!="string"){let f=n?.deviceType;f&&Et(e,"deviceType",f,r)}break;case"webgpu":if(a="JS",typeof n!="string"){let f=n;if(f?.preferredLayout){if(f.preferredLayout!=="NCHW"&&f.preferredLayout!=="NHWC")throw new Error(`preferredLayout must be either 'NCHW' or 'NHWC': ${f.preferredLayout}`);Et(e,"preferredLayout",f.preferredLayout,r)}}break;case"wasm":case"cpu":continue;default:throw new Error(`not supported execution provider: ${a}`)}let l=s.length,d=0,c=0;if(l>0){d=me()._malloc(l*me().PTR_SIZE),r.push(d),c=me()._malloc(l*me().PTR_SIZE),r.push(c);for(let f=0;f<l;f++)me().setValue(d+f*me().PTR_SIZE,s[f][0],"*"),me().setValue(c+f*me().PTR_SIZE,s[f][1],"*")}let h;if(o===void 0){let f=Fe(a,r);h=await me()._OrtAppendExecutionProvider(e,f,d,c,l)}h!==0&&pe(`Can't append execution provider: ${a}.`)}},xs=async e=>{let t=me(),r=0,i=[],n=e||{};$s(n);try{let a=ws(n.graphOptimizationLevel??"all"),s=bs(n.executionMode??"sequential"),o=typeof n.logId=="string"?Fe(n.logId,i):0,l=n.logSeverityLevel??2;if(!Number.isInteger(l)||l<0||l>4)throw new Error(`log severity level is not valid: ${l}`);let d=n.logVerbosityLevel??0;if(!Number.isInteger(d)||d<0||d>4)throw new Error(`log verbosity level is not valid: ${d}`);let c=typeof n.optimizedModelFilePath=="string"?Fe(n.optimizedModelFilePath,i):0;if(r=t._OrtCreateSessionOptions(a,!!n.enableCpuMemArena,!!n.enableMemPattern,s,!!n.enableProfiling,0,o,l,d,c),r===0&&pe("Can't create session options."),n.executionProviders&&await vs(r,n,i),n.enableGraphCapture!==void 0){if(typeof n.enableGraphCapture!="boolean")throw new Error(`enableGraphCapture must be a boolean value: ${n.enableGraphCapture}`);Et(r,"enableGraphCapture",n.enableGraphCapture.toString(),i)}if(n.freeDimensionOverrides)for(let[h,f]of Object.entries(n.freeDimensionOverrides)){if(typeof h!="string")throw new Error(`free dimension override name must be a string: ${h}`);if(typeof f!="number"||!Number.isInteger(f)||f<0)throw new Error(`free dimension override value must be a non-negative integer: ${f}`);let _=Fe(h,i);t._OrtAddFreeDimensionOverride(r,_,f)!==0&&pe(`Can't set a free dimension override: ${h} - ${f}.`)}return n.extra!==void 0&&Cr(n.extra,"",new WeakSet,(h,f)=>{Et(r,h,f,i)}),[r,i]}catch(a){throw r!==0&&t._OrtReleaseSessionOptions(r)!==0&&pe("Can't release session options."),i.forEach(s=>t._free(s)),a}}}),Ct,ot,zt,zr,Ar,Mi,Ri,Ni,ee=U(()=>{"use strict";Ct=e=>{switch(e){case"int8":return 3;case"uint8":return 2;case"bool":return 9;case"int16":return 5;case"uint16":return 4;case"int32":return 6;case"uint32":return 12;case"float16":return 10;case"float32":return 1;case"float64":return 11;case"string":return 8;case"int64":return 7;case"uint64":return 13;case"int4":return 22;case"uint4":return 21;default:throw new Error(`unsupported data type: ${e}`)}},ot=e=>{switch(e){case 3:return"int8";case 2:return"uint8";case 9:return"bool";case 5:return"int16";case 4:return"uint16";case 6:return"int32";case 12:return"uint32";case 10:return"float16";case 1:return"float32";case 11:return"float64";case 8:return"string";case 7:return"int64";case 13:return"uint64";case 22:return"int4";case 21:return"uint4";default:throw new Error(`unsupported data type: ${e}`)}},zt=(e,t)=>{let r=[-1,4,1,1,2,2,4,8,-1,1,2,8,4,8,-1,-1,-1,-1,-1,-1,-1,.5,.5][e],i=typeof t=="number"?t:t.reduce((n,a)=>n*a,1);return r>0?Math.ceil(i*r):void 0},zr=e=>{switch(e){case"float16":return typeof Float16Array<"u"?Float16Array:Uint16Array;case"float32":return Float32Array;case"uint8":return Uint8Array;case"int8":return Int8Array;case"uint16":return Uint16Array;case"int16":return Int16Array;case"int32":return Int32Array;case"bool":return Uint8Array;case"float64":return Float64Array;case"uint32":return Uint32Array;case"int64":return BigInt64Array;case"uint64":return BigUint64Array;default:throw new Error(`unsupported type: ${e}`)}},Ar=e=>{switch(e){case"verbose":return 0;case"info":return 1;case"warning":return 2;case"error":return 3;case"fatal":return 4;default:throw new Error(`unsupported logging level: ${e}`)}},Mi=e=>e==="float32"||e==="float16"||e==="int32"||e==="int64"||e==="uint32"||e==="uint8"||e==="bool"||e==="uint4"||e==="int4",Ri=e=>e==="float32"||e==="float16"||e==="int32"||e==="int64"||e==="uint32"||e==="uint64"||e==="int8"||e==="uint8"||e==="bool"||e==="uint4"||e==="int4",Ni=e=>{switch(e){case"none":return 0;case"cpu":return 1;case"cpu-pinned":return 2;case"texture":return 3;case"gpu-buffer":return 4;case"ml-tensor":return 5;default:throw new Error(`unsupported data location: ${e}`)}}}),Or,Di=U(()=>{"use strict";$i(),Or=async e=>{if(typeof e=="string"){let t=await fetch(e);if(!t.ok)throw new Error(`failed to load external data file: ${e}`);let r=t.headers.get("Content-Length"),i=r?parseInt(r,10):0;if(i<1073741824)return new Uint8Array(await t.arrayBuffer());{if(!t.body)throw new Error(`failed to load external data file: ${e}, no response body.`);let n=t.body.getReader(),a;try{a=new ArrayBuffer(i)}catch(o){if(o instanceof RangeError){let l=Math.ceil(i/65536);a=new WebAssembly.Memory({initial:l,maximum:l}).buffer}else throw o}let s=0;for(;;){let{done:o,value:l}=await n.read();if(o)break;let d=l.byteLength;new Uint8Array(a,s,d).set(l),s+=d}return new Uint8Array(a,0,i)}}else return e instanceof Blob?new Uint8Array(await e.arrayBuffer()):e instanceof Uint8Array?e:new Uint8Array(e)}}),Ss,ks,Ts,Is,Ui,Es,de,ut=U(()=>{"use strict";ee(),Ss=["V","I","W","E","F"],ks=(e,t)=>{console.log(`[${Ss[e]},${new Date().toISOString()}]${t}`)},Ui=(e,t)=>{Ts=e,Is=t},Es=(e,t)=>{let r=Ar(e),i=Ar(Ts);r>=i&&ks(r,typeof t=="function"?t():t)},de=(...e)=>{Is&&Es(...e)}}),Cs,jt,B,Br,zs,As,Os,re=U(()=>{"use strict";Cs=class{static calcMatMulShape(e,t){return e[1]!==t[0]?void 0:[e[0],t[1]]}},jt=class{static calcShape(e,t,r=!1){let i=e.length,n=t.length;if(i===0)return t;if(n===0)return e;let a=Math.max(e.length,t.length),s=new Array(a);if(r){if(i<2||n<2)return;let o=Cs.calcMatMulShape([e[i-2],e[i-1]],[t[n-2],t[n-1]]);if(o===void 0)return;[s[a-2],s[a-1]]=o}for(let o=r?3:1;o<=a;o++){let l=i-o<0?1:e[i-o],d=n-o<0?1:t[n-o];if(l!==d&&l>1&&d>1)return;let c=Math.max(l,d);if(l&&d)s[a-o]=Math.max(l,d);else{if(c>1)return;s[a-o]=0}}return s}static isValidBroadcast(e,t){let r=e.length,i=t.length;if(r>i)return!1;for(let n=1;n<=r;n++)if(e[r-n]!==1&&e[r-n]!==t[i-n])return!1;return!0}},B=class li{static size(t){return li.getSizeFromDimensionRange(t,0,t.length)}static convertShape(t,r=4){let i=t.length;if(i===0)return[];let n=new Array(i),a=i-1;for(;a>=0;){if(t[a]%r===0){n[a]=t[a]/r;break}if(r%t[a]!==0)throw new Error("cannot convert shape");n[a]=1,r/=t[a],a--}for(a--;a>=0;a--)n[a]=t[a];return n}static sizeFromDimension(t,r){if(r<0||r>t.length)throw new Error(`invalid dimension of ${r} for sizeFromDimension as Tensor has ${t.length} dimensions.`);return li.getSizeFromDimensionRange(t,r,t.length)}static sizeToDimension(t,r){if(r<0||r>t.length)throw new Error(`invalid dimension of ${r} for sizeToDimension as Tensor has ${t.length} dimensions.`);return li.getSizeFromDimensionRange(t,0,r)}static getSizeFromDimensionRange(t,r,i){let n=1;for(let a=r;a<i;a++){if(t[a]<0)throw new Error("cannot get valid size from specified dimension range. Most likely the range contains negative values in them.");n*=Number(t[a])}return n}static computeStrides(t){let r=t.length;if(r===0)return[];if(r===1)return[1];let i=new Array(r);i[r-1]=1,i[r-2]=t[r-1];for(let n=r-3;n>=0;--n)i[n]=i[n+1]*t[n+1];return i}static normalizeAxis(t,r){if(t<-r&&t>=r)throw new Error("unsupported axis for this operation.");return t<0?t+r:t}static normalizeAxes(t,r){return t.map(i=>this.normalizeAxis(i,r??t.length))}static sortBasedOnPerm(t,r){return r?r.map(i=>t[i]):t.slice().reverse()}static padShape(t,r){let i=t.length;return t.map((n,a)=>n+r[a]+r[a+i])}static areEqual(t,r){return t.length!==r.length?!1:t.every((i,n)=>i===r[n])}},Br=class xt{static adjustPoolAttributes(t,r,i,n,a,s){if(!t&&i.length!==r.length-2)throw new Error("length of specified kernel shapes should be 2 less than length of input dimensions");if(t)for(let o=0;o<r.length-2;o++)o>=i.length?i.push(r[o+2]):i[o]=r[o+2];for(let o=0;o<i.length;o++)if(o<n.length){if(n[o]<0)throw new Error("strides should be greater than or equal to 1")}else n.push(1);for(let o=0;o<i.length;o++)if(o<a.length){if(a[o]<0)throw new Error("dilations should be greater than or equal to 1")}else a.push(1);for(let o=0;o<i.length*2;o++)if(o<s.length){if(s[o]<0)throw new Error("pad should be greater than or equal to 1")}else s.push(0);for(let o=0;o<i.length;o++){if(i[o]<=0)throw new Error("kernel shapes need to be greater than 0");if(s[o]>=i[o]||s[o+i.length]>=i[o])throw new Error("pads should be smaller than kernel")}}static adjustPadsBasedOnAutoPad(t,r,i,n,a,s,o){if(o){if(a.length!==2*(t.length-2))throw new Error("length of pads should be twice the length of data dimensions");if(r.length!==t.length-2)throw new Error("length of strides should be the length of data dimensions");if(n.length!==t.length-2)throw new Error("length of kernel shapes should be the length of data dimensions");for(let l=0;l<t.length-2;l++)xt.adjustPadAndReturnShape(t[l+(s?1:2)],r[l],i[l],n[l],a,l,l+t.length-2,o)}}static computePoolOutputShape(t,r,i,n,a,s,o,l=0){if(r.length<=0)throw new Error("input shape must be of size greater than 0");let d=[r[0],r[1]];return xt.computeShapeHelper(t,r,d,i,n,a,s,o,l),d}static computeConvOutputShape(t,r,i,n,a,s,o){if(t.length<=0||r.length<=0)throw new Error("invalid input tensor dims or invalid filter tensor dims");let l=[t[0],r[0]];return xt.computeShapeHelper(!1,t,l,i,n,a,s,o),l}static computeShapeHelper(t,r,i,n,a,s,o,l,d=0){if(t)for(let c=0;c<r.length-2;c++)i.push(1);else for(let c=0;c<r.length-2;c++)i.push(xt.adjustPadAndReturnShape(r[c+2],n[c],a[c],s[c],o,c,c+r.length-2,l,d))}static computeOutputSize(t,r,i,n,a){let s=Math.floor(t/r)+1;return a===1&&(s=Math.ceil(t/r)+1,(s-1)*r>=i+n&&(s-=1)),s}static adjustPadAndReturnShape(t,r,i,n,a,s,o,l,d=0){let c=i*(n-1)+1;if(l&&l!=="NOTSET")switch(l){case"VALID":return a[s]=0,a[o]=0,xt.computeOutputSize(t-c,r,t,0,d);case"SAME_LOWER":case"SAME_UPPER":if(i!==1)throw new Error("Dilation not supported for SAME_UPPER or SAME_LOWER");{let h=(Math.floor((t+r-1)/r)-1)*r+n-t;return a[s]=Math.floor(l==="SAME_LOWER"?(h+1)/2:h/2),a[o]=h-a[s],xt.computeOutputSize(t+a[s]+a[o]-c,r,t,a[s],d)}default:throw new Error("Unsupported AutoPad type")}else return xt.computeOutputSize(t+a[s]+a[o]-c,r,t,a[s],d)}},zs=class{static getShapeOfGemmResult(e,t,r,i,n){if(e.length!==2||r.length!==2)throw new Error("shape need to be of size 2");let a,s,o;t?(a=e[1],s=e[0]):(a=e[0],s=e[1]);let l=-1;if(i?(o=r[0],l=1):(o=r[1],l=0),r[l]!==s)throw new Error("dimension mismatch");if(a<=0||o<=0||s<=0)throw new Error("invalid shape specified");if(n&&!jt.isValidBroadcast(n,[a,o]))throw new Error("gemm: invalid bias shape for broadcast");return[a,o,s]}},As=-34028234663852886e22,Os=34028234663852886e22}),Pi,Bs=U(()=>{"use strict";ee(),Pi=(e,t)=>new(zr(t))(e)}),Li,Ms,qi,Rs,Wi,Ns,Vi,Gi,Fi,Ds,Us,Qm=U(()=>{"use strict";ee(),ut(),Li=new Map([["float32",32],["float16",16],["int32",32],["uint32",32],["int64",64],["uint64",64],["int8",8],["uint8",8],["int4",4],["uint4",4]]),Ms=(e,t)=>{if(t==="int32")return e;let r=Li.get(t);if(!r)throw new Error(`WebNN backend does not support data type: ${t}`);let i=r/8;if(e.byteLength%i!==0)throw new Error(`Invalid Uint8Array length - must be a multiple of ${i}.`);let n=e.byteLength/i,a=new(zr(t))(e.buffer,e.byteOffset,n);switch(t){case"int64":case"uint64":{let s=new Int32Array(n);for(let o=0;o<n;o++){let l=a[o];if(l>2147483647n||l<-2147483648n)throw new Error("Can not convert int64 data to int32 - value out of range.");s[o]=Number(l)}return new Uint8Array(s.buffer)}case"int8":case"uint8":case"uint32":{if(t==="uint32"&&a.some(o=>o>2147483647))throw new Error("Can not convert uint32 data to int32 - value out of range.");let s=Int32Array.from(a,Number);return new Uint8Array(s.buffer)}default:throw new Error(`Unsupported data conversion from ${t} to 'int32'`)}},qi=(e,t)=>{if(t==="int32")return e;if(e.byteLength%4!==0)throw new Error("Invalid Uint8Array length - must be a multiple of 4 (int32).");let r=e.byteLength/4,i=new Int32Array(e.buffer,e.byteOffset,r);switch(t){case"int64":{let n=BigInt64Array.from(i,BigInt);return new Uint8Array(n.buffer)}case"uint64":{if(i.some(a=>a<0))throw new Error("Can not convert int32 data to uin64 - negative value found.");let n=BigUint64Array.from(i,BigInt);return new Uint8Array(n.buffer)}case"int8":{if(i.some(a=>a<-128||a>127))throw new Error("Can not convert int32 data to int8 - value out of range.");let n=Int8Array.from(i,Number);return new Uint8Array(n.buffer)}case"uint8":{if(i.some(n=>n<0||n>255))throw new Error("Can not convert int32 data to uint8 - value out of range.");return Uint8Array.from(i,Number)}case"uint32":{if(i.some(a=>a<0))throw new Error("Can not convert int32 data to uint32 - negative value found.");let n=Uint32Array.from(i,Number);return new Uint8Array(n.buffer)}default:throw new Error(`Unsupported data conversion from 'int32' to ${t}`)}},Rs=1,Wi=()=>Rs++,Ns=new Map([["int8","int32"],["uint8","int32"],["uint32","int32"],["int64","int32"]]),Vi=(e,t)=>{let r=Li.get(e);if(!r)throw new Error(`WebNN backend does not support data type: ${e}`);return t.length>0?Math.ceil(t.reduce((i,n)=>i*n)*r/8):0},Gi=class{constructor(e){this.isDataConverted=!1;let{sessionId:t,context:r,tensor:i,dataType:n,shape:a,fallbackDataType:s}=e;this.sessionId=t,this.mlContext=r,this.mlTensor=i,this.dataType=n,this.tensorShape=a,this.fallbackDataType=s}get tensor(){return this.mlTensor}get type(){return this.dataType}get fallbackType(){return this.fallbackDataType}get shape(){return this.tensorShape}get byteLength(){return Vi(this.dataType,this.tensorShape)}destroy(){de("verbose",()=>"[WebNN] TensorWrapper.destroy"),this.mlTensor.destroy()}write(e){this.mlContext.writeTensor(this.mlTensor,e)}async read(e){if(this.fallbackDataType){let t=await this.mlContext.readTensor(this.mlTensor),r=qi(new Uint8Array(t),this.dataType);if(e){(e instanceof ArrayBuffer?new Uint8Array(e):new Uint8Array(e.buffer,e.byteOffset,e.byteLength)).set(r);return}else return new Uint8Array(r).buffer}else return e?this.mlContext.readTensor(this.mlTensor,e):this.mlContext.readTensor(this.mlTensor)}canReuseTensor(e,t,r){return this.mlContext===e&&this.dataType===t&&this.tensorShape.length===r.length&&this.tensorShape.every((i,n)=>i===r[n])}setIsDataConverted(e){this.isDataConverted=e}},Fi=class{constructor(e,t){this.tensorManager=e,this.wrapper=t}get tensorWrapper(){return this.wrapper}releaseTensor(){this.tensorWrapper&&(this.tensorManager.releaseTensor(this.tensorWrapper),this.wrapper=void 0)}async ensureTensor(e,t,r,i){let n=this.tensorManager.getMLContext(e),a=this.tensorManager.getMLOpSupportLimits(e),s;if(!a?.input.dataTypes.includes(t)){if(s=Ns.get(t),!s||!a?.input.dataTypes.includes(s))throw new Error(`WebNN backend does not support data type: ${t}`);de("verbose",()=>`[WebNN] TensorIdTracker.ensureTensor: fallback dataType from ${t} to ${s}`)}if(this.wrapper){if(this.wrapper.canReuseTensor(n,t,r))return this.wrapper.tensor;if(i){if(this.wrapper.byteLength!==Vi(t,r))throw new Error("Unable to copy data to tensor with different size.");this.activeUpload=new Uint8Array(await this.wrapper.read())}this.tensorManager.releaseTensor(this.wrapper)}let o=typeof MLTensorUsage>"u"?void 0:MLTensorUsage.READ|MLTensorUsage.WRITE;return this.wrapper=await this.tensorManager.getCachedTensor(e,t,r,o,!0,!0,s),i&&this.activeUpload&&(this.wrapper.write(this.activeUpload),this.activeUpload=void 0),this.wrapper.tensor}upload(e){let t=e;if(this.wrapper){if(this.wrapper.fallbackType)if(this.wrapper.fallbackType==="int32")t=Ms(e,this.wrapper.type),this.wrapper.setIsDataConverted(!0);else throw new Error(`Unsupported fallback data type: ${this.wrapper.fallbackType}`);if(e.byteLength===this.wrapper.byteLength){this.wrapper.write(t);return}else de("verbose",()=>"Data size does not match tensor size. Releasing tensor."),this.releaseTensor()}this.activeUpload?this.activeUpload.set(t):this.activeUpload=new Uint8Array(t)}async download(e){if(this.activeUpload){let t=this.wrapper?.isDataConverted?qi(this.activeUpload,this.wrapper?.type):this.activeUpload;if(e){e instanceof ArrayBuffer?new Uint8Array(e).set(t):new Uint8Array(e.buffer,e.byteOffset,e.byteLength).set(t);return}else return t.buffer}if(!this.wrapper)throw new Error("Tensor has not been created.");return e?this.wrapper.read(e):this.wrapper.read()}},Ds=class{constructor(e){this.backend=e,this.tensorTrackersById=new Map,this.freeTensors=[],this.externalTensors=new Set}getMLContext(e){let t=this.backend.getMLContext(e);if(!t)throw new Error("MLContext not found for session.");return t}getMLOpSupportLimits(e){return this.backend.getMLOpSupportLimits(e)}reserveTensorId(){let e=Wi();return this.tensorTrackersById.set(e,new Fi(this)),e}releaseTensorId(e){let t=this.tensorTrackersById.get(e);t&&(this.tensorTrackersById.delete(e),t.tensorWrapper&&this.releaseTensor(t.tensorWrapper))}async ensureTensor(e,t,r,i,n){de("verbose",()=>`[WebNN] TensorManager.ensureTensor {tensorId: ${t}, dataType: ${r}, shape: ${i}, copyOld: ${n}}`);let a=this.tensorTrackersById.get(t);if(!a)throw new Error("Tensor not found.");return a.ensureTensor(e,r,i,n)}upload(e,t){let r=this.tensorTrackersById.get(e);if(!r)throw new Error("Tensor not found.");r.upload(t)}async download(e,t){de("verbose",()=>`[WebNN] TensorManager.download {tensorId: ${e}, dstBuffer: ${t?.byteLength}}`);let r=this.tensorTrackersById.get(e);if(!r)throw new Error("Tensor not found.");return r.download(t)}releaseTensorsForSession(e){for(let t of this.freeTensors)t.sessionId===e&&t.destroy();this.freeTensors=this.freeTensors.filter(t=>t.sessionId!==e)}registerTensor(e,t,r,i){let n=this.getMLContext(e),a=Wi(),s=new Gi({sessionId:e,context:n,tensor:t,dataType:r,shape:i});return this.tensorTrackersById.set(a,new Fi(this,s)),this.externalTensors.add(s),a}async getCachedTensor(e,t,r,i,n,a,s){let o=this.getMLContext(e);for(let[d,c]of this.freeTensors.entries())if(c.canReuseTensor(o,t,r)){de("verbose",()=>`[WebNN] Reusing tensor {dataType: ${t}, ${s?`fallbackDataType: ${s},`:""} shape: ${r}`);let h=this.freeTensors.splice(d,1)[0];return h.sessionId=e,h}de("verbose",()=>`[WebNN] MLContext.createTensor {dataType: ${t}, ${s?`fallbackDataType: ${s},`:""} shape: ${r}}`);let l=await o.createTensor({dataType:s??t,shape:r,dimensions:r,usage:i,writable:n,readable:a});return new Gi({sessionId:e,context:o,tensor:l,dataType:t,shape:r,fallbackDataType:s})}releaseTensor(e){this.externalTensors.has(e)&&this.externalTensors.delete(e),this.freeTensors.push(e)}},Us=(...e)=>new Ds(...e)}),nr,Ps,Ls,Xm=U(()=>{"use strict";ee(),It(),Bs(),Qm(),ut(),nr=new Map([[1,"float32"],[10,"float16"],[6,"int32"],[12,"uint32"],[7,"int64"],[13,"uint64"],[22,"int4"],[21,"uint4"],[3,"int8"],[2,"uint8"],[9,"uint8"]]),Ps=(e,t)=>{if(e===t)return!0;if(e===void 0||t===void 0)return!1;let r=Object.keys(e).sort(),i=Object.keys(t).sort();return r.length===i.length&&r.every((n,a)=>n===i[a]&&e[n]===t[n])},Ls=class{constructor(e){this.tensorManager=Us(this),this.mlContextBySessionId=new Map,this.sessionIdsByMLContext=new Map,this.mlContextCache=[],this.sessionGraphInputs=new Map,this.sessionGraphOutputs=new Map,this.temporaryGraphInputs=[],this.temporaryGraphOutputs=[],this.temporarySessionTensorIds=new Map,this.mlOpSupportLimitsBySessionId=new Map,Ui(e.logLevel,!!e.debug)}get currentSessionId(){if(this.activeSessionId===void 0)throw new Error("No active session");return this.activeSessionId}onRunStart(e){de("verbose",()=>`[WebNN] onRunStart {sessionId: ${e}}`),this.activeSessionId=e}onRunEnd(e){de("verbose",()=>`[WebNN] onRunEnd {sessionId: ${e}}`);let t=this.temporarySessionTensorIds.get(e);if(t){for(let r of t)de("verbose",()=>`[WebNN] releasing temporary tensor {tensorId: ${r}}`),this.tensorManager.releaseTensorId(r);this.temporarySessionTensorIds.delete(e),this.activeSessionId=void 0}}async createMLContext(e){if(e instanceof GPUDevice){let r=this.mlContextCache.findIndex(i=>i.gpuDevice===e);if(r!==-1)return this.mlContextCache[r].mlContext;{let i=await navigator.ml.createContext(e);return this.mlContextCache.push({gpuDevice:e,mlContext:i}),i}}else if(e===void 0){let r=this.mlContextCache.findIndex(i=>i.options===void 0&&i.gpuDevice===void 0);if(r!==-1)return this.mlContextCache[r].mlContext;{let i=await navigator.ml.createContext();return this.mlContextCache.push({mlContext:i}),i}}let t=this.mlContextCache.findIndex(r=>Ps(r.options,e));if(t!==-1)return this.mlContextCache[t].mlContext;{let r=await navigator.ml.createContext(e);return this.mlContextCache.push({options:e,mlContext:r}),r}}registerMLContext(e,t){this.mlContextBySessionId.set(e,t);let r=this.sessionIdsByMLContext.get(t);r||(r=new Set,this.sessionIdsByMLContext.set(t,r)),r.add(e),this.mlOpSupportLimitsBySessionId.has(e)||this.mlOpSupportLimitsBySessionId.set(e,t.opSupportLimits()),this.temporaryGraphInputs.length>0&&(this.sessionGraphInputs.set(e,this.temporaryGraphInputs),this.temporaryGraphInputs=[]),this.temporaryGraphOutputs.length>0&&(this.sessionGraphOutputs.set(e,this.temporaryGraphOutputs),this.temporaryGraphOutputs=[])}onReleaseSession(e){this.sessionGraphInputs.delete(e),this.sessionGraphOutputs.delete(e);let t=this.mlContextBySessionId.get(e);if(!t)return;this.tensorManager.releaseTensorsForSession(e),this.mlContextBySessionId.delete(e),this.mlOpSupportLimitsBySessionId.delete(e);let r=this.sessionIdsByMLContext.get(t);if(r.delete(e),r.size===0){this.sessionIdsByMLContext.delete(t);let i=this.mlContextCache.findIndex(n=>n.mlContext===t);i!==-1&&this.mlContextCache.splice(i,1)}}getMLContext(e){return this.mlContextBySessionId.get(e)}getMLOpSupportLimits(e){return this.mlOpSupportLimitsBySessionId.get(e)}reserveTensorId(){return this.tensorManager.reserveTensorId()}releaseTensorId(e){de("verbose",()=>`[WebNN] releaseTensorId {tensorId: ${e}}`),this.tensorManager.releaseTensorId(e)}async ensureTensor(e,t,r,i,n){let a=nr.get(r);if(!a)throw new Error(`Unsupported ONNX data type: ${r}`);return this.tensorManager.ensureTensor(e??this.currentSessionId,t,a,i,n)}async createTemporaryTensor(e,t,r){de("verbose",()=>`[WebNN] createTemporaryTensor {onnxDataType: ${t}, shape: ${r}}`);let i=nr.get(t);if(!i)throw new Error(`Unsupported ONNX data type: ${t}`);let n=this.tensorManager.reserveTensorId();await this.tensorManager.ensureTensor(e,n,i,r,!1);let a=this.temporarySessionTensorIds.get(e);return a?a.push(n):this.temporarySessionTensorIds.set(e,[n]),n}uploadTensor(e,t){if(!me().shouldTransferToMLTensor)throw new Error("Trying to upload to a MLTensor while shouldTransferToMLTensor is false");de("verbose",()=>`[WebNN] uploadTensor {tensorId: ${e}, data: ${t.byteLength}}`),this.tensorManager.upload(e,t)}async downloadTensor(e,t){return this.tensorManager.download(e,t)}createMLTensorDownloader(e,t){return async()=>{let r=await this.tensorManager.download(e);return Pi(r,t)}}registerMLTensor(e,t,r,i){let n=nr.get(r);if(!n)throw new Error(`Unsupported ONNX data type: ${r}`);let a=this.tensorManager.registerTensor(e,t,n,i);return de("verbose",()=>`[WebNN] registerMLTensor {tensor: ${t}, dataType: ${n}, dimensions: ${i}} -> {tensorId: ${a}}`),a}registerGraphInput(e){this.temporaryGraphInputs.push(e)}registerGraphOutput(e){this.temporaryGraphOutputs.push(e)}isGraphInput(e,t){let r=this.sessionGraphInputs.get(e);return r?r.includes(t):!1}isGraphOutput(e,t){let r=this.sessionGraphOutputs.get(e);return r?r.includes(t):!1}isGraphInputOutputTypeSupported(e,t,r=!0){let i=nr.get(Ct(t)),n=this.mlOpSupportLimitsBySessionId.get(e);return typeof i>"u"?!1:r?!!n?.input.dataTypes.includes(i):!!n?.output.dataTypes.includes(i)}flush(){}}}),Hi=U(()=>{"use strict"}),ji,Mr,Rr,qs,Ws,Ki,Zi,Vs,Gs,Ym=U(()=>{"use strict";ut(),Hi(),ji=new Map([[64,250],[128,200],[256,200],[512,200],[2048,230],[4096,200],[8192,50],[16384,50],[32768,50],[65536,50],[131072,50],[262144,50],[524288,50],[1048576,50],[2097152,30],[4194304,20],[8388608,10],[12582912,10],[16777216,10],[26214400,15],[33554432,22],[44236800,2],[58982400,6],[67108864,6],[134217728,6],[167772160,6]]),Mr=[],Rr=e=>Math.ceil(Number(e)/16)*16,qs=e=>{for(let t=0;t<Mr.length;t++){let r=Mr[t];if(e<=r)return r}return Math.ceil(e/16)*16},Ws=1,Ki=()=>Ws++,Zi=async(e,t,r,i)=>{let n=Rr(r),a=e.device.createBuffer({size:n,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});try{let s=e.getCommandEncoder();e.endComputePass(),s.copyBufferToBuffer(t,0,a,0,n),e.flush(),await a.mapAsync(GPUMapMode.READ);let o=a.getMappedRange();if(i){let l=i();return l.set(new Uint8Array(o,0,r)),l}else return new Uint8Array(o.slice(0,r))}finally{a.destroy()}},Vs=class{constructor(e){this.backend=e,this.storageCache=new Map,this.freeBuffers=new Map,this.freeUniformBuffers=new Map,this.buffersPending=[],this.capturedPendingBuffers=new Map;for(let[t]of ji)Mr.push(t),this.freeBuffers.set(t,[]),this.freeUniformBuffers.set(t,[]);this.sessionCount=0}upload(e,t){let r=t.buffer,i=t.byteOffset,n=t.byteLength,a=Rr(n),s=this.storageCache.get(e);if(!s)throw new Error("gpu data for uploading does not exist");if(Number(s.originalSize)!==n)throw new Error(`inconsistent data size. gpu data size=${s.originalSize}, data size=${n}`);if(a===n&&i%4===0)this.backend.device.queue.writeBuffer(s.gpuData.buffer,0,r,i,n);else{let o=new Uint8Array(a);o.set(t),this.backend.device.queue.writeBuffer(s.gpuData.buffer,0,o,0,a)}de("verbose",()=>`[WebGPU] GpuDataManager.upload(id=${e})`)}memcpy(e,t){let r=this.storageCache.get(e);if(!r)throw new Error("source gpu data for memcpy does not exist");let i=this.storageCache.get(t);if(!i)throw new Error("destination gpu data for memcpy does not exist");if(r.originalSize!==i.originalSize)throw new Error("inconsistent source and destination gpu data size");let n=Rr(r.originalSize),a=this.backend.getCommandEncoder();this.backend.endComputePass(),a.copyBufferToBuffer(r.gpuData.buffer,0,i.gpuData.buffer,0,n)}registerExternalBuffer(e,t,r){let i;if(r){if(i=r[0],e===r[1])return de("verbose",()=>`[WebGPU] GpuDataManager.registerExternalBuffer(size=${t}) => id=${i}, buffer is the same, skip.`),i;if(this.backend.capturedCommandList.has(this.backend.currentSessionId))throw new Error(`Registering a different external buffer under graph capture mode is not supported yet.
             Please use the previous external buffer!`)}else i=Ki();return this.storageCache.set(i,{gpuData:{id:i,type:0,buffer:e},originalSize:t}),de("verbose",()=>`[WebGPU] GpuDataManager.registerExternalBuffer(size=${t}) => id=${i}, registered.`),i}unregisterExternalBuffer(e){e!==void 0&&(this.storageCache.delete(e),de("verbose",()=>`[WebGPU] GpuDataManager.unregisterExternalBuffer() => id=${e}`))}create(e,t=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST){let r=qs(e),i,n=(t&GPUBufferUsage.STORAGE)===GPUBufferUsage.STORAGE,a=(t&GPUBufferUsage.UNIFORM)===GPUBufferUsage.UNIFORM;if(n||a){let o=(n?this.freeBuffers:this.freeUniformBuffers).get(r);o?o.length>0?i=o.pop():i=this.backend.device.createBuffer({size:r,usage:t}):i=this.backend.device.createBuffer({size:r,usage:t})}else i=this.backend.device.createBuffer({size:r,usage:t});let s={id:Ki(),type:0,buffer:i};return this.storageCache.set(s.id,{gpuData:s,originalSize:Number(e)}),de("verbose",()=>`[WebGPU] GpuDataManager.create(size=${e}) => id=${s.id}`),s}get(e){return this.storageCache.get(e)?.gpuData}release(e){let t=typeof e=="bigint"?Number(e):e,r=this.storageCache.get(t);if(!r){if(this.storageCache.size===0)return 0;throw new Error("releasing data does not exist")}return de("verbose",()=>`[WebGPU] GpuDataManager.release(id=${t}), gpuDataId=${r.gpuData.id}`),this.storageCache.delete(t),this.buffersPending.push(r.gpuData.buffer),r.originalSize}async download(e,t){let r=this.storageCache.get(Number(e));if(!r)throw new Error("data does not exist");await Zi(this.backend,r.gpuData.buffer,r.originalSize,t)}refreshPendingBuffers(){if(this.buffersPending.length!==0)if(this.backend.sessionStatus==="default"){for(let e of this.buffersPending){let t=ji.get(e.size);if((e.usage&GPUBufferUsage.STORAGE)===GPUBufferUsage.STORAGE){let r=this.freeBuffers.get(e.size)||[];t===void 0||r.length>=t?e.destroy():r.push(e)}else if((e.usage&GPUBufferUsage.UNIFORM)===GPUBufferUsage.UNIFORM){let r=this.freeUniformBuffers.get(e.size)||[];t===void 0||r.length>=t?e.destroy():r.push(e)}else e.destroy()}this.buffersPending=[]}else{let e=this.capturedPendingBuffers.get(this.backend.currentSessionId);e||(e=[],this.capturedPendingBuffers.set(this.backend.currentSessionId,e));for(let t of this.buffersPending)e.push(t);this.buffersPending=[]}}dispose(){this.freeBuffers.forEach(e=>{e.forEach(t=>{t.destroy()})}),this.freeUniformBuffers.forEach(e=>{e.forEach(t=>{t.destroy()})}),this.storageCache.forEach(e=>{e.gpuData.buffer.destroy()}),this.capturedPendingBuffers.forEach(e=>{e.forEach(t=>{t.destroy()})}),this.storageCache=new Map,this.freeBuffers=new Map,this.freeUniformBuffers=new Map,this.capturedPendingBuffers=new Map}onCreateSession(){this.sessionCount+=1}onReleaseSession(e){let t=this.capturedPendingBuffers.get(e);t&&(t.forEach(r=>{r.destroy()}),this.capturedPendingBuffers.delete(e)),this.sessionCount-=1,this.sessionCount===0&&(de("warning",()=>"[WebGPU] Clearing webgpu buffer cache"),this.storageCache.forEach(r=>{r.gpuData.buffer.destroy()}),this.storageCache=new Map)}},Gs=(...e)=>new Vs(...e)}),Fs,fe,be=U(()=>{"use strict";Fs=class{constructor(e){Object.assign(this,e)}get cacheKey(){return this.key||(this.key=Object.getOwnPropertyNames(this).sort().map(e=>`${this[e]}`).join(";")),this.key}},fe=e=>new Fs(e)}),Kt,Nr,Ee,Ce,X,$e,Qi,Zt,ht,Q,ar,R,K,Hs,Xi,js,Ks,ie=U(()=>{"use strict";ee(),re(),Kt=64,Nr=(e,t)=>{if(t===3)throw new Error("vec3 has same alignment as vec4, use vec4 instead");switch(Number(e)){case 10:return t>1?`vec${t}<f16>`:"f16";case 1:return t>1?`vec${t}<f32>`:"f32";case 6:return t>1?`vec${t}<i32>`:"i32";case 12:return t>1?`vec${t}<u32>`:"u32";case 7:if(t>1)throw new Error("currently not supported vecX of uint64 yet");return["vec2<u32>","i32"];case 13:if(t>1)throw new Error("currently not supported vecX of uint64 yet");return["vec2<u32>","u32"];case 9:if(t!==4)throw new Error("bool must be vec4");return["u32","vec4<bool>"];case 22:return"i32";case 21:return"u32";default:throw new Error(`Unknown data type: ${e}`)}},Ee=(e,t=1)=>{let r=Nr(e,t);return typeof r=="string"?r:r[0]},Ce=(e,t=1)=>{let r=Nr(e,t);return typeof r=="string"?r:r[1]},X=(...e)=>{let t=[];return e.forEach(r=>{r.length!==0&&t.push({type:12,data:r},{type:12,data:B.computeStrides(r)})}),t},$e=e=>e%4===0?4:e%2===0?2:1,Qi=(e="f32",t,r="0")=>!t||t===1?`${e}(${r})`:`vec${t}<${e}>(${r})`,Zt=(e,t,r)=>e==="f32"?r:t===1?`f32(${r})`:`vec${t}<f32>(${r})`,ht=(e,t)=>t===4?`(${e}.x + ${e}.y + ${e}.z + ${e}.w)`:t===2?`(${e}.x + ${e}.y)`:t===3?`(${e}.x + ${e}.y + ${e}.z)`:e,Q=(e,t,r,i)=>e.startsWith("uniforms.")&&r>4?typeof t=="string"?i==="f16"?`${e}[(${t}) / 8][(${t}) % 8 / 4][(${t}) % 8 % 4]`:`${e}[(${t}) / 4][(${t}) % 4]`:i==="f16"?`${e}[${Math.floor(t/8)}][${Math.floor(t%8/4)}][${t%8%4}]`:`${e}[${Math.floor(t/4)}][${t%4}]`:r>1?`${e}[${t}]`:e,ar=(e,t,r,i,n)=>{let a=typeof r=="number",s=a?r:r.length,o=[...new Array(s).keys()],l=s<2?"u32":s<=4?`vec${s}<u32>`:`array<u32, ${s}>`,d=Nr(t,n),c=typeof d=="string"?d:d[1],h=typeof d=="string"?d:d[0],f={indices:l,value:c,storage:h,tensor:t},_=P=>typeof P=="string"?P:`${P}u`,g={offsetToIndices:!1,indicesToOffset:!1,broadcastedIndicesToOffset:!1,set:!1,setByIndices:!1,get:!1,getByIndices:!1},$=a?"uniforms.":"",k=`${$}${e}_shape`,b=`${$}${e}_strides`,w="";for(let P=0;P<s-1;P++)w+=`
    let dim${P} = current / ${Q(b,P,s)};
    let rest${P} = current % ${Q(b,P,s)};
    indices[${P}] = dim${P};
    current = rest${P};
    `;w+=`indices[${s-1}] = current;`;let v=s<2?"":`
  fn o2i_${e}(offset: u32) -> ${f.indices} {
    var indices: ${f.indices};
    var current = offset;
    ${w}
    return indices;
  }`,T=P=>(g.offsetToIndices=!0,s<2?P:`o2i_${e}(${P})`),I=[];if(s>=2)for(let P=s-1;P>=0;P--)I.push(`${Q(b,P,s)} * (indices[${P}])`);let E=s<2?"":`
  fn i2o_${e}(indices: ${f.indices}) -> u32 {
    return ${I.join("+")};
  }`,z=P=>(g.indicesToOffset=!0,s<2?P:`i2o_${e}(${P})`),x=(...P)=>s===0?"0u":`${f.indices}(${P.map(_).join(",")})`,N=(P,F)=>s<2?`${P}`:`${Q(P,F,s)}`,D=(P,F,j)=>s<2?`${P}=${j};`:`${Q(P,F,s)}=${j};`,H={},Z=(P,F)=>{g.broadcastedIndicesToOffset=!0;let j=`${F.name}broadcastedIndicesTo${e}Offset`;if(j in H)return`${j}(${P})`;let V=[];for(let Se=s-1;Se>=0;Se--){let Xe=F.indicesGet("outputIndices",Se+F.rank-s);V.push(`${N(b,Se)} * (${Xe} % ${N(k,Se)})`)}return H[j]=`fn ${j}(outputIndices: ${F.type.indices}) -> u32 {
             return ${V.length>0?V.join("+"):"0u"};
           }`,`${j}(${P})`},J=(P,F)=>(()=>{if(f.storage===f.value)return`${e}[${P}]=${F};`;if(f.storage==="vec2<u32>"&&f.value==="i32")return`${e}[${P}]=vec2<u32>(u32(${F}), select(0u, 0xFFFFFFFFu, ${F} < 0));`;if(f.storage==="vec2<u32>"&&f.value==="u32")return`${e}[${P}]=vec2<u32>(u32(${F}), 0u);`;if(f.storage==="u32"&&f.value==="vec4<bool>")return`${e}[${P}]=dot(vec4<u32>(0x1, 0x100, 0x10000, 0x1000000), vec4<u32>(${F}));`;throw new Error(`not supported combination of storage type ${f.storage} and value type ${f.value} yet`)})(),O=P=>(()=>{if(f.storage===f.value)return`${e}[${P}]`;if(f.storage==="vec2<u32>"&&f.value==="i32")return`i32(${e}[${P}].x)`;if(f.storage==="vec2<u32>"&&f.value==="u32")return`u32(${e}[${P}].x)`;if(f.storage==="u32"&&f.value==="vec4<bool>")return`vec4<bool>(bool(${e}[${P}] & 0xFFu), bool(${e}[${P}] & 0xFF00u), bool(${e}[${P}] & 0xFF0000u), bool(${e}[${P}] & 0xFF000000u))`;throw new Error(`not supported combination of storage type ${f.storage} and value type ${f.value} yet`)})(),W=s<2?"":`
  fn get_${e}ByIndices(indices: ${f.indices}) -> ${c} {
    return ${O(`i2o_${e}(indices)`)};
  }`,Y=s<2?"":(()=>{let P=o.map(j=>`d${j}: u32`).join(", "),F=o.map(j=>`d${j}`).join(", ");return`
  fn get_${e}(${P}) -> ${c} {
    return get_${e}ByIndices(${x(F)});
  }`})(),L=(...P)=>{if(P.length!==s)throw new Error(`indices length must be ${s}`);let F=P.map(_).join(",");return s===0?O("0u"):s===1?O(F[0]):(g.get=!0,g.getByIndices=!0,g.indicesToOffset=!0,`get_${e}(${F})`)},se=P=>s<2?O(P):(g.getByIndices=!0,g.indicesToOffset=!0,`get_${e}ByIndices(${P})`),ne=s<2?"":`
  fn set_${e}ByIndices(indices: ${f.indices}, value: ${c}) {
    ${J(`i2o_${e}(indices)`,"value")}
  }`,te=s<2?"":(()=>{let P=o.map(j=>`d${j}: u32`).join(", "),F=o.map(j=>`d${j}`).join(", ");return`
  fn set_${e}(${P}, value: ${c}) {
    set_${e}ByIndices(${x(F)}, value);
  }`})();return{impl:()=>{let P=[],F=!1;return g.offsetToIndices&&(P.push(v),F=!0),g.indicesToOffset&&(P.push(E),F=!0),g.broadcastedIndicesToOffset&&(Object.values(H).forEach(j=>P.push(j)),F=!0),g.set&&(P.push(te),F=!0),g.setByIndices&&(P.push(ne),F=!0),g.get&&(P.push(Y),F=!0),g.getByIndices&&(P.push(W),F=!0),!a&&F&&P.unshift(`const ${k} = ${f.indices}(${r.join(",")});`,`const ${b} = ${f.indices}(${B.computeStrides(r).join(",")});`),P.join(`
`)},type:f,offsetToIndices:T,indicesToOffset:z,broadcastedIndicesToOffset:Z,indices:x,indicesGet:N,indicesSet:D,set:(...P)=>{if(P.length!==s+1)throw new Error(`indices length must be ${s}`);let F=P[s];if(typeof F!="string")throw new Error("value must be string");let j=P.slice(0,s).map(_).join(",");return s===0?J("0u",F):s===1?J(j[0],F):(g.set=!0,g.setByIndices=!0,g.indicesToOffset=!0,`set_${e}(${j}, ${F})`)},setByOffset:J,setByIndices:(P,F)=>s<2?J(P,F):(g.setByIndices=!0,g.indicesToOffset=!0,`set_${e}ByIndices(${P}, ${F});`),get:L,getByOffset:O,getByIndices:se,usage:i,name:e,strides:b,shape:k,rank:s}},R=(e,t,r,i=1)=>ar(e,t,r,"input",i),K=(e,t,r,i=1)=>ar(e,t,r,"output",i),Hs=(e,t,r)=>ar(e,t,r,"atomicOutput",1),Xi=(e,t,r,i=1)=>ar(e,t,r,"internal",i),js=class{constructor(e,t){this.normalizedDispatchGroup=e,this.limits=t,this.internalVariables=[],this.variables=[],this.uniforms=[],this.variableIndex=0}guardAgainstOutOfBoundsWorkgroupSizes(e){return`if (global_idx >= ${typeof e=="number"?`${e}u`:e}) { return; }`}mainStart(e=Kt){let t=typeof e=="number"?e:e[0],r=typeof e=="number"?1:e[1],i=typeof e=="number"?1:e[2];if(t>this.limits.maxComputeWorkgroupSizeX||r>this.limits.maxComputeWorkgroupSizeY||i>this.limits.maxComputeWorkgroupSizeZ)throw new Error(`workgroup size [${t}, ${r}, ${i}] exceeds the maximum workgroup size [${this.limits.maxComputeWorkgroupSizeX}, ${this.limits.maxComputeWorkgroupSizeY}, ${this.limits.maxComputeWorkgroupSizeZ}].`);if(t*r*i>this.limits.maxComputeInvocationsPerWorkgroup)throw new Error(`workgroup size [${t}, ${r}, ${i}] exceeds the maximum workgroup invocations ${this.limits.maxComputeInvocationsPerWorkgroup}.`);let n=this.normalizedDispatchGroup[1]===1&&this.normalizedDispatchGroup[2]===1,a=n?`@builtin(global_invocation_id) global_id : vec3<u32>,
    @builtin(workgroup_id) workgroup_id : vec3<u32>,
    @builtin(local_invocation_index) local_idx : u32,
    @builtin(local_invocation_id) local_id : vec3<u32>`:`@builtin(global_invocation_id) global_id : vec3<u32>,
                                             @builtin(local_invocation_id) local_id : vec3<u32>,
    @builtin(local_invocation_index) local_idx : u32,
    @builtin(workgroup_id) workgroup_id : vec3<u32>,
    @builtin(num_workgroups) num_workgroups : vec3<u32>`,s=n?`let global_idx = global_id.x;
         let workgroup_index = workgroup_id.x;`:`let workgroup_index = workgroup_id.z * num_workgroups[0] * num_workgroups[1] +
             workgroup_id.y * num_workgroups[0] + workgroup_id.x;
         let global_idx = workgroup_index * ${t*r*i}u + local_idx;`;return`@compute @workgroup_size(${t}, ${r}, ${i})
  fn main(${a}) {
    ${s}
  `}appendVariableUniforms(e){e.rank!==0&&(e.shape.startsWith("uniforms.")&&this.uniforms.push({name:e.shape.replace("uniforms.",""),type:"u32",length:e.rank}),e.strides.startsWith("uniforms.")&&this.uniforms.push({name:e.strides.replace("uniforms.",""),type:"u32",length:e.rank}))}declareVariable(e,t){if(e.usage==="internal")throw new Error("cannot use internal variable with declareVariable(). use registerInternalVariables() instead.");this.variables.push(e),this.appendVariableUniforms(e);let r=e.usage==="input"?"read":"read_write",i=e.usage==="atomicOutput"?"atomic<i32>":e.type.storage;return`@group(0) @binding(${t}) var<storage, ${r}> ${e.name}: array<${i}>;`}declareVariables(...e){return e.map(t=>this.declareVariable(t,this.variableIndex++)).join(`
`)}registerInternalVariable(e){if(e.usage!=="internal")throw new Error("cannot use input or output variable with registerInternalVariable(). use declareVariables() instead.");this.internalVariables.push(e),this.appendVariableUniforms(e)}registerInternalVariables(...e){return e.forEach(t=>this.registerInternalVariable(t)),this}registerUniform(e,t,r=1){return this.uniforms.push({name:e,type:t,length:r}),this}registerUniforms(e){return this.uniforms=this.uniforms.concat(e),this}uniformDeclaration(){if(this.uniforms.length===0)return"";let e=[];for(let{name:t,type:r,length:i}of this.uniforms)if(i&&i>4)r==="f16"?e.push(`@align(16) ${t}:array<mat2x4<${r}>, ${Math.ceil(i/8)}>`):e.push(`${t}:array<vec4<${r}>, ${Math.ceil(i/4)}>`);else{let n=i==null||i===1?r:`vec${i}<${r}>`;e.push(`${t}:${n}`)}return`
      struct Uniforms { ${e.join(", ")} };
      @group(0) @binding(${this.variableIndex}) var<uniform> uniforms: Uniforms;`}get additionalImplementations(){return this.uniformDeclaration()+this.variables.map(e=>e.impl()).join(`
`)+this.internalVariables.map(e=>e.impl()).join(`
`)}get variablesInfo(){if(this.uniforms.length===0)return;let e=t=>[12,10,1,6][["u32","f16","f32","i32"].indexOf(t)];return this.uniforms.map(t=>[e(t.type),t.length??1])}},Ks=(e,t)=>new js(e,t)}),Zs,Yi,Qs,Xs,Ys,Js,Le,eo,to,ft=U(()=>{"use strict";ee(),re(),be(),ie(),Zs=(e,t)=>{if(!e||e.length!==1)throw new Error("Transpose requires 1 input.");if(t.length!==0&&t.length!==e[0].dims.length)throw new Error(`perm size ${t.length} does not match input rank ${e[0].dims.length}`)},Yi=(e,t)=>t.length!==0?t:[...new Array(e).keys()].reverse(),Qs=(e,t)=>B.sortBasedOnPerm(e,Yi(e.length,t)),Xs=(e,t,r,i)=>{let n=`fn perm(i: ${i.type.indices}) -> ${r.type.indices} {
    var a: ${r.type.indices};`;for(let a=0;a<t;++a)n+=`a[${e[a]}]=i[${a}];`;return n+="return a;}"},Ys=(e,t)=>{let r=[],i=[];for(let n=0;n<e.length;++n)e[n]!==1&&r.push(e[n]),e[t[n]]!==1&&i.push(t[n]);return{newShape:r,newPerm:i}},Js=(e,t)=>{let r=0;for(let i=0;i<e.length;++i)if(t[e[i]]!==1){if(e[i]<r)return!1;r=e[i]}return!0},Le=(e,t)=>{let r=e.dataType,i=e.dims.length,n=Yi(i,t),a=Qs(e.dims,n),s=e.dims,o=a,l=i<2||Js(n,e.dims),d;if(l)return d=g=>{let $=R("input",r,s,4),k=K("output",r,o,4);return`
  ${g.registerUniform("output_size","u32").declareVariables($,k)}
  ${g.mainStart()}
    ${g.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    output[global_idx] = input[global_idx];
  }`},{name:"TransposeCopy",shaderCache:{inputDependencies:["type"]},getRunData:()=>{let g=B.size(a);return{outputs:[{dims:a,dataType:e.dataType}],dispatchGroup:{x:Math.ceil(g/64/4)},programUniforms:[{type:12,data:Math.ceil(g/4)}]}},getShaderSource:d};let{newShape:c,newPerm:h}=Ys(e.dims,n),f=B.areEqual(h,[2,3,1]),_=B.areEqual(h,[3,1,2]);if(c.length===2||f||_){s=f?[c[0],c[1]*c[2]]:_?[c[0]*c[1],c[2]]:c,o=[s[1],s[0]];let g=16;return d=$=>{let k=R("a",r,s.length),b=K("output",r,o.length);return`
  ${$.registerUniform("output_size","u32").declareVariables(k,b)}
  var<workgroup> tile : array<array<${b.type.value}, ${g+1}>, ${g}>;
  ${$.mainStart([g,g,1])}
    let stride = (uniforms.output_shape[1] - 1) / ${g} + 1;
    let workgroup_id_x = workgroup_index % stride;
    let workgroup_id_y = workgroup_index / stride;
    let input_col = workgroup_id_y * ${g}u + local_id.x;
    let input_row = workgroup_id_x * ${g}u + local_id.y;
    if (input_row < uniforms.a_shape[0] && input_col < uniforms.a_shape[1]) {
      tile[local_id.y][local_id.x] = ${k.getByIndices(`${k.type.indices}(input_row, input_col)`)};
    }
    workgroupBarrier();

    let output_col = workgroup_id_x * ${g}u + local_id.x;
    let output_row = workgroup_id_y * ${g}u + local_id.y;
    if (output_row < uniforms.output_shape[0] && output_col < uniforms.output_shape[1]) {
      ${b.setByIndices(`${b.type.indices}(output_row, output_col)`,"tile[local_id.x][local_id.y]")}
    }
  }`},{name:"TransposeShared",shaderCache:{inputDependencies:["type"]},getRunData:()=>{let $=B.size(a);return{outputs:[{dims:a,dataType:e.dataType}],dispatchGroup:{x:Math.ceil(o[1]/g),y:Math.ceil(o[0]/g)},programUniforms:[{type:12,data:$},...X(s,o)]}},getShaderSource:d}}return d=g=>{let $=R("a",r,s.length),k=K("output",r,o.length);return`
  ${g.registerUniform("output_size","u32").declareVariables($,k)}

  ${Xs(n,i,$,k)}

  ${g.mainStart()}
    ${g.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

    let indices = ${k.offsetToIndices("global_idx")};
    let aIndices = perm(indices);

    ${k.setByOffset("global_idx",$.getByIndices("aIndices"))}
  }`},{name:"Transpose",shaderCache:{hint:`${t}`,inputDependencies:["rank"]},getRunData:()=>{let g=B.size(a);return{outputs:[{dims:a,dataType:e.dataType}],dispatchGroup:{x:Math.ceil(g/64)},programUniforms:[{type:12,data:g},...X(s,o)]}},getShaderSource:d}},eo=(e,t)=>{Zs(e.inputs,t.perm),e.compute(Le(e.inputs[0],t.perm))},to=e=>fe({perm:e.perm})}),ro,io,no,ao,so,oo,uo,lo,po,co,He,ho,fo,mo,go,yo,_o,wo,bo,$o,vo,Jm=U(()=>{"use strict";ee(),re(),ie(),en(),ft(),ro={max:"select(bestValue, candidate, candidate > bestValue)",min:"select(bestValue, candidate, candidate < bestValue)",mean:"bestValue + candidate",sum:"bestValue + candidate",prod:"bestValue * candidate",sumSquare:"bestValue + candidate * candidate",logSumExp:"bestValue + exp(candidate)",l1:"bestValue + abs(candidate)",l2:"bestValue + candidate * candidate",logSum:"bestValue + candidate"},io={max:"select(bestValue, candidate, candidate > bestValue)",min:"select(bestValue, candidate, candidate < bestValue)",mean:"bestValue + candidate",sum:"bestValue + candidate",prod:"bestValue * candidate",sumSquare:"bestValue + candidate",logSumExp:"bestValue + candidate",l1:"bestValue + candidate",l2:"bestValue + candidate",logSum:"bestValue + candidate"},no={max:"_A[offset]",min:"_A[offset]",mean:"0",sum:"0",prod:"1",sumSquare:"0",logSumExp:"0",l1:"0",l2:"0",logSum:"0"},ao={max:"bestValue",min:"bestValue",sum:"bestValue",prod:"bestValue",sumSquare:"bestValue",logSumExp:"log(bestValue)",l1:"bestValue",l2:"sqrt(bestValue)",logSum:"log(bestValue)"},so=(e,t)=>{let r=[];for(let i=t-e;i<t;++i)r.push(i);return r},oo=(e,t)=>{let r=[],i=e.length;for(let a=0;a<i;a++)t.indexOf(a)===-1&&r.push(e[a]);let n=t.map(a=>e[a]);return[r,n]},uo=(e,t)=>{let r=e.length+t.length,i=[],n=0;for(let a=0;a<r;a++)t.indexOf(a)===-1?i.push(e[n++]):i.push(1);return i},lo=(e,t)=>{for(let r=0;r<e.length;++r)if(e[e.length-r-1]!==t-1-r)return!1;return!0},po=(e,t)=>{let r=[];if(!lo(e,t)){for(let i=0;i<t;++i)e.indexOf(i)===-1&&r.push(i);e.forEach(i=>r.push(i))}return r},co=(e,t,r,i,n,a,s)=>{let o=r[0].dims,l=B.size(a),d=B.size(s),c=R("_A",r[0].dataType,o),h=K("output",n,a),f=64;l===1&&(f=256);let _=`
          var<workgroup> aBestValues : array<f32, ${f}>;
       `,g=$=>`
        ${$.registerUniform("reduceSize","u32").declareVariables(c,h)}
        ${_}
        fn DIV_CEIL(a : u32, b : u32) -> u32 {
          return ((a - 1u) / b + 1u);
         }
         ${$.mainStart(f)}

          let outputIndex = global_idx / ${f};
          let offset = outputIndex * uniforms.reduceSize;

          var bestValue = f32(${no[i]});
          let Length = uniforms.reduceSize;
          for (var k = local_idx; k < Length; k = k + ${f}) {
           let candidate = f32(${c.getByOffset("offset + k")});
           bestValue = ${ro[i]};
          }
          aBestValues[local_idx] = bestValue;
          workgroupBarrier();

         var reduceSize = min(Length, ${f}u);
         for (var currentSize = reduceSize / 2u; reduceSize > 1u;
             currentSize = reduceSize / 2u) {
           let interval = DIV_CEIL(reduceSize, 2u);
           if (local_idx < currentSize) {
            let candidate = aBestValues[local_idx + interval];
            bestValue = ${io[i]};
            aBestValues[local_idx] = bestValue;
           }
           reduceSize = interval;
           workgroupBarrier();
         }

         if (local_idx == 0u) {
          ${h.setByOffset("outputIndex",`${i==="mean"?`${h.type.storage}(bestValue / f32(uniforms.reduceSize))`:`${h.type.storage}(${ao[i]})`}`)};
         }
        }`;return{name:e,shaderCache:{hint:`${t};${f}`,inputDependencies:["type"]},getShaderSource:g,getRunData:()=>({outputs:[{dims:a,dataType:n}],dispatchGroup:{x:l},programUniforms:[{type:12,data:d}]})}},He=(e,t,r,i)=>{let n=e.inputs.length===1?r:Ji(e.inputs,r),a=n.axes;a.length===0&&!n.noopWithEmptyAxes&&(a=e.inputs[0].dims.map((_,g)=>g));let s=B.normalizeAxes(a,e.inputs[0].dims.length),o=s,l=e.inputs[0],d=po(o,e.inputs[0].dims.length);d.length>0&&(l=e.compute(Le(e.inputs[0],d),{inputs:[0],outputs:[-1]})[0],o=so(o.length,l.dims.length));let[c,h]=oo(l.dims,o),f=c;n.keepDims&&(f=uo(c,s)),e.compute(co(t,n.cacheKey,[l],i,e.inputs[0].dataType,f,h),{inputs:[l]})},ho=(e,t)=>{He(e,"ReduceMeanShared",t,"mean")},fo=(e,t)=>{He(e,"ReduceL1Shared",t,"l1")},mo=(e,t)=>{He(e,"ReduceL2Shared",t,"l2")},go=(e,t)=>{He(e,"ReduceLogSumExpShared",t,"logSumExp")},yo=(e,t)=>{He(e,"ReduceMaxShared",t,"max")},_o=(e,t)=>{He(e,"ReduceMinShared",t,"min")},wo=(e,t)=>{He(e,"ReduceProdShared",t,"prod")},bo=(e,t)=>{He(e,"ReduceSumShared",t,"sum")},$o=(e,t)=>{He(e,"ReduceSumSquareShared",t,"sumSquare")},vo=(e,t)=>{He(e,"ReduceLogSumShared",t,"logSum")}}),je,xo,Dr,Ji,Ke,So,ko,To,Io,Eo,Co,zo,Ao,Oo,Bo,Ze,Mo,Ro,No,Do,Uo,Po,Lo,qo,Wo,Vo,en=U(()=>{"use strict";ee(),re(),be(),ie(),Jm(),je=e=>{if(!e||e.length===0||e.length>2)throw new Error("Reduce op requires 1 or 2 inputs.");if(e.length===2&&e[1].dims.length!==1)throw new Error("Invalid axes input dims.")},xo=e=>["","",`var value = ${e.getByIndices("input_indices")};`,""],Dr=(e,t,r,i,n,a,s=!1,o=!1)=>{let l=[],d=r[0].dims,c=d.length,h=B.normalizeAxes(n,c),f=!o&&h.length===0;d.forEach(($,k)=>{f||h.indexOf(k)>=0?s&&l.push(1):l.push($)});let _=l.length,g=B.size(l);return{name:e,shaderCache:t,getShaderSource:$=>{let k=[],b=R("_A",r[0].dataType,c),w=K("output",a,_),v=i(b,w,h),T=v[2];for(let I=0,E=0;I<c;I++)f||h.indexOf(I)>=0?(s&&E++,T=`for(var j${I}: u32 = 0; j${I} < ${d[I]}; j${I}++) {
                  ${v[2].includes("last_index")?`let last_index = j${I};`:""}
                  ${b.indicesSet("input_indices",I,`j${I}`)}
                  ${T}
                }`):(k.push(`${b.indicesSet("input_indices",I,w.indicesGet("output_indices",E))};`),E++);return`

        ${$.registerUniform("output_size","u32").declareVariables(b,w)}

        ${$.mainStart()}
          ${$.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
          var input_indices: ${b.type.indices};
          let output_indices = ${w.offsetToIndices("global_idx")};

          ${k.join(`
`)}
          ${v[0]}       // init ops for reduce max/min
          ${v[1]}
          ${T}
          ${v[3]}
          ${v.length===4?w.setByOffset("global_idx","value"):v.slice(4).join(`
`)}
        }`},getRunData:()=>({outputs:[{dims:l,dataType:a}],dispatchGroup:{x:Math.ceil(g/64)},programUniforms:[{type:12,data:g},...X(d,l)]})}},Ji=(e,t)=>{let r=[];return e[1].dims[0]>0&&e[1].getBigInt64Array().forEach(i=>r.push(Number(i))),fe({axes:r,keepDims:t.keepDims,noopWithEmptyAxes:t.noopWithEmptyAxes})},Ke=(e,t,r,i)=>{let n=e.inputs,a=n.length===1?r:Ji(n,r);e.compute(Dr(t,{hint:a.cacheKey,inputDependencies:["rank"]},[n[0]],a.noopWithEmptyAxes&&a.axes.length===0?xo:i,a.axes,n[0].dataType,a.keepDims,a.noopWithEmptyAxes),{inputs:[0]})},So=(e,t)=>{je(e.inputs),Ke(e,"ReduceLogSum",t,(r,i)=>[`var value = ${i.type.storage}(0);`,"",`value += ${r.getByIndices("input_indices")};`,"value = log(value);"])},ko=(e,t)=>{je(e.inputs),Ke(e,"ReduceL1",t,(r,i)=>[`var value = ${i.type.storage}(0);`,"",`value += abs(${r.getByIndices("input_indices")});`,""])},To=(e,t)=>{je(e.inputs),Ke(e,"ReduceL2",t,(r,i)=>[`var t = ${i.type.value}(0); var value = ${i.type.value}(0);`,"",`t = ${r.getByIndices("input_indices")}; value += (t * t);`,"value = sqrt(value);"])},Io=(e,t)=>{je(e.inputs),Ke(e,"ReduceLogSumExp",t,(r,i)=>[`var value = ${i.type.storage}(0);`,"",`value += exp(${r.getByIndices("input_indices")});`,"value = log(value);"])},Eo=(e,t)=>{je(e.inputs),Ke(e,"ReduceMax",t,(r,i,n)=>{let a=[];for(let s=0;s<r.rank;s++)(n.indexOf(s)>=0||n.length===0)&&a.push(r.indicesSet("input_indices",s,0));return[`${a.join(`
`)}`,`var value = ${r.getByIndices("input_indices")};`,`value = max(value, ${r.getByIndices("input_indices")});`,""]})},Co=(e,t)=>{je(e.inputs),Ke(e,"ReduceMean",t,(r,i,n)=>{let a=1;for(let s=0;s<r.rank;s++)(n.indexOf(s)>=0||n.length===0)&&(a*=e.inputs[0].dims[s]);return["var sum = f32(0);","",`sum += f32(${r.getByIndices("input_indices")});`,`let value = ${i.type.value}(sum / ${a});`]})},zo=(e,t)=>{je(e.inputs),Ke(e,"ReduceMin",t,(r,i,n)=>{let a=[];for(let s=0;s<r.rank;s++)(n.indexOf(s)>=0||n.length===0)&&a.push(`input_indices[${s}] = 0;`);return[`${a.join(`
`)}`,`var value = ${r.getByIndices("input_indices")};`,`value = min(value, ${r.getByIndices("input_indices")});`,""]})},Ao=(e,t)=>{je(e.inputs),Ke(e,"ReduceProd",t,(r,i)=>[`var value = ${i.type.storage}(1);`,"",`value *= ${r.getByIndices("input_indices")};`,""])},Oo=(e,t)=>{je(e.inputs),Ke(e,"ReduceSum",t,(r,i)=>[`var value = ${i.type.storage}(0);`,"",`value += ${r.getByIndices("input_indices")};`,""])},Bo=(e,t)=>{je(e.inputs),Ke(e,"ReduceSumSquare",t,(r,i)=>[`var t = ${i.type.value}(0); var value = ${i.type.value}(0);`,"",`t = ${r.getByIndices("input_indices")}; value += t * t;`,""])},Ze=(e,t,r)=>{if(t.length===0)return r;let i=1,n=1;for(let a=0;a<t.length;a++)t.indexOf(a)===-1?i*=e[a]:n*=e[a];return n<32&&i>1024},Mo=(e,t)=>{Ze(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Co(e,t):ho(e,t)},Ro=(e,t)=>{Ze(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?ko(e,t):fo(e,t)},No=(e,t)=>{Ze(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?To(e,t):mo(e,t)},Do=(e,t)=>{Ze(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Io(e,t):go(e,t)},Uo=(e,t)=>{Ze(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Eo(e,t):yo(e,t)},Po=(e,t)=>{Ze(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?zo(e,t):_o(e,t)},Lo=(e,t)=>{Ze(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Ao(e,t):wo(e,t)},qo=(e,t)=>{Ze(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Oo(e,t):bo(e,t)},Wo=(e,t)=>{Ze(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Bo(e,t):$o(e,t)},Vo=(e,t)=>{Ze(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?So(e,t):vo(e,t)}}),tn,Go,Fo,rn,eg=U(()=>{"use strict";ee(),be(),en(),tn=e=>{if(!e||e.length===0||e.length>2)throw new Error("ArgMinMaxOp op requires 1 or 2 inputs.");if(e[0].dataType!==1)throw new Error("Invalid input type.")},Go=(e,t)=>{tn(e.inputs);let r=(i,n,a)=>{let s=[];for(let o=0;o<i.rank;o++)(a.indexOf(o)>=0||a.length===0)&&s.push(`input_indices[${o}] = 0;`);return[`${s.join(`
`)}`,`var value = ${i.getByIndices("input_indices")};
var best_index : i32 = 0;`,`if (${i.getByIndices("input_indices")} ${t.selectLastIndex>0?"<=":"<"} value) {
         value = ${i.getByIndices("input_indices")};
         best_index = i32(last_index);
       }`,"",n.setByOffset("global_idx","best_index")]};e.compute(Dr("ArgMin",{hint:t.cacheKey,inputDependencies:["rank"]},[e.inputs[0]],r,[t.axis],7,t.keepDims),{inputs:[0]})},Fo=(e,t)=>{tn(e.inputs);let r=(i,n,a)=>{let s=[];for(let o=0;o<i.rank;o++)(a.indexOf(o)>=0||a.length===0)&&s.push(`input_indices[${o}] = 0;`);return[`${s.join(`
`)}`,`var value = ${i.getByIndices("input_indices")};
var best_index : i32 = 0;`,`if (${i.getByIndices("input_indices")} ${t.selectLastIndex>0?">=":">"} value) {
         value = ${i.getByIndices("input_indices")};
         best_index = i32(last_index);
       }`,"",n.setByOffset("global_idx","best_index")]};e.compute(Dr("argMax",{hint:t.cacheKey,inputDependencies:["rank"]},[e.inputs[0]],r,[t.axis],7,t.keepDims),{inputs:[0]})},rn=e=>fe(e)}),Ho,Ur,jo,Ko,Zo,sr,Qo,Xo,nn=U(()=>{"use strict";ee(),re(),Hi(),ie(),Ho=(e,t)=>{let r=e[0],i=e[1],n=e[2],a=e[3],s=e[4],o=e[5];if(s&&o)throw new Error("Attention cannot have both past and attention_bias");if(r.dims.length!==3)throw new Error('Input "input" must have 3 dimensions');let l=r.dims[0],d=r.dims[1],c=r.dims[2];if(n.dims.length!==1)throw new Error('Input "bias" is expected to have 1 dimensions');if(i.dims.length!==2)throw new Error('Input "weights" is expected to have 2 dimensions');if(i.dims[0]!==c)throw new Error("Input 1 dimension 0 should have same length as dimension 2 of input 0");if(n.dims[0]!==i.dims[1])throw new Error('Input "bias" dimension 0 should have same length as dimension 1 of input "weights"');let h=n.dims[0]/3,f=h,_=f;if(t.qkvHiddenSizes.length>0){if(t.qkvHiddenSizes.length!==3)throw new Error("qkv_hidden_sizes attribute should have 3 elements");for(let v of t.qkvHiddenSizes)if(v%t.numHeads!==0)throw new Error("qkv_hidden_sizes should be divisible by num_heads");h=t.qkvHiddenSizes[0],f=t.qkvHiddenSizes[1],_=t.qkvHiddenSizes[2]}let g=d;if(h!==f)throw new Error("qkv_hidden_sizes first element should be same as the second");if(n.dims[0]!==h+f+_)throw new Error('Input "bias" dimension 0 should have same length as sum of Q/K/V hidden sizes');let $=0;if(s){if(f!==_)throw new Error('Input "past" expect k_hidden_size == v_hidden_size');if(s.dims.length!==5)throw new Error('Input "past" must have 5 dimensions');if(s.dims[0]!==2)throw new Error('Input "past" first dimension must be 2');if(s.dims[1]!==l)throw new Error('Input "past" second dimension must be batch_size');if(s.dims[2]!==t.numHeads)throw new Error('Input "past" third dimension must be num_heads');if(s.dims[4]!==f/t.numHeads)throw new Error('Input "past" fifth dimension must be k_hidden_size / num_heads');t.pastPresentShareBuffer||($=s.dims[3])}let k=g+$,b=-1,w=0;if(a)throw new Error("Mask not supported");if(s)throw new Error("past is not supported");if(o){if(o.dims.length!==4)throw new Error('Input "attention_bias" must have 4 dimensions');if(o.dims[0]!==l||o.dims[1]!==t.numHeads||o.dims[2]!==d||o.dims[3]!==k)throw new Error('Expect "attention_bias" shape (batch_size, num_heads, sequence_length, total_sequence_length)')}return{batchSize:l,sequenceLength:d,pastSequenceLength:$,kvSequenceLength:g,totalSequenceLength:k,maxSequenceLength:b,inputHiddenSize:c,hiddenSize:h,vHiddenSize:_,headSize:Math.floor(h/t.numHeads),vHeadSize:Math.floor(_/t.numHeads),numHeads:t.numHeads,isUnidirectional:!1,pastPresentShareBuffer:!1,maskFilterValue:t.maskFilterValue,maskType:w,scale:t.scale,broadcastResPosBias:!1,passPastInKv:!1,qkvFormat:1}},Ur=(e,t,r)=>t&&e?`
      let total_sequence_length_input = u32(${t.getByOffset("0")});
      let present_sequence_length = max(total_sequence_length_input, uniforms.past_sequence_length);
      let is_subsequent_prompt: bool = sequence_length > 1 && sequence_length != total_sequence_length_input;
      let is_first_prompt: bool = is_subsequent_prompt == false && sequence_length == total_sequence_length_input;
      total_sequence_length = u32(${e?.getByOffset("batchIdx")}) + 1;
      var past_sequence_length: u32 = 0;
      if (is_first_prompt == false) {
        past_sequence_length = total_sequence_length - sequence_length;
      }
       `:`
    ${r?"let past_sequence_length = uniforms.past_sequence_length":""};
    let present_sequence_length = total_sequence_length;
    `,jo=(e,t,r,i,n,a,s,o)=>{let l=$e(s?1:a),d=64,c=a/l;c<d&&(d=32);let h=Math.ceil(a/l/d),f=[{type:12,data:t},{type:12,data:r},{type:12,data:i},{type:12,data:n},{type:12,data:c},{type:12,data:h}],_=Ee(e.dataType,l),g=Ce(1,l),$=["type"];s&&$.push("type"),o&&$.push("type");let k=b=>{let w=K("x",e.dataType,e.dims,l),v=[w],T=s?R("seq_lens",s.dataType,s.dims):void 0;T&&v.push(T);let I=o?R("total_sequence_length_input",o.dataType,o.dims):void 0;I&&v.push(I);let E=Ce(e.dataType),z=[{name:"batch_size",type:"u32"},{name:"num_heads",type:"u32"},{name:"past_sequence_length",type:"u32"},{name:"sequence_length",type:"u32"},{name:"total_sequence_length",type:"u32"},{name:"elements_per_thread",type:"u32"}];return`
  var<workgroup> thread_max: array<f32, ${d}>;
  var<workgroup> thread_sum: array<f32, ${d}>;
  ${b.registerUniforms(z).declareVariables(...v)}
  ${b.mainStart([d,1,1])}
    let batchIdx = workgroup_id.z / uniforms.num_heads;
    let headIdx = workgroup_id.z % uniforms.num_heads;
    let sequence_length = uniforms.sequence_length;
    var total_sequence_length = uniforms.total_sequence_length;
    ${Ur(T,I,!1)}
    let local_offset = local_idx * uniforms.elements_per_thread;
    let offset = (global_idx / ${d}) * uniforms.total_sequence_length + local_offset;
    let seq_causal_length = ${s?"u32(past_sequence_length + workgroup_id.y + 1)":"total_sequence_length"};
    var thread_max_vector = ${g}(-3.4028234663852886e+38f);
    for (var i: u32 = 0; i < uniforms.elements_per_thread && i + local_offset < seq_causal_length; i++) {
      thread_max_vector = max(${g}(x[offset + i]), thread_max_vector);
    }
    thread_max[local_idx] = ${(()=>{switch(l){case 1:return"thread_max_vector";case 2:return"max(thread_max_vector.x, thread_max_vector.y)";case 4:return"max(max(thread_max_vector.x, thread_max_vector.y), max(thread_max_vector.z, thread_max_vector.w))";default:throw new Error(`Unsupported components: ${l}`)}})()};
    workgroupBarrier();

    var max_value =  f32(-3.4028234663852886e+38f);
    for (var i = 0u; i < ${d}; i++) {
      max_value = max(thread_max[i], max_value);
    }

    var sum_vector = ${g}(0);
    for (var i: u32 = 0; i < uniforms.elements_per_thread && i + local_offset < seq_causal_length; i++) {
      sum_vector += exp(${g}(x[offset + i]) - max_value);
    }
    thread_sum[local_idx] = ${(()=>{switch(l){case 1:return"sum_vector";case 2:return"sum_vector.x + sum_vector.y";case 4:return"sum_vector.x + sum_vector.y + sum_vector.z + sum_vector.w";default:throw new Error(`Unsupported components: ${l}`)}})()};
    workgroupBarrier();

    var sum: f32 = 0;
    for (var i = 0u; i < ${d}; i++) {
      sum += thread_sum[i];
    }

    if (sum == 0) {
      for (var i: u32 = 0; i < uniforms.elements_per_thread && i + local_offset < seq_causal_length; i++) {
        x[offset + i] = ${w.type.value}(${E}(1.0) / ${E}(seq_causal_length));
      }
    } else {
      for (var i: u32 = 0; i < uniforms.elements_per_thread && i + local_offset < seq_causal_length; i++) {
        var f32input = ${g}(x[offset + i]);
        x[offset + i] = ${w.type.value}(exp(f32input - max_value) / sum);
      }
    }
      ${s?`
        for (var total_seq_id: u32 = seq_causal_length; total_seq_id + local_offset < uniforms.total_sequence_length; total_seq_id++) {
          x[offset + total_seq_id] = ${w.type.value}(${E}(0));
        }`:""};
  }`};return{name:"AttentionProbsSoftmax",shaderCache:{hint:`${d};${_};${l}`,inputDependencies:$},getShaderSource:k,getRunData:()=>({outputs:[],dispatchGroup:{x:1,y:n,z:t*r},programUniforms:f})}},Ko=(e,t,r,i,n,a,s,o,l)=>{let d=s+a.kvSequenceLength,c=[a.batchSize,a.numHeads,a.sequenceLength,d],h=e>1&&i,f=a.kvNumHeads?a.kvNumHeads:a.numHeads,_=h?[a.batchSize,f,d,a.headSize]:void 0,g=a.nReps?a.nReps:1,$=a.scale===0?1/Math.sqrt(a.headSize):a.scale,k=$e(a.headSize),b=a.headSize/k,w=12,v={x:Math.ceil(d/w),y:Math.ceil(a.sequenceLength/w),z:a.batchSize*a.numHeads},T=[{type:12,data:a.sequenceLength},{type:12,data:b},{type:12,data:d},{type:12,data:a.numHeads},{type:12,data:a.headSize},{type:1,data:$},{type:12,data:s},{type:12,data:a.kvSequenceLength},{type:12,data:g}],I=h&&i&&B.size(i.dims)>0,E=["type","type"];I&&E.push("type"),n&&E.push("type"),o&&E.push("type"),l&&E.push("type");let z=[{dims:c,dataType:t.dataType,gpuDataType:0}];h&&z.push({dims:_,dataType:t.dataType,gpuDataType:0});let x=N=>{let D=R("q",t.dataType,t.dims,k),H=R("key",r.dataType,r.dims,k),Z=[D,H];if(I){let ne=R("past_key",i.dataType,i.dims,k);Z.push(ne)}n&&Z.push(R("attention_bias",n.dataType,n.dims));let J=o?R("seq_lens",o.dataType,o.dims):void 0;J&&Z.push(J);let O=l?R("total_sequence_length_input",l.dataType,l.dims):void 0;O&&Z.push(O);let W=K("output",t.dataType,c),Y=[W];h&&Y.push(K("present_key",t.dataType,_,k));let L=Ce(1,k),se=[{name:"M",type:"u32"},{name:"K",type:"u32"},{name:"N",type:"u32"},{name:"num_heads",type:"u32"},{name:"head_size",type:"u32"},{name:"alpha",type:"f32"},{name:"past_sequence_length",type:"u32"},{name:"kv_sequence_length",type:"u32"},{name:"n_reps",type:"u32"}];return`
  const TILE_SIZE = ${w}u;

  var<workgroup> tileQ: array<${D.type.storage}, ${w*w}>;
  var<workgroup> tileK: array<${D.type.storage}, ${w*w}>;
  ${N.registerUniforms(se).declareVariables(...Z,...Y)}
  ${N.mainStart([w,w,1])}
    // x holds the N and y holds the M
    let headIdx = workgroup_id.z % uniforms.num_heads;
    let kvHeadIdx = ${g===1?"headIdx":"headIdx / uniforms.n_reps"};
    let kv_num_heads = ${g===1?"uniforms.num_heads":"uniforms.num_heads / uniforms.n_reps"};
    let batchIdx = workgroup_id.z / uniforms.num_heads;
    let m = workgroup_id.y * TILE_SIZE;
    let n = workgroup_id.x * TILE_SIZE;
    let sequence_length = uniforms.M;
    var total_sequence_length = uniforms.N;
    ${Ur(J,O,!0)}
    let absKvHeadIdx = batchIdx * kv_num_heads + kvHeadIdx;
    let qOffset = workgroup_id.z * uniforms.M * uniforms.K + m * uniforms.K;
    ${I&&h?"let pastKeyOffset = absKvHeadIdx * uniforms.past_sequence_length * uniforms.K;":""};
    let kOffset = absKvHeadIdx * uniforms.kv_sequence_length * uniforms.K;
    ${h?"let presentKeyOffset = absKvHeadIdx * uniforms.N * uniforms.K;":""}
    var value = ${L}(0);
    for (var w: u32 = 0u; w < uniforms.K; w += TILE_SIZE) {
      if (global_id.y < uniforms.M && w + local_id.x < uniforms.K) {
        tileQ[TILE_SIZE * local_id.y + local_id.x] = q[qOffset + local_id.y * uniforms.K + w + local_id.x];
      }
      if (n + local_id.y < uniforms.N && w + local_id.x < uniforms.K) {
        var idx = TILE_SIZE * local_id.y + local_id.x;
      ${I&&h?`
              if (n + local_id.y < past_sequence_length) {
                tileK[idx] = past_key[pastKeyOffset + (n + local_id.y) * uniforms.K + w + local_id.x];
              } else if (n + local_id.y - past_sequence_length < uniforms.kv_sequence_length) {
                tileK[idx] = key[kOffset + (n + local_id.y - past_sequence_length) * uniforms.K + w + local_id.x];
              }`:`
          if (n + local_id.y < uniforms.kv_sequence_length) {
            tileK[idx] = key[kOffset + (n + local_id.y) * uniforms.K + w + local_id.x];
          }`}
      ${h?`if (n + local_id.y < present_sequence_length) {
        present_key[presentKeyOffset + (n + local_id.y) * uniforms.K + w + local_id.x] = tileK[idx];
      }`:""}
      }
      workgroupBarrier();

      for (var k: u32 = 0u; k < TILE_SIZE && w+k < uniforms.K; k++) {
          value += ${L}(tileQ[TILE_SIZE * local_id.y + k] * tileK[TILE_SIZE * local_id.x + k]);
      }

      workgroupBarrier();
    }

    if (global_id.y < uniforms.M && global_id.x < total_sequence_length) {
      let headOffset = workgroup_id.z * uniforms.M * uniforms.N;
      let outputIdx = headOffset + global_id.y * uniforms.N + global_id.x;
      var sum: f32 = ${(()=>{switch(k){case 1:return"value";case 2:return"value.x + value.y";case 4:return"value.x + value.y + value.z + value.w";default:throw new Error(`Unsupported components: ${k}`)}})()};
        output[outputIdx] = ${W.type.value} (sum * uniforms.alpha) + ${n?"attention_bias[outputIdx]":"0.0"};
    }
  }`};return{name:"AttentionProbs",shaderCache:{hint:`${k};${n!==void 0};${i!==void 0};${e}`,inputDependencies:E},getRunData:()=>({outputs:z,dispatchGroup:v,programUniforms:T}),getShaderSource:x}},Zo=(e,t,r,i,n,a,s=void 0,o=void 0)=>{let l=a+n.kvSequenceLength,d=n.nReps?n.nReps:1,c=n.vHiddenSize*d,h=e>1&&i,f=n.kvNumHeads?n.kvNumHeads:n.numHeads,_=h?[n.batchSize,f,l,n.headSize]:void 0,g=[n.batchSize,n.sequenceLength,c],$=12,k={x:Math.ceil(n.vHeadSize/$),y:Math.ceil(n.sequenceLength/$),z:n.batchSize*n.numHeads},b=[{type:12,data:n.sequenceLength},{type:12,data:l},{type:12,data:n.vHeadSize},{type:12,data:n.numHeads},{type:12,data:n.headSize},{type:12,data:c},{type:12,data:a},{type:12,data:n.kvSequenceLength},{type:12,data:d}],w=h&&i&&B.size(i.dims)>0,v=["type","type"];w&&v.push("type"),s&&v.push("type"),o&&v.push("type");let T=[{dims:g,dataType:t.dataType,gpuDataType:0}];h&&T.push({dims:_,dataType:t.dataType,gpuDataType:0});let I=E=>{let z=R("probs",t.dataType,t.dims),x=R("v",r.dataType,r.dims),N=[z,x];w&&N.push(R("past_value",i.dataType,i.dims));let D=s?R("seq_lens",s.dataType,s.dims):void 0;s&&N.push(D);let H=o?R("total_sequence_length_input",o.dataType,o.dims):void 0;o&&N.push(H);let Z=[K("output",t.dataType,g)];h&&Z.push(K("present_value",t.dataType,_));let J=[{name:"M",type:"u32"},{name:"K",type:"u32"},{name:"N",type:"u32"},{name:"num_heads",type:"u32"},{name:"head_size",type:"u32"},{name:"v_hidden_size",type:"u32"},{name:"past_sequence_length",type:"u32"},{name:"kv_sequence_length",type:"u32"},{name:"n_reps",type:"u32"}];return`
  const TILE_SIZE = ${$}u;
  var<workgroup> tileQ: array<${z.type.value}, ${$*$}>;
  var<workgroup> tileV: array<${z.type.value}, ${$*$}>;
  ${E.registerUniforms(J).declareVariables(...N,...Z)}
  ${E.mainStart([$,$,1])}
   let headIdx = workgroup_id.z % uniforms.num_heads;
   let batchIdx = workgroup_id.z / uniforms.num_heads;
   let kvHeadIdx = ${d===1?"headIdx":"headIdx / uniforms.n_reps"};
   let kv_num_heads = ${d===1?"uniforms.num_heads":"uniforms.num_heads / uniforms.n_reps"};
   let m = global_id.y;
   let n = global_id.x;
   let sequence_length = uniforms.M;
   var total_sequence_length = uniforms.K;
   ${Ur(D,H,!0)}
   let offsetA = workgroup_id.z * uniforms.M * uniforms.K + m * uniforms.K;
   let absKvHeadIdx = batchIdx * kv_num_heads + kvHeadIdx; // kvHeadIdx is relative to the batch
   ${w&&h?"let pastValueOffset = absKvHeadIdx * uniforms.N * uniforms.past_sequence_length + n;":""};
   let vOffset = absKvHeadIdx * uniforms.N * uniforms.kv_sequence_length + n;
   ${h?"let presentValueOffset = absKvHeadIdx * uniforms.N * uniforms.K + n;":""}
   var value = ${z.type.storage}(0);
   for (var w: u32 = 0u; w < uniforms.K; w += TILE_SIZE) {
      if (m < uniforms.M && w + local_id.x < uniforms.K) {
        tileQ[TILE_SIZE * local_id.y + local_id.x] = probs[offsetA + w + local_id.x];
      }
      if (n < uniforms.N && w + local_id.y < uniforms.K) {
        var idx = TILE_SIZE * local_id.y + local_id.x;
        ${w&&h?`
        if (w + local_id.y < past_sequence_length) {
          tileV[idx] = past_value[pastValueOffset + (w + local_id.y) * uniforms.N];
        } else if (w + local_id.y - past_sequence_length < uniforms.kv_sequence_length) {
          tileV[idx] = v[vOffset + (w + local_id.y - past_sequence_length) * uniforms.N];
        }
      `:`
            if (w + local_id.y < uniforms.kv_sequence_length) {
              tileV[idx] = v[vOffset + (w + local_id.y) * uniforms.N];
            }`}
        ${h?`
            if (w + local_id.y < present_sequence_length) {
          present_value[presentValueOffset + (w + local_id.y) * uniforms.N] = tileV[idx];
        }`:""}
      }
     workgroupBarrier();
     for (var k: u32 = 0u; k < TILE_SIZE && w+k < total_sequence_length; k++) {
       value += tileQ[TILE_SIZE * local_id.y + k] * tileV[TILE_SIZE * k + local_id.x];
     }
     workgroupBarrier();
   }

   // we need to transpose output from BNSH_v to BSND_v
   if (m < uniforms.M && n < uniforms.N) {
     let outputIdx = batchIdx * uniforms.M * uniforms.v_hidden_size + m * uniforms.v_hidden_size
       + headIdx * uniforms.N + n;
     output[outputIdx] = value;
   }
  }`};return{name:"AttentionScore",shaderCache:{hint:`${i!==void 0};${e}`,inputDependencies:v},getRunData:()=>({outputs:T,dispatchGroup:k,programUniforms:b}),getShaderSource:I}},sr=(e,t,r,i,n,a,s,o,l,d,c=void 0,h=void 0)=>{let f=Math.min(e.outputCount,1+(s?1:0)+(o?1:0)),_=f>1?s:void 0,g=f>1?o:void 0,$=f>1?d.pastSequenceLength:0,k=$+d.kvSequenceLength,b=l&&B.size(l.dims)>0?l:void 0,w=[t,r];_&&B.size(_.dims)>0&&w.push(_),b&&w.push(b),c&&w.push(c),h&&w.push(h);let v=e.compute(Ko(f,t,r,_,b,d,$,c,h),{inputs:w,outputs:f>1?[-1,1]:[-1]})[0];e.compute(jo(v,d.batchSize,d.numHeads,$,d.sequenceLength,k,c,h),{inputs:c&&h?[v,c,h]:[v],outputs:[]});let T=[v,i];g&&B.size(g.dims)>0&&T.push(g),c&&T.push(c),h&&T.push(h),e.compute(Zo(f,v,i,g,d,$,c,h),{inputs:T,outputs:f>1?[0,2]:[0]})},Qo=(e,t)=>{let r=[t.batchSize,t.numHeads,t.sequenceLength,t.headSize],i=t.sequenceLength,n=t.inputHiddenSize,a=t.headSize,s=12,o={x:Math.ceil(t.headSize/s),y:Math.ceil(t.sequenceLength/s),z:t.batchSize*t.numHeads},l=[e.inputs[0],e.inputs[1],e.inputs[2]],d=[{type:12,data:i},{type:12,data:n},{type:12,data:a},{type:12,data:t.numHeads},{type:12,data:t.headSize},{type:12,data:t.hiddenSize},{type:12,data:t.hiddenSize+t.hiddenSize+t.vHiddenSize}],c=h=>{let f=K("output_q",l[0].dataType,r),_=K("output_k",l[0].dataType,r),g=K("output_v",l[0].dataType,r),$=R("input",l[0].dataType,l[0].dims),k=R("weight",l[1].dataType,l[1].dims),b=R("bias",l[2].dataType,l[2].dims),w=$.type.storage,v=[{name:"M",type:"u32"},{name:"K",type:"u32"},{name:"N",type:"u32"},{name:"num_heads",type:"u32"},{name:"head_size",type:"u32"},{name:"hidden_size",type:"u32"},{name:"ldb",type:"u32"}];return`
  const TILE_SIZE = ${s}u;
  var<workgroup> tileInput: array<${w}, ${s*s}>;
  var<workgroup> tileWeightQ: array<${w}, ${s*s}>;
  var<workgroup> tileWeightK: array<${w}, ${s*s}>;
  var<workgroup> tileWeightV: array<${w}, ${s*s}>;
  ${h.registerUniforms(v).declareVariables($,k,b,f,_,g)}
  ${h.mainStart([s,s,1])}
    let batchIndex = workgroup_id.z / uniforms.num_heads;
    let headNumber = workgroup_id.z % uniforms.num_heads;
    let m = global_id.y;
    let n = global_id.x;

    let inputOffset = batchIndex * (uniforms.M * uniforms.K) + m * uniforms.K;
    let biasOffsetQ = headNumber * uniforms.head_size;
    let biasOffsetK = uniforms.hidden_size + biasOffsetQ;
    let biasOffsetV = uniforms.hidden_size + biasOffsetK;

    var valueQ = ${w}(0);
    var valueK = ${w}(0);
    var valueV = ${w}(0);
    for (var w: u32 = 0u; w < uniforms.K; w += TILE_SIZE) {
      if (m < uniforms.M && w + local_id.x < uniforms.K) {
        tileInput[TILE_SIZE * local_id.y + local_id.x] = input[inputOffset + w + local_id.x];
      }
      if (n < uniforms.N && w + local_id.y < uniforms.K) {
        let offset = n + (w + local_id.y) * uniforms.ldb;
        tileWeightQ[TILE_SIZE * local_id.y + local_id.x] = weight[biasOffsetQ + offset];
        tileWeightK[TILE_SIZE * local_id.y + local_id.x] = weight[biasOffsetK + offset];
        tileWeightV[TILE_SIZE * local_id.y + local_id.x] = weight[biasOffsetV + offset];
      }
      workgroupBarrier();
      for (var k: u32 = 0u; k<TILE_SIZE && w+k < uniforms.K; k++) {
        let inputTileOffset = TILE_SIZE * local_id.y + k;
        let weightTileOffset = TILE_SIZE * k + local_id.x;
        valueQ += tileInput[inputTileOffset] * tileWeightQ[weightTileOffset];
        valueK += tileInput[inputTileOffset] * tileWeightK[weightTileOffset];
        valueV += tileInput[inputTileOffset] * tileWeightV[weightTileOffset];
      }

      workgroupBarrier();
    }

    let headOffset = (m * uniforms.N + n) % uniforms.head_size;
    valueQ += bias[headOffset + biasOffsetQ];
    valueK += bias[headOffset + biasOffsetK];
    valueV += bias[headOffset + biasOffsetV];

    let offset = workgroup_id.z * uniforms.M * uniforms.N;
    if (m < uniforms.M && n < uniforms.N) {
      let outputIdx = offset + m * uniforms.N + n;
      output_q[outputIdx] = valueQ;
      output_k[outputIdx] = valueK;
      output_v[outputIdx] = valueV;
    }
  }`};return e.compute({name:"AttentionPrepare",shaderCache:{inputDependencies:["type","type","type"]},getRunData:()=>({outputs:[{dims:r,dataType:e.inputs[0].dataType,gpuDataType:0},{dims:r,dataType:e.inputs[0].dataType,gpuDataType:0},{dims:r,dataType:e.inputs[0].dataType,gpuDataType:0}],dispatchGroup:o,programUniforms:d}),getShaderSource:c},{inputs:l,outputs:[-1,-1,-1]})},Xo=(e,t)=>{let r=Ho(e.inputs,t),[i,n,a]=Qo(e,r);return sr(e,i,n,a,e.inputs[4],void 0,void 0,void 0,e.inputs[5],r)}}),Yo,Jo,eu,tu,tg=U(()=>{"use strict";Ue(),ee(),re(),be(),ie(),Yo=(e,t)=>{if(!e||e.length!==5)throw new Error("BatchNormalization requires 5 inputs");let r=(i,n,a)=>{let s=n.length;if(s!==i.length)throw new Error(`${a}: num dimensions != ${s}`);n.forEach((o,l)=>{if(o!==i[l])throw new Error(`${a}: dim[${l}] do not match`)})};if(e[0].dims.length>1){let i=t.format==="NHWC"?t.spatial?e[0].dims.slice(-1):e[0].dims.slice(-1).concat(e[0].dims.slice(1,e[0].dims.length-1)):e[0].dims.slice(1,t.spatial?2:void 0);r(e[1].dims,i,"Invalid input scale"),r(e[2].dims,i,"Invalid input B"),r(e[3].dims,i,"Invalid input mean"),r(e[4].dims,i,"Invalid input var")}else r(e[1].dims,[1],"Invalid input scale"),r(e[2].dims,[1],"Invalid input B"),r(e[3].dims,[1],"Invalid input mean"),r(e[4].dims,[1],"Invalid input var")},Jo=(e,t)=>{let{epsilon:r,spatial:i,format:n}=t,a=e[0].dims,s=i?$e(a[a.length-1]):1,o=n==="NHWC"&&a.length>1?s:1,l=B.size(a)/s,d=i,c=d?a.length:a,h=R("x",e[0].dataType,e[0].dims,s),f=R("scale",e[1].dataType,e[1].dims,o),_=R("bias",e[2].dataType,e[2].dims,o),g=R("inputMean",e[3].dataType,e[3].dims,o),$=R("inputVar",e[4].dataType,e[4].dims,o),k=K("y",e[0].dataType,c,s),b=()=>{let v="";if(i)v=`let cOffset = ${a.length===1?"0u":n==="NHWC"?`outputIndices[${a.length-1}] / ${s}`:"outputIndices[1]"};`;else if(n==="NCHW")v=`
            ${k.indicesSet("outputIndices","0","0")}
            let cOffset = ${k.indicesToOffset("outputIndices")};`;else{v=`var cIndices = ${f.type.indices}(0);
                       cIndices[0] = outputIndices[${a.length-1}];`;for(let T=1;T<f.rank;T++)v+=`cIndices[${T}] = outputIndices[${T}];`;v+=`let cOffset = ${f.indicesToOffset("cIndices")};`}return v},w=v=>`
  const epsilon = ${r};
  ${v.registerUniform("outputSize","u32").declareVariables(h,f,_,g,$,k)}
  ${v.mainStart()}
  ${v.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
    var outputIndices = ${k.offsetToIndices(`global_idx * ${s}`)};
    ${b()}
    let scale = ${f.getByOffset("cOffset")};
    let bias = ${_.getByOffset("cOffset")};
    let inputMean = ${g.getByOffset("cOffset")};
    let inputVar = ${$.getByOffset("cOffset")};
    let x = ${h.getByOffset("global_idx")};
    let value = (x - inputMean) * inverseSqrt(inputVar + epsilon) * scale + bias;
    ${k.setByOffset("global_idx","value")}
  }`;return{name:"BatchNormalization",shaderCache:{hint:`${t.epsilon}_${t.format}_${i}_${s}`,inputDependencies:d?["rank","type","type","type","type"]:void 0},getShaderSource:w,getRunData:()=>({outputs:[{dims:e[0].dims,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(l/64)},programUniforms:d?[{type:12,data:l},...X(a)]:[{type:12,data:l}]})}},eu=e=>fe(e),tu=(e,t)=>{let{inputs:r,outputCount:i}=e,n=eu({...t,outputCount:i});if(ye.webgpu.validateInputContent&&Yo(r,n),t.trainingMode)throw new Error("BatchNormalization trainingMode is not supported yet.");e.compute(Jo(r,n))}}),ru,iu,nu,rg=U(()=>{"use strict";re(),ie(),ru=e=>{if(e[0].dims.length!==3)throw new Error("input should have 3 dimensions");if(![320,640,1280].includes(e[0].dims[2]))throw new Error("number of channels should be 320, 640 or 1280");if(e[1].dims.length!==1)throw new Error("bias is expected to have 1 dimensions");if(e[0].dims[2]!==e[1].dims[0])throw new Error("last dimension of input and bias are not the same")},iu=e=>{let t=e[0].dims,r=e[0].dims[2],i=B.size(t)/4,n=e[0].dataType,a=R("input",n,t,4),s=R("bias",n,[r],4),o=R("residual",n,t,4),l=K("output",n,t,4);return{name:"BiasAdd",getRunData:()=>({outputs:[{dims:t,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(i/64)}}),getShaderSource:d=>`
  const channels = ${r}u / 4;
  ${d.declareVariables(a,s,o,l)}

  ${d.mainStart()}
    ${d.guardAgainstOutOfBoundsWorkgroupSizes(i)}
    let value = ${a.getByOffset("global_idx")}
      + ${s.getByOffset("global_idx % channels")} + ${o.getByOffset("global_idx")};
    ${l.setByOffset("global_idx","value")}
  }`}},nu=e=>{ru(e.inputs),e.compute(iu(e.inputs))}}),au,ce,su,ou,uu,lu,du,pu,cu,hu,fu,mu,gu,yu,_u,wu,or,bu,Pr,$u,vu,xu,Su,ku,Tu,Iu,Eu,Cu,zu,Au,Ou,Bu,Mu,Ru,Nu,Du,an,Uu,sn,on,Pu,Lu,qu,Wu,Vu,Gu,un=U(()=>{"use strict";ee(),re(),be(),ie(),au=(e,t,r,i,n,a,s)=>{let o=Math.ceil(t/4),l="";typeof n=="string"?l=`${n}(a)`:l=n("a");let d=R("inputData",r,[o],4),c=K("outputData",i,[o],4),h=[{name:"vec_size",type:"u32"}];return s&&h.push(...s),`
      ${e.registerUniforms(h).declareVariables(d,c)}

  ${a??""}

  ${e.mainStart()}
    ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.vec_size")}

    let a = ${d.getByOffset("global_idx")};
    ${c.setByOffset("global_idx",l)}
  }`},ce=(e,t,r,i,n,a=e.dataType,s,o)=>{let l=[{type:12,data:Math.ceil(B.size(e.dims)/4)}];return s&&l.push(...s),{name:t,shaderCache:{hint:n,inputDependencies:["type"]},getShaderSource:d=>au(d,B.size(e.dims),e.dataType,a,r,i,o),getRunData:d=>({outputs:[{dims:e.dims,dataType:a}],dispatchGroup:{x:Math.ceil(B.size(d[0].dims)/64/4)},programUniforms:l})}},su=e=>{e.compute(ce(e.inputs[0],"Abs","abs"))},ou=e=>{e.compute(ce(e.inputs[0],"Acos","acos"))},uu=e=>{e.compute(ce(e.inputs[0],"Acosh","acosh"))},lu=e=>{e.compute(ce(e.inputs[0],"Asin","asin"))},du=e=>{e.compute(ce(e.inputs[0],"Asinh","asinh"))},pu=e=>{e.compute(ce(e.inputs[0],"Atan","atan"))},cu=e=>{e.compute(ce(e.inputs[0],"Atanh","atanh"))},hu=e=>fe(e),fu=(e,t)=>{let r;switch(t.to){case 10:r="vec4<f16>";break;case 1:r="vec4<f32>";break;case 12:r="vec4<u32>";break;case 6:r="vec4<i32>";break;case 9:r="vec4<bool>";break;default:throw new RangeError(`not supported type (specified in attribute 'to' from 'Cast' operator): ${t.to}`)}e.compute(ce(e.inputs[0],"Cast",r,void 0,t.cacheKey,t.to))},mu=e=>{let t,r,i=e.length>=2&&e[1].data!==0,n=e.length>=3&&e[2].data!==0;switch(e[0].dataType){case 1:t=i?e[1].getFloat32Array()[0]:-34028234663852886e22,r=n?e[2].getFloat32Array()[0]:34028234663852886e22;break;case 10:t=i?e[1].getUint16Array()[0]:64511,r=n?e[2].getUint16Array()[0]:31743;break;default:throw new Error("Unsupport data type")}return fe({min:t,max:r})},gu=(e,t)=>{let r=t||mu(e.inputs),i=Ce(e.inputs[0].dataType);e.compute(ce(e.inputs[0],"Clip",n=>`clamp(${n}, vec4<${i}>(uniforms.min), vec4<${i}>(uniforms.max))`,void 0,r.cacheKey,void 0,[{type:e.inputs[0].dataType,data:r.min},{type:e.inputs[0].dataType,data:r.max}],[{name:"min",type:i},{name:"max",type:i}]),{inputs:[0]})},yu=e=>{e.compute(ce(e.inputs[0],"Ceil","ceil"))},_u=e=>{e.compute(ce(e.inputs[0],"Cos","cos"))},wu=e=>{e.compute(ce(e.inputs[0],"Cosh","cosh"))},or=e=>fe(e),bu=(e,t)=>{let r=Ce(e.inputs[0].dataType);e.compute(ce(e.inputs[0],"Elu",i=>`elu_vf32(${i})`,`
  const elu_alpha_ = ${r}(${t.alpha});

  fn elu_f32(a: ${r}) -> ${r} {
  return select((exp(a) - 1.0) * elu_alpha_, a, a >= 0.0);
  }

  fn elu_vf32(v: vec4<${r}>) -> vec4<${r}> {
  return vec4(elu_f32(v.x), elu_f32(v.y), elu_f32(v.z), elu_f32(v.w));
  }`,t.cacheKey))},Pr=(e="f32")=>`
const r0: ${e} = 0.3275911;
const r1: ${e} = 0.254829592;
const r2: ${e} = -0.284496736;
const r3: ${e} = 1.421413741;
const r4: ${e} = -1.453152027;
const r5: ${e} = 1.061405429;

fn erf_vf32(v: vec4<${e}>) -> vec4<${e}> {
  let absv = abs(v);
  let x = 1.0 / (1.0 + r0 * absv);
  return sign(v) * (1.0 - ((((r5 * x + r4) * x + r3) * x + r2) * x + r1) * x * exp(-absv * absv));
}`,$u=e=>{let t=Ce(e.inputs[0].dataType);e.compute(ce(e.inputs[0],"Erf",r=>`erf_vf32(${r})`,Pr(t)))},vu=e=>{e.compute(ce(e.inputs[0],"Exp","exp"))},xu=e=>{e.compute(ce(e.inputs[0],"Floor","floor"))},Su=e=>{let t=Ce(e.inputs[0].dataType);e.compute(ce(e.inputs[0],"Gelu",r=>`0.5 * ${r} * (1.0 + erf_vf32(${r} * 0.7071067811865475))`,Pr(t)))},ku=(e,t)=>{let r=Ce(e.inputs[0].dataType);e.compute(ce(e.inputs[0],"LeakyRelu",i=>`select(leaky_relu_alpha_ * ${i}, ${i}, ${i} >= vec4<${r}>(0.0))`,`const leaky_relu_alpha_ = ${r}(${t.alpha});`,t.cacheKey))},Tu=e=>{e.compute(ce(e.inputs[0],"Not",t=>`!${t}`))},Iu=e=>{e.compute(ce(e.inputs[0],"Neg",t=>`-${t}`))},Eu=e=>{e.compute(ce(e.inputs[0],"Reciprocal",t=>`1.0/${t}`))},Cu=e=>{let t=Ce(e.inputs[0].dataType);e.compute(ce(e.inputs[0],"Relu",r=>`select(vec4<${t}>(0.0), ${r}, ${r} > vec4<${t}>(0.0))`))},zu=e=>{e.compute(ce(e.inputs[0],"Sigmoid",t=>`(1.0 / (1.0 + exp(-${t})))`))},Au=e=>fe(e),Ou=(e,t)=>{let r=Ce(e.inputs[0].dataType);e.compute(ce(e.inputs[0],"HardSigmoid",i=>`max(vec4<${r}>(0.0), min(vec4<${r}>(1.0), ${t.alpha} * ${i} + vec4<${r}>(${t.beta})))`,void 0,t.cacheKey))},Bu=e=>{let t=Ce(e.inputs[0].dataType);e.compute(ce(e.inputs[0],"HardSwish",r=>`${r} * max(vec4<${t}>(0.0), min(vec4<${t}>(1.0), vec4<${t}>(${t}(1.0 / 6.0)) * ${r} + vec4<${t}>(0.5)))`))},Mu=e=>{e.compute(ce(e.inputs[0],"Sin","sin"))},Ru=e=>{e.compute(ce(e.inputs[0],"Sinh","sinh"))},Nu=e=>{e.compute(ce(e.inputs[0],"Sqrt","sqrt"))},Du=e=>{e.compute(ce(e.inputs[0],"Tan","tan"))},an=e=>`sign(${e}) * (1 - exp(-2 * abs(${e}))) / (1 + exp(-2 * abs(${e})))`,Uu=e=>{e.compute(ce(e.inputs[0],"Tanh",an))},sn=(e="f32")=>`
const fast_gelu_a: ${e} = 0.5;
const fast_gelu_b: ${e} = 0.7978845608028654;
const fast_gelu_c: ${e} = 0.035677408136300125;

fn tanh_v(v: vec4<${e}>) -> vec4<${e}> {
  return ${an("v")};
}
`,on=e=>`(fast_gelu_a + fast_gelu_a * tanh_v(${e} * (fast_gelu_c * ${e} * ${e} + fast_gelu_b))) * ${e}`,Pu=e=>{let t=Ce(e.inputs[0].dataType);e.compute(ce(e.inputs[0],"FastGelu",on,sn(t),void 0,e.inputs[0].dataType))},Lu=(e,t)=>{let r=Ce(e.inputs[0].dataType);return e.compute(ce(e.inputs[0],"ThresholdedRelu",i=>`select(vec4<${r}>(0.0), ${i}, ${i} > thresholded_relu_alpha_)`,`const thresholded_relu_alpha_ = vec4<${r}>(${t.alpha});`,t.cacheKey)),0},qu=e=>{e.compute(ce(e.inputs[0],"Log","log"))},Wu=(e,t)=>`
const alpha = vec4<${e}>(${t});
const one = ${e}(1.0);
const zero = ${e}(0.0);

fn quick_gelu_impl(x: vec4<${e}>) -> vec4<${e}> {
  let v = x *alpha;
  var x1 : vec4<${e}>;
  for (var i = 0; i < 4; i = i + 1) {
    if (v[i] >= zero) {
      x1[i] = one / (one + exp(-v[i]));
    } else {
      x1[i] = one - one / (one + exp(v[i]));
    }
  }
  return x * x1;
}
`,Vu=e=>`quick_gelu_impl(${e})`,Gu=(e,t)=>{let r=Ce(e.inputs[0].dataType);e.compute(ce(e.inputs[0],"QuickGelu",Vu,Wu(r,t.alpha),t.cacheKey,e.inputs[0].dataType))}}),Fu,Hu,ju,ig=U(()=>{"use strict";re(),ie(),un(),Fu=e=>{if(e[0].dims.length!==3)throw new Error("input should have 3 dimensions");if(![2560,5120,10240].includes(e[0].dims[2]))throw new Error("hidden state should be 2560, 5120 or 10240");if(e[1].dims.length!==1)throw new Error("bias is expected to have 1 dimensions");if(e[0].dims[2]!==e[1].dims[0])throw new Error("last dimension of input and bias are not the same")},Hu=e=>{let t=e[0].dims.slice();t[2]=t[2]/2;let r=R("input",e[0].dataType,e[0].dims,4),i=R("bias",e[0].dataType,[e[0].dims[2]],4),n=K("output",e[0].dataType,t,4),a=B.size(t)/4,s=Ee(e[0].dataType);return{name:"BiasSplitGelu",getRunData:()=>({outputs:[{dims:t,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(a/64)}}),getShaderSource:o=>`
  const M_SQRT2 = sqrt(2.0);
  const halfChannels = ${e[0].dims[2]/4/2}u;

  ${o.declareVariables(r,i,n)}

  ${Pr(s)}

  ${o.mainStart()}
    ${o.guardAgainstOutOfBoundsWorkgroupSizes(a)}
    let biasIdx = global_idx % halfChannels;
    let batchIndex = global_idx / halfChannels;
    let inputOffset = biasIdx + batchIndex * halfChannels * 2;
    let valueLeft = input[inputOffset] + bias[biasIdx];
    let valueRight = input[inputOffset + halfChannels] + bias[biasIdx + halfChannels];
    let geluRight = valueRight * 0.5 * (erf_vf32(valueRight / M_SQRT2) + 1);

    ${n.setByOffset("global_idx","valueLeft * geluRight")}
  }`}},ju=e=>{Fu(e.inputs),e.compute(Hu(e.inputs))}}),Ku,Zu,Qe,Qu,Xu,Yu,Ju,el,tl,rl,il,nl,al,ng=U(()=>{"use strict";ee(),re(),ie(),Ku=(e,t,r,i,n,a,s,o,l,d,c,h)=>{let f,_;typeof o=="string"?f=_=(w,v)=>`${o}((${w}),(${v}))`:typeof o=="function"?f=_=o:(f=o.scalar,_=o.vector);let g=K("outputData",c,i.length,4),$=R("aData",l,t.length,4),k=R("bData",d,r.length,4),b;if(n)if(a){let w=B.size(t)===1,v=B.size(r)===1,T=t.length>0&&t[t.length-1]%4===0,I=r.length>0&&r[r.length-1]%4===0;w||v?b=g.setByOffset("global_idx",_(w?`${$.type.value}(${$.getByOffset("0")}.x)`:$.getByOffset("global_idx"),v?`${k.type.value}(${k.getByOffset("0")}.x)`:k.getByOffset("global_idx"))):b=`
            let outputIndices = ${g.offsetToIndices("global_idx * 4u")};
            let offsetA = ${$.broadcastedIndicesToOffset("outputIndices",g)};
            let offsetB = ${k.broadcastedIndicesToOffset("outputIndices",g)};
            ${g.setByOffset("global_idx",_(s||T?$.getByOffset("offsetA / 4u"):`${$.type.value}(${$.getByOffset("offsetA / 4u")}[offsetA % 4u])`,s||I?k.getByOffset("offsetB / 4u"):`${k.type.value}(${k.getByOffset("offsetB / 4u")}[offsetB % 4u])`))}
          `}else b=g.setByOffset("global_idx",_($.getByOffset("global_idx"),k.getByOffset("global_idx")));else{if(!a)throw new Error("no necessary to use scalar implementation for element-wise binary op implementation.");let w=(v,T,I="")=>{let E=`aData[indexA${T}][componentA${T}]`,z=`bData[indexB${T}][componentB${T}]`;return`
            let outputIndices${T} = ${g.offsetToIndices(`global_idx * 4u + ${T}u`)};
            let offsetA${T} = ${$.broadcastedIndicesToOffset(`outputIndices${T}`,g)};
            let offsetB${T} = ${k.broadcastedIndicesToOffset(`outputIndices${T}`,g)};
            let indexA${T} = offsetA${T} / 4u;
            let indexB${T} = offsetB${T} / 4u;
            let componentA${T} = offsetA${T} % 4u;
            let componentB${T} = offsetB${T} % 4u;
            ${v}[${T}] = ${I}(${f(E,z)});
          `};c===9?b=`
            var data = vec4<u32>(0);
            ${w("data",0,"u32")}
            ${w("data",1,"u32")}
            ${w("data",2,"u32")}
            ${w("data",3,"u32")}
            outputData[global_idx] = dot(vec4<u32>(0x1, 0x100, 0x10000, 0x1000000), vec4<u32>(data));`:b=`
            ${w("outputData[global_idx]",0)}
            ${w("outputData[global_idx]",1)}
            ${w("outputData[global_idx]",2)}
            ${w("outputData[global_idx]",3)}
          `}return`
        ${e.registerUniform("vec_size","u32").declareVariables($,k,g)}

        ${h??""}

        ${e.mainStart()}
        ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.vec_size")}
        ${b}
      }`},Zu=(e,t,r,i,n,a,s=r.dataType)=>{let o=r.dims.map(Number),l=i.dims.map(Number),d=!B.areEqual(o,l),c=o,h=B.size(o),f=!1,_=!1,g=[d];if(d){let $=jt.calcShape(o,l,!1);if(!$)throw new Error("Can't perform binary op on the given tensors");c=$.slice(),h=B.size(c);let k=B.size(o)===1,b=B.size(l)===1,w=o.length>0&&o[o.length-1]%4===0,v=l.length>0&&l[l.length-1]%4===0;g.push(k),g.push(b),g.push(w),g.push(v);let T=1;for(let I=1;I<c.length;I++){let E=o[o.length-I],z=l[l.length-I];if(E===z)T*=E;else break}T%4===0?(_=!0,f=!0):(k||b||w||v)&&(f=!0)}else f=!0;return g.push(f),{name:e,shaderCache:{hint:t+g.map($=>$.toString()).join("_"),inputDependencies:["rank","rank"]},getShaderSource:$=>Ku($,o,l,c,f,d,_,n,r.dataType,i.dataType,s,a),getRunData:()=>({outputs:[{dims:c,dataType:s}],dispatchGroup:{x:Math.ceil(h/64/4)},programUniforms:[{type:12,data:Math.ceil(B.size(c)/4)},...X(o,l,c)]})}},Qe=(e,t,r,i,n,a)=>{e.compute(Zu(t,n??"",e.inputs[0],e.inputs[1],r,i,a))},Qu=e=>{Qe(e,"Add",(t,r)=>`${t}+${r}`)},Xu=e=>{Qe(e,"Div",(t,r)=>`${t}/${r}`)},Yu=e=>{Qe(e,"Equal",{scalar:(t,r)=>`u32(${t}==${r})`,vector:(t,r)=>`vec4<u32>(${t}==${r})`},void 0,void 0,9)},Ju=e=>{Qe(e,"Mul",(t,r)=>`${t}*${r}`)},el=e=>{let t=R("input",e.inputs[0].dataType,e.inputs[0].dims).type.value;Qe(e,"Pow",{scalar:(r,i)=>`pow_custom(${r},${i})`,vector:(r,i)=>`pow_vector_custom(${r},${i})`},`
    fn pow_custom(a : ${t}, b : ${t}) -> ${t} {
      if (b == ${t}(0.0)) {
        return ${t}(1.0);
      } else if (a < ${t}(0.0) && f32(b) != floor(f32(b))) {
        return ${t}(pow(f32(a), f32(b))); // NaN
      }
      return select(sign(a), ${t}(1.0), round(f32(abs(b) % ${t}(2.0))) != 1.0) * ${t}(${t==="i32"?"round":""}(pow(f32(abs(a)), f32(b))));
    }
    fn pow_vector_custom(a : vec4<${t}>, b : vec4<${t}>) -> vec4<${t}> {
      // TODO: implement vectorized pow
      return vec4<${t}>(pow_custom(a.x, b.x), pow_custom(a.y, b.y), pow_custom(a.z, b.z), pow_custom(a.w, b.w));
    }
      `)},tl=e=>{Qe(e,"Sub",(t,r)=>`${t}-${r}`)},rl=e=>{Qe(e,"Greater",{scalar:(t,r)=>`u32(${t}>${r})`,vector:(t,r)=>`vec4<u32>(${t}>${r})`},void 0,void 0,9)},il=e=>{Qe(e,"Less",{scalar:(t,r)=>`u32(${t}<${r})`,vector:(t,r)=>`vec4<u32>(${t}<${r})`},void 0,void 0,9)},nl=e=>{Qe(e,"GreaterOrEqual",{scalar:(t,r)=>`u32(${t}>=${r})`,vector:(t,r)=>`vec4<u32>(${t}>=${r})`},void 0,void 0,9)},al=e=>{Qe(e,"LessOrEqual",{scalar:(t,r)=>`u32(${t}<=${r})`,vector:(t,r)=>`vec4<u32>(${t}<=${r})`},void 0,void 0,9)}}),sl,ol,ul,ll,ag=U(()=>{"use strict";ee(),re(),be(),ie(),sl=(e,t)=>{if(!e||e.length<1)throw new Error("too few inputs");let r=0,i=e[r],n=i.dataType,a=i.dims.length;e.forEach((s,o)=>{if(o!==r){if(s.dataType!==n)throw new Error("input tensors should be one type");if(s.dims.length!==a)throw new Error("input tensors should have the same shape");s.dims.forEach((l,d)=>{if(d!==t&&l!==i.dims[d])throw new Error("non concat dimensions must match")})}})},ol=(e,t,r,i,n=0)=>{let a=e.reduce((b,w)=>b+B.size(w.dims),0),s=new Array(e.length),o=new Array(e.length),l=new Array(e.length),d=0,c=n,h=[],f=[],_=[{type:12,data:a}];for(let b=0;b<e.length;++b)s[b]=d,o[b]=c,d+=B.size(e[b].dims),c+=e[b].dims[t],f.push(e[b].dims.length),l[b]=R(`input${b}`,i,f[b]),h.push("rank"),_.push({type:12,data:s[b]}),_.push({type:12,data:o[b]});for(let b=0;b<e.length;++b)_.push(...X(e[b].dims));_.push(...X(r));let g=K("output",i,r.length),$=l.map((b,w)=>{let v=`
        let inputOffset = ${`global_idx - uniforms.inputOffset${w}`};
        var outputIndices = ${b.offsetToIndices("inputOffset")};
        ${g.indicesGet("outputIndices",t)} += uniforms.outputAxisOffset${w};
        ${g.setByIndices("outputIndices",b.getByOffset("inputOffset"))}`;return e.length===1?v:w===0?`if (inputIndex == 0u) {${v}}`:w===e.length-1?`else {${v}}`:`else if (inputIndex == ${w}u) {${v}}`}).join(`
`),k=b=>`

  ${(()=>{b.registerUniform("outputSize","u32");for(let w=0;w<e.length;w++)b.registerUniform(`inputOffset${w}`,"u32"),b.registerUniform(`outputAxisOffset${w}`,"u32");return b.declareVariables(...l,g)})()}

  fn calculateInputIndex(global_idx: u32) -> u32 {
    ${l.slice(1).map((w,v)=>`if (global_idx < uniforms.inputOffset${v+1}) {
      return ${v}u;
    }`).join(`
`)}
    return ${e.length-1}u;
  }

  ${b.mainStart()}
    ${b.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}

    let inputIndex = calculateInputIndex(global_idx);
    ${$}
  }`;return{name:"Concat",shaderCache:{hint:`${t}`,inputDependencies:h},getRunData:()=>({outputs:[{dims:r,dataType:i}],dispatchGroup:{x:Math.ceil(a/64)},programUniforms:_}),getShaderSource:k}},ul=(e,t)=>{let r=e.inputs,i=r[0].dims,n=B.normalizeAxis(t.axis,i.length);sl(r,n);let a=i.slice();a[n]=r.reduce((d,c)=>d+(c.dims.length>n?c.dims[n]:0),0);let s=r.filter(d=>B.size(d.dims)>0);if(s.length===0){e.output(0,a);return}let o=e.deviceLimits.maxStorageBuffersPerShaderStage-1,l=0;for(let d=0;d<s.length;d+=o){let c=s.slice(d,d+o);e.compute(ol(c,n,a,r[0].dataType,l),{inputs:c,outputs:[0]}),l+=c.reduce((h,f)=>h+f.dims[n],0)}},ll=e=>fe({axis:e.axis})}),At,Ot,Bt,ln,Mt=U(()=>{"use strict";ee(),re(),At=(e,t,r="f32")=>{switch(e.activation){case"Relu":return`value = max(value, ${t}(0.0));`;case"Sigmoid":return`value = (${t}(1.0) / (${t}(1.0) + exp(-value)));`;case"Clip":return`value = clamp(value, ${t}(${r}(uniforms.clip_min)), ${t}(${r}(uniforms.clip_max)));`;case"HardSigmoid":return`value = max(${t}(0.0), min(${t}(1.0), ${r}(uniforms.alpha) * value + ${r}(uniforms.beta)));`;case"LeakyRelu":return`value = select(${r}(uniforms.alpha) * value, value, value >= ${t}(0.0));`;case"Tanh":return`let e2x = exp(-2.0 * abs(value));
              value = sign(value) * (1.0 - e2x) / (1.0 + e2x);
        `;case"":return"";default:throw new Error(`Unsupported activation ${e.activation}`)}},Ot=(e,t)=>{e.activation==="Clip"?t.push({type:1,data:e.clipMax},{type:1,data:e.clipMin}):e.activation==="HardSigmoid"?t.push({type:1,data:e.alpha},{type:1,data:e.beta}):e.activation==="LeakyRelu"&&t.push({type:1,data:e.alpha})},Bt=(e,t)=>{e.activation==="Clip"?t.push({name:"clip_max",type:"f32"},{name:"clip_min",type:"f32"}):e.activation==="HardSigmoid"?t.push({name:"alpha",type:"f32"},{name:"beta",type:"f32"}):e.activation==="LeakyRelu"&&t.push({name:"alpha",type:"f32"})},ln=e=>{let t=e?.activation||"";if(t==="HardSigmoid"){let[r,i]=e?.activation_params||[.2,.5];return{activation:t,alpha:r,beta:i}}else if(t==="Clip"){let[r,i]=e?.activation_params||[As,Os];return{activation:t,clipMax:i,clipMin:r}}else if(t==="LeakyRelu"){let[r]=e?.activation_params||[.01];return{activation:t,alpha:r}}return{activation:t}}}),Oe,dl,dn=U(()=>{"use strict";Oe=(e,t)=>{switch(e){case 1:return t;case 2:return`vec2<${t}>`;case 3:return`vec3<${t}>`;case 4:return`vec4<${t}>`;default:throw new Error(`${e}-component is not supported.`)}},dl=e=>`
      ${e?"value = value + getBiasByOutputCoords(coords);":""}
      `}),pl,sg=U(()=>{"use strict";pl=e=>`
fn getIndexFromCoords4D(coords : vec4<i32>, shape : vec4<i32>) -> i32 {
  return dot(coords, vec4<i32>(
      shape.y * shape.z * shape.w, shape.z * shape.w, shape.w, 1));
}
fn getOutputIndexFromCoords(coords : vec4<i32>) -> i32 {
  return dot(coords, vec4<i32>(
    i32(${e}.x), i32(${e}.y), i32(${e}.z), 1));
}
`}),ur,pn,cn=U(()=>{"use strict";ee(),re(),ie(),Mt(),ur=(e,t,r,i,n)=>{let a=i-r;return`
      ${Array.from({length:r}).map((s,o)=>`
      if (${Q(t.shape,o,t.rank)} != 1) {
        ${t.indicesSet(e,o,Q(n,o+a,i))}
      } else {
        ${t.indicesSet(e,o,0)}
      }`).join("")}
`},pn=(e,t,r,i,n=!1,a)=>{let s=e[0].dims,o=e[1].dims,l=s[s.length-2],d=o[o.length-1],c=s[s.length-1],h=$e(d),f=$e(c),_=$e(l),g=B.size(r)/h/_,$=e.length>2,k=i?i.slice(0,-2):r.slice(0,-2),b=[B.size(k),l,d],w=[{type:12,data:g},{type:12,data:l},{type:12,data:d},{type:12,data:c}];Ot(t,w),w.push(...X(k,s,o)),$&&w.push(...X(e[2].dims)),w.push(...X(b));let v=T=>{let I=Xi("batch_dims",e[0].dataType,k.length),E=R("a",e[0].dataType,s.length,f),z=R("b",e[1].dataType,o.length,h),x=K("output",e[0].dataType,b.length,h),N=Ee(x.type.tensor),D=At(t,x.type.value,N),H=[E,z],Z="";if($){let W=n?h:1;H.push(R("bias",e[2].dataType,e[2].dims.length,W)),Z=`${n?`value += bias[col / ${W}];`:`value += ${x.type.value}(bias[row + i]);`}`}let J=[{name:"output_size",type:"u32"},{name:"M",type:"u32"},{name:"N",type:"u32"},{name:"K",type:"u32"}];Bt(t,J);let O=()=>{let W=`var a_data: ${E.type.value};`;for(let Y=0;Y<f;Y++)W+=`
              let b_data${Y} = b[(b_offset + (k + ${Y}) * uniforms.N + col) / ${h}];`;for(let Y=0;Y<_;Y++){W+=`a_data = a[(a_offset + (row + ${Y}) * uniforms.K + k) / ${f}];`;for(let L=0;L<f;L++)W+=`
            values[${Y}] = fma(${z.type.value}(a_data${f===1?"":`[${L}]`}), b_data${L}, values[${Y}]);
`}return W};return`
  ${T.registerUniforms(J).registerInternalVariables(I).declareVariables(...H,x)}
  ${T.mainStart()}
    ${T.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let col = (global_idx % (uniforms.N / ${h})) * ${h};
    var index1 = global_idx / (uniforms.N / ${h});
    let stride1 = uniforms.M / ${_};
    let row = (index1 % stride1) * ${_};
    let batch = index1 / stride1;

    ${r.length===2?"":`let batch_indices = ${I.offsetToIndices("batch")};`}

    var a_indices: ${E.type.indices};
    ${ur("a_indices",E,E.rank-2,I.rank,"batch_indices")}
    ${E.indicesSet("a_indices",E.rank-2,0)}
    ${E.indicesSet("a_indices",E.rank-1,0)}
    let a_offset = ${E.indicesToOffset("a_indices")};

    var b_indices: ${z.type.indices};
    ${ur("b_indices",z,z.rank-2,I.rank,"batch_indices")}
    ${z.indicesSet("b_indices",z.rank-2,0)}
    ${z.indicesSet("b_indices",z.rank-1,0)}
    let b_offset = ${z.indicesToOffset("b_indices")};
    var values: array<${x.type.value}, ${_}>;
    for (var k: u32 = 0u; k < uniforms.K; k = k + ${f}) {
      ${O()}
    }
    for (var i = 0u; i < ${_}u; i++) {
      var value = values[i];
      ${Z}
      ${D}
      let cur_indices = ${x.type.indices}(batch, row + i, col);
      let offset = ${x.indicesToOffset("cur_indices")};
      ${x.setByOffset(`offset / ${h}`,"value")};
    }
  }
  `};return{name:"MatMulNaive",shaderCache:{hint:`${t.activation};${h};${f};${_};${n}`,inputDependencies:$?["rank","rank","rank"]:["rank","rank"]},getRunData:()=>({outputs:[{dims:a?a(r):r,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(g/64)},programUniforms:w}),getShaderSource:v}}}),cl,hl,hn,fn,fl,mn,ml,Lr,gn=U(()=>{"use strict";ee(),re(),ie(),Mt(),cn(),dn(),cl=(e,t)=>e?`
        mm_Asub[inputRow][inputCol] = mm_readA(batch,
          kStart + inputRow,
          globalRowStart / innerElementSize + inputCol${t?", batchIndices":""});
        `:`
        mm_Asub[inputRow][inputCol] = mm_readA(batch,
          globalRow + innerRow,
          kStart / innerElementSize + inputCol${t?", batchIndices":""});
        `,hl=(e,t)=>e?`
        let ACached0 = mm_Asub[k * innerElementSize][localRow];
        let ACached1 = mm_Asub[k * innerElementSize + 1][localRow];
        let ACached2 = mm_Asub[k * innerElementSize + 2][localRow];
        ${t===3?"":"let ACached3 = mm_Asub[k * innerElementSize + 3][localRow];"}
        for (var i = 0; i < rowPerThread; i = i + 1) {
          acc[i] = BCached0 * ACached0[i] + acc[i];
          acc[i] = BCached1 * ACached1[i] + acc[i];
          acc[i] = BCached2 * ACached2[i] + acc[i];
          ${t===3?"":"acc[i] = BCached3 * ACached3[i] + acc[i];"}
        }`:`
        for (var i = 0; i < rowPerThread; i = i + 1) {
          let ACached = mm_Asub[tileRow + i][k];
          acc[i] = BCached0 * ACached.x + acc[i];
          acc[i] = BCached1 * ACached.y + acc[i];
          acc[i] = BCached2 * ACached.z + acc[i];
          ${t===3?"":"acc[i] = BCached3 * ACached.w + acc[i];"}
        }`,hn=(e,t,r="f32",i,n=!1,a=32,s=!1,o=32)=>{let l=t[1]*e[1],d=t[0]*e[0],c=n?l:a,h=n?a:l,f=c/t[0],_=a/t[1];if(!((n&&f===4&&e[1]===4||!n&&(f===3||f===4))&&c%t[0]===0&&a%t[1]===0&&e[0]===4))throw new Error(`If transposeA ${n} is true, innerElementSize ${f} and workPerThread[1] ${e[1]} must be 4.
      Otherwise, innerElementSize ${f} must be 3 or 4.
  tileAWidth ${c} must be divisible by workgroupSize[0]${t[0]}. tileInner ${a} must be divisible by workgroupSize[1] ${t[1]}. colPerThread ${e[0]} must be 4.`);return`
var<workgroup> mm_Asub: array<array<vec${f}<${r}>, ${c/f}>, ${h}>;
var<workgroup> mm_Bsub: array<array<vec4<${r}>, ${d/e[0]}>, ${a}>;

const rowPerThread = ${e[1]};
const colPerThread = ${e[0]};
const innerElementSize = ${f};
const tileInner = ${a};

@compute @workgroup_size(${t[0]}, ${t[1]}, ${t[2]})
fn main(@builtin(local_invocation_id) localId : vec3<u32>,
        @builtin(global_invocation_id) globalId : vec3<u32>,
        @builtin(workgroup_id) workgroupId : vec3<u32>) {
  let localRow = i32(localId.y);
  let tileRow = localRow * rowPerThread;
  let tileCol = i32(localId.x);

  let globalRow =i32(globalId.y) * rowPerThread;
  let globalCol = i32(globalId.x);
  let batch = ${s?"0":"i32(globalId.z)"};
  ${i?`let batchIndices = ${i.offsetToIndices("u32(batch)")};`:""}
  let globalRowStart = i32(workgroupId.y) * ${l};

  let num_tiles = ${s?`${Math.ceil(o/a)}`:"(uniforms.dim_inner - 1) / tileInner + 1"};
  var kStart = ${s?`i32(globalId.z) * ${o}`:"0"};

  var acc: array<vec4<${r}>, rowPerThread>;

  // Loop over shared dimension.
  let tileRowB = localRow * ${_};
  for (var t = 0; t < num_tiles; t = t + 1) {
      // Load one tile of A into local memory.
      for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
          let inputRow = tileRow + innerRow;
          let inputCol = tileCol;
          ${cl(n,i)}
      }

      // Load one tile of B into local memory.
      for (var innerRow = 0; innerRow < ${_}; innerRow = innerRow + 1) {
          let inputRow = tileRowB + innerRow;
          let inputCol = tileCol;
          mm_Bsub[inputRow][inputCol] = mm_readB(batch, kStart + inputRow, globalCol${i?", batchIndices":""});
      }
      kStart = kStart + tileInner;
      workgroupBarrier();

      // Compute acc values for a single thread.
      for (var k = 0; k < tileInner / innerElementSize; k = k + 1) {
          let BCached0 = mm_Bsub[k * innerElementSize][tileCol];
          let BCached1 = mm_Bsub[k * innerElementSize + 1][tileCol];
          let BCached2 = mm_Bsub[k * innerElementSize + 2][tileCol];
          ${f===3?"":"let BCached3 = mm_Bsub[k * innerElementSize + 3][tileCol];"}

          ${hl(n,f)}
      }

      workgroupBarrier();
  }

  for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
      mm_write(batch, globalRow + innerRow, globalCol, acc[innerRow]);
  }
}`},fn=(e,t)=>e?`
            mm_Asub[inputRow][inputCol] = mm_readA(batch,
              kStart + inputRow,
              globalRowStart + inputCol${t?", batchIndices":""});
            `:`
            mm_Asub[inputRow][inputCol] = mm_readA(batch,
              globalRowStart + inputRow,
              kStart + inputCol${t?", batchIndices":""});
            `,fl=e=>e?"let ACached = mm_Asub[k][tileRow + innerRow];":"let ACached = mm_Asub[tileRow + innerRow][k];",mn=(e,t,r="f32",i,n=!1,a=32,s=!1,o=32,l=!1)=>{let d=e[1]*t[1],c=e[0]*t[0],h=n?d:a,f=n?a:d;if(!(f%t[1]===0&&h%t[0]===0&&a%t[1]===0))throw new Error(`tileAHight ${f} must be divisible by workgroupSize[1]${t[1]}, tileAWidth ${h} must be divisible by workgroupSize[0]${t[0]}, tileInner ${a} must be divisible by workgroupSize[1]${t[1]}`);let _=f/t[1],g=h/t[0],$=a/t[1],k=l?`
    let localRow = i32(localId.y);
    let localCol = i32(localId.x);
    let globalRowStart = i32(workgroupId.y) * ${d};
    let globalColStart = i32(workgroupId.x) * ${c};

    // Loop over shared dimension.
    for (var t = 0; t < num_tiles; t = t + 1) {
      // Load one tile of A into local memory.
      for (var inputRow = localRow; inputRow < ${f}; inputRow = inputRow + ${t[1]}) {
        for (var inputCol = localCol; inputCol < ${h}; inputCol = inputCol + ${t[0]}) {
          ${fn(n,i)}
        }
      }
      // Load one tile of B into local memory.
      for (var inputRow = localRow; inputRow < ${a}; inputRow = inputRow + ${t[1]}) {
            for (var inputCol = localCol; inputCol < ${c}; inputCol = inputCol + ${t[0]}) {
          mm_Bsub[inputRow][inputCol] = mm_readB(batch,
            kStart + inputRow,
            globalColStart + inputCol${i?", batchIndices":""});
        }
      }
      kStart = kStart + tileInner;
      workgroupBarrier();

      // Compute acc values for a single thread.
      var BCached : array<${r}, colPerThread>;
      for (var k = 0; k < tileInner; k = k + 1) {
        for (var inner = 0; inner < colPerThread; inner = inner + 1) {
          BCached[inner] = mm_Bsub[k][localCol + inner * ${t[0]}];
        }
        for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
          let ACached = ${n?`mm_Asub[k][localRow + innerRow * ${t[1]}];`:`mm_Asub[localRow + innerRow * ${t[1]}][k];`}
          for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
            acc[innerRow][innerCol] = acc[innerRow][innerCol] +
                ACached * BCached[innerCol];
          }
        }
      }
      workgroupBarrier();
    }
    for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
      let gRow = globalRowStart + localRow + innerRow * ${t[1]};
      for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
        let gCol = globalColStart + localCol + innerCol * ${t[0]};
        mm_write(batch, gRow, gCol, acc[innerRow][innerCol]);
      }
    }
    `:`
let tileRow = i32(localId.y) * rowPerThread;
let tileCol = i32(localId.x) * colPerThread;

let globalRow = i32(globalId.y) * rowPerThread;
let globalCol = i32(globalId.x) * colPerThread;
let globalRowStart = i32(workgroupId.y) * ${d};

let tileRowA = i32(localId.y) * ${_};
let tileColA = i32(localId.x) * ${g};
let tileRowB = i32(localId.y) * ${$};
// Loop over shared dimension.
for (var t = 0; t < num_tiles; t = t + 1) {
  // Load one tile of A into local memory.
  for (var innerRow = 0; innerRow < ${_}; innerRow = innerRow + 1) {
    for (var innerCol = 0; innerCol < ${g}; innerCol = innerCol + 1) {
      let inputRow = tileRowA + innerRow;
      let inputCol = tileColA + innerCol;
      ${fn(n,i)}
    }
  }

  // Load one tile of B into local memory.
  for (var innerRow = 0; innerRow < ${$}; innerRow = innerRow + 1) {
    for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
      let inputRow = tileRowB + innerRow;
      let inputCol = tileCol + innerCol;
      mm_Bsub[inputRow][inputCol] = mm_readB(batch,
        kStart + inputRow,
        globalCol + innerCol${i?", batchIndices":""});
    }
  }
  kStart = kStart + tileInner;
  workgroupBarrier();

  // Compute acc values for a single thread.
  var BCached : array<${r}, colPerThread>;
  for (var k = 0; k < tileInner; k = k + 1) {
    for (var inner = 0; inner < colPerThread; inner = inner + 1) {
      BCached[inner] = mm_Bsub[k][tileCol + inner];
    }

    for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
      ${fl(n)}
      for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
        acc[innerRow][innerCol] = acc[innerRow][innerCol] + ACached * BCached[innerCol];
      }
    }
  }

  workgroupBarrier();
}

for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
  for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
    mm_write(batch, globalRow + innerRow, globalCol + innerCol,
        acc[innerRow][innerCol]);
  }
}
`;return`
  var<workgroup> mm_Asub : array<array<${r}, ${h}>, ${f}>;
  var<workgroup> mm_Bsub : array<array<${r}, ${c}>, ${a}>;
  const rowPerThread = ${e[1]};
  const colPerThread = ${e[0]};
  const tileInner = ${a};

@compute @workgroup_size(${t[0]}, ${t[1]}, ${t[2]})
fn main(@builtin(local_invocation_id) localId : vec3<u32>,
        @builtin(global_invocation_id) globalId : vec3<u32>,
        @builtin(workgroup_id) workgroupId : vec3<u32>) {
    let batch = ${s?"0":"i32(globalId.z)"};
    ${i?`let batchIndices = ${i.offsetToIndices("u32(batch)")};`:""}
    let num_tiles = ${s?`${Math.ceil(o/a)}`:"(uniforms.dim_inner - 1) / tileInner + 1"};
    var kStart = ${s?`i32(globalId.z) * ${o}`:"0"};

    var acc : array<array<${r}, colPerThread>, rowPerThread>;
    ${k}
  }
`},ml=(e,t,r,i,n=!1)=>{let[a,s,o,l]=i,d=Ee(i[0].type.tensor);return`
    fn mm_readA(batch: i32, row: i32, colIn: i32, batchIndices: ${a.type.indices}) -> ${Oe(e,d)} {
      var value = ${Oe(e,d)}(0.0);
      let col = colIn * ${e};
      if(row < uniforms.dim_a_outer && col < uniforms.dim_inner)
      {
        var aIndices: ${s.type.indices};
        ${ur("aIndices",s,s.rank-2,a.rank,"batchIndices")}
        ${s.indicesSet("aIndices",s.rank-2,"u32(row)")}
        ${s.indicesSet("aIndices",s.rank-1,"u32(colIn)")}
        value = ${s.getByIndices("aIndices")};
      }
      return value;
    }

    fn mm_readB(batch: i32, row: i32, colIn: i32, batchIndices: ${a.type.indices}) -> ${Oe(e,d)} {
      var value = ${Oe(e,d)}(0.0);
      let col = colIn * ${e};
      if(row < uniforms.dim_inner && col < uniforms.dim_b_outer)
      {
        var bIndices: ${o.type.indices};
        ${ur("bIndices",o,o.rank-2,a.rank,"batchIndices")}
        ${o.indicesSet("bIndices",o.rank-2,"u32(row)")}
        ${o.indicesSet("bIndices",o.rank-1,"u32(colIn)")}
        value = ${o.getByIndices("bIndices")};
      }
      return value;
    }

    fn mm_write(batch: i32, row: i32, colIn: i32, valueIn: ${Oe(e,d)}) {
      let col = colIn * ${e};
      if (row < uniforms.dim_a_outer && col < uniforms.dim_b_outer) {
        var value = valueIn;
        let coords = vec3<i32>(batch, row, colIn);
        ${t?`value = value + ${n?"bias[colIn]":`${Oe(e,d)}(bias[row])`};`:""}
        ${r}
        ${l.setByIndices("vec3<u32>(coords)","value")}
      }
    }
    `},Lr=(e,t,r,i,n=!1,a)=>{let s=e[0].dims,o=e[1].dims,l=s.slice(0,-2),d=o.slice(0,-2),c=i?i.slice(0,-2):r.slice(0,-2),h=B.size(c),f=s[s.length-2],_=s[s.length-1],g=o[o.length-1],$=_%4===0&&g%4===0,k=f<=8?[4,1,1]:[4,4,1],b=[8,8,1],w=[Math.ceil(g/b[0]/k[0]),Math.ceil(f/b[1]/k[1]),Math.ceil(h/b[2]/k[2])],v=$?4:1,T=[...l,f,_/v],I=T.length,E=[...d,_,g/v],z=E.length,x=[h,f,g/v],N=[{type:6,data:f},{type:6,data:g},{type:6,data:_}];Ot(t,N),N.push(...X(c,T,E));let D=["rank","rank"],H=e.length>2;H&&(N.push(...X(e[2].dims)),D.push("rank")),N.push(...X(x));let Z=J=>{let O=c.length,W=Xi("batchDims",e[0].dataType,O,1),Y=Ee(e[0].dataType),L=R("a",e[0].dataType,I,v),se=R("b",e[1].dataType,z,v),ne=K("result",e[0].dataType,x.length,v),te=[L,se];if(H){let Se=n?v:1;te.push(R("bias",e[2].dataType,e[2].dims.length,Se))}let P=[{name:"dim_a_outer",type:"i32"},{name:"dim_b_outer",type:"i32"},{name:"dim_inner",type:"i32"}];Bt(t,P);let F=Ee(ne.type.tensor),j=At(t,ne.type.value,F),V=ml(v,H,j,[W,L,se,ne],n);return`
  ${J.registerUniforms(P).registerInternalVariables(W).declareVariables(...te,ne)}
  ${V}
  ${$?hn(k,b,Y,W):mn(k,b,Y,W)}
                   `};return{name:"MatMul",shaderCache:{hint:`${k};${t.activation};${$};${n}`,inputDependencies:D},getRunData:()=>({outputs:[{dims:a?a(r):r,dataType:e[0].dataType}],dispatchGroup:{x:w[0],y:w[1],z:w[2]},programUniforms:N}),getShaderSource:Z}}}),gl,yl,og=U(()=>{"use strict";ee(),ut(),ie(),Mt(),dn(),sg(),gn(),gl=(e,t,r,i,n=!1,a,s=4,o=4,l=4,d="f32")=>{let c=N=>{switch(N){case 1:return"resData = x[xIndex];";case 3:return`resData = vec3<${d}>(x[xIndex], x[xIndex + 1], x[xIndex + 2]);`;case 4:return"resData = x[xIndex / 4];";default:throw new Error(`innerElementSize ${N} is not supported.`)}},h=N=>{switch(N){case 1:return"return w[row * i32(uniforms.w_shape[3]) + colIn];";case 4:return"return w[row * i32(uniforms.w_shape[3]) / 4 + colIn];";default:throw new Error(`innerElementSize ${N} is not supported.`)}},f=e?`
    let coord = vec4<i32>(batch, xRow, xCol, xCh);
    `:`
    let coord = vec4<i32>(batch, xCh, xRow, xCol);
    `,_=e?`
    let coords = vec4<i32>(
      batch,
      row / outWidth,
      row % outWidth,
      col);
    `:`
    let coords = vec4<i32>(
      batch,
      row,
      col / outWidth,
      col % outWidth);
    `,g=e?"i32(uniforms.x_shape[1])":"i32(uniforms.x_shape[2])",$=e?"i32(uniforms.x_shape[2])":"i32(uniforms.x_shape[3])",k=e?"row":"col",b=e?"col":"row",w=`
    let inChannels = i32(uniforms.w_shape[2]);
    let outWidth = ${e?"i32(uniforms.result_shape[2])":"i32(uniforms.result_shape[3])"};
    let outRow = ${k} / outWidth;
    let outCol = ${k} % outWidth;

    let WRow = ${b} / (i32(uniforms.w_shape[1]) * inChannels);
    let WCol = ${b} / inChannels % i32(uniforms.w_shape[1]);
    let xRow = outRow * uniforms.stride[0] + uniforms.dilation[0] * WRow - uniforms.pad[0];
    let xCol = outCol * uniforms.stride[1] + uniforms.dilation[1] * WCol - uniforms.pad[1];
    let xCh = ${b} % inChannels;
    var resData = ${Oe(s,d)}(0.0);
    // The bounds checking is always needed since we use it to pad zero for
    // the 'same' padding type.
    if (xRow >= 0 && xRow < ${g} && xCol >= 0 && xCol < ${$}) {
      ${f}
      let xIndex = getIndexFromCoords4D(coord, vec4<i32>(uniforms.x_shape));
      ${c(s)}
    }
    return resData;`,v=e?t&&i?`
    let col = colIn * ${s};
    ${w}`:`
    let col = colIn * ${s};
    if (row < uniforms.dim_a_outer && col < uniforms.dim_inner) {
      ${w}
    }
    return ${Oe(s,d)}(0.0);`:i&&r?`
    let col = colIn * ${s};
    ${w}`:`
    let col = colIn * ${s};
    if (row < uniforms.dim_inner && col < uniforms.dim_b_outer) {
      ${w}
    }
    return ${Oe(s,d)}(0.0);`,T=e?i&&r?h(o):`
    let col = colIn * ${o};
    if (row < uniforms.dim_inner && col < uniforms.dim_b_outer) {
      ${h(o)}
    }
    return ${Oe(o,d)}(0.0);`:`
    let col = colIn * ${o};
    if (row < uniforms.dim_inner && col < uniforms.dim_a_outer) {
      ${h(o)}
    }
    return ${Oe(o,d)}(0.0);`,I=Oe(l,d),E=Oe(e?s:o,d),z=Oe(e?o:s,d),x=At(a,I,d);return`
    fn mm_readA(batch: i32, row : i32, colIn : i32) -> ${E} {
      ${e?v:T}
    }

    fn mm_readB(batch: i32, row : i32, colIn : i32) -> ${z} {
      ${e?T:v}
    }

    fn mm_write(batch: i32, row : i32, colIn : i32, valueIn : ${I}) {
      let col = colIn * ${l};
      if (row < uniforms.dim_a_outer && col < uniforms.dim_b_outer)
      {
      var value = valueIn;
      let outWidth = ${e?"i32(uniforms.result_shape[2])":"i32(uniforms.result_shape[3])"};
      ${_}
      ${dl(n)}
      ${x}
      setOutputAtCoords(coords[0], coords[1], coords[2], coords[3], value);
      }
    }`},yl=(e,t,r,i,n,a,s,o,l)=>{let d=t.format==="NHWC",c=d?e[0].dims[3]:e[0].dims[1],h=r[0],f=d?r[2]:r[3],_=d?r[1]:r[2],g=d?r[3]:r[1],$=d&&(c%4===0||c%3===0)&&g%4===0,k=d?g:f*_,b=d?f*_:g,w=[8,8,1],v=i<=8?[4,1,1]:[4,4,1],T=[Math.ceil(k/w[0]/v[0]),Math.ceil(b/w[1]/v[1]),Math.ceil(h/w[2]/v[2])];de("verbose",()=>`[conv2d_mm_webgpu] dispatch = ${T}`);let I=$?d&&c%4!==0?3:4:1,E=w[1]*v[1],z=w[0]*v[0],x=Math.max(w[0]*I,w[1]),N=i%E===0,D=n%z===0,H=a%x===0,Z=$?[I,4,4]:[1,1,1],J=[{type:6,data:i},{type:6,data:n},{type:6,data:a},{type:6,data:[t.pads[0],t.pads[1]]},{type:6,data:t.strides},{type:6,data:t.dilations}];Ot(t,J),J.push(...X(e[0].dims,e[1].dims));let O=["rank","rank"];s&&(J.push(...X(e[2].dims)),O.push("rank")),J.push(...X(r));let W=Y=>{let L=[{name:"dim_a_outer",type:"i32"},{name:"dim_b_outer",type:"i32"},{name:"dim_inner",type:"i32"},{name:"pad",type:"i32",length:2},{name:"stride",type:"i32",length:2},{name:"dilation",type:"i32",length:2}];Bt(t,L);let se=$?4:1,ne=Ee(e[0].dataType),te=`
      fn setOutputAtIndex(flatIndex : i32, value : ${$?`vec4<${ne}>`:ne}) {
        result[flatIndex] = ${$?`vec4<${ne}>`:ne}(value);
      }
      fn setOutputAtCoords(d0 : i32, d1 : i32, d2 : i32, d3 : i32, value : ${$?`vec4<${ne}>`:ne}) {
        let flatIndex = getOutputIndexFromCoords(vec4<i32>(d0, d1, d2, d3));
        setOutputAtIndex(flatIndex ${$?"/ 4":""}, value);
      }`,P=R("x",e[0].dataType,e[0].dims.length,I===3?1:I),F=R("w",e[1].dataType,e[1].dims.length,se),j=[P,F],V=K("result",e[0].dataType,r.length,se);if(s){let Se=R("bias",e[2].dataType,e[2].dims.length,se);j.push(Se),te+=`
        fn getBiasByOutputCoords(coords : vec4<i32>) -> ${$?`vec4<${ne}>`:ne} {
          return bias[coords.${d?"w":"y"}${$?"/ 4":""}];
        }`}return`
        ${pl("uniforms.result_strides")}
        //struct Uniforms { xShape : vec4<i32>, wShape : vec4<i32>, outShape : vec4<i32>,
        //  outShapeStrides: vec3<i32>, filterDims : vec2<i32>, pad : vec2<i32>, stride : vec2<i32>,
        //  dilation : vec2<i32>, dimAOuter : i32, dimBOuter : i32, dimInner : i32 };
        ${Y.registerUniforms(L).declareVariables(...j,V)}
        ${te}
        ${gl(d,N,D,H,s,t,Z[0],Z[1],Z[2],ne)}
        ${$?hn(v,w,ne,void 0,!d,x):mn(v,w,ne,void 0,!d,x,!1,void 0,o)}`};return{name:"Conv2DMatMul",shaderCache:{hint:`${t.cacheKey};${I};${$};${N};${D};${H};${E};${z};${x}`,inputDependencies:O},getRunData:()=>({outputs:[{dims:l?l(r):r,dataType:e[0].dataType}],dispatchGroup:{x:T[0],y:T[1],z:T[2]},programUniforms:J}),getShaderSource:W}}}),_l,yn,lr,wl,_n,bl,$l,vl,ug=U(()=>{"use strict";ee(),ut(),re(),ie(),Mt(),dn(),_l=e=>{let t=1;for(let r=0;r<e.length;r++)t*=e[r];return t},yn=e=>typeof e=="number"?[e,e,e]:e,lr=(e,t)=>t<=1?e:e+(e-1)*(t-1),wl=(e,t,r,i=1)=>{let n=lr(t,i);return Math.floor((e[0]*(r-1)-r+n)/2)},_n=(e,t,r,i,n)=>{n==null&&(n=wl(e,t[0],i[0]));let a=[0,0,0,r];for(let s=0;s<3;s++)e[s]+2*n>=t[s]&&(a[s]=Math.trunc((e[s]-t[s]+2*n)/i[s]+1));return a},bl=(e,t,r,i,n,a,s,o,l,d)=>{let c,h,f,_;if(e==="VALID"&&(e=0),typeof e=="number"){c={top:e,bottom:e,left:e,right:e,front:e,back:e};let g=_n([t,r,i,1],[o,l,d],1,[n,a,s],e);h=g[0],f=g[1],_=g[2]}else if(Array.isArray(e)){if(!e.every(($,k,b)=>$===b[0]))throw Error(`Unsupported padding parameter: ${e}`);c={top:e[0],bottom:e[1],left:e[2],right:e[3],front:e[4],back:e[5]};let g=_n([t,r,i,1],[o,l,d],1,[n,a,s],e[0]);h=g[0],f=g[1],_=g[2]}else if(e==="SAME_UPPER"){h=Math.ceil(t/n),f=Math.ceil(r/a),_=Math.ceil(i/s);let g=(h-1)*n+o-t,$=(f-1)*a+l-r,k=(_-1)*s+d-i,b=Math.floor(g/2),w=g-b,v=Math.floor($/2),T=$-v,I=Math.floor(k/2),E=k-I;c={top:v,bottom:T,left:I,right:E,front:b,back:w}}else throw Error(`Unknown padding parameter: ${e}`);return{padInfo:c,outDepth:h,outHeight:f,outWidth:_}},$l=(e,t,r,i,n,a=!1,s="channelsLast")=>{let o,l,d,c,h;if(s==="channelsLast")[o,l,d,c,h]=e;else if(s==="channelsFirst")[o,h,l,d,c]=e;else throw new Error(`Unknown dataFormat ${s}`);let[f,,_,g,$]=t,[k,b,w]=yn(r),[v,T,I]=yn(i),E=lr(_,v),z=lr(g,T),x=lr($,I),{padInfo:N,outDepth:D,outHeight:H,outWidth:Z}=bl(n,l,d,c,k,b,w,E,z,x),J=a?f*h:f,O=[0,0,0,0,0];return s==="channelsFirst"?O=[o,J,D,H,Z]:s==="channelsLast"&&(O=[o,D,H,Z,J]),{batchSize:o,dataFormat:s,inDepth:l,inHeight:d,inWidth:c,inChannels:h,outDepth:D,outHeight:H,outWidth:Z,outChannels:J,padInfo:N,strideDepth:k,strideHeight:b,strideWidth:w,filterDepth:_,filterHeight:g,filterWidth:$,effectiveFilterDepth:E,effectiveFilterHeight:z,effectiveFilterWidth:x,dilationDepth:v,dilationHeight:T,dilationWidth:I,inShape:e,outShape:O,filterShape:t}},vl=(e,t,r,i,n,a)=>{let s=a==="channelsLast",o=s?e[0].dims[3]:e[0].dims[1],l=!1,d=[64,1,1],c={x:r.map((w,v)=>v)},h=[Math.ceil(_l(c.x.map(w=>r[w]))/d[0]),1,1];de("verbose",()=>`[conv3d_naive_webgpu] dispatch = ${h}`);let f=l?s&&o%4!==0?3:4:1,_=B.size(r),g=[{type:12,data:_},{type:12,data:i},{type:12,data:n},{type:12,data:t.strides},{type:12,data:t.dilations}];Ot(t,g),g.push(...X(e[0].dims,e[1].dims));let $=["rank","rank"],k=e.length===3;k&&(g.push(...X(e[2].dims)),$.push("rank")),g.push(...X(r));let b=w=>{let v=[{name:"output_size",type:"u32"},{name:"filter_dims",type:"u32",length:i.length},{name:"pads",type:"u32",length:n.length},{name:"strides",type:"u32",length:t.strides.length},{name:"dilations",type:"u32",length:t.dilations.length}];Bt(t,v);let T=l?4:1,I=Ee(e[0].dataType),E=R("x",e[0].dataType,e[0].dims.length,f===3?1:f),z=R("W",e[1].dataType,e[1].dims.length,T),x=[E,z],N=K("result",e[0].dataType,r.length,T),D="";if(k){let J=R("bias",e[2].dataType,e[2].dims.length,T);x.push(J),D+=`
        fn getBiasByOutputCoords(coords : array<u32, 5>) -> ${l?`vec4<${I}>`:I} {
          return bias[${s?Q("coords",4,5):Q("coords",1,5)}${l?"/ 4":""}];
        }`}let H=Oe(f,I),Z=At(t,H,I);return`
            ${D}
            fn getX(d0 : u32, d1 : u32, d2 : u32, d3 : u32, d4 : u32) -> ${I} {
              let aIndices = array<u32, 5>(d0, d1, d2, d3, d4);
              return ${E.getByIndices("aIndices")};
            }
            fn getW(d0 : u32, d1 : u32, d2 : u32, d3 : u32, d4 : u32) -> ${I} {
              let aIndices = array<u32, 5>(d0, d1, d2, d3, d4);
              return ${z.getByIndices("aIndices")};
            }
          ${w.registerUniforms(v).declareVariables(...x,N)}
          ${w.mainStart()}
          ${w.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
              let coords = ${N.offsetToIndices("global_idx")};
              let batch = ${Q("coords",0,E.rank)};
              let d2 = ${s?Q("coords",E.rank-1,E.rank):Q("coords",1,E.rank)};
              let xFRCCorner = vec3<u32>(${s?Q("coords",1,E.rank):Q("coords",2,E.rank)},
              ${s?Q("coords",2,E.rank):Q("coords",3,E.rank)},
              ${s?Q("coords",3,E.rank):Q("coords",4,E.rank)}) * uniforms.strides - uniforms.pads;
              let xFCorner = xFRCCorner.x;
              let xRCorner = xFRCCorner.y;
              let xCCorner = xFRCCorner.z;
              let xShapeY = ${s?Q("uniforms.x_shape",1,E.rank):Q("uniforms.x_shape",2,E.rank)};
              let xShapeZ = ${s?Q("uniforms.x_shape",2,E.rank):Q("uniforms.x_shape",3,E.rank)};
              let xShapeW = ${s?Q("uniforms.x_shape",3,E.rank):Q("uniforms.x_shape",4,E.rank)};
              let xShapeU = ${s?Q("uniforms.x_shape",4,E.rank):Q("uniforms.x_shape",1,E.rank)};
              let inputDepthNearestVec4 = (xShapeU / 4) * 4;
              let inputDepthVec4Remainder = xShapeU % 4;

              var value = ${I}(0);
              for (var wF = 0u; wF < uniforms.filter_dims[0]; wF++) {
                let xF = xFCorner + wF * uniforms.dilations[0];
                if (xF < 0 || xF >= xShapeY) {
                  continue;
                }

                for (var wR = 0u; wR < uniforms.filter_dims[1]; wR++) {
                  let xR = xRCorner + wR * uniforms.dilations[1];
                  if (xR < 0 || xR >= xShapeZ) {
                    continue;
                  }

                  for (var wC = 0u; wC < uniforms.filter_dims[2]; wC++) {
                    let xC = xCCorner + wC * uniforms.dilations[2];
                    if (xC < 0 || xC >= xShapeW) {
                      continue;
                    }

                    for (var d1 = 0u; d1 < inputDepthNearestVec4; d1 += 4) {
                      ${s?`let xValues = vec4<${I}>(
                               getX(batch, xF, xR, xC, d1),
                               getX(batch, xF, xR, xC, d1 + 1),
                               getX(batch, xF, xR, xC, d1 + 2),
                               getX(batch, xF, xR, xC, d1 + 3));
                            `:`let xValues = vec4<${I}>(
                               getX(batch, d1, xF, xR, xC),
                               getX(batch, d1 + 1, xF, xR, xC),
                               getX(batch, d1 + 2, xF, xR, xC),
                               getX(batch, d1 + 3, xF, xR, xC));
                            `}
                            let wValues = vec4<${I}>(
                              getW(d2, d1, wF, wR, wC),
                              getW(d2, d1 + 1, wF, wR, wC),
                              getW(d2, d1 + 2, wF, wR, wC),
                              getW(d2, d1 + 3, wF, wR, wC));
                      value += dot(xValues, wValues);
                    }
                    if (inputDepthVec4Remainder == 1) {
                        ${s?`value += getX(batch, xF, xR, xC, inputDepthNearestVec4)
                          * getW(d2, inputDepthNearestVec4, wF, wR, wC);`:`value += getX(batch, inputDepthNearestVec4, xF, xR, xC)
                          * getW(d2, inputDepthNearestVec4, wF, wR, wC);`}
                    } else if (inputDepthVec4Remainder == 2) {
                      ${s?`let xValues = vec2<${I}>(
                        getX(batch, xF, xR, xC, inputDepthNearestVec4),
                        getX(batch, xF, xR, xC, inputDepthNearestVec4 + 1));
                      `:`let xValues = vec2<${I}>(
                        getX(batch, inputDepthNearestVec4, xF, xR, xC),
                        getX(batch, inputDepthNearestVec4 + 1, xF, xR, xC));
                    `}
                    let wValues = vec2<${I}>(
                      getW(d2, inputDepthNearestVec4, wF, wR, wC),
                      getW(d2, inputDepthNearestVec4 + 1, wF, wR, wC));
                      value += dot(xValues, wValues);
                    } else if (inputDepthVec4Remainder == 3) {
                      ${s?`let xValues = vec3<${I}>(
                        getX(batch, xF, xR, xC, inputDepthNearestVec4),
                        getX(batch, xF, xR, xC, inputDepthNearestVec4 + 1),
                        getX(batch, xF, xR, xC, inputDepthNearestVec4 + 2));
                      `:`let xValues = vec3<${I}>(
                        getX(batch, inputDepthNearestVec4, xF, xR, xC),
                        getX(batch, inputDepthNearestVec4 + 1, xF, xR, xC),
                        getX(batch, inputDepthNearestVec4 + 2, xF, xR, xC));
                    `}
                    let wValues = vec3<${I}>(
                      getW(d2, inputDepthNearestVec4, wF, wR, wC),
                      getW(d2, inputDepthNearestVec4 + 1, wF, wR, wC),
                      getW(d2, inputDepthNearestVec4 + 2, wF, wR, wC));
                      value += dot(xValues, wValues);
                    }
                  }
                }
              }
              ${k?"value = value + getBiasByOutputCoords(coords)":""};
              ${Z}
              result[global_idx] = ${I}(value);
          }`};return{name:"Conv3DNaive",shaderCache:{hint:`${t.cacheKey};${s};${f};${k}`,inputDependencies:$},getRunData:()=>({outputs:[{dims:r,dataType:e[0].dataType}],dispatchGroup:{x:h[0],y:h[1],z:h[2]},programUniforms:g}),getShaderSource:b}}}),xl,Sl,lg=U(()=>{"use strict";ee(),re(),ie(),Mt(),xl=(e,t,r,i)=>{let n=e.length>2,a=n?"value += b[output_channel];":"",s=e[0].dims,o=e[1].dims,l=t.format==="NHWC",d=l?r[3]:r[1],c=d/t.group,h=l&&c>=4?$e(d):1,f=B.size(r)/h,_=[{type:12,data:f},{type:12,data:t.dilations},{type:12,data:[t.strides[0],t.strides[1]]},{type:12,data:[t.pads[0],t.pads[1]]},{type:12,data:c}];Ot(t,_),_.push(...X(s,[o[0],o[1],o[2],o[3]/h]));let g=n?["rank","rank","rank"]:["rank","rank"];_.push(...X([r[0],r[1],r[2],r[3]/h]));let $=k=>{let b=K("output",e[0].dataType,r.length,h),w=Ee(b.type.tensor),v=At(t,b.type.value,w),T=R("x",e[0].dataType,s.length),I=R("w",e[1].dataType,o.length,h),E=[T,I];n&&E.push(R("b",e[2].dataType,e[2].dims,h));let z=[{name:"output_size",type:"u32"},{name:"dilations",type:"u32",length:t.dilations.length},{name:"strides",type:"u32",length:2},{name:"pads",type:"u32",length:2},{name:"output_channels_per_group",type:"u32"}];Bt(t,z);let x=l?`
      for (var wHeight: u32 = 0u; wHeight < uniforms.w_shape[0]; wHeight++) {
        let xHeight = xRCCorner.x + wHeight * uniforms.dilations[0];

        if (xHeight < 0u || xHeight >= uniforms.x_shape[1]) {
          continue;
        }

        for (var wWidth: u32 = 0u; wWidth < uniforms.w_shape[1]; wWidth++) {
          let xWidth = xRCCorner.y + wWidth * uniforms.dilations[1];
          if (xWidth < 0u || xWidth >= uniforms.x_shape[2]) {
            continue;
          }

          for (var wInChannel: u32 = 0u; wInChannel < uniforms.w_shape[2]; wInChannel++) {
            let input_channel = in_channel_offset + wInChannel;
            let xVal = ${T.get("batch","xHeight","xWidth","input_channel")};
            let wVal = ${I.get("wHeight","wWidth","wInChannel","output_channel")};
            value += xVal * wVal;
          }
        }
      }
      `:`
      for (var wInChannel: u32 = 0u; wInChannel < uniforms.w_shape[1]; wInChannel++) {
        let input_channel = in_channel_offset + wInChannel;
        for (var wHeight: u32 = 0u; wHeight < uniforms.w_shape[2]; wHeight++) {
          let xHeight = xRCCorner.x + wHeight * uniforms.dilations[0];

          if (xHeight < 0u || xHeight >= uniforms.x_shape[2]) {
            continue;
          }

          for (var wWidth: u32 = 0u; wWidth < uniforms.w_shape[3]; wWidth++) {
            let xWidth = xRCCorner.y + wWidth * uniforms.dilations[1];
            if (xWidth < 0u || xWidth >= uniforms.x_shape[3]) {
              continue;
            }

            let xVal = ${T.get("batch","input_channel","xHeight","xWidth")};
            let wVal = ${I.get("output_channel","wInChannel","wHeight","wWidth")};
            value += xVal * wVal;
          }
        }
      }
      `;return`
  ${k.registerUniforms(z).declareVariables(...E,b)}

  ${k.mainStart()}
    ${k.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

    let outputIndices = ${b.offsetToIndices("global_idx")};
    let batch: u32 = outputIndices[0];
    let output_channel: u32 = outputIndices[${l?3:1}];
    let xRCCorner: vec2<u32> = vec2<u32>(outputIndices[${l?1:2}], outputIndices[${l?2:3}]) * uniforms.strides - uniforms.pads;
    let group_id: u32 = output_channel * ${h} / uniforms.output_channels_per_group;
    var in_channel_offset = group_id * uniforms.w_shape[${l?2:1}];

    var value: ${b.type.value} = ${b.type.value}(0);
    ${x}
    ${a}
    ${v}
    ${b.setByOffset("global_idx","value")}
  }`};return{name:"GroupedConv",shaderCache:{hint:`${t.cacheKey}_${h}`,inputDependencies:g},getRunData:()=>({outputs:[{dims:i?i(r):r,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(f/64)},programUniforms:_}),getShaderSource:$}},Sl=(e,t,r,i)=>{let n=e.length>2,a=$e(r[3]),s=$e(r[2]),o=B.size(r)/a/s,l=[e[0].dims[0],e[0].dims[1],e[0].dims[2],e[0].dims[3]/a],d=[e[1].dims[0],e[1].dims[1],e[1].dims[2],e[1].dims[3]/a],c=[r[0],r[1],r[2],r[3]/a],h=[{type:12,data:o},{type:6,data:[t.strides[0],t.strides[1]]},{type:6,data:[t.pads[0],t.pads[1]]}];Ot(t,h),h.push(...X(l,d,c));let f=(s-1)*t.strides[1]+d[1],_=g=>{let $=K("output",e[0].dataType,c.length,a),k=Ee($.type.tensor),b=At(t,$.type.value,k),w=R("x",e[0].dataType,l.length,a),v=R("w",e[1].dataType,d.length,a),T=[w,v];n&&T.push(R("b",e[2].dataType,e[2].dims,a));let I=n?"value += b[output_channel];":"",E=[{name:"output_size",type:"u32"},{name:"strides",type:"i32",length:2},{name:"pads",type:"i32",length:2}];return Bt(t,E),`
  ${g.registerUniforms(E).declareVariables(...T,$)}
  ${g.mainStart()}
    ${g.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let width0 = uniforms.output_shape[3];
    let output_channel = global_idx % width0;
    var index1 = global_idx / width0;
    let width1 = uniforms.output_shape[2] / ${s}u;
    let col = (index1 % width1) * ${s}u;
    index1 = index1 / width1;
    let row = index1 % uniforms.output_shape[1];
    let batch = index1 / uniforms.output_shape[1];

    let x_corner = vec2<i32>(i32(row), i32(col)) * uniforms.strides - uniforms.pads;

    var x_vals: array<${w.type.value}, ${f}>;
    var values: array<${$.type.value}, ${s}>;
    let input_channel = output_channel;
    // Use constant instead of uniform can give better performance for w's height/width.
    for (var w_height: u32 = 0u; w_height < ${d[0]}; w_height++) {
      let x_height = x_corner.x + i32(w_height);
      if (x_height >= 0 && u32(x_height) < uniforms.x_shape[1]) {
        for (var i = 0; i < ${f}; i++) {
          let x_width = x_corner.y + i;
          if (x_width >= 0 && u32(x_width) < uniforms.x_shape[2]) {
            x_vals[i] = ${w.get("batch","u32(x_height)","u32(x_width)","input_channel")};
          } else {
            x_vals[i] = ${w.type.value}(0);
          }
        }
        for (var w_width: u32 = 0u; w_width < ${d[1]}; w_width++) {
          let w_val = ${v.get("w_height","w_width","0","output_channel")};
          for (var i = 0u; i < ${s}u; i++) {
            values[i] = fma(x_vals[i * u32(uniforms.strides[1]) + w_width], w_val, values[i]);
          }
        }
      }
    }

    for (var i = 0u; i < ${s}u; i++) {
      var value = values[i];
      ${I}
      ${b}
      ${$.set("batch","row","col + i","output_channel","value")};
    }
  }`};return{name:"GroupedConv-Vectorize",shaderCache:{hint:`${t.cacheKey};${a};${s};${f};${d[0]};${d[1]}`,inputDependencies:n?["rank","rank","type"]:["rank","rank"]},getRunData:()=>({outputs:[{dims:i?i(r):r,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(o/64)},programUniforms:h}),getShaderSource:_}}}),kl,qr,Tl,Wr,wn,bn,Il,El,$n,dg=U(()=>{"use strict";re(),og(),ug(),gn(),lg(),Mt(),cn(),ft(),kl=(e,t,r,i,n,a)=>{let s=e[0],o=e.slice(a?1:2,a?3:4),l=o.length,d=t[0],c=t.slice(2).map((f,_)=>f+(f-1)*(r[_]-1)),h=o.map((f,_)=>f+i[_]+i[_+l]).map((f,_)=>Math.floor((f-c[_]+n[_])/n[_]));return h.splice(0,0,s),h.splice(a?3:1,0,d),h},qr=[2,3,1,0],Tl=(e,t)=>{if(!e||e.length!==2&&e.length!==3)throw new Error("Conv requires 2 or 3 inputs");if(e[0].dims.length>5)throw new Error("greater than 5D is not supported");if(e[0].dims.length!==e[1].dims.length)throw new Error("filter does not have same dimension as input");let r=e[0].dims[t.format==="NHWC"?e[0].dims.length-1:1],i=e[1].dims[1]*t.group;if(r!==i)throw new Error("FILTER_IN_CHANNEL should be equal to DATA_CHANNEL");if(e.length===3&&(e[2].dims.length!==1||e[1].dims[0]!==e[2].dims[0]))throw new Error("invalid bias");let n=e[0].dims.length-2;if(t.dilations.length!==n)throw new Error(`dilations should be ${n}D`);if(t.strides.length!==n)throw new Error(`strides should be ${n}D`);if(t.pads.length!==n*2)throw new Error(`pads should be ${n*2}D`);if(t.kernelShape.length!==0&&t.kernelShape.length!==e[1].dims.length-2)throw new Error("invalid kernel shape")},Wr=(e,t)=>{let r=e.kernelShape.slice();r.length<t[1].dims.length-2&&r.push(...Array(t[1].dims.length-2-r.length).fill(0));for(let a=2;a<t[1].dims.length;++a)r[a-2]===0&&(r[a-2]=t[1].dims[a]);let i=e.pads.slice();Br.adjustPadsBasedOnAutoPad(t[0].dims,e.strides,e.dilations,r,i,e.format==="NHWC",e.autoPad);let n=Object.assign({},e);return Object.assign(n,{kernelShape:r,pads:i}),n},wn=e=>{let t=ln(e),r=e.format,i=["NOTSET","VALID","SAME_UPPER","SAME_LOWER"][e.auto_pad],n=e.dilations,a=e.group,s=e.kernel_shape,o=e.pads,l=e.strides,d=e.w_is_const();return{autoPad:i,format:r,dilations:n,group:a,kernelShape:s,pads:o,strides:l,wIsConst:d,...t,cacheKey:`${e.format};${t.activation};`}},bn=(e,t,r,i)=>{let n=r.format==="NHWC",a=kl(t[0].dims,t[1].dims,r.dilations,r.pads,r.strides,n);if(r.group!==1){let E=[t[0]];if(n){let z=e.kernelCustomData.wT??e.compute(Le(t[1],qr),{inputs:[1],outputs:[r.wIsConst?-2:-1]})[0];r.wIsConst&&!e.kernelCustomData.wT&&(e.kernelCustomData.wT=z),E.push(z)}else E.push(t[1]);t.length===3&&E.push(t[2]),!e.adapterInfo.isArchitecture("ampere")&&n&&t[1].dims[0]===r.group&&t[1].dims[1]===1&&r.dilations[0]===1&&r.dilations[1]===1?e.compute(Sl(E,r,a,i),{inputs:E}):e.compute(xl(E,r,a,i),{inputs:E});return}let s=t.length===3,o=t[0].dims[n?1:2],l=t[0].dims[n?2:3],d=t[0].dims[n?3:1],c=t[1].dims[2],h=t[1].dims[3],f=a[n?1:2],_=a[n?2:3],g=a[n?3:1],$=n&&c===o&&h===l&&r.pads[0]===0&&r.pads[1]===0;if($||c===1&&h===1&&r.dilations[0]===1&&r.dilations[1]===1&&r.strides[0]===1&&r.strides[1]===1&&r.pads[0]===0&&r.pads[1]===0){let E=a[0],z,x,N,D=[];if(n){let J=e.kernelCustomData.wT??e.compute(Le(t[1],qr),{inputs:[1],outputs:[r.wIsConst?-2:-1]})[0];if(r.wIsConst&&!e.kernelCustomData.wT&&(e.kernelCustomData.wT=J),$){let O=o*l*d;z=t[0].reshape([1,E,O]),x=J.reshape([1,O,g]),N=[1,E,g]}else z=t[0].reshape([E,o*l,d]),x=J.reshape([1,d,g]),N=[E,f*_,g];D.push(z),D.push(x)}else z=t[0].reshape([E,d,o*l]),x=t[1].reshape([1,g,d]),N=[E,g,f*_],D.push(x),D.push(z);s&&D.push(t[2]);let H=N[2],Z=D[0].dims[D[0].dims.length-1];H<8&&Z<8?e.compute(pn(D,r,a,N,n,i),{inputs:D}):e.compute(Lr(D,r,a,N,n,i),{inputs:D});return}let k=!0,b=e.kernelCustomData.wT??e.compute(Le(t[1],qr),{inputs:[1],outputs:[r.wIsConst?-2:-1]})[0];r.wIsConst&&!e.kernelCustomData.wT&&(e.kernelCustomData.wT=b);let w=[t[0],b];s&&w.push(t[2]);let v=n?f*_:g,T=n?g:f*_,I=c*h*d;e.compute(yl(w,r,a,v,T,I,s,k,i),{inputs:w})},Il=(e,t)=>{let r=t.format==="NHWC",i=[e.inputs[0].reshape(r?[e.inputs[0].dims[0],1,e.inputs[0].dims[1],e.inputs[0].dims[2]]:[e.inputs[0].dims[0],e.inputs[0].dims[1],1,e.inputs[0].dims[2]]),e.inputs[1].reshape([e.inputs[1].dims[0],e.inputs[1].dims[1],1,e.inputs[1].dims[2]])];e.inputs.length===3&&i.push(e.inputs[2]);let n=[0,t.pads[0],0,t.pads[1]],a=[1].concat(t.strides),s=[1].concat(t.dilations),o=[1].concat(t.kernelShape),l=Wr({...t,pads:n,strides:a,dilations:s,kernelShape:o},i);bn(e,i,l,d=>r?[d[0],d[2],d[3]]:[d[0],d[1],d[3]])},El=(e,t,r)=>{let i=r.format==="NHWC"?"channelsLast":"channelsFirst",n=Wr(r,t),a=r.autoPad==="NOTSET"?r.pads:r.autoPad,s=$l(t[0].dims,t[1].dims,r.strides,r.dilations,a,!1,i);e.compute(vl(t,n,s.outShape,[s.filterDepth,s.filterHeight,s.filterWidth],[s.padInfo.front,s.padInfo.top,s.padInfo.left],i))},$n=(e,t)=>{if(Tl(e.inputs,t),e.inputs[0].dims.length===3)Il(e,t);else if(e.inputs[0].dims.length===5)El(e,e.inputs,t);else{let r=Wr(t,e.inputs);bn(e,e.inputs,r)}}}),Cl,pg=U(()=>{"use strict";ee(),ut(),re(),ie(),Cl=(e,t,r)=>{let i=e.length>2,n=t.outputShape,a=t.format==="NHWC",s=t.group,o=e[1].dims,l=o[2]/s,d=o[3],c=a?$e(l):1,h=a&&d===1&&l>=4,f=h?Math.floor(l/4)*4:Math.floor(l/c)*c,_=l-f,g=a?$e(d):1,$=a?d===1?c:g:1,k=B.size(n)/g,b=[Math.ceil(k/64),1,1];de("verbose",()=>`[conv2d_backprop_webgpu] dispatch = ${b}`);let w=["rank","rank"],v=[t.strides[0],t.strides[1]],T=[t.kernelShape[a?1:2],t.kernelShape[a?2:3]],I=[t.dilations[0],t.dilations[1]],E=[T[0]+(t.dilations[0]<=1?0:(t.kernelShape[a?1:2]-1)*(t.dilations[0]-1)),T[1]+(t.dilations[1]<=1?0:(t.kernelShape[a?2:3]-1)*(t.dilations[1]-1))],z=[E[0]-1-Math.floor((t.pads[0]+t.pads[2])/2),E[1]-1-Math.floor((t.pads[1]+t.pads[3])/2)],x=[{type:12,data:k},{type:12,data:v},{type:12,data:T},{type:12,data:I},{type:12,data:E},{type:6,data:z},{type:12,data:f},{type:12,data:l},{type:12,data:d},...X(e[0].dims,e[1].dims)];i&&(x.push(...X(e[2].dims)),w.push("rank")),x.push(...X(n));let N=D=>{let H=[{name:"output_size",type:"u32"},{name:"strides",type:"u32",length:v.length},{name:"filter_dims",type:"u32",length:T.length},{name:"dilations",type:"u32",length:T.length},{name:"effective_filter_dims",type:"u32",length:E.length},{name:"pads",type:"i32",length:z.length},{name:"input_channels_per_group_int",type:"u32"},{name:"input_channels_per_group",type:"u32"},{name:"output_channels_per_group",type:"u32"}],Z=Ee(e[0].dataType),J=a?1:2,O=a?2:3,W=a?3:1,Y=R("W",e[1].dataType,e[1].dims.length,$),L=R("Dy",e[0].dataType,e[0].dims.length,c),se=[L,Y];i&&se.push(R("bias",e[2].dataType,[n[W]].length,g));let ne=K("result",e[0].dataType,n.length,g),te=()=>{let j="";if(h)c===4?j+=`
        let xValue = ${L.getByOffset("x_offset")};
        let wValue = ${Y.getByOffset("w_offset")};
        dotProd = dotProd + dot(xValue, wValue);
        x_offset += 1u;
        w_offset += 1u;`:c===2?j+=`
          dotProd = dotProd + dot(vec4<${Z}>(${L.getByOffset("x_offset")}, ${L.getByOffset("x_offset + 1u")}), vec4<${Z}>(${Y.getByOffset("w_offset")}, ${Y.getByOffset("w_offset + 1u")}));
          x_offset += 2u;
          w_offset += 2u;`:c===1&&(j+=`
          dotProd = dotProd + dot(vec4<${Z}>(${L.getByOffset("x_offset")}, ${L.getByOffset("x_offset + 1u")}, ${L.getByOffset("x_offset + 2u")}, ${L.getByOffset("x_offset + 3u")}), vec4<${Z}>(${Y.getByOffset("w_offset")}, ${Y.getByOffset("w_offset + 1u")}, ${Y.getByOffset("w_offset + 2u")}, ${Y.getByOffset("w_offset + 3u")}));
          x_offset += 4u;
          w_offset += 4u;`);else if(j+=`
                  let xValue = ${a?L.getByOffset(`${L.indicesToOffset(`${L.type.indices}(batch, idyR, idyC, inputChannel)`)} / ${c}`):L.get("batch","inputChannel","idyR","idyC")};
        `,c===1)j+=`
          let w_offset = ${Y.indicesToOffset(`${Y.type.indices}(u32(wRPerm), u32(wCPerm), inputChannel, wOutChannel)`)};
          let wValue = ${Y.getByOffset(`w_offset / ${$}`)};
          dotProd = dotProd + xValue * wValue;`;else for(let V=0;V<c;V++)j+=`
            let wValue${V} = ${Y.getByOffset(`${Y.indicesToOffset(`${Y.type.indices}(u32(wRPerm), u32(wCPerm), inputChannel + ${V}, wOutChannel)`)} / ${$}`)};
            dotProd = dotProd + xValue[${V}] * wValue${V};`;return j},P=()=>{if(_===0)return"";if(!h)throw new Error(`packInputAs4 ${h} is not true.`);let j="";if(c===1){j+="dotProd = dotProd";for(let V=0;V<_;V++)j+=`
            + ${L.getByOffset(`x_offset + ${V}`)} * ${Y.getByOffset(`w_offset + ${V}`)}`;j+=";"}else if(c===2){if(_!==2)throw new Error(`Invalid inputChannelsRemainder ${_}.`);j+=`
          let xValue = ${L.getByOffset("x_offset")};
          let wValue = ${Y.getByOffset("w_offset")};
          dotProd = dotProd + dot(xValue, wValue);`}return j},F=`
            let outputIndices = ${ne.offsetToIndices(`global_idx * ${g}`)};
            let batch = ${ne.indicesGet("outputIndices",0)};
            let d1 = ${ne.indicesGet("outputIndices",W)};
            let r = ${ne.indicesGet("outputIndices",J)};
            let c = ${ne.indicesGet("outputIndices",O)};
            let dyCorner = vec2<i32>(i32(r), i32(c)) - uniforms.pads;
            let dyRCorner = dyCorner.x;
            let dyCCorner = dyCorner.y;
            let groupId = d1 / uniforms.output_channels_per_group;
            let wOutChannel = d1 - groupId * uniforms.output_channels_per_group;
            // Convolve dy(?, ?, d2) with w(:, :, d1, d2) to compute dx(xR, xC, d1).
            // ? = to be determined. : = across all values in that axis.
            var dotProd = ${ne.type.value}(0.0);
            var wR: u32 = 0;
            if (uniforms.dilations.x == 1) {
              // Minimum wR >= 0 that satisfies (dyRCorner + wR) % (uniforms.strides.x) == 0
              wR = u32(((dyRCorner + i32(uniforms.strides.x) - 1) / i32(uniforms.strides.x)) * i32(uniforms.strides.x) - dyRCorner);
            }
            for (; wR < uniforms.effective_filter_dims.x; wR = wR + 1) {
              if (wR % uniforms.dilations.x != 0) {
                continue;
              }
              let dyR = (${Z}(dyRCorner) + ${Z}(wR)) / ${Z}(uniforms.strides[0]);
              let wRPerm = uniforms.filter_dims.x - 1 - wR / uniforms.dilations.x;
              if (dyR < 0.0 || dyR >= ${Z}(uniforms.Dy_shape[${J}]) || fract(dyR) > 0.0 ||
                  wRPerm < 0) {
                continue;
              }
              let idyR: u32 = u32(dyR);
              var wC: u32 = 0;
              if (uniforms.dilations.y == 1) {
                // Minimum wC >= 0 that satisfies (dyCCorner + wC) % (uniforms.strides.y) == 0
                wC = u32(((dyCCorner + i32(uniforms.strides.y) - 1) / i32(uniforms.strides.y)) * i32(uniforms.strides.y) - dyCCorner);
              }
              for (; wC < uniforms.effective_filter_dims.y; wC = wC + 1) {
                if (wC % uniforms.dilations.y != 0) {
                  continue;
                }
                let dyC = (${Z}(dyCCorner) + ${Z}(wC)) / ${Z}(uniforms.strides.y);
                let wCPerm = uniforms.filter_dims.y - 1 - wC / uniforms.dilations.y;
                if (dyC < 0.0 || dyC >= ${Z}(uniforms.Dy_shape[${O}]) ||
                    fract(dyC) > 0.0 || wCPerm < 0) {
                  continue;
                }
                let idyC: u32 = u32(dyC);
                var inputChannel = groupId * uniforms.input_channels_per_group;
                ${h?`
                var x_offset = ${L.indicesToOffset(`${L.type.indices}(batch, idyR, idyC, inputChannel)`)} / ${c};
                var w_offset = ${Y.indicesToOffset(`${Y.type.indices}(wRPerm, wCPerm, inputChannel, wOutChannel)`)} / ${$};
                  `:""}
                for (var d2: u32 = 0; d2 < uniforms.input_channels_per_group_int; d2 = d2 + ${h?4:c}) {
                  ${te()}
                  inputChannel = inputChannel + ${h?4:c};
                }
                ${P()}
                wC = wC + uniforms.strides.y - 1;
              }
              wR = wR + uniforms.strides[0] - 1;
            }
            let value = dotProd${i?` + bias[d1 / ${g}]`:""};
            ${ne.setByOffset("global_idx","value")};
          `;return`
    ${D.registerUniforms(H).declareVariables(...se,ne)}
      ${D.mainStart()}
      ${D.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")};
    ${F}}`};return{name:"ConvTranspose2D",shaderCache:{hint:`${t.cacheKey};${c}${$}${g}${h}${_}`,inputDependencies:w},getRunData:()=>({dispatchGroup:{x:b[0],y:b[1],z:b[2]},outputs:[{dims:r?r(n):n,dataType:e[0].dataType}],programUniforms:x}),getShaderSource:N}}}),zl,Al,Ol,vn,Bl,Ml,xn,Rl,Nl,cg=U(()=>{"use strict";pg(),Mt(),ft(),zl=(e,t,r,i,n,a)=>(e-1)*t+r+(i-1)*n+1-a,Al=(e,t,r,i,n)=>{let a=Math.floor(e/2);t==="SAME_UPPER"?(r[i]=a,r[n]=e-a):t==="SAME_LOWER"&&(r[i]=e-a,r[n]=a)},Ol=(e,t,r,i,n,a,s,o,l,d)=>{let c=e.length-2,h=d.length===0;l.length<c&&l.push(...Array(c-l.length).fill(0));let f=e[0],_=t[o?3:1]*n;for(let g=0,$=e.length-c-(o?1:0);g<c;++g,++$){let k=e[$],b=h?k*s[g]:d[g],w=zl(k,s[g],a[g],t[$],r[g],b);Al(w,i,a,g,g+c),h&&d.push(s[g]*(k-1)+l[g]+(t[$]-1)*r[g]+1-a[g]-a[g+c])}d.splice(0,0,f),d.splice(o?3:1,0,_)},vn=(e,t)=>{let r=e.kernelShape.slice();if(e.kernelShape.length===0||e.kernelShape.reduce((h,f)=>h*f,1)===0){r.length=0;for(let h=2;h<t[1].dims.length;++h)r.push(t[1].dims[h])}let i=e.format==="NHWC";r.splice(0,0,t[1].dims[0]),r.splice(i?3:1,0,t[1].dims[1]);let n=e.pads.slice(),a=e.outputShape.slice(),s=e.outputPadding.slice(),o=t[0].dims,l=e.dilations.slice();if(l.reduce((h,f)=>h+f,0)===0){let h=t[0].dims.length-2;l=new Array(h).fill(1)}let d=e.strides.slice();if(d.reduce((h,f)=>h+f,0)===0){let h=t[0].dims.length-2;d=new Array(h).fill(1)}Ol(o,r,l,e.autoPad,e.group,n,d,i,s,a);let c=Object.assign({},e);return Object.assign(c,{kernelShape:r,pads:n,outputPadding:s,outputShape:a,dilations:l,strides:d}),c},Bl=e=>{let t=ln(e),r=e.format,i=["NOTSET","VALID","SAME_UPPER","SAME_LOWER"][typeof e.autoPad>"u"?0:e.autoPad],n=e.dilations,a=e.group??1,s=e.kernelShape,o=e.pads,l=e.strides,d=e.wIsConst(),c=e.outputPadding,h=e.outputShape;return{autoPad:i,format:r,dilations:n,group:a,kernelShape:s,outputPadding:c,outputShape:h,pads:o,strides:l,wIsConst:d,...t,cacheKey:`${e.format};${t.activation};`}},Ml=(e,t)=>{if(!e||e.length!==2&&e.length!==3)throw new Error("Conv requires 2 or 3 inputs");if(e[0].dims.length!==4&&e[0].dims.length!==3)throw new Error("currently only support 2-dimensional conv");if(e[0].dims.length!==e[1].dims.length)throw new Error("filter does not have same dimension as input");let r=e[0].dims[t.format==="NHWC"?e[0].dims.length-1:1],i=e[1].dims[0];if(r!==i)throw new Error("FILTER_IN_CHANNEL should be equal to DATA_CHANNEL");let n=e[1].dims[1]*t.group;if(e.length===3&&(e[2].dims.length!==1||e[2].dims[0]!==n))throw new Error("invalid bias");let a=e[0].dims.length-2;if(t.dilations.reduce((s,o)=>s+o,0)>0&&t.dilations.length!==a)throw new Error(`dilations should be ${a}D`);if(t.strides.reduce((s,o)=>s+o,0)>0&&t.strides.length!==a)throw new Error(`strides should be ${a}D`);if(t.pads.reduce((s,o)=>s+o,0)>0&&t.pads.length!==a*2)throw new Error(`pads should be ${a*2}D`);if(t.outputPadding.length!==a&&t.outputPadding.length!==0)throw new Error(`output_padding should be ${a}D`);if(t.kernelShape.reduce((s,o)=>s+o,0)>0&&t.kernelShape.length!==0&&t.kernelShape.length!==e[1].dims.length-2)throw new Error("invalid kernel shape");if(t.outputShape.length!==0&&t.outputShape.length!==e[0].dims.length-2)throw new Error("invalid output shape")},xn=(e,t,r,i)=>{let n=e.kernelCustomData.wT??e.compute(Le(t[1],[2,3,0,1]),{inputs:[1],outputs:[r.wIsConst?-2:-1]})[0];r.wIsConst&&!e.kernelCustomData.wT&&(e.kernelCustomData.wT=n);let a=[t[0],n];t.length===3&&a.push(t[2]),e.compute(Cl(a,r,i),{inputs:a})},Rl=(e,t)=>{let r=t.format==="NHWC",i=[e.inputs[0].reshape(r?[e.inputs[0].dims[0],1,e.inputs[0].dims[1],e.inputs[0].dims[2]]:[e.inputs[0].dims[0],e.inputs[0].dims[1],1,e.inputs[0].dims[2]]),e.inputs[1].reshape([e.inputs[1].dims[0],e.inputs[1].dims[1],1,e.inputs[1].dims[2]])];e.inputs.length===3&&i.push(e.inputs[2]);let n=t.kernelShape;(n.length===0||n[0]===0)&&(n=[e.inputs[1].dims[2]]);let a=t.dilations;(a.length===0||a[0]===0)&&(a=[1]);let s=t.strides;(s.length===0||s[0]===0)&&(s=[1]);let o=t.pads;o.length===0&&(o=[0,0]),o=[0,o[0],0,o[1]],s=[1].concat(s),a=[1].concat(a),n=[1].concat(n);let l=t.outputPadding;l=[0].concat(l);let d=vn({...t,pads:o,strides:s,dilations:a,kernelShape:n,outputPadding:l},i);xn(e,i,d,c=>r?[c[0],c[2],c[3]]:[c[0],c[1],c[3]])},Nl=(e,t)=>{if(Ml(e.inputs,t),e.inputs[0].dims.length===3)Rl(e,t);else{let r=vn(t,e.inputs);xn(e,e.inputs,r)}}}),Dl,Ul,Pl,hg=U(()=>{"use strict";ee(),re(),be(),ie(),Dl=(e,t,r,i)=>{let n=B.size(t),a=t.length,s=R("input",e,a),o=K("output",e,a),l=r.dataType===6?r.getInt32Array()[0]:Number(r.getBigInt64Array()[0]),d=B.normalizeAxis(l,a),c=h=>{let f=` i32(${s.indicesGet("inputIndices","uniforms.axis")}) `,_=Q("uniforms.input_shape","uniforms.axis",a),g=i.reverse?f+(i.exclusive?" + 1":""):"0",$=i.reverse?_:f+(i.exclusive?"":" + 1");return`
                ${h.registerUniform("outputSize","u32").registerUniform("axis","u32").declareVariables(s,o)}
                ${h.mainStart()}
                  ${h.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
                  var inputIndices = ${o.offsetToIndices("global_idx")};
                  var sum = ${o.type.value}(0);
                  let first : i32 = ${g};
                  let last : i32 = ${$};
                  for (var i : i32 = first; i < last; i++) {
                    ${s.indicesSet("inputIndices","uniforms.axis","u32(i)")};
                    sum = sum + ${s.getByIndices("inputIndices")};
                  }
                  ${o.setByOffset("global_idx","sum")};
                }`};return{name:"CumSum",shaderCache:{hint:i.cacheKey,inputDependencies:["rank"]},getRunData:()=>({outputs:[{dims:t,dataType:e}],dispatchGroup:{x:Math.ceil(n/64)},programUniforms:[{type:12,data:n},{type:12,data:d},...X(t,t)]}),getShaderSource:c}},Ul=(e,t)=>{let r=e.inputs[0].dims,i=e.inputs[0].dataType,n=e.inputs[1];e.compute(Dl(i,r,n,t),{inputs:[0]})},Pl=e=>{let t=e.exclusive===1,r=e.reverse===1;return fe({exclusive:t,reverse:r})}}),Ll,ql,Wl,Vl,Gl,fg=U(()=>{"use strict";ee(),re(),be(),ie(),Ll=e=>{if(!e||e.length!==1)throw new Error("DepthToSpace requires 1 input.");if(e[0].dims.length!==4)throw new Error("DepthToSpace requires 4D input.")},ql=(e,t,r,i)=>{let n=[];n.push(`fn perm(i: ${i.type.indices}) -> ${r.type.indices} {
    var a: ${r.type.indices};`);for(let a=0;a<t;++a)n.push(r.indicesSet("a",e[a],`i[${a}]`));return n.push("return a;}"),n.join(`
`)},Wl=(e,t)=>{let r,i,n,a,s,o,l=t.format==="NHWC",d=t.blocksize,c=t.mode==="DCR";l?([r,i,n,a]=e.dims,s=c?[r,i,n,d,d,a/d**2]:[r,i,n,a/d**2,d,d],o=c?[0,1,3,2,4,5]:[0,1,4,2,5,3]):([r,i,n,a]=[e.dims[0],e.dims[2],e.dims[3],e.dims[1]],s=c?[r,d,d,a/d**2,i,n]:[r,a/d**2,d,d,i,n],o=c?[0,3,4,1,5,2]:[0,1,4,2,5,3]);let h=e.reshape(s),f=h.dims.length,_=e.dataType,g=R("a",_,f),$=K("output",_,f),k=b=>`
  ${b.registerUniform("output_size","u32").declareVariables(g,$)}

  ${ql(o,f,g,$)}

  ${b.mainStart()}
    ${b.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

    let indices = ${$.offsetToIndices("global_idx")};
    let aIndices = perm(indices);

    ${$.setByOffset("global_idx",g.getByIndices("aIndices"))}
  }`;return{name:"DepthToSpace",shaderCache:{hint:`${e.dims};${t.blocksize};${t.mode}`,inputDependencies:["rank"]},getRunData:b=>{let w=l?[r,i*d,n*d,a/d**2]:[r,a/d**2,i*d,n*d],v=B.size(w),T=h.dims,I=B.sortBasedOnPerm(T,o);return{outputs:[{dims:w,dataType:b[0].dataType}],dispatchGroup:{x:Math.ceil(v/64)},programUniforms:[{type:12,data:v},...X(T,I)]}},getShaderSource:k}},Vl=(e,t)=>{Ll(e.inputs),e.compute(Wl(e.inputs[0],t))},Gl=e=>fe({blocksize:e.blocksize,mode:e.mode,format:e.format})}),lt,dr,Vr,Sn,mt,Fl,Hl,jl,kn,Tn,In,Kl,Zl,En,Ql,Xl,Yl,mg=U(()=>{"use strict";ee(),re(),be(),ie(),lt=256,dr=512,Vr=2*Math.PI,Sn=e=>{let t=[],r=e;for(let i of[4,2,3,5])for(;r%i===0;)t.push(i),r/=i;return r===1?t:void 0},mt=e=>{let t=e.toPrecision(9);return/[.eE]/.test(t)?t:`${t}.0`},Fl=(e,t,r,i,n)=>{let a=r/e,s=dr-i,o=d=>`smem[${s}u + base + ${d*t}u]`,l=`  for (var t = local_idx; t < ${a}u; t += ${lt}u) {
`;l+=`    let twiddleIndex = t % ${t}u;
    let angleUnit = f32(twiddleIndex);
`,l+=`    var leg: array<vec2<f32>, 5>;
`;for(let d=0;d<e;d++){let c=`${i}u + t + ${d*a}u`;if(d===0)l+=`    leg[0] = smem[${c}];
`;else{let h=n*Vr*d/(e*t);l+=`    { let a = ${mt(h)} * angleUnit; leg[${d}] = cmul(smem[${c}], vec2<f32>(cos(a), sin(a))); }
`}}if(l+=`    let base = (t / ${t}u) * ${t*e}u + twiddleIndex;
`,e===2)l+=`    ${o(0)} = leg[0] + leg[1];
    ${o(1)} = leg[0] - leg[1];
`;else if(e===4){let d=n<0?"vec2<f32>(oddDiff.y, -oddDiff.x)":"vec2<f32>(-oddDiff.y, oddDiff.x)";l+=`    let evenSum = leg[0] + leg[2]; let evenDiff = leg[0] - leg[2];
`,l+=`    let oddSum = leg[1] + leg[3]; let oddDiff = leg[1] - leg[3];
`,l+=`    let oddRot = ${d};
`,l+=`    ${o(0)} = evenSum + oddSum;
    ${o(1)} = evenDiff + oddRot;
`,l+=`    ${o(2)} = evenSum - oddSum;
    ${o(3)} = evenDiff - oddRot;
`}else for(let d=0;d<e;d++){let c=["leg[0]"];for(let h=1;h<e;h++){let f=n*Vr*(h*d)/e,_=mt(Math.cos(f)),g=mt(Math.sin(f));c.push(`vec2<f32>(leg[${h}].x*${_} - leg[${h}].y*${g}, leg[${h}].x*${g} + leg[${h}].y*${_})`)}l+=`    ${o(d)} = ${c.join(" + ")};
`}return`${l}  }
  workgroupBarrier();
`},Hl=(e,t,r)=>{let i="",n=1,a=0;for(let s of e)i+=Fl(s,n,t,a,r),n*=s,a=dr-a;return{code:i,resultOffset:a}},jl=(e,t,r,i,n)=>{let a=e.dims,s=a.length,o=a[s-1],l=a[t],d=r&&i?(l-1)*2:l;n!==void 0&&(d=n);let c=r&&i?1:2,h=i&&!r?Math.floor(d/2)+1:d,f=a.slice();f[t]=h,f[s-1]=c;let _=1;for(let $=t+1;$<s-1;$++)_*=a[$];let g=B.size(a)/o/l;return{dataType:e.dataType,outputDims:f,length:d,signalLength:l,inner:_,batch:g,inputComponents:o,outputComponents:c,outputLength:h,inverse:r,onesided:i}},kn=(e,t)=>[t,e.length,e.inputComponents,e.outputComponents,e.inverse,e.onesided].join(";"),Tn=e=>[{type:12,data:e.batch},{type:12,data:e.signalLength},{type:12,data:e.inner},{type:12,data:e.outputLength}],In=(e,t,r)=>e.registerUniform("batch","u32").registerUniform("signalLength","u32").registerUniform("inner","u32").registerUniform("outputLength","u32").declareVariables(t,r),Kl=e=>{let{dataType:t,length:r,inputComponents:i,outputComponents:n,inverse:a,onesided:s}=e,o=Ce(t),l=a?1:-1,d=a?1/r:1,c=Sn(r),h=f=>{let _=R("x",t,[1]),g=K("y",t,[1]),$=I=>{let E=`inBase + (${I}) * uniforms.inner * ${i}u`,z=`f32(${_.getByOffset(E)})`,x=i===2?`f32(${_.getByOffset(`${E} + 1u`)})`:"0.0";return`vec2<f32>(${z}, ${x})`},k;if(a&&s){let I=Math.floor(r/2)+1,E=r%2===0?`select(provided, provided - 1u, provided == ${I}u)`:"provided";k=`
    let provided = min(uniforms.signalLength, ${I}u);
    for (var i = local_idx; i < ${r}u; i += ${lt}u) {
      if (i < provided) { smem[i] = ${$("i")}; } else { smem[i] = vec2<f32>(0.0); }
    }
    workgroupBarrier();
    for (var k = local_idx + 1u; k < ${E}; k += ${lt}u) {
      let h = smem[k];
      smem[${r}u - k] = vec2<f32>(h.x, -h.y);
    }
    workgroupBarrier();`}else k=`
    let loadCount = min(uniforms.signalLength, ${r}u);
    for (var i = local_idx; i < ${r}u; i += ${lt}u) {
      if (i < loadCount) { smem[i] = ${$("i")}; } else { smem[i] = vec2<f32>(0.0); }
    }
    workgroupBarrier();`;let{code:b,resultOffset:w}=Hl(c,r,l),v=d===1?`smem[${w}u + i]`:`smem[${w}u + i] * ${mt(d)}`,T=n===2?g.setByOffset("off + 1u",`${o}(v.y)`):"";return`
  ${In(f,_,g)}
  var<workgroup> smem: array<vec2<f32>, ${2*dr}>;
  fn cmul(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
    return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
  }
  ${f.mainStart(lt)}
    let row = workgroup_index;
    if (row >= uniforms.batch) { return; }
    let outer = row / uniforms.inner;
    let within = row % uniforms.inner;
    let inBase = (outer * uniforms.signalLength * uniforms.inner + within) * ${i}u;
    let outBase = (outer * uniforms.outputLength * uniforms.inner + within) * ${n}u;
    ${k}
${b}    for (var i = local_idx; i < uniforms.outputLength; i += ${lt}u) {
      let v = ${v};
      let off = outBase + i * uniforms.inner * ${n}u;
      ${g.setByOffset("off",`${o}(v.x)`)}
      ${T}
    }
  }`};return{name:"DFT",shaderCache:{hint:kn(e,"fft"),inputDependencies:["type"]},getShaderSource:h,getRunData:()=>({outputs:[{dims:e.outputDims,dataType:t}],programUniforms:Tn(e),dispatchGroup:{x:e.batch}})}},Zl=e=>{let{dataType:t,length:r,inputComponents:i,outputComponents:n,inverse:a,onesided:s}=e,o=Ce(t),l=a?1:-1,d=a?1/r:1,c=h=>{let f=R("x",t,[1]),_=K("y",t,[1]),g=v=>{let T=`inBase + (${v}) * uniforms.inner * ${i}u`,I=`f32(${f.getByOffset(T)})`,E=i===2?`f32(${f.getByOffset(`${T} + 1u`)})`:"0.0";return`vec2<f32>(${I}, ${E})`},$=a&&s?`fn spectrum(inBase: u32, k: u32) -> vec2<f32> {
    let provided = min(uniforms.signalLength, ${Math.floor(r/2)+1}u);
    if (k < provided) { return ${g("k")}; }
    let m = ${r}u - k;
    if (m < provided) {
      let h = ${g("m")};
      return vec2<f32>(h.x, -h.y);
    }
    return vec2<f32>(0.0, 0.0);
  }`:`fn spectrum(inBase: u32, n: u32) -> vec2<f32> {
    if (n < uniforms.signalLength) { return ${g("n")}; }
    return vec2<f32>(0.0, 0.0);
  }`,k=`
      let angle = ${mt(l*Vr)} * f32(knMod) / ${mt(r)};
      acc += cmul(spectrum(inBase, n), vec2<f32>(cos(angle), sin(angle)));
      knMod += k;
      if (knMod >= ${r}u) { knMod -= ${r}u; }`,b=n===2?_.setByOffset("off + 1u",`${o}(v.y)`):"",w=d===1?"acc":`acc * ${mt(d)}`;return`
  ${In(h,f,_)}
  fn cmul(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
    return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
  }
  ${$}
  ${h.mainStart(lt)}
    let row = workgroup_index;
    if (row >= uniforms.batch) { return; }
    let outer = row / uniforms.inner;
    let within = row % uniforms.inner;
    let inBase = (outer * uniforms.signalLength * uniforms.inner + within) * ${i}u;
    let outBase = (outer * uniforms.outputLength * uniforms.inner + within) * ${n}u;
    for (var k = local_idx; k < uniforms.outputLength; k += ${lt}u) {
      var acc = vec2<f32>(0.0, 0.0);
      var knMod = 0u;
      for (var n = 0u; n < ${r}u; n++) {${k}
      }
      let v = ${w};
      let off = outBase + k * uniforms.inner * ${n}u;
      ${_.setByOffset("off",`${o}(v.x)`)}
      ${b}
    }
  }`};return{name:"DFT",shaderCache:{hint:kn(e,"direct"),inputDependencies:["type"]},getShaderSource:c,getRunData:()=>({outputs:[{dims:e.outputDims,dataType:t}],programUniforms:Tn(e),dispatchGroup:{x:e.batch}})}},En=e=>{if(!e||e.dataType===0)return;if(B.size(e.dims)!==1)throw new Error("DFT optional scalar inputs must have exactly 1 element.");if(e.dataType===6)return e.getInt32Array()[0];let t=Number(e.getBigInt64Array()[0]);if(!Number.isSafeInteger(t))throw new Error("DFT optional scalar inputs are out of JavaScript safe integer range.");return t},Ql=e=>{if(!e||e.length<1)throw new Error("DFT requires at least 1 input.");let t=e[0].dims;if(t.length<2)throw new Error("DFT input must have at least 2 dimensions.");let r=t[t.length-1];if(r!==1&&r!==2)throw new Error("DFT input's innermost dimension must be 1 (real) or 2 (complex).")},Xl=(e,t)=>{Ql(e.inputs);let r=e.inputs[0],i=r.dims.length,n=t.inverse!==0,a=t.onesided!==0,s=En(e.inputs[1]);if(s!==void 0&&s<=0)throw new Error("dft_length must be greater than zero.");let o=B.normalizeAxis(En(e.inputs[2])??t.axis,i);if(o===i-1)throw new Error("DFT axis must refer to a signal dimension, not the innermost (real/imaginary) dimension.");if(n&&a&&r.dims[i-1]!==2)throw new Error("Inverse one-sided DFT (IRFFT) requires complex-valued input (innermost dimension 2).");let l=jl(r,o,n,a,s);if(l.length<=0)throw new Error(`Invalid DFT length: ${l.length}`);let d=l.length<=dr&&Sn(l.length)!==void 0?Kl(l):Zl(l);e.compute(d,{inputs:[0]})},Yl=e=>fe({axis:e.axis??1,inverse:e.inverse??0,onesided:e.onesided??0})}),Gr,pr,Cn,Jl,ed,td,rd,zn,id,nd,ad,gg=U(()=>{"use strict";ee(),re(),be(),ie(),Gr="[a-zA-Z]|\\.\\.\\.",pr="("+Gr+")+",Cn="^"+pr+"$",Jl="("+pr+",)*"+pr,ed="^"+Jl+"$",td=class{constructor(e=-1){this.symbolToIndices=new Map,this.inputIndex=e}addSymbol(e,t){let r=this.symbolToIndices.get(e);r===void 0?r=[t]:r.push(t),this.symbolToIndices.set(e,r)}},rd=class{constructor(e,t){this.equation=t,this.hasEllipsis=!1,this.symbolToInfo=new Map,this.lhs=new Array,this.outputDims=[];let[r,i]=t.includes("->")?t.split("->",2):[t,""];if(!r.match(RegExp(ed)))throw new Error("Invalid LHS term");if(r.split(",").forEach((n,a)=>{let s=e[a].dims.slice();if(!n.match(RegExp(Cn)))throw new Error("Invalid LHS term");let o=this.processTerm(n,!0,s,a);this.lhs.push(o)}),i==="")i+=[...this.symbolToInfo.entries()].filter(([n,a])=>a.count===1||n==="...").map(([n])=>n).join("");else if(!i.match(RegExp(pr)))throw new Error("Invalid RHS");i.match(RegExp(Gr,"g"))?.forEach(n=>{if(n==="...")this.outputDims=this.outputDims.concat(this.ellipsisDims);else{let a=this.symbolToInfo.get(n);if(a===void 0)throw new Error("Invalid RHS symbol");this.outputDims.push(a.dimValue)}}),this.rhs=this.processTerm(i,!1,this.outputDims)}addSymbol(e,t,r){let i=this.symbolToInfo.get(e);if(i!==void 0){if(i.dimValue!==t&&i.count!==1)throw new Error("Dimension mismatch");i.count++,i.inputIndices.push(r)}else i={count:1,dimValue:t,inputIndices:[r]};this.symbolToInfo.set(e,i)}processTerm(e,t,r,i=-1){let n=r.length,a=!1,s=[],o=0;if(!e.match(RegExp(Cn))&&!t&&e!=="")throw new Error("Invalid LHS term");let l=e.match(RegExp(Gr,"g")),d=new td(i);return l?.forEach((c,h)=>{if(c==="..."){if(a)throw new Error("Only one ellipsis is allowed per input term");a=!0;let f=n-l.length+1;if(f<0)throw new Error("Ellipsis out of bounds");if(s=r.slice(o,o+f),this.hasEllipsis){if(this.ellipsisDims.length!==s.length||this.ellipsisDims.toString()!==s.toString())throw new Error("Ellipsis dimensions mismatch")}else if(t)this.hasEllipsis=!0,this.ellipsisDims=s;else throw new Error("Ellipsis must be specified in the LHS");for(let _=0;_<s.length;_++){let g=String.fromCharCode(48+_);d.addSymbol(g,h+_),this.addSymbol(g,r[o++],i)}}else d.addSymbol(c,h+(this.hasEllipsis?this.ellipsisDims.length-1:0)),this.addSymbol(c,r[o++],i)}),d}},zn=e=>e+"_max",id=(e,t,r,i)=>{let n=e.map(d=>d.length).map((d,c)=>R(`input${c}`,t,d)),a=B.size(i),s=K("output",t,i.length),o=[...r.symbolToInfo.keys()].filter(d=>!r.rhs.symbolToIndices.has(d)),l=d=>{let c=[],h="var prod = 1.0;",f="var sum = 0.0;",_="sum += prod;",g=[],$=[],k=[],b=[],w=r.symbolToInfo.size===r.rhs.symbolToIndices.size;r.symbolToInfo.forEach((T,I)=>{if(r.rhs.symbolToIndices.has(I)){let E=r.rhs.symbolToIndices.get(I)?.[0];E!==void 0&&r.lhs.forEach((z,x)=>{if(T.inputIndices.includes(x)){let N=z.symbolToIndices.get(I);if(N===void 0)throw new Error("Invalid symbol error");N.forEach(D=>{c.push(`${n[x].indicesSet(`input${x}Indices`,D,s.indicesGet("outputIndices",E))}`)})}})}else r.lhs.forEach((E,z)=>{if(T.inputIndices.includes(z)){let x=E.symbolToIndices.get(I);if(x===void 0)throw new Error("Invalid symbol error");x.forEach(N=>{g.push(`${n[z].indicesSet(`input${z}Indices`,N,`${I}`)}`)}),b.push(`prod *= ${n[z].getByIndices(`input${z}Indices`)};`)}}),$.push(`for(var ${I}: u32 = 0; ${I} < uniforms.${zn(I)}; ${I}++) {`),k.push("}")});let v=w?[...c,`let sum = ${n.map((T,I)=>T.getByIndices(`input${I}Indices`)).join(" * ")};`]:[...c,f,...$,...g,h,...b,_,...k];return`
            ${d.registerUniforms(o.map(T=>({name:`${zn(T)}`,type:"u32"}))).registerUniform("outputSize","u32").declareVariables(...n,s)}

            ${d.mainStart()}
            ${d.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
            var outputIndices = ${s.offsetToIndices("global_idx")};
            ${n.map((T,I)=>`var input${I}Indices: ${n[I].type.indices};`).join(`
`)}
            ${v.join(`
`)};
            ${s.setByOffset("global_idx","sum")};
          }`};return{name:"Einsum",shaderCache:{hint:r.equation,inputDependencies:e.map(()=>"rank")},getRunData:()=>{let d=o.filter(h=>r.symbolToInfo.has(h)).map(h=>({type:12,data:r.symbolToInfo.get(h)?.dimValue||0}));d.push({type:12,data:a});let c=e.map((h,f)=>[...X(h)]).reduce((h,f)=>h.concat(f),d);return c.push(...X(i)),{outputs:[{dims:i,dataType:t}],dispatchGroup:{x:Math.ceil(a/64)},programUniforms:c}},getShaderSource:l}},nd=(e,t)=>{let r=new rd(e.inputs,t.equation),i=r.outputDims,n=e.inputs.map((a,s)=>a.dims);e.compute(id(n,e.inputs[0].dataType,r,i))},ad=e=>{let t=e.equation.replace(/\s+/g,"");return fe({equation:t})}}),sd,An,od,ud,ld,yg=U(()=>{"use strict";ee(),re(),ie(),sd=e=>{if(!e||e.length!==2)throw new Error("Expand requires 2 input.");let t=e[0].dims,r=Array.from(e[1].getBigInt64Array(),Number),i=r.length<t.length?0:r.length-t.length,n=t.length<r.length?0:t.length-r.length;for(;i<r.length&&n<t.length;++i,++n)if(r[i]!==t[n]&&r[i]!==1&&t[n]!==1)throw new Error("Expand requires shape to be broadcastable to input")},An=(e,t)=>{let r=e.length-t.length,i=[];for(let n=0;n<r;++n)i.push(e[n]);for(let n=0;n<t.length;++n)i.push(t[n]===1?e[n+r]:t[n]);return i},od=(e,t)=>e.length>t.length?An(e,t):An(t,e),ud=e=>{let t=e[0].dims,r=Array.from(e[1].getBigInt64Array(),Number),i=od(t,r),n=e[0].dataType,a=n===9||B.size(t)===1,s=n===9||t.length>0&&t[t.length-1]%4===0?4:1,o=a||i.length>0&&i[i.length-1]%4===0?4:1,l=Math.ceil(B.size(i)/o),d=h=>{let f=R("input",n,t.length,s),_=K("output",n,i.length,o),g;if(n===9){let $=(k,b,w="")=>`
          let outputIndices${b} = ${_.offsetToIndices(`outputOffset + ${b}u`)};
          let offset${b} = ${f.broadcastedIndicesToOffset(`outputIndices${b}`,_)};
          let index${b} = offset${b} / 4u;
          let component${b} = offset${b} % 4u;
          ${k}[${b}] = ${w}(${f.getByOffset(`index${b}`)}[component${b}]);
        `;g=`
        let outputOffset = global_idx * ${o};
        var data = vec4<u32>(0);
        ${$("data",0,"u32")}
        ${$("data",1,"u32")}
        ${$("data",2,"u32")}
        ${$("data",3,"u32")}
        ${_.setByOffset("global_idx","data")}
      }`}else g=`
        let outputIndices = ${_.offsetToIndices(`global_idx * ${o}`)};
        let inputOffset = ${f.broadcastedIndicesToOffset("outputIndices",_)};
        let data = ${_.type.value}(${f.getByOffset(`inputOffset / ${s}`)});
        ${_.setByOffset("global_idx","data")}
      }`;return`
    ${h.registerUniform("vec_size","u32").declareVariables(f,_)}
    ${h.mainStart()}
    ${h.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.vec_size")}
    ${g}`},c=[{type:12,data:l},...X(t,i)];return{name:"Expand",shaderCache:{hint:`${i.length};${s}${o}`,inputDependencies:["rank"]},getShaderSource:d,getRunData:()=>({outputs:[{dims:i,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(l/64)},programUniforms:c})}},ld=e=>{sd(e.inputs),e.compute(ud(e.inputs),{inputs:[0]})}}),dd,pd,_g=U(()=>{"use strict";ee(),re(),ie(),un(),dd=e=>{let t=e[0].dataType,r=B.size(e[0].dims),i=B.size(e[1].dims),n=i%4===0,a=s=>{let o=R("x",t,[1],4),l=R("bias",t,[1],4),d=K("y",t,[1],4),c=[{name:"output_vec_size",type:"u32"},{name:"bias_size",type:"u32"}],h=_=>`
      let bias${_}_offset: u32 = (global_idx * 4 + ${_}) % uniforms.bias_size;
      let bias${_} = ${l.getByOffset(`bias${_}_offset / 4`)}[bias${_}_offset % 4];`,f=n?`
      let bias = ${l.getByOffset("global_idx % (uniforms.bias_size / 4)")};`:`${h(0)}${h(1)}${h(2)}${h(3)}
      let bias = ${o.type.value}(bias0, bias1, bias2, bias3);`;return`${s.registerUniforms(c).declareVariables(o,l,d)}

    ${sn(Ce(t))}

    ${s.mainStart(Kt)}
      ${s.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_vec_size")}

      let x = ${o.getByOffset("global_idx")};
      ${f}
      let x_in = x + bias;
      ${d.setByOffset("global_idx",on("x_in"))}
    }`};return{name:"FastGeluWithBias",shaderCache:{hint:`${n}`,inputDependencies:["type","type"]},getShaderSource:a,getRunData:s=>({outputs:[{dims:s[0].dims,dataType:s[0].dataType}],programUniforms:[{type:12,data:Math.ceil(r/4)},{type:12,data:i}],dispatchGroup:{x:Math.ceil(r/Kt/4)}})}},pd=e=>{e.inputs.length<2||B.size(e.inputs[1].dims)===0?Pu(e):e.compute(dd(e.inputs))}}),cd,hd,fd,md,wg=U(()=>{"use strict";ee(),re(),be(),ie(),cd=e=>{if(!e||e.length!==2)throw new Error("Gather requires 2 inputs.")},hd=(e,t)=>{let r=e[0].dims,i=e[1].dims,n=r.length,a=B.normalizeAxis(t.axis,n),s=r.slice(0);s.splice(a,1,...i);let o=r[a],l=e[0].dataType===9?4:1,d=Math.ceil(B.size(s)/l),c=[{type:12,data:d},{type:6,data:o},{type:12,data:a},...X(e[0].dims,e[1].dims,s)],h=f=>{let _=R("data",e[0].dataType,e[0].dims.length,l),g=R("inputIndices",e[1].dataType,e[1].dims.length),$=K("output",e[0].dataType,s.length,l),k=w=>{let v=i.length,T=`var indicesIndices${w}  = ${g.type.indices}(0);`;for(let I=0;I<v;I++)T+=`${v>1?`indicesIndices${w}[${I}]`:`indicesIndices${w}`} = ${s.length>1?`outputIndices${w}[uniforms.axis + ${I}]`:`outputIndices${w}`};`;T+=`
          var idx${w} = ${g.getByIndices(`indicesIndices${w}`)};
          if (idx${w} < 0) {
            idx${w} = idx${w} + uniforms.axisDimLimit;
          }
          var dataIndices${w} : ${_.type.indices};
        `;for(let I=0,E=0;I<n;I++)I===a?(T+=`${n>1?`dataIndices${w}[${I}]`:`dataIndices${w}`} = u32(idx${w});`,E+=v):(T+=`${n>1?`dataIndices${w}[${I}]`:`dataIndices${w}`} = ${s.length>1?`outputIndices${w}[${E}]`:`outputIndices${w}`};`,E++);return T},b;if(e[0].dataType===9){let w=(v,T,I="")=>`
          let outputIndices${T} = ${$.offsetToIndices(`outputOffset + ${T}u`)};
          ${k(T)};
          let offset${T} = ${_.indicesToOffset(`dataIndices${T}`)};
          let index${T} = offset${T} / 4u;
          let component${T} = offset${T} % 4u;
          ${v}[${T}] = ${I}(${_.getByOffset(`index${T}`)}[component${T}]);
        `;b=`
        let outputOffset = global_idx * ${l};
        var value = vec4<u32>(0);
        ${w("value",0,"u32")}
        ${w("value",1,"u32")}
        ${w("value",2,"u32")}
        ${w("value",3,"u32")}
        ${$.setByOffset("global_idx","value")}
      `}else b=`
      let outputIndices = ${$.offsetToIndices("global_idx")};
      ${k("")};
      let value = ${_.getByIndices("dataIndices")};
      ${$.setByOffset("global_idx","value")};
      `;return`
      ${f.registerUniform("outputSize","u32").registerUniform("axisDimLimit","i32").registerUniform("axis","u32").declareVariables(_,g,$)}
      ${f.mainStart()}
        ${f.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
        ${b}
      }`};return{name:"Gather",shaderCache:{hint:t.cacheKey,inputDependencies:["rank","rank"]},getRunData:()=>({outputs:[{dims:s,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(d/64)},programUniforms:c}),getShaderSource:h}},fd=e=>fe({axis:e.axis}),md=(e,t)=>{let r=e.inputs;cd(r),e.compute(hd(e.inputs,t))}}),gd,yd,_d,bg=U(()=>{"use strict";ee(),re(),ie(),gd=(e,t,r,i,n,a,s,o,l)=>{let d=[{type:12,data:a},{type:12,data:i},{type:12,data:n},{type:12,data:r},{type:12,data:s},{type:12,data:o},{type:12,data:l}],c=[a];d.push(...X(t.dims,c));let h=f=>{let _=R("indices_data",t.dataType,t.dims.length),g=K("input_slice_offsets_data",12,1,1),$=[_,g],k=[{name:"output_size",type:"u32"},{name:"batch_dims",type:"u32"},{name:"input_dims",type:"u32",length:n.length},{name:"sizes_from_slice_dims_data",type:"u32",length:r.length},{name:"num_slices_per_batch",type:"u32"},{name:"input_batch_stride",type:"u32"},{name:"num_slice_dims",type:"u32"}];return`
  ${f.registerUniforms(k).declareVariables(...$)}
  ${f.mainStart()}
    ${f.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let batch_idx = global_idx / uniforms.num_slices_per_batch;
    let base_offset = batch_idx * uniforms.input_batch_stride;

    let slice_indices_base_offset = global_idx * uniforms.num_slice_dims;
    var relative_slice_offset = 0;
    for (var dim_idx = 0u; dim_idx < uniforms.num_slice_dims; dim_idx ++) {
      var index = i32(indices_data[dim_idx + slice_indices_base_offset].x);
      let input_dim_idx = uniforms.batch_dims + dim_idx;
      if (index < 0) {
        ${n.length===1?"index += i32(uniforms.input_dims);":"index += i32(uniforms.input_dims[input_dim_idx]);"}
      }
      ${r.length===1?"relative_slice_offset += index * i32(uniforms.sizes_from_slice_dims_data);":"relative_slice_offset += index * i32(uniforms.sizes_from_slice_dims_data[dim_idx]);"}
    }

    input_slice_offsets_data[global_idx] =  base_offset + u32(relative_slice_offset);
  }`};return e.compute({name:"computeSliceOffsets",shaderCache:{hint:`${n.length}_${r.length}`,inputDependencies:["rank"]},getRunData:()=>({outputs:[{dims:c,dataType:e.inputs[1].dataType}],dispatchGroup:{x:Math.ceil(a/64)},programUniforms:d}),getShaderSource:h},{inputs:[t],outputs:[-1]})[0]},yd=(e,t)=>{let r=e.inputs,i=r[0].dims,n=r[0].dataType,a=r[1].dims,s=a[a.length-1],o=B.sizeToDimension(a,a.length-1),l=B.sizeFromDimension(i,t.batchDims+s),d=B.sizeToDimension(i,t.batchDims),c=B.sizeFromDimension(i,t.batchDims),h=o/d,f=new Array(s),_=l;for(let T=0;T<s;++T)f[s-1-T]=_,_*=i[t.batchDims+s-1-T];let g=gd(e,r[1],f,t.batchDims,i,o,h,c,s),$=t.batchDims+s;if($>i.length)throw new Error("last dimension of indices must not be larger than rank of input tensor");let k=a.slice(0,-1).concat(i.slice($)),b=B.size(k),w=[{type:12,data:b},{type:12,data:l},...X(r[0].dims,g.dims,k)],v=T=>{let I=R("data",r[0].dataType,r[0].dims.length),E=R("slice_offsets",12,g.dims.length),z=K("output",r[0].dataType,k.length);return`
          ${T.registerUniform("output_size","u32").registerUniform("slice_size","u32").declareVariables(I,E,z)}
            ${T.mainStart()}
            ${T.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
          let slice_offset = slice_offsets[global_idx / uniforms.slice_size];
          output[global_idx] = data[u32(slice_offset) + global_idx % uniforms.slice_size];
        }`};e.compute({name:"GatherND",shaderCache:{hint:t.cacheKey,inputDependencies:["rank","rank"]},getRunData:()=>({outputs:[{dims:k,dataType:n}],dispatchGroup:{x:Math.ceil(b/64)},programUniforms:w}),getShaderSource:v},{inputs:[r[0],g]})},_d=e=>({batchDims:e.batch_dims,cacheKey:""})}),wd,bd,$d,vd,$g=U(()=>{"use strict";ee(),re(),be(),ie(),wd=(e,t)=>{if(e.length<3||e.length>4)throw new Error("GatherBlockQuantized requires 3 or 4 inputs.");let r=B.normalizeAxis(t.quantizeAxis,e[0].dims.length),i=t.blockSize,n=e[0],a=e[2],s=e.length===4?e[3]:void 0;if(a.dims.length!==n.dims.length||!n.dims.map((o,l)=>l===r?Math.ceil(o/i)===a.dims[l]:o===a.dims[l]).reduce((o,l)=>o&&l,!0))throw new Error("Scales must have the same rank as the input tensor and the dims should match except on gatherAxis.");if(s){if(s.dataType!==n.dataType)throw new Error("Zero point must have the same data type as the input tensor.");if(s.dims.length!==a.dims.length||!s.dims.map((o,l)=>o===a.dims[l]).reduce((o,l)=>o&&l,!0))throw new Error("Zero point must have the same rank as the input tensor and the dims should match except on quantizeAxis.")}},bd=(e,t)=>{let r=e[0].dims,i=e[1].dims,n=r.length,a=B.normalizeAxis(t.gatherAxis,n),s=B.normalizeAxis(t.quantizeAxis,n),o=r.slice(0);o.splice(a,1,...i);let l=B.size(o),d=e[2].dataType,c=e[0].dataType===22,h=[{type:12,data:l},{type:12,data:s},{type:12,data:a},{type:12,data:t.blockSize},...X(...e.map((_,g)=>_.dims),o)],f=_=>{let g=R("data",e[0].dataType,e[0].dims.length),$=R("inputIndices",e[1].dataType,e[1].dims.length),k=R("scales",e[2].dataType,e[2].dims.length),b=e.length>3?R("zeroPoint",e[3].dataType,e[3].dims.length):void 0,w=K("output",d,o.length),v=[g,$,k];b&&v.push(b);let T=[{name:"output_size",type:"u32"},{name:"quantize_axis",type:"u32"},{name:"gather_axis",type:"u32"},{name:"block_size",type:"u32"}];return`
        ${_.registerUniforms(T).declareVariables(...v,w)}
        ${_.mainStart()}
        let output_indices = ${w.offsetToIndices("global_idx")};
        var indices_indices = ${$.type.indices}(0);
        ${i.length>1?`
          for (var i: u32 = 0; i < ${i.length}; i++) {
            let index = ${w.indicesGet("output_indices","uniforms.gather_axis + i")};
            ${$.indicesSet("indices_indices","i","index")};
          }`:`indices_indices = ${w.indicesGet("output_indices","uniforms.gather_axis")};`};
        var data_indices = ${g.type.indices}(0);
        for (var i: u32 = 0; i < uniforms.gather_axis; i++) {
          let index = ${w.indicesGet("output_indices","i")};
          ${g.indicesSet("data_indices","i","index")};
        }
        var index_from_indices = ${$.getByIndices("indices_indices")};
        if (index_from_indices < 0) {
          index_from_indices += ${r[a]};
        }
        ${g.indicesSet("data_indices","uniforms.gather_axis","u32(index_from_indices)")};
        for (var i = uniforms.gather_axis + 1; i < ${o.length}; i++) {
          let index = ${w.indicesGet("output_indices",`i + ${i.length} - 1`)};
          ${g.indicesSet("data_indices","i","index")};
        }
        let data_offset = ${g.indicesToOffset("data_indices")};
        let data_index = data_offset % 8;
        // Convert 4-bit packed data to 8-bit packed data.
        let packed_4bit_quantized_data = ${g.getByOffset("data_offset / 8")};
        let packed_8bit_quantized_data = (packed_4bit_quantized_data >> (4 * (data_index % 2))) & 0x0f0f0f0f;
        let quantized_data_vec = ${c?"unpack4xI8":"unpack4xU8"}(u32(packed_8bit_quantized_data));
        let quantized_data = quantized_data_vec[data_index / 2];
        var scale_indices = data_indices;
        let quantize_axis_index = ${k.indicesGet("data_indices","uniforms.quantize_axis")} / uniforms.block_size;
        ${k.indicesSet("scale_indices","uniforms.quantize_axis","quantize_axis_index")};
        var scale = ${k.getByIndices("scale_indices")};
        ${b?`
              let zero_point_indices = scale_indices;
              let zero_point_offset = ${b.indicesToOffset("zero_point_indices")};
              let zero_point_index = zero_point_offset % 8;
              let packed_4bit_zero_points = ${b.getByOffset("zero_point_offset / 8")};
              let packed_8bit_zero_points = (packed_4bit_zero_points >> (4 * (zero_point_index % 2))) & 0x0f0f0f0f;
              let zero_point_vec = ${c?"unpack4xI8":"unpack4xU8"}(u32(packed_8bit_zero_points));
              let zero_point = zero_point_vec[zero_point_index / 2];`:"var zero_point = 0"};
        let dequantized_data = ${Ce(d)}(quantized_data - zero_point) * scale;
        ${w.setByOffset("global_idx","dequantized_data")};
    }`};return{name:"GatherBlockQuantized",shaderCache:{hint:`${t.cacheKey};${e.filter((_,g)=>g!==1).map(_=>_.dims.join("_")).join(";")}`,inputDependencies:Array.from({length:e.length},(_,g)=>"rank")},getRunData:()=>({outputs:[{dims:o,dataType:d}],dispatchGroup:{x:Math.ceil(l/64)},programUniforms:h}),getShaderSource:f}},$d=(e,t)=>{let r=e.inputs;wd(r,t),e.compute(bd(e.inputs,t))},vd=e=>fe({blockSize:e.blockSize,gatherAxis:e.gatherAxis,quantizeAxis:e.quantizeAxis})}),xd,Sd,kd,Td,vg=U(()=>{"use strict";ee(),re(),be(),ie(),xd=e=>{if(!e||e.length!==2)throw new Error("GatherElements requires 2 inputs.");if(e[0].dims.length<1)throw new Error("GatherElements requires that the data input be rank >= 1.");if(e[0].dims.length!==e[1].dims.length)throw new Error(`GatherElements requires that the data input and
                     indices input tensors be of same rank.`)},Sd=(e,t)=>{let r=e[0].dims,i=e[0].dataType,n=r.length,a=e[1].dims,s=e[1].dataType,o=B.normalizeAxis(t.axis,n),l=r[o],d=a.slice(0),c=B.size(d),h=R("input",i,n),f=R("indicesInput",s,a.length),_=K("output",i,d.length),g=[{type:12,data:c},{type:6,data:l},{type:12,data:o}];return g.push(...X(r,a,d)),{name:"GatherElements",shaderCache:{inputDependencies:["rank","rank"]},getRunData:()=>({outputs:[{dims:d,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(c/64)},programUniforms:g}),getShaderSource:$=>`
      ${$.registerUniform("outputSize","u32").registerUniform("axisDimLimit","i32").registerUniform("axis","u32").declareVariables(h,f,_)}
      ${$.mainStart()}
      ${$.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}

      let outputIndices = ${_.offsetToIndices("global_idx")};

      var idx = ${f.getByOffset("global_idx")};
      if (idx < 0) {
        idx = idx + uniforms.axisDimLimit;
      }
      var inputIndices = ${h.type.indices}(outputIndices);
      ${h.indicesSet("inputIndices","uniforms.axis","u32(idx)")};
      let value = ${h.getByIndices("inputIndices")};

      ${_.setByOffset("global_idx","value")};
  }`}},kd=e=>fe({axis:e.axis}),Td=(e,t)=>{let r=e.inputs;xd(r),e.compute(Sd(e.inputs,t))}}),Id,Ed,Cd,zd,xg=U(()=>{"use strict";ee(),re(),ie(),Id=e=>{if(!e)throw new Error("Input is missing");if(e.length<2||e.length>3)throw new Error("Invaid input number.");if(e.length===3&&e[2].dims.length>2)throw new Error("Invalid input shape of C");if(e[0].dataType!==e[1].dataType||e.length===3&&e[0].dataType!==e[2].dataType)throw new Error("Input types are mismatched")},Ed=(e,t)=>{let r=e[0].dims.slice(),i=e[1].dims.slice(),[n,a,s]=zs.getShapeOfGemmResult(r,t.transA,i,t.transB,e.length===3?e[2].dims:void 0),o=[n,a];if(!o)throw new Error("Can't use gemm on the given tensors");let l=16,d=Math.ceil(a/l),c=Math.ceil(n/l),h=!0,f=B.size(o),_=[{type:12,data:h?d:f},{type:12,data:n},{type:12,data:a},{type:12,data:s},{type:1,data:t.alpha},{type:1,data:t.beta}],g=["type","type"];e.length===3&&(_.push(...X(e[2].dims)),g.push("rank")),_.push(...X(o));let $=b=>{let w="";t.transA&&t.transB?w="value += a[k * uniforms.M + m] * b[n * uniforms.K + k];":t.transA&&!t.transB?w="value += a[k * uniforms.M + m] * b[k * uniforms.N + n];":!t.transA&&t.transB?w="value += a[m * uniforms.K + k] * b[n * uniforms.K + k];":!t.transA&&!t.transB&&(w="value += a[m * uniforms.K + k] * b[k * uniforms.N + n];");let v=t.alpha===1?"":"value *= uniforms.alpha;",T=R("a",e[0].dataType,e[0].dims),I=R("b",e[1].dataType,e[1].dims),E=T.type.value,z=null,x=[T,I];e.length===3&&(z=R("c",e[2].dataType,e[2].dims.length),x.push(z));let N=K("output",e[0].dataType,o.length);x.push(N);let D=[{name:"output_size",type:"u32"},{name:"M",type:"u32"},{name:"N",type:"u32"},{name:"K",type:"u32"},{name:"alpha",type:"f32"},{name:"beta",type:"f32"}];return`
  ${b.registerUniforms(D).declareVariables(...x)}

  ${b.mainStart()}
    ${b.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

    let m = global_idx / uniforms.N;
    let n = global_idx % uniforms.N;

    var value = ${E}(0);
    for (var k: u32 = 0u; k < uniforms.K; k++) {
      ${w}
    }

    ${v}
    ${z!=null?`let cOffset = ${z.broadcastedIndicesToOffset("vec2(m, n)",N)}; value += ${E}(uniforms.beta) * ${z.getByOffset("cOffset")};`:""}
    output[global_idx] = value;
  }`},k=b=>{let w=R("a",e[0].dataType,e[0].dims),v=R("b",e[1].dataType,e[1].dims),T=null,I=[w,v];e.length===3&&(T=R("c",e[2].dataType,e[2].dims.length),I.push(T));let E=K("output",e[0].dataType,o.length);I.push(E);let z=[{name:"num_tile_n",type:"u32"},{name:"M",type:"u32"},{name:"N",type:"u32"},{name:"K",type:"u32"},{name:"alpha",type:"f32"},{name:"beta",type:"f32"}],x="",N="";t.transA&&t.transB?(N=`
      var col = tile_row_start + local_id.x;
      var row = k_start + local_id.y;
      if (col < uniforms.M && row < uniforms.K) {
        tile_a[local_id.y][local_id.x] = a[row * uniforms.M + col];
      } else {
        tile_a[local_id.y][local_id.x] = ${w.type.value}(0);
      }

      col = k_start + local_id.x;
      row = tile_col_start + local_id.y;
      if (col < uniforms.K && row < uniforms.N) {
        tile_b[local_id.y][local_id.x] = b[row * uniforms.K + col];
      } else {
        tile_b[local_id.y][local_id.x] = ${v.type.value}(0);
      }
      `,x="value += tile_a[k][local_id.y] * tile_b[local_id.x][k];"):t.transA&&!t.transB?(N=`
      var col = tile_row_start + local_id.x;
      var row = k_start + local_id.y;
      if (col < uniforms.M && row < uniforms.K) {
        tile_a[local_id.y][local_id.x] = a[row * uniforms.M + col];
      } else {
        tile_a[local_id.y][local_id.x] = ${w.type.value}(0);
      }

      col = tile_col_start + local_id.x;
      row = k_start + local_id.y;
      if (col < uniforms.N && row < uniforms.K) {
        tile_b[local_id.y][local_id.x] = b[row * uniforms.N + col];
      } else {
        tile_b[local_id.y][local_id.x] = ${v.type.value}(0);
      }
      `,x="value += tile_a[k][local_id.y] * tile_b[k][local_id.x];"):!t.transA&&t.transB?(N=`
      var col = k_start + local_id.x;
      var row = tile_row_start + local_id.y;
      if (col < uniforms.K && row < uniforms.M) {
        tile_a[local_id.y][local_id.x] = a[row * uniforms.K + col];
      } else {
        tile_a[local_id.y][local_id.x] = ${w.type.value}(0);
      }

      col = k_start + local_id.x;
      row = tile_col_start + local_id.y;
      if (col < uniforms.K && row < uniforms.N) {
        tile_b[local_id.y][local_id.x] = b[row * uniforms.K + col];
      } else {
        tile_b[local_id.y][local_id.x] = ${v.type.value}(0);
      }
      `,x="value += tile_a[local_id.y][k] * tile_b[local_id.x][k];"):!t.transA&&!t.transB&&(N=`
      var col = k_start + local_id.x;
      var row = tile_row_start + local_id.y;
      if (col < uniforms.K && row < uniforms.M) {
        tile_a[local_id.y][local_id.x] = a[row * uniforms.K + col];
      } else {
        tile_a[local_id.y][local_id.x] = ${w.type.value}(0);
      }

      col = tile_col_start + local_id.x;
      row = k_start + local_id.y;
      if (col < uniforms.N && row < uniforms.K) {
        tile_b[local_id.y][local_id.x] = b[row * uniforms.N + col];
      } else {
        tile_b[local_id.y][local_id.x] = ${v.type.value}(0);
      }
      `,x="value += tile_a[local_id.y][k] * tile_b[k][local_id.x];");let D=t.alpha===1?"":"value *= uniforms.alpha;";return`
  ${b.registerUniforms(z).declareVariables(...I)}
  var<workgroup> tile_a: array<array<${w.type.storage}, ${l}>, ${l}>;
  var<workgroup> tile_b: array<array<${v.type.storage}, ${l}>, ${l}>;
  ${b.mainStart([l,l,1])}
    let tile_col_start = (workgroup_index % uniforms.num_tile_n) * ${l};
    let tile_row_start = (workgroup_index / uniforms.num_tile_n) * ${l};
    let num_tiles = (uniforms.K - 1) / ${l} + 1;
    var k_start = 0u;
    var value = ${E.type.value}(0);
    for (var t: u32 = 0u; t < num_tiles; t++) {
      ${N}
      k_start = k_start + ${l};
      workgroupBarrier();

      for (var k: u32 = 0u; k < ${l}; k++) {
        ${x}
      }
      workgroupBarrier();
    }

    ${D}
    let m = tile_row_start + local_id.y;
    let n = tile_col_start + local_id.x;
    ${T!=null?`let cOffset = ${T.broadcastedIndicesToOffset("vec2(m, n)",E)}; value += ${E.type.value}(uniforms.beta) * ${T.getByOffset("cOffset")};`:""}
    if (m < uniforms.M && n < uniforms.N) {
      output[m * uniforms.N + n] = value;
    }
  }`};return h?{name:"GemmShared",shaderCache:{hint:`${t.cacheKey}`,inputDependencies:g},getRunData:()=>({outputs:[{dims:o,dataType:e[0].dataType}],dispatchGroup:{x:d*c},programUniforms:_}),getShaderSource:k}:{name:"Gemm",shaderCache:{hint:`${t.cacheKey}`,inputDependencies:g},getRunData:()=>({outputs:[{dims:o,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(f/64)},programUniforms:_}),getShaderSource:$}},Cd=e=>{let t=e.transA,r=e.transB,i=e.alpha,n=e.beta;return{transA:t,transB:r,alpha:i,beta:n,cacheKey:`${e.transA};${e.transB};${e.alpha===1}`}},zd=(e,t)=>{Id(e.inputs),e.compute(Ed(e.inputs,t))}}),Je,dt,Rt,Nt,Ad,Od,Bd,Md,Rd,Nd,Dd,Ud,Pd,Ld,Sg=U(()=>{"use strict";ee(),re(),be(),ie(),[Je,dt,Rt,Nt]=[0,1,2,3],Ad=e=>{if(e[0].dims.length!==4)throw new Error("only 4-D tensor is supported.");if(e[0].dims.length!==e[1].dims.length)throw new Error("input dimensions must be equal to grid dimensions");if(e[0].dims.length-2!==e[1].dims[e[1].dims.length-1])throw new Error(`last dimension of grid must be equal to ${e[0].dims.length-2}`);if(e[0].dims[0]!==e[1].dims[0])throw new Error("grid batch size must match input batch size")},Od=`
  fn gs_get_cubic_coeffs(x: f32) -> vec4<f32> {
    let cubic_alpha = -0.75f;
    let x_abs = abs(x);
    var coeffs: vec4<f32>;
    coeffs[0] = (((cubic_alpha * (x_abs + 1) - 5 * cubic_alpha) * (x_abs + 1) + 8 * cubic_alpha) * (x_abs + 1) - 4 * cubic_alpha);
    coeffs[1] = (((cubic_alpha + 2) * x_abs - (cubic_alpha + 3)) * x_abs * x_abs + 1);
    coeffs[2] = (((cubic_alpha + 2) * (1 - x_abs) - (cubic_alpha + 3)) * (1 - x_abs) * (1 - x_abs) + 1);
    coeffs[3] = (((cubic_alpha * (2 - x_abs) - 5 * cubic_alpha) * (2 - x_abs) + 8 * cubic_alpha) * (2 - x_abs) - 4 * cubic_alpha);
    return coeffs;
  }
`,Bd=e=>`
  fn gs_bicubic_interpolate(p: mat4x4<${e}>, x: f32, y: f32) -> ${e} {
    var v: vec4<f32>;
    var coeffs = gs_get_cubic_coeffs(x);
    for (var i = 0; i < 4; i++) {
      v[i] = coeffs[0] * p[i][0] + coeffs[1] * p[i][1] + coeffs[2] * p[i][2] + coeffs[3] * p[i][3];
    }
    coeffs = gs_get_cubic_coeffs(y);
    let pixel = ${e}(coeffs[0] * v[0] + coeffs[1] * v[1] + coeffs[2] * v[2] + coeffs[3] * v[3]);
    return pixel;
  }
`,Md=e=>`
  fn gs_denormalize(n: f32, length: i32) -> f32 {
    ${e.alignCorners===0?`
    // alignCorners: false => [-1, 1] to [-0.5, length - 0.5]
    return ((n + 1.0) * f32(length) - 1.0) / 2.0;
    `:`
    // alignCorners: true => [-1, 1] to [0, length - 1]
    return (n + 1.0) / 2.0 * (f32(length - 1));
    `}
  }
`,Rd=e=>`
  ${e.paddingMode==="reflection"?`
      fn gs_reflect(x: i32, x_min: f32, x_max: f32) -> u32 {
        var dx = 0.0;
        var fx = f32(x);
        let range = x_max - x_min;
        if (fx < x_min) {
          dx = x_min - fx;
          let n = u32(dx / range);
          let r = dx - f32(n) * range;
          if (n % 2 == 0) {
            fx = x_min + r;
          } else {
            fx = x_max - r;
          }
        } else if (fx > x_max) {
          dx = fx - x_max;
          let n = u32(dx / range);
          let r = dx - f32(n) * range;
          if (n % 2 == 0) {
            fx = x_max - r;
          } else {
            fx = x_min + r;
          }
        }
        return u32(fx);
      }`:""}
`,Nd=(e,t,r)=>`
  fn pixel_at_grid(r: i32, c: i32, H: i32, W: i32, batch: u32, channel: u32, border: vec4<f32>) -> ${t} {
     var pixel = ${t}(0);
     var indices = vec4<u32>(0);
     indices[${Je}] = batch;
     indices[${dt}] = channel;`+(()=>{switch(r.paddingMode){case"zeros":return`
          if (r >= 0 && r < H && c >=0 && c < W) {
            indices[${Rt}] = u32(r);
            indices[${Nt}] = u32(c);
          } else {
            return ${t}(0);
          }
        `;case"border":return`
          indices[${Rt}] = u32(clamp(r, 0, H - 1));
          indices[${Nt}] = u32(clamp(c, 0, W - 1));
        `;case"reflection":return`
          indices[${Rt}] = gs_reflect(r, border[1], border[3]);
          indices[${Nt}] = gs_reflect(c, border[0], border[2]);
        `;default:throw new Error(`padding mode ${r.paddingMode} is not supported`)}})()+`
    return ${e.getByIndices("indices")};
  }
`,Dd=(e,t,r)=>(()=>{switch(r.mode){case"nearest":return`
          let result = pixel_at_grid(i32(round(y)), i32(round(x)), H_in, W_in, indices[${Je}], indices[${dt}], border);
        `;case"bilinear":return`
          let x1 = i32(floor(x));
          let y1 = i32(floor(y));
          let x2 = x1 + 1;
          let y2 = y1 + 1;

          let p11 = pixel_at_grid(y1, x1, H_in, W_in, indices[${Je}], indices[${dt}], border);
          let p12 = pixel_at_grid(y1, x2, H_in, W_in, indices[${Je}], indices[${dt}], border);
          let p21 = pixel_at_grid(y2, x1, H_in, W_in, indices[${Je}], indices[${dt}], border);
          let p22 = pixel_at_grid(y2, x2, H_in, W_in, indices[${Je}], indices[${dt}], border);

          let dx2 = ${t}(f32(x2) - x);
          let dx1 = ${t}(x - f32(x1));
          let dy2 = ${t}(f32(y2) - y);
          let dy1 = ${t}(y - f32(y1));
          let result = dy2 * (dx2 * p11 + dx1 * p12) + dy1 * (dx2 * p21 + dx1 * p22);
        `;case"bicubic":return`
          let x0 = i32(floor(x)) - 1;
          let y0 = i32(floor(y)) - 1;
          var p: mat4x4<${t}>;
          for (var h = 0; h < 4; h++) {
            for (var w = 0; w < 4; w++) {
              p[h][w] = pixel_at_grid(h + y0, w + x0, H_in, W_in, indices[${Je}], indices[${dt}], border);
            }
          }

          let dx = x - f32(x0 + 1);
          let dy = y - f32(y0 + 1);
          let result = gs_bicubic_interpolate(p, dx, dy);
        `;default:throw new Error(`mode ${r.mode} is not supported`)}})()+`${e.setByOffset("global_idx","result")}`,Ud=(e,t)=>{let r=R("x",e[0].dataType,e[0].dims.length),i=[e[1].dims[0],e[1].dims[1],e[1].dims[2]],n=R("grid",e[1].dataType,i.length,2),a=[e[0].dims[0],e[0].dims[1],e[1].dims[1],e[1].dims[2]];t.format==="NHWC"&&(a=[e[0].dims[0],e[1].dims[1],e[1].dims[2],e[0].dims[3]],[Je,dt,Rt,Nt]=[0,3,1,2]);let s=K("output",e[0].dataType,a.length),o=r.type.value,l=B.size(a),d=[{type:12,data:l},...X(e[0].dims,i,a)],c=h=>`
  ${h.registerUniform("output_size","u32").declareVariables(r,n,s)}
  ${Od}
  ${Bd(o)}
  ${Md(t)}
  ${Rd(t)}
  ${Nd(r,o,t)}

  ${h.mainStart()}
    ${h.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
      let H_in = i32(uniforms.x_shape[${Rt}]);
      let W_in = i32(uniforms.x_shape[${Nt}]);

      ${t.alignCorners===0?`
      let x_min = -0.5;
      let x_max = f32(W_in) - 0.5;
      let y_min = -0.5;
      let y_max = f32(H_in) - 0.5;
      `:`
      let x_min = 0.0;
      let x_max = f32(W_in) - 1.0;
      let y_min = 0.0;
      let y_max = f32(H_in) - 1.0;
      `};
      let border = vec4<f32>(x_min, y_min, x_max, y_max);

      let indices = ${s.offsetToIndices("global_idx")};
      var grid_indices = vec3<u32>(indices[${Je}], indices[${Rt}], indices[${Nt}]);
      let nxy = ${n.getByIndices("grid_indices")};
      var x = gs_denormalize(f32(nxy[0]), W_in);
      var y = gs_denormalize(f32(nxy[1]), H_in);

      ${Dd(s,o,t)}
  }`;return{name:"GridSample",shaderCache:{hint:`${t.cacheKey}`,inputDependencies:["type","type"]},getRunData:h=>{let f=B.size(a);return{outputs:[{dims:a,dataType:h[0].dataType}],dispatchGroup:{x:Math.ceil(f/64)},programUniforms:d}},getShaderSource:c}},Pd=(e,t)=>{Ad(e.inputs),e.compute(Ud(e.inputs,t))},Ld=e=>fe({alignCorners:e.align_corners,mode:e.mode,paddingMode:e.padding_mode,format:e.format})}),Re,qd,Wd,On,Vd,cr,Gd,Fd=U(()=>{"use strict";ee(),re(),be(),Hi(),nn(),ie(),ft(),Re=(e,t)=>e.length>t&&e[t].dims.length>0?e[t]:void 0,qd=(e,t)=>{let r=e[0],i=Re(e,1),n=Re(e,2),a=Re(e,3),s=Re(e,4),o=Re(e,5),l=Re(e,6),d=Re(e,7);if(r.dims.length!==3&&r.dims.length!==5)throw new Error("Input query is expected to have 3 or 5 dimensions");let c=r.dims[0],h=r.dims[1],f=r.dims.length===3?r.dims[2]:t.numHeads*r.dims[4],_=h,g=0,$=0,k=Math.floor(f/t.numHeads);if(l&&d&&B.size(l.dims)&&B.size(d.dims)){if(l.dims.length!==4)throw new Error('Input "past_key" is expected to have 4 dimensions');if(l.dims[0]!==c||l.dims[1]!==t.numHeads||l.dims[3]!==k)throw new Error('Input "past_key" shape (batch_size, num_heads, past_sequence_length, head_size)');if(d.dims[0]!==c||d.dims[1]!==t.numHeads||d.dims[3]!==k)throw new Error('Input "past_value" shape (batch_size, num_heads, past_sequence_length, head_size)');if(l.dims[2]!==d.dims[2])throw new Error('Input "past_key" and "past_value" shall have same dim 2 (past_sequence_length)');if(d.dims.length!==4)throw new Error('Input "past_value" is expected to have 4 dimensions');g=l.dims[2],$=l.dims[2]}else if(l&&B.size(l.dims)||d&&B.size(d.dims))throw new Error('Input "past_key" and "past_value" shall be both present or both absent');let b;if(i&&B.size(i.dims)>0){if(r.dims.length!==3)throw new Error('Input "query" is expected to have 3 dimensions when key is given');if(i.dims.length<3||i.dims.length>5)throw new Error('Input "key" is expected to have 3, 4, or 5 dimensions');if(r.dims[0]!==i.dims[0])throw new Error('Input "query" and "key" shall have same dim 0 (batch size)');if(i.dims.length===3){if(i.dims[2]!==r.dims[2])throw new Error('Input "query" and "key" shall have same dim 2 (hidden_size)');b=2,_=i.dims[1]}else if(i.dims.length===5){if(i.dims[2]!==t.numHeads||i.dims[3]!==2||i.dims[4]!==k)throw new Error('Expect "key" shape (batch_size, kv_sequence_length, num_heads, 2, head_size) for packed kv');if(n)throw new Error('Expect "value" be none when "key" has packed kv format.');b=5,_=i.dims[1]}else{if(i.dims[1]!==t.numHeads||i.dims[3]!==k)throw new Error('Expect "key" shape (batch_size, num_heads, kv_sequence_length, head_size) for past_key');b=0,_=i.dims[2]}}else{if(r.dims.length!==5)throw new Error('Input "query" is expected to have 5 dimensions when key is empty');if(r.dims[2]!==t.numHeads||r.dims[3]!==3)throw new Error('Expect "query" shape (batch_size, kv_sequence_length, num_heads, 3, head_size) for packed kv');b=3}if(a&&B.size(a.dims)>0){if(a.dims.length!==1)throw new Error('Input "bias" is expected to have 1 dimension');if(i&&i.dims.length===5&&i.dims[3]===2)throw new Error("bias is not allowed for packed kv.")}let w=g+_,v=0;if(s&&B.size(s.dims)>0){v=8;let z=s.dims;throw z.length===1?z[0]===c?v=1:z[0]===3*c+2&&(v=3):z.length===2&&z[0]===c&&z[1]===w&&(v=5),v===8?new Error('Input "key_padding_mask" shape shall be (batch_size) or (batch_size, total_sequence_length)'):new Error("Mask not supported")}let T=!1,I=f;if(n&&B.size(n.dims)>0){if(n.dims.length!==3&&n.dims.length!==4)throw new Error('Input "value" is expected to have 3 or 4 dimensions');if(r.dims[0]!==n.dims[0])throw new Error('Input "query" and "value" shall have same dim 0 (batch_size)');if(n.dims.length===3){if(_!==n.dims[1])throw new Error('Input "key" and "value" shall have the same dim 1 (kv_sequence_length)');I=n.dims[2]}else{if(_!==n.dims[2])throw new Error('Input "key" and "value" shall have the same dim 2 (kv_sequence_length)');I=n.dims[1]*n.dims[3],T=!0}}let E=!1;if(s&&B.size(s.dims)>0)throw new Error("Key padding mask is not supported");if(o&&B.size(o.dims)>0){if(o.dims.length!==4)throw new Error('Input "attention_bias" is expected to have 4 dimensions');if(o.dims[0]!==c||o.dims[1]!==t.numHeads||o.dims[2]!==h||o.dims[3]!==w)throw new Error('Expect "attention_bias" shape (batch_size, num_heads, sequence_length, total_sequence_length)')}return{batchSize:c,sequenceLength:h,pastSequenceLength:g,kvSequenceLength:_,totalSequenceLength:w,maxSequenceLength:$,inputHiddenSize:0,hiddenSize:f,vHiddenSize:I,headSize:k,vHeadSize:Math.floor(I/t.numHeads),numHeads:t.numHeads,isUnidirectional:!1,pastPresentShareBuffer:!1,maskFilterValue:t.maskFilterValue,maskType:v,scale:t.scale,broadcastResPosBias:E,passPastInKv:T,qkvFormat:b}},Wd=e=>fe({...e}),On=fe({perm:[0,2,1,3]}),Vd=(e,t,r,i,n,a,s)=>{let o=[i,n,a],l=B.size(o),d=[{type:12,data:l},{type:12,data:s},{type:12,data:a}],c=h=>{let f=K("qkv_with_bias",t.dataType,o),_=R("qkv",t.dataType,o),g=R("bias",r.dataType,o),$=[{name:"output_size",type:"u32"},{name:"bias_offset",type:"u32"},{name:"hidden_size",type:"u32"}];return`
  ${h.registerUniforms($).declareVariables(_,g,f)}
  ${h.mainStart()}
    ${h.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let bias_offset_idx = (global_idx % uniforms.hidden_size) + uniforms.bias_offset;

    qkv_with_bias[global_idx] = qkv[global_idx] + bias[bias_offset_idx];
  }`};return e.compute({name:"MultiHeadAttentionAddBias",shaderCache:{inputDependencies:["type","type"]},getRunData:()=>({outputs:[{dims:o,dataType:t.dataType,gpuDataType:0}],dispatchGroup:{x:Math.ceil(l/64)},programUniforms:d}),getShaderSource:c},{inputs:[t,r],outputs:[-1]})[0]},cr=(e,t,r,i,n,a,s,o)=>{let l=a;if(s&&B.size(s.dims)>0){if(i===1)throw new Error("AddBiasReshape is not implemented. Please export your model with packed QKV or KV");return l=Vd(e,a,s,t,i,r*n,o),l=l.reshape([t,i,r,n]),r===1||i===1?l:e.compute(Le(l,On.perm),{inputs:[l],outputs:[-1]})[0]}else return a.dims.length===3&&(l=a.reshape([t,i,r,n])),r===1||i===1?l:e.compute(Le(l,On.perm),{inputs:[l],outputs:[-1]})[0]},Gd=(e,t)=>{let r=qd(e.inputs,t),i=e.inputs[0],n=Re(e.inputs,1),a=Re(e.inputs,2),s=Re(e.inputs,3),o=Re(e.inputs,4),l=Re(e.inputs,5),d=Re(e.inputs,6),c=Re(e.inputs,7);if(i.dims.length===5)throw new Error("Packed QKV is not implemented");if(n?.dims.length===5)throw new Error("Packed KV is not implemented");let h=n&&a&&n.dims.length===4&&a.dims.length===4,f=cr(e,r.batchSize,r.numHeads,r.sequenceLength,r.headSize,i,s,0);if(h)return sr(e,f,n,a,o,void 0,d,c,l,r);if(!n||!a)throw new Error("key and value must be provided");let _=cr(e,r.batchSize,r.numHeads,r.kvSequenceLength,r.headSize,n,s,r.hiddenSize),g=cr(e,r.batchSize,r.numHeads,r.kvSequenceLength,r.vHeadSize,a,s,2*r.hiddenSize);sr(e,f,_,g,o,void 0,d,c,l,r)}}),Hd,jd,Kd,Zd,Bn,Qd,Xd,Yd=U(()=>{"use strict";ee(),re(),be(),ie(),Hd=e=>{if(!e||e.length<1)throw new Error("too few inputs")},jd=(e,t)=>{let r=[],i=t.numOutputs;return e[1].dims[0]>0&&(e[1].getBigInt64Array().forEach(n=>r.push(Number(n))),i=r.length),fe({numOutputs:i,axis:t.axis,splitSizes:r})},Kd=e=>`
fn calculateOutputIndex(index: u32) -> u32 {
    for (var i: u32 = 0u; i < ${e}u; i += 1u ) {
    if (index < ${Q("uniforms.size_in_split_axis","i",e)}) {
        return i;
    }
    }
    return ${e}u;
}`,Zd=e=>{let t=e.length,r=[];for(let i=0;i<t;++i){let n=e[i].setByIndices("indices","input[global_idx]");t===1?r.push(n):i===0?r.push(`if (output_number == ${i}u) { ${n} }`):i===t-1?r.push(`else { ${n} }`):r.push(`else if (output_number == ${i}) { ${n} }`)}return`
      fn writeBufferData(output_number: u32, indices: ${e[0].type.indices}, global_idx: u32) {
        ${r.join(`
`)}
      }`},Bn=(e,t)=>{let r=e[0].dims,i=B.size(r),n=e[0].dataType,a=B.normalizeAxis(t.axis,r.length),s=new Array(t.numOutputs),o=R("input",n,r.length),l=new Array(t.numOutputs),d=[],c=[],h=0,f=[{type:12,data:i}];for(let g=0;g<t.numOutputs;g++){h+=t.splitSizes[g],l[g]=h;let $=r.slice();$[a]=t.splitSizes[g],c.push($),s[g]=K(`output${g}`,n,$.length),d.push({dims:c[g],dataType:e[0].dataType})}f.push({type:12,data:l},...X(r,...c));let _=g=>`
  ${g.registerUniform("input_size","u32").registerUniform("size_in_split_axis","u32",l.length).declareVariables(o,...s)}
  ${Kd(l.length)}
  ${Zd(s)}

  ${g.mainStart()}
    ${g.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.input_size")}

    var indices = ${o.offsetToIndices("global_idx")};
    var index = ${o.indicesGet("indices",a)};
    let output_number = calculateOutputIndex(index);
    if (output_number != 0) {
      index -= ${Q("uniforms.size_in_split_axis","output_number - 1u",l.length)};
      ${o.indicesSet("indices",a,"index")};
    }
    writeBufferData(output_number, indices, global_idx);
  }`;return{name:"Split",shaderCache:{hint:t.cacheKey,inputDependencies:["rank"]},getShaderSource:_,getRunData:()=>({outputs:d,dispatchGroup:{x:Math.ceil(i/64)},programUniforms:f})}},Qd=(e,t)=>{Hd(e.inputs);let r=e.inputs.length===1?t:jd(e.inputs,t);e.compute(Bn(e.inputs,r),{inputs:[0]})},Xd=e=>{let t=e.axis,r=e.splitSizes,i=e.numOutputs<0?r.length:e.numOutputs;if(i!==r.length)throw new Error("numOutputs and splitSizes length must be equal");return fe({axis:t,numOutputs:i,splitSizes:r})}}),Jd,Fr,ep,tp=U(()=>{"use strict";ee(),re(),be(),ie(),Jd=(e,t)=>{let[r,i,n,a]=e,{numHeads:s,rotaryEmbeddingDim:o}=t;if(r.dims.length!==3&&r.dims.length!==4)throw new Error(`Input 'x' is expected to have 3 or 4 dimensions, got ${r.dims.length}`);if(!B.areEqual(i.dims,[])&&!B.areEqual(i.dims,[1])&&i.dims.length!==2)throw new Error(`Input 'position_ids' is expected to have 0, 1, or 2 dimensions, got ${i.dims.length}`);if(n.dims.length!==2)throw new Error(`Input 'cos_cache' is expected to have 2 dimensions, got ${n.dims.length}`);if(a.dims.length!==2)throw new Error(`Input 'sin_cache' is expected to have 2 dimensions, got ${a.dims.length}`);if(!B.areEqual(n.dims,a.dims))throw new Error("Inputs 'cos_cache' and 'sin_cache' are expected to have the same shape");if(o>0&&s===0)throw new Error("num_heads must be provided if rotary_embedding_dim is specified");let l=r.dims[0],d=r.dims[r.dims.length-2],c=n.dims[0],h=B.sizeFromDimension(r.dims,1)/d,f=o===0?n.dims[1]*2:h/s;if(o>f)throw new Error("rotary_embedding_dim must be less than or equal to head_size");if(i.dims.length===2){if(l!==i.dims[0])throw new Error(`Input 'position_ids' dimension 0 should be of size batch_size, got ${i.dims[0]}`);if(d!==i.dims[1])throw new Error(`Input 'position_ids' dimension 1 should be of size sequence_length, got ${i.dims[1]}`)}if(d>c)throw new Error("Updating cos_cache and sin_cache in RotaryEmbedding is not currently supported");if(f/2!==n.dims[1]&&o/2!==n.dims[1])throw new Error(`Input 'cos_cache' dimension 1 should be same as head_size / 2 or rotary_embedding_dim / 2, got ${n.dims[1]}`)},Fr=(e,t)=>{let{interleaved:r,numHeads:i,rotaryEmbeddingDim:n,scale:a}=t,s=e[0].dims[0],o=B.sizeFromDimension(e[0].dims,1),l=e[0].dims[e[0].dims.length-2],d=o/l,c=e[2].dims[1],h=n===0?c*2:d/i,f=new Array(s,l,d/h,h-c),_=B.computeStrides(f),g=[{type:1,data:a},{type:12,data:f},{type:12,data:_},...e[0].dims.length===3?new Array({type:12,data:[o,d,h,1]}):[],...e[0].dims.length===4?new Array({type:12,data:[o,h,l*h,1]}):[],...X(e[0].dims,e[1].dims,e[2].dims,e[3].dims,e[0].dims)],$=k=>{let b=R("input",e[0].dataType,e[0].dims.length),w=R("position_ids",e[1].dataType,e[1].dims.length),v=R("cos_cache",e[2].dataType,e[2].dims.length),T=R("sin_cache",e[3].dataType,e[3].dims.length),I=K("output",e[0].dataType,e[0].dims.length);return k.registerUniforms([{name:"scale",type:"f32"},{name:"global_shape",type:"u32",length:f.length},{name:"global_strides",type:"u32",length:_.length},{name:"input_output_strides",type:"u32",length:_.length}]),`
        ${k.declareVariables(b,w,v,T,I)}

        ${k.mainStart(Kt)}
          let half_rotary_emb_dim = uniforms.${v.name}_shape[1];
          let bsnh = global_idx / uniforms.global_strides % uniforms.global_shape;
          let size = uniforms.global_shape[0] * uniforms.global_strides[0];
          ${k.guardAgainstOutOfBoundsWorkgroupSizes("size")}

          if (bsnh[3] < half_rotary_emb_dim) {
            let position_ids_idx =
                ${w.broadcastedIndicesToOffset("bsnh.xy",K("",w.type.tensor,2))};
            let position_id =
                u32(${w.getByOffset("position_ids_idx")}) + select(0, bsnh[1], position_ids_idx == 0);
            let i = dot(bsnh, uniforms.input_output_strides) + select(0, bsnh[3], ${r});
            let j = i + select(half_rotary_emb_dim, 1, ${r});
            let re = ${b.getByOffset("i")} * ${v.get("position_id","bsnh[3]")} -
                ${b.getByOffset("j")} * ${T.get("position_id","bsnh[3]")};
            ${I.setByOffset("i","re")}
            let im = ${b.getByOffset("i")} * ${T.get("position_id","bsnh[3]")} +
                ${b.getByOffset("j")} * ${v.get("position_id","bsnh[3]")};
            ${I.setByOffset("j","im")}
          } else {
            let k = dot(bsnh, uniforms.input_output_strides) + half_rotary_emb_dim;
            ${I.setByOffset("k",b.getByOffset("k"))}
          }
        }`};return{name:"RotaryEmbedding",shaderCache:{hint:fe({interleaved:r}).cacheKey,inputDependencies:["rank","rank","rank","rank"]},getShaderSource:$,getRunData:()=>({outputs:[{dims:e[0].dims,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(B.size(f)/Kt)},programUniforms:g})}},ep=(e,t)=>{Jd(e.inputs,t),e.compute(Fr(e.inputs,t))}}),rp,ip,Mn,np,ap,kg=U(()=>{"use strict";be(),ee(),nn(),Fd(),Yd(),ft(),tp(),ie(),rp=(e,t)=>{if(t.doRotary&&e.length<=7)throw new Error("cos_cache and sin_cache inputs are required if do_rotary is specified");let r=e[0],i=e[1],n=e[2],a=e[3],s=e[4];if(t.doRotary!==0&&e.length<=7)throw new Error("cos_cast and sin_cache are expected if do_rotary attribute is non-zero");if(t.localWindowSize!==-1)throw new Error("Local attention is not supported");if(t.softcap!==0)throw new Error("Softcap is not supported");if(t.rotaryInterleaved!==0)throw new Error("Rotary interleaved is not supported");if(t.smoothSoftmax)throw new Error("Smooth softmax is not supported");if(r.dims.length!==3&&r.dims.length!==5)throw new Error("Input query is expected to have 3 or 5 dimensions");let o=!1,l=r.dims[0],d=r.dims[1],c=r.dims.length===3?o?r.dims[2]/3:r.dims[2]:t.numHeads*r.dims[4],h=d,f=0,_=!i||i.dims.length===0,g=Math.floor(_?c/(t.numHeads+2*t.kvNumHeads):c/t.numHeads);_&&(c=g*t.numHeads);let $=a&&a.dims.length!==0,k=s&&s.dims.length!==0;if($&&a.dims.length===4&&a.dims[0]===l&&a.dims[1]!==t.kvNumHeads&&a.dims[2]===t.kvNumHeads&&a.dims[3]===g)throw new Error("BSNH pastKey/pastValue is not supported");if($&&k){if(a.dims.length!==4)throw new Error('Input "past_key" is expected to have 4 dimensions');if(s.dims.length!==4)throw new Error('Input "past_value" is expected to have 4 dimensions');f=a.dims[2]}else if($||k)throw new Error('Input "past_key" and "past_value" shall be both present or both absent');let b=1;if(i&&i.dims.length>0){if(r.dims.length!==3)throw new Error('Input "query" is expected to have 3 dimensions when key is given');if(i.dims.length<3||i.dims.length>5)throw new Error('Input "key" is expected to have 3, 4, or 5 dimensions');if(r.dims[0]!==i.dims[0])throw new Error('Input "query" and "key" shall have same dim 0 (batch size)');if(i.dims.length===3){if(r.dims[2]%i.dims[2]!==0)throw new Error('Dimension 2 of "query" should be a multiple of "key"');h=i.dims[1]}else if(i.dims.length===5){if(i.dims[2]!==t.numHeads||i.dims[3]!==2||i.dims[4]!==g)throw new Error('Expect "key" shape (batch_size, kv_sequence_length, num_heads, 2, head_size) for packed kv');if(n)throw new Error('Expect "value" be none when "key" has packed kv format.');h=i.dims[1]}else{if(i.dims[1]!==t.numHeads||i.dims[3]!==g)throw new Error('Expect "key" shape (batch_size, num_heads, kv_sequence_length, head_size) for past_key');h=i.dims[2]}}else{if(r.dims.length!==3&&r.dims.length!==5)throw new Error('Input "query" is expected to have 3 or 5 dimensions when key is empty');if(r.dims.length===5&&(r.dims[2]!==t.numHeads||r.dims[3]!==3))throw new Error('Expect "query" shape (batch_size, kv_sequence_length, num_heads, 3, head_size) for packed kv');b=3}let w=0,v=!1,T=t.kvNumHeads?g*t.kvNumHeads:c;if(n&&n.dims.length>0){if(n.dims.length!==3&&n.dims.length!==4)throw new Error('Input "value" is expected to have 3 or 4 dimensions');if(r.dims[0]!==n.dims[0])throw new Error('Input "query" and "value" shall have same dim 0 (batch_size)');if(n.dims.length===3){if(h!==n.dims[1])throw new Error('Input "key" and "value" shall have the same dim 1 (kv_sequence_length)');T=n.dims[2]}else{if(h!==n.dims[2])throw new Error('Input "past_key" and "past_value" shall have the same dim 2 (kv_sequence_length)');T=n.dims[1]*n.dims[3],v=!0}}let I=e.length>4?e[5]:void 0;if(I){if(I.dims.length===0)throw new Error("seqlens_k must be at least 1D, got scalar.");let E=I.dims.reduce((z,x)=>z*x,1);if(E!==l)throw new Error(`seqlens_k must have batch_size (${l}) elements, got ${E}.`);for(let z=0;z<I.dims.length;z++)if(I.dims[z]!==1&&I.dims[z]!==l)throw new Error(`seqlens_k has unexpected shape. Each dimension must be 1 or batch_size (${l}), got dims[${z}] = ${I.dims[z]}.`)}return{batchSize:l,sequenceLength:d,pastSequenceLength:f,kvSequenceLength:h,totalSequenceLength:-1,maxSequenceLength:-1,inputHiddenSize:0,hiddenSize:c,vHiddenSize:T,headSize:g,vHeadSize:Math.floor(T/t.kvNumHeads),numHeads:t.numHeads,kvNumHeads:t.kvNumHeads,nReps:t.numHeads/t.kvNumHeads,pastPresentShareBuffer:!1,maskType:w,scale:t.scale,broadcastResPosBias:!1,passPastInKv:v,qkvFormat:b}},ip=fe({perm:[0,2,1,3]}),Mn=(e,t,r)=>{let i=t,n=r.kvNumHeads;return t.dims.length===3&&r.kvSequenceLength!==0&&(i=t.reshape([r.batchSize,r.kvSequenceLength,n,r.headSize]),i=e.compute(Le(i,ip.perm),{inputs:[i],outputs:[-1]})[0]),i},np=(e,t,r,i)=>{let n=7,a=["type","type"],s=[e*t],o=e*t,l=[{type:12,data:o},{type:12,data:t},{type:12,data:e}],d=c=>{let h=R("seq_lens",r.dataType,r.dims),f=R("total_seq_lens",i.dataType,i.dims),_=K("pos_ids",n,s),g=[{name:"output_size",type:"u32"},{name:"sequence_length",type:"u32"},{name:"batch_size",type:"u32"}];return`
  ${c.registerUniforms(g).declareVariables(h,f,_)}
  ${c.mainStart()}
    ${c.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let total_sequence_length = u32(${f.getByOffset("0")});
    let is_subsequent_prompt = uniforms.sequence_length > 1 && uniforms.sequence_length != total_sequence_length;
    let is_first_prompt = !is_subsequent_prompt && uniforms.sequence_length == total_sequence_length;
    let batch_idx = global_idx / uniforms.sequence_length;
    let sequence_idx = i32(global_idx % uniforms.sequence_length);
    var pos_id: i32 = 0;
    let seqlen = ${h.getByOffset("batch_idx")};
    let total_seqlen = seqlen + 1;
    if (is_first_prompt) {
      if (sequence_idx < total_seqlen) {
        pos_id = sequence_idx;
      } else {
        pos_id = 1;
      }
      ${_.setByOffset("global_idx","pos_id")}
    } else if (is_subsequent_prompt) {
      let past_seqlen = total_seqlen - i32(uniforms.sequence_length);
      if (past_seqlen + sequence_idx < total_seqlen) {
        pos_id = past_seqlen + sequence_idx;
      } else {
        pos_id = 1;
      }
      ${_.setByOffset("global_idx","pos_id")}
    } else if (global_idx < uniforms.batch_size) {
      ${_.setByOffset("global_idx","seqlen")}
    };
  }
  `};return{name:"GeneratePositionIds",shaderCache:{hint:`${e};${t}`,inputDependencies:a},getRunData:()=>({outputs:[{dims:s,dataType:n}],dispatchGroup:{x:Math.ceil(o/64)},programUniforms:l}),getShaderSource:d}},ap=(e,t)=>{if(e.inputs.length>14&&e.inputs[14]||e.inputs.length>15&&e.inputs[15])throw new Error("GroupQueryAttention (JSEP): q_norm_weight / k_norm_weight inputs are not supported. The per-head Q/K RMS normalization prologue is implemented only on the CUDA and native WebGPU EPs.");let r=rp(e.inputs,t);if(e.inputs[0].dims.length===5)throw new Error("Packed QKV is not implemented");if(e.inputs[1]?.dims.length===5)throw new Error("Packed KV is not implemented");let i=e.inputs[0],n=e.inputs[1]&&e.inputs[1].dims.length>0?e.inputs[1]:void 0,a=e.inputs[2]&&e.inputs[2].dims.length>0?e.inputs[2]:void 0,s=e.inputs[3]&&e.inputs[3].dims.length!==0?e.inputs[3]:void 0,o=e.inputs[4]&&e.inputs[4].dims.length!==0?e.inputs[4]:void 0,l=e.inputs.length>4?e.inputs[5]:void 0,d=e.inputs.length>5?e.inputs[6]:void 0,c=r.kvNumHeads?r.kvNumHeads:r.numHeads,h=fe({axis:2,numOutputs:3,splitSizes:[r.numHeads*r.headSize,c*r.headSize,c*r.headSize]}),[f,_,g]=!n&&!a?e.compute(Bn([i],h),{inputs:[i],outputs:[-1,-1,-1]}):[i,n,a],$,k;if(t.doRotary){let T=e.compute(np(r.batchSize,r.sequenceLength,l,d),{inputs:[l,d],outputs:[-1]})[0],I=e.inputs[7],E=e.inputs[8],z=fe({interleaved:t.rotaryInterleaved!==0,numHeads:r.numHeads,rotaryEmbeddingDim:0,scale:t.scale}),x=[f,T,I,E],N=[-1];$=e.compute(Fr(x,z),{inputs:x,outputs:N})[0],x.splice(0,1,_);let D=fe({interleaved:t.rotaryInterleaved!==0,numHeads:r.kvNumHeads,rotaryEmbeddingDim:0,scale:t.scale});k=e.compute(Fr(x,D),{inputs:x,outputs:N})[0]}let b=cr(e,r.batchSize,r.numHeads,r.sequenceLength,r.headSize,t.doRotary?$:f,void 0,0),w=Mn(e,t.doRotary?k:_,r),v=Mn(e,g,r);sr(e,b,w,v,void 0,void 0,s,o,void 0,r,l,d)}}),Rn,sp,op,up,Tg=U(()=>{"use strict";ee(),re(),ft(),ie(),Rn=(e,t,r,i,n,a,s,o)=>{let l=$e(a),d=l===1?"f32":`vec${l}f`,c=l===1?"vec2f":`mat2x${l}f`,h=n*s,f=64;h===1&&(f=256);let _=[n,s,a/l],g=[n,s,2],$=["rank","type","type"],k=[];k.push(...X(_,g));let b=w=>{let v=R("x",t.dataType,3,l),T=R("scale",r.dataType,r.dims),I=R("bias",i.dataType,i.dims),E=K("output",1,3,2),z=[v,T,I,E];return`
  var<workgroup> workgroup_shared : array<${c}, ${f}>;
  const workgroup_size = ${f}u;
  ${w.declareVariables(...z)}
  ${w.mainStart(f)}
    let batch = workgroup_index / uniforms.x_shape[1];
    let channel = workgroup_index % uniforms.x_shape[1];
    let hight = uniforms.x_shape[2];
    // initialize workgroup memory
    var sum = ${d}(0);
    var squared_sum = ${d}(0);
    for (var h = local_idx; h < hight; h += workgroup_size) {
      let value = ${d}(${v.get("batch","channel","h")});
      sum += value;
      squared_sum += value * value;
    }
    workgroup_shared[local_idx] = ${c}(sum, squared_sum);
    workgroupBarrier();

    for (var currSize = workgroup_size >> 1;  currSize > 0; currSize = currSize >> 1) {
      if (local_idx < currSize) {
        workgroup_shared[local_idx] = workgroup_shared[local_idx] + workgroup_shared[local_idx + currSize];
      }
      workgroupBarrier();
    }
    if (local_idx == 0) {
      let sum_final = ${ht("workgroup_shared[0][0]",l)} / f32(hight * ${l});
      let squared_sum_final = ${ht("workgroup_shared[0][1]",l)} / f32(hight * ${l});

      let inv_std_dev = inverseSqrt(squared_sum_final - sum_final * sum_final + f32(${o}));
      let channel_scale = inv_std_dev * f32(scale[channel]);
      let channel_shift = f32(bias[channel]) - sum_final * channel_scale;
      output[workgroup_index] = vec2f(channel_scale, channel_shift);
    }
  }`};return e.compute({name:"InstanceNormComputeChannelScaleShift",shaderCache:{hint:`${l};${o};${f}`,inputDependencies:$},getRunData:()=>({outputs:[{dims:g,dataType:1}],dispatchGroup:{x:h},programUniforms:k}),getShaderSource:b},{inputs:[t,r,i],outputs:[-1]})[0]},sp=(e,t,r)=>{let i=t[0].dims,n=i,a=2,s=i[0],o=i[1],l=B.sizeFromDimension(i,a),d=$e(l),c=B.size(n)/d,h=Rn(e,t[0],t[1],t[2],s,l,o,r.epsilon),f=[s,o,l/d],_=[s,o],g=["type","none"],$=k=>{let b=R("x",t[0].dataType,f.length,d),w=R("scale_shift",1,_.length,2),v=K("output",t[0].dataType,f.length,d),T=[b,w,v];return`
  ${k.registerUniform("output_size","u32").declareVariables(...T)}
  ${k.mainStart()}
  ${k.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
      let outputIndices = ${v.offsetToIndices("global_idx")};
      let batch = outputIndices[0];
      let channel = outputIndices[1];
      let scale_shift = ${w.getByIndices("vec2<u32>(batch, channel)")};
      let value = ${b.getByOffset("global_idx")} * ${v.type.value}(scale_shift.x) + ${v.type.value}(scale_shift.y);
      ${v.setByOffset("global_idx","value")};
  }`};e.compute({name:"InstanceNormalization",shaderCache:{hint:`${d}`,inputDependencies:g},getRunData:()=>({outputs:[{dims:n,dataType:t[0].dataType}],dispatchGroup:{x:Math.ceil(c/64)},programUniforms:[{type:12,data:c},...X(f,_,f)]}),getShaderSource:$},{inputs:[t[0],h]})},op=(e,t,r)=>{let i=t[0].dims,n=i,a=i[0],s=i[i.length-1],o=B.sizeFromDimension(i,1)/s,l=$e(s),d=B.size(n)/l,c=[{type:12,data:o},{type:12,data:Math.floor(s/l)}],h=["type","type"],f=!1,_=[0,i.length-1];for(let b=0;b<i.length-2;b++)f=f||i[b+1]!==1,_.push(b+1);f=f&&i[i.length-1]!==1;let g=f?e.compute(Le(e.inputs[0],_),{inputs:[e.inputs[0]],outputs:[-1]})[0]:e.inputs[0].reshape(Array.from({length:i.length},(b,w)=>i[_[w]])),$=Rn(e,g,t[1],t[2],a,o,s,r.epsilon),k=b=>{let w=Ee(t[0].dataType),v=l===1?"vec2f":`mat${l}x2f`,T=z=>{let x=z===0?"x":"y",N=l===1?"f32":`vec${l}f`;switch(l){case 1:return`${w}(${N}(scale.${x}))`;case 2:return`vec2<${w}>(${N}(scale[0].${x}, scale[1].${x}))`;case 4:return`vec4<${w}>(${N}(scale[0].${x}, scale[1].${x}, scale[2].${x}, scale[3].${x}))`;default:throw new Error(`Not supported compoents ${l}`)}},I=R("input",t[0].dataType,t[0].dims,l),E=K("output",t[0].dataType,n,l);return`
  @group(0) @binding(0) var<storage, read> input : array<${I.type.storage}>;
  @group(0) @binding(1) var<storage, read> scale_input : array<${v}>;
  @group(0) @binding(2) var<storage, read_write> output : array<${E.type.storage}>;
  struct Uniforms {H: u32, C : u32};
  @group(0) @binding(3) var<uniform> uniforms: Uniforms;

  ${b.mainStart()}
    let current_image_number = global_idx / (uniforms.C * uniforms.H);
    let current_channel_number = global_idx % uniforms.C;

    let scale_offset = current_image_number * uniforms.C + current_channel_number;
    let scale = scale_input[scale_offset];
    output[global_idx] = fma(input[global_idx], ${T(0)}, ${T(1)});
  }`};e.compute({name:"InstanceNormalizationNHWC",shaderCache:{hint:`${l}`,inputDependencies:h},getRunData:()=>({outputs:[{dims:n,dataType:t[0].dataType}],dispatchGroup:{x:Math.ceil(d/64)},programUniforms:c}),getShaderSource:k},{inputs:[t[0],$]})},up=(e,t)=>{t.format==="NHWC"?op(e,e.inputs,t):sp(e,e.inputs,t)}}),lp,dp,pp,Ig=U(()=>{"use strict";ee(),re(),ie(),lp=e=>{if(!e||e.length<2)throw new Error("layerNorm requires at least 2 inputs.")},dp=(e,t,r)=>{let i=t.simplified,n=e[0].dims,a=e[1],s=!i&&e[2],o=n,l=B.normalizeAxis(t.axis,n.length),d=B.sizeToDimension(n,l),c=B.sizeFromDimension(n,l),h=B.size(a.dims),f=s?B.size(s.dims):0;if(h!==c||s&&f!==c)throw new Error(`Size of X.shape()[axis:] == ${c}.
       Size of scale and bias (if provided) must match this.
       Got scale size of ${h} and bias size of ${f}`);let _=[];for(let I=0;I<n.length;++I)I<l?_.push(n[I]):_.push(1);let g=$e(c),$=["type","type"],k=[{type:12,data:d},{type:1,data:c},{type:12,data:Math.floor(c/g)},{type:1,data:t.epsilon}];s&&$.push("type");let b=r>1,w=r>2,v=I=>{let E=Ee(e[0].dataType),z=[R("x",e[0].dataType,e[0].dims,g),R("scale",a.dataType,a.dims,g)];s&&z.push(R("bias",s.dataType,s.dims,g)),z.push(K("output",e[0].dataType,o,g)),b&&z.push(K("mean_data_output",1,_)),w&&z.push(K("inv_std_output",1,_));let x=[{name:"norm_count",type:"u32"},{name:"norm_size",type:"f32"},{name:"norm_size_vectorized",type:"u32"},{name:"epsilon",type:"f32"}];return`
  ${I.registerUniforms(x).declareVariables(...z)}
  ${I.mainStart()}
    ${I.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.norm_count")}
    let offset = global_idx * uniforms.norm_size_vectorized;
    var mean_vector = ${Qi("f32",g)};
    var mean_square_vector = ${Qi("f32",g)};

    for (var h: u32 = 0u; h < uniforms.norm_size_vectorized; h++) {
      let value = ${Zt(E,g,"x[h + offset]")};
      mean_vector += value;
      mean_square_vector += value * value;
    }
    let mean = ${ht("mean_vector",g)} / uniforms.norm_size;
    let inv_std_dev = inverseSqrt(${ht("mean_square_vector",g)} / uniforms.norm_size ${i?"":"- mean * mean"} + uniforms.epsilon);

    for (var j: u32 = 0; j < uniforms.norm_size_vectorized; j++) {
      let f32input = ${Zt(E,g,"x[j + offset]")};
      let f32scale = ${Zt(E,g,"scale[j]")};
      output[j + offset] = ${z[0].type.value}((f32input ${i?"":"- mean"}) * inv_std_dev * f32scale
        ${s?`+ ${Zt(E,g,"bias[j]")}`:""}
      );
    }

    ${b?"mean_data_output[global_idx] = mean":""};
    ${w?"inv_std_output[global_idx] = inv_std_dev":""};
  }`},T=[{dims:o,dataType:e[0].dataType}];return b&&T.push({dims:_,dataType:1}),w&&T.push({dims:_,dataType:1}),{name:"LayerNormalization",shaderCache:{hint:`${g};${r};${i}`,inputDependencies:$},getRunData:()=>({outputs:T,dispatchGroup:{x:Math.ceil(d/64)},programUniforms:k}),getShaderSource:v}},pp=(e,t)=>{lp(e.inputs),e.compute(dp(e.inputs,t,e.outputCount))}}),cp,hp,Eg=U(()=>{"use strict";re(),cn(),gn(),cp=e=>{if(!e||e.length!==2)throw new Error("MatMul requires 2 inputs.");if(e[0].dims[e[0].dims.length-1]!==e[1].dims[e[1].dims.length-2])throw new Error("shared dimension does not match.")},hp=e=>{cp(e.inputs);let t=jt.calcShape(e.inputs[0].dims,e.inputs[1].dims,!0);if(!t)throw new Error("Can't use matmul on the given tensors");let r=t[t.length-1],i=e.inputs[0].dims[e.inputs[0].dims.length-1];if(r<8&&i<8)e.compute(pn(e.inputs,{activation:""},t));else{let n=t[t.length-2],a=B.size(e.inputs[0].dims.slice(0,-2)),s=B.size(e.inputs[1].dims.slice(0,-2));if(a!==1&&n===1&&s===1){let o=e.inputs[0].reshape([1,a,i]),l=e.inputs[1].reshape([1,i,r]),d=[1,a,r],c=[o,l];e.compute(Lr(c,{activation:""},t,d),{inputs:c})}else e.compute(Lr(e.inputs,{activation:""},t))}}}),fp,mp,gp,yp,_p,Cg=U(()=>{"use strict";ee(),re(),be(),ie(),fp=(e,t)=>{if(e.length<3||e.length>4)throw new Error("MatMulNBits requires 3 or 4 inputs");let r=e[0],i=r.dims.length;if(r.dims[i-1]!==t.k)throw new Error("The last dim of input shape does not match the k value");let n=Math.floor((t.k+t.blockSize-1)/t.blockSize),a=t.blockSize/8*t.bits,s=e[1];if(!B.areEqual(s.dims,[t.n,n,a]))throw new Error("The second inputs must be 3D tensor with shape N X nBlocksPerCol X blobSize");let o=e[2].dims;if(B.size(o)!==t.n*n)throw new Error("scales input size error.");if(e.length===4){let l=e[3].dims,d=t.n*(t.bits===8?n:Math.floor((n*t.bits+7)/8));if(B.size(l)!==d)throw new Error("zeroPoints input size error.")}},mp=(e,t)=>{let r=e[0].dims,i=r.length,n=r[i-2],a=t.k,s=t.n,o=r.slice(0,i-2),l=B.size(o),d=e[1].dims[2]/4,c=e[0].dataType,h=$e(t.k),f=$e(d),_=$e(s),g=o.concat([n,s]),$=n>1&&s/_%2===0?2:1,k=B.size(g)/_/$,b=64,w=[],v=[l,n,a/h],T=B.convertShape(e[1].dims).slice();T.splice(-1,1,d/f),w.push(...X(v)),w.push(...X(T)),w.push(...X(e[2].dims)),e.length===4&&w.push(...X(B.convertShape(e[3].dims)));let I=[l,n,s/_];w.push(...X(I));let E=z=>{let x=v.length,N=R("a",e[0].dataType,x,h),D=R("b",12,T.length,f),H=R("scales",e[2].dataType,e[2].dims.length),Z=[N,D,H],J=e.length===4?R("zero_points",12,e[3].dims.length):void 0;J&&Z.push(J);let O=I.length,W=K("output",e[0].dataType,O,_),Y=Ee(e[0].dataType),L=(()=>{switch(h){case 1:return`array<${Y}, 8>`;case 2:return`mat4x2<${Y}>`;case 4:return`mat2x4<${Y}>`;default:throw new Error(`${h}-component is not supported.`)}})(),se=Math.floor(32/t.bits),ne=Math.floor(se/8),te=()=>{let j="";for(let V=0;V<ne;V++){let Se=V*t.bits*4,Xe=Se+t.bits;j+=`
          // reuse a data (pass ${V})
            var input_offset${V>0?V:""} = ${V===0?N.indicesToOffset(`${N.type.indices}(batch, row, word_offset)`):"input_offset"};
            var a_data${V>0?V:""}: ${L};
            for (var j${V>0?V:""}: u32 = 0; j${V>0?V:""} < ${8/h}; j${V>0?V:""}++) {
              a_data${V>0?V:""}[j${V>0?V:""}] = ${N.getByOffset(`input_offset${V>0?V:""}`)};
              input_offset${V>0?V:""}++;
            }
          `;for(let Be=0;Be<_*$;Be++)j+=`
            b_value = ${f===1?`b${Be}_data`:`b${Be}_data[i]`};
            ${t.bits===2?`{
              let half_word = b_value >> ${V*16}u;
              let byte_lo = half_word & 0xFFu;
              let byte_hi = (half_word >> 8u) & 0xFFu;
              let spread_word = (byte_lo & 0xFu) | ((byte_lo >> 4u) << 8u) | ((byte_hi & 0xFu) << 16u) | ((byte_hi >> 4u) << 24u);
              b_value_lower = unpack4xU8(spread_word & b_mask);
              b_value_upper = unpack4xU8((spread_word >> 2u) & b_mask);
            }`:`b_value_lower = unpack4xU8((b_value >> ${Se}u) & b_mask);
            b_value_upper = unpack4xU8((b_value >> ${Xe}u) & b_mask);`}
            b_quantized_values = ${L}(${Array.from({length:4},(Ie,ke)=>`${Y}(b_value_lower[${ke}]), ${Y}(b_value_upper[${ke}])`).join(", ")});
            b_dequantized_values = ${h===1?`${L}(${Array.from({length:8},(Ie,ke)=>`(b_quantized_values[${ke}] - ${J?`zero_point${Be}`:"zero_point"}) * scale${Be}`).join(", ")});`:`(b_quantized_values - ${L}(${Array(8).fill(`${J?`zero_point${Be}`:"zero_point"}`).join(",")})) * scale${Be};`};
            workgroup_shared[local_id.x * ${$} + ${Math.floor(Be/_)}]${_>1?`[${Be%_}]`:""} += ${Array.from({length:8/h},(Ie,ke)=>`${h===1?`a_data${V>0?V:""}[${ke}] * b_dequantized_values[${ke}]`:`dot(a_data${V>0?V:""}[${ke}], b_dequantized_values[${ke}])`}`).join(" + ")};
          `}return j},P=()=>{let j=`
            var col_index = col * ${_};
            ${J?`
            let zero_point_values_per_byte: u32 = ${Math.floor(8/t.bits)}u;
            let zero_point_bytes_per_col = (nBlocksPerCol + zero_point_values_per_byte - 1u) / zero_point_values_per_byte;
            var zero_point_byte_count: u32;
            var zero_point_word_index: u32;
            var zero_point_byte_offset: u32;
            let zero_point_sub_offset: u32 = block % zero_point_values_per_byte;
            var zero_point_bits_offset: u32;
            var zero_point_word: u32;`:`
            // The default zero point is ${Math.pow(2,t.bits-1)} for unsigned ${t.bits}-bit quantization.
            let zero_point = ${Y}(${Math.pow(2,t.bits-1).toFixed(1)});`}
            `;for(let V=0;V<_*$;V++)j+=`
            let scale${V} = ${H.getByOffset("col_index * nBlocksPerCol + block")};
            ${J?`
            zero_point_byte_count = col_index * zero_point_bytes_per_col + (block / zero_point_values_per_byte);
            zero_point_word_index = zero_point_byte_count >> 0x2u;
            zero_point_byte_offset = zero_point_byte_count & 0x3u;
            zero_point_bits_offset = (zero_point_byte_offset << 3) + (zero_point_sub_offset * ${t.bits}u);
            zero_point_word = ${J.getByOffset("zero_point_word_index")} >> zero_point_bits_offset;
            let zero_point${V} = ${Y}((zero_point_word) & ${t.bits===2?"0x3u":"0xFu"});`:""}
            col_index += 1;`;return j},F=()=>{let j=`col_index = col * ${_};`;for(let V=0;V<_*$;V++)j+=`
            let b${V}_data = ${D.getByIndices(`${D.type.indices}(col_index, block, word)`)};
            col_index += 1;`;return j+=`
            var b_value: u32;
            let b_mask: u32 = ${t.bits===2?"0x03030303u":"0x0F0F0F0Fu"};
            var b_value_lower: vec4<u32>;
            var b_value_upper: vec4<u32>;
            var b_quantized_values: ${L};
            var b_dequantized_values: ${L};`,j};return`
        var<workgroup> workgroup_shared: array<${W.type.value}, ${$*b}>;
        ${z.declareVariables(...Z,W)}
        ${z.mainStart([b,1,1])}
          let output_indices = ${W.offsetToIndices(`(global_idx / ${b}) * ${$}`)};
          let col = output_indices[2];
          let row = output_indices[1];
          let batch = output_indices[0];
          let nBlocksPerCol = uniforms.b_shape[1];

          for (var block = local_id.x; block < nBlocksPerCol; block += ${b}) {
            //process one block
            var word_offset: u32 = block * ${t.blockSize/h};
            ${P()}
            for (var word: u32 = 0; word < ${d}; word += ${f}) {
              ${F()}
              for (var i: u32 = 0; i < ${f}; i++) {
                ${te()}
                word_offset += ${se/h};
              }
            }
          }
          workgroupBarrier();

          if (local_id.x < ${$}) {
            var output_value: ${W.type.value} = ${W.type.value}(0);
            var workgroup_shared_offset: u32 = local_id.x;
            for (var b: u32 = 0u; b < ${b}u; b++) {
              output_value += workgroup_shared[workgroup_shared_offset];
              workgroup_shared_offset += ${$};
            }
            ${W.setByIndices(`${W.type.indices}(batch, row, col + local_id.x)`,"output_value")};
          }
        }`};return{name:"MatMulNBits",shaderCache:{hint:`${t.blockSize};${t.bits};${h};${f};${_};${$};${b}`,inputDependencies:Array(e.length).fill("rank")},getRunData:()=>({outputs:[{dims:g,dataType:c}],dispatchGroup:{x:k},programUniforms:w}),getShaderSource:E}},gp=(e,t)=>{let r=e[0].dims,i=r.length,n=r[i-2],a=t.k,s=t.n,o=r.slice(0,i-2),l=B.size(o),d=e[1].dims[2]/4,c=e[0].dataType,h=$e(t.k),f=$e(d),_=o.concat([n,s]),g=128,$=s%8===0?8:s%4===0?4:1,k=g/$,b=Math.floor(32/t.bits),w=k*f*b,v=w/h,T=w/t.blockSize,I=B.size(_)/$,E=[],z=[l,n,a/h],x=B.convertShape(e[1].dims).slice();x.splice(-1,1,d/f),E.push(...X(z)),E.push(...X(x)),E.push(...X(e[2].dims)),e.length===4&&E.push(...X(B.convertShape(e[3].dims)));let N=[l,n,s];E.push(...X(N));let D=H=>{let Z=z.length,J=R("a",e[0].dataType,Z,h),O=R("b",12,x.length,f),W=R("scales",e[2].dataType,e[2].dims.length),Y=[J,O,W],L=e.length===4?R("zero_points",12,e[3].dims.length):void 0;L&&Y.push(L);let se=N.length,ne=K("output",e[0].dataType,se),te=Ee(e[0].dataType),P=()=>{switch(h){case 1:return`
          let a_data0 = vec4<${te}>(sub_a[word_offset], sub_a[word_offset + 1], sub_a[word_offset + 2], sub_a[word_offset + 3]);
          let a_data1 = vec4<${te}>(sub_a[word_offset + 4], sub_a[word_offset + 5], sub_a[word_offset + 6], sub_a[word_offset + 7]);`;case 2:return`
          let a_data0 = vec4<${te}>(sub_a[word_offset], sub_a[word_offset + 1]);
          let a_data1 = vec4<${te}>(sub_a[word_offset + 2], sub_a[word_offset + 3]);`;case 4:return`
          let a_data0 = sub_a[word_offset];
          let a_data1 = sub_a[word_offset + 1];`;default:throw new Error(`${h}-component is not supported.`)}};return`
        var<workgroup> sub_a: array<${J.type.value}, ${v}>;
        var<workgroup> inter_results: array<array<${ne.type.value}, ${k}>, ${$}>;
        ${H.declareVariables(...Y,ne)}
        ${H.mainStart([k,$,1])}
          let output_indices = ${ne.offsetToIndices(`workgroup_index * ${$}`)};
          let col = output_indices[2];
          let row = output_indices[1];
          let batch = output_indices[0];
          let n_blocks_per_col = uniforms.b_shape[1];
          let num_tiles =  (n_blocks_per_col - 1) / ${T} + 1;

          // Loop over shared dimension.
          for (var tile: u32 = 0; tile < num_tiles; tile += 1) {
            let a_col_start = tile * ${v};
            // load one tile A data into shared memory.
            for (var a_offset = local_idx; a_offset < ${v}; a_offset += ${g})
            {
              let a_col = a_col_start + a_offset;
              if (a_col < uniforms.a_shape[2])
              {
                sub_a[a_offset] = ${J.getByIndices(`${J.type.indices}(batch, row, a_col)`)};
              } else {
                sub_a[a_offset] = ${J.type.value}(0);
              }
            }
            workgroupBarrier();

            // each thread process one block
            let b_row = col + local_id.y;
            let block = tile * ${T} + local_id.x;
            ${L?`
            let zero_point_values_per_byte: u32 = ${Math.floor(8/t.bits)}u;
            let zero_point_bytes_per_col = (n_blocks_per_col + zero_point_values_per_byte - 1u) / zero_point_values_per_byte;
            let zero_point_byte_count = b_row * zero_point_bytes_per_col + (block / zero_point_values_per_byte);
            let zero_point_word_index = zero_point_byte_count >> 0x2u;
            let zero_point_byte_offset = zero_point_byte_count & 0x3u;
            let zero_point_sub_offset: u32 = block % zero_point_values_per_byte;
            let zero_point_bits_offset = (zero_point_byte_offset << 3) + (zero_point_sub_offset * ${t.bits}u);
            let zero_point_word = ${L.getByOffset("zero_point_word_index")} >> zero_point_bits_offset;
            let zero_point = ${te}((zero_point_word) & ${t.bits===2?"0x3u":"0xFu"});`:`
            // The default zero point is ${Math.pow(2,t.bits-1)} for unsigned ${t.bits}-bit quantization.
            let zero_point = ${te}(${Math.pow(2,t.bits-1).toFixed(1)});`}
            let scale = ${W.getByOffset("b_row * n_blocks_per_col + block")};
            let b_data = ${O.getByIndices(`${O.type.indices}(b_row, block, 0)`)};
            var word_offset = local_id.x * ${t.blockSize/h};
            for (var i: u32 = 0; i < ${f}; i++) {
              let b_value = ${f===1?"b_data":"b_data[i]"};
              ${(()=>{let F=Math.floor(b/8),j="";for(let V=0;V<F;V++){let Se=V*t.bits*4,Xe=Se+t.bits;j+=`
              ${P()}
              {${t.bits===2?`
                let half_word = b_value >> ${V*16}u;
                let byte_lo = half_word & 0xFFu;
                let byte_hi = (half_word >> 8u) & 0xFFu;
                let spread_word = (byte_lo & 0xFu) | ((byte_lo >> 4u) << 8u) | ((byte_hi & 0xFu) << 16u) | ((byte_hi >> 4u) << 24u);
                let b_value_lower = unpack4xU8(spread_word & 0x03030303u);
                let b_value_upper = unpack4xU8((spread_word >> 2u) & 0x03030303u);`:`
                let b_value_lower = unpack4xU8((b_value >> ${Se}u) & 0x0F0F0F0Fu);
                let b_value_upper = unpack4xU8((b_value >> ${Xe}u) & 0x0F0F0F0Fu);`}
                let b_quantized_values = mat2x4<${te}>(${Array.from({length:4},(Be,Ie)=>`${te}(b_value_lower[${Ie}]), ${te}(b_value_upper[${Ie}])`).join(", ")});
                let b_dequantized_values = (b_quantized_values - mat2x4<${te}>(${Array(8).fill("zero_point").join(",")})) * scale;
                inter_results[local_id.y][local_id.x] += ${Array.from({length:2},(Be,Ie)=>`${`dot(a_data${Ie}, b_dequantized_values[${Ie}])`}`).join(" + ")};
              }
              word_offset += ${8/h};`}return j})()}
            }
            workgroupBarrier();
          }

          if (local_idx < ${$}) {
            var output_value: ${ne.type.value} = ${ne.type.value}(0);
            for (var b = 0u; b < ${k}; b++) {
              output_value += inter_results[local_idx][b];
            }
            if (col + local_idx < uniforms.output_shape[2])
            {
              ${ne.setByIndices(`${ne.type.indices}(batch, row, col + local_idx)`,"output_value")}
            }
          }
        }`};return{name:"BlockwiseMatMulNBits32",shaderCache:{hint:`${t.blockSize};${h};${f};${k};${$}`,inputDependencies:Array(e.length).fill("rank")},getRunData:()=>({outputs:[{dims:_,dataType:c}],dispatchGroup:{x:I},programUniforms:E}),getShaderSource:D}},yp=(e,t)=>{fp(e.inputs,t),t.blockSize===32&&e.adapterInfo.isVendor("intel")&&e.adapterInfo.isArchitecture("gen-12lp")?e.compute(gp(e.inputs,t)):e.compute(mp(e.inputs,t))},_p=e=>fe(e)}),wp,bp,$p,vp,xp,Sp,kp,Tp,Ip,zg=U(()=>{"use strict";ee(),re(),ie(),wp=e=>{if(!e||e.length<1)throw new Error("Too few inputs");if(e[0].dataType!==1&&e[0].dataType!==10)throw new Error("Input type must be float or float16.");if(e.length>=2){let t=e[0].dims.length*2===e[1].dims[0];if(e.length===4&&(t=e[3].dims[0]*2===e[1].dims[0]),!t)throw new Error("The pads should be a 1D tensor of shape [2 * input_rank] or [2 * num_axes].")}},bp=(e,t,r)=>{let i="";for(let n=t-1;n>=0;--n)i+=`
            k = i32(${e.indicesGet("indices",n)}) - ${Q("uniforms.pads",n,r)};
            if (k < 0) {
              break;
            }
            if (k >= i32(${Q("uniforms.x_shape",n,t)})) {
              break;
            }
            offset += k * i32(${Q("uniforms.x_strides",n,t)});
        `;return`
          value = ${e.type.value}(uniforms.constant_value);
          for (var i = 0; i < 1; i++) {
            var offset = 0;
            var k = 0;
            ${i}
            value = x[offset];
          }
      `},$p=(e,t,r)=>{let i="";for(let n=t-1;n>=0;--n)i+=`
                k = i32(${e.indicesGet("indices",n)}) - ${Q("uniforms.pads",n,r)};
                if (k < 0) {
                  k = -k;
                }
                {
                  let _2n_1 = 2 * (i32(${Q("uniforms.x_shape",n,t)}) - 1);
                  k = k % _2n_1;
                  if(k >= i32(${Q("uniforms.x_shape",n,t)})) {
                    k = _2n_1 - k;
                  }
                }
                offset += k * i32(${Q("uniforms.x_strides",n,t)});
            `;return`
              var offset = 0;
              var k = 0;
              ${i}
              value = x[offset];
          `},vp=(e,t,r)=>{let i="";for(let n=t-1;n>=0;--n)i+=`
                k = i32(${e.indicesGet("indices",n)}) - ${Q("uniforms.pads",n,r)};
                if (k < 0) {
                  k = 0;
                }
                if (k >= i32(${Q("uniforms.x_shape",n,t)})) {
                  k = i32(${Q("uniforms.x_shape",n,t)}) - 1;
                }
                offset += k * i32(${Q("uniforms.x_strides",n,t)});
            `;return`
              var offset = 0;
              var k = 0;
              ${i}
              value = x[offset];
          `},xp=(e,t,r)=>{let i="";for(let n=t-1;n>=0;--n)i+=`
                k = i32(${e.indicesGet("indices",n)}) - ${Q("uniforms.pads",n,r)};
                if (k < 0)  {
                  k += i32(${Q("uniforms.x_shape",n,t)}]);
                }
                if (k >= i32(${Q("uniforms.x_shape",n,t)})) {
                  k -= i32(${Q("uniforms.x_shape",n,t)});
                }
                offset += k * i32(${Q("uniforms.x_strides",n,t)});
            `;return`
              var offset = 0;
              var k = 0;
              ${i}
              value = x[offset];
          `},Sp=(e,t,r)=>{switch(r.mode){case 0:return bp(e,t,r.pads.length);case 1:return $p(e,t,r.pads.length);case 2:return vp(e,t,r.pads.length);case 3:return xp(e,t,r.pads.length);default:throw new Error("Invalid mode")}},kp=(e,t)=>{let r=B.padShape(e[0].dims.slice(),t.pads),i=e[0].dims,n=B.size(r),a=[{type:12,data:n},{type:6,data:t.pads}],s=e.length>=3&&e[2].data;t.mode===0&&a.push({type:s?e[2].dataType:1,data:t.value}),a.push(...X(e[0].dims,r));let o=["rank"],l=d=>{let c=K("output",e[0].dataType,r.length),h=R("x",e[0].dataType,i.length),f=h.type.value,_=Sp(c,i.length,t),g=[{name:"output_size",type:"u32"},{name:"pads",type:"i32",length:t.pads.length}];return t.mode===0&&g.push({name:"constant_value",type:s?f:"f32"}),`
            ${d.registerUniforms(g).declareVariables(h,c)}
            ${d.mainStart()}
            ${d.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

            let indices = ${c.offsetToIndices("global_idx")};

            var value = ${f}(0);
            ${_}
            output[global_idx] = value;
        }`};return{name:"Pad",shaderCache:{hint:`${t.mode}${s}`,inputDependencies:o},getRunData:()=>({outputs:[{dims:r,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(B.size(r)/64)},programUniforms:a}),getShaderSource:l}},Tp=(e,t)=>{if(e.length>1){let r=e[1].getBigInt64Array(),i=e.length>=3&&e[2].data?e[2].dataType===10?e[2].getUint16Array()[0]:e[2].getFloat32Array()[0]:0,n=e[0].dims.length,a=new Int32Array(2*n).fill(0);if(e.length>=4){let o=e[3].getBigInt64Array();for(let l=0;l<o.length;l++)a[Number(o[l])]=Number(r[l]),a[Number(o[l])+n]=Number(r[l+o.length])}else r.forEach((o,l)=>a[Number(l)]=Number(o));let s=[];return a.forEach(o=>s.push(o)),{mode:t.mode,value:i,pads:s}}else return t},Ip=(e,t)=>{wp(e.inputs);let r=Tp(e.inputs,t);e.compute(kp(e.inputs,r),{inputs:[0]})}}),hr,Nn,Dn,Un,Pn,Ep,Cp,Ln,qn,zp,Ap,Wn,Op,Bp,Vn,Mp,Rp,Np,Dp,Ag=U(()=>{"use strict";Ue(),ee(),re(),ie(),hr=e=>{if(ye.webgpu.validateInputContent&&(!e||e.length!==1))throw new Error("Pool ops requires 1 input.")},Nn=(e,t,r)=>{let i=t.format==="NHWC",n=e.dims.slice();i&&n.splice(1,0,n.pop());let a=Object.hasOwnProperty.call(t,"dilations"),s=t.kernelShape.slice(),o=t.strides.slice(),l=a?t.dilations.slice():[],d=t.pads.slice();Br.adjustPoolAttributes(r,n,s,o,l,d);let c=Br.computePoolOutputShape(r,n,o,l,s,d,t.autoPad,t.ceilMode),h=Object.assign({},t);a?Object.assign(h,{kernelShape:s,strides:o,pads:d,dilations:l,cacheKey:t.cacheKey}):Object.assign(h,{kernelShape:s,strides:o,pads:d,cacheKey:t.cacheKey});let f=c.slice();return f.push(f.splice(1,1)[0]),[h,i?f:c]},Dn=(e,t)=>{let r=t.format==="NHWC",i=B.size(e),n=B.size(t.kernelShape),a=[{type:12,data:i},{type:12,data:n}],s=[{name:"outputSize",type:"u32"},{name:"kernelSize",type:"u32"}];if(t.kernelShape.length<=2){let o=t.kernelShape[t.kernelShape.length-1],l=t.strides[t.strides.length-1],d=t.pads[t.pads.length/2-1],c=t.pads[t.pads.length-1],h=!!(d+c);a.push({type:12,data:o},{type:12,data:l},{type:12,data:d},{type:12,data:c}),s.push({name:"kw",type:"u32"},{name:"sw",type:"u32"},{name:"pwStart",type:"u32"},{name:"pwEnd",type:"u32"});let f=!1;if(t.kernelShape.length===2){let _=t.kernelShape[t.kernelShape.length-2],g=t.strides[t.strides.length-2],$=t.pads[t.pads.length/2-2],k=t.pads[t.pads.length-2];f=!!($+k),a.push({type:12,data:_},{type:12,data:g},{type:12,data:$},{type:12,data:k}),s.push({name:"kh",type:"u32"},{name:"sh",type:"u32"},{name:"phStart",type:"u32"},{name:"phEnd",type:"u32"})}return[a,s,!0,h,f]}else{if(r)throw new Error("Pooling with kernelShape.length > 2 is not supported for NHWC format.");let o=B.computeStrides(t.kernelShape);a.push({type:12,data:o},{type:12,data:t.pads},{type:12,data:t.strides}),s.push({name:"kernelStrides",type:"u32",length:o.length},{name:"pads",type:"u32",length:t.pads.length},{name:"strides",type:"u32",length:t.strides.length});let l=t.pads.reduce((d,c)=>d+c);return[a,s,!!l,!1,!1]}},Un=(e,t,r,i,n,a,s,o,l,d,c,h)=>{let f=n.format==="NHWC",_=t.type.value,g=K("output",t.type.tensor,i);if(n.kernelShape.length<=2){let $="",k="",b="",w=r-(f?2:1);if(c?$=`
                for (var i: u32 = 0u; i < uniforms.kw; i++) {
                  xIndices[${w}] = indices[${w}] * uniforms.sw - uniforms.pwStart + i;
                  if (xIndices[${w}] < 0 || xIndices[${w}]
                      >= uniforms.x_shape[${w}]) {
                    pad++;
                    continue;
                  }
                  let x_val = x[${t.indicesToOffset("xIndices")}];
                  ${a}
                }`:$=`
                for (var i: u32 = 0u; i < uniforms.kw; i++) {
                  xIndices[${w}] = indices[${w}] * uniforms.sw - uniforms.pwStart + i;
                  let x_val = x[${t.indicesToOffset("xIndices")}];
                  ${a}
                }`,n.kernelShape.length===2){let v=r-(f?3:2);h?k=`
                for (var j: u32 = 0u; j < uniforms.kh; j++) {
                  xIndices[${v}] = indices[${v}] * uniforms.sh - uniforms.phStart + j;
                  if (xIndices[${v}] < 0 || xIndices[${v}] >= uniforms.x_shape[${v}]) {
                    pad += i32(uniforms.kw);
                    continue;
                  }
              `:k=`
                for (var j: u32 = 0u; j < uniforms.kh; j++) {
                  xIndices[${v}] = indices[${v}] * uniforms.sh - uniforms.phStart + j;
                `,b=`
              }
            `}return`
            ${e.registerUniforms(l).declareVariables(t,g)}

            ${e.mainStart()}
              ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}

              let indices = ${g.offsetToIndices("global_idx")};
              var xIndices = ${g.offsetToIndices("global_idx")};

              var value = ${_}(${o});
              var pad = 0;
              ${k}
              ${$}
              ${b}
              ${s}

              output[global_idx] = value;
            }`}else{if(f)throw new Error("Pooling with kernelShape.length > 2 is not supported for NHWC format.");let $=n.kernelShape.length,k=n.pads.length,b="";return d?b=`
                if (xIndices[j] >= uniforms.x_shape[j]) {
                  pad++;
                  isPad = true;
                  break;
                }
              }
              if (!isPad) {
                let x_val = x[${t.indicesToOffset("xIndices")}];
                ${a}
              }`:b=`
              }
              let x_val = x[${t.indicesToOffset("xIndices")}];
              ${a}
            `,`
            ${e.registerUniforms(l).declareVariables(t,g)}

            ${e.mainStart()}
              ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
              let indices = ${g.offsetToIndices("global_idx")};
              var xIndices = ${g.offsetToIndices("global_idx")};

              var offsets: array<u32, ${$}>;

              var value = ${_}(${o});
              var pad = 0;
              var isPad = false;

              for (var i: u32 = 0u; i < uniforms.kernelSize; i++) {
                var offset = i;
                for (var j = 0u; j < ${$-1}u; j++) {
                  offsets[j] = offset / ${Q("uniforms.kernelStrides","j",$)};
                  offset -= offsets[j] * ${Q("uniforms.kernelStrides","j",$)};
                }
                offsets[${$-1}] = offset;

                isPad = false;
                for (var j = ${r-$}u; j < ${r}u; j++) {
                  xIndices[j] = indices[j] * ${Q("uniforms.strides",`j - ${r-$}u`,$)}
                    + offsets[j - ${r-$}u] - ${Q("uniforms.pads","j - 2u",k)};
                  ${b}
              }
              ${s}

              output[global_idx] = value;
            }`}},Pn=e=>`${e.format};${e.ceilMode};${e.autoPad};${e.kernelShape.length}`,Ep=e=>`${Pn(e)};${e.countIncludePad}`,Cp=e=>`${Pn(e)};${e.storageOrder};${e.dilations}`,Ln=e=>({format:e.format,autoPad:["NOTSET","VALID","SAME_UPPER","SAME_LOWER"][e.auto_pad],ceilMode:e.ceil_mode,kernelShape:e.kernel_shape,strides:e.strides,pads:e.pads}),qn=(e,t,r,i)=>{let[n,a]=Nn(t,i,r),s=R("x",t.dataType,t.dims.length),o=s.type.value,l="value += x_val;",d="";n.countIncludePad?d+=`value /= ${o}(uniforms.kernelSize);`:d+=`value /= ${o}(i32(uniforms.kernelSize) - pad);`;let[c,h,f,_,g]=Dn(a,n);c.push(...X(t.dims,a));let $=["rank"];return{name:e,shaderCache:{hint:`${i.cacheKey};${f};${_};${g}`,inputDependencies:$},getRunData:()=>({outputs:[{dims:a,dataType:t.dataType}],dispatchGroup:{x:Math.ceil(B.size(a)/64)},programUniforms:c}),getShaderSource:k=>Un(k,s,t.dims.length,a.length,n,l,d,0,h,f,_,g)}},zp=e=>{let t=e.count_include_pad!==0,r=Ln(e);if(r.ceilMode!==0)throw new Error("ceil_mode output-shape is computed, but ceil_mode kernel execution (padding/divisor) is not yet implemented in the WebGPU AveragePool kernel");let i={countIncludePad:t,...r,cacheKey:""};return{...i,cacheKey:Ep(i)}},Ap=(e,t)=>{hr(e.inputs),e.compute(qn("AveragePool",e.inputs[0],!1,t))},Wn={autoPad:"",ceilMode:0,countIncludePad:!1,kernelShape:[],strides:[],pads:[],storageOrder:0,dilations:[]},Op=e=>{let t=e.format;return{format:t,...Wn,cacheKey:t}},Bp=(e,t)=>{hr(e.inputs),e.compute(qn("GlobalAveragePool",e.inputs[0],!0,t))},Vn=(e,t,r,i)=>{let[n,a]=Nn(t,i,r),s=`
      value = max(x_val, value);
    `,o="",l=R("x",t.dataType,t.dims.length),d=["rank"],[c,h,f,_,g]=Dn(a,n);return c.push(...X(t.dims,a)),{name:e,shaderCache:{hint:`${i.cacheKey};${f};${_};${g}`,inputDependencies:d},getRunData:()=>({outputs:[{dims:a,dataType:t.dataType}],dispatchGroup:{x:Math.ceil(B.size(a)/64)},programUniforms:c}),getShaderSource:$=>Un($,l,t.dims.length,a.length,n,s,o,t.dataType===10?-65504:-1e5,h,f,_,g)}},Mp=(e,t)=>{hr(e.inputs),e.compute(Vn("MaxPool",e.inputs[0],!1,t))},Rp=e=>{let t=e.storage_order,r=e.dilations,i=Ln(e);if(t!==0)throw new Error("column major storage order is not yet supported for MaxPool");if(i.ceilMode!==0)throw new Error("ceil_mode output-shape is computed, but ceil_mode kernel execution (padding) is not yet implemented in the WebGPU MaxPool kernel");let n={storageOrder:t,dilations:r,...i,cacheKey:""};return{...n,cacheKey:Cp(n)}},Np=e=>{let t=e.format;return{format:t,...Wn,cacheKey:t}},Dp=(e,t)=>{hr(e.inputs),e.compute(Vn("GlobalMaxPool",e.inputs[0],!0,t))}}),Up,Pp,Lp,qp,Og=U(()=>{"use strict";ee(),re(),be(),ie(),Up=(e,t)=>{if(e.length<2||e.length>3)throw new Error("DequantizeLinear requires 2 or 3 inputs.");if(e.length===3&&e[1].dims===e[2].dims)throw new Error("x-scale and x-zero-point must have the same shape.");if(e.length===3&&e[0].dataType!==e[2].dataType)throw new Error("x and x-zero-point must have the same data type.");if(e[1].dims.length!==0&&e[1].dims.length!==1&&e[1].dims.length!==e[0].dims.length)throw new Error("scale input must be a scalar, a 1D tensor, or have the same rank as the input tensor.");if(e.length>2){if(e[0].dataType!==e[2].dataType)throw new Error("x and x-zero-point must have the same data type.");if(e[1].dims.length!==e[2].dims.length)throw new Error("scale and zero-point inputs must have the same rank.");if(!e[1].dims.map((r,i)=>r===e[2].dims[i]).reduce((r,i)=>r&&i,!0))throw new Error("scale and zero-point inputs must have the same shape.")}if(t.blockSize>0){if(e[1].dims.length===0||e[1].dims.length===1&&e[1].dims[0]===1)throw new Error("blockSize must be set only for block quantization.");if(!e[1].dims.map((n,a)=>a===t.axis||n===e[0].dims[a]).reduce((n,a)=>n&&a,!0))throw new Error("For block qunatization, scale input shape to match the input shape except for the axis");if(e[1].dims.length!==e[0].dims.length)throw new Error("For block qunatization the scale input rank must be the same as the x rank.");let r=e[0].dims[t.axis],i=e[1].dims[t.axis];if(t.blockSize<Math.ceil(r/i)||t.blockSize>Math.ceil(r/(i-1)-1))throw new Error("blockSize must be with in the range [ceil(dI / Si), ceil(dI / (Si - 1) - 1)].")}},Pp=(e,t)=>{let r=B.normalizeAxis(t.axis,e[0].dims.length),i=e[0].dataType,n=i===3,a=e[0].dims,s=e[1].dataType,o=B.size(a),l=i===3||i===2,d=l?[Math.ceil(B.size(e[0].dims)/4)]:e[0].dims,c=e[1].dims,h=e.length>2?e[2]:void 0,f=h?l?[Math.ceil(B.size(h.dims)/4)]:h.dims:void 0,_=c.length===0||c.length===1&&c[0]===1,g=_===!1&&c.length===1,$=$e(o),k=_&&(!l||$===4),b=k?$:1,w=k&&!l?$:1,v=R("input",l?12:i,d.length,w),T=R("scale",s,c.length),I=h?R("zero_point",l?12:i,f.length):void 0,E=K("output",s,a.length,b),z=[v,T];I&&z.push(I);let x=[d,c];h&&x.push(f);let N=[{type:12,data:o/b},{type:12,data:r},{type:12,data:t.blockSize},...X(...x,a)],D=H=>{let Z=[{name:"output_size",type:"u32"},{name:"axis",type:"u32"},{name:"block_size",type:"u32"}];return`
      ${H.registerUniforms(Z).declareVariables(...z,E)}
      ${H.mainStart()}
          ${H.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
          let output_indices = ${E.offsetToIndices("global_idx")};

          // Set input x
          ${l?`
            let input = ${v.getByOffset("global_idx / 4")};
            let x_vec = ${n?"unpack4xI8(input)":"unpack4xU8(input)"};
            let x_value = ${b===1?"x_vec[global_idx % 4]":"x_vec"};`:`let x_value = ${v.getByOffset("global_idx")};`};

          // Set scale input
          ${_?`let scale_value= ${T.getByOffset("0")}`:g?`
            let scale_index = ${E.indicesGet("output_indices","uniforms.axis")};
            let scale_value= ${T.getByOffset("scale_index")};`:`
            var scale_indices: ${T.type.indices} = output_indices;
            let index = ${T.indicesGet("scale_indices","uniforms.axis")} / uniforms.block_size;
            ${T.indicesSet("scale_indices","uniforms.axis","index")};
            let scale_value= ${T.getByIndices("scale_indices")};`};

          // Set zero-point input
          ${I?_?l?`
                let zero_point_input = ${I.getByOffset("0")};
                let zero_point_vec =  ${n?"unpack4xI8(zero_point_input)":"unpack4xU8(zero_point_input)"};
                let zero_point_value= zero_point_vec[0]`:`let zero_point_value = ${I.getByOffset("0")}`:g?l?`
                let zero_point_index = ${E.indicesGet("output_indices","uniforms.axis")};
                let zero_point_input = ${I.getByOffset("zero_point_index / 4")};
                let zero_point_vec =  ${n?"unpack4xI8(zero_point_input)":"unpack4xU8(zero_point_input)"};
                let zero_point_value = zero_point_vec[zero_point_index % 4]`:`
                let zero_point_index = ${E.indicesGet("output_indices","uniforms.axis")};
                let zero_point_value = ${I.getByOffset("zero_point_index")};`:l?`
                let zero_point_offset = ${T.indicesToOffset("scale_indices")};
                let zero_point_input = ${I.getByOffset("zero_point_offset / 4")};
                let zero_point_vec = ${n?"unpack4xI8(zero_point_input)":"unpack4xU8(zero_point_input)"};
                let zero_point_value = zero_point_vec[zero_point_offset % 4];`:`let zero_point_value = ${I.getByIndices("scale_indices")};`:`let zero_point_value = ${l?n?"i32":"u32":v.type.value}(0);`};
      // Compute and write output
      ${E.setByOffset("global_idx",`${E.type.value}(x_value - zero_point_value) * scale_value`)};
      }`};return{name:"DequantizeLinear",shaderCache:{hint:t.cacheKey,inputDependencies:I?["rank","rank","rank"]:["rank","rank"]},getShaderSource:D,getRunData:()=>({outputs:[{dims:a,dataType:s}],dispatchGroup:{x:Math.ceil(o/b/64),y:1,z:1},programUniforms:N})}},Lp=(e,t)=>{Up(e.inputs,t),e.compute(Pp(e.inputs,t))},qp=e=>fe({axis:e.axis,blockSize:e.blockSize})}),Wp,Vp,Gp,Bg=U(()=>{"use strict";Ue(),ee(),ie(),Wp=(e,t,r)=>{let i=e===t,n=e<t&&r<0,a=e>t&&r>0;if(i||n||a)throw new Error("Range these inputs' contents are invalid.")},Vp=(e,t,r,i)=>{let n=Math.abs(Math.ceil((t-e)/r)),a=[n],s=n,o=[{type:12,data:s},{type:i,data:e},{type:i,data:r},...X(a)],l=d=>{let c=K("output",i,a.length),h=c.type.value,f=[{name:"outputSize",type:"u32"},{name:"start",type:h},{name:"delta",type:h}];return`
        ${d.registerUniforms(f).declareVariables(c)}
        ${d.mainStart()}
        ${d.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
        output[global_idx] = uniforms.start + ${h}(global_idx) * uniforms.delta;
      }`};return{name:"Range",shaderCache:{hint:`${i}`},getShaderSource:l,getRunData:()=>({outputs:[{dims:a,dataType:i}],dispatchGroup:{x:Math.ceil(s/64)},programUniforms:o})}},Gp=e=>{let t=0,r=0,i=0;e.inputs[0].dataType===6?(t=e.inputs[0].getInt32Array()[0],r=e.inputs[1].getInt32Array()[0],i=e.inputs[2].getInt32Array()[0]):e.inputs[0].dataType===1&&(t=e.inputs[0].getFloat32Array()[0],r=e.inputs[1].getFloat32Array()[0],i=e.inputs[2].getFloat32Array()[0]),ye.webgpu.validateInputContent&&Wp(t,r,i),e.compute(Vp(t,r,i,e.inputs[0].dataType),{inputs:[]})}}),Fp,Hp,jp,Kp,Mg=U(()=>{"use strict";ee(),re(),be(),ie(),Fp=(e,t,r,i)=>{if(e!=="none"&&i!=="i32"&&i!=="u32"&&i!=="f32")throw new Error(`Input ${i} is not supported with reduction ${e}.`);let n=`{
                var oldValue = 0;
                loop {
                  let newValueF32 =`,a=`;
                  let newValue = bitcast<i32>(newValueF32);
                  let res = atomicCompareExchangeWeak(&${t}, oldValue, newValue);
                  if res.exchanged {
                    break;
                  }
                  oldValue = res.old_value;
                }
              }`;switch(e){case"none":return`${t}=${r};`;case"add":return i==="i32"||i==="u32"?`atomicAdd(&${t}, bitcast<${i}>(${r}));`:`
              ${n}bitcast<${i}>(oldValue) + (${r})${a}`;case"max":return i==="i32"||i==="u32"?`atomicMax(&${t}, bitcast<${i}>(${r}));`:`
                ${n}max(bitcast<f32>(oldValue), (${r}))${a}`;case"min":return i==="i32"||i==="u32"?`atomicMin(&${t}, bitcast<${i}>(${r}));`:`${n}min(bitcast<${i}>(oldValue), (${r}))${a}`;case"mul":return`${n}(bitcast<${i}>(oldValue) * (${r}))${a}`;default:throw new Error(`Reduction ${e} is not supported.`)}},Hp=(e,t)=>{let r=e[0].dims,i=e[1].dims,n=r,a=1,s=Math.ceil(B.sizeToDimension(i,i.length-1)/a),o=i[i.length-1],l=B.sizeFromDimension(r,o),d=[{type:12,data:s},{type:12,data:o},{type:12,data:l},...X(e[1].dims,e[2].dims,n)],c=h=>{let f=R("indices",e[1].dataType,e[1].dims.length),_=R("updates",e[2].dataType,e[2].dims.length,a),g=t.reduction!=="none"&&t.reduction!==""?Hs("output",e[0].dataType,n.length):K("output",e[0].dataType,n.length,a);return`
      ${h.registerUniform("output_size","u32").registerUniform("last_index_dimension","u32").registerUniform("num_updates_elements","u32").declareVariables(f,_,g)}
      ${h.mainStart()}
        ${h.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
  var data_offset = 0u;
  let indices_start = uniforms.last_index_dimension * global_idx;
  let indices_end = indices_start + uniforms.last_index_dimension;
  for (var i = indices_start; i < indices_end; i++) {
    var index = i32(indices[i].x);
    ${e[0].dims.length===1?`
    let element_count_dim = uniforms.output_strides;
    let dim_value = uniforms.output_shape;`:`
    let element_count_dim = uniforms.output_strides[i - indices_start];
    let dim_value = uniforms.output_shape[i - indices_start];`}
    if (index >= 0) {
      if (index >= i32(dim_value)) {
        index = i32(dim_value - 1);
      }
    } else {
      if (index < -i32(dim_value)) {
        index = 0;
      } else {
        index += i32(dim_value);
      }
    }
    data_offset += u32((u32(index) * element_count_dim));
  }

  for (var i = 0u; i < uniforms.num_updates_elements; i++) {
    let value = updates[uniforms.num_updates_elements * global_idx + i];
    ${Fp(t.reduction,"output[data_offset + i]","value",g.type.value)}
  }

      }`};return{name:"ScatterND",shaderCache:{hint:`${t.cacheKey}_${t.reduction}`,inputDependencies:["rank","rank"]},getRunData:()=>({outputs:[{dims:n,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(s/64)},programUniforms:d}),getShaderSource:c}},jp=e=>fe({reduction:e.reduction}),Kp=(e,t)=>{e.compute(Hp(e.inputs,t),{inputs:[e.inputs[1],e.inputs[2]],outputs:[]})}}),Zp,Qp,Xp,Gn,Yp,Jp,ec,tc,rc,ic,nc,ac,Fn,sc,oc,uc,lc,dc,pc,cc,Rg=U(()=>{"use strict";ee(),re(),be(),ie(),Zp=(e,t)=>{if(e.every(r=>r>0||(()=>{throw new Error("Resize requires scales input values to be positive")})),e.length>0){if(t.mode==="linear"){if(!(e.length===2||e.length===3||e.length===4&&e[0]===1&&e[1]===1||e.length===4&&e[0]===1&&e[3]===1||e.length===5&&e[0]===1&&e[1]===1))throw new Error(`For linear mode, Resize requires scales to be 2D, 3D, 4D with either two outermost or one innermost and
            one outermost scale values equal to 1, or 5D with two outermost scale values equal to 1`)}else if(t.mode==="cubic"&&!(e.length===2||e.length===4&&e[0]===1&&e[1]===1||e.length===4&&e[0]===1&&e[3]===1))throw new Error("Resize requires scales input size to be 2 or 4 for cubic mode")}},Qp=(e,t,r)=>{t.every(n=>n>=0&&n<r||(()=>{throw new Error("Resize requires axes input values to be positive and less than rank")}));let i=new Array(r).fill(1);return t.forEach((n,a)=>i[n]=e[a]),i},Xp=(e,t,r,i,n,a)=>{let[s,o,l]=r>10?[1,2,3]:[-1,e.length>1?1:-1,-1],d=e[0].dims.length;if(s>0&&e.length>s&&e[s].dims.length>0)e[s].getFloat32Array().forEach(c=>a.push(c));else if(t.coordinateTransformMode==="tf_crop_and_resize")throw new Error("Resize requires RoI input to be specified when coordinateTransformMode is tfCropAndResize");if(o>0&&e.length>o&&e[o].dims.length===1&&e[o].dims[0]>0){if(e[o].getFloat32Array().forEach(c=>i.push(c)),i.length!==0&&i.length!==d&&r>=18&&i.length!==t.axes.length)throw new Error("Resize requires scales input size to be same as input rank or axes size for opset 18 and up");Zp(i,t),t.axes.length>0&&Qp(i,t.axes,d).forEach((c,h)=>i[h]=c)}if(l>0&&e.length>l&&e[l].dims.length===1&&e[l].dims[0]>0&&(e[l].getBigInt64Array().forEach(c=>n.push(Number(c))),n.length!==0&&n.length!==d&&r>=18&&n.length!==t.axes.length))throw new Error("Resize requires sizes input size to be same as input rank or axes size for opset 18 and up");if(t.axes.length>0){if(i.length!==0&&i.length!==t.axes.length)throw new Error('Resize requires "scales" input size to be of axes rank when axes attributes is specified');if(n.length!==0&&n.length!==t.axes.length)throw new Error('Resize requires "sizes" input size to be of rank axes rank when axes attributes is specified')}if(typeof i<"u"&&typeof n<"u"&&i.length>0&&n.length>d)throw new Error("Resize requires only of scales or sizes to be specified")},Gn=(e,t,r,i)=>`
  // The whole part and the fractional part are calculated separately due to inaccuracy of floating
  // point division. As an example, f32(21) / f32(7) may evaluate to 2.99... instead of 3, causing an
  // offset-by-one error later in floor().
  let big = (${e}) * (${t});
  let whole = ${i}(big / (${r}));
  let fract = ${i}(big % (${r})) / ${i}(${r});
  return whole + fract;
`,Yp=(e,t)=>`fn getOriginalCoordinateFromResizedCoordinate(xResized: u32, xScale: f32, lengthResized: u32,
     lengthOriginal: u32, roiStart: f32, roiEnd: f32) -> ${t} { `+(()=>{switch(e){case"asymmetric":return`
          if (xScale < 1.0 || floor(xScale) != xScale) {
            return ${t}(xResized) / ${t}(xScale);
          } else {
            ${Gn("xResized","lengthOriginal","lengthResized",t)}
          }
        `;case"pytorch_half_pixel":return`if (lengthResized > 1) {
                    return (${t}(xResized) + 0.5) / ${t}(xScale) - 0.5;
                  } else {
                    return 0.0;
                  }`;case"tf_half_pixel_for_nn":return`return (${t}(xResized) + 0.5) / ${t}(xScale);`;case"align_corners":return`if (lengthResized == 1) {
                    return 0.0;
                  } else {
                    ${Gn("xResized","lengthOriginal - 1","lengthResized - 1",t)}
                  }`;case"tf_crop_and_resize":return`if (lengthResized > 1) {
                    return ${t}(roiStart) * ${t}(lengthOriginal - 1) +
                        (${t}(xResized) * ${t}(roiEnd - roiStart) * ${t}(lengthOriginal - 1)) /
                        ${t}(lengthResized - 1);
                  } else {
                    return 0.5 * ${t}(roiStart + roiEnd) * ${t}(lengthOriginal - 1);
                  }`;case"half_pixel_symmetric":return`const outputWidth = ${t}xScale * ${t}(lengthResized);
                  const adjustment = ${t}(lengthResized) / outputWidth;
                  const center = ${t}(lengthOriginal) / 2;
                  const offset = center * (1 - adjustment);
                  return offset + ((${t}(xResized) + 0.5) / ${t}(xScale)) - 0.5;`;case"half_pixel":return`return ((${t}(xResized) + 0.5) / ${t}(xScale)) - 0.5;`;default:throw new Error(`Coordinate transform mode ${e} is not supported`)}})()+"}",Jp=(e,t,r)=>`fn getNearestPixelFromOriginal(xOriginal: ${r}, isDownSample: bool) -> ${r} {`+(()=>{switch(e){case"round_prefer_ceil":return"if (fract(xOriginal) == 0.5) {             return ceil(xOriginal);           } else {             return round(xOriginal);           }";case"floor":return"return floor(xOriginal);";case"ceil":return"return ceil(xOriginal);";case"round_prefer_floor":return"if (fract(xOriginal) == 0.5) {                     return floor(xOriginal);                   } else {                     return round(xOriginal);                   }";default:if(t<11)return"if (isDownSample)                     {                       return ceil(xOriginal);                     } else {                       return xOriginal;                     }";throw new Error(`Nearest mode ${e} is not supported`)}})()+"}",ec=(e,t,r)=>{let i=new Array(r).fill(0).concat(new Array(r).fill(1)),n=e.length===0?i:e.slice();return t.length>0?(t.forEach((a,s)=>{i[a]=n[s],i[s+r]=n[t.length+s]}),i):n},tc=(e,t,r,i)=>{let n=[];if(r.length>0)if(i.length>0){if(e.forEach(a=>n.push(a)),Math.max(...i)>e.length)throw new Error("axes is out of bound");i.forEach((a,s)=>n[a]=r[s])}else r.forEach(a=>n.push(a));else{if(t.length===0)throw new Error("Resize requires either scales or sizes.");n=e.map((a,s)=>Math.round(a*t[s]))}return n},rc=(e,t,r)=>{let i=(()=>{switch(r.keepAspectRatioPolicy){case"not_larger":return r.axes.length>0?Math.min(...r.axes.map(a=>t[a]),Number.MAX_VALUE):Math.min(...t,Number.MAX_VALUE);case"not_smaller":return r.axes.length>0?Math.max(...r.axes.map(a=>t[a]),Number.MIN_VALUE):Math.max(...t,Number.MIN_VALUE);default:throw new Error(`Keep aspect ratio policy ${r.keepAspectRatioPolicy} is not supported`)}})();t.fill(1,0,t.length);let n=e.slice();return r.axes.length>0?(r.axes.forEach(a=>t[a]=i),r.axes.forEach(a=>n[a]=Math.round(e[a]*t[a]))):(t.fill(i,0,t.length),n.forEach((a,s)=>n[s]=Math.round(a*t[s]))),n},ic=(e,t,r,i,n)=>`
    fn calculateOriginalIndicesFromOutputIndices(output_indices: ${e.type.indices}) -> array<${e.type.value}, ${r.length}> {
      var original_indices: array<${e.type.value}, ${r.length}>;
      for (var i:u32 = 0; i < ${r.length}; i++) {
        var output_index = ${e.indicesGet("output_indices","i")};
        var scale = ${Q("uniforms.scales","i",i)};
        var roi_low = ${Q("uniforms.roi","i",n)};
        var roi_hi = ${Q("uniforms.roi",`i + ${t.length}`,n)};
        if (scale == 1.0) {
          original_indices[i] = ${e.type.value}(output_index);
        } else {
          var input_shape_i = ${Q("uniforms.input_shape","i",t.length)};
          var output_shape_i = ${Q("uniforms.output_shape","i",r.length)};
          original_indices[i] = getOriginalCoordinateFromResizedCoordinate(output_index, scale, output_shape_i,
                                                                           input_shape_i, roi_low, roi_hi);
        }
      }
      return original_indices;
    }`,nc=(e,t,r,i,n,a,s)=>`
    fn calculateInputIndicesFromOutputIndices(output_indices: ${t.type.indices}) -> ${e.type.indices} {
      var input_indices: ${e.type.indices};
      for (var i:u32 = 0; i < ${i.length}; i++) {
        var output_index = ${t.indicesGet("output_indices","i")};
        var input_index: u32;
        var scale = ${Q("uniforms.scales","i",n)};
        if (scale == 1.0) {
          input_index = output_index;
        } else {
          var roi_low = ${Q("uniforms.roi","i",a)};
          var roi_hi = ${Q("uniforms.roi",`i + ${r.length}`,a)};
          var input_shape_i = ${Q("uniforms.input_shape","i",r.length)};
          var output_shape_i = ${Q("uniforms.output_shape","i",i.length)};
          var original_idx = getOriginalCoordinateFromResizedCoordinate(output_index, scale, output_shape_i,
                                                                        input_shape_i, roi_low, roi_hi);
          if (!${s} || (original_idx >= 0 && original_idx < ${t.type.value}(input_shape_i))) {
            if (original_idx < 0) {
              input_index = 0;
            } else if (original_idx > ${t.type.value}(input_shape_i - 1)) {
              input_index = input_shape_i - 1;
            } else {
              input_index = u32(getNearestPixelFromOriginal(original_idx, scale < 1));
            }
          } else {
            input_index = u32(original_idx);
          }
        }
        ${e.indicesSet("input_indices","i","input_index")}
      }
      return input_indices;
    }`,ac=(e,t)=>`
    fn checkInputIndices(input_indices: ${e.type.indices}) -> bool {
      for (var i:u32 = 0; i < ${t.length}; i++) {
        var input_index = ${e.indicesGet("input_indices","i")};
        if (input_index < 0 || input_index >= ${Q("uniforms.input_shape","i",t.length)}) {
          return false;
        }
      }
      return true;
    }`,Fn=(e,t,r,i)=>e.rank>i?`
    ${e.indicesSet("input_indices",t,"channel")};
    ${e.indicesSet("input_indices",r,"batch")};
`:"",sc=(e,t,r,i,n)=>{let[a,s,o,l]=r.length===2?[-1,0,1,-1]:[0,2,3,1],d=e.type.value;return`
    fn getInputValue(batch: u32, channel: u32, row: u32, col: u32) -> ${d} {
      var input_indices: ${e.type.indices};
      ${e.indicesSet("input_indices",s,`max(0, min(row, ${r[s]} - 1))`)};
      ${e.indicesSet("input_indices",o,`max(0, min(col, ${r[o]} - 1))`)};
      ${Fn(e,l,a,2)}
      return ${e.getByIndices("input_indices")};
    }

    fn bilinearInterpolation(output_indices: ${t.type.indices}) -> ${d} {
      var originalIndices = calculateOriginalIndicesFromOutputIndices(output_indices);
      var row:${d} = originalIndices[${s}];
      var col:${d} = originalIndices[${o}];
      ${i?`if (row < 0 || row > (${r[s]} - 1) || col < 0 || col > (${r[o]} - 1)) {
        return ${n};
      }`:""};
      row = max(0, min(row, ${r[s]} - 1));
      col = max(0, min(col, ${r[o]} - 1));
      var row1: u32 = u32(row);
      var col1: u32 = u32(col);
      var row2: u32 = u32(row + 1);
      var col2: u32 = u32(col + 1);
      var channel: u32 = ${r.length>2?`u32(originalIndices[${l}])`:"0"};
      var batch: u32 =  ${r.length>2?`u32(originalIndices[${a}])`:"0"};
      var x11: ${d} = getInputValue(batch, channel, row1, col1);
      var x12: ${d} = getInputValue(batch, channel, row1, col2);
      var x21: ${d} = getInputValue(batch, channel, row2, col1);
      var x22: ${d} = getInputValue(batch, channel, row2, col2);
      var dx1: ${d} = abs(row - ${d}(row1));
      var dx2: ${d} = abs(${d}(row2) - row);
      var dy1: ${d} = abs(col - ${d}(col1));
      var dy2: ${d} = abs(${d}(col2) - col);
      if (row1 == row2) {
        dx1 = 0.5;
        dx2 = 0.5;
      }
      if (col1 == col2) {
        dy1 = 0.5;
        dy2 = 0.5;
      }
      return (x11 * dx2 * dy2 + x12 * dx2 * dy1 + x21 * dx1 * dy2 + x22 * dx1 * dy1);
    }`},oc=(e,t,r,i,n,a,s,o,l,d)=>{let c=r.length===2,h=!0,[f,_]=c?[0,1]:h?[2,3]:[1,2],g=e.type.value,$=k=>{let b=k===f?"row":"col";return`
      fn ${b}CubicInterpolation(input_indices: ${e.type.indices}, output_indices: ${t.type.indices}) -> ${g} {
        var output_index = ${t.indicesGet("output_indices",k)};
        var originalIdx: ${g} = getOriginalCoordinateFromResizedCoordinate(output_index, ${n[k]},
        ${i[k]}, ${r[k]}, ${a[k]}, ${a[k]} + ${r.length});
        var fractOriginalIdx: ${g} = originalIdx - floor(originalIdx);
        var coefs = getCubicInterpolationCoefs(fractOriginalIdx);

        if (${o} && (originalIdx < 0 || originalIdx > (${r[k]} - 1))) {
          return ${l};
        }
        var data: array<${g}, 4> = array<${g}, 4>(0.0, 0.0, 0.0, 0.0);
        for (var i: i32 = -1; i < 3; i++) {
          var ${b}: ${g} = originalIdx + ${g}(i);
          if (${b} < 0 || ${b} >= ${r[k]}) {
            ${d?`coefs[i + 1] = 0.0;
                        continue;`:o?`return ${l};`:`${b} = max(0, min(${b}, ${r[k]} - 1));`};
          }
        var input_indices_copy: ${e.type.indices} = input_indices;
          ${e.indicesSet("input_indices_copy",k,`u32(${b})`)};
          data[i + 1] = ${k===f?e.getByIndices("input_indices_copy"):"rowCubicInterpolation(input_indices_copy, output_indices)"};
        }
        return cubicInterpolation1D(data, coefs);
      }`};return`
    ${$(f)};
    ${$(_)};
  fn getCubicInterpolationCoefs(s: ${g}) -> array<${g}, 4> {
    var absS = abs(s);
    var coeffs: array<${g}, 4> = array<${g}, 4>(0.0, 0.0, 0.0, 0.0);
    var oneMinusAbsS: ${g} = 1.0 - absS;
    var twoMinusAbsS: ${g} = 2.0 - absS;
    var onePlusAbsS: ${g} = 1.0 + absS;
    coeffs[0] = ((${s} * onePlusAbsS - 5 * ${s}) * onePlusAbsS + 8 * ${s}) * onePlusAbsS - 4 * ${s};
    coeffs[1] = ((${s} + 2) * absS - (${s} + 3)) * absS * absS + 1;
    coeffs[2] = ((${s} + 2) * oneMinusAbsS - (${s} + 3)) * oneMinusAbsS * oneMinusAbsS + 1;
    coeffs[3] = ((${s} * twoMinusAbsS - 5 * ${s}) * twoMinusAbsS + 8 * ${s}) * twoMinusAbsS - 4 * ${s};
    return coeffs;
  }

  fn cubicInterpolation1D(x: array<${g}, 4>, coefs: array<${g}, 4>) -> ${g} {
    var coefsSum: ${g} = coefs[0] + coefs[1] + coefs[2] + coefs[3];
    return (x[0] * coefs[0] + x[1] * coefs[1]+ x[2] * coefs[2]+ x[3] * coefs[3]) / coefsSum;
  }

  fn bicubicInterpolation(output_indices: ${t.type.indices}) -> ${g} {
    var input_indices: ${e.type.indices} = output_indices;
    return colCubicInterpolation(input_indices, output_indices);
  }
    `},uc=(e,t,r,i,n)=>{let[a,s,o,l,d]=r.length===3?[-1,0,1,2,-1]:[0,2,3,4,1],c=e.type.value;return`
    fn getInputValue(batch: u32, channel: u32, depth:u32, height: u32, width: u32) -> ${c} {
      var input_indices: ${e.type.indices};
      ${e.indicesSet("input_indices",s,`max(0, min(depth, ${r[s]} - 1))`)};
      ${e.indicesSet("input_indices",o,`max(0, min(height, ${r[o]} - 1))`)};
      ${e.indicesSet("input_indices",l,`max(0, min(width, ${r[l]} - 1))`)};
      ${Fn(e,d,a,3)}
      return ${e.getByIndices("input_indices")};
    }

    fn trilinearInterpolation(output_indices: ${t.type.indices}) -> ${c} {
      var originalIndices = calculateOriginalIndicesFromOutputIndices(output_indices);
      var depth:${c} = originalIndices[${s}];
      var height:${c} = originalIndices[${o}];
      var width:${c} = originalIndices[${l}];
      ${i?`if (depth < 0 || depth > (${r[s]} - 1) || height < 0 || height > (${r[o]} - 1) || width < 0 || (width > ${r[l]} - 1)) {
      return ${n};
        }`:""};

    depth = max(0, min(depth, ${r[s]} - 1));
      height = max(0, min(height, ${r[o]} - 1));
      width = max(0, min(width, ${r[l]} - 1));
      var depth1: u32 = u32(depth);
      var height1: u32 = u32(height);
      var width1: u32 = u32(width);
      var depth2: u32 = u32(depth + 1);
      var height2: u32 = u32(height + 1);
      var width2: u32 = u32(width + 1);
      var channel: u32 = ${r.length>3?`u32(originalIndices[${d}])`:"0"};
      var batch: u32 =  ${r.length>3?`u32(originalIndices[${a}])`:"0"};

      var x111: ${c} = getInputValue(batch, channel, depth1, height1, width1);
      var x112: ${c} = getInputValue(batch, channel, depth1, height1, width2);
      var x121: ${c} = getInputValue(batch, channel, depth1, height2, width1);
      var x122: ${c} = getInputValue(batch, channel, depth1, height2, width2);
      var x211: ${c} = getInputValue(batch, channel, depth2, height1, width1);
      var x212: ${c} = getInputValue(batch, channel, depth2, height1, width2);
      var x221: ${c} = getInputValue(batch, channel, depth2, height2, width1);
      var x222: ${c} = getInputValue(batch, channel, depth2, height2, width2);
      var dx1: ${c} = abs(depth - ${c}(depth1));
      var dx2: ${c} = abs(${c}(depth2) - depth);
      var dy1: ${c} = abs(height - ${c}(height1));
      var dy2: ${c} = abs(${c}(height2) - height);
      var dz1: ${c} = abs(width - ${c}(width1));
      var dz2: ${c} = abs(${c}(width2) - width);
      if (depth1 == depth2) {
        dx1 = 0.5;
        dx2 = 0.5;
      }
      if (height1 == height2) {
        dy1 = 0.5;
        dy2 = 0.5;
      }
      if (width1 == width2) {
        dz1 = 0.5;
        dz2 = 0.5;
      }
      return (x111 * dx2 * dy2 * dz2 + x112 * dx2 * dy2 * dz1 + x121 * dx2 * dy1 *dz2 + x122 * dx2 * dy1 * dz1 +
              x211 * dx1 * dy2 * dz2 + x212 * dx1 * dy2 * dz1 + x221 * dx1 * dy1 *dz2 + x222 * dx1 * dy1 * dz1);
    }`},lc=(e,t,r,i,n,a)=>{let s=e.dims,o=ec(a,t.axes,s.length),l=tc(s,i,n,t.axes),d=i.slice();i.length===0&&(d=s.map((w,v)=>w===0?1:l[v]/w),t.keepAspectRatioPolicy!=="stretch"&&(l=rc(s,d,t)));let c=K("output",e.dataType,l.length),h=R("input",e.dataType,s.length),f=B.size(l),_=s.length===l.length&&s.every((w,v)=>w===l[v]),g=t.coordinateTransformMode==="tf_crop_and_resize",$=t.extrapolationValue,k=h.type.value,b=w=>`
      ${_?"":`
      ${Yp(t.coordinateTransformMode,k)};
      ${(()=>{switch(t.mode){case"nearest":return`
              ${ac(h,s)};
              ${Jp(t.nearestMode,r,k)};
              ${nc(h,c,s,l,d.length,o.length,g)};
              `;case"linear":return`
              ${ic(c,s,l,d.length,o.length)};
              ${(()=>{if(s.length===2||s.length===4)return`${sc(h,c,s,g,$)}`;if(s.length===3||s.length===5)return`${uc(h,c,s,g,$)}`;throw Error("Linear mode only supports input dims 2, 3, 4 and 5 are supported in linear mode.")})()};
            `;case"cubic":return`
            ${(()=>{if(s.length===2||s.length===4)return`${oc(h,c,s,l,d,o,t.cubicCoeffA,g,t.extrapolationValue,t.excludeOutside)}`;throw Error("Cubic mode only supports input dims 2 and 4 are supported in linear mode.")})()};
            `;default:throw Error("Invalid resize mode")}})()};
      `}
      ${w.registerUniform("output_size","u32").registerUniform("scales","f32",d.length).registerUniform("roi","f32",o.length).declareVariables(h,c)}
      ${w.mainStart()}
        ${w.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
        ${_?"output[global_idx] = input[global_idx];":`
        let output_indices = ${c.offsetToIndices("global_idx")};
        var input_indices: ${h.type.indices};
        ${(()=>{switch(t.mode){case"nearest":return`input_indices = calculateInputIndicesFromOutputIndices(output_indices);
                if (checkInputIndices(input_indices)) {
                  output[global_idx] = ${h.getByIndices("input_indices")};
                } else {
                  output[global_idx] = ${t.extrapolationValue};
                }`;case"linear":return`output[global_idx] = ${s.length===2||s.length===4?"bilinearInterpolation":"trilinearInterpolation"}(output_indices);`;case"cubic":return"output[global_idx] = bicubicInterpolation(output_indices);";default:throw Error(`Unsupported resize mode: ${t.mode}`)}})()};
`}
      }`;return{name:"Resize",shaderCache:{hint:`${t.cacheKey}|${r}|${d.length>0?t.mode==="cubic"?d:d.length:""}|${n.length>0?n:""}|${o.length>0?o:""}|${_}|${t.mode==="nearest"?s.length:s}`,inputDependencies:["rank"]},getShaderSource:b,getRunData:()=>({outputs:[{dims:l,dataType:e.dataType}],dispatchGroup:{x:Math.ceil(f/64)},programUniforms:[{type:12,data:f},{type:1,data:d},{type:1,data:o},...X(s,l)]})}},dc=e=>{let t=e.customDataBuffer;return new Uint32Array(t.buffer,t.byteOffset,1)[0]},pc=(e,t)=>{let r=[],i=[],n=[],a=dc(e);if(t.antialias!==0)throw Error("Only default value (0) for Antialias attribute is supported");Xp(e.inputs,t,a,r,i,n),e.compute(lc(e.inputs[0],t,a,r,i,n),{inputs:[0]})},cc=e=>{let t=e.antialias,r=e.axes,i=e.coordinateTransformMode,n=e.cubicCoeffA,a=e.excludeOutside!==0,s=e.extrapolationValue,o=e.keepAspectRatioPolicy,l=e.mode,d=e.nearestMode===""?"simple":e.nearestMode;return fe({antialias:t,axes:r,coordinateTransformMode:i,cubicCoeffA:n,excludeOutside:a,extrapolationValue:s,keepAspectRatioPolicy:o,mode:l,nearestMode:d})}}),hc,fc,mc,Ng=U(()=>{"use strict";ee(),re(),ie(),hc=e=>{if(!e||e.length<3)throw new Error("layerNorm requires at least 3 inputs.");let t=e[0],r=e[1],i=e[2];if(t.dataType!==r.dataType||t.dataType!==i.dataType)throw new Error("All inputs must have the same data type");if(t.dims.length!==3&&t.dims.length!==2)throw new Error("Input must be 2D or 3D");if(r.dims.length!==3&&r.dims.length!==2)throw new Error("Skip must be 2D or 3D");let n=t.dims[t.dims.length-1],a=t.dims[t.dims.length-2];if(r.dims[r.dims.length-1]!==n)throw new Error("Skip must have the same hidden size as input");if(r.dims[r.dims.length-2]!==a)throw new Error("Skip must have the same sequence length as input");if(i.dims.length!==1)throw new Error("Gamma must be 1D");if(i.dims[i.dims.length-1]!==n)throw new Error("Gamma must have the same hidden size as input");if(e.length>3){let s=e[3];if(s.dims.length!==1)throw new Error("Beta must be 1D");if(s.dims[s.dims.length-1]!==n)throw new Error("Beta must have the same hidden size as input")}if(e.length>4){let s=e[4];if(s.dims.length!==1)throw new Error("Bias must be 1D");if(s.dims[s.dims.length-1]!==n)throw new Error("Bias must have the same hidden size as input")}},fc=(e,t,r,i)=>{let n=t.simplified,a=e[0].dims,s=B.size(a),o=a,l=s,d=a.slice(-1)[0],c=i?a.slice(0,-1).concat(1):[],h=!n&&e.length>3,f=e.length>4,_=i&&r>1,g=i&&r>2,$=r>3,k=64,b=$e(d),w=[{type:12,data:l},{type:12,data:b},{type:12,data:d},{type:1,data:t.epsilon}],v=I=>{let E=[{name:"output_size",type:"u32"},{name:"components",type:"u32"},{name:"hidden_size",type:"u32"},{name:"epsilon",type:"f32"}],z=[R("x",e[0].dataType,e[0].dims,b),R("skip",e[1].dataType,e[1].dims,b),R("gamma",e[2].dataType,e[2].dims,b)];h&&z.push(R("beta",e[3].dataType,e[3].dims,b)),f&&z.push(R("bias",e[4].dataType,e[4].dims,b)),z.push(K("output",e[0].dataType,o,b)),_&&z.push(K("mean_output",1,c)),g&&z.push(K("inv_std_output",1,c)),$&&z.push(K("input_skip_bias_sum",e[0].dataType,o,b));let x=Ee(e[0].dataType),N=Ee(1,b);return`

      ${I.registerUniforms(E).declareVariables(...z)}
      var<workgroup> sum_shared : array<${N}, ${k}>;
      var<workgroup> sum_squared_shared : array<${N}, ${k}>;

      ${I.mainStart([k,1,1])}
        let ix = local_id.x;
        let iy = global_id.x / ${k};

        let hidden_size_vectorized: u32 = uniforms.hidden_size / uniforms.components;
        var stride = hidden_size_vectorized / ${k};
        let offset = ix * stride + iy * hidden_size_vectorized;
        let offset1d = stride * ix;
        if (ix == ${k-1}) {
          stride = hidden_size_vectorized - stride * ix;
        }
        for (var i: u32 = 0; i < stride; i++) {
          let skip_value = skip[offset + i];
          let bias_value = ${f?"bias[offset1d + i]":x+"(0.0)"};
          let input_value = x[offset + i];
          let value = input_value + skip_value + bias_value;
          ${$?"input_skip_bias_sum[offset + i] = value;":""}
          output[offset + i] = value;
          let f32_value = ${Zt(x,b,"value")};
          sum_shared[ix] += f32_value;
          sum_squared_shared[ix] += f32_value * f32_value;
        }
        workgroupBarrier();

        var reduce_size : u32 = ${k};
        for (var curr_size = reduce_size >> 1;  curr_size > 0; curr_size = reduce_size >> 1) {
          reduce_size = curr_size + (reduce_size & 1);
          if (ix < curr_size) {
            sum_shared[ix] += sum_shared[ix + reduce_size];
            sum_squared_shared[ix] += sum_squared_shared[ix + reduce_size];
          }
          workgroupBarrier();
        }

        let sum = sum_shared[0];
        let square_sum = sum_squared_shared[0];
        let mean = ${ht("sum",b)} / f32(uniforms.hidden_size);
        let inv_std_dev = inverseSqrt(${ht("square_sum",b)} / f32(uniforms.hidden_size) ${n?"":"- mean * mean"} + uniforms.epsilon);
        ${_?"mean_output[global_idx] = mean;":""}
        ${g?"inv_std_output[global_idx] = inv_std_dev;":""}

        for (var i: u32 = 0; i < stride; i++) {
          output[offset + i] = (output[offset + i] ${n?"":`- ${x}(mean)`}) *
            ${x}(inv_std_dev) * gamma[offset1d + i]
            ${h?"+ beta[offset1d + i]":""};
        }
      }`},T=[{dims:o,dataType:e[0].dataType}];return r>1&&T.push({dims:c,dataType:1}),r>2&&T.push({dims:c,dataType:1}),r>3&&T.push({dims:a,dataType:e[0].dataType}),{name:"SkipLayerNormalization",shaderCache:{hint:`${b};${_};${g};${$}`,inputDependencies:e.map((I,E)=>"type")},getShaderSource:v,getRunData:()=>({outputs:T,dispatchGroup:{x:Math.ceil(l/d)},programUniforms:w})}},mc=(e,t)=>{hc(e.inputs);let r=[0];e.outputCount>1&&r.push(-3),e.outputCount>2&&r.push(-3),e.outputCount>3&&r.push(3),e.compute(fc(e.inputs,t,e.outputCount,!1),{outputs:r})}}),gc,fr,yc,Hn,_c,wc,bc,$c,Dg=U(()=>{"use strict";ee(),re(),be(),ie(),gc=(e,t)=>{if(!e||e.length<1)throw new Error("too few inputs");if(t.axes.length!==0){if(t.axes.length!==t.starts.length||t.axes.length!==t.ends.length)throw new Error("axes, starts and ends must have the same length")}else if(t.starts.length!==t.ends.length)throw new Error("starts and ends must have the same length");e.slice(1).forEach((r,i)=>{if(e[i+1].dataType!==6&&e[i+1].dataType!==7)throw new Error(`Input ${i} must be an array of int32 or int64`)})},fr=(e,t)=>{let r=[];if(e.length>t)if(e[t].dataType===7)e[t].getBigInt64Array().forEach(i=>r.push(Number(i)));else if(e[t].dataType===6)e[t].getInt32Array().forEach(i=>r.push(Number(i)));else throw new Error(`Input ${t} must be an array of int32 or int64`);return r},yc=(e,t)=>{if(e.length>1){let r=fr(e,1),i=fr(e,2),n=fr(e,3);return n.length===0&&(n=[...Array(e[0].dims.length).keys()]),fe({starts:r,ends:i,axes:n})}else return t},Hn=(e,t,r,i,n)=>{let a=e;return e<0&&(a+=r[i[t]]),n[t]<0?Math.max(0,Math.min(a,r[i[t]]-1)):Math.max(0,Math.min(a,r[i[t]]))},_c=(e,t,r)=>`fn calculateInputIndices(output_indices: ${t.type.indices}) -> ${e.type.indices} {
          var input_indices: ${e.type.indices};
          var carry = 0u;
          for (var i = ${r.length-1}; i >= 0; i--) {
            let input_shape_i = ${Q("uniforms.input_shape","i",r.length)};
            let steps_i = ${Q("uniforms.steps","i",r.length)};
            let signs_i = ${Q("uniforms.signs","i",r.length)};
            let starts_i = ${Q("uniforms.starts","i",r.length)};
            var output_index = ${t.indicesGet("output_indices","i")};
            var input_index = output_index * steps_i + starts_i + carry;
            carry = input_index / input_shape_i;
            input_index = input_index % input_shape_i;
            if (signs_i < 0) {
              input_index = input_shape_i - input_index - 1u + starts_i;
            }
            ${e.indicesSet("input_indices","i","input_index")};
          }
          return input_indices;
      }`,wc=(e,t)=>{let r=e[0].dims,i=B.size(r),n=t.axes.length>0?B.normalizeAxes(t.axes,r.length):[...Array(r.length).keys()],a=fr(e,4);a.forEach(b=>b!==0||(()=>{throw new Error("step cannot be 0")})),a.length===0&&(a=Array(n.length).fill(1));let s=t.starts.map((b,w)=>Hn(b,w,r,n,a)),o=t.ends.map((b,w)=>Hn(b,w,r,n,a));if(n.length!==s.length||n.length!==o.length)throw new Error("start, ends and axes should have the same number of elements");if(n.length!==r.length)for(let b=0;b<r.length;++b)n.includes(b)||(s.splice(b,0,0),o.splice(b,0,r[b]),a.splice(b,0,1));let l=a.map(b=>Math.sign(b));a.forEach((b,w,v)=>{if(b<0){let T=(o[w]-s[w])/b,I=s[w],E=I+T*a[w];s[w]=E,o[w]=I,v[w]=-b}});let d=r.slice(0);n.forEach((b,w)=>{d[b]=Math.ceil((o[b]-s[b])/a[b])});let c={dims:d,dataType:e[0].dataType},h=K("output",e[0].dataType,d.length),f=R("input",e[0].dataType,e[0].dims.length),_=B.size(d),g=[{name:"outputSize",type:"u32"},{name:"starts",type:"u32",length:s.length},{name:"signs",type:"i32",length:l.length},{name:"steps",type:"u32",length:a.length}],$=[{type:12,data:_},{type:12,data:s},{type:6,data:l},{type:12,data:a},...X(e[0].dims,d)],k=b=>`
      ${b.registerUniforms(g).declareVariables(f,h)}
        ${_c(f,h,r)}
        ${b.mainStart()}
          ${b.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
          let output_indices = ${h.offsetToIndices("global_idx")};
          let input_indices = calculateInputIndices(output_indices);
          ${h.setByOffset("global_idx",f.getByIndices("input_indices"))}
      }`;return{name:"Slice",shaderCache:{hint:`${l.length}_${s.length}_${a.length}`,inputDependencies:["rank"]},getShaderSource:k,getRunData:()=>({outputs:[c],dispatchGroup:{x:Math.ceil(i/64)},programUniforms:$})}},bc=(e,t)=>{gc(e.inputs,t);let r=yc(e.inputs,t);e.compute(wc(e.inputs,r),{inputs:[0]})},$c=e=>{let t=e.starts,r=e.ends,i=e.axes;return fe({starts:t,ends:r,axes:i})}}),vc,xc,Sc,kc,Ug=U(()=>{"use strict";ee(),re(),be(),ft(),ie(),vc=e=>{if(!e||e.length!==1)throw new Error("Softmax op requires 1 input.")},xc=(e,t)=>{let r=e.inputs[0],i=r.dims,n=B.size(i),a=i.length,s=B.normalizeAxis(t.axis,a),o=s<i.length-1,l,d=[];o?(d=Array.from({length:a},(z,x)=>x),d[s]=a-1,d[a-1]=s,l=e.compute(Le(r,d),{inputs:[r],outputs:[-1]})[0]):l=r;let c=l.dims,h=c[a-1],f=n/h,_=$e(h),g=h/_,$=64;f===1&&($=256);let k=(z,x)=>x===4?`max(max(${z}.x, ${z}.y), max(${z}.z, ${z}.w))`:x===2?`max(${z}.x, ${z}.y)`:x===3?`max(max(${z}.x, ${z}.y), ${z}.z)`:z,b=R("x",l.dataType,l.dims,_),w=K("result",l.dataType,l.dims,_),v=b.type.value,T=Ee(l.dataType)==="f32"?`var threadMax = ${v}(-3.4028234663852886e+38f);`:`var threadMax = ${v}(-65504.0h);`,I=z=>`
      var<workgroup> rowMaxShared : ${v};
      var<workgroup> rowSumShared : ${v};
      var<workgroup> threadShared : array<${v}, ${$}>;

      fn getValue(row: i32, col: i32, row_stride: i32) -> ${v} {
        let index = row * row_stride + col;
        return x[index];
      }

      fn setValue(row: i32, col: i32, row_stride: i32, value: ${v}) {
        let index = row * row_stride + col;
        result[index] = value;
      }
      ${z.registerUniform("packedCols","i32").declareVariables(b,w)}
      ${z.mainStart($)}
        let gindex = i32(global_idx);
        let lindex = i32(local_idx);
        const wg = ${$};
        let row = gindex / wg;
        let cols = uniforms.packedCols;
        let row_stride : i32 = uniforms.packedCols;

        // find the rows max
        ${T}
        for (var col = lindex; col < cols; col += wg) {
          let value = getValue(row, col, row_stride);
          threadMax = max(threadMax, value);
        }
        if (lindex < cols) {
          threadShared[lindex] = threadMax;
        }
        workgroupBarrier();

        var reduceSize = min(cols, wg);
        for (var currSize = reduceSize >> 1;  currSize > 0; currSize = reduceSize >> 1) {
          reduceSize = currSize + (reduceSize & 1);
          if (lindex < currSize) {
            threadShared[lindex] = max(threadShared[lindex], threadShared[lindex + reduceSize]);
          }
          workgroupBarrier();
        }
        if (lindex == 0) {
          rowMaxShared = ${v}(${k("threadShared[0]",_)});
        }
        workgroupBarrier();

        // find the rows sum
        var threadSum = ${v}(0.0);
        for (var col = lindex; col < cols; col += wg) {
          let subExp = exp(getValue(row, col, row_stride) - rowMaxShared);
          threadSum += subExp;
        }
        threadShared[lindex] = threadSum;
        workgroupBarrier();

        for (var currSize = wg >> 1;  currSize > 0; currSize = currSize >> 1) {
          if (lindex < currSize) {
            threadShared[lindex] = threadShared[lindex] + threadShared[lindex + currSize];
          }
          workgroupBarrier();
        }
        if (lindex == 0) {
          rowSumShared = ${v}(${ht("threadShared[0]",_)});
        }
        workgroupBarrier();

        // calculate final value for each element in the row
        for (var col = lindex; col < cols; col += wg) {
          var value = exp(getValue(row, col, row_stride) - rowMaxShared) / rowSumShared;
          // max operation protects against NaN since all values should be >=0
          value = max(value, ${v}(0.0));
          setValue(row, col, row_stride, value);
        }
      }`,E=e.compute({name:"Softmax",shaderCache:{hint:`${_};${$}`,inputDependencies:["type"]},getRunData:()=>({outputs:[{dims:c,dataType:l.dataType}],dispatchGroup:{x:f},programUniforms:[{type:6,data:g}]}),getShaderSource:I},{inputs:[l],outputs:[o?-1:0]})[0];o&&e.compute(Le(E,d),{inputs:[E]})},Sc=(e,t)=>{vc(e.inputs),xc(e,t)},kc=e=>fe({axis:e.axis})}),jn,Tc,Ic,Ec,Cc,Pg=U(()=>{"use strict";ee(),re(),ie(),jn=e=>Array.from(e.getBigInt64Array(),Number),Tc=e=>{if(!e||e.length!==2)throw new Error("Tile requires 2 inputs.");if(e[0].dataType!==1&&e[0].dataType!==10&&e[0].dataType!==6&&e[0].dataType!==12)throw new Error("Tile only support float, float16, int32, and uint32 data types");if(e[1].dataType!==7)throw new Error("Tile `repeats` input should be of int64 data type");if(e[1].dims.length!==1)throw new Error("Tile `repeats` input should be 1-D");if(jn(e[1]).length!==e[0].dims.length)throw new Error("Tile `repeats` input should have same number of elements as rank of input data tensor")},Ic=(e,t)=>{let r=[];for(let i=0;i<e.length;++i)r.push(e[i]*t[i]);return r},Ec=(e,t)=>{let r=e[0].dims,i=t??jn(e[1]),n=Ic(r,i),a=B.size(n),s=e[0].dataType,o=R("input",s,r.length),l=K("output",s,n.length),d=c=>`
      const inputShape = ${o.indices(...r)};
      ${c.registerUniform("output_size","u32").declareVariables(o,l)}
      ${c.mainStart()}
      ${c.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
      let output_indices = ${l.offsetToIndices("global_idx")};
      var input_indices: ${o.type.indices};
      for (var i = 0; i < ${r.length}; i++) {
        let input_dim_i = ${o.indicesGet("uniforms.input_shape","i")};
        let input_dim_value = ${l.indicesGet("output_indices","i")}  % input_dim_i;

        ${o.indicesSet("input_indices","i","input_dim_value")}
      }
      ${l.setByOffset("global_idx",o.getByIndices("input_indices"))}
    }`;return{name:"Tile",shaderCache:{hint:`${i}`,inputDependencies:["rank"]},getRunData:()=>({outputs:[{dims:n,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(a/64)},programUniforms:[{type:12,data:a},...X(e[0].dims,n)]}),getShaderSource:d}},Cc=e=>{Tc(e.inputs),e.compute(Ec(e.inputs),{inputs:[0]})}}),zc,Ac,Oc,Lg=U(()=>{"use strict";ee(),re(),ie(),zc=(e,t,r,i,n)=>{let a=K("output_data",n,r.length,4),s=R("a_data",t[1].dataType,t[1].dims.length,4),o=R("b_data",t[2].dataType,t[2].dims.length,4),l=R("c_data",t[0].dataType,t[0].dims.length,4),d,c=(h,f,_)=>`select(${f}, ${h}, ${_})`;if(!i)d=a.setByOffset("global_idx",c(s.getByOffset("global_idx"),o.getByOffset("global_idx"),l.getByOffset("global_idx")));else{let h=(f,_,g="")=>{let $=`a_data[index_a${_}][component_a${_}]`,k=`b_data[index_b${_}][component_b${_}]`,b=`bool(c_data[index_c${_}] & (0xffu << (component_c${_} * 8)))`;return`
            let output_indices${_} = ${a.offsetToIndices(`global_idx * 4u + ${_}u`)};
            let offset_a${_} = ${s.broadcastedIndicesToOffset(`output_indices${_}`,a)};
            let offset_b${_} = ${o.broadcastedIndicesToOffset(`output_indices${_}`,a)};
            let offset_c${_} = ${l.broadcastedIndicesToOffset(`output_indices${_}`,a)};
            let index_a${_} = offset_a${_} / 4u;
            let index_b${_} = offset_b${_} / 4u;
            let index_c${_} = offset_c${_} / 4u;
            let component_a${_} = offset_a${_} % 4u;
            let component_b${_} = offset_b${_} % 4u;
            let component_c${_} = offset_c${_} % 4u;
            ${f}[${_}] = ${g}(${c($,k,b)});
          `};n===9?d=`
            var data = vec4<u32>(0);
            ${h("data",0,"u32")}
            ${h("data",1,"u32")}
            ${h("data",2,"u32")}
            ${h("data",3,"u32")}
            output_data[global_idx] = dot(vec4<u32>(0x1, 0x100, 0x10000, 0x1000000), vec4<u32>(data));`:d=`
            ${h("output_data[global_idx]",0)}
            ${h("output_data[global_idx]",1)}
            ${h("output_data[global_idx]",2)}
            ${h("output_data[global_idx]",3)}
          `}return`
        ${e.registerUniform("vec_size","u32").declareVariables(l,s,o,a)}
        ${e.mainStart()}
        ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.vec_size")}
        ${d}
      }`},Ac=e=>{let t=e[1].dims,r=e[2].dims,i=e[0].dims,n=e[1].dataType,a=!(B.areEqual(t,r)&&B.areEqual(r,i)),s=t,o=B.size(t);if(a){let d=jt.calcShape(jt.calcShape(t,r,!1),i,!1);if(!d)throw new Error("Can't perform where op on the given tensors");s=d,o=B.size(s)}let l=Math.ceil(o/4);return{name:"Where",shaderCache:{inputDependencies:["rank","rank","rank"]},getShaderSource:d=>zc(d,e,s,a,n),getRunData:()=>({outputs:[{dims:s,dataType:n}],dispatchGroup:{x:Math.ceil(o/64/4)},programUniforms:[{type:12,data:l},...X(i,t,r,s)]})}},Oc=e=>{e.compute(Ac(e.inputs))}}),Bc,qg=U(()=>{"use strict";eg(),nn(),tg(),rg(),ig(),ng(),ag(),dg(),cg(),hg(),fg(),mg(),gg(),yg(),_g(),wg(),bg(),$g(),vg(),xg(),Sg(),kg(),Tg(),Ig(),Eg(),Cg(),Fd(),zg(),Ag(),Og(),Bg(),Mg(),en(),Rg(),tp(),Ng(),Dg(),Ug(),Yd(),Pg(),ft(),un(),Lg(),Bc=new Map([["Abs",[su]],["Acos",[ou]],["Acosh",[uu]],["Add",[Qu]],["ArgMax",[Fo,rn]],["ArgMin",[Go,rn]],["Asin",[lu]],["Asinh",[du]],["Atan",[pu]],["Atanh",[cu]],["Attention",[Xo]],["AveragePool",[Ap,zp]],["BatchNormalization",[tu]],["BiasAdd",[nu]],["BiasSplitGelu",[ju]],["Cast",[fu,hu]],["Ceil",[yu]],["Clip",[gu]],["Concat",[ul,ll]],["Conv",[$n,wn]],["ConvTranspose",[Nl,Bl]],["Cos",[_u]],["Cosh",[wu]],["CumSum",[Ul,Pl]],["DepthToSpace",[Vl,Gl]],["DequantizeLinear",[Lp,qp]],["DFT",[Xl,Yl]],["Div",[Xu]],["Einsum",[nd,ad]],["Elu",[bu,or]],["Equal",[Yu]],["Erf",[$u]],["Exp",[vu]],["Expand",[ld]],["FastGelu",[pd]],["Floor",[xu]],["FusedConv",[$n,wn]],["Gather",[md,fd]],["GatherElements",[Td,kd]],["GatherBlockQuantized",[$d,vd]],["GatherND",[yd,_d]],["Gelu",[Su]],["Gemm",[zd,Cd]],["GlobalAveragePool",[Bp,Op]],["GlobalMaxPool",[Dp,Np]],["Greater",[rl]],["GreaterOrEqual",[nl]],["GridSample",[Pd,Ld]],["GroupQueryAttention",[ap]],["HardSigmoid",[Ou,Au]],["HardSwish",[Bu]],["InstanceNormalization",[up]],["LayerNormalization",[pp]],["LeakyRelu",[ku,or]],["Less",[il]],["LessOrEqual",[al]],["Log",[qu]],["MatMul",[hp]],["MatMulNBits",[yp,_p]],["MaxPool",[Mp,Rp]],["Mul",[Ju]],["MultiHeadAttention",[Gd,Wd]],["Neg",[Iu]],["Not",[Tu]],["Pad",[Ip]],["Pow",[el]],["QuickGelu",[Gu,or]],["Range",[Gp]],["Reciprocal",[Eu]],["ReduceMin",[Po]],["ReduceMean",[Mo]],["ReduceMax",[Uo]],["ReduceSum",[qo]],["ReduceProd",[Lo]],["ReduceL1",[Ro]],["ReduceL2",[No]],["ReduceLogSum",[Vo]],["ReduceLogSumExp",[Do]],["ReduceSumSquare",[Wo]],["Relu",[Cu]],["Resize",[pc,cc]],["RotaryEmbedding",[ep]],["ScatterND",[Kp,jp]],["Sigmoid",[zu]],["Sin",[Mu]],["Sinh",[Ru]],["Slice",[bc,$c]],["SkipLayerNormalization",[mc]],["Split",[Qd,Xd]],["Sqrt",[Nu]],["Softmax",[Sc,kc]],["Sub",[tl]],["Tan",[Du]],["Tanh",[Uu]],["ThresholdedRelu",[Lu,or]],["Tile",[Cc]],["Transpose",[eo,to]],["Where",[Oc]]])}),Mc,Wg=U(()=>{"use strict";Ue(),ut(),ie(),Mc=class{constructor(e){this.backend=e,this.repo=new Map,this.attributesBound=!1}getArtifact(e){return this.repo.get(e)}setArtifact(e,t){this.repo.set(e,t)}run(e,t,r,i,n){qe(e.programInfo.name);let a=this.backend.device,s=this.backend.getComputePassEncoder();this.backend.writeTimestamp(this.backend.pendingDispatchNumber*2);let o=[];for(let d of t)o.push({binding:o.length,resource:{buffer:d.buffer}});for(let d of r)o.push({binding:o.length,resource:{buffer:d.buffer}});n&&o.push({binding:o.length,resource:n});let l=a.createBindGroup({layout:e.computePipeline.getBindGroupLayout(0),entries:o,label:e.programInfo.name});if(this.backend.sessionStatus==="capturing"){let d={kernelId:this.backend.currentKernelId,computePipeline:e.computePipeline,bindGroup:l,dispatchGroup:i};this.backend.capturedCommandList.get(this.backend.currentSessionId).push(d)}s.setPipeline(e.computePipeline),s.setBindGroup(0,l),s.dispatchWorkgroups(...i),this.backend.writeTimestamp(this.backend.pendingDispatchNumber*2+1),this.backend.pendingDispatchNumber++,(this.backend.pendingDispatchNumber>=this.backend.maxDispatchNumber||this.backend.queryType==="at-passes")&&this.backend.endComputePass(),this.backend.pendingDispatchNumber>=this.backend.maxDispatchNumber&&this.backend.flush(),Ne(e.programInfo.name)}dispose(){}build(e,t){qe(e.name);let r=this.backend.device,i=[];[{feature:"shader-f16",extension:"f16"},{feature:"subgroups",extension:"subgroups"}].forEach(d=>{r.features.has(d.feature)&&i.push(`enable ${d.extension};`)});let n=Ks(t,this.backend.device.limits),a=e.getShaderSource(n),s=`${i.join(`
`)}
${n.additionalImplementations}
${a}`,o=r.createShaderModule({code:s,label:e.name});de("verbose",()=>`[WebGPU] ${e.name} shader code: ${s}`);let l=r.createComputePipeline({compute:{module:o,entryPoint:"main"},layout:"auto",label:e.name});return Ne(e.name),{programInfo:e,computePipeline:l,uniformVariablesInfo:n.variablesInfo}}normalizeDispatchGroupSize(e){let t=typeof e=="number"?e:e.x,r=typeof e=="number"?1:e.y||1,i=typeof e=="number"?1:e.z||1,n=this.backend.device.limits.maxComputeWorkgroupsPerDimension;if(t<=n&&r<=n&&i<=n)return[t,r,i];let a=t*r*i,s=Math.ceil(Math.sqrt(a));if(s>n){if(s=Math.ceil(Math.cbrt(a)),s>n)throw new Error("Total dispatch size exceeds WebGPU maximum.");return[s,s,s]}else return[s,s,1]}}}),Rc={};Gt(Rc,{WebGpuBackend:()=>Pc});var Nc,Dc,Uc,Pc,Vg=U(()=>{"use strict";Ue(),ee(),ut(),Bs(),Ym(),qg(),Wg(),Nc=(e,t)=>{if(t.length!==e.length)throw new Error(`inputDependencies length ${t.length} is not equal to inputTensors length ${e.length}.`);let r=[];for(let i=0;i<e.length;++i){let n=e[i].dataType;switch(t[i]){case"none":{r.push("");break}case"type":{r.push(`${n}`);break}case"rank":{let a=e[i].dims.length;r.push(`${n};${a}`);break}case"dims":{let a=e[i].dims.join(",");r.push(`${n};${a}`);break}default:throw new Error(`unsupported input dependency: ${t[i]}`)}}return r.join("|")},Dc=(e,t,r)=>{let i=e.name;return e.shaderCache?.hint&&(i+="["+e.shaderCache.hint+"]"),i+=":"+r+`:${Nc(t,e.shaderCache?.inputDependencies??new Array(t.length).fill("dims"))}`,i},Uc=class{constructor(e){e&&(this.architecture=e.architecture,this.vendor=e.vendor)}isArchitecture(e){return this.architecture===e}isVendor(e){return this.vendor===e}},Pc=class{constructor(){this.currentSessionId=null,this.currentKernelId=null,this.commandEncoder=null,this.computePassEncoder=null,this.maxDispatchNumber=16,this.pendingDispatchNumber=0,this.pendingKernels=[],this.pendingQueries=new Map,this.sessionStatus="default",this.capturedCommandList=new Map,this.capturedPendingKernels=new Map,this.sessionExternalDataMapping=new Map}get currentKernelCustomData(){if(this.currentKernelId===null)throw new Error("currentKernelCustomData(): currentKernelId is null. (should not happen)");let e=this.kernelCustomData.get(this.currentKernelId);return e||(e={},this.kernelCustomData.set(this.currentKernelId,e)),e}async initialize(e,t){this.env=e;let r=[],i={requiredLimits:{maxComputeWorkgroupStorageSize:t.limits.maxComputeWorkgroupStorageSize,maxComputeWorkgroupsPerDimension:t.limits.maxComputeWorkgroupsPerDimension,maxStorageBufferBindingSize:t.limits.maxStorageBufferBindingSize,maxBufferSize:t.limits.maxBufferSize,maxComputeInvocationsPerWorkgroup:t.limits.maxComputeInvocationsPerWorkgroup,maxComputeWorkgroupSizeX:t.limits.maxComputeWorkgroupSizeX,maxComputeWorkgroupSizeY:t.limits.maxComputeWorkgroupSizeY,maxComputeWorkgroupSizeZ:t.limits.maxComputeWorkgroupSizeZ},requiredFeatures:r},n=o=>t.features.has(o)&&r.push(o)&&!0;n("chromium-experimental-timestamp-query-inside-passes")||n("timestamp-query"),n("shader-f16"),n("subgroups"),this.device=await t.requestDevice(i);let a=t,s=t.info??(typeof a.requestAdapterInfo=="function"?await a.requestAdapterInfo():void 0);this.adapterInfo=new Uc(s),this.gpuDataManager=Gs(this),this.programManager=new Mc(this),this.kernels=new Map,this.kernelPersistentData=new Map,this.kernelCustomData=new Map,Ui(e.logLevel,!!e.debug),this.device.onuncapturederror=o=>{o.error instanceof GPUValidationError&&console.error(`An uncaught WebGPU validation error was raised: ${o.error.message}`)},Object.defineProperty(this.env.webgpu,"device",{value:this.device,writable:!1,enumerable:!0,configurable:!0}),Object.defineProperty(this.env.webgpu,"adapter",{value:t,writable:!1,enumerable:!0,configurable:!1}),this.setQueryType()}dispose(){typeof this.querySet<"u"&&this.querySet.destroy(),this.gpuDataManager.dispose(),this.device&&this.env?.webgpu&&this.device.lost.then(()=>{delete this.env.webgpu.device})}getCommandEncoder(){return this.commandEncoder||(this.commandEncoder=this.device.createCommandEncoder()),this.commandEncoder}getComputePassEncoder(){if(!this.computePassEncoder){let e=this.getCommandEncoder(),t={};this.queryType==="at-passes"&&(t.timestampWrites={querySet:this.querySet,beginningOfPassWriteIndex:this.pendingDispatchNumber*2,endOfPassWriteIndex:this.pendingDispatchNumber*2+1}),this.computePassEncoder=e.beginComputePass(t)}return this.computePassEncoder}endComputePass(){this.computePassEncoder&&(this.computePassEncoder.end(),this.computePassEncoder=null)}flush(){if(!this.commandEncoder)return;qe(),this.endComputePass();let e;this.queryType!=="none"&&(this.commandEncoder.resolveQuerySet(this.querySet,0,this.pendingDispatchNumber*2,this.queryResolveBuffer,0),e=this.device.createBuffer({size:this.pendingDispatchNumber*2*8,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST}),this.pendingQueries.set(e,this.pendingKernels),this.pendingKernels=[],this.commandEncoder.copyBufferToBuffer(this.queryResolveBuffer,0,e,0,this.pendingDispatchNumber*2*8)),this.device.queue.submit([this.commandEncoder.finish()]),this.gpuDataManager.refreshPendingBuffers(),this.commandEncoder=null,this.pendingDispatchNumber=0,this.queryType!=="none"&&e.mapAsync(GPUMapMode.READ).then(()=>{let t=new BigUint64Array(e.getMappedRange()),r=this.pendingQueries.get(e);for(let i=0;i<t.length/2;i++){let n=r[i],a=n.kernelId,s=this.kernels.get(a),o=s.kernelType,l=s.kernelName,d=n.programName,c=n.inputTensorViews,h=n.outputTensorViews,f=t[i*2],_=t[i*2+1];typeof this.queryTimeBase>"u"&&(this.queryTimeBase=f);let g=Number(f-this.queryTimeBase),$=Number(_-this.queryTimeBase);if(!Number.isSafeInteger(g)||!Number.isSafeInteger($))throw new RangeError("incorrect timestamp range");if(this.env.webgpu.profiling?.ondata)this.env.webgpu.profiling.ondata({version:1,inputsMetadata:c.map(k=>({dims:k.dims,dataType:ot(k.dataType)})),outputsMetadata:h.map(k=>({dims:k.dims,dataType:ot(k.dataType)})),kernelId:a,kernelType:o,kernelName:l,programName:d,startTime:g,endTime:$});else{let k="";c.forEach((w,v)=>{k+=`input[${v}]: [${w.dims}] | ${ot(w.dataType)}, `});let b="";h.forEach((w,v)=>{b+=`output[${v}]: [${w.dims}] | ${ot(w.dataType)}, `}),console.log(`[profiling] kernel "${a}|${o}|${l}|${d}" ${k}${b}start time: ${g} ns, execution time: ${$-g} ns`)}kr("GPU",`${d}::${f}::${_}`)}e.unmap(),this.pendingQueries.delete(e)}),Ne()}run(e,t,r,i,n,a){qe(e.name);let s=[];for(let w=0;w<t.length;++w){let v=t[w].data;if(v===0)continue;let T=this.gpuDataManager.get(v);if(!T)throw new Error(`no GPU data for input: ${v}`);s.push(T)}let{outputs:o,dispatchGroup:l,programUniforms:d}=e.getRunData(t),c=r.length===0?o.map((w,v)=>v):r;if(c.length!==o.length)throw new Error(`Output size ${c.length} must be equal to ${o.length}.`);let h=[],f=[];for(let w=0;w<o.length;++w){if(!Number.isInteger(c[w])||c[w]<-3||c[w]>=a)throw new Error(`Invalid output index: ${c[w]}`);if(c[w]===-3)continue;let v=c[w]===-1,T=c[w]===-2,I=v||T?n(o[w].dataType,o[w].dims):i(c[w],o[w].dataType,o[w].dims);if(h.push(I),I.data===0)continue;let E=this.gpuDataManager.get(I.data);if(!E)throw new Error(`no GPU data for output: ${I.data}`);if(v&&this.temporaryData.push(E),T){let z=this.kernelPersistentData.get(this.currentKernelId);z||(z=[],this.kernelPersistentData.set(this.currentKernelId,z)),z.push(E)}f.push(E)}if(s.length!==t.length||f.length!==h.length){if(f.length===0)return Ne(e.name),h;throw new Error(`Program ${e.name} has zero-sized tensor(s) in inputs or outputs. This is not supported now.`)}let _;if(d){let w=0,v=[];d.forEach(z=>{let x=typeof z.data=="number"?[z.data]:z.data;if(x.length===0)return;let N=z.type===10?2:4,D,H;z.type===10?(H=x.length>4?16:x.length>2?8:x.length*N,D=x.length>4?16:N*x.length):(H=x.length<=2?x.length*N:16,D=16),w=Math.ceil(w/H)*H,v.push(w);let Z=z.type===10?8:4;w+=x.length>4?Math.ceil(x.length/Z)*D:x.length*N});let T=16;w=Math.ceil(w/T)*T;let I=new ArrayBuffer(w);d.forEach((z,x)=>{let N=v[x],D=typeof z.data=="number"?[z.data]:z.data;if(z.type===6)new Int32Array(I,N,D.length).set(D);else if(z.type===12)new Uint32Array(I,N,D.length).set(D);else if(z.type===10)new Uint16Array(I,N,D.length).set(D);else if(z.type===1)new Float32Array(I,N,D.length).set(D);else throw new Error(`Unsupported uniform type: ${ot(z.type)}`)});let E=this.gpuDataManager.create(w,GPUBufferUsage.COPY_DST|GPUBufferUsage.UNIFORM);this.device.queue.writeBuffer(E.buffer,0,I,0,w),this.gpuDataManager.release(E.id),_={offset:0,size:w,buffer:E.buffer}}let g=this.programManager.normalizeDispatchGroupSize(l),$=g[1]===1&&g[2]===1,k=Dc(e,t,$),b=this.programManager.getArtifact(k);if(b||(b=this.programManager.build(e,g),this.programManager.setArtifact(k,b),de("info",()=>`[artifact] key: ${k}, programName: ${e.name}`)),d&&b.uniformVariablesInfo){if(d.length!==b.uniformVariablesInfo.length)throw new Error(`Uniform variables count mismatch: expect ${b.uniformVariablesInfo.length}, got ${d.length} in program "${b.programInfo.name}".`);for(let w=0;w<d.length;w++){let v=d[w],T=v.type,I=typeof v.data=="number"?1:v.data.length,[E,z]=b.uniformVariablesInfo[w];if(T!==E||I!==z)throw new Error(`Uniform variable ${w} mismatch: expect type ${E} with size ${z}, got type ${T} with size ${I} in program "${b.programInfo.name}".`)}}if(de("info",()=>`[ProgramManager] run "${e.name}" (key=${k}) with ${g[0]}x${g[1]}x${g[2]}`),this.queryType!=="none"||this.sessionStatus==="capturing"){let w={kernelId:this.currentKernelId,programName:b.programInfo.name,inputTensorViews:t,outputTensorViews:h};this.pendingKernels.push(w),this.sessionStatus==="capturing"&&this.capturedPendingKernels.get(this.currentSessionId).push(w)}return this.programManager.run(b,s,f,g,_),Ne(e.name),h}upload(e,t){this.gpuDataManager.upload(e,t)}memcpy(e,t){this.gpuDataManager.memcpy(e,t)}async download(e,t){await this.gpuDataManager.download(e,t)}alloc(e){return this.gpuDataManager.create(e).id}free(e){return this.gpuDataManager.release(e)}createKernel(e,t,r,i){let n=Bc.get(e);if(!n)throw new Error(`kernel not implemented: ${e}`);let a={kernelType:e,kernelName:i,kernelEntry:n[0],attributes:[n[1],r]};this.kernels.set(t,a)}releaseKernel(e){let t=this.kernelPersistentData.get(e);if(t){for(let r of t)this.gpuDataManager.release(r.id);this.kernelPersistentData.delete(e)}this.kernelCustomData.delete(e),this.kernels.delete(e)}computeKernel(e,t,r){let i=this.kernels.get(e);if(!i)throw new Error(`kernel not created: ${e}`);let n=i.kernelType,a=i.kernelName,s=i.kernelEntry,o=i.attributes;if(this.currentKernelId!==null)throw new Error(`kernel "[${n}] ${a}" is not allowed to be called recursively`);this.currentKernelId=e,o[0]&&(o[1]=o[0](o[1]),o[0]=void 0),de("info",()=>`[WebGPU] Start to run kernel "[${n}] ${a}"...`);let l=this.env.debug;this.temporaryData=[];try{return l&&this.device.pushErrorScope("validation"),s(t,o[1]),0}catch(d){return r.push(Promise.resolve(`[WebGPU] Kernel "[${n}] ${a}" failed. ${d}`)),1}finally{l&&r.push(this.device.popErrorScope().then(d=>d?`GPU validation error for kernel "[${n}] ${a}": ${d.message}`:null));for(let d of this.temporaryData)this.gpuDataManager.release(d.id);this.temporaryData=[],this.currentKernelId=null}}registerBuffer(e,t,r,i){let n=this.sessionExternalDataMapping.get(e);n||(n=new Map,this.sessionExternalDataMapping.set(e,n));let a=n.get(t),s=this.gpuDataManager.registerExternalBuffer(r,i,a);return n.set(t,[s,r]),s}unregisterBuffers(e){let t=this.sessionExternalDataMapping.get(e);t&&(t.forEach(r=>this.gpuDataManager.unregisterExternalBuffer(r[0])),this.sessionExternalDataMapping.delete(e))}getBuffer(e){let t=this.gpuDataManager.get(e);if(!t)throw new Error(`no GPU data for buffer: ${e}`);return t.buffer}createDownloader(e,t,r){return async()=>{let i=await Zi(this,e,t);return Pi(i.buffer,r)}}writeTimestamp(e){this.queryType==="inside-passes"&&this.computePassEncoder.writeTimestamp(this.querySet,e)}setQueryType(){this.queryType="none",(this.env.webgpu.profiling?.mode==="default"||(typeof this.env.trace>"u"?this.env.wasm.trace:this.env.trace))&&(this.device.features.has("chromium-experimental-timestamp-query-inside-passes")?this.queryType="inside-passes":this.device.features.has("timestamp-query")&&(this.queryType="at-passes"),this.queryType!=="none"&&typeof this.querySet>"u"&&(this.querySet=this.device.createQuerySet({type:"timestamp",count:this.maxDispatchNumber*2}),this.queryResolveBuffer=this.device.createBuffer({size:this.maxDispatchNumber*2*8,usage:GPUBufferUsage.COPY_SRC|GPUBufferUsage.QUERY_RESOLVE})))}captureBegin(){de("info","captureBegin"),this.capturedCommandList.get(this.currentSessionId)||this.capturedCommandList.set(this.currentSessionId,[]),this.capturedPendingKernels.get(this.currentSessionId)||this.capturedPendingKernels.set(this.currentSessionId,[]),this.flush(),this.sessionStatus="capturing"}captureEnd(){de("info","captureEnd"),this.flush(),this.sessionStatus="default"}replay(){de("info","replay"),this.sessionStatus="replaying";let e=this.capturedCommandList.get(this.currentSessionId),t=this.capturedPendingKernels.get(this.currentSessionId),r=e.length;this.pendingKernels=[];for(let i=0;i<r;i++){let n=this.getComputePassEncoder(),a=e[i];this.writeTimestamp(this.pendingDispatchNumber*2),n.setPipeline(a.computePipeline),n.setBindGroup(0,a.bindGroup),n.dispatchWorkgroups(...a.dispatchGroup),this.writeTimestamp(this.pendingDispatchNumber*2+1),this.pendingDispatchNumber++,this.queryType!=="none"&&this.pendingKernels.push(t[i]),(this.pendingDispatchNumber>=this.maxDispatchNumber||this.queryType==="at-passes")&&this.endComputePass(),this.pendingDispatchNumber>=this.maxDispatchNumber&&this.flush()}this.flush(),this.sessionStatus="default"}onCreateSession(){this.gpuDataManager.onCreateSession()}onReleaseSession(e){this.unregisterBuffers(e),this.capturedCommandList.has(e)&&this.capturedCommandList.delete(e),this.capturedPendingKernels.has(e)&&this.capturedPendingKernels.delete(e),this.gpuDataManager.onReleaseSession(e)}onRunStart(e){this.currentSessionId=e,this.setQueryType()}}}),Lc={};Gt(Lc,{init:()=>Wc});var Hr,qc,Wc,Gg=U(()=>{"use strict";ee(),ut(),re(),Xm(),Hr=class km{constructor(t,r,i,n){this.module=t,this.dataType=r,this.data=i,this.dims=n}getFloat32Array(){if(this.dataType!==1)throw new Error("Invalid data type");let t=B.size(this.dims);return t===0?new Float32Array:new Float32Array(this.module.HEAP8.buffer,this.data,t)}getBigInt64Array(){if(this.dataType!==7)throw new Error("Invalid data type");let t=B.size(this.dims);return t===0?new BigInt64Array:new BigInt64Array(this.module.HEAP8.buffer,this.data,t)}getInt32Array(){if(this.dataType!==6)throw new Error("Invalid data type");let t=B.size(this.dims);return t===0?new Int32Array:new Int32Array(this.module.HEAP8.buffer,this.data,t)}getUint16Array(){if(this.dataType!==10&&this.dataType!==4)throw new Error("Invalid data type");let t=B.size(this.dims);return t===0?new Uint16Array:new Uint16Array(this.module.HEAP8.buffer,this.data,t)}reshape(t){if(B.size(t)!==B.size(this.dims))throw new Error("Invalid new shape");return new km(this.module,this.dataType,this.data,t)}},qc=class{constructor(e,t,r){this.module=e,this.backend=t,this.customDataOffset=0,this.customDataSize=0,this.adapterInfo=t.adapterInfo,this.deviceLimits=t.device.limits;let i=e.PTR_SIZE,n=r/e.PTR_SIZE,a=i===4?"i32":"i64";this.opKernelContext=Number(e.getValue(i*n++,a));let s=Number(e.getValue(i*n++,a));this.outputCount=Number(e.getValue(i*n++,a)),this.customDataOffset=Number(e.getValue(i*n++,"*")),this.customDataSize=Number(e.getValue(i*n++,a));let o=[];for(let l=0;l<s;l++){let d=Number(e.getValue(i*n++,a)),c=Number(e.getValue(i*n++,"*")),h=Number(e.getValue(i*n++,a)),f=[];for(let _=0;_<h;_++)f.push(Number(e.getValue(i*n++,a)));o.push(new Hr(e,d,c,f))}this.inputs=o}get kernelCustomData(){return this.backend.currentKernelCustomData}get customDataBuffer(){return this.module.HEAPU8.subarray(this.customDataOffset,this.customDataOffset+this.customDataSize)}compute(e,t){let r=t?.inputs?.map(s=>typeof s=="number"?this.inputs[s]:s)??this.inputs,i=t?.outputs??[],n=(s,o,l)=>new Hr(this.module,o,this.output(s,l),l),a=(s,o)=>{let l=zt(s,o);if(!l)throw new Error(`Unsupported data type: ${s}`);let d=l>0?this.backend.gpuDataManager.create(l).id:0;return new Hr(this.module,s,d,o)};return this.backend.run(e,r,i,n,a,this.outputCount)}output(e,t){let r=this.module.stackSave();try{let i=this.module.PTR_SIZE,n=i===4?"i32":"i64",a=this.module.stackAlloc((1+t.length)*i);this.module.setValue(a,t.length,n);for(let s=0;s<t.length;s++)this.module.setValue(a+i*(s+1),t[s],n);return this.module._JsepOutput(this.opKernelContext,e,a)}catch(i){throw new Error(`Failed to generate kernel's output[${e}] with dims [${t}]. If you are running with pre-allocated output, please make sure the output type/dims are correct. Error: ${i}`)}finally{this.module.stackRestore(r)}}},Wc=async(e,t,r,i)=>{let n=t.jsepInit;if(!n)throw new Error("Failed to initialize JSEP. The WebAssembly module is not built with JSEP support.");if(e==="webgpu"){let a=(Vg(),tr(Rc)).WebGpuBackend,s=new a;await s.initialize(r,i),n("webgpu",[s,o=>s.alloc(Number(o)),o=>s.free(o),(o,l,d,c=!1)=>{if(c)de("verbose",()=>`[WebGPU] jsepCopyGpuToGpu: src=${Number(o)}, dst=${Number(l)}, size=${Number(d)}`),s.memcpy(Number(o),Number(l));else{de("verbose",()=>`[WebGPU] jsepCopyCpuToGpu: dataOffset=${Number(o)}, gpuDataId=${Number(l)}, size=${Number(d)}`);let h=t.HEAPU8.subarray(Number(o>>>0),Number(o>>>0)+Number(d));s.upload(Number(l),h)}},async(o,l,d)=>{de("verbose",()=>`[WebGPU] jsepCopyGpuToCpu: gpuDataId=${o}, dataOffset=${l}, size=${d}`),await s.download(Number(o),()=>t.HEAPU8.subarray(Number(l)>>>0,Number(l+d)>>>0))},(o,l,d)=>s.createKernel(o,Number(l),d,t.UTF8ToString(t._JsepGetNodeName(Number(l)))),o=>s.releaseKernel(o),(o,l,d,c)=>{de("verbose",()=>`[WebGPU] jsepRun: sessionHandle=${d}, kernel=${o}, contextDataOffset=${l}`);let h=new qc(t,s,Number(l));return s.computeKernel(Number(o),h,c)},()=>s.captureBegin(),()=>s.captureEnd(),()=>s.replay()])}else{let a=new Ls(r);n("webnn",[a,()=>a.reserveTensorId(),s=>a.releaseTensorId(s),async(s,o,l,d,c)=>a.ensureTensor(s,o,l,d,c),(s,o)=>{a.uploadTensor(s,o)},async(s,o)=>a.downloadTensor(s,o),(s,o)=>a.registerMLContext(s,o),!!r.trace])}}}),Vc,Kn,Zn,gt,Gc,Qn,jr,Xn,Yn,mr,Fc,Dt,Hc,jc,Jn,ea,ta,ra,Kc=U(()=>{"use strict";Ue(),Km(),Zm(),ee(),It(),Bi(),Di(),Vc=(e,t)=>{me()._OrtInit(e,t)!==0&&pe("Can't initialize onnxruntime.")},Kn=async e=>{Vc(e.wasm.numThreads,Ar(e.logLevel))},Zn=async(e,t)=>{me().asyncInit?.();let r=e.webgpu.adapter;if(t==="webgpu"){if(typeof navigator>"u"||!navigator.gpu)throw new Error("WebGPU is not supported in current environment");if(r){if(typeof r.limits!="object"||typeof r.features!="object"||typeof r.requestDevice!="function")throw new Error("Invalid GPU adapter set in `env.webgpu.adapter`. It must be a GPUAdapter object.")}else{let i=e.webgpu.powerPreference;if(i!==void 0&&i!=="low-power"&&i!=="high-performance")throw new Error(`Invalid powerPreference setting: "${i}"`);let n=e.webgpu.forceFallbackAdapter;if(n!==void 0&&typeof n!="boolean")throw new Error(`Invalid forceFallbackAdapter setting: "${n}"`);if(r=await navigator.gpu.requestAdapter({powerPreference:i,forceFallbackAdapter:n}),!r)throw new Error('Failed to get GPU adapter. You may need to enable flag "--enable-unsafe-webgpu" if you are using Chrome.')}}if(t==="webnn"&&(typeof navigator>"u"||!navigator.ml))throw new Error("WebNN is not supported in current environment");{let i=(Gg(),tr(Lc)).init;t==="webgpu"&&await i("webgpu",me(),e,r),t==="webnn"&&await i("webnn",me(),e)}},gt=new Map,Gc=e=>{let t=me(),r=t.stackSave();try{let i=t.PTR_SIZE,n=t.stackAlloc(2*i);t._OrtGetInputOutputCount(e,n,n+i)!==0&&pe("Can't get session input/output count.");let a=i===4?"i32":"i64";return[Number(t.getValue(n,a)),Number(t.getValue(n+i,a))]}finally{t.stackRestore(r)}},Qn=(e,t)=>{let r=me(),i=r.stackSave(),n=0;try{let a=r.PTR_SIZE,s=r.stackAlloc(2*a);r._OrtGetInputOutputMetadata(e,t,s,s+a)!==0&&pe("Can't get session input/output metadata.");let o=Number(r.getValue(s,"*"));n=Number(r.getValue(s+a,"*"));let l=r.HEAP32[n/4];if(l===0)return[o,0];let d=r.HEAPU32[n/4+1],c=[];for(let h=0;h<d;h++){let f=Number(r.getValue(n+8+h*a,"*"));c.push(f!==0?r.UTF8ToString(f):Number(r.getValue(n+8+(h+d)*a,"*")))}return[o,l,c]}finally{r.stackRestore(i),n!==0&&r._OrtFree(n)}},jr=e=>{let t=me(),r=t._malloc(e.byteLength);if(r===0)throw new Error(`Can't create a session. failed to allocate a buffer of size ${e.byteLength}.`);return t.HEAPU8.set(e,r),[r,e.byteLength]},Xn=async(e,t)=>{let r,i,n=me();Array.isArray(e)?[r,i]=e:e.buffer===n.HEAPU8.buffer?[r,i]=[e.byteOffset,e.byteLength]:[r,i]=jr(e);let a=0,s=0,o=0,l=[],d=[],c=[];try{if([s,l]=await xs(t),t?.externalData&&n.mountExternalData){let T=[];for(let I of t.externalData){let E=typeof I=="string"?I:I.path,z=typeof I=="string"?I:I.data;T.push(Or(z).then(x=>{n.mountExternalData(E,x)}))}await Promise.all(T)}for(let T of t?.executionProviders??[])if((typeof T=="string"?T:T.name)==="webnn"){if(n.shouldTransferToMLTensor=!1,typeof T!="string"){let I=T,E=I?.context,z=I?.gpuDevice,x=I?.deviceType,N=I?.powerPreference;E?n.currentContext=E:z?n.currentContext=await n.webnnCreateMLContext(z):n.currentContext=await n.webnnCreateMLContext({deviceType:x,powerPreference:N})}else n.currentContext=await n.webnnCreateMLContext();break}a=await n._OrtCreateSession(r,i,s),n.webgpuOnCreateSession?.(a),a===0&&pe("Can't create a session."),n.jsepOnCreateSession?.(),n.currentContext&&(n.webnnRegisterMLContext(a,n.currentContext),n.currentContext=void 0,n.shouldTransferToMLTensor=!0);let[h,f]=Gc(a),_=!!t?.enableGraphCapture,g=[],$=[],k=[],b=[],w=[];for(let T=0;T<h;T++){let[I,E,z]=Qn(a,T);I===0&&pe("Can't get an input name."),d.push(I);let x=n.UTF8ToString(I);g.push(x),k.push(E===0?{name:x,isTensor:!1}:{name:x,isTensor:!0,type:ot(E),shape:z})}for(let T=0;T<f;T++){let[I,E,z]=Qn(a,T+h);I===0&&pe("Can't get an output name."),c.push(I);let x=n.UTF8ToString(I);$.push(x),b.push(E===0?{name:x,isTensor:!1}:{name:x,isTensor:!0,type:ot(E),shape:z});{if(_&&t?.preferredOutputLocation===void 0){w.push("gpu-buffer");continue}let N=typeof t?.preferredOutputLocation=="string"?t.preferredOutputLocation:t?.preferredOutputLocation?.[x]??"cpu",D=n.webnnIsGraphOutput;if(N==="cpu"&&D&&D(a,x)){w.push("ml-tensor-cpu-output");continue}if(N!=="cpu"&&N!=="cpu-pinned"&&N!=="gpu-buffer"&&N!=="ml-tensor")throw new Error(`Not supported preferred output location: ${N}.`);if(_&&N!=="gpu-buffer")throw new Error(`Not supported preferred output location: ${N}. Only 'gpu-buffer' location is supported when enableGraphCapture is true.`);w.push(N)}}let v=null;return w.some(T=>T==="gpu-buffer"||T==="ml-tensor"||T==="ml-tensor-cpu-output")&&(o=n._OrtCreateBinding(a),o===0&&pe("Can't create IO binding."),v={handle:o,outputPreferredLocations:w,outputPreferredLocationsEncoded:w.map(T=>T==="ml-tensor-cpu-output"?"ml-tensor":T).map(T=>Ni(T))}),gt.set(a,[a,d,c,v,_,!1]),[a,g,$,k,b]}catch(h){throw d.forEach(f=>n._OrtFree(f)),c.forEach(f=>n._OrtFree(f)),o!==0&&n._OrtReleaseBinding(o)!==0&&pe("Can't release IO binding."),a!==0&&n._OrtReleaseSession(a)!==0&&pe("Can't release session."),h}finally{n._free(r),s!==0&&n._OrtReleaseSessionOptions(s)!==0&&pe("Can't release session options."),l.forEach(h=>n._free(h)),n.unmountExternalData?.()}},Yn=e=>{let t=me(),r=gt.get(e);if(!r)throw new Error(`cannot release session. invalid session id: ${e}`);let[i,n,a,s,o]=r;s&&(o&&t._OrtClearBoundOutputs(s.handle)!==0&&pe("Can't clear bound outputs."),t._OrtReleaseBinding(s.handle)!==0&&pe("Can't release IO binding.")),t.jsepOnReleaseSession?.(e),t.webnnOnReleaseSession?.(e),t.webgpuOnReleaseSession?.(e),n.forEach(l=>t._OrtFree(l)),a.forEach(l=>t._OrtFree(l)),t._OrtReleaseSession(i)!==0&&pe("Can't release session."),gt.delete(e)},mr=new Map,Fc=1,Dt=new Map,Hc=e=>{let t=me(),r=t._malloc(e.byteLength);if(r===0)throw new Error(`Can't create a LoRA adapter. failed to allocate a buffer of size ${e.byteLength}.`);try{t.HEAPU8.set(e,r);let i=t._OrtCreateLoraAdapter(r,e.byteLength);i===0&&pe("Can't create a LoRA adapter.");let n=Fc++;return mr.set(n,i),n}finally{t._free(r)}},jc=e=>{let t=me(),r=mr.get(e);if(r===void 0)throw new Error(`cannot release LoRA adapter. invalid adapter id: ${e}`);if(Dt.has(e))throw new Error(`cannot release LoRA adapter. the adapter is used by a run in progress. adapter id: ${e}`);t._OrtReleaseLoraAdapter(r)!==0&&pe("Can't release LoRA adapter."),mr.delete(e)},Jn=async(e,t,r,i,n,a,s=!1)=>{if(!e){t.push(0);return}let o=me(),l=o.PTR_SIZE,d=e[0],c=e[1],h=e[3],f=h,_,g;if(d==="string"&&(h==="gpu-buffer"||h==="ml-tensor"))throw new Error("String tensor is not supported on GPU.");if(s&&h!=="gpu-buffer")throw new Error(`External buffer must be provided for input/output index ${a} when enableGraphCapture is true.`);if(h==="gpu-buffer"){let b=e[2].gpuBuffer;g=zt(Ct(d),c);{let w=o.jsepRegisterBuffer;if(!w)throw new Error('Tensor location "gpu-buffer" is not supported without using WebGPU.');_=w(i,a,b,g)}}else if(h==="ml-tensor"){let b=e[2].mlTensor;g=zt(Ct(d),c);let w=o.webnnRegisterMLTensor;if(!w)throw new Error('Tensor location "ml-tensor" is not supported without using WebNN.');_=w(i,b,Ct(d),c)}else{let b=e[2];if(Array.isArray(b)){g=l*b.length,_=o._malloc(g),r.push(_);for(let w=0;w<b.length;w++){if(typeof b[w]!="string")throw new TypeError(`tensor data at index ${w} is not a string`);o.setValue(_+w*l,Fe(b[w],r),"*")}}else{let w=o.webnnIsGraphInput,v=o.webnnIsGraphOutput;if(d!=="string"&&w&&v){let T=o.UTF8ToString(n);if(w(i,T)||v(i,T)){let I=Ct(d);g=zt(I,c),f="ml-tensor";let E=o.webnnCreateTemporaryTensor,z=o.webnnUploadTensor;if(!E||!z)throw new Error('Tensor location "ml-tensor" is not supported without using WebNN.');let x=await E(i,I,c);z(x,new Uint8Array(b.buffer,b.byteOffset,b.byteLength)),_=x}else g=b.byteLength,_=o._malloc(g),r.push(_),o.HEAPU8.set(new Uint8Array(b.buffer,b.byteOffset,g),_)}else g=b.byteLength,_=o._malloc(g),r.push(_),o.HEAPU8.set(new Uint8Array(b.buffer,b.byteOffset,g),_)}}let $=o.stackSave(),k=o.stackAlloc(4*c.length);try{c.forEach((w,v)=>o.setValue(k+v*l,w,l===4?"i32":"i64"));let b=o._OrtCreateTensor(Ct(d),_,g,k,c.length,Ni(f));b===0&&pe(`Can't create tensor for input/output. session=${i}, index=${a}.`),t.push(b)}finally{o.stackRestore($)}},ea=async(e,t,r,i,n,a,s=[])=>{let o=me(),l=o.PTR_SIZE,d=gt.get(e);if(!d)throw new Error(`cannot run inference. invalid session id: ${e}`);let c=d[0],h=d[1],f=d[2],_=d[3],g=d[4],$=d[5],k=[];if(s.length>0){if(_)throw new Error("LoRA adapters are not supported for a session that uses IO binding, e.g. when an output is preferred to be on GPU, or when the WebNN execution provider produces an output.");for(let O of s){let W=mr.get(O);if(W===void 0)throw new Error(`cannot run inference. invalid LoRA adapter id: ${O}`);k.push(W)}}let b=t.length,w=i.length,v=0,T=[],I=[],E=[],z=[],x=[],N=o.stackSave(),D=o.stackAlloc(b*l),H=o.stackAlloc(b*l),Z=o.stackAlloc(w*l),J=o.stackAlloc(w*l);try{for(let L of s)Dt.set(L,(Dt.get(L)??0)+1);[v,T]=_s(a,k),St("wasm prepareInputOutputTensor");for(let L=0;L<b;L++)await Jn(r[L],I,z,e,h[t[L]],t[L],g);for(let L=0;L<w;L++)await Jn(n[L],E,z,e,f[i[L]],b+i[L],g);kt("wasm prepareInputOutputTensor");for(let L=0;L<b;L++)o.setValue(D+L*l,I[L],"*"),o.setValue(H+L*l,h[t[L]],"*");for(let L=0;L<w;L++)o.setValue(Z+L*l,E[L],"*"),o.setValue(J+L*l,f[i[L]],"*");if(_&&!$){let{handle:L,outputPreferredLocations:se,outputPreferredLocationsEncoded:ne}=_;if(h.length!==b)throw new Error(`input count from feeds (${b}) is expected to be always equal to model's input count (${h.length}).`);St("wasm bindInputsOutputs");for(let te=0;te<b;te++){let P=t[te];await o._OrtBindInput(L,h[P],I[te])!==0&&pe(`Can't bind input[${te}] for session=${e}.`)}for(let te=0;te<w;te++){let P=i[te];n[te]?.[3]?(x.push(E[te]),o._OrtBindOutput(L,f[P],E[te],0)!==0&&pe(`Can't bind pre-allocated output[${te}] for session=${e}.`)):o._OrtBindOutput(L,f[P],0,ne[P])!==0&&pe(`Can't bind output[${te}] to ${se[te]} for session=${e}.`)}kt("wasm bindInputsOutputs"),gt.set(e,[c,h,f,_,g,!0])}o.jsepOnRunStart?.(c),o.webnnOnRunStart?.(c);let O;_?O=await o._OrtRunWithBinding(c,_.handle,w,Z,v):O=await o._OrtRun(c,H,D,b,J,w,Z,v),O!==0&&pe("failed to call OrtRun().");let W=[],Y=[];St("wasm ProcessOutputTensor");for(let L=0;L<w;L++){let se=Number(o.getValue(Z+L*l,"*"));if(se===E[L]||x.includes(E[L])){W.push(n[L]),se!==E[L]&&o._OrtReleaseTensor(se)!==0&&pe("Can't release tensor.");continue}let ne=o.stackSave(),te=o.stackAlloc(4*l),P=!1,F,j=0;try{o._OrtGetTensorData(se,te,te+l,te+2*l,te+3*l)!==0&&pe(`Can't access output tensor data on index ${L}.`);let V=l===4?"i32":"i64",Se=Number(o.getValue(te,V));j=o.getValue(te+l,"*");let Xe=o.getValue(te+l*2,"*"),Be=Number(o.getValue(te+l*3,V)),Ie=[];for(let ve=0;ve<Be;ve++)Ie.push(Number(o.getValue(Xe+ve*l,V)));o._OrtFree(Xe)!==0&&pe("Can't free memory for tensor dims.");let ke=Ie.reduce((ve,xe)=>ve*xe,1);F=ot(Se);let rt=_?.outputPreferredLocations[i[L]];if(F==="string"){if(rt==="gpu-buffer"||rt==="ml-tensor")throw new Error("String tensor is not supported on GPU.");let ve=[];for(let xe=0;xe<ke;xe++){let Me=o.getValue(j+xe*l,"*"),_e=o.getValue(j+(xe+1)*l,"*"),br=xe===ke-1?void 0:_e-Me;ve.push(o.UTF8ToString(Me,br))}W.push([F,Ie,ve,"cpu"])}else if(rt==="gpu-buffer"&&ke>0){let ve=o.jsepGetBuffer;if(!ve)throw new Error('preferredLocation "gpu-buffer" is not supported without using WebGPU.');let xe=ve(j),Me=zt(Se,ke);if(Me===void 0||!Mi(F))throw new Error(`Unsupported data type: ${F}`);P=!0,W.push([F,Ie,{gpuBuffer:xe,download:o.jsepCreateDownloader(xe,Me,F),dispose:()=>{o._OrtReleaseTensor(se)!==0&&pe("Can't release tensor.")}},"gpu-buffer"])}else if(rt==="ml-tensor"&&ke>0){let ve=o.webnnEnsureTensor,xe=o.webnnIsGraphInputOutputTypeSupported;if(!ve||!xe)throw new Error('preferredLocation "ml-tensor" is not supported without using WebNN.');if(zt(Se,ke)===void 0||!Ri(F))throw new Error(`Unsupported data type: ${F}`);if(!xe(e,F,!1))throw new Error(`preferredLocation "ml-tensor" for ${F} output is not supported by current WebNN Context.`);let Me=await ve(e,j,Se,Ie,!1);P=!0,W.push([F,Ie,{mlTensor:Me,download:o.webnnCreateMLTensorDownloader(j,F),dispose:()=>{o.webnnReleaseTensorId(j),o._OrtReleaseTensor(se)}},"ml-tensor"])}else if(rt==="ml-tensor-cpu-output"&&ke>0){let ve=o.webnnCreateMLTensorDownloader(j,F)(),xe=W.length;P=!0,Y.push((async()=>{let Me=[xe,await ve];return o.webnnReleaseTensorId(j),o._OrtReleaseTensor(se),Me})()),W.push([F,Ie,[],"cpu"])}else{let ve=zr(F),xe=new ve(ke);new Uint8Array(xe.buffer,xe.byteOffset,xe.byteLength).set(o.HEAPU8.subarray(j,j+xe.byteLength)),W.push([F,Ie,xe,"cpu"])}}finally{o.stackRestore(ne),F==="string"&&j&&o._free(j),P||o._OrtReleaseTensor(se)}}_&&!g&&(o._OrtClearBoundOutputs(_.handle)!==0&&pe("Can't clear bound outputs."),gt.set(e,[c,h,f,_,g,!1]));for(let[L,se]of await Promise.all(Y))W[L][2]=se;return kt("wasm ProcessOutputTensor"),W}finally{o.webnnOnRunEnd?.(c),o.stackRestore(N),I.forEach(O=>o._OrtReleaseTensor(O)),E.forEach(O=>o._OrtReleaseTensor(O)),z.forEach(O=>o._free(O)),v!==0&&o._OrtReleaseRunOptions(v),T.forEach(O=>o._free(O));for(let O of s){let W=Dt.get(O)-1;W===0?Dt.delete(O):Dt.set(O,W)}}},ta=e=>{let t=me(),r=gt.get(e);if(!r)throw new Error("invalid session id");let i=r[0],n=t._OrtEndProfiling(i);n===0&&pe("Can't get an profile file name."),t._OrtFree(n)},ra=e=>{let t=[];for(let r of e){let i=r[2];!Array.isArray(i)&&"buffer"in i&&t.push(i.buffer)}return t}}),et,We,Qt,gr,yr,Kr,ia,Zr,Ut,Pt,Zc,Qc,Xc,Yc,Jc,eh,th,rh,ih,nh,na=U(()=>{"use strict";Ue(),Kc(),It(),Ci(),Di(),et=()=>!!ye.wasm.proxy&&typeof document<"u",Qt=!1,gr=!1,yr=!1,Zr=new Map,Ut=(e,t)=>{let r=Zr.get(e);r?r.push(t):Zr.set(e,[t])},Pt=()=>{if(Qt||!gr||yr||!We)throw new Error("worker not ready")},Zc=e=>{switch(e.data.type){case"init-wasm":Qt=!1,e.data.err?(yr=!0,ia[1](e.data.err)):(gr=!0,ia[0]()),Kr&&(URL.revokeObjectURL(Kr),Kr=void 0);break;case"init-ep":case"copy-from":case"create":case"release":case"run":case"end-profiling":{let t=Zr.get(e.data.type);e.data.err?t.shift()[1](e.data.err):t.shift()[0](e.data.out);break}default:}},Qc=async()=>{if(!gr){if(Qt)throw new Error("multiple calls to 'initWasm()' detected.");if(yr)throw new Error("previous call to 'initWasm()' failed.");if(Qt=!0,et())return new Promise((e,t)=>{We?.terminate(),hs().then(([r,i])=>{try{We=i,We.onerror=a=>t(a),We.onmessage=Zc,ia=[e,t];let n={type:"init-wasm",in:ye};!n.in.wasm.wasmPaths&&(r||ki)&&(n.in.wasm.wasmPaths={wasm:new URL(""+new URL("ort-wasm-simd-threaded.jsep-Dt5UNR3U.wasm",self.location.href).href,self.location.href).href}),We.postMessage(n),Kr=r}catch(n){t(n)}},t)});try{await Oi(ye.wasm),await Kn(ye),gr=!0}catch(e){throw yr=!0,e}finally{Qt=!1}}},Xc=async e=>{if(et())return Pt(),new Promise((t,r)=>{Ut("init-ep",[t,r]);let i={type:"init-ep",in:{epName:e,env:ye}};We.postMessage(i)});await Zn(ye,e)},Yc=async e=>et()?(Pt(),new Promise((t,r)=>{Ut("copy-from",[t,r]);let i={type:"copy-from",in:{buffer:e}};We.postMessage(i,[e.buffer])})):jr(e),Jc=async(e,t)=>{if(et()){if(t?.preferredOutputLocation)throw new Error('session option "preferredOutputLocation" is not supported for proxy.');return Pt(),new Promise((r,i)=>{Ut("create",[r,i]);let n={type:"create",in:{model:e,options:{...t}}},a=[];e instanceof Uint8Array&&a.push(e.buffer),We.postMessage(n,a)})}else return Xn(e,t)},eh=async e=>{if(et())return Pt(),new Promise((t,r)=>{Ut("release",[t,r]);let i={type:"release",in:e};We.postMessage(i)});Yn(e)},th=async e=>{if(et())throw new Error("LoRA adapter is not supported for proxy.");let t=typeof e=="string"?await Or(e):e;return Hc(t)},rh=async e=>{if(et())throw new Error("LoRA adapter is not supported for proxy.");jc(e)},ih=async(e,t,r,i,n,a,s)=>{if(et()){if(s.length>0)throw new Error("LoRA adapter is not supported for proxy.");if(r.some(o=>o[3]!=="cpu"))throw new Error("input tensor on GPU is not supported for proxy.");if(n.some(o=>o))throw new Error("pre-allocated output tensor is not supported for proxy.");return Pt(),new Promise((o,l)=>{Ut("run",[o,l]);let d=r,c={type:"run",in:{sessionId:e,inputIndices:t,inputs:d,outputIndices:i,options:a}};We.postMessage(c,ra(d))})}else return ea(e,t,r,i,n,a,s)},nh=async e=>{if(et())return Pt(),new Promise((t,r)=>{Ut("end-profiling",[t,r]);let i={type:"end-profiling",in:e};We.postMessage(i)});ta(e)}}),aa,ah=U(()=>{"use strict";Ue(),na(),aa=class{async loadAdapter(e){qe(),this.adapterId=await th(e),Ne()}async dispose(){return rh(this.adapterId)}}}),sa,sh,oh,Fg=U(()=>{"use strict";Ue(),ah(),na(),ee(),$i(),Di(),sa=(e,t)=>{switch(e.location){case"cpu":return[e.type,e.dims,e.data,"cpu"];case"gpu-buffer":return[e.type,e.dims,{gpuBuffer:e.gpuBuffer},"gpu-buffer"];case"ml-tensor":return[e.type,e.dims,{mlTensor:e.mlTensor},"ml-tensor"];default:throw new Error(`invalid data location: ${e.location} for ${t()}`)}},sh=e=>{switch(e[3]){case"cpu":return new Ge(e[0],e[2],e[1]);case"gpu-buffer":{let t=e[0];if(!Mi(t))throw new Error(`not supported data type: ${t} for deserializing GPU tensor`);let{gpuBuffer:r,download:i,dispose:n}=e[2];return Ge.fromGpuBuffer(r,{dataType:t,dims:e[1],download:i,dispose:n})}case"ml-tensor":{let t=e[0];if(!Ri(t))throw new Error(`not supported data type: ${t} for deserializing MLTensor tensor`);let{mlTensor:r,download:i,dispose:n}=e[2];return Ge.fromMLTensor(r,{dataType:t,dims:e[1],download:i,dispose:n})}default:throw new Error(`invalid data location: ${e[3]}`)}},oh=class{async fetchModelAndCopyToWasmMemory(e){return Yc(await Or(e))}async loadModel(e,t){qe();let r;typeof e=="string"?r=await this.fetchModelAndCopyToWasmMemory(e):r=e,[this.sessionId,this.inputNames,this.outputNames,this.inputMetadata,this.outputMetadata]=await Jc(r,t),Ne()}async dispose(){return eh(this.sessionId)}async run(e,t,r,i=[]){qe();let n=i.map(_=>{if(!(_ instanceof aa))throw new Error("LoRA adapter was not created by the WebAssembly backend.");return _.adapterId}),a=[],s=[];Object.entries(e).forEach(_=>{let g=_[0],$=_[1],k=this.inputNames.indexOf(g);if(k===-1)throw new Error(`invalid input '${g}'`);a.push($),s.push(k)});let o=[],l=[];Object.entries(t).forEach(_=>{let g=_[0],$=_[1],k=this.outputNames.indexOf(g);if(k===-1)throw new Error(`invalid output '${g}'`);o.push($),l.push(k)});let d=a.map((_,g)=>sa(_,()=>`input "${this.inputNames[s[g]]}"`)),c=o.map((_,g)=>_?sa(_,()=>`output "${this.outputNames[l[g]]}"`):null),h=await ih(this.sessionId,s,d,l,c,r,n),f={};for(let _=0;_<h.length;_++)f[this.outputNames[l[_]]]=o[_]??sh(h[_]);return Ne(),f}startProfiling(){}endProfiling(){nh(this.sessionId)}}}),uh,Hg=U(()=>{"use strict";uh=e=>{if(e?.epContextDataRead)throw new Error('session option "epContextDataRead" is not supported by ONNX Runtime Web')}}),lh={};Gt(lh,{OnnxruntimeWebAssemblyBackend:()=>ua,initializeFlags:()=>oa,wasmBackend:()=>dh});var oa,ua,dh,jg=U(()=>{"use strict";Ue(),ah(),na(),Fg(),Hg(),oa=()=>{(typeof ye.wasm.initTimeout!="number"||ye.wasm.initTimeout<0)&&(ye.wasm.initTimeout=0);let e=ye.wasm.simd;if(typeof e!="boolean"&&e!==void 0&&e!=="fixed"&&e!=="relaxed"&&(console.warn(`Property "env.wasm.simd" is set to unknown value "${e}". Reset it to \`false\` and ignore SIMD feature checking.`),ye.wasm.simd=!1),typeof ye.wasm.proxy!="boolean"&&(ye.wasm.proxy=!1),typeof ye.wasm.trace!="boolean"&&(ye.wasm.trace=!1),typeof ye.wasm.numThreads!="number"||!Number.isInteger(ye.wasm.numThreads)||ye.wasm.numThreads<=0)if(typeof self<"u"&&!self.crossOriginIsolated)ye.wasm.numThreads=1;else{let t=typeof navigator>"u"?Cm("node:os").cpus().length:navigator.hardwareConcurrency;ye.wasm.numThreads=Math.min(4,Math.ceil((t||1)/2))}},ua=class{async init(e){oa(),await Qc(),await Xc(e)}async createInferenceSessionHandler(e,t){uh(t);let r=new oh;return await r.loadModel(e,t),r}async createLoraAdapterHandler(e){let t=new aa;return await t.loadAdapter(e),t}},dh=new ua});Ue(),Ue(),Ue();var Kg="1.31.1";{let e=(jg(),tr(lh)).wasmBackend;Ht("webgpu",e,5),Ht("webnn",e,5),Ht("cpu",e,10),Ht("wasm",e,10)}Object.defineProperty(ye.versions,"web",{value:Kg,enumerable:!0});const Zg="saics.analysis/9",_r=22050,ph=50,ze=128,wr=1500,tt=6,Xt=1024,ch=441,Lt=4096,la=512,hh=14,Yt=27,yt=4,Qr=16,Qg=30,Xg=.2,Yg=.7,fh=.62,Jg=20,mh=4,gh=.04,da=4;function pa(e){const t=Math.round(e);return Math.abs(e%1)===.5&&t%2!==0?t-1:t}const ca=(e,t)=>(e%t+t)%t;function e0(e,t=e.length){const i=new Float64Array(63);let n=0;for(let o=0;o<63;o++){const l=o-31,d=Math.PI*l*.45;i[o]=(l===0?1:Math.sin(d)/d)*.45*(.5+.5*Math.cos(2*Math.PI*l/62)),n+=i[o]}for(let o=0;o<63;o++)i[o]/=n;const a=62/2,s=new Float32Array(Math.trunc((t+1)/2));for(let o=0;o<s.length;o++){const l=o*2;let d=0;for(let c=0;c<63;c++){const h=l-a+c;h>=0&&h<t&&(d+=e[h]*i[62-c])}s[o]=d}return s}class t0{constructor(t){this.n=t,this.cosT=Float64Array.from({length:t/2},(i,n)=>Math.cos(2*Math.PI*n/t)),this.sinT=Float64Array.from({length:t/2},(i,n)=>Math.sin(2*Math.PI*n/t));const r=Math.log2(t);this.rev=Int32Array.from({length:t},(i,n)=>{let a=0;for(let s=0;s<r;s++)a|=(n>>s&1)<<r-1-s;return a}),this.re=new Float64Array(t),this.im=new Float64Array(t)}cosT;sinT;rev;re;im;magnitude(t,r){const{n:i,re:n,im:a,rev:s,cosT:o,sinT:l}=this;for(let d=0;d<i;d++)n[d]=t[s[d]],a[d]=0;for(let d=2;d<=i;d*=2){const c=d/2,h=i/d;for(let f=0;f<i;f+=d)for(let _=0;_<c;_++){const g=o[_*h],$=-l[_*h],k=f+_,b=k+c,w=n[b]*g-a[b]*$,v=n[b]*$+a[b]*g;n[b]=n[k]-w,a[b]=a[k]-v,n[k]+=w,a[k]+=v}}for(let d=0;d<=i/2;d++)r[d]=Math.sqrt(n[d]*n[d]+a[d]*a[d])}}function yh(e,t,r,i){const n=t/2,a=1+Math.trunc((e.length+2*n-t)/r),s=Float64Array.from({length:t},(h,f)=>.5-.5*Math.cos(2*Math.PI*f/t)),o=new t0(t),l=new Float64Array(t),d=new Float64Array(t/2+1),c=e.length-1;for(let h=0;h<a;h++){const f=h*r-n;for(let _=0;_<t;_++){let g=f+_;g<0&&(g=-g),g>c&&(g=2*c-g),l[_]=g>=0&&g<=c?e[g]*s[_]:0}o.magnitude(l,d),i(h,d)}return a}const _h=e=>e<1e3?3*e/200:15+27*Math.log(Math.max(e,1e-9)/1e3)/Math.log(6.4),r0=e=>e<15?200*e/3:1e3*6.4**((e-15)/27);class wh{first;weights=[];constructor(t,r,i,n,a){const s=t/2+1,o=_h(n),l=_h(a),d=Float64Array.from({length:i+2},(c,h)=>r0(o+(l-o)*h/(i+1)));this.first=new Int32Array(i);for(let c=0;c<i;c++){const h=Float64Array.from({length:s},(g,$)=>{const k=$*r/t;return Math.max(0,Math.min((k-d[c])/(d[c+1]-d[c]),(d[c+2]-k)/(d[c+2]-d[c+1])))});let f=h.findIndex(g=>g>0);f<0&&(f=0);let _=f;for(let g=s-1;g>=0;g--)if(h[g]>0){_=Math.max(g,f);break}this.first[c]=f,this.weights.push(h.slice(f,_+1))}}apply(t,r){const i=this.weights[r],n=this.first[r];let a=0;for(let s=0;s<i.length;s++)a+=t[n+s]*i[s];return a}}function i0(e){const t=new wh(Xt,_r,ze,30,11e3),r=Xt/2,i=1+Math.trunc((e.length+2*r-Xt)/ch),n=new Float32Array(i*ze),a=1/Math.sqrt(Xt),s=new Float64Array(Xt/2+1);return yh(e,Xt,ch,(o,l)=>{for(let d=0;d<s.length;d++)s[d]=l[d]*a;for(let d=0;d<ze;d++)n[o*ze+d]=Math.log(1+1e3*t.apply(s,d))}),n}function n0(e){const t=[];for(let r=-tt;r<e-tt;r+=wr-2*tt)t.push(r);return e>wr-2*tt&&(t[t.length-1]=e-(wr-tt)),t}async function a0(e,t){const r=e.length/ze,i=new Float64Array(r).fill(-1e3),n=new Float64Array(r).fill(-1e3),a=n0(r);for(let s=a.length-1;s>=0;s--){const{x:o,t:l,start:d}=s0(e,r,a[s]),[c,h]=await t(o,l);o0(i,n,c,h,d,l,r)}return[i,n]}function s0(e,t,r){const i=Math.max(r,0),n=Math.min(r+wr,t),a=Math.max(0,-r),s=Math.max(0,Math.min(tt,r+wr-t)),o=a+(n-i)+s,l=new Float32Array(o*ze);return l.set(e.subarray(i*ze,n*ze),a*ze),{x:l,t:o,start:r}}function o0(e,t,r,i,n,a,s){const o=n+tt;for(let l=0;l<a-2*tt;l++){const d=o+l;d>=0&&d<s&&(e[d]=r[tt+l],t[d]=i[tt+l])}}function bh(e){const t=[];let r=0,i=0,n=-10;for(let a=0;a<e.length;a++){if(e[a]<=0)continue;let s=e[a];for(let o=Math.max(0,a-3);o<=Math.min(e.length-1,a+3);o++)s=Math.max(s,e[o]);e[a]===s&&(i>0&&a-n>1&&(t.push(r/i),r=0,i=0),r+=a,i++,n=a)}return i>0&&t.push(r/i),t}function u0(e,t){const r=Float64Array.from(bh(e),a=>a/ph),i=bh(t).map(a=>a/ph);if(r.length===0)return[r,[]];const n=new Set;for(const a of i){let s=0;for(let o=0;o<r.length;o++)Math.abs(r[o]-a)<Math.abs(r[s]-a)&&(s=o);n.add(s)}return[r,[...n].sort((a,s)=>a-s)]}function l0(e,t){const r=Lt/2+1,i=Int32Array.from({length:r},(k,b)=>{const w=b*_r/Lt;return w<55||w>5e3?-1:ca(pa(12*Math.log(w/440)/Math.log(2)+9),12)}),n=new wh(Lt,_r,ze,0,_r/2),a=Array.from({length:hh},(k,b)=>Float64Array.from({length:ze},(w,v)=>Math.cos(Math.PI*b*(2*v+1)/(2*ze))*Math.sqrt(2/ze)*(b===0?1/Math.sqrt(2):1))),s=Lt/2,o=1+Math.trunc((e.length+2*s-Lt)/la),l=new Float32Array(o*Yt),d=new Float64Array(r),c=new Float64Array(ze),h=new Float64Array(ze),f=new Float64Array(12);yh(e,Lt,la,(k,b)=>{let w=0;f.fill(0);for(let E=0;E<r;E++){const z=b[E]*b[E];d[E]=z,w+=z,i[E]>=0&&(f[i[E]]+=z)}let v=-1/0;for(const E of f)v=Math.max(v,E);v+=1e-9;const T=k*Yt;for(let E=0;E<12;E++)l[T+E]=f[E]/v;let I=0;for(let E=0;E<ze;E++)c[E]=10*Math.log10(Math.max(n.apply(d,E),1e-10)),k>0&&(I+=Math.max(0,c[E]-h[E])),h[E]=c[E];for(let E=1;E<hh;E++){let z=0;for(let x=0;x<ze;x++)z+=c[x]*a[E][x];l[T+11+E]=z}l[T+25]=I/ze,l[T+26]=Math.sqrt(w)/Lt});const _=t.length,g=Int32Array.from({length:_+1},(k,b)=>b===_?o:Math.min(Math.max(pa(t[b]*_r/la),0),o)),$=Array.from({length:_},(k,b)=>{const w=new Float64Array(Yt),v=g[b],T=g[b+1];if(T>v){for(let I=v;I<T;I++)for(let E=0;E<Yt;E++)w[E]+=l[I*Yt+E];for(let I=0;I<Yt;I++)w[I]/=T-v}return w});return{chroma:$.map(k=>k.slice(0,12)),mfcc:$.map(k=>k.slice(12,25)),onset:Float64Array.from($,k=>k[25]),rms:Float64Array.from($,k=>k[26])}}function d0(e){const t=e[0]?.length??0,r=new Float64Array(t);for(const f of e.slice(0,2)){let _=0,g=0,$=0,k=0,b=0,w=0,v=0,T=0;for(let I=0;I<t;I++){const E=f[I],z=1.53084*E-2.6501*_+1.16927*g+1.66365*$-.71265*k;g=_,_=E,k=$,$=z;const x=z-2*b+w+1.98916*v-.98919*T;w=b,b=z,T=v,v=x,r[I]+=x*x}}if(e.length===1)for(let f=0;f<t;f++)r[f]*=2;const i=Math.trunc(.4*44100),n=Math.trunc(.1*44100);if(t<i)return-70;const a=new Float64Array(t+1);for(let f=0;f<t;f++)a[f+1]=a[f]+r[f];const s=[];for(let f=0;f+i<=t;f+=n)s.push((a[f+i]-a[f])/i);const o=f=>-.691+10*Math.log10(f+1e-12),l=f=>f.reduce((_,g)=>_+g,0)/f.length,d=s.filter(f=>o(f)>-70);if(!d.length)return-70;const c=-.691+10*Math.log10(l(d))-10,h=s.filter(f=>o(f)>Math.max(c,-70));return h.length?-.691+10*Math.log10(l(h)):-70}function $h(e,t,r,i,n){const a=new Float64Array(i);for(let s=Math.max(t,0);s<Math.min(r,n.length);s++)e.has(s)&&(a[s%i]+=1),a[s%i]+=.01*n[s];return a}function vh(e){let t=0;for(let r=0;r<e.length;r++)e[r]>e[t]&&(t=r);return t}function p0(e,t,r){if(e.length>=3){const d=new Map;for(let f=1;f<e.length;f++)d.set(e[f]-e[f-1],(d.get(e[f]-e[f-1])??0)+1);const c=e.length-1,h=[...d.entries()].sort((f,_)=>_[1]-f[1]||f[0]-_[0])[0];if(h[1]/c>=.9&&h[0]>=3&&h[0]<=7)return e}if(t===0)return[];const i=new Set(e),n=d=>{if(!e.length)return 0;let c=-1/0;for(let h=0;h<d;h++)c=Math.max(c,e.filter(f=>ca(f-h,d)===0).length/e.length);return c},a=n(3)>n(4)+.15?3:4,s=8*a;let o=vh($h(i,0,s,a,r));const l=[o];for(;;){let d=o+a;if(d>=t)break;const c=$h(i,d,d+s,a,r),h=vh(c);if(h!==d%a&&c[h]>=c[d%a]+2){const f=ca(h-d,a);d=f<=Math.trunc(a/2)?d+f:d+f-a,d=Math.max(d,o+2)}l.push(d),o=d}return l}function c0(e,t){const r=e.length,i=[];for(let n=0;n<t.length-1;n++){const a=t[n],s=t[n+1];if(s<=a||s>r)continue;const o=e[a].length,l=new Float64Array(da*o);for(let d=0;d<da;d++)l.set(e[pa(a+(s-1-a)*d/(da-1))],d*o);i.push(l)}return i}function h0(e){const t=e.length,r=e[0].length,i=new Float64Array(r),n=new Float64Array(r);for(const a of e)for(let s=0;s<r;s++)i[s]+=a[s]/t;for(const a of e)for(let s=0;s<r;s++)n[s]+=(a[s]-i[s])**2/t;return e.map(a=>{const s=Float64Array.from(a,(l,d)=>(l-i[d])/(Math.sqrt(n[d])+1e-9));let o=0;for(const l of s)o+=l*l;o=Math.sqrt(o)+1e-9;for(let l=0;l<r;l++)s[l]/=o;return s})}function f0(e){const t=h0(e),r=t.length,i=Array.from({length:r},()=>new Float64Array(r));for(let n=0;n<r;n++)for(let a=n;a<r;a++){let s=0;for(let o=0;o<t[n].length;o++)s+=t[n][o]*t[a][o];i[n][a]=s,i[a][n]=s}return i}function xh(e,t){if(!e.length)return 0;const r=Float64Array.from(e).sort(),i=t/100*(r.length-1),n=Math.floor(i),a=Math.min(n+1,r.length-1);return r[n]+(r[a]-r[n])*(i-n)}function m0(e,t,r=4,i=8){if(t<2*r)return[{startBar:0,endBar:Math.max(1,t),group:0}];const n=Math.trunc(Math.min(i,Math.trunc(t/2))/2),a=2*n,s=Float64Array.from({length:a},(g,$)=>Math.sign($-n+.5)),o=Float64Array.from({length:a},(g,$)=>{const k=$-n+.5;return Math.exp(-(k*k)/(2*(n/2)*(n/2)))}),l=Float64Array.from({length:t},(g,$)=>{let k=0;for(let b=0;b<a;b++)for(let w=0;w<a;w++){const v=Math.min(Math.max($+b-n,0),t-1),T=Math.min(Math.max($+w-n,0),t-1);k+=e[v][T]*s[b]*s[w]*o[b]*o[w]}return Math.max(k,0)}),d=xh(l,70),c=[0],h=Array.from({length:t},(g,$)=>$).sort((g,$)=>l[$]-l[g]);for(const g of h){if(l[g]<d)break;c.every($=>Math.abs(g-$)>=r)&&t-g>=r&&c.push(g)}c.sort((g,$)=>g-$),c.push(t);const f=[];for(let g=0;g<c.length-1;g++)c[g+1]>c[g]&&f.push([c[g],c[g+1]]);const _=[];return f.forEach(([g,$],k)=>{let b=null;for(let w=0;w<k;w++){const[v,T]=f[w],I=Math.min($-g,T-v);if(I<2)continue;let E=0;for(let z=0;z<I;z++)E+=e[g+z][v+z];if(E/I>=.45&&Math.abs($-g-(T-v))<=Math.max(2,Math.trunc(I/2))){b=_[w];break}}_.push(b??(_.length?Math.max(..._)+1:0))}),f.map(([g,$],k)=>({startBar:g,endBar:$,group:_[k]}))}function g0(e,t,r){let i=0,n=0,a=0;const s=e[t],o=e[r];for(let l=0;l<s.length;l++)i+=s[l]*o[l],n+=s[l]*s[l],a+=o[l]*o[l];return i/(Math.sqrt(n)*Math.sqrt(a)+1e-9)}function y0(e,t,r,i){const n=Array.from({length:Math.max(0,t.length-1)},(g,$)=>t[$+1]-t[$]).sort((g,$)=>g-$),a=n.length?n.length%2===1?n[n.length>>1]:Math.trunc((n[n.length/2-1]+n[n.length/2])/2):4,s=yt*a,o=e.length;if(r>=t.length)return 0;const l=t[r];if(l-s<0||l+s>o)return 0;const d=new Map;for(let g=-mh;g<=mh;g++){const $=i+g;if($<0||$>=t.length)continue;const k=t[$];if(k-s<0||k+s>o||Math.abs(k-l)<Math.trunc(Qr*a/2))continue;let b=0;for(let w=-s;w<s;w++)b+=g0(e,l+w,k+w);d.set(g,b/(2*s))}const c=d.get(0);if(c===void 0)return 0;let h=0,f=-1/0;for(const[g,$]of d)$>f&&(f=$,h=g);if(h===0||f-c<gh)return 0;const _=[-2,-1,1,2].map(g=>d.get(h+g)).filter(g=>g!==void 0);return _.length&&f-Math.max(..._)<gh/2?0:h}function _0(e,t,r,i,n,a,s,o){if(t<2*Qr||!r.length)return[];const l=new Int32Array(t).fill(-1);r.forEach((v,T)=>{for(let I=v.startBar;I<Math.min(v.endBar,t);I++)l[I]=T});const d=new Map,c=r.map(v=>{const T=(d.get(v.group)??0)+1;return d.set(v.group,T),`${String.fromCharCode(65+v.group%26)}${T}`}),h=r.map(v=>v.endBar-v.startBar),f=v=>{const T=v>=0&&v<t?l[v]:-1;return T>=0?`${c[T]}:${v-r[T].startBar+1}`:`end:${v}`},_=[],g=new Set;for(let v=yt;v<t-yt;v++)for(let T=yt;T<t-yt;T++){const I=Math.abs(v-T);if(I<Qr||l[v]===l[T]||l[v]<0||l[T]<0||I<Math.max(h[l[v]],h[l[T]]))continue;let E=0,z=1/0;for(let W=-yt;W<yt;W++){const Y=e[v+W][T+W];E+=Y,z=Math.min(z,Y)}const x=E/(2*yt),N=r[l[v]].group===r[l[T]].group;if(z<Xg||x<(N?fh:Math.max(fh,Yg)))continue;const D=T+y0(s,i,v,T),H=`${v},${D}`;if(g.has(H)||D<0||D>=t||Math.abs(v-D)<Qr||l[D]===l[v])continue;g.add(H);const Z=Math.abs(n[D]-n[v]),J=Math.abs(a[v]-a[D]),O=.45*x+.15*z+.2+.1*Math.min(1,Z/Qg)+.1*(1-Math.min(1,3*J));_.push({score:O,a:v,b:D})}const $=(v,T)=>T.score-v.score||T.a-v.a||T.b-v.b,k=new Map;for(const v of[..._].sort($))k.has(v.a)||k.set(v.a,v);const b=Math.max(2,Math.trunc(o/Jg)),w=[];for(const v of[...k.values()].sort($))if(!w.some(T=>Math.abs(v.a-T.a)<4)&&(w.push(v),w.length>=b))break;return w.sort((v,T)=>v.a-T.a).map(v=>({fromBar:v.a,toBar:v.b,score:v.score,kind:"repeat",label:`${f(v.a)} → ${f(v.b)}`}))}function w0(e,t){if(e.length>=3){const r=e[e.length-1];if(e.filter(i=>i.group===r.group).length===1)return r.startBar}return t}function b0(e,t,r,i){if(r.length<8)return{beats:r,downbeats:[],sections:[],jumps:[],outroBar:0};const n=l0(e,r),a=p0(i,r.length,n.onset);let s=-1/0;for(const I of n.onset)s=Math.max(s,I);s+=1e-9;const o=Array.from({length:r.length},(I,E)=>Float64Array.from({length:26},(z,x)=>x<12?n.chroma[E][x]:x<25?n.mfcc[E][x-12]/10:n.onset[E]/s)),l=c0(o,a),d=l.length;if(d===0)return{beats:r,downbeats:a,sections:[],jumps:[],outroBar:0};const c=f0(l),h=m0(c,d),f=Float64Array.from({length:d},(I,E)=>{const z=a[E],x=a[E+1];let N=0;for(let D=z;D<x;D++)N+=n.rms[D];return N/Math.max(1,x-z)}),_=xh(f,95),g=Float64Array.from(f,I=>Math.min(Math.max(I/(_+1e-9),0),1)),$=Float64Array.from({length:d+1},(I,E)=>E<a.length?r[a[E]]:t),k=_0(c,d,h,a,$,g,n.chroma,t),b=Array.from({length:d},(I,E)=>{const z=new Float64Array(12),x=a[E],N=a[E+1];for(let H=x;H<N;H++)for(let Z=0;Z<12;Z++)z[Z]+=n.chroma[H][Z]/(N-x);let D=0;for(const H of z)D+=H*H;return D=Math.sqrt(D)+1e-9,z.map(H=>H/D)}),w=a.slice(1).map((I,E)=>I-a[E]).sort((I,E)=>I-E),v=w.length?w[w.length>>1]:4,T={bars:l,chroma:b,energy:g,barT:Array.from($),beatsPerBar:v};return{beats:r,downbeats:a,sections:h,jumps:k,outroBar:w0(h,d),walk:T,beatChroma:n.chroma}}function $0(e,t,r,i={}){const n=[];for(let s=1;s<e.beats.length;s++)n.push(e.beats[s]-e.beats[s-1]);n.sort((s,o)=>s-o);const a=i.tempo?.bpm??(n.length?60/n[n.length>>1]:0);return JSON.stringify({schema:Zg,source:"web",duration_s:r,beats:Array.from(e.beats,s=>Math.round(s*1e4)/1e4),downbeats:e.downbeats,sections:e.sections.map(s=>({start_bar:s.startBar,end_bar:s.endBar,group:s.group})),jumps:e.jumps.map(s=>({from_bar:s.fromBar,to_bar:s.toBar,score:s.score,kind:s.kind,label:s.label})),outro_bar:e.outroBar,loopable:!0,loudness:{integrated_lufs:t,gain_db:-14-t},tempo:{bpm:a,stable:i.tempo?.stable??!1},...i.key?{key:i.key}:{},meter:{beats_per_bar:e.walk?.beatsPerBar??4},bar_energy:e.walk?Array.from(e.walk.energy,s=>Math.round(s*1e3)/1e3):[]})}async function v0(e){const t=e instanceof Uint8Array?e:new Uint8Array(e),r=await bi.create(t,{executionProviders:["wasm"],graphOptimizationLevel:"all"}),[i,n]=r.outputNames;return{run:async(s,o)=>{const l=await r.run({spect:new Ge("float32",s,[1,o,ze])});return[l[i].data,l[n].data]},close:()=>r.release()}}function Sh(e){const t=Float64Array.from(e).sort();if(!t.length)return 0;const r=t.length>>1;return t.length%2?t[r]:(t[r-1]+t[r])/2}const ha=(e,t)=>Math.round(e*10**t)/10**t;function x0(e){const t=Float64Array.from({length:Math.max(0,e.length-1)},(s,o)=>e[o+1]-e[o]);if(t.length<4)return{bpm:0,stable:!1,confidence:0};const r=Sh(t),i=t.length>=16?16:t.length,n=[];for(let s=0;s<=t.length-i;s+=i>>1)n.push(Sh(t.subarray(s,s+i)));const a=n.filter(s=>Math.abs(s/r-1)<=.04).length/n.length;return{bpm:ha(60/r,2),stable:a>=.9,confidence:ha(a,3)}}const S0=["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"],k0=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],T0=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17],I0=[5,2,3.5,2,4.5,4,2,4.5,2,3.5,1.5,4],E0=[5,2,3.5,4.5,2,4,2,4.5,3.5,2,1.5,4],C0=[8,3,10,5,12,7,2,9,4,11,6,1],z0=[5,12,7,2,9,4,11,6,1,8,3,10];function kh(e){const t=e.reduce((i,n)=>i+n,0)/e.length,r=Math.sqrt(e.reduce((i,n)=>i+(n-t)**2,0)/e.length);return e.map(i=>(i-t)/(r+1e-9))}const A0=(e,t)=>e.map((r,i)=>e[((i-t)%12+12)%12]);function O0(e){const t=new Array(12).fill(0);for(const d of e){const c=Math.max(...d)+1e-9;for(let h=0;h<12;h++)t[h]+=d[h]/c/e.length}const r=kh(t),i=[];for(const[d,c]of[["major",[k0,I0]],["minor",[T0,E0]]])for(let h=0;h<12;h++){const f=c.reduce((_,g)=>_+kh(A0(g,h)).reduce(($,k,b)=>$+k*r[b],0)/12,0)/c.length;i.push([f,h,d])}i.sort((d,c)=>c[0]-d[0]||c[1]-d[1]||(c[2]>d[2]?1:c[2]<d[2]?-1:0));const[n,a,s]=i[0],o=i.find(d=>d[1]!==a||d[2]!==s)[0],l=(s==="major"?C0:z0)[a];return{tonic:S0[a],mode:s,camelot:`${l}${s==="major"?"B":"A"}`,confidence:ha(Math.max(0,Math.min(1,(n-o)*4+Math.max(0,n)*.5)),3)}}const B0=20,M0=900;async function R0(e,t,r=()=>{}){const i=e[0]?.length??0,n=i/44100;if(n<B0||n>M0)return{ok:!1,skipped:`length ${Math.trunc(n)} s`};const a=new Float32Array(i);if(e.length>1)for(let v=0;v<i;v++)a[v]=(e[0][v]+e[1][v])/2;else a.set(e[0]);r("listening");const s=e0(a),o=i0(s);r("beats");const[l,d]=await a0(o,t),[c,h]=u0(l,d);r("structure");const f=b0(s,n,c,h),_=d0(e),g=x0(f.beats),$=f.beatChroma?.length?O0(f.beatChroma):void 0,k=$0(f,_,n,{tempo:g,key:$}),b=f.walk,w=b?{bpm:g.bpm,camelot:$?.camelot??"",meter:b.beatsPerBar,stable:g.stable,barT:b.barT,bars:b.bars.map(v=>Array.from(v,T=>Math.round(T*1e4)/1e4)),chroma:b.chroma.map(v=>Array.from(v,T=>Math.round(T*1e4)/1e4)),energy:Array.from(b.energy,v=>Math.round(v*1e4)/1e4),sections:f.sections.map(v=>({start_bar:v.startBar,end_bar:v.endBar,group:v.group}))}:null;return{ok:!0,bundle:k,bpm:g.bpm,jumps:f.jumps.length,walk:w}}const Th=((e,t)=>new URL("../",e).href)(self.location.href);ye.wasm.wasmPaths=new URL("ort/",Th).href,ye.wasm.numThreads=1;let fa=null;function N0(){return fa??=fetch(new URL("models/beat_small.onnx",Th)).then(e=>{if(!e.ok)throw new Error(`beat model: HTTP ${e.status}`);return e.arrayBuffer()}).then(e=>v0(e)),fa}self.onmessage=async e=>{const{id:t,channels:r}=e.data,i=a=>self.postMessage(a);let n=!1;try{const{run:a}=await N0();n=!0;const s=await R0(r,a,o=>i({id:t,stage:o}));i({id:t,result:s})}catch(a){fa=null,i({id:t,error:String(a),notReady:!n})}}})();
