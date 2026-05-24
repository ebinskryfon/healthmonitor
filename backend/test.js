const axios = require('axios');
const vm = require('vm');

async function test() {
  console.log("Fetching https://aedan.free.nf/health ...");
  try {
    const response = await axios.get('https://aedan.free.nf/health');
    const html = response.data;
    console.log("Got challenge HTML. Extracting script...");
    
    // Extract inline script
    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    if (!scriptMatch) {
       console.log("No inline script found");
       return;
    }
    
    let inlineScript = scriptMatch[1];
    
    // Replace document.cookie assignment to just return the value
    inlineScript = inlineScript.replace(/document\.cookie="__test="\+toHex\(slowAES\.decrypt\(c,2,a,b\)\)\+";(.*?)";/, 'return toHex(slowAES.decrypt(c,2,a,b));');
    inlineScript = inlineScript.replace(/location\.href=.*?;\s*$/, '');
    
    // Fetch aes.js
    console.log("Fetching /aes.js ...");
    const aesResponse = await axios.get('https://aedan.free.nf/aes.js');
    const aesCode = aesResponse.data;
    
    // Run in a VM
    const sandbox = {};
    vm.createContext(sandbox);
    vm.runInContext(aesCode, sandbox);
    
    const wrapper = `(function() { ${inlineScript} })()`;
    const testCookieValue = vm.runInContext(wrapper, sandbox);
    
    console.log("__test cookie value:", testCookieValue);
    
    // Now fetch the actual data
    console.log("Fetching health with cookie...");
    const finalResponse = await axios.get('https://aedan.free.nf/health?i=1', {
      headers: {
        'Cookie': `__test=${testCookieValue}`
      }
    });
    
    console.log("FINAL DATA:", finalResponse.data);

  } catch (e) {
    console.log("Error:", e.message);
  }
}

test();
