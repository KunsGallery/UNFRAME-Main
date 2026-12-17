import assert from 'node:assert/strict';
import test from 'node:test';
import endpoint,{publicPlaylists} from '../netlify/edge-functions/up-playlists.js';
import {matchingPlaylists} from '../js/up-picker.js';

const editorial={id:'JWhDJW7furOExgoMma7W',title:'All I Want For Christmas Is Art'};
const publicRow={...editorial,status:'published',isPublished:true,trackIds:['track']};
const track={id:'track',audioUrl:'https://audio.example/song.mp3'};

test('UP picker only shows explicitly published editorial playlists with playable public tracks',async()=>{
 const result=await publicPlaylists(async(url,options)=>{
  assert.equal(url,'https://up.unframe.kr/api/catalog');
  assert.equal(options.redirect,'error');
  assert.equal(options.headers,undefined);
  return Response.json({
   tracks:[track,{...track,id:'hidden-track',isHidden:true},{...track,id:'draft-track',status:'draft'}],
   playlists:[
    {...publicRow,description:'not exposed',members:['not exposed']},publicRow,
    {...publicRow,id:'draft',status:'draft'},{...publicRow,id:'missing-status',status:undefined},
    {...publicRow,id:'missing-flag',isPublished:undefined},{...publicRow,id:'off',isPublished:false},
    {...publicRow,id:'hidden',isHidden:true},{...publicRow,id:'inactive',isActive:false},
    {...publicRow,id:'private',visibility:'private'},{...publicRow,id:'unlisted',visibility:'unlisted'},
    {...publicRow,id:'undiscoverable',discoverable:false},{...publicRow,id:'playlist/escape'},
    {...publicRow,id:'empty',trackIds:[]},{...publicRow,id:'unplayable',trackIds:['hidden-track','draft-track']},
   ],
   gatheringPlaylists:[{...publicRow,id:'gathering'}],sharedPlaylists:[{...publicRow,id:'personal'}]
  });
 });
 assert.deepEqual(result,[editorial]);
 assert.equal((await endpoint({method:'POST'})).status,405);
});

test('UP playlist title search and empty or unavailable catalog',async()=>{
 const shows=[editorial,{id:'show-2',title:'한국어 전시'}];
 assert.deepEqual(matchingPlaylists(shows,'chrisTmas'),[editorial]);
 assert.deepEqual(matchingPlaylists(shows,'한국어전시'.normalize('NFD')),[shows[1]]);
 assert.deepEqual(matchingPlaylists(shows,'absent'),[]);
 assert.deepEqual(matchingPlaylists(shows,''),shows);
 assert.deepEqual(await publicPlaylists(async()=>Response.json({tracks:[],playlists:[]})),[]);
 await assert.rejects(publicPlaylists(async()=>Response.json({playlists:[]})));
 await assert.rejects(publicPlaylists(async()=>new Response(null,{status:503})));
});
