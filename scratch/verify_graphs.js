const puppeteer = require('puppeteer');

(async () => {
  console.log("Starting browser...");
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  
  // Set a large viewport
  await page.setViewport({ width: 1440, height: 900 });
  
  // Log browser console messages
  page.on('console', msg => {
    console.log(`[BROWSER]: ${msg.text()}`);
  });
  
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
  
  // Navigate directly to Data tab URL (without view param)
  const initialUrl = await page.url();
  const projectId = new URL(initialUrl).searchParams.get('projectId');
  const dataUrl = `http://localhost:3000/analysis?projectId=${projectId}`;
  console.log(`Navigating to Data URL: ${dataUrl}`);
  await page.goto(dataUrl, { waitUntil: 'networkidle2' });
  
  await new Promise(r => setTimeout(r, 3000));
  
  // 1. Click the 'Show Graphs' button to toggle sidebar
  console.log("Clicking 'Show Graphs' button...");
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const toggleBtn = buttons.find(b => b.textContent && b.textContent.toLowerCase().includes('show graphs'));
    if (toggleBtn) {
      toggleBtn.click();
    }
  });
  
  await new Promise(r => setTimeout(r, 1500));
  
  // 2. Click the 'Create graph' button at the bottom of the sidebar
  console.log("Clicking 'Create graph' button in sidebar...");
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const createBtn = buttons.find(b => b.textContent && b.textContent.toLowerCase().includes('create graph') && b.id !== 'btn-create-graph');
    if (createBtn) {
      createBtn.click();
    } else {
      throw new Error("Could not find 'Create graph' button in sidebar");
    }
  });
  
  await new Promise(r => setTimeout(r, 2500));
  
  // 3. Take a screenshot of the Graph Creator Panel (this shows the 11 buttons)
  await page.screenshot({ path: '/Users/someshselvakumar/.gemini/antigravity/brain/f369aa09-d557-446c-b427-f9884de1239a/creator_panel.png' });
  console.log("Saved creator_panel.png screenshot.");

  // Get the list of graph creator buttons
  const creatorButtons = await page.evaluate(() => {
    // Find all buttons in the grid (under Chart Type)
    // The grid container is sibling to the "Chart Type" header
    const headers = Array.from(document.querySelectorAll('p'));
    const chartTypeHeader = headers.find(p => p.textContent && p.textContent.toLowerCase().includes('chart type'));
    if (!chartTypeHeader) return { error: "No chart type header" };
    const grid = chartTypeHeader.nextElementSibling;
    if (!grid) return { error: "No grid sibling" };
    const buttons = Array.from(grid.querySelectorAll('button'));
    return buttons.map(b => b.textContent.trim());
  });
  console.log("Available Chart Types in Grid:", creatorButtons);
  
  // 4. Click the 'Column Chart' button in the grid to see if it becomes active (shows config)
  console.log("Clicking 'Column Chart' in grid...");
  const clickedColumn = await page.evaluate(() => {
    const headers = Array.from(document.querySelectorAll('p'));
    const chartTypeHeader = headers.find(p => p.textContent && p.textContent.toLowerCase().includes('chart type'));
    if (!chartTypeHeader) return false;
    const grid = chartTypeHeader.nextElementSibling;
    if (!grid) return false;
    const buttons = Array.from(grid.querySelectorAll('button'));
    const colBtn = buttons.find(b => b.textContent.includes('Column Chart'));
    if (colBtn) {
      colBtn.click();
      return true;
    }
    return false;
  });
  console.log(`Column chart clicked: ${clickedColumn}`);
  await new Promise(r => setTimeout(r, 1000));
  await page.screenshot({ path: '/Users/someshselvakumar/.gemini/antigravity/brain/f369aa09-d557-446c-b427-f9884de1239a/creator_panel_configured.png' });
  
  // Get active chart state and see if it showed configure axes
  const creatorConfig = await page.evaluate(() => {
    const headers = Array.from(document.querySelectorAll('p'));
    const configHeader = headers.find(p => p.textContent && p.textContent.toLowerCase().includes('configure axes'));
    return configHeader ? "Configure Axes is visible!" : "Configure Axes is NOT visible";
  });
  console.log("Creator axes configuration state:", creatorConfig);

  // 5. Navigate to the graphcreation view via the URL or check the details panel dropdown
  // Wait, let's click the Back button in the creator panel to go back to list, or just go to URL directly
  const currentUrl = await page.url();
  console.log(`Current URL before navigating to graphcreation: ${currentUrl}`);
  
  const projectIDForCreation = new URL(currentUrl).searchParams.get('projectId');
  const targetUrl = `http://localhost:3000/analysis?projectId=${projectIDForCreation}&view=graphcreation`;
  console.log(`Navigating directly to: ${targetUrl}`);
  await page.goto(targetUrl, { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 2000));
  
  await page.screenshot({ path: '/Users/someshselvakumar/.gemini/antigravity/brain/f369aa09-d557-446c-b427-f9884de1239a/graphcreation_page.png' });
  console.log("Saved graphcreation_page.png screenshot.");
  
  // 6. Click the Graph Type selector button in the details panel
  console.log("Clicking 'GRAPH TYPE' dropdown...");
  await page.evaluate(() => {
    // Find the button with labels or select graph type text
    const label = Array.from(document.querySelectorAll('label')).find(l => l.textContent && l.textContent.includes('GRAPH TYPE'));
    if (label) {
      const button = label.nextElementSibling;
      if (button && button.tagName === 'BUTTON') {
        button.click();
      }
    }
  });
  await new Promise(r => setTimeout(r, 1000));
  
  await page.screenshot({ path: '/Users/someshselvakumar/.gemini/antigravity/brain/f369aa09-d557-446c-b427-f9884de1239a/graphcreation_dropdown_open.png' });
  console.log("Saved graphcreation_dropdown_open.png screenshot.");
  
  // 7. Extract the dropdown list items grouped by categories
  const dropdownItems = await page.evaluate(() => {
    // Look for the portal/fixed div with custom scrollbar
    const portal = document.querySelector('.custom-dropdown-scrollbar');
    if (!portal) return { error: "No custom-dropdown-scrollbar found" };
    
    const categories = [];
    const children = Array.from(portal.children);
    let currentCategory = null;
    
    children.forEach(child => {
      // Category title is a div with uppercase text
      const titleDiv = child.querySelector('div');
      if (titleDiv && titleDiv.textContent && titleDiv.className.includes('uppercase')) {
        currentCategory = { category: titleDiv.textContent.trim(), items: [] };
        categories.push(currentCategory);
      }
      
      // Items are buttons
      const buttons = Array.from(child.querySelectorAll('button'));
      buttons.forEach(btn => {
        if (currentCategory) {
          currentCategory.items.push(btn.textContent.trim());
        }
      });
    });
    
    return categories;
  });
  console.log("Dropdown list items:", JSON.stringify(dropdownItems, null, 2));

  await browser.close();
})();
