import {draw,DEFS} from '../../src/art/characters.ts';
import fs from 'fs';
const INK='#1a1022';
const P=(d:string,f='none',m='')=>`<path d="${d}" fill="${f}" ${m}/>`;
const E=(x:number,y:number,rx:number,ry:number,f:string,m='')=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" ${m}/>`;
const NO='stroke="none"', W=(n:number)=>`stroke-width="${n}"`;
const mir=(g:string)=>g+`<g transform="matrix(-1 0 0 1 400 0)">${g}</g>`;
const limb=(d:string,c:string,w=30)=>P(d,'none',W(w+12))+P(d,'none',`stroke="${c}" stroke-width="${w}"`);
const star=(x:number,y:number,r:number,f:string,m=NO,rot=0)=>`<g transform="translate(${x} ${y}) rotate(${rot})">`+P(Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.48:r;return(i?'L':'M')+(q*Math.cos(a)).toFixed(1)+' '+(q*Math.sin(a)).toFixed(1)}).join('')+'z',f,m)+'</g>';
const heart=(x:number,y:number,s:number,f:string,w=5)=>`<path transform="translate(${x} ${y}) scale(${s})" d="M0 9C-14-2-11-13-4-12C-1-12 0-8 0-7C0-8 1-12 4-12C11-13 14-2 0 9z" fill="${f}" stroke-width="${w/s}"/>`;
const stitch=(d:string,c='#fff')=>P(d,'none',`stroke="${c}" stroke-width="3" stroke-dasharray="7 8" opacity=".75"`);

const HOOD='M200 58C292 58 322 128 320 206C318 268 288 306 200 308C112 306 82 268 80 206C78 128 108 58 200 58z';
const BROW='M80 212C76 126 108 58 200 58S324 126 320 212C304 208 294 200 284 190C262 206 232 206 200 202C168 206 138 206 116 190C106 200 96 208 80 212z';
const CAPE='M200 292C150 294 108 322 90 376C82 404 78 428 74 452q16 10 28-4q14 14 28 0q12 12 26-2C158 396 172 336 200 306z';
const RAG='M200 292C150 294 108 322 90 376C82 404 78 424 68 456l22-8l6 16l18-18l12 16l12-18l14 10C158 396 172 336 200 306z';

interface Eye{c:string;ang?:boolean;r?:number}
const felt=(x:number,y:number,e:Eye)=>{const r=e.r??19;return E(x,y,r,r*1.05,'#fff')+E(x,y+2,r*.66,r*.72,e.c,NO)+E(x,y+2,r*.34,r*.42,INK,NO)+E(x-r*.3,y-r*.3,r*.2,r*.2,'#fff',NO)};
const eyes=(e:Eye,fur:string,y=138,gap=48)=>felt(200-gap,y,e)+felt(200+gap,y,e)+(e.ang?mir(P(`M${200-gap-28} ${y-26}h56v22l-56-14z`,fur,NO)+P(`M${200-gap-24} ${y-19}l46 14`,'none',W(6))):'');
const fang=(x:number,y=199)=>P(`M${x-10} ${y}l10 22l10-22z`,'#fff',W(5));

interface Who{skin:string;blush:string;hair:string;fringe:string;face:string}
const pe=(k:string)=>k==='dot'?mir(E(168,244,9,13,INK,NO)+E(165,239,4,4.6,'#fff',NO)).replace(/cx="165"/g,'cx="165"')
 :k==='happy'?mir(P('M156 248q12-15 24 0','none',W(6)))
 :k==='fierce'?mir(E(168,246,10,12,INK,NO)+E(172,242,4,4,'#fff',NO)+P('M150 226l32 11','none',W(7)))
 :k==='side'?mir('')+E(168,246,13,12,'#fff',W(5))+E(232,246,13,12,'#fff',W(5))+E(174,247,6,7,INK,NO)+E(238,247,6,7,INK,NO)
 :E(168,245,9,13,INK,NO)+E(165,240,4,4.6,'#fff',NO)+P('M220 248q12-13 24 0','none',W(6));
