const puppeteer = require('puppeteer');

(async () => {
  console.log("Starting browser...");
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  
  // Set a large viewport
  await page.setViewport({ width: 1440, height: 900 });
  
  console.log("Navigating to http://localhost:3000/ ...");
  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle2' });
  
  console.log("Logging in...");
  await page.waitForSelector('input[type="email"]');
  await page.type('input[type="email"]', 'somesh@gmail.com');
  await page.type('input[type="password"]', '1234');
  await page.click('button[type="submit"]');
  
  console.log("Waiting for dashboard...");
  await page.waitForSelector('text/Test Graph', { timeout: 10000 });
  
  // Find the article tag containing "Test Graph" and click it
  console.log("Clicking 'Test Graph' card...");
  await page.evaluate(() => {
    const articles = Array.from(document.querySelectorAll('article'));
    const target = articles.find(art => art.textContent && art.textContent.includes('Test Graph'));
    if (target) {
      target.click();
    } else {
      throw new Error("Could not find article card containing 'Test Graph'");
    }
  });
  
  console.log("Waiting for workspace to load...");
  await new Promise(r => setTimeout(r, 6000));
  
  // 1. Screenshot workspace with sidebar hidden (default state)
  await page.screenshot({ path: '/Users/someshselvakumar/Desktop/Projects/scisketch-client/scratch/workspace_hidden.png' });
  console.log("Saved workspace_hidden screenshot (default state, hidden).");
  
  // 2. Click the 'Show Graphs' button to toggle sidebar
  console.log("Clicking 'Show Graphs' button...");
  const clicked = await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const toggleBtn = buttons.find(b => b.textContent && b.textContent.toLowerCase().includes('show graphs'));
    if (toggleBtn) {
      toggleBtn.click();
      return true;
    }
    return false;
  });
  console.log(`Toggle button found and clicked: ${clicked}`);
  
  await new Promise(r => setTimeout(r, 1500));
  
  // 3. Screenshot workspace with sidebar shown
  await page.screenshot({ path: '/Users/someshselvakumar/Desktop/Projects/scisketch-client/scratch/workspace_shown.png' });
  console.log("Saved workspace_shown screenshot.");
  
  // 4. Scroll down
  console.log("Scrolling down...");
  await page.evaluate(() => {
    const scrollContainer = document.querySelector('div.overflow-auto');
    if (scrollContainer) {
      scrollContainer.scrollTop = 500;
    }
  });
  
  await new Promise(r => setTimeout(r, 1000));
  
  // 5. Screenshot scrolled workspace
  await page.screenshot({ path: '/Users/someshselvakumar/Desktop/Projects/scisketch-client/scratch/workspace_scrolled.png' });
  console.log("Saved workspace_scrolled screenshot.");

  // Let's run a script in the browser to trace the table layout container heights
  const info = await page.evaluate(() => {
    const tableEl = document.querySelector('div[tabindex="0"]'); // TableView has tabIndex={0}
    if (!tableEl) {
      return { error: "No TableView found" };
    }
    
    const scrollContainer = tableEl.querySelector('div.overflow-auto') || tableEl.querySelector('div[style*="overflow"]');
    let scrollContainerInfo = null;
    if (scrollContainer) {
      scrollContainerInfo = {
        tagName: scrollContainer.tagName,
        className: scrollContainer.className,
        clientHeight: scrollContainer.clientHeight,
        scrollHeight: scrollContainer.scrollHeight,
        computedHeight: window.getComputedStyle(scrollContainer).height,
        computedOverflow: window.getComputedStyle(scrollContainer).overflow,
        childrenCount: scrollContainer.children.length,
      };
    }
    
    return {
      scrollContainerInfo
    };
  });
  
  console.log("Scroll Container Info:", JSON.stringify(info, null, 2));
  
  await browser.close();
})();
