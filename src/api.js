export async function api(path, options = {}) {
  const {body,signal,...rest}=options;
  const isForm=body instanceof FormData;
  const timeout=AbortSignal.timeout(20000);
  const combined=signal?AbortSignal.any([signal,timeout]):timeout;
  const writing=!['GET','HEAD'].includes((rest.method || 'GET').toUpperCase());
  const uncertain=writing?' We couldn’t confirm whether it was saved. Check for the change before submitting again.':'';
  try {
    const response=await fetch(`/api${path}`,{
      credentials:'same-origin',...rest,signal:combined,
      ...(body!==undefined?{body:isForm?body:JSON.stringify(body),headers:isForm?{}:{'Content-Type':'application/json'}}:{}),
    });
    if(response.status>=500)throw new Error('We’re having trouble connecting to our service. Please try again shortly.'+uncertain);
    let result;
    try {result=await response.json();} catch(e) {
      if(combined.aborted)throw e;
      throw new Error('The service returned an unexpected response. Please try again.'+uncertain);
    }
    if(!response.ok)throw new Error(result.error || 'Something went wrong. Please try again.');
    return result;
  } catch(error) {
    if(signal?.aborted)throw new DOMException('Request cancelled','AbortError');
    if(timeout.aborted)throw new Error('This is taking longer than expected. Please try again.'+uncertain);
    if(error instanceof TypeError)throw new Error((navigator.onLine?'We couldn’t reach Dog Discovery. Please try again shortly.':'You’re offline. Reconnect to continue.')+uncertain);
    throw error;
  }
}