const pm=(k:string)=>k==='roar'?P('M174 264q26-9 52 0q-2 32-26 32t-26-32z','#7a1626',W(5))+P('M186 288q14-12 28 0q-6 8-14 8t-14-8z','#ff7f92',NO)+P('M182 263h36l-2 7h-32z','#fff',NO)
 :k==='grin'?P('M174 266q26 8 52 0q-3 24-26 24t-26-24z','#7a1626',W(5))+P('M181 269q19 5 38 0l-2 6q-17 4-34 0z','#fff',NO)
 :k==='wave'?P('M178 274q6-8 11 0t11 0t11 0t11 0','none',W(5))
 :k==='tongue'?P('M178 268q22 16 44 0','none',W(5))+P('M203 275q0 17 9 16t7-20','#ff7f92',W(4))
 :P('M182 270q18 16 36 0','none',W(5));

interface C{id:string;name:string;job:string;as:string;bg:string;bg2:string;cape:string;lin:string;hood:string;shirt:string;pants:string;who:Who;eyes:string;mouth:string;top?:string;back?:string;brow:string;edge?:string;clasp:string;arms:string;capeX?:string;rag?:boolean;k?:number;over?:string;line:string}
const hands=(s:string,c:string)=>mir(limb('M142 352C120 344 102 326 92 306',s)+E(88,290,21,23,c));
const paws=(s:string,c:string,pad:string)=>mir(limb('M142 352C116 346 90 330 76 310',s)+E(68,288,27,28,c)+E(68,294,11,9,pad,NO)+[[53,279],[67,273],[82,279]].map(([x,y])=>E(x,y,5,6,pad,NO)).join('')+P('M48 267l-2-15l12 9M62 260l5-14l8 14M80 263l11-10l0 16','#fff',W(4)));
const hug=(s:string)=>mir(limb('M140 346C140 372 152 384 168 388',s));
const grip=(c:string,x=170,y=390)=>mir(E(x,y,17,16,c));
const down=(s:string,c:string)=>limb('M142 346C126 362 118 376 116 390',s)+E(114,404,18,18,c);
const ears=(c:string,i:string)=>mir(P('M92 132C74 92 72 48 82 14c34 14 66 42 82 74z',c)+P('M100 100C92 78 91 58 95 42c16 10 30 24 38 40z',i,NO));

