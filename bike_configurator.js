import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import palette from './paint_palette.js';
import { resolveAssetURL } from './asset_path.js';

// Pin upstream assets; do not redistribute IVV artwork in this repository.
const source = 'https://raw.githubusercontent.com/mklave4d6v8/immersive_vehicles_vanity/34842f3b9ebbb214a42ae62c432e5e130adb6f34/mccore/src/main/resources/assets/ivv/';
const variantURL = name => source + 'textures/vehicles/bike_' + name + '.png';
const status = document.getElementById('status');
const viewport = document.getElementById('bike-view');
const finishes = document.getElementById('finishes');
const select = document.getElementById('finish-type');
const selected = document.getElementById('selected');
const download = document.getElementById('download');
let base, mask, canvas, texture, selectionName = 'Glacier White', revision = 0;
const ctxFor = (w,h) => {
    const c = document.createElement('canvas'); c.width=w; c.height=h;
    return c.getContext('2d', {willReadFrequently:true});
};
function loadImage(url) {
    return new Promise((resolve,reject) => {
        const image = new Image(); image.crossOrigin = 'anonymous';
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Could not load ' + url));
        image.src = url;
    });
}
function pixels(image) {
    const ctx = ctxFor(image.width,image.height);
    ctx.drawImage(image,0,0);
    return ctx.getImageData(0,0,image.width,image.height);
}
// Compare official colour variants using their shared differences from white.
// Blue and green also modify unrelated basket/pedal pixels; only the
// intersection of all reference variants identifies the actual frame paint.
// White supplies the original shading and all non-paint details.
function separatePaint(images) {
    const data = images.map(pixels);
    if (data.length < 2) throw new Error('Bike paint mask needs reference variants');
    const white = data[0];
    if (data.some(d => d.width !== white.width || d.height !== white.height))
        throw new Error('Bike textures have mismatched dimensions');
    const changed = new Uint8Array(white.width * white.height);
    const shades = [];
    for (let i=0;i<changed.length;i++) {
        const p=i*4;
        if (!white.data[p+3]) continue;
        if (data.slice(1).every(d => d.data[p+3] &&
            Math.max(...[0,1,2].map(c=>Math.abs(d.data[p+c]-white.data[p+c])))>8)) {
            changed[i]=1;
            shades.push((white.data[p]+white.data[p+1]+white.data[p+2])/3);
        }
    }
    if (!shades.length) throw new Error('No paintable pixels detected');
    shades.sort((a,b)=>a-b);
    const reference = Math.max(1, shades[Math.floor(shades.length*.75)]);
    return {white,changed,reference,count:shades.length};
}
async function applyFinish(entry) {
    if (!base) return;
    const token=++revision;
    try {
        let pattern;
        if (entry.texture) {
            const img=await loadImage(resolveAssetURL(entry.texture));
            const ctx=ctxFor(base.width,base.height);
            ctx.fillStyle=ctx.createPattern(img,'repeat');
            ctx.fillRect(0,0,base.width,base.height);
            pattern=ctx.getImageData(0,0,base.width,base.height).data;
        }
        if(token!==revision)return;
        const rgb=entry.hex ? [1,3,5].map(i=>parseInt(entry.hex.slice(i,i+2),16)) : null;
        const ctx=canvas.getContext('2d');
        const result=ctx.createImageData(base.width,base.height);
        result.data.set(base.data);
        for(let i=0;i<mask.changed.length;i++){
            if(!mask.changed[i])continue;
            const p=i*4;
            const shade=(base.data[p]+base.data[p+1]+base.data[p+2])/3/mask.reference;
            for(let c=0;c<3;c++)result.data[p+c]=Math.min(255,Math.round((rgb?rgb[c]:pattern[p+c])*shade));
        }
        ctx.putImageData(result,0,0); texture.needsUpdate=true;
        selectionName=entry.name;
        selected.textContent=entry.name+(entry.price!==undefined?' — '+entry.price+' grons':entry.exterior_price!==undefined?' — '+entry.exterior_price+' grons':'');
        for(const button of finishes.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.name===entry.name));
        status.textContent='Ready — '+mask.count+' paintable texture pixels detected.';
        download.disabled=false;
    } catch(e) {if(token===revision) status.textContent=e.message;}
}
function showFinishes(){
    finishes.replaceChildren();
    for(const entry of palette[select.value]){
        const button=document.createElement('button');button.className='finish';button.dataset.name=entry.name;
        button.setAttribute('aria-pressed',String(entry.name===selectionName));
        const swatch=document.createElement('span');swatch.className='swatch';
        if(entry.hex)swatch.style.backgroundColor=entry.hex;
        else swatch.style.backgroundImage='url("'+resolveAssetURL(entry.texture)+'")';
        button.append(swatch,document.createTextNode(entry.name));
        button.onclick=()=>applyFinish(entry);finishes.append(button);
    }
}
async function start(){
    const images=await Promise.all(['white','red','blue','green','black'].map(n=>loadImage(variantURL(n))));
    mask=separatePaint(images);base=mask.white;
    canvas=document.createElement('canvas');canvas.width=base.width;canvas.height=base.height;
    canvas.getContext('2d').putImageData(base,0,0);
    texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
    texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.NearestFilter;
    const scene=new THREE.Scene();scene.background=new THREE.Color(0xd4d7da);
    const camera=new THREE.PerspectiveCamera(42,1,.01,100);
    const renderer=new THREE.WebGLRenderer({antialias:true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));viewport.append(renderer.domElement);
    const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;
    // IVV's "front" contains a stray OBJ line element. OBJLoader treats
    // mixed face/line objects as line geometry, so ignore loose edges.
    const obj=await new THREE.FileLoader().loadAsync(source+'objmodels/vehicles/bike.obj');
    const model=new OBJLoader().parse(obj.replace(/^\s*l[ \t]+[^\r\n]*$/gm,''));
    // Keep the normal front assembly, not its alternate variant.
    const alternateFront=model.getObjectByName('front.001');
    if(alternateFront)alternateFront.removeFromParent();
    const material=new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,alphaTest:.1});
    model.traverse(o=>{if(o.isMesh)o.material=material;});
    scene.add(model);
    const bounds=new THREE.Box3().setFromObject(model), sphere=bounds.getBoundingSphere(new THREE.Sphere());
    let fit=0;
    function reset(){controls.target.copy(sphere.center);camera.position.set(1,.6,1).normalize().multiplyScalar(fit).add(sphere.center);controls.update();}
    function resize(){
        const w=viewport.clientWidth,h=viewport.clientHeight;if(!w||!h)return;
        renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
        const vertical=camera.fov*Math.PI/360;
        const distance=Math.max(sphere.radius,.01)*1.12/Math.sin(Math.min(vertical,Math.atan(Math.tan(vertical)*camera.aspect)));
        if(fit){camera.position.sub(controls.target).multiplyScalar(distance/fit).add(controls.target);fit=distance;controls.update();}
        else{fit=distance;reset();}
    }
    new ResizeObserver(resize).observe(viewport);resize();
    renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera);});
    document.getElementById('reset').disabled=false;document.getElementById('reset').onclick=reset;
    showFinishes();await applyFinish(palette.factoryColors[0]);
}
select.onchange=showFinishes;
document.getElementById('custom').oninput=e=>applyFinish({name:'Custom colour',hex:e.target.value});
download.onclick=()=>{canvas.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='bike_'+selectionName.toLowerCase().replace(/[^a-z0-9]+/g,'_')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');};
start().catch(e=>{status.textContent='Bicycle preview unavailable: '+e.message;console.error(e);});
