// What an older song looks like as format 9: nothing else about it may differ.
// `order` is only written when the channels of the file do not follow their IDs.
export const asNine=doc=>doc.version>8?doc:{...doc,version:9,madeBy:'format '+doc.version,savedBy:'format '+doc.version,needs:[],
 project:{...doc.project,channels:doc.project.channels.map((c,order,all)=>({...c,app:all.some((x,i)=>i&&x.id<all[i-1].id)?{order}:{}}))}};
