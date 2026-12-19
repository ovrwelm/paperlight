// Automatic click-through tests for m-reader. Run them with:  npm test
import {defineConfig,devices} from '@playwright/test';
export default defineConfig({
  testDir:'tests',
  timeout:60_000,
  fullyParallel:true,
  workers:3,   // each page draws 3D books and the sync tests run two devices: more at once and they starve each other
  reporter:[['list'],['html',{open:'never'}]],
  use:{baseURL:'http://localhost:8150/',viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block',trace:'off',screenshot:'only-on-failure'},
  projects:[
    {name:'chromium',use:{...devices['Desktop Chrome'],viewport:{width:390,height:844},hasTouch:true}},
    {name:'iphone-webkit',use:{...devices['iPhone 13']}},
  ],
  webServer:{command:'node tests/serve.mjs',url:'http://localhost:8150/',reuseExistingServer:true},
});
