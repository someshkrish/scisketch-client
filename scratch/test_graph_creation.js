const puppeteer = require('puppeteer');

(async () => {
  console.log("Starting browser...");
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  
  // Set viewport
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
  
  // Get projectId from URL
  const currentUrl = await page.url();
  const projectId = new URL(currentUrl).searchParams.get('projectId');
  console.log(`Extracted Project ID: ${projectId}`);

  // 0. Get initial graphs count
  console.log("Fetching initial graphs count...");
  await page.goto(`http://localhost:3000/analysis?projectId=${projectId}&view=graph`, { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 2000));
  
  let currentGraphsCount = await page.evaluate(() => {
    const h2s = Array.from(document.querySelectorAll('h2'));
    const header = h2s.find(h2 => h2.textContent && h2.textContent.includes('Graphs ('));
    if (!header) return 0;
    const match = header.textContent.match(/Graphs \((\d+)\)/);
    return match ? parseInt(match[1], 10) : 0;
  });
  console.log(`Initial Graphs Count: ${currentGraphsCount}`);

  async function testCreateGraph(graphTypeLabel, screenshotName, isFirst = false) {
    console.log(`\n--- Testing Creation of: ${graphTypeLabel} ---`);
    if (isFirst) {
      const targetUrl = `http://localhost:3000/analysis?projectId=${projectId}&view=graphcreation`;
      console.log(`Navigating to graphcreation view via URL...`);
      await page.goto(targetUrl, { waitUntil: 'networkidle2' });
      await new Promise(r => setTimeout(r, 2000));
    } else {
      console.log("Navigating to graphcreation view via React UI 'Create new graph' button...");
      await page.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const createBtn = buttons.find(b => b.textContent && b.textContent.includes('Create new graph'));
        if (createBtn) {
          createBtn.click();
        } else {
          throw new Error("Could not find 'Create new graph' button in gallery");
        }
      });
      await new Promise(r => setTimeout(r, 2000));
    }

    // 1. Open GRAPH TYPE dropdown
    console.log("Opening GRAPH TYPE dropdown...");
    await page.evaluate(() => {
      const label = Array.from(document.querySelectorAll('label')).find(l => l.textContent && l.textContent.includes('GRAPH TYPE'));
      if (label) {
        const button = label.nextElementSibling;
        if (button && button.tagName === 'BUTTON') button.click();
      }
    });
    await new Promise(r => setTimeout(r, 800));

    // 2. Select the graph type
    console.log(`Selecting '${graphTypeLabel}'...`);
    const selectSuccess = await page.evaluate((labelName) => {
      const portal = document.querySelector('.custom-dropdown-scrollbar');
      if (!portal) return false;
      const buttons = Array.from(portal.querySelectorAll('button'));
      const targetBtn = buttons.find(b => b.textContent && b.textContent.trim().toLowerCase() === labelName.toLowerCase());
      if (targetBtn) {
        targetBtn.click();
        return true;
      }
      return false;
    }, graphTypeLabel);
    console.log(`Graph type selected: ${selectSuccess}`);
    await new Promise(r => setTimeout(r, 800));

    // 3. Select X-AXIS VARIABLE
    console.log("Opening X-AXIS VARIABLE dropdown...");
    await page.evaluate(() => {
      const label = Array.from(document.querySelectorAll('label')).find(l => l.textContent && l.textContent.includes('X-AXIS VARIABLE'));
      if (label) {
        const button = label.nextElementSibling;
        if (button && button.tagName === 'BUTTON') button.click();
      }
    });
    await new Promise(r => setTimeout(r, 800));

    console.log("Selecting 2nd option in X-Axis dropdown...");
    const xAxisSelected = await page.evaluate(() => {
      const menus = Array.from(document.querySelectorAll('div[class*="fixed"]'));
      const menu = menus.find(m => m.querySelectorAll('button').length > 0);
      if (!menu) return null;
      const buttons = Array.from(menu.querySelectorAll('button'));
      const targetOption = buttons[1] || buttons[0];
      if (targetOption) {
        const text = targetOption.textContent.trim();
        targetOption.click();
        return text;
      }
      return null;
    });
    console.log(`X-Axis selected option: ${xAxisSelected}`);
    await new Promise(r => setTimeout(r, 800));

    // 4. Select Y-AXIS VARIABLE
    console.log("Opening Y-AXIS VARIABLE dropdown...");
    await page.evaluate(() => {
      const label = Array.from(document.querySelectorAll('label')).find(l => l.textContent && l.textContent.includes('Y-AXIS VARIABLE'));
      if (label) {
        const button = label.nextElementSibling;
        if (button && button.tagName === 'BUTTON') button.click();
      }
    });
    await new Promise(r => setTimeout(r, 800));

    console.log("Selecting 3rd option in Y-Axis dropdown...");
    const yAxisSelected = await page.evaluate(() => {
      const menus = Array.from(document.querySelectorAll('div[class*="fixed"]'));
      const menu = menus.find(m => m.querySelectorAll('button').length > 0);
      if (!menu) return null;
      const buttons = Array.from(menu.querySelectorAll('button'));
      const targetOption = buttons[2] || buttons[1] || buttons[0];
      if (targetOption) {
        const text = targetOption.textContent.trim();
        targetOption.click();
        return text;
      }
      return null;
    });
    console.log(`Y-Axis selected option: ${yAxisSelected}`);
    await new Promise(r => setTimeout(r, 800));

    // 5. Click the Continue button to generate graph
    console.log("Clicking 'Continue' button...");
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const continueBtn = buttons.find(b => b.textContent && b.textContent.trim() === 'Continue');
      if (continueBtn) {
        continueBtn.click();
      } else {
        throw new Error("Could not find 'Continue' button");
      }
    });

    // Wait for the graph gallery page to load
    console.log("Waiting for navigation to view=graph...");
    await page.waitForFunction(() => window.location.search.includes('view=graph'), { timeout: 8000 });
    await new Promise(r => setTimeout(r, 2000));

    // Verify graphs count increased by 1
    const newGraphsCount = await page.evaluate(() => {
      const h2s = Array.from(document.querySelectorAll('h2'));
      const header = h2s.find(h2 => h2.textContent && h2.textContent.includes('Graphs ('));
      if (!header) return 0;
      const match = header.textContent.match(/Graphs \((\d+)\)/);
      return match ? parseInt(match[1], 10) : 0;
    });
    console.log(`New Graphs Count: ${newGraphsCount}`);

    const expectedCount = currentGraphsCount + 1;
    const testPassed = newGraphsCount === expectedCount;
    console.log(`Count verification (Expected ${expectedCount}, Got ${newGraphsCount}): ${testPassed}`);

    // Take screenshot of the result
    const screenshotPath = `/Users/someshselvakumar/.gemini/antigravity/brain/f369aa09-d557-446c-b427-f9884de1239a/${screenshotName}`;
    await page.screenshot({ path: screenshotPath });
    console.log(`Saved screenshot to ${screenshotPath}`);

    if (!testPassed) {
      throw new Error(`Failed to generate graph for ${graphTypeLabel}. Count did not increase.`);
    }

    currentGraphsCount = newGraphsCount;
  }

  try {
    // Test Column Chart
    await testCreateGraph("Column chart", "created_column_chart.png", true);

    // Test Mean Point Plot
    await testCreateGraph("Mean/median point plot", "created_mean_point_plot.png", false);

    // Test Donut Chart
    await testCreateGraph("Donut chart", "created_donut_chart.png", false);

    console.log("\nAll E2E tests passed successfully!");
  } catch (err) {
    console.error("Test failed:", err);
  } finally {
    await browser.close();
  }
})();