const list:C[]=[
{id:'werewolf',name:'Bram the baker',job:'Usually up at four making rolls.',as:'Werewolf',line:'Wool poncho, felt fangs, oven-mitt paws',bg:'#e8323f',bg2:'#ff7a70',cape:'#74849c',lin:'#4e5c74',hood:'#74849c',shirt:'#fff3d6',pants:'#8a4a22',
 who:{skin:'#f2b084',blush:'#ff7d6e',hair:'#a5431c',fringe:'M124 214q22 26 46 0q14 20 34 2q22 16 38-4q18 14 34 0v-30h-152z',face:P('M150 276q12 24 50 26q38-2 50-26q8 34-50 38q-58-4-50-38z','#a5431c',W(5))},eyes:'fierce',mouth:'roar',rag:true,
 back:P('M280 420c60 26 98-10 86-74c-12 18-26 22-40 18c6 24-14 40-46 32z','#74849c')+P('M366 346c-12 18-26 22-40 18q2 10-2 17q32 4 42-35z','#c9d2de',NO),
 top:ears('#74849c','#d98a9c')+P('M164 66l4-36l22 20l12-32l14 32l22-18l0 36z','#74849c'),
 brow:P('M152 182c0-20 22-28 48-28s48 8 48 28c0 14-22 20-48 20s-48-6-48-20z','#c9d2de')+E(200,166,17,12,INK,NO)+E(195,162,5,3,'#fff',NO),
 edge:fang(150,200)+fang(250,200)+fang(176,202)+fang(224,202),clasp:E(200,316,17,17,'#ffc928')+P('M206 304a13 13 0 1 0 4 20a11 11 0 0 1-4-20z','#fff',NO),arms:paws('#fff3d6','#74849c','#d98a9c')},
{id:'cub',name:'Tilly, age six',job:'Will not be taking it off for bed.',as:'Wolf Cub',line:'Fleece poncho, two sizes too big',bg:'#7a55e0',bg2:'#b79dff',cape:'#a9a3b8',lin:'#7d7691',hood:'#a9a3b8',shirt:'#ff8fc4',pants:'#2f55e8',k:.9,
 who:{skin:'#8a5433',blush:'#d9544a',hair:'#2b1812',fringe:'M124 212q18 18 38 2q18 14 38 0q20 14 38 0q20 16 38-2v-30h-152z',face:''},eyes:'happy',mouth:'grin',
 back:P('M276 424c44 14 74-6 66-46c-14 12-32 10-46 2z','#a9a3b8'),
 top:ears('#a9a3b8','#ff9bb5')+P('M172 64l6-34l20 20l18-26l8 40z','#a9a3b8'),
 brow:E(200,178,34,20,'#f1ecf7')+E(200,167,11,8,INK,NO)+mir(E(116,172,13,8,'#ff6f95',NO)),
 edge:fang(182,200)+fang(218,200),clasp:P('M164 304q36 16 72 0l4 14q-40 18-80 0z','#ff4438',W(5))+E(200,326,12,12,'#ffd43b'),
 arms:hug('#ff8fc4')+E(200,380,40,40,'#2fe0d0')+P('M162 372q38 20 76-4','none','stroke="#ffc928" stroke-width="12"')+E(200,380,40,40,'none')+E(186,356,9,6,'#fff',NO)+grip('#a9a3b8',160,384)},
{id:'witch',name:'Odette the florist',job:'The potion is cherry cordial.',as:'Witch',line:'Felt hat, yarn hair, garden-green hood',bg:'#ee5f0c',bg2:'#ffa64a',cape:'#5b2bb5',lin:'#3b1a80',hood:'#7ddb3c',shirt:'#ffd9ec',pants:'#2b2230',
 who:{skin:'#fbd0ae',blush:'#ff8a8a',hair:'#f0c02c',fringe:'M124 224q36-4 60-42h18q26 40 74 42v-42h-152z',face:mir(E(150,262,2,2,'#d98a5c',NO)+E(158,266,2,2,'#d98a5c',NO))},eyes:'wink',mouth:'smile',
 back:mir(P('M92 130C54 170 58 250 84 322l44-16l-10-150z','#ff3d8b')+P('M88 170c-8 40-4 84 10 130','none','stroke="#b81f60" stroke-width="5"')),
 top:P('M118 92C130 46 172 8 244-18c26-6 44 10 46 28c-20-8-36 0-38 12c8 26 20 44 28 70z','#5b2bb5')+P('M122 72q78 22 156 0l6 26q-84 20-168 0z','#ffc928')+P('M182 74h36v30h-36z','none',`stroke="#c98500" stroke-width="7"`)+E(200,104,138,19,'#5b2bb5'),
 brow:P('M192 152C190 170 178 178 184 190C192 200 214 198 216 184C217 172 208 168 208 152','#62bf28',W(5))+E(207,184,4,4,INK,NO)+mir(E(118,174,12,7,'#ff8a5c',NO)),
 clasp:star(200,318,19,'#ffc928',W(5)),capeX:mir(star(116,400,11,'#ffc928')+star(136,360,7,'#ffc928')),
 arms:hug('#ffd9ec')+P('M188 342h24v18c20 8 28 22 28 36c0 20-16 28-40 28s-40-8-40-28c0-14 8-28 28-36z','#eafcff')+P('M163 390q18-10 37 0t37 0c4 24-12 31-37 31s-41-7-37-31z','#ff3355',NO)+E(186,402,5,5,'#fff',NO)+E(208,410,4,4,'#fff',NO)+P('M188 342h24v18c20 8 28 22 28 36c0 20-16 28-40 28s-40-8-40-28c0-14 8-28 28-36z')+P('M184 330h32v14h-32z','#c98a4b')+grip('#fbd0ae',156,398)},
{id:'seer',name:'Anselm the postman',job:'Predicts letters with great accuracy.',as:'Seer',line:'Velvet hood, glass gem, borrowed snow globe',bg:'#f0a800',bg2:'#ffdc5c',cape:'#8b3fe8',lin:'#5a1fa8',hood:'#8b3fe8',shirt:'#1d7bf2',pants:'#24324f',
 who:{skin:'#e0a070',blush:'#e2574f',hair:'#4a1f0c',fringe:'M124 208q76 18 152 0v-26h-152z',face:P('M200 262c-12-9-34-6-44 10c16 8 34 4 44-3c10 7 28 11 44 3c-10-16-32-19-44-10z','#4a1f0c',W(4))},eyes:'side',mouth:'none',
 top:P('M118 96C134 20 200-14 286 12c-24 14-34 34-26 78z','#8b3fe8')+star(286,14,20,'#ffc928',W(5)),
 brow:mir(E(116,176,12,7,'#ff6fae',NO))+P('M200 74l17 21l-17 25l-17-25z','#2fe0d0',W(5))+P('M200 80l8 14h-16z','#c9fff8',NO)+P('M182 178q18 12 36 0','none',W(6)),
 clasp:E(200,318,16,16,'#2fe0d0')+E(195,313,5,4,'#fff',NO),capeX:mir(star(112,412,11,'#ffc928')+star(128,364,9,'#ffc928')+star(142,424,6,'#ffc928')),
 arms:hug('#1d7bf2')+P('M164 410h72l8 18h-88z','#c98a4b')+E(200,376,40,40,'#a9f4ff')+P('M164 392q36-16 72 0q-8 24-36 24t-36-24z','#fff',NO)+P('M188 390v-18l12-12l12 12v18z','#ff4438',W(4))+[[182,362],[216,356],[224,376],[178,380],[200,348]].map(([x,y])=>E(x,y,3,3,'#fff',NO)).join('')+E(200,376,40,40,'none')+grip('#e0a070',158,400)},
{id:'cupid',name:'Gus the blacksmith',job:'Made the bow himself. Obviously.',as:'Cupid',line:'Sheepskin curls and pillow-stuffed wings',bg:'#0fae9d',bg2:'#5fe6d5',cape:'#ffffff',lin:'#ffb3c6',hood:'#ffc2a8',shirt:'#4b5a75',pants:'#33415f',
 who:{skin:'#7b4a2c',blush:'#c4513f',hair:'#1f1512',fringe:'M124 206q76 14 152 0v-24h-152z',face:P('M136 254c-4 50 26 62 64 62s68-12 64-62c-8 10-18 8-28 6c-20-8-52-8-72 0c-10 2-20 4-28-6z','#1f1512',W(5))},eyes:'dot',mouth:'grin',
 back:mir(P('M130 340C70 350 16 316 10 240c20 14 38 14 52 8c-14-14-18-32-14-48c50 14 84 60 94 110z','#fff')+P('M36 290c20 2 34-4 44-14M66 322c18 0 30-8 38-18','none','stroke="#b9d8e6" stroke-width="6"')),
 top:P('M96 142c-34-6-34-50-4-58c-6-34 30-52 54-38c10-30 54-36 72-12c24-20 62-4 62 24c34-2 48 36 28 56c4 18-10 30-26 28c-14 0-20-10-22-18c-14 14-36 12-46-2c-12 16-36 14-46 0c-12 14-34 14-44-2c-4 14-14 22-28 22z','#ffd43b')+P('M108 92q14-14 26 4M158 66q16-14 28 4M222 62q16-10 26 8M268 98q12-10 20 4','none','stroke="#d99a00" stroke-width="6"'),
 brow:mir(E(114,176,15,9,'#ff5c7a',NO))+P('M184 176q16 14 32 0','none',W(6)),
 clasp:heart(200,320,1.6,'#ff3d6e'),capeX:mir(heart(118,400,1,'#ff8fb0',0)+heart(138,428,.7,'#ff8fb0',0)),
 arms:down('#4b5a75','#7b4a2c')+limb('M258 346C278 356 290 364 298 376','#4b5a75')+P('M300 282c66 40 66 150 0 190','none',W(20))+P('M300 282c66 40 66 150 0 190','none','stroke="#ff3d6e" stroke-width="8"')+P('M300 282v190','none',W(4))+P('M236 378h114','none',W(6))+heart(362,380,1.5,'#ff3d6e')+E(304,380,18,18,'#7b4a2c')},
{id:'bodyguard',name:'Wren the librarian',job:'Guards the late-returns box.',as:'Bodyguard',line:'Quilted helmet, wool moustache, saucepan-lid shield',bg:'#0b8fd0',bg2:'#5cd0ff',cape:'#c92a2a',lin:'#7d1414',hood:'#ffc79a',shirt:'#35a26b',pants:'#5a2b16',
 who:{skin:'#c98050',blush:'#e2574f',hair:'#2b1812',fringe:'M124 214q16 10 30 2q46 12 92 0q14 8 30-2v-32h-152z',face:mir(E(168,244,23,21,'rgba(230,250,255,.35)',W(5))+P('M191 242h9','none',W(5)))},eyes:'dot',mouth:'smile',
 top:P('M82 140V72q0-44 44-44h148q44 0 44 44v68q-118 24-236 0z','#aebfd2')+P('M272 30q44 2 44 42v66l-46 8z','#8397b0',NO)+P('M82 140V72q0-44 44-44h148q44 0 44 44v68q-118 24-236 0z')+stitch('M104 48L160 144M160 32L220 146M220 32L280 142M296 48L240 144M240 32L180 146M180 32L120 142','#fff')+P('M70 118q130 28 260 0v24q-130 28-260 0z','#8397b0')+mir(E(96,136,4,4,INK,NO)+E(148,144,4,4,INK,NO)),
 brow:E(200,174,17,13,'#ff9a72'),eyesY:0 as any,
 edge:P('M200 190c-20-16-72-14-96 28c36 12 76 4 96-10c20 14 60 22 96 10c-24-42-76-44-96-28z','#4a1f0c')+P('M130 208q30 2 54-8M270 208q-30 2-54-8','none','stroke="#8a4a22" stroke-width="5"'),
 clasp:P('M184 304h32v28h-32z','#ffc928')+P('M193 312h14v12h-14z',INK,NO),
 arms:limb('M142 346C126 356 118 366 114 378','#35a26b')+limb('M258 346C276 354 288 362 294 374','#35a26b')+E(100,392,54,54,'#c9d6e4')+P('M140 356a54 54 0 0 1-70 80a62 62 0 0 0 70-80z','#8397b0',NO)+E(100,392,54,54,'none')+E(100,392,38,38,'none','stroke="#8397b0" stroke-width="4"')+E(100,392,13,13,INK)+E(98,389,5,4,'#fff',NO)+limb('M302 420V268','#c98a4b',9)+E(302,262,21,29,'#c98a4b')+E(302,262,9,17,'#8a4a22',NO)+E(302,382,18,17,'#c98050')},
{id:'minion',name:'Pia the goat herd',job:'The goats were not consulted.',as:'Minion',line:'Patched hood, cardboard ears, much scheming',bg:'#e2512a',bg2:'#ff9d78',cape:'#5a3d5c',lin:'#35213a',hood:'#e9c09a',shirt:'#ffd43b',pants:'#1f6f57',
 who:{skin:'#ffd7ba',blush:'#ff8f7a',hair:'#d8622a',fringe:'M124 220q26 4 40-20q8 20 36 18q28 2 40-18q12 22 36 20v-38h-152z',face:mir(E(148,264,2.2,2.2,'#d98a5c',NO)+E(156,268,2.2,2.2,'#d98a5c',NO)+E(152,258,2.2,2.2,'#d98a5c',NO))},eyes:'fierce',mouth:'tongue',rag:true,
 top:mir(P('M100 116L78 10l82 62z','#8b93a3')+P('M106 88L96 40l38 30z','#ffb5c5',NO))+P('M82 172C74 92 122 50 200 50s126 42 118 122l-26-36l-26 20l-28-28l-38 24l-38-24l-28 28l-26-20z','#3b2b2b')+P('M90 104q110-56 220 0','none',W(18))+P('M90 104q110-56 220 0','none','stroke="#e0263c" stroke-width="7"'),
 brow:E(200,186,14,9,'#d49a70',NO),
 edge:fang(172,200),clasp:E(200,318,16,16,'#ff9a3c')+[[195,313],[205,313],[195,323],[205,323]].map(([x,y])=>E(x,y,2.5,2.5,INK,NO)).join(''),
 capeX:P('M104 384l30-6l6 28l-32 6z','#c06bff',W(4))+P('M268 402l28-8l8 26l-28 8z','#35c24a',W(4)),
 arms:hug('#ffd43b')+mir(P('M184 392l-8-20M194 388l-2-22','none',W(16))+P('M184 392l-8-20M194 388l-2-22','none','stroke="#ffd7ba" stroke-width="7"')+E(180,398,20,16,'#ffd7ba'))},
{id:'cursed',name:'Idris the tailor',job:'Ran out of fabric halfway. Kept going.',as:'Cursed',line:'Half wolf, half man, all hand-stitched',bg:'#5f9e1d',bg2:'#b2e266',cape:'#b5562e',lin:'#6e2f16',hood:'#eab58a',shirt:'#f4f4f4',pants:'#24324f',
 who:{skin:'#5e3820',blush:'#b84a3a',hair:'#15100f',fringe:'M124 206q76 12 152 0v-24h-152z',face:P('M230 226q12-6 24 0','none',W(6))+P('M148 228q12-8 24-3','none',W(6))},eyes:'dot',mouth:'wave',
 back:P('M280 420c60 26 98-10 86-74c-12 18-26 22-40 18c6 24-14 40-46 32z','#74849c'),
 top:P('M308 132C326 92 328 48 318 14c-34 14-66 42-82 74z','#74849c')+P('M300 100C308 78 309 58 305 42c-16 10-30 24-38 40z','#d98a9c',NO)+P('M82 176C74 92 118 50 200 48l-8 20l14 14l-12 16c-50-4-90 22-112 78z','#7d4a24'),
 brow:P('M200 166c30-6 54 0 54 18c0 14-26 20-54 18z','#c9d2de')+E(200,168,16,11,INK,NO)+stitch('M200 104v52','#1a1022'),
 edge:fang(228,201)+fang(252,199),clasp:E(200,318,17,17,'#fff')+P('M200 301a17 17 0 0 1 0 34z','#74849c',NO)+E(200,318,17,17,'none'),
 arms:limb('M142 352C120 344 102 326 92 306','#f4f4f4')+E(88,288,21,23,'#5e3820')+`<g transform="matrix(-1 0 0 1 400 0)">${paws('#f4f4f4','#74849c','#d98a9c').split('<g transform="matrix(-1')[0]}</g>`}
];

