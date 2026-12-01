// Only use for GET/list operations. Paid starts and mutations are never retried.
export async function readApify(read){
  for(let attempt=0;;attempt++){
    try{return await read();}
    catch(error){
      if(attempt>=2||![502,503,504].includes(error?.statusCode))throw error;
      await new Promise(resolve=>setTimeout(resolve,attempt===0?250:750));
    }
  }
}
