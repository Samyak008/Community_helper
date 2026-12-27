(() => {
 const {C,T,SG,DM,MO,sm}=Explainer.h;
 const config={theme:{preset:'education-general',base:'dark'},layout:{chips:false,why:false},
 title:campaign.title,tagline:campaign.tagline,footer:campaign.footer,groups:[]};
 function draw(t,S){
  const w=S.w,h=S.h,x=w/2,y=h*.44;
  const i=Math.min(5,Math.floor(t/5)),u=t-i*5;
  const [date,headline,caption]=campaign.beats[i];
  let svg='';
  const label=(a,b,text,font,color)=>T(a,b,text,font,color,'middle');
  const progress=[3,8,13].reduce((v,start)=>v+sm(start,start+2,t),0);
  const pos=j=>w*(.14+.24*j);
  const rail=h*.1;
  svg+='<path d="M'+pos(0)+' '+rail+' H'+pos(3)+'" stroke="'+C.line+'" stroke-width="4"/>';
  svg+='<path d="M'+pos(0)+' '+rail+' H'+pos(progress)+'" stroke="'+C.g+'" stroke-width="5"/>';
  campaign.dates.forEach((d,j)=>{
   const col=j<=progress?C.g:C.muted;
   svg+='<circle cx="'+pos(j)+'" cy="'+rail+'" r="10" fill="'+col+'"/>';
   svg+=label(pos(j),rail+48,d,MO(700,25),col);
  });
  const scale=Math.min(w/850,h/1100);
  svg+='<g transform="translate('+(x+Math.sin(t*1.12)*w*.09)+' '+(y+10*Math.sin(t*2))+') scale('+scale+') rotate('+(4*Math.sin(2*t))+')">';
  svg+='<circle cy="-60" r="197" fill="'+C.cyan+'" opacity=".09"/>';
  for(let j=0;j<3;j++){
   svg+='<circle cy="-60" r="'+(180+((t*24+j*22)%66))+'" fill="none" stroke="'+C.cyan+'" opacity=".24" stroke-dasharray="3 12" stroke-width="3"/>';
  }
  svg+='<path fill="'+C.ink+'" d="M-155 5 L0 -236 L-6 4 Z"/><path fill="'+C.g+'" d="M10 -188 L171 4 H10 Z"/>';
  svg+='<path fill="'+C.cyan+'" d="M-262 -42 L0 36 L265 -42 L132 102 H-132 Z"/><path fill="'+C.g+'" d="M-262 -42 L0 36 L-132 102 Z"/><path fill="'+C.ink+'" d="M265 -42 L0 36 L132 102 Z"/></g>';
  for(let j=0;j<4;j++){
   let path='';
   for(let k=0;k<=100;k++){
    const px=k*w/100;
    path+=(k?'L':'M')+px+' '+(y+scale*(108+j*24+11*Math.sin(k*.21+t*2+j*.5)));
   }
   svg+='<path d="'+path+'" stroke="'+C.cyan+'" stroke-width="5" opacity="'+(.9-.19*j)+'" fill="none"/>';
  }
  const lift=24*(1-sm(0,.45,u));
  svg+=label(x,h*.74+lift,date,MO(700,28),C.g);
  svg+=label(x,h*.83+lift,headline,SG(700,Math.min(76,w*1.48/headline.length)),C.ink);
  svg+=label(x,h*.91+lift,caption,DM(600,Math.min(40,w*1.65/caption.length)),C.ink);
  return svg;
 }
 Explainer.start({config,draw,loop:30,fps:30,dim:'2d'});
})();
