import { chrome } from '../dist/context/index.js'
import { execFileSync } from 'node:child_process'
if (!chrome())
  execFileSync('node_modules/.bin/playwright', ['install', 'chromium'], {
    stdio: 'inherit',
  })
console.log('Browser', chrome())
