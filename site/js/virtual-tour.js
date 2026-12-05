// Guided tour order for the virtual room: one artwork at a time, ending after the last.
export function createTour(ids){
 let index=-1;
 const at=()=>index<0||index>=ids.length?null:{id:ids[index],index:index+1,total:ids.length};
 return {
  start(){index=ids.length?0:-1;return at();},
  next(){if(index<0)return null;index++;if(index>=ids.length)index=-1;return at();},
  prev(){if(index>0)index--;return at();},
  current:at,
  stop(){index=-1;}
 };
}

// Three's field of view is vertical. Fit the full artwork within both axes and
// widen the lens when there is no more room to step back.
export function artworkFraming({width,height,aspect,fov,verticalSpace=0.86,preferredDistance,maxDistance=Infinity,depth=0}){
 const tangent=Math.tan(fov*Math.PI/360);
 const requiredTangentDistance=Math.max(width/(2*aspect*.86),height/(2*verticalSpace));
 const distance=Math.min(maxDistance,Math.max(preferredDistance,depth+requiredTangentDistance/tangent));
 const fitFov=2*Math.atan(requiredTangentDistance/Math.max(.1,distance-depth))*180/Math.PI;
 return {distance,fov:Math.max(fov,fitFov)};
}
