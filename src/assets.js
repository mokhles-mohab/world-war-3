import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const QUALITY={
  high:{ shadows:true, shadowSize:2048, bloom:true, pixelRatio:Math.min(devicePixelRatio||1,2), grass:900, trees:170, fogFar:210, anisotropy:4, msaa:4 },
  mid:{  shadows:true, shadowSize:1024, bloom:true, pixelRatio:Math.min(devicePixelRatio||1,1.5), grass:500, trees:120, fogFar:180, anisotropy:2, msaa:2 },
  low:{  shadows:false, shadowSize:512, bloom:false, pixelRatio:1, grass:220, trees:80, fogFar:150, anisotropy:1, msaa:0 }
};
export const Q=Object.assign({}, QUALITY.high);

const MANAGER=new THREE.LoadingManager();
export const gltfLoader=new GLTFLoader(MANAGER).setMeshoptDecoder(MeshoptDecoder);
export const texLoader=new THREE.TextureLoader(MANAGER);
export const rgbeLoader=new RGBELoader(MANAGER);

function loadGLTF(url){ return new Promise((res,rej)=>gltfLoader.load(url,g=>res(g),undefined,e=>rej(e))); }
function loadTex(url,{srgb=true,repeat=1,aniso=4}={}){
  return new Promise((res,rej)=>texLoader.load(url,t=>{
    t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.repeat.set(repeat,repeat);
    t.anisotropy=aniso;
    if(srgb) t.colorSpace=THREE.SRGBColorSpace;
    res(t);
  },undefined,rej));
}
function loadHDR(url){ return new Promise((res,rej)=>rgbeLoader.load(url,t=>res(t),undefined,rej)); }

export const MODELS=[
  'quiver_tree_01','island_tree_01','island_tree_02','tree_small_02','fir_sapling',
  'dead_tree_trunk','tree_stump_01','shrub_01','fern_02','nettle_plant','grass_medium_01',
  'boulder_01','rock_09','Barrel_01','barrel_03','ammo_box','metal_jerrycan','old_military_crate',
  'wooden_crate_01','covered_car','old_tyre','cement_bag','trashbag','street_lamp_01',
  'metal_trash_can','utility_box_01','concrete_road_barrier','concrete_road_barrier_02',
  'modular_chainlink_fence','modular_electricity_poles','rollershutter_door',
  'modular_urban_apartments_facade','modular_factory_facade','soldier'
];
export const TEX=['ground','grass','rock','concrete','wood','paving','brick','metal','metal2','metal3'];

export async function loadAll(onProgress){
  const models={}, tex={};
  const jobs=[];
  let done=0;
  const total=MODELS.length+TEX.length*3+1;
  const tick=()=>{ done++; onProgress && onProgress(Math.min(1,done/total)); };
  for(const m of MODELS){
    jobs.push(loadGLTF(`./assets/glb/${m}.glb`).then(g=>{ models[m]=g; tick(); }).catch(e=>{ console.warn('model fail',m,e); tick(); }));
  }
  for(const t of TEX){
    for(const k of ['color','normal','rough']){
      jobs.push(loadTex(`./assets/tex/${t}_${k}.jpg`,{srgb:k==='color',aniso:Q.anisotropy})
        .then(x=>{ (tex[t]=tex[t]||{})[k]=x; tick(); }).catch(()=>tick()));
    }
  }
  jobs.push(loadHDR('./assets/hdri/sky.hdr').then(h=>{ tex.sky=h; tick(); }).catch(e=>{ console.warn('hdr fail',e); tick(); }));
  await Promise.all(jobs);
  return {models,tex};
}
