export function target(raw:string,unit:string,entry:number,size:number,margin:number,long:boolean,profit:boolean){
 if(!raw.trim())return undefined;
 const v=Number(raw);
 if(!(v>0&&size>0&&margin>0&&entry>0))return NaN;
 const price=unit==='Price'?v:entry*(1+(long===profit?1:-1)*(unit==='USD'?v:margin*v/100)/size);
 return Number.isFinite(price)&&price>0&&(long===profit?price>entry:price<entry)?price:NaN;
}
export function preview(v:number|undefined,e:number,s:number,long:boolean,lo:number,hi:number){
 return v===undefined?'':!Number.isFinite(v)?'Invalid target':v.toFixed(4)+' · $'+((v/e-1)*s*(long?1:-1)).toFixed(2)+(v<lo||v>hi?' · Outside band':'');
}