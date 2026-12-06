import {titleSpot} from './virtual-details.js';
import {ROOMS} from './virtual-model.js';
// Shareable positions in the virtual room: #art-{id} opens in front of a work, and wall
// shortcuts stand inside the walkable bounds facing each wall.
export const hashFor=id=>`#art-${encodeURIComponent(id)}`;
export function artFromHash(hash,ids){
 const match=/^#art-(.+)$/.exec(hash||'');if(!match)return null;
 let id;try{id=decodeURIComponent(match[1]);}catch{return null;}
 return ids.includes(id)?id:null;
}
// Viewpoints scale with the room: arrival stands 4.2m from the front wall, shortcuts sit
// within the walkable bounds facing each wall.
export const WALL_VIEWS={front:{yaw:Math.PI/2},left:{yaw:Math.PI},right:{yaw:0}};
export const playerBounds=room=>({minX:-room.w/2+1,maxX:room.w/2-1.2,minZ:-room.d/2+1,maxZ:room.d/2-1});
export function wallViewpoint(wall,room=ROOMS.large){
 if(!Object.hasOwn(WALL_VIEWS,wall))return null;
 const position=wall==='front'?[-room.w/2+room.w*.4,0]:[0,wall==='left'?.5:-.5];
 return {...WALL_VIEWS[wall],position};
}
export const entryView=room=>({position:[-room.w/2+4.2,0],yaw:Math.PI/2});
// Where visitors arrive: just inside the entrance, in the corner where the window line meets the left
// wall, looking diagonally into the room. The title wall (artist and exhibition title, at the window end
// of the right-hand wall) sits at the right edge of the screen and the rest of the room opens to its
// left. `aspect` is the screen's width / height and `fov` the camera's vertical angle, so the title
// keeps its place on a phone held upright as on a wide monitor.
export const ARRIVAL_EDGE=.82;
export function arrivalView(room,aspect=16/9,fov=50){
 const spot=titleSpot(room);if(!spot)return entryView(room);
 const position=[room.w/2-1.6,room.d/2-1.4],edge=[spot.x+spot.width/2,spot.z];
 const bearing=Math.atan2(position[0]-edge[0],position[1]-edge[1]);
 const half=Math.atan(Math.tan(fov*Math.PI/360)*aspect),offset=Math.atan(ARRIVAL_EDGE*Math.tan(half));
 return {position,yaw:bearing+offset};
}