const person=(c:C)=>{
 const cp=c.rag?RAG:CAPE,id=c.id;const half=id==='cursed';
 const eyeSpec:Record<string,string>={
  werewolf:eyes({c:'#ffc400',ang:true,r:21},'#74849c',134,56),
  cub:eyes({c:'#8b3fe8',r:25},'#a9a3b8',130,54),
  witch:eyes({c:'#7a1fae',r:17},'#7ddb3c',146,48),
  seer:eyes({c:'#18b7a8',r:25},'#8b3fe8',142,54),
  cupid:mir(E(150,152,11,15,INK,NO)+E(146,146,5,5,'#fff',NO)),
  bodyguard:mir(E(146,172,10,12,INK,NO)+E(143,167,4,4,'#fff',NO)),
  minion:eyes({c:'#c92a2a',r:18},'#e9c09a',168,50),
  cursed:E(150,142,15,19,INK,NO)+E(145,135,6,6,'#fff',NO)+felt(254,136,{c:'#ffc400',r:21})+P('M226 110h58v14l-58 16z','#74849c',NO)+P('M278 119l-48 16M134 112q14-10 28-5','none',W(6))};
 const drawTopFirst=['witch','cupid','bodyguard','minion','cursed','seer'].includes(id);
 const hoodFill=P(HOOD,c.hood)+(half?`<g clip-path="url(#hood)">${P('M200 40h140v290h-140z','#74849c',NO)}</g>`+P(HOOD):'');
 const w=c.who,k=c.k??1;
 const g=[
  E(200,492,118,13,'rgba(26,16,34,.35)',NO),c.back??'',
  // lining behind the legs
  P('M120 320C96 370 92 410 92 440q108 22 216 0c0-30-4-70-28-120z',c.lin),
  mir(limb('M174 430V470',c.pants,32)+P('M190 494h-52c-4-20 12-28 28-28h24z',INK)+P('M150 480q6-6 14-6','none','stroke="#fff" stroke-width="4" opacity=".7"')),
  P('M150 300h100c22 40 24 100 16 142q-66 16-132 0c-8-42-6-102 16-142z',c.shirt),
  P('M134 424q66 14 132 0l1 18q-67 18-134 0z',c.pants),
  P(cp,c.cape)+`<g transform="matrix(-1 0 0 1 400 0)">${P(cp,half?'#74849c':c.cape)}</g>`,
  `<g opacity=".18" transform="matrix(-1 0 0 1 400 0)">${P('M92 380C84 406 80 428 76 446q14 6 26-4q6 6 12 4C116 400 128 350 160 312C124 326 104 346 92 380z',INK,NO)}</g>`,
  mir(stitch('M94 430q30 8 58-2',c.id==='cupid'?'#ff8fb0':'#fff')),
  c.capeX??'',
  drawTopFirst?'':c.top??'',
  hoodFill,
  `<g clip-path="url(#hood)">${P('M330 60v260h-240c120 4 200-60 190-262z',INK,'stroke="none" opacity=".14"')}</g>`,
  E(200,238,90,64,c.lin),
  `<g clip-path="url(#open)">${E(200,240,82,66,w.skin,NO)}${E(262,262,40,50,INK,'stroke="none" opacity=".1"')}</g>`,
  E(200,250,8,5,INK,'stroke="none" opacity=".25"'),
  mir(E(144,264,13,8,w.blush,NO)),
  id==='bodyguard'?pe(c.eyes)+w.face:w.face+pe(c.eyes),
  c.mouth==='none'?'':pm(c.mouth),
  `<g clip-path="url(#open)">${P(w.fringe,w.hair)}</g>`,E(200,238,90,64,'none'),
  P(BROW,c.hood),half?`<g clip-path="url(#brow)">${P('M200 40h140v200h-140z','#74849c',NO)}</g>`+P(BROW)+P('M200 60v140','none',W(4)):'',
  `<g clip-path="url(#brow)">${P('M240 50q60 60 40 170h60v-170z',INK,'stroke="none" opacity=".12"')}</g>`,
  P('M104 132q8-30 30-48','none','stroke="#fff" stroke-width="8" opacity=".45"'),
  drawTopFirst?c.top??'':'',
  eyeSpec[id],c.brow,c.edge??'',c.clasp,c.arms].join('');
 return `<g transform="translate(${200-200*k} ${494-494*k}) scale(${k})" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">${g}</g>`;
};
const scene=(c:C,i:number)=>{
 const bars=Array.from({length:14},(_,n)=>{const y=-60+n*46;return P(`M-20 ${y}h440v${10+((n*7+i*5)%4)*7}h-440z`,n%3===1?'#fff':c.bg2,`stroke="none" opacity="${n%3===1?.3:.85}"`)}).join('');
 const st=[[34,60,24,-14],[366,92,27,12],[30,214,15,20],[372,228,16,-10],[32,452,26,10],[364,470,20,-16],[60,-14,15,8],[330,-10,19,-8]].map(([x,y,r,a])=>star(x,y,r,'#ffe23d',NO,a+i*9)).join('');
 return `<svg class="art" viewBox="0 -40 400 560" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${c.name} wearing a homemade ${c.as} poncho">${P('M-20-60h440v620h-440z',c.bg,NO)}${bars}${st}${person(c)}</svg>`;
};
const card=(c:C,i:number)=>`<figure id="${c.id}" style="--b:${c.bg}"><div class="frame">${scene(c,i)}<div class="real" style="background:${c.bg2}">${draw(c.id as any)}</div></div><figcaption><h2>${c.name}</h2><p class="as">dressed as ${c.id==='cupid'?'':'the '}${c.as}</p><p>${c.line}. ${c.job}</p></figcaption></figure>`;
const html=`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Villagers in ponchos</title>
<meta name="claude:search" content="A gallery of eight illustrated full-art cards. Each shows an ordinary villager wearing a homemade hooded poncho that imitates a werewolf-game character, such as the Werewolf, Witch or Seer, with the real character inset for comparison. Bold cartoon style with striped, starry backgrounds. Also: costume cards, character cosplay, trading card art.">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Grandstander:wght@500;700&family=Grenze+Gotisch:wght@700&display=swap">
<style>
:root{color-scheme:light;--ink:#1a1022}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:#37206f;color:#fff;font:500 16px/1.45 Grandstander,"Comic Sans MS",sans-serif;overflow-x:clip}
main{max-width:1320px;margin:auto;padding:clamp(24px,4vw,52px) max(16px,3vw) 56px}
h1,h2{font-family:"Grenze Gotisch",Georgia,serif;font-weight:700;line-height:1;margin:0;text-wrap:balance}
h1{font-size:clamp(38px,6vw,52px)}
header p{margin:8px 0 28px;max-width:60ch}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:30px 24px}
figure{margin:0}
.frame{position:relative;border:4px solid var(--ink);border-radius:22px;padding:10px;background:linear-gradient(135deg,#f6f7fb,#aeb4c4 35%,#eef0f6 55%,#9aa1b4)}
.art{display:block;width:100%;aspect-ratio:400/560;border:3px solid var(--ink);border-radius:12px}
.real{position:absolute;right:0;bottom:0;width:33%;aspect-ratio:1;border:4px solid var(--ink);border-radius:50%;margin:0 -8px -12px 0}
.real svg{display:block;width:100%;height:100%;overflow:visible;transform:scale(1.12)}
figcaption{padding:14px 4px 0}figcaption p{margin:4px 0 0}
h2{font-size:30px}.as{font-weight:700;color:#ffe23d}
</style></head><body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">${DEFS}<defs><clipPath id="hood"><path d="${HOOD}"/></clipPath><clipPath id="brow"><path d="${BROW}"/></clipPath><clipPath id="open"><ellipse cx="200" cy="238" rx="90" ry="64"/></clipPath></defs></svg>
<main><header><h1>Villagers in ponchos</h1><p>Eight ordinary people, each in a homemade costume of someone from the game. The small circle shows the real character.</p></header>
<div class="grid">${list.map(card).join('\n')}</div></main></body></html>`;
fs.writeFileSync(new URL('index.html',import.meta.url),html);
