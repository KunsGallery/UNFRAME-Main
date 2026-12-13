import {priceText} from './price.js';
import {environmentOptions,lightingPreset,surfaceTexture,materialTexture,buildOutdoor,canvasSideMaterials} from './virtual-environment.js';
import {layoutArtworks,WALL_GAP,artworkMount,roomOf,saleBadge,GALLERY_DOCS} from './virtual-model.js';
import {artworkFraming,createTour} from './virtual-tour.js';
import {t,lang} from './i18n.js';
import {mountHud} from './virtual-hud.js';
import {wallViewpoint,entryView,arrivalView,playerBounds} from './virtual-links.js';
import {bindTouchLook} from './virtual-input.js';
import {QUALITY,deviceQuality,downgrade} from './virtual-quality.js';
import {placeObjects,objectObstacles,resolveCollision} from './object-placement.js';
import {buildObjectGroup,objectViewpoint} from './virtual-objects.js';
import {buildFrame,buildPaperMount,buildClassicFrame,FRAME_LIP,setFrameEnvironment} from './virtual-frame.js';
import {contactShadow,galleryEnvironment,trackLights,titleWall,titleLines,buttonAt,floorReflection,TRACK_OUT} from './virtual-details.js';
import {openArtworkDetails,closeArtworkDetails,viewingDimensions} from './virtual-gallery-view.js';
import {bakedRequest,buildBakedRoom,lightPool as wallLightPool} from './virtual-baked.js';
const THREE=window.THREE,TWEEN=window.TWEEN;
let artworksData=[],sourceWorks=[],obstacles=[],gallerySettings,quality='medium';
let reelAssets=new Map(),artworkTextures=new Map(),baked=null;
// How much each floor reflects the room: polished and satin floors more, oiled wood little.
const FLOOR_REFLECTION={black:.3,white:.16,urethane:.22,'herringbone-wood':.12,wood:.08};
let emptyArtwork,onDocument;
    const TextureGenerator = {
      createSeamlessHerringbone: function(isWood = false) {
        const S = 512;
        const Cw = 64;
        const P = 64;

        const canvas = document.createElement('canvas');
        canvas.width = S;
        canvas.height = S;
        const ctx = canvas.getContext('2d');
        const imgData = ctx.createImageData(S, S);
        const data = imgData.data;

        let baseR, baseG, baseB;
        if (isWood) {
          baseR = 186; baseG = 126; baseB = 76;
        } else {
          baseR = 34; baseG = 35; baseB = 38;
        }

        function hash2(x, y) {
          const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
          return n - Math.floor(n);
        }

        for (let y = 0; y < S; y++) {
          for (let x = 0; x < S; x++) {
            const col = Math.floor(x / Cw);
            const isEven = (col % 2 === 0);
            const d = isEven ? (y - x) : (y + x);
            const plankId = Math.floor(d / P);
            const f = ((d % P) + P) % P;

            const distPlank = Math.min(f, P - f);
            const distCol = Math.min(x % Cw, Cw - (x % Cw));
            const seamDist = Math.min(distPlank, distCol);

            const pVariation = (hash2(col, plankId) - 0.5) * (isWood ? 36 : 14);
            const grainFreq = Math.sin((d * 0.4) + Math.cos(d * 0.15) * 2);
            const grain = (grainFreq * (isWood ? 12 : 5));

            let r = baseR + pVariation + grain;
            let g = baseG + pVariation * (isWood ? 0.75 : 1) + grain;
            let b = baseB + pVariation * (isWood ? 0.45 : 1) + grain;

            if (seamDist < 2.0) {
              const factor = Math.max(0.3, seamDist / 2.0);
              r *= factor; g *= factor; b *= factor;
            }

            const idx = (y * S + x) * 4;
            data[idx] = Math.min(255, Math.max(0, r));
            data[idx + 1] = Math.min(255, Math.max(0, g));
            data[idx + 2] = Math.min(255, Math.max(0, b));
            data[idx + 3] = 255;
          }
        }

        ctx.putImageData(imgData, 0, 0);
        const texture = new THREE.CanvasTexture(canvas);
        texture.encoding = THREE.sRGBEncoding;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(6, 6);
        return texture;
      },

      createSeamlessWoodPlank: function() {
        const S = 1024;
        const plankH = 128;
        const canvas = document.createElement('canvas');
        canvas.width = S;
        canvas.height = S;
        const ctx = canvas.getContext('2d');

        for (let row = 0; row < 8; row++) {
          const y = row * plankH;
          const tone = 150 + (Math.sin(row * 1.7) * 22);
          ctx.fillStyle = `rgb(${tone}, ${tone * 0.65}, ${tone * 0.38})`;
          ctx.fillRect(0, y, S, plankH);

          ctx.strokeStyle = 'rgba(70, 35, 12, 0.22)';
          for (let g = 8; g < plankH - 8; g += 7) {
            ctx.lineWidth = 1 + Math.sin(g) * 0.8;
            ctx.beginPath();
            for (let x = 0; x <= S; x += 16) {
              const wave = Math.sin((x / S) * Math.PI * 4) * 4 + Math.sin((x / S) * Math.PI * 8) * 2;
              const gy = y + g + wave;
              if (x === 0) ctx.moveTo(x, gy);
              else ctx.lineTo(x, gy);
            }
            ctx.stroke();
          }

          ctx.fillStyle = 'rgba(255, 230, 190, 0.15)';
          ctx.fillRect(0, y, S, 2);
          ctx.fillStyle = 'rgba(40, 20, 8, 0.45)';
          ctx.fillRect(0, y + plankH - 2, S, 2);

          const jointX = (row * 384) % S;
          ctx.fillStyle = 'rgba(30, 15, 5, 0.65)';
          ctx.fillRect(jointX, y, 3, plankH);
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.encoding = THREE.sRGBEncoding;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(4, 4);
        return texture;
      },

      createSeamlessWhiteFloor: function() {
        const S = 512;
        const canvas = document.createElement('canvas');
        canvas.width = S;
        canvas.height = S;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#f8f8fa';
        ctx.fillRect(0, 0, S, S);

        ctx.strokeStyle = 'rgba(215, 218, 224, 0.5)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(0, 0, S, S);
        ctx.strokeRect(S / 2, 0, S / 2, S / 2);
        ctx.strokeRect(0, S / 2, S / 2, S / 2);

        const texture = new THREE.CanvasTexture(canvas);
        texture.encoding = THREE.sRGBEncoding;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(4, 4);
        return texture;
      },

      createWallTexture: function() {
        const S = 512;
        const canvas = document.createElement('canvas');
        canvas.width = S;
        canvas.height = S;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#f9f9fa';
        ctx.fillRect(0, 0, S, S);

        const imgData = ctx.getImageData(0, 0, S, S);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
          const noise = (Math.random() - 0.5) * 6;
          data[i] = Math.min(255, Math.max(0, data[i] + noise));
          data[i+1] = Math.min(255, Math.max(0, data[i+1] + noise));
          data[i+2] = Math.min(255, Math.max(0, data[i+2] + noise));
        }
        ctx.putImageData(imgData, 0, 0);

        const texture = new THREE.CanvasTexture(canvas);
        texture.encoding = THREE.sRGBEncoding;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(6, 4);
        return texture;
      },

      createPlaqueTexture: function(art) {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 360;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#fdfdfb';
        ctx.fillRect(0, 0, 512, 360);

        ctx.strokeStyle = '#d5d5d2';
        ctx.lineWidth = 3;
        ctx.strokeRect(6, 6, 500, 348);

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(36, 32, 40, 4);

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 26px "Noto Sans KR", sans-serif';
        ctx.fillText(art.artist || 'Unknown Artist', 36, 72);

        ctx.fillStyle = '#1e293b';
        ctx.font = 'italic 600 22px "Cinzel", "Noto Sans KR", serif';
        const displayTitle = (art.titleEn || art.title);
        ctx.fillText(displayTitle.length > 22 ? displayTitle.substring(0, 22) + '...' : displayTitle, 36, 110);
        if (art.titleKo) {
          ctx.font = '500 16px "Noto Sans KR", sans-serif';
          ctx.fillStyle = '#475569';
          ctx.fillText(art.titleKo, 36, 136);
        }

        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(36, 154);
        ctx.lineTo(476, 154);
        ctx.stroke();

        ctx.fillStyle = '#64748b';
        ctx.font = '16px "Noto Sans KR", sans-serif';
        ctx.fillText(t('caption.year',{year:art.year || '2026'}), 36, 184);
        const mediumStr = art.medium.length > 24 ? art.medium.substring(0, 24) + '...' : art.medium;
        ctx.fillText(t('caption.medium',{medium:mediumStr}), 36, 214);
        ctx.fillText(t('caption.size',{size:art.dimensions}), 36, 244);

        ctx.fillStyle = '#0284c7';
        ctx.font = 'bold 18px "Noto Sans KR", sans-serif';
        ctx.fillText(t('caption.price',{price:art.price?priceText(art.price):t('caption.priceOnRequest')}), 36, 280);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 13px "Noto Sans KR", sans-serif';
        ctx.fillText('CLICK TO VIEW 🔍', 350, 320);

        const texture = new THREE.CanvasTexture(canvas);
        texture.encoding = THREE.sRGBEncoding;
        return texture;
      },

      createPhotorealisticForestTexture: function() {
        const W = 2048;
        const H = 1024;
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');

        const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
        skyGrad.addColorStop(0, '#8ec5e8');
        skyGrad.addColorStop(0.2, '#cde6a8');
        skyGrad.addColorStop(0.5, '#4f7d3a');
        skyGrad.addColorStop(0.85, '#2b4720');
        skyGrad.addColorStop(1, '#1a2e14');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, W, H);

        for (let i = 0; i < 90; i++) {
          const tx = Math.random() * W;
          const tw = 12 + Math.random() * 25;
          const th = 600 + Math.random() * 400;
          ctx.fillStyle = 'rgba(40, 75, 35, 0.35)';
          ctx.fillRect(tx, H - th, tw, th);
        }

        const trunkCount = 55;
        for (let i = 0; i < trunkCount; i++) {
          const x = (i / trunkCount) * W + (Math.random() - 0.5) * 40;
          const tw = 22 + Math.random() * 32;

          const barkGrad = ctx.createLinearGradient(x, 0, x + tw, 0);
          barkGrad.addColorStop(0, '#241c15');
          barkGrad.addColorStop(0.35, '#4a3b2c');
          barkGrad.addColorStop(0.65, '#6b5742');
          barkGrad.addColorStop(0.9, '#8c765c');
          barkGrad.addColorStop(1, '#33271c');

          ctx.fillStyle = barkGrad;
          ctx.beginPath();
          ctx.moveTo(x, H);
          ctx.lineTo(x + tw, H);
          ctx.lineTo(x + tw * 0.8, 0);
          ctx.lineTo(x + tw * 0.2, 0);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = 'rgba(20, 15, 10, 0.45)';
          for (let b = 4; b < tw - 4; b += 5) {
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(x + b, H);
            ctx.lineTo(x + b * 0.8, 0);
            ctx.stroke();
          }

          ctx.fillStyle = 'rgba(235, 255, 195, 0.35)';
          ctx.fillRect(x + tw * 0.65, 0, tw * 0.25, H);
        }

        const leafPalette = [
          '#3d6a2a', '#5c963e', '#7abf52', '#97d867', '#b6ed7d',
          '#2a4a1c', '#609141', '#85b85a', '#aee07a', '#dcf7a6'
        ];

        for (let i = 0; i < 4500; i++) {
          const lx = Math.random() * W;
          const ly = Math.random() * (H * 0.75);
          const lr = 12 + Math.random() * 38;

          ctx.fillStyle = leafPalette[Math.floor(Math.random() * leafPalette.length)];
          ctx.beginPath();
          ctx.ellipse(lx, ly, lr, lr * 0.6, (Math.random() - 0.5) * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let r = 0; r < 14; r++) {
          const rx = 350 + r * 125 + (Math.random() - 0.5) * 50;
          const beamGrad = ctx.createLinearGradient(rx, 0, rx + 300, H);
          beamGrad.addColorStop(0, 'rgba(255, 250, 215, 0.35)');
          beamGrad.addColorStop(0.5, 'rgba(255, 245, 190, 0.18)');
          beamGrad.addColorStop(1, 'rgba(255, 240, 180, 0)');

          ctx.fillStyle = beamGrad;
          ctx.beginPath();
          ctx.moveTo(rx, 0);
          ctx.lineTo(rx + 80, 0);
          ctx.lineTo(rx + 420, H);
          ctx.lineTo(rx + 220, H);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        const fenceW = 550;
        const fenceH = 650;
        const slatH = 22;
        const slatGap = 6;
        for (let y = H - fenceH; y < H; y += slatH + slatGap) {
          ctx.fillStyle = '#b57948';
          ctx.fillRect(0, y, fenceW, slatH);
          ctx.fillStyle = 'rgba(255,255,255,0.2)';
          ctx.fillRect(0, y, fenceW, 2);
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.fillRect(0, y + slatH - 3, fenceW, 3);
        }

        const hedgeTop = H - 380;
        const hedgeH = 340;
        const hedgeGrad = ctx.createLinearGradient(0, hedgeTop, 0, H);
        hedgeGrad.addColorStop(0, '#4e8339');
        hedgeGrad.addColorStop(0.4, '#366126');
        hedgeGrad.addColorStop(1, '#1b3313');
        ctx.fillStyle = hedgeGrad;
        ctx.fillRect(250, hedgeTop, W - 250, hedgeH);

        for (let i = 0; i < 6000; i++) {
          const hx = 250 + Math.random() * (W - 250);
          const hy = hedgeTop + Math.random() * hedgeH;
          const hr = 4 + Math.random() * 8;
          ctx.fillStyle = leafPalette[Math.floor(Math.random() * leafPalette.length)];
          ctx.beginPath();
          ctx.arc(hx, hy, hr, 0, Math.PI * 2);
          ctx.fill();
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.encoding = THREE.sRGBEncoding;
        return texture;
      },

      createGravelTexture: function() {
        const S = 512;
        const canvas = document.createElement('canvas');
        canvas.width = S;
        canvas.height = S;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#9ca0a6';
        ctx.fillRect(0, 0, S, S);

        const pebbleColors = ['#7c7e82', '#b8bcc2', '#dcdfe4', '#a69e94', '#606266', '#ece9e2', '#85888d'];
        for (let i = 0; i < 4500; i++) {
          const px = Math.random() * S;
          const py = Math.random() * S;
          const pr = 2.5 + Math.random() * 4.5;

          ctx.fillStyle = pebbleColors[Math.floor(Math.random() * pebbleColors.length)];
          ctx.beginPath();
          ctx.ellipse(px, py, pr, pr * (0.65 + Math.random() * 0.4), Math.random() * Math.PI, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.encoding = THREE.sRGBEncoding;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(8, 4);
        return texture;
      },

      createDrainGrillTexture: function() {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#111214';
        ctx.fillRect(0, 0, 128, 512);

        ctx.fillStyle = '#2b2d31';
        for (let y = 4; y < 512; y += 12) {
          ctx.fillRect(8, y, 112, 6);
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.encoding = THREE.sRGBEncoding;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(1, 16);
        return texture;
      },

      createArtworkTexture: function(art) {
        if(!emptyArtwork){
          emptyArtwork=document.createElement('canvas');
          emptyArtwork.width=emptyArtwork.height=1;
          const context=emptyArtwork.getContext('2d');
          context.fillStyle='#e7e9e3';
          context.fillRect(0,0,1,1);
        }
        const texture=new THREE.CanvasTexture(art.image.element||emptyArtwork);
        texture.encoding=THREE.sRGBEncoding;texture.anisotropy=Math.min(8,GalleryApp.renderer?.capabilities.getMaxAnisotropy()||1);
        artworkTextures.set(art.id,texture);
        return texture;
      }
    };

    /* =========================================================================
       3. THREE.JS APP ARCHITECTURE & SCENE SETUP
       ========================================================================= */
    const GalleryApp = {
      container: document.getElementById('webgl-canvas'),
      scene: null,
      camera: null,
      renderer: null,
      clock: new THREE.Clock(),

      materials: {
        floor: null,
        ceilingBeams: null,
        trim: null,
        walls: null
      },
      textures: {},

      artworkObjects: [],
      spotlights: [],
      raycaster: new THREE.Raycaster(),
      mouse: new THREE.Vector2(),

      player: {
        // Eye height of a standing visitor; works hang with their centre at about 1.55 m.
        height: 1.6,
        speed: 5.5,
        position: new THREE.Vector3(0, 1.6, 0),
        yaw: Math.PI / 2,
        pitch: 0,
        bounds: {
          minX: -7.0,
          maxX: 6.8,
          minZ: -6.0,
          maxZ: 6.0
        }
      },

      keys: {
        forward: false,
        backward: false,
        left: false,
        right: false
      },

      isPointerLocked: false,
      isDraggingMouse: false,
      prevMousePos: { x: 0, y: 0 },
      isInspectMode: false,
      isTourActive: false,
      tourIndex: 0,
      activeTheme: 'black',

      wallConfigs: {
        front: {
          name: "front",
          fixedCoord: -7.95,
          axis: 'Z',
          tMin: -5.0,
          tMax: 5.0,
          rot: [0, Math.PI / 2, 0],
          getPos: (t) => [-7.95, 2.0, t],
          getSpotPos: (t) => [-7.95 + 2.4, 4.15, t]
        },
        right: {
          name: "right",
          fixedCoord: -6.95,
          axis: 'X',
          tMin: -5.0,
          tMax: 5.0,
          rot: [0, 0, 0],
          getPos: (t) => [t, 2.0, -6.95],
          getSpotPos: (t) => [t, 4.15, -6.95 + 2.4]
        },
        left: {
          name: "left",
          fixedCoord: 6.95,
          axis: 'X',
          tMin: -5.0,
          tMax: 5.0,
          rot: [0, Math.PI, 0],
          getPos: (t) => [t, 2.0, 6.95],
          getSpotPos: (t) => [t, 4.15, 6.95 - 2.4]
        }
      },

      init: function() {


        this.setupRenderer();
        this.setupScene();
        this.setupCamera();
        // Reflections for metal frames and glass.
        setFrameEnvironment(galleryEnvironment(THREE,this.renderer,environmentOptions(gallerySettings).lighting==='museum'));
        // A room baked in Blender (when the gallery asks for it) replaces the procedural room, its lights and the garden.
        baked=bakedRequest(location.search,roomOf(gallerySettings).id,environmentOptions(gallerySettings).lighting,{enabled:gallerySettings.bakedRoom===true,small:quality==='low'||matchMedia('(max-width:700px)').matches});
        if(baked)Object.assign(this.materials,buildBakedRoom(THREE,this.scene,this.renderer,baked,{wallColor:gallerySettings.wallColor,brightness:gallerySettings.brightness}));
        else{this.setupLights();
        this.buildGalleryRoom();}
        if(baked){}else if(gallerySettings.outdoor)this.buildOutdoorGarden();else{const blank=new THREE.Mesh(new THREE.PlaneGeometry(18,5),new THREE.MeshStandardMaterial({color:0xf6f4ee,roughness:1}));blank.position.set(8.2,2.1,0);blank.rotation.y=-Math.PI/2;this.scene.add(blank);}
        this.buildFloorReflection();
        this.buildArtworks();
        this.setupEvents();

        this.setTheme(gallerySettings.theme);
        this.materials.walls.color.set(gallerySettings.wallColor);
        this.renderer.toneMappingExposure=gallerySettings.brightness;
        this.player.speed=gallerySettings.speed;

        this.animate();
      },

      // A blurred reflection in polished floors, where the device can afford a second, smaller render.
      buildFloorReflection: function() {
        const room=roomOf(gallerySettings),scale=quality==='high'?.5:quality==='medium'&&innerWidth>=1024?.35:0;
        if(!scale)return;
        this.floorReflection=floorReflection(THREE,room.w,room.d,{scale,strength:baked?.18:FLOOR_REFLECTION[gallerySettings.theme]??.12});
        this.scene.add(this.floorReflection);
      },

      setupRenderer: function() {
        this.renderer = new THREE.WebGLRenderer({
          canvas: this.container,
          antialias: true,
          powerPreference: "high-performance"
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALITY[quality].pixelRatio));
        this.renderer.shadowMap.enabled = QUALITY[quality].shadows;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 0.94;
        this.renderer.outputEncoding = THREE.sRGBEncoding;

        this.raycaster.far = 1000;
      },

      setupScene: function() {
        this.scene = new THREE.Scene();
        const background=lightingPreset(environmentOptions(gallerySettings).lighting,gallerySettings.outdoor).background;
        this.scene.background = new THREE.Color(background);
        this.scene.fog = new THREE.Fog(background,20,45);
      },

      setupCamera: function() {
        this.camera = new THREE.PerspectiveCamera(
          50, // close to human central vision so works read at their real scale
          window.innerWidth / window.innerHeight,
          0.1,
          200
        );
        this.camera.position.copy(this.player.position);
        this.camera.rotation.set(0, this.player.yaw, 0, 'YXZ');
      },

      setupLights: function() {
        const preset=lightingPreset(environmentOptions(gallerySettings).lighting,gallerySettings.outdoor);
        const ambientLight = new THREE.AmbientLight(0xf5f5f0, preset.ambient);
        this.scene.add(ambientLight);

        const sunLight = new THREE.DirectionalLight(0xf5f5f0, preset.sun);
        sunLight.position.set(24, 18, -6);
        sunLight.target.position.set(0, 0, 0);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.width = QUALITY[quality].shadowSize;
        sunLight.shadow.mapSize.height = QUALITY[quality].shadowSize;
        sunLight.shadow.camera.near = 1;
        sunLight.shadow.camera.far = 60;
        sunLight.shadow.camera.left = -16;
        sunLight.shadow.camera.right = 16;
        sunLight.shadow.camera.top = 16;
        sunLight.shadow.camera.bottom = -16;
        sunLight.shadow.bias = -0.0003;
        this.scene.add(sunLight);
        this.scene.add(sunLight.target);

        const hemisphereLight = new THREE.HemisphereLight(0xf2f4ef, 0x71725d, preset.hemisphere);
        this.scene.add(hemisphereLight);
      },

      buildGalleryRoom: function() {
        const room = roomOf(gallerySettings);
        const roomW = room.w;
        const roomD = room.d;
        const roomH = 4.2;

        this.textures.floorBlack = TextureGenerator.createSeamlessHerringbone(false);
        this.textures.floorHerringboneWood = TextureGenerator.createSeamlessHerringbone(true);
        this.textures.floorWood = TextureGenerator.createSeamlessWoodPlank();
        this.textures.floorWhite = TextureGenerator.createSeamlessWhiteFloor();
        this.textures.wallPlaster = surfaceTexture(THREE,this.renderer,'wall-plaster',3,2);
        this.textures.floorUrethane=materialTexture(THREE,'urethane');this.textures.floorUrethane.repeat.set(4,4);

        const floorGeo = new THREE.PlaneGeometry(roomW, roomD);
        this.materials.floor = new THREE.MeshPhysicalMaterial({
          map: this.textures.floorBlack,
          roughness: 0.35,
          metalness: 0.08
        });
        const floor = new THREE.Mesh(floorGeo, this.materials.floor);
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = 0;
        floor.receiveShadow = true;
        this.scene.add(floor);

        this.materials.walls = new THREE.MeshStandardMaterial({
          map: this.textures.wallPlaster,bumpMap:this.textures.wallPlaster,bumpScale:.004,
          color: 0xfdfdfd,
          roughness: 0.85,
          metalness: 0.02
        });

        const frontWallGeo = new THREE.PlaneGeometry(roomW, roomH);
        const frontWall = new THREE.Mesh(frontWallGeo, this.materials.walls);
        frontWall.position.set(0, roomH / 2, -roomD / 2);
        frontWall.receiveShadow = true;
        this.scene.add(frontWall);

        const backWallGeo = new THREE.PlaneGeometry(roomW, roomH);
        const backWall = new THREE.Mesh(backWallGeo, this.materials.walls);
        backWall.position.set(0, roomH / 2, roomD / 2);
        backWall.rotation.y = Math.PI;
        backWall.receiveShadow = true;
        this.scene.add(backWall);

        const leftWallGeo = new THREE.PlaneGeometry(roomD, roomH);
        const leftWall = new THREE.Mesh(leftWallGeo, this.materials.walls);
        leftWall.position.set(-roomW / 2, roomH / 2, 0);
        leftWall.rotation.y = Math.PI / 2;
        leftWall.receiveShadow = true;
        this.scene.add(leftWall);

        this.materials.trim = new THREE.MeshStandardMaterial({
          color: 0x1f2022,
          roughness: 0.5
        });
        const bbGeoX = new THREE.BoxGeometry(roomW, 0.16, 0.06);
        const bbFront = new THREE.Mesh(bbGeoX, this.materials.trim);
        bbFront.position.set(0, 0.08, -roomD / 2 + 0.03);
        this.scene.add(bbFront);

        const bbBack = new THREE.Mesh(bbGeoX, this.materials.trim);
        bbBack.position.set(0, 0.08, roomD / 2 - 0.03);
        this.scene.add(bbBack);

        const bbGeoZ = new THREE.BoxGeometry(0.06, 0.16, roomD);
        const bbLeft = new THREE.Mesh(bbGeoZ, this.materials.trim);
        bbLeft.position.set(-roomW / 2 + 0.03, 0.08, 0);
        this.scene.add(bbLeft);

        const ceilingGeo = new THREE.PlaneGeometry(roomW, roomD);
        const luminous=environmentOptions(gallerySettings).ceiling==='luminous';
        const ceilingMat = new THREE.MeshStandardMaterial({color:lightingPreset(environmentOptions(gallerySettings).lighting,gallerySettings.outdoor).ceiling,roughness:.9,emissive:luminous?0xf5f5ee:0x000000,emissiveIntensity:luminous?.5:0,map:luminous?surfaceTexture(THREE,this.renderer,'ceiling-diffuser',3,3):null});
        if(luminous){const fill=new THREE.HemisphereLight(0xf5f5ef,0x777764,environmentOptions(gallerySettings).lighting==='focused'?.15:.4);this.scene.add(fill);}
        const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
        ceiling.position.set(0, roomH, 0);
        ceiling.rotation.x = Math.PI / 2;
        this.scene.add(ceiling);

        const beamGeo = new THREE.BoxGeometry(0.35, 0.45, roomD);
        this.materials.ceilingBeams = new THREE.MeshStandardMaterial({
          color: 0x222325,
          roughness: 0.4
        });
        const beam1 = new THREE.Mesh(beamGeo, this.materials.ceilingBeams);
        beam1.position.set(roomW / 4, roomH - 0.225, 0);
        this.scene.add(beam1);

        const beam2 = new THREE.Mesh(beamGeo, this.materials.ceilingBeams);
        beam2.position.set(-roomW / 4, roomH - 0.225, 0);
        this.scene.add(beam2);

        this.buildWindowWall(roomW, roomD, roomH);
      },

      buildWindowWall: function(roomW, roomD, roomH) {
        const windowX = roomW / 2;
        const windowLength = roomD - 0.2;
        const frameColor = 0x18191b;
        const frameMat = new THREE.MeshStandardMaterial({
          color: frameColor,
          metalness: 0.8,
          roughness: 0.25
        });

        const grateGeo = new THREE.PlaneGeometry(0.7, windowLength);
        const grateMat = new THREE.MeshStandardMaterial({
          map: TextureGenerator.createDrainGrillTexture(),
          roughness: 0.4,
          metalness: 0.5
        });
        const floorGrate = new THREE.Mesh(grateGeo, grateMat);
        floorGrate.rotation.x = -Math.PI / 2;
        floorGrate.position.set(windowX - 0.35, 0.005, 0);
        this.scene.add(floorGrate);

        const topFrame = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, windowLength), frameMat);
        topFrame.position.set(windowX, roomH - 0.1, 0);
        topFrame.castShadow = true;
        this.scene.add(topFrame);

        const bottomSill = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, windowLength), frameMat);
        bottomSill.position.set(windowX, 0.07, 0);
        bottomSill.castShadow = true;
        this.scene.add(bottomSill);

        const postFront = new THREE.Mesh(new THREE.BoxGeometry(0.2, roomH, 0.2), frameMat);
        postFront.position.set(windowX, roomH / 2, -windowLength / 2);
        postFront.castShadow = true;
        this.scene.add(postFront);

        const postBack = new THREE.Mesh(new THREE.BoxGeometry(0.2, roomH, 0.2), frameMat);
        postBack.position.set(windowX, roomH / 2, windowLength / 2);
        postBack.castShadow = true;
        this.scene.add(postBack);

        const mullionCount = 5;
        const span = windowLength / mullionCount;
        for (let i = 1; i < mullionCount; i++) {
          const zPos = -windowLength / 2 + i * span;
          const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, roomH, 0.08), frameMat);
          mullion.position.set(windowX, roomH / 2, zPos);
          mullion.castShadow = true;
          this.scene.add(mullion);
        }

        const transom = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, windowLength), frameMat);
        transom.position.set(windowX, roomH * 0.76, 0);
        transom.castShadow = true;
        this.scene.add(transom);

        const glassGeo = new THREE.PlaneGeometry(windowLength, roomH - 0.2);
        const glassMat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          transmission: 0,
          opacity: 0.045,
          transparent: true,
          roughness: 0.08,
          metalness: 0.02,
          ior: 1.5,
          reflectivity: 0.15
        });
        const glass = new THREE.Mesh(glassGeo, glassMat);
        glass.position.set(windowX - 0.02, roomH / 2, 0);
        glass.rotation.y = -Math.PI / 2;
        this.scene.add(glass);

        this.buildSunbeams(windowX, roomH, windowLength);
      },

      buildSunbeams: function(windowX, roomH, windowLength) {
        const beamGeo = new THREE.PlaneGeometry(windowLength * 0.85, 9);
        const beamCanvas = document.createElement('canvas');
        beamCanvas.width = 128;
        beamCanvas.height = 512;
        const bctx = beamCanvas.getContext('2d');
        const bGrad = bctx.createLinearGradient(0, 0, 0, 512);
        bGrad.addColorStop(0, 'rgba(255, 245, 210, 0.15)');
        bGrad.addColorStop(0.3, 'rgba(255, 245, 210, 0.06)');
        bGrad.addColorStop(1, 'rgba(255, 245, 210, 0.0)');
        bctx.fillStyle = bGrad;
        bctx.fillRect(0, 0, 128, 512);

        const beamTex = new THREE.CanvasTexture(beamCanvas);
        beamTex.encoding = THREE.sRGBEncoding;
        const beamMat = new THREE.MeshBasicMaterial({
          map: beamTex,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false
        });

        const sunbeamMesh = new THREE.Mesh(beamGeo, beamMat);
        sunbeamMesh.position.set(windowX - 3.5, 2.0, 0);
        sunbeamMesh.rotation.y = -Math.PI / 2;
        sunbeamMesh.rotation.x = -Math.PI / 4.5;
        this.scene.add(sunbeamMesh);
      },

      buildOutdoorGarden: function() {
        const gardenX = 13.0;
        const gardenW = 10;
        const gardenD = 24;

        const gravelGeo = new THREE.PlaneGeometry(gardenW, gardenD);
        const gravelMat = new THREE.MeshStandardMaterial({
          map: TextureGenerator.createGravelTexture(),
          roughness: 0.88
        });
        const gravel = new THREE.Mesh(gravelGeo, gravelMat);
        gravel.rotation.x = -Math.PI / 2;
        gravel.position.set(gardenX, -0.05, 0);
        gravel.receiveShadow = true;
        this.scene.add(gravel);

        const curbGeo = new THREE.BoxGeometry(0.25, 0.35, gardenD);
        const curbMat = new THREE.MeshStandardMaterial({ color: 0x9e9b98, roughness: 0.9 });
        const curb = new THREE.Mesh(curbGeo, curbMat);
        curb.position.set(gardenX + 1.2, 0.12, 0);
        curb.castShadow = true;
        curb.receiveShadow = true;
        this.scene.add(curb);

        const panoRadius = 24;
        const panoGeo = new THREE.CylinderGeometry(panoRadius, panoRadius, 22, 48, 1, true, -Math.PI / 3, (2 * Math.PI) / 3);
        const panoMat = new THREE.MeshBasicMaterial({
          map: TextureGenerator.createPhotorealisticForestTexture(),
          side: THREE.BackSide,
          fog: false
        });
        const panoMesh = new THREE.Mesh(panoGeo, panoMat);
        panoMesh.position.set(4, 9, 0);
        panoMesh.rotation.y = -Math.PI / 2;
        this.scene.add(panoMesh);
      },

      /* -----------------------------------------------------------------------
         COLLISION-FREE SMART WALL SPACING ALGORITHM
         ----------------------------------------------------------------------- */
      rebalanceArtworksOnWalls: function() {
        const walls = ['front', 'right', 'left'];
        walls.forEach(wallKey => {
          const cfg = this.wallConfigs[wallKey];
          const list = artworksData.filter(a => a.wall === wallKey);
          if (list.length === 0) return;

          const tMin = cfg.tMin;
          const tMax = cfg.tMax;
          const totalLength = tMax - tMin;

          let totalOccupied = 0;
          list.forEach(a => {
            const w = (a.size && a.size[0]) ? a.size[0] : 2.0;
            totalOccupied += (w + 0.45);
          });

          const gap = Math.max(0.65, (totalLength - totalOccupied) / (list.length + 1));
          let currentT = tMin + gap;

          list.forEach(a => {
            const w = (a.size && a.size[0]) ? a.size[0] : 2.0;
            const centerT = currentT + w / 2;

            a.position = cfg.getPos(centerT);
            a.rotation = cfg.rot;

            currentT += w + 0.45 + gap;
          });
        });
      },

      /* -----------------------------------------------------------------------
         EXHIBITION ARTWORKS & DETAILED 3D PLAQUE CAPTIONS
         ----------------------------------------------------------------------- */
      clearArtworks: function() {
        this.artworkObjects.forEach(group => {
          this.scene.remove(group);
        });
        this.spotlights.forEach(spot => {
          this.scene.remove(spot.target);
          this.scene.remove(spot);
        });
        this.artworkObjects = [];
        this.spotlights = [];
      },

      buildArtworks: function() {
        this.rebalanceArtworksOnWalls();
        this.clearArtworks();
        const spots=[];


        artworksData.forEach((art, index) => {
          if (art.kind === 'object') return;
          const texture = TextureGenerator.createArtworkTexture(art);

          const group = new THREE.Group();
          group.position.set(...art.position);
          group.rotation.set(...art.rotation);

          const w = art.size[0];
          const h = art.size[1];

          let frameColor = 0x141416;
          let frameRoughness = 0.35;
          let frameMetal = 0.5;

          if (art.frameStyle === 'wood') {
            frameColor = 0x8a522a;
            frameRoughness = 0.6;
            frameMetal = 0.05;
          } else if (art.frameStyle === 'white') {
            frameColor = 0xf0f0f2;
            frameRoughness = 0.3;
            frameMetal = 0.1;
          }

          const mount=artworkMount(art.frameStyle,art.canvasThickness??3.5,art.mat);
          if(!mount.framed){frameColor=art.frameStyle==='canvas'?0xd9cdb6:0xf6f4ee;frameRoughness=1;frameMetal=0;}
          const frameMaterial = new THREE.MeshStandardMaterial({
            color: frameColor,
            metalness: frameMetal,
            roughness: frameRoughness
          });

          // 1. Frame Box
          const frameDepth = mount.depth;
          const frameWidthExtra = mount.border;

          const shape = art.shape || 'rect';
          if (shape !== 'rect') { this.buildShapedArtwork(group, art, index, texture, w, h, frameDepth, frameMaterial);
            if(art.image.element)texture.userData.onReady?.(texture); }
          else {
          // A framed work is a canvas set into a slim textured moulding, its face just behind the
          // frame's front lip; canvases and paper works are a box of their own thickness.
          // A floater holds the canvas, with its own painted sides, inside a dark gap; its face sits
          // just behind the frame's front.
          const canvasDepth = (art.canvasThickness ?? 3.5) / 100;
          const canvasMat = new THREE.MeshBasicMaterial({map:texture,toneMapped:false});
          if (mount.paper) {
            // Works on paper: the sheet with its mat, frame or acrylic plates (virtual-frame.js).
            const paper = buildPaperMount(THREE, mount, w, h, canvasMat);
            paper.traverse(node => { node.userData = { isArtwork: true, data: art, index: index }; });
            group.add(paper);
          } else {
          if (mount.floater) {
            const g = mount.gap;
            const frame = buildFrame(THREE, art.frameStyle, w + 2 * g, h + 2 * g, frameWidthExtra / 2 - g, frameDepth, { tray: true });
            const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, canvasDepth), canvasSideMaterials(THREE, texture, art.canvasEdge || 'natural'));
            body.position.z = frameDepth - FRAME_LIP / 2 - canvasDepth / 2;
            body.castShadow = true;
            frame.add(body);
            frame.traverse(node => { node.userData = { isArtwork: true, data: art, index: index }; });
            group.add(frame);
          } else if (mount.classic) {
            const frame = buildClassicFrame(THREE, w, h, canvasDepth);
            frame.userData = { isArtwork: true, data: art, index: index };
            group.add(frame);
          } else if (mount.framed) {
            const frame = buildFrame(THREE, art.frameStyle, w, h, frameWidthExtra / 2, frameDepth);
            frame.traverse(node => { node.userData = { isArtwork: true, data: art, index: index }; });
            group.add(frame);
          } else {
            const frameGeo = new THREE.BoxGeometry(w, h, frameDepth);
            const frameMesh = new THREE.Mesh(frameGeo,art.frameStyle==='canvas'?canvasSideMaterials(THREE,texture,art.canvasEdge||'natural'):frameMaterial);
            frameMesh.position.z = frameDepth / 2;
            frameMesh.castShadow = true;
            frameMesh.receiveShadow = true;
            frameMesh.userData = { isArtwork: true, data: art, index: index };
            group.add(frameMesh);
          }

          // Canvas Painting
          const canvasGeo = new THREE.PlaneGeometry(w, h);
          const canvasMesh = new THREE.Mesh(canvasGeo, canvasMat);
          canvasMesh.position.z = mount.classic ? canvasDepth + 0.0005 : mount.floater ? frameDepth - FRAME_LIP / 2 + 0.001 : mount.framed ? frameDepth - FRAME_LIP : frameDepth+0.002;
          canvasMesh.castShadow = true;
          canvasMesh.receiveShadow = true;
          canvasMesh.userData = { isArtwork: true, data: art, index: index };
          group.add(canvasMesh);
          }
          }

          // The soft shadow the work casts on its wall (cut-out works keep only their own outline, so none).
          if (shape !== 'free') group.add(contactShadow(THREE, w + mount.border, h + mount.border, mount.depth, {museum: environmentOptions(gallerySettings).lighting === 'museum', round: shape === 'circle'}));

          // 4. Detailed 3D Plaque Caption
          const plaqueTexture = TextureGenerator.createPlaqueTexture(art);
          // A 30 x 15 cm white wall label, flat on the wall beside the work's lower edge. It is drawn
          // unlit so it stays paper-white under any lighting (dimmed in the dark museum).
          const plaqueGeo = new THREE.PlaneGeometry(0.30, 0.15);
          const plaqueMat = new THREE.MeshBasicMaterial({map: plaqueTexture, toneMapped: false,
            color: environmentOptions(gallerySettings).lighting === 'museum' ? 0x8a8a86 : 0xf2f2ee});
          const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
          plaque.position.set(w / 2 + mount.border / 2 + 0.21, -h / 2 - mount.border / 2 + 0.075, -WALL_GAP + 0.002);
          plaque.userData = { isArtwork: true, data: art, index: index };
          group.add(plaque);

          this.scene.add(group);
          this.artworkObjects.push(group);

          // 5. Gallery Museum Track Spotlight (a baked room uses a pre-rendered light pool instead)
          // The track light hangs 2.4 m out from the work's own wall, so it follows the room size.
          const out={front:[1,0],right:[0,1],left:[0,-1]}[art.wall]||[1,0];
          const spotPos=[art.position[0]+out[0]*TRACK_OUT,4.15,art.position[2]+out[1]*TRACK_OUT];
          spots.push({position:spotPos,target:art.position});
          if(baked){group.add(wallLightPool(THREE,baked,w,h));return;}

          const {wallSpot}=lightingPreset(environmentOptions(gallerySettings).lighting,gallerySettings.outdoor);
          const spotLight = new THREE.SpotLight(wallSpot.color, wallSpot.intensity, 12, wallSpot.angle, wallSpot.penumbra, 1.2);
          spotLight.position.set(...spotPos);

          const spotTarget = new THREE.Object3D();
          spotTarget.position.set(...art.position);
          this.scene.add(spotTarget);
          spotLight.target = spotTarget;

          this.scene.add(spotLight);
          this.spotlights.push(spotLight);
        });
        this.buildTitleWall(spots);
        // The ceiling track and a fixture for each light (the baked room has its rails baked in).
        const room=roomOf(gallerySettings);
        const fixtures=trackLights(THREE,room,spots,{rails:!baked,museum:environmentOptions(gallerySettings).lighting==='museum',beams:[-1,1].map(side=>({x:side*room.w/4,z:0,w:.35,d:room.d,bottom:4.2-.45}))});
        this.scene.add(fixtures);this.artworkObjects.push(fixtures);
        this.buildObjects();

      },

      // The exhibition title in vinyl letters on the free wall by the entrance, lit like a work.
      buildTitleWall: function(spots) {
        const room=roomOf(gallerySettings),settings=gallerySettings;
        const buttons=Object.entries(GALLERY_DOCS).filter(([id])=>settings[id]).map(([id,label])=>({id,label:label.toUpperCase()}));
        const lettering=titleWall(THREE,room,{...titleLines(settings),wallColor:settings.wallColor,buttons});
        if(!lettering)return;
        // The baked room is unlit, so the letters show as if under their light, like the walls around them.
        if(baked){const lit=new THREE.MeshBasicMaterial({map:lettering.material.map,transparent:true,depthWrite:false,toneMapped:false,color:baked.mode==='museum'?0xc8c4bc:0xe4e4e4});lettering.material.dispose();lettering.material=lit;}
        const group=new THREE.Group(),{x,z}=lettering.position,width=lettering.geometry.parameters.width;
        group.position.set(x,lettering.position.y,z+.047);lettering.position.set(0,0,-.047);group.add(lettering);
        this.scene.add(group);this.artworkObjects.push(group);
        const target=[x,group.position.y,z],spotPos=[x,4.15,z+TRACK_OUT];
        spots.push({position:spotPos,target});
        if(baked){const pool=wallLightPool(THREE,{...baked,light:'wide'},width*.7,width*.35);pool.position.z=-.0485;group.add(pool);return;}
        const {wallSpot}=lightingPreset(environmentOptions(gallerySettings).lighting,gallerySettings.outdoor);
        const light=new THREE.SpotLight(wallSpot.color,wallSpot.intensity*.8,12,wallSpot.angle,wallSpot.penumbra,1.2),aim=new THREE.Object3D();
        light.position.set(...spotPos);aim.position.set(...target);this.scene.add(aim);light.target=aim;this.scene.add(light);this.spotlights.push(light);
      },

      setTheme: function(themeName) {
        this.activeTheme = themeName;

        document.querySelectorAll('.theme-option').forEach(el => {
          el.classList.toggle('active', el.dataset.theme === themeName);
        });

        if (themeName === 'black') {
          this.materials.floor.map = this.textures.floorBlack;
          this.materials.floor.roughness = 0.35;
          this.materials.floor.metalness = 0.08;
          this.materials.ceilingBeams.color.setHex(0x222325);
          this.materials.trim.color.setHex(0x1f2022);
          this.renderer.toneMappingExposure = 0.94;
        } else if (themeName === 'herringbone-wood') {
          this.materials.floor.map = this.textures.floorHerringboneWood;
          this.materials.floor.roughness = 0.42;
          this.materials.floor.metalness = 0.03;
          this.materials.ceilingBeams.color.setHex(0x754322);
          this.materials.trim.color.setHex(0x4a2a14);
          this.renderer.toneMappingExposure = 1.02;
        } else if (themeName === 'wood') {
          this.materials.floor.map = this.textures.floorWood;
          this.materials.floor.roughness = 0.45;
          this.materials.floor.metalness = 0.02;
          this.materials.ceilingBeams.color.setHex(0x6b3f20);
          this.materials.trim.color.setHex(0x422612);
          this.renderer.toneMappingExposure = 1.02;
        } else if (themeName === 'urethane') {
          this.materials.floor.map=this.textures.floorUrethane;this.materials.floor.roughness=.31;this.materials.floor.metalness=0;this.materials.ceilingBeams.color.setHex(0xd8d9d1);this.materials.trim.color.setHex(0xbfc3b7);
        } else if (themeName === 'white') {
          this.materials.floor.map = this.textures.floorWhite;
          this.materials.floor.roughness = 0.22;
          this.materials.floor.metalness = 0.05;
          this.materials.ceilingBeams.color.setHex(0xdcdde2);
          this.materials.trim.color.setHex(0xd0d0d5);
          this.renderer.toneMappingExposure = 0.90;
        }

        this.materials.floor.bumpMap=themeName==='urethane'?this.textures.floorUrethane:null;this.materials.floor.bumpScale=.00035;this.materials.floor.clearcoat=themeName==='urethane'?.28:.08;this.materials.floor.clearcoatRoughness=.36;
        if(this.floorReflection&&!baked)this.floorReflection.material.uniforms.strength.value=FLOOR_REFLECTION[themeName]??.12;
        if(this.materials.floor.map){this.materials.floor.map.anisotropy=Math.min(16,this.renderer.capabilities.getMaxAnisotropy());this.materials.floor.map.needsUpdate=true;}
        this.materials.floor.needsUpdate = true;
        this.materials.ceilingBeams.needsUpdate = true;
        this.materials.trim.needsUpdate = true;
      },

      /* -----------------------------------------------------------------------
         EVENT LISTENERS
         ----------------------------------------------------------------------- */
      setupEvents: function() {
        const self = this;

        window.addEventListener('resize', () => {
          // A reel keeps the renderer at video size; endReel resizes to the window afterwards.
          if(self.reelActive)return;
          self.camera.aspect = window.innerWidth / window.innerHeight;
          self.camera.updateProjectionMatrix();
          self.renderer.setSize(window.innerWidth, window.innerHeight);
          if(self.framedArtwork&&!self.artworkTween)applyArtworkView(self,artworkView(self,self.framedArtwork));
        });

        document.querySelectorAll('.theme-option').forEach(btn => {
          btn.addEventListener('click', () => {
            const theme = btn.dataset.theme;
            self.setTheme(theme);
          });
        });

        document.getElementById('btn-fullscreen').addEventListener('click', () => {
          if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
          } else {
            document.exitFullscreen().catch(() => {});
          }
        });

        document.getElementById('btn-close').addEventListener('click', () => {
          self.resetCamera();
        });

        window.addEventListener('keydown', (e) => {
          if (self.isInspectMode && e.key === 'Escape') {
            self.closeModal();
            return;
          }

          if(e.target.closest?.('dialog, #start-overlay'))return;
          const k = e.key.toLowerCase();
          const code = e.code;

          if (k === 'w' || k === 'ㅈ' || code === 'KeyW' || code === 'ArrowUp') self.keys.forward = true;
          if (k === 's' || k === 'ㄴ' || code === 'KeyS' || code === 'ArrowDown') self.keys.backward = true;
          if (k === 'a' || k === 'ㅁ' || code === 'KeyA' || code === 'ArrowLeft') self.keys.left = true;
          if (k === 'd' || k === 'ㅇ' || code === 'KeyD' || code === 'ArrowRight') self.keys.right = true;
        });

        window.addEventListener('keyup', (e) => {
          const k = e.key.toLowerCase();
          const code = e.code;

          if (k === 'w' || k === 'ㅈ' || code === 'KeyW' || code === 'ArrowUp') self.keys.forward = false;
          if (k === 's' || k === 'ㄴ' || code === 'KeyS' || code === 'ArrowDown') self.keys.backward = false;
          if (k === 'a' || k === 'ㅁ' || code === 'KeyA' || code === 'ArrowLeft') self.keys.left = false;
          if (k === 'd' || k === 'ㅇ' || code === 'KeyD' || code === 'ArrowRight') self.keys.right = false;
        });

        // Click on Artwork from Any Distance
        this.container.addEventListener('click', (e) => {
          if (self.isInspectMode) return;

          if (self.isPointerLocked) {
            self.raycaster.setFromCamera(new THREE.Vector2(0, 0), self.camera);
          } else {
            const rect = self.container.getBoundingClientRect();
            self.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            self.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            self.raycaster.setFromCamera(self.mouse, self.camera);
          }

          const hit = self.findTarget();
          if (hit?.art) {
            self.inspectArtwork(hit.art);
            return;
          }
          if (hit?.doc) {
            if (self.isPointerLocked) document.exitPointerLock?.();
            onDocument?.(hit.doc.id);
            return;
          }

          if (!self.isPointerLocked) {
            self.requestPointerLock();
          }
        });

        document.addEventListener('pointerlockchange', () => {
          self.isPointerLocked = (document.pointerLockElement === self.container);
          document.body.classList.toggle('pointer-locked', self.isPointerLocked);
        });

        window.addEventListener('mousemove', (e) => {
          if (self.isInspectMode) return;

          if (self.isPointerLocked) {
            const movementX = e.movementX || 0;
            const movementY = e.movementY || 0;

            self.player.yaw -= movementX * 0.0022;
            self.player.pitch -= movementY * 0.0022;
            self.player.pitch = Math.max(-Math.PI / 2.5, Math.min(Math.PI / 2.5, self.player.pitch));

            self.camera.rotation.set(self.player.pitch, self.player.yaw, 0, 'YXZ');

            self.checkArtworkTargeting(new THREE.Vector2(0, 0));
            return;
          }

          if (self.isDraggingMouse) {
            const dx = e.clientX - self.prevMousePos.x;
            const dy = e.clientY - self.prevMousePos.y;
            self.prevMousePos = { x: e.clientX, y: e.clientY };

            self.player.yaw -= dx * 0.0035;
            self.player.pitch -= dy * 0.0035;
            self.player.pitch = Math.max(-Math.PI / 2.5, Math.min(Math.PI / 2.5, self.player.pitch));

            self.camera.rotation.set(self.player.pitch, self.player.yaw, 0, 'YXZ');
          }

          const rect = self.container.getBoundingClientRect();
          self.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          self.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          self.checkArtworkTargeting(self.mouse);
        });

        this.container.addEventListener('mousedown', (e) => {
          if (!self.isPointerLocked && !self.isInspectMode) {
            self.isDraggingMouse = true;
            self.prevMousePos = { x: e.clientX, y: e.clientY };
          }
        });

        window.addEventListener('mouseup', () => {
          self.isDraggingMouse = false;
        });

        this.setupNavButtons();

        document.getElementById('modal-close-btn').addEventListener('click', () => self.closeModal());
        document.getElementById('modal-back-btn').addEventListener('click', () => self.closeModal());
        document.getElementById('art-modal').addEventListener('click', (e) => {
          if (e.target.id === 'art-modal') self.closeModal();
        });

        document.getElementById('btn-tour').addEventListener('click', () => self.startTour());
      },

      // What a click or hover at the raycaster lands on: a work (its data) or a button on the title wall.
      // Other things in the groups (lights, rails, shadows) are passed over; the nearest target wins.
      findTarget: function() {
        let best=null;
        for(const group of this.artworkObjects){
          for(const hit of this.raycaster.intersectObjects(group.children,true)){
            const data=hit.object.userData?.data,doc=hit.object.name==='title-wall'?buttonAt(hit.object.userData.buttons,hit.uv):null;
            if(!data&&!doc)continue;
            if(!best||hit.distance<best.distance)best={distance:hit.distance,art:data||null,doc:data?null:doc};
            break;
          }
        }
        return best;
      },

      checkArtworkTargeting: function(coords) {
        if (this.isInspectMode) {
          document.getElementById('hover-status-pill').classList.remove('show');
          document.getElementById('crosshair').classList.remove('targeting');
          return;
        }

        this.raycaster.setFromCamera(coords, this.camera);
        const hit = this.findTarget();
        const statusPill = document.getElementById('hover-status-pill');
        const statusText = document.getElementById('hover-status-text');
        const crosshair = document.getElementById('crosshair');

        if (hit) {
          const art = hit.art;
          statusText.innerText = art?t('room3d.hover',{title:art.titleEn || art.title,artist:art.artist}):hit.doc.label;
          statusPill.classList.add('show');
          crosshair.classList.add('targeting');
          this.container.style.cursor = 'pointer';
        } else {
          statusPill.classList.remove('show');
          crosshair.classList.remove('targeting');
          this.container.style.cursor = 'grab';
        }
      },

      setupNavButtons: function() {
        const self = this;
        const bindButton = (id, keyName) => {
          const btn = document.getElementById(id);
          const startPress = (e) => {
            e.preventDefault();
            self.keys[keyName] = true;
          };
          const endPress = () => {
            self.keys[keyName] = false;
          };

          btn.addEventListener('mousedown', startPress);
          btn.addEventListener('mouseup', endPress);
          btn.addEventListener('mouseleave', endPress);
          btn.addEventListener('touchstart', startPress, { passive: false });
          btn.addEventListener('touchend', endPress);
        };

        bindButton('nav-forward', 'forward');
        bindButton('nav-backward', 'backward');
        bindButton('nav-left', 'left');
        bindButton('nav-right', 'right');
      },

      requestPointerLock: function() {
        this.container.requestPointerLock = this.container.requestPointerLock || this.container.mozRequestPointerLock;
        if (this.container.requestPointerLock) {
          this.container.requestPointerLock();
        }
      },

      resetCamera: function() {
        this.closeModal();
        const entry = arrivalView(roomOf(gallerySettings),this.camera.aspect,this.camera.fov);
        const defaultPos = new THREE.Vector3(entry.position[0], this.player.height, entry.position[1]);
        new TWEEN.Tween(this.camera.position)
          .to(defaultPos, window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:1000)
          .easing(TWEEN.Easing.Cubic.Out)
          .onComplete(() => {
            this.player.position.copy(defaultPos);
            this.player.yaw = entry.yaw;
            this.player.pitch = 0;
            this.camera.rotation.set(0, entry.yaw, 0, 'YXZ');
          })
          .start();
      },

      startTour: function() {
        if (artworksData.length === 0) return;
        this.closeModal();
        this.isTourActive = true;
        this.tourIndex = 0;
        this.nextTourStop();
      },

      nextTourStop: function() {
        if (!this.isTourActive) return;
        const currentArt = artworksData[this.tourIndex];
        this.inspectArtwork(currentArt);
        this.tourIndex = (this.tourIndex + 1) % artworksData.length;
      },

      /* -----------------------------------------------------------------------
         ARTWORK UPLOAD & MANAGEMENT SYSTEM
         ----------------------------------------------------------------------- */
      showToast: function(msg) {
        const toast = document.getElementById('toast-msg');
        toast.innerText = msg;
        toast.classList.add('show');
        setTimeout(() => {
          toast.classList.remove('show');
        }, 3200);
      },

      /* -----------------------------------------------------------------------
         MAIN ANIMATION & PHYSICS LOOP
         ----------------------------------------------------------------------- */
      animate: function() {
        if(this.disposed)return;
        this.animationFrame=requestAnimationFrame(() => this.animate());

        const delta = Math.min(this.clock.getDelta(), 0.1);
        if(document.hidden||document.body.classList.contains('flipbook-open'))return; // Paused under a PDF.
        this.outdoorEnvironment?.update(this.clock.elapsedTime);
        TWEEN.update();

        if (!this.isInspectMode) {
          this.updatePlayerMovement(delta);
        }

        // While a reel records, the reel renders each frame itself and the room view pauses.
        if(this.reelActive)return;
        this.renderer.render(this.scene, this.camera);
      },

      updatePlayerMovement: function(delta) {
        const moveVector = new THREE.Vector3();

        if (this.keys.forward) moveVector.z -= 1;
        if (this.keys.backward) moveVector.z += 1;
        if (this.keys.left) moveVector.x -= 1;
        if (this.keys.right) moveVector.x += 1;

        if (moveVector.lengthSq() > 0) {
          moveVector.normalize();
          moveVector.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.player.yaw);

          this.player.position.x += moveVector.x * this.player.speed * delta;
          this.player.position.z += moveVector.z * this.player.speed * delta;

          // Wall Collision
          this.player.position.x = Math.max(this.player.bounds.minX, Math.min(this.player.bounds.maxX, this.player.position.x));
          this.player.position.z = Math.max(this.player.bounds.minZ, Math.min(this.player.bounds.maxZ, this.player.position.z));
          if (obstacles.length) { const [x, z] = resolveCollision([this.player.position.x, this.player.position.z], obstacles); this.player.position.x = x; this.player.position.z = z; }
        }

        this.camera.position.x = this.player.position.x;
        this.camera.position.y = this.player.height;
        this.camera.position.z = this.player.position.z;
      }
    };

