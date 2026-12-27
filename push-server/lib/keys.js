// The private key is generated within a production Function and never returned by an API.
export async function productionKeys({context,store,generate}){
 if(context!=='production')throw new Error('Push keys are restricted to production functions.');
 let entry=await store.getWithMetadata('vapid',{type:'json',consistency:'strong'});
 if(!entry){await store.setJSON('vapid',generate(),{onlyIfNew:true});entry=await store.getWithMetadata('vapid',{type:'json',consistency:'strong'});}
 if(!entry?.data?.publicKey||!entry?.data?.privateKey)throw new Error('Push key storage is unavailable.');
 return entry.data;
}

// Owner reads this separate object through Netlify's authenticated Blobs dashboard.
// It is never returned by the public application API.
export async function productionEnrollment({context,store,generate}){
 if(context!=='production')throw new Error('Enrollment is restricted to production functions.');
 let entry=await store.getWithMetadata('enrollment',{type:'json',consistency:'strong'});
 if(!entry){await store.setJSON('enrollment',generate(),{onlyIfNew:true});entry=await store.getWithMetadata('enrollment',{type:'json',consistency:'strong'});}
 if(typeof entry?.data?.code!=='string'||entry.data.code.length<16)throw new Error('Enrollment storage is unavailable.');
 return entry.data;
}
