const cron = require('node-cron');
const axios = require('axios');
const vm = require('vm');
const { URL } = require('url');

async function fetchWithBypass(url) {
  let response = await axios.get(url, { timeout: 10000 });
  
  // InfinityFree / aes.js Bot Protection Bypass
  if (typeof response.data === 'string' && response.data.includes('/aes.js') && response.data.includes('slowAES.decrypt')) {
     const html = response.data;
     const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
     
     if (scriptMatch) {
       let inlineScript = scriptMatch[1];
       // Modify the script to return the cookie instead of setting it
       inlineScript = inlineScript.replace(/document\.cookie="__test="\+toHex\(slowAES\.decrypt\(c,2,a,b\)\)\+";(.*?)";/, 'return toHex(slowAES.decrypt(c,2,a,b));');
       inlineScript = inlineScript.replace(/location\.href=.*?;\s*$/, '');
       
       const parsedUrl = new URL(url);
       const aesUrl = `${parsedUrl.protocol}//${parsedUrl.host}/aes.js`;
       
       // Fetch the decryption library
       const aesResponse = await axios.get(aesUrl, { timeout: 10000 });
       
       // Execute in a sandbox
       const sandbox = {};
       vm.createContext(sandbox);
       vm.runInContext(aesResponse.data, sandbox);
       
       const wrapper = `(function() { ${inlineScript} })()`;
       const testCookieValue = vm.runInContext(wrapper, sandbox);
       
       const separator = url.includes('?') ? '&' : '?';
       const finalUrl = `${url}${separator}i=1`;
       
       // Re-fetch with the generated cookie
       response = await axios.get(finalUrl, {
         timeout: 10000,
         headers: { 'Cookie': `__test=${testCookieValue}` }
       });
     }
  }
  return response;
}

async function checkWebsites(db) {
  const websites = await db.all('SELECT * FROM websites');
  
  for (const site of websites) {
    const startTime = Date.now();
    let status = 'down';
    let responseTime = 0;
    let cpu = null, memory = null, users = null, version = null;
    
    try {
      const response = await fetchWithBypass(site.url);
      
      if (response.status >= 200 && response.status < 400) {
        status = 'up';
        
        let data = response.data;
        if (typeof data === 'string') {
          try {
            // Extract pure JSON from HTML injections
            const startIndex = data.indexOf('{');
            const endIndex = data.lastIndexOf('}');
            if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
               const cleanJson = data.substring(startIndex, endIndex + 1);
               data = JSON.parse(cleanJson);
            }
          } catch (e) {
            // Not valid JSON
          }
        }
        
        if (data && typeof data === 'object') {
          cpu = data.cpu_usage !== undefined ? data.cpu_usage : null;
          memory = data.memory_usage !== undefined ? data.memory_usage : null;
          users = data.active_users !== undefined ? data.active_users : null;
          version = data.version !== undefined ? data.version : null;
        }
      }
      responseTime = Date.now() - startTime;
    } catch (error) {
      status = 'down';
      responseTime = Date.now() - startTime;
    }
    
    await db.run(
      'INSERT INTO uptime_logs (website_id, status, response_time, cpu_usage, memory_usage, active_users, version) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [site.id, status, responseTime, cpu, memory, users, version]
    );
    
    await db.run(
      'UPDATE websites SET status = ?, last_checked = CURRENT_TIMESTAMP WHERE id = ?',
      [status, site.id]
    );
    
    console.log(`[Checker] Pung ${site.url} - Status: ${status} - Time: ${responseTime}ms - Users: ${users !== null ? users : 'N/A'}`);
  }
}

async function startChecker(db) {
  console.log('[Checker] Engine started.');
  await checkWebsites(db); // Initial check
  
  // Schedule to run every 1 minute
  cron.schedule('* * * * *', async () => {
    console.log('[Checker] Running scheduled checks...');
    await checkWebsites(db);
  });
}

module.exports = { startChecker };