// Public runtime adaptations: saved exhibition content, stable wall layout,
// touch input and native accessible artwork dialogs.
// Wall works are laid out by size; objects take their fixed floor spots.
GalleryApp.rebalanceArtworksOnWalls=function(){
 const placements=placeObjects(sourceWorks,gallerySettings.roomSize);obstacles=objectObstacles(placements);
 artworksData=[...layoutArtworks(sourceWorks,gallerySettings.roomSize),...placements.map(placement=>({...placement.art,placement}))];
};
GalleryApp.buildObjects=function(){
 const loader=THREE.GLTFLoader?new THREE.GLTFLoader():null,preset=lightingPreset(environmentOptions(gallerySettings).lighting,gallerySettings.outdoor),spot=preset.objectSpot,pool=preset.pool?lightPoolTexture():null;
 for(const art of artworksData.filter(item=>item.placement)){
  const group=buildObjectGroup(THREE,art.placement,{loader,photoTexture:()=>TextureGenerator.createArtworkTexture(art),onReady:()=>reelAssets.set(art.id,'ready'),onError:()=>{reelAssets.set(art.id,'error');this.showToast(t('room3d.modelFailed',{title:art.titleEn&&lang()==='en'?art.titleEn:art.title}));}});
  this.scene.add(group);this.artworkObjects.push(group);
  const [x,z]=art.placement.position,light=new THREE.SpotLight(spot.color,spot.intensity,9,spot.angle,spot.penumbra,1.2),target=new THREE.Object3D();
  // 다크 뮤지엄 lights the work from the front and above, like a gallery track light, so its face is lit.
  const ahead=preset.pool?1.2:0,yaw=art.placement.spot?.yaw??0;
  light.position.set(x+Math.sin(yaw)*ahead,4,z+Math.cos(yaw)*ahead);target.position.set(x,preset.pool?art.heightCm/200:0,z);this.scene.add(target);light.target=target;light.castShadow=QUALITY[quality].shadows;this.scene.add(light);this.spotlights.push(light);
  if(pool)this.scene.add(lightPool(art.placement,pool));
 }
};
// 다크 뮤지엄: a soft warm pool on the floor and a faint beam above each floor object. Both are
// additive, unlit planes/cones, so they cost no lights or shadow maps.
function lightPoolTexture(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d'),glow=ctx.createRadialGradient(128,128,0,128,128,128);
 glow.addColorStop(0,'rgba(255,217,168,.55)');glow.addColorStop(.45,'rgba(255,217,168,.22)');glow.addColorStop(1,'rgba(255,217,168,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,256,256);
 const texture=new THREE.CanvasTexture(canvas);texture.encoding=THREE.sRGBEncoding;return texture;
}
function lightPool(placement,texture){
 const group=new THREE.Group(),[x,z]=placement.position,radius=Math.max(placement.span,placement.art.depthCm/100)/2+.7;
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(radius*2,radius*2),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));
 floor.rotation.x=-Math.PI/2;floor.position.set(x,.006,z);floor.name='light-pool';group.add(floor);
 const beam=new THREE.Mesh(new THREE.CylinderGeometry(.06,radius*.8,4,32,1,true),new THREE.MeshBasicMaterial({color:0xffd9a8,transparent:true,opacity:.035,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false}));
 beam.position.set(x,2,z);beam.name='light-pool';group.add(beam);return group;
}
function artworkView(app,art){
 const height=window.innerHeight,headerBottom=document.querySelector('.top-header').getBoundingClientRect().bottom;
 const tourTop=app.isTourActive?document.getElementById('tour-bar').getBoundingClientRect().top:height;
 const verticalSpace=Math.max(.2,Math.min(.86,1-2*(Math.max(headerBottom,height-tourTop)+12)/height));
 const fit={aspect:app.camera.aspect,fov:app.walkFov,verticalSpace};
 if(art.placement){
  const view=objectViewpoint(art.placement);
  const center=new THREE.Vector3(...view.lookAt);
  const position=new THREE.Vector3(view.position[0],app.player.height,view.position[1]);
  const distance=position.distanceTo(center);
  const bounds={width:Math.hypot(art.placement.span,art.depthCm/100),height:art.heightCm/100,depth:art.depthCm/200};
  const {fov}=artworkFraming({...fit,...bounds,preferredDistance:distance,maxDistance:distance});
  return {position,center,fov};
 }
 const center=new THREE.Vector3(...art.position);
 const mount=artworkMount(art.frameStyle,art.canvasThickness,art.mat),bounds=app.player.bounds;
 const normal=new THREE.Vector3(0,0,1).applyAxisAngle(new THREE.Vector3(0,1,0),art.rotation[1]);
 const maxDistance=art.wall==='front'?bounds.maxX-center.x:art.wall==='left'?center.z-bounds.minZ:bounds.maxZ-center.z;
 const {distance,fov}=artworkFraming({...fit,width:art.size[0]+mount.border,height:art.size[1]+mount.border,depth:mount.depth,preferredDistance:Math.max(2,art.size[0]*1.15),maxDistance});
 return {position:center.clone().addScaledVector(normal,distance),center,fov};
}
function applyArtworkView(app,{position,center,fov}){
 app.camera.position.copy(position);
 app.camera.fov=fov;
 app.camera.updateProjectionMatrix();
 app.camera.rotation.reorder('YXZ');
 app.camera.lookAt(center);
 app.player.position.copy(position);
 app.player.yaw=app.camera.rotation.y;
 app.player.pitch=app.camera.rotation.x;
}
GalleryApp.inspectArtwork=function(art){
 this.artworkTween?.stop();
 this.isInspectMode=true;
 this.framedArtwork=art;
 const {position,center,fov}=artworkView(this,art);
 this.camera.fov=fov;
 this.camera.updateProjectionMatrix();
 this.artworkTween=new TWEEN.Tween(this.camera.position)
  .to(position,matchMedia('(prefers-reduced-motion: reduce)').matches?0:1200).easing(TWEEN.Easing.Cubic.Out)
  .onUpdate(()=>this.camera.lookAt(center)).onComplete(()=>{
   this.artworkTween=null;
   applyArtworkView(this,artworkView(this,art));
   this.openModal(art);
  }).start();
};
GalleryApp.requestPointerLock=function(){};
GalleryApp.buildSunbeams=function(){}; // Daylight and real window shadows replace a luminous overlay plane.
GalleryApp.buildOutdoorGarden=function(){this.outdoorEnvironment=buildOutdoor(THREE,this.scene,this.renderer,()=>TextureGenerator.createPhotorealisticForestTexture(),{leafCount:QUALITY[quality].leaves,offsetX:roomOf(gallerySettings).w/2-8});};
// The wall label's text at 2:1, white paper with dark type, readable from viewing distance.
TextureGenerator.createPlaqueTexture=function(art){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
 const context=canvas.getContext('2d');context.fillStyle='#ffffff';context.fillRect(0,0,1024,512);context.fillStyle='#19211e';
 context.font='600 64px Noto Sans KR';context.fillText(art.title,48,96,928);
 context.font='42px Noto Sans KR';
 const lines=[art.artist,[art.year,art.medium].filter(Boolean).join(' · '),art.dimensions,...(gallerySettings.showPrices&&art.price?[priceText(art.price)]:[])].filter(Boolean);
 lines.slice(0,4).forEach((line,index)=>context.fillText(line,48,190+index*80,928));
 const badge=saleBadge(art.saleStatus);
 if(badge){context.fillStyle=badge.color;if(badge.dot){context.beginPath();context.arc(964,72,26,0,Math.PI*2);context.fill();}context.font='500 34px Noto Sans KR';context.textAlign='right';context.fillText(badge.label,badge.dot?920:976,84);context.textAlign='left';}
 const texture=new THREE.CanvasTexture(canvas);texture.encoding=THREE.sRGBEncoding;return texture;
};
// Guided tour: stand in front of each work without a dialog; details open on request.
let tour=createTour([]),tourDetail=false;
const tourBar=document.getElementById('tour-bar');
function showTourStop(stop){
 if(!stop)return endTour();
 const art=artworksData.find(work=>work.id===stop.id);
 document.getElementById('tour-progress').textContent=`${stop.index} / ${stop.total}`;
 document.getElementById('tour-title').textContent=[art.title,art.artist].filter(Boolean).join(' · ');
 document.getElementById('tour-prev').disabled=stop.index===1;
 document.getElementById('tour-forward').textContent=stop.index===stop.total?t('tour.finish'):t('tour.next');
 tourBar.hidden=false;GalleryApp.inspectArtwork(art);
}
function endTour(){
 const focusInside=tourBar.contains(document.activeElement)||document.getElementById('art-modal').open;
 tour.stop();GalleryApp.isTourActive=false;tourBar.hidden=true;GalleryApp.closeModal();
 if(focusInside)document.getElementById('btn-menu').focus();
}
GalleryApp.startTour=function(){
 if(!artworksData.length)return;
 this.closeModal();tour=createTour(artworksData.map(art=>art.id));
 this.isTourActive=true;showTourStop(tour.start());
 document.getElementById('tour-detail').focus();
};
GalleryApp.nextTourStop=function(){if(this.isTourActive)showTourStop(tour.next());};
// Round works: a disc cropped from the image centre, with a canvas edge or paper only.
// Free-form works: the transparent PNG itself, its alpha shaping both surface and shadow.
GalleryApp.buildShapedArtwork=function(group,art,index,texture,w,h,depth,sideMaterial){
 const tag=mesh=>{mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData={isArtwork:true,data:art,index};group.add(mesh);return mesh;};
 if(art.shape==='circle'){
  texture.userData??={};texture.userData.onReady=loaded=>{const ratio=loaded.image.width/loaded.image.height;if(ratio>1){loaded.repeat.set(1/ratio,1);loaded.offset.set((1-1/ratio)/2,0);}else{loaded.repeat.set(1,ratio);loaded.offset.set(0,(1-ratio)/2);}loaded.needsUpdate=true;};
  if(texture.image?.width)texture.userData.onReady(texture);
  if(art.frameStyle==='canvas'){const side=tag(new THREE.Mesh(new THREE.CylinderGeometry(w/2,w/2,depth,72),new THREE.MeshStandardMaterial({color:art.canvasEdge==='black'?0x171917:0xd9cdb6,roughness:1})));side.rotation.x=Math.PI/2;side.position.z=depth/2;}
  const face=tag(new THREE.Mesh(new THREE.CircleGeometry(w/2,72),new THREE.MeshBasicMaterial({map:texture,toneMapped:false})));face.position.z=depth+0.002;
  return;
 }
 const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.5,toneMapped:false,side:THREE.DoubleSide});
 const face=tag(new THREE.Mesh(new THREE.PlaneGeometry(w,h),material));face.position.z=0.01;
 face.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:texture,alphaTest:.5});
};
GalleryApp.openModal=function(art){
 if(this.isTourActive&&!tourDetail)return;
 tourDetail=false;
 openArtworkDetails(art,gallerySettings,{inTour:this.isTourActive});
};
GalleryApp.closeModal=function(){
 closeArtworkDetails();
 this.isInspectMode=this.isTourActive;
 if(!this.isTourActive){
  this.artworkTween?.stop();
  this.artworkTween=null;
  this.framedArtwork=null;
  this.camera.fov=this.walkFov;
  this.camera.updateProjectionMatrix();
 }
 this.camera.rotation.set(this.player.pitch,this.player.yaw,0,'YXZ');
};
GalleryApp.goToWall=function(view){
 if(this.isTourActive)endTour();this.closeModal();
 const target=new THREE.Vector3(view.position[0],this.player.height,view.position[1]);
 new TWEEN.Tween(this.camera.position).to(target,matchMedia('(prefers-reduced-motion: reduce)').matches?0:900).easing(TWEEN.Easing.Cubic.Out)
  .onComplete(()=>{this.player.position.copy(target);}).start();
 this.player.yaw=view.yaw;this.player.pitch=0;this.camera.rotation.set(0,view.yaw,0,'YXZ');
};
// If the first three seconds after entry average under 40fps, step down one quality level.
function watchFrameRate(){
 let frames=0;const start=performance.now();
 const tick=()=>{if(GalleryApp.disposed)return;frames++;if(performance.now()-start<3000)return requestAnimationFrame(tick);
  if(document.hidden||frames/3>=40||quality==='low')return;
  quality=downgrade(quality);const level=QUALITY[quality];
  if(GalleryApp.floorReflection)GalleryApp.floorReflection.userData.enabled=false,GalleryApp.floorReflection.visible=false;
  GalleryApp.renderer.setPixelRatio(Math.min(window.devicePixelRatio,level.pixelRatio));
  if(!level.shadows&&GalleryApp.renderer.shadowMap.enabled){GalleryApp.renderer.shadowMap.enabled=false;GalleryApp.scene.traverse(object=>{for(const material of [object.material].flat().filter(Boolean))material.needsUpdate=true;});}
 };
 requestAnimationFrame(tick);
}
export function mountRoom(settings,works,{onDocument:openDocument}={}){
 onDocument=openDocument;
 layoutArtworks(works,settings.roomSize);placeObjects(works,settings.roomSize); // Validate placement before allocating the scene.
 gallerySettings=settings;quality=deviceQuality();
 { // Arrival and walkable area follow the chosen room size.
  const room=roomOf(settings),entry=arrivalView(room,GalleryApp.camera?.aspect||window.innerWidth/window.innerHeight,GalleryApp.camera?.fov||50);
  GalleryApp.player.bounds=playerBounds(room);GalleryApp.player.position.set(entry.position[0],GalleryApp.player.height,entry.position[1]);GalleryApp.player.yaw=entry.yaw;
 }
 reelAssets=new Map(works.map(work=>[work.id,work.kind==='object'?'loading':work.image.state||'loading']));
 artworkTextures=new Map();
 artworksData=sourceWorks=works.map(work=>({...work,frameStyle:work.frame,dimensions:viewingDimensions(work)}));
 GalleryApp.init();
 GalleryApp.walkFov=GalleryApp.camera.fov;
 bindTouchLook(GalleryApp.container,GalleryApp);
 const release=()=>{for(const key of Object.keys(GalleryApp.keys))GalleryApp.keys[key]=false;};
 window.addEventListener('blur',release);document.addEventListener('visibilitychange',release);
 for(const button of document.querySelectorAll('.nav-btn'))button.addEventListener('pointerleave',release);
 document.getElementById('art-modal').addEventListener('cancel',event=>{event.preventDefault();GalleryApp.closeModal();});
 document.getElementById('tour-next').onclick=()=>{GalleryApp.closeModal();GalleryApp.nextTourStop();};
 document.getElementById('tour-stop').onclick=endTour;
 document.getElementById('tour-end').onclick=endTour;
 document.getElementById('tour-forward').onclick=()=>GalleryApp.nextTourStop();
 document.getElementById('tour-prev').onclick=()=>{if(GalleryApp.isTourActive)showTourStop(tour.prev());};
 document.getElementById('tour-detail').onclick=()=>{const stop=tour.current();if(!stop)return;tourDetail=true;GalleryApp.openModal(artworksData.find(art=>art.id===stop.id));};
 document.getElementById('btn-close').addEventListener('click',()=>{if(GalleryApp.isTourActive)endTour();});
 const hud=mountHud();
 let entered=false;
 function enter(guided){
  document.body.classList.add('hud-entered');
  hud.wake();
  if(!entered){entered=true;watchFrameRate();}
  if(guided)GalleryApp.startTour();
  else if(GalleryApp.isTourActive)endTour();
 }
 function updateArtworkImage(art){
  if(art.kind!=='object')reelAssets.set(art.id,art.image.state);
  const texture=artworkTextures.get(art.id);
  if(!texture||!art.image.element)return;
  texture.image=art.image.element;
  texture.needsUpdate=true;
  for(const edge of texture.userData?.edgeMaps||[]){edge.image=texture.image;edge.needsUpdate=true;}
  texture.userData?.onReady?.(texture);
 }
 const stop=()=>{GalleryApp.disposed=true;GalleryApp.floorReflection?.userData.dispose();cancelAnimationFrame(GalleryApp.animationFrame);TWEEN.removeAll();GalleryApp.outdoorEnvironment?.dispose();GalleryApp.scene.traverse(object=>{object.geometry?.dispose();for(const material of [object.material].flat().filter(Boolean)){for(const texture of new Set([material.map,material.bumpMap,material.emissiveMap].filter(Boolean)))texture.dispose();material.dispose();}});GalleryApp.renderer.dispose();};
 // Back/forward cache retains the live room; dispose only when leaving for good.
 window.addEventListener('pagehide',event=>{if(!event.persisted)stop();});
 for(const button of document.querySelectorAll('[data-wall]'))button.addEventListener('click',()=>{const view=wallViewpoint(button.dataset.wall,roomOf(gallerySettings));if(view)GalleryApp.goToWall(view);});
 const captureView=view=>{
  const renderer=GalleryApp.renderer, camera=GalleryApp.camera.clone();
  camera.position.set(view.position[0],GalleryApp.player.height,view.position[1]);camera.rotation.set(0,view.yaw,0,'YXZ');camera.aspect=1200/630;camera.updateProjectionMatrix();
  const size=renderer.getSize(new THREE.Vector2()),ratio=renderer.getPixelRatio();
  const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=630;
  try{renderer.setPixelRatio(1);renderer.setSize(1200,630,false);renderer.render(GalleryApp.scene,camera);canvas.getContext('2d').drawImage(renderer.domElement,0,0);}
  finally{renderer.setPixelRatio(ratio);renderer.setSize(size.x,size.y,false);renderer.render(GalleryApp.scene,GalleryApp.camera);}
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error(t('vg.captureFailed'))),'image/jpeg',0.9));
 };
 const captureEntry=()=>captureView(entryView(roomOf(gallerySettings)));
 const captureWall=wall=>{if(!['left','right'].includes(wall))throw new Error('Invalid wall');return captureView(wallViewpoint(wall,roomOf(gallerySettings)));};
 const reelInfo=()=>({works:artworksData.map(art=>({id:art.id,title:art.title,artist:art.artist,year:art.year,medium:art.medium,wall:art.wall,kind:art.kind,position:art.position,size:art.size,placement:art.placement})),room:roomOf(gallerySettings),assets:Object.fromEntries(reelAssets)});
 // Reels resize the renderer once to the video size for the whole take (resizing per frame stalls
 // the GPU and drops frames), render only the reel camera, then restore the room view.
 let reel=null;
 const beginReel=(width,height)=>{
  const renderer=GalleryApp.renderer;if(reel)endReel();
  reel={ratio:renderer.getPixelRatio(),camera:GalleryApp.camera.clone(),width,height};reel.fov=reel.camera.fov;reel.camera.aspect=width/height;reel.camera.updateProjectionMatrix();
  GalleryApp.reelActive=true;renderer.setPixelRatio(1);renderer.setSize(width,height,false);
 };
 const endReel=()=>{
  if(!reel)return;const renderer=GalleryApp.renderer;renderer.setPixelRatio(reel.ratio);reel=null;GalleryApp.reelActive=false;
  renderer.setSize(window.innerWidth,window.innerHeight);GalleryApp.camera.aspect=window.innerWidth/window.innerHeight;GalleryApp.camera.updateProjectionMatrix();renderer.render(GalleryApp.scene,GalleryApp.camera);
 };
 // `rect` ({x,y,w,h}) draws the view into one panel of the frame: the camera takes the panel's
 // aspect, renders at the frame size and is scaled into the panel. `view.roll` tilts the horizon.
 const renderReelFrame=(canvas,view,rect=null)=>{
  const single=!reel||reel.width!==canvas.width||reel.height!==canvas.height;if(single)beginReel(canvas.width,canvas.height);
  try{
   const fov=view.fov??reel.fov,aspect=rect?rect.w/rect.h:canvas.width/canvas.height;
   if(reel.camera.fov!==fov||reel.camera.aspect!==aspect){reel.camera.fov=fov;reel.camera.aspect=aspect;reel.camera.updateProjectionMatrix();}
   reel.camera.position.set(...view.position);reel.camera.lookAt(...view.target);if(view.roll)reel.camera.rotateZ(view.roll);
   GalleryApp.renderer.render(GalleryApp.scene,reel.camera);
   const ctx=canvas.getContext('2d');if(rect)ctx.drawImage(GalleryApp.renderer.domElement,0,0,canvas.width,canvas.height,rect.x,rect.y,rect.w,rect.h);else ctx.drawImage(GalleryApp.renderer.domElement,0,0,canvas.width,canvas.height);
  }
  finally{if(single)endReel();}
 };
 // The artwork lights for a reel: `level` 0 to 1 switches them on in order of distance from the
 // entrance (spotlights and the baked or floor light pools alike); null restores them all.
 let reelLightList=null;
 const reelLights=level=>{
  if(level==null){reelLightList?.forEach(item=>item.set(1));reelLightList=null;return;}
  if(!reelLightList){
   const [ex,ez]=entryView(roomOf(gallerySettings)).position,list=[],spot=new THREE.Vector3();
   for(const light of GalleryApp.spotlights){const base=light.intensity;light.getWorldPosition(spot);list.push({at:Math.hypot(spot.x-ex,spot.z-ez),set:k=>{light.intensity=base*k;}});}
   GalleryApp.scene.traverse(node=>{if(node.name!=='light-pool'||!node.material?.color)return;const base=node.material.color.clone();node.getWorldPosition(spot);list.push({at:Math.hypot(spot.x-ex,spot.z-ez),set:k=>{node.material.color.copy(base).multiplyScalar(k);}});});
   reelLightList=list.sort((a,b)=>a.at-b.at);
  }
  const count=reelLightList.length;reelLightList.forEach((item,i)=>item.set(level>=(i+1)/count-1e-9?1:0));
 };
 return {enter,updateArtworkImage,captureEntry,captureWall,reelInfo,beginReel,renderReelFrame,endReel,reelLights,applyLook:({theme,wallColor})=>{GalleryApp.setTheme(theme);GalleryApp.materials.walls.color.set(wallColor);},close:()=>GalleryApp.closeModal(),inspect:id=>{const art=artworksData.find(work=>work.id===id);if(art){document.getElementById('start-overlay').classList.add('hidden');GalleryApp.inspectArtwork(art);}},stop};
}
